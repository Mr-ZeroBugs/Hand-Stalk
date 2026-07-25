import { useCallback } from "react";

export type SpeechConfig = {
    gender: "male" | "female";
    ageRange: "children" | "young" | "elderly";
    emotion: "neutral" | "happy" | "sad" | "angry" | "fearful";
};

export function useTextToSpeech() {
    const speak = useCallback(async (text: string, config?: SpeechConfig, lang: string = "th-TH") => {
        if (!text) return;

        try {
            // Request high-quality Edge speech from backend
            const response = await fetch("/api/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text,
                    gender: config?.gender || "female",
                    ageRange: config?.ageRange || "young",
                    emotion: config?.emotion || "neutral"
                })
            });

            if (!response.ok) throw new Error("Failed to fetch audio stream");

            const blob = await response.blob();
            const audioUrl = URL.createObjectURL(blob);
            const audio = new Audio(audioUrl);

            // Clean up to prevent memory leak
            audio.onended = () => {
                URL.revokeObjectURL(audioUrl);
            };

            await audio.play();
        } catch (error) {
            console.error("TextToSpeech API error, falling back to Web Speech:", error);

            // Graceful fallback to default browser synthesis
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(text);
                utterance.lang = lang;

                let pitch = 1.0;
                let rate = 1.0;

                if (config) {
                    if (config.gender === "male") {
                        pitch = 0.85;
                    } else if (config.gender === "female") {
                        pitch = 1.15;
                    }

                    if (config.ageRange === "children") {
                        pitch *= 1.35;
                        rate = 1.15;
                    } else if (config.ageRange === "elderly") {
                        pitch *= 0.8;
                        rate = 0.8;
                    }
                }

                utterance.pitch = Math.max(0.5, Math.min(2.0, pitch));
                utterance.rate = Math.max(0.5, Math.min(2.0, rate));

                window.speechSynthesis.speak(utterance);
            }
        }
    }, []);

    return { speak };
}

