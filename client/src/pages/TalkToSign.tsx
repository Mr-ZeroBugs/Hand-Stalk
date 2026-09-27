import { useState, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Search, Play, ChevronRight, Database, BookOpen, X,
    Globe, Loader2, AlertCircle, WifiOff
} from "lucide-react";

// ── Local bundled data ────────────────────────────────────────────────────────
const LOCAL_SIGN_DATA = [
    { word: "สวัสดี", category: "ทักทาย", video: "https://media.tenor.com/images/3a6933f7f896b02553754215d2a21156/tenor.gif", type: "image" as const },
    { word: "ขอบคุณ", category: "ทักทาย", video: "https://media.tenor.com/images/a3928827727101869877114777553313/tenor.gif", type: "image" as const },
    { word: "เจ็บ", category: "สุขภาพ", video: "/Hurt.mp4", type: "video" as const },
    { word: "ปวด", category: "สุขภาพ", video: "/Ache.mp4", type: "video" as const },
    { word: "กินยา", category: "สุขภาพ", video: "/Medicine.mp4", type: "video" as const },
    { word: "ขอดูยา", category: "สุขภาพ", video: "/drugpls.mp4", type: "video" as const },
    { word: "ดีขึ้น", category: "สุขภาพ", video: "/good.mp4", type: "video" as const },
    { word: "กินข้าว", category: "ชีวิตประจำวัน", video: "/Eat.mp4", type: "video" as const },
    { word: "ชื่ออะไร", category: "ทักทาย", video: "/Name.mp4", type: "video" as const },
    { word: "ช้าลง", category: "การสื่อสาร", video: "/Slow.mp4", type: "video" as const },
];

const CATEGORIES = ["ทั้งหมด", ...Array.from(new Set(LOCAL_SIGN_DATA.map((s) => s.category)))];
const EXPO = [0.16, 1, 0.3, 1] as const;

// ── Types ─────────────────────────────────────────────────────────────────────
type SignItem = {
    word: string;
    category: string;
    video: string;
    type: "video" | "image";
    source?: "local" | "spreadthesign";
};

type SearchState = "idle" | "loading" | "found" | "not-found" | "error";

