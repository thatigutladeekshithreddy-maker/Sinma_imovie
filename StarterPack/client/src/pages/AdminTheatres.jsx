import React, { useState, useEffect } from 'react';
import { Plus, Edit3, Trash2, Building2, X } from 'lucide-react';
import { theatreService } from '../services/theatreService';
import DashboardLayout from '../layouts/DashboardLayout';
import Table from '../components/Table';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchBar from '../components/SearchBar';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import { formatINR } from '../utils/formatCurrency';

const ALL_FORMATS = ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'];

const PRESET_200 = [
  { name: 'Silver', type: 'standard', rows: 4, seatsPerRow: 20, price: 150 },
  { name: 'Gold', type: 'standard', rows: 5, seatsPerRow: 20, price: 250 },
  { name: 'Couple', type: 'couple', rows: 1, seatsPerRow: 10, price: 600 }
];

const PRESET_300 = [
  { name: 'Silver', type: 'standard', rows: 6, seatsPerRow: 20, price: 150 },
  { name: 'Gold', type: 'standard', rows: 7, seatsPerRow: 20, price: 250 },
  { name: 'Couple', type: 'couple', rows: 2, seatsPerRow: 10, price: 600 }
];

const EMPTY_FORM = {
  name: '',
  city: '',
  location: '',
  screenName: 'Screen 1',
  formats: ['2D', 'IMAX'],
  showtimes: '10:30 AM, 02:15 PM, 06:00 PM, 09:30 PM',
  sections: PRESET_200.map((s) => ({ ...s })),
  isActive: true
};

const computeCapacity = (sections) =>
  sections.reduce((sum, sec) => {
    const rows = Math.max(parseInt(sec.rows, 10) || 0, 0);
    const cols = Math.max(parseInt(sec.seatsPerRow, 10) || 0, 0);
    return sum + rows * cols * (sec.type === 'couple' ? 2 : 1);
  }, 0);

