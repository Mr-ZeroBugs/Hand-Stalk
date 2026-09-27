import { useEffect, useState, useRef, useCallback } from "react";
import * as tf from "@tensorflow/tfjs";
import { loadGestureModel } from "@/lib/gestureModelLoader";
import { extractHandFeatures } from "@/lib/handFeatures";
import { assessGestureWindow, GESTURE_WINDOW_FRAMES } from "@/lib/gestureWindow";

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
const CONFIDENCE_THRESHOLD = 0.85;   // Minimum softmax confidence to consider
const VOTE_WINDOW = 8;            // Sliding-window size for majority vote
const VOTE_RATIO = 0.75;         // Fraction of window that must agree
const COOLDOWN_MS = 800;          // Minimum ms between emitting the same gesture
const HOLD_MS = 500;          // How long to keep currentGesture after hand leaves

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

    // ── Refs ───────────────────────────────────────────────────────────────
    /** Rolling 30-frame feature buffer fed to LSTM */
    const bufferRef = useRef<number[][]>([]);
    const windowTimesRef = useRef<number[]>([]);
    /** Skip counter so we infer every 2nd frame (~15 Hz at 30fps) */
    const frameSkipRef = useRef<number>(0);
    /** Sliding window of recent raw predictions for majority voting */
    const voteWindowRef = useRef<string[]>([]);
    /** Last gesture that was emitted (for cooldown dedup) */
    const lastEmittedRef = useRef<string | null>(null);
    /** Timestamp of last emission (for cooldown) */
    const lastEmittedTimeRef = useRef<number>(0);
    /** Timer that clears currentGesture a short while after hand leaves */
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // ── Cleanup on unmount ─────────────────────────────────────────────────
    useEffect(() => {
        return () => {
            if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
        };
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
                const [loadedModel, labelsRes] = await Promise.all([
                    loadGestureModel("/models/gesture_lstm/model.json"),
                    fetch("/models/gesture_lstm/labels.json", { cache: "no-store" }),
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
                    setModel(loadedModel);
                    setActions(loadedActions);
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

        if (!hasHand) {
            // Hand left frame: flush buffer & vote window so the *next* gesture
            // starts clean (prevents buffer contamination / label bleeding).
            bufferRef.current = [];
            windowTimesRef.current = [];
            frameSkipRef.current = 0;
            voteWindowRef.current = [];
            setIsHandPresent(false);

            // Keep currentGesture visible briefly so Translate.tsx has time to
            // pick it up before we clear it.
            if (lastEmittedRef.current && !holdTimerRef.current) {
                holdTimerRef.current = setTimeout(() => {
                    setCurrentGesture(null);
                    setConfidence(0);
                    lastEmittedRef.current = null;
                    holdTimerRef.current = null;
                }, HOLD_MS);
            }
            return;
        }

        // Hand is visible — cancel any pending hold-clear timer
        setIsHandPresent(true);
        if (holdTimerRef.current) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
        }

        // 2. Extract & wrist-relative-normalize landmarks → flat feature vector
        const frame = extractHandFeatures(results);

        // 3. Maintain rolling 30-frame buffer
        bufferRef.current.push(frame);
        windowTimesRef.current.push(performance.now());
        if (bufferRef.current.length > SEQUENCE_LENGTH) {
            bufferRef.current.shift();
            windowTimesRef.current.shift();
        }

        const windowStatus = assessGestureWindow(windowTimesRef.current);
        if (windowStatus === "too-slow") {
            bufferRef.current = [frame];
            windowTimesRef.current = [performance.now()];
            voteWindowRef.current = [];
            return;
        }
        if (windowStatus !== "ready") return;

        // 4. Run inference every 2nd frame once buffer is full (~15 Hz)
        frameSkipRef.current++;
        if (frameSkipRef.current < 2) return;
        frameSkipRef.current = 0;

        tf.tidy(() => {
            const input = tf.tensor3d([bufferRef.current], [1, SEQUENCE_LENGTH, NUM_FEATURES]);
            const probs = (model.predict(input) as tf.Tensor).dataSync();

            // Find argmax
            let maxIdx = 0;
            let maxProb = 0;
            for (let i = 0; i < probs.length; i++) {
                if (probs[i] > maxProb) { maxProb = probs[i]; maxIdx = i; }
            }

            const predicted = actions[maxIdx] ?? null;
            const idleLabel = actions.includes("ปกติ") ? "ปกติ" : null;

            // Do not let a temporarily disabled label enter the vote window or
            // remain visible from a previous prediction.
            if (predicted && SUPPRESSED_GESTURES.has(predicted)) {
                voteWindowRef.current = [];
                setCurrentGesture(null);
                setConfidence(0);
                return;
            }

            // 5. Sliding-window majority vote (filters out mid-sign transition noise)
            if (predicted) {
                voteWindowRef.current.push(predicted);
                if (voteWindowRef.current.length > VOTE_WINDOW) voteWindowRef.current.shift();
            }

            if (maxProb < 0.5) {
                // Very uncertain → clear vote window so noise doesn't accumulate
                voteWindowRef.current = [];
                return;
            }

            const votes: Record<string, number> = {};
            for (const g of voteWindowRef.current) votes[g] = (votes[g] ?? 0) + 1;

            let majorityLabel = idleLabel;
            let topVotes = 0;
            for (const [g, c] of Object.entries(votes)) {
                if (c > topVotes) { topVotes = c; majorityLabel = g; }
            }

            const voteRatio = voteWindowRef.current.length > 0
                ? topVotes / voteWindowRef.current.length
                : 0;

            // 6. Emit only when consensus + confidence + cooldown all pass
            if (
                majorityLabel &&
                majorityLabel !== idleLabel &&
                maxProb >= CONFIDENCE_THRESHOLD &&
                voteRatio >= VOTE_RATIO
            ) {
                const now = Date.now();
                const sameCooldown = majorityLabel === lastEmittedRef.current &&
                    now - lastEmittedTimeRef.current < COOLDOWN_MS;

                if (!sameCooldown) {
                    lastEmittedRef.current = majorityLabel;
                    lastEmittedTimeRef.current = now;
                    setCurrentGesture(majorityLabel);
                    setConfidence(maxProb);
                }
            }
        });
    }, [model, actions, isActive]);

    // ── resetBuffer: called by Translate.tsx after commit ─────────────────
    // Flushes LSTM buffer, vote window, and gesture state so the next sign
    // starts from a completely clean slate (prevents label bleeding).
    const resetBuffer = useCallback(() => {
        bufferRef.current = [];
        windowTimesRef.current = [];
        frameSkipRef.current = 0;
        voteWindowRef.current = [];
        lastEmittedRef.current = null;
        if (holdTimerRef.current) {
            clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
        }
        setCurrentGesture(null);
        setConfidence(0);
    }, []);

    return {
        classifyFrame,
        currentGesture,
        confidence,
        isHandPresent,
        isModelLoaded,
        isLoading,
        loadError,
        resetBuffer,
    };
}
