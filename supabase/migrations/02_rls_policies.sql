-- ==========================================
-- 02_rls_policies.sql
-- Row Level Security Policies for Supabase (Idempotent)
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
-- 1. PROFILES POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner full access profiles" ON public.profiles;
CREATE POLICY "Owner full access profiles" ON public.profiles FOR ALL USING (public.get_current_user_role() = 'Owner');

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (id = auth.uid() OR public.get_current_user_role() IN ('Owner', 'Coordinator'));

-- ------------------------------------------
-- 2. KARIGARS & PARTIES POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator full access karigars" ON public.karigars;
CREATE POLICY "Owner and Coordinator full access karigars" ON public.karigars FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read own karigar record" ON public.karigars;
CREATE POLICY "Karigar read own karigar record" ON public.karigars FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Owner and Coordinator access parties" ON public.parties;
CREATE POLICY "Owner and Coordinator access parties" ON public.parties FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read parties" ON public.parties;
CREATE POLICY "Karigar read parties" ON public.parties FOR SELECT USING (TRUE);

-- ------------------------------------------
-- 3. DESIGNS & BOM POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator access designs" ON public.designs;
CREATE POLICY "Owner and Coordinator access designs" ON public.designs FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read designs" ON public.designs;
CREATE POLICY "Karigar read designs" ON public.designs FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Owner and Coordinator access design_items" ON public.design_items;
CREATE POLICY "Owner and Coordinator access design_items" ON public.design_items FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read design_items" ON public.design_items;
CREATE POLICY "Karigar read design_items" ON public.design_items FOR SELECT USING (TRUE);

-- ------------------------------------------
-- 4. STOCK & FABRIC POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator access stock_items" ON public.stock_items;
CREATE POLICY "Owner and Coordinator access stock_items" ON public.stock_items FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator', 'Fabric_Incharge'));

DROP POLICY IF EXISTS "Karigar read stock_items" ON public.stock_items;
CREATE POLICY "Karigar read stock_items" ON public.stock_items FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Owner and Coordinator access fabric_inward" ON public.fabric_inward;
CREATE POLICY "Owner and Coordinator access fabric_inward" ON public.fabric_inward FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator', 'Fabric_Incharge'));

DROP POLICY IF EXISTS "Owner and Coordinator access fabric_procurement" ON public.fabric_procurement;
CREATE POLICY "Owner and Coordinator access fabric_procurement" ON public.fabric_procurement FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator', 'Fabric_Incharge'));

-- ------------------------------------------
-- 5. ORDERS & LINE ITEMS POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator access orders" ON public.orders;
CREATE POLICY "Owner and Coordinator access orders" ON public.orders FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read assigned orders" ON public.orders;
CREATE POLICY "Karigar read assigned orders" ON public.orders FOR SELECT USING (EXISTS (SELECT 1 FROM public.order_line_items oli WHERE oli.order_id = orders.order_id AND oli.karigar_id = public.get_current_karigar_id()));

DROP POLICY IF EXISTS "Owner and Coordinator access order_line_items" ON public.order_line_items;
CREATE POLICY "Owner and Coordinator access order_line_items" ON public.order_line_items FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read assigned line_items" ON public.order_line_items;
CREATE POLICY "Karigar read assigned line_items" ON public.order_line_items FOR SELECT USING (karigar_id = public.get_current_karigar_id());

DROP POLICY IF EXISTS "Karigar update assigned line_items status" ON public.order_line_items;
CREATE POLICY "Karigar update assigned line_items status" ON public.order_line_items FOR UPDATE USING (karigar_id = public.get_current_karigar_id()) WITH CHECK (karigar_id = public.get_current_karigar_id());

-- ------------------------------------------
-- 6. FABRIC ISSUE & KITTING POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator access fabric_issue" ON public.fabric_issue;
CREATE POLICY "Owner and Coordinator access fabric_issue" ON public.fabric_issue FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar read assigned fabric_issue" ON public.fabric_issue;
CREATE POLICY "Karigar read assigned fabric_issue" ON public.fabric_issue FOR SELECT USING (EXISTS (SELECT 1 FROM public.order_line_items oli WHERE oli.line_item_id = fabric_issue.line_item_id AND oli.karigar_id = public.get_current_karigar_id()));

DROP POLICY IF EXISTS "Owner and Coordinator access kitting_checklist" ON public.kitting_checklist;
CREATE POLICY "Owner and Coordinator access kitting_checklist" ON public.kitting_checklist FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

-- ------------------------------------------
-- 7. RECONCILIATION, DYEING & QC POLICIES
-- ------------------------------------------
DROP POLICY IF EXISTS "Owner and Coordinator access fabric_reconciliation" ON public.fabric_reconciliation;
CREATE POLICY "Owner and Coordinator access fabric_reconciliation" ON public.fabric_reconciliation FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar insert fabric_reconciliation" ON public.fabric_reconciliation;
CREATE POLICY "Karigar insert fabric_reconciliation" ON public.fabric_reconciliation FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.order_line_items oli WHERE oli.line_item_id = line_item_id AND oli.karigar_id = public.get_current_karigar_id()));

DROP POLICY IF EXISTS "Owner and Coordinator access dyeing_approvals" ON public.dyeing_approvals;
CREATE POLICY "Owner and Coordinator access dyeing_approvals" ON public.dyeing_approvals FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Karigar insert dyeing_approvals" ON public.dyeing_approvals;
CREATE POLICY "Karigar insert dyeing_approvals" ON public.dyeing_approvals FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.order_line_items oli WHERE oli.line_item_id = line_item_id AND oli.karigar_id = public.get_current_karigar_id()));

DROP POLICY IF EXISTS "Owner and Coordinator access qc_records" ON public.qc_records;
CREATE POLICY "Owner and Coordinator access qc_records" ON public.qc_records FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Owner and Coordinator access received_from_karigar" ON public.received_from_karigar;
CREATE POLICY "Owner and Coordinator access received_from_karigar" ON public.received_from_karigar FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));

DROP POLICY IF EXISTS "Owner and Coordinator access dispatch" ON public.dispatch;
CREATE POLICY "Owner and Coordinator access dispatch" ON public.dispatch FOR ALL USING (public.get_current_user_role() IN ('Owner', 'Coordinator'));
