import { useEffect, useState, useRef, useCallback } from "react";
import * as tf from "@tensorflow/tfjs";
import { loadGestureModel } from "@/lib/gestureModelLoader";
import { extractAbsoluteHandFeatures, extractHandFeatures } from "@/lib/handFeatures";
import { assessGestureWindow, GESTURE_WINDOW_FRAMES } from "@/lib/gestureWindow";
import { createSignDecisionGate } from "@/lib/signDecision";
import { MAX_SIGN_DURATION_MS, MAX_SIGN_FRAMES, prepareSignClip, type CapturedSignFrame } from "@/lib/signClip";

// ─── Constants ────────────────────────────────────────────────────────────────
const FALLBACK_ACTIONS = [
    'เจ็บ', 'ปวดหัว', 'ปวดท้อง', 'แน่นหน้าอก', 'ไข้', 'เลือดออก', 'เป็นลม',
    'กิน', 'น้ำ', 'ยา', 'แพ้ยา', 'ฉีดยา', 'ดีขึ้น',
    'ช่วยด้วย', 'ห้องน้ำ', 'ไป', 'โรงพยาบาล', 'หมอ', 'อุบัติเหตุ',
    'สวัสดี', 'ขอบคุณ', 'เอา', 'ไม่เอา', 'ใช่', 'ไม่ใช่', 'ที่ไหน',
    'ตรงนี้', 'ขอโทษ', 'ไม่เข้าใจ', 'ปกติ'
];

const SEQUENCE_LENGTH = GESTURE_WINDOW_FRAMES;
const NUM_FEATURES = 126;          // 21 landmarks × 3 coords × 2 hands

