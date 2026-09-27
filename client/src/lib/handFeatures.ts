type Landmark = { x: number; y: number; z: number };

export type HandDetectionResult = {
  landmarks: Landmark[][];
  handedness?: Array<Array<{ categoryName: string }>>;
};

const FEATURES_PER_HAND = 21 * 3;
const TOTAL_FEATURES = FEATURES_PER_HAND * 2;

function orderedHands(result: HandDetectionResult) {
  const hands = result.landmarks.slice(0, 2).map((landmarks, index) => ({
    landmarks,
    side: result.handedness?.[index]?.[0]?.categoryName,
  }));
  hands.sort((a, b) => {
    if (a.side === b.side) return 0;
    return a.side === "Left" ? -1 : 1;
  });
  return hands;
}

function encodeHands(result: HandDetectionResult, wristRelative: boolean): number[] {
  const features: number[] = [];
  for (const { landmarks } of orderedHands(result)) {
    const wrist = landmarks[0];
    if (!wrist) continue;
    for (const point of landmarks.slice(0, 21)) {
      features.push(
        wristRelative ? point.x - wrist.x : point.x,
        wristRelative ? point.y - wrist.y : point.y,
        wristRelative ? point.z - wrist.z : point.z,
      );
    }
  }
  while (features.length < TOTAL_FEATURES) features.push(0);
  return features.slice(0, TOTAL_FEATURES);
}

/** Match the legacy model's wrist-relative, left/right ordered encoding. */
export function extractHandFeatures(result: HandDetectionResult): number[] {
  return encodeHands(result, true);
}

/** Preserve absolute image landmarks in new source clips for future spatial features. */
export function extractAbsoluteHandFeatures(result: HandDetectionResult): number[] {
  return encodeHands(result, false);
}
