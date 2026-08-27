import React, { useState, useEffect } from 'react';
import { ShoppingBag, Plus, Edit2, AlertCircle, Scissors, History, RefreshCw, UserPlus, CheckCircle, AlertTriangle, XCircle, CheckCircle2, Ban, ArrowRight, Package, Trash2, Layers, Calendar, Clock, ChevronRight, Eye } from 'lucide-react';
import FabricIssueModal from './FabricIssueModal';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function OrderManagement({ designs = [], parties = [], karigars = [], onOrdersUpdate }) {
  const [orders, setOrders] = useState([]);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null); // Active Order Modal for Details

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [jobType, setJobType] = useState('Customer Order');
  const [partyId, setPartyId] = useState('');
  const [source, setSource] = useState('Field Visit');
  const [orderDesigns, setOrderDesigns] = useState([{ design_id: '', qty: 100 }]); // Multi-design support!
  const [expectedDelivery, setExpectedDelivery] = useState('');

  // Edit Order Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editOrderObj, setEditOrderObj] = useState(null);
  const [editPartyId, setEditPartyId] = useState('');
  const [editSource, setEditSource] = useState('Field Visit');
  const [editTotalQty, setEditTotalQty] = useState(100);
  const [editExpectedDelivery, setEditExpectedDelivery] = useState('');

  // Cancel Order Modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelOrderObj, setCancelOrderObj] = useState(null);
  const [cancelMode, setCancelMode] = useState('divert_to_stock'); // 'terminate' or 'divert_to_stock'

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
  const [actionSuccess, setActionSuccess] = useState('');

  const fetchOrders = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resOrders, resLines, resParties, resDesigns, resDesignItems, resKarigars, resIssues] = await Promise.all([
          supabase.from('orders').select('*').order('order_date', { ascending: false }),
          supabase.from('order_line_items').select('*'),
          supabase.from('parties').select('*'),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('karigars').select('*'),
          supabase.from('fabric_issue').select('*')
        ]);

        const ordersList = resOrders.data || [];
        const linesList = resLines.data || [];
        const partiesList = resParties.data || [];
        const designsList = resDesigns.data || [];
        const designItemsList = resDesignItems.data || [];
        const karigarsList = resKarigars.data || [];
        const issuesList = resIssues.data || [];

        const formatted = ordersList.map(o => {
          const party = partiesList.find(p => p.party_id === o.party_id);
          const singleDesign = designsList.find(d => d.design_id === o.design_id);
          
          const items = linesList
            .filter(l => l.order_id === o.order_id)
            .map(l => {
              const di = designItemsList.find(ditem => ditem.design_item_id === l.design_item_id) || {};
              const parentDesign = designsList.find(des => des.design_id === di.design_id) || {};
              const k = karigarsList.find(kar => kar.karigar_id === l.karigar_id) || {};
              const itemIssues = issuesList.filter(iss => iss.line_item_id === l.line_item_id);
              
              const perPiece = di.fabric_qty_per_piece || 1;
              const totalRequired = (l.qty_ordered || 0) * perPiece;
              const alreadyIssued = itemIssues.reduce((sum, iss) => sum + parseFloat(iss.quantity_issued || 0), 0);
              const pendingMeters = Math.max(0, totalRequired - alreadyIssued);
              const isPartiallyIssued = alreadyIssued > 0 && pendingMeters > 0 && l.status !== 'Fabric Fully Issued';

              return {
                ...l,
                item_name: di.item_name || 'Garment Component',
                fabric_type: di.fabric_type || 'Fabric',
                fabric_qty_per_piece: perPiece,
                design_id: di.design_id,
                design_name: parentDesign.name || singleDesign?.name || 'Design',
                karigar_name: k.name || 'Unassigned',
                total_fabric_required: totalRequired,
                total_fabric_issued: alreadyIssued,
                pending_fabric_meters: pendingMeters,
                is_partially_issued: isPartiallyIssued,
                issues_history: itemIssues
              };
            });

          // Compute distinct designs summary & total fabric metrics
          const distinctDesigns = Array.from(new Set(items.map(it => it.design_name)));
          const designSummary = distinctDesigns.length > 0 ? distinctDesigns.join(' + ') : (singleDesign ? singleDesign.name : 'Custom Order');
          
          const totalOrderRequiredMeters = items.reduce((sum, it) => sum + (it.total_fabric_required || 0), 0);
          const totalOrderIssuedMeters = items.reduce((sum, it) => sum + (it.total_fabric_issued || 0), 0);
          const totalOrderPendingMeters = items.reduce((sum, it) => sum + (it.pending_fabric_meters || 0), 0);
          const hasPendingFabric = items.some(it => it.is_partially_issued);

          return {
            ...o,
            party_name: party ? party.name : 'Stock Pool',
            design_name: designSummary,
            total_required_meters: totalOrderRequiredMeters,
            total_issued_meters: totalOrderIssuedMeters,
            total_pending_meters: totalOrderPendingMeters,
            has_pending_fabric: hasPendingFabric,
            items
          };
        });

        setOrders(formatted);
        if (onOrdersUpdate) onOrdersUpdate(formatted);

        // Update selected order details if currently open
        if (selectedOrderDetails) {
          const refreshed = formatted.find(ord => ord.order_id === selectedOrderDetails.order_id);
          if (refreshed) setSelectedOrderDetails(refreshed);
        }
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
    setOrderDesigns([{ design_id: designs[0]?.design_id || '', qty: 100 }]);
    
    const future = new Date();
    future.setDate(future.getDate() + 14);
    setExpectedDelivery(future.toISOString().split('T')[0]);

    setError('');
    setShowCreateModal(true);
  };

  const handleAddDesignRow = () => {
    setOrderDesigns(prev => [...prev, { design_id: designs[0]?.design_id || '', qty: 100 }]);
  };

  const handleRemoveDesignRow = (index) => {
    if (orderDesigns.length === 1) return;
    setOrderDesigns(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleDesignRowChange = (index, field, value) => {
    setOrderDesigns(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const openEditModal = (order) => {
    setEditOrderObj(order);
    setEditPartyId(order.party_id || '');
    setEditSource(order.source || 'Field Visit');
    setEditTotalQty(order.total_qty || 100);
    setEditExpectedDelivery(order.expected_delivery || '');
    setError('');
    setShowEditModal(true);
  };

  const openCancelModal = (order) => {
    setCancelOrderObj(order);
    setCancelMode('divert_to_stock');
    setError('');
    setShowCancelModal(true);
  };

  // SEQUENTIAL ORDER ID GENERATOR (e.g. ORD-2026-001, ORD-2026-002)
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!expectedDelivery) {
      return setError('Target delivery date is required');
    }
    if (jobType === 'Customer Order' && !partyId) {
      return setError('Party selection is required for Customer Orders');
    }

    // Validate multi-design list
    if (!orderDesigns || orderDesigns.length === 0) {
      return setError('Please add at least one design to the order');
    }

    for (let i = 0; i < orderDesigns.length; i++) {
      const d = orderDesigns[i];
      if (!d.design_id) return setError(`Please select a design for Design #${i + 1}`);
      if (!d.qty || parseInt(d.qty) <= 0) return setError(`Valid quantity required for Design #${i + 1}`);
    }

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const totalPcs = orderDesigns.reduce((sum, d) => sum + parseInt(d.qty || 0), 0);
        const year = new Date().getFullYear();

        // Query highest sequence for the current year
        const { data: existingOrders } = await supabase
          .from('orders')
          .select('order_id')
          .ilike('order_id', `ORD-${year}-%`)
          .order('order_id', { ascending: false })
          .limit(1);

        let nextSeq = 1;
        if (existingOrders && existingOrders.length > 0) {
          const lastId = existingOrders[0].order_id;
          const parts = lastId.split('-');
          if (parts.length === 3) {
            const parsedNum = parseInt(parts[2], 10);
            if (!isNaN(parsedNum)) nextSeq = parsedNum + 1;
          }
        }
        const seqStr = String(nextSeq).padStart(3, '0');
        const orderId = `ORD-${year}-${seqStr}`;

        // 1. Insert master order record
        const { error: oErr } = await supabase.from('orders').insert([{
          order_id: orderId,
          job_type: jobType,
          party_id: jobType === 'Stock Production' ? null : parseInt(partyId),
          source: jobType === 'Stock Production' ? null : source,
          design_id: parseInt(orderDesigns[0].design_id) || null,
          total_qty: totalPcs,
          expected_delivery: expectedDelivery,
          status: 'Order Received'
        }]);
        if (oErr) throw oErr;

        // 2. Loop through each design in order and split line items per component
        const lineItemsToInsert = [];
        for (const desRow of orderDesigns) {
          const { data: dItems, error: diErr } = await supabase
            .from('design_items')
            .select('*')
            .eq('design_id', parseInt(desRow.design_id));

          if (dItems && dItems.length > 0) {
            for (const item of dItems) {
              lineItemsToInsert.push({
                order_id: orderId,
                design_item_id: item.design_item_id,
                karigar_id: item.assigned_karigar_id || (karigars[0]?.karigar_id || 1),
                qty_ordered: parseInt(desRow.qty),
                status: 'Order Received',
                current_stage: 'Order Received'
              });
            }
          }
        }

        if (lineItemsToInsert.length > 0) {
          const { error: liErr } = await supabase.from('order_line_items').insert(lineItemsToInsert);
          if (liErr) throw liErr;
        }

        // 3. Write audit log
        await supabase.from('order_edit_history').insert([{
          order_id: orderId,
          field_changed: 'Order Created (Sequential)',
          old_value: 'None',
          new_value: `Created ${jobType} #${orderId} with ${orderDesigns.length} Design(s) (${totalPcs} total pcs)`,
          changed_by: 'Admin'
        }]);
      }

      setShowCreateModal(false);
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to create order');
    } finally {
      setLoading(false);
    }
  };

  const handleEditOrderSubmit = async (e) => {
    e.preventDefault();
    if (!editTotalQty || !editExpectedDelivery) return setError('Quantity and delivery date are required');

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const { error: rpcErr } = await supabase.rpc('fn_edit_order', {
          p_order_id: editOrderObj.order_id,
          p_party_id: editOrderObj.job_type === 'Stock Production' ? null : (editPartyId ? parseInt(editPartyId) : null),
          p_source: editSource,
          p_total_qty: parseInt(editTotalQty),
          p_expected_delivery: editExpectedDelivery
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual fallback:', rpcErr);

          await supabase.from('orders').update({
            party_id: editOrderObj.job_type === 'Stock Production' ? null : (editPartyId ? parseInt(editPartyId) : null),
            source: editSource,
            total_qty: parseInt(editTotalQty),
            expected_delivery: editExpectedDelivery
          }).eq('order_id', editOrderObj.order_id);

          await supabase.from('order_line_items').update({
            qty_ordered: parseInt(editTotalQty)
          }).eq('order_id', editOrderObj.order_id);

          await supabase.from('order_edit_history').insert([{
            order_id: editOrderObj.order_id,
            field_changed: 'Order Details Edited',
            old_value: `${editOrderObj.total_qty} pcs`,
            new_value: `${editTotalQty} pcs, Delivery: ${editExpectedDelivery}`,
            changed_by: 'Admin'
          }]);
        }
      }

      setActionSuccess(`✅ Order ${editOrderObj.order_id} updated successfully!`);
      setTimeout(() => setActionSuccess(''), 4000);
      setShowEditModal(false);
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to update order');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrderSubmit = async (e) => {
    e.preventDefault();
    if (!cancelOrderObj) return;

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const { error: rpcErr } = await supabase.rpc('fn_cancel_order', {
          p_order_id: cancelOrderObj.order_id,
          p_cancel_mode: cancelMode
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual fallback:', rpcErr);

          if (cancelMode === 'terminate') {
            await supabase.from('orders').update({ status: 'Cancelled - Terminated' }).eq('order_id', cancelOrderObj.order_id);
            await supabase.from('order_line_items').update({ status: 'Cancelled', current_stage: 'Cancelled' }).eq('order_id', cancelOrderObj.order_id);
            await supabase.from('order_edit_history').insert([{
              order_id: cancelOrderObj.order_id,
              field_changed: 'Order Cancelled',
              old_value: cancelOrderObj.status,
              new_value: 'Terminated - Manufacturing Halted',
              changed_by: 'Admin'
            }]);
          } else {
            await supabase.from('orders').update({
              job_type: 'Stock Production',
              party_id: null,
              status: 'Diverted to Stock Pool'
            }).eq('order_id', cancelOrderObj.order_id);
            await supabase.from('order_edit_history').insert([{
              order_id: cancelOrderObj.order_id,
              field_changed: 'Order Cancelled by Party',
              old_value: `Customer Order (${cancelOrderObj.party_name})`,
              new_value: 'Diverted to General Stock Production Pool',
              changed_by: 'Admin'
            }]);
          }
        }
      }

      setActionSuccess(
        cancelMode === 'terminate'
          ? `🛑 Order ${cancelOrderObj.order_id} cancelled and manufacturing terminated.`
          : `👗 Order ${cancelOrderObj.order_id} diverted to General Finished Goods Stock pool!`
      );
      setTimeout(() => setActionSuccess(''), 4000);
      setShowCancelModal(false);
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to process order cancellation');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseFabricIssue = async (lineItem) => {
    if (!window.confirm(`Are you sure you want to CLOSE fabric issue for ${lineItem.item_name} and WAIVE the remaining ${lineItem.pending_fabric_meters} meters?\n\nTarget quantity will be adjusted to ~${Math.floor(lineItem.total_fabric_issued / lineItem.fabric_qty_per_piece)} pcs.`)) {
      return;
    }

    try {
      if (isSupabaseConfigured) {
        const { error: rpcErr } = await supabase.rpc('fn_close_fabric_issue', {
          p_line_item_id: lineItem.line_item_id
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual fallback:', rpcErr);

          const expectedPcs = Math.floor(lineItem.total_fabric_issued / lineItem.fabric_qty_per_piece);
          await supabase.from('order_line_items').update({
            status: 'Fabric Fully Issued',
            current_stage: 'Fabric Fully Issued',
            qty_ordered: expectedPcs
          }).eq('line_item_id', lineItem.line_item_id);

          await supabase.from('fabric_issue').update({ is_partial: false }).eq('line_item_id', lineItem.line_item_id);

          await supabase.from('order_edit_history').insert([{
            order_id: lineItem.order_id,
            field_changed: 'Fabric Issue Closed',
            old_value: `${lineItem.total_fabric_required}m required`,
            new_value: `${lineItem.total_fabric_issued}m issued (waived remaining ${lineItem.pending_fabric_meters}m). Target: ${expectedPcs} pcs`,
            changed_by: 'Coordinator'
          }]);
        }
      }

      setActionSuccess(`✅ Fabric issue closed for ${lineItem.item_name}. Remaining ${lineItem.pending_fabric_meters}m waived.`);
      setTimeout(() => setActionSuccess(''), 4000);
      fetchOrders();
    } catch (err) {
      alert(`Error closing fabric issue: ${err.message}`);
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

  const pendingFabricLineItems = orders.flatMap(o => o.items || []).filter(i => i.is_partially_issued && !['Cancelled', 'Closed', 'Dispatched'].includes(i.status));
  const currentTotalOrderPieces = orderDesigns.reduce((sum, d) => sum + (parseInt(d.qty) || 0), 0);

  return (
    <div>
      {/* Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShoppingBag color="var(--primary)" size={24} />
            <span>Orders & Production Batches</span>
          </div>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create New Order (Multi-Design)
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Sequential Order IDs (`ORD-YYYY-XXX`). Click any order card to view its component breakdown, issue fabric in tranches, and manage production workflow.
        </p>
      </div>

      {actionSuccess && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600' }}>
          <CheckCircle2 size={18} /> {actionSuccess}
        </div>
      )}

      {/* Pending Fabric Issue Banner (if any) */}
      {pendingFabricLineItems.length > 0 && (
        <div className="card" style={{ background: '#fffbeb', border: '1px solid #fde68a', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#92400e', fontWeight: '700', marginBottom: '0.5rem' }}>
            <AlertTriangle size={18} color="#d97706" />
            <span>ATTENTION: {pendingFabricLineItems.length} Component(s) Have Pending Fabric Remaining</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.85rem' }}>
            {pendingFabricLineItems.map(item => (
              <span key={item.line_item_id} style={{ background: 'white', padding: '0.35rem 0.65rem', borderRadius: '0.375rem', border: '1px solid #fde68a', color: '#78350f' }}>
                <strong>{item.order_id} ({item.design_name} - {item.item_name})</strong>: {item.total_fabric_issued}m issued / <strong style={{ color: '#b45309' }}>{item.pending_fabric_meters}m Pending</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ================= MODERN CLEAN ORDER CARDS GRID ================= */}
      {orders.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
          <ShoppingBag size={48} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: '700' }}>No Orders Created Yet</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
            Create your first single or multi-design customer order or stock production run.
          </p>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create First Order
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {orders.map((order) => {
            const isCancelled = order.status.startsWith('Cancelled');
            const isDiverted = order.status.includes('Diverted to Stock');
            const isFullyDispatched = order.status === 'Dispatched' || order.status === 'Closed';
            const fabricPercent = order.total_required_meters > 0 ? Math.min(100, Math.round((order.total_issued_meters / order.total_required_meters) * 100)) : 0;

            return (
              <div
                key={order.order_id}
                className="card"
                style={{
                  marginBottom: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  border: isCancelled ? '1px solid #fca5a5' : isDiverted ? '1px solid #93c5fd' : order.has_pending_fabric ? '1px solid #fde68a' : '1px solid var(--border)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  cursor: 'pointer'
                }}
                onClick={() => setSelectedOrderDetails(order)}
              >
                <div>
                  {/* Card Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '900', color: 'var(--text-main)' }}>{order.order_id}</h3>
                        <span className="badge badge-issued" style={{ fontSize: '0.7rem' }}>{order.job_type}</span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem', fontWeight: '600' }}>
                        {order.party_name}
                      </div>
                    </div>

                    <span className={`badge ${isCancelled ? 'badge-pending' : isDiverted ? 'badge-fabrication' : isFullyDispatched ? 'badge-packed' : order.has_pending_fabric ? 'badge-pending' : 'badge-issued'}`} style={{ fontSize: '0.725rem' }}>
                      {order.status}
                    </span>
                  </div>

                  {/* Design & Quantity Summary */}
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '0.75rem', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>
                      Garment Designs ({order.items?.length || 0} Components)
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--primary)', marginTop: '0.2rem' }}>
                      {order.design_name}
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--text-main)', marginTop: '0.35rem' }}>
                      {order.total_qty} <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Pieces Ordered</span>
                    </div>
                  </div>

                  {/* Fabric Issue Progress Bar */}
                  <div style={{ marginBottom: '0.875rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.775rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                      <span>Fabric Issued: <strong>{order.total_issued_meters}m / {order.total_required_meters}m</strong></span>
                      <span style={{ fontWeight: '700', color: order.has_pending_fabric ? '#b45309' : '#10b981' }}>
                        {fabricPercent}%
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${fabricPercent}%`, height: '100%', background: order.has_pending_fabric ? '#d97706' : '#10b981', transition: 'width 0.3s ease' }} />
                    </div>
                  </div>

                  {/* Due Date Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                    <Calendar size={14} color="var(--primary)" />
                    <span>Target Delivery: <strong style={{ color: 'var(--text-main)' }}>{order.expected_delivery}</strong></span>
                  </div>
                </div>

                {/* Bottom View Button */}
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', justifyContent: 'center', fontWeight: '700', border: '1px solid var(--border)' }}
                  onClick={(e) => { e.stopPropagation(); setSelectedOrderDetails(order); }}
                >
                  <Eye size={14} /> View Order & Issue Fabric ({order.items?.length || 0} Components)
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= ORDER DETAILS MODAL / DRAWER ================= */}
      {selectedOrderDetails && (
        <div className="modal-overlay" onClick={() => setSelectedOrderDetails(null)}>
          <div className="modal-card" style={{ maxWidth: '850px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <h3 className="modal-title" style={{ fontSize: '1.3rem' }}>{selectedOrderDetails.order_id}</h3>
                  <span className="badge badge-issued">{selectedOrderDetails.job_type}</span>
                  <span className="badge badge-packed">{selectedOrderDetails.status}</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Party: <strong style={{ color: 'var(--text-main)' }}>{selectedOrderDetails.party_name}</strong> | Target Delivery: <strong>{selectedOrderDetails.expected_delivery}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {!selectedOrderDetails.status.startsWith('Cancelled') && (
                  <>
                    <button className="btn btn-secondary btn-sm" onClick={() => openEditModal(selectedOrderDetails)}>
                      <Edit2 size={14} /> Edit
                    </button>
                    <button className="btn btn-secondary btn-sm" style={{ color: '#b91c1c' }} onClick={() => openCancelModal(selectedOrderDetails)}>
                      <Ban size={14} /> Cancel
                    </button>
                  </>
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => viewHistory(selectedOrderDetails)}>
                  <History size={14} /> Audit Trail
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => setSelectedOrderDetails(null)}>✕</button>
              </div>
            </div>

            {/* Components & Fabric Breakdown Table */}
            <div style={{ marginTop: '0.5rem' }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                Garment Components, Karigar Assignment & Fabric Kitting
              </h4>

              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Design & Component</th>
                      <th>Assigned Karigar</th>
                      <th>Target Qty</th>
                      <th>Fabric Breakdown</th>
                      <th>Fabric Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrderDetails.items?.map((item) => {
                      const hasNoIssue = item.total_fabric_issued === 0;
                      const isPartial = item.is_partially_issued;
                      const isFullyIssued = item.total_fabric_issued > 0 && !isPartial;

                      return (
                        <tr key={item.line_item_id}>
                          <td>
                            <span className="badge badge-issued" style={{ marginRight: '0.4rem', fontSize: '0.7rem' }}>
                              {item.design_name}
                            </span>
                            <strong style={{ color: 'var(--text-main)' }}>{item.item_name}</strong>
                          </td>
                          <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</td>
                          <td><strong>{item.qty_ordered} pcs</strong></td>
                          <td style={{ fontSize: '0.825rem' }}>
                            <div>{item.fabric_type} ({item.fabric_qty_per_piece}m/pc)</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.15rem' }}>
                              Req: <strong>{item.total_fabric_required}m</strong> | Issued: <strong style={{ color: '#16a34a' }}>{item.total_fabric_issued}m</strong>
                              {item.pending_fabric_meters > 0 && isPartial && (
                                <span style={{ color: '#b45309', fontWeight: '700' }}> | Pending: {item.pending_fabric_meters}m</span>
                              )}
                            </div>
                          </td>
                          <td>
                            {hasNoIssue && <span className="badge badge-pending">Fabric Not Issued</span>}
                            {isPartial && (
                              <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>
                                ⚠️ Partial ({item.total_fabric_issued}m / {item.pending_fabric_meters}m Pend)
                              </span>
                            )}
                            {isFullyIssued && <span className="badge badge-packed">✓ Issued ({item.total_fabric_issued}m)</span>}
                            {item.status === 'Cancelled' && <span className="badge badge-pending">Cancelled</span>}
                          </td>
                          <td>
                            {!selectedOrderDetails.status.startsWith('Cancelled') && (
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <button
                                  className={`btn btn-sm ${isPartial ? 'btn-warning' : 'btn-primary'}`}
                                  onClick={() => setSelectedLineItemForIssue(item)}
                                >
                                  <Scissors size={14} /> {isPartial ? `Issue Tranche (${item.pending_fabric_meters}m)` : hasNoIssue ? 'Issue Fabric / Kitting' : 'View / Issue More'}
                                </button>

                                {isPartial && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ color: '#b91c1c' }}
                                    title="Close fabric issue and waive remaining meters"
                                    onClick={() => handleCloseFabricIssue(item)}
                                  >
                                    <XCircle size={14} /> Waive ({item.pending_fabric_meters}m)
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button className="btn btn-secondary" onClick={() => setSelectedOrderDetails(null)}>Close View</button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MULTI-DESIGN CREATE ORDER MODAL ================= */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '680px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Create New Order (Sequential Order ID)</h3>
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

              {/* Dynamic Multi-Design Rows */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.625rem', border: '1px solid var(--border)', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <label className="form-label" style={{ marginBottom: 0, fontWeight: '800', color: 'var(--text-main)' }}>
                    👗 Garment Designs & Quantities in this Order:
                  </label>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddDesignRow}>
                    <Plus size={14} /> Add Another Design
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {orderDesigns.map((desRow, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', background: 'white', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', minWidth: '24px' }}>
                        #{idx + 1}
                      </span>
                      
                      <div style={{ flex: 2 }}>
                        <select
                          className="form-select"
                          style={{ marginBottom: 0 }}
                          value={desRow.design_id}
                          onChange={(e) => handleDesignRowChange(idx, 'design_id', e.target.value)}
                          required
                        >
                          <option value="">-- Select Design --</option>
                          {designs.map(d => (
                            <option key={d.design_id} value={d.design_id}>
                              {d.name} ({d.items?.length || 0} Components)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <input
                          type="number"
                          min="1"
                          className="form-input"
                          style={{ marginBottom: 0 }}
                          placeholder="Qty (pcs)"
                          value={desRow.qty}
                          onChange={(e) => handleDesignRowChange(idx, 'qty', e.target.value)}
                          required
                        />
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>pcs</span>
                      </div>

                      {orderDesigns.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ padding: '0.35rem 0.5rem' }}
                          title="Remove design row"
                          onClick={() => handleRemoveDesignRow(idx)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Total Summary Footer */}
                <div style={{ marginTop: '0.875rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total Order Quantity:</span>
                  <strong style={{ fontSize: '1.1rem', color: 'var(--primary)' }}>
                    {currentTotalOrderPieces} Pieces ({orderDesigns.length} Design{orderDesigns.length > 1 ? 's' : ''})
                  </strong>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Target Delivery Date *</label>
                <input type="date" className="form-input" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} required />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Creating...' : `Create Order (${currentTotalOrderPieces} pcs)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Order Modal */}
      {showEditModal && editOrderObj && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Edit Order Details: {editOrderObj.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowEditModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleEditOrderSubmit}>
              {editOrderObj.job_type === 'Customer Order' && (
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Party / Retailer *</label>
                    <select className="form-select" value={editPartyId} onChange={(e) => setEditPartyId(e.target.value)} required>
                      {parties.map(p => <option key={p.party_id} value={p.party_id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Order Source</label>
                    <select className="form-select" value={editSource} onChange={(e) => setEditSource(e.target.value)}>
                      <option value="Field Visit">Field Visit</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Phone Call">Phone Call</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Total Quantity (Pieces) *</label>
                  <input type="number" min="1" className="form-input" value={editTotalQty} onChange={(e) => setEditTotalQty(e.target.value)} required />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Updating total pcs will adjust component line item targets.</span>
                </div>

                <div className="form-group">
                  <label className="form-label">Target Delivery Date *</label>
                  <input type="date" className="form-input" value={editExpectedDelivery} onChange={(e) => setEditExpectedDelivery(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Save Order Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Order Modal */}
      {showCancelModal && cancelOrderObj && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title" style={{ color: '#b91c1c' }}>Cancel Order: {cancelOrderObj.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCancelModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}

            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
              The party has requested to cancel order <strong>{cancelOrderObj.order_id}</strong> ({cancelOrderObj.design_name} - {cancelOrderObj.total_qty} pcs). Please select how you want to handle the manufacturing:
            </p>

            <form onSubmit={handleCancelOrderSubmit}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', marginBottom: '1.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.875rem', border: `1px solid ${cancelMode === 'divert_to_stock' ? 'var(--primary)' : 'var(--border)'}`, borderRadius: '0.5rem', background: cancelMode === 'divert_to_stock' ? '#eff6ff' : 'white', cursor: 'pointer' }}>
                  <input type="radio" name="cancelMode" checked={cancelMode === 'divert_to_stock'} onChange={() => setCancelMode('divert_to_stock')} style={{ marginTop: '0.2rem' }} />
                  <div>
                    <strong style={{ color: 'var(--primary)' }}>👗 Complete Manufacturing & Divert to Stock Pool (Recommended)</strong>
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      Karigars continue fabricating. Once finished and packed, all completed pieces will be credited to your <strong>Design-wise Finished Goods Stock</strong> so you can sell or allocate them to another party!
                    </div>
                  </div>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.875rem', border: `1px solid ${cancelMode === 'terminate' ? '#fca5a5' : 'var(--border)'}`, borderRadius: '0.5rem', background: cancelMode === 'terminate' ? '#fff1f2' : 'white', cursor: 'pointer' }}>
                  <input type="radio" name="cancelMode" checked={cancelMode === 'terminate'} onChange={() => setCancelMode('terminate')} style={{ marginTop: '0.2rem' }} />
                  <div>
                    <strong style={{ color: '#b91c1c' }}>🛑 Terminate Order & Stop Manufacturing Immediately</strong>
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      Halt all karigar work immediately and mark line items as cancelled.
                    </div>
                  </div>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCancelModal(false)}>Back</button>
                <button type="submit" className="btn btn-danger" disabled={loading}>
                  {loading ? 'Processing...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fabric Issue Modal */}
      {selectedLineItemForIssue && (
        <FabricIssueModal
          lineItem={selectedLineItemForIssue}
          onClose={() => setSelectedLineItemForIssue(null)}
          onSuccess={() => fetchOrders()}
        />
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
                    <div style={{ color: 'var(--text-muted)' }}>Details: {log.new_value}</div>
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
