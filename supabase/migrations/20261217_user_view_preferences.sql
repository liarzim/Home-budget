-- Add per-user JSONB view_preferences column to profiles for cross-device layout persistence
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS view_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
