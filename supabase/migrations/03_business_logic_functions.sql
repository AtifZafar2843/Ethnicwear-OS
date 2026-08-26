-- ==========================================
-- 03_business_logic_functions.sql
-- PostgreSQL Stored Procedures (RPCs) for Business Logic
-- ==========================================

-- Trigger to auto-create profile and karigar row whenever a user is created (Idempotent & No-Duplicates)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_name TEXT;
  v_phone TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'Karigar');
  v_name := COALESCE(NEW.raw_user_meta_data->>'name', SPLIT_PART(NEW.email, '@', 1));
  v_phone := NEW.raw_user_meta_data->>'phone';

  -- Upsert Profile
  INSERT INTO public.profiles (id, name, role, phone)
  VALUES (NEW.id, v_name, v_role, v_phone)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    role = EXCLUDED.role,
    phone = EXCLUDED.phone;

  -- Upsert Karigar without duplicating
  IF v_role = 'Karigar' THEN
    IF NOT EXISTS (SELECT 1 FROM public.karigars WHERE user_id = NEW.id OR LOWER(name) = LOWER(v_name)) THEN
      INSERT INTO public.karigars (name, contact_number, user_id)
      VALUES (v_name, v_phone, NEW.id);
    ELSE
      UPDATE public.karigars 
      SET user_id = NEW.id, 
          contact_number = COALESCE(v_phone, contact_number) 
      WHERE user_id = NEW.id OR LOWER(name) = LOWER(v_name);
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 1. FUNCTION: Add Karigar (Safe RPC)
CREATE OR REPLACE FUNCTION public.fn_add_karigar(
  p_name TEXT,
  p_contact_number TEXT
)
RETURNS JSON AS $$
DECLARE
  v_karigar_id BIGINT;
