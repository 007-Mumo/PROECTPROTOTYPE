-- 1. Add mac_address to transactions
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS mac_address text;

-- 2. webhook_logs table
CREATE TABLE IF NOT EXISTS public.webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'payhero',
  external_reference text,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;

-- No public access to webhook logs (service role bypasses RLS).
-- Intentionally no policies created.

CREATE INDEX IF NOT EXISTS webhook_logs_external_reference_idx
  ON public.webhook_logs (external_reference);

CREATE INDEX IF NOT EXISTS webhook_logs_received_at_idx
  ON public.webhook_logs (received_at DESC);

-- 3. Public status lookup on transactions (by external_reference only).
-- This lets the unauthenticated portal poll payment status.
-- We expose only what an unauthenticated client legitimately needs.
CREATE OR REPLACE FUNCTION public.get_payment_status(_external_reference text)
RETURNS TABLE (
  external_reference text,
  status public.transaction_status,
  amount_kes numeric,
  phone_number text,
  mac_address text,
  transaction_id uuid,
  session_id uuid,
  session_expires_at timestamptz,
  session_active boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.external_reference,
    t.status,
    t.amount_kes,
    t.phone_number,
    t.mac_address,
    t.id AS transaction_id,
    s.id AS session_id,
    s.expires_at AS session_expires_at,
    s.is_active AS session_active
  FROM public.transactions t
  LEFT JOIN public.portal_sessions s ON s.transaction_id = t.id
  WHERE t.external_reference = _external_reference
  ORDER BY t.created_at DESC
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_payment_status(text) TO anon, authenticated;

-- 4. Helpful index for status lookups
CREATE INDEX IF NOT EXISTS transactions_external_reference_idx
  ON public.transactions (external_reference);

CREATE INDEX IF NOT EXISTS transactions_phone_number_idx
  ON public.transactions (phone_number);