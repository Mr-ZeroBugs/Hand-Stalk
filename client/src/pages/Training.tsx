import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Loader2, Camera, CheckCircle2, Circle, Square,
  Download, Upload, Zap, ArrowLeft, BarChart3, Trash2,
  Brain, FolderOpen
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCamera } from "@/hooks/useCamera";
import { useHandDetection } from "@/hooks/useHandDetection";

const GESTURE_CLASSES = [
  // หมวด 1: อาการป่วยและอวัยวะ
  "เจ็บ", "ปวดหัว", "ปวดท้อง", "แน่นหน้าอก", "ไข้", "เลือดออก", "เป็นลม",
  // หมวด 2: ยาและการรักษา
  "กิน", "น้ำ", "ยา", "แพ้ยา", "ฉีดยา", "ดีขึ้น",
  // หมวด 3: สถานที่ & ช่วยเหลือด่วน
  "ช่วยด้วย", "ห้องน้ำ", "ไป", "โรงพยาบาล", "หมอ", "อุบัติเหตุ",
  // หมวด 4: คำทั่วไปและการตอบรับ
  "สวัสดี", "ขอบคุณ", "เอา", "ไม่เอา", "ใช่", "ไม่ใช่", "ที่ไหน",
  // หมวด 5: ระบุตำแหน่ง & สถานะ
  "ตรงนี้", "ขอโทษ", "ไม่เข้าใจ", "ปกติ"
];

const SAMPLES_PER_CLASS = 40;
const FRAMES_PER_SAMPLE = 30;
const MIN_CAPTURE_FRAMES = 15;
const MAX_CAPTURE_FRAMES = 180;

type LandmarkData = number[][];

interface SampleData {
  className: string;
  landmarks: LandmarkData;
  timestamp: number;
}

type ProgressMap = Record<string, number>;

