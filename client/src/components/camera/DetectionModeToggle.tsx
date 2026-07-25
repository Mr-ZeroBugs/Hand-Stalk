import { Cloud, Cpu } from "lucide-react";
import { cn } from "@/lib/utils";

interface DetectionModeToggleProps {
    mode: "cloud" | "local";
    onChange: (mode: "cloud" | "local") => void;
    isLocalDisabled?: boolean;
}

export function DetectionModeToggle({
    mode,
    onChange,
    isLocalDisabled = false
}: DetectionModeToggleProps) {
    return (
        <div className="inline-flex rounded-2xl border border-white/10 bg-black/40 p-1 backdrop-blur-xl">
            <button
                type="button"
                onClick={() => onChange("cloud")}
                className={cn(
                    "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all",
                    mode === "cloud"
                        ? "bg-orange-500 text-white shadow-[0_0_12px_rgba(249,115,22,0.4)]"
                        : "text-white/60 hover:text-white"
                )}
            >
                <Cloud className="h-3.5 w-3.5" />
                <span>Cloud Mode</span>
            </button>
            <button
                type="button"
                disabled={isLocalDisabled}
                onClick={() => onChange("local")}
                className={cn(
                    "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all",
                    isLocalDisabled && "opacity-40 cursor-not-allowed",
                    mode === "local"
                        ? "bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.4)]"
                        : "text-white/60 hover:text-white"
                )}
            >
                <Cpu className="h-3.5 w-3.5" />
                <span>On-Device AI</span>
            </button>
        </div>
    );
}
