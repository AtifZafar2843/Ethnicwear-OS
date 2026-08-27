import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, Scissors, PackageCheck, AlertCircle, Camera, Sparkles, UploadCloud, ChevronRight, ChevronDown, Clock, Layers } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function KarigarInterface({ karigarId, karigarName }) {
  const [lineItems, setLineItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedJobId, setSelectedJobId] = useState(null); // Active expanded job card

  // Leftover Modal State
  const [selectedLineItem, setSelectedLineItem] = useState(null);
  const [leftoverAction, setLeftoverAction] = useState('fully_used');
  const [leftoverQty, setLeftoverQty] = useState('');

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
        // Fetch only the line items assigned to this karigar
        const [resLines, resDesigns, resDesignItems, resIssues] = await Promise.all([
          supabase.from('order_line_items').select('*').eq('karigar_id', karigarId).order('line_item_id', { ascending: false }),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('fabric_issue').select('*')
        ]);

        const lines = resLines.data || [];
        const designs = resDesigns.data || [];
        const designItems = resDesignItems.data || [];
        const issues = resIssues.data || [];

        const formatted = lines
          .filter(l => !['Cancelled', 'Closed'].includes(l.status))
          .map(l => {
            const di = designItems.find(d => d.design_item_id === l.design_item_id) || {};
            const d = designs.find(des => des.design_id === di.design_id) || {};
            
            // Cumulative sum of all fabric issue tranches
            const itemIssues = issues.filter(i => i.line_item_id === l.line_item_id);
            const totalIssuedMeters = itemIssues.reduce((sum, iss) => sum + parseFloat(iss.quantity_issued || 0), 0);
            const perPiece = di.fabric_qty_per_piece || 1;
            const cumulativeExpectedPieces = totalIssuedMeters > 0 ? Math.floor(totalIssuedMeters / perPiece) : l.qty_ordered;

            return {
              ...l,
              item_name: di.item_name || 'Component',
              fabric_type: di.fabric_type || 'Fabric',
              design_name: d.name || 'Design',
              design_photo: d.photo_url,
              expected_pieces: cumulativeExpectedPieces,
              quantity_issued: totalIssuedMeters,
              tranches_count: itemIssues.length,
              issue_date: itemIssues[itemIssues.length - 1]?.issue_date || l.fabric_issued_date
            };
          });

        setLineItems(formatted);
        if (formatted.length > 0 && !selectedJobId) {
          setSelectedJobId(formatted[0].line_item_id);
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
    if (nextStep === 'Packing Done') {
      const item = lineItems.find(l => l.line_item_id === lineItemId);
      setSelectedLineItem(item);
      setLeftoverAction('fully_used');
      setLeftoverQty('');
      return;
    }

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
      fetchKarigarItems();
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  const handleConfirmPackingDone = async (e) => {
    e.preventDefault();
    if (!selectedLineItem) return;

    if ((leftoverAction === 'returned' || leftoverAction === 'kept') && (!leftoverQty || parseFloat(leftoverQty) <= 0)) {
      return setError('Please enter valid leftover fabric meters');
    }

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        const { error: rpcErr } = await supabase.rpc('fn_reconcile_leftover', {
          p_line_item_id: selectedLineItem.line_item_id,
          p_leftover_action: leftoverAction,
          p_leftover_qty: leftoverQty ? parseFloat(leftoverQty) : 0
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual fallback:', rpcErr);

          await supabase.from('fabric_reconciliation').insert([{
            line_item_id: selectedLineItem.line_item_id,
            leftover_action: leftoverAction,
            leftover_qty: leftoverQty ? parseFloat(leftoverQty) : 0
          }]);

          if (leftoverAction === 'returned' && parseFloat(leftoverQty) > 0) {
            const { data: sItem } = await supabase.from('stock_items').select('*').ilike('name', selectedLineItem.fabric_type).maybeSingle();
            if (sItem) {
              const newBal = (parseFloat(sItem.current_balance) || 0) + parseFloat(leftoverQty);
              await supabase.from('stock_items').update({ current_balance: newBal }).eq('stock_item_id', sItem.stock_item_id);
            }
          }

          await supabase.from('order_line_items').update({
            status: 'Packing Done',
            current_stage: 'Packing Done'
          }).eq('line_item_id', selectedLineItem.line_item_id);
        }
      }

      setSelectedLineItem(null);
      fetchKarigarItems();
    } catch (err) {
      setError(err.message || 'Failed to complete packing');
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
      <div className="karigar-card" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)', color: 'white', padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.85 }}>
              Artisan Mobile Workspace
            </span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: '800' }}>{karigarName}</h2>
            <span style={{ fontSize: '0.8rem', color: '#a7f3d0' }}>
              {lineItems.length} Active Production Job{lineItems.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.2)', padding: '0.6rem', borderRadius: '0.625rem' }}>
            <Scissors color="white" size={24} />
          </div>
        </div>
      </div>

      {/* Active Job Cards Grid / List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
        {lineItems.length === 0 ? (
          <div className="karigar-card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <Scissors size={40} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Active Jobs Assigned</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              When an order is placed and fabric is issued to you, your task card will appear here.
            </p>
          </div>
        ) : (
          lineItems.map((item) => {
            const isExpanded = selectedJobId === item.line_item_id;
            const isStep1Done = ['Fabric Received', 'Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(item.status);
            const isStep2Done = ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(item.status);
            const isStep3Done = ['Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(item.status);

            return (
              <div
                key={item.line_item_id}
                className="karigar-card"
                style={{
                  border: isExpanded ? '2px solid var(--primary)' : '1px solid var(--border)',
                  boxShadow: isExpanded ? '0 10px 25px -5px rgba(79, 70, 229, 0.15)' : 'none',
                  transition: 'all 0.2s ease',
                  padding: '1rem'
                }}
              >
                {/* Clickable Card Header */}
                <div
                  style={{ display: 'flex', gap: '0.75rem', cursor: 'pointer', alignItems: 'center' }}
                  onClick={() => setSelectedJobId(isExpanded ? null : item.line_item_id)}
                >
                  {item.design_photo ? (
                    <img
                      src={item.design_photo}
                      alt={item.design_name}
                      style={{ width: '56px', height: '68px', objectFit: 'cover', borderRadius: '0.375rem', border: '1px solid var(--border)', flexShrink: 0 }}
                    />
                  ) : (
                    <div style={{ width: '56px', height: '68px', background: '#e0e7ff', borderRadius: '0.375rem', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Scissors color="var(--primary)" size={20} />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-issued" style={{ fontSize: '0.7rem' }}>{item.order_id}</span>
                      <span className="badge badge-fabrication" style={{ fontSize: '0.7rem' }}>{item.design_name}</span>
                    </div>

                    <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginTop: '0.2rem', color: 'var(--text-main)' }}>
                      {item.item_name} ({item.expected_pieces} pcs)
                    </h3>
                    
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
                      Fabric: <strong>{item.fabric_type}</strong> ({item.quantity_issued}m issued{item.tranches_count > 1 ? ` in ${item.tranches_count} tranches` : ''})
                    </div>
                  </div>

                  <div style={{ padding: '0.25rem', color: 'var(--text-muted)' }}>
                    {isExpanded ? <ChevronDown size={20} color="var(--primary)" /> : <ChevronRight size={20} />}
                  </div>
                </div>

                {/* Expanded Action Workspace */}
                {isExpanded && (
                  <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border)', animation: 'fadeIn 0.2s ease-in' }}>
                    {/* 3-Step Progress Indicator */}
                    <div className="karigar-step-indicator">
                      <div className={`karigar-step-node ${isStep1Done ? 'completed' : 'active'}`}>1</div>
                      <div className={`karigar-step-node ${isStep2Done ? 'completed' : isStep1Done ? 'active' : ''}`}>2</div>
                      <div className={`karigar-step-node ${isStep3Done ? 'completed' : isStep2Done ? 'active' : ''}`}>3</div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.725rem', color: 'var(--text-muted)', marginBottom: '1.25rem', textAlign: 'center' }}>
                      <span style={{ width: '30%', fontWeight: isStep1Done ? '700' : 'normal', color: isStep1Done ? 'var(--primary)' : 'inherit' }}>
                        1. Fabric Received
                      </span>
                      <span style={{ width: '30%', fontWeight: isStep2Done ? '700' : 'normal', color: isStep2Done ? 'var(--primary)' : 'inherit' }}>
                        2. Fabrication
                      </span>
                      <span style={{ width: '30%', fontWeight: isStep3Done ? '700' : 'normal', color: isStep3Done ? 'var(--success)' : 'inherit' }}>
                        3. Packing Done
                      </span>
                    </div>

                    {/* Step Action Buttons */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {!isStep1Done && (
                        <button
                          className="btn btn-primary btn-lg"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => handleUpdateStatus(item.line_item_id, 'Fabric Received')}
                        >
                          <CheckCircle2 size={18} /> Step 1: Mark Fabric Received ({item.quantity_issued}m)
                        </button>
                      )}

                      {isStep1Done && !isStep2Done && (
                        <>
                          <button
                            className="btn btn-primary btn-lg"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => handleUpdateStatus(item.line_item_id, 'Fabrication')}
                          >
                            <Scissors size={18} /> Step 2: Start Fabrication ({item.expected_pieces} pcs)
                          </button>

                          <button
                            className="btn btn-warning btn-sm"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => setDyeingLineItem(item)}
                          >
                            <Camera size={14} /> Send Dyeing Sample Photo to Owner
                          </button>
                        </>
                      )}

                      {isStep2Done && !isStep3Done && (
                        <>
                          <button
                            className="btn btn-success btn-lg"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => handleUpdateStatus(item.line_item_id, 'Packing Done')}
                          >
                            <PackageCheck size={18} /> Step 3: Mark Packing Done & Reconcile Leftover
                          </button>

                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => setDyeingLineItem(item)}
                          >
                            <Camera size={14} /> Send Photo to Owner
                          </button>
                        </>
                      )}

                      {isStep3Done && (
                        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem', borderRadius: '0.5rem', textAlign: 'center', fontWeight: '700', fontSize: '0.875rem' }}>
                          ✅ Packing Completed & Ready for Store / QC Handover
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Mandatory Leftover Fabric Prompt Modal */}
      {selectedLineItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Leftover Fabric Reconciliation</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedLineItem(null)}>✕</button>
            </div>

            {error && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>{error}</div>}

            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Before marking <strong>Packing Done</strong> for {selectedLineItem.item_name} ({selectedLineItem.order_id}), please declare leftover fabric status:
            </p>

            <form onSubmit={handleConfirmPackingDone}>
              <div className="form-group">
                <label className="form-label">Leftover Fabric Action *</label>
                <select className="form-select" value={leftoverAction} onChange={(e) => setLeftoverAction(e.target.value)}>
                  <option value="fully_used">Fabric Fully Used (Zero Leftover)</option>
                  <option value="returned">Returning Leftover Fabric to Store</option>
                  <option value="kept">Retained at Workshop for Next Job</option>
                </select>
              </div>

              {leftoverAction !== 'fully_used' && (
                <div className="form-group">
                  <label className="form-label">Leftover Meters *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="form-input"
                    placeholder="e.g. 4.5 meters"
                    value={leftoverQty}
                    onChange={(e) => setLeftoverQty(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'block' }}>
                    {leftoverAction === 'returned' ? 'This quantity will be automatically credited back to store inventory.' : 'Will be tracked on your artisan balance.'}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedLineItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  {loading ? 'Submitting...' : 'Confirm & Complete Packing'}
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
                  style={{ border: '2px dashed var(--border)', padding: '1.25rem', borderRadius: '0.75rem', textAlign: 'center', cursor: 'pointer', background: '#fafafa' }}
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
                      <img src={dyeingPreview} alt="Sample" style={{ width: '120px', height: '140px', objectFit: 'cover', borderRadius: '0.5rem', margin: '0 auto 0.5rem auto' }} />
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
