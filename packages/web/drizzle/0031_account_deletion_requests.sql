BEGIN;
-- No cascade from auth.users: the operator must be able to send a completion
-- receipt after the login has been removed. The contact details are then cleared.
CREATE TABLE public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
  contact_email text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT account_deletion_lifecycle CHECK (
    (completed_at IS NULL AND user_id IS NOT NULL AND contact_email IS NOT NULL)
    OR (completed_at IS NOT NULL AND user_id IS NULL AND contact_email IS NULL)
  )
);
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_requests FROM PUBLIC, anon, authenticated;
CREATE INDEX account_deletion_requests_open_idx ON public.account_deletion_requests(requested_at) WHERE completed_at IS NULL;
COMMIT;
