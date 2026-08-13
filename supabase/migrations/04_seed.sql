-- ==========================================
-- 04_seed.sql
-- Seed Data for Supabase
-- ==========================================

-- 1. SEED KARIGARS
INSERT INTO public.karigars (karigar_id, name, contact_number)
VALUES 
  (1, 'Vibhor', '+91 98765 43212'),
  (2, 'Rashid', '+91 98765 43213'),
  (3, 'Mirdul', '+91 98765 43214')
ON CONFLICT (karigar_id) DO NOTHING;

-- 2. SEED PARTIES
INSERT INTO public.parties (party_id, name, contact_number, address)
VALUES 
  (1, 'Jaipur Ethnic Boutique', '+91 98290 11223', 'Bapu Bazar, Jaipur'),
  (2, 'Royal Collections Store', '+91 98290 44556', 'Johari Bazar, Jaipur'),
  (3, 'Ananya Outfits', '+91 98100 77889', 'Chandni Chowk, Delhi')
ON CONFLICT (party_id) DO NOTHING;

-- 3. SEED STOCK ITEMS
INSERT INTO public.stock_items (stock_item_id, name, unit, current_balance)
VALUES 
  (1, 'Cambric Cotton 60x60', 'meter', 500),
  (2, 'Voile Printed Fabric', 'meter', 350),
  (3, 'Rayon Heavy 14KG', 'meter', 400),
  (4, 'Cotton Crochet Lace', 'meter', 300),
  (5, 'Zari Border Trim', 'meter', 250),
  (6, 'Fancy Wooden Buttons', 'pcs', 1000)
ON CONFLICT (stock_item_id) DO NOTHING;

-- 4. SEED SAMPLE DESIGNS
INSERT INTO public.designs (design_id, name, photo_url)
VALUES 
  (1, 'DES-101 (Anarkali Set)', 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80'),
  (2, 'DES-102 (Floral Printed Straight Suit)', 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=600&q=80')
ON CONFLICT (design_id) DO NOTHING;

-- 5. SEED DESIGN ITEMS (BOM)
INSERT INTO public.design_items (design_item_id, design_id, item_name, assigned_karigar_id, fabric_type, fabric_qty_per_piece, lace_type, lace_qty_per_piece, other_trims)
VALUES 
  (1, 1, 'Kurti', 2, 'Cambric Cotton 60x60', 2.5, 'Cotton Crochet Lace', 2.0, '4 Fancy Wooden Buttons'),
  (2, 1, 'Bottom', 1, 'Rayon Heavy 14KG', 2.0, 'Zari Border Trim', 1.0, 'Elastic 1m'),
  (3, 2, 'Kurti', 3, 'Voile Printed Fabric', 2.2, 'Cotton Crochet Lace', 1.5, 'Neck Embroidery Motif')
ON CONFLICT (design_item_id) DO NOTHING;
