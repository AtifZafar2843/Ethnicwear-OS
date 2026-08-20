import React, { useState, useEffect } from 'react';
import { Package, Plus, Truck, AlertTriangle, CheckCircle, ArrowDownRight, Trash2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function StockItems({ onStockUpdate }) {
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
      if (isSupabaseConfigured) {
        const [resStock, resInward, resProc] = await Promise.all([
          supabase.from('stock_items').select('*').order('name'),
          supabase.from('fabric_inward').select('*, stock_items(name)').order('inward_id', { ascending: false }),
          supabase.from('fabric_procurement').select('*, stock_items(name)').order('procurement_id', { ascending: false })
        ]);

        const dataStock = resStock.data || [];
        const dataInward = (resInward.data || []).map(i => ({
          ...i,
          stock_item_name: i.stock_items ? i.stock_items.name : 'Unknown'
        }));
        const dataProc = (resProc.data || []).map(p => ({
          ...p,
          stock_item_name: p.stock_items ? p.stock_items.name : 'Unknown'
        }));

        setStockItems(dataStock);
        setInwardHistory(dataInward);
        setProcurementList(dataProc);

        if (onStockUpdate) onStockUpdate(dataStock);
      }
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
      if (isSupabaseConfigured) {
        const { error: sbErr } = await supabase
          .from('stock_items')
          .insert([
            {
              name: newItemName.trim(),
              unit: newItemUnit,
              current_balance: parseFloat(newItemBalance) || 0
            }
          ]);
        if (sbErr) throw sbErr;
      }

      setShowItemModal(false);
      setNewItemName('');
      setNewItemBalance('');
      loadAllData();
    } catch (err) {
      setError(err.message || 'Failed to create stock item');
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
      if (isSupabaseConfigured) {
        const stockId = parseInt(inwardStockId);
        const qty = parseFloat(inwardQty);

        // 1. Record inward history
        const { error: inErr } = await supabase
          .from('fabric_inward')
          .insert([
            {
              stock_item_id: stockId,
              quantity: qty,
              supplier: inwardSupplier.trim() || null,
              cost: parseFloat(inwardCost) || 0
            }
          ]);
        if (inErr) throw inErr;

        // 2. Increment stock item balance
        const currentItem = stockItems.find(s => s.stock_item_id === stockId);
        const newBal = (parseFloat(currentItem?.current_balance) || 0) + qty;

        const { error: updateErr } = await supabase
          .from('stock_items')
          .update({ current_balance: newBal })
          .eq('stock_item_id', stockId);
        if (updateErr) throw updateErr;
      }

      setShowInwardModal(false);
      setInwardQty('');
      setInwardSupplier('');
      setInwardCost('');
      loadAllData();
    } catch (err) {
      setError(err.message || 'Failed to record inward');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProcurement = async (e) => {
    e.preventDefault();
    if (!procStockId || !procQty || !procExpectedDate) {
      return setError('Please fill all required procurement fields');
    }
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const { error: procErr } = await supabase
          .from('fabric_procurement')
          .insert([
            {
              stock_item_id: parseInt(procStockId),
              quantity_ordered: parseFloat(procQty),
              supplier: procSupplier.trim() || null,
              expected_date: procExpectedDate,
              status: 'Pending'
            }
          ]);
        if (procErr) throw procErr;
      }

      setShowProcurementModal(false);
      setProcQty('');
      setProcSupplier('');
      setProcExpectedDate('');
      loadAllData();
    } catch (err) {
      setError(err.message || 'Failed to create procurement order');
    } finally {
      setLoading(false);
    }
  };

  const handleReceiveProcurement = async (procId) => {
    if (!window.confirm('Mark this procurement order as received and add to inventory?')) return;
    try {
      if (isSupabaseConfigured) {
        const proc = procurementList.find(p => p.procurement_id === procId);
        if (proc) {
          await supabase.from('fabric_procurement').update({ status: 'Received' }).eq('procurement_id', procId);
          
          // Record inward
          await supabase.from('fabric_inward').insert([{
            stock_item_id: proc.stock_item_id,
            quantity: proc.quantity_ordered,
            supplier: proc.supplier,
            cost: 0
          }]);

          // Update stock balance
          const item = stockItems.find(s => s.stock_item_id === proc.stock_item_id);
          const newBal = (parseFloat(item?.current_balance) || 0) + parseFloat(proc.quantity_ordered);
          await supabase.from('stock_items').update({ current_balance: newBal }).eq('stock_item_id', proc.stock_item_id);
        }
      }
      loadAllData();
    } catch (err) {
      alert(`Error receiving procurement: ${err.message}`);
    }
  };

  return (
    <div>
      {/* Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Package color="var(--primary)" size={24} />
            <span>Stock Items & Inventory Pool</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" onClick={() => { setError(''); setShowProcurementModal(true); }}>
              <Truck size={16} /> Procure Fabric
            </button>
            <button className="btn btn-secondary" onClick={() => { setError(''); setShowInwardModal(true); }}>
              <ArrowDownRight size={16} /> Record Inward
            </button>
            <button className="btn btn-primary" onClick={() => { setError(''); setShowItemModal(true); }}>
              <Plus size={16} /> Add New Stock Item
            </button>
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Centralized fabric and trim inventory pool. Issuing fabric decreases current balance; returning leftover rolls from packing credits the balance automatically.
        </p>
      </div>

      {/* Stock Items Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        {stockItems.length === 0 ? (
          <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem 1rem' }}>
            <Package size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Stock Items Added Yet</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
              Add fabrics (Cambric Cotton, Rayon) and trims (Laces, Buttons) to manage inventory.
            </p>
            <button className="btn btn-primary" onClick={() => setShowItemModal(true)}>
              <Plus size={16} /> Add First Stock Item
            </button>
          </div>
        ) : (
          stockItems.map((item) => {
            const isLowStock = parseFloat(item.current_balance) < 50;
            return (
              <div key={item.stock_item_id} className="card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '700' }}>{item.name}</h3>
                  <span className={`badge ${isLowStock ? 'badge-failed' : 'badge-packed'}`}>
                    {isLowStock ? 'Low Stock' : 'In Stock'}
                  </span>
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: '800', color: isLowStock ? '#ef4444' : 'var(--text-main)', marginTop: '0.5rem' }}>
                  {item.current_balance} <span style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-muted)' }}>{item.unit}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Procurement Orders */}
      <div className="card">
        <h3 className="card-title">Pending Fabric Procurement Orders</h3>
        {procurementList.filter(p => p.status === 'Pending').length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No pending procurement orders.</p>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Stock Item</th>
                  <th>Quantity Ordered</th>
                  <th>Supplier</th>
                  <th>Expected Arrival</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {procurementList.filter(p => p.status === 'Pending').map((proc) => (
                  <tr key={proc.procurement_id}>
                    <td style={{ fontWeight: '700' }}>{proc.stock_item_name}</td>
                    <td>{proc.quantity_ordered} meters</td>
                    <td>{proc.supplier || 'N/A'}</td>
                    <td>{proc.expected_date}</td>
                    <td><span className="badge badge-pending">Pending</span></td>
                    <td>
                      <button className="btn btn-success btn-sm" onClick={() => handleReceiveProcurement(proc.procurement_id)}>
                        <CheckCircle size={14} /> Receive Inward
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inward History */}
      <div className="card">
        <h3 className="card-title">Recent Fabric Inward Transactions</h3>
        {inwardHistory.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No inward transactions recorded yet.</p>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Stock Item</th>
                  <th>Quantity Received</th>
                  <th>Supplier</th>
                  <th>Total Cost (₹)</th>
                </tr>
              </thead>
              <tbody>
                {inwardHistory.slice(0, 10).map((inw) => (
                  <tr key={inw.inward_id}>
                    <td>{inw.date_received}</td>
                    <td style={{ fontWeight: '700' }}>{inw.stock_item_name}</td>
                    <td style={{ color: '#10b981', fontWeight: '700' }}>+{inw.quantity}</td>
                    <td>{inw.supplier || 'Store Inward'}</td>
                    <td>₹{inw.cost || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Stock Item Modal */}
      {showItemModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Add New Stock Item</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowItemModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateStockItem}>
              <div className="form-group">
                <label className="form-label">Item Name *</label>
                <input type="text" className="form-input" placeholder="e.g. Cambric Cotton 60x60, Rayon 14KG" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} required />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Measurement Unit *</label>
                  <select className="form-select" value={newItemUnit} onChange={(e) => setNewItemUnit(e.target.value)}>
                    <option value="meter">Meters (Fabrics / Laces)</option>
                    <option value="pcs">Pieces (Buttons / Trims)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Opening Stock Balance</label>
                  <input type="number" step="0.01" className="form-input" placeholder="e.g. 500" value={newItemBalance} onChange={(e) => setNewItemBalance(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowItemModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Create Stock Item'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Inward Modal */}
      {showInwardModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Record Fabric Inward (Store Receive)</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowInwardModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordInward}>
              <div className="form-group">
                <label className="form-label">Select Stock Item *</label>
                <select className="form-select" value={inwardStockId} onChange={(e) => setInwardStockId(e.target.value)} required>
                  <option value="">-- Choose Stock Item --</option>
                  {stockItems.map(s => <option key={s.stock_item_id} value={s.stock_item_id}>{s.name} (Current: {s.current_balance} {s.unit})</option>)}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Quantity Received *</label>
                  <input type="number" step="0.01" className="form-input" placeholder="e.g. 200" value={inwardQty} onChange={(e) => setInwardQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Total Cost (₹)</label>
                  <input type="number" step="0.01" className="form-input" placeholder="e.g. 15000" value={inwardCost} onChange={(e) => setInwardCost(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Supplier / Mill</label>
                <input type="text" className="form-input" placeholder="e.g. Surat Textiles Mills" value={inwardSupplier} onChange={(e) => setInwardSupplier(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInwardModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Recording...' : 'Add to Stock Balance'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fabric Procurement Modal */}
      {showProcurementModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create Fabric Procurement Order</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowProcurementModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateProcurement}>
              <div className="form-group">
                <label className="form-label">Stock Item Needed *</label>
                <select className="form-select" value={procStockId} onChange={(e) => setProcStockId(e.target.value)} required>
                  <option value="">-- Choose Stock Item --</option>
                  {stockItems.map(s => <option key={s.stock_item_id} value={s.stock_item_id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Quantity to Order (Meters) *</label>
                  <input type="number" step="0.01" className="form-input" placeholder="e.g. 500" value={procQty} onChange={(e) => setProcQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Expected Arrival Date *</label>
                  <input type="date" className="form-input" value={procExpectedDate} onChange={(e) => setProcExpectedDate(e.target.value)} required />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Supplier / Mill</label>
                <input type="text" className="form-input" placeholder="e.g. Ahmedabad Cloth Agency" value={procSupplier} onChange={(e) => setProcSupplier(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProcurementModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Creating...' : 'Create Procurement Order'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
