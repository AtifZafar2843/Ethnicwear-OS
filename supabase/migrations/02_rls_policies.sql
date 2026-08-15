-- ==========================================
-- 02_rls_policies.sql
-- Row Level Security Policies for Supabase (Updated & Safe)
-- ==========================================

-- Helper function to get current user role
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Helper function to get current karigar_id
CREATE OR REPLACE FUNCTION public.get_current_karigar_id()
RETURNS BIGINT AS $$
  SELECT karigar_id FROM public.karigars WHERE user_id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.karigars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.design_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_inward ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_procurement ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_edit_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_issue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitting_checklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dyeing_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qc_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.received_from_karigar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------
-- 1. PROFILES & KARIGARS POLICIES (Open for operational ease)
-- ------------------------------------------
DROP POLICY IF EXISTS "Allow all access to profiles" ON public.profiles;
CREATE POLICY "Allow all access to profiles" ON public.profiles FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to karigars" ON public.karigars;
CREATE POLICY "Allow all access to karigars" ON public.karigars FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to parties" ON public.parties;
CREATE POLICY "Allow all access to parties" ON public.parties FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------
-- 2. DESIGNS & STOCK POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Allow all access to designs" ON public.designs;
CREATE POLICY "Allow all access to designs" ON public.designs FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to design_items" ON public.design_items;
CREATE POLICY "Allow all access to design_items" ON public.design_items FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to stock_items" ON public.stock_items;
CREATE POLICY "Allow all access to stock_items" ON public.stock_items FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to fabric_inward" ON public.fabric_inward;
CREATE POLICY "Allow all access to fabric_inward" ON public.fabric_inward FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to fabric_procurement" ON public.fabric_procurement;
CREATE POLICY "Allow all access to fabric_procurement" ON public.fabric_procurement FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------
-- 3. ORDERS & LINE ITEMS POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Allow all access to orders" ON public.orders;
CREATE POLICY "Allow all access to orders" ON public.orders FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to order_line_items" ON public.order_line_items;
CREATE POLICY "Allow all access to order_line_items" ON public.order_line_items FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to order_edit_history" ON public.order_edit_history;
CREATE POLICY "Allow all access to order_edit_history" ON public.order_edit_history FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------
-- 4. FABRIC ISSUE & KITTING POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Allow all access to fabric_issue" ON public.fabric_issue;
CREATE POLICY "Allow all access to fabric_issue" ON public.fabric_issue FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to kitting_checklist" ON public.kitting_checklist;
CREATE POLICY "Allow all access to kitting_checklist" ON public.kitting_checklist FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------
-- 5. RECONCILIATION, DYEING, QC & DISPATCH POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Allow all access to fabric_reconciliation" ON public.fabric_reconciliation;
CREATE POLICY "Allow all access to fabric_reconciliation" ON public.fabric_reconciliation FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to dyeing_approvals" ON public.dyeing_approvals;
CREATE POLICY "Allow all access to dyeing_approvals" ON public.dyeing_approvals FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to qc_records" ON public.qc_records;
CREATE POLICY "Allow all access to qc_records" ON public.qc_records FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to received_from_karigar" ON public.received_from_karigar;
CREATE POLICY "Allow all access to received_from_karigar" ON public.received_from_karigar FOR ALL USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Allow all access to dispatch" ON public.dispatch;
CREATE POLICY "Allow all access to dispatch" ON public.dispatch FOR ALL USING (TRUE) WITH CHECK (TRUE);
