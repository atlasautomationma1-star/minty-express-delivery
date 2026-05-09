CREATE TABLE IF NOT EXISTS public.otp_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT otp_requests_phone_format_chk CHECK (phone_number ~ '^\+212[0-9]{9}$'),
  CONSTRAINT otp_requests_code_format_chk CHECK (otp_code ~ '^[0-9]{4}$')
);

CREATE INDEX IF NOT EXISTS idx_otp_requests_phone_created_at
  ON public.otp_requests (phone_number, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_requests_created_at
  ON public.otp_requests (created_at);

ALTER TABLE public.otp_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS otp_requests_deny_all_mvp ON public.otp_requests;
CREATE POLICY otp_requests_deny_all_mvp
ON public.otp_requests
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);