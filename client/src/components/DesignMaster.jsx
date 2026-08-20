import React, { useState, useEffect, useRef } from 'react';
import { Plus, Edit2, Trash2, Layers, UploadCloud, Image, X, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

export default function DesignMaster({ karigars = [], stockItems = [] }) {
  const [designs, setDesigns] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingDesign, setEditingDesign] = useState(null);

  // Form State
  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef(null);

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
      if (isSupabaseConfigured) {
        const { data, error: sbError } = await supabase
          .from('designs')
          .select('*, design_items(*, karigars(name))')
          .order('design_id', { ascending: false });

        if (sbError) throw sbError;
        if (data) {
          const formatted = data.map(d => ({
            ...d,
            items: (d.design_items || []).map(di => ({
              ...di,
              karigar_name: di.karigars ? di.karigars.name : 'Unassigned'
            }))
          }));
          setDesigns(formatted);
        }
      }
    } catch (err) {
      console.error('Error fetching designs:', err);
    }
  };

  useEffect(() => {
    fetchDesigns();
  }, []);

  // Handle local image file selection & upload
  const handleImageFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      return setError('Please select a valid image file (PNG, JPG, JPEG, WEBP)');
    }

    // Set immediate preview
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(reader.result);
      // Fallback base64 URL
      if (!photoUrl) setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);

    // Try uploading to Supabase Storage
    if (isSupabaseConfigured) {
      try {
        setUploadingImage(true);
        const fileExt = file.name.split('.').pop();
        const fileName = `design_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
        const filePath = `designs/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('ethnicwear-assets')
          .upload(filePath, file, { cacheControl: '3600', upsert: true });

        if (!uploadError) {
          const { data: publicUrlData } = supabase.storage
            .from('ethnicwear-assets')
            .getPublicUrl(filePath);

          if (publicUrlData?.publicUrl) {
            setPhotoUrl(publicUrlData.publicUrl);
          }
        }
      } catch (err) {
        console.warn('Storage upload note (using base64 preview):', err);
      } finally {
        setUploadingImage(false);
      }
    }
  };

  const openCreateModal = () => {
    setEditingDesign(null);
    setName('');
    setPhotoUrl('');
    setImagePreview('');
    setItems([
      {
        item_name: 'Kurti',
        assigned_karigar_id: karigars[0]?.karigar_id || '',
        fabric_type: stockItems[0]?.name || '',
        fabric_qty_per_piece: 2.5,
        lace_type: stockItems.find(s => s.name?.toLowerCase().includes('lace'))?.name || 'Cotton Crochet Lace',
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
    setImagePreview(design.photo_url || '');
    setItems(design.items.map(i => ({
      design_item_id: i.design_item_id,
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
      return setError('Please complete item breakdown and fabric details for all components');
    }

    setLoading(true);
    setError('');

    try {
      if (isSupabaseConfigured) {
        if (editingDesign) {
          // Update design header
          const { error: dErr } = await supabase
            .from('designs')
            .update({ name: name.trim(), photo_url: photoUrl || imagePreview })
            .eq('design_id', editingDesign.design_id);
          if (dErr) throw dErr;

          // Delete old items and re-insert
          await supabase.from('design_items').delete().eq('design_id', editingDesign.design_id);

          const itemsToInsert = items.map(item => ({
            design_id: editingDesign.design_id,
            item_name: item.item_name,
            assigned_karigar_id: item.assigned_karigar_id ? parseInt(item.assigned_karigar_id) : null,
            fabric_type: item.fabric_type,
            fabric_qty_per_piece: parseFloat(item.fabric_qty_per_piece),
            lace_type: item.lace_type || null,
            lace_qty_per_piece: parseFloat(item.lace_qty_per_piece) || 0,
            other_trims: item.other_trims || null
          }));

          const { error: diErr } = await supabase.from('design_items').insert(itemsToInsert);
          if (diErr) throw diErr;
        } else {
          // Create new design header
          const { data: newD, error: dErr } = await supabase
            .from('designs')
            .insert([{ name: name.trim(), photo_url: photoUrl || imagePreview }])
            .select()
            .single();

          if (dErr) throw dErr;

          // Insert items
          const itemsToInsert = items.map(item => ({
            design_id: newD.design_id,
            item_name: item.item_name,
            assigned_karigar_id: item.assigned_karigar_id ? parseInt(item.assigned_karigar_id) : null,
            fabric_type: item.fabric_type,
            fabric_qty_per_piece: parseFloat(item.fabric_qty_per_piece),
            lace_type: item.lace_type || null,
            lace_qty_per_piece: parseFloat(item.lace_qty_per_piece) || 0,
            other_trims: item.other_trims || null
          }));

          const { error: diErr } = await supabase.from('design_items').insert(itemsToInsert);
          if (diErr) throw diErr;
        }
      }

      setShowModal(false);
      fetchDesigns();
    } catch (err) {
      setError(err.message || 'Failed to save design');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteDesign = async (designId, designName) => {
    if (!window.confirm(`Are you sure you want to delete design "${designName}"?`)) return;
    try {
      if (isSupabaseConfigured) {
        await supabase.from('designs').delete().eq('design_id', designId);
      }
      fetchDesigns();
    } catch (err) {
      alert(`Could not delete design: ${err.message}`);
    }
  };

  return (
    <div>
      {/* Header Card */}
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
          Define garment components, assigned karigars, per-piece fabric consumption, and upload design reference photos from your computer or phone.
        </p>
      </div>

      {/* Designs Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
        {designs.length === 0 ? (
          <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem 1rem' }}>
            <Layers size={48} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>No Designs Created Yet</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
              Click "+ Create New Design" to upload a design photo and define component BOMs.
            </p>
            <button className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} /> Create Your First Design
            </button>
          </div>
        ) : (
          designs.map((design) => (
            <div key={design.design_id} className="card" style={{ display: 'flex', flexDirection: 'column', marginBottom: 0 }}>
              <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                <div style={{
                  width: '90px',
                  height: '110px',
                  borderRadius: '0.625rem',
                  border: '1px solid var(--border)',
                  overflow: 'hidden',
                  background: '#f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  {design.photo_url ? (
                    <img
                      src={design.photo_url}
                      alt={design.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : (
                    <Image color="#94a3b8" size={32} />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-main)', wordBreak: 'break-word' }}>
                    {design.name}
                  </h3>
                  <span className="badge badge-issued" style={{ marginTop: '0.35rem' }}>
                    {design.items?.length || 0} Component(s)
                  </span>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                    ID: #{design.design_id} | Created: {design.created_date || 'Recent'}
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.65rem' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => openEditModal(design)}>
                      <Edit2 size={12} /> Edit BOM
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteDesign(design.design_id, design.name)}
                      title="Delete Design"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Component breakdown table */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginTop: 'auto' }}>
                <h4 style={{ fontSize: '0.775rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                  Garment Components & Karigars
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {design.items?.map((item, idx) => (
                    <div key={idx} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', background: '#f8fafc', padding: '0.35rem 0.6rem', borderRadius: '0.375rem', border: '1px solid #f1f5f9' }}>
                      <span><strong>{item.item_name}</strong> ({item.fabric_type} • {item.fabric_qty_per_piece}m)</span>
                      <span style={{ color: 'var(--primary)', fontWeight: '600' }}>{item.karigar_name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create / Edit Design Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '750px' }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingDesign ? 'Edit Design BOM' : 'Create New Design (BOM)'}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>

            {error && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {/* Design Name */}
              <div className="form-group">
                <label className="form-label">Design Name / Code *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. DES-101 (3-Piece Anarkali Suit Set)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              {/* Local Machine Photo Upload */}
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <UploadCloud size={16} color="var(--primary)" /> Upload Design Photo (From Computer / Phone)
                </label>

                <div style={{
                  border: '2px dashed var(--border)',
                  borderRadius: '0.75rem',
                  padding: '1.25rem',
                  textAlign: 'center',
                  background: '#fafafa',
                  cursor: 'pointer',
                  position: 'relative'
                }} onClick={() => fileInputRef.current?.click()}>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleImageFileSelect}
                  />

                  {imagePreview ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                      <img
                        src={imagePreview}
                        alt="Preview"
                        style={{ width: '120px', height: '140px', objectFit: 'cover', borderRadius: '0.5rem', border: '1px solid var(--border)' }}
                      />
                      <div style={{ textAlign: 'left' }}>
                        <div style={{ fontSize: '0.9rem', fontWeight: '700', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <CheckCircle size={16} /> Photo Selected Successfully
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                          {uploadingImage ? 'Uploading to cloud storage...' : 'Click here to choose a different photo from your machine'}
                        </p>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: '0.5rem' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setImagePreview('');
                            setPhotoUrl('');
                          }}
                        >
                          <X size={12} /> Remove Photo
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <UploadCloud size={36} color="var(--primary)" style={{ margin: '0 auto 0.5rem auto' }} />
                      <div style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-main)' }}>
                        Click to browse & upload photo from your device
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Supports JPG, PNG, WEBP from your local computer/mobile gallery
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Garment Components Breakdown */}
              <div style={{ marginTop: '1.5rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: '800' }}>Garment Breakdown & Fabric Consumption (BOM)</h4>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                    <Plus size={14} /> Add Garment Component
                  </button>
                </div>

                {items.map((item, index) => (
                  <div key={index} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.625rem', border: '1px solid var(--border)', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <span style={{ fontWeight: '700', fontSize: '0.875rem' }}>Component #{index + 1}</span>
                      {items.length > 1 && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => removeItemRow(index)}>
                          <Trash2 size={12} /> Remove
                        </button>
                      )}
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Component Name *</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Kurti, Bottom, Dupatta"
                          value={item.item_name}
                          onChange={(e) => handleItemChange(index, 'item_name', e.target.value)}
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Assigned Karigar (Artisan)</label>
                        <select
                          className="form-select"
                          value={item.assigned_karigar_id}
                          onChange={(e) => handleItemChange(index, 'assigned_karigar_id', e.target.value)}
                        >
                          <option value="">-- Unassigned --</option>
                          {karigars.map(k => (
                            <option key={k.karigar_id} value={k.karigar_id}>
                              {k.name} ({k.contact_number || k.phone || 'Karigar'})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Fabric Material Type *</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Cambric Cotton 60x60, Rayon 14KG"
                          value={item.fabric_type}
                          onChange={(e) => handleItemChange(index, 'fabric_type', e.target.value)}
                          list="stock-fabric-options"
                          required
                        />
                        <datalist id="stock-fabric-options">
                          {stockItems.map(s => <option key={s.stock_item_id} value={s.name} />)}
                        </datalist>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Fabric Qty Per Piece (Meters) *</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.1"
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
                        <label className="form-label">Lace Type (Optional)</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Cotton Crochet Lace"
                          value={item.lace_type}
                          onChange={(e) => handleItemChange(index, 'lace_type', e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Lace Qty Per Piece (Meters)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="form-input"
                          placeholder="e.g. 1.5"
                          value={item.lace_qty_per_piece}
                          onChange={(e) => handleItemChange(index, 'lace_qty_per_piece', e.target.value)}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Other Trims / Accessories</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Fancy Wooden Buttons (4 pcs)"
                          value={item.other_trims}
                          onChange={(e) => handleItemChange(index, 'other_trims', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving Design...' : 'Save Design BOM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
