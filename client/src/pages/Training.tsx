import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Loader2, Camera, CheckCircle2, Circle, Square,
  Download, Upload, ArrowLeft, Trash2, Brain, ChevronDown
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCamera } from "@/hooks/useCamera";
import { useHandDetection } from "@/hooks/useHandDetection";
import { extractAbsoluteHandFeatures, extractHandFeatures } from "@/lib/handFeatures";
import { loadTrainingSamples, saveTrainingSamples } from "@/lib/trainingStore";
import {
  MAX_SIGN_DURATION_MS, MAX_SIGN_FRAMES, prepareSignClip, SIGN_MODEL_FRAMES,
  type CapturedSignFrame, type SourceSignFrame,
} from "@/lib/signClip";

const GESTURE_CLASSES = [
  // หมวด 1: อาการป่วยและอวัยวะ
  "เจ็บ", "ปวดหัว", "ปวดท้อง", "แน่นหน้าอก", "ไข้", "เลือดออก", "เป็นลม",
  // หมวด 2: ยาและการรักษา
  "กิน", "น้ำ", "ยา", "แพ้ยา", "ฉีดยา", "ดีขึ้น",
  // หมวด 3: สถานที่ & ช่วยเหลือด่วน
  "ช่วยด้วย", "ห้องน้ำ", "ไป", "โรงพยาบาล", "หมอ", "อุบัติเหตุ",
  // หมวด 4: คำทั่วไปและการตอบรับ
  "สวัสดี", "ขอบคุณ", "เอา", "ไม่เอา", "ใช่", "ไม่ใช่", "ที่ไหน",
  // หมวด 5: ระบุตำแหน่ง & สถานะ
  "ตรงนี้", "ขอโทษ", "ไม่เข้าใจ", "ปกติ"
];

const INITIAL_GOAL_PER_CLASS = 40;
const FRAMES_PER_SAMPLE = SIGN_MODEL_FRAMES;

type LandmarkData = number[][];

interface SampleData {
  id?: string;
  className: string;
  landmarks: LandmarkData;
  timestamp: number;
  sessionId?: string;
  contributorId?: string;
  uploadedBy?: string;
  captureProtocol?: "segmented-30-v3" | "fresh-30-v2" | "legacy-unknown";
  captureDurationMs?: number | null;
  sourceFrames?: SourceSignFrame[];
}

type ProgressMap = Record<string, number>;

interface TrainedClassProgress {
  name: string;
  totalSamples: number;
  trainSamples: number;
  validationSamples: number;
  testSamples: number;
  augmentedTrainingSamples: number;
}

interface ModelTrainingProgress {
  status: "running" | "completed" | "failed";
  startedAt: string;
  completedAt: string | null;
  epoch: number;
  epochs: number;
  metrics: Record<string, number>;
  evaluationSplit: "contributor-held-out" | "recording-held-out" | "all-data-no-evaluation";
  contributorCount: number;
  sessionCount: number;
  totalSamples: number;
  classes: TrainedClassProgress[];
  testLoss?: number;
  testAccuracy?: number;
  error?: string;
}

const CONTRIBUTOR_STORAGE_KEY = "signtalk-training-contributor-id";

