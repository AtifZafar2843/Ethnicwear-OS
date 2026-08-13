import React, { useState, useEffect } from 'react';
import { ShoppingBag, Plus, Edit2, AlertCircle, Scissors, History, RefreshCw, UserPlus, CheckCircle } from 'lucide-react';
import FabricIssueModal from './FabricIssueModal';

export default function OrderManagement({ API_BASE, designs, parties, karigars, onOrdersUpdate }) {
  const [orders, setOrders] = useState([]);

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [jobType, setJobType] = useState('Customer Order');
  const [partyId, setPartyId] = useState('');
  const [source, setSource] = useState('Field Visit');
  const [designId, setDesignId] = useState('');
  const [totalQty, setTotalQty] = useState('');
  const [expectedDelivery, setExpectedDelivery] = useState('');

  // Add Party Inline Modal
  const [showPartyModal, setShowPartyModal] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyContact, setNewPartyContact] = useState('');
  const [newPartyAddress, setNewPartyAddress] = useState('');

  // Edit Modal
  const [editingOrder, setEditingOrder] = useState(null);
  const [editDesignId, setEditDesignId] = useState('');
  const [editTotalQty, setEditTotalQty] = useState('');
  const [editExpectedDelivery, setEditExpectedDelivery] = useState('');
  const [editPartyId, setEditPartyId] = useState('');

  // Fabric Issue Modal
  const [selectedLineItemForIssue, setSelectedLineItemForIssue] = useState(null);

  // History Log Modal
  const [historyOrder, setHistoryOrder] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');

  const fetchOrders = async () => {
    try {
      const res = await fetch(`${API_BASE}/orders`);
      const data = await res.json();
      setOrders(data);
      if (onOrdersUpdate) onOrdersUpdate(data);
    } catch (err) {
      console.error('Error fetching orders:', err);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const openCreateModal = () => {
    setJobType('Customer Order');
    setPartyId(parties[0]?.party_id || '');
    setSource('Field Visit');
    setDesignId(designs[0]?.design_id || '');
    setTotalQty(100);
    
    // Default delivery 14 days in future
    const future = new Date();
    future.setDate(future.getDate() + 14);
    setExpectedDelivery(future.toISOString().split('T')[0]);

    setError('');
    setShowCreateModal(true);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!designId || !totalQty || !expectedDelivery) {
      return setError('Design, quantity, and delivery date are required');
    }
    if (jobType === 'Customer Order' && !partyId) {
      return setError('Party selection is required for Customer Orders');
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_type: jobType,
          party_id: partyId,
          source,
          design_id: designId,
          total_qty: totalQty,
          expected_delivery: expectedDelivery
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create order');

      setShowCreateModal(false);
      fetchOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateParty = async (e) => {
    e.preventDefault();
    if (!newPartyName.trim()) return;

    try {
      const res = await fetch(`${API_BASE}/parties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newPartyName, contact_number: newPartyContact, address: newPartyAddress })
      });
      const data = await res.json();
      if (res.ok) {
        setShowPartyModal(false);
        setNewPartyName('');
        setNewPartyContact('');
        setNewPartyAddress('');
        // Re-fetch parties implicitly via parent or refresh
        setPartyId(data.party_id);
      }
    } catch (err) {
      console.error('Error creating party:', err);
    }
  };

  const openEditModal = (order) => {
    setEditingOrder(order);
    setEditDesignId(order.design_id);
    setEditTotalQty(order.total_qty);
    setEditExpectedDelivery(order.expected_delivery);
    setEditPartyId(order.party_id || '');
    setError('');
    setWarning('');
  };

  const handleUpdateOrder = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setWarning('');

    try {
      const res = await fetch(`${API_BASE}/orders/${editingOrder.order_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          design_id: editDesignId,
          total_qty: editTotalQty,
          expected_delivery: editExpectedDelivery,
          party_id: editPartyId,
          changed_by: 'Coordinator'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update order');

      if (data.fabric_warning) {
        setWarning(data.fabric_warning);
      }

      setEditingOrder(null);
      fetchOrders();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelToStock = async (orderId) => {
    if (!window.confirm(`Are you sure you want to cancel order ${orderId} and convert it into Stock Production?`)) return;

    try {
      const res = await fetch(`${API_BASE}/orders/${orderId}/cancel-to-stock`, { method: 'POST' });
      if (res.ok) {
        fetchOrders();
      }
    } catch (err) {
      console.error('Error converting order to stock:', err);
    }
  };

  // Selected design preview photo
  const selectedDesignObj = designs.find(d => String(d.design_id) === String(designId));

  return (
    <div>
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShoppingBag color="var(--primary)" size={24} />
            <span>Order Management & Line Item Splitting</span>
          </div>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create New Order
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Customer Orders and Stock Production. Multi-item designs are automatically split into independent line items per karigar.
        </p>
      </div>

      {/* Orders List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {orders.map((order) => (
          <div key={order.order_id} className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.875rem', marginBottom: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--primary-dark)' }}>{order.order_id}</h3>
                  <span className={`badge ${order.job_type === 'Stock Production' ? 'badge-issued' : 'badge-pending'}`}>
                    {order.job_type}
                  </span>
                  <span className="badge badge-packed">
                    {order.aggregate_status}
                  </span>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Party: <strong>{order.party_name}</strong> | Design: <strong>{order.design_name}</strong> | Source: {order.source || 'N/A'}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setHistoryOrder(order)}>
                  <History size={14} /> Audit Trail ({order.edit_history.length})
                </button>

                <button className="btn btn-secondary btn-sm" onClick={() => openEditModal(order)}>
                  <Edit2 size={14} /> Edit Order
                </button>

                {order.job_type === 'Customer Order' && (
                  <button className="btn btn-warning btn-sm" onClick={() => handleCancelToStock(order.order_id)}>
                    <RefreshCw size={14} /> Cancel & Convert to Stock
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginBottom: '1rem', fontSize: '0.875rem' }}>
              <div>📦 Total Qty Ordered: <strong>{order.total_qty} pcs</strong></div>
              <div>📅 Order Date: <strong>{order.order_date}</strong></div>
              <div>🎯 Expected Delivery: <strong style={{ color: 'var(--accent)' }}>{order.expected_delivery}</strong></div>
            </div>

            {/* Line Items Split Per Karigar */}
            <h4 style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              LINE ITEMS (AUTO-SPLIT BY DESIGN COMPONENT & KARIGAR):
            </h4>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Assigned Karigar</th>
                    <th>Fabric Needed</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {order.line_items.map((line) => (
                    <tr key={line.line_item_id}>
                      <td style={{ fontWeight: '600' }}>{line.item_name}</td>
                      <td>
                        <span style={{ color: 'var(--primary)', fontWeight: '600' }}>{line.karigar_name}</span>
                      </td>
                      <td>
                        {line.fabric_type} ({(line.qty_ordered * line.fabric_qty_per_piece).toFixed(1)}m)
                      </td>
                      <td>
                        <span className={`badge ${
                          line.status.includes('Issued') ? 'badge-issued' :
                          line.status === 'Fabrication' ? 'badge-fabrication' :
                          line.status === 'QC Ready' ? 'badge-qc' :
                          line.status === 'Packed' ? 'badge-packed' :
                          line.status === 'Dispatched' ? 'badge-dispatched' : 'badge-pending'
                        }`}>
                          {line.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => setSelectedLineItemForIssue(line)}
                        >
                          <Scissors size={12} /> Issue Fabric / Kitting
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* Create Order Modal */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create New Order</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}

            <form onSubmit={handleCreateOrder}>
              <div className="form-group">
                <label className="form-label">Job Type *</label>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="radio" name="jobType" value="Customer Order" checked={jobType === 'Customer Order'} onChange={() => setJobType('Customer Order')} />
                    Customer Order
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="radio" name="jobType" value="Stock Production" checked={jobType === 'Stock Production'} onChange={() => setJobType('Stock Production')} />
                    Stock Production (No Party)
                  </label>
                </div>
              </div>

              {jobType === 'Customer Order' && (
                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Select Party *</label>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPartyModal(true)} style={{ marginBottom: '0.35rem' }}>
                      <UserPlus size={12} /> + Add New Party
                    </button>
                  </div>
                  <select className="form-select" value={partyId} onChange={(e) => setPartyId(e.target.value)} required>
                    {parties.map(p => (
                      <option key={p.party_id} value={p.party_id}>{p.name} ({p.contact_number})</option>
                    ))}
                  </select>
                </div>
              )}

              {jobType === 'Customer Order' && (
                <div className="form-group">
                  <label className="form-label">Order Source</label>
                  <select className="form-select" value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="Field Visit">Field Visit</option>
                    <option value="WhatsApp">WhatsApp</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Select Design (BOM) *</label>
                <select className="form-select" value={designId} onChange={(e) => setDesignId(e.target.value)} required>
                  {designs.map(d => (
                    <option key={d.design_id} value={d.design_id}>{d.name}</option>
                  ))}
                </select>
              </div>

              {selectedDesignObj && (
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', border: '1px solid var(--border)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <img src={selectedDesignObj.photo_url} alt={selectedDesignObj.name} style={{ width: '60px', height: '70px', objectFit: 'cover', borderRadius: '0.375rem' }} />
                  <div>
                    <strong style={{ fontSize: '0.85rem', color: 'var(--primary)' }}>Auto Line Item Split Preview:</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {selectedDesignObj.items.map(i => `${i.item_name} → Karigar: ${i.karigar_name}`).join(' | ')}
                    </div>
                  </div>
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Total Order Qty (Pcs) *</label>
                  <input type="number" className="form-input" placeholder="e.g. 100" value={totalQty} onChange={(e) => setTotalQty(e.target.value)} required />
                </div>

                <div className="form-group">
                  <label className="form-label">Expected Delivery Date *</label>
                  <input type="date" className="form-input" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Creating...' : 'Create Order & Auto-Split Line Items'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Party Inline Modal */}
      {showPartyModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Add New Party</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowPartyModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateParty}>
              <div className="form-group">
                <label className="form-label">Party Name *</label>
                <input type="text" className="form-input" value={newPartyName} onChange={(e) => setNewPartyName(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">Contact Number</label>
                <input type="text" className="form-input" value={newPartyContact} onChange={(e) => setNewPartyContact(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Address</label>
                <input type="text" className="form-input" value={newPartyAddress} onChange={(e) => setNewPartyAddress(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPartyModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Party</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Edit Order {editingOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditingOrder(null)}>✕</button>
            </div>

            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}

            <form onSubmit={handleUpdateOrder}>
              <div className="form-group">
                <label className="form-label">Design</label>
                <select className="form-select" value={editDesignId} onChange={(e) => setEditDesignId(e.target.value)}>
                  {designs.map(d => (
                    <option key={d.design_id} value={d.design_id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Total Quantity</label>
                  <input type="number" className="form-input" value={editTotalQty} onChange={(e) => setEditTotalQty(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Expected Delivery Date</label>
                  <input type="date" className="form-input" value={editExpectedDelivery} onChange={(e) => setEditExpectedDelivery(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  Save Edits & Recalculate BOM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Audit Trail Log Modal */}
      {historyOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Audit Log & Edit History — {historyOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setHistoryOrder(null)}>✕</button>
            </div>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Field Changed</th>
                    <th>Old Value</th>
                    <th>New Value</th>
                    <th>Changed By</th>
                  </tr>
                </thead>
                <tbody>
                  {historyOrder.edit_history.map((log) => (
                    <tr key={log.edit_id}>
                      <td style={{ fontSize: '0.75rem' }}>{new Date(log.timestamp).toLocaleString()}</td>
                      <td style={{ fontWeight: '600' }}>{log.field_changed}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{log.old_value}</td>
                      <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{log.new_value}</td>
                      <td>{log.changed_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button className="btn btn-secondary" onClick={() => setHistoryOrder(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Fabric Issue Modal */}
      {selectedLineItemForIssue && (
        <FabricIssueModal
          API_BASE={API_BASE}
          lineItem={selectedLineItemForIssue}
          onClose={() => setSelectedLineItemForIssue(null)}
          onSuccess={fetchOrders}
        />
      )}
    </div>
  );
}
