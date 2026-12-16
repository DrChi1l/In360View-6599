BEGIN;
CREATE TABLE IF NOT EXISTS public.report_templates (
  id text PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  report_type text NOT NULL CHECK (report_type IN ('check_in','check_out','mid_term','inventory_only')),
  config jsonb NOT NULL CHECK (jsonb_typeof(config)='object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  reference_key text,
  reference_name text,
  reference_type text,
  reference_bytes integer CHECK (reference_bytes IS NULL OR reference_bytes BETWEEN 1 AND 2097152),
  archived_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((reference_key IS NULL AND reference_name IS NULL AND reference_type IS NULL AND reference_bytes IS NULL)
    OR (reference_key IS NOT NULL AND reference_name IS NOT NULL AND reference_type IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document') AND reference_bytes IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS report_templates_owner_idx ON public.report_templates(owner_id,archived_at);
ALTER TABLE public.report_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.report_templates FROM PUBLIC, anon, authenticated;

-- Deliberately independent of the editable template and any uploaded artwork.
-- A staff edit to a style cannot alter an issued report or any applied draft.
CREATE TABLE IF NOT EXISTS public.report_template_snapshots (
  report_id text PRIMARY KEY REFERENCES public.reports(id) ON DELETE CASCADE,
  source_template_id text NOT NULL,
  template_name text NOT NULL,
  template_version integer NOT NULL CHECK (template_version > 0),
  config jsonb NOT NULL CHECK (jsonb_typeof(config)='object')
);
ALTER TABLE public.report_template_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.report_template_snapshots FROM PUBLIC, anon, authenticated;
-- Reserve before uploading; a failed request leaves a bounded, retryable cleanup record.
CREATE TABLE IF NOT EXISTS public.report_template_reference_objects (
  storage_key text PRIMARY KEY,
  owner_id uuid NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 2097152),
  cleanup_after timestamptz
);
CREATE INDEX IF NOT EXISTS report_template_objects_cleanup_idx ON public.report_template_reference_objects(cleanup_after);
CREATE INDEX IF NOT EXISTS report_template_objects_owner_idx ON public.report_template_reference_objects(owner_id);
ALTER TABLE public.report_template_reference_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.report_template_reference_objects FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.queue_deleted_report_template_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.reference_key IS NOT NULL THEN
    UPDATE public.report_template_reference_objects SET cleanup_after = now()
    WHERE storage_key = OLD.reference_key;
  END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_deleted_report_template_reference() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS report_template_reference_on_delete ON public.report_templates;
CREATE TRIGGER report_template_reference_on_delete AFTER DELETE ON public.report_templates
FOR EACH ROW EXECUTE FUNCTION public.queue_deleted_report_template_reference();
COMMIT;
