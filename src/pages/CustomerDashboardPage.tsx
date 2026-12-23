import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  Download,
  Eye,
  LogOut,
  MapPin,
  Navigation,
  Printer,
  Radio,
  Search,
  Ticket,
  TrainFront,
  Wallet,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { RailLoader } from '../components/RailLoader';
import type { Booking, CustomerStats, Station, User } from '../types';
import { formatCurrency, formatDateReadable, formatDuration, getTodayIso } from '../utils/format';
import { downloadBookingPdf } from '../utils/pdfTicket';

export const CustomerDashboardPage: React.FC = () => {
  const { user, loading: authLoading, logout, setUser } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'overview' | 'bookings' | 'profile'>('overview');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED' | 'WL' | 'RAC'>('ALL');
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState('');

  // View ticket modal
  const [viewTarget, setViewTarget] = useState<Booking | null>(null);

  // Cancel dialog
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('Change in travel plans');
  const [cancelling, setCancelling] = useState(false);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredStationCode, setPreferredStationCode] = useState('');
  const [idDocumentType, setIdDocumentType] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    setError('');
    try {
      const [dRes, bRes, sRes] = await Promise.all([
        api.get<{ stats: CustomerStats }>('/dashboard/customer'),
        api.get<{ bookings: Booking[] }>('/bookings/my'),
        api.get<{ stations: Station[] }>('/stations'),
      ]);
      setStats(dRes.data.stats);
      setBookings(bRes.data.bookings || []);
      setStations(sRes.data.stations || []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load your bookings right now.'));
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/login?redirect=/dashboard', { replace: true });
      return;
    }
    setFullName(user.fullName);
    setPhone(user.phone || '');
    setPreferredStationCode(user.preferredStationCode || '');
    setIdDocumentType(user.idDocumentType || '');
    loadData();
  }, [authLoading, user, navigate, loadData]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError('');
    try {
      const pnr = cancelTarget.pnr;
      await api.post(`/bookings/${cancelTarget.id}/cancel`, { reason: cancelReason });
      setCancelTarget(null);
      notify({
        title: 'Booking cancelled',
        description: `PNR ${pnr} was cancelled and seats were released to inventory.`,
        tone: 'success',
      });
      await loadData();
    } catch (err) {
      const msg = extractApiError(err, 'Could not cancel booking.');
      setError(msg);
      notify({ title: 'Cancellation failed', description: msg, tone: 'error' });
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage('');
    setError('');
    try {
      const res = await api.put<{ user: User }>('/auth/profile', {
        fullName,
        phone,
        preferredStationCode,
        idDocumentType,
      });
      setUser(res.data.user);
      setProfileMessage('Profile updated successfully.');
      notify({ title: 'Profile saved', description: 'Your travel preferences were updated.', tone: 'success' });
    } catch (err) {
      const msg = extractApiError(err, 'Unable to save profile changes.');
      setError(msg);
      notify({ title: 'Save failed', description: msg, tone: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDownloadPdf = (booking: Booking) => {
    downloadBookingPdf(booking);
    notify({ title: 'Ticket downloaded', description: `Saved PDF e-ticket for PNR ${booking.pnr}.`, tone: 'info' });
  };

  if (authLoading || !user) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <RailLoader label="Opening your passenger dashboard..." />
      </div>
    );
  }

  const todayStr = getTodayIso();

  const filteredBookings = bookings.filter((b) => {
    const cs = (b.currentStatus || '').toUpperCase();
    switch (statusFilter) {
      case 'UPCOMING':
        return b.status === 'CONFIRMED' && b.journeyDate >= todayStr && !cs.includes('WL') && !cs.includes('RAC');
      case 'COMPLETED':
        return b.status !== 'CANCELLED' && b.journeyDate < todayStr;
      case 'CANCELLED':
        return b.status === 'CANCELLED';
      case 'WL':
        return cs.includes('WL');
      case 'RAC':
        return cs.includes('RAC');
      default:
        return true;
    }
  });

  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Redesigned Railway Passenger Hero Banner */}
      <section className="rounded-2xl bg-[#0B1F3A] text-white border border-[#163663] overflow-hidden shadow-md">
        <div className="relative px-6 py-6 sm:px-8 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Subtle architectural railway track line motif */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-[0.07]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 36px)',
            }}
          />

          <div className="relative flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#1D4ED8] border border-blue-400/40 flex items-center justify-center font-display text-xl sm:text-2xl font-bold shrink-0">
              {initials || 'RR'}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDBA74]">
                Passenger Dashboard
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white truncate mt-0.5">
                {user.fullName}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                <span className="truncate">{user.email}</span>
                {user.preferredStationCode && (
                  <span className="inline-flex items-center gap-1 font-mono text-amber-200">
                    <MapPin className="w-3 h-3" />
                    Home: {user.preferredStationCode}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Primary Quick Actions */}
          <div className="relative flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/search"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Book Reserved
            </Link>
            <Link
              to="/unreserved"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
            >
              <Ticket className="w-4 h-4" />
              Unreserved
            </Link>
            <Link
              to="/tracker"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-100 bg-white/10 hover:bg-white/18 border border-white/15 rounded-lg transition-colors whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 text-[#FDBA74]" />
              Live Status
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:text-white bg-transparent hover:bg-white/10 border border-slate-500/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Integrated Crisp KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-700/80 border-t border-slate-700/80 bg-[#081A33]">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-300">Total Bookings</p>
              <p className="font-mono text-2xl font-bold text-white mt-0.5 tabular-nums">
                <AnimatedCounter value={stats?.totalBookings ?? 0} />
              </p>
            </div>
            <Ticket className="w-5 h-5 text-slate-400 shrink-0" />
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-300">Upcoming Trips</p>
              <p className="font-mono text-2xl font-bold text-blue-300 mt-0.5 tabular-nums">
                <AnimatedCounter value={stats?.upcoming ?? 0} />
              </p>
            </div>
            <Calendar className="w-5 h-5 text-blue-400 shrink-0" />
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-300">Distance Covered</p>
              <p className="font-mono text-2xl font-bold text-white mt-0.5 tabular-nums">
                <AnimatedCounter value={stats?.totalDistanceKm ?? 0} />
                <span className="text-xs font-sans font-normal text-slate-400 ml-1">km</span>
              </p>
            </div>
            <TrainFront className="w-5 h-5 text-slate-400 shrink-0" />
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-300">Total Spend</p>
              <p className="font-mono text-2xl font-bold text-[#FDBA74] mt-0.5 tabular-nums">
                <AnimatedCounter value={stats?.totalSpent ?? 0} formatter={formatCurrency} />
              </p>
            </div>
            <Wallet className="w-5 h-5 text-[#FDBA74] shrink-0" />
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'bookings', label: `Bookings (${bookings.length})` },
          { key: 'profile', label: 'Profile Settings' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as typeof tab)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.key
                ? 'border-[#EA580C] text-[#0B1F3A] dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          className="mt-5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">

          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">Recent reservations</h2>
              {bookings.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('bookings')}
                  className="text-sm font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  View all history
                </button>
              )}
            </div>

            {loadingData ? (
              <RailLoader label="Fetching your reservation history..." compact />
            ) : bookings.length === 0 ? (
              <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
                <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">No bookings yet</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  Search a corridor, choose your coach seats, and confirm your first reservation to see PNR history and downloadable tickets here.
                </p>
                <Link
                  to="/search"
                  className="mt-5 inline-flex items-center px-5 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors"
                >
                  Search Trains
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {bookings.slice(0, 4).map((b, idx) => (
                  <BookingCard
                    key={b.id}
                    index={idx}
                    booking={b}
                    eligibleToCancel={b.status === 'CONFIRMED' && b.journeyDate >= todayStr}
                    onViewTicket={() => setViewTarget(b)}
                    onDownloadPdf={() => handleDownloadPdf(b)}
                    onCancelClick={() => setCancelTarget(b)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* BOOKINGS HISTORY */}
      {tab === 'bookings' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: 'All Bookings' },
                { key: 'UPCOMING', label: 'Upcoming Journeys' },
                { key: 'COMPLETED', label: 'Completed Journeys' },
                { key: 'CANCELLED', label: 'Cancelled Tickets' },
                { key: 'WL', label: 'Waiting List (WL)' },
                { key: 'RAC', label: 'RAC Tickets' },
              ] as const
            ).map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                  statusFilter === st.key
                    ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                    : 'bg-white dark:bg-[#0B1F3A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No reservations match the selected category.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBookings.map((b, idx) => (
                <BookingCard
                  key={b.id}
                  index={idx}
                  booking={b}
                  eligibleToCancel={b.status === 'CONFIRMED' && b.journeyDate >= todayStr}
                  onViewTicket={() => setViewTarget(b)}
                  onDownloadPdf={() => handleDownloadPdf(b)}
                  onCancelClick={() => setCancelTarget(b)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROFILE */}
      {tab === 'profile' && (
        <div className="mt-6 max-w-2xl bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white">Profile & Preferences</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Update your passenger contact details saved for future bookings.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Email (read-only)</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full h-11 px-3.5 text-sm bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 dark:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Preferred Station</label>
                <select
                  value={preferredStationCode}
                  onChange={(e) => setPreferredStationCode(e.target.value)}
                  className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="">None selected</option>
                  {stations.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.city} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">ID Document Type</label>
              <select
                value={idDocumentType}
                onChange={(e) => setIdDocumentType(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="">Select document</option>
                <option value="National ID">National ID</option>
                <option value="Passport">Passport</option>
                <option value="Driver License">Driver License</option>
              </select>
            </div>

            {profileMessage && (
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{profileMessage}</p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}

      {/* Cancel confirmation dialog */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-xl max-w-md w-full p-6"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">Cancel reservation?</h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Cancelling PNR{' '}
              <span className="font-mono font-bold text-[#0B1F3A] dark:text-white">{cancelTarget.pnr}</span> (
              {cancelTarget.sourceCode} → {cancelTarget.destinationCode}) will release seats{' '}
              <span className="font-mono font-semibold">{cancelTarget.seatIds.join(', ')}</span> immediately back to inventory.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Reason for cancellation
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div className="mt-6 flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancel}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg cursor-pointer"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* View / Print E-Ticket Modal */}
      {viewTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="font-mono text-xs font-bold text-[#1D4ED8] dark:text-blue-400">E-TICKET · PNR {viewTarget.pnr}</p>
                <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                  {viewTarget.trainNumber} · {viewTarget.trainName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close ticket"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Route</p>
                <p className="font-semibold text-[#0B1F3A] dark:text-white mt-0.5">{viewTarget.sourceCode} → {viewTarget.destinationCode}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Date & Departure</p>
                <p className="font-semibold text-[#0B1F3A] dark:text-white mt-0.5">{formatDateReadable(viewTarget.journeyDate)} · {viewTarget.departureTime}</p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Class & Quota</p>
                <p className="font-semibold text-[#0B1F3A] dark:text-white mt-0.5">{viewTarget.classCode} · {(viewTarget.quota || 'GENERAL').replace('_', ' ')}</p>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {viewTarget.passengers.map((p, idx) => (
                <div key={`${p.seatId}-${idx}`} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">{p.fullName}</p>
                    <p className="text-slate-500 dark:text-slate-400">{p.age} yrs · {p.gender} · {p.berthType}</p>
                  </div>
                  <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{p.seatId}</span>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#061325] space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between"><span>Base Fare</span><span>{formatCurrency(viewTarget.baseFareTotal)}</span></div>
              <div className="flex justify-between"><span>Reservation Fee</span><span>{formatCurrency(viewTarget.reservationFee)}</span></div>
              {viewTarget.superfastCharge ? <div className="flex justify-between"><span>Superfast Charge</span><span>{formatCurrency(viewTarget.superfastCharge)}</span></div> : null}
              {viewTarget.cateringCharge ? <div className="flex justify-between"><span>Catering Charge</span><span>{formatCurrency(viewTarget.cateringCharge)}</span></div> : null}
              {viewTarget.quotaSurcharge ? <div className="flex justify-between"><span>Quota Surcharge</span><span>{formatCurrency(viewTarget.quotaSurcharge)}</span></div> : null}
              <div className="flex justify-between"><span>GST</span><span>{formatCurrency(viewTarget.gstAmount)}</span></div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold text-sm text-[#0B1F3A] dark:text-white">
                <span>Total Paid</span>
                <span className="font-mono text-[#EA580C]">{formatCurrency(viewTarget.totalFare)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B1F3A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Ticket
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(viewTarget)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

interface BookingCardProps {
  index: number;
  booking: Booking;
  eligibleToCancel: boolean;
  onViewTicket: () => void;
  onDownloadPdf: () => void;
  onCancelClick: () => void;
}

const BookingCard: React.FC<BookingCardProps> = ({
  index,
  booking,
  eligibleToCancel,
  onViewTicket,
  onDownloadPdf,
  onCancelClick,
}) => {
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.2) }}
      className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8]/40 dark:hover:border-blue-500/40 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all"
    >
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{booking.pnr}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span
            className={`font-semibold ${
              booking.status === 'CONFIRMED'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {booking.status}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-slate-600 dark:text-slate-300">{booking.journeyStatus}</span>
        </div>

        <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
          {booking.trainNumber} · {booking.trainName}
        </h3>

        <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
          {booking.sourceCode} ({booking.departureTime}) → {booking.destinationCode} ({booking.arrivalTime}) ·{' '}
          {formatDateReadable(booking.journeyDate)} · {formatDuration(booking.durationMinutes)}
        </p>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {booking.classLabel} ({booking.classCode}) · Seats:{' '}
          <span className="font-mono font-medium text-slate-700 dark:text-slate-200">{booking.seatIds.join(', ')}</span>
          {booking.status === 'CANCELLED' && typeof booking.refundAmount === 'number' && (
            <span className="ml-2 text-red-700 dark:text-red-400 font-medium">
              · Refund: {formatCurrency(booking.refundAmount)}
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 shrink-0 lg:flex-col lg:items-end">
        <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
          {formatCurrency(booking.totalFare)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onViewTicket}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            View
          </button>
          <Link
            to={`/pnr`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            Check PNR
          </Link>
          <Link
            to={`/tracker?pnr=${encodeURIComponent(booking.pnr)}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            Track
          </Link>
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-[#1D4ED8]/10 dark:bg-blue-900/40 hover:bg-[#1D4ED8]/18 dark:hover:bg-blue-900/60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => {
              onViewTicket();
              window.setTimeout(() => window.print(), 250);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          {eligibleToCancel && (
            <button
              type="button"
              onClick={onCancelClick}
              className="px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
};