function getLocalContributorId(): string {
  try {
    const existing = localStorage.getItem(CONTRIBUTOR_STORAGE_KEY);
    if (existing) return existing;
    const created = `browser-${crypto.randomUUID()}`;
    localStorage.setItem(CONTRIBUTOR_STORAGE_KEY, created);
    return created;
  } catch {
    return `session-${crypto.randomUUID()}`;
  }
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
  [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function SignClipPreview({ frames }: { frames: SourceSignFrame[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || frames.length === 0) return;
    let animationFrameId = 0;
    const startedAt = performance.now();
    const duration = Math.max(1, frames[frames.length - 1].tMs);

    const draw = () => {
      const elapsed = (performance.now() - startedAt) % (duration + 650);
      const frame = frames.find((item) => item.tMs >= elapsed) ?? frames[frames.length - 1];
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let hand = 0; hand < 2; hand++) {
        const offset = hand * 63;
        const points = Array.from({ length: 21 }, (_, index) => {
          const base = offset + index * 3;
          return { x: frame.landmarks[base], y: frame.landmarks[base + 1], z: frame.landmarks[base + 2] };
        });
        if (points.every((point) => point.x === 0 && point.y === 0 && point.z === 0)) continue;
        ctx.strokeStyle = hand === 0 ? "#38bdf8" : "#f472b6";
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 3;
        for (const [from, to] of HAND_CONNECTIONS) {
          ctx.beginPath();
          ctx.moveTo(points[from].x * canvas.width, points[from].y * canvas.height);
          ctx.lineTo(points[to].x * canvas.width, points[to].y * canvas.height);
          ctx.stroke();
        }
        for (const point of points) {
          ctx.beginPath();
          ctx.arc(point.x * canvas.width, point.y * canvas.height, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      animationFrameId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animationFrameId);
  }, [frames]);

  return <canvas ref={canvasRef} width={640} height={360} role="img" aria-label="ภาพเคลื่อนไหวข้อมูลพิกัดมือของท่าที่เพิ่งอัด" className="mt-3 aspect-video w-full max-w-lg rounded-xl scale-x-[-1]" />;
}

export default function Training() {
  const { stream, error: cameraError, startCamera, stopCamera, videoRef } = useCamera();
  const { isLoading: isLoadingModel, error: handDetectionError, detectWithFreshness } = useHandDetection(!!stream);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Use refs for animation-loop-internal state to avoid re-render storms
  const sampleBufferRef = useRef<CapturedSignFrame[]>([]);
  const isCollectingRef = useRef(false);
  const collectingClassRef = useRef("");
  const collectingStartedAtRef = useRef(0);
  const captureSessionIdRef = useRef(crypto.randomUUID());
  const captureContributorIdRef = useRef(getLocalContributorId());

  const [selectedClass, setSelectedClass] = useState<string>("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [draftSample, setDraftSample] = useState<SampleData | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [allSamples, setAllSamples] = useState<SampleData[]>([]);
  const [isLoadingSamples, setIsLoadingSamples] = useState(true);
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [trainingReport, setTrainingReport] = useState<ModelTrainingProgress | null>(null);
  const [isTrainingReportExpanded, setIsTrainingReportExpanded] = useState(false);

  // The local trainer atomically refreshes this file after each completed epoch.
  useEffect(() => {
    let mounted = true;
    const readProgress = async () => {
      try {
        const response = await fetch(`/models/gesture_lstm/training_progress.json?ts=${Date.now()}`, { cache: "no-store" });
        if (response.ok) {
          const report = await response.json() as ModelTrainingProgress;
          if (mounted) setTrainingReport(report);
        }
      } catch {
        // Training progress is optional; keep the collection page usable offline.
      }
    };
    void readProgress();
    const timer = window.setInterval(readProgress, 2000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  // IndexedDB holds full source clips; migrate legacy localStorage drafts once.
  useEffect(() => {
    let mounted = true;
    loadTrainingSamples<SampleData>().then(parsed => {
      if (!mounted) return;
      setAllSamples(parsed);
      setIsStorageReady(true);
      const prog: ProgressMap = {};
      GESTURE_CLASSES.forEach(cls => {
        prog[cls] = parsed.filter(s => s.className === cls).length;
      });
      setProgress(prog);
    }).catch(error => {
      console.error("Could not load training samples:", error);
      if (mounted) setStatusMsg("อ่านข้อมูลในเบราว์เซอร์ไม่ได้ กรุณาอย่าล้างข้อมูล และแจ้งผู้ดูแลเพื่อตรวจข้อมูลเดิม");
    }).finally(() => {
      if (mounted) setIsLoadingSamples(false);
    });
    return () => { mounted = false; };
  }, []);

  // Persist local clips without the small localStorage quota.
  const saveSamples = useCallback((samples: SampleData[]) => {
    void saveTrainingSamples(samples).catch(error => {
      console.error("Local training draft could not be saved:", error);
      setStatusMsg("บันทึกในเบราว์เซอร์ไม่สำเร็จ กรุณากดส่งออกข้อมูลทันที ก่อนปิดหน้านี้");
    });

    const prog: ProgressMap = {};
    GESTURE_CLASSES.forEach(cls => {
      prog[cls] = samples.filter(s => s.className === cls).length;
    });
    setProgress(prog);
  }, []);

  // Release camera when leaving; starting it requires an explicit user action.
  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Frame capture loop — DOES NOT depend on isCollecting or sampleBuffer state
  // It reads from refs to avoid triggering re-renders every frame
  useEffect(() => {
    if (!stream || !canvasRef.current || !videoRef.current) return;

    let animId: number;
    const ctx = canvasRef.current.getContext("2d");

    const render = () => {
      if (videoRef.current && canvasRef.current && ctx) {
        const { results, isFresh } = detectWithFreshness(videoRef.current);
        if (isFresh) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

        if (isFresh && results?.landmarks && results.landmarks.length > 0) {
          for (const landmarks of results.landmarks) {
            ctx.fillStyle = "#ec4899";
            ctx.strokeStyle = "#f472b6";
            ctx.lineWidth = 4;

            const connections = [
              [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
              [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
              [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
            ];
            connections.forEach(([i, j]) => {
              ctx.beginPath();
              ctx.moveTo(landmarks[i].x * canvasRef.current!.width, landmarks[i].y * canvasRef.current!.height);
              ctx.lineTo(landmarks[j].x * canvasRef.current!.width, landmarks[j].y * canvasRef.current!.height);
              ctx.stroke();
            });
            landmarks.forEach(lm => {
              ctx.beginPath();
              ctx.arc(lm.x * canvasRef.current!.width, lm.y * canvasRef.current!.height, 4, 0, 2 * Math.PI);
              ctx.fill();
              ctx.stroke();
            });
          }

          // Read from ref — never causes re-render
          if (isCollectingRef.current && isFresh) {
            if (sampleBufferRef.current.length < MAX_SIGN_FRAMES) {
              sampleBufferRef.current.push({
                relative: extractHandFeatures(results),
                absolute: extractAbsoluteHandFeatures(results),
                atMs: performance.now(),
              });
              // Update frame count display only every 3 frames to reduce re-renders
              if (sampleBufferRef.current.length % 3 === 0) {
                setFrameCount(sampleBufferRef.current.length);
              }
            }
          }
        }
      }

      if (isCollectingRef.current && performance.now() - collectingStartedAtRef.current > MAX_SIGN_DURATION_MS + 1000) {
        isCollectingRef.current = false;
        sampleBufferRef.current = [];
        setIsCollecting(false);
        setFrameCount(0);
        setStatusMsg("อัดนานเกินไป กรุณาอัดหนึ่งท่าให้จบภายใน 12 วินาทีแล้วลองใหม่");
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
    // Only depends on stable refs/callbacks — never on isCollecting or sampleBuffer state
  }, [stream, detectWithFreshness, videoRef]);

  const finishSample = useCallback((currentSelectedClass: string) => {
    // Stop collecting immediately (ref) so the animation loop pauses capture
    isCollectingRef.current = false;
    setIsCollecting(false);

    // Snapshot the buffer and reset it before any async work
    const buffer = [...sampleBufferRef.current];
    sampleBufferRef.current = [];
    setFrameCount(0);

    const prepared = prepareSignClip(buffer);
    if (!currentSelectedClass || !prepared.ok) {
      setStatusMsg(prepared.ok ? "กรุณาเลือกท่าก่อนอัด" : prepared.reason === "too-short"
        ? "ท่าสั้นเกินไปหรือเห็นมือไม่ต่อเนื่อง กรุณาอัดใหม่ให้ครบตั้งแต่เริ่มจนจบ"
        : prepared.reason === "too-long"
          ? "ท่ายาวเกิน 12 วินาที กรุณาอัดหนึ่งท่าต่อครั้ง"
          : "ข้อมูลจากกล้องไม่ต่อเนื่อง กรุณาอัดใหม่");
      return;
    }

    try {
      const newSample: SampleData = {
        id: crypto.randomUUID(),
        className: currentSelectedClass,
        landmarks: prepared.clip.landmarks,
        timestamp: Date.now(),
        sessionId: captureSessionIdRef.current,
        contributorId: captureContributorIdRef.current,
        captureProtocol: prepared.clip.captureProtocol,
        captureDurationMs: prepared.clip.captureDurationMs,
        sourceFrames: prepared.clip.sourceFrames,
      };
      setDraftSample(newSample);
      setStatusMsg(`อัดท่า "${currentSelectedClass}" ครบแล้ว (${buffer.length} เฟรม, ${(prepared.clip.captureDurationMs / 1000).toFixed(1)} วินาที) กรุณาตรวจแล้วเลือกเก็บหรืออัดใหม่`);
    } catch (err) {
      console.error("finishSample error:", err);
      setStatusMsg("เกิดข้อผิดพลาดขณะเก็บตัวอย่าง ลองใหม่อีกครั้ง");
    }
  }, []);

  useEffect(() => {
    if (isCollecting && frameCount >= MAX_SIGN_FRAMES) {
      isCollectingRef.current = false;
      sampleBufferRef.current = [];
      setIsCollecting(false);
      setFrameCount(0);
      setStatusMsg("ครบขีดจำกัดก่อนกดจบท่า กรุณาอัดใหม่ให้ครบหนึ่งท่าภายใน 12 วินาที");
    }
  }, [frameCount, isCollecting]);

  const startCollecting = () => {
    if (!selectedClass) return;
    setDraftSample(null);
    sampleBufferRef.current = [];
    collectingClassRef.current = selectedClass;
    collectingStartedAtRef.current = performance.now();
    setFrameCount(0);
    isCollectingRef.current = true;
    setIsCollecting(true);
    setStatusMsg(`กำลังอัดท่า "${selectedClass}" · เริ่มทำท่าทันที แล้วกด “จบท่า” เมื่อทำครบ`);
  };

  const acceptDraft = () => {
    if (!draftSample) return;
    const updated = [...allSamples, draftSample];
    setAllSamples(updated);
    saveSamples(updated);
    setStatusMsg(`เก็บตัวอย่าง "${draftSample.className}" แล้ว สามารถอัดรอบถัดไปหรือส่งข้อมูลได้`);
    setDraftSample(null);
  };

  const cancelCollecting = () => {
    isCollectingRef.current = false;
    sampleBufferRef.current = [];
    setIsCollecting(false);
    setFrameCount(0);
    setStatusMsg("ยกเลิกการอัดท่านี้แล้ว");
  };

  const deleteClassData = (cls: string) => {
    const updated = allSamples.filter(s => s.className !== cls);
    setAllSamples(updated);
    saveSamples(updated);
    setStatusMsg(`ลบข้อมูล "${cls}" ในเบราว์เซอร์นี้แล้ว`);
  };

  const exportData = () => {
    const dataset = {
      format: "signtalk-landmarks-v1",
      sequenceLength: FRAMES_PER_SAMPLE,
      features: 126,
      classes: GESTURE_CLASSES,
      samples: allSamples,
    };
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signtalk_training_data_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("ดาวน์โหลดไฟล์ JSON แล้ว ส่งไฟล์นี้ให้ผู้ดูแลโครงการเพื่อตรวจและรวมข้อมูลก่อนเทรน");
  };

  const importData = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const raw = JSON.parse(reader.result as string) as SampleData[] | { samples?: SampleData[] };
          const parsed = Array.isArray(raw) ? raw : raw.samples;
          if (!parsed || !Array.isArray(parsed)) throw new Error("Invalid dataset");
          const valid = parsed.every(sample =>
            GESTURE_CLASSES.includes(sample.className) &&
            Number.isFinite(sample.timestamp) &&
            Array.isArray(sample.landmarks) && sample.landmarks.length === FRAMES_PER_SAMPLE &&
            sample.landmarks.every(frame => Array.isArray(frame) && frame.length === 126 && frame.every(Number.isFinite))
          );
          if (!valid) throw new Error("Invalid landmark sample");
          const seenIds = new Set(allSamples.map(sample => sample.id));
          const importedSessionId = crypto.randomUUID();
          const imported = parsed.flatMap(sample => {
            const id = sample.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sample.id)
              ? sample.id : crypto.randomUUID();
            if (seenIds.has(id)) return [];
            seenIds.add(id);
            return [{ ...sample, id, sessionId: sample.sessionId || importedSessionId, uploadedBy: undefined }];
          });
          const merged = [...allSamples, ...imported];
          setAllSamples(merged);
          saveSamples(merged);
          setStatusMsg(`📥 นำเข้าข้อมูลใหม่ ${imported.length} ตัวอย่างเรียบร้อย`);
        } catch {
          setStatusMsg("❌ ไฟล์ไม่ถูกต้อง");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const clearAllData = () => {
    if (!confirm("ลบข้อมูลในเบราว์เซอร์นี้ทั้งหมด? กรุณาส่งออกไฟล์สำรองก่อนลบ")) return;
    setAllSamples([]);
    saveSamples([]);
    setStatusMsg("ล้างข้อมูลในเบราว์เซอร์นี้ทั้งหมดแล้ว");
  };

  const totalSamples = allSamples.length;
  const readyClasses = GESTURE_CLASSES.filter(cls => (progress[cls] || 0) > 0).length;

  return (
    <div className="min-h-screen pb-20" style={{ background: "oklch(0.985 0.004 90)" }}>
      <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="mb-6 flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-3">
            <Link href="/">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition" aria-label="กลับหน้าแรก">
                <ArrowLeft className="h-4 w-4 text-slate-500" />
              </div>
            </Link>
            <div>
              <p className="text-sm font-semibold text-sky-700">Sign Talk · ข้อมูลสำหรับฝึก AI</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">เก็บตัวอย่างท่ามือ</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">เลือกคำ อัดท่าตั้งแต่เริ่มจนจบ ตรวจตัวอย่าง แล้วส่งออกไฟล์ให้ผู้ดูแลนำไปฝึกโมเดล</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-[52px] sm:pl-0">
            <button onClick={importData} disabled={!isStorageReady} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-40">
              <Upload className="h-4 w-4" /> นำเข้าไฟล์
            </button>
            <button onClick={exportData} disabled={!isStorageReady || totalSamples === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-40">
              <Download className="h-4 w-4" /> ส่งออกไฟล์ JSON
            </button>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600" aria-live="polite">
          <span><strong className="font-bold text-slate-900">{totalSamples}</strong> ตัวอย่างในเบราว์เซอร์นี้</span>
          <span><strong className="font-bold text-slate-900">{readyClasses}</strong> คำที่เริ่มเก็บแล้ว</span>
          <span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", !stream || isLoadingModel || handDetectionError ? "bg-slate-400" : "bg-emerald-500")} />{!stream ? "ยังไม่เปิดกล้อง" : isLoadingModel ? "กำลังเตรียมระบบตรวจมือ" : handDetectionError ? "ระบบตรวจมือมีปัญหา" : "กล้องพร้อม"}</span>
        </div>

        <section className="group mb-5 rounded-2xl bg-white shadow-sm" aria-labelledby="model-progress-heading">
          <button
            type="button"
            aria-expanded={isTrainingReportExpanded}
            aria-controls="model-training-report"
            onClick={() => setIsTrainingReportExpanded(expanded => !expanded)}
            className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 sm:px-5"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              {trainingReport?.status === "running" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span id="model-progress-heading" className="block text-sm font-bold text-slate-900">ความคืบหน้าโมเดล</span>
              <span className={cn("mt-0.5 block text-xs", trainingReport?.status === "failed" ? "text-red-700" : trainingReport?.status === "running" ? "text-sky-700" : "text-slate-500")}>
                {!trainingReport ? "ยังไม่มีรายงานการฝึก" : trainingReport.status === "running" ? `กำลังฝึก · epoch ${trainingReport.epoch}/${trainingReport.epochs}` : trainingReport.status === "completed" ? trainingReport.evaluationSplit === "all-data-no-evaluation" ? `ฝึกครบ ${trainingReport.epoch}/${trainingReport.epochs} epochs · ใช้ ${trainingReport.totalSamples} คลิปทั้งหมด` : `ฝึกเสร็จแล้ว · ${trainingReport.epoch}/${trainingReport.epochs} epochs` : "การฝึกครั้งล่าสุดไม่สำเร็จ"}
              </span>
            </span>
            <span className="text-xs font-semibold text-slate-500">{isTrainingReportExpanded ? "ซ่อนรายละเอียด" : "ดูรายละเอียด"}</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200", isTrainingReportExpanded && "rotate-180")} aria-hidden="true" />
          </button>

          <div id="model-training-report" hidden={!isTrainingReportExpanded} className="border-t border-slate-100 px-4 pb-4 pt-3 sm:px-5">
            {!trainingReport && <p className="text-sm text-slate-600">ยังไม่มีรายงานการฝึก ชุดข้อมูลที่เก็บในหน้านี้จะยังไม่ถูกนำไปฝึกจนกว่าจะส่งออกและรันตัวเทรน</p>}
            {trainingReport && (
              <>
                <p className="text-sm text-slate-600">
                  {trainingReport.status === "running" ? "กำลังอัปเดตผลทุก 2 วินาที" : trainingReport.status === "completed" ? trainingReport.evaluationSplit === "all-data-no-evaluation" ? `โมเดลล่าสุดใช้คลิปต้นฉบับทั้ง ${trainingReport.totalSamples} คลิป จาก ${trainingReport.classes.length} คำฝึก` : `โมเดลล่าสุดใช้คลิปต้นฉบับ ${trainingReport.totalSamples} คลิป จาก ${trainingReport.classes.length} คำ` : "ดูรายละเอียดการฝึกครั้งล่าสุดด้านล่าง"}
                  {trainingReport.status === "completed" && trainingReport.evaluationSplit === "all-data-no-evaluation" ? "." : ""}
                  {trainingReport.status === "completed" && Number.isFinite(trainingReport.testAccuracy) ? ` · ผลทดสอบ ${((trainingReport.testAccuracy || 0) * 100).toFixed(1)}%` : ""}
                </p>
                {trainingReport.evaluationSplit === "all-data-no-evaluation" && (
                  <p className="mt-1 text-xs leading-relaxed text-amber-800">ข้อควรรู้: รอบนี้ใช้ทุกคลิปฝึก จึงไม่มีชุดตรวจสอบ/ทดสอบแยก และไม่มีคะแนนทดสอบจากข้อมูลที่ไม่เคยเห็น</p>
                )}
                {trainingReport.status === "completed" && (
                  <p className="mt-1 text-xs text-slate-500">ฝึกเสร็จเมื่อ {new Date(trainingReport.completedAt || trainingReport.startedAt).toLocaleString("th-TH")}</p>
                )}
                {trainingReport.status === "running" && (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={trainingReport.epochs} aria-valuenow={trainingReport.epoch} aria-label="ความคืบหน้าการฝึกโมเดล">
                    <div className="h-full rounded-full bg-sky-600 transition-[width] duration-300" style={{ width: `${Math.min(100, trainingReport.epoch / Math.max(1, trainingReport.epochs) * 100)}%` }} />
                  </div>
                )}
                <div className="mt-3 overflow-x-auto">
                  <table className={cn("w-full text-left text-sm", trainingReport.evaluationSplit === "all-data-no-evaluation" ? "min-w-[22rem]" : "min-w-[32rem]")}>
                    <thead className="text-xs text-slate-500">
                      <tr>
                        <th scope="col" className="pb-2 pr-4 font-semibold">คำ</th>
                        {trainingReport.evaluationSplit === "all-data-no-evaluation" ? (
                          <>
                            <th scope="col" className="pb-2 px-3 text-right font-semibold">คลิปที่ใช้ฝึก</th>
                            <th scope="col" className="pb-2 pl-3 text-right font-semibold">ชุดฝึกหลัง augmentation</th>
                          </>
                        ) : (
                          <>
                            <th scope="col" className="pb-2 px-3 text-right font-semibold">คลิปทั้งหมด</th>
                            <th scope="col" className="pb-2 px-3 text-right font-semibold">ฝึก</th>
                            <th scope="col" className="pb-2 px-3 text-right font-semibold">ตรวจสอบ</th>
                            <th scope="col" className="pb-2 pl-3 text-right font-semibold">ทดสอบ</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {trainingReport.classes.map(item => (
                        <tr key={item.name} className="border-t border-slate-100">
                          <th scope="row" className="py-2 pr-4 font-semibold text-slate-900">{item.name}</th>
                          {trainingReport.evaluationSplit === "all-data-no-evaluation" ? (
                            <>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{item.trainSamples}</td>
                              <td className="py-2 pl-3 text-right tabular-nums text-slate-600">{item.augmentedTrainingSamples}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{item.totalSamples}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{item.trainSamples}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{item.validationSamples}</td>
                              <td className="py-2 pl-3 text-right tabular-nums text-slate-600">{item.testSamples}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {trainingReport.evaluationSplit === "recording-held-out" && (
                  <p className="mt-3 text-xs leading-relaxed text-amber-800">ผลตรวจแบ่งจากคลิปของผู้เก็บข้อมูล {trainingReport.contributorCount} คน ใน {trainingReport.sessionCount} รอบเก็บ จึงยังไม่ยืนยันผลกับผู้ใช้หรือรอบเก็บใหม่</p>
                )}
                {trainingReport.status === "failed" && trainingReport.error && <p className="mt-2 text-sm text-red-700">{trainingReport.error}</p>}
              </>
            )}
          </div>
        </section>

        <div className="grid lg:grid-cols-[1fr_380px] gap-5">
          {/* Camera Panel */}
          <div className="relative bg-black rounded-3xl overflow-hidden shadow-xl" style={{ minHeight: 360 }}>
            {!stream && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
                <Camera className="h-9 w-9 text-sky-300" aria-hidden="true" />
                <p className="text-lg font-bold">เปิดกล้องเพื่อเก็บท่ามือ</p>
                <p className="max-w-sm text-sm text-slate-300">ระบบจะขอสิทธิ์กล้องเมื่อคุณกดปุ่มนี้ ไม่มีการส่งวิดีโอเข้าเซิร์ฟเวอร์</p>
                <button type="button" onClick={() => startCamera()} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">เปิดกล้อง</button>
                {cameraError && <p role="alert" className="text-sm text-red-200">เปิดกล้องไม่สำเร็จ: {cameraError}</p>}
              </div>
            )}
            {stream && handDetectionError && (
              <p role="alert" className="absolute inset-x-4 top-4 z-40 rounded-xl bg-red-950/90 p-3 text-sm text-red-100">{handDetectionError} ปิดกล้องแล้วเปิดอีกครั้งเพื่อลองใหม่</p>
            )}
            {(stream && isLoadingModel) && (
              <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
                <div className="text-center space-y-4">
                  <Loader2 className="h-10 w-10 animate-spin text-white mx-auto" />
                  <p className="text-sm font-medium text-white/80">กำลังเตรียมระบบตรวจมือ...</p>
                </div>
              </div>
            )}

            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover scale-x-[-1]" />
            <canvas ref={canvasRef} width={640} height={360} className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-x-[-1]" />

            {/* Collecting overlay */}
            <AnimatePresence>
              {isCollecting && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 ring-4 ring-pink-500/60 ring-inset rounded-3xl pointer-events-none"
                >
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-pink-500 text-white rounded-full text-xs font-black flex items-center gap-2">
                    <div className="h-2 w-2 bg-white rounded-full animate-pulse" />
                    กำลังอัด {frameCount} เฟรม · กดจบท่าเมื่อทำครบ
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom controls */}
            <div className="absolute bottom-4 left-4 right-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                disabled={isCollecting}
                className="h-11 min-w-0 flex-1 rounded-xl border border-white/30 bg-slate-900/85 px-4 text-sm font-semibold text-white appearance-none cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                style={{ backgroundImage: "url('data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"white\" stroke-width=\"3\"><path d=\"m6 9 6 6 6-6\"/></svg>')", backgroundRepeat: "no-repeat", backgroundPosition: "right 12px center" }}
              >
                <option value="" className="text-slate-800">เลือกคำที่ต้องการเก็บ...</option>
                {GESTURE_CLASSES.map(cls => (
                  <option key={cls} value={cls} className="text-slate-800">
                    {cls} ({progress[cls] || 0} ตัวอย่าง)
                  </option>
                ))}
              </select>

              {isCollecting ? (
                <div className="flex gap-2">
                  <button onClick={() => finishSample(collectingClassRef.current)} className="h-11 px-5 rounded-xl bg-sky-500 text-slate-950 font-bold text-sm flex items-center gap-2 hover:bg-sky-400 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                    <Square className="h-3.5 w-3.5 fill-current" /> จบท่า
                  </button>
                  <button onClick={cancelCollecting} className="h-11 px-4 rounded-xl bg-slate-800 text-white font-semibold text-sm hover:bg-slate-700 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">ยกเลิก</button>
                </div>
              ) : (
                <button
                  onClick={startCollecting}
                  disabled={!stream || !selectedClass || isLoadingModel || isLoadingSamples || !isStorageReady || !!handDetectionError}
                  className="h-11 px-5 rounded-xl bg-sky-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-sky-400 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40"
                >
                  <Camera className="h-3.5 w-3.5" /> เริ่มอัดท่า
                </button>
              )}
            </div>
          </div>

          {/* Gesture Class Progress List */}
          <div className="flex flex-col rounded-3xl bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">เลือกคำและดูจำนวนตัวอย่าง</h2>
              <span className="text-xs text-slate-500">เป้าหมายเริ่มต้น {INITIAL_GOAL_PER_CLASS}/คำ</span>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[320px] pr-1">
              {GESTURE_CLASSES.map(cls => {
                const count = progress[cls] || 0;
                const pct = Math.min(100, Math.round((count / INITIAL_GOAL_PER_CLASS) * 100));
                const isComplete = count >= INITIAL_GOAL_PER_CLASS;
                const isActive = selectedClass === cls;

                return (
                  <div key={cls} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedClass(cls)}
                      disabled={isCollecting}
                      aria-pressed={isActive}
                      aria-label={`เลือกท่า ${cls} เก็บแล้ว ${count} ตัวอย่าง`}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed",
                        isActive ? "border-sky-300 bg-sky-50" : "border-transparent hover:bg-slate-50",
                        isComplete && "border-emerald-200 bg-emerald-50/30"
                      )}
                    >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-black text-slate-700 truncate">{cls}</span>
                        <span className="text-xs font-bold text-slate-500">{count} ตัวอย่าง</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div
                          className={cn("h-full rounded-full", isComplete ? "bg-emerald-400" : "bg-sky-500")}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </div>
                    </div>
                    {isComplete ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400 flex-shrink-0" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-200 flex-shrink-0" />
                    )}
                    </button>
                    {count > 0 && (
                      <button type="button" onClick={() => deleteClassData(cls)}
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600"
                        aria-label={`ลบข้อมูล ${cls}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

          </div>
        </div>

        {draftSample && (
          <section aria-label="ตรวจตัวอย่างก่อนเก็บ" className="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:p-5">
            <p className="text-sm font-black text-sky-950">ตรวจตัวอย่างก่อนเก็บ: {draftSample.className}</p>
            <p className="mt-1 text-sm text-sky-900">อัดครบ {((draftSample.captureDurationMs ?? 0) / 1000).toFixed(1)} วินาที จาก {draftSample.sourceFrames?.length} เฟรม ตรวจว่าท่าเริ่มและจบครบจริง ถ้าไม่ครบให้อัดใหม่</p>
            {draftSample.sourceFrames && <SignClipPreview frames={draftSample.sourceFrames} />}
            <p className="mt-2 text-xs text-sky-900">ภาพนี้เป็นพิกัดมือที่บันทึกไว้ ไม่ใช่วิดีโอใบหน้าหรือภาพจากกล้อง</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={acceptDraft} className="min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600">เก็บตัวอย่างนี้</button>
              <button onClick={startCollecting} className="min-h-11 rounded-xl border border-sky-300 bg-white px-5 text-sm font-bold text-sky-950 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600">อัดใหม่</button>
            </div>
          </section>
        )}

        {/* Status & Logs */}
        <AnimatePresence>
          {statusMsg && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-4 p-3 bg-white border border-slate-100 rounded-xl shadow-sm"
            >
              <p className="text-xs font-bold text-slate-700">{statusMsg}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">จัดการข้อมูลในเบราว์เซอร์</p>
          <p className="mt-1">ส่งออกไฟล์สำรองก่อนล้างข้อมูล ข้อมูลที่ลบจากเบราว์เซอร์นี้จะกู้คืนไม่ได้หากไม่มีไฟล์สำรอง</p>
          <button onClick={clearAllData} disabled={!isStorageReady || totalSamples === 0} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600 disabled:opacity-40">
            <Trash2 className="h-4 w-4" /> ล้างข้อมูลทั้งหมดในเบราว์เซอร์
          </button>
        </div>
      </div>
    </div>
  );
}
