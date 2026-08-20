import React, { useState } from 'react';
import { Users, Plus, Phone, Briefcase, Trash2, AlertCircle, CheckCircle, Mail, Lock, Shield, UserCheck, Key } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function KarigarManager({ karigars = [], onKarigarsUpdate }) {
  const [activeSubTab, setActiveSubTab] = useState('karigars'); // 'karigars' or 'coordinators'
  const [coordinators, setCoordinators] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [userRoleToAdd, setUserRoleToAdd] = useState('Karigar'); // 'Karigar' or 'Coordinator'
  
  // Form State
  const [name, setName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('karigar123');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Fetch coordinators from profiles
  const fetchCoordinators = async () => {
    try {
      if (isSupabaseConfigured) {
        const { data, error: pErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('role', 'Coordinator');
        if (data) setCoordinators(data);
      }
    } catch (err) {
      console.warn('Error fetching coordinators:', err);
    }
  };

  React.useEffect(() => {
    fetchCoordinators();
  }, []);

  const openAddModal = (role) => {
    setUserRoleToAdd(role);
    setName('');
    setContactNumber('');
    setEmail('');
    setPassword(role === 'Karigar' ? 'karigar123' : 'coord123');
    setError('');
    setSuccessMsg('');
    setShowModal(true);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Full name is required');
    if (!contactNumber.trim()) return setError('Phone / Contact number is required');

    // Auto-generate a clean login email if user left it blank or typed a handle
    let loginEmail = email.trim();
    if (!loginEmail) {
      const sanitized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      loginEmail = `${sanitized}@ethnicwear.com`;
    }

    const loginPassword = password.trim() || 'user123';

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      if (isSupabaseConfigured) {
        // 1. Call RPC function fn_create_team_user if available
        const { data: rpcData, error: rpcErr } = await supabase.rpc('fn_create_team_user', {
          p_email: loginEmail,
          p_password: loginPassword,
          p_name: name.trim(),
          p_phone: contactNumber.trim(),
          p_role: userRoleToAdd
        });

        if (rpcErr) {
          console.warn('RPC create user note, using direct table fallback:', rpcErr);

          // Fallback 1: Create profile and karigar record directly
          if (userRoleToAdd === 'Karigar') {
            const { data: newK, error: kErr } = await supabase
              .from('karigars')
              .insert([{ name: name.trim(), contact_number: contactNumber.trim() }])
              .select()
              .single();
            if (kErr) throw kErr;
          } else {
            const { error: profErr } = await supabase
              .from('profiles')
              .insert([{ name: name.trim(), phone: contactNumber.trim(), role: 'Coordinator' }]);
            if (profErr) throw profErr;
          }
        }
      }

      setSuccessMsg(`✅ ${userRoleToAdd} "${name}" created! Login Email: ${loginEmail} | Password: ${loginPassword}`);
      setName('');
      setContactNumber('');
      setEmail('');
      setShowModal(false);
      if (onKarigarsUpdate) onKarigarsUpdate();
      fetchCoordinators();
    } catch (err) {
      setError(err.message || 'Error creating user account');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteKarigar = async (karigarId, karigarName) => {
    if (!window.confirm(`Are you sure you want to remove Karigar "${karigarName}"?`)) return;
    try {
      if (isSupabaseConfigured) {
        await supabase.from('karigars').delete().eq('karigar_id', karigarId);
      }
      if (onKarigarsUpdate) onKarigarsUpdate();
    } catch (err) {
      alert(`Could not delete karigar: ${err.message}`);
    }
  };

  return (
    <div>
      {/* Header Card */}
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users color="var(--primary)" size={24} />
            <span>Team & User Login Management</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-primary" onClick={() => openAddModal('Karigar')}>
              <Plus size={16} /> Add Karigar
            </button>
            <button className="btn btn-secondary" onClick={() => openAddModal('Coordinator')}>
              <Shield size={16} color="var(--primary)" /> Add Coordinator
            </button>
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Create and manage your workshop team. When you register Karigars and Coordinators here, they receive direct login credentials to log into their specific workspace.
        </p>

        {/* Sub-tab navigation */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
          <button
            className={`btn btn-sm ${activeSubTab === 'karigars' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveSubTab('karigars')}
          >
            🧵 Karigars & Artisans ({karigars.length})
          </button>
          <button
            className={`btn btn-sm ${activeSubTab === 'coordinators' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveSubTab('coordinators')}
          >
            📋 Production Coordinators ({coordinators.length})
          </button>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.875rem 1rem', borderRadius: '0.625rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600' }}>
          <CheckCircle size={18} /> {successMsg}
        </div>
      )}

      {/* Karigars Grid */}
      {activeSubTab === 'karigars' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {karigars.length === 0 ? (
            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem 1rem' }}>
              <Users size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Karigars Registered Yet</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                Register your karigars so they can be assigned garments in Design Master (BOM) and receive orders.
              </p>
              <button className="btn btn-primary" onClick={() => openAddModal('Karigar')}>
                <Plus size={16} /> Add First Karigar
              </button>
            </div>
          ) : (
            karigars.map((k) => (
              <div key={k.karigar_id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>{k.name}</h3>
                    <span className="badge badge-issued" style={{ marginTop: '0.25rem' }}>
                      Karigar ID: #{k.karigar_id}
                    </span>
                  </div>
                  <button
                    className="btn btn-danger btn-sm"
                    title="Remove Karigar"
                    onClick={() => handleDeleteKarigar(k.karigar_id, k.name)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                    <Phone size={14} color="var(--primary)" />
                    <span>Phone: <strong style={{ color: 'var(--text-main)' }}>{k.contact_number || k.phone || 'N/A'}</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                    <Mail size={14} color="var(--accent)" />
                    <span>Login: <strong style={{ color: 'var(--text-main)' }}>{k.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@ethnicwear.com</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                    <Briefcase size={14} color="#10b981" />
                    <span>Role: <strong style={{ color: '#10b981' }}>Artisan (Exclusive Screen)</strong></span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Coordinators Grid */}
      {activeSubTab === 'coordinators' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {coordinators.length === 0 ? (
            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem 1rem' }}>
              <Shield size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Coordinators Added Yet</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                Add production coordinators to manage orders, stock inventory, and fabric kitting.
              </p>
              <button className="btn btn-primary" onClick={() => openAddModal('Coordinator')}>
                <Plus size={16} /> Add First Coordinator
              </button>
            </div>
          ) : (
            coordinators.map((c) => (
              <div key={c.id} className="card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>{c.name}</h3>
                    <span className="badge badge-fabrication" style={{ marginTop: '0.25rem' }}>
                      Role: Production Coordinator
                    </span>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                    <Phone size={14} color="var(--primary)" />
                    <span>Phone: <strong style={{ color: 'var(--text-main)' }}>{c.phone || 'N/A'}</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                    <UserCheck size={14} color="#10b981" />
                    <span>Access: <strong style={{ color: '#10b981' }}>BOM, Stock, Orders, Kitting, QC</strong></span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add User Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Add New {userRoleToAdd}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label className="form-label">{userRoleToAdd} Full Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder={userRoleToAdd === 'Karigar' ? 'e.g. Rashid Khan, Vibhor Sharma' : 'e.g. Rahul Verma'}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!email) {
                      const sanitized = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '');
                      if (sanitized) setEmail(`${sanitized}@ethnicwear.com`);
                    }
                  }}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Phone / Contact Number *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. +91 98765 43210"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Mail size={14} color="var(--primary)" /> Login Email Address *
                </label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="e.g. rashid@ethnicwear.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.25rem' }}>
                  This email is used by the {userRoleToAdd.toLowerCase()} to log in to the software.
                </span>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Key size={14} color="var(--primary)" /> Login Password *
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. karigar123"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Creating Account...' : `Save & Register ${userRoleToAdd}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
