import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Clock, AlertTriangle, Users, PackageCheck, CheckCircle2, XCircle, ArrowUpRight, Flame } from 'lucide-react';

export default function OwnerDashboard({ API_BASE }) {
  const [stats, setStats] = useState(null);
  const [dyeingApprovals, setDyeingApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      const [resStats, resDyeing] = await Promise.all([
        fetch(`${API_BASE}/dashboard/stats`),
        fetch(`${API_BASE}/dyeing-approvals`)
      ]);

      const dataStats = await resStats.json();
      const dataDyeing = await resDyeing.json();

      setStats(dataStats);
      setDyeingApprovals(dataDyeing);
    } catch (err) {
      console.error('Error fetching dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleDyeingAction = async (approvalId, status) => {
    try {
      const res = await fetch(`${API_BASE}/dyeing-approvals/${approvalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) fetchStats();
    } catch (err) {
      console.error('Error updating dyeing approval:', err);
    }
  };

  if (loading || !stats) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading Owner Executive Dashboard...</div>;
  }

  const pendingDyeingList = dyeingApprovals.filter(d => d.status === 'pending');

  return (
    <div>
      {/* Executive Counts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            <span>PENDING ORDERS</span>
            <Clock color="var(--accent)" size={20} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--accent)' }}>
            {stats.counts.pending}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            <span>IN FABRICATION & QC</span>
            <Flame color="var(--primary)" size={20} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary)' }}>
            {stats.counts.in_progress}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            <span>DELIVERED THIS MONTH</span>
            <PackageCheck color="#10b981" size={20} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: '#10b981' }}>
            {stats.counts.delivered}
          </div>
        </div>
      </div>

      {/* Urgent System Alerts Banner */}
      {stats.alerts.length > 0 && (
        <div className="card" style={{ background: '#fff1f2', border: '1px solid #fecdd3' }}>
          <div className="card-title" style={{ color: '#9f1239', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle color="#9f1239" size={22} />
              <span>URGENT ACTIONABLE ALERTS ({stats.alerts.length})</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {stats.alerts.map((alert, idx) => (
              <div key={idx} style={{ background: '#white', padding: '0.65rem 0.875rem', borderRadius: '0.5rem', border: '1px solid #fecdd3', fontSize: '0.85rem' }}>
                <strong style={{ color: '#9f1239' }}>{alert.title}: </strong>
                <span>{alert.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Dyeing Approval Side-Action Notifications */}
      {pendingDyeingList.length > 0 && (
        <div className="card" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
          <h3 className="card-title" style={{ color: '#92400e' }}>
            Dyeing Sample Photos Awaiting Owner Approval ({pendingDyeingList.length})
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
            {pendingDyeingList.map((item) => (
              <div key={item.approval_id} style={{ background: 'white', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid #fde68a' }}>
                <img src={item.photo_url} alt="Dyeing Sample" style={{ width: '100%', height: '140px', objectFit: 'cover', borderRadius: '0.375rem', marginBottom: '0.5rem' }} />
                <div style={{ fontSize: '0.85rem', fontWeight: '700' }}>{item.order_id} ({item.item_name})</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Submitted by: {item.karigar_name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>{item.reason}</div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => handleDyeingAction(item.approval_id, 'approved')}>
                    <CheckCircle2 size={12} /> Approve
                  </button>
                  <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => handleDyeingAction(item.approval_id, 'rejected')}>
                    <XCircle size={12} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DUAL DELAY TIMERS & ACTIVE ORDERS TABLE */}
      <div className="card">
        <h3 className="card-title">Active Orders — Dual Delay Timers Tracker</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Independent tracking for <strong>Order Age</strong> (since created) and <strong>Fabric-to-Karigar Age</strong> (since fabric was issued). Helps spot bottlenecks instantly.
        </p>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Order & Component</th>
                <th>Party / Pool</th>
                <th>Karigar</th>
                <th>Status</th>
                <th>Order Age (Creation)</th>
                <th>Fabric-to-Karigar Age</th>
              </tr>
            </thead>
            <tbody>
              {stats.active_line_items_with_timers.map((item) => {
                const orderAgeUrgent = item.order_age_days > 10;
                const fabricAgeUrgent = item.fabric_to_karigar_age_days !== null && item.fabric_to_karigar_age_days > 7;

                return (
                  <tr key={item.line_item_id}>
                    <td style={{ fontWeight: '700' }}>
                      {item.order_id} ({item.item_name})
                    </td>
                    <td>{item.party_name}</td>
                    <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</td>
                    <td>
                      <span className="badge badge-issued">{item.status}</span>
                    </td>

                    {/* Timer 1: Order Age */}
                    <td>
                      <div className={`timer-chip ${orderAgeUrgent ? 'urgent' : item.order_age_days > 5 ? 'warning' : 'normal'}`}>
                        <Clock size={12} /> {item.order_age_days} Day(s) Old
                      </div>
                    </td>

                    {/* Timer 2: Fabric-to-Karigar Age */}
                    <td>
                      {item.fabric_to_karigar_age_days !== null ? (
                        <div className={`timer-chip ${fabricAgeUrgent ? 'urgent' : item.fabric_to_karigar_age_days > 4 ? 'warning' : 'normal'}`}>
                          <Clock size={12} /> {item.fabric_to_karigar_age_days} Day(s) With Karigar
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fabric Not Issued Yet</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Karigar Load Grid */}
      <div className="card">
        <h3 className="card-title">Karigar Workload Distribution</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          {stats.karigar_load.map((k) => (
            <div key={k.karigar_id} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <Users color="var(--primary)" size={18} />
                <h4 style={{ fontSize: '1rem', fontWeight: '700' }}>{k.name}</h4>
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Active Jobs: <strong style={{ color: 'var(--primary)', fontSize: '1rem' }}>{k.active_line_items}</strong>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Total Historical Jobs: {k.total_line_items}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stock Production & Finished Goods Snapshot */}
      <div className="card">
        <h3 className="card-title">Stock Production Pool Snapshot</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Finished pieces produced as general stock (not committed to any party). Ready for immediate sale/allocation.
        </p>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Design Name</th>
                <th>Target Qty</th>
                <th>Produced Pieces Received</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {stats.stock_production_snapshot.map((sp) => (
                <tr key={sp.order_id}>
                  <td style={{ fontWeight: '700', color: 'var(--primary)' }}>{sp.order_id}</td>
                  <td>{sp.design_name}</td>
                  <td>{sp.total_qty} pcs</td>
                  <td style={{ fontWeight: '700', color: '#10b981' }}>{sp.finished_pcs} pcs</td>
                  <td><span className="badge badge-packed">{sp.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
