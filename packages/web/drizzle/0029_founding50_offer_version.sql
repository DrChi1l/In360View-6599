ALTER TABLE public.founding50_waitlist
  ADD COLUMN IF NOT EXISTS offer_version text NOT NULL DEFAULT 'founding-original-v1'
  CHECK (offer_version IN ('founding-original-v1', 'intro-14d-v2'));
