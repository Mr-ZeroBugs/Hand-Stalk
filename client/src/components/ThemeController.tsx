import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Settings2, Sliders, Type, HelpCircle } from "lucide-react";

export type FontTheme = "cute" | "retro" | "standard";

export function useFontTheme() {
  const [theme, setTheme] = useState<FontTheme>(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("signtalk-font-theme") as FontTheme) || "cute";
    }
    return "cute";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("signtalk-font-theme", theme);
      const root = document.documentElement;
      root.classList.remove("font-cute", "font-retro", "font-standard");
      root.classList.add(`font-${theme}`);
    }
  }, [theme]);

  return [theme, setTheme] as const;
}

export default function ThemeController() {
  const [theme, setTheme] = useFontTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [sparklesEnabled, setSparklesEnabled] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("signtalk-sparkles") !== "false";
    }
    return true;
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("signtalk-sparkles", String(sparklesEnabled));
    }
  }, [sparklesEnabled]);

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3 select-none">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 15 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="bg-white/80 backdrop-blur-2xl border border-[#cbd5e1]/50 p-6 rounded-[28px] shadow-[0_24px_50px_-16px_rgba(15,23,42,0.15)] max-w-sm w-72 flex flex-col gap-5 text-slate-800"
          >
            {/* Header */}
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Sliders className="w-4 h-4 text-pink-500 animate-pulse" />
              <span className="text-xs font-black tracking-widest uppercase text-slate-400">
                ตั้งค่าความน่ารัก
              </span>
            </div>

            {/* Font selector */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black text-slate-500 flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5" /> รูปแบบตัวอักษร (Font)
              </label>
              <div className="flex flex-col gap-1.5">
                {[
                  { id: "cute", label: "Cute & Rounded", desc: "น่ารัก เป็นมิตร (Fredoka/Mali)" },
                  { id: "retro", label: "Retro Pixel", desc: "เกมพิกเซล 8-Bit (Press Start 2P)" },
                  { id: "standard", label: "Modern Clean", desc: "เรียบหรู ทางการ (Inter/Sarabun)" },
                ].map((option) => (
                  <button
                    key={option.id}
                    onClick={() => setTheme(option.id as FontTheme)}
                    className={`flex flex-col items-start px-4 py-2.5 rounded-2xl border text-left transition-all ${
                      theme === option.id
                        ? "bg-slate-900 border-slate-900 text-white shadow-lg"
                        : "bg-slate-50/50 border-slate-200/60 hover:bg-slate-100/70 hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight">{option.label}</span>
                    <span
                      className={`text-[9px] mt-0.5 leading-none opacity-60 ${
                        theme === option.id ? "text-slate-200" : "text-slate-400"
                      }`}
                    >
                      {option.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Sparkles */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-black text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                ละอองดาวพิกเซล
              </span>
              <button
                onClick={() => setSparklesEnabled(!sparklesEnabled)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-300 focus:outline-none ${
                  sparklesEnabled ? "bg-emerald-400" : "bg-slate-200"
                }`}
              >
                <div
                  className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ${
                    sparklesEnabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Settings Button */}
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.95 }}
        className="h-14 w-14 rounded-2xl bg-white border border-[#e2e8f0] flex items-center justify-center shadow-lg hover:shadow-xl transition-shadow cursor-pointer relative"
      >
        <Settings2 className={`w-6 h-6 text-slate-700 transition-transform duration-700 ${isOpen ? "rotate-90 text-pink-500" : ""}`} />
        {!isOpen && (
          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-pink-500"></span>
          </span>
        )}
      </motion.button>
    </div>
  );
}
