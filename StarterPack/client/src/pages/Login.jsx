import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Input from '../components/Input';
import Button from '../components/Button';
import Card from '../components/Card';

const Login = () => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      setError('Please fill in all fields.');
      return;
    }

    setIsSubmitting(true);
    const result = await login(formData.email, formData.password);
    setIsSubmitting(false);

    if (result.success) {
      // Send each role to its dedicated landing dashboard
      const target = result.user?.role === 'admin' ? '/admin' : '/home';
      navigate(target);
    } else {
      setError(result.message || 'Invalid email or password.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="text-center mb-8">
          <Link to="/home" className="inline-flex items-center space-x-3 mb-3">
            <img
              src="/logo.png"
              alt="Sinma logo"
              className="w-12 h-12 rounded-xl object-cover border border-[#EFE3D6] dark:border-slate-700 shadow-lg shrink-0"
            />
            <div className="text-left">
              <span className="text-2xl font-extrabold text-[#15132B] dark:text-white tracking-tight block leading-tight">
                Sinma
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[#4B4A63] dark:text-slate-300 block">
                BOOK &bull; WATCH &bull; ENJOY
              </span>
            </div>
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">
            Welcome Back
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Sign in to access your watchlist, seat bookings &amp; recommendations
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <Input
              label="Email Address"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="name@domain.com"
              required
            />

            <Input
              label="Password"
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••"
              required
            />

            <Button
              type="submit"
              className="w-full py-2.5 mt-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          {/* Quick Demo Account Fillers */}
          <div className="mt-6 pt-4 border-t border-slate-800 space-y-2">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold text-center">
              Quick Demo Credentials
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormData({ email: 'alex@cinevault.com', password: 'User@123' })}
                className="text-xs px-3 py-2 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-slate-300 transition-colors"
              >
                Demo User
              </button>
              <button
                type="button"
                onClick={() => setFormData({ email: 'admin@cinevault.com', password: 'Admin@123' })}
                className="text-xs px-3 py-2 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 transition-colors"
              >
                Demo Admin
              </button>
            </div>
          </div>
        </Card>

        <p className="text-center text-sm text-slate-400 mt-6">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300 hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
