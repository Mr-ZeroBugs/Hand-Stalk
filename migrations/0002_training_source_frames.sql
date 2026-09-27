-- Additive source-observation storage for segmented-30-v3 clips.
-- Keep the existing 30x126 model tensor and all legacy rows unchanged.
ALTER TABLE public.training_samples
  ADD COLUMN IF NOT EXISTS source_frames jsonb;
