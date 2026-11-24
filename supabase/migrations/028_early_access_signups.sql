-- KAFEI Early Access signups from the kafei.io prelaunch page.
-- Written only by the kafei-landing /api/early-access function with the service role key.
-- RLS is on with no policies, so the anon key can neither read nor write these rows.

CREATE TABLE IF NOT EXISTS public.early_access_signups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name TEXT NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 60),
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  beta_interest BOOLEAN NOT NULL DEFAULT false,
  mobile TEXT CHECK (mobile IS NULL OR mobile ~ '^\+65[89][0-9]{7}$'),
  contact_preference TEXT CHECK (contact_preference IS NULL OR contact_preference IN ('WhatsApp', 'SMS')),
  marketing_consent BOOLEAN NOT NULL DEFAULT false,
  source TEXT NOT NULL DEFAULT 'kafei.io',
  confirmation_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT early_access_beta_fields CHECK (
    (beta_interest AND mobile IS NOT NULL AND contact_preference IS NOT NULL)
    OR (NOT beta_interest AND mobile IS NULL AND contact_preference IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS early_access_signups_email_key
  ON public.early_access_signups (email);

ALTER TABLE public.early_access_signups ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.early_access_signups IS 'Early Access list from kafei.io. One row per email (stored lower-case).';
COMMENT ON COLUMN public.early_access_signups.confirmation_sent_at IS 'When the welcome auto reply was sent. NULL means not sent yet (e.g. before email sending was set up).';
