-- Small browser-resized JPEG avatars, accessible through authenticated account APIs.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS profile_image text;
