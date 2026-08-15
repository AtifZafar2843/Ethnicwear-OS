const express = require('express');
const cors = require('cors');
const { getData, saveData } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const getTodayStr = () => new Date().toISOString().split('T')[0];

// ==========================================
// 1. USERS, KARIGARS, & PARTIES
// ==========================================
app.get('/api/users', (req, res) => {
  const data = getData();
  res.json(data.users);
});

app.get('/api/karigars', (req, res) => {
  const data = getData();
  const list = data.karigars.map(k => {
    const u = data.users.find(usr => usr.user_id === k.user_id);
    return { ...k, phone: u ? u.phone : k.contact_number };
  });
  res.json(list);
});

app.post('/api/karigars', (req, res) => {
  const { name, contact_number } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const data = getData();
  const userId = data.counters.user_id++;
  const karigarId = data.counters.karigar_id++;

  const newUser = {
    user_id: userId,
    name,
    role: 'Karigar',
    phone: contact_number || `999${Math.floor(100000 + Math.random() * 900000)}`,
    password_hash: 'karigar123'
  };
  data.users.push(newUser);

  const newKarigar = {
    karigar_id: karigarId,
    name,
    contact_number: contact_number || '',
    user_id: userId
  };
  data.karigars.push(newKarigar);

  saveData();
  res.json(newKarigar);
});

app.delete('/api/karigars/:id', (req, res) => {
  const karigarId = parseInt(req.params.id);
  const data = getData();
  data.karigars = data.karigars.filter(k => k.karigar_id !== karigarId);
  saveData();
  res.json({ message: 'Karigar deleted successfully' });
});

app.get('/api/parties', (req, res) => {
  const data = getData();
  res.json(data.parties);
});

app.post('/api/parties', (req, res) => {
  const { name, contact_number, address } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const data = getData();
  const partyId = data.counters.party_id++;
  const newParty = { party_id: partyId, name, contact_number: contact_number || '', address: address || '' };
  data.parties.push(newParty);
  saveData();

  res.json(newParty);
});

// ==========================================
// 2. DESIGN MASTER (BOM)
// ==========================================
app.get('/api/designs', (req, res) => {
  const data = getData();
  const list = data.designs.map(d => {
    const items = data.design_items
      .filter(di => di.design_id === d.design_id)
      .map(di => {
        const k = data.karigars.find(kar => kar.karigar_id === di.assigned_karigar_id);
        return { ...di, karigar_name: k ? k.name : 'Unassigned' };
      });
    return { ...d, items };
  });
  res.json(list);
});

app.post('/api/designs', (req, res) => {
  const { name, photo_url, items } = req.body;
  if (!name || !items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Design name and at least one item breakdown are required' });
  }

  const data = getData();
  const designId = data.counters.design_id++;

  const newDesign = {
    design_id: designId,
    name,
    photo_url: photo_url || 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80',
    created_date: getTodayStr()
  };
  data.designs.push(newDesign);

  for (const item of items) {
    const designItemId = data.counters.design_item_id++;
    data.design_items.push({
      design_item_id: designItemId,
      design_id: designId,
      item_name: item.item_name,
      assigned_karigar_id: item.assigned_karigar_id ? parseInt(item.assigned_karigar_id) : null,
      fabric_type: item.fabric_type,
      fabric_qty_per_piece: parseFloat(item.fabric_qty_per_piece) || 0,
      lace_type: item.lace_type || null,
      lace_qty_per_piece: parseFloat(item.lace_qty_per_piece) || 0,
      other_trims: item.other_trims || ''
    });
  }

  saveData();
  res.json({ design_id: designId, message: 'Design created successfully' });
});

app.put('/api/designs/:id', (req, res) => {
  const designId = parseInt(req.params.id);
  const { name, photo_url, items } = req.body;

  const data = getData();
  const design = data.designs.find(d => d.design_id === designId);
  if (!design) return res.status(404).json({ error: 'Design not found' });

  design.name = name;
  design.photo_url = photo_url;

  // Remove existing design items
  data.design_items = data.design_items.filter(di => di.design_id !== designId);

  // Add updated items
  for (const item of items) {
    const designItemId = data.counters.design_item_id++;
    data.design_items.push({
      design_item_id: designItemId,
      design_id: designId,
      item_name: item.item_name,
      assigned_karigar_id: item.assigned_karigar_id ? parseInt(item.assigned_karigar_id) : null,
      fabric_type: item.fabric_type,
      fabric_qty_per_piece: parseFloat(item.fabric_qty_per_piece) || 0,
      lace_type: item.lace_type || null,
      lace_qty_per_piece: parseFloat(item.lace_qty_per_piece) || 0,
      other_trims: item.other_trims || ''
    });
  }

  saveData();
  res.json({ message: 'Design updated successfully' });
});

