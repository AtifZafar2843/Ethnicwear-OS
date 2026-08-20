-- ==========================================
-- 03_business_logic_functions.sql
-- PostgreSQL Stored Procedures (RPCs) for Business Logic
-- ==========================================

-- 1. FUNCTION: Create / Register Team User (Karigar or Coordinator)
CREATE OR REPLACE FUNCTION public.fn_create_team_user(
  p_email TEXT,
  p_password TEXT,
  p_name TEXT,
  p_phone TEXT,
  p_role TEXT
)
RETURNS JSON AS $$
DECLARE
  v_user_id UUID;
  v_karigar_id BIGINT;
BEGIN
  -- Check if profile exists with phone or name
  SELECT id INTO v_user_id FROM public.profiles WHERE phone = p_phone OR name = p_name;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    
    INSERT INTO public.profiles (id, name, role, phone)
    VALUES (v_user_id, p_name, p_role, p_phone)
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, phone = EXCLUDED.phone;
  ELSE
    UPDATE public.profiles SET name = p_name, role = p_role, phone = p_phone WHERE id = v_user_id;
  END IF;

  -- If Karigar role, create/link karigar row
  IF p_role = 'Karigar' THEN
    SELECT karigar_id INTO v_karigar_id FROM public.karigars WHERE user_id = v_user_id OR name = p_name;
    IF v_karigar_id IS NULL THEN
      INSERT INTO public.karigars (name, contact_number, user_id)
      VALUES (p_name, p_phone, v_user_id)
      RETURNING karigar_id INTO v_karigar_id;
    ELSE
      UPDATE public.karigars SET name = p_name, contact_number = p_phone, user_id = v_user_id WHERE karigar_id = v_karigar_id;
    END IF;
  END IF;

  RETURN json_build_object(
    'user_id', v_user_id,
    'karigar_id', v_karigar_id,
    'name', p_name,
    'role', p_role,
    'email', p_email,
    'message', 'Team member registered successfully'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. FUNCTION: Add Karigar (Safe RPC)
CREATE OR REPLACE FUNCTION public.fn_add_karigar(
  p_name TEXT,
  p_contact_number TEXT
)
RETURNS JSON AS $$
DECLARE
  v_karigar_id BIGINT;
BEGIN
  INSERT INTO public.karigars (name, contact_number)
  VALUES (p_name, p_contact_number)
  RETURNING karigar_id INTO v_karigar_id;

  RETURN json_build_object(
    'karigar_id', v_karigar_id,
    'name', p_name,
    'contact_number', p_contact_number,
    'message', 'Karigar added successfully'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 3. FUNCTION: Create Order & Auto-Split Line Items
CREATE OR REPLACE FUNCTION public.fn_create_order(
  p_job_type TEXT,
  p_party_id BIGINT,
  p_source TEXT,
  p_design_id BIGINT,
  p_total_qty INTEGER,
  p_expected_delivery DATE
)
RETURNS JSON AS $$
DECLARE
  v_year TEXT;
  v_cnt INTEGER;
  v_seq TEXT;
  v_order_id TEXT;
  v_item RECORD;
BEGIN
  v_year := TO_CHAR(CURRENT_DATE, 'YYYY');
  
  SELECT COUNT(*) INTO v_cnt 
  FROM public.orders 
  WHERE order_id LIKE 'ORD-' || v_year || '-%';
  
  v_seq := LPAD((v_cnt + 1)::TEXT, 3, '0');
  v_order_id := 'ORD-' || v_year || '-' || v_seq;

  -- Insert Order
  INSERT INTO public.orders (
    order_id, job_type, party_id, source, design_id, total_qty, order_date, expected_delivery, status
  ) VALUES (
    v_order_id,
    p_job_type,
    CASE WHEN p_job_type = 'Stock Production' THEN NULL ELSE p_party_id END,
    CASE WHEN p_job_type = 'Stock Production' THEN NULL ELSE COALESCE(p_source, 'Field Visit') END,
    p_design_id,
    p_total_qty,
    CURRENT_DATE,
    p_expected_delivery,
    'Order Received'
  );

  -- Auto-split line items per design item
  FOR v_item IN SELECT * FROM public.design_items WHERE design_id = p_design_id LOOP
    INSERT INTO public.order_line_items (
      order_id, design_item_id, karigar_id, qty_ordered, status, current_stage
    ) VALUES (
      v_order_id,
      v_item.design_item_id,
      COALESCE(v_item.assigned_karigar_id, 1),
      p_total_qty,
      'Order Received',
      'Order Received'
    );
  END LOOP;

  -- Audit log
  INSERT INTO public.order_edit_history (
    order_id, field_changed, old_value, new_value, changed_by
  ) VALUES (
    v_order_id, 'Order Created', 'None', 'Created ' || p_job_type || ' for ' || p_total_qty || ' pcs', 'Coordinator'
  );

  RETURN json_build_object(
    'order_id', v_order_id,
    'message', 'Order created successfully and split into line items per karigar'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 4. FUNCTION: Fabric Issue, Expected Pieces, & Kitting Checklist Auto-Generation
CREATE OR REPLACE FUNCTION public.fn_issue_fabric(
  p_line_item_id BIGINT,
  p_stock_item_id BIGINT,
  p_quantity_issued NUMERIC
)
RETURNS JSON AS $$
DECLARE
  v_line_item RECORD;
  v_design_item RECORD;
  v_stock_item RECORD;
  v_total_required NUMERIC;
  v_expected_pieces NUMERIC;
  v_issue_cnt INTEGER;
  v_issue_id TEXT;
  v_prev_issued NUMERIC;
  v_new_cumulative NUMERIC;
  v_is_partial BOOLEAN;
  v_new_status TEXT;
  v_lace_needed NUMERIC;
BEGIN
  SELECT * INTO v_line_item FROM public.order_line_items WHERE line_item_id = p_line_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Line item not found'; END IF;

  SELECT * INTO v_design_item FROM public.design_items WHERE design_item_id = v_line_item.design_item_id;
  SELECT * INTO v_stock_item FROM public.stock_items WHERE stock_item_id = p_stock_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock item not found'; END IF;

  IF v_stock_item.current_balance < p_quantity_issued THEN
    RAISE EXCEPTION 'Insufficient stock balance! Available: % %', v_stock_item.current_balance, v_stock_item.unit;
  END IF;

  v_expected_pieces := FLOOR(p_quantity_issued / NULLIF(v_design_item.fabric_qty_per_piece, 0));
  SELECT COUNT(*) + 1 INTO v_issue_cnt FROM public.fabric_issue;
  v_issue_id := 'ISSUE-' || LPAD(v_issue_cnt::TEXT, 4, '0');

  v_total_required := v_line_item.qty_ordered * v_design_item.fabric_qty_per_piece;
  SELECT COALESCE(SUM(quantity_issued), 0) INTO v_prev_issued FROM public.fabric_issue WHERE line_item_id = p_line_item_id;

  v_new_cumulative := v_prev_issued + p_quantity_issued;
  v_is_partial := v_new_cumulative < v_total_required;

  INSERT INTO public.fabric_issue (issue_id, line_item_id, stock_item_id, quantity_issued, expected_pieces, is_partial)
  VALUES (v_issue_id, p_line_item_id, p_stock_item_id, p_quantity_issued, v_expected_pieces, v_is_partial);

  UPDATE public.stock_items SET current_balance = current_balance - p_quantity_issued WHERE stock_item_id = p_stock_item_id;

  INSERT INTO public.kitting_checklist (issue_id, item_name, required_qty, is_ticked)
  VALUES (v_issue_id, v_stock_item.name || ' (' || p_quantity_issued || 'm)', p_quantity_issued, FALSE);

  IF v_design_item.lace_type IS NOT NULL AND v_design_item.lace_qty_per_piece > 0 THEN
    v_lace_needed := (p_quantity_issued / NULLIF(v_design_item.fabric_qty_per_piece, 0)) * v_design_item.lace_qty_per_piece;
    INSERT INTO public.kitting_checklist (issue_id, item_name, required_qty, is_ticked)
    VALUES (v_issue_id, v_design_item.lace_type || ' (' || ROUND(v_lace_needed, 1) || 'm)', v_lace_needed, FALSE);
  END IF;

  IF v_design_item.other_trims IS NOT NULL AND v_design_item.other_trims <> '' THEN
    INSERT INTO public.kitting_checklist (issue_id, item_name, required_qty, is_ticked)
    VALUES (v_issue_id, v_design_item.other_trims, 1, FALSE);
  END IF;

  v_new_status := CASE WHEN v_is_partial THEN 'Fabric Partially Issued' ELSE 'Fabric Fully Issued' END;
  UPDATE public.order_line_items SET status = v_new_status, current_stage = v_new_status, fabric_issued_date = COALESCE(fabric_issued_date, NOW()) WHERE line_item_id = p_line_item_id;

  RETURN json_build_object('issue_id', v_issue_id, 'expected_pieces', v_expected_pieces, 'is_partial', v_is_partial, 'message', 'Fabric issued successfully and Kitting Checklist generated');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 5. FUNCTION: Karigar Leftover Fabric Reconciliation
CREATE OR REPLACE FUNCTION public.fn_reconcile_leftover(
  p_line_item_id BIGINT,
  p_leftover_action TEXT,
  p_leftover_qty NUMERIC
)
RETURNS JSON AS $$
DECLARE
  v_line_item RECORD;
  v_design_item RECORD;
BEGIN
  SELECT * INTO v_line_item FROM public.order_line_items WHERE line_item_id = p_line_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Line item not found'; END IF;

  INSERT INTO public.fabric_reconciliation (line_item_id, leftover_action, leftover_qty)
  VALUES (p_line_item_id, p_leftover_action, COALESCE(p_leftover_qty, 0));

  IF p_leftover_action = 'returned' AND COALESCE(p_leftover_qty, 0) > 0 THEN
    SELECT * INTO v_design_item FROM public.design_items WHERE design_item_id = v_line_item.design_item_id;
    IF FOUND THEN
      UPDATE public.stock_items SET current_balance = current_balance + p_leftover_qty WHERE LOWER(name) = LOWER(v_design_item.fabric_type);
    END IF;
  END IF;

  UPDATE public.order_line_items SET status = 'Packing Done', current_stage = 'Packing Done' WHERE line_item_id = p_line_item_id;
  RETURN json_build_object('message', 'Packing Done marked and leftover fabric reconciled');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
