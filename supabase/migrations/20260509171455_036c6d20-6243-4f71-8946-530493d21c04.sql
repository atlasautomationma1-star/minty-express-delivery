CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT NOT NULL UNIQUE,
  full_name TEXT NULL,
  saved_instructions TEXT NULL,
  neighborhood_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT customers_phone_number_format_chk CHECK (phone_number ~ '^\+212[0-9]{9}$'),
  CONSTRAINT customers_neighborhood_id_fkey FOREIGN KEY (neighborhood_id) REFERENCES public.neighborhoods(id) ON DELETE RESTRICT
);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customers_deny_all_mvp ON public.customers;
CREATE POLICY customers_deny_all_mvp
ON public.customers
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);