// ── Component ─────────────────────────────────────────────────────────────────
export default function TalkToSign() {
    const [query, setQuery] = useState("");
    const [activeCategory, setActiveCategory] = useState("ทั้งหมด");
    const [preview, setPreview] = useState<SignItem | null>(null);
    const [searchState, setSearchState] = useState<SearchState>("idle");
    const [externalResult, setExternalResult] = useState<SignItem | null>(null);
    const [errorMsg, setErrorMsg] = useState("");
    const videoRef = useRef<HTMLVideoElement>(null);
    const searchRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Local filtered results
    const localResults = useMemo<SignItem[]>(() => {
        return LOCAL_SIGN_DATA.filter((s) => {
            const matchQuery = !query.trim() || s.word.includes(query.trim());
            const matchCategory = activeCategory === "ทั้งหมด" || s.category === activeCategory;
            return matchQuery && matchCategory;
        });
    }, [query, activeCategory]);

    // Debounced external search via /api/sign-search (Spreadthesign)
    const handleQueryChange = useCallback((val: string) => {
        setQuery(val);
        setExternalResult(null);
        setSearchState("idle");
        setErrorMsg("");

        if (searchRef.current) clearTimeout(searchRef.current);

        // Only call external API when local results are empty and query is meaningful
        if (val.trim().length < 2) return;

        searchRef.current = setTimeout(async () => {
            const localHit = LOCAL_SIGN_DATA.some((s) => s.word.includes(val.trim()));
            if (localHit) return; // local has it, skip external

            setSearchState("loading");
            try {
                const res = await fetch(`/api/sign-search?q=${encodeURIComponent(val.trim())}`);
                const data = await res.json();

                if (data.success && data.videoUrl) {
                    // Proxy the video through our backend to avoid CORS/403
                    const proxied = `/api/video-proxy?url=${encodeURIComponent(data.videoUrl)}`;
                    setExternalResult({
                        word: val.trim(),
                        category: "Spreadthesign",
                        video: proxied,
                        type: "video",
                        source: "spreadthesign",
                    });
                    setSearchState("found");
                } else {
                    setSearchState("not-found");
                    setErrorMsg(data.error || "ไม่พบคำศัพท์นี้");
                }
            } catch {
                setSearchState("error");
                setErrorMsg("ไม่สามารถเชื่อมต่อฐานข้อมูลภายนอกได้");
            }
        }, 600);
    }, []);

    const allResults: SignItem[] = [
        ...localResults,
        ...(externalResult ? [externalResult] : []),
    ];

    return (
        <div className="min-h-screen" style={{ background: "oklch(97.5% 0.003 222)" }}>

            {/* ── Sticky header ─────────────────────────────────────────────── */}
            <div
                className="sticky top-0 z-40 border-b"
                style={{
                    background: "oklch(99% 0.001 222 / 0.92)",
                    backdropFilter: "blur(16px)",
                    borderColor: "oklch(88% 0.005 222)",
                }}
            >
                <div className="max-w-5xl mx-auto px-5 sm:px-8 py-4 flex flex-col gap-3">

                    {/* Brand row */}
                    <div className="flex items-center gap-2">
                        <Database className="w-4 h-4" style={{ color: "oklch(52% 0.012 222)" }} />
                        <span className="text-[10px] font-black uppercase tracking-[0.24em]" style={{ color: "oklch(52% 0.012 222)" }}>
                            Sign Talk · คลังภาษามือไทย
                        </span>
                        <div className="ml-auto flex items-center gap-3">
                            {/* External source badge */}
                            <span className="flex items-center gap-1 text-[10px] font-bold" style={{ color: "oklch(62% 0.01 222)" }}>
                                <Globe className="w-3 h-3" />
                                + Spreadthesign DB
                            </span>
                            <span className="text-[10px] font-bold" style={{ color: "oklch(64% 0.007 222)" }}>
                                {LOCAL_SIGN_DATA.length} รายการในเครื่อง
                            </span>
                        </div>
                    </div>

                    {/* Search bar */}
                    <div className="relative">
                        {searchState === "loading" ? (
                            <Loader2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin pointer-events-none" style={{ color: "oklch(52% 0.012 222)" }} />
                        ) : (
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: "oklch(58% 0.008 222)" }} />
                        )}
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => handleQueryChange(e.target.value)}
                            placeholder="ค้นหาคำศัพท์ภาษามือ (ไทย / อังกฤษ)..."
                            className="w-full pl-11 pr-10 py-3 rounded-xl text-sm font-medium outline-none border transition-all"
                            style={{
                                background: "oklch(99% 0.001 222)",
                                borderColor: query ? "oklch(45% 0.012 222)" : "oklch(86% 0.005 222)",
                                color: "oklch(18% 0.01 222)",
                                boxShadow: query ? "0 0 0 3px oklch(45% 0.01 222 / 0.08)" : "none",
                            }}
                        />
                        {query && (
                            <button
                                onClick={() => { setQuery(""); setExternalResult(null); setSearchState("idle"); }}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full"
                                style={{ color: "oklch(56% 0.007 222)" }}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Category pills */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                        {CATEGORIES.map((cat) => (
                            <button
                                key={cat}
                                onClick={() => setActiveCategory(cat)}
                                className="flex-shrink-0 px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition-all"
                                style={{
                                    background: activeCategory === cat ? "oklch(18% 0.01 222)" : "oklch(93% 0.004 222)",
                                    color: activeCategory === cat ? "oklch(97% 0.003 222)" : "oklch(42% 0.007 222)",
                                }}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* ── Main ──────────────────────────────────────────────────────── */}
            <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8">

                {/* Result meta bar */}
                <div className="flex items-center justify-between mb-5">
                    <p className="text-xs font-bold" style={{ color: "oklch(56% 0.007 222)" }}>
                        {query
                            ? `ผลลัพธ์สำหรับ "${query}" — ${allResults.length} รายการ`
                            : `แสดง ${allResults.length} รายการ${activeCategory !== "ทั้งหมด" ? ` · ${activeCategory}` : ""}`}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: "oklch(66% 0.007 222)" }}>
                        <BookOpen className="w-3 h-3" />
                        ท่าทางมือไทย
                    </div>
                </div>

                {/* External search status banners */}
                <AnimatePresence>
                    {searchState === "loading" && (
                        <motion.div
                            key="loading"
                            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                            className="flex items-center gap-2.5 mb-4 px-4 py-3 rounded-xl border text-sm font-medium"
                            style={{ background: "oklch(96% 0.005 222)", borderColor: "oklch(86% 0.007 222)", color: "oklch(42% 0.01 222)" }}
                        >
                            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" style={{ color: "oklch(52% 0.012 222)" }} />
                            กำลังค้นหาใน Spreadthesign Database...
                        </motion.div>
                    )}
                    {searchState === "found" && externalResult && (
                        <motion.div
                            key="found"
                            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                            className="flex items-center gap-2.5 mb-4 px-4 py-3 rounded-xl border text-sm font-medium"
                            style={{ background: "oklch(96% 0.008 150)", borderColor: "oklch(82% 0.015 150)", color: "oklch(35% 0.02 150)" }}
                        >
                            <Globe className="w-4 h-4 flex-shrink-0" />
                            พบผลลัพธ์จาก Spreadthesign Database
                        </motion.div>
                    )}
                    {(searchState === "not-found" || searchState === "error") && (
                        <motion.div
                            key="err"
                            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                            className="flex items-center gap-2.5 mb-4 px-4 py-3 rounded-xl border text-sm font-medium"
                            style={{ background: "oklch(96.5% 0.006 30)", borderColor: "oklch(84% 0.012 30)", color: "oklch(40% 0.02 30)" }}
                        >
                            {searchState === "error" ? <WifiOff className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                            {errorMsg}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Results grid */}
                {allResults.length === 0 && searchState !== "loading" ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center py-24 gap-4">
                        <Search className="w-10 h-10" style={{ color: "oklch(78% 0.006 222)" }} />
                        <p className="text-sm font-medium" style={{ color: "oklch(56% 0.007 222)" }}>
                            ไม่พบคำศัพท์ "{query}" ในทั้งสองแหล่งข้อมูล
                        </p>
                    </motion.div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                        {allResults.map((item, i) => (
                            <motion.button
                                key={item.word + (item.source ?? "")}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.3, delay: i * 0.04, ease: EXPO }}
                                onClick={() => setPreview(item)}
                                className="group relative flex flex-col gap-2 p-4 rounded-xl border text-left transition-all"
                                style={{
                                    background: preview?.word === item.word ? "oklch(18% 0.01 222)" : "oklch(99.5% 0.002 222)",
                                    borderColor: item.source === "spreadthesign"
                                        ? "oklch(76% 0.015 240)"
                                        : preview?.word === item.word ? "oklch(18% 0.01 222)" : "oklch(88% 0.005 222)",
                                    boxShadow: preview?.word === item.word
                                        ? "0 8px 24px -6px oklch(18% 0.01 222 / 0.25)"
                                        : "0 1px 4px -1px rgba(0,0,0,0.04)",
                                }}
                            >
                                {/* Source / Category chip */}
                                <span
                                    className="text-[9px] font-black uppercase tracking-[0.18em] self-start px-2 py-0.5 rounded-md"
                                    style={{
                                        background: item.source === "spreadthesign"
                                            ? "oklch(88% 0.018 240)"
                                            : preview?.word === item.word ? "oklch(30% 0.008 222)" : "oklch(93% 0.004 222)",
                                        color: item.source === "spreadthesign"
                                            ? "oklch(36% 0.025 240)"
                                            : preview?.word === item.word ? "oklch(75% 0.005 222)" : "oklch(52% 0.007 222)",
                                    }}
                                >
                                    {item.source === "spreadthesign" ? "🌐 Spreadthesign" : item.category}
                                </span>

                                {/* Word */}
                                <span
                                    className="text-base font-black leading-tight"
                                    style={{ color: preview?.word === item.word ? "oklch(97% 0.002 222)" : "oklch(16% 0.01 222)" }}
                                >
                                    {item.word}
                                </span>

                                {/* Play hint */}
                                <div
                                    className="flex items-center gap-1 mt-auto text-[10px] font-bold"
                                    style={{ color: preview?.word === item.word ? "oklch(68% 0.005 222)" : "oklch(58% 0.007 222)" }}
                                >
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    ดูท่าทาง
                                    <ChevronRight className="w-2.5 h-2.5 ml-auto opacity-50 group-hover:translate-x-0.5 transition-transform" />
                                </div>
                            </motion.button>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Preview panel ─────────────────────────────────────────────── */}
            <AnimatePresence>
                {preview && (
                    <>
                        <motion.div
                            key="backdrop"
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            onClick={() => setPreview(null)}
                            className="fixed inset-0 z-40"
                            style={{ background: "oklch(10% 0.01 222 / 0.45)", backdropFilter: "blur(4px)" }}
                        />
                        <motion.div
                            key="panel"
                            initial={{ y: "100%", opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: "100%", opacity: 0 }}
                            transition={{ duration: 0.38, ease: EXPO }}
                            className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl overflow-hidden"
                            style={{
                                background: "oklch(99% 0.001 222)",
                                boxShadow: "0 -20px 60px -10px rgba(0,0,0,0.18)",
                                maxHeight: "82vh",
                            }}
                        >
                            <div className="flex justify-center pt-3 pb-1">
                                <div className="w-10 h-1 rounded-full" style={{ background: "oklch(84% 0.005 222)" }} />
                            </div>

                            <div className="flex flex-col sm:flex-row gap-6 p-6 sm:p-8 overflow-y-auto">
                                {/* Video */}
                                <div
                                    className="w-full sm:w-[48%] rounded-2xl overflow-hidden flex-shrink-0 relative"
                                    style={{ aspectRatio: "4/3", background: "oklch(94% 0.004 222)" }}
                                >
                                    {preview.type === "video" ? (
                                        <video ref={videoRef} src={preview.video} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                                    ) : (
                                        <img src={preview.video} alt={preview.word} className="w-full h-full object-cover" />
                                    )}
                                </div>

                                {/* Info */}
                                <div className="flex flex-col gap-4 justify-center">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="text-[10px] font-black uppercase tracking-[0.22em] px-2.5 py-1 rounded-lg"
                                            style={{
                                                background: preview.source === "spreadthesign" ? "oklch(88% 0.018 240)" : "oklch(92% 0.005 222)",
                                                color: preview.source === "spreadthesign" ? "oklch(36% 0.025 240)" : "oklch(50% 0.01 222)",
                                            }}
                                        >
                                            {preview.source === "spreadthesign" ? "🌐 Spreadthesign Database" : preview.category}
                                        </span>
                                    </div>
                                    <h2
                                        className="font-black leading-tight"
                                        style={{ fontSize: "clamp(2rem, 5vw, 3rem)", color: "oklch(14% 0.01 222)" }}
                                    >
                                        {preview.word}
                                    </h2>
                                    <p className="text-sm font-medium" style={{ color: "oklch(52% 0.008 222)" }}>
                                        {preview.source === "spreadthesign"
                                            ? <>ท่าทางนี้ดึงมาจาก <strong style={{ color: "oklch(36% 0.025 240)" }}>Spreadthesign.com</strong> — ฐานข้อมูลภาษามือนานาชาติ รับชมแล้วฝึกตามได้เลย</>
                                            : <>ท่าทางภาษามือไทยสำหรับคำว่า <strong style={{ color: "oklch(24% 0.01 222)" }}>"{preview.word}"</strong> — รับชมท่าทางจากวิดีโอด้านซ้าย แล้วฝึกตามได้เลย</>
                                        }
                                    </p>
                                    <button
                                        onClick={() => setPreview(null)}
                                        className="self-start flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold border transition-all"
                                        style={{ border: "1px solid oklch(84% 0.005 222)", color: "oklch(34% 0.01 222)", background: "oklch(97.5% 0.002 222)" }}
                                    >
                                        <X className="w-3.5 h-3.5" />
                                        ปิด
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
}
