-- PLANS
CREATE TABLE public.plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  price_kes NUMERIC(10,2) NOT NULL CHECK (price_kes >= 0),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  download_kbps INTEGER,
  upload_kbps INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active plans"
  ON public.plans FOR SELECT
  USING (is_active = true);

-- TRANSACTIONS
CREATE TYPE public.transaction_status AS ENUM ('pending', 'success', 'failed', 'cancelled');

CREATE TABLE public.transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  payhero_reference TEXT UNIQUE,
  external_reference TEXT,
  amount_kes NUMERIC(10,2) NOT NULL,
  phone_number TEXT NOT NULL,
  status public.transaction_status NOT NULL DEFAULT 'pending',
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own transactions"
  ON public.transactions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions"
  ON public.transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_transactions_user ON public.transactions(user_id);
CREATE INDEX idx_transactions_status ON public.transactions(status);

-- PORTAL SESSIONS
CREATE TABLE public.portal_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  mac_address TEXT,
  ap_mac TEXT,
  authorized_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  unifi_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.portal_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own portal sessions"
  ON public.portal_sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE INDEX idx_portal_sessions_user ON public.portal_sessions(user_id);
CREATE INDEX idx_portal_sessions_tx ON public.portal_sessions(transaction_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_plans_updated BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tx_updated BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_ps_updated BEFORE UPDATE ON public.portal_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed plans
INSERT INTO public.plans (name, description, price_kes, duration_minutes, download_kbps, upload_kbps, sort_order) VALUES
  ('Quick Browse', '1 hour of fast internet — perfect for a quick session.', 20, 60, 5000, 2000, 1),
  ('Half Day', '6 hours of streaming-ready speed.', 80, 360, 10000, 5000, 2),
  ('All Day', '24 hours of unlimited browsing.', 200, 1440, 15000, 8000, 3),
  ('Weekly', '7 days of premium WiFi access.', 1000, 10080, 20000, 10000, 4);