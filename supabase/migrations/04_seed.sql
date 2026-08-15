-- ==========================================
-- 04_seed.sql
-- Fresh Database Initialization (Zero Dummy Entries)
-- ==========================================

-- The database starts completely clean and unpopulated.
-- All Admin users log in via Supabase Auth.
-- All Karigars, Stock Items, Parties, and Design Master (BOM) entries 
-- will be added directly through the software user interface by the Business Owner.

SELECT 'Database schema & RLS policies initialized successfully! Start your app to add master data.' AS status;
