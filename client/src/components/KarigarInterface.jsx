import React, { useState, useEffect } from 'react';
import { CheckCircle2, Scissors, PackageCheck, AlertCircle, Camera, Sparkles } from 'lucide-react';

export default function KarigarInterface({ API_BASE, karigarId, karigarName }) {
  const [lineItems, setLineItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Leftover Modal State
  const [selectedLineItem, setSelectedLineItem] = useState(null);
  const [leftoverAction, setLeftoverAction] = useState('fully_used');
  const [leftoverQty, setLeftoverQty] = useState('');

  // Dyeing Sample Modal State
  const [dyeingLineItem, setDyeingLineItem] = useState(null);
  const [dyeingPhotoUrl, setDyeingPhotoUrl] = useState('');
  const [dyeingReason, setDyeingReason] = useState('');
  const [dyeingSuccess, setDyeingSuccess] = useState('');

  const fetchKarigarItems = async () => {
    try {
      const res = await fetch(`${API_BASE}/karigar/${karigarId}/line-items`);
      const data = await res.json();
      setLineItems(data);
    } catch (err) {
      console.error('Error fetching karigar line items:', err);
    }
  };

  useEffect(() => {
    if (karigarId) fetchKarigarItems();
  }, [karigarId]);

  const handleUpdateStatus = async (lineItemId, nextStep) => {
    if (nextStep === 'Packing Done') {
      // Open Leftover Fabric Mandatory Modal
      const item = lineItems.find(l => l.line_item_id === lineItemId);
      setSelectedLineItem(item);
      setLeftoverAction('fully_used');
      setLeftoverQty('');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/line-items/${lineItemId}/karigar-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: nextStep })
      });
      if (res.ok) fetchKarigarItems();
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
      const res = await fetch(`${API_BASE}/line-items/${selectedLineItem.line_item_id}/karigar-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          step: 'Packing Done',
          leftover_action: leftoverAction,
          leftover_qty: leftoverQty ? parseFloat(leftoverQty) : 0
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete packing');

      setSelectedLineItem(null);
      fetchKarigarItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitDyeingSample = async (e) => {
    e.preventDefault();
    if (!dyeingLineItem) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/dyeing-approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          line_item_id: dyeingLineItem.line_item_id,
          photo_url: dyeingPhotoUrl || 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=600&q=80',
          reason: dyeingReason || 'Dyeing sample submitted for approval'
        })
      });

      if (!res.ok) throw new Error('Failed to submit dyeing sample');

      setDyeingSuccess('Dyeing sample sent to Owner for approval!');
      setTimeout(() => {
        setDyeingLineItem(null);
        setDyeingSuccess('');
        fetchKarigarItems();
      }, 1200);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="karigar-mobile-container">
      {/* Karigar Welcome Header Card */}
      <div className="card" style={{ background: 'linear-gradient(135deg, #312e81 0%, #1e1b4b 100%)', color: 'white' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#a5b4fc' }}>
              KARIGAR MOBILE WORKSPACE
            </span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: '800', margin: '0.2rem 0' }}>
              Namaste, {karigarName}! 👋
            </h2>
            <p style={{ fontSize: '0.8rem', color: '#c7d2fe' }}>
              Your assigned job queue & 3-step progress portal
            </p>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.15)', padding: '0.5rem 0.875rem', borderRadius: '0.75rem', textAlign: 'center' }}>
            <span style={{ fontSize: '0.7rem', color: '#a5b4fc', display: 'block' }}>ACTIVE ORDERS</span>
            <strong style={{ fontSize: '1.25rem' }}>{lineItems.length}</strong>
          </div>
        </div>
      </div>

      {lineItems.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
          <PackageCheck size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: '600' }}>No Orders Assigned Right Now</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>New orders will appear here automatically when fabric is issued by coordinator.</p>
        </div>
      )}

      {/* WhatsApp-Style Line Item Cards */}
      {lineItems.map((line) => {
        const step1Done = ['Fabric Received', 'Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(line.status);
        const step2Done = ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(line.status);
        const step3Done = ['Packing Done', 'QC Ready', 'Packed', 'Dispatched'].includes(line.status);

        return (
          <div key={line.line_item_id} className="karigar-card">
            <div style={{ display: 'flex', gap: '0.875rem', marginBottom: '0.875rem' }}>
              <img
                src={line.design_photo || 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80'}
                alt={line.design_name}
                style={{ width: '70px', height: '85px', objectFit: 'cover', borderRadius: '0.5rem' }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)' }}>
                    {line.item_name} — {line.order_id}
                  </h3>
                  <span className={`badge ${step3Done ? 'badge-packed' : step2Done ? 'badge-fabrication' : step1Done ? 'badge-issued' : 'badge-pending'}`}>
                    {line.status}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Design: <strong>{line.design_name}</strong>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Party: <strong>{line.party_name}</strong>
                </div>
                <div style={{ marginTop: '0.35rem', fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary)' }}>
                  🎯 Expected Output: {line.total_expected_pieces} pcs
                </div>
              </div>
            </div>

            {/* 3-Step Pipeline Indicator */}
            <div className="karigar-step-indicator">
              <div className={`karigar-step-node ${step1Done ? 'completed' : 'active'}`}>1</div>
              <div className={`karigar-step-node ${step2Done ? 'completed' : step1Done ? 'active' : ''}`}>2</div>
              <div className={`karigar-step-node ${step3Done ? 'completed' : step2Done ? 'active' : ''}`}>3</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '1.25rem', padding: '0 0.25rem' }}>
              <span style={{ color: step1Done ? '#10b981' : 'inherit' }}>1. Fabric Received</span>
              <span style={{ color: step2Done ? '#10b981' : 'inherit' }}>2. Fabrication</span>
              <span style={{ color: step3Done ? '#10b981' : 'inherit' }}>3. Packing Done</span>
            </div>

            {/* Step Action Buttons */}
            {!step1Done && (
              <button
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                onClick={() => handleUpdateStatus(line.line_item_id, 'Fabric Received')}
              >
                <CheckCircle2 size={20} /> Mark Fabric Received
              </button>
            )}

            {step1Done && !step2Done && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <button
                  className="btn btn-primary btn-lg"
                  style={{ width: '100%' }}
                  onClick={() => handleUpdateStatus(line.line_item_id, 'Fabrication')}
                >
                  <Scissors size={20} /> Start Fabrication
                </button>
              </div>
            )}

            {step2Done && !step3Done && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {/* Optional Dyeing Side-Action */}
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: '100%', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  onClick={() => { setDyeingLineItem(line); setError(''); setDyeingSuccess(''); }}
                >
                  <Camera size={18} /> Dyeing Sample Ready (Send Photo to Owner)
                </button>

                {line.dyeing_status && (
                  <div style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', borderRadius: '0.375rem', background: line.dyeing_status === 'approved' ? '#d1fae5' : line.dyeing_status === 'rejected' ? '#fee2e2' : '#fef3c7' }}>
                    Dyeing Sample Status: <strong>{line.dyeing_status.toUpperCase()}</strong>
                  </div>
                )}

                <button
                  className="btn btn-success btn-lg"
                  style={{ width: '100%' }}
                  onClick={() => handleUpdateStatus(line.line_item_id, 'Packing Done')}
                >
                  <PackageCheck size={20} /> Mark Packing Done & Reconciliation
                </button>
              </div>
            )}

            {step3Done && (
              <div style={{ background: '#ecfdf5', color: '#047857', padding: '0.75rem', borderRadius: '0.5rem', textStyle: 'center', fontSize: '0.85rem', fontWeight: '700', textAlign: 'center' }}>
                ✓ Packing Complete! Ready for QC spot check.
              </div>
            )}
          </div>
        );
      })}

      {/* Mandatory Leftover Fabric Modal */}
      {selectedLineItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Leftover Fabric Prompt (Mandatory)</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedLineItem(null)}>✕</button>
            </div>

            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}

            <form onSubmit={handleConfirmPackingDone}>
              <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                Order <strong>{selectedLineItem.order_id} ({selectedLineItem.item_name})</strong> is done. What happened to the leftover fabric?
              </p>

              <div className="form-group">
                <label style={{ display: 'block', margin: '0.5rem 0', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="leftover"
                    value="fully_used"
                    checked={leftoverAction === 'fully_used'}
                    onChange={() => setLeftoverAction('fully_used')}
                  />
                  {' '} Fully Used (No leftover)
                </label>

                <label style={{ display: 'block', margin: '0.5rem 0', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="leftover"
                    value="returned"
                    checked={leftoverAction === 'returned'}
                    onChange={() => setLeftoverAction('returned')}
                  />
                  {' '} Returning to Store
                </label>

                <label style={{ display: 'block', margin: '0.5rem 0', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="leftover"
                    value="kept"
                    checked={leftoverAction === 'kept'}
                    onChange={() => setLeftoverAction('kept')}
                  />
                  {' '} Keeping for Next Order
                </label>
              </div>

              {(leftoverAction === 'returned' || leftoverAction === 'kept') && (
                <div className="form-group">
                  <label className="form-label">Enter Leftover Meters *</label>
                  <input
                    type="number"
                    step="0.1"
                    className="form-input"
                    placeholder="e.g. 5.5 meters"
                    value={leftoverQty}
                    onChange={(e) => setLeftoverQty(e.target.value)}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedLineItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  Confirm & Complete Packing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dyeing Sample Ready Modal */}
      {dyeingLineItem && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Submit Dyeing Sample for Approval</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setDyeingLineItem(null)}>✕</button>
            </div>

            {error && <div style={{ color: 'red', marginBottom: '1rem' }}>{error}</div>}
            {dyeingSuccess && <div style={{ color: 'green', marginBottom: '1rem', fontWeight: '700' }}>{dyeingSuccess}</div>}

            <form onSubmit={handleSubmitDyeingSample}>
              <div className="form-group">
                <label className="form-label">Dyeing Sample Photo URL</label>
                <input
                  type="url"
                  className="form-input"
                  placeholder="https://example.com/dyeing-photo.jpg"
                  value={dyeingPhotoUrl}
                  onChange={(e) => setDyeingPhotoUrl(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Notes for Owner</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Shade match checked against swatch #4"
                  value={dyeingReason}
                  onChange={(e) => setDyeingReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDyeingLineItem(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>Submit Photo to Owner</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
