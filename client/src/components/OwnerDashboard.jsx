import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Clock, AlertTriangle, Users, PackageCheck, CheckCircle2, XCircle, Flame, Scissors, Layers, ArrowRight, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function OwnerDashboard() {
  const [stats, setStats] = useState({
    counts: { pending: 0, in_progress: 0, delivered: 0, pending_fabric_issues: 0 },
    karigar_load: [],
    active_line_items_with_timers: [],
    pending_fabric_items: [],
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
        const [resOrders, resLineItems, resKarigars, resDyeing, resProcurement, resParties, resDesigns, resDesignItems, resIssues] = await Promise.all([
          supabase.from('orders').select('*'),
          supabase.from('order_line_items').select('*'),
          supabase.from('karigars').select('*'),
          supabase.from('dyeing_approvals').select('*').order('timestamp', { ascending: false }),
          supabase.from('fabric_procurement').select('*, stock_items(name)').eq('status', 'Pending'),
          supabase.from('parties').select('*'),
          supabase.from('designs').select('*'),
          supabase.from('design_items').select('*'),
          supabase.from('fabric_issue').select('*')
        ]);

        const orders = resOrders.data || [];
        const lineItems = resLineItems.data || [];
        const karigars = resKarigars.data || [];
        const dyeing = resDyeing.data || [];
        const procurement = resProcurement.data || [];
        const parties = resParties.data || [];
        const designs = resDesigns.data || [];
        const designItems = resDesignItems.data || [];
        const issues = resIssues.data || [];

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
        const pending = orders.filter(o => !['Closed', 'Dispatched', 'Cancelled - Terminated'].includes(o.status)).length;
        const inProgress = lineItems.filter(l => ['Fabrication', 'Packing Done', 'QC Ready', 'Packed', 'QC Failed', 'Fabric Partially Issued', 'Fabric Received'].includes(l.status)).length;
        const delivered = orders.filter(o => ['Closed', 'Dispatched'].includes(o.status)).length;

        // Pending fabric tracking
        const pendingFabricList = [];
        lineItems.forEach(l => {
          if (!['Closed', 'Dispatched', 'Cancelled'].includes(l.status)) {
            const di = designItems.find(d => d.design_item_id === l.design_item_id) || {};
            const parentDesign = designs.find(d => d.design_id === di.design_id) || {};
            const k = karigars.find(kar => kar.karigar_id === l.karigar_id) || {};
            const order = orders.find(o => o.order_id === l.order_id) || {};
            const itemIssues = issues.filter(iss => iss.line_item_id === l.line_item_id);
            
            const perPiece = di.fabric_qty_per_piece || 1;
            const totalRequired = (l.qty_ordered || 0) * perPiece;
            const alreadyIssued = itemIssues.reduce((sum, iss) => sum + parseFloat(iss.quantity_issued || 0), 0);
            const pendingMeters = Math.max(0, totalRequired - alreadyIssued);

            if (alreadyIssued > 0 && pendingMeters > 0 && l.status !== 'Fabric Fully Issued') {
              pendingFabricList.push({
                line_item_id: l.line_item_id,
                order_id: l.order_id,
                design_name: parentDesign.name || 'Design',
                item_name: di.item_name || 'Component',
                karigar_name: k.name || 'Karigar',
                fabric_type: di.fabric_type || 'Fabric',
                total_required: totalRequired,
                already_issued: alreadyIssued,
                pending_meters: pendingMeters,
                expected_delivery: order.expected_delivery
              });
            }
          }
        });

        // Karigar Load
        const karigarLoad = karigars.map(k => {
          const items = lineItems.filter(l => l.karigar_id === k.karigar_id);
          const active = items.filter(l => !['Closed', 'Dispatched', 'Cancelled'].includes(l.status));
          return {
            karigar_id: k.karigar_id,
            name: k.name,
            total_line_items: items.length,
            active_line_items: active.length
          };
        });

        // Line Items with Timers
        const activeLineItems = lineItems
          .filter(l => !['Closed', 'Dispatched', 'Cancelled'].includes(l.status))
          .map(l => {
            const order = orders.find(o => o.order_id === l.order_id) || {};
            const di = designItems.find(ditem => ditem.design_item_id === l.design_item_id) || {};
            const parentDesign = designs.find(d => d.design_id === di.design_id) || designs.find(d => d.design_id === order.design_id) || {};
            const karigar = karigars.find(k => k.karigar_id === l.karigar_id) || {};
            const party = parties.find(p => p.party_id === order.party_id);
            const itemIssues = issues.filter(iss => iss.line_item_id === l.line_item_id);
            const alreadyIssued = itemIssues.reduce((sum, iss) => sum + parseFloat(iss.quantity_issued || 0), 0);
            const totalRequired = (l.qty_ordered || 0) * (di.fabric_qty_per_piece || 1);
            const pendingMeters = Math.max(0, totalRequired - alreadyIssued);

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
              design_name: parentDesign.name || 'Design',
              item_name: di.item_name || 'Component',
              karigar_name: karigar.name || 'Unassigned',
              order_age_days: orderAgeDays,
              fabric_to_karigar_age_days: fabricAgeDays,
              already_issued: alreadyIssued,
              pending_meters: pendingMeters,
              is_partially_issued: alreadyIssued > 0 && pendingMeters > 0 && l.status !== 'Fabric Fully Issued'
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

        if (pendingFabricList.length > 0) {
          alerts.push({
            type: 'partial_fabric_pending',
            title: `Partial Fabric Issued (${pendingFabricList.length} component(s) pending remaining fabric)`,
            description: `${pendingFabricList.map(p => `${p.order_id} (${p.design_name} - ${p.item_name}): ${p.pending_meters}m pending`).join(', ')}`
          });
        }

        for (const o of orders) {
          if (!['Closed', 'Dispatched', 'Cancelled - Terminated'].includes(o.status) && o.expected_delivery < todayStr) {
            alerts.push({
              type: 'delivery_overdue',
              title: 'Order Delivery Delayed',
              description: `Order ${o.order_id} target delivery date (${o.expected_delivery}) has passed`
            });
          }
        }

        // Stock Production Snapshot
        const stockSnapshot = orders
          .filter(o => o.job_type === 'Stock Production' || o.status.includes('Diverted'))
          .map(o => {
            const design = designs.find(d => d.design_id === o.design_id);
            const items = lineItems.filter(l => l.order_id === o.order_id);
            const finishedPcs = items.reduce((sum, item) => sum + (item.qty_received_cumulative || 0), 0);
            return {
              ...o,
              design_name: design ? design.name : (o.design_name || 'Stock Design'),
              finished_pcs: finishedPcs
            };
          });

        setStats({
          counts: { pending, in_progress: inProgress, delivered, pending_fabric_issues: pendingFabricList.length },
          karigar_load: karigarLoad,
          active_line_items_with_timers: activeLineItems,
          pending_fabric_items: pendingFabricList,
          alerts,
          stock_production_snapshot: stockSnapshot
        });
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
      }
    } catch (err) {
      console.error('Error updating dyeing approval:', err);
    }
  };

  const pendingDyeingList = dyeingApprovals.filter(d => d.status === 'pending');

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
        <Flame size={42} className="spinning" color="var(--primary)" style={{ marginBottom: '1rem' }} />
        <h3 style={{ fontSize: '1.2rem', fontWeight: '800' }}>Loading Executive Dashboard...</h3>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Fetching live orders, delay timers, and karigar workload</p>
      </div>
    );
  }

  return (
    <div>
      {/* Top Welcome Card */}
      <div className="card" style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)', border: '1px solid var(--border)' }}>
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ background: 'var(--primary-subtle)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
              <LayoutDashboard color="var(--primary)" size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>Owner Operations Overview</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                Real-time manufacturing intelligence, artisan bottlenecks, and delivery commitments
              </span>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={fetchStats}>
            <Clock size={14} /> Refresh Live Metrics
          </button>
        </div>
      </div>

      {/* KPI Metric Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="kpi-card pending">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              PENDING ORDERS
            </span>
            <Clock color="var(--accent)" size={20} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            {stats.counts.pending}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>Active commercial batches</div>
        </div>

        <div className="kpi-card in-progress">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              IN FABRICATION & QC
            </span>
            <Flame color="var(--primary)" size={20} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>
            {stats.counts.in_progress}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>Components on stitching floor</div>
        </div>

        <div className="kpi-card warning">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              PARTIAL FABRIC PENDING
            </span>
            <Scissors color="#d97706" size={20} />
          </div>
          <div className="kpi-value" style={{ color: '#d97706' }}>
            {stats.counts.pending_fabric_issues}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>Awaiting 2nd tranche issue</div>
        </div>

        <div className="kpi-card success">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              DELIVERED ORDERS
            </span>
            <PackageCheck color="#10b981" size={20} />
          </div>
          <div className="kpi-value" style={{ color: '#10b981' }}>
            {stats.counts.delivered}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>Dispatched to retail partners</div>
        </div>
      </div>

      {/* Urgent System Alerts Banner */}
      {stats.alerts.length > 0 && (
        <div className="card" style={{ background: '#fff1f2', border: '1px solid #fecdd3', boxShadow: 'none' }}>
          <div className="card-title" style={{ color: '#9f1239', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldAlert color="#9f1239" size={22} />
              <span>URGENT BOTTLENECK ALERTS ({stats.alerts.length})</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {stats.alerts.map((alert, idx) => (
              <div key={idx} style={{ background: 'white', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid #fecdd3', fontSize: '0.85rem' }}>
                <strong style={{ color: '#9f1239' }}>{alert.title}: </strong>
                <span style={{ color: 'var(--text-body)' }}>{alert.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Fabric Tranches Grid */}
      {stats.pending_fabric_items.length > 0 && (
        <div className="card" style={{ background: '#fffbeb', border: '1px solid #fde68a', boxShadow: 'none' }}>
          <h3 className="card-title" style={{ color: '#92400e' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Scissors size={20} color="#d97706" />
              <span>Orders Waiting for 2nd Fabric Tranche ({stats.pending_fabric_items.length})</span>
            </div>
          </h3>
          <p style={{ fontSize: '0.8rem', color: '#78350f', marginBottom: '0.875rem' }}>
            These orders have received initial fabric, but still have pending meters remaining. You can issue the remaining fabric or close/waive the remainder in Orders & Kitting.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.875rem' }}>
            {stats.pending_fabric_items.map((item, idx) => (
              <div key={idx} style={{ background: 'white', padding: '0.875rem', borderRadius: 'var(--radius-md)', border: '1px solid #fde68a' }}>
                <div style={{ fontWeight: '800', fontSize: '0.925rem', color: 'var(--text-main)' }}>
                  {item.order_id} — {item.design_name} ({item.item_name})
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Karigar: <strong style={{ color: 'var(--primary)' }}>{item.karigar_name}</strong> | Fabric: {item.fabric_type}
                </div>
                <div style={{ fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', justifyContent: 'space-between', background: '#fef3c7', padding: '0.35rem 0.6rem', borderRadius: 'var(--radius-sm)' }}>
                  <span>Issued: <strong>{item.already_issued}m</strong></span>
                  <span style={{ color: '#b45309', fontWeight: '800' }}>Pending: {item.pending_meters}m</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Dyeing Approval Cards */}
      {pendingDyeingList.length > 0 && (
        <div className="card" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
          <h3 className="card-title" style={{ color: '#92400e' }}>
            Dyeing Sample Photos Awaiting Owner Approval ({pendingDyeingList.length})
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
            {pendingDyeingList.map((item) => (
              <div key={item.approval_id} style={{ background: 'white', padding: '0.875rem', borderRadius: 'var(--radius-lg)', border: '1px solid #fde68a' }}>
                <img src={item.photo_url} alt="Dyeing Sample" style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: 'var(--radius-md)', marginBottom: '0.65rem' }} />
                <div style={{ fontSize: '0.875rem', fontWeight: '800' }}>{item.order_id} ({item.item_name})</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Artisan: {item.karigar_name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>{item.reason}</div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => handleDyeingAction(item.approval_id, 'approved')}>
                    <CheckCircle2 size={14} /> Approve
                  </button>
                  <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => handleDyeingAction(item.approval_id, 'rejected')}>
                    <XCircle size={14} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DUAL DELAY TIMERS & ACTIVE ORDERS TABLE */}
      <div className="card">
        <h3 className="card-title">Dual Delay Timers Tracker (Bottleneck Detection)</h3>
        <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginBottom: '1.15rem' }}>
          Independent timers track <strong>Order Age</strong> (time since retailer placed order) and <strong>Fabric-to-Karigar Age</strong> (time since fabric was delivered to workshop).
        </p>

        {stats.active_line_items_with_timers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            No active pending orders currently. Create an order to track dual delay timers!
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Order & Component</th>
                  <th>Party / Destination</th>
                  <th>Karigar</th>
                  <th>Status & Fabric</th>
                  <th>Order Age (Since Created)</th>
                  <th>Fabric Age (With Karigar)</th>
                </tr>
              </thead>
              <tbody>
                {stats.active_line_items_with_timers.map((item) => {
                  const orderAgeUrgent = item.order_age_days > 10;
                  const fabricAgeUrgent = item.fabric_to_karigar_age_days !== null && item.fabric_to_karigar_age_days > 7;

                  return (
                    <tr key={item.line_item_id}>
                      <td style={{ fontWeight: '700' }}>
                        {item.order_id} — <span style={{ color: 'var(--primary)' }}>{item.design_name}</span> ({item.item_name})
                      </td>
                      <td>{item.party_name}</td>
                      <td style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</td>
                      <td>
                        {item.is_partially_issued ? (
                          <span className="badge badge-pending">
                            ⚠️ Partial ({item.already_issued}m / {item.pending_meters}m Pend)
                          </span>
                        ) : (
                          <span className="badge badge-issued">{item.status}</span>
                        )}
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

      {/* Karigar Workload Grid */}
      <div className="card">
        <h3 className="card-title">Artisan Workload Distribution</h3>
        {stats.karigar_load.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No Karigars added yet. Register Karigars in the "Team & Logins" tab!
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
            {stats.karigar_load.map((k) => (
              <div key={k.karigar_id} style={{ background: 'var(--bg-subtle)', padding: '1.25rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  <Users color="var(--primary)" size={20} />
                  <h4 style={{ fontSize: '1.05rem', fontWeight: '800' }}>{k.name}</h4>
                </div>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                  Active Jobs in Queue: <strong style={{ color: 'var(--primary)', fontSize: '1.15rem' }}>{k.active_line_items}</strong>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Total Lifetime Jobs: {k.total_line_items}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stock Production Pool Snapshot */}
      <div className="card">
        <h3 className="card-title">General Finished Goods Stock Pool</h3>
        <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Garments fabricated as General Stock (available for immediate fulfillment/allocation to any buyer).
        </p>

        {stats.stock_production_snapshot.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No active stock production batches currently.
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Design Name</th>
                  <th>Target Pieces</th>
                  <th>Completed & Received</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.stock_production_snapshot.map((sp) => (
                  <tr key={sp.order_id}>
                    <td style={{ fontWeight: '700', color: 'var(--primary)' }}>{sp.order_id}</td>
                    <td>{sp.design_name}</td>
                    <td><strong>{sp.total_qty} pcs</strong></td>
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
