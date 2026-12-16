CREATE TABLE IF NOT EXISTS public.booking_check_in_uploads (
  id text PRIMARY KEY,
  booking_id text UNIQUE REFERENCES public.booking_requests(id) ON DELETE SET NULL,
  token_hash text UNIQUE NOT NULL,
  contact_hash text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 16 AND 10485760),
  expires_at timestamp(3) NOT NULL,
  staging_cleaned_at timestamp(3)
);

ALTER TABLE public.booking_check_in_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_check_in_uploads FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS booking_check_in_expiry_idx
  ON public.booking_check_in_uploads (expires_at);
