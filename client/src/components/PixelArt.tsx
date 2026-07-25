import React from "react";
import { motion } from "framer-motion";

const renderPixelGrid = (grid: string[], colors: Record<string, string>, px = 10) => {
  const rects: React.JSX.Element[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c !== "." && colors[c]) {
        rects.push(<rect key={`${x}-${y}`} x={x * px} y={y * px} width={px} height={px} fill={colors[c]} shapeRendering="crispEdges" />);
      }
    }
  });
  return { rects, w: grid[0].length * px, h: grid.length * px };
};

type P = { className?: string; size?: number; style?: React.CSSProperties };

/* ═══════ 12 NEW pixel hand signs ═══════ */
const s = { k: "#2d3748", w: "#ffedd5", d: "#fed7aa" };

// A — fist
export function PixelSignA({ className, size = 72 }: P) {
  const g = ["..kkkk..", ".kwwwwk.", ".kwwwwk.", ".kwwwwk.", ".kwwwwk.", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} whileHover={{ rotate: [0, -10, 10, 0], transition: { duration: 0.5 } }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// B — open palm up
export function PixelSignB({ className, size = 72 }: P) {
  const g = [".kkkkkk.", "kwwwwwwk", "kwwddwwk", "kwwddwwk", "kwwddwwk", "kwwwwwwk", ".kwwwwk.", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ y: [0, -3, 0] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// C — curved hand
export function PixelSignC({ className, size = 72 }: P) {
  const g = ["..kkkk...", ".kwwwwk..", ".kwwddk..", "..kwwk...", "..kwwk...", "..kwwk...", "..kwwk...", "...kk...."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ rotate: [0, -5, 5, 0] }} transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// D — pointing up
export function PixelSignD({ className, size = 72 }: P) {
  const g = ["...kk...", "..kwwk..", "..kwwk..", "..kwwk..", ".kwwwwk.", ".kwwwwk.", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ y: [0, -4, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// E — claw/spread fingers
export function PixelSignE({ className, size = 72 }: P) {
  const g = [".kk..kk.", "kwwkkwwk", "kwwwwwwk", ".kwwwwk.", ".kwwwwk.", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// F — OK sign
export function PixelSignF({ className, size = 72 }: P) {
  const g = ["..kkkk..", ".kwwwwk.", ".kwwwwwk", "..kwwddk", "..kwwwwk", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, { ...s, g: "#14b8a6" }, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ rotate: [0, 8, -8, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// G — pointing index
export function PixelSignG({ className, size = 72 }: P) {
  const g = ["..kkkk..", ".kwwwwk.", ".kwwddk.", "..kwwk..", "..kwwk..", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ x: [0, 3, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// H — two hands together (pray/thanks)
export function PixelSignH({ className, size = 72 }: P) {
  const g = [".kk..kk.", "kwwkkwwk", "kwwwwwwk", "kwwwwwwk", ".kwwwwk.", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, { ...s, r: "#f43f5e" }, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// I — pinky up
export function PixelSignI({ className, size = 72 }: P) {
  const g = ["..kkkk..", ".kwwwwk.", ".kwwddk.", "..kwwk..", "..kwwk..", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, { ...s, p: "#fda4af" }, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ y: [0, -3, 0] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// J — letter J
export function PixelSignJ({ className, size = 72 }: P) {
  const g = ["..kkkk..", ".kwwwwk.", ".kwwwwk.", "..kwwk..", "..kwwk..", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// K — two finger V
export function PixelSignK({ className, size = 72 }: P) {
  const g = [".kk..kk.", ".kwwwwk.", "..kwwk..", "..kwwk..", "..kwwk..", "..kwwk..", "...kk..."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

// L — L shape
export function PixelSignL({ className, size = 72 }: P) {
  const g = [".kkk....", "kwwk....", "kwwk....", "kwwk....", "kwwk....", "kwwk....", "kwwkkkk.", ".kwwwwk.", "..kkkk.."];
  const { rects, w, h } = renderPixelGrid(g, s, 8);
  return (
    <motion.div className={`inline-block ${className}`} style={{ width: size, height: (size * h) / w }} whileHover={{ scale: 1.1 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg>
    </motion.div>
  );
}

/* ═══════ NEW mascot — Signy v2 (cuter, smaller, different) ═══════ */
export function PixelMascot({ className, size = 80, onClick }: P & { onClick?: () => void }) {
  const g = [
    ".....kkkkk.....",
    "....kcccccwk...",
    "...kcccccccwk..",
    "...kcckckcccwk.",
    "..kcckkkkkcccwk",
    "..kccccccccccwk",
    "..kccppccppcck.",
    "...kcccccccck..",
    "....kccgggcck..",
    "....kcccccck...",
    ".....kkkkkk....",
    ".....kwwwwk....",
    "....kwwwwwwk...",
    "....kwwwwwwk...",
    ".....kwwwwk....",
    "......kkkk.....",
  ];
  const cols = { k: "#2d3748", c: "#fcfaf2", w: "#ffedd5", p: "#fda4af", g: "#14b8a6" };
  const { rects, w, h } = renderPixelGrid(g, cols, 8);
  return (
    <motion.div
      className={`cursor-pointer select-none ${className}`}
      style={{ width: size, height: (size * h) / w }}
      onClick={onClick}
      whileHover={{ scale: 1.12, rotate: [0, -5, 5, 0], transition: { duration: 0.6 } }}
      whileTap={{ scale: 0.92 }}
      animate={{ y: [0, -5, 0] }}
      transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" className="drop-shadow-lg">{rects}</svg>
    </motion.div>
  );
}

/* ═══════ Pixel sparkle (new shape) ═══════ */
export function PixelStar({ className, size = 14, style }: P) {
  const g = ["..y..", ".yyy.", "yyyyy", ".yyy.", "..y.."];
  const cols = { y: "#fbbf24" };
  const { rects, w, h } = renderPixelGrid(g, cols, 6);
  return <div className={`inline-block pointer-events-none ${className}`} style={{ width: size, height: (size * h) / w, ...style }}><svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%">{rects}</svg></div>;
}

/* ═══════ Keep original exports for backward compat ═══════ */
export { PixelSignA as PixelHandWave };
export { PixelSignH as PixelHandHeart };
export { PixelMascot as PixelSignyMascot };
export { PixelStar as PixelSparkle };

/* ═══════ Gallery data ═══════ */
export const signGallery = [
  { C: PixelSignA, label: "สวัสดี", en: "Hello", q: "สวัสดี" },
  { C: PixelSignH, label: "ขอบคุณ", en: "Thanks", q: "ขอบคุณ" },
  { C: PixelSignB, label: "กิน", en: "Eat", q: "กิน" },
  { C: PixelSignD, label: "น้ำ", en: "Water", q: "น้ำ" },
  { C: PixelSignF, label: "เจ็บ", en: "Hurt", q: "เจ็บ" },
  { C: PixelSignC, label: "ช่วยด้วย", en: "Help", q: "ช่วยด้วย" },
  { C: PixelSignG, label: "ไป", en: "Go", q: "ไป" },
  { C: PixelSignE, label: "เอา", en: "Take", q: "เอา" },
  { C: PixelSignJ, label: "ไม่เอา", en: "No", q: "ไม่เอา" },
  { C: PixelSignI, label: "ปกติ", en: "Normal", q: "ปกติ" },
  { C: PixelSignK, label: "ดี", en: "Good", q: "ดี" },
  { C: PixelSignL, label: "ช้า", en: "Slow", q: "ช้า" },
];