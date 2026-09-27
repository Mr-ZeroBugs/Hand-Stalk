/** One complete, explicitly ended sign. The 30-frame tensor is derived only after capture. */
export const SIGN_MODEL_FRAMES = 30;
export const SIGN_FEATURES = 126;
export const MIN_SIGN_FRAMES = 6;
export const MAX_SIGN_FRAMES = 120;
export const MIN_SIGN_DURATION_MS = 500;
export const MAX_SIGN_DURATION_MS = 12000;
export const SEGMENTED_CAPTURE_PROTOCOL = "segmented-30-v3" as const;

export type CapturedSignFrame = {
  atMs: number;
  relative: number[];
  absolute: number[];
};

export type SourceSignFrame = {
  tMs: number;
  landmarks: number[];
};

export type PreparedSignClip = {
  captureProtocol: typeof SEGMENTED_CAPTURE_PROTOCOL;
  captureDurationMs: number;
  landmarks: number[][];
  sourceFrames: SourceSignFrame[];
};

export type SignClipResult =
  | { ok: true; clip: PreparedSignClip }
  | { ok: false; reason: "too-short" | "too-long" | "invalid-frames" };

export function prepareSignClip(frames: readonly CapturedSignFrame[]): SignClipResult {
  if (frames.length < MIN_SIGN_FRAMES) return { ok: false, reason: "too-short" };
  if (frames.length > MAX_SIGN_FRAMES) return { ok: false, reason: "too-long" };

  const first = frames[0].atMs;
  const duration = frames[frames.length - 1].atMs - first;
  if (duration < MIN_SIGN_DURATION_MS) return { ok: false, reason: "too-short" };
  if (duration > MAX_SIGN_DURATION_MS) return { ok: false, reason: "too-long" };
  if (frames.some((frame, index) =>
    !Number.isFinite(frame.atMs) ||
    (index > 0 && frame.atMs <= frames[index - 1].atMs) ||
    frame.relative.length !== SIGN_FEATURES ||
    frame.absolute.length !== SIGN_FEATURES ||
    frame.relative.some(value => !Number.isFinite(value)) ||
    frame.absolute.some(value => !Number.isFinite(value))
  )) return { ok: false, reason: "invalid-frames" };

  // Uniformly sample *time*, not raw indices. Nearest frames preserve the
  // absent-hand zero mask and both endpoints of the completed sign.
  const landmarks: number[][] = [];
  let cursor = 0;
  for (let index = 0; index < SIGN_MODEL_FRAMES; index++) {
    const target = first + duration * index / (SIGN_MODEL_FRAMES - 1);
    while (cursor + 1 < frames.length &&
      Math.abs(frames[cursor + 1].atMs - target) < Math.abs(frames[cursor].atMs - target)) {
      cursor++;
    }
    landmarks.push([...frames[cursor].relative]);
  }

  return {
    ok: true,
    clip: {
      captureProtocol: SEGMENTED_CAPTURE_PROTOCOL,
      captureDurationMs: Math.round(duration),
      landmarks,
      sourceFrames: frames.map(frame => ({
        tMs: Math.round(frame.atMs - first),
        landmarks: [...frame.absolute],
      })),
    },
  };
}
