const { getData, saveData, resetDb } = require('./db');

function seed() {
  resetDb();
  const data = getData();
  const today = new Date().toISOString().split('T')[0];

  // Users
  data.users = [
    { user_id: 1, name: 'Business Owner', role: 'Owner', phone: '9876543210', password_hash: 'owner123' },
    { user_id: 2, name: 'Production Coordinator', role: 'Coordinator', phone: '9876543211', password_hash: 'coord123' },
    { user_id: 3, name: 'Vibhor', role: 'Karigar', phone: '9876543212', password_hash: 'karigar123' },
    { user_id: 4, name: 'Rashid', role: 'Karigar', phone: '9876543213', password_hash: 'karigar123' },
    { user_id: 5, name: 'Mirdul', role: 'Karigar', phone: '9876543214', password_hash: 'karigar123' }
  ];
  data.counters.user_id = 6;

  // Karigars
  data.karigars = [
    { karigar_id: 1, name: 'Vibhor', contact_number: '+91 98765 43212', user_id: 3 },
    { karigar_id: 2, name: 'Rashid', contact_number: '+91 98765 43213', user_id: 4 },
    { karigar_id: 3, name: 'Mirdul', contact_number: '+91 98765 43214', user_id: 5 }
  ];
  data.counters.karigar_id = 4;

  // Parties
  data.parties = [
    { party_id: 1, name: 'Jaipur Ethnic Boutique', contact_number: '+91 98290 11223', address: 'Bapu Bazar, Jaipur' },
    { party_id: 2, name: 'Royal Collections Store', contact_number: '+91 98290 44556', address: 'Johari Bazar, Jaipur' },
    { party_id: 3, name: 'Ananya Outfits', contact_number: '+91 98100 77889', address: 'Chandni Chowk, Delhi' }
  ];
  data.counters.party_id = 4;

  // Stock Items
  data.stock_items = [
    { stock_item_id: 1, name: 'Cambric Cotton 60x60', unit: 'meter', current_balance: 500 },
    { stock_item_id: 2, name: 'Voile Printed Fabric', unit: 'meter', current_balance: 350 },
    { stock_item_id: 3, name: 'Rayon Heavy 14KG', unit: 'meter', current_balance: 400 },
    { stock_item_id: 4, name: 'Cotton Crochet Lace', unit: 'meter', current_balance: 300 },
    { stock_item_id: 5, name: 'Zari Border Trim', unit: 'meter', current_balance: 250 },
    { stock_item_id: 6, name: 'Fancy Wooden Buttons', unit: 'pcs', current_balance: 1000 }
  ];
  data.counters.stock_item_id = 7;

  // Inward Entries
  data.fabric_inward = [
    { inward_id: 1, stock_item_id: 1, quantity: 500, supplier: 'Jaipur Textile Mills', cost: 45000, date_received: today, linked_order_id: null },
    { inward_id: 2, stock_item_id: 2, quantity: 350, supplier: 'Surat Weavers Co', cost: 28000, date_received: today, linked_order_id: null },
    { inward_id: 3, stock_item_id: 3, quantity: 400, supplier: 'Sanganer Prints', cost: 36000, date_received: today, linked_order_id: null },
    { inward_id: 4, stock_item_id: 4, quantity: 300, supplier: 'National Trims Store', cost: 6000, date_received: today, linked_order_id: null },
    { inward_id: 5, stock_item_id: 5, quantity: 250, supplier: 'Royal Lace Traders', cost: 7500, date_received: today, linked_order_id: null }
  ];
  data.counters.inward_id = 6;

  // Sample Designs & BOM
  data.designs = [
    { design_id: 1, name: 'DES-101 (Anarkali Set)', photo_url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80', created_date: today },
    { design_id: 2, name: 'DES-102 (Floral Printed Straight Suit)', photo_url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=600&q=80', created_date: today }
  ];
  data.counters.design_id = 3;

  data.design_items = [
    { design_item_id: 1, design_id: 1, item_name: 'Kurti', assigned_karigar_id: 2, fabric_type: 'Cambric Cotton 60x60', fabric_qty_per_piece: 2.5, lace_type: 'Cotton Crochet Lace', lace_qty_per_piece: 2.0, other_trims: '4 Fancy Wooden Buttons' },
    { design_item_id: 2, design_id: 1, item_name: 'Bottom', assigned_karigar_id: 1, fabric_type: 'Rayon Heavy 14KG', fabric_qty_per_piece: 2.0, lace_type: 'Zari Border Trim', lace_qty_per_piece: 1.0, other_trims: 'Elastic 1m' },
    { design_item_id: 3, design_id: 2, item_name: 'Kurti', assigned_karigar_id: 3, fabric_type: 'Voile Printed Fabric', fabric_qty_per_piece: 2.2, lace_type: 'Cotton Crochet Lace', lace_qty_per_piece: 1.5, other_trims: 'Neck Embroidery Motif' }
  ];
  data.counters.design_item_id = 4;

  saveData();
  console.log('Database seeded successfully!');
}

seed();
