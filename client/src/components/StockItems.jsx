import React, { useState, useEffect } from 'react';
import { Package, Plus, Truck, AlertTriangle, CheckCircle, ArrowDownRight, Trash2, Layers, Shirt, RefreshCw, Edit3, CheckCircle2, Inbox } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function StockItems({ onStockUpdate }) {
  const [activeTab, setActiveTab] = useState('raw_fabric'); // 'raw_fabric' or 'finished_goods'
  
  // Raw fabric state
  const [stockItems, setStockItems] = useState([]);
  const [inwardHistory, setInwardHistory] = useState([]);
  const [procurementList, setProcurementList] = useState([]);

  // Finished goods state
  const [designs, setDesigns] = useState([]);
  const [finishedStock, setFinishedStock] = useState([]);
  const [showFinishedModal, setShowFinishedModal] = useState(false);
  const [selectedDesignId, setSelectedDesignId] = useState('');
  const [finishedQtyChange, setFinishedQtyChange] = useState('');
  const [finishedActionType, setFinishedActionType] = useState('add'); // 'add' or 'deduct'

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
  const [successMsg, setSuccessMsg] = useState('');

  const loadAllData = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resStock, resInward, resProc, resDesigns, resFG] = await Promise.all([
          supabase.from('stock_items').select('*').order('name'),
          supabase.from('fabric_inward').select('*, stock_items(name)').order('inward_id', { ascending: false }).limit(50),
          supabase.from('fabric_procurement').select('*, stock_items(name)').order('procurement_id', { ascending: false }),
          supabase.from('designs').select('*').order('name'),
          supabase.from('finished_goods_stock').select('*')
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

        const dataDesigns = resDesigns.data || [];
        const dataFG = resFG.data || [];

        setStockItems(dataStock);
        setInwardHistory(dataInward);
        setProcurementList(dataProc);
        setDesigns(dataDesigns);
        setFinishedStock(dataFG);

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
        const qty = parseFloat(inwardQty);
        const cost = parseFloat(inwardCost) || 0;

        // 1. Insert Inward Log
        const { error: inErr } = await supabase.from('fabric_inward').insert([
          {
            stock_item_id: parseInt(inwardStockId),
            quantity: qty,
            supplier: inwardSupplier.trim() || 'Direct Market',
            cost: cost
          }
        ]);
        if (inErr) throw inErr;

        // 2. Increment Stock Balance
        const currentItem = stockItems.find(s => s.stock_item_id === parseInt(inwardStockId));
        const newBalance = (parseFloat(currentItem?.current_balance) || 0) + qty;

        const { error: upErr } = await supabase
          .from('stock_items')
          .update({ current_balance: newBalance })
          .eq('stock_item_id', parseInt(inwardStockId));
        if (upErr) throw upErr;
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
    if (!procStockId || !procQty || !procExpectedDate) return setError('Item, quantity and expected date required');
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const { error: prErr } = await supabase.from('fabric_procurement').insert([
          {
            stock_item_id: parseInt(procStockId),
            quantity_ordered: parseFloat(procQty),
            supplier: procSupplier.trim() || 'Mill Supplier',
            expected_date: procExpectedDate,
            status: 'Pending'
          }
        ]);
        if (prErr) throw prErr;
      }

      setShowProcurementModal(false);
      setProcQty('');
      setProcSupplier('');
      setProcExpectedDate('');
      loadAllData();
    } catch (err) {
      setError(err.message || 'Failed to create procurement');
    } finally {
      setLoading(false);
    }
  };

  // Mark Supplier Procurement as Received & Automatically Inward to Stock
  const handleMarkProcurementReceived = async (proc) => {
    if (!window.confirm(`Confirm receipt of ${proc.quantity_ordered} meters from ${proc.supplier}?\n\nThis will automatically add ${proc.quantity_ordered} meters to ${proc.stock_item_name} stock balance.`)) {
      return;
    }

    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        // 1. Update procurement status to 'Received'
        await supabase
          .from('fabric_procurement')
          .update({ status: 'Received' })
          .eq('procurement_id', proc.procurement_id);

        // 2. Insert into fabric_inward
        await supabase
          .from('fabric_inward')
          .insert([{
            stock_item_id: proc.stock_item_id,
            quantity: parseFloat(proc.quantity_ordered),
            supplier: proc.supplier,
            cost: 0,
            date_received: new Date().toISOString().split('T')[0]
          }]);

        // 3. Increment stock_items current_balance
        const currentItem = stockItems.find(s => s.stock_item_id === proc.stock_item_id);
        const newBalance = (parseFloat(currentItem?.current_balance) || 0) + parseFloat(proc.quantity_ordered);

        await supabase
          .from('stock_items')
          .update({ current_balance: newBalance })
          .eq('stock_item_id', proc.stock_item_id);
      }

      setSuccessMsg(`✅ Procurement PO #${proc.procurement_id} received! Added ${proc.quantity_ordered}m to ${proc.stock_item_name}.`);
      setTimeout(() => setSuccessMsg(''), 4000);
      loadAllData();
    } catch (err) {
      alert(`Error receiving procurement: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateFinishedStock = async (e) => {
    e.preventDefault();
    if (!selectedDesignId || !finishedQtyChange) return setError('Design and quantity required');
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const dId = parseInt(selectedDesignId);
        const qtyNum = parseInt(finishedQtyChange);
        const existing = finishedStock.find(f => f.design_id === dId);
        const currentQty = existing ? existing.quantity : 0;
        const newQty = finishedActionType === 'add' ? currentQty + qtyNum : Math.max(0, currentQty - qtyNum);

        const { error: fgErr } = await supabase.from('finished_goods_stock').upsert({
          design_id: dId,
          quantity: newQty,
          last_updated: new Date().toISOString()
        });

        if (fgErr) throw fgErr;
      }

      setSuccessMsg(`✅ Finished goods stock updated successfully!`);
      setTimeout(() => setSuccessMsg(''), 3000);
      setShowFinishedModal(false);
      setFinishedQtyChange('');
      loadAllData();
    } catch (err) {
      setError(err.message || 'Failed to update finished goods stock');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Package color="var(--primary)" size={24} />
            <span>Stock & Inventory Management</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {activeTab === 'raw_fabric' ? (
              <>
                <button className="btn btn-secondary" onClick={() => { setError(''); setShowItemModal(true); }}>
                  <Plus size={16} /> New Fabric Item
                </button>
                <button className="btn btn-primary" onClick={() => { setError(''); setInwardStockId(stockItems[0]?.stock_item_id || ''); setShowInwardModal(true); }}>
                  <ArrowDownRight size={16} /> Inward Fabric
                </button>
                <button className="btn btn-warning" onClick={() => { setError(''); setProcStockId(stockItems[0]?.stock_item_id || ''); setShowProcurementModal(true); }}>
                  <Truck size={16} /> New Procurement
                </button>
              </>
            ) : (
              <button className="btn btn-primary" onClick={() => { setError(''); setSelectedDesignId(designs[0]?.design_id || ''); setShowFinishedModal(true); }}>
                <Plus size={16} /> Adjust Finished Stock
              </button>
            )}
          </div>
        </div>

        {/* Subtabs: Raw Fabric vs Finished Goods */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
          <button
            className={`btn btn-sm ${activeTab === 'raw_fabric' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('raw_fabric')}
          >
            🧵 Raw Fabric & Trims (Meters)
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'finished_goods' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('finished_goods')}
          >
            👗 Design-wise Finished Garments Stock (Pieces)
          </button>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600' }}>
          <CheckCircle2 size={18} /> {successMsg}
        </div>
      )}

      {/* ================= TAB 1: RAW FABRIC & TRIMS ================= */}
      {activeTab === 'raw_fabric' && (
        <>
          {/* Stock Balances Grid */}
          <div className="card">
            <h3 className="card-title">Current Raw Fabric Balances</h3>
            {stockItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
                No stock items added yet. Click "+ New Fabric Item" above to add your fabrics (e.g. Cambric Cotton, Organza).
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1rem' }}>
                {stockItems.map((item) => {
                  const isLow = (parseFloat(item.current_balance) || 0) < 50;
                  return (
                    <div key={item.stock_item_id} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: `1px solid ${isLow ? '#fca5a5' : 'var(--border)'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <h4 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-main)' }}>{item.name}</h4>
                        {isLow && <span className="badge badge-pending">Low Stock</span>}
                      </div>
                      <div style={{ fontSize: '1.75rem', fontWeight: '800', color: isLow ? '#ef4444' : 'var(--primary)', marginTop: '0.5rem' }}>
                        {item.current_balance} <span style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-muted)' }}>{item.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Procurements */}
          <div className="card">
            <h3 className="card-title">Supplier Procurements (Purchase Orders)</h3>
            {procurementList.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No supplier orders currently.</p>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>PO #</th>
                      <th>Fabric Item</th>
                      <th>Qty Ordered</th>
                      <th>Supplier</th>
                      <th>Expected Arrival</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {procurementList.map((p) => {
                      const isPending = p.status === 'Pending';
                      return (
                        <tr key={p.procurement_id}>
                          <td style={{ fontWeight: '700' }}>#{p.procurement_id}</td>
                          <td>{p.stock_item_name}</td>
                          <td><strong>{p.quantity_ordered} meters</strong></td>
                          <td>{p.supplier}</td>
                          <td>{p.expected_date}</td>
                          <td>
                            <span className={`badge ${isPending ? 'badge-issued' : 'badge-packed'}`}>
                              {p.status}
                            </span>
                          </td>
                          <td>
                            {isPending ? (
                              <button
                                className="btn btn-success btn-sm"
                                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                                onClick={() => handleMarkProcurementReceived(p)}
                                disabled={loading}
                              >
                                <Inbox size={14} /> Mark Received & Add to Stock
                              </button>
                            ) : (
                              <span style={{ color: '#10b981', fontSize: '0.8rem', fontWeight: '700' }}>
                                ✓ Added to Stock
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Inward History */}
          <div className="card">
            <h3 className="card-title">Recent Fabric Inwards</h3>
            {inwardHistory.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No inward logs recorded yet.</p>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Inward #</th>
                      <th>Fabric Item</th>
                      <th>Qty Received</th>
                      <th>Supplier</th>
                      <th>Cost (₹)</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inwardHistory.map((inw) => (
                      <tr key={inw.inward_id}>
                        <td style={{ fontWeight: '700' }}>#{inw.inward_id}</td>
                        <td>{inw.stock_item_name}</td>
                        <td><strong style={{ color: '#10b981' }}>+{inw.quantity} meters</strong></td>
                        <td>{inw.supplier || 'N/A'}</td>
                        <td>₹{inw.cost || 0}</td>
                        <td>{inw.date_received}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ================= TAB 2: DESIGN-WISE FINISHED GOODS ================= */}
      {activeTab === 'finished_goods' && (
        <div className="card">
          <div className="card-title">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Shirt color="var(--primary)" size={22} />
              <span>Design-wise Finished Garments Stock (Ready for Dispatch/Sale)</span>
            </div>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
            Finished garments produced from Stock Production or diverted cancelled orders. You can allocate these pieces to new party orders or retail customers directly.
          </p>

          {designs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
              No designs found. Create designs in the Design Master tab first!
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
              {designs.map((design) => {
                const fgRecord = finishedStock.find(f => f.design_id === design.design_id);
                const availablePcs = fgRecord ? fgRecord.quantity : 0;

                return (
                  <div key={design.design_id} className="card" style={{ marginBottom: 0, border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      {design.photo_url ? (
                        <img src={design.photo_url} alt={design.name} style={{ width: '65px', height: '80px', objectFit: 'cover', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                      ) : (
                        <div style={{ width: '65px', height: '80px', background: '#e2e8f0', borderRadius: '0.375rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Shirt size={24} color="#94a3b8" />
                        </div>
                      )}
                      <div style={{ flex: 1 }}>
                        <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)' }}>{design.name}</h4>
                        <span className="badge badge-issued" style={{ marginTop: '0.25rem' }}>Design #{design.design_id}</span>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Available Stock</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: '900', color: availablePcs > 0 ? '#10b981' : 'var(--text-muted)' }}>
                          {availablePcs} <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>pcs</span>
                        </div>
                      </div>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => { setSelectedDesignId(design.design_id); setShowFinishedModal(true); }}
                      >
                        <Edit3 size={14} /> Adjust Stock
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Adjust Finished Stock Modal */}
      {showFinishedModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Adjust Design Finished Goods Stock</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowFinishedModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleUpdateFinishedStock}>
              <div className="form-group">
                <label className="form-label">Select Garment Design *</label>
                <select className="form-select" value={selectedDesignId} onChange={(e) => setSelectedDesignId(e.target.value)} required>
                  {designs.map(d => <option key={d.design_id} value={d.design_id}>{d.name}</option>)}
                </select>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Action *</label>
                  <select className="form-select" value={finishedActionType} onChange={(e) => setFinishedActionType(e.target.value)}>
                    <option value="add">➕ Add Finished Pieces to Stock</option>
                    <option value="deduct">➖ Deduct / Sell / Dispatch Pieces</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Quantity (Pieces) *</label>
                  <input type="number" min="1" className="form-input" placeholder="e.g. 50" value={finishedQtyChange} onChange={(e) => setFinishedQtyChange(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowFinishedModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving...' : 'Update Finished Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Fabric Modal */}
      {showItemModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create New Fabric / Trim Item</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowItemModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateStockItem}>
              <div className="form-group">
                <label className="form-label">Item / Fabric Name *</label>
                <input type="text" className="form-input" placeholder="e.g. Cambric Cotton 60x60, Organza, Net" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} required />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Unit of Measure *</label>
                  <select className="form-select" value={newItemUnit} onChange={(e) => setNewItemUnit(e.target.value)}>
                    <option value="meter">Meters (Fabrics / Laces)</option>
                    <option value="pcs">Pieces (Trims / Buttons)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Opening Balance</label>
                  <input type="number" step="0.1" className="form-input" placeholder="e.g. 200" value={newItemBalance} onChange={(e) => setNewItemBalance(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowItemModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Creating...' : 'Save Item'}</button>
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
              <h3 className="modal-title">Record Fabric Inward Entry</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowInwardModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordInward}>
              <div className="form-group">
                <label className="form-label">Select Stock Item *</label>
                <select className="form-select" value={inwardStockId} onChange={(e) => setInwardStockId(e.target.value)} required>
                  {stockItems.map(s => <option key={s.stock_item_id} value={s.stock_item_id}>{s.name} (Current: {s.current_balance} {s.unit})</option>)}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Quantity Received *</label>
                  <input type="number" step="0.1" min="0.1" className="form-input" placeholder="e.g. 500" value={inwardQty} onChange={(e) => setInwardQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Total Cost (₹)</label>
                  <input type="number" step="0.01" className="form-input" placeholder="e.g. 25000" value={inwardCost} onChange={(e) => setInwardCost(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Supplier / Mill Name</label>
                <input type="text" className="form-input" placeholder="e.g. Surat Textiles" value={inwardSupplier} onChange={(e) => setInwardSupplier(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInwardModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Add to Stock'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Procurement Modal */}
      {showProcurementModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create Fabric Procurement Order (PO)</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowProcurementModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleCreateProcurement}>
              <div className="form-group">
                <label className="form-label">Select Fabric to Procure *</label>
                <select className="form-select" value={procStockId} onChange={(e) => setProcStockId(e.target.value)} required>
                  {stockItems.map(s => <option key={s.stock_item_id} value={s.stock_item_id}>{s.name} (Current: {s.current_balance} {s.unit})</option>)}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Quantity to Order (Meters) *</label>
                  <input type="number" step="0.1" min="0.1" className="form-input" placeholder="e.g. 1000" value={procQty} onChange={(e) => setProcQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Expected Arrival Date *</label>
                  <input type="date" className="form-input" value={procExpectedDate} onChange={(e) => setProcExpectedDate(e.target.value)} required />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Supplier / Mill Name</label>
                <input type="text" className="form-input" placeholder="e.g. Ahmedabad Mill" value={procSupplier} onChange={(e) => setProcSupplier(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProcurementModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Creating...' : 'Create Purchase Order'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
