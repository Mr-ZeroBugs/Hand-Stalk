import { useState, useEffect, useRef, useCallback } from "react";

interface UseKeywordAccumulatorProps {
    targetLanguage?: string;
    onRestructureComplete?: (text: string) => void;
}

export function useKeywordAccumulator({
    targetLanguage = "Thai",
    onRestructureComplete
}: UseKeywordAccumulatorProps = {}) {
    const [keywords, setKeywords] = useState<string[]>([]);
    const [isRestructuring, setIsRestructuring] = useState(false);
    const [restructuredText, setRestructuredText] = useState("");
    const [error, setError] = useState<string | null>(null);

    const lastKeywordTimeRef = useRef<number>(0);
    const KEYWORD_COOLDOWN_MS = 800; // กัน spam keyword ซ้ำ太快

    const clearKeywords = useCallback(() => {
        setKeywords([]);
        setRestructuredText("");
        setError(null);
    }, []);

    const removeKeyword = useCallback((indexToRemove: number) => {
        setKeywords((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    }, []);

    const addKeyword = useCallback((keyword: string) => {
        if (!keyword || keyword === "idle") return;

        const now = Date.now();
        if (now - lastKeywordTimeRef.current < KEYWORD_COOLDOWN_MS) return;
        lastKeywordTimeRef.current = now;

        setKeywords((prev) => {
            // Avoid duplicates at the end of the list
            if (prev.length > 0 && prev[prev.length - 1] === keyword) {
                return prev;
            }
            return [...prev, keyword];
        });
    }, []);

    // Function to trigger REST API call to restructure keywords
    const restructure = useCallback(async (currentKeywords = keywords) => {
        if (currentKeywords.length === 0) return;
        
        setIsRestructuring(true);
        setError(null);
        
        try {
            console.log("Restructuring keywords:", currentKeywords);
            const response = await fetch("/api/restructure", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    keywords: currentKeywords,
                    targetLanguage
                })
            });

            if (!response.ok) {
                throw new Error("Restructuring API failed");
            }

            const data = await response.json();
            if (data.success) {
                const finalSentence = data.sentence || "";
                setRestructuredText(finalSentence);
                if (onRestructureComplete) {
                    onRestructureComplete(finalSentence);
                }
            } else {
                throw new Error(data.error || "Failed to restructure");
            }
        } catch (err: any) {
            console.error("Restructure error:", err);
            setError(err.message || "Failed to connect to the server");
        } finally {
            setIsRestructuring(false);
            // Clear keywords after restructuring
            setKeywords([]);
        }
    }, [keywords, targetLanguage, onRestructureComplete]);

    return {
        keywords,
        isRestructuring,
        restructuredText,
        error,
        addKeyword,
        removeKeyword,
        clearKeywords,
        restructure,
    };
}