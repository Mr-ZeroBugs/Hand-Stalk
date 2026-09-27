import { useEffect, useRef, useState, useCallback } from "react";
import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { nextDetectionIntervalMs } from "@/lib/detectionCadence";

export function useHandDetection(enabled: boolean = true) {
    const [landmarker, setLandmarker] = useState<HandLandmarker | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const lastDetectionTimeRef = useRef(0);
    const detectionDurationRef = useRef(0);
    const lastVideoTimeRef = useRef(-1);
    const lastResultRef = useRef<ReturnType<HandLandmarker["detectForVideo"]> | null>(null);

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        async function init() {
            setIsLoading(true);
            setError(null);
            try {
                const vision = await FilesetResolver.forVisionTasks(
                    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
                );
                const options = {
                    baseOptions: {
                        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                        delegate: "GPU" as const,
                    },
                    runningMode: "VIDEO" as const,
                    numHands: 2,
                };
                let hl: HandLandmarker;
                try {
                    hl = await HandLandmarker.createFromOptions(vision, options);
                } catch {
                    hl = await HandLandmarker.createFromOptions(vision, {
                        ...options,
                        baseOptions: { ...options.baseOptions, delegate: "CPU" },
                    });
                }
                if (cancelled) hl.close();
                else setLandmarker(hl);
            } catch (err) {
                console.error("Failed to load HandLandmarker:", err);
                if (!cancelled) setError("โหลดระบบตรวจจับมือไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตและลองเปิดกล้องใหม่");
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }
        init();
        return () => {
            cancelled = true;
            setLandmarker(current => {
                current?.close();
                return null;
            });
            lastResultRef.current = null;
            lastVideoTimeRef.current = -1;
            lastDetectionTimeRef.current = 0;
            detectionDurationRef.current = 0;
        };
    }, [enabled]);

    const detectWithFreshness = useCallback((video: HTMLVideoElement) => {
        if (!landmarker || video.readyState < 2) return { results: null, isFresh: false };

        const now = performance.now();
        const minDetectionIntervalMs = nextDetectionIntervalMs(detectionDurationRef.current);

        if (video.currentTime === lastVideoTimeRef.current) {
            return { results: lastResultRef.current, isFresh: false };
        }

        if (now - lastDetectionTimeRef.current < minDetectionIntervalMs) {
            return { results: lastResultRef.current, isFresh: false };
        }

        lastVideoTimeRef.current = video.currentTime;
        lastDetectionTimeRef.current = now;
        lastResultRef.current = landmarker.detectForVideo(video, now);
        const duration = performance.now() - now;
        detectionDurationRef.current = detectionDurationRef.current === 0
            ? duration : detectionDurationRef.current * 0.7 + duration * 0.3;

        return { results: lastResultRef.current, isFresh: true };
    }, [landmarker]);

    return { landmarker, isLoading, error, detectWithFreshness };
}