// ==========================================
// 3. STOCK ITEMS & INVENTORY
// ==========================================
app.get('/api/stock', (req, res) => {
  const data = getData();
  res.json(data.stock_items);
});

app.post('/api/stock', (req, res) => {
  const { name, unit, current_balance } = req.body;
  if (!name || !unit) return res.status(400).json({ error: 'Name and unit (meter/pcs) are required' });

  const data = getData();
  const existing = data.stock_items.find(s => s.name.toLowerCase() === name.toLowerCase());
  if (existing) return res.status(400).json({ error: 'Stock item with this name already exists' });

  const stockId = data.counters.stock_item_id++;
  const newItem = {
    stock_item_id: stockId,
    name,
    unit,
    current_balance: parseFloat(current_balance) || 0
  };
  data.stock_items.push(newItem);
  saveData();

  res.json(newItem);
});

app.get('/api/stock/inward', (req, res) => {
  const data = getData();
  const history = data.fabric_inward.map(fi => {
    const si = data.stock_items.find(s => s.stock_item_id === fi.stock_item_id);
    return { ...fi, stock_item_name: si ? si.name : 'Unknown', unit: si ? si.unit : '' };
  }).reverse();
  res.json(history);
});

app.post('/api/stock/inward', (req, res) => {
  const { stock_item_id, quantity, supplier, cost, date_received, linked_order_id } = req.body;
  const qty = parseFloat(quantity);
  if (!stock_item_id || !qty || qty <= 0) return res.status(400).json({ error: 'Valid stock item and quantity required' });

  const data = getData();
  const stockItem = data.stock_items.find(s => s.stock_item_id === parseInt(stock_item_id));
  if (!stockItem) return res.status(404).json({ error: 'Stock item not found' });

  const inwardId = data.counters.inward_id++;
  const newInward = {
    inward_id: inwardId,
    stock_item_id: parseInt(stock_item_id),
    quantity: qty,
    supplier: supplier || '',
    cost: parseFloat(cost) || 0,
    date_received: date_received || getTodayStr(),
    linked_order_id: linked_order_id || null
  };
  data.fabric_inward.push(newInward);
  stockItem.current_balance += qty;

  saveData();
  res.json({ message: 'Stock inward recorded successfully' });
});

app.get('/api/stock/procurement', (req, res) => {
  const data = getData();
  const list = data.fabric_procurement.map(fp => {
    const si = data.stock_items.find(s => s.stock_item_id === fp.stock_item_id);
    return { ...fp, stock_item_name: si ? si.name : 'Unknown', unit: si ? si.unit : '' };
  }).reverse();
  res.json(list);
});

app.post('/api/stock/procurement', (req, res) => {
  const { stock_item_id, quantity_ordered, supplier, expected_date, linked_order_id } = req.body;
  if (!stock_item_id || !quantity_ordered || !expected_date) {
    return res.status(400).json({ error: 'Stock item, quantity, and expected arrival date are required' });
  }

  const data = getData();
  const procId = data.counters.procurement_id++;
  const newProc = {
    procurement_id: procId,
    stock_item_id: parseInt(stock_item_id),
    quantity_ordered: parseFloat(quantity_ordered),
    supplier: supplier || '',
    expected_date,
    status: 'Pending',
    linked_order_id: linked_order_id || null
  };
  data.fabric_procurement.push(newProc);
  saveData();

  res.json({ message: 'Fabric procurement order created' });
});

app.put('/api/stock/procurement/:id/receive', (req, res) => {
  const procId = parseInt(req.params.id);
  const data = getData();
  const item = data.fabric_procurement.find(fp => fp.procurement_id === procId);
  if (!item) return res.status(404).json({ error: 'Procurement order not found' });
  if (item.status === 'Received') return res.status(400).json({ error: 'Procurement already marked received' });

  item.status = 'Received';

  // Add inward record automatically
  const inwardId = data.counters.inward_id++;
  data.fabric_inward.push({
    inward_id: inwardId,
    stock_item_id: item.stock_item_id,
    quantity: item.quantity_ordered,
    supplier: item.supplier,
    cost: 0,
    date_received: getTodayStr(),
    linked_order_id: item.linked_order_id
  });

  // Credit stock balance
  const stockItem = data.stock_items.find(s => s.stock_item_id === item.stock_item_id);
  if (stockItem) {
    stockItem.current_balance += item.quantity_ordered;
  }

  saveData();
  res.json({ message: 'Procurement marked received and stock balance updated' });
});

