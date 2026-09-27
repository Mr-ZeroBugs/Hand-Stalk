import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Loader2, Camera, CheckCircle2, Circle, Square,
  Download, Upload, Zap, ArrowLeft, BarChart3, Trash2,
  Brain, FolderOpen
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCamera } from "@/hooks/useCamera";
import { useHandDetection } from "@/hooks/useHandDetection";
import { extractHandFeatures } from "@/lib/handFeatures";
import { assessGestureWindow, GESTURE_WINDOW_FRAMES } from "@/lib/gestureWindow";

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
const FRAMES_PER_SAMPLE = GESTURE_WINDOW_FRAMES;

type LandmarkData = number[][];

interface SampleData {
  id?: string;
  className: string;
  landmarks: LandmarkData;
  timestamp: number;
  sessionId?: string;
  uploadedBy?: string;
  captureProtocol?: "fresh-30-v2" | "legacy-unknown";
  captureDurationMs?: number | null;
}

type ProgressMap = Record<string, number>;

export default function Training() {
  const { stream, error: cameraError, startCamera, stopCamera, videoRef } = useCamera();
  const { isLoading: isLoadingModel, error: handDetectionError, detectWithFreshness } = useHandDetection(!!stream);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Use refs for animation-loop-internal state to avoid re-render storms
  const sampleBufferRef = useRef<Array<{ features: number[]; capturedAt: number }>>([]);
  const isCollectingRef = useRef(false);
  const collectingClassRef = useRef("");
  const captureSessionIdRef = useRef(crypto.randomUUID());

  const [selectedClass, setSelectedClass] = useState<string>("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [allSamples, setAllSamples] = useState<SampleData[]>([]);
  const [statusMsg, setStatusMsg] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [remoteCount, setRemoteCount] = useState<number | null>(null);
  const [consentGiven, setConsentGiven] = useState(false);

  // Local collection is deliberately separate from the retired shared autosave.
  // Contributors should export their dataset until persistent storage is ready.
  useEffect(() => {
    const loadSavedData = () => {
      const saved = localStorage.getItem("signtalk-training-samples");
      if (saved) {
        try {
          const parsed = (JSON.parse(saved) as SampleData[]).map(sample => ({
            ...sample,
            id: sample.id || crypto.randomUUID(),
          }));
          setAllSamples(parsed);
          try { localStorage.setItem("signtalk-training-samples", JSON.stringify(parsed)); } catch { /* export remains available */ }
          const prog: ProgressMap = {};
          GESTURE_CLASSES.forEach(cls => {
            prog[cls] = parsed.filter(s => s.className === cls).length;
          });
          setProgress(prog);
        } catch { /* ignore */ }
      }
    };

    loadSavedData();
  }, []);

  // Persist local drafts; exporting JSON remains the durable backup path.
  const saveSamples = useCallback((samples: SampleData[]) => {
    try {
      localStorage.setItem("signtalk-training-samples", JSON.stringify(samples));
    } catch (e) {
      console.warn("Local training draft could not be saved:", e);
      setStatusMsg("พื้นที่บันทึกในเบราว์เซอร์เต็ม กรุณากดส่งออกข้อมูลทันที ก่อนปิดหน้านี้");
    }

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
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

        if (results?.landmarks && results.landmarks.length > 0) {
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
            if (sampleBufferRef.current.length < FRAMES_PER_SAMPLE) {
              sampleBufferRef.current = [...sampleBufferRef.current, {
                features: extractHandFeatures(results),
                capturedAt: performance.now(),
              }];
              // Update frame count display only every 3 frames to reduce re-renders
              if (sampleBufferRef.current.length % 3 === 0) {
                setFrameCount(sampleBufferRef.current.length);
              }
            }
          }
        }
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

    const windowStatus = assessGestureWindow(buffer.map(frame => frame.capturedAt));
    if (!currentSelectedClass || windowStatus !== "ready") {
      setStatusMsg(windowStatus === "too-slow"
        ? "ตรวจจับมือช้า/หลุดนานเกินไปสำหรับหนึ่งท่า กรุณาอัดใหม่ในสภาพแสงที่ดีขึ้น"
        : `อัดไม่ครบหน้าต่าง ${FRAMES_PER_SAMPLE} เฟรมใหม่ กรุณาอัดใหม่`);
      return;
    }

    try {
      const newSample: SampleData = {
        id: crypto.randomUUID(),
        className: currentSelectedClass,
        landmarks: buffer.map(frame => frame.features),
        timestamp: Date.now(),
        sessionId: captureSessionIdRef.current,
        captureProtocol: "fresh-30-v2",
        captureDurationMs: Math.round(buffer[buffer.length - 1].capturedAt - buffer[0].capturedAt),
      };
      // Update state and persist — saveSamples called OUTSIDE state updater
      setAllSamples(prev => {
        const updated = [...prev, newSample];
        // Schedule localStorage save asynchronously after render to avoid blocking
        setTimeout(() => saveSamples(updated), 0);
        return updated;
      });
      setStatusMsg(`เก็บท่า "${currentSelectedClass}" ${buffer.length} เฟรมใหม่ เรียบร้อย!`);
    } catch (err) {
      console.error("finishSample error:", err);
      setStatusMsg("เกิดข้อผิดพลาดขณะเก็บตัวอย่าง ลองใหม่อีกครั้ง");
    }
  }, [saveSamples]);

  useEffect(() => {
    if (isCollecting && frameCount >= FRAMES_PER_SAMPLE) finishSample(collectingClassRef.current);
  }, [frameCount, isCollecting, finishSample]);

  const startCollecting = () => {
    if (!selectedClass) return;
    sampleBufferRef.current = [];
    collectingClassRef.current = selectedClass;
    setFrameCount(0);
    isCollectingRef.current = true;
    setIsCollecting(true);
    setStatusMsg(`กำลังอัดท่า "${selectedClass}" · ระบบจะหยุดเองเมื่อครบ ${FRAMES_PER_SAMPLE} เฟรมใหม่`);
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
    setStatusMsg(`🗑️ ลบข้อมูล "${cls}" ในเบราว์เซอร์นี้แล้ว ข้อมูลที่ส่งเข้าศูนย์กลางยังอยู่`);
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
    setStatusMsg("ดาวน์โหลด dataset เรียบร้อยแล้ว นำไฟล์ไปไว้ที่ training/data/dataset.json");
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
    if (!confirm("ลบข้อมูลในเบราว์เซอร์นี้ทั้งหมด? ข้อมูลที่ส่งเข้าศูนย์กลางแล้วจะยังอยู่")) return;
    setAllSamples([]);
    saveSamples([]);
    setStatusMsg("🗑️ ล้างข้อมูลทั้งหมดแล้ว");
  };

  const clearUploadedLocal = () => {
    const count = allSamples.filter(sample => sample.uploadedBy).length;
    if (!count || !confirm(`ลบสำเนาในเบราว์เซอร์ของ ${count} ตัวอย่างที่ส่งแล้ว? ข้อมูลในศูนย์กลางจะยังอยู่`)) return;
    const remaining = allSamples.filter(sample => !sample.uploadedBy);
    setAllSamples(remaining);
    saveSamples(remaining);
    setStatusMsg(`ลบสำเนาในเบราว์เซอร์ ${count} ตัวอย่างแล้ว ข้อมูลในศูนย์กลางยังอยู่`);
  };

  const uploadPending = async () => {
    if (!consentGiven) {
      setStatusMsg("กรุณายืนยันความยินยอมก่อนส่งข้อมูล");
      return;
    }
    if (inviteCode.trim().length < 16) {
      setStatusMsg("กรุณากรอกรหัสเชิญที่ได้รับจากผู้ดูแล");
      return;
    }
    const pending = allSamples.filter(sample => !sample.uploadedBy);
    if (!pending.length) {
      setStatusMsg("ไม่มีตัวอย่างใหม่ที่ต้องส่ง");
      return;
    }
    setIsUploading(true);
    const uploadedIds = new Set<string>();
    let contributorId = "";
    let failure = "";
    try {
      for (const sample of pending) {
        const response = await fetch("/api/training/contributions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-training-invite": inviteCode.trim() },
          body: JSON.stringify({
            id: sample.id,
            className: sample.className,
            captureProtocol: sample.captureProtocol || "legacy-unknown",
            captureDurationMs: sample.captureDurationMs ?? null,
            landmarks: sample.landmarks,
            timestamp: sample.timestamp,
            sessionId: sample.sessionId || captureSessionIdRef.current,
            consent: true,
          }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          failure = result.error || `ส่งข้อมูลไม่สำเร็จ (${response.status})`;
          break;
        }
        uploadedIds.add(sample.id!);
        contributorId = result.contributorId;
      }
      if (uploadedIds.size) {
        const updated = allSamples.map(sample => uploadedIds.has(sample.id!)
          ? { ...sample, uploadedBy: contributorId }
          : sample);
        setAllSamples(updated);
        saveSamples(updated);
      }
      setStatusMsg(failure
        ? `ส่งแล้ว ${uploadedIds.size} ตัวอย่าง แต่หยุดเพราะ: ${failure}`
        : `ส่งข้อมูล ${uploadedIds.size} ตัวอย่างเข้าศูนย์กลางแล้ว รอผู้ดูแลตรวจ`);
      if (contributorId) {
        const response = await fetch("/api/training/contributions", {
          headers: { "x-training-invite": inviteCode.trim() },
        });
        if (response.ok) {
          const result = await response.json();
          setRemoteCount(result.samples?.filter((sample: { status: string }) => sample.status !== "withdrawn").length ?? null);
        }
      }
    } catch (error) {
      setStatusMsg(`เชื่อมต่อศูนย์กลางไม่ได้ ส่งแล้ว ${uploadedIds.size} ตัวอย่าง กรุณาลองอีกครั้ง`);
      if (uploadedIds.size) {
        const updated = allSamples.map(sample => uploadedIds.has(sample.id!)
          ? { ...sample, uploadedBy: contributorId }
          : sample);
        setAllSamples(updated);
        saveSamples(updated);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const totalSamples = allSamples.length;
  const completedClasses = GESTURE_CLASSES.filter(cls => (progress[cls] || 0) >= INITIAL_GOAL_PER_CLASS).length;
  const readyClasses = GESTURE_CLASSES.filter(cls => (progress[cls] || 0) > 0).length;

  return (
    <div className="min-h-screen pb-20" style={{ background: "oklch(0.985 0.004 90)" }}>
      <div className="max-w-[72rem] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition">
                <ArrowLeft className="h-4 w-4 text-slate-500" />
              </div>
            </Link>
            <div>
              <h1 className="text-xl font-black tracking-tight" style={{ color: "oklch(0.22 0.01 260)" }}>
                เทรนโมเดล AI
              </h1>
              <p className="text-[11px] font-bold" style={{ color: "oklch(0.5 0.01 260)" }}>
                เก็บพิกัดมือจากกล้อง · ส่งให้ตรวจ · ฝึกโมเดลแยกจากเว็บ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={importData} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition">
              <Upload className="h-3 w-3" /> นำเข้า
            </button>
            <button onClick={exportData} disabled={totalSamples === 0} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition disabled:opacity-40">
              <Download className="h-3 w-3" /> ส่งออก
            </button>
            <button onClick={clearAllData} disabled={totalSamples === 0} className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-black rounded-xl border border-red-200 bg-white text-red-500 hover:bg-red-50 transition disabled:opacity-40">
              <Trash2 className="h-3 w-3" /> ล้าง
            </button>
          </div>
        </div>

        {/* Progress Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: "ถึงเป้าหมายเริ่มต้น", value: `${completedClasses}/${GESTURE_CLASSES.length}`, icon: FolderOpen, color: "oklch(0.7 0.10 180)" },
            { label: "ตัวอย่างทั้งหมด", value: `${totalSamples}`, icon: BarChart3, color: "oklch(0.7 0.12 350)" },
            { label: "สถานะ", value: !stream ? "ปิดกล้อง" : isLoadingModel ? "โหลด..." : handDetectionError ? "มีปัญหา" : "พร้อม", icon: Zap, color: "oklch(0.82 0.12 80)" },
            { label: "เป้าหมายเริ่มต้น/คำ", value: `${INITIAL_GOAL_PER_CLASS}`, icon: Brain, color: "oklch(0.55 0.15 280)" },
          ].map(stat => (
            <div key={stat.label} className="p-3 bg-white border border-slate-100 rounded-xl flex items-center gap-3 shadow-sm">
              <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: `${stat.color}20` }}>
                <stat.icon className="h-4 w-4" style={{ color: stat.color }} />
              </div>
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{stat.label}</p>
                <p className="text-sm font-black text-slate-800">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mb-5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
          <div className="flex items-start gap-3">
            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
            <div>
              <p className="font-black">หน้านี้เก็บข้อมูลสำหรับเทรน ไม่ได้บันทึกไฟล์วิดีโอ MP4</p>
              <p className="mt-0.5 text-xs leading-relaxed text-sky-800">
                ระบบจะเก็บผลตรวจจับใหม่ 30 เฟรมต่อ 1 ท่า แล้วหยุดอัตโนมัติ (ประมาณ 3 วินาที) ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น กรุณาส่งออกไฟล์ไว้สำรอง
              </p>
              <p className="mt-1 text-xs leading-relaxed text-sky-800">40 ตัวอย่างเป็นเพียงเป้าหมายเริ่มต้น ไม่ใช่เกณฑ์ว่าท่านั้นแม่นแล้ว ควรเก็บจากหลายคน หลายรอบ และหลายสภาพแสง</p>
            </div>
          </div>
        </div>

        <section className="mb-5 rounded-2xl bg-white p-4 shadow-sm" aria-labelledby="contribution-heading">
          <h2 id="contribution-heading" className="text-base font-bold text-slate-900">ส่งตัวอย่างให้ทีมช่วยเทรน</h2>
          <p className="mt-1 text-sm text-slate-600">เก็บท่าในเบราว์เซอร์นี้ก่อน แล้วใส่รหัสเชิญเพื่อส่งเฉพาะตัวอย่างใหม่เข้าฐานข้อมูลกลาง ผู้ดูแลจะตรวจและอนุมัติก่อนนำไปฝึกโมเดล</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[220px] text-sm font-medium text-slate-700">
              รหัสเชิญส่วนตัว
              <input type="password" autoComplete="off" value={inviteCode} onChange={event => setInviteCode(event.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"
                placeholder="กรอกรหัสที่ผู้ดูแลส่งให้" />
            </label>
            <button type="button" onClick={uploadPending} disabled={isUploading || allSamples.length === 0 || !consentGiven}
              className="h-11 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-40">
              {isUploading ? "กำลังส่ง..." : `ส่งตัวอย่างใหม่ (${allSamples.filter(sample => !sample.uploadedBy).length})`}
            </button>
          </div>
          <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={consentGiven} onChange={event => setConsentGiven(event.target.checked)} className="mt-1 h-4 w-4" />
            <span>ยินยอมส่งพิกัดจุดมือ (ไม่ใช่วิดีโอ) และรหัสผู้ร่วมเก็บข้อมูลให้ทีมโครงการใช้ตรวจและฝึกโมเดล สามารถขอถอนข้อมูลที่ส่งแล้วได้</span>
          </label>
          {remoteCount !== null && <p className="mt-2 text-sm text-slate-600">บัญชีนี้มีข้อมูลในศูนย์กลาง {remoteCount} ตัวอย่าง</p>}
          {allSamples.some(sample => sample.uploadedBy) && (
            <button type="button" onClick={clearUploadedLocal} className="mt-2 text-sm font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900">
              ลบเฉพาะสำเนาในเบราว์เซอร์ของตัวอย่างที่ส่งแล้ว เพื่อคืนพื้นที่
            </button>
          )}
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
                  <p className="text-white/80 font-black text-xs uppercase tracking-widest">Loading MediaPipe Hands...</p>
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
                    กำลังอัด {frameCount}/{FRAMES_PER_SAMPLE} เฟรมใหม่
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom controls */}
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3">
              <select
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                disabled={isCollecting}
                className="flex-1 h-11 rounded-xl bg-white/15 backdrop-blur-xl border border-white/20 text-white text-sm font-bold px-4 appearance-none cursor-pointer"
                style={{ backgroundImage: "url('data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"white\" stroke-width=\"3\"><path d=\"m6 9 6 6 6-6\"/></svg>')", backgroundRepeat: "no-repeat", backgroundPosition: "right 12px center" }}
              >
                <option value="" className="text-slate-800">เลือกคลาสท่ามือ...</option>
                {GESTURE_CLASSES.map(cls => (
                  <option key={cls} value={cls} className="text-slate-800">
                    {cls} ({progress[cls] || 0} ตัวอย่าง)
                  </option>
                ))}
              </select>

              {isCollecting ? (
                <button onClick={cancelCollecting} className="h-11 px-5 rounded-xl bg-red-500 text-white font-black text-xs flex items-center gap-2 hover:bg-red-600 transition">
                  <Square className="h-3.5 w-3.5 fill-white" /> ยกเลิก
                </button>
              ) : (
                <button
                  onClick={startCollecting}
                  disabled={!stream || !selectedClass || isLoadingModel || !!handDetectionError}
                  className="h-11 px-5 rounded-xl bg-pink-500 text-white font-black text-xs flex items-center gap-2 hover:bg-pink-600 transition disabled:opacity-40"
                >
                  <Camera className="h-3.5 w-3.5" /> เริ่มอัดท่า
                </button>
              )}
            </div>
          </div>

          {/* Gesture Class Progress List */}
          <div className="bg-white border border-slate-100 rounded-3xl p-4 shadow-sm flex flex-col">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">ความคืบหน้ารายคลาส</h3>
            <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[320px] pr-1">
              {GESTURE_CLASSES.map(cls => {
                const count = progress[cls] || 0;
                const pct = Math.min(100, Math.round((count / INITIAL_GOAL_PER_CLASS) * 100));
                const isComplete = count >= INITIAL_GOAL_PER_CLASS;
                const isActive = selectedClass === cls;

                return (
                  <div
                    key={cls}
                    onClick={() => { if (!isCollecting) setSelectedClass(cls); }}
                    onKeyDown={event => {
                      if (!isCollecting && (event.key === "Enter" || event.key === " ")) {
                        event.preventDefault();
                        setSelectedClass(cls);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isActive}
                    aria-label={`เลือกท่า ${cls} เก็บแล้ว ${count} ตัวอย่าง`}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600",
                      isActive ? "border-pink-300 bg-pink-50/50" : "border-transparent hover:bg-slate-50",
                      isComplete && "border-emerald-200 bg-emerald-50/30"
                    )}
                  >
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteClassData(cls); }}
                      className="h-6 w-6 rounded-lg flex items-center justify-center hover:bg-red-100 transition opacity-40 hover:opacity-100 flex-shrink-0"
                      title={`ลบข้อมูล ${cls}`}
                    >
                      <Trash2 className="h-3 w-3 text-red-400" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-black text-slate-700 truncate">{cls}</span>
                        <span className="text-xs font-bold text-slate-500">{count} ตัวอย่าง</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div
                          className={cn("h-full rounded-full", isComplete ? "bg-emerald-400" : "bg-pink-400")}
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
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <p className="font-black text-slate-800">เก็บข้อมูลแล้วส่งออกไฟล์</p>
              <p className="mt-1">ข้อมูลยังไม่ถูกรวมกับของคนอื่นหรือใช้เทรนอัตโนมัติ กด “ส่งออก” เพื่อสำรองและส่งให้ผู้ดูแลตรวจ ก่อนนำไปเทรน</p>
            </div>
          </div>
        </div>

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

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-slate-100">
          <p className="text-sm font-black">เทรนโมเดลในเครื่อง</p>
          <p className="mt-1 text-xs text-slate-300">ส่งออก dataset แล้ววางไว้ที่ <code>training/data/dataset.json</code></p>
          <pre className="mt-3 overflow-x-auto text-[11px] leading-relaxed text-emerald-300">{`training/.venv/bin/python training/train_from_json.py
training/.venv/bin/python training/convert_model.py`}</pre>
        </div>

        {/* Instructions */}
        <div className="mt-8 grid sm:grid-cols-3 gap-3">
          {[
            { step: "1", title: "อัดท่าจนจบ", desc: "เลือกคลาส กดเริ่มอัด ทำท่าตั้งแต่ต้นจนจบจริง แล้วกดหยุด ระบบจะย่อทั้งท่าเป็น 30 เฟรม", color: "oklch(0.7 0.12 350)" },
            { step: "2", title: "ส่งข้อมูลให้ตรวจ", desc: "กดส่งออกไฟล์ JSON แล้วให้ผู้ดูแลรวมและตรวจคุณภาพข้อมูล ก่อนเริ่มเทรนในเครื่อง", color: "oklch(0.7 0.10 180)" },
            { step: "3", title: "ใช้งานจริง", desc: "ไปที่หน้าแปลภาษามือ เลือกโหมด On-Device AI เพื่อใช้โมเดลที่เทรนแล้ว", color: "oklch(0.82 0.12 80)" },
          ].map((s, i) => (
            <div key={s.step} className="p-4 bg-white border border-slate-100 rounded-2xl flex gap-3">
              <div className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${s.color}20`, color: s.color }}>
                <span className="text-sm font-black">{s.step}</span>
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-800 mb-0.5">{s.title}</h4>
                <p className="text-[11px] font-medium text-slate-500 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
