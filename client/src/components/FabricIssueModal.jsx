import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckSquare, Square, Package, Scissors, ShieldAlert, Sparkles } from 'lucide-react';

export default function FabricIssueModal({ API_BASE, lineItem, onClose, onSuccess }) {
  const [info, setInfo] = useState(null);
  const [quantityToIssue, setQuantityToIssue] = useState('');
  const [checklist, setChecklist] = useState([]);
  const [activeIssueId, setActiveIssueId] = useState(null);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchIssueInfo = async () => {
    try {
      const res = await fetch(`${API_BASE}/line-items/${lineItem.line_item_id}/fabric-issue-info`);
      const data = await res.json();
      setInfo(data);

      // Pre-fill full pending qty
      setQuantityToIssue(data.pending_qty || data.fabric_required_total);

      // If issue already performed, load latest checklist
      if (data.issues && data.issues.length > 0) {
        const latest = data.issues[data.issues.length - 1];
        setActiveIssueId(latest.issue_id);
        fetchChecklist(latest.issue_id);
      }
    } catch (err) {
      console.error('Error fetching fabric issue info:', err);
    }
  };

  const fetchChecklist = async (issueId) => {
    try {
      const res = await fetch(`${API_BASE}/kitting-checklist/${issueId}`);
      const data = await res.json();
      setChecklist(data);
    } catch (err) {
      console.error('Error fetching checklist:', err);
    }
  };

  useEffect(() => {
    if (lineItem) fetchIssueInfo();
  }, [lineItem]);

  // Expected pieces auto-calculation
  const perPieceConsumption = info?.line_item?.fabric_qty_per_piece || 1;
  const expectedPieces = quantityToIssue ? Math.floor(parseFloat(quantityToIssue) / perPieceConsumption) : 0;

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!quantityToIssue || parseFloat(quantityToIssue) <= 0) return setError('Valid issue quantity required');

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/fabric-issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          line_item_id: lineItem.line_item_id,
          stock_item_id: info.stock_item.stock_item_id,
          quantity_issued: parseFloat(quantityToIssue)
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to issue fabric');

      setSuccessMsg(`Fabric issued successfully! Issue ID: ${data.issue_id}. Expected Pieces: ${data.expected_pieces}`);
      setActiveIssueId(data.issue_id);
      fetchChecklist(data.issue_id);
      fetchIssueInfo();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleChecklist = async (checklistId) => {
    try {
      const res = await fetch(`${API_BASE}/kitting-checklist/${checklistId}/toggle`, { method: 'PUT' });
      if (res.ok) fetchChecklist(activeIssueId);
    } catch (err) {
      console.error('Error toggling checklist:', err);
    }
  };

  const handleVerifyKittingComplete = async () => {
    try {
      const res = await fetch(`${API_BASE}/line-items/${lineItem.line_item_id}/complete-kitting`, { method: 'POST' });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Checklist verification failed');

      alert('Kitting checklist verified! Order is now ready for Karigar pickup.');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!info) return null;

  const allChecklistTicked = checklist.length > 0 && checklist.every(c => c.is_ticked);

  return (
    <div className="modal-overlay">
      <div className="modal-card" style={{ maxWidth: '700px' }}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Scissors color="var(--primary)" size={22} />
            Fabric Issue & Kitting Checklist — {lineItem.order_id} ({info.line_item.item_name})
          </h3>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>

        {error && (
          <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {successMsg && (
          <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sparkles size={16} /> {successMsg}
          </div>
        )}

        {/* Fabric Availability & Requirement Metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Required Full Order</span>
            <strong style={{ fontSize: '1.1rem' }}>{info.fabric_required_total.toFixed(1)} m</strong>
          </div>
          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Available in Stock</span>
            <strong style={{ fontSize: '1.1rem', color: info.stock_item.current_balance < info.pending_qty ? '#ef4444' : 'var(--text-main)' }}>
              {info.stock_item.current_balance} m
            </strong>
          </div>
          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Issued So Far</span>
            <strong style={{ fontSize: '1.1rem', color: 'var(--primary)' }}>{info.issued_qty_sum.toFixed(1)} m</strong>
          </div>
        </div>

        {/* Issue Form */}
        <form onSubmit={handleIssueSubmit} style={{ background: '#fafafb', padding: '1rem', borderRadius: '0.5rem', border: '1px dashed var(--border)', marginBottom: '1.25rem' }}>
          <h4 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '0.75rem' }}>
            Issue Fabric to Karigar ({lineItem.karigar_name})
          </h4>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Fabric Item</label>
              <input type="text" className="form-input" value={info.stock_item.name} disabled />
            </div>
            <div className="form-group">
              <label className="form-label">Meters to Issue (Full or Partial)</label>
              <input
                type="number"
                step="0.1"
                className="form-input"
                value={quantityToIssue}
                onChange={(e) => setQuantityToIssue(e.target.value)}
                placeholder="Enter meters to issue"
                required
              />
            </div>
          </div>

          {/* Auto-Calculated Expected Pieces Badge */}
          <div style={{ background: '#e0e7ff', padding: '0.75rem 1rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div>
              <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--primary-dark)' }}>AUTO-CALCULATED EXPECTED PIECES:</span>
              <p style={{ fontSize: '0.75rem', color: '#4338ca' }}>
                Formula: {quantityToIssue || 0}m ÷ {perPieceConsumption}m per piece
              </p>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--primary-dark)' }}>
              ~{expectedPieces} pcs
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Processing Issue...' : 'Generate Issue Transaction & Kitting Checklist'}
          </button>
        </form>

        {/* Kitting Checklist Section */}
        {checklist.length > 0 && (
          <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: '0.75rem', padding: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={18} color="var(--primary)" />
                Kitting Checklist ({activeIssueId})
              </h4>
              <span className={`badge ${allChecklistTicked ? 'badge-packed' : 'badge-pending'}`}>
                {checklist.filter(c => c.is_ticked).length} / {checklist.length} Items Ticked
              </span>
            </div>

            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
              Coordinator must tick off all fabric, lace, and trim items in the kit before handoff. "Issue Complete" is blocked until every item is verified.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {checklist.map((item) => (
                <div
                  key={item.checklist_id}
                  onClick={() => handleToggleChecklist(item.checklist_id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.65rem 0.875rem',
                    borderRadius: '0.5rem',
                    background: item.is_ticked ? '#f0fdf4' : '#f8fafc',
                    border: `1px solid ${item.is_ticked ? '#bbf7d0' : 'var(--border)'}`,
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  {item.is_ticked ? (
                    <CheckSquare color="#16a34a" size={20} />
                  ) : (
                    <Square color="var(--text-muted)" size={20} />
                  )}
                  <span style={{ fontSize: '0.875rem', fontWeight: item.is_ticked ? '600' : '400', color: item.is_ticked ? '#15803d' : 'var(--text-main)' }}>
                    {item.item_name}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              className={`btn ${allChecklistTicked ? 'btn-success' : 'btn-secondary'}`}
              style={{ width: '100%', marginTop: '1rem' }}
              disabled={!allChecklistTicked}
              onClick={handleVerifyKittingComplete}
            >
              {allChecklistTicked ? '✓ Verify Complete Kitting & Enable Karigar Pickup' : '🔒 Ticking All Items Required to Complete Issue'}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