export default function Training() {
  const { stream, startCamera, stopCamera, videoRef } = useCamera();
  const { isLoading: isLoadingModel, detect } = useHandDetection();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCapturedVideoTimeRef = useRef(-1);

  // Use refs for animation-loop-internal state to avoid re-render storms
  const sampleBufferRef = useRef<LandmarkData>([]);
  const isCollectingRef = useRef(false);

  const [selectedClass, setSelectedClass] = useState<string>("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [allSamples, setAllSamples] = useState<SampleData[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  // Load saved progress from API with fallback to localStorage
  useEffect(() => {
    const loadSavedData = async () => {
      try {
        const response = await fetch("/api/training/load-autosave");
        const data = await response.json();
        if (data.success && data.samples && Array.isArray(data.samples)) {
          setAllSamples(data.samples);
          const prog: ProgressMap = {};
          GESTURE_CLASSES.forEach(cls => {
            prog[cls] = data.samples.filter((s: SampleData) => s.className === cls).length;
          });
          setProgress(prog);
          return; // Loaded successfully from Server Disk
        }
      } catch (e) {
        console.warn("Failed to load autosave from backend, falling back to localStorage:", e);
      }

      // Fallback
      const saved = localStorage.getItem("signtalk-training-samples");
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as SampleData[];
          setAllSamples(parsed);
          const prog: ProgressMap = {};
          GESTURE_CLASSES.forEach(cls => {
            prog[cls] = parsed.filter(s => s.className === cls).length;
          });
          setProgress(prog);
        } catch { /* ignore */ }
      }
    };

    loadSavedData();
  }, []);

  // Persist samples — Save to Backend Disk (autosave) and fallback localStorage
  const saveSamples = useCallback((samples: SampleData[]) => {
    // 1. Save to Backend Server Disk (No 5MB limit!)
    fetch("/api/training/save-autosave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ samples })
    }).catch(err => console.error("Autosave to backend failed:", err));

    // 2. Backup to LocalStorage (try/catch to avoid crash if exceeds index)
    try {
      localStorage.setItem("signtalk-training-samples", JSON.stringify(samples));
    } catch (e) {
      console.warn("localStorage quota exceeded, skipping fallback backup:", e);
    }

    // 3. Update local progress state
    const prog: ProgressMap = {};
    GESTURE_CLASSES.forEach(cls => {
      prog[cls] = samples.filter(s => s.className === cls).length;
    });
    setProgress(prog);
  }, []);

  // Start camera on mount
  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Frame capture loop — DOES NOT depend on isCollecting or sampleBuffer state
  // It reads from refs to avoid triggering re-renders every frame
  useEffect(() => {
    if (!stream || !canvasRef.current || !videoRef.current) return;

    let animId: number;
    const ctx = canvasRef.current.getContext("2d");

    const render = () => {
      if (videoRef.current && canvasRef.current && ctx) {
        const results = detect(videoRef.current);
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

        if (results?.landmarks && results.landmarks.length > 0) {
          for (const landmarks of results.landmarks) {
            ctx.fillStyle = "#ec4899";
            ctx.strokeStyle = "#f472b6";
            ctx.lineWidth = 4;

            const connections = [
              [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
              [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
              [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
            ];
            connections.forEach(([i, j]) => {
              ctx.beginPath();
              ctx.moveTo(landmarks[i].x * canvasRef.current!.width, landmarks[i].y * canvasRef.current!.height);
              ctx.lineTo(landmarks[j].x * canvasRef.current!.width, landmarks[j].y * canvasRef.current!.height);
              ctx.stroke();
            });
            landmarks.forEach(lm => {
              ctx.beginPath();
              ctx.arc(lm.x * canvasRef.current!.width, lm.y * canvasRef.current!.height, 4, 0, 2 * Math.PI);
              ctx.fill();
              ctx.stroke();
            });
          }

          // Read from ref — never causes re-render
          if (isCollectingRef.current) {
            if (videoRef.current.currentTime === lastCapturedVideoTimeRef.current) {
              animId = requestAnimationFrame(render);
              return;
            }
            lastCapturedVideoTimeRef.current = videoRef.current.currentTime;
            if (sampleBufferRef.current.length < MAX_CAPTURE_FRAMES) {
              const flatLandmarks: number[] = [];
              const detectedHands = (results?.landmarks || []).slice(0, 2).sort((a, b) => {
                const aSide = results?.handedness?.[results.landmarks.indexOf(a)]?.[0]?.categoryName;
                const bSide = results?.handedness?.[results.landmarks.indexOf(b)]?.[0]?.categoryName;
                if (aSide === bSide) return 0;
                return aSide === "Left" ? -1 : 1;
              });
              for (const handLandmarks of detectedHands) {
                const wrist = handLandmarks[0];
                for (const lm of handLandmarks) {
                  flatLandmarks.push(lm.x - wrist.x, lm.y - wrist.y, lm.z - wrist.z);
                }
              }
              // Pad to 126 features (21*3*2 hands = 126)
              while (flatLandmarks.length < 126) flatLandmarks.push(0);
              sampleBufferRef.current = [...sampleBufferRef.current, flatLandmarks.slice(0, 126)];
              // Update frame count display only every 3 frames to reduce re-renders
              if (sampleBufferRef.current.length % 3 === 0) {
                setFrameCount(sampleBufferRef.current.length);
              }
            }
          }
        } else {
          // No hand detected — still count the frame gap if collecting
          if (isCollectingRef.current && videoRef.current.currentTime !== lastCapturedVideoTimeRef.current) {
            lastCapturedVideoTimeRef.current = videoRef.current.currentTime;
          }
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
    // Only depends on stable refs/callbacks — never on isCollecting or sampleBuffer state
  }, [stream, detect, videoRef]);

  const resampleSequence = (frames: LandmarkData): LandmarkData => {
    // Safety: if only 1 frame, duplicate it to fill all 30 slots
    if (frames.length === 1) {
      return Array.from({ length: FRAMES_PER_SAMPLE }, () => [...frames[0]]);
    }
    return Array.from(
      { length: FRAMES_PER_SAMPLE },
      (_, index) => {
        const position = (index * (frames.length - 1)) / (FRAMES_PER_SAMPLE - 1);
        const left = Math.floor(position);
        const right = Math.min(frames.length - 1, left + 1);
        const mix = position - left;
        if (!frames[left] || !frames[right]) return new Array(126).fill(0);
        return frames[left].map((value, featureIndex) => (
          value + (frames[right][featureIndex] - value) * mix
        ));
      }
    );
  };

  const finishSample = useCallback((currentSelectedClass: string) => {
    // Stop collecting immediately (ref) so the animation loop pauses capture
    isCollectingRef.current = false;
    setIsCollecting(false);

    // Snapshot the buffer and reset it before any async work
    const buffer = [...sampleBufferRef.current];
    sampleBufferRef.current = [];
    setFrameCount(0);

    if (!currentSelectedClass || buffer.length < MIN_CAPTURE_FRAMES) {
      setStatusMsg(`อัดสั้นเกินไป ต้องมีอย่างน้อย ${MIN_CAPTURE_FRAMES} เฟรม แล้วกดหยุด`);
      return;
    }

    try {
      const newSample: SampleData = {
        className: currentSelectedClass,
        landmarks: resampleSequence(buffer),
        timestamp: Date.now()
      };
      // Update state and persist — saveSamples called OUTSIDE state updater
      setAllSamples(prev => {
        const updated = [...prev, newSample];
        // Schedule localStorage save asynchronously after render to avoid blocking
        setTimeout(() => saveSamples(updated), 0);
        return updated;
      });
      setStatusMsg(`เก็บท่า "${currentSelectedClass}" ${buffer.length} เฟรม เรียบร้อย!`);
    } catch (err) {
      console.error("finishSample error:", err);
      setStatusMsg("เกิดข้อผิดพลาดขณะเก็บตัวอย่าง ลองใหม่อีกครั้ง");
    }
  }, [saveSamples]);

  const startCollecting = () => {
    if (!selectedClass) return;
    sampleBufferRef.current = [];
    lastCapturedVideoTimeRef.current = -1;
    setFrameCount(0);
    isCollectingRef.current = true;
    setIsCollecting(true);
    setStatusMsg(`กำลังอัดท่า "${selectedClass}" · ทำท่าจนจบจริง แล้วกดหยุด`);
  };

  const stopCollecting = () => {
    finishSample(selectedClass);
  };

  const deleteClassData = (cls: string) => {
    const updated = allSamples.filter(s => s.className !== cls);
    setAllSamples(updated);
    saveSamples(updated);
    setStatusMsg(`🗑️ ลบข้อมูล "${cls}" ทั้งหมดแล้ว`);
  };

  const exportData = () => {
    const dataset = {
      format: "signtalk-landmarks-v1",
      sequenceLength: FRAMES_PER_SAMPLE,
      features: 126,
      classes: GESTURE_CLASSES,
      samples: allSamples,
    };
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signtalk_training_data_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("ดาวน์โหลด dataset เรียบร้อยแล้ว นำไฟล์ไปไว้ที่ training/data/dataset.json");
  };

  const importData = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const raw = JSON.parse(reader.result as string) as SampleData[] | { samples?: SampleData[] };
          const parsed = Array.isArray(raw) ? raw : raw.samples;
          if (!parsed || !Array.isArray(parsed)) throw new Error("Invalid dataset");
          const merged = [...allSamples, ...parsed];
          setAllSamples(merged);
          saveSamples(merged);
          setStatusMsg(`📥 นำเข้าข้อมูล ${parsed.length} ตัวอย่างเรียบร้อย`);
        } catch {
          setStatusMsg("❌ ไฟล์ไม่ถูกต้อง");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const clearAllData = () => {
    if (!confirm("ลบข้อมูลเทรนทั้งหมด? การกระทำนี้ไม่สามารถย้อนกลับได้")) return;
    setAllSamples([]);
    saveSamples([]);
    setStatusMsg("🗑️ ล้างข้อมูลทั้งหมดแล้ว");
  };

  const totalSamples = allSamples.length;
  const completedClasses = GESTURE_CLASSES.filter(cls => (progress[cls] || 0) >= SAMPLES_PER_CLASS).length;
  const readyClasses = GESTURE_CLASSES.filter(cls => (progress[cls] || 0) > 0).length;

  return (
    <div className="min-h-screen pb-20" style={{ background: "oklch(0.985 0.004 90)" }}>
      <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition">
                <ArrowLeft className="h-4 w-4 text-slate-500" />
              </div>
            </Link>
            <div>
              <h1 className="text-xl font-black tracking-tight" style={{ color: "oklch(0.22 0.01 260)" }}>
                เทรนโมเดล AI
              </h1>
              <p className="text-[11px] font-bold" style={{ color: "oklch(0.5 0.01 260)" }}>
                เก็บ landmark จากกล้อง · เทรน LSTM · ใช้กับหน้าแปลภาษา
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={importData} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition">
              <Upload className="h-3 w-3" /> นำเข้า
            </button>
            <button onClick={exportData} disabled={totalSamples === 0} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition disabled:opacity-40">
              <Download className="h-3 w-3" /> ส่งออก
            </button>
            <button onClick={clearAllData} disabled={totalSamples === 0} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-red-200 bg-white text-red-500 hover:bg-red-50 transition disabled:opacity-40">
              <Trash2 className="h-3 w-3" /> ล้าง
            </button>
          </div>
        </div>

        {/* Progress Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: "คลาสท่าทาง", value: `${completedClasses}/${GESTURE_CLASSES.length}`, icon: FolderOpen, color: "oklch(0.7 0.10 180)" },
            { label: "ตัวอย่างทั้งหมด", value: `${totalSamples}`, icon: BarChart3, color: "oklch(0.7 0.12 350)" },
            { label: "สถานะ", value: isLoadingModel ? "โหลด..." : "พร้อม", icon: Zap, color: "oklch(0.82 0.12 80)" },
            { label: "ตัวอย่าง/คลาส", value: `${SAMPLES_PER_CLASS}`, icon: Brain, color: "oklch(0.55 0.15 280)" },
          ].map(stat => (
            <div key={stat.label} className="p-3 bg-white border border-slate-100 rounded-xl flex items-center gap-3 shadow-sm">
              <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: `${stat.color}20` }}>
                <stat.icon className="h-4 w-4" style={{ color: stat.color }} />
              </div>
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{stat.label}</p>
                <p className="text-sm font-black text-slate-800">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mb-5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
          <div className="flex items-start gap-3">
            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
            <div>
              <p className="font-black">หน้านี้เก็บข้อมูลสำหรับเทรน ไม่ได้บันทึกไฟล์วิดีโอ MP4</p>
              <p className="mt-0.5 text-xs leading-relaxed text-sky-800">
                ระบบจะอัด landmark ทุกเฟรมจนกดหยุด แล้วปรับทั้งท่าให้เป็น 30 เฟรมมาตรฐานต่อ 1 ตัวอย่าง จากนั้นส่ง JSON ไปสร้างโมเดล LSTM
              </p>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-[1fr_380px] gap-5">
          {/* Camera Panel */}
          <div className="relative bg-black rounded-3xl overflow-hidden shadow-xl" style={{ minHeight: 360 }}>
            {(isLoadingModel) && (
              <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
                <div className="text-center space-y-4">
                  <Loader2 className="h-10 w-10 animate-spin text-white mx-auto" />
                  <p className="text-white/80 font-black text-xs uppercase tracking-widest">Loading MediaPipe Hands...</p>
                </div>
              </div>
            )}

            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover scale-x-[-1]" />
            <canvas ref={canvasRef} width={640} height={360} className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-x-[-1]" />

            {/* Collecting overlay */}
            <AnimatePresence>
              {isCollecting && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 ring-4 ring-pink-500/60 ring-inset rounded-3xl pointer-events-none"
                >
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-pink-500 text-white rounded-full text-xs font-black flex items-center gap-2">
                    <div className="h-2 w-2 bg-white rounded-full animate-pulse" />
                    กำลังอัด {frameCount}/{MAX_CAPTURE_FRAMES} เฟรม
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom controls */}
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3">
              <select
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                className="flex-1 h-11 rounded-xl bg-white/15 backdrop-blur-xl border border-white/20 text-white text-sm font-bold px-4 appearance-none cursor-pointer"
                style={{ backgroundImage: "url('data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"white\" stroke-width=\"3\"><path d=\"m6 9 6 6 6-6\"/></svg>')", backgroundRepeat: "no-repeat", backgroundPosition: "right 12px center" }}
              >
                <option value="" className="text-slate-800">เลือกคลาสท่ามือ...</option>
                {GESTURE_CLASSES.map(cls => (
                  <option key={cls} value={cls} className="text-slate-800">
                    {cls} ({progress[cls] || 0}/{SAMPLES_PER_CLASS})
                  </option>
                ))}
              </select>

              {isCollecting ? (
                <button onClick={stopCollecting} className="h-11 px-5 rounded-xl bg-red-500 text-white font-black text-xs flex items-center gap-2 hover:bg-red-600 transition">
                  <Square className="h-3.5 w-3.5 fill-white" /> หยุด
                </button>
              ) : (
                <button
                  onClick={startCollecting}
                  disabled={!selectedClass || (progress[selectedClass] || 0) >= SAMPLES_PER_CLASS || isLoadingModel}
                  className="h-11 px-5 rounded-xl bg-pink-500 text-white font-black text-xs flex items-center gap-2 hover:bg-pink-600 transition disabled:opacity-40"
                >
                  <Camera className="h-3.5 w-3.5" /> เริ่มอัดท่า
                </button>
              )}
            </div>
          </div>

          {/* Gesture Class Progress List */}
          <div className="bg-white border border-slate-100 rounded-3xl p-4 shadow-sm flex flex-col">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">ความคืบหน้ารายคลาส</h3>
            <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[320px] pr-1">
              {GESTURE_CLASSES.map(cls => {
                const count = progress[cls] || 0;
                const pct = Math.round((count / SAMPLES_PER_CLASS) * 100);
                const isComplete = count >= SAMPLES_PER_CLASS;
                const isActive = selectedClass === cls;

                return (
                  <div
                    key={cls}
                    onClick={() => setSelectedClass(cls)}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border",
                      isActive ? "border-pink-300 bg-pink-50/50" : "border-transparent hover:bg-slate-50",
                      isComplete && "border-emerald-200 bg-emerald-50/30"
                    )}
                  >
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteClassData(cls); }}
                      className="h-6 w-6 rounded-lg flex items-center justify-center hover:bg-red-100 transition opacity-40 hover:opacity-100 flex-shrink-0"
                      title={`ลบข้อมูล ${cls}`}
                    >
                      <Trash2 className="h-3 w-3 text-red-400" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-black text-slate-700 truncate">{cls}</span>
                        <span className="text-[10px] font-black text-slate-400">{count}/{SAMPLES_PER_CLASS}</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div
                          className={cn("h-full rounded-full", isComplete ? "bg-emerald-400" : "bg-pink-400")}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </div>
                    </div>
                    {isComplete ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400 flex-shrink-0" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-200 flex-shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <p className="font-black text-slate-800">เก็บข้อมูลเสร็จแล้วค่อยเทรนในเครื่อง</p>
              <p className="mt-1">กด “ส่งออก dataset” ด้านบน แล้วใช้คำสั่ง local ด้านล่าง ระบบจะไม่เทรนผ่านเว็บ</p>
            </div>
          </div>
        </div>

        {/* Status & Logs */}
        <AnimatePresence>
          {statusMsg && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-4 p-3 bg-white border border-slate-100 rounded-xl shadow-sm"
            >
              <p className="text-xs font-bold text-slate-700">{statusMsg}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-slate-100">
          <p className="text-sm font-black">เทรนโมเดลในเครื่อง</p>
          <p className="mt-1 text-xs text-slate-300">ส่งออก dataset แล้ววางไว้ที่ <code>training/data/dataset.json</code></p>
          <pre className="mt-3 overflow-x-auto text-[11px] leading-relaxed text-emerald-300">{`training/.venv/bin/python training/train_from_json.py
training/.venv/bin/python training/convert_model.py`}</pre>
        </div>

        {/* Instructions */}
        <div className="mt-8 grid sm:grid-cols-3 gap-3">
          {[
            { step: "1", title: "อัดท่าจนจบ", desc: "เลือกคลาส กดเริ่มอัด ทำท่าตั้งแต่ต้นจนจบจริง แล้วกดหยุด ระบบจะย่อทั้งท่าเป็น 30 เฟรม", color: "oklch(0.7 0.12 350)" },
            { step: "2", title: "เทรนโมเดล", desc: "เมื่อมีข้อมูลอย่างน้อย 2 คลาส กดเริ่มเทรน ระบบจะส่ง landmark JSON ให้ Python สร้าง LSTM", color: "oklch(0.7 0.10 180)" },
            { step: "3", title: "ใช้งานจริง", desc: "ไปที่หน้าแปลภาษามือ เลือกโหมด On-Device AI เพื่อใช้โมเดลที่เทรนแล้ว", color: "oklch(0.82 0.12 80)" },
          ].map((s, i) => (
            <div key={s.step} className="p-4 bg-white border border-slate-100 rounded-2xl flex gap-3">
              <div className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${s.color}20`, color: s.color }}>
                <span className="text-sm font-black">{s.step}</span>
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-800 mb-0.5">{s.title}</h4>
                <p className="text-[11px] font-medium text-slate-500 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
