-- Allow anonymous payments (phone + MAC is enough)
ALTER TABLE public.transactions
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.portal_sessions
  ALTER COLUMN user_id DROP NOT NULL;

-- Drop FK to auth.users if present
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT conname INTO fk_name
  FROM pg_constraint
  WHERE conrelid = 'public.transactions'::regclass
    AND contype = 'f'
    AND conname LIKE '%user_id%';
  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.transactions DROP CONSTRAINT %I', fk_name);
  END IF;

  SELECT conname INTO fk_name
  FROM pg_constraint
  WHERE conrelid = 'public.portal_sessions'::regclass
    AND contype = 'f'
    AND conname LIKE '%user_id%';
  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.portal_sessions DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;