import React, { useState, useEffect } from 'react';
import { CheckCircle, Truck, ArrowDownLeft, ShieldCheck, AlertCircle } from 'lucide-react';

export default function QCAndDispatch({ API_BASE }) {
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
      const res = await fetch(`${API_BASE}/orders`);
      const data = await res.json();
      setOrders(data);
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
      const res = await fetch(`${API_BASE}/line-items/${receiveModalItem.line_item_id}/receive-from-karigar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qty_received: parseInt(receiveQty) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record receipt');

      setReceiveModalItem(null);
      setReceiveQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRecordQC = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/line-items/${qcModalItem.line_item_id}/qc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieces_checked: parseInt(qcChecked),
          result: qcResult,
          reason: qcReason,
          checked_by: 'Coordinator'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record QC');

      setQcModalItem(null);
      setQcReason('');
      fetchOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    if (!dispatchQty || !deliveryPartner) return setError('Dispatch quantity and delivery partner required');
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/orders/${dispatchModalOrder.order_id}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieces_dispatched: parseInt(dispatchQty),
          delivery_partner: deliveryPartner
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch');

      setDispatchModalOrder(null);
      setDispatchQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck color="var(--primary)" size={24} />
            <span>Finished Goods Reception, QC & Dispatch</span>
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Record cumulative receipts from karigars, perform spot quality control (QC), and record partial or full dispatches to parties.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {orders.map((order) => (
          <div key={order.order_id} className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--primary-dark)' }}>
                  {order.order_id} — {order.party_name}
                </h3>
                <span className="badge badge-issued">{order.design_name}</span>
              </div>
              <button
                className="btn btn-success"
                onClick={() => { setDispatchModalOrder(order); setDispatchQty(order.total_qty); setError(''); }}
              >
                <Truck size={16} /> Record Dispatch
              </button>
            </div>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Component Item</th>
                    <th>Karigar</th>
                    <th>Ordered</th>
                    <th>Cumulative Received</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {order.line_items.map((line) => (
                    <tr key={line.line_item_id}>
                      <td style={{ fontWeight: '600' }}>{line.item_name}</td>
                      <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{line.karigar_name}</td>
                      <td>{line.qty_ordered} pcs</td>
                      <td style={{ fontWeight: '700', color: line.qty_received_cumulative > 0 ? '#10b981' : 'inherit' }}>
                        {line.qty_received_cumulative} pcs
                      </td>
                      <td>
                        <span className={`badge ${
                          line.status === 'QC Ready' ? 'badge-qc' :
                          line.status === 'Packed' ? 'badge-packed' :
                          line.status === 'QC Failed' ? 'badge-failed' : 'badge-pending'
                        }`}>
                          {line.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => { setReceiveModalItem(line); setReceiveQty(line.qty_ordered); setError(''); }}
                          >
                            <ArrowDownLeft size={12} /> Receive Pieces
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => { setQcModalItem(line); setError(''); }}
                          >
                            <ShieldCheck size={12} /> Spot QC
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* Modals */}
      {receiveModalItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Receive Pieces from Karigar ({receiveModalItem.karigar_name})</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setReceiveModalItem(null)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleReceiveFromKarigar}>
              <div className="form-group">
                <label className="form-label">Quantity Received (Pcs)</label>
                <input type="number" className="form-input" value={receiveQty} onChange={(e) => setReceiveQty(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setReceiveModalItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>Record Receipt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qcModalItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Perform Spot QC Check</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setQcModalItem(null)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordQC}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Sample Pieces Checked</label>
                  <input type="number" className="form-input" value={qcChecked} onChange={(e) => setQcChecked(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">QC Result</label>
                  <select className="form-select" value={qcResult} onChange={(e) => setQcResult(e.target.value)}>
                    <option value="pass">PASS (Approved)</option>
                    <option value="fail">FAIL (Re-work needed)</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">QC Notes / Reason if Failed</label>
                <input type="text" className="form-input" placeholder="e.g. Stitching tension checked & approved" value={qcReason} onChange={(e) => setQcReason(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setQcModalItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>Submit QC Result</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {dispatchModalOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Record Dispatch for {dispatchModalOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setDispatchModalOrder(null)}>✕</button>
            </div>
            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleDispatch}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Pieces Dispatched</label>
                  <input type="number" className="form-input" value={dispatchQty} onChange={(e) => setDispatchQty(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Delivery Partner / Courier</label>
                  <input type="text" className="form-input" placeholder="Porter, V-Trans, Local Tempo..." value={deliveryPartner} onChange={(e) => setDeliveryPartner(e.target.value)} required />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDispatchModalOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>Record Dispatch</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
