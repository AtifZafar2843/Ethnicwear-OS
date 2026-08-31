import React, { useState, useEffect } from 'react';
import { CheckCircle, Truck, ArrowDownLeft, ShieldCheck, AlertCircle, Shirt, PackageCheck, History, Eye, ArrowRight, Sparkles, Clock, CheckCircle2, XCircle, AlertTriangle, Inbox } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function QCAndDispatch() {
  const [activeTab, setActiveTab] = useState('active_pipeline'); // 'active_pipeline' or 'completed_history'
  const [orders, setOrders] = useState([]);
  const [dispatchLogs, setDispatchLogs] = useState([]);

  // Receive Pieces Modal
  const [receiveModalItem, setReceiveModalItem] = useState(null);
  const [receiveQty, setReceiveQty] = useState('');

  // QC Audit Modal
  const [qcModalItem, setQcModalItem] = useState(null);
  const [qcChecked, setQcChecked] = useState(10);
  const [qcResult, setQcResult] = useState('pass');
  const [qcReason, setQcReason] = useState('');

  // Dispatch Modal
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchQty, setDispatchQty] = useState('');
  const [deliveryPartner, setDeliveryPartner] = useState('Porter / Local Delivery');

  // View Tranches Detail Modal
  const [viewHistoryOrder, setViewHistoryOrder] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchOrders = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resOrders, resLines, resParties, resDesigns, resDesignItems, resKarigars, resQC, resReceives, resDispatches] = await Promise.all([
          supabase.from('orders').select('*').order('order_date', { ascending: false }),
          supabase.from('order_line_items').select('*'),
          supabase.from('parties').select('*'),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('karigars').select('*'),
          supabase.from('qc_records').select('*'),
          supabase.from('received_from_karigar').select('*'),
          supabase.from('dispatch').select('*').order('dispatch_date', { ascending: false })
        ]);

        const ordersList = resOrders.data || [];
        const linesList = resLines.data || [];
        const partiesList = resParties.data || [];
        const designsList = resDesigns.data || [];
        const designItemsList = resDesignItems.data || [];
        const karigarsList = resKarigars.data || [];
        const qcList = resQC.data || [];
        const receiveLogs = resReceives.data || [];
        const dispatchesList = resDispatches.data || [];

        setDispatchLogs(dispatchesList);

        const formatted = ordersList
          .filter(o => !o.status.startsWith('Cancelled - Terminated'))
          .map(o => {
            const party = partiesList.find(p => p.party_id === o.party_id);
            const singleDesign = designsList.find(d => d.design_id === o.design_id);

            const items = linesList
              .filter(l => l.order_id === o.order_id)
              .map(l => {
                const di = designItemsList.find(ditem => ditem.design_item_id === l.design_item_id) || {};
                const parentDesign = designsList.find(des => des.design_id === di.design_id) || {};
                const k = karigarsList.find(kar => kar.karigar_id === l.karigar_id) || {};
                
                const itemQC = qcList.filter(q => q.line_item_id === l.line_item_id);
                const itemReceives = receiveLogs.filter(r => r.line_item_id === l.line_item_id);
                
                const cumulativeReceived = itemReceives.reduce((sum, r) => sum + (r.qty_received || 0), 0) || (l.qty_received_cumulative || 0);
                const pendingReceivedFromKarigar = Math.max(0, (l.qty_ordered || 0) - cumulativeReceived);

                const passedQCRecords = itemQC.filter(q => q.result === 'pass');
                const isQCPassed = passedQCRecords.length > 0 || l.status === 'Packed' || l.status === 'Dispatched';
                const isQCFailed = itemQC.some(q => q.result === 'fail') && !isQCPassed;

                return {
                  ...l,
                  item_name: di.item_name || 'Component',
                  fabric_type: di.fabric_type || 'Fabric',
                  design_name: parentDesign.name || singleDesign?.name || 'Design',
                  karigar_name: k.name || 'Unassigned',
                  qty_received_cumulative: cumulativeReceived,
                  pending_from_karigar: pendingReceivedFromKarigar,
                  is_qc_passed: isQCPassed,
                  is_qc_failed: isQCFailed,
                  qc_status: isQCPassed ? 'QC Passed' : isQCFailed ? 'QC Failed' : cumulativeReceived > 0 ? 'QC Pending' : 'Awaiting Karigar',
                  qc_records: itemQC,
                  receive_logs: itemReceives
                };
              });

            const distinctDesigns = Array.from(new Set(items.map(it => it.design_name)));
            const designSummary = distinctDesigns.length > 0 ? distinctDesigns.join(' + ') : (singleDesign ? singleDesign.name : 'Custom Order');

            const orderDispatches = dispatchesList.filter(d => d.order_id === o.order_id);
            const cumulativeDispatched = orderDispatches.reduce((sum, d) => sum + (d.pieces_dispatched || 0), 0) || items[0]?.qty_dispatched_cumulative || 0;
            const pendingToDispatch = Math.max(0, o.total_qty - cumulativeDispatched);
            const is100PercentDispatched = cumulativeDispatched >= o.total_qty && o.total_qty > 0;

            // Compute minimum received & ready pieces across all components in the set
            const minReceivedAcrossItems = items.length > 0 ? Math.min(...items.map(i => i.qty_received_cumulative || 0)) : 0;
            const readyToDispatchPcs = Math.max(0, minReceivedAcrossItems - cumulativeDispatched);

            return {
              ...o,
              party_name: o.job_type === 'Stock Production' ? 'General Stock Inventory Pool' : (party ? party.name : 'Stock Pool'),
              design_name: designSummary,
              cumulative_dispatched: cumulativeDispatched,
              pending_dispatch_qty: pendingToDispatch,
              is_fully_dispatched: is100PercentDispatched,
              ready_to_dispatch_pcs: readyToDispatchPcs,
              order_dispatches: orderDispatches,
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

  // 1. RECEIVE PIECES FROM KARIGAR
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

        // 3. Write Audit history
        await supabase.from('order_edit_history').insert([{
          order_id: receiveModalItem.order_id,
          field_changed: `Received ${receiveModalItem.item_name} from Karigar`,
          old_value: `${receiveModalItem.qty_received_cumulative || 0} pcs`,
          new_value: `Received +${qty} pcs (Total ${newCumulative}/${receiveModalItem.qty_ordered} pcs). Status: QC Pending`,
          changed_by: 'QC Coordinator'
        }]);
      }

      setSuccessMsg(`✅ Received +${receiveQty} pcs of ${receiveModalItem.item_name} from ${receiveModalItem.karigar_name}!`);
      setTimeout(() => setSuccessMsg(''), 4000);
      setReceiveModalItem(null);
      setReceiveQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record receipt');
    } finally {
      setLoading(false);
    }
  };

  // 2. RECORD SPOT OR BATCH QC AUDIT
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
          reason: qcReason || (qcResult === 'pass' ? 'Quality and stitching standard approved' : 'Alterations required'),
          checked_by: 'QC Coordinator'
        }]);

        // 2. Update line item status
        const newStatus = qcResult === 'pass' ? 'Packed' : 'QC Failed';
        await supabase.from('order_line_items').update({
          status: newStatus,
          current_stage: newStatus
        }).eq('line_item_id', qcModalItem.line_item_id);

        // 3. Write audit log
        await supabase.from('order_edit_history').insert([{
          order_id: qcModalItem.order_id,
          field_changed: `QC Audit: ${qcModalItem.item_name}`,
          old_value: 'QC Ready',
          new_value: `Result: ${qcResult.toUpperCase()} (${qcChecked} pcs checked). ${qcReason || ''}`,
          changed_by: 'QC Coordinator'
        }]);
      }

      setSuccessMsg(
        qcResult === 'pass'
          ? `✅ QC Passed for ${qcModalItem.item_name}! Ready for packing and dispatch.`
          : `⚠️ QC marked as Failed for ${qcModalItem.item_name}. Sent back for alteration.`
      );
      setTimeout(() => setSuccessMsg(''), 4000);
      setQcModalItem(null);
      setQcReason('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record QC');
    } finally {
      setLoading(false);
    }
  };

  // 3. RECORD PARTIAL OR FINAL DISPATCH
  const handleRecordDispatch = async (e) => {
    e.preventDefault();
    if (!dispatchQty || parseInt(dispatchQty) <= 0) return setError('Valid dispatch quantity required');
    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const qty = parseInt(dispatchQty);
        const newCumulativeDispatched = (dispatchModalOrder.cumulative_dispatched || 0) + qty;
        const isCompleted = newCumulativeDispatched >= dispatchModalOrder.total_qty;

        // 1. Record dispatch log
        await supabase.from('dispatch').insert([{
          order_id: dispatchModalOrder.order_id,
          pieces_dispatched: qty,
          delivery_partner: deliveryPartner
        }]);

        // 2. Update order master status
        const newOrderStatus = isCompleted ? 'Dispatched' : 'Partially Dispatched';
        await supabase.from('orders').update({ status: newOrderStatus }).eq('order_id', dispatchModalOrder.order_id);

        // 3. Update line items cumulative dispatched
        for (const item of dispatchModalOrder.items || []) {
          await supabase.from('order_line_items').update({
            qty_dispatched_cumulative: newCumulativeDispatched,
            status: newOrderStatus,
            current_stage: newOrderStatus
          }).eq('line_item_id', item.line_item_id);
        }

        // 4. If Stock Production or Diverted to Stock, auto-increment finished_goods_stock
        if ((dispatchModalOrder.job_type === 'Stock Production' || dispatchModalOrder.status?.includes('Diverted')) && dispatchModalOrder.design_id) {
          const { data: currentFG } = await supabase.from('finished_goods_stock').select('*').eq('design_id', dispatchModalOrder.design_id).maybeSingle();
          const newStock = (currentFG ? currentFG.quantity : 0) + qty;
          await supabase.from('finished_goods_stock').upsert({
            design_id: dispatchModalOrder.design_id,
            quantity: newStock,
            last_updated: new Date().toISOString()
          });
        }

        // 5. Audit history
        await supabase.from('order_edit_history').insert([{
          order_id: dispatchModalOrder.order_id,
          field_changed: isCompleted ? 'Final Order Dispatched' : 'Partial Dispatch Recorded',
          old_value: `${dispatchModalOrder.cumulative_dispatched} pcs dispatched`,
          new_value: `Dispatched +${qty} pcs via ${deliveryPartner} (Total ${newCumulativeDispatched}/${dispatchModalOrder.total_qty} pcs). ${isCompleted ? 'Order 100% Completed & Archived!' : `${dispatchModalOrder.total_qty - newCumulativeDispatched} pcs remaining.`}`,
          changed_by: 'Coordinator'
        }]);
      }

      setSuccessMsg(
        (dispatchModalOrder.cumulative_dispatched + parseInt(dispatchQty)) >= dispatchModalOrder.total_qty
          ? `🎉 Order ${dispatchModalOrder.order_id} 100% Dispatched & Moved to Completed History!`
          : `🚚 Dispatched +${dispatchQty} pcs for Order ${dispatchModalOrder.order_id}. (${dispatchModalOrder.total_qty - ((dispatchModalOrder.cumulative_dispatched || 0) + parseInt(dispatchQty))} pcs remaining).`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
      setDispatchModalOrder(null);
      setDispatchQty('');
      fetchOrders();
    } catch (err) {
      setError(err.message || 'Failed to record dispatch');
    } finally {
      setLoading(false);
    }
  };

  const activeOrders = orders.filter(o => !o.is_fully_dispatched);
  const completedOrders = orders.filter(o => o.is_fully_dispatched);

  return (
    <div>
      {/* Top Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ background: 'var(--primary-subtle)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
              <ShieldCheck color="var(--primary)" size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>Quality Control (QC) & Multi-Tranche Dispatch</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                Receive finished pieces from karigars, conduct QA spot audits, and dispatch finished batches with live remaining counts.
              </span>
            </div>
          </div>
        </div>

        {/* Subtabs: Active Pipeline vs Completed History */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
          <button
            className={`btn btn-sm ${activeTab === 'active_pipeline' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('active_pipeline')}
          >
            <ShieldCheck size={14} /> Active QC & Dispatch Pipeline ({activeOrders.length})
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'completed_history' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('completed_history')}
          >
            <History size={14} /> Delivered & Completed Order History ({completedOrders.length})
          </button>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.875rem 1rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600', border: '1px solid #a7f3d0' }}>
          <CheckCircle2 size={18} /> {successMsg}
        </div>
      )}

      {/* ================= TAB 1: ACTIVE QC & DISPATCH PIPELINE ================= */}
      {activeTab === 'active_pipeline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {activeOrders.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
              <PackageCheck size={48} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>No Orders in QC Pipeline</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                All active batches have been 100% delivered to retailers or are still in fabric kitting.
              </p>
            </div>
          ) : (
            activeOrders.map((order) => {
              const hasReadyPieces = order.ready_to_dispatch_pcs > 0;
              const dispatchPercent = Math.min(100, Math.round((order.cumulative_dispatched / order.total_qty) * 100));

              return (
                <div key={order.order_id} className="card" style={{ marginBottom: 0 }}>
                  {/* Order Card Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.875rem', marginBottom: '0.875rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '1.15rem', fontWeight: '900', color: 'var(--text-main)' }}>{order.order_id}</h3>
                        <span className="badge badge-issued">{order.job_type}</span>
                        <span className={`badge ${order.cumulative_dispatched > 0 ? 'badge-fabrication' : 'badge-pending'}`}>
                          {order.cumulative_dispatched > 0 ? `Partially Dispatched (${order.cumulative_dispatched}/${order.total_qty})` : order.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Destination: <strong style={{ color: 'var(--text-main)' }}>{order.party_name}</strong> | Design: <strong style={{ color: 'var(--primary)' }}>{order.design_name}</strong> | Target: <strong>{order.total_qty} pcs</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => {
                          setDispatchModalOrder(order);
                          setDispatchQty(order.ready_to_dispatch_pcs > 0 ? order.ready_to_dispatch_pcs : order.pending_dispatch_qty);
                          setDeliveryPartner(order.job_type === 'Stock Production' ? 'General Stock Pool' : 'Porter / Local Tempo');
                        }}
                      >
                        <Truck size={14} /> Dispatch Finished Sets ({order.ready_to_dispatch_pcs > 0 ? `${order.ready_to_dispatch_pcs} ready` : 'Record Delivery'})
                      </button>
                    </div>
                  </div>

                  {/* 4-Stage Lifecycle Progress Bar */}
                  <div style={{ background: '#f8fafc', padding: '0.875rem 1rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', marginBottom: '1rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', fontSize: '0.8rem' }}>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.725rem', textTransform: 'uppercase', fontWeight: '700' }}>1. ORDER TARGET</span>
                        <strong style={{ fontSize: '1.05rem', color: 'var(--text-main)' }}>{order.total_qty} pcs</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.725rem', textTransform: 'uppercase', fontWeight: '700' }}>2. RECEIVED FROM ARTISANS</span>
                        <strong style={{ fontSize: '1.05rem', color: 'var(--primary)' }}>
                          {Math.min(...(order.items?.map(i => i.qty_received_cumulative) || [0]))} / {order.total_qty} pcs
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.725rem', textTransform: 'uppercase', fontWeight: '700' }}>3. DISPATCHED TO BUYER</span>
                        <strong style={{ fontSize: '1.05rem', color: '#10b981' }}>{order.cumulative_dispatched} pcs</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.725rem', textTransform: 'uppercase', fontWeight: '700' }}>4. PENDING DISPATCH</span>
                        <strong style={{ fontSize: '1.05rem', color: order.pending_dispatch_qty > 0 ? '#b45309' : '#10b981' }}>
                          {order.pending_dispatch_qty} pcs remaining
                        </strong>
                      </div>
                    </div>

                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', marginTop: '0.75rem' }}>
                      <div style={{ width: `${dispatchPercent}%`, height: '100%', background: '#10b981', transition: 'width 0.3s ease' }} />
                    </div>
                  </div>

                  {/* Components Breakdown Table */}
                  <div>
                    <h4 style={{ fontSize: '0.775rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                      Component Receipts & QC Audit Status
                    </h4>

                    <div className="table-container">
                      <table>
                        <thead>
                          <tr>
                            <th>Component</th>
                            <th>Artisan</th>
                            <th>Ordered Target</th>
                            <th>Received at Store</th>
                            <th>Pending from Artisan</th>
                            <th>QC Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {order.items?.map((item) => (
                            <tr key={item.line_item_id}>
                              <td>
                                <span className="badge badge-issued" style={{ marginRight: '0.35rem', fontSize: '0.7rem' }}>
                                  {item.design_name}
                                </span>
                                <strong>{item.item_name}</strong>
                              </td>
                              <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</td>
                              <td><strong>{item.qty_ordered} pcs</strong></td>
                              <td>
                                <strong style={{ color: item.qty_received_cumulative > 0 ? '#10b981' : 'var(--text-muted)' }}>
                                  {item.qty_received_cumulative} pcs
                                </strong>
                              </td>
                              <td>
                                {item.pending_from_karigar > 0 ? (
                                  <span style={{ color: '#b45309', fontWeight: '700' }}>
                                    {item.pending_from_karigar} pcs pending
                                  </span>
                                ) : (
                                  <span style={{ color: '#10b981', fontWeight: '700' }}>✓ 100% Received</span>
                                )}
                              </td>
                              <td>
                                <span className={`badge ${item.is_qc_passed ? 'badge-packed' : item.is_qc_failed ? 'badge-failed' : item.qty_received_cumulative > 0 ? 'badge-pending' : 'badge-closed'}`}>
                                  {item.qc_status}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setReceiveModalItem(item);
                                      setReceiveQty(item.pending_from_karigar > 0 ? item.pending_from_karigar : '');
                                    }}
                                  >
                                    <Inbox size={13} /> Receive Pieces
                                  </button>
                                  <button
                                    className={`btn btn-sm ${item.is_qc_passed ? 'btn-secondary' : 'btn-primary'}`}
                                    onClick={() => {
                                      setQcModalItem(item);
                                      setQcChecked(item.qty_received_cumulative > 0 ? Math.min(10, item.qty_received_cumulative) : 5);
                                    }}
                                  >
                                    <ShieldCheck size={13} /> {item.is_qc_passed ? 'Re-Audit QC' : 'Audit QC'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= TAB 2: DELIVERED & COMPLETED ORDER HISTORY ================= */}
      {activeTab === 'completed_history' && (
        <div className="card">
          <div className="card-title">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History color="var(--primary)" size={22} />
              <span>Completed & Dispatched Order Archive</span>
            </div>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
            Historical record of all fully fulfilled batches. These orders have completed 100% manufacturing, passed quality inspection, and been delivered to parties.
          </p>

          {completedOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
              No completed orders in history yet. As orders reach 100% dispatch, they will archive here.
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Buyer / Destination</th>
                    <th>Design(s)</th>
                    <th>Total Dispatched</th>
                    <th>Order Date</th>
                    <th>Status</th>
                    <th>Delivery Tranches</th>
                  </tr>
                </thead>
                <tbody>
                  {completedOrders.map((ord) => (
                    <tr key={ord.order_id}>
                      <td style={{ fontWeight: '800', color: 'var(--primary)' }}>{ord.order_id}</td>
                      <td><strong>{ord.party_name}</strong></td>
                      <td>{ord.design_name}</td>
                      <td>
                        <strong style={{ color: '#10b981', fontSize: '1rem' }}>{ord.cumulative_dispatched} pcs (100%)</strong>
                      </td>
                      <td>{ord.order_date}</td>
                      <td><span className="badge badge-packed">✓ 100% Delivered</span></td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setViewHistoryOrder(ord)}
                        >
                          <Eye size={13} /> View {ord.order_dispatches?.length || 0} Dispatch Log(s)
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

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
                <label className="form-label">Component: {receiveModalItem.item_name} ({receiveModalItem.design_name})</label>
                <div style={{ background: 'var(--bg-subtle)', padding: '0.75rem', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', marginBottom: '0.875rem' }}>
                  Target: <strong>{receiveModalItem.qty_ordered} pcs</strong> | Already Received: <strong style={{ color: '#10b981' }}>{receiveModalItem.qty_received_cumulative || 0} pcs</strong> | Remaining Pending: <strong style={{ color: '#b45309' }}>{receiveModalItem.pending_from_karigar} pcs</strong>
                </div>
                <label className="form-label">Quantity Handed Over Now (Pieces) *</label>
                <input
                  type="number"
                  min="1"
                  max={receiveModalItem.pending_from_karigar > 0 ? receiveModalItem.pending_from_karigar : 1000}
                  className="form-input"
                  placeholder="e.g. 50"
                  value={receiveQty}
                  onChange={(e) => setReceiveQty(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setReceiveModalItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Confirm Receipt'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Spot QC Audit Modal */}
      {qcModalItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Conduct QC Audit: {qcModalItem.item_name}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setQcModalItem(null)}>✕</button>
            </div>
            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleRecordQC}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Pieces Inspected *</label>
                  <input type="number" min="1" className="form-input" value={qcChecked} onChange={(e) => setQcChecked(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Audit Decision *</label>
                  <select className="form-select" value={qcResult} onChange={(e) => setQcResult(e.target.value)}>
                    <option value="pass">PASS (Approved for Dispatch)</option>
                    <option value="fail">FAIL (Alteration / Stitching Rework)</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Inspection Notes (Optional)</label>
                <input type="text" className="form-input" placeholder="e.g. Tension clean, measurements verified against spec" value={qcReason} onChange={(e) => setQcReason(e.target.value)} />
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
              <div style={{ background: 'var(--bg-subtle)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.85rem' }}>
                <div>Total Order: <strong>{dispatchModalOrder.total_qty} pcs</strong></div>
                <div>Already Dispatched: <strong style={{ color: '#10b981' }}>{dispatchModalOrder.cumulative_dispatched} pcs</strong></div>
                <div>Remaining Pending: <strong style={{ color: '#b45309' }}>{dispatchModalOrder.pending_dispatch_qty} pcs</strong></div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Pieces to Dispatch Now *</label>
                  <input
                    type="number"
                    min="1"
                    max={dispatchModalOrder.pending_dispatch_qty}
                    className="form-input"
                    value={dispatchQty}
                    onChange={(e) => setDispatchQty(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Delivery Partner / Mode *</label>
                  <input type="text" className="form-input" value={deliveryPartner} onChange={(e) => setDeliveryPartner(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDispatchModalOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  {loading ? 'Recording...' : `Complete Dispatch (+${dispatchQty || 0} pcs)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Dispatches History Modal */}
      {viewHistoryOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Delivery & Dispatch History: {viewHistoryOrder.order_id}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setViewHistoryOrder(null)}>✕</button>
            </div>

            <div style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
              <div>Buyer: <strong>{viewHistoryOrder.party_name}</strong></div>
              <div>Design: <strong>{viewHistoryOrder.design_name}</strong></div>
              <div>Total Order: <strong>{viewHistoryOrder.total_qty} pcs</strong></div>
            </div>

            <h4 style={{ fontSize: '0.8rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              Dispatch Tranches
            </h4>

            {(!viewHistoryOrder.order_dispatches || viewHistoryOrder.order_dispatches.length === 0) ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No individual dispatch tranches found.</p>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Tranche #</th>
                      <th>Pieces Dispatched</th>
                      <th>Delivery Partner</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewHistoryOrder.order_dispatches.map((tranche, idx) => (
                      <tr key={tranche.dispatch_id || idx}>
                        <td style={{ fontWeight: '700' }}>Tranche #{idx + 1}</td>
                        <td><strong style={{ color: '#10b981' }}>+{tranche.pieces_dispatched} pcs</strong></td>
                        <td>{tranche.delivery_partner}</td>
                        <td>{new Date(tranche.dispatch_date).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button className="btn btn-secondary" onClick={() => setViewHistoryOrder(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
