import React, { useState, useEffect } from 'react';
import { Sparkles, Check, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { categoryService } from '../services/categoryService';
import { userService } from '../services/userService';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Loader from '../components/Loader';

const Profile = () => {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setName(user?.name || '');
    const ids = (user?.interests || []).map((c) => (typeof c === 'object' ? c._id : c));
    setSelectedInterests(ids);
  }, [user]);

  useEffect(() => {
    const loadCategories = async () => {
      try {
        const res = await categoryService.getCategories({ activeOnly: true });
        setCategories(res.data || []);
      } catch (err) {
        setError('Could not load genre list.');
      } finally {
        setLoading(false);
      }
    };
    loadCategories();
  }, []);

  const toggleInterest = (catId) => {
    setSelectedInterests((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
    setMessage('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await userService.updateMyProfile({
        name,
        interests: selectedInterests
      });
      updateUser(res.data);
      setMessage('Profile & genre interests updated! Your recommendations are now tailored.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-3xl mx-auto animate-fade-in-up">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
            My Account &amp; Preferences
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your personal profile and pick favorite genres for personalized movie recommendations.
          </p>
        </div>

        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-800">
            <div className="flex items-center space-x-4">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300 text-2xl font-extrabold">
                {user?.name ? user.name[0].toUpperCase() : 'U'}
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-lg font-bold text-slate-100">{user?.name}</h3>
                  <Badge variant={user?.role === 'admin' ? 'warning' : 'primary'} className="uppercase">
                    {user?.role}
                  </Badge>
                </div>
                <p className="text-sm text-slate-400">{user?.email}</p>
              </div>
            </div>

            {user?.createdAt && (
              <div className="text-xs text-slate-400">
                Member since{' '}
                <span className="text-slate-200 font-semibold">
                  {new Date(user.createdAt).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })}
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleSave} className="pt-6 space-y-6">
            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                {error}
              </div>
            )}
            {message && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs px-4 py-3 rounded-lg">
                {message}
              </div>
            )}

            <Input
              label="Display Name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <div>
              <label className="flex items-center space-x-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                <Sparkles size={14} className="text-indigo-400" />
                <span>Favorite Genres (Powers Recommendations)</span>
              </label>

              {loading ? (
                <div className="py-6">
                  <Loader size="sm" />
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  {categories.map((cat) => {
                    const active = selectedInterests.includes(cat._id);
                    return (
                      <button
                        key={cat._id}
                        type="button"
                        onClick={() => toggleInterest(cat._id)}
                        className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all duration-200 ${
                          active
                            ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200 shadow-md shadow-indigo-500/15'
                            : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                        }`}
                      >
                        {active && <Check size={13} className="text-indigo-300" />}
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving} className="flex items-center space-x-2">
                <Save size={15} />
                <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Profile;
