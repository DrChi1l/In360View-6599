-- Only newly issued review links get a deadline. Existing links are not backdated.
ALTER TABLE public.tenant_reports ADD COLUMN IF NOT EXISTS review_due_at timestamp(3);
