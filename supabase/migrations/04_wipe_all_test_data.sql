-- ==========================================
-- 04_wipe_all_test_data.sql
-- SAFE SCRATCH RESET: Delete all testing data from tables
-- (Keeps table structures, triggers, and Admin User intact!)
-- ==========================================

-- 1. Wipe all operational transactions & audit records
TRUNCATE TABLE 
  public.dispatch,
  public.received_from_karigar,
  public.qc_records,
  public.dyeing_approvals,
  public.fabric_reconciliation,
  public.kitting_checklist,
  public.fabric_issue,
  public.order_edit_history,
  public.order_line_items,
  public.orders,
  public.fabric_procurement,
  public.fabric_inward,
  public.finished_goods_stock,
  public.design_items,
  public.designs,
  public.stock_items,
  public.parties,
  public.karigars
CASCADE;

-- 2. Clean up test profiles (Leaves the Admin/Owner profile untouched)
DELETE FROM public.profiles WHERE role <> 'Owner';

-- Output confirmation
SELECT '✅ Database successfully wiped clean! Ready for fresh production data.' AS status;
