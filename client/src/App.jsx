import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Layers, Package, ShoppingBag, Scissors, ShieldCheck, UserCheck, Database } from 'lucide-react';
import OwnerDashboard from './components/OwnerDashboard';
import DesignMaster from './components/DesignMaster';
import StockItems from './components/StockItems';
import OrderManagement from './components/OrderManagement';
import KarigarInterface from './components/KarigarInterface';
import QCAndDispatch from './components/QCAndDispatch';
import { supabase, isSupabaseConfigured } from './supabaseClient';

const API_BASE = 'http://localhost:5000/api';

export default function App() {
  const [activeRole, setActiveRole] = useState('Owner'); // Owner, Coordinator, Karigar_Vibhor, Karigar_Rashid, Karigar_Mirdul
  const [activeTab, setActiveTab] = useState('dashboard');
  const [karigars, setKarigars] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [designs, setDesigns] = useState([]);
  const [parties, setParties] = useState([]);

  const karigarRoleMap = {
    'Karigar_Vibhor': { id: 1, name: 'Vibhor' },
    'Karigar_Rashid': { id: 2, name: 'Rashid' },
    'Karigar_Mirdul': { id: 3, name: 'Mirdul' }
  };

  const fetchAllMasterData = async () => {
    try {
      if (isSupabaseConfigured) {
        const [resKarigars, resStock, resDesigns, resParties] = await Promise.all([
          supabase.from('karigars').select('*'),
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
      } else {
        const [resKarigars, resStock, resDesigns, resParties] = await Promise.all([
          fetch(`${API_BASE}/karigars`),
          fetch(`${API_BASE}/stock`),
          fetch(`${API_BASE}/designs`),
          fetch(`${API_BASE}/parties`)
        ]);
        setKarigars(await resKarigars.json());
        setStockItems(await resStock.json());
        setDesigns(await resDesigns.json());
        setParties(await resParties.json());
      }
    } catch (err) {
      console.error('Error fetching master data:', err);
    }
  };

  useEffect(() => {
    fetchAllMasterData();
  }, []);

  const isKarigar = activeRole.startsWith('Karigar');
  const activeKarigarObj = karigarRoleMap[activeRole];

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
              {isSupabaseConfigured ? '⚡ Connected to Supabase Cloud' : '💻 Local Development Mode'}
            </span>
          </div>
        </div>

        {/* Role Switcher */}
        <div className="role-switcher">
          <UserCheck size={16} color="#a5b4fc" />
          <span style={{ fontSize: '0.75rem', color: '#a5b4fc', textTransform: 'uppercase', fontWeight: '700' }}>Active Role:</span>
          <select value={activeRole} onChange={(e) => {
            const role = e.target.value;
            setActiveRole(role);
            if (role.startsWith('Karigar')) {
              setActiveTab('karigar');
            } else if (role === 'Coordinator' && activeTab === 'dashboard') {
              setActiveTab('orders');
            } else if (role === 'Owner') {
              setActiveTab('dashboard');
            }
          }}>
            <option value="Owner">👑 Owner (Admin)</option>
            <option value="Coordinator">📋 Coordinator</option>
            <option value="Karigar_Vibhor">🧵 Karigar: Vibhor</option>
            <option value="Karigar_Rashid">🧵 Karigar: Rashid</option>
            <option value="Karigar_Mirdul">🧵 Karigar: Mirdul</option>
          </select>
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
            API_BASE={API_BASE}
            karigarId={activeKarigarObj.id}
            karigarName={activeKarigarObj.name}
          />
        ) : (
          <>
            {activeTab === 'dashboard' && <OwnerDashboard API_BASE={API_BASE} />}
            {activeTab === 'designs' && <DesignMaster API_BASE={API_BASE} karigars={karigars} stockItems={stockItems} />}
            {activeTab === 'stock' && <StockItems API_BASE={API_BASE} onStockUpdate={setStockItems} />}
            {activeTab === 'orders' && <OrderManagement API_BASE={API_BASE} designs={designs} parties={parties} karigars={karigars} />}
            {activeTab === 'qc' && <QCAndDispatch API_BASE={API_BASE} />}
          </>
        )}
      </main>
    </div>
  );
}
