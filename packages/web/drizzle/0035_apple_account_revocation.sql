BEGIN;
-- Only the server's database role can access this encrypted credential table.
-- A normal auth-account deletion removes its stored provider credential too.
CREATE TABLE public.apple_account_revocation_tokens (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  apple_subject text NOT NULL,
  client_id text NOT NULL,
  encrypted_token text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.apple_account_revocation_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apple_account_revocation_tokens FROM PUBLIC, anon, authenticated;
ALTER TABLE public.account_deletion_requests ADD COLUMN apple_revocation_status text NOT NULL DEFAULT 'none';
ALTER TABLE public.account_deletion_requests ADD CONSTRAINT account_deletion_apple_revocation_status
  CHECK (apple_revocation_status IN ('none','pending','revoked','manual_required'));
UPDATE public.account_deletion_requests r SET apple_revocation_status = 'pending'
WHERE r.completed_at IS NULL AND EXISTS
  (SELECT 1 FROM auth.identities i WHERE i.user_id = r.user_id AND i.provider = 'apple');
COMMIT;
