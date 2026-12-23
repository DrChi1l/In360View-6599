-- Preserve all evidence; legacy hashes remain null until another upload to the same item.
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS content_hash text;
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS source_hash text;
