import React, { useState, useEffect } from 'react';
import { Users, Plus, Phone, Briefcase, Trash2, AlertCircle, CheckCircle, Mail, Lock, Shield, UserCheck, Key, RefreshCw, Scissors, Sparkles } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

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

  useEffect(() => {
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

    // Auto-generate clean login email if not provided
    let loginEmail = email.trim().toLowerCase();
    if (!loginEmail) {
      const sanitized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      loginEmail = `${sanitized}@ethnicwear.com`;
    }

    const loginPassword = password.trim() || 'user123';

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      if (isSupabaseConfigured && supabaseUrl && supabaseAnonKey) {
        const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
          }
        });

        // 1. Create Auth User in Supabase Auth (auth.users)
        const { data: authData, error: authErr } = await tempClient.auth.signUp({
          email: loginEmail,
          password: loginPassword,
          options: {
            data: {
              name: name.trim(),
              role: userRoleToAdd,
              phone: contactNumber.trim()
            }
          }
        });

        if (authErr) {
          throw new Error(`Supabase Auth Error: ${authErr.message}`);
        }

        const newUserId = authData.user?.id;

        // 2. Ensure Profile exists in public.profiles
        if (newUserId) {
          await supabase.from('profiles').upsert({
            id: newUserId,
            name: name.trim(),
            role: userRoleToAdd,
            phone: contactNumber.trim()
          });
        }

        // 3. If Karigar, safely check if DB trigger already inserted it to avoid double entry
        if (userRoleToAdd === 'Karigar' && newUserId) {
          const { data: existingKarigar } = await supabase
            .from('karigars')
            .select('karigar_id')
            .or(`user_id.eq.${newUserId},name.ilike.${name.trim()}`)
            .maybeSingle();

          if (!existingKarigar) {
            await supabase.from('karigars').insert([{
              name: name.trim(),
              contact_number: contactNumber.trim(),
              user_id: newUserId
            }]);
          } else {
            await supabase.from('karigars').update({
              contact_number: contactNumber.trim(),
              user_id: newUserId
            }).eq('karigar_id', existingKarigar.karigar_id);
          }
        }
      }

      setSuccessMsg(`✅ ${userRoleToAdd} "${name}" successfully registered!\n📧 Email: ${loginEmail}\n🔑 Password: ${loginPassword}`);
      setName('');
      setContactNumber('');
      setEmail('');
      setShowModal(false);
      if (onKarigarsUpdate) onKarigarsUpdate();
      fetchCoordinators();
    } catch (err) {
      setError(err.message || 'Error creating user account in Supabase Auth');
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ background: 'var(--primary-subtle)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
              <Users color="var(--primary)" size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>Team & User Authentication</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                Manage artisans and production coordinators with secure role-isolated workspaces
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => openAddModal('Karigar')}>
              <Plus size={16} /> Add Karigar
            </button>
            <button className="btn btn-secondary" onClick={() => openAddModal('Coordinator')}>
              <Shield size={16} color="var(--primary)" /> Add Coordinator
            </button>
          </div>
        </div>

        {/* Sub-tab navigation */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
          <button
            className={`btn btn-sm ${activeSubTab === 'karigars' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveSubTab('karigars')}
          >
            <Scissors size={14} /> Karigars & Artisans ({karigars.length})
          </button>
          <button
            className={`btn btn-sm ${activeSubTab === 'coordinators' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveSubTab('coordinators')}
          >
            <Shield size={14} /> Production Coordinators ({coordinators.length})
          </button>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.875rem 1rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.25rem', display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontWeight: '600', whiteSpace: 'pre-line', border: '1px solid #a7f3d0' }}>
          <CheckCircle size={18} style={{ marginTop: '0.2rem', flexShrink: 0 }} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Karigars Grid */}
      {activeSubTab === 'karigars' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {karigars.length === 0 ? (
            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem 1rem' }}>
              <Users size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>No Karigars Registered Yet</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                Register your karigars so they can log into their 3-step mobile screen and receive orders.
              </p>
              <button className="btn btn-primary" onClick={() => openAddModal('Karigar')}>
                <Plus size={16} /> Add First Karigar
              </button>
            </div>
          ) : (
            karigars.map((k) => (
              <div key={k.karigar_id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)' }}>{k.name}</h3>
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
                      <span>Role: <strong style={{ color: '#10b981' }}>Artisan (Exclusive Mobile View)</strong></span>
                    </div>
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
            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem 1rem' }}>
              <Shield size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>No Coordinators Added Yet</h3>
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
                    <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)' }}>{c.name}</h3>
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
              <h3 className="modal-title">Register New {userRoleToAdd} in Supabase Auth</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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
                  This email will be created directly in <strong>Supabase Auth (auth.users)</strong> for logging in.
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
                  {loading ? 'Creating in Supabase Auth...' : `Save & Register ${userRoleToAdd}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
