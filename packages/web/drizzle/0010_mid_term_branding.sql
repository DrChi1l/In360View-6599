-- Apply in Supabase before deploying the website update.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS report_logo text
  CHECK (report_logo ~ ('^branding/' || id::text || '/logo_[a-z0-9]+[.]png$'));
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS report_logo text
  CHECK (report_logo ~ ('^branding/' || user_id || '/logo_[a-z0-9]+[.]png$'));
