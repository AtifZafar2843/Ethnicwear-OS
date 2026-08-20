import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Layers, Package, ShoppingBag, Scissors, ShieldCheck, UserCheck, Users, LogOut, Shield } from 'lucide-react';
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
  const [userProfile, setUserProfile] = useState(null); // { id, name, role, phone }
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  
  const [activeRole, setActiveRole] = useState('Owner'); // 'Owner', 'Coordinator', or 'Karigar_<karigar_id>'
  const [activeTab, setActiveTab] = useState('dashboard');
  
  const [karigars, setKarigars] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [designs, setDesigns] = useState([]);
  const [parties, setParties] = useState([]);

  // Check Supabase Auth Session and fetch Profile Role
  const checkSessionAndProfile = async (currentSession) => {
    if (!currentSession) {
      setSession(null);
      setUserProfile(null);
      setAuthChecking(false);
      return;
    }

    setSession(currentSession);
    try {
      if (isSupabaseConfigured) {
        // Fetch user profile from public.profiles
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentSession.user.id)
          .maybeSingle();

        // Also fetch all karigars to link if karigar
        const { data: kData } = await supabase.from('karigars').select('*');
        if (kData) setKarigars(kData);

        if (profile) {
          setUserProfile(profile);

          if (profile.role === 'Karigar') {
            // Find linked karigar record
            const matchingKarigar = (kData || []).find(k => k.user_id === profile.id || k.name.toLowerCase() === profile.name.toLowerCase() || (profile.phone && k.contact_number === profile.phone));
            if (matchingKarigar) {
              setActiveRole(`Karigar_${matchingKarigar.karigar_id}`);
            } else if (kData && kData.length > 0) {
              setActiveRole(`Karigar_${kData[0].karigar_id}`);
            }
            setActiveTab('karigar');
          } else if (profile.role === 'Coordinator') {
            setActiveRole('Coordinator');
            setActiveTab('orders');
          } else {
            setActiveRole('Owner');
            setActiveTab('dashboard');
          }
        } else {
          // Default to Owner if no explicit profile row
          setUserProfile({ role: 'Owner', name: currentSession.user.email?.split('@')[0] || 'Admin' });
          setActiveRole('Owner');
          setActiveTab('dashboard');
        }
      }
    } catch (err) {
      console.warn('Error fetching profile:', err);
    } finally {
      setAuthChecking(false);
    }
  };

  useEffect(() => {
    if (isSupabaseConfigured) {
      supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
        checkSessionAndProfile(currentSession);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
        checkSessionAndProfile(currentSession);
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
    if (session) {
      fetchAllMasterData();
    }
  }, [session]);

  const handleLogout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUserProfile(null);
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

  // Determine user permissions
  const isOwnerUser = !userProfile || userProfile.role === 'Owner';
  const isCoordinatorUser = userProfile?.role === 'Coordinator';
  const isKarigarUser = userProfile?.role === 'Karigar';

  // Active view calculations
  const isKarigarView = activeRole.startsWith('Karigar_');
  const activeKarigarId = isKarigarView ? parseInt(activeRole.split('Karigar_')[1]) : null;
  const activeKarigarObj = isKarigarView ? karigars.find(k => k.karigar_id === activeKarigarId) || { karigar_id: activeKarigarId, name: userProfile?.name || 'Karigar' } : null;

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
              {userProfile ? `Logged in: ${userProfile.name || userProfile.role} (${userProfile.role})` : '⚡ Supabase Cloud ERP Live'}
            </span>
          </div>
        </div>

        {/* Dynamic Controls & User Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Role switcher ONLY accessible for Owner / Admin */}
          {isOwnerUser && (
            <div className="role-switcher">
              <UserCheck size={16} color="#a5b4fc" />
              <span style={{ fontSize: '0.75rem', color: '#a5b4fc', textTransform: 'uppercase', fontWeight: '700' }}>Simulate View:</span>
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
          )}

          {/* If logged in as Karigar directly, show artisan badge */}
          {isKarigarUser && (
            <div style={{ background: 'rgba(255,255,255,0.15)', padding: '0.4rem 0.85rem', borderRadius: '9999px', fontSize: '0.85rem', fontWeight: '700', color: '#a7f3d0', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span>🧵 {userProfile.name}</span>
            </div>
          )}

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

      {/* Role Navigation Tab Bar (Hidden for Karigars to protect privacy) */}
      {!isKarigarView && !isKarigarUser && (
        <nav className="tab-bar">
          {isOwnerUser && activeRole === 'Owner' && (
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
            <Users size={18} /> Team & Logins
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
            <Package size={18} /> Stock & Inventory
          </button>

          <button
            className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => { setActiveTab('orders'); fetchAllMasterData(); }}
          >
            <ShoppingBag size={18} /> Orders & Kitting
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
        {isKarigarView || isKarigarUser ? (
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
            {activeTab === 'orders' && <OrderManagement designs={designs} parties={parties} karigars={karigars} onOrdersUpdate={fetchAllMasterData} />}
            {activeTab === 'qc' && <QCAndDispatch />}
          </>
        )}
      </main>
    </div>
  );
}
