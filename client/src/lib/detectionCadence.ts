/** Adaptive pacing for synchronous MediaPipe work on the browser main thread. */
export function nextDetectionIntervalMs(lastDetectionDurationMs: number): number {
  if (!Number.isFinite(lastDetectionDurationMs) || lastDetectionDurationMs < 0) return 100;
  return Math.round(Math.max(33, Math.min(160, lastDetectionDurationMs * 1.35)));
}
