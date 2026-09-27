export type DrawPoint = { x: number; y: number };
export type AirDrawObservation = {
  point: DrawPoint | null;
  poseDetected: boolean;
  isFresh: boolean;
  atMs: number;
};

export type AirDrawUpdate = {
  cursor: DrawPoint | null;
  mark: DrawPoint | null;
  stroke: { from: DrawPoint; to: DrawPoint } | null;
  started: boolean;
  isDrawing: boolean;
};

const MAX_GAP_MS = 320;
const MAX_JUMP = 0.22;

/** One new detector observation can add at most one stroke segment. */
export function createAirDrawingTracker() {
  let lastPoint: DrawPoint | null = null;
  let lastAt: number | null = null;
  let missedPoses = 0;
  let hasDrawn = false;
  let drawing = false;

  const reset = () => {
    lastPoint = null;
    lastAt = null;
    missedPoses = 0;
    hasDrawn = false;
    drawing = false;
  };

  const observe = ({ point, poseDetected, isFresh, atMs }: AirDrawObservation): AirDrawUpdate => {
    if (!isFresh) return { cursor: lastPoint, mark: null, stroke: null, started: false, isDrawing: drawing };

    if (!point || !poseDetected) {
      missedPoses++;
      if (missedPoses >= 2 || !point) {
        lastPoint = null;
        lastAt = null;
        drawing = false;
      }
      return { cursor: point, mark: null, stroke: null, started: false, isDrawing: drawing };
    }

    missedPoses = 0;
    if (lastAt === null || atMs - lastAt > MAX_GAP_MS) {
      lastPoint = point;
      lastAt = atMs;
      drawing = true;
      const started = !hasDrawn;
      hasDrawn = true;
      return { cursor: point, mark: point, stroke: null, started, isDrawing: true };
    }

    const previous = lastPoint!;
    const movement = Math.hypot(point.x - previous.x, point.y - previous.y);
    if (movement > MAX_JUMP) {
      lastPoint = point;
      lastAt = atMs;
      return { cursor: point, mark: null, stroke: null, started: false, isDrawing: true };
    }

    // Smooth small tracking jitter without making large intentional motions lag.
    const alpha = movement > 0.035 ? 0.98 : 0.82;
    const filtered = {
      x: previous.x + (point.x - previous.x) * alpha,
      y: previous.y + (point.y - previous.y) * alpha,
    };
    lastPoint = filtered;
    lastAt = atMs;
    drawing = true;
    const started = !hasDrawn;
    hasDrawn = true;
    return { cursor: filtered, mark: null, stroke: { from: previous, to: filtered }, started, isDrawing: true };
  };

  return { observe, reset };
}
