-- Preview/sandbox use only. No live entitlements are derived from this table.
CREATE TABLE IF NOT EXISTS public.native_billing_test_receipts (
  provider text NOT NULL CHECK (provider IN ('apple','google')),
  purchase_key text NOT NULL CHECK (purchase_key ~ '^[0-9a-f]{64}$'),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id text NOT NULL CHECK (product_id IN ('tenancy_standard_monthly','tenancy_premium_monthly')),
  valid_until timestamptz NOT NULL,
  verified_at timestamptz NOT NULL,
  PRIMARY KEY (provider,purchase_key)
);
ALTER TABLE public.native_billing_test_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.native_billing_test_receipts FROM PUBLIC, anon, authenticated;
