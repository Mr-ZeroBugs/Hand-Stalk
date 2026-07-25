import { X, Trash2, Sparkles, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface KeywordBarProps {
    keywords: string[];
    onRemoveKeyword: (index: number) => void;
    onClear: () => void;
    onSubmit: () => void;
    isRestructuring: boolean;
}

export function KeywordBar({
    keywords,
    onRemoveKeyword,
    onClear,
    onSubmit,
    isRestructuring
}: KeywordBarProps) {
    if (keywords.length === 0 && !isRestructuring) return null;

    return (
        <div className="rounded-[24px] border border-white/10 bg-black/40 p-4 shadow-2xl backdrop-blur-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/8 pb-2.5 mb-3">
                <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-sky-400 animate-pulse" />
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-sky-300">
                        ท่าทางที่ตรวจพบ (Detected Gestures)
                    </p>
                </div>
                <div className="text-[9px] font-black text-white/40 uppercase tracking-widest">
                    {keywords.length} keywords
                </div>
            </div>

            {isRestructuring ? (
                <div className="flex items-center justify-center py-4 gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                    <span className="text-sm font-bold text-white/80 animate-pulse">กำลังแปลงท่าทางเป็นประโยคที่ถูกต้อง...</span>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    {/* Horizontal scrollable keyword list */}
                    <div className="flex flex-wrap gap-2 max-h-[120px] overflow-y-auto pr-1">
                        {keywords.map((kw, idx) => (
                            <div
                                key={`${kw}-${idx}`}
                                className="flex items-center gap-1.5 rounded-xl border border-sky-400/20 bg-sky-400/10 px-3 py-1.5 text-xs font-black text-sky-200 transition-all hover:bg-sky-400/20"
                            >
                                <span>{kw}</span>
                                <button
                                    type="button"
                                    onClick={() => onRemoveKeyword(idx)}
                                    className="rounded-full p-0.5 hover:bg-white/10 text-sky-300 hover:text-white"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Action buttons */}
                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={onClear}
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-[10px] font-black uppercase tracking-[0.15em] text-white/70 hover:bg-white/10 hover:text-white transition-all"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>ล้างทั้งหมด</span>
                        </button>
                        
                        <button
                            type="button"
                            onClick={onSubmit}
                            className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-[10px] font-black uppercase tracking-[0.15em] text-white hover:bg-sky-600 shadow-[0_0_15px_rgba(14,165,233,0.3)] transition-all"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>แปลผลเป็นประโยค</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
