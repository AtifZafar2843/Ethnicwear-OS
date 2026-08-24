import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckSquare, Square, Package, Scissors, ShieldAlert, Sparkles, CheckCircle2, AlertTriangle, Layers } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function FabricIssueModal({ lineItem, onClose, onSuccess }) {
  const [info, setInfo] = useState(null);
  const [quantityToIssue, setQuantityToIssue] = useState('');
  const [closeRemaining, setCloseRemaining] = useState(false);
  const [checklist, setChecklist] = useState([]);
  const [activeIssueId, setActiveIssueId] = useState(null);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchIssueInfo = async () => {
    try {
      if (isSupabaseConfigured) {
        // Fetch line item, design item, stock item, and previous issues
        const { data: liData } = await supabase
          .from('order_line_items')
          .select('*, design_items(*), karigars(*)')
          .eq('line_item_id', lineItem.line_item_id)
          .single();

        if (liData) {
          const fabricType = liData.design_items?.fabric_type;
          const { data: stockData } = await supabase
            .from('stock_items')
            .select('*')
            .ilike('name', fabricType)
            .maybeSingle();

          const { data: issuesData } = await supabase
            .from('fabric_issue')
            .select('*')
            .eq('line_item_id', lineItem.line_item_id)
            .order('issue_date', { ascending: true });

          const requiredTotal = (liData.qty_ordered || 0) * (liData.design_items?.fabric_qty_per_piece || 0);
          const alreadyIssued = (issuesData || []).reduce((sum, i) => sum + parseFloat(i.quantity_issued || 0), 0);
          const pendingQty = Math.max(0, requiredTotal - alreadyIssued);

          setInfo({
            line_item: {
              ...liData,
              item_name: liData.design_items?.item_name,
              fabric_type: liData.design_items?.fabric_type,
              fabric_qty_per_piece: liData.design_items?.fabric_qty_per_piece,
              lace_type: liData.design_items?.lace_type,
              lace_qty_per_piece: liData.design_items?.lace_qty_per_piece,
              other_trims: liData.design_items?.other_trims,
              karigar_name: liData.karigars?.name
            },
            stock_item: stockData || { stock_item_id: 1, name: fabricType, current_balance: 500, unit: 'meter' },
            fabric_required_total: requiredTotal,
            already_issued: alreadyIssued,
            pending_qty: pendingQty,
            issues: issuesData || []
          });

          // Pre-fill with lesser of pendingQty or available stock
          const stockBal = parseFloat(stockData?.current_balance || 0);
          const defaultIssue = pendingQty > 0 ? (stockBal < pendingQty ? stockBal : pendingQty) : 0;
          setQuantityToIssue(defaultIssue > 0 ? defaultIssue : '');

          if (issuesData && issuesData.length > 0) {
            const latest = issuesData[issuesData.length - 1];
            setActiveIssueId(latest.issue_id);
            fetchChecklist(latest.issue_id);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching fabric issue info:', err);
    }
  };

  const fetchChecklist = async (issueId) => {
    try {
      if (isSupabaseConfigured) {
        const { data } = await supabase
          .from('kitting_checklist')
          .select('*')
          .eq('issue_id', issueId);
        setChecklist(data || []);
      }
    } catch (err) {
      console.error('Error fetching checklist:', err);
    }
  };

  useEffect(() => {
    if (lineItem) fetchIssueInfo();
  }, [lineItem]);

  // Expected pieces calculation
  const perPieceConsumption = info?.line_item?.fabric_qty_per_piece || 1;
  const issueNumber = parseFloat(quantityToIssue) || 0;
  const totalCumulativeIssued = (info?.already_issued || 0) + issueNumber;
  const totalExpectedPieces = Math.floor(totalCumulativeIssued / perPieceConsumption);
  const currentBatchPieces = Math.floor(issueNumber / perPieceConsumption);
  const remainingPendingMeters = Math.max(0, (info?.pending_qty || 0) - issueNumber);

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!quantityToIssue || parseFloat(quantityToIssue) <= 0) return setError('Valid issue quantity required');

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        // Use RPC function fn_issue_fabric
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('fn_issue_fabric', {
          p_line_item_id: lineItem.line_item_id,
          p_stock_item_id: info.stock_item.stock_item_id,
          p_quantity_issued: parseFloat(quantityToIssue),
          p_close_remaining: closeRemaining
        });

        if (rpcErr) {
          console.warn('RPC note, executing manual fallback:', rpcErr);

          const issueId = `ISSUE-${Date.now().toString().slice(-4)}`;
          const expPcs = Math.floor(parseFloat(quantityToIssue) / perPieceConsumption);

          await supabase.from('fabric_issue').insert([{
            issue_id: issueId,
            line_item_id: lineItem.line_item_id,
            stock_item_id: info.stock_item.stock_item_id,
            quantity_issued: parseFloat(quantityToIssue),
            expected_pieces: expPcs,
            is_partial: !closeRemaining && remainingPendingMeters > 0
          }]);

          // Update stock balance
          const newBal = Math.max(0, (parseFloat(info.stock_item.current_balance) || 0) - parseFloat(quantityToIssue));
          await supabase.from('stock_items').update({ current_balance: newBal }).eq('stock_item_id', info.stock_item.stock_item_id);

          // Add checklist items
          await supabase.from('kitting_checklist').insert([
            { issue_id: issueId, item_name: `${info.stock_item.name} (${quantityToIssue}m)`, required_qty: parseFloat(quantityToIssue), is_ticked: false }
          ]);

          if (info.line_item.lace_type) {
            await supabase.from('kitting_checklist').insert([
              { issue_id: issueId, item_name: `${info.line_item.lace_type}`, required_qty: 1, is_ticked: false }
            ]);
          }
          if (info.line_item.other_trims) {
            await supabase.from('kitting_checklist').insert([
              { issue_id: issueId, item_name: `${info.line_item.other_trims}`, required_qty: 1, is_ticked: false }
            ]);
          }

          // Update line item status
          const newStatus = closeRemaining || remainingPendingMeters === 0 ? 'Fabric Fully Issued' : 'Fabric Partially Issued';
          const updatePayload = {
            status: newStatus,
            current_stage: newStatus,
            fabric_issued_date: new Date().toISOString()
          };
          if (closeRemaining) {
            updatePayload.qty_ordered = totalExpectedPieces;
          }

          await supabase.from('order_line_items').update(updatePayload).eq('line_item_id', lineItem.line_item_id);

          setActiveIssueId(issueId);
          fetchChecklist(issueId);
        } else {
          setActiveIssueId(rpcRes.issue_id);
          fetchChecklist(rpcRes.issue_id);
        }

        setSuccessMsg(
          closeRemaining
            ? `✅ Fabric issued (${quantityToIssue}m)! Remaining fabric WAIVED. Target piece yield set to ${totalExpectedPieces} pcs.`
            : `✅ Fabric tranche issued (${quantityToIssue}m)! ${remainingPendingMeters > 0 ? `Remaining ${remainingPendingMeters}m is marked as PENDING.` : 'Fabric issue 100% complete!'}`
        );
        fetchIssueInfo();
      }
    } catch (err) {
      setError(err.message || 'Failed to issue fabric');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleChecklist = async (checklistId, currentTicked) => {
    try {
      if (isSupabaseConfigured) {
        await supabase
          .from('kitting_checklist')
          .update({ is_ticked: !currentTicked })
          .eq('checklist_id', checklistId);
        fetchChecklist(activeIssueId);
      }
    } catch (err) {
      console.error('Error toggling checklist:', err);
    }
  };

  const handleVerifyKittingComplete = async () => {
    try {
      const allChecked = checklist.length > 0 && checklist.every(c => c.is_ticked);
      if (!allChecked) {
        return setError('All kitting items (fabric, lace, buttons) must be ticked before completing handover!');
      }

      if (isSupabaseConfigured) {
        await supabase
          .from('order_line_items')
          .update({
            status: 'Fabric Received',
            current_stage: 'Fabric Received'
          })
          .eq('line_item_id', lineItem.line_item_id);
      }

      alert('✅ Kitting checklist verified! Order is now ready in Karigar mobile workspace.');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(err.message || 'Checklist verification failed');
    }
  };

  if (!info) {
    return (
      <div className="modal-overlay">
        <div className="modal-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
          Loading Fabric Calculation & BOM Details...
        </div>
      </div>
    );
  }

  const isStockSufficient = parseFloat(info.stock_item.current_balance) >= parseFloat(quantityToIssue || 0);

  return (
    <div className="modal-overlay">
      <div className="modal-card" style={{ maxWidth: '720px' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Scissors color="var(--primary)" size={22} />
            <h3 className="modal-title">Fabric Issue & Multi-Tranche Management</h3>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>

        {error && (
          <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {successMsg && (
          <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>
            <CheckCircle2 size={16} /> {successMsg}
          </div>
        )}

        {/* Target Details Header */}
        <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.625rem', border: '1px solid var(--border)', marginBottom: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', fontSize: '0.85rem' }}>
            <div>Component: <strong style={{ color: 'var(--text-main)' }}>{info.line_item.item_name}</strong></div>
            <div>Assigned Karigar: <strong style={{ color: 'var(--primary)' }}>{info.line_item.karigar_name}</strong></div>
            <div>Target Pieces: <strong>{info.line_item.qty_ordered} pcs</strong></div>
            <div>Per-Piece Fabric: <strong>{info.line_item.fabric_qty_per_piece} m/pc</strong></div>
          </div>
        </div>

        {/* Previous Issue History (if any) */}
        {info.issues?.length > 0 && (
          <div style={{ background: '#f1f5f9', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', fontSize: '0.825rem' }}>
            <div style={{ fontWeight: '700', color: 'var(--text-main)', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Layers size={14} color="var(--primary)" /> Previously Issued Tranches:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {info.issues.map((iss, idx) => (
                <span key={idx} style={{ background: 'white', padding: '0.2rem 0.5rem', borderRadius: '0.25rem', border: '1px solid var(--border)' }}>
                  Tranche #{idx + 1} ({iss.issue_id}): <strong>{iss.quantity_issued}m</strong> (~{iss.expected_pieces} pcs)
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Issue Progress Bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div style={{ background: '#eff6ff', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid #bfdbfe' }}>
            <div style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: '700' }}>TOTAL REQUIRED</div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#1e40af' }}>{info.fabric_required_total} m</div>
          </div>

          <div style={{ background: '#f0fdf4', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid #bbf7d0' }}>
            <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: '700' }}>ALREADY ISSUED</div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#166534' }}>{info.already_issued} m</div>
          </div>

          <div style={{ background: info.pending_qty > 0 ? '#fffbeb' : '#f8fafc', padding: '0.75rem', borderRadius: '0.5rem', border: `1px solid ${info.pending_qty > 0 ? '#fde68a' : 'var(--border)'}` }}>
            <div style={{ fontSize: '0.75rem', color: info.pending_qty > 0 ? '#92400e' : 'var(--text-muted)', fontWeight: '700' }}>CURRENT PENDING</div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: info.pending_qty > 0 ? '#d97706' : 'var(--text-muted)' }}>{info.pending_qty} m</div>
          </div>
        </div>

        {/* Issue Form */}
        <form onSubmit={handleIssueSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Meters to Issue in This Tranche *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max={info.stock_item.current_balance}
                className="form-input"
                placeholder="e.g. 150 or 350"
                value={quantityToIssue}
                onChange={(e) => setQuantityToIssue(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Available in Stock ({info.stock_item.name})</label>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: isStockSufficient ? '#10b981' : '#ef4444', padding: '0.5rem 0' }}>
                {info.stock_item.current_balance} {info.stock_item.unit}
              </div>
            </div>
          </div>

          {/* Expected Pieces Yield Highlight */}
          <div style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', border: '1px solid #bfdbfe', borderRadius: '0.625rem', padding: '0.875rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: '800', textTransform: 'uppercase' }}>
                ⚡ Auto-Calculated Expected Pieces Yield
              </div>
              <div style={{ fontSize: '0.8rem', color: '#1e40af' }}>
                Total Cumulative Issued: {totalCumulativeIssued}m ÷ {perPieceConsumption}m/pc
              </div>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#1d4ed8' }}>
              ~{totalExpectedPieces} pcs total ({currentBatchPieces} pcs this tranche)
            </div>
          </div>

          {/* Option: What to do with remaining unissued fabric */}
          {remainingPendingMeters > 0 && (
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '0.625rem', padding: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ fontWeight: '700', color: '#92400e', fontSize: '0.875rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertTriangle size={16} /> Remaining Unissued Fabric ({remainingPendingMeters.toFixed(1)} meters):
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="remainingFabricChoice"
                    checked={closeRemaining === true}
                    onChange={() => setCloseRemaining(true)}
                    style={{ marginTop: '0.2rem' }}
                  />
                  <div>
                    <strong style={{ color: '#92400e' }}>Close Fabric Issue (No more fabric will be issued)</strong>
                    <div style={{ fontSize: '0.75rem', color: '#78350f' }}>
                      Waive the remaining {remainingPendingMeters.toFixed(1)}m. Target piece count will be adjusted to ~{totalExpectedPieces} pcs (the exact yield of {totalCumulativeIssued}m issued), and no further fabric will be pending.
                    </div>
                  </div>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="remainingFabricChoice"
                    checked={closeRemaining === false}
                    onChange={() => setCloseRemaining(false)}
                    style={{ marginTop: '0.2rem' }}
                  />
                  <div>
                    <strong style={{ color: '#1e40af' }}>Keep Remaining ({remainingPendingMeters.toFixed(1)}m) as PENDING</strong>
                    <div style={{ fontSize: '0.75rem', color: '#1e3a8a' }}>
                      Keep {remainingPendingMeters.toFixed(1)}m pending. You or the coordinator can issue the remaining fabric later in a 2nd tranche when more stock arrives.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginBottom: '1.5rem' }}>
            <button type="submit" className="btn btn-primary" disabled={loading || !isStockSufficient}>
              {loading ? 'Processing Issue...' : `Issue ${quantityToIssue || 0}m & Generate Checklist`}
            </button>
          </div>
        </form>

        {/* Forced Kitting Checklist Gate */}
        {activeIssueId && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldAlert color="var(--primary)" size={20} />
                <h4 style={{ fontSize: '1rem', fontWeight: '800' }}>Mandatory Kitting Checklist</h4>
              </div>
              <span className="badge badge-issued">{activeIssueId}</span>
            </div>

            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
              Tick each item before handing over packet to karigar to prevent missing accessories:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
              {checklist.map((item) => (
                <div
                  key={item.checklist_id}
                  onClick={() => handleToggleChecklist(item.checklist_id, item.is_ticked)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.65rem 0.875rem',
                    background: item.is_ticked ? '#f0fdf4' : 'white',
                    border: `1px solid ${item.is_ticked ? '#86efac' : 'var(--border)'}`,
                    borderRadius: '0.5rem',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  {item.is_ticked ? <CheckSquare color="#10b981" size={20} /> : <Square color="#94a3b8" size={20} />}
                  <span style={{ fontSize: '0.9rem', fontWeight: item.is_ticked ? '700' : '500', color: item.is_ticked ? '#15803d' : 'var(--text-main)' }}>
                    {item.item_name}
                  </span>
                </div>
              ))}
            </div>

            <button
              className="btn btn-success btn-lg"
              style={{ width: '100%' }}
              onClick={handleVerifyKittingComplete}
            >
              Verify Complete Kitting & Enable Karigar Pickup
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