const AdminTheatres = () => {
  const [theatres, setTheatres] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [theatreToDelete, setTheatreToDelete] = useState(null);

  const loadTheatres = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await theatreService.getTheatres(
        search.trim() ? { search: search.trim() } : {}
      );
      setTheatres(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load theatres.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTheatres();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      sections: PRESET_200.map((s) => ({ ...s }))
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (t) => {
    setEditingId(t._id);
    setForm({
      name: t.name || '',
      city: t.city || '',
      location: t.location || '',
      screenName: t.screenName || '',
      formats: t.formats?.length > 0 ? t.formats : ['2D'],
      showtimes: (t.showtimes || []).join(', '),
      sections: (t.sections || PRESET_200).map((s) => ({
        name: s.name,
        type: s.type || 'standard',
        rows: s.rows,
        seatsPerRow: s.seatsPerRow,
        price: s.price
      })),
      isActive: Boolean(t.isActive)
    });
    setFormError('');
    setModalOpen(true);
  };

  const toggleFormat = (fmt) => {
    setForm((prev) => ({
      ...prev,
      formats: prev.formats.includes(fmt)
        ? prev.formats.filter((f) => f !== fmt)
        : [...prev.formats, fmt]
    }));
  };

  const updateSection = (idx, field, value) => {
    setForm((prev) => {
      const updated = [...prev.sections];
      updated[idx] = { ...updated[idx], [field]: value };
      return { ...prev, sections: updated };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');

    if (form.formats.length === 0) {
      setFormError('Please select at least one screening format.');
      return;
    }
    if (form.sections.length === 0) {
      setFormError('Please add at least one seat section.');
      return;
    }

    const showtimesArr = form.showtimes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (showtimesArr.length === 0) {
      setFormError('Please provide at least one showtime.');
      return;
    }

    const payload = {
      name: form.name,
      city: form.city,
      location: form.location,
      screenName: form.screenName,
      formats: form.formats,
      showtimes: showtimesArr,
      sections: form.sections.map((s) => ({
        name: s.name,
        type: s.type,
        rows: Number(s.rows),
        seatsPerRow: Number(s.seatsPerRow),
        price: Number(s.price)
      })),
      isActive: form.isActive
    };

    setSaving(true);
    try {
      if (editingId) {
        await theatreService.updateTheatre(editingId, payload);
      } else {
        await theatreService.createTheatre(payload);
      }
      setModalOpen(false);
      await loadTheatres();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save theatre.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!theatreToDelete) return;
    try {
      await theatreService.deleteTheatre(theatreToDelete._id);
      setTheatreToDelete(null);
      await loadTheatres();
    } catch (err) {
      setTheatreToDelete(null);
      setError(err.response?.data?.message || 'Could not delete theatre.');
    }
  };

  const liveCapacity = computeCapacity(form.sections);

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Manage Theatres
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Configure cinemas, screens, formats, showtimes, and custom Silver/Gold/Couple seat layouts.
            </p>
          </div>
          <Button onClick={openCreateModal} className="flex items-center space-x-2 self-start">
            <Plus size={16} />
            <span>Add Theatre</span>
          </Button>
        </div>

        <SearchBar
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onSearch={loadTheatres}
          placeholder="Search theatres by name, city, location..."
          className="max-w-md"
        />

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : theatres.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No theatres configured"
            description="Add a theatre with Silver, Gold, and Couple sections to schedule movies."
            actionText="Add Theatre"
            onAction={openCreateModal}
          />
        ) : (
          <Table
            headers={['Theatre & Screen', 'City & Location', 'Formats', 'Layout & Capacity', 'Showtimes', 'Actions']}
            data={theatres}
            renderRow={(t) => (
              <tr key={t._id} className="hover:bg-slate-800/30 transition-colors">
                <td className="px-6 py-4">
                  <p className="text-sm font-bold text-slate-100">{t.name}</p>
                  <p className="text-xs text-indigo-300">{t.screenName}</p>
                  <Badge variant={t.isActive ? 'success' : 'secondary'} className="mt-1 text-[10px]">
                    {t.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>
                <td className="px-6 py-4">
                  <p className="text-sm font-semibold text-slate-200">{t.city}</p>
                  <p className="text-xs text-slate-400">{t.location}</p>
                </td>
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-1 max-w-[160px]">
                    {(t.formats || []).map((f) => (
                      <Badge key={f} variant="info" className="text-[10px]">{f}</Badge>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4 space-y-1">
                  <span className="text-sm font-extrabold text-emerald-400 block">
                    {t.totalCapacity} seats
                  </span>
                  <div className="text-[11px] text-slate-400 space-y-0.5">
                    {(t.sections || []).map((sec) => (
                      <div key={sec.name}>
                        {sec.name}: {sec.rows}x{sec.seatsPerRow} ({formatINR(sec.price)}
                        {sec.type === 'couple' ? '/sofa' : ''})
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-1 max-w-[170px]">
                    {(t.showtimes || []).map((st) => (
                      <Badge key={st} variant="secondary" className="text-[10px]">{st}</Badge>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-2">
                    <Button variant="secondary" size="sm" onClick={() => openEditModal(t)}>
                      <Edit3 size={14} />
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setTheatreToDelete(t)}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          />
        )}
      </div>

      {/* Add / Edit Theatre Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Theatre & Seat Layout' : 'Add New Theatre'}
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {formError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Theatre Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. PVR Cinemas"
              required
            />
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="e.g. Kadapa"
              required
            />
            <Input
              label="Location / Address"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Seven Roads Circle, Kadapa"
              required
            />
            <Input
              label="Screen Name"
              value={form.screenName}
              onChange={(e) => setForm({ ...form, screenName: e.target.value })}
              placeholder="e.g. Screen 1 - IMAX Laser"
              required
            />
          </div>

          <Input
            label="Default Showtimes (comma-separated)"
            value={form.showtimes}
            onChange={(e) => setForm({ ...form, showtimes: e.target.value })}
            placeholder="10:30 AM, 02:15 PM, 06:00 PM, 09:30 PM"
            required
          />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Supported Screening Formats *
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_FORMATS.map((fmt) => {
                const active = form.formats.includes(fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleFormat(fmt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      active
                        ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seat Sections Layout Builder */}
          <div className="space-y-3 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                  Seat Sections &amp; Pricing
                </label>
                <span className="text-xs text-emerald-400 font-bold">
                  Calculated Total Capacity: {liveCapacity} seats
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setForm((p) => ({ ...p, sections: PRESET_200.map((s) => ({ ...s })) }))}
                >
                  200 Cap Preset
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setForm((p) => ({ ...p, sections: PRESET_300.map((s) => ({ ...s })) }))}
                >
                  300 Cap Preset
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      sections: [
                        ...p.sections,
                        { name: 'Standard', type: 'standard', rows: 2, seatsPerRow: 10, price: 150 }
                      ]
                    }))
                  }
                >
                  + Add Section
                </Button>
              </div>
            </div>

            <div className="space-y-2.5">
              {form.sections.map((sec, idx) => {
                const secCap =
                  (parseInt(sec.rows, 10) || 0) *
                  (parseInt(sec.seatsPerRow, 10) || 0) *
                  (sec.type === 'couple' ? 2 : 1);

                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-slate-900/60 p-3 rounded-xl border border-slate-800"
                  >
                    <div className="sm:col-span-3">
                      <Input
                        label="Section"
                        value={sec.name}
                        onChange={(e) => updateSection(idx, 'name', e.target.value)}
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Select
                        label="Unit Type"
                        value={sec.type}
                        onChange={(e) => updateSection(idx, 'type', e.target.value)}
                        options={[
                          { value: 'standard', label: 'Standard (1)' },
                          { value: 'couple', label: 'Couple Sofa (2)' }
                        ]}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Rows"
                        type="number"
                        min="1"
                        value={sec.rows}
                        onChange={(e) => updateSection(idx, 'rows', e.target.value)}
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label={sec.type === 'couple' ? 'Sofas/Row' : 'Seats/Row'}
                        type="number"
                        min="1"
                        value={sec.seatsPerRow}
                        onChange={(e) => updateSection(idx, 'seatsPerRow', e.target.value)}
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Price (₹)"
                        type="number"
                        min="1"
                        value={sec.price}
                        onChange={(e) => updateSection(idx, 'price', e.target.value)}
                        required
                      />
                    </div>
                    <div className="sm:col-span-1 flex items-center justify-between sm:justify-center pb-1.5 gap-2">
                      <span className="text-[11px] text-slate-400 sm:hidden">{secCap} cap</span>
                      {form.sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              sections: p.sections.filter((_, i) => i !== idx)
                            }))
                          }
                          className="p-1.5 text-slate-400 hover:text-red-400"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="rounded border-slate-600 bg-slate-800 text-indigo-600"
            />
            <span>Theatre Active (available for movie scheduling &amp; booking)</span>
          </label>

          <div className="flex justify-end space-x-3 pt-4 border-t border-slate-800">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Theatre' : 'Create Theatre'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(theatreToDelete)}
        title="Delete Theatre?"
        message={`Delete "${theatreToDelete?.name}, ${theatreToDelete?.city}"? Theatres with upcoming confirmed bookings cannot be deleted.`}
        confirmText="Delete Theatre"
        onConfirm={handleDelete}
        onCancel={() => setTheatreToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default AdminTheatres;
