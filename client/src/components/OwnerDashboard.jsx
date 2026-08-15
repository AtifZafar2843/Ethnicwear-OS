import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Clock, AlertTriangle, Users, PackageCheck, CheckCircle2, XCircle, Flame, Scissors } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function OwnerDashboard({ API_BASE }) {
  const [stats, setStats] = useState({
    counts: { pending: 0, in_progress: 0, delivered: 0 },
    karigar_load: [],
    active_line_items_with_timers: [],
    alerts: [],
    stock_production_snapshot: []
  });
  const [dyeingApprovals, setDyeingApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      setLoading(true);

      if (isSupabaseConfigured) {
        const todayStr = new Date().toISOString().split('T')[0];
        const today = new Date();

        // Fetch parallel Supabase tables
        const [resOrders, resLineItems, resKarigars, resDyeing, resProcurement, resParties, resDesigns, resDesignItems] = await Promise.all([
          supabase.from('orders').select('*'),
          supabase.from('order_line_items').select('*'),
          supabase.from('karigars').select('*'),
          supabase.from('dyeing_approvals').select('*').order('timestamp', { ascending: false }),
          supabase.from('fabric_procurement').select('*, stock_items(name)').eq('status', 'Pending'),
          supabase.from('parties').select('*'),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*')
        ]);

        const orders = resOrders.data || [];
        const lineItems = resLineItems.data || [];
        const karigars = resKarigars.data || [];
        const dyeing = resDyeing.data || [];
        const procurement = resProcurement.data || [];
        const parties = resParties.data || [];
        const designs = resDesigns.data || [];
        const designItems = resDesignItems.data || [];

        setDyeingApprovals(dyeing.map(da => {
          const li = lineItems.find(l => l.line_item_id === da.line_item_id) || {};
          const di = designItems.find(d => d.design_item_id === li.design_item_id) || {};
          const k = karigars.find(kar => kar.karigar_id === li.karigar_id) || {};
          return {
            ...da,
            order_id: li.order_id || 'N/A',
            item_name: di.item_name || 'Component',
            karigar_name: k.name || 'Karigar'
          };
        }));

        // Counts
        const pending = orders.filter(o => !['Closed', 'Dispatched'].includes(o.status)).length;
        const inProgress = lineItems.filter(l => ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'QC Failed'].includes(l.status)).length;
        const delivered = orders.filter(o => ['Closed', 'Dispatched'].includes(o.status)).length;

        // Karigar Load
        const karigarLoad = karigars.map(k => {
          const items = lineItems.filter(l => l.karigar_id === k.karigar_id);
          const active = items.filter(l => !['Closed', 'Dispatched'].includes(l.status));
          return {
            karigar_id: k.karigar_id,
            name: k.name,
            total_line_items: items.length,
            active_line_items: active.length
          };
        });

        // Line Items with Timers
        const activeLineItems = lineItems
          .filter(l => !['Closed', 'Dispatched'].includes(l.status))
          .map(l => {
            const order = orders.find(o => o.order_id === l.order_id) || {};
            const design = designs.find(d => d.design_id === order.design_id) || {};
            const di = designItems.find(ditem => ditem.design_item_id === l.design_item_id) || {};
            const karigar = karigars.find(k => k.karigar_id === l.karigar_id) || {};
            const party = parties.find(p => p.party_id === order.party_id);

            const createdDate = new Date(order.order_date || today);
            const orderAgeDays = Math.max(0, Math.floor((today - createdDate) / (1000 * 60 * 60 * 24)));

            let fabricAgeDays = null;
            if (l.fabric_issued_date) {
              const issuedDate = new Date(l.fabric_issued_date);
              fabricAgeDays = Math.max(0, Math.floor((today - issuedDate) / (1000 * 60 * 60 * 24)));
            }

            return {
              ...l,
              order_date: order.order_date,
              expected_delivery: order.expected_delivery,
              job_type: order.job_type,
              party_name: party ? party.name : 'Stock Pool',
              design_name: design.name || 'Unknown Design',
              item_name: di.item_name || 'Component',
              karigar_name: karigar.name || 'Unassigned',
              order_age_days: orderAgeDays,
              fabric_to_karigar_age_days: fabricAgeDays
            };
          });

        // System Alerts
        const alerts = [];
        for (const proc of procurement) {
          if (proc.expected_date < todayStr) {
            alerts.push({
              type: 'procurement_overdue',
              title: 'Procurement Overdue',
              description: `${proc.stock_items ? proc.stock_items.name : 'Fabric'} (${proc.quantity_ordered}m) from ${proc.supplier || 'Supplier'} expected on ${proc.expected_date}`
            });
          }
        }

        const pendingDyeingCount = dyeing.filter(d => d.status === 'pending').length;
        if (pendingDyeingCount > 0) {
          alerts.push({
            type: 'dyeing_pending',
            title: 'Dyeing Sample Photos Pending',
            description: `${pendingDyeingCount} dyeing sample photo(s) awaiting your approval`
          });
        }

        for (const o of orders) {
          if (!['Closed', 'Dispatched'].includes(o.status) && o.expected_delivery < todayStr) {
            alerts.push({
              type: 'delivery_overdue',
              title: 'Order Delivery Delayed',
              description: `Order ${o.order_id} target delivery date (${o.expected_delivery}) has passed`
            });
          }
        }

        // Stock Production Snapshot
        const stockSnapshot = orders
          .filter(o => o.job_type === 'Stock Production')
          .map(o => {
            const design = designs.find(d => d.design_id === o.design_id);
            const items = lineItems.filter(l => l.order_id === o.order_id);
            const finishedPcs = items.reduce((sum, item) => sum + (item.qty_received_cumulative || 0), 0);
            return {
              ...o,
              design_name: design ? design.name : 'Stock Design',
              finished_pcs: finishedPcs
            };
          });

        setStats({
          counts: { pending, in_progress: inProgress, delivered },
          karigar_load: karigarLoad,
          active_line_items_with_timers: activeLineItems,
          alerts,
          stock_production_snapshot: stockSnapshot
        });
      } else {
        // Local mode fallback
        try {
          const [resStats, resDyeing] = await Promise.all([
            fetch(`${API_BASE}/dashboard/stats`),
            fetch(`${API_BASE}/dyeing-approvals`)
          ]);
          if (resStats.ok && resDyeing.ok) {
            setStats(await resStats.json());
            setDyeingApprovals(await resDyeing.json());
          }
        } catch (e) {
          console.log('Local API backend server not connected');
        }
      }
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
      if (isSupabaseConfigured) {
        await supabase
          .from('dyeing_approvals')
          .update({ status })
          .eq('approval_id', approvalId);
        fetchStats();
      } else {
        await fetch(`${API_BASE}/dyeing-approvals/${approvalId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status })
        });
        fetchStats();
      }
    } catch (err) {
      console.error('Error updating dyeing approval:', err);
    }
  };

  const pendingDyeingList = dyeingApprovals.filter(d => d.status === 'pending');

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <Flame size={40} className="spinning" color="var(--primary)" style={{ marginBottom: '1rem' }} />
        <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>Loading Owner Dashboard...</h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Fetching live orders, delay timers, and karigar workload</p>
      </div>
    );
  }

  return (
    <div>
      {/* Executive Counts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <span>PENDING ORDERS</span>
            <Clock color="var(--accent)" size={20} />
          </div>
          <div style={{ fontSize: '2.25rem', fontWeight: '800', color: 'var(--accent)' }}>
            {stats.counts.pending}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <span>IN FABRICATION & QC</span>
            <Flame color="var(--primary)" size={20} />
          </div>
          <div style={{ fontSize: '2.25rem', fontWeight: '800', color: 'var(--primary)' }}>
            {stats.counts.in_progress}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-title" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <span>DELIVERED ORDERS</span>
            <PackageCheck color="#10b981" size={20} />
          </div>
          <div style={{ fontSize: '2.25rem', fontWeight: '800', color: '#10b981' }}>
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
              <div key={idx} style={{ background: 'white', padding: '0.65rem 0.875rem', borderRadius: '0.5rem', border: '1px solid #fecdd3', fontSize: '0.85rem' }}>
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

        {stats.active_line_items_with_timers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            No active pending orders currently. Create an order to track dual delay timers!
          </div>
        ) : (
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
        )}
      </div>

      {/* Karigar Load Grid */}
      <div className="card">
        <h3 className="card-title">Karigar Workload Distribution</h3>
        {stats.karigar_load.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No Karigars added yet. Add Karigars in the "Karigars & Team" tab!
          </div>
        ) : (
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
        )}
      </div>

      {/* Stock Production & Finished Goods Snapshot */}
      <div className="card">
        <h3 className="card-title">Stock Production Pool Snapshot</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Finished pieces produced as general stock (not committed to any party). Ready for immediate sale/allocation.
        </p>

        {stats.stock_production_snapshot.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No stock production orders currently.
          </div>
        ) : (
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
        )}
      </div>
    </div>
  );
}
