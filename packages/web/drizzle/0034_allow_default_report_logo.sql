-- Preserve the owner-scoped custom-logo restriction and allow the explicit default-branding marker.
-- Null remains valid for legacy records.
ALTER TABLE public.reports
  DROP CONSTRAINT reports_check,
  ADD CONSTRAINT reports_check CHECK (
    report_logo = 'in360view:default'
    OR report_logo ~ ('^branding/' || user_id || '/logo_[a-z0-9]+[.]png$')
  );
