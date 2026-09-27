type Landmark = { x: number; y: number; z: number };

export type HandDetectionResult = {
  landmarks: Landmark[][];
  handedness?: Array<Array<{ categoryName: string }>>;
};

const FEATURES_PER_HAND = 21 * 3;
const TOTAL_FEATURES = FEATURES_PER_HAND * 2;

/** Match the left/right ordering and wrist-relative encoding used by collection. */
export function extractHandFeatures(result: HandDetectionResult): number[] {
  const hands = result.landmarks.slice(0, 2).map((landmarks, index) => ({
    landmarks,
    side: result.handedness?.[index]?.[0]?.categoryName,
  }));
  hands.sort((a, b) => {
    if (a.side === b.side) return 0;
    return a.side === "Left" ? -1 : 1;
  });

  const features: number[] = [];
  for (const { landmarks } of hands) {
    const wrist = landmarks[0];
    if (!wrist) continue;
    for (const point of landmarks.slice(0, 21)) {
      features.push(point.x - wrist.x, point.y - wrist.y, point.z - wrist.z);
    }
  }
  while (features.length < TOTAL_FEATURES) features.push(0);
  return features.slice(0, TOTAL_FEATURES);
}