// Keep model labels intact (its output dimension depends on them), while
// temporarily suppressing labels that are not ready to be shown to users.
const SUPPRESSED_GESTURES = new Set(["โรงพยาบาล"]);

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useGestureClassifier(isActive: boolean = true) {

    // ── State ──────────────────────────────────────────────────────────────
    const [model, setModel] = useState<tf.LayersModel | null>(null);
    const [actions, setActions] = useState<string[]>(FALLBACK_ACTIONS);
    const [isModelLoaded, setIsModelLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [currentGesture, setCurrentGesture] = useState<string | null>(null);
    const [confidence, setConfidence] = useState<number>(0);
    const [isHandPresent, setIsHandPresent] = useState(false);
    const [confirmedGesture, setConfirmedGesture] = useState<{ id: number; text: string } | null>(null);
    const [captureProtocol, setCaptureProtocol] = useState("legacy-unknown");

    // ── Refs ───────────────────────────────────────────────────────────────
    /** Rolling 30-frame feature buffer fed to LSTM */
    const bufferRef = useRef<number[][]>([]);
    const windowTimesRef = useRef<number[]>([]);
    const segmentFramesRef = useRef<CapturedSignFrame[]>([]);
    const missingSinceRef = useRef<number | null>(null);
    const segmentTooLongRef = useRef(false);
    /** Skip counter so we infer every 2nd frame (~15 Hz at 30fps) */
    const frameSkipRef = useRef<number>(0);
    const decisionGateRef = useRef(createSignDecisionGate());
    const confirmationIdRef = useRef(0);

    const emitConfirmed = useCallback((word: string) => {
        confirmationIdRef.current++;
        setConfirmedGesture({ id: confirmationIdRef.current, text: word });
    }, []);

    // ── Load TF.js model ───────────────────────────────────────────────────
    useEffect(() => {
        if (!isActive || model) {
            setIsLoading(false);
            return;
        }
        let isMounted = true;

        async function loadModel() {
            try {
                setIsLoading(true);
                setLoadError(null);
                const [loadedModel, labelsRes, metadataRes] = await Promise.all([
                    loadGestureModel("/models/gesture_lstm/model.json"),
                    fetch("/models/gesture_lstm/labels.json", { cache: "no-store" }),
                    fetch("/models/gesture_lstm/capture_metadata.json", { cache: "no-store" }),
                ]);

                const loadedActions: string[] = labelsRes.ok
                    ? await labelsRes.json()
                    : FALLBACK_ACTIONS;

                if (!Array.isArray(loadedActions) || loadedActions.length === 0) {
                    throw new Error("Gesture labels file is empty or invalid.");
                }

                const outputShape = loadedModel.outputs[0].shape;
                const outputClasses = outputShape[outputShape.length - 1];
                if (outputClasses && outputClasses !== loadedActions.length) {
                    throw new Error(
                        `Model output size (${outputClasses}) ≠ labels count (${loadedActions.length}). Re-run convert_model.py.`
                    );
                }

                if (isMounted) {
                    const metadata = metadataRes.ok ? await metadataRes.json().catch(() => null) : null;
                    const protocol = metadata?.captureProtocol === "segmented-30-v3"
                        ? "segmented-30-v3" : "legacy-unknown";
                    setModel(loadedModel);
                    setActions(loadedActions);
                    setCaptureProtocol(protocol);
                    setIsModelLoaded(true);
                    console.log("[GestureClassifier] Model loaded:", loadedActions.length, "classes");
                }
            } catch (err) {
                console.error("[GestureClassifier] Load failed:", err);
                if (isMounted) {
                    setLoadError(err instanceof Error ? err.message : "Failed to load gesture model");
                }
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }

        loadModel();
        return () => { isMounted = false; };
    }, [isActive, model]);

    // ── Core: classify one MediaPipe result frame ──────────────────────────
    const classifyFrame = useCallback((results: any) => {
        if (!isActive || !model) return;

        // 1. Detect hand presence
        const hasHand =
            results?.landmarks &&
            results.landmarks.length > 0 &&
            results.landmarks.some((hand: any[]) =>
                hand.some((lm: any) => Math.abs(lm.x) > 0.001 || Math.abs(lm.y) > 0.001)
            );

        const now = performance.now();
        if (!hasHand) {
            missingSinceRef.current ??= now;
            const decision = decisionGateRef.current.observe({
                label: null, confidence: 0, margin: 0,
                handPresent: false, atMs: now,
            });
            setCurrentGesture(decision.preview);
            setConfidence(decision.confidence);
            if (decision.commit) emitConfirmed(decision.commit);
            if (captureProtocol !== "segmented-30-v3" || now - missingSinceRef.current >= 300) {
                // A completed hand gap separates this segment from the next.
                bufferRef.current = [];
                windowTimesRef.current = [];
                segmentFramesRef.current = [];
                segmentTooLongRef.current = false;
                frameSkipRef.current = 0;
            }
            setIsHandPresent(false);
            return;
        }

        missingSinceRef.current = null;
        setIsHandPresent(true);

        // 2. Extract & wrist-relative-normalize landmarks → flat feature vector
        const frame = extractHandFeatures(results);

        // 3. Maintain rolling 30-frame buffer
        let modelFrames: number[][];
        if (captureProtocol === "segmented-30-v3") {
            if (segmentTooLongRef.current) return;
            segmentFramesRef.current.push({
                atMs: now, relative: frame, absolute: extractAbsoluteHandFeatures(results),
            });
            if (segmentFramesRef.current.length > MAX_SIGN_FRAMES ||
                now - segmentFramesRef.current[0].atMs > MAX_SIGN_DURATION_MS) {
                segmentTooLongRef.current = true;
                decisionGateRef.current.reset();
                setCurrentGesture(null);
                setConfidence(0);
                return;
            }
            const prepared = prepareSignClip(segmentFramesRef.current);
            if (!prepared.ok) return;
            modelFrames = prepared.clip.landmarks;
        } else {
            // Existing deployed weights were trained on fixed 30-frame windows.
            bufferRef.current.push(frame);
            windowTimesRef.current.push(now);
            if (bufferRef.current.length > SEQUENCE_LENGTH) {
                bufferRef.current.shift();
                windowTimesRef.current.shift();
            }
            const windowStatus = assessGestureWindow(windowTimesRef.current);
            if (windowStatus === "too-slow") {
                bufferRef.current = [frame];
                windowTimesRef.current = [now];
                decisionGateRef.current.reset();
                setCurrentGesture(null);
                setConfidence(0);
                return;
            }
            if (windowStatus !== "ready") return;
            modelFrames = bufferRef.current;
        }

        // 4. Run inference every 2nd frame once buffer is full (~15 Hz)
        frameSkipRef.current++;
        if (frameSkipRef.current < 2) return;
        frameSkipRef.current = 0;

        tf.tidy(() => {
            const input = tf.tensor3d([modelFrames], [1, SEQUENCE_LENGTH, NUM_FEATURES]);
            const probs = (model.predict(input) as tf.Tensor).dataSync();

            // Find argmax
            let maxIdx = 0;
            let maxProb = 0;
            for (let i = 0; i < probs.length; i++) {
                if (probs[i] > maxProb) { maxProb = probs[i]; maxIdx = i; }
            }

            let secondProb = 0;
            for (let i = 0; i < probs.length; i++) {
                if (i !== maxIdx && probs[i] > secondProb) secondProb = probs[i];
            }
            const predicted = actions[maxIdx] ?? null;
            const decision = decisionGateRef.current.observe({
                label: predicted && !SUPPRESSED_GESTURES.has(predicted) ? predicted : null,
                confidence: maxProb,
                margin: maxProb - secondProb,
                handPresent: true,
                atMs: now,
            });
            setCurrentGesture(decision.preview);
            setConfidence(decision.confidence);
            if (decision.commit) emitConfirmed(decision.commit);
        });
    }, [model, actions, isActive, emitConfirmed, captureProtocol]);

    // Flush both protocol buffers when translation mode changes.
    const resetBuffer = useCallback(() => {
        bufferRef.current = [];
        windowTimesRef.current = [];
        segmentFramesRef.current = [];
        segmentTooLongRef.current = false;
        missingSinceRef.current = null;
        frameSkipRef.current = 0;
        decisionGateRef.current.reset();
        setCurrentGesture(null);
        setConfidence(0);
    }, []);

    const confirmGesture = useCallback(() => {
        const word = decisionGateRef.current.confirm();
        if (word) {
            // Manual confirmation is also a segment boundary, even if hands
            // remain visible. Keep the gate lock to prevent duplicate words.
            bufferRef.current = [];
            windowTimesRef.current = [];
            segmentFramesRef.current = [];
            segmentTooLongRef.current = false;
            frameSkipRef.current = 0;
            setCurrentGesture(null);
            setConfidence(0);
            emitConfirmed(word);
        }
    }, [emitConfirmed]);

    return {
        classifyFrame,
        currentGesture,
        confirmedGesture,
        confidence,
        isHandPresent,
        isModelLoaded,
        isLoading,
        loadError,
        captureProtocol,
        resetBuffer,
        confirmGesture,
    };
}
