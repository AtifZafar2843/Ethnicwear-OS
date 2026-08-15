import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Layers, Package, ShoppingBag, Scissors, ShieldCheck, UserCheck, Users, LogOut } from 'lucide-react';
import OwnerDashboard from './components/OwnerDashboard';
import DesignMaster from './components/DesignMaster';
import StockItems from './components/StockItems';
import OrderManagement from './components/OrderManagement';
import KarigarInterface from './components/KarigarInterface';
import QCAndDispatch from './components/QCAndDispatch';
import KarigarManager from './components/KarigarManager';
import AuthLogin from './components/AuthLogin';
import { supabase, isSupabaseConfigured } from './supabaseClient';

export default function App() {
  const [session, setSession] = useState(null);
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  const [activeRole, setActiveRole] = useState('Owner'); // 'Owner', 'Coordinator', or 'Karigar_<karigar_id>'
  const [activeTab, setActiveTab] = useState('dashboard');
  const [karigars, setKarigars] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [designs, setDesigns] = useState([]);
  const [parties, setParties] = useState([]);

  // Check Supabase Auth Session
  useEffect(() => {
    if (isSupabaseConfigured) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        setSession(session);
        setAuthChecking(false);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setSession(session);
        setAuthChecking(false);
      });

      return () => subscription.unsubscribe();
    } else {
      setAuthChecking(false);
    }
  }, []);

  const fetchAllMasterData = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resKarigars, resStock, resDesigns, resParties] = await Promise.all([
          supabase.from('karigars').select('*').order('karigar_id'),
          supabase.from('stock_items').select('*').order('name'),
          supabase.from('designs').select('*, design_items(*, karigars(name))').order('design_id', { ascending: false }),
          supabase.from('parties').select('*').order('name')
        ]);

        if (resKarigars.data) setKarigars(resKarigars.data);
        if (resStock.data) setStockItems(resStock.data);
        if (resDesigns.data) {
          const formatted = resDesigns.data.map(d => ({
            ...d,
            items: (d.design_items || []).map(di => ({
              ...di,
              karigar_name: di.karigars ? di.karigars.name : 'Unassigned'
            }))
          }));
          setDesigns(formatted);
        }
        if (resParties.data) setParties(resParties.data);
      }
    } catch (err) {
      console.error('Error fetching master data:', err);
    }
  };

  useEffect(() => {
    fetchAllMasterData();
  }, [session]);

  const handleLogout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
  };

  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', color: 'white' }}>
        <div style={{ textAlign: 'center' }}>
          <Scissors size={40} className="spinning" color="#818cf8" style={{ marginBottom: '1rem' }} />
          <h3>Connecting to EthnicWear OS...</h3>
        </div>
      </div>
    );
  }

  // Render Login screen if Supabase configured and user not authenticated
  if (isSupabaseConfigured && !session) {
    return <AuthLogin onLoginSuccess={() => fetchAllMasterData()} />;
  }

  const isKarigar = activeRole.startsWith('Karigar_');
  const activeKarigarId = isKarigar ? parseInt(activeRole.split('Karigar_')[1]) : null;
  const activeKarigarObj = isKarigar ? karigars.find(k => k.karigar_id === activeKarigarId) || { karigar_id: activeKarigarId, name: 'Karigar' } : null;

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="navbar-brand">
          <div style={{ background: 'var(--primary)', padding: '0.4rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center' }}>
            <Scissors color="white" size={22} />
          </div>
          <div>
            <h1 className="navbar-title">EthnicWear OS</h1>
            <span className="navbar-subtitle">
              {isSupabaseConfigured ? '⚡ Supabase Cloud ERP Live' : '💻 Local Operational Mode'}
            </span>
          </div>
        </div>

        {/* Dynamic Role Switcher & User Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div className="role-switcher">
            <UserCheck size={16} color="#a5b4fc" />
            <span style={{ fontSize: '0.75rem', color: '#a5b4fc', textTransform: 'uppercase', fontWeight: '700' }}>Active Role:</span>
            <select value={activeRole} onChange={(e) => {
              const role = e.target.value;
              setActiveRole(role);
              if (role.startsWith('Karigar_')) {
                setActiveTab('karigar');
              } else if (role === 'Coordinator' && activeTab === 'dashboard') {
                setActiveTab('orders');
              } else if (role === 'Owner') {
                setActiveTab('dashboard');
              }
            }}>
              <option value="Owner">👑 Owner (Admin)</option>
              <option value="Coordinator">📋 Coordinator</option>
              {karigars.map(k => (
                <option key={k.karigar_id} value={`Karigar_${k.karigar_id}`}>
                  🧵 Karigar: {k.name}
                </option>
              ))}
            </select>
          </div>

          {isSupabaseConfigured && session && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
              style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white' }}
              title="Sign Out"
            >
              <LogOut size={16} /> Log Out
            </button>
          )}
        </div>
      </header>

      {/* Role Navigation Tab Bar (For Owner & Coordinator) */}
      {!isKarigar && (
        <nav className="tab-bar">
          {activeRole === 'Owner' && (
            <button
              className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <LayoutDashboard size={18} /> Owner Dashboard
            </button>
          )}

          <button
            className={`tab-btn ${activeTab === 'karigars' ? 'active' : ''}`}
            onClick={() => { setActiveTab('karigars'); fetchAllMasterData(); }}
          >
            <Users size={18} /> Karigars & Team
          </button>

          <button
            className={`tab-btn ${activeTab === 'designs' ? 'active' : ''}`}
            onClick={() => { setActiveTab('designs'); fetchAllMasterData(); }}
          >
            <Layers size={18} /> Design Master (BOM)
          </button>

          <button
            className={`tab-btn ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => { setActiveTab('stock'); fetchAllMasterData(); }}
          >
            <Package size={18} /> Stock Items & Inventory
          </button>

          <button
            className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => { setActiveTab('orders'); fetchAllMasterData(); }}
          >
            <ShoppingBag size={18} /> Order Management & Kitting
          </button>

          <button
            className={`tab-btn ${activeTab === 'qc' ? 'active' : ''}`}
            onClick={() => { setActiveTab('qc'); fetchAllMasterData(); }}
          >
            <ShieldCheck size={18} /> QC & Dispatch
          </button>
        </nav>
      )}

      {/* Main View Area */}
      <main className="main-content">
        {isKarigar ? (
          <KarigarInterface
            karigarId={activeKarigarObj.karigar_id || activeKarigarId}
            karigarName={activeKarigarObj.name}
          />
        ) : (
          <>
            {activeTab === 'dashboard' && <OwnerDashboard />}
            {activeTab === 'karigars' && <KarigarManager karigars={karigars} onKarigarsUpdate={fetchAllMasterData} />}
            {activeTab === 'designs' && <DesignMaster karigars={karigars} stockItems={stockItems} />}
            {activeTab === 'stock' && <StockItems onStockUpdate={setStockItems} />}
            {activeTab === 'orders' && <OrderManagement designs={designs} parties={parties} karigars={karigars} />}
            {activeTab === 'qc' && <QCAndDispatch />}
          </>
        )}
      </main>
    </div>
  );
}
