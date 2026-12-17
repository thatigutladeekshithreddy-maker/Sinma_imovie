import React, { useState, useEffect } from 'react';
import { Edit3, Trash2, Users } from 'lucide-react';
import { userService } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import Table from '../components/Table';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchBar from '../components/SearchBar';
import Select from '../components/Select';
import Pagination from '../components/Pagination';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';

const AdminUsers = () => {
  const { user: currentUser } = useAuth();

  const [usersData, setUsersData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingUser, setEditingUser] = useState(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('user');
  const [editActive, setEditActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [userToDelete, setUserToDelete] = useState(null);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      const res = await userService.getUsers(params);
      setUsersData(res.data || { items: [], total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [page, roleFilter]);

  const openEditModal = (u) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditActive(Boolean(u.isActive));
    setFormError('');
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setFormError('');
    try {
      await userService.updateUser(editingUser._id, {
        name: editName,
        role: editRole,
        isActive: editActive
      });
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      await userService.deleteUser(userToDelete._id);
      setUserToDelete(null);
      await loadUsers();
    } catch (err) {
      setUserToDelete(null);
      setError(err.response?.data?.message || 'Could not delete user.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
            Manage Users
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect user accounts, roles, genre interests, and active statuses.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8">
            <SearchBar
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={() => {
                setPage(1);
                loadUsers();
              }}
              placeholder="Search users by name or email..."
            />
          </div>
          <div className="md:col-span-4">
            <Select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              placeholder="All Roles"
              options={[
                { value: 'user', label: 'Users' },
                { value: 'admin', label: 'Admins' }
              ]}
            />
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : usersData.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users found"
            description="No user accounts match your current search or role filter."
          />
        ) : (
          <>
            <Table
              headers={['Name', 'Email', 'Role', 'Status', 'Interests', 'Actions']}
              data={usersData.items}
              renderRow={(u) => {
                const isSelf = currentUser?._id === u._id;
                return (
                  <tr key={u._id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-4 text-sm font-bold text-slate-100">
                      {u.name} {isSelf && <span className="text-xs text-indigo-400">(You)</span>}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300">{u.email}</td>
                    <td className="px-6 py-4">
                      <Badge variant={u.role === 'admin' ? 'warning' : 'primary'} className="uppercase">
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={u.isActive ? 'success' : 'danger'}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {(u.interests || []).length > 0 ? (
                          u.interests.map((cat) => (
                            <Badge key={cat._id} variant="secondary" className="text-[10px]">
                              {cat.name}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-slate-500">None selected</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        <Button variant="secondary" size="sm" onClick={() => openEditModal(u)}>
                          <Edit3 size={14} />
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => setUserToDelete(u)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              }}
            />

            <Pagination
              currentPage={usersData.page}
              totalPages={usersData.pages}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </div>

      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit User — ${editingUser?.email || ''}`}
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {formError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {formError}
            </div>
          )}

          <Input
            label="Full Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />

          <Select
            label="Role"
            value={editRole}
            onChange={(e) => setEditRole(e.target.value)}
            options={[
              { value: 'user', label: 'User' },
              { value: 'admin', label: 'Admin' }
            ]}
            required
          />

          <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-indigo-600"
            />
            <span>Account Active (can log in)</span>
          </label>

          <div className="flex justify-end space-x-3 pt-2">
            <Button variant="outline" size="sm" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Update User'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(userToDelete)}
        title="Delete User Account?"
        message={`Permanently delete "${userToDelete?.name}" (${userToDelete?.email}) and all their watchlists, reviews, and bookings?`}
        confirmText="Delete User"
        onConfirm={handleDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default AdminUsers;
