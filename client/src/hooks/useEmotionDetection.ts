import { useCallback, useRef, useState } from "react";
import * as faceapi from "@vladmandic/face-api";

export type EmotionType = "neutral" | "happy" | "sad" | "angry" | "fearful" | "disgusted" | "surprised";

export type FaceProfile = {
    emotion: EmotionType;
    emotionConfidence: number;
    gender: "male" | "female";
    age: number;
};

let modelsLoaded = false;

async function ensureModelsLoaded() {
    if (modelsLoaded) return;
    const MODEL_URL = "/models";
    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL),
    ]);
    modelsLoaded = true;
}

export function useEmotionDetection() {
    const [isLoadingModels, setIsLoadingModels] = useState(false);
    const [faceProfile, setFaceProfile] = useState<FaceProfile | null>(null);
    const [isDetecting, setIsDetecting] = useState(false);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Single-shot: detect once from a video element
    const detectOnce = useCallback(async (video: HTMLVideoElement): Promise<FaceProfile | null> => {
        if (isDetecting) return null;
        setIsDetecting(true);

        try {
            setIsLoadingModels(true);
            await ensureModelsLoaded();
            setIsLoadingModels(false);

            const result = await faceapi
                .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }))
                .withFaceExpressions()
                .withAgeAndGender();

            if (!result) {
                setIsDetecting(false);
                return null;
            }

            // Find dominant emotion
            const expressions = result.expressions;
            const dominant = Object.entries(expressions).reduce<[string, number]>(
                (best, [expr, conf]) => (conf > best[1] ? [expr, conf] : best),
                ["neutral", 0]
            );

            const profile: FaceProfile = {
                emotion: dominant[0] as EmotionType,
                emotionConfidence: dominant[1],
                gender: result.gender === "male" ? "male" : "female",
                age: Math.round(result.age),
            };

            setFaceProfile(profile);
            setIsDetecting(false);
            return profile;
        } catch (err) {
            console.error("Face detection error:", err);
            setIsLoadingModels(false);
            setIsDetecting(false);
            return null;
        }
    }, [isDetecting]);

    // Continuous: detect every N ms (for real-time emotion updates)
    const startContinuous = useCallback((video: HTMLVideoElement, intervalMs = 2500) => {
        if (intervalRef.current) return;

        const run = async () => {
            if (!video || video.readyState < 2) return;
            try {
                await ensureModelsLoaded();
                const result = await faceapi
                    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.4 }))
                    .withFaceExpressions()
                    .withAgeAndGender();

                if (result) {
                    const expressions = result.expressions;
                    const dominant = Object.entries(expressions).reduce<[string, number]>(
                        (best, [expr, conf]) => (conf > best[1] ? [expr, conf] : best),
                        ["neutral", 0]
                    );
                    setFaceProfile({
                        emotion: dominant[0] as EmotionType,
                        emotionConfidence: dominant[1],
                        gender: result.gender === "male" ? "male" : "female",
                        age: Math.round(result.age),
                    });
                }
            } catch {
                // Silently ignore mid-stream errors
            }
        };

        ensureModelsLoaded().then(() => {
            intervalRef.current = setInterval(run, intervalMs);
        });
    }, []);

    const stopContinuous = useCallback(() => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }, []);

    return {
        detectOnce,
        startContinuous,
        stopContinuous,
        faceProfile,
        isDetecting,
        isLoadingModels,
    };
}
