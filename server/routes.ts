import type { Express } from "express";
import type { Server } from "http";
import multer from "multer";
import { translateSign, generateSignPose, restructureKeywords, analyzeFaceProfile } from "./gemini.js";
import { setupLiveWebSocket } from "./liveSign.js";
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { randomUUID, timingSafeEqual } from "crypto";
import { tts } from "edge-tts";
import { registerTrainingContributionRoutes } from "./trainingContributions.js";

// Setup multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

export async function registerRoutes(
  httpServer: Server,
  app: Express,
): Promise<Server> {

  registerTrainingContributionRoutes(app);

  app.post("/api/translate", upload.single("video"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: "No video provided" });
      }

      const { targetLanguage } = req.body;
      const text = await translateSign(req.file.buffer, targetLanguage || "Thai");

      res.json({ success: true, translatedText: text });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // DYNAMIC SIGN GENERATION (Gemini powered)
  app.post("/api/sign-gen", async (req, res) => {
    try {
      const { word } = req.body;
      if (!word) return res.status(400).json({ error: "No word provided" });

      const poseData = await generateSignPose(word);
      res.json({ success: true, poseData });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // REST KEYWORDS TO SENTENCE (On-Device restructuring via Gemini)
  app.post("/api/restructure", async (req, res) => {
    try {
      const { keywords, targetLanguage } = req.body;
      if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
        return res.status(400).json({ success: false, error: "No keywords provided" });
      }

      const sentence = await restructureKeywords(keywords, targetLanguage || "Thai");
      res.json({ success: true, sentence });
    } catch (error: any) {
      console.error("Restructuring Error:", error);
      res.status(500).json({ success: false, error: error.message || "Failed to restructure keywords" });
    }
  });

  // FACE FRAME ANALYSIS: Demographic analysis (Age, Gender) via Gemini
  app.post("/api/face/analyze", async (req, res) => {
    try {
      const { image } = req.body; // Expects a data URI (e.g. "data:image/jpeg;base64,...")
      if (!image) {
        return res.status(400).json({ success: false, error: "No image provided" });
      }

      // Convert base64 data to buffer
      const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");

      const result = await analyzeFaceProfile(buffer);
      res.json({ success: true, result });
    } catch (error: any) {
      console.error("Face Analysis Endpoint Error:", error);
      res.status(500).json({ success: false, error: error.message || "Failed to analyze face" });
    }
  });

  // TEXT TO SPEECH: Microsoft Edge Neural TTS via Python (Primary Engine with Custom Emotion Mapping)
  app.post("/api/tts", async (req, res) => {
    const { text, gender, ageRange, emotion } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: "No text provided" });
    }

    try {
      // Map voices
      const voice = gender === "male" ? "th-TH-NiwatNeural" : "th-TH-PremwadeeNeural";

      // Calculate dynamic speech rate and pitch based on age & emotion
      let ratePercent = 0; // % adjustment
      let pitchHz = 0;     // Hz adjustment

      // 1. Age-based adjustments
      if (ageRange === "children") {
        ratePercent += 12;
        pitchHz += 4;
      } else if (ageRange === "elderly") {
        ratePercent -= 12;
        pitchHz -= 3;
      }

      // 2. Emotion-based adjustments
      switch (emotion) {
        case "happy":
          ratePercent += 8;
          pitchHz += 3;
          break;
        case "sad":
          ratePercent -= 15;
          pitchHz -= 4;
          break;
        case "angry":
          ratePercent += 15;
          pitchHz -= 2;
          break;
        case "fearful":
          ratePercent += 12;
          pitchHz += 4;
          break;
        case "surprised":
          ratePercent += 12;
          pitchHz += 5;
          break;
        default:
          break; // neutral
      }

      const rate = (ratePercent >= 0 ? "+" : "") + ratePercent + "%";
      const pitch = (pitchHz >= 0 ? "+" : "") + pitchHz + "Hz";

      const { fileURLToPath: fu } = await import("url");
      const { dirname: dn } = await import("path");
      const __dir = dn(fu(import.meta.url));
      const pythonBin = path.join(__dir, "..", "training", ".venv", "bin", "edge-tts");
      const tmpFile = path.join("/tmp", `tts_${Date.now()}.mp3`);

      await new Promise<void>((resolve, reject) => {
        const proc = spawn(pythonBin, [
          "--voice", voice,
          `--rate=${rate}`,
          `--pitch=${pitch}`,
          "--text", text,
          "--write-media", tmpFile
        ]);
        proc.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`edge-tts exited with code ${code}`));
        });
        proc.on("error", reject);
      });

      const audioBuffer = fs.readFileSync(tmpFile);
      fs.unlinkSync(tmpFile); // clean up

      res.set({
        "Content-Type": "audio/mpeg",
        "Content-Length": audioBuffer.length
      });
      res.send(audioBuffer);
    } catch (error: any) {
      console.error("Edge TTS Engine Error:", error);
      res.status(500).json({ success: false, error: error.message || "Failed to synthesize speech" });
    }
  });


  // TRAINING: Receive landmarks data and trigger Python training
  app.post("/api/training/train", async (req, res) => {
    try {
      // Training is a privileged local operation. A contributor can submit
      // samples, but cannot replace the model currently served to everyone.
      const adminToken = process.env.SIGNTALK_TRAINING_ADMIN_TOKEN;
      if (!adminToken || process.env.VERCEL) {
        return res.status(503).json({ success: false, error: "Server-side training is not configured here" });
      }
      const suppliedToken = req.get("x-training-admin-token") || "";
      const expected = Buffer.from(adminToken);
      const supplied = Buffer.from(suppliedToken);
      if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
        return res.status(403).json({ success: false, error: "Admin access required" });
      }

      const { samples } = req.body;

      if (!samples || !Array.isArray(samples) || samples.length === 0) {
        return res.status(400).json({ success: false, error: "No training samples provided" });
      }
      if (samples.length > 10000 || samples.some((sample: any) =>
        typeof sample?.className !== "string" ||
        sample.className.length < 1 || sample.className.length > 80 ||
        !Array.isArray(sample.landmarks) || sample.landmarks.length !== 30 ||
        sample.landmarks.some((frame: unknown) =>
          !Array.isArray(frame) || frame.length !== 126 ||
          frame.some((value: unknown) => typeof value !== "number" || !Number.isFinite(value))
        )
      )) {
        return res.status(400).json({ success: false, error: "Invalid landmark sample; expected 30 frames × 126 finite numbers" });
      }

      const classNames = Array.from(new Set(samples.map((sample: any) => sample.className as string)));
      if (classNames.length < 2 || classNames.some(className =>
        samples.filter((sample: any) => sample.className === className).length < 10
      )) {
        return res.status(400).json({ success: false, error: "Need at least two classes with 10 recordings each" });
      }

      const __filename = fileURLToPath(import.meta.url);
      const __dirname = path.dirname(__filename);
      const trainingDir = path.join(__dirname, "..", "training");
      const runId = randomUUID();
      const runDir = path.join(trainingDir, "runs", runId);
      const dataDir = path.join(runDir, "data");
      const modelsDir = path.join(runDir, "models");
      const webModelDir = path.join(runDir, "web-model");
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(path.join(dataDir, "dataset.json"), JSON.stringify({
        format: "signtalk-landmarks-v1",
        sequenceLength: 30,
        features: 126,
        classes: classNames,
        samples,
      }));
      const trainingEnv = {
        ...process.env,
        SIGNTALK_DATA_PATH: dataDir,
        SIGNTALK_MODELS_DIR: modelsDir,
        SIGNTALK_WEB_MODEL_DIR: webModelDir,
      };

      // Run Python training script
      const logs: string[] = [];
      logs.push(`📦 Saved ${samples.length} samples across ${classNames.length} classes`);
      logs.push(`🧠 Starting LSTM training...`);

      const trainScript = path.join(trainingDir, "train_from_json.py");

      // Prefer the project environment so the web action uses the same
      // TensorFlow installation that was verified for the training scripts.
      const projectPython = path.join(trainingDir, ".venv", "bin", "python");
      const pythonCmd = fs.existsSync(projectPython)
        ? projectPython
        : await new Promise<string>((resolve) => {
          const check = spawn("which", ["python3"]);
          check.on("close", (code) => resolve(code === 0 ? "python3" : "python"));
          check.on("error", () => resolve("python"));
        });

      try {
        await new Promise<void>((resolve, reject) => {
          const proc = spawn(pythonCmd, [trainScript], {
            cwd: trainingDir,
            env: trainingEnv
          });

          proc.stdout.on("data", (data: Buffer) => {
            const lines = data.toString().trim().split("\n");
            for (const line of lines) {
              if (line.trim()) logs.push(line.trim());
            }
          });

          proc.stderr.on("data", (data: Buffer) => {
            const lines = data.toString().trim().split("\n");
            for (const line of lines) {
              if (line.trim()) logs.push(`[stderr] ${line.trim()}`);
            }
          });

          proc.on("close", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`Training script exited with code ${code}`));
          });

          proc.on("error", reject);
        });

        // After training, run conversion to TF.js
        logs.push(`✅ Training complete`);
        logs.push(`🔄 Converting model to TensorFlow.js...`);

        const convertScript = path.join(trainingDir, "convert_model.py");
        try {
          await new Promise<void>((resolve, reject) => {
            const proc2 = spawn(pythonCmd, [convertScript], {
              cwd: trainingDir,
              env: trainingEnv
            });

            proc2.stdout.on("data", (data: Buffer) => {
              const lines = data.toString().trim().split("\n");
              for (const line of lines) {
                if (line.trim()) logs.push(line.trim());
              }
            });

            proc2.stderr.on("data", (data: Buffer) => {
              const lines = data.toString().trim().split("\n");
              for (const line of lines) {
                if (line.trim()) logs.push(`[stderr] ${line.trim()}`);
              }
            });

            proc2.on("close", (code) => {
              if (code === 0) resolve();
              else reject(new Error(`Convert script exited with code ${code}`));
            });

            proc2.on("error", reject);
          });
          logs.push(`✅ Candidate model converted in training/runs/${runId}/web-model/`);
        } catch (convErr: any) {
          logs.push(`⚠️ Conversion step failed: ${convErr.message}`);
        }

        res.json({ success: true, runId, logs });
      } catch (trainErr: any) {
        logs.push(`❌ Training failed: ${trainErr.message}`);
        res.json({ success: false, error: trainErr.message, logs });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message, logs: [] });
    }
  });

  // The old shared autosave file let contributors overwrite each other's work.
  // Keep the file on disk for manual recovery, but do not expose it over HTTP.
  app.all(["/api/training/save-autosave", "/api/training/load-autosave"], (_req, res) => {
    res.status(410).json({ success: false, error: "Shared autosave retired; export local data until contributor storage is configured" });
  });

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Setup Gemini Live WebSocket
  setupLiveWebSocket(httpServer);

  return httpServer;
}
