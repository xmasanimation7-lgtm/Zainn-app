
-- Task Proofs table for employee proof of work submissions
CREATE TABLE public.task_proofs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  business_id uuid REFERENCES public.businesses(id),
  description text NOT NULL DEFAULT '',
  attachment_urls text[] DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'pending',
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.task_proofs ENABLE ROW LEVEL SECURITY;

-- Employees can insert their own proofs
CREATE POLICY "Employees can insert own proofs"
ON public.task_proofs FOR INSERT
WITH CHECK (employee_id = auth.uid() AND business_id = get_user_business_id(auth.uid()));

-- Employees can view their own proofs
CREATE POLICY "Employees can view own proofs"
ON public.task_proofs FOR SELECT
USING (employee_id = auth.uid());

-- Admins can view and update all proofs in their business
CREATE POLICY "Admins can manage proofs in own business"
ON public.task_proofs FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role) AND business_id = get_user_business_id(auth.uid()));

-- Trigger for updated_at
CREATE TRIGGER update_task_proofs_updated_at
BEFORE UPDATE ON public.task_proofs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Add GPS coordinates columns to attendance table for storing the check-in/check-out location
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS check_in_lat numeric,
  ADD COLUMN IF NOT EXISTS check_in_lng numeric,
  ADD COLUMN IF NOT EXISTS check_out_lat numeric,
  ADD COLUMN IF NOT EXISTS check_out_lng numeric;