BEGIN
  SELECT karigar_id INTO v_karigar_id FROM public.karigars WHERE LOWER(name) = LOWER(p_name);
  
  IF v_karigar_id IS NULL THEN
    INSERT INTO public.karigars (name, contact_number)
    VALUES (p_name, p_contact_number)
    RETURNING karigar_id INTO v_karigar_id;
  ELSE
    UPDATE public.karigars SET contact_number = p_contact_number WHERE karigar_id = v_karigar_id;
  END IF;

  RETURN json_build_object(
    'karigar_id', v_karigar_id,
    'name', p_name,
    'contact_number', p_contact_number,
    'message', 'Karigar saved successfully'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. FUNCTION: Create Order & Auto-Split Line Items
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


-- 3. FUNCTION: Edit Order (Quantity, Delivery, Party, Source)
CREATE OR REPLACE FUNCTION public.fn_edit_order(
  p_order_id TEXT,
  p_party_id BIGINT,
  p_source TEXT,
  p_total_qty INTEGER,
  p_expected_delivery DATE
)
RETURNS JSON AS $$
DECLARE
  v_order RECORD;
  v_old_qty INTEGER;
  v_old_delivery DATE;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE order_id = p_order_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  v_old_qty := v_order.total_qty;
  v_old_delivery := v_order.expected_delivery;

  UPDATE public.orders
  SET party_id = CASE WHEN job_type = 'Stock Production' THEN NULL ELSE p_party_id END,
      source = CASE WHEN job_type = 'Stock Production' THEN NULL ELSE p_source END,
      total_qty = p_total_qty,
      expected_delivery = p_expected_delivery
  WHERE order_id = p_order_id;

  IF v_old_qty <> p_total_qty THEN
    UPDATE public.order_line_items
    SET qty_ordered = p_total_qty
    WHERE order_id = p_order_id;

    INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
    VALUES (p_order_id, 'Quantity Modified', v_old_qty || ' pcs', p_total_qty || ' pcs', 'Admin');
  END IF;

  IF v_old_delivery <> p_expected_delivery THEN
    INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
    VALUES (p_order_id, 'Delivery Date Modified', v_old_delivery::TEXT, p_expected_delivery::TEXT, 'Admin');
  END IF;

  RETURN json_build_object('message', 'Order updated successfully');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 4. FUNCTION: Cancel Order (Terminate vs Divert to Finished Goods Stock)
CREATE OR REPLACE FUNCTION public.fn_cancel_order(
  p_order_id TEXT,
  p_cancel_mode TEXT
)
RETURNS JSON AS $$
DECLARE
  v_order RECORD;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE order_id = p_order_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  IF p_cancel_mode = 'terminate' THEN
    UPDATE public.orders SET status = 'Cancelled - Terminated' WHERE order_id = p_order_id;
    UPDATE public.order_line_items SET status = 'Cancelled', current_stage = 'Cancelled' WHERE order_id = p_order_id;

    INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
    VALUES (p_order_id, 'Order Cancelled', v_order.status, 'Terminated - Manufacturing halted', 'Admin');

    RETURN json_build_object('message', 'Order cancelled and manufacturing terminated.');
  ELSE
    UPDATE public.orders 
    SET job_type = 'Stock Production', 
        party_id = NULL, 
        status = 'Diverted to Stock Pool' 
    WHERE order_id = p_order_id;

    INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
    VALUES (p_order_id, 'Order Cancelled by Party', 'Customer Order (' || COALESCE(v_order.party_id::TEXT, 'Party') || ')', 'Diverted to General Stock Production Pool', 'Admin');

    RETURN json_build_object('message', 'Order diverted to General Finished Goods Stock pool. Manufactured pieces will be added to stock.');
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 5. FUNCTION: Fabric Issue, Expected Pieces, Kitting Checklist & Partial/Close Handling
CREATE OR REPLACE FUNCTION public.fn_issue_fabric(
  p_line_item_id BIGINT,
  p_stock_item_id BIGINT,
  p_quantity_issued NUMERIC,
  p_close_remaining BOOLEAN DEFAULT FALSE
)
RETURNS JSON AS $$
DECLARE
  v_line_item RECORD;
  v_design_item RECORD;
  v_stock_item RECORD;
  v_total_required NUMERIC;
  v_expected_pieces NUMERIC;
  v_total_issued_cumulative NUMERIC;
  v_issue_cnt INTEGER;
  v_issue_id TEXT;
  v_prev_issued NUMERIC;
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

  SELECT COALESCE(SUM(quantity_issued), 0) INTO v_prev_issued FROM public.fabric_issue WHERE line_item_id = p_line_item_id;
  v_total_issued_cumulative := v_prev_issued + p_quantity_issued;
  v_expected_pieces := FLOOR(v_total_issued_cumulative / NULLIF(v_design_item.fabric_qty_per_piece, 0));

  SELECT COUNT(*) + 1 INTO v_issue_cnt FROM public.fabric_issue;
  v_issue_id := 'ISSUE-' || LPAD(v_issue_cnt::TEXT, 4, '0');

  v_total_required := v_line_item.qty_ordered * v_design_item.fabric_qty_per_piece;
  
  IF p_close_remaining = TRUE THEN
    v_is_partial := FALSE;
    v_new_status := 'Fabric Fully Issued';
  ELSE
    v_is_partial := v_total_issued_cumulative < v_total_required;
    v_new_status := CASE WHEN v_is_partial THEN 'Fabric Partially Issued' ELSE 'Fabric Fully Issued' END;
  END IF;

  INSERT INTO public.fabric_issue (issue_id, line_item_id, stock_item_id, quantity_issued, expected_pieces, is_partial)
  VALUES (v_issue_id, p_line_item_id, p_stock_item_id, p_quantity_issued, FLOOR(p_quantity_issued / NULLIF(v_design_item.fabric_qty_per_piece, 0)), v_is_partial);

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

  IF p_close_remaining = TRUE AND v_expected_pieces > 0 THEN
    UPDATE public.order_line_items 
    SET status = v_new_status, 
        current_stage = v_new_status, 
        qty_ordered = v_expected_pieces,
        fabric_issued_date = COALESCE(fabric_issued_date, NOW()) 
    WHERE line_item_id = p_line_item_id;

    INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
    VALUES (v_line_item.order_id, 'Fabric Issue Closed', 'Required ' || v_total_required || 'm', 'Issued ' || v_total_issued_cumulative || 'm (Waived Remaining). Target updated to ' || v_expected_pieces || ' pcs', 'Coordinator');
  ELSE
    UPDATE public.order_line_items 
    SET status = v_new_status, 
        current_stage = v_new_status, 
        fabric_issued_date = COALESCE(fabric_issued_date, NOW()) 
    WHERE line_item_id = p_line_item_id;
  END IF;

  RETURN json_build_object(
    'issue_id', v_issue_id, 
    'expected_pieces', v_expected_pieces, 
    'is_partial', v_is_partial, 
    'total_issued', v_total_issued_cumulative,
    'message', 'Fabric issued successfully'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 6. FUNCTION: Close Fabric Issue (Waive Remaining without issuing more)
CREATE OR REPLACE FUNCTION public.fn_close_fabric_issue(
  p_line_item_id BIGINT
)
RETURNS JSON AS $$
DECLARE
  v_line_item RECORD;
  v_design_item RECORD;
  v_total_issued NUMERIC;
  v_expected_pieces NUMERIC;
BEGIN
  SELECT * INTO v_line_item FROM public.order_line_items WHERE line_item_id = p_line_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Line item not found'; END IF;

  SELECT * INTO v_design_item FROM public.design_items WHERE design_item_id = v_line_item.design_item_id;

  SELECT COALESCE(SUM(quantity_issued), 0) INTO v_total_issued FROM public.fabric_issue WHERE line_item_id = p_line_item_id;
  IF v_total_issued <= 0 THEN
    RAISE EXCEPTION 'Cannot close issue: No fabric has been issued yet!';
  END IF;

  v_expected_pieces := FLOOR(v_total_issued / NULLIF(v_design_item.fabric_qty_per_piece, 0));

  UPDATE public.order_line_items 
  SET status = 'Fabric Fully Issued', 
      current_stage = 'Fabric Fully Issued',
      qty_ordered = v_expected_pieces
  WHERE line_item_id = p_line_item_id;

  UPDATE public.fabric_issue SET is_partial = FALSE WHERE line_item_id = p_line_item_id;

  INSERT INTO public.order_edit_history (order_id, field_changed, old_value, new_value, changed_by)
  VALUES (v_line_item.order_id, 'Fabric Issue Closed', 'Partially Issued', 'Remaining fabric waived. Target adjusted to ' || v_expected_pieces || ' pcs based on ' || v_total_issued || 'm issued', 'Coordinator');

  RETURN json_build_object(
    'message', 'Fabric issue closed and target pieces adjusted to ' || v_expected_pieces || ' pcs'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 7. FUNCTION: Karigar Leftover Fabric Reconciliation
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
