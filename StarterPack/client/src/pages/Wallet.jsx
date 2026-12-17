import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet as WalletIcon,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Ticket,
  Plus,
  CreditCard,
  RotateCcw
} from 'lucide-react';
import { walletService } from '../services/walletService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Modal from '../components/Modal';
import Input from '../components/Input';
import Table from '../components/Table';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import { formatINR } from '../utils/formatCurrency';

const QUICK_AMOUNTS = [200, 500, 1000];

const Wallet = () => {
  const navigate = useNavigate();
  const { updateWalletBalance } = useAuth();
  const [wallet, setWallet] = useState({ walletBalance: 0, transactions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Add Money Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('500');
  const [topUpError, setTopUpError] = useState('');
  const [processingTopUp, setProcessingTopUp] = useState(false);

  const loadWallet = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await walletService.getWallet();
      const data = res.data || { walletBalance: 0, transactions: [] };
      setWallet(data);
      updateWalletBalance(data.walletBalance ?? 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load wallet details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleOpenAddModal = () => {
    setTopUpAmount('500');
    setTopUpError('');
    setAddModalOpen(true);
  };

  const handleMockTopUpSubmit = async (e) => {
    e.preventDefault();
    const numeric = Number(topUpAmount);
    if (!Number.isFinite(numeric) || numeric < 1 || numeric > 10000) {
      setTopUpError('Please enter an amount between ₹1 and ₹10,000.');
      return;
    }

    setTopUpError('');
    setProcessingTopUp(true);
    try {
      const res = await walletService.addMoney(numeric);
      const newBalance = Number(res.data?.walletBalance) || 0;
      updateWalletBalance(newBalance);
      setAddModalOpen(false);
      setSuccessMsg(res.message || `${formatINR(numeric)} added to your wallet.`);
      await loadWallet();
    } catch (err) {
      setTopUpError(err.response?.data?.message || 'Payment failed. Please try again.');
    } finally {
      setProcessingTopUp(false);
    }
  };

  const stats = useMemo(() => {
    const txs = wallet.transactions || [];
    const isTopUp = (tx) =>
      tx.type === 'credit' && (tx.category === 'topup' || /^money added/i.test(tx.reason || ''));

    const totalAdded = txs
      .filter((t) => isTopUp(t))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const totalRefunds = txs
      .filter((t) => t.type === 'credit' && !isTopUp(t))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const totalDebited = txs
      .filter((t) => t.type === 'debit')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    return { totalAdded, totalRefunds, totalDebited };
  }, [wallet.transactions]);

  const parsedCustom = Number(topUpAmount);
  const displayTopUp = Number.isFinite(parsedCustom) && parsedCustom > 0 ? parsedCustom : 0;

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">My Wallet</h1>
            <p className="text-sm text-slate-400 mt-1">
              Add money, track instant ticket refunds, and pay seamlessly when booking movies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Button size="sm" onClick={handleOpenAddModal} className="gap-1.5">
              <Plus size={14} />
              <span>Add Money</span>
            </Button>
            <Button size="sm" variant="outline" onClick={loadWallet}>
              Refresh
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/home')} className="gap-1.5">
              <Ticket size={14} />
              <span>Book Tickets</span>
            </Button>
          </div>
        </div>

        {successMsg && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-3">
            <span>{successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg('')}
              className="text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadWallet}>Retry</Button>
          </div>
        ) : (
          <>
            {/* Wallet KPI Cards (Split Refunds vs Money Added) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass stat-card-lavender rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Available Balance
                  </p>
                  <p className="text-3xl font-extrabold text-slate-100 mt-1">
                    {formatINR(wallet.walletBalance || 0)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-400">
                  <WalletIcon size={24} />
                </div>
              </div>

              <div className="glass stat-card-mint rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Refunds
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-400 mt-1">
                    {formatINR(stats.totalRefunds)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-400">
                  <RotateCcw size={22} />
                </div>
              </div>

              <div className="glass stat-card-peach rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Money Added
                  </p>
                  <p className="text-2xl font-extrabold text-indigo-400 mt-1">
                    {formatINR(stats.totalAdded)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-400">
                  <ArrowDownLeft size={22} />
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Used for Bookings
                  </p>
                  <p className="text-2xl font-extrabold text-amber-400 mt-1">
                    {formatINR(stats.totalDebited)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/15 text-amber-400">
                  <ArrowUpRight size={22} />
                </div>
              </div>
            </div>

            {/* Transaction History */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-slate-100">Transaction History</h2>
                <span className="text-xs text-slate-400">
                  {(wallet.transactions || []).length} transaction(s)
                </span>
              </div>

              {(wallet.transactions || []).length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No wallet transactions yet"
                  description="Add money or receive automatic ticket refunds here to pay faster during checkout."
                  actionText="Add Money"
                  onAction={handleOpenAddModal}
                />
              ) : (
                <Table
                  headers={['Type', 'Amount', 'Reason', 'Booking', 'Date']}
                  data={wallet.transactions}
                  renderRow={(tx) => {
                    const isCredit = tx.type === 'credit';
                    return (
                      <tr key={tx._id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={isCredit ? 'success' : 'warning'} className="uppercase gap-1">
                            {isCredit ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                            {tx.type}
                          </Badge>
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm font-extrabold ${
                            isCredit ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {isCredit ? '+' : '-'} {formatINR(tx.amount)}
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-200 max-w-md">
                          {tx.reason}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400">
                          {tx.booking ? (
                            <div>
                              <span className="font-mono font-bold text-indigo-300 block">
                                {tx.booking.bookingId}
                              </span>
                              {tx.booking.movie?.title && (
                                <span className="text-slate-400">{tx.booking.movie.title}</span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400">
                          {new Date(tx.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                      </tr>
                    );
                  }}
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Add Money Mock Payment Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => !processingTopUp && setAddModalOpen(false)}
        title="Add Money to Sinma Wallet"
        size="sm"
      >
        <form onSubmit={handleMockTopUpSubmit} className="space-y-4">
          {topUpError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {topUpError}
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick Amounts
            </span>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_AMOUNTS.map((amt) => {
                const active = Number(topUpAmount) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setTopUpAmount(String(amt));
                      setTopUpError('');
                    }}
                    className={`py-2 px-3 rounded-xl text-sm font-bold border transition-all ${
                      active
                        ? 'btn-primary bg-indigo-600 border-indigo-400 text-white shadow-md'
                        : 'bg-slate-800/70 border-slate-700 text-slate-200 hover:border-indigo-500/50'
                    }`}
                  >
                    {formatINR(amt)}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Custom Amount (₹1 – ₹10,000)"
            type="number"
            min="1"
            max="10000"
            step="1"
            value={topUpAmount}
            onChange={(e) => {
              setTopUpAmount(e.target.value);
              setTopUpError('');
            }}
            placeholder="Enter amount in ₹"
            required
          />

          <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-400 flex items-center justify-between">
            <span>Mock Payment Summary</span>
            <span className="font-extrabold text-slate-100 text-sm">
              {formatINR(displayTopUp)}
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
            <Button
              variant="outline"
              onClick={() => setAddModalOpen(false)}
              disabled={processingTopUp}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={processingTopUp} className="gap-2">
              <CreditCard size={15} />
              <span>
                {processingTopUp
                  ? 'Processing Payment...'
                  : `Pay ${formatINR(displayTopUp)} & Add`}
              </span>
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};

export default Wallet;
