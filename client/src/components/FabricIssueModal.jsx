import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckSquare, Square, Package, Scissors, ShieldAlert, Sparkles, CheckCircle2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function FabricIssueModal({ lineItem, onClose, onSuccess }) {
  const [info, setInfo] = useState(null);
  const [quantityToIssue, setQuantityToIssue] = useState('');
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
            .eq('line_item_id', lineItem.line_item_id);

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

          setQuantityToIssue(pendingQty || requiredTotal);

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

  // Expected pieces auto-calculation
  const perPieceConsumption = info?.line_item?.fabric_qty_per_piece || 1;
  const expectedPieces = quantityToIssue ? Math.floor(parseFloat(quantityToIssue) / perPieceConsumption) : 0;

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
          p_quantity_issued: parseFloat(quantityToIssue)
        });

        if (rpcErr) {
          console.warn('RPC note, executing direct insert fallback:', rpcErr);

          const issueId = `ISSUE-${Date.now().toString().slice(-4)}`;
          const expPcs = Math.floor(parseFloat(quantityToIssue) / perPieceConsumption);

          await supabase.from('fabric_issue').insert([{
            issue_id: issueId,
            line_item_id: lineItem.line_item_id,
            stock_item_id: info.stock_item.stock_item_id,
            quantity_issued: parseFloat(quantityToIssue),
            expected_pieces: expPcs,
            is_partial: false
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
          await supabase.from('order_line_items').update({
            status: 'Fabric Issued',
            current_stage: 'Fabric Issued',
            fabric_issued_date: new Date().toISOString()
          }).eq('line_item_id', lineItem.line_item_id);

          setActiveIssueId(issueId);
          fetchChecklist(issueId);
        } else {
          setActiveIssueId(rpcRes.issue_id);
          fetchChecklist(rpcRes.issue_id);
        }

        setSuccessMsg(`Fabric issued successfully! Expected Pieces Yield: ${expectedPieces} pcs`);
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
        return setError('All kitting items (fabric, lace, buttons) must be checked before completing issue!');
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
      <div className="modal-card" style={{ maxWidth: '680px' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Scissors color="var(--primary)" size={22} />
            <h3 className="modal-title">Issue Fabric & Forced Kitting Gate</h3>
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

        {/* Target Details */}
        <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.625rem', border: '1px solid var(--border)', marginBottom: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', fontSize: '0.85rem' }}>
            <div>Component: <strong style={{ color: 'var(--text-main)' }}>{info.line_item.item_name}</strong></div>
            <div>Assigned Karigar: <strong style={{ color: 'var(--primary)' }}>{info.line_item.karigar_name}</strong></div>
            <div>Total Garments Target: <strong>{info.line_item.qty_ordered} pcs</strong></div>
            <div>BOM Consumption: <strong>{info.line_item.fabric_qty_per_piece} m/pc</strong></div>
          </div>
        </div>

        {/* Issue Form */}
        <form onSubmit={handleIssueSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Total Fabric Required</label>
              <div style={{ fontSize: '1.1rem', fontWeight: '800' }}>
                {info.fabric_required_total} meters
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Available in Stock ({info.stock_item.name})</label>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: isStockSufficient ? '#10b981' : '#ef4444' }}>
                {info.stock_item.current_balance} {info.stock_item.unit}
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Meters of Fabric to Issue *</label>
            <input
              type="number"
              step="0.1"
              max={info.stock_item.current_balance}
              className="form-input"
              value={quantityToIssue}
              onChange={(e) => setQuantityToIssue(e.target.value)}
              required
            />
          </div>

          {/* Expected Pieces Math Highlight */}
          <div style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', border: '1px solid #bfdbfe', borderRadius: '0.625rem', padding: '0.875rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: '800', textTransform: 'uppercase' }}>
                ⚡ Auto-Calculated Expected Pieces Yield
              </div>
              <div style={{ fontSize: '0.8rem', color: '#1e40af' }}>
                Formula: {quantityToIssue || 0}m issued ÷ {perPieceConsumption}m per piece
              </div>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#1d4ed8' }}>
              ~{expectedPieces} pcs
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginBottom: '1.5rem' }}>
            <button type="submit" className="btn btn-primary" disabled={loading || !isStockSufficient}>
              {loading ? 'Issuing...' : 'Generate Issue Transaction & Checklist'}
            </button>
          </div>
        </form>

        {/* Forced Kitting Checklist */}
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
