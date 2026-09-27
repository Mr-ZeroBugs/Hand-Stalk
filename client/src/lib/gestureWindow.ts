// One sample and one live inference window use the same 30 fresh detector
// observations. At MediaPipe's nominal 100 ms cadence this covers ~2.9 s.
export const GESTURE_WINDOW_FRAMES = 30;
export const MIN_GESTURE_WINDOW_MS = 2400;
export const MAX_GESTURE_WINDOW_MS = 6000;

export type GestureWindowStatus = "collecting" | "ready" | "too-fast" | "too-slow";

export function assessGestureWindow(timestamps: readonly number[]): GestureWindowStatus {
  if (timestamps.length === 0) return "collecting";
  const elapsed = timestamps[timestamps.length - 1] - timestamps[0];
  if (elapsed > MAX_GESTURE_WINDOW_MS) return "too-slow";
  if (timestamps.length < GESTURE_WINDOW_FRAMES) return "collecting";
  if (elapsed < MIN_GESTURE_WINDOW_MS) return "too-fast";
  return "ready";
}
