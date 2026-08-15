import React, { useState } from 'react';
import { Users, Plus, Phone, Briefcase, UserCheck, Trash2, Edit2, AlertCircle, CheckCircle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function KarigarManager({ API_BASE, karigars, onKarigarsUpdate }) {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [specialization, setSpecialization] = useState('Kurti Specialist');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleAddKarigar = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Karigar name is required');
    if (!contactNumber.trim()) return setError('Contact / Phone number is required');

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      if (isSupabaseConfigured) {
        // Insert into karigars table directly in Supabase
        const { data, error: sbError } = await supabase
          .from('karigars')
          .insert([
            {
              name: name.trim(),
              contact_number: contactNumber.trim()
            }
          ])
          .select();

        if (sbError) throw sbError;
      } else {
        // Insert via local Express backend API
        const res = await fetch(`${API_BASE}/karigars`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            contact_number: contactNumber.trim()
          })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to add karigar');
      }

      setSuccessMsg(`Karigar "${name}" added successfully!`);
      setName('');
      setContactNumber('');
      setShowModal(false);
      if (onKarigarsUpdate) onKarigarsUpdate();
    } catch (err) {
      setError(err.message || 'Error adding karigar');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteKarigar = async (karigarId, karigarName) => {
    if (!window.confirm(`Are you sure you want to remove Karigar "${karigarName}"?`)) return;

    try {
      if (isSupabaseConfigured) {
        const { error: sbError } = await supabase
          .from('karigars')
          .delete()
          .eq('karigar_id', karigarId);
        if (sbError) throw sbError;
      } else {
        await fetch(`${API_BASE}/karigars/${karigarId}`, { method: 'DELETE' });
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
            <span>Karigars & Artisans Management</span>
          </div>
          <button className="btn btn-primary" onClick={() => { setShowModal(true); setError(''); setSuccessMsg(''); }}>
            <Plus size={16} /> Add New Karigar
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Add your artisans (karigars) here. Once added, they can be assigned specific garments in Design Master (BOM), allocated order line items, and accessed via their dedicated mobile 3-step interface.
        </p>
      </div>

      {successMsg && (
        <div style={{ background: '#d1fae5', color: '#065f46', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600' }}>
          <CheckCircle size={18} /> {successMsg}
        </div>
      )}

      {/* Karigars Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
        {karigars.length === 0 ? (
          <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem 1rem' }}>
            <Users size={48} color="var(--text-muted)" style={{ marginBottom: '0.5rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Karigars Added Yet</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
              Click "+ Add New Karigar" to register your artisans into the software.
            </p>
            <button className="btn btn-primary" onClick={() => { setShowModal(true); setError(''); }}>
              <Plus size={16} /> Add Your First Karigar
            </button>
          </div>
        ) : (
          karigars.map((k) => (
            <div key={k.karigar_id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main)' }}>{k.name}</h3>
                  <span className="badge badge-issued" style={{ marginTop: '0.25rem' }}>
                    Artisan ID: #{k.karigar_id}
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

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', fontSize: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                  <Phone size={14} color="var(--primary)" />
                  <span>Phone: <strong style={{ color: 'var(--text-main)' }}>{k.contact_number || k.phone || 'N/A'}</strong></span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}>
                  <Briefcase size={14} color="var(--accent)" />
                  <span>Status: <strong style={{ color: '#10b981' }}>Active Artisan</strong></span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Karigar Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Add New Karigar (Artisan)</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <form onSubmit={handleAddKarigar}>
              <div className="form-group">
                <label className="form-label">Karigar Full Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Vibhor Sharma, Rashid Khan, Mirdul Das"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Contact / Phone Number *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. +91 98765 43210"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.25rem' }}>
                  Used for karigar identification and mobile SMS/OTP login.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Adding Karigar...' : 'Save Karigar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
