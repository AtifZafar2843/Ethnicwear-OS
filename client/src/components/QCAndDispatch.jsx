import React, { useState, useEffect } from 'react';
import { CheckCircle, Truck, ArrowDownLeft, ShieldCheck, AlertCircle, Shirt } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function QCAndDispatch() {
  const [orders, setOrders] = useState([]);
  const [receiveModalItem, setReceiveModalItem] = useState(null);
  const [receiveQty, setReceiveQty] = useState('');

  const [qcModalItem, setQcModalItem] = useState(null);
  const [qcChecked, setQcChecked] = useState(5);
  const [qcResult, setQcResult] = useState('pass');
  const [qcReason, setQcReason] = useState('');

  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchQty, setDispatchQty] = useState('');
  const [deliveryPartner, setDeliveryPartner] = useState('Porter / Local Tempo');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchOrders = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resOrders, resLines, resParties, resDesigns, resDesignItems, resKarigars] = await Promise.all([
          supabase.from('orders').select('*').order('order_date', { ascending: false }),
          supabase.from('order_line_items').select('*'),
          supabase.from('parties').select('*'),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('karigars').select('*')
        ]);

        const ordersList = resOrders.data || [];
        const linesList = resLines.data || [];
        const partiesList = resParties.data || [];
        const designsList = resDesigns.data || [];
        const designItemsList = resDesignItems.data || [];
        const karigarsList = resKarigars.data || [];

        const formatted = ordersList
          .filter(o => !o.status.startsWith('Cancelled - Terminated'))
          .map(o => {
            const party = partiesList.find(p => p.party_id === o.party_id);
            const design = designsList.find(d => d.design_id === o.design_id);
            const items = linesList
              .filter(l => l.order_id === o.order_id)
              .map(l => {
                const di = designItemsList.find(ditem => ditem.design_item_id === l.design_item_id) || {};
                const k = karigarsList.find(kar => kar.karigar_id === l.karigar_id) || {};
                return {
                  ...l,
                  item_name: di.item_name || 'Component',
                  fabric_type: di.fabric_type || 'Fabric',
                  karigar_name: k.name || 'Unassigned'
                };
              });

            return {
              ...o,
              party_name: o.job_type === 'Stock Production' ? 'General Stock Inventory Pool' : (party ? party.name : 'Stock Pool'),
              design_name: design ? design.name : 'Unknown Design',
              items
            };
          });

        setOrders(formatted);
      }
    } catch (err) {
      console.error('Error fetching orders for QC:', err);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleReceiveFromKarigar = async (e) => {
    e.preventDefault();
    if (!receiveQty || parseInt(receiveQty) <= 0) return setError('Valid quantity required');
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const qty = parseInt(receiveQty);

        // 1. Insert receive log
        await supabase.from('received_from_karigar').insert([{
          line_item_id: receiveModalItem.line_item_id,
          qty_received: qty
        }]);

        // 2. Update line item cumulative received
        const newCumulative = (receiveModalItem.qty_received_cumulative || 0) + qty;
        await supabase.from('order_line_items').update({
          qty_received_cumulative: newCumulative,
          status: 'QC Ready',
          current_stage: 'QC Ready'
        }).eq('line_item_id', receiveModalItem.line_item_id);
      }

      setReceiveModalItem(null);
      setReceiveQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record receipt');
    } finally {
      setLoading(false);
    }
  };

  const handleRecordQC = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        // 1. Insert QC record
        await supabase.from('qc_records').insert([{
          line_item_id: qcModalItem.line_item_id,
          pieces_checked: parseInt(qcChecked),
          result: qcResult,
          reason: qcReason || null,
          checked_by: 'QC Coordinator'
        }]);

        // 2. Update line item status
        const newStatus = qcResult === 'pass' ? 'Packed' : 'QC Failed';
        await supabase.from('order_line_items').update({
          status: newStatus,
          current_stage: newStatus
        }).eq('line_item_id', qcModalItem.line_item_id);
      }

      setQcModalItem(null);
      setQcReason('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record QC');
    } finally {
      setLoading(false);
    }
  };

  const handleRecordDispatch = async (e) => {
    e.preventDefault();
    if (!dispatchQty || parseInt(dispatchQty) <= 0) return setError('Valid dispatch quantity required');
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const qty = parseInt(dispatchQty);

        // 1. Record dispatch
        await supabase.from('dispatch').insert([{
          order_id: dispatchModalOrder.order_id,
          pieces_dispatched: qty,
          delivery_partner: deliveryPartner
        }]);

        // 2. Update order status
        const newStatus = qty >= dispatchModalOrder.total_qty ? 'Dispatched' : 'Partially Dispatched';
        await supabase.from('orders').update({ status: newStatus }).eq('order_id', dispatchModalOrder.order_id);

        // 3. Update line items
        for (const item of dispatchModalOrder.items || []) {
          await supabase.from('order_line_items').update({
            qty_dispatched_cumulative: (item.qty_dispatched_cumulative || 0) + qty,
            status: newStatus,
            current_stage: newStatus
          }).eq('line_item_id', item.line_item_id);
        }

        // 4. If Stock Production or Diverted to Stock, auto-increment finished_goods_stock!
        if ((dispatchModalOrder.job_type === 'Stock Production' || dispatchModalOrder.status?.includes('Diverted')) && dispatchModalOrder.design_id) {
          const { data: currentFG } = await supabase.from('finished_goods_stock').select('*').eq('design_id', dispatchModalOrder.design_id).maybeSingle();
          const newStock = (currentFG ? currentFG.quantity : 0) + qty;
          await supabase.from('finished_goods_stock').upsert({
            design_id: dispatchModalOrder.design_id,
            quantity: newStock,
            last_updated: new Date().toISOString()
          });
        }
      }

      setDispatchModalOrder(null);
      setDispatchQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record dispatch');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck color="var(--primary)" size={24} />
            <span>Quality Control (QC) & Party Dispatch</span>
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Receive finished pieces from karigars, conduct spot quality audits, and record delivery dispatches to retailers or stock inventory.
        </p>
      </div>

      {/* Orders Table */}
      <div className="card">
        <h3 className="card-title">Production Batches for QC & Dispatch</h3>
        {orders.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No orders currently in QC pipeline.</p>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Destination</th>
                  <th>Design</th>
                  <th>Total Qty</th>
                  <th>Component Stages</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.order_id}>
                    <td style={{ fontWeight: '700' }}>{order.order_id}</td>
                    <td>
                      <div>{order.party_name}</div>
                      <span className="badge badge-issued" style={{ marginTop: '0.2rem' }}>{order.job_type}</span>
                    </td>
                    <td>{order.design_name}</td>
                    <td><strong>{order.total_qty} pcs</strong></td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {order.items?.map((item) => (
                          <div key={item.line_item_id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', background: '#f8fafc', padding: '0.35rem 0.5rem', borderRadius: '0.375rem', fontSize: '0.8rem' }}>
                            <span><strong>{item.item_name}</strong> ({item.karigar_name}): {item.qty_received_cumulative || 0}/{item.qty_ordered} rcvd</span>
                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '0.2rem 0.4rem', fontSize: '0.725rem' }}
                                onClick={() => { setReceiveModalItem(item); setReceiveQty(item.qty_ordered - (item.qty_received_cumulative || 0)); }}
                              >
                                Receive
                              </button>
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ padding: '0.2rem 0.4rem', fontSize: '0.725rem' }}
                                onClick={() => { setQcModalItem(item); }}
                              >
                                Spot QC
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td>
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => {
                          setDispatchModalOrder(order);
                          setDispatchQty(order.total_qty);
                          setDeliveryPartner(order.job_type === 'Stock Production' ? 'General Stock Pool' : 'Porter / Local Tempo');
                        }}
                      >
                        <Truck size={14} /> {order.job_type === 'Stock Production' ? 'Dispatch to Stock' : 'Record Dispatch'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receive Modal */}
      {receiveModalItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Receive Pieces from {receiveModalItem.karigar_name}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setReceiveModalItem(null)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleReceiveFromKarigar}>
              <div className="form-group">
                <label className="form-label">Component: {receiveModalItem.item_name}</label>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                  Target: {receiveModalItem.qty_ordered} pcs | Already Received: {receiveModalItem.qty_received_cumulative || 0} pcs
                </div>
                <input type="number" min="1" className="form-input" placeholder="e.g. 50" value={receiveQty} onChange={(e) => setReceiveQty(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setReceiveModalItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Confirm Receipt'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Spot QC Modal */}
      {qcModalItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Spot QC Audit: {qcModalItem.item_name}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setQcModalItem(null)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordQC}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Pieces Checked *</label>
                  <input type="number" min="1" className="form-input" value={qcChecked} onChange={(e) => setQcChecked(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Audit Result *</label>
                  <select className="form-select" value={qcResult} onChange={(e) => setQcResult(e.target.value)}>
                    <option value="pass">PASS (Quality Approved)</option>
                    <option value="fail">FAIL (Alterations Required)</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Audit Notes / Reason (Optional)</label>
                <input type="text" className="form-input" placeholder="e.g. Stitching tension verified, finishing clean" value={qcReason} onChange={(e) => setQcReason(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setQcModalItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Save QC Record'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dispatch Modal */}
      {dispatchModalOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Record Dispatch for {dispatchModalOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setDispatchModalOrder(null)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordDispatch}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Pieces Dispatched *</label>
                  <input type="number" min="1" className="form-input" value={dispatchQty} onChange={(e) => setDispatchQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Destination / Partner *</label>
                  <input type="text" className="form-input" value={deliveryPartner} onChange={(e) => setDeliveryPartner(e.target.value)} required />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDispatchModalOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Recording...' : 'Complete Dispatch'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