// ==========================================
// 4. ORDER MANAGEMENT
// ==========================================
app.get('/api/orders', (req, res) => {
  const data = getData();

  const fullOrders = data.orders.map(ord => {
    const party = data.parties.find(p => p.party_id === ord.party_id);
    const design = data.designs.find(d => d.design_id === ord.design_id);

    const lineItems = data.order_line_items
      .filter(oli => oli.order_id === ord.order_id)
      .map(oli => {
        const di = data.design_items.find(ditem => ditem.design_item_id === oli.design_item_id) || {};
        const k = data.karigars.find(kar => kar.karigar_id === oli.karigar_id) || {};
        return {
          ...oli,
          item_name: di.item_name || 'Item',
          fabric_type: di.fabric_type || '',
          fabric_qty_per_piece: di.fabric_qty_per_piece || 0,
          lace_type: di.lace_type || null,
          lace_qty_per_piece: di.lace_qty_per_piece || 0,
          other_trims: di.other_trims || '',
          karigar_name: k.name || 'Unassigned'
        };
      });

    const editHistory = data.order_edit_history
      .filter(eh => eh.order_id === ord.order_id)
      .reverse();

    const dispatches = data.dispatch
      .filter(dis => dis.order_id === ord.order_id)
      .reverse();

    // Aggregate Status
    let aggStatus = 'Order Received';
    const statuses = lineItems.map(l => l.status);
    if (statuses.length > 0 && statuses.every(s => s === 'Closed')) {
      aggStatus = 'Closed';
    } else if (statuses.length > 0 && statuses.every(s => s === 'Dispatched' || s === 'Closed')) {
      aggStatus = 'Dispatched';
    } else if (statuses.some(s => ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'QC Failed'].includes(s))) {
      aggStatus = 'In Fabrication';
    } else if (statuses.some(s => s.includes('Issued') || s.includes('Fabric Received'))) {
      aggStatus = 'Fabric Issued';
    }

    return {
      ...ord,
      party_name: party ? party.name : 'Stock Pool',
      design_name: design ? design.name : 'Unknown Design',
      design_photo: design ? design.photo_url : '',
      line_items: lineItems,
      edit_history: editHistory,
      dispatches,
      aggregate_status: aggStatus
    };
  }).reverse();

  res.json(fullOrders);
});

app.post('/api/orders', (req, res) => {
  const { job_type, party_id, source, design_id, total_qty, expected_delivery } = req.body;
  if (!job_type || !design_id || !total_qty || !expected_delivery) {
    return res.status(400).json({ error: 'Job type, design, total quantity, and expected delivery date are required' });
  }

  if (job_type === 'Customer Order' && !party_id) {
    return res.status(400).json({ error: 'Party is required for Customer Orders' });
  }

  const data = getData();
  const year = new Date().getFullYear();
  const existingCount = data.orders.filter(o => o.order_id.startsWith(`ORD-${year}-`)).length;
  const seq = String(existingCount + 1).padStart(3, '0');
  const orderId = `ORD-${year}-${seq}`;

  const newOrder = {
    order_id: orderId,
    job_type,
    party_id: job_type === 'Stock Production' ? null : parseInt(party_id),
    source: job_type === 'Stock Production' ? null : source || 'Field Visit',
    design_id: parseInt(design_id),
    total_qty: parseInt(total_qty),
    order_date: getTodayStr(),
    expected_delivery,
    status: 'Order Received'
  };
  data.orders.push(newOrder);

  // Auto-generate Line Items per design_item
  const designItems = data.design_items.filter(di => di.design_id === parseInt(design_id));
  for (const di of designItems) {
    const lineItemId = data.counters.line_item_id++;
    data.order_line_items.push({
      line_item_id: lineItemId,
      order_id: orderId,
      design_item_id: di.design_item_id,
      karigar_id: di.assigned_karigar_id || 1,
      qty_ordered: parseInt(total_qty),
      qty_received_cumulative: 0,
      qty_dispatched_cumulative: 0,
      status: 'Order Received',
      current_stage: 'Order Received',
      fabric_issued_date: null
    });
  }

  // Edit log entry
  const editId = data.counters.edit_id++;
  data.order_edit_history.push({
    edit_id: editId,
    order_id: orderId,
    field_changed: 'Order Created',
    old_value: 'None',
    new_value: `Created ${job_type} for ${total_qty} pcs`,
    changed_by: 'Coordinator',
    timestamp: new Date().toISOString()
  });

  saveData();
  res.json({ order_id: orderId, message: 'Order created successfully and split into line items per karigar' });
});

