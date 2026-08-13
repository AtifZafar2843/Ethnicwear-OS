import React, { useState, useEffect } from 'react';
import { Package, Plus, Truck, AlertTriangle, CheckCircle, ArrowDownRight } from 'lucide-react';

export default function StockItems({ API_BASE, onStockUpdate }) {
  const [stockItems, setStockItems] = useState([]);
  const [inwardHistory, setInwardHistory] = useState([]);
  const [procurementList, setProcurementList] = useState([]);

  // Modals
  const [showItemModal, setShowItemModal] = useState(false);
  const [showInwardModal, setShowInwardModal] = useState(false);
  const [showProcurementModal, setShowProcurementModal] = useState(false);

  // Forms
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('meter');
  const [newItemBalance, setNewItemBalance] = useState('');

  const [inwardStockId, setInwardStockId] = useState('');
  const [inwardQty, setInwardQty] = useState('');
  const [inwardSupplier, setInwardSupplier] = useState('');
  const [inwardCost, setInwardCost] = useState('');

  const [procStockId, setProcStockId] = useState('');
  const [procQty, setProcQty] = useState('');
  const [procSupplier, setProcSupplier] = useState('');
  const [procExpectedDate, setProcExpectedDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAllData = async () => {
    try {
      const [resStock, resInward, resProc] = await Promise.all([
        fetch(`${API_BASE}/stock`),
        fetch(`${API_BASE}/stock/inward`),
        fetch(`${API_BASE}/stock/procurement`)
      ]);

      const dataStock = await resStock.json();
      const dataInward = await resInward.json();
      const dataProc = await resProc.json();

      setStockItems(dataStock);
      setInwardHistory(dataInward);
      setProcurementList(dataProc);

      if (onStockUpdate) onStockUpdate(dataStock);
    } catch (err) {
      console.error('Error loading stock data:', err);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const handleCreateStockItem = async (e) => {
    e.preventDefault();
    if (!newItemName.trim()) return setError('Stock item name is required');
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newItemName, unit: newItemUnit, current_balance: newItemBalance })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create stock item');

      setShowItemModal(false);
      setNewItemName('');
      setNewItemBalance('');
      loadAllData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRecordInward = async (e) => {
    e.preventDefault();
    if (!inwardStockId || !inwardQty) return setError('Stock item and quantity are required');
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/stock/inward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock_item_id: inwardStockId, quantity: inwardQty, supplier: inwardSupplier, cost: inwardCost })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record inward');

      setShowInwardModal(false);
      setInwardQty('');
      setInwardSupplier('');
      setInwardCost('');
      loadAllData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProcurement = async (e) => {
    e.preventDefault();
    if (!procStockId || !procQty || !procExpectedDate) return setError('Item, quantity, and expected date are required');
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/stock/procurement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock_item_id: procStockId, quantity_ordered: procQty, supplier: procSupplier, expected_date: procExpectedDate })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create procurement');

      setShowProcurementModal(false);
      setProcQty('');
      setProcSupplier('');
      setProcExpectedDate('');
      loadAllData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkProcurementReceived = async (procurementId) => {
    try {
      const res = await fetch(`${API_BASE}/stock/procurement/${procurementId}/receive`, {
        method: 'PUT'
      });
      if (res.ok) loadAllData();
    } catch (err) {
      console.error('Error receiving procurement:', err);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div>
      {/* Overview Header Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.95rem' }}>
            <span>📦 Total Fabric & Trim Items</span>
            <Package color="var(--primary)" size={20} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: 'var(--primary)' }}>
            {stockItems.length}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.95rem' }}>
            <span>🚚 Active Procurements</span>
            <Truck color="var(--accent)" size={20} />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: 'var(--accent)' }}>
            {procurementList.filter(p => p.status === 'Pending').length}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        <button className="btn btn-primary" onClick={() => { setShowItemModal(true); setError(''); }}>
          <Plus size={16} /> Add New Stock Item
        </button>
        <button className="btn btn-success" onClick={() => { setShowInwardModal(true); setInwardStockId(stockItems[0]?.stock_item_id || ''); setError(''); }}>
          <ArrowDownRight size={16} /> Record Fabric Inward
        </button>
        <button className="btn btn-secondary" onClick={() => { setShowProcurementModal(true); setProcStockId(stockItems[0]?.stock_item_id || ''); setError(''); }}>
          <Truck size={16} /> Order Procurement
        </button>
      </div>

      {/* Stock Items Inventory Balance Table */}
      <div className="card">
        <h3 className="card-title">Current Running-Balance Stock Pool</h3>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Stock Item Name</th>
                <th>Unit</th>
                <th>Current Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {stockItems.map((item) => (
                <tr key={item.stock_item_id}>
                  <td style={{ fontWeight: '600' }}>{item.name}</td>
                  <td>{item.unit}</td>
                  <td style={{ fontSize: '1.05rem', fontWeight: '700', color: item.current_balance < 50 ? '#ef4444' : 'var(--text-main)' }}>
                    {item.current_balance} {item.unit}
                  </td>
                  <td>
                    {item.current_balance < 50 ? (
                      <span className="badge badge-failed">Low Stock</span>
                    ) : (
                      <span className="badge badge-packed">In Stock</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fabric Procurement Tracking */}
      <div className="card">
        <h3 className="card-title">Fabric Procurement Orders</h3>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Ordered Qty</th>
                <th>Supplier</th>
                <th>Expected Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {procurementList.map((proc) => {
                const isOverdue = proc.status === 'Pending' && proc.expected_date < todayStr;
                return (
                  <tr key={proc.procurement_id} style={{ background: isOverdue ? '#fff1f2' : 'inherit' }}>
                    <td style={{ fontWeight: '600' }}>{proc.stock_item_name}</td>
                    <td>{proc.quantity_ordered} {proc.unit}</td>
                    <td>{proc.supplier || 'N/A'}</td>
                    <td>
                      {proc.expected_date}
                      {isOverdue && (
                        <div style={{ color: '#b91c1c', fontSize: '0.75rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <AlertTriangle size={12} /> OVERDUE ALERT
                        </div>
                      )}
                    </td>
                    <td>
                      {proc.status === 'Received' ? (
                        <span className="badge badge-packed">Received</span>
                      ) : (
                        <span className="badge badge-pending">Pending</span>
                      )}
                    </td>
                    <td>
                      {proc.status === 'Pending' && (
                        <button className="btn btn-success btn-sm" onClick={() => handleMarkProcurementReceived(proc.procurement_id)}>
                          <CheckCircle size={12} /> Mark Received
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {showItemModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Add New Stock Item</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowItemModal(false)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateStockItem}>
              <div className="form-group">
                <label className="form-label">Stock Item Name *</label>
                <input type="text" className="form-input" placeholder="e.g. Mulberry Silk, Gold Zari Lace..." value={newItemName} onChange={(e) => setNewItemName(e.target.value)} required />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Unit *</label>
                  <select className="form-select" value={newItemUnit} onChange={(e) => setNewItemUnit(e.target.value)}>
                    <option value="meter">Meter</option>
                    <option value="pcs">Pieces (Pcs)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Initial Balance</label>
                  <input type="number" className="form-input" placeholder="0" value={newItemBalance} onChange={(e) => setNewItemBalance(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowItemModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>Create Stock Item</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInwardModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Record Fabric Inward Entry</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowInwardModal(false)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordInward}>
              <div className="form-group">
                <label className="form-label">Select Stock Item *</label>
                <select className="form-select" value={inwardStockId} onChange={(e) => setInwardStockId(e.target.value)} required>
                  {stockItems.map(s => (
                    <option key={s.stock_item_id} value={s.stock_item_id}>{s.name} ({s.unit})</option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Inward Quantity *</label>
                  <input type="number" step="0.1" className="form-input" placeholder="Quantity received" value={inwardQty} onChange={(e) => setInwardQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Supplier Name</label>
                  <input type="text" className="form-input" placeholder="Supplier / Weaver" value={inwardSupplier} onChange={(e) => setInwardSupplier(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInwardModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>Add to Stock</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProcurementModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Order Fabric Procurement</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowProcurementModal(false)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateProcurement}>
              <div className="form-group">
                <label className="form-label">Select Stock Item *</label>
                <select className="form-select" value={procStockId} onChange={(e) => setProcStockId(e.target.value)} required>
                  {stockItems.map(s => (
                    <option key={s.stock_item_id} value={s.stock_item_id}>{s.name} ({s.unit})</option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Quantity Ordered *</label>
                  <input type="number" step="0.1" className="form-input" placeholder="Quantity" value={procQty} onChange={(e) => setProcQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Supplier Name</label>
                  <input type="text" className="form-input" placeholder="Supplier name" value={procSupplier} onChange={(e) => setProcSupplier(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Expected Arrival Date *</label>
                <input type="date" className="form-input" value={procExpectedDate} onChange={(e) => setProcExpectedDate(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProcurementModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>Create Procurement</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
