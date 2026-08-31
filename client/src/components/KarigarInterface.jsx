import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, Scissors, PackageCheck, AlertCircle, Camera, Sparkles, UploadCloud, ChevronRight, ChevronDown, Clock, Layers, Send, Inbox, CheckCircle, HelpCircle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function KarigarInterface({ karigarId, karigarName }) {
  const [lineItems, setLineItems] = useState([]);
  const [groupedOrders, setGroupedOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null); // Active expanded order card
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Handover / Partial Delivery Modal
  const [handoverItem, setHandoverItem] = useState(null);
  const [handoverQty, setHandoverQty] = useState('');
  const [leftoverAction, setLeftoverAction] = useState('fully_used');
  const [leftoverQty, setLeftoverQty] = useState('');
  const [isFinalHandover, setIsFinalHandover] = useState(false);

  // Dyeing Sample Modal State
  const [dyeingLineItem, setDyeingLineItem] = useState(null);
  const [dyeingPhotoUrl, setDyeingPhotoUrl] = useState('');
  const [dyeingPreview, setDyeingPreview] = useState('');
  const [dyeingReason, setDyeingReason] = useState('');
  const [dyeingSuccess, setDyeingSuccess] = useState('');
  const fileInputRef = useRef(null);

  const fetchKarigarItems = async () => {
    try {
      if (isSupabaseConfigured && karigarId) {
        const [resLines, resDesigns, resDesignItems, resIssues, resOrders, resReceives] = await Promise.all([
          supabase.from('order_line_items').select('*').eq('karigar_id', karigarId).order('line_item_id', { ascending: false }),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('fabric_issue').select('*'),
          supabase.from('orders').select('*'),
          supabase.from('received_from_karigar').select('*')
        ]);

        const lines = resLines.data || [];
        const designs = resDesigns.data || [];
        const designItems = resDesignItems.data || [];
        const issues = resIssues.data || [];
        const ordersList = resOrders.data || [];
        const receiveLogs = resReceives.data || [];

        const formatted = lines
          .filter(l => !['Cancelled', 'Closed', 'Dispatched'].includes(l.status))
          .map(l => {
            const di = designItems.find(d => d.design_item_id === l.design_item_id) || {};
            const d = designs.find(des => des.design_id === di.design_id) || {};
            const ord = ordersList.find(o => o.order_id === l.order_id) || {};
            
            // Cumulative sum of all fabric issue tranches
            const itemIssues = issues.filter(i => i.line_item_id === l.line_item_id);
            const totalIssuedMeters = itemIssues.reduce((sum, iss) => sum + parseFloat(iss.quantity_issued || 0), 0);
            const perPiece = di.fabric_qty_per_piece || 1;
            const cumulativeExpectedPieces = totalIssuedMeters > 0 ? Math.floor(totalIssuedMeters / perPiece) : l.qty_ordered;

            // Cumulative pieces already handed over to store
            const itemReceives = receiveLogs.filter(r => r.line_item_id === l.line_item_id);
            const piecesAlreadySent = itemReceives.reduce((sum, r) => sum + (r.qty_received || 0), 0) || (l.qty_received_cumulative || 0);
            const remainingPiecesToMake = Math.max(0, cumulativeExpectedPieces - piecesAlreadySent);

            return {
              ...l,
              order_job_type: ord.job_type,
              expected_delivery: ord.expected_delivery,
              item_name: di.item_name || 'Component',
              fabric_type: di.fabric_type || 'Fabric',
              design_name: d.name || 'Design',
              design_photo: d.photo_url,
              expected_pieces: cumulativeExpectedPieces,
              quantity_issued: totalIssuedMeters,
              tranches_count: itemIssues.length,
              pieces_sent: piecesAlreadySent,
              pieces_remaining: remainingPiecesToMake,
              issue_date: itemIssues[itemIssues.length - 1]?.issue_date || l.fabric_issued_date
            };
          });

        setLineItems(formatted);

        // Group line items by Order ID
        const groups = {};
        formatted.forEach(item => {
          if (!groups[item.order_id]) {
            groups[item.order_id] = {
              order_id: item.order_id,
              job_type: item.order_job_type,
              expected_delivery: item.expected_delivery,
              design_name: item.design_name,
              design_photo: item.design_photo,
              components: []
            };
          }
          groups[item.order_id].components.push(item);
        });

        const orderGroupsArray = Object.values(groups);
        setGroupedOrders(orderGroupsArray);

        if (orderGroupsArray.length > 0 && !selectedOrderId) {
          setSelectedOrderId(orderGroupsArray[0].order_id);
        }
      }
    } catch (err) {
      console.error('Error fetching karigar line items:', err);
    }
  };

  useEffect(() => {
    if (karigarId) fetchKarigarItems();
  }, [karigarId]);

  const handleUpdateStatus = async (lineItemId, nextStep) => {
    try {
      if (isSupabaseConfigured) {
        await supabase
          .from('order_line_items')
          .update({
            status: nextStep,
            current_stage: nextStep
          })
          .eq('line_item_id', lineItemId);
      }
      setSuccessBanner(`✅ Status updated to "${nextStep}"!`);
      setTimeout(() => setSuccessBanner(''), 3000);
      fetchKarigarItems();
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  const openHandoverModal = (item) => {
    setHandoverItem(item);
    setHandoverQty(item.pieces_remaining > 0 ? item.pieces_remaining : '');
    setIsFinalHandover(item.pieces_remaining <= 0);
    setLeftoverAction('fully_used');
    setLeftoverQty('');
    setError('');
  };

  // Submit Partial or Full Handover of Finished Pieces to Store
  const handleHandoverSubmit = async (e) => {
    e.preventDefault();
    if (!handoverItem) return;
    const qtyNum = parseInt(handoverQty);
    if (!qtyNum || qtyNum <= 0) return setError('Please enter a valid quantity of pieces sent');

    if ((leftoverAction === 'returned' || leftoverAction === 'kept') && (!leftoverQty || parseFloat(leftoverQty) <= 0)) {
      return setError('Please enter valid leftover fabric meters');
    }

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        // 1. Record in received_from_karigar
        await supabase.from('received_from_karigar').insert([{
          line_item_id: handoverItem.line_item_id,
          qty_received: qtyNum
        }]);

        // 2. Update line item cumulative received
        const newCumulative = (handoverItem.pieces_sent || 0) + qtyNum;
        const isComplete = newCumulative >= handoverItem.expected_pieces;
        const newStatus = isComplete ? 'Packing Done' : 'Fabrication';

        await supabase.from('order_line_items').update({
          qty_received_cumulative: newCumulative,
          status: newStatus,
          current_stage: newStatus
        }).eq('line_item_id', handoverItem.line_item_id);

        // 3. Reconcile leftover fabric if declared
        if (leftoverAction !== 'fully_used' || isComplete) {
          await supabase.from('fabric_reconciliation').insert([{
            line_item_id: handoverItem.line_item_id,
            leftover_action: leftoverAction,
            leftover_qty: leftoverQty ? parseFloat(leftoverQty) : 0
          }]);

          if (leftoverAction === 'returned' && parseFloat(leftoverQty) > 0) {
            const { data: sItem } = await supabase.from('stock_items').select('*').ilike('name', handoverItem.fabric_type).maybeSingle();
            if (sItem) {
              const newBal = (parseFloat(sItem.current_balance) || 0) + parseFloat(leftoverQty);
              await supabase.from('stock_items').update({ current_balance: newBal }).eq('stock_item_id', sItem.stock_item_id);
            }
          }
        }

        // 4. Audit Log
        await supabase.from('order_edit_history').insert([{
          order_id: handoverItem.order_id,
          field_changed: `Artisan Handover: ${handoverItem.item_name}`,
          old_value: `${handoverItem.pieces_sent} pcs sent`,
          new_value: `Sent +${qtyNum} pcs to Store (Total ${newCumulative}/${handoverItem.expected_pieces} pcs). ${isComplete ? 'All pieces handed over!' : `${handoverItem.expected_pieces - newCumulative} pcs pending.`}`,
          changed_by: `Artisan (${karigarName})`
        }]);
      }

      setSuccessBanner(`✅ Sent +${qtyNum} pieces to store! Remaining pending: ${Math.max(0, handoverItem.expected_pieces - ((handoverItem.pieces_sent || 0) + qtyNum))} pcs.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      setHandoverItem(null);
      fetchKarigarItems();
    } catch (err) {
      setError(err.message || 'Failed to submit handover');
    } finally {
      setLoading(false);
    }
  };

  const handleDyeingPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setDyeingPreview(reader.result);
      setDyeingPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);

    if (isSupabaseConfigured) {
      try {
        const fileExt = file.name.split('.').pop();
        const fileName = `dyeing_${Date.now()}.${fileExt}`;
        const filePath = `dyeing/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('ethnicwear-assets')
          .upload(filePath, file);

        if (!uploadError) {
          const { data } = supabase.storage.from('ethnicwear-assets').getPublicUrl(filePath);
          if (data?.publicUrl) setDyeingPhotoUrl(data.publicUrl);
        }
      } catch (e) {
        console.warn('Storage upload note:', e);
      }
    }
  };

  const handleSubmitDyeingSample = async (e) => {
    e.preventDefault();
    if (!dyeingLineItem) return;

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        await supabase.from('dyeing_approvals').insert([{
          line_item_id: dyeingLineItem.line_item_id,
          photo_url: dyeingPhotoUrl || dyeingPreview,
          reason: dyeingReason || 'First dyeing piece ready for shade approval',
          status: 'pending'
        }]);
      }

      setDyeingSuccess('Photo sent to Owner for approval!');
      setTimeout(() => {
        setDyeingLineItem(null);
        setDyeingSuccess('');
        setDyeingPhotoUrl('');
        setDyeingPreview('');
        setDyeingReason('');
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to submit dyeing approval');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="karigar-mobile-container" style={{ maxWidth: '640px', margin: '0 auto' }}>
      {/* Mobile Top Header */}
      <div className="karigar-card" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #312e81 100%)', color: 'white', padding: '1.25rem', borderRadius: 'var(--radius-xl)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#c7d2fe' }}>
              Artisan Production Workspace
            </span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: '800' }}>{karigarName}</h2>
            <span style={{ fontSize: '0.8rem', color: '#a7f3d0' }}>
              {groupedOrders.length} Assigned Order Batch{groupedOrders.length !== 1 ? 'es' : ''} ({lineItems.length} Components)
            </span>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.15)', padding: '0.6rem', borderRadius: 'var(--radius-lg)' }}>
            <Scissors color="white" size={24} />
          </div>
        </div>
      </div>

      {successBanner && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.875rem 1rem', borderRadius: 'var(--radius-lg)', marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600', border: '1px solid #a7f3d0' }}>
          <CheckCircle2 size={18} /> {successBanner}
        </div>
      )}

      {/* ================= ORDER-CENTRIC EXPANDABLE CARDS ================= */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
        {groupedOrders.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
            <Scissors size={42} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>No Active Orders Assigned</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              When fabric is issued to you for an order, the order card will appear here automatically.
            </p>
          </div>
        ) : (
          groupedOrders.map((ordGroup) => {
            const isExpanded = selectedOrderId === ordGroup.order_id;
            const totalTargetPcs = ordGroup.components.reduce((sum, c) => sum + (c.expected_pieces || 0), 0);
            const totalSentPcs = ordGroup.components.reduce((sum, c) => sum + (c.pieces_sent || 0), 0);
            const allDelivered = totalSentPcs >= totalTargetPcs && totalTargetPcs > 0;

            return (
              <div
                key={ordGroup.order_id}
                className="card"
                style={{
                  marginBottom: 0,
                  border: isExpanded ? '2px solid var(--primary)' : '1px solid var(--border)',
                  boxShadow: isExpanded ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                  transition: 'all 0.2s ease',
                  padding: '1.25rem'
                }}
              >
                {/* Clickable Order Card Header */}
                <div
                  style={{ display: 'flex', gap: '0.875rem', cursor: 'pointer', alignItems: 'center' }}
                  onClick={() => setSelectedOrderId(isExpanded ? null : ordGroup.order_id)}
                >
                  {ordGroup.design_photo ? (
                    <img
                      src={ordGroup.design_photo}
                      alt={ordGroup.design_name}
                      style={{ width: '60px', height: '72px', objectFit: 'cover', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', flexShrink: 0 }}
                    />
                  ) : (
                    <div style={{ width: '60px', height: '72px', background: 'var(--primary-subtle)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Scissors color="var(--primary)" size={22} />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-issued" style={{ fontSize: '0.725rem' }}>{ordGroup.order_id}</span>
                      <span className="badge badge-fabrication" style={{ fontSize: '0.725rem' }}>{ordGroup.job_type}</span>
                    </div>

                    <h3 style={{ fontSize: '1.1rem', fontWeight: '800', marginTop: '0.25rem', color: 'var(--text-main)' }}>
                      {ordGroup.design_name}
                    </h3>
                    
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      Sent to Store: <strong style={{ color: '#10b981' }}>{totalSentPcs} pcs</strong> / Total Target: <strong>{totalTargetPcs} pcs</strong>
                    </div>

                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {ordGroup.components.length} Component(s) assigned to you
                    </div>
                  </div>

                  <div style={{ padding: '0.35rem', color: 'var(--text-muted)' }}>
                    {isExpanded ? <ChevronDown size={22} color="var(--primary)" /> : <ChevronRight size={22} />}
                  </div>
                </div>

                {/* Expanded Components Drill-Down */}
                {isExpanded && (
                  <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border)', animation: 'fadeIn 0.2s ease-in' }}>
                    <h4 style={{ fontSize: '0.8rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.875rem' }}>
                      Assigned Components & Actions ({ordGroup.components.length})
                    </h4>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {ordGroup.components.map((item) => {
                        const isStep1Done = ['Fabric Received', 'Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(item.status);
                        const isStep2Done = ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(item.status);
                        const isStep3Done = item.pieces_sent >= item.expected_pieces && item.expected_pieces > 0;

                        return (
                          <div key={item.line_item_id} style={{ background: 'var(--bg-subtle)', padding: '1rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                              <div>
                                <h4 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)' }}>
                                  {item.item_name} ({item.expected_pieces} pcs Target)
                                </h4>
                                <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                                  Fabric: <strong>{item.fabric_type}</strong> ({item.quantity_issued}m issued in {item.tranches_count} tranche{item.tranches_count > 1 ? 's' : ''})
                                </div>
                              </div>
                              <span className={`badge ${isStep3Done ? 'badge-packed' : isStep2Done ? 'badge-fabrication' : isStep1Done ? 'badge-issued' : 'badge-pending'}`}>
                                {isStep3Done ? '✓ 100% Handed Over' : item.status}
                              </span>
                            </div>

                            {/* Handover summary metrics */}
                            <div style={{ background: 'white', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.875rem' }}>
                              <span>Sent to Store: <strong style={{ color: '#10b981' }}>{item.pieces_sent} pcs</strong></span>
                              <span>Pending to Make: <strong style={{ color: item.pieces_remaining > 0 ? '#b45309' : '#10b981' }}>{item.pieces_remaining} pcs</strong></span>
                            </div>

                            {/* 3-Step Action Buttons */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              {!isStep1Done && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ width: '100%', justifyContent: 'center' }}
                                  onClick={() => handleUpdateStatus(item.line_item_id, 'Fabric Received')}
                                >
                                  <CheckCircle2 size={16} /> Step 1: Mark Fabric Received ({item.quantity_issued}m)
                                </button>
                              )}

                              {isStep1Done && !isStep2Done && (
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <button
                                    className="btn btn-primary btn-sm"
                                    style={{ flex: 2, justifyContent: 'center' }}
                                    onClick={() => handleUpdateStatus(item.line_item_id, 'Fabrication')}
                                  >
                                    <Scissors size={16} /> Step 2: Start Fabrication
                                  </button>
                                  <button
                                    className="btn btn-warning btn-sm"
                                    style={{ flex: 1, justifyContent: 'center' }}
                                    onClick={() => setDyeingLineItem(item)}
                                  >
                                    <Camera size={14} /> Send Sample
                                  </button>
                                </div>
                              )}

                              {isStep2Done && (
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                  <button
                                    className="btn btn-success btn-sm"
                                    style={{ flex: 2, minWidth: '160px', justifyContent: 'center' }}
                                    onClick={() => openHandoverModal(item)}
                                  >
                                    <Send size={15} /> Hand Over Pieces to Store ({item.pieces_remaining > 0 ? `${item.pieces_remaining} pcs ready` : 'New Handover'})
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ flex: 1, justifyContent: 'center' }}
                                    onClick={() => setDyeingLineItem(item)}
                                  >
                                    <Camera size={14} /> Send Photo
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Handover Pieces & Leftover Modal */}
      {handoverItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Hand Over Finished Pieces to Store</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setHandoverItem(null)}>✕</button>
            </div>

            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.85rem' }}>{error}</div>}

            <div style={{ background: 'var(--bg-subtle)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.85rem' }}>
              <div>Component: <strong>{handoverItem.item_name}</strong> ({handoverItem.design_name})</div>
              <div>Order Target: <strong>{handoverItem.expected_pieces} pcs</strong></div>
              <div>Already Sent: <strong style={{ color: '#10b981' }}>{handoverItem.pieces_sent} pcs</strong></div>
              <div>Remaining Pending: <strong style={{ color: '#b45309' }}>{handoverItem.pieces_remaining} pcs</strong></div>
            </div>

            <form onSubmit={handleHandoverSubmit}>
              <div className="form-group">
                <label className="form-label">How many pieces are you handing over now? *</label>
                <input
                  type="number"
                  min="1"
                  max={handoverItem.pieces_remaining > 0 ? handoverItem.pieces_remaining : 1000}
                  className="form-input"
                  placeholder="e.g. 50"
                  value={handoverQty}
                  onChange={(e) => setHandoverQty(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'block' }}>
                  If you made 100 pcs out of 150, enter 100. The remaining 50 pcs will stay pending on your screen.
                </span>
              </div>

              <div className="form-group">
                <label className="form-label">Leftover Fabric Status</label>
                <select className="form-select" value={leftoverAction} onChange={(e) => setLeftoverAction(e.target.value)}>
                  <option value="fully_used">Fabric Fully Used (Zero Leftover)</option>
                  <option value="returned">Returning Leftover Fabric to Store</option>
                  <option value="kept">Retaining Fabric for Next Tranche/Job</option>
                </select>
              </div>

              {leftoverAction !== 'fully_used' && (
                <div className="form-group">
                  <label className="form-label">Leftover Fabric Meters</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="form-input"
                    placeholder="e.g. 3.5"
                    value={leftoverQty}
                    onChange={(e) => setLeftoverQty(e.target.value)}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setHandoverItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  {loading ? 'Submitting...' : `Confirm Handover (+${handoverQty || 0} pcs)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dyeing Sample Photo Modal */}
      {dyeingLineItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Upload Dyeing Sample Photo</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setDyeingLineItem(null)}>✕</button>
            </div>

            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>{error}</div>}
            {dyeingSuccess && <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: '700' }}>{dyeingSuccess}</div>}

            <form onSubmit={handleSubmitDyeingSample}>
              <div className="form-group">
                <label className="form-label">Upload Photo from Mobile / Device *</label>
                <div
                  style={{ border: '2px dashed var(--border)', padding: '1.25rem', borderRadius: 'var(--radius-lg)', textAlign: 'center', cursor: 'pointer', background: '#fafafa' }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleDyeingPhotoSelect}
                  />

                  {dyeingPreview ? (
                    <div>
                      <img src={dyeingPreview} alt="Sample" style={{ width: '120px', height: '140px', objectFit: 'cover', borderRadius: 'var(--radius-md)', margin: '0 auto 0.5rem auto' }} />
                      <div style={{ color: '#10b981', fontWeight: '700', fontSize: '0.85rem' }}>Photo Selected (Click to change)</div>
                    </div>
                  ) : (
                    <div>
                      <Camera size={36} color="var(--primary)" style={{ margin: '0 auto 0.5rem auto' }} />
                      <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>Tap to take photo or choose from gallery</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Notes for Owner</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. First piece dyed, please verify shade"
                  value={dyeingReason}
                  onChange={(e) => setDyeingReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDyeingLineItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading || !dyeingPreview}>
                  {loading ? 'Sending...' : 'Send to Owner for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
