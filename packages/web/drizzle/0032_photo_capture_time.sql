-- Original photo time only. Existing uploads are deliberately left unknown.
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS capture_time text;
