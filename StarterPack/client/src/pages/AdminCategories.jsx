import React, { useState, useEffect } from 'react';
import { Plus, Edit3, Trash2, Tags } from 'lucide-react';
import { categoryService } from '../services/categoryService';
import DashboardLayout from '../layouts/DashboardLayout';
import Table from '../components/Table';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchBar from '../components/SearchBar';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import Textarea from '../components/Textarea';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';

const AdminCategories = () => {
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [categoryToDelete, setCategoryToDelete] = useState(null);

  const loadCategories = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await categoryService.getCategories(
        search.trim() ? { search: search.trim() } : {}
      );
      setCategories(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load categories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setIsActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (cat) => {
    setEditingId(cat._id);
    setName(cat.name);
    setDescription(cat.description || '');
    setIsActive(Boolean(cat.isActive));
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = { name, description, isActive };
      if (editingId) {
        await categoryService.updateCategory(editingId, payload);
      } else {
        await categoryService.createCategory(payload);
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;
    try {
      await categoryService.deleteCategory(categoryToDelete._id);
      setCategoryToDelete(null);
      await loadCategories();
    } catch (err) {
      setCategoryToDelete(null);
      setError(err.response?.data?.message || 'Could not delete category.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Manage Categories
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Organize movie genres used across browsing, filtering, and recommendations.
            </p>
          </div>
          <Button onClick={openCreateModal} className="flex items-center space-x-2 self-start">
            <Plus size={16} />
            <span>Add Category</span>
          </Button>
        </div>

        <SearchBar
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onSearch={loadCategories}
          placeholder="Search genres..."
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
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="No categories found"
            description="Create a genre category such as Action, Comedy, Romance, Thriller, or Horror."
            actionText="Add Category"
            onAction={openCreateModal}
          />
        ) : (
          <Table
            headers={['Name', 'Slug', 'Movies', 'Status', 'Description', 'Actions']}
            data={categories}
            renderRow={(cat) => (
              <tr key={cat._id} className="hover:bg-slate-800/30 transition-colors">
                <td className="px-6 py-4 text-sm font-bold text-slate-100">{cat.name}</td>
                <td className="px-6 py-4 text-xs font-mono text-slate-400">{cat.slug}</td>
                <td className="px-6 py-4">
                  <Badge variant="primary">{cat.movieCount || 0}</Badge>
                </td>
                <td className="px-6 py-4">
                  <Badge variant={cat.isActive ? 'success' : 'secondary'}>
                    {cat.isActive ? 'Active' : 'Hidden'}
                  </Badge>
                </td>
                <td className="px-6 py-4 text-xs text-slate-400 max-w-xs truncate">
                  {cat.description || '—'}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-2">
                    <Button variant="secondary" size="sm" onClick={() => openEditModal(cat)}>
                      <Edit3 size={14} />
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setCategoryToDelete(cat)}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          />
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {formError}
            </div>
          )}

          <Input
            label="Category Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sci-Fi"
            required
          />

          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description of this genre..."
            rows={3}
          />

          <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-indigo-600"
            />
            <span>Active (visible in public browsing)</span>
          </label>

          <div className="flex justify-end space-x-3 pt-2">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(categoryToDelete)}
        title="Delete Category?"
        message={`Delete "${categoryToDelete?.name}"? Categories currently assigned to movies cannot be deleted until reassigned.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        onCancel={() => setCategoryToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default AdminCategories;
