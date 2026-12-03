ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_superuser boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.prevent_superuser_account_deletion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_superuser THEN
    RAISE EXCEPTION 'The superuser account cannot be deleted';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_superuser_account_deletion ON public.users;
CREATE TRIGGER prevent_superuser_account_deletion
  BEFORE DELETE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_superuser_account_deletion();