app.put('/api/orders/:id', (req, res) => {
  const orderId = req.params.id;
  const { design_id, total_qty, expected_delivery, party_id, changed_by } = req.body;

  const data = getData();
  const order = data.orders.find(o => o.order_id === orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  // Fabric issue warning check
  const hasFabricIssued = data.fabric_issue.some(fi => {
    const lineItem = data.order_line_items.find(l => l.line_item_id === fi.line_item_id);
    return lineItem && lineItem.order_id === orderId;
  });

  let fabricWarning = false;
  if (hasFabricIssued && order.design_id !== parseInt(design_id)) {
    fabricWarning = true;
  }

  const user = changed_by || 'Coordinator';
  const now = new Date().toISOString();

  // Log edits
  if (order.design_id !== parseInt(design_id)) {
    const oldD = data.designs.find(d => d.design_id === order.design_id);
    const newD = data.designs.find(d => d.design_id === parseInt(design_id));
    data.order_edit_history.push({
      edit_id: data.counters.edit_id++,
      order_id: orderId,
      field_changed: 'Design',
      old_value: oldD ? oldD.name : String(order.design_id),
      new_value: newD ? newD.name : String(design_id),
      changed_by: user,
      timestamp: now
    });
  }

  if (order.total_qty !== parseInt(total_qty)) {
    data.order_edit_history.push({
      edit_id: data.counters.edit_id++,
      order_id: orderId,
      field_changed: 'Quantity',
      old_value: String(order.total_qty),
      new_value: String(total_qty),
      changed_by: user,
      timestamp: now
    });
  }

  if (order.expected_delivery !== expected_delivery) {
    data.order_edit_history.push({
      edit_id: data.counters.edit_id++,
      order_id: orderId,
      field_changed: 'Expected Delivery Date',
      old_value: order.expected_delivery,
      new_value: expected_delivery,
      changed_by: user,
      timestamp: now
    });
  }

  // Update order record
  order.design_id = parseInt(design_id);
  order.total_qty = parseInt(total_qty);
  order.expected_delivery = expected_delivery;
  if (order.job_type === 'Customer Order' && party_id) {
    order.party_id = parseInt(party_id);
  }

  // Update line items
  data.order_line_items = data.order_line_items.filter(l => !(l.order_id === orderId && l.status === 'Order Received'));
  const newDesignItems = data.design_items.filter(di => di.design_id === parseInt(design_id));

  for (const di of newDesignItems) {
    const existingLI = data.order_line_items.find(l => l.order_id === orderId && l.design_item_id === di.design_item_id);
    if (!existingLI) {
      data.order_line_items.push({
        line_item_id: data.counters.line_item_id++,
        order_id: orderId,
        design_item_id: di.design_item_id,
        karigar_id: di.assigned_karigar_id || 1,
        qty_ordered: parseInt(total_qty),
        qty_received_cumulative: 0,
        qty_dispatched_cumulative: 0,
        status: 'Order Received',
        current_stage: 'Order Received',
        fabric_issued_date: null
      });
    } else {
      existingLI.qty_ordered = parseInt(total_qty);
    }
  }

  saveData();
  res.json({
    message: 'Order updated successfully',
    fabric_warning: fabricWarning ? 'Fabric already issued under old design — review needed' : null
  });
});

app.post('/api/orders/:id/cancel-to-stock', (req, res) => {
  const orderId = req.params.id;
  const data = getData();
  const order = data.orders.find(o => o.order_id === orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const party = data.parties.find(p => p.party_id === order.party_id);
  const partyName = party ? party.name : 'Customer';

  order.job_type = 'Stock Production';
  order.party_id = null;

  data.order_edit_history.push({
    edit_id: data.counters.edit_id++,
    order_id: orderId,
    field_changed: 'Job Type / Status',
    old_value: `Customer Order (${partyName})`,
    new_value: 'Cancelled & Converted to Stock Production',
    changed_by: 'Owner/Coordinator',
    timestamp: new Date().toISOString()
  });

  saveData();
  res.json({ message: `Order ${orderId} converted to Stock Production` });
});

// ==========================================
// 5. FABRIC ISSUE, EXPECTED PIECES, & KITTING
// ==========================================
app.get('/api/line-items/:id/fabric-issue-info', (req, res) => {
  const lineItemId = parseInt(req.params.id);
  const data = getData();

  const lineItem = data.order_line_items.find(l => l.line_item_id === lineItemId);
  if (!lineItem) return res.status(404).json({ error: 'Line item not found' });

  const di = data.design_items.find(d => d.design_item_id === lineItem.design_item_id) || {};
  const order = data.orders.find(o => o.order_id === lineItem.order_id) || {};

  const totalReq = order.total_qty * (di.fabric_qty_per_piece || 0);

  const stockItem = data.stock_items.find(s => s.name.toLowerCase() === (di.fabric_type || '').toLowerCase()) || { current_balance: 0 };

  const issues = data.fabric_issue.filter(fi => fi.line_item_id === lineItemId);
  const issuedSum = issues.reduce((sum, item) => sum + item.quantity_issued, 0);
  const pendingQty = Math.max(0, totalReq - issuedSum);

  res.json({
    line_item: { ...lineItem, item_name: di.item_name, fabric_type: di.fabric_type, fabric_qty_per_piece: di.fabric_qty_per_piece, lace_type: di.lace_type, lace_qty_per_piece: di.lace_qty_per_piece, other_trims: di.other_trims, total_qty: order.total_qty },
    fabric_required_total: totalReq,
    stock_item: stockItem,
    issued_qty_sum: issuedSum,
    pending_qty: pendingQty,
    issues
  });
});

app.post('/api/fabric-issue', (req, res) => {
  const { line_item_id, stock_item_id, quantity_issued } = req.body;
  const qty = parseFloat(quantity_issued);

  if (!line_item_id || !stock_item_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Line item, stock item, and quantity issued are required' });
  }

  const data = getData();
  const lineItem = data.order_line_items.find(l => l.line_item_id === parseInt(line_item_id));
  if (!lineItem) return res.status(404).json({ error: 'Line item not found' });

  const di = data.design_items.find(d => d.design_item_id === lineItem.design_item_id);
  const order = data.orders.find(o => o.order_id === lineItem.order_id);
  const stockItem = data.stock_items.find(s => s.stock_item_id === parseInt(stock_item_id));

  if (!stockItem) return res.status(404).json({ error: 'Stock item not found' });
  if (stockItem.current_balance < qty) {
    return res.status(400).json({ error: `Insufficient stock! Balance available: ${stockItem.current_balance} ${stockItem.unit}` });
  }

  // Calculate Expected Pieces = Meters Issued / Per-piece consumption
  const expectedPieces = Math.floor(qty / di.fabric_qty_per_piece);

  const issueCount = data.fabric_issue.length + 1;
  const issueId = `ISSUE-${String(issueCount).padStart(4, '0')}`;

  const totalRequired = order.total_qty * di.fabric_qty_per_piece;
  const prevIssued = data.fabric_issue
    .filter(fi => fi.line_item_id === parseInt(line_item_id))
    .reduce((sum, item) => sum + item.quantity_issued, 0);

  const newCumulative = prevIssued + qty;
  const isPartial = newCumulative < totalRequired;

  data.fabric_issue.push({
    issue_id: issueId,
    line_item_id: parseInt(line_item_id),
    stock_item_id: parseInt(stock_item_id),
    quantity_issued: qty,
    expected_pieces: expectedPieces,
    issue_date: new Date().toISOString(),
    is_partial: isPartial
  });

  // Deduct from stock
  stockItem.current_balance -= qty;

  // Generate Kitting Checklist
  data.kitting_checklist.push({
    checklist_id: data.counters.checklist_id++,
    issue_id: issueId,
    item_name: `${stockItem.name} (${qty}m)`,
    required_qty: qty,
    is_ticked: 0
  });

  if (di.lace_type && di.lace_qty_per_piece > 0) {
    const laceNeeded = (qty / di.fabric_qty_per_piece) * di.lace_qty_per_piece;
    data.kitting_checklist.push({
      checklist_id: data.counters.checklist_id++,
      issue_id: issueId,
      item_name: `${di.lace_type} (${laceNeeded.toFixed(1)}m)`,
      required_qty: laceNeeded,
      is_ticked: 0
    });
  }

  if (di.other_trims) {
    data.kitting_checklist.push({
      checklist_id: data.counters.checklist_id++,
      issue_id: issueId,
      item_name: di.other_trims,
      required_qty: 1,
      is_ticked: 0
    });
  }

  // Update line item status
  const newStatus = isPartial ? 'Fabric Partially Issued' : 'Fabric Fully Issued';
  lineItem.status = newStatus;
  lineItem.current_stage = newStatus;
  if (!lineItem.fabric_issued_date) {
    lineItem.fabric_issued_date = new Date().toISOString();
  }

  saveData();
  res.json({
    issue_id: issueId,
    expected_pieces: expectedPieces,
    is_partial: isPartial,
    message: 'Fabric issued successfully and Kitting Checklist generated'
  });
});

app.get('/api/kitting-checklist/:issueId', (req, res) => {
  const issueId = req.params.issueId;
  const data = getData();
  const items = data.kitting_checklist.filter(kc => kc.issue_id === issueId);
  res.json(items);
});

app.put('/api/kitting-checklist/:checklistId/toggle', (req, res) => {
  const checklistId = parseInt(req.params.checklistId);
  const data = getData();
  const item = data.kitting_checklist.find(kc => kc.checklist_id === checklistId);
  if (!item) return res.status(404).json({ error: 'Checklist item not found' });

  item.is_ticked = item.is_ticked ? 0 : 1;
  saveData();
  res.json(item);
});

app.post('/api/line-items/:id/complete-kitting', (req, res) => {
  const lineItemId = parseInt(req.params.id);
  const data = getData();

  const issues = data.fabric_issue.filter(fi => fi.line_item_id === lineItemId);
  if (issues.length === 0) {
    return res.status(400).json({ error: 'No fabric issue transaction found for this line item' });
  }

  const latestIssue = issues[issues.length - 1];
  const checklist = data.kitting_checklist.filter(kc => kc.issue_id === latestIssue.issue_id);
  const unticked = checklist.filter(kc => !kc.is_ticked);

  if (unticked.length > 0) {
    return res.status(400).json({ error: 'Cannot complete issue! All kitting checklist items must be checked first.' });
  }

  res.json({ message: 'Kitting checklist verified and ready for karigar pickup' });
});

// ==========================================
// 6. KARIGAR INTERFACE
// ==========================================
app.get('/api/karigar/:karigarId/line-items', (req, res) => {
  const karigarId = parseInt(req.params.karigarId);
  const data = getData();

  const items = data.order_line_items
    .filter(oli => oli.karigar_id === karigarId)
    .map(oli => {
      const order = data.orders.find(o => o.order_id === oli.order_id) || {};
      const design = data.designs.find(d => d.design_id === order.design_id) || {};
      const di = data.design_items.find(ditem => ditem.design_item_id === oli.design_item_id) || {};
      const party = data.parties.find(p => p.party_id === order.party_id);

      const issues = data.fabric_issue.filter(fi => fi.line_item_id === oli.line_item_id);
      const totalExpected = issues.reduce((sum, i) => sum + i.expected_pieces, 0);

      const dyeingApp = data.dyeing_approvals
        .filter(da => da.line_item_id === oli.line_item_id)
        .reverse()[0];

      return {
        ...oli,
        design_name: design.name || 'Unknown Design',
        design_photo: design.photo_url || '',
        item_name: di.item_name || 'Item',
        fabric_type: di.fabric_type || '',
        fabric_qty_per_piece: di.fabric_qty_per_piece || 0,
        job_type: order.job_type || 'Customer Order',
        expected_delivery: order.expected_delivery || '',
        party_name: party ? party.name : 'Stock Pool',
        total_expected_pieces: totalExpected,
        dyeing_status: dyeingApp ? dyeingApp.status : null
      };
    }).reverse();

  res.json(items);
});

app.put('/api/line-items/:id/karigar-status', (req, res) => {
  const lineItemId = parseInt(req.params.id);
  const { step, leftover_action, leftover_qty } = req.body;

  const validSteps = ['Fabric Received', 'Fabrication', 'Packing Done'];
  if (!validSteps.includes(step)) {
    return res.status(400).json({ error: 'Invalid karigar step. Must be Fabric Received, Fabrication, or Packing Done' });
  }

  const data = getData();
  const lineItem = data.order_line_items.find(l => l.line_item_id === lineItemId);
  if (!lineItem) return res.status(404).json({ error: 'Line item not found' });

  if (step === 'Packing Done') {
    if (!leftover_action || !['fully_used', 'returned', 'kept'].includes(leftover_action)) {
      return res.status(400).json({ error: 'Leftover fabric selection is mandatory before marking Packing Done' });
    }

    data.fabric_reconciliation.push({
      reconciliation_id: data.counters.reconciliation_id++,
      line_item_id: lineItemId,
      leftover_action,
      leftover_qty: parseFloat(leftover_qty) || 0,
      timestamp: new Date().toISOString()
    });

    if (leftover_action === 'returned' && parseFloat(leftover_qty) > 0) {
      const di = data.design_items.find(d => d.design_item_id === lineItem.design_item_id);
      if (di) {
        const stockItem = data.stock_items.find(s => s.name.toLowerCase() === di.fabric_type.toLowerCase());
        if (stockItem) {
          stockItem.current_balance += parseFloat(leftover_qty);
        }
      }
    }
  }

  lineItem.status = step;
  lineItem.current_stage = step;
  saveData();

  res.json({ line_item_id: lineItemId, step, message: `Status updated to ${step}` });
});

app.post('/api/dyeing-approval', (req, res) => {
  const { line_item_id, photo_url, reason } = req.body;
  if (!line_item_id) return res.status(400).json({ error: 'Line item ID is required' });

  const data = getData();
  const approvalId = data.counters.approval_id++;
  data.dyeing_approvals.push({
    approval_id: approvalId,
    line_item_id: parseInt(line_item_id),
    status: 'pending',
    photo_url: photo_url || 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=600&q=80',
    reason: reason || 'Dyeing sample submitted for owner approval',
    timestamp: new Date().toISOString()
  });

  saveData();
  res.json({ message: 'Dyeing sample submitted for Owner approval' });
});

app.get('/api/dyeing-approvals', (req, res) => {
  const data = getData();
  const list = data.dyeing_approvals.map(da => {
    const oli = data.order_line_items.find(l => l.line_item_id === da.line_item_id) || {};
    const di = data.design_items.find(d => d.design_item_id === oli.design_item_id) || {};
    const karigar = data.karigars.find(k => k.karigar_id === oli.karigar_id) || {};

    return {
      ...da,
      order_id: oli.order_id || '',
      item_name: di.item_name || 'Item',
      karigar_name: karigar.name || 'Karigar'
    };
  }).reverse();

  res.json(list);
});

app.put('/api/dyeing-approvals/:id', (req, res) => {
  const approvalId = parseInt(req.params.id);
  const { status, reason } = req.body;

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected' });
  }

  const data = getData();
  const item = data.dyeing_approvals.find(da => da.approval_id === approvalId);
  if (!item) return res.status(404).json({ error: 'Approval request not found' });

  item.status = status;
  if (reason) item.reason = reason;
  saveData();

  res.json({ message: `Dyeing sample ${status}` });
});

// ==========================================
// 7. RECEIVED FROM KARIGAR, QC & DISPATCH
// ==========================================
app.post('/api/line-items/:id/receive-from-karigar', (req, res) => {
  const lineItemId = parseInt(req.params.id);
  const { qty_received } = req.body;
  const qty = parseInt(qty_received);

  if (!qty || qty <= 0) return res.status(400).json({ error: 'Valid received quantity required' });

  const data = getData();
  const lineItem = data.order_line_items.find(l => l.line_item_id === lineItemId);
  if (!lineItem) return res.status(404).json({ error: 'Line item not found' });

  data.received_from_karigar.push({
    receive_id: data.counters.receive_id++,
    line_item_id: lineItemId,
    qty_received: qty,
    date: new Date().toISOString()
  });

  lineItem.qty_received_cumulative += qty;
  lineItem.status = 'QC Ready';
  lineItem.current_stage = 'QC Ready';
  saveData();

  res.json({ message: `${qty} pieces recorded as received from karigar` });
});

app.post('/api/line-items/:id/qc', (req, res) => {
  const lineItemId = parseInt(req.params.id);
  const { pieces_checked, result, reason, checked_by } = req.body;

  if (!pieces_checked || !result) return res.status(400).json({ error: 'Pieces checked and result (pass/fail) required' });

  const data = getData();
  const lineItem = data.order_line_items.find(l => l.line_item_id === lineItemId);
  if (!lineItem) return res.status(404).json({ error: 'Line item not found' });

  data.qc_records.push({
    qc_id: data.counters.qc_id++,
    line_item_id: lineItemId,
    pieces_checked: parseInt(pieces_checked),
    result,
    reason: reason || '',
    checked_by: checked_by || 'Coordinator',
    timestamp: new Date().toISOString()
  });

  const newStatus = result === 'pass' ? 'Packed' : 'QC Failed';
  lineItem.status = newStatus;
  lineItem.current_stage = newStatus;
  saveData();

  res.json({ message: `QC completed with result: ${result.toUpperCase()}` });
});

app.post('/api/orders/:id/dispatch', (req, res) => {
  const orderId = req.params.id;
  const { pieces_dispatched, delivery_partner } = req.body;
  const pcs = parseInt(pieces_dispatched);

  if (!pcs || pcs <= 0 || !delivery_partner) {
    return res.status(400).json({ error: 'Pieces dispatched and delivery partner required' });
  }

  const data = getData();
  const order = data.orders.find(o => o.order_id === orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  data.dispatch.push({
    dispatch_id: data.counters.dispatch_id++,
    order_id: orderId,
    dispatch_date: new Date().toISOString(),
    delivery_partner,
    pieces_dispatched: pcs
  });

  const lineItems = data.order_line_items.filter(l => l.order_id === orderId);
  for (const li of lineItems) {
    li.qty_dispatched_cumulative += pcs;
    li.status = 'Dispatched';
    li.current_stage = 'Dispatched';
  }

  order.status = 'Dispatched';
  saveData();

  res.json({ message: `Dispatch recorded: ${pcs} pieces via ${delivery_partner}` });
});

// ==========================================
// 8. OWNER DASHBOARD & DUAL DELAY TIMERS
// ==========================================
app.get('/api/dashboard/stats', (req, res) => {
  const data = getData();
  const today = new Date();

  const pending = data.orders.filter(o => !['Closed', 'Dispatched'].includes(o.status)).length;
  const inProgress = data.order_line_items.filter(l => ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'QC Failed'].includes(l.status)).length;
  const delivered = data.orders.filter(o => ['Closed', 'Dispatched'].includes(o.status)).length;

  const karigarLoad = data.karigars.map(k => {
    const lineItems = data.order_line_items.filter(l => l.karigar_id === k.karigar_id);
    const active = lineItems.filter(l => !['Closed', 'Dispatched'].includes(l.status));
    return {
      karigar_id: k.karigar_id,
      name: k.name,
      total_line_items: lineItems.length,
      active_line_items: active.length
    };
  });

  const activeLineItems = data.order_line_items
    .filter(l => !['Closed', 'Dispatched'].includes(l.status))
    .map(l => {
      const order = data.orders.find(o => o.order_id === l.order_id) || {};
      const design = data.designs.find(d => d.design_id === order.design_id) || {};
      const di = data.design_items.find(ditem => ditem.design_item_id === l.design_item_id) || {};
      const karigar = data.karigars.find(k => k.karigar_id === l.karigar_id) || {};
      const party = data.parties.find(p => p.party_id === order.party_id);

      const createdDate = new Date(order.order_date || today);
      const orderAgeDays = Math.max(0, Math.floor((today - createdDate) / (1000 * 60 * 60 * 24)));

      let fabricAgeDays = null;
      if (l.fabric_issued_date) {
        const issuedDate = new Date(l.fabric_issued_date);
        fabricAgeDays = Math.max(0, Math.floor((today - issuedDate) / (1000 * 60 * 60 * 24)));
      }

      return {
        ...l,
        order_date: order.order_date,
        expected_delivery: order.expected_delivery,
        job_type: order.job_type,
        party_name: party ? party.name : 'Stock Pool',
        design_name: design.name || 'Unknown Design',
        item_name: di.item_name || 'Item',
        karigar_name: karigar.name || 'Unassigned',
        order_age_days: orderAgeDays,
        fabric_to_karigar_age_days: fabricAgeDays
      };
    });

  const alerts = [];
  const todayStr = getTodayStr();

  // Procurement overdue
  for (const proc of data.fabric_procurement) {
    if (proc.status === 'Pending' && proc.expected_date < todayStr) {
      const stock = data.stock_items.find(s => s.stock_item_id === proc.stock_item_id);
      alerts.push({
        type: 'procurement_overdue',
        title: 'Procurement Overdue',
        description: `${stock ? stock.name : 'Fabric'} (${proc.quantity_ordered}m) from ${proc.supplier || 'Supplier'} expected on ${proc.expected_date}`
      });
    }
  }

  // Partial fabric issue pending
  for (const oli of data.order_line_items) {
    if (oli.status === 'Fabric Partially Issued') {
      const di = data.design_items.find(d => d.design_item_id === oli.design_item_id);
      const order = data.orders.find(o => o.order_id === oli.order_id);
      if (di && order) {
        const reqTotal = order.total_qty * di.fabric_qty_per_piece;
        const issuedSum = data.fabric_issue
          .filter(fi => fi.line_item_id === oli.line_item_id)
          .reduce((sum, item) => sum + item.quantity_issued, 0);
        const rem = reqTotal - issuedSum;
        if (rem > 0) {
          alerts.push({
            type: 'partial_fabric_pending',
            title: 'Partial Fabric Issue Pending',
            description: `Order ${oli.order_id} (${di.item_name}): ${rem.toFixed(1)}m of ${di.fabric_type} still pending to issue`
          });
        }
      }
    }
  }

  // Pending dyeing approval
  const pendingDyeingCount = data.dyeing_approvals.filter(da => da.status === 'pending').length;
  if (pendingDyeingCount > 0) {
    alerts.push({
      type: 'dyeing_pending',
      title: 'Dyeing Samples Pending Approval',
      description: `${pendingDyeingCount} dyeing sample photo(s) awaiting your approval`
    });
  }

  // Delivery date crossed
  for (const o of data.orders) {
    if (!['Closed', 'Dispatched'].includes(o.status) && o.expected_delivery < todayStr) {
      alerts.push({
        type: 'delivery_overdue',
        title: 'Order Delivery Delayed',
        description: `Order ${o.order_id} target delivery date (${o.expected_delivery}) has passed`
      });
    }
  }

  // Stock Production Snapshot
  const stockSnapshot = data.orders
    .filter(o => o.job_type === 'Stock Production')
    .map(o => {
      const design = data.designs.find(d => d.design_id === o.design_id);
      const lineItems = data.order_line_items.filter(l => l.order_id === o.order_id);
      const finishedPcs = lineItems.reduce((sum, item) => sum + item.qty_received_cumulative, 0);
      return {
        ...o,
        design_name: design ? design.name : 'Stock Design',
        finished_pcs: finishedPcs
      };
    });

  res.json({
    counts: { pending, in_progress: inProgress, delivered },
    karigar_load: karigarLoad,
    active_line_items_with_timers: activeLineItems,
    alerts,
    stock_production_snapshot: stockSnapshot
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Backend API Server running on port ${PORT}`);
});
