export type SignObservation = {
  label: string | null;
  confidence: number;
  margin: number;
  handPresent: boolean;
  atMs: number;
};

export type SignDecision = {
  preview: string | null;
  commit: string | null;
  confidence: number;
};

const MIN_CONFIDENCE = 0.85;
const MIN_MARGIN = 0.12;
const MIN_CONSISTENT_VOTES = 3;
const HAND_GAP_MS = 300;
const PREVIEW_FRESHNESS_MS = 800;

/** Converts noisy per-window guesses into one preview and one confirmed word. */
export function createSignDecisionGate() {
  let recent: string[] = [];
  let preview: string | null = null;
  let previewConfidence = 0;
  let previewAt: number | null = null;
  let missingSince: number | null = null;
  let lastCommitted: string | null = null;
  let locked = false;

  const clearCandidate = () => {
    recent = [];
    preview = null;
    previewConfidence = 0;
    previewAt = null;
  };

  const confirm = (): string | null => {
    if (!preview || locked) return null;
    const word = preview;
    lastCommitted = word;
    locked = true;
    clearCandidate();
    return word;
  };

  const observe = (observation: SignObservation): SignDecision => {
    if (!observation.handPresent) {
      if (previewAt !== null && observation.atMs - previewAt > PREVIEW_FRESHNESS_MS) {
        clearCandidate();
      }
      missingSince ??= observation.atMs;
      if (observation.atMs - missingSince >= HAND_GAP_MS) {
        const commit = confirm();
        clearCandidate();
        locked = false;
        recent = [];
        return { preview: null, commit, confidence: 0 };
      }
      return { preview, commit: null, confidence: previewConfidence };
    }

    missingSince = null;
    const { label, confidence, margin } = observation;
    if (!label || label === "ปกติ" || confidence < MIN_CONFIDENCE || margin < MIN_MARGIN) {
      clearCandidate();
      return { preview: null, commit: null, confidence: 0 };
    }

    if (locked && label === lastCommitted) {
      clearCandidate();
      return { preview: null, commit: null, confidence: 0 };
    }
    if (locked && label !== lastCommitted) locked = false;

    recent.push(label);
    if (recent.length > 4) recent.shift();
    const sameVotes = recent.filter(value => value === label).length;
    if (sameVotes >= MIN_CONSISTENT_VOTES &&
      recent[recent.length - 2] === label) {
      preview = label;
      previewConfidence = confidence;
      previewAt = observation.atMs;
    } else if (preview !== label) {
      preview = null;
      previewConfidence = 0;
    }
    return { preview, commit: null, confidence: previewConfidence };
  };

  const reset = () => {
    clearCandidate();
    missingSince = null;
    lastCommitted = null;
    locked = false;
  };

  return { observe, confirm, reset };
}
