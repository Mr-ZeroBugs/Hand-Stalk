import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Loader2, Camera, Mic, MicOff, RefreshCw, Volume2, Palette, Eraser, Send,
    Smile, User, Baby, Clock, Sparkles, Check, Trash
} from "lucide-react";
import { cn } from "@/lib/utils";

const SUPPRESSED_GESTURES = new Set(["โรงพยาบาล"]);
import { useCamera } from "@/hooks/useCamera";
import { useHandDetection } from "@/hooks/useHandDetection";
import { useTextToSpeech, SpeechConfig } from "@/hooks/useTextToSpeech";
import { useGestureClassifier } from "@/hooks/useGestureClassifier";
import { useEmotionDetection } from "@/hooks/useEmotionDetection";

type ChatMessage = {
    id: number;
    speaker: "signer" | "speaker";
    text: string;
    image?: string; // Base64 data URL from Air-Drawing
    metadata?: {
        gender?: "male" | "female";
        ageRange?: "children" | "young" | "elderly";
        emotion?: "neutral" | "happy" | "sad" | "angry" | "fearful";
    };
};

export default function Translate() {
    const { stream, error: cameraError, startCamera, stopCamera, videoRef } = useCamera();
    const { isLoading: isLoadingModel, error: handDetectionError, detectWithFreshness } = useHandDetection(!!stream);

    const { speak } = useTextToSpeech();
    const { faceProfile, startContinuous, stopContinuous, isLoadingModels: isLoadingFaceModels } = useEmotionDetection();

    // Refs for Canvases
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawingCanvasRef = useRef<HTMLCanvasElement>(null);

    const nextMessageIdRef = useRef(1);
    const prevDrawPointRef = useRef<{ x: number; y: number } | null>(null);
    const chatEndRef = useRef<HTMLDivElement>(null);
    const isListeningRef = useRef(false);
    const recognitionRef = useRef<any>(null);

    // States
    const [isTranslating, setIsTranslating] = useState(false);
    const [isFaceEmotionEnabled, setIsFaceEmotionEnabled] = useState(false);
    const [isHearingListening, setIsHearingListening] = useState(false);
    const [speechError, setSpeechError] = useState<string | null>(null);
    const [hearingResponse, setHearingResponse] = useState("");
    const [messages, setMessages] = useState<ChatMessage[]>([]);

    // Air-Drawing States
    const [isAirDrawingMode, setIsAirDrawingMode] = useState(false);
    const [drawColor, setDrawColor] = useState("#38bdf8"); // Neon Blue
    const [drawWidth, setDrawWidth] = useState(8);
    const [isDrawnSomething, setIsDrawnSomething] = useState(false);

    // Demographic & Emotion config for Voice parameters
    const [voiceGender, setVoiceGender] = useState<"male" | "female">("male");
    const [voiceAge, setVoiceAge] = useState<"children" | "young" | "elderly">("young");
    const [voiceEmotion, setVoiceEmotion] = useState<"neutral" | "happy" | "sad" | "angry" | "fearful">("neutral");

    // Sync faceProfile emotion -> voiceEmotion (real-time)
    useEffect(() => {
        if (faceProfile?.emotion && faceProfile.emotion !== "disgusted" && faceProfile.emotion !== "surprised") {
            setVoiceEmotion(faceProfile.emotion as any);
        }
    }, [faceProfile?.emotion]);

    // Prevent double emission within a short time limit
    const lastEmittedTimeRef = useRef<number>(0);
    const lastEmittedGestureRef = useRef<string | null>(null);
    // Pending-commit system: holds gesture candidate until confirmed
    const pendingGestureRef = useRef<string | null>(null);
    const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Keep draw properties refs updated for requestAnimationFrame loop access
    const isAirDrawingModeRef = useRef(isAirDrawingMode);
    const drawColorRef = useRef(drawColor);
    const drawWidthRef = useRef(drawWidth);
    const isDrawnSomethingRef = useRef(isDrawnSomething);

    useEffect(() => { isAirDrawingModeRef.current = isAirDrawingMode; }, [isAirDrawingMode]);
    useEffect(() => { drawColorRef.current = drawColor; }, [drawColor]);
    useEffect(() => { drawWidthRef.current = drawWidth; }, [drawWidth]);
    useEffect(() => { isDrawnSomethingRef.current = isDrawnSomething; }, [isDrawnSomething]);

    // Current config object for TTS
    const ttsConfig = useMemo<SpeechConfig>(() => ({
        gender: voiceGender,
        ageRange: voiceAge,
        emotion: voiceEmotion
    }), [voiceGender, voiceAge, voiceEmotion]);

    // GEMINI FACE API ANALYSIS DEMO STATES
    const [isAnalyzingFace, setIsAnalyzingFace] = useState(false);
    const [faceAnalysisResult, setFaceAnalysisResult] = useState<{ gender: string; age: number; ageGroup: string } | null>(null);

    const runFaceAnalysis = useCallback(async () => {
        if (!videoRef.current || isAnalyzingFace) return;
        setIsAnalyzingFace(true);

        try {
            const canvas = document.createElement("canvas");
            canvas.width = 640;
            canvas.height = 480;
            const ctx = canvas.getContext("2d");
            if (ctx) {
                // Flip frame to match output perspective
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL("image/jpeg", 0.75);

                const response = await fetch("/api/face/analyze", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ image: dataUrl })
                });
                const data = await response.json();
                if (data.success && data.result) {
                    const { gender, age, ageGroup } = data.result;
                    setFaceAnalysisResult({ gender, age, ageGroup });

                    // Set voice gender
                    setVoiceGender(gender === "ชาย" ? "male" : "female");

                    // Set voice age range
                    if (ageGroup.includes("เด็ก")) {
                        setVoiceAge("children");
                    } else if (ageGroup.includes("ชรา") || ageGroup.includes("ผู้สูง") || ageGroup.includes("ผู้ใหญ่")) {
                        setVoiceAge("elderly");
                    } else {
                        setVoiceAge("young");
                    }
                }
            }
        } catch (error) {
            console.error("Gemini Face Analysis Error:", error);
        } finally {
            setIsAnalyzingFace(false);
        }
    }, [videoRef, isAnalyzingFace]);

    // Facial emotion analysis is optional and off until the user enables it.
    useEffect(() => {
        if (stream && videoRef.current && isFaceEmotionEnabled) {
            startContinuous(videoRef.current, 2500);
        }
        return () => stopContinuous();
    }, [stream, videoRef, startContinuous, stopContinuous, isFaceEmotionEnabled]);


    const appendMessage = useCallback((
        speaker: ChatMessage["speaker"],
        text: string,
        image?: string,
        metadata?: ChatMessage["metadata"]
    ) => {
        const trimmed = text.trim();
        if (!trimmed && !image) return;

        setMessages((current) => [
            ...current,
            {
                id: nextMessageIdRef.current++,
                speaker,
                text: trimmed,
                image,
                metadata
            },
        ]);

        // Scroll chat to bottom
        setTimeout(() => {
            chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
    }, []);

    const {
        classifyFrame,
        currentGesture,
        confidence,
        isHandPresent,
        isLoading: isLoadingClassifier,
        loadError: classifierLoadError,
        resetBuffer
    } = useGestureClassifier(isTranslating && !isAirDrawingMode);

    // Helper to commit a pending gesture into chat + TTS
    const commitGesture = useCallback((gesture: string) => {
        // Defense in depth: never add a temporarily disabled label to the
        // conversation or speak it, even if it bypasses classifier filtering.
        if (SUPPRESSED_GESTURES.has(gesture)) {
            pendingGestureRef.current = null;
            resetBuffer();
            return;
        }

        const now = Date.now();
        const isSameWord = gesture === lastEmittedGestureRef.current;
        const tooSoon = now - lastEmittedTimeRef.current < 1800;
        if (isSameWord && tooSoon) return;

        lastEmittedGestureRef.current = gesture;
        lastEmittedTimeRef.current = now;
        pendingGestureRef.current = null;
        appendMessage("signer", gesture, undefined, { gender: voiceGender, ageRange: voiceAge, emotion: voiceEmotion });
        speak(gesture, { gender: voiceGender, ageRange: voiceAge, emotion: voiceEmotion });

        // ✅ CRITICAL: Flush the LSTM rolling buffer after commit.
        // Without this, the next gesture starts on a buffer filled with
        // 30 frames of the *previous* gesture, biasing the model toward
        // the old label — causing the "next word follows previous" bug.
        resetBuffer();
    }, [appendMessage, speak, voiceGender, voiceAge, voiceEmotion, resetBuffer]);

    // Stage 1: New gesture detected → park it as pending, start 1.5s hold-timer
    useEffect(() => {
        if (!isTranslating || isAirDrawingMode) return;
        if (!currentGesture || currentGesture === "ปกติ") return;

        // Cancel any previous timer
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);

        pendingGestureRef.current = currentGesture;

        // Commit automatically if the same sign holds for 1.5s
        commitTimerRef.current = setTimeout(() => {
            if (pendingGestureRef.current) {
                commitGesture(pendingGestureRef.current);
            }
        }, 1500);
    }, [currentGesture, isTranslating, isAirDrawingMode, commitGesture]);

    // Stage 2: Hand leaves frame → commit whatever is pending immediately
    useEffect(() => {
        if (!isTranslating || isAirDrawingMode) return;
        if (!isHandPresent && pendingGestureRef.current) {
            if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
            commitGesture(pendingGestureRef.current);
        }
    }, [isHandPresent, isTranslating, isAirDrawingMode, commitGesture]);

    useEffect(() => {
        return () => {
            stopCamera();
            isListeningRef.current = false;
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.stop();
                } catch (e) { }
            }
        };
    }, [stopCamera]);

    useEffect(() => {
        resetBuffer();
        lastEmittedGestureRef.current = null;
    }, [isTranslating, isAirDrawingMode, resetBuffer]);

    // Web Speech synthesis triggers
    const triggerSpeak = useCallback((text: string) => {
        if (!text) return;
        speak(text, ttsConfig);
    }, [speak, ttsConfig]);

    // Handle local classification / air-drawing loop
    useEffect(() => {
        if (!stream || !canvasRef.current || !videoRef.current) return;

        let animationFrameId: number;
        const ctx = canvasRef.current.getContext("2d");
        const drawCtx = drawingCanvasRef.current?.getContext("2d");

        const render = () => {
            if (videoRef.current && canvasRef.current && ctx) {
                const { results, isFresh } = detectWithFreshness(videoRef.current);
                ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

                const activeAirDraw = isAirDrawingModeRef.current;

                if (results?.landmarks && results.landmarks.length > 0) {
                    // Inference
                    if (isTranslating && !activeAirDraw && isFresh) {
                        classifyFrame(results);
                    }

                    // Use the first detected hand
                    const hand = results.landmarks[0];

                    // ─── AIR-DRAWING INTERACTION ───
                    if (activeAirDraw && drawCtx && drawingCanvasRef.current) {
                        const indexTip = hand[8]; // INDEX_FINGER_TIP

                        if (indexTip) {
                            // Check finger states relative to Y coordinates (lower Y value means pointing higher in image scale)
                            const isIndexExtended = hand[8].y < hand[6].y;
                            const isMiddleFolded = hand[12].y > hand[10].y;
                            const isRingFolded = hand[16].y > hand[14].y;

                            // Gesturing: Pointing Index Finger out, while folding Middle and Ring
                            const isDrawingGesture = isIndexExtended && isMiddleFolded && isRingFolded;

                            // Convert normalized coordinates to canvas scale (inverted x because of mirror)
                            const cx = (1 - indexTip.x) * drawingCanvasRef.current.width;
                            const cy = indexTip.y * drawingCanvasRef.current.height;

                            // Draw indicator circle (cursor) on live skeleton canvas
                            ctx.shadowColor = drawColorRef.current;
                            ctx.shadowBlur = 15;
                            ctx.fillStyle = isDrawingGesture ? "rgba(255, 255, 255, 0.8)" : "rgba(255, 255, 255, 0.3)";
                            ctx.strokeStyle = drawColorRef.current;
                            ctx.lineWidth = 3;
                            ctx.beginPath();
                            ctx.arc(indexTip.x * canvasRef.current.width, indexTip.y * canvasRef.current.height, isDrawingGesture ? 14 : 8, 0, 2 * Math.PI);
                            ctx.fill();
                            ctx.stroke();
                            ctx.shadowBlur = 0; // reset

                            // If Pointing Gesture Detected -> Draw on screen
                            if (isDrawingGesture) {
                                drawCtx.strokeStyle = drawColorRef.current;
                                drawCtx.lineWidth = drawWidthRef.current;
                                drawCtx.lineCap = "round";
                                drawCtx.lineJoin = "round";

                                // Add glowing style
                                drawCtx.shadowColor = drawColorRef.current;
                                drawCtx.shadowBlur = 6;

                                drawCtx.beginPath();
                                if (prevDrawPointRef.current) {
                                    drawCtx.moveTo(prevDrawPointRef.current.x, prevDrawPointRef.current.y);
                                } else {
                                    drawCtx.moveTo(cx - 0.1, cy);
                                }
                                drawCtx.lineTo(cx, cy);
                                drawCtx.stroke();

                                // Save current point
                                prevDrawPointRef.current = { x: cx, y: cy };
                                setIsDrawnSomething(true);
                            } else {
                                // If fingers no longer draw, break the line segment
                                prevDrawPointRef.current = null;
                            }
                        }
                    }

                    // Draw skeleton overlay (Only if not air-drawing or just draw light skeleton)
                    for (const landmarks of results.landmarks) {
                        ctx.fillStyle = activeAirDraw ? "rgba(255,247,237,0.4)" : "#fff7ed";
                        ctx.strokeStyle = activeAirDraw ? "rgba(251,146,60,0.4)" : "#fb923c";
                        ctx.lineWidth = activeAirDraw ? 2 : 4;

                        const connections = [
                            [0, 1], [1, 2], [2, 3], [3, 4],
                            [0, 5], [5, 6], [6, 7], [7, 8],
                            [5, 9], [9, 10], [10, 11], [11, 12],
                            [9, 13], [13, 14], [14, 15], [15, 16],
                            [13, 17], [17, 18], [18, 19], [19, 20],
                            [0, 17]
                        ];

                        connections.forEach(([i, j]) => {
                            ctx.beginPath();
                            ctx.moveTo(landmarks[i].x * canvasRef.current!.width, landmarks[i].y * canvasRef.current!.height);
                            ctx.lineTo(landmarks[j].x * canvasRef.current!.width, landmarks[j].y * canvasRef.current!.height);
                            ctx.stroke();
                        });

                        if (!activeAirDraw) {
                            landmarks.forEach((lm) => {
                                ctx.beginPath();
                                ctx.arc(lm.x * canvasRef.current!.width, lm.y * canvasRef.current!.height, 4, 0, 2 * Math.PI);
                                ctx.fill();
                                ctx.stroke();
                            });
                        }
                    }
                } else {
                    // No hand visible
                    if (isTranslating && !activeAirDraw) {
                        if (isFresh) classifyFrame(null);
                    }
                    prevDrawPointRef.current = null; // Break line path
                }
            }

            animationFrameId = requestAnimationFrame(render);
        };

        render();
        return () => cancelAnimationFrame(animationFrameId);
    }, [stream, detectWithFreshness, videoRef, isTranslating, classifyFrame]);

    // STT Microphone responding for speaker
    const toggleHearingSpeech = useCallback(() => {
        const SRClass = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        if (!SRClass) {
            setSpeechError("เบราว์เซอร์นี้ยังไม่รองรับการถอดเสียงพูด กรุณาพิมพ์ข้อความแทน");
            return;
        }

        if (isListeningRef.current) {
            isListeningRef.current = false;
            setIsHearingListening(false);
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.stop();
                } catch (e) {
                    console.error("Error stopping recognition:", e);
                }
            }
            return;
        }

        const recognition = new SRClass();
        recognitionRef.current = recognition;
        recognition.lang = "th-TH";
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
            setSpeechError(null);
            setIsHearingListening(true);
            isListeningRef.current = true;
        };

        recognition.onerror = (event: any) => {
            console.error("Speech recognition error:", event.error);
            isListeningRef.current = false;
            setIsHearingListening(false);
            setSpeechError(event.error === "not-allowed" || event.error === "service-not-allowed"
                ? "ไมโครโฟนถูกปฏิเสธ กรุณาอนุญาตสิทธิ์ไมค์ในเบราว์เซอร์ หรือพิมพ์ข้อความแทน"
                : "ถอดเสียงพูดไม่สำเร็จ กรุณาลองใหม่หรือพิมพ์ข้อความแทน");
        };

        recognition.onend = () => {
            // Auto restart loop if the user intended to keep microphone active
            if (isListeningRef.current) {
                try {
                    recognition.start();
                } catch (e) {
                    console.error("Failed to auto-restart recognition:", e);
                }
            } else {
                setIsHearingListening(false);
            }
        };

        recognition.onresult = (event: any) => {
            if (event.results && event.results.length > 0) {
                const text = event.results[0][0].transcript;
                if (text && text.trim()) {
                    setHearingResponse("");
                    appendMessage("speaker", text);
                }
            }
        };

        try {
            recognition.start();
        } catch (e) {
            console.error("Failed to start recognition:", e);
            setSpeechError("เปิดไมโครโฟนไม่สำเร็จ กรุณาตรวจสิทธิ์ไมค์แล้วลองใหม่");
        }
    }, [appendMessage]);

    // Clear Air-drawing board
    const clearPaintBoard = useCallback(() => {
        if (drawingCanvasRef.current) {
            const drawCtx = drawingCanvasRef.current.getContext("2d");
            drawCtx?.clearRect(0, 0, drawingCanvasRef.current.width, drawingCanvasRef.current.height);
            setIsDrawnSomething(false);
            prevDrawPointRef.current = null;
        }
    }, []);

    // Send drawing canvas image into chat
    const sendDrawingToChat = useCallback(() => {
        if (!drawingCanvasRef.current || !isDrawnSomething) return;

        // Extract base64 image data
        const dataUrl = drawingCanvasRef.current.toDataURL("image/png");
        appendMessage("signer", "[ลายนิ้ววาดมือกลางอากาศ]", dataUrl);

        // Clear board after sending
        clearPaintBoard();
    }, [appendMessage, isDrawnSomething, clearPaintBoard]);

    return (
        <div className="fixed inset-x-0 bottom-0 top-[72px] overflow-hidden bg-slate-950 font-sans">

            {/* Heavy Model Loading backdrop */}
            {(stream && (isLoadingModel || (isTranslating && isLoadingClassifier))) && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md">
                    <div className="text-center space-y-4">
                        <Loader2 className="h-12 w-12 animate-spin text-sky-400 mx-auto" />
                        <p className="text-white/80 font-black text-xs uppercase tracking-widest leading-relaxed">
                            {isLoadingModel ? "กำลังดาวน์โหลดโมเดลตรวจสอบพิกัดมือ..." : "กำลังเริ่มระบบจำลองโมเดล AI ในเครื่อง..."}
                        </p>
                    </div>
                </div>
            )}

            {/* Grid Layout split: Left (Camera, Painting), Right (Two-way Chat dashboard, voice controls) */}
            <div className="grid h-full w-full lg:grid-cols-[1.1fr_0.9fr] overflow-hidden">

                {/* LEFT COLUMN: CAMERA WORKPLACE */}
                <div className="relative flex flex-col justify-between border-r border-white/5 bg-slate-900/90 h-[50vh] lg:h-full overflow-hidden">

                    {/* Live Video Feeds */}
                    <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="absolute inset-0 h-full w-full object-cover scale-x-[-1]"
                    />

                    {!stream && (
                        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
                            <Camera className="h-9 w-9 text-sky-300" aria-hidden="true" />
                            <p className="text-lg font-bold">เปิดกล้องเมื่อพร้อมแปลภาษามือ</p>
                            <p className="max-w-sm text-sm text-slate-300">แชตและเสียงพูดยังใช้ได้โดยไม่เปิดกล้อง ระบบจะขอสิทธิ์กล้องเมื่อคุณกดปุ่มนี้เท่านั้น</p>
                            <button type="button" onClick={() => startCamera()} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">เปิดกล้อง</button>
                            {cameraError && <p role="alert" className="text-sm text-red-200">เปิดกล้องไม่สำเร็จ: {cameraError}</p>}
                        </div>
                    )}
                    {stream && handDetectionError && (
                        <p role="alert" className="absolute inset-x-4 top-20 z-40 rounded-xl bg-red-950/90 p-3 text-sm text-red-100">{handDetectionError} ปิดกล้องแล้วเปิดอีกครั้งเพื่อลองใหม่</p>
                    )}
                    {stream && isTranslating && classifierLoadError && (
                        <p role="alert" className="absolute inset-x-4 top-36 z-40 rounded-xl bg-red-950/90 p-3 text-sm text-red-100">โหลดโมเดลแปลภาษาไม่สำเร็จ: {classifierLoadError}</p>
                    )}

                    {/* Hand Landmarks Canvas Overlay */}
                    <canvas
                        ref={canvasRef}
                        width={960}
                        height={540}
                        className="pointer-events-none absolute inset-0 z-10 h-full w-full object-cover scale-x-[-1]"
                    />

                    {/* TOUCHLESS AIR-DRAWING CANVAS OVERLAY */}
                    <canvas
                        ref={drawingCanvasRef}
                        width={960}
                        height={540}
                        className={cn(
                            "absolute inset-0 z-20 h-full w-full object-cover pointer-events-none transition-opacity duration-300",
                            isAirDrawingMode ? "opacity-100 bg-black/10" : "opacity-0"
                        )}
                    />

                    {/* Sci-fi Glow Gradient borders */}
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_transparent_40%,_rgba(15,23,42,0.35)_100%)] pointer-events-none" />
                    <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent pointer-events-none" />

                    {/* TOP HUD ROW */}
                    <div className="relative z-30 p-4 flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className={cn(
                                "rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.2em] backdrop-blur-xl border border-white/10 text-white bg-white/5"
                            )}>
                                {isTranslating ? "Translation Engine. Active" : "Translation Engine. Suspended"}
                            </span>

                            {isAirDrawingMode && (
                                <span className="rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.2em] backdrop-blur-xl animate-pulse">
                                    Air-Draw Mode
                                </span>
                            )}

                            {/* FACE ANALYSIS RESULTS BADGE (Gemini - demographics) */}
                            {isAnalyzingFace ? (
                                <span className="rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.15em] backdrop-blur-xl animate-pulse flex items-center gap-1">
                                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                    วิเคราะห์ใบหน้าอยู่...
                                </span>
                            ) : faceAnalysisResult ? (
                                <span className="rounded-full bg-sky-500/10 text-sky-200 border border-sky-500/20 px-2.5 py-1 text-[9px] font-bold backdrop-blur-xl flex items-center gap-1">
                                    <User className="w-2.5 h-2.5 text-sky-400" />
                                    {faceAnalysisResult.gender} ({faceAnalysisResult.age} ปี / {faceAnalysisResult.ageGroup})
                                </span>
                            ) : null}

                            {/* EMOTION BADGE (face-api - real-time) */}
                            {faceProfile && (
                                <span className={cn(
                                    "rounded-full px-2.5 py-1 text-[9px] font-bold backdrop-blur-xl flex items-center gap-1 border transition-colors duration-500",
                                    faceProfile.emotion === "happy" && "bg-yellow-500/20 text-yellow-200 border-yellow-500/30",
                                    faceProfile.emotion === "sad" && "bg-blue-500/20 text-blue-200 border-blue-500/30",
                                    faceProfile.emotion === "angry" && "bg-red-500/20 text-red-200 border-red-500/30",
                                    faceProfile.emotion === "fearful" && "bg-purple-500/20 text-purple-200 border-purple-500/30",
                                    faceProfile.emotion === "surprised" && "bg-pink-500/20 text-pink-200 border-pink-500/30",
                                    (!faceProfile.emotion || faceProfile.emotion === "neutral" || faceProfile.emotion === "disgusted") && "bg-white/5 text-white/60 border-white/10"
                                )}>
                                    <Smile className="w-2.5 h-2.5" />
                                    {faceProfile.emotion === "happy" ? "😊 สุขใจ"
                                        : faceProfile.emotion === "sad" ? "😢 เศร้า"
                                            : faceProfile.emotion === "angry" ? "😠 โกรธ"
                                                : faceProfile.emotion === "fearful" ? "😨 วิตก"
                                                    : faceProfile.emotion === "surprised" ? "😮 ตื่นเต้น"
                                                        : "😐 ปกติ"}
                                    <span className="opacity-50 font-mono">{Math.round(faceProfile.emotionConfidence * 100)}%</span>
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {/* Manual Face Scan Trigger */}
                            {stream && (
                                <button
                                    type="button"
                                    onClick={() => runFaceAnalysis()}
                                    disabled={isAnalyzingFace}
                                    className="flex h-9 px-3 gap-1.5 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-white text-[9px] font-bold tracking-wider backdrop-blur-md transition hover:bg-black/60 active:scale-95 disabled:opacity-50"
                                    title="สแกนเพศและอายุรอบเดียว"
                                >
                                    <Smile className="h-3.5 w-3.5 text-sky-400" />
                                    <span>สแกนใบหน้า</span>
                                </button>
                            )}

                            {stream && (
                                <button type="button" onClick={() => setIsFaceEmotionEnabled(current => !current)}
                                    aria-pressed={isFaceEmotionEnabled}
                                    className="flex h-9 px-3 items-center rounded-xl border border-white/10 bg-black/40 text-xs font-bold text-white hover:bg-black/60">
                                    {isFaceEmotionEnabled ? "ปิดวิเคราะห์อารมณ์" : "วิเคราะห์อารมณ์"}
                                </button>
                            )}

                            {stream && <button
                                type="button"
                                onClick={() => startCamera()}
                                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-white backdrop-blur-md transition hover:bg-black/60"
                                title="สลับกล้อง"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                            </button>}
                        </div>
                    </div>

                    {/* GESTURE DETECTED HUD — shows pending gesture (not yet committed) */}
                    {isTranslating && currentGesture && !isAirDrawingMode && (
                        <div className="absolute left-4 top-16 z-30 rounded-xl border border-orange-500/20 bg-slate-950/80 px-3 py-2 text-orange-400 backdrop-blur-md shadow-lg max-w-[200px]">
                            <span className="text-[8px] font-black uppercase tracking-[0.2em] text-white/30">กำลังจดจำ…</span>
                            <div className="text-base font-bold flex items-center gap-2 mt-0.5">
                                <span className="text-orange-300">{currentGesture}</span>
                                <span className="text-[10px] bg-orange-500/20 px-1 py-0.5 rounded font-mono text-orange-300">
                                    {Math.round(confidence * 100)}%
                                </span>
                                {/* Pulse dot = still pending, not committed yet */}
                                <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
                            </div>
                        </div>
                    )}

                    {/* LOWER INTERACTION HUD CONTROLS */}
                    <div className="relative z-30 p-4 space-y-3 bg-gradient-to-t from-black/80 to-transparent">

                        {/* AIR DRAWING CONTROLS WIDGET */}
                        {isAirDrawingMode && (
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border border-emerald-500/20 bg-slate-950/90 text-white shadow-xl backdrop-blur-md">
                                <div className="flex items-center gap-3">
                                    <div className="flex gap-1.5">
                                        {/* Glowing Colors Selector */}
                                        {["#38bdf8", "#f43f5e", "#10b981", "#eab308", "#ffffff"].map((color) => (
                                            <button
                                                key={color}
                                                onClick={() => setDrawColor(color)}
                                                className={cn(
                                                    "w-5 h-5 rounded-full border-2 transition-transform",
                                                    drawColor === color ? "scale-125 border-white" : "border-transparent"
                                                )}
                                                style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
                                            />
                                        ))}
                                    </div>

                                    <div className="text-[10px] text-white/50 font-bold uppercase hidden sm:block">
                                        ชูนิ้วชี้ขึ้นเพื่อเริ่มเขียน (กำนิ้วที่เหลือ)
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={clearPaintBoard}
                                        disabled={!isDrawnSomething}
                                        className="flex items-center gap-1.5 text-[10px] uppercase font-bold py-1.5 px-3 rounded-xl border border-white/10 hover:bg-white/10 disabled:opacity-40"
                                    >
                                        <Eraser className="w-3.5 h-3.5" />
                                        ล้างเส้น
                                    </button>

                                    <button
                                        onClick={sendDrawingToChat}
                                        disabled={!isDrawnSomething}
                                        className="flex items-center gap-1.5 text-[10px] uppercase font-bold py-1.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black disabled:opacity-40 shadow-lg shadow-emerald-500/25"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        ส่งเข้าแชท
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsTranslating(!isTranslating)}
                                disabled={!stream || isLoadingModel || !!handDetectionError}
                                className={cn(
                                    "flex-1 inline-flex h-12 items-center justify-center rounded-xl px-5 text-sm font-black text-white transition-all shadow-lg disabled:opacity-40",
                                    isTranslating
                                        ? "bg-orange-500 hover:bg-orange-600 shadow-orange-500/25"
                                        : "bg-slate-900 hover:bg-slate-800 shadow-slate-950/25"
                                )}
                            >
                                {isTranslating ? "หยุดแปลภาษา" : "เริ่มแปลภาษามือ"}
                            </button>

                            {/* Air-Drawing Mode Button */}
                            <button
                                type="button"
                                onClick={() => {
                                    setIsAirDrawingMode(!isAirDrawingMode);
                                    resetBuffer();
                                }}
                                className={cn(
                                    "inline-flex h-12 px-4 items-center gap-2 rounded-xl text-[10px] uppercase tracking-wider font-bold transition-all border",
                                    isAirDrawingMode
                                        ? "bg-emerald-500 border-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25"
                                        : "border-white/10 bg-slate-950/50 text-white hover:bg-white/5"
                                )}
                            >
                                <Palette className="w-4 h-4" />
                                <span>{isAirDrawingMode ? "โหมดแปลภาษา" : "วาดชี้กลางอากาศ"}</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: CLEAN TWO-WAY CHAT DASHBOARD & CUSTOM TTS ENGINE */}
                <div className="flex flex-col h-[50vh] lg:h-full bg-stone-50 overflow-hidden font-sans border-l border-slate-200">

                    {/* Dashboard Header */}
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
                        <div>
                            <h2 className="text-xs font-black text-slate-800 tracking-wider uppercase flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-orange-400" />
                                บทสนทนาสองทาง
                            </h2>
                            <p className="text-[10px] text-slate-500 mt-0.5">ระบบคุยสองทาง แปลภาษามือและถอดความเสียงพูด</p>
                        </div>

                        <div className="flex gap-2">
                            <span className="text-[10px] text-slate-600 font-bold bg-slate-100 px-3 py-1 rounded-full border border-slate-200/50">
                                {messages.length} ข้อความ
                            </span>
                        </div>
                    </div>

                    {/* TWO-WAY CHAT AREA IN A LEAN PAPER-WHITE THEME */}
                    <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-stone-50/50 scrollbar-thin">
                        {messages.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-3">
                                <div className="w-12 h-12 rounded-3xl bg-slate-200/50 flex items-center justify-center text-slate-500 border border-slate-200">
                                    ⌨️
                                </div>
                                <div className="max-w-[280px]">
                                    <p className="text-xs font-bold text-slate-700">ไม่มีบทสนทนาในขณะนี้</p>
                                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                                        เมื่อผู้ใช้แสดงภาษามือ ระบบจะแสดงข้อความในแชต หรือกดไมโครโฟนเพื่อพูดตอบกลับได้
                                    </p>
                                </div>
                            </div>
                        ) : (
                            messages.map((msg) => (
                                <div
                                    key={msg.id}
                                    className={cn(
                                        "flex flex-col max-w-[85%] space-y-1",
                                        msg.speaker === "signer" ? "mr-auto items-start" : "ml-auto items-end"
                                    )}
                                >
                                    {/* Speaker Label */}
                                    <span className={cn(
                                        "text-[8px] font-black uppercase tracking-[0.16em] mb-0.5",
                                        msg.speaker === "signer" ? "text-orange-500" : "text-sky-600"
                                    )}>
                                        {msg.speaker === "signer" ? "Signer" : "Speaker"}
                                    </span>

                                    {/* Bubble Message */}
                                    <div className={cn(
                                        "rounded-2xl px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.05)] border text-sm leading-relaxed",
                                        msg.speaker === "signer"
                                            ? "bg-orange-50 border-orange-100 text-orange-950 font-medium"
                                            : "bg-sky-50 border-sky-100 text-sky-950 font-medium"
                                    )}>
                                        {/* Text content */}
                                        {msg.text && <p>{msg.text}</p>}

                                        {/* Paint content */}
                                        {msg.image && (
                                            <div className="mt-1.5 rounded-lg overflow-hidden border border-slate-200/80 bg-white p-1 max-w-[240px]">
                                                <img src={msg.image} alt="Finger Sketch" className="w-full h-auto object-contain rounded" />
                                            </div>
                                        )}

                                        {/* Custom parameters sound tags if signer message has metadata */}
                                        {msg.metadata && (
                                            <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex flex-wrap items-center gap-1.5 text-[8px] text-slate-500 font-bold">
                                                <span className="bg-slate-200/60 px-1.5 py-0.5 rounded uppercase">
                                                    {msg.metadata.gender === "male" ? "Male" : "Female"}
                                                </span>
                                                <span className="bg-slate-200/60 px-1.5 py-0.5 rounded uppercase">
                                                    {msg.metadata.ageRange}
                                                </span>
                                                <span className="bg-slate-200/60 px-1.5 py-0.5 rounded uppercase">
                                                    {msg.metadata.emotion}
                                                </span>
                                                <button
                                                    onClick={() => speak(msg.text, {
                                                        gender: msg.metadata?.gender || "female",
                                                        ageRange: msg.metadata?.ageRange || "young",
                                                        emotion: msg.metadata?.emotion || "neutral"
                                                    })}
                                                    className="ml-auto w-4.5 h-4.5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors"
                                                    title="ฟังเสียงซ้ำ"
                                                >
                                                    <Volume2 className="w-2.5 h-2.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Relative Timestamp */}
                                    <span className="text-[7.5px] text-slate-400 flex items-center gap-1">
                                        <Clock className="w-2 h-2" />
                                        เมื่อสักครู่
                                    </span>
                                </div>
                            ))
                        )}

                        <div ref={chatEndRef} />
                    </div>

                    {/* MOCK DEMO PANEL (เพื่อผลงานความน่าเชื่อถือสูงมาก ให้กรรมการทดสอบและเล่น) */}
                    <div className="p-4 border-t border-slate-250 bg-white space-y-3 shrink-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[9px] font-black uppercase text-pink-500 tracking-[0.2em] flex items-center gap-1.5">
                                Voice Profiles Configurations
                            </span>
                            <span className="text-[8px] text-slate-400 font-mono">Web Speech Synthesis</span>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                            {/* Gender selector */}
                            <div>
                                <label className="text-[8.5px] text-slate-500 font-bold uppercase block mb-1">เพศของเสียง</label>
                                <div className="flex rounded-lg overflow-hidden border border-slate-200 bg-slate-50 p-0.5">
                                    <button
                                        onClick={() => setVoiceGender("male")}
                                        className={cn(
                                            "flex-1 text-[9px] font-bold py-1.5 rounded-md transition-colors",
                                            voiceGender === "male" ? "bg-white text-slate-800 shadow-[0_1px_3px_rgba(0,0,0,0.1)] font-black" : "bg-transparent text-slate-400"
                                        )}
                                    >
                                        ชาย
                                    </button>
                                    <button
                                        onClick={() => setVoiceGender("female")}
                                        className={cn(
                                            "flex-1 text-[9px] font-bold py-1.5 rounded-md transition-colors",
                                            voiceGender === "female" ? "bg-white text-slate-800 shadow-[0_1px_3px_rgba(0,0,0,0.1)] font-black" : "bg-transparent text-slate-400"
                                        )}
                                    >
                                        หญิง
                                    </button>
                                </div>
                            </div>

                            {/* Age Range Selector */}
                            <div>
                                <label className="text-[8.5px] text-slate-500 font-bold uppercase block mb-1">ช่วงอายุ</label>
                                <select
                                    value={voiceAge}
                                    onChange={(e) => setVoiceAge(e.target.value as any)}
                                    className="w-full text-[9px] py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-bold"
                                >
                                    <option value="children">เด็กเล็ก</option>
                                    <option value="young">วัยคนรุ่นใหม่</option>
                                    <option value="elderly">ผู้สูงวัย</option>
                                </select>
                            </div>

                            {/* Emotion Selector */}
                            <div>
                                <label className="text-[8.5px] text-slate-500 font-bold uppercase block mb-1">อารมณ์สีหน้า</label>
                                <select
                                    value={voiceEmotion}
                                    onChange={(e) => setVoiceEmotion(e.target.value as any)}
                                    className="w-full text-[9px] py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-bold"
                                >
                                    <option value="neutral">ปกติ (Neutral)</option>
                                    <option value="happy">สดชื่น (Happy)</option>
                                    <option value="sad">สลดใจ (Sad)</option>
                                    <option value="angry">โกรธ (Angry)</option>
                                    <option value="fearful">วิตก (Fearful)</option>
                                </select>
                            </div>
                        </div>

                        {/* Test Voice Button */}
                        {messages.length > 0 && messages.some(m => m.speaker === "signer" && m.text) && (
                            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                <span className="text-[9px] text-slate-400 truncate flex-1">
                                    ทดสอบเสียงคำแปลภาษามือล่าสุด
                                </span>
                                <button
                                    onClick={() => {
                                        const lastSignMsg = [...messages].reverse().find(m => m.speaker === "signer" && m.text);
                                        if (lastSignMsg) {
                                            triggerSpeak(lastSignMsg.text);
                                        }
                                    }}
                                    className="text-[9px] font-bold py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center gap-1"
                                >
                                    <Volume2 className="w-3 h-3" />
                                    สังเคราะห์และอ่านเสียง
                                </button>
                            </div>
                        )}
                    </div>

                    {/* SPEAKING SPEAKER BOTTOM BAR */}
                    <div className="p-4 bg-white border-t border-slate-200 shrink-0">
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    placeholder={
                                        isHearingListening
                                            ? "กำลังฟังเสียงพูด..."
                                            : "พิมพ์ข้อความ หรือกดปุ่มไมค์เพื่อพูดคุยตอบกลับ..."
                                    }
                                    value={hearingResponse}
                                    onChange={(e) => setHearingResponse(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && hearingResponse.trim()) {
                                            appendMessage("speaker", hearingResponse);
                                            setHearingResponse("");
                                        }
                                    }}
                                    className={cn(
                                        "w-full h-11 bg-slate-50 border text-slate-800 text-xs px-3 pr-10 rounded-xl transition placeholder:text-slate-400",
                                        isHearingListening ? "border-red-400 ring-2 ring-red-400/20 bg-red-50" : "border-slate-200"
                                    )}
                                />

                                {hearingResponse && (
                                    <button
                                        onClick={() => {
                                            appendMessage("speaker", hearingResponse);
                                            setHearingResponse("");
                                        }}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-orange-500 hover:text-orange-600"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>

                            {/* Microphone Trigger for normal speakers */}
                            <button
                                type="button"
                                onClick={toggleHearingSpeech}
                                className={cn(
                                    "h-11 px-4 rounded-xl flex items-center justify-center gap-2 border font-bold text-xs uppercase transition shadow-sm",
                                    isHearingListening
                                        ? "bg-red-500 border-red-500 text-white animate-pulse"
                                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                                )}
                            >
                                {isHearingListening ? <MicOff className="w-4 h-4 text-white" /> : <Mic className="w-4 h-4 text-slate-500" />}
                                <span className="hidden sm:inline">
                                    {isHearingListening ? "หยุดฟัง" : "พูดคุย"}
                                </span>
                            </button>
                        </div>
                        {speechError && <p role="alert" className="mt-2 text-sm text-red-700">{speechError}</p>}
                    </div>

                </div>

            </div>
        </div>
    );
}
