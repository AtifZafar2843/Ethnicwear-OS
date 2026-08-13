import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Package, Layers, Scissors, AlertCircle } from 'lucide-react';

export default function DesignMaster({ API_BASE, karigars, stockItems }) {
  const [designs, setDesigns] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingDesign, setEditingDesign] = useState(null);

  // Form State
  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [items, setItems] = useState([
    {
      item_name: 'Kurti',
      assigned_karigar_id: karigars[0]?.karigar_id || '',
      fabric_type: stockItems[0]?.name || '',
      fabric_qty_per_piece: 2.5,
      lace_type: 'Cotton Crochet Lace',
      lace_qty_per_piece: 1.5,
      other_trims: 'Fancy Buttons'
    }
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchDesigns = async () => {
    try {
      const res = await fetch(`${API_BASE}/designs`);
      const data = await res.json();
      setDesigns(data);
    } catch (err) {
      console.error('Error fetching designs:', err);
    }
  };

  useEffect(() => {
    fetchDesigns();
  }, []);

  const openCreateModal = () => {
    setEditingDesign(null);
    setName('');
    setPhotoUrl('https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80');
    setItems([
      {
        item_name: 'Kurti',
        assigned_karigar_id: karigars[0]?.karigar_id || '',
        fabric_type: stockItems[0]?.name || '',
        fabric_qty_per_piece: 2.5,
        lace_type: stockItems.find(s => s.name.includes('Lace'))?.name || '',
        lace_qty_per_piece: 1.5,
        other_trims: 'Buttons / Motif'
      }
    ]);
    setError('');
    setShowModal(true);
  };

  const openEditModal = (design) => {
    setEditingDesign(design);
    setName(design.name);
    setPhotoUrl(design.photo_url || '');
    setItems(design.items.map(i => ({
      item_name: i.item_name,
      assigned_karigar_id: i.assigned_karigar_id || '',
      fabric_type: i.fabric_type,
      fabric_qty_per_piece: i.fabric_qty_per_piece,
      lace_type: i.lace_type || '',
      lace_qty_per_piece: i.lace_qty_per_piece || 0,
      other_trims: i.other_trims || ''
    })));
    setError('');
    setShowModal(true);
  };

  const addItemRow = () => {
    setItems([
      ...items,
      {
        item_name: 'Bottom',
        assigned_karigar_id: karigars[0]?.karigar_id || '',
        fabric_type: stockItems[0]?.name || '',
        fabric_qty_per_piece: 2.0,
        lace_type: '',
        lace_qty_per_piece: 0,
        other_trims: ''
      }
    ]);
  };

  const removeItemRow = (index) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...items];
    updated[index][field] = value;
    setItems(updated);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Design name is required');
    if (items.some(i => !i.item_name || !i.fabric_type || !i.fabric_qty_per_piece)) {
      return setError('Please complete item breakdown and fabric details for all parts');
    }

    setLoading(true);
    setError('');

    try {
      const url = editingDesign ? `${API_BASE}/designs/${editingDesign.design_id}` : `${API_BASE}/designs`;
      const method = editingDesign ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, photo_url: photoUrl, items })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save design');

      setShowModal(false);
      fetchDesigns();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="card">
        <div className="card-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers color="var(--primary)" size={24} />
            <span>Design Master (Bill of Materials - BOM)</span>
          </div>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Create New Design
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          Define garment components, assigned karigars, and per-piece fabric/lace consumption. Per-piece consumption drives automatic Expected Pieces calculations and Kitting Checklists.
        </p>
      </div>

      {/* Designs Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1.5rem' }}>
        {designs.map((design) => (
          <div key={design.design_id} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
              <img
                src={design.photo_url || 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80'}
                alt={design.name}
                style={{ width: '90px', height: '110px', objectFit: 'cover', borderRadius: '0.5rem', border: '1px solid var(--border)' }}
              />
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-main)' }}>{design.name}</h3>
                <span className="badge badge-issued" style={{ marginTop: '0.35rem' }}>
                  {design.items.length} Component(s)
                </span>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                  Created: {design.created_date}
                </p>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: '0.5rem' }}
                  onClick={() => openEditModal(design)}
                >
                  <Edit2 size={12} /> Edit BOM
                </button>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginTop: 'auto' }}>
              <h4 style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                COMPONENTS & KARIGAR ASSIGNMENTS:
              </h4>
              {design.items.map((item, idx) => (
                <div key={idx} style={{ background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '0.375rem', marginBottom: '0.5rem', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '600' }}>
                    <span>{item.item_name}</span>
                    <span style={{ color: 'var(--primary)' }}>Karigar: {item.karigar_name}</span>
                  </div>
                  <div style={{ color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    📦 Fabric: <strong>{item.fabric_type}</strong> ({item.fabric_qty_per_piece}m / pc)
                  </div>
                  {item.lace_type && (
                    <div style={{ color: 'var(--text-muted)' }}>
                      🎀 Lace: {item.lace_type} ({item.lace_qty_per_piece}m / pc)
                    </div>
                  )}
                  {item.other_trims && (
                    <div style={{ color: 'var(--text-muted)' }}>
                      🧵 Trims: {item.other_trims}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Design Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '750px' }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingDesign ? 'Edit Design Master (BOM)' : 'Create New Design (BOM)'}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Design Name / Code *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. DES-103 (Gota Patti Suit)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Design Photo URL</label>
                <input
                  type="url"
                  className="form-input"
                  placeholder="https://example.com/photo.jpg"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                />
              </div>

              <div style={{ margin: '1.25rem 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-main)' }}>
                    Item Breakdown & Multi-Karigar Assignments
                  </h4>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                    <Plus size={14} /> Add Item Component
                  </button>
                </div>

                {items.map((item, index) => (
                  <div key={index} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--border)', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <span style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--primary)' }}>Component #{index + 1}</span>
                      {items.length > 1 && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => removeItemRow(index)}>
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Component Name</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Kurti, Bottom, Dupatta..."
                          value={item.item_name}
                          onChange={(e) => handleItemChange(index, 'item_name', e.target.value)}
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Assigned Karigar</label>
                        <select
                          className="form-select"
                          value={item.assigned_karigar_id}
                          onChange={(e) => handleItemChange(index, 'assigned_karigar_id', e.target.value)}
                        >
                          {karigars.map(k => (
                            <option key={k.karigar_id} value={k.karigar_id}>{k.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Fabric Type</label>
                        <select
                          className="form-select"
                          value={item.fabric_type}
                          onChange={(e) => handleItemChange(index, 'fabric_type', e.target.value)}
                          required
                        >
                          {stockItems.map(s => (
                            <option key={s.stock_item_id} value={s.name}>{s.name} ({s.unit})</option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Fabric Qty Per Piece (meters)</label>
                        <input
                          type="number"
                          step="0.1"
                          className="form-input"
                          placeholder="e.g. 2.5"
                          value={item.fabric_qty_per_piece}
                          onChange={(e) => handleItemChange(index, 'fabric_qty_per_piece', e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Lace/Trim Type (Optional)</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Cotton Lace"
                          value={item.lace_type}
                          onChange={(e) => handleItemChange(index, 'lace_type', e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Lace Qty Per Piece (meters)</label>
                        <input
                          type="number"
                          step="0.1"
                          className="form-input"
                          placeholder="e.g. 1.5"
                          value={item.lace_qty_per_piece}
                          onChange={(e) => handleItemChange(index, 'lace_qty_per_piece', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Other Trims / Accessories Notes</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. Buttons (4 pcs), Elastic 1m"
                        value={item.other_trims}
                        onChange={(e) => handleItemChange(index, 'other_trims', e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving...' : editingDesign ? 'Update Design' : 'Save Design BOM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
