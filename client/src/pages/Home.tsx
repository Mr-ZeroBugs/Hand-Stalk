import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion";
import { Link } from "wouter";
import {
  Languages,
  BookOpen,
  ArrowRight,
  ChevronRight,
  Camera,
  Cpu,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment, ContactShadows } from "@react-three/drei";
import { FbxHandModel } from "@/components/fbx-hand-model";
import { SKIN_TONES } from "@/lib/hand-poses";
import { PixelSignyMascot } from "@/components/PixelArt";

// ── Ease tokens ─────────────────────────────────────────────────────────────
const EXPO = [0.16, 1, 0.3, 1] as const;

// ── 3D Canvas ────────────────────────────────────────────────────────────────
function ThreeHandPreviewer() {
  return (
    <div className="relative w-full h-full select-none">
      <Suspense
        fallback={
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-[3px] border-slate-200 border-t-slate-600 animate-spin" />
          </div>
        }
      >
        <Canvas
          shadows
          camera={{ position: [0, 0.5, 8], fov: 36 }}
          dpr={[1, 1.5]}
          style={{ background: "transparent" }}
        >
          <ambientLight intensity={1.2} />
          <directionalLight position={[5, 8, 5]} intensity={1.6} castShadow />
          <directionalLight position={[-4, 2, -2]} intensity={0.4} />
          <FbxHandModel
            color={SKIN_TONES[0].color}
            scale={0.022}
            speed={1.1}
            position={[0, -2.3, 0]}
          />
          <ContactShadows
            position={[0, -2.3, 0]}
            opacity={0.25}
            scale={10}
            blur={2.8}
            far={4}
          />
          <Environment preset="studio" />
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            enableRotate={false}
            autoRotate={false}
            target={[0, -0.4, 0]}
          />
        </Canvas>
      </Suspense>
    </div>
  );
}

// ── Intro Splash ─────────────────────────────────────────────────────────────
function IntroLoader({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 2400);
    return () => clearTimeout(t);
  }, [onComplete]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{ background: "oklch(98% 0.005 40)" }}
      exit={{
        opacity: 0,
        scale: 1.04,
        filter: "blur(16px)",
        transition: { duration: 0.8, ease: EXPO },
      }}
    >
      <div className="flex flex-col items-center gap-5">
        <motion.div
          initial={{ scale: 0.5, opacity: 0, rotateY: -180 }}
          animate={{ scale: 1, opacity: 1, rotateY: 0 }}
          transition={{ duration: 1.6, ease: EXPO }}
          className="w-20 h-20 flex items-center justify-center rounded-[20px] bg-white border border-slate-100 shadow-[0_20px_60px_-12px_rgba(0,0,0,0.08)]"
        >
          <img src="/Logo.png" alt="SignTalk" className="w-14 h-14 object-contain" />
        </motion.div>
        <motion.p
          initial={{ opacity: 0, letterSpacing: "0.5em" }}
          animate={{ opacity: 1, letterSpacing: "0.26em" }}
          transition={{ delay: 0.5, duration: 1.2, ease: "easeOut" }}
          className="text-2xl font-black uppercase"
          style={{ color: "oklch(20% 0.01 222)" }}
        >
          Handstalk
        </motion.p>
        <div className="relative w-24 h-[1px] bg-slate-100 rounded-full overflow-hidden">
          <motion.div
            initial={{ left: "-100%" }}
            animate={{ left: "110%" }}
            transition={{ duration: 2, ease: "easeInOut" }}
            className="absolute inset-y-0 w-16"
            style={{
              background:
                "linear-gradient(to right, transparent, oklch(20% 0.01 222), transparent)",
            }}
          />
        </div>
      </div>
    </motion.div>
  );
}

// ── Copy Writing Tickers ─────────────────────────────────────────────────────
const QUOTES = [
  "แปลภาษามือไทยแบบเรียลไทม์ผ่านกล้องเว็บแคม",
  "ทำงาน On-Device 100% รักษาความเป็นส่วนตัวสูงสุด",
  "สร้างทางเลือกในการเรียนรู้เพื่อสิทธิการสื่อสารที่เท่าเทียม",
  "ใช้งานได้เลยผ่านเบราว์เซอร์โดยไม่ต้องติดตั้งโปรแกรม",
];

