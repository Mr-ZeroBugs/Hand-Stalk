import { config } from "dotenv";
import { writeFile } from "node:fs/promises";

config({ path: ".env.local" });
config();

const [siteUrl, outputPath] = process.argv.slice(2);
const token = process.env.SIGNTALK_TRAINING_ADMIN_TOKEN;
const captureProtocol = process.env.SIGNTALK_CAPTURE_PROTOCOL || "segmented-30-v3";
if (!siteUrl || !outputPath || !token) {
  process.stderr.write("Usage: SIGNTALK_TRAINING_ADMIN_TOKEN=... node script/export-approved-training.mjs <site-url> <output.json>\n");
  process.exit(1);
}
if (!["segmented-30-v3", "fresh-30-v2", "legacy-unknown"].includes(captureProtocol)) {
  throw new Error("SIGNTALK_CAPTURE_PROTOCOL must be segmented-30-v3, fresh-30-v2, or legacy-unknown");
}

const samples = [];
let excluded = 0;
const reviewedBefore = new Date().toISOString();
let offset = 0;
do {
  const url = new URL("/api/training/admin/contributions", siteUrl);
  url.searchParams.set("status", "approved");
  url.searchParams.set("includeLandmarks", "true");
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("reviewedBefore", reviewedBefore);
  const response = await fetch(url, { headers: { "x-training-admin-token": token } });
  if (!response.ok) throw new Error(`Export failed with HTTP ${response.status}`);
  const page = await response.json();
  for (const sample of page.samples) {
    if ((sample.captureProtocol || "legacy-unknown") !== captureProtocol) {
      excluded++;
      continue;
    }
    samples.push({
      className: sample.className,
      captureProtocol: sample.captureProtocol,
      captureDurationMs: sample.captureDurationMs,
      landmarks: sample.landmarks,
      sourceFrames: sample.sourceFrames ?? null,
      contributorId: sample.contributorId,
      sessionId: sample.sessionId,
      timestamp: new Date(sample.capturedAt).getTime(),
    });
  }
  if (page.nextOffset === null) break;
  offset = page.nextOffset;
} while (true);

if (samples.length === 0) throw new Error("No approved recordings; export was not created");
const dataset = {
  format: "signtalk-landmarks-v1",
  captureProtocol,
  sequenceLength: 30,
  features: 126,
  reviewedBefore,
  classes: [...new Set(samples.map(sample => sample.className))],
  samples,
};
await writeFile(outputPath, JSON.stringify(dataset), { flag: "wx" });
process.stdout.write(`Exported ${samples.length} approved ${captureProtocol} recordings to ${outputPath}; excluded ${excluded} of another protocol\n`);
