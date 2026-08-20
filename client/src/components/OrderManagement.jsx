import React, { useState, useEffect } from 'react';
import { ShoppingBag, Plus, Edit2, AlertCircle, Scissors, History, RefreshCw, UserPlus, CheckCircle } from 'lucide-react';
import FabricIssueModal from './FabricIssueModal';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function OrderManagement({ designs = [], parties = [], karigars = [], onOrdersUpdate }) {
  const [orders, setOrders] = useState([]);

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [jobType, setJobType] = useState('Customer Order');
  const [partyId, setPartyId] = useState('');
  const [source, setSource] = useState('Field Visit');
  const [designId, setDesignId] = useState('');
  const [totalQty, setTotalQty] = useState(100);
  const [expectedDelivery, setExpectedDelivery] = useState('');

  // Add Party Inline Modal
  const [showPartyModal, setShowPartyModal] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyContact, setNewPartyContact] = useState('');
  const [newPartyAddress, setNewPartyAddress] = useState('');

  // Fabric Issue Modal
  const [selectedLineItemForIssue, setSelectedLineItemForIssue] = useState(null);

  // History Log Modal
  const [historyOrder, setHistoryOrder] = useState(null);
  const [historyLogs, setHistoryLogs] = useState([]);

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

        const formatted = ordersList.map(o => {
          const party = partiesList.find(p => p.party_id === o.party_id);
          const design = designsList.find(d => d.design_id === o.design_id);
          const items = linesList
            .filter(l => l.order_id === o.order_id)
            .map(l => {
              const di = designItemsList.find(ditem => ditem.design_item_id === l.design_item_id) || {};
              const k = karigarsList.find(kar => kar.karigar_id === l.karigar_id) || {};
              return {
                ...l,
                item_name: di.item_name || 'Garment Component',
                fabric_type: di.fabric_type || 'Fabric',
                fabric_qty_per_piece: di.fabric_qty_per_piece || 1,
                karigar_name: k.name || 'Unassigned'
              };
            });

          return {
            ...o,
            party_name: party ? party.name : 'Stock Pool',
            design_name: design ? design.name : 'Unknown Design',
            items
          };
        });

        setOrders(formatted);
        if (onOrdersUpdate) onOrdersUpdate(formatted);
      }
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
      if (isSupabaseConfigured) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('fn_create_order', {
          p_job_type: jobType,
          p_party_id: jobType === 'Customer Order' ? parseInt(partyId) : null,
          p_source: jobType === 'Customer Order' ? source : null,
          p_design_id: parseInt(designId),
          p_total_qty: parseInt(totalQty),
          p_expected_delivery: expectedDelivery
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual order split fallback:', rpcErr);

          const year = new Date().getFullYear();
          const orderId = `ORD-${year}-${Date.now().toString().slice(-3)}`;

          // 1. Create order
          const { error: oErr } = await supabase.from('orders').insert([{
            order_id: orderId,
            job_type: jobType,
            party_id: jobType === 'Customer Order' ? parseInt(partyId) : null,
            source: jobType === 'Customer Order' ? source : null,
            design_id: parseInt(designId),
            total_qty: parseInt(totalQty),
            expected_delivery: expectedDelivery,
            status: 'Order Received'
          }]);
          if (oErr) throw oErr;

          // 2. Fetch design items to split line items
          const { data: dItems } = await supabase.from('design_items').select('*').eq('design_id', parseInt(designId));
          if (dItems && dItems.length > 0) {
            const lineItemsToInsert = dItems.map(di => ({
              order_id: orderId,
              design_item_id: di.design_item_id,
              karigar_id: di.assigned_karigar_id || (karigars[0]?.karigar_id || 1),
              qty_ordered: parseInt(totalQty),
              status: 'Order Received',
              current_stage: 'Order Received'
            }));
            await supabase.from('order_line_items').insert(lineItemsToInsert);
          }
        }
      }

      setShowCreateModal(false);
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to create order');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateParty = async (e) => {
    e.preventDefault();
    if (!newPartyName.trim()) return;

    try {
      if (isSupabaseConfigured) {
        const { data, error: pErr } = await supabase
          .from('parties')
          .insert([{
            name: newPartyName.trim(),
            contact_number: newPartyContact.trim() || null,
            address: newPartyAddress.trim() || null
          }])
          .select()
          .single();

        if (!pErr && data) {
          setPartyId(data.party_id);
          setShowPartyModal(false);
          setNewPartyName('');
          setNewPartyContact('');
          setNewPartyAddress('');
        }
      }
    } catch (err) {
      alert(`Error adding party: ${err.message}`);
    }
  };

  const viewHistory = async (order) => {
    setHistoryOrder(order);
    try {
      if (isSupabaseConfigured) {
        const { data } = await supabase
          .from('order_edit_history')
          .select('*')
          .eq('order_id', order.order_id)
          .order('timestamp', { ascending: false });
        setHistoryLogs(data || []);
      }
    } catch (err) {
      console.warn('Error fetching history:', err);
    }
  };

  return (
    <div>
      {/* Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShoppingBag color="var(--primary)" size={24} />
            <span>Order Management & Multi-Karigar Kitting</span>
          </div>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create New Order
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Orders automatically split into line items per karigar based on the Design Master (BOM). Issue fabric, calculate expected piece yields, and enforce kitting checklist gates.
        </p>
      </div>

      {/* Orders List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {orders.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <ShoppingBag size={48} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Orders Created Yet</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
              Create customer orders or stock production runs to trigger fabric kitting and karigar assignments.
            </p>
            <button className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} /> Create First Order
            </button>
          </div>
        ) : (
          orders.map((order) => (
            <div key={order.order_id} className="card" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.875rem', marginBottom: '0.875rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)' }}>{order.order_id}</h3>
                    <span className="badge badge-issued">{order.job_type}</span>
                    <span className="badge badge-fabrication">{order.status}</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Party: <strong style={{ color: 'var(--text-main)' }}>{order.party_name}</strong> | Design: <strong>{order.design_name}</strong> | Total: <strong>{order.total_qty} pcs</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => viewHistory(order)}>
                    <History size={14} /> Audit Trail
                  </button>
                </div>
              </div>

              {/* Line Items Split Per Karigar */}
              <div>
                <h4 style={{ fontSize: '0.775rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                  Line Items Split Per Karigar & Fabric Kitting Gate
                </h4>

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Garment Component</th>
                        <th>Assigned Karigar</th>
                        <th>Target Qty</th>
                        <th>Fabric Type</th>
                        <th>Current Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items?.map((item) => (
                        <tr key={item.line_item_id}>
                          <td style={{ fontWeight: '700' }}>{item.item_name}</td>
                          <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</td>
                          <td>{item.qty_ordered} pcs</td>
                          <td>{item.fabric_type} ({item.fabric_qty_per_piece}m/pc)</td>
                          <td><span className="badge badge-issued">{item.status}</span></td>
                          <td>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => setSelectedLineItemForIssue(item)}
                            >
                              <Scissors size={14} /> Issue Fabric / Kitting
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Fabric Issue Modal */}
      {selectedLineItemForIssue && (
        <FabricIssueModal
          lineItem={selectedLineItemForIssue}
          onClose={() => setSelectedLineItemForIssue(null)}
          onSuccess={() => fetchOrders()}
        />
      )}

      {/* Create Order Modal */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create New Order & Auto-Split Line Items</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
                {error}
              </div>
            )}

            <form onSubmit={handleCreateOrder}>
              <div className="form-group">
                <label className="form-label">Order / Job Type *</label>
                <select className="form-select" value={jobType} onChange={(e) => setJobType(e.target.value)}>
                  <option value="Customer Order">Customer Order (Retailer / Boutique)</option>
                  <option value="Stock Production">Stock Production (General Inventory)</option>
                </select>
              </div>

              {jobType === 'Customer Order' && (
                <div className="form-row">
                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className="form-label">Select Party / Retailer *</label>
                      <button type="button" style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '0.775rem', fontWeight: '700' }} onClick={() => setShowPartyModal(true)}>
                        + New Party
                      </button>
                    </div>
                    <select className="form-select" value={partyId} onChange={(e) => setPartyId(e.target.value)} required>
                      <option value="">-- Choose Party --</option>
                      {parties.map(p => <option key={p.party_id} value={p.party_id}>{p.name}</option>)}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Order Source</label>
                    <select className="form-select" value={source} onChange={(e) => setSource(e.target.value)}>
                      <option value="Field Visit">Field Visit</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Phone Call">Phone Call</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Select Design Master (BOM) *</label>
                <select className="form-select" value={designId} onChange={(e) => setDesignId(e.target.value)} required>
                  <option value="">-- Choose Design --</option>
                  {designs.map(d => <option key={d.design_id} value={d.design_id}>{d.name} ({d.items?.length || 0} Components)</option>)}
                </select>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Total Order Quantity (Pieces) *</label>
                  <input type="number" min="1" className="form-input" value={totalQty} onChange={(e) => setTotalQty(e.target.value)} required />
                </div>

                <div className="form-group">
                  <label className="form-label">Target Delivery Date *</label>
                  <input type="date" className="form-input" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Creating...' : 'Create Order & Split Items'}</button>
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
                <label className="form-label">Party / Boutique Name *</label>
                <input type="text" className="form-input" placeholder="e.g. Jaipur Ethnic Boutique" value={newPartyName} onChange={(e) => setNewPartyName(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">Contact / Phone Number</label>
                <input type="text" className="form-input" placeholder="e.g. +91 98290 12345" value={newPartyContact} onChange={(e) => setNewPartyContact(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Address / City</label>
                <input type="text" className="form-input" placeholder="e.g. Bapu Bazar, Jaipur" value={newPartyAddress} onChange={(e) => setNewPartyAddress(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPartyModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Party</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Audit History Log Modal */}
      {historyOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Order Audit History: {historyOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setHistoryOrder(null)}>✕</button>
            </div>
            {historyLogs.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No edits recorded for this order.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {historyLogs.map(log => (
                  <div key={log.edit_id} style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                      <span>By: {log.changed_by}</span>
                      <span>{new Date(log.timestamp).toLocaleString()}</span>
                    </div>
                    <div style={{ marginTop: '0.25rem', fontWeight: '700' }}>{log.field_changed}</div>
                    <div style={{ color: 'var(--text-muted)' }}>New Value: {log.new_value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