// ── Copy Writing Stats ───────────────────────────────────────────────────────
const STATS = [
  { value: "On-Device", label: "ตรวจจับและประมวลผลออฟไลน์" },
  { value: "Real-time", label: "แปลเป็นข้อความทันที" },
  { value: "No Install", label: "ใช้งานสะดวกผ่านเบราว์เซอร์" },
];

// ── Copy Writing Features ────────────────────────────────────────────────────
const FEATURES = [
  {
    icon: Camera,
    tag: "Sign to Text",
    title: "แปลภาษามือเป็นข้อความ",
    body: "แปลภาษามือจากกล้องเว็บแคมแบบเรียลไทม์เป็นข้อความ เพื่อการสื่อสารในชีวิตประจำวันอย่างรวดเร็ว",
    href: "/translate",
    cta: "เปิดกล้องแปลภาษา",
    dark: true,
    accent: "oklch(70% 0.12 350 / 0.14)",
  },
  {
    icon: BookOpen,
    tag: "Text to Sign",
    title: "คลังคำศัพท์และจำลองท่าทาง",
    body: "ค้นหาและเรียนรู้คำศัพท์ภาษามือไทยผ่านแบบจำลอง 3D โต้ตอบได้ เพื่อความเข้าใจที่ถูกต้อง",
    href: "/talk-to-sign",
    cta: "สำรวจคลังคำศัพท์",
    dark: false,
    accent: "oklch(70% 0.10 180 / 0.10)",
  },
];

// ── Copy Writing Steps ───────────────────────────────────────────────────────
const STEPS = [
  {
    n: "01",
    icon: Camera,
    title: "เปิดสิทธิ์การใช้งานกล้อง",
    desc: "อนุญาตสิทธิ์เว็บแคมเพื่อเป็นสื่อกลางตรวจสอบท่วงท่า โดยตัวระบบไม่มีการเก็บบันทึกภาพของคุณเข้าเซิร์ฟเวอร์",
  },
  {
    n: "02",
    icon: Zap,
    title: "แสดงท่าทางภาษามือ",
    desc: "จัดท่ามือของคุณในเฟรมกล้องอย่างถูกต้องและมั่นใจ เพื่อการวิเคราะห์จุดสำคัญได้อย่างแม่นยำสูง",
  },
  {
    n: "03",
    icon: Cpu,
    title: "รับพจนานุกรมคำแปล",
    desc: "ระบบประมวลผลด้วยโมเดลวิถีประสาทและเปล่งผลลัพธ์เพื่อใช้แปลงความหมายเป็นเสียงหรือข้อความพร้อมกัน",
  },
];

