
-- Step 1: Add general_admin to enum (must be committed separately)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'general_admin';