// ── Main Export ───────────────────────────────────────────────────────────────
export default function Home() {
  const [qi, setQi] = useState(0);
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window !== "undefined")
      return !sessionStorage.getItem("signtalk_intro_seen");
    return true;
  });

  const handleIntroComplete = useCallback(() => {
    sessionStorage.setItem("signtalk_intro_seen", "true");
    setShowIntro(false);
  }, []);

  const nextQuote = useCallback(() => setQi((p) => (p + 1) % QUOTES.length), []);

  // Auto-advance quotes
  useEffect(() => {
    const iv = setInterval(nextQuote, 3800);
    return () => clearInterval(iv);
  }, [nextQuote]);

  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const copyParallax = useTransform(scrollYProgress, [0, 1], [0, -50]);
  const modelParallax = useTransform(scrollYProgress, [0, 1], [0, -30]);

  return (
    <>
      <AnimatePresence>
        {showIntro && <IntroLoader onComplete={handleIntroComplete} />}
      </AnimatePresence>

      <div
        className="min-h-screen relative overflow-x-hidden"
        style={{ background: "oklch(98.5% 0.004 50)" }}
      >
        {/* ── Ambient gradient washes ── */}
        <div className="fixed inset-0 pointer-events-none z-0" aria-hidden>
          <div
            className="absolute -top-[15%] -left-[10%] w-[50%] h-[65%] rounded-full"
            style={{
              background:
                "radial-gradient(ellipse, oklch(72% 0.11 350 / 0.07) 0%, transparent 70%)",
            }}
          />
          <div
            className="absolute top-[25%] -right-[8%] w-[42%] h-[55%] rounded-full"
            style={{
              background:
                "radial-gradient(ellipse, oklch(70% 0.09 222 / 0.06) 0%, transparent 70%)",
            }}
          />
          <div
            className="absolute bottom-[10%] left-[20%] w-[35%] h-[40%] rounded-full"
            style={{
              background:
                "radial-gradient(ellipse, oklch(75% 0.08 180 / 0.05) 0%, transparent 70%)",
            }}
          />
        </div>

        <div className="relative z-10">

          {/* ══════════════════════════════ HERO ══════════════════════════════ */}
          <section
            ref={heroRef}
            className="min-h-screen grid grid-cols-1 lg:grid-cols-[1fr_45%] xl:grid-cols-[1fr_46%] relative"
          >

            {/* Left — Copy column (mobile: order-2 = below 3D, desktop: order-1 = left) */}
            <motion.div
              style={{ y: copyParallax }}
              className="flex flex-col justify-center items-center lg:items-start text-center lg:text-left px-6 sm:px-12 lg:px-16 xl:px-20 pb-16 pt-8 lg:pt-0 lg:py-0 gap-7 order-2 lg:order-1"
            >
              {/* Kicker */}
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.6, ease: EXPO }}
                className="flex items-center gap-3"
              >
                <img
                  src="/Logo.png"
                  alt="Handstalk"
                  className="w-7 h-7 object-contain rounded-lg"
                />
                <div className="h-px w-6 bg-slate-300" />
                <span
                  className="text-[10px] font-black uppercase tracking-[0.24em]"
                  style={{ color: "oklch(54% 0.01 222)" }}
                >
                  Thai Sign Language · Empowering Lives
                </span>
              </motion.div>

              {/* Headline */}
              <motion.h1
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1, ease: EXPO, delay: 0.06 }}
                className="font-black leading-[0.88] tracking-[-0.02em]"
                style={{
                  fontSize: "clamp(3.8rem, 9vw, 8.5rem)",
                  color: "oklch(18% 0.01 222)",
                }}
              >
                Sign
                <br />
                <span style={{ color: "oklch(30% 0.01 222)" }}>Talk.</span>
              </motion.h1>

              {/* Ticker */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.18, duration: 0.7 }}
                onClick={nextQuote}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <div
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0 animate-pulse"
                  style={{ background: "oklch(62% 0.14 222)" }}
                />
                <AnimatePresence mode="wait">
                  <motion.p
                    key={qi}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.22 }}
                    className="text-sm font-semibold"
                    style={{ color: "oklch(46% 0.008 222)" }}
                  >
                    {QUOTES[qi]}
                  </motion.p>
                </AnimatePresence>
              </motion.div>



              {/* CTA row — balanced */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.7 }}
                className="flex flex-wrap justify-center lg:justify-start items-center gap-3"
              >
                <Link href="/translate">
                  <motion.div
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    className="flex items-center gap-2.5 px-7 py-4 rounded-2xl cursor-pointer font-extrabold text-sm text-white select-none"
                    style={{
                      background: "oklch(18% 0.01 222)",
                      boxShadow: "0 14px 36px -8px oklch(18% 0.01 222 / 0.30)",
                    }}
                  >
                    <Languages className="w-4 h-4 text-slate-200" />
                    เริ่มแปลภาษามือ
                    <ArrowRight className="w-4 h-4 opacity-60" />
                  </motion.div>
                </Link>
                <Link href="/talk-to-sign">
                  <motion.div
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    className="flex items-center gap-2 px-7 py-4 rounded-2xl cursor-pointer font-extrabold text-sm border select-none"
                    style={{
                      color: "oklch(35% 0.01 222)",
                      borderColor: "oklch(82% 0.004 222)",
                      background: "oklch(99% 0.002 222 / 0.7)",
                    }}
                  >
                    <BookOpen className="w-4 h-4 text-slate-500" />
                    สำรวจคลังท่าทาง
                  </motion.div>
                </Link>
              </motion.div>

              {/* Stats bar */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.44, duration: 0.65 }}
                className="flex flex-wrap justify-center lg:justify-start gap-x-7 gap-y-3 pt-2"
              >
                {STATS.map((s) => (
                  <div key={s.label} className="flex flex-col gap-0.5">
                    <span
                      className="text-base font-black leading-none"
                      style={{ color: "oklch(20% 0.01 222)" }}
                    >
                      {s.value}
                    </span>
                    <span
                      className="text-[10px] font-bold uppercase tracking-[0.14em]"
                      style={{ color: "oklch(58% 0.007 222)" }}
                    >
                      {s.label}
                    </span>
                  </div>
                ))}
              </motion.div>

              {/* Mascot chat */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55, duration: 0.65 }}
                onClick={nextQuote}
                className="flex items-center gap-3 p-3.5 bg-white border border-slate-100 rounded-[1.4rem] shadow-sm cursor-pointer select-none w-full max-w-[380px]"
                style={{ boxShadow: "0 4px 20px -4px rgba(0,0,0,0.05)" }}
              >
                <PixelSignyMascot size={44} />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="w-1.5 h-1.5 rounded-full animate-pulse"
                      style={{ background: "oklch(68% 0.14 350)" }}
                    />
                    <span
                      className="text-[9px] font-extrabold uppercase tracking-wider"
                      style={{ color: "oklch(60% 0.12 350)" }}
                    >
                      Signy · เพื่อนเคียงข้างคุณ
                    </span>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={qi}
                      initial={{ opacity: 0, x: 6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.18 }}
                      className="text-xs font-semibold leading-snug truncate"
                      style={{ color: "oklch(38% 0.008 222)" }}
                    >
                      {QUOTES[qi]}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </motion.div>
            </motion.div>

            {/* Right — 3D Model column (mobile: order-1 = top, desktop: order-2 = right) */}
            <motion.div
              style={{ y: modelParallax }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.2, ease: EXPO, delay: 0.1 }}
              className="order-1 lg:order-2 relative min-h-[75vw] sm:min-h-[65vw] lg:min-h-screen pt-20 lg:pt-0"
            >
              {/* Vertical rule divider */}
              <div
                className="hidden lg:block absolute left-0 top-[10%] bottom-[10%] w-px"
                style={{
                  background:
                    "linear-gradient(to bottom, transparent, oklch(78% 0.007 222 / 0.6), transparent)",
                }}
              />

              {/* Fine grid pattern overlay */}
              <div
                className="absolute inset-0 pointer-events-none opacity-[0.035]"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(0deg, oklch(30% 0.01 222) 0px, transparent 1px, transparent 40px), repeating-linear-gradient(90deg, oklch(30% 0.01 222) 0px, transparent 1px, transparent 40px)",
                }}
              />

              <ThreeHandPreviewer />
            </motion.div>
          </section>

          {/* ══════════════════════════ TRUST BAR ════════════════════════════ */}
          <section
            className="py-5"
            style={{
              borderTop: "1px solid oklch(88% 0.005 222)",
              borderBottom: "1px solid oklch(88% 0.005 222)",
            }}
          >
            <div className="max-w-[82rem] mx-auto px-5 sm:px-8 lg:px-12">
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                {[
                  { icon: ShieldCheck, text: "เคารพสิทธิ์และความเป็นส่วนตัว" },
                  { icon: Cpu, text: "เคียงข้างทุกความต้องการ" },
                  { icon: Zap, text: "แบ่งปันความหมายได้ในทันที" },
                  { icon: Camera, text: "เปิดหน้าต่างรับรู้ความรู้สึก" },
                ].map(({ icon: Icon, text }) => (
                  <div
                    key={text}
                    className="flex items-center gap-2"
                    style={{ color: "oklch(52% 0.008 222)" }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-xs font-bold uppercase tracking-[0.12em]">
                      {text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ══════════════════════════ FEATURES ═════════════════════════════ */}
          <section className="py-20 sm:py-28 max-w-[82rem] mx-auto px-5 sm:px-8 lg:px-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="mb-14"
            >
              <p
                className="text-[10px] font-black uppercase tracking-[0.26em] mb-3"
                style={{ color: "oklch(60% 0.012 222)" }}
              >
                ครบ ทั้งสองทิศทาง
              </p>
              <h2
                className="font-black leading-tight tracking-tight"
                style={{
                  fontSize: "clamp(2rem, 4vw, 3.2rem)",
                  color: "oklch(18% 0.01 222)",
                }}
              >
                2 โหมดหลักในการแปลภาษา
              </h2>
              <p
                className="mt-3 font-medium max-w-[54ch]"
                style={{ fontSize: "1rem", color: "oklch(48% 0.008 222)" }}
              >
                ไม่ว่าจะแปลจากท่ามือเป็นข้อความ หรือค้นหาคำศัพท์ภาษามือ ระบบพร้อมรองรับทุกทิศทาง
              </p>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {FEATURES.map((f, i) => (
                <motion.div
                  key={f.tag}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.65, delay: i * 0.08 }}
                >
                  <Link href={f.href}>
                    <motion.div
                      whileHover={{ y: -4 }}
                      transition={{ duration: 0.25, ease: EXPO }}
                      className="group relative rounded-[2rem] overflow-hidden cursor-pointer h-full"
                      style={{
                        background: f.dark
                          ? "oklch(18% 0.01 222)"
                          : "oklch(99.5% 0.003 50)",
                        border: f.dark
                          ? "none"
                          : "1px solid oklch(88% 0.005 222)",
                        minHeight: "280px",
                        boxShadow: f.dark
                          ? "0 16px 48px -12px oklch(18% 0.01 222 / 0.25)"
                          : "0 4px 24px -4px rgba(0,0,0,0.04)",
                      }}
                    >
                      {/* Hover wash */}
                      <div
                        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                        style={{ background: `radial-gradient(circle at 30% 40%, ${f.accent}, transparent 65%)` }}
                      />

                      <div className="relative z-10 flex flex-col justify-between h-full p-9 sm:p-11 gap-8">
                        {/* Top row */}
                        <div className="flex items-start justify-between">
                          <div
                            className="w-12 h-12 rounded-2xl flex items-center justify-center"
                            style={{
                              background: f.dark
                                ? "oklch(26% 0.012 222)"
                                : "oklch(94% 0.005 222)",
                            }}
                          >
                            <f.icon
                              className="w-5 h-5"
                              style={{
                                color: f.dark
                                  ? "oklch(80% 0.01 222)"
                                  : "oklch(38% 0.01 222)",
                              }}
                            />
                          </div>
                          <span
                            className="text-[9px] font-black uppercase tracking-[0.22em] mt-1.5"
                            style={{
                              color: f.dark
                                ? "oklch(55% 0.01 222)"
                                : "oklch(58% 0.01 222)",
                            }}
                          >
                            {f.tag}
                          </span>
                        </div>

                        {/* Content */}
                        <div className="flex flex-col gap-3">
                          <h3
                            className="font-black leading-tight tracking-tight"
                            style={{
                              fontSize: "clamp(1.6rem, 2.8vw, 2.2rem)",
                              color: f.dark
                                ? "oklch(97% 0.003 222)"
                                : "oklch(18% 0.01 222)",
                            }}
                          >
                            {f.title}
                          </h3>
                          <p
                            className="font-medium leading-relaxed"
                            style={{
                              fontSize: "0.9rem",
                              color: f.dark
                                ? "oklch(66% 0.008 222)"
                                : "oklch(48% 0.008 222)",
                            }}
                          >
                            {f.body}
                          </p>
                        </div>

                        {/* CTA row */}
                        <div
                          className="flex items-center gap-2 font-extrabold text-sm transition-all group-hover:gap-3"
                          style={{
                            color: f.dark
                              ? "oklch(97% 0.003 222)"
                              : "oklch(28% 0.01 222)",
                          }}
                        >
                          {f.cta}
                          <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                        </div>
                      </div>
                    </motion.div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>

          {/* ════════════════════════ HOW IT WORKS ═══════════════════════════ */}
          <section
            className="py-20 sm:py-28"
            style={{ borderTop: "1px solid oklch(88% 0.005 222)" }}
          >
            <div className="max-w-[82rem] mx-auto px-5 sm:px-8 lg:px-12">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                className="mb-14"
              >
                <p
                  className="text-[10px] font-black uppercase tracking-[0.26em] mb-3"
                  style={{ color: "oklch(60% 0.012 222)" }}
                >
                  ขั้นตอนการเริ่มต้นใช้งาน
                </p>
                <h2
                  className="font-black tracking-tight"
                  style={{
                    fontSize: "clamp(2rem, 4vw, 3.2rem)",
                    color: "oklch(18% 0.01 222)",
                  }}
                >
                  เริ่มใช้งานอย่างปลอดภัยใน 3 ขั้นตอน
                </h2>
              </motion.div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 rounded-2xl overflow-hidden">
                {STEPS.map((step, i) => (
                  <motion.div
                    key={step.n}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1, duration: 0.55 }}
                    className="flex flex-col gap-5 p-8 sm:p-10"
                    style={{ background: "oklch(98.5% 0.004 50)" }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-5xl font-black tabular-nums leading-none"
                        style={{ color: "oklch(90% 0.004 222)" }}
                      >
                        {step.n}
                      </span>
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center"
                        style={{ background: "oklch(94% 0.005 222)" }}
                      >
                        <step.icon
                          className="w-4.5 h-4.5"
                          style={{ color: "oklch(40% 0.01 222)" }}
                          size={18}
                        />
                      </div>
                    </div>
                    <div>
                      <h3
                        className="font-bold text-lg tracking-tight mb-2"
                        style={{ color: "oklch(20% 0.01 222)" }}
                      >
                        {step.title}
                      </h3>
                      <p
                        className="font-medium leading-relaxed"
                        style={{ fontSize: "0.88rem", color: "oklch(50% 0.008 222)" }}
                      >
                        {step.desc}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* ═══════════════════════════ CTA BAND ════════════════════════════ */}
          <section
            className="py-20 sm:py-28"
            style={{ borderTop: "1px solid oklch(88% 0.005 222)" }}
          >
            <div className="max-w-[82rem] mx-auto px-5 sm:px-8 lg:px-12">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.65 }}
                className="relative rounded-[2.5rem] overflow-hidden p-12 sm:p-16 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-8"
                style={{
                  background: "oklch(18% 0.01 222)",
                  boxShadow: "0 24px 64px -16px oklch(18% 0.01 222 / 0.22)",
                }}
              >
                {/* Ambient wash */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      "radial-gradient(ellipse at 10% 50%, oklch(68% 0.12 350 / 0.1) 0%, transparent 55%)",
                  }}
                />
                <div className="relative z-10 flex flex-col gap-3 max-w-[52ch]">
                  <p
                    className="text-[10px] font-black uppercase tracking-[0.24em]"
                    style={{ color: "oklch(55% 0.01 222)" }}
                  >
                    เทคโนโลยีเพื่อสังคม
                  </p>
                  <h2
                    className="font-black leading-tight tracking-tight"
                    style={{
                      fontSize: "clamp(1.8rem, 3.5vw, 2.8rem)",
                      color: "oklch(97% 0.003 222)",
                    }}
                  >
                    เริ่มต้นใช้งานระบบแปลภาษามือ
                    <br />
                    เพื่อสร้างความร่วมมือที่เท่าเทียมได้ทันที
                  </h2>
                </div>
                <div className="relative z-10 flex-shrink-0">
                  <Link href="/translate">
                    <motion.div
                      whileHover={{ scale: 1.04, y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      className="flex items-center gap-2.5 px-8 py-4 rounded-2xl cursor-pointer font-extrabold text-sm select-none"
                      style={{
                        background: "oklch(98% 0.004 50)",
                        color: "oklch(18% 0.01 222)",
                        boxShadow: "0 8px 24px -4px rgba(0,0,0,0.2)",
                      }}
                    >
                      เริ่มเชื่อมต่อการสื่อสาร
                      <ArrowRight className="w-4 h-4" />
                    </motion.div>
                  </Link>
                </div>
              </motion.div>
            </div>
          </section>

          {/* ═══════════════════════════ FOOTER ══════════════════════════════ */}
          <footer
            className="py-10"
            style={{ borderTop: "1px solid oklch(88% 0.005 222)" }}
          >
            <div className="max-w-[82rem] mx-auto px-5 sm:px-8 lg:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <img src="/Logo.png" alt="SignTalk" className="w-6 h-6 object-contain" />
                <span
                  className="text-xs font-black uppercase tracking-[0.22em]"
                  style={{ color: "oklch(20% 0.01 222)" }}
                >
                  Handstalk
                </span>
              </div>
              <p
                className="text-[10px] font-medium"
                style={{ color: "oklch(58% 0.007 222)" }}
              >
                ร่วมส่งเสริมการเข้าถึงเทคโนโลยีเพื่อความเท่าเทียม · 2026
              </p>
            </div>
          </footer>

        </div>
      </div>
    </>
  );
}