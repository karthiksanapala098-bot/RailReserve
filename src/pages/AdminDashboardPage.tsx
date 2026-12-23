import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, LogOut, Plus, ShieldCheck, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { RailLoader } from '../components/RailLoader';
import type { AdminAnalytics, AdminLog, Booking, Station, TrainDetail, User } from '../types';
import { formatCurrency, formatDateReadable, formatShortDate } from '../utils/format';
import { downloadBookingPdf } from '../utils/pdfTicket';

interface AdminUserRow extends User {
  bookingsCount: number;
  totalSpent: number;
}

const CHART_COLORS = ['#1D4ED8', '#EA580C', '#0B1F3A', '#059669', '#D97706', '#4F46E5'];
const CHART_COLORS_DARK = ['#60A5FA', '#FB923C', '#93C5FD', '#34D399', '#FBBF24', '#A78BFA'];

export const AdminDashboardPage: React.FC = () => {
  const { user, loading: authLoading, canClaimFirstAdmin, login, claimFirstAdmin, logout } = useAuth();
  const { resolvedTheme } = useTheme();
  const { notify } = useToast();
  const navigate = useNavigate();

  const isDark = resolvedTheme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0B1F3A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    color: isDark ? '#F8FAFC' : '#0B1F3A',
    borderRadius: '10px',
    fontSize: '12px',
  };

  // Admin auth / bootstrap state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<'analytics' | 'trains' | 'customers' | 'bookings' | 'logs'>('analytics');
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [trains, setTrains] = useState<TrainDetail[]>([]);
  const [customers, setCustomers] = useState<AdminUserRow[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');

  // Add Train modal state
  const [showAddTrain, setShowAddTrain] = useState(false);
  const [newTrainNumber, setNewTrainNumber] = useState('');
  const [newTrainName, setNewTrainName] = useState('');
  const [newTrainType, setNewTrainType] = useState<TrainDetail['type']>('High-Speed Express');
  const [newSrc, setNewSrc] = useState('NDLS');
  const [newDst, setNewDst] = useState('MMCT');
  const [newDep, setNewDep] = useState('07:30');
  const [newArr, setNewArr] = useState('19:45');
  const [newDist, setNewDist] = useState('1384');
  const [newClassCode, setNewClassCode] = useState<'CC' | '3A' | '2A' | 'EC' | 'SL'>('3A');
  const [newRate, setNewRate] = useState('1.45');
  const [newSeats, setNewSeats] = useState('32');
  const [creatingTrain, setCreatingTrain] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    setLoadingData(true);
    setError('');
    try {
      const [aRes, tRes, cRes, bRes, lRes, sRes] = await Promise.all([
        api.get<AdminAnalytics>('/admin/analytics'),
        api.get<{ trains: TrainDetail[] }>('/admin/trains'),
        api.get<{ users: AdminUserRow[] }>('/admin/customers'),
        api.get<{ bookings: Booking[] }>('/admin/bookings'),
        api.get<{ logs: AdminLog[] }>('/admin/logs'),
        api.get<{ stations: Station[] }>('/stations'),
      ]);
      setAnalytics(aRes.data);
      setTrains(tRes.data.trains || []);
      setCustomers(cRes.data.users || []);
      setBookings(bRes.data.bookings || []);
      setLogs(lRes.data.logs || []);
      setStations(sRes.data.stations || []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load admin operations data.'));
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user, loadAllAdminData]);

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      await claimFirstAdmin(adminName, adminEmail, adminPassword, '');
      notify({ title: 'Administrator ready', description: 'Initial admin account created successfully.', tone: 'success' });
    } catch (err) {
      setAuthError(extractApiError(err, 'Unable to complete administrator setup.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const signed = await login(adminEmail, adminPassword);
      if (signed.role !== 'admin') {
        setAuthError('This account does not have administrator privileges.');
      } else {
        notify({ title: 'Signed in to Admin Console', description: `Welcome, ${signed.fullName}.`, tone: 'success' });
      }
    } catch (err) {
      setAuthError(extractApiError(err, 'Incorrect administrator credentials.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleTrain = async (id: string) => {
    try {
      await api.patch(`/admin/trains/${id}/toggle`);
      notify({ title: 'Train status updated', tone: 'success' });
      await loadAllAdminData();
    } catch (err) {
      const msg = extractApiError(err, 'Could not update train status.');
      setError(msg);
      notify({ title: 'Update failed', description: msg, tone: 'error' });
    }
  };

  const handleToggleCustomer = async (id: string) => {
    try {
      await api.patch(`/admin/customers/${id}/toggle`);
      notify({ title: 'Customer access updated', tone: 'success' });
      await loadAllAdminData();
    } catch (err) {
      const msg = extractApiError(err, 'Could not update customer status.');
      setError(msg);
      notify({ title: 'Update failed', description: msg, tone: 'error' });
    }
  };

  const handleAdminCancelBooking = async (booking: Booking) => {
    try {
      await api.post(`/bookings/${booking.id}/cancel`, { reason: 'Cancelled by RailReserve operations admin' });
      notify({
        title: 'Booking cancelled',
        description: `PNR ${booking.pnr} cancelled and seats returned to inventory.`,
        tone: 'success',
      });
      await loadAllAdminData();
    } catch (err) {
      const msg = extractApiError(err, 'Could not cancel booking.');
      setError(msg);
      notify({ title: 'Cancellation failed', description: msg, tone: 'error' });
    }
  };

  const handleDownloadPdf = (booking: Booking) => {
    downloadBookingPdf(booking);
    notify({ title: 'Ticket downloaded', description: `Saved PDF for PNR ${booking.pnr}.`, tone: 'info' });
  };

  const handleCreateTrain = async (e: React.FormEvent) => {
    e.preventDefault();
    const srcStn = stations.find((s) => s.code === newSrc);
    const dstStn = stations.find((s) => s.code === newDst);
    if (!srcStn || !dstStn || srcStn.code === dstStn.code) {
      setError('Select two different stations for origin and destination.');
      return;
    }

    const labelMap: Record<string, string> = {
      CC: 'AC Chair Car',
      EC: 'Executive Chair Car',
      '2A': 'AC 2-Tier Sleeper',
      '3A': 'AC 3-Tier Sleeper',
      SL: 'Sleeper Class',
    };
    const isChair = newClassCode === 'CC' || newClassCode === 'EC';
    const prefix = newClassCode === 'CC' ? 'C' : newClassCode === 'EC' ? 'E' : newClassCode === 'SL' ? 'S' : 'B';

    setCreatingTrain(true);
    setError('');
    try {
      await api.post('/admin/trains', {
        trainNumber: newTrainNumber.trim(),
        name: newTrainName.trim(),
        type: newTrainType,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        imageKey: isChair ? 'executive' : 'sleeper',
        stops: [
          {
            stationCode: srcStn.code,
            stationName: srcStn.name,
            city: srcStn.city,
            arrivalTime: newDep,
            departureTime: newDep,
            dayOffset: 0,
            distanceKm: 0,
            platform: 1,
          },
          {
            stationCode: dstStn.code,
            stationName: dstStn.name,
            city: dstStn.city,
            arrivalTime: newArr,
            departureTime: newArr,
            dayOffset: newArr < newDep ? 1 : 0,
            distanceKm: Math.max(50, Number(newDist) || 400),
            platform: 2,
          },
        ],
        coaches: [
          {
            classCode: newClassCode,
            label: labelMap[newClassCode],
            coachPrefixes: [`${prefix}1`, `${prefix}2`],
            coachesCount: 2,
            seatsPerCoach: Math.min(72, Math.max(8, Number(newSeats) || 32)),
            baseFarePerKm: Math.max(0.4, Number(newRate) || 1.4),
            minimumFare: 350,
            layoutType: isChair ? 'chair' : 'sleeper',
            amenities: isChair
              ? ['Climate Control', 'Reclining Seats', 'Power Outlet']
              : ['Bedding Kit', 'Reading Lamp', 'Charging Point'],
          },
        ],
      });
      setShowAddTrain(false);
      notify({
        title: 'Train service added',
        description: `${newTrainNumber.trim()} · ${newTrainName.trim()} is now active.`,
        tone: 'success',
      });
      setNewTrainNumber('');
      setNewTrainName('');
      await loadAllAdminData();
    } catch (err) {
      const msg = extractApiError(err, 'Could not add new train service.');
      setError(msg);
      notify({ title: 'Could not add train', description: msg, tone: 'error' });
    } finally {
      setCreatingTrain(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Checking administrator session..." />
      </div>
    );
  }

  // First-run admin setup or login screen when not signed in as admin
  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-7 sm:p-8">
          <div className="flex items-center gap-2 text-[#1D4ED8] dark:text-blue-400 mb-2">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-semibold">Protected Operations Portal</span>
          </div>

          {canClaimFirstAdmin ? (
            <>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
                Initial administrator setup
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                No administrator account has been created yet. Set up the first administrator credentials below. Once saved, this setup form locks permanently.
              </p>

              <form onSubmit={handleAdminSetupSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Operations Lead"
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@railreserve.local"
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Create a strong admin password"
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                {authError && (
                  <p className="text-sm text-red-600 dark:text-red-400 font-medium">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-11 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-[#1D4ED8] hover:bg-[#1D4ED8] dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  {authBusy ? 'Creating admin...' : 'Claim Administrator Access'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
                Administrator sign in
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {user && user.role !== 'admin'
                  ? `You are signed in as ${user.email} (customer). Sign in with an administrator account to access operations.`
                  : 'Enter your administrator credentials to manage trains, bookings, and analytics.'}
              </p>

              <form onSubmit={handleAdminLoginSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                {authError && (
                  <p className="text-sm text-red-600 dark:text-red-400 font-medium">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-11 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-[#1D4ED8] hover:bg-[#1D4ED8] dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  {authBusy ? 'Signing in...' : 'Sign In as Admin'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  const filteredBookings = bookings.filter((b) => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.pnr.toLowerCase().includes(q) ||
      b.customerEmail.toLowerCase().includes(q) ||
      b.trainNumber.toLowerCase().includes(q) ||
      b.trainName.toLowerCase().includes(q)
    );
  });

  const palette = isDark ? CHART_COLORS_DARK : CHART_COLORS;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400">
            Operations Console · {analytics?.storageMode === 'mongodb' ? 'MongoDB Connected' : 'Local Atomic Store'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">
            RailReserve Administration
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddTrain(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Train
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#122E54] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard label="Registered Customers">
          <AnimatedCounter value={analytics?.kpis.totalUsers ?? 0} />
        </KpiCard>
        <KpiCard label="Active Trains">
          <AnimatedCounter value={analytics?.kpis.activeTrains ?? 0} />
          <span className="text-slate-400 dark:text-slate-500 font-normal text-lg">
            {' '}
            / {analytics?.kpis.totalTrains ?? 0}
          </span>
        </KpiCard>
        <KpiCard label="Confirmed Bookings" accent="blue">
          <AnimatedCounter value={analytics?.kpis.confirmedBookings ?? 0} />
        </KpiCard>
        <KpiCard label="Cancellations">
          <AnimatedCounter value={analytics?.kpis.cancelledBookings ?? 0} />
        </KpiCard>
        <KpiCard label="Net Revenue" accent="orange">
          <AnimatedCounter value={analytics?.kpis.netRevenue ?? 0} formatter={formatCurrency} />
        </KpiCard>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {[
          { key: 'analytics', label: 'Analytics' },
          { key: 'trains', label: `Trains (${trains.length})` },
          { key: 'customers', label: `Customers (${customers.length})` },
          { key: 'bookings', label: `Bookings (${bookings.length})` },
          { key: 'logs', label: `Activity Logs (${logs.length})` },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as typeof tab)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.key
                ? 'border-[#1D4ED8] text-[#1D4ED8] dark:border-blue-400 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white'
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

      {loadingData && !analytics && (
        <RailLoader label="Aggregating network revenue and occupancy analytics..." />
      )}

      {/* ANALYTICS TAB */}
      {tab === 'analytics' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-1">Revenue trend</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Net booking revenue aggregated by booking date
            </p>
            {analytics && analytics.charts.revenueTrend.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.charts.revenueTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisTickColor }} />
                    <YAxis tick={{ fontSize: 11, fill: axisTickColor }} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatCurrency(Number(v))} />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      stroke={isDark ? '#60A5FA' : '#1D4ED8'}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState text="Revenue chart updates automatically as soon as customers confirm bookings." />
            )}
          </div>

          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-1">Popular routes</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Confirmed bookings grouped by corridor
            </p>
            {analytics && analytics.charts.popularRoutes.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.charts.popularRoutes}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="route" tick={{ fontSize: 11, fill: axisTickColor }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisTickColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="bookings" fill="#EA580C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState text="Corridor demand data appears once confirmed tickets are recorded." />
            )}
          </div>

          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
              Train occupancy (%)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Live booked seats relative to train capacity
            </p>
            {analytics && analytics.charts.occupancy.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.charts.occupancy.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="trainNumber" tick={{ fontSize: 11, fill: axisTickColor }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
                    <Bar
                      dataKey="occupancyPercent"
                      fill={isDark ? '#60A5FA' : '#0B1F3A'}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState text="No active train capacity records found." />
            )}
          </div>

          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
              Revenue by coach class
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Confirmed ticket distribution across classes
            </p>
            {analytics && analytics.charts.classBreakdown.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.charts.classBreakdown}
                      dataKey="revenue"
                      nameKey="classCode"
                      cx="50%"
                      cy="50%"
                      outerRadius={82}
                      label={(entry) => String(entry.name || '')}
                    >
                      {analytics.charts.classBreakdown.map((_, idx) => (
                        <Cell key={idx} fill={palette[idx % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatCurrency(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyChartState text="Class revenue distribution updates after the first confirmed booking." />
            )}
          </div>
        </div>
      )}

      {/* TRAINS TAB */}
      {tab === 'trains' && (
        <div className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[760px]">
              <thead className="bg-slate-50 dark:bg-[#061325] border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-5 py-3.5">Train</th>
                  <th className="px-4 py-3.5">Route</th>
                  <th className="px-4 py-3.5">Schedule</th>
                  <th className="px-4 py-3.5">Classes</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {trains.map((t) => {
                  const first = t.stops[0];
                  const last = t.stops[t.stops.length - 1];
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-[#122E54]/40">
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-[#1D4ED8] dark:text-blue-400">
                          {t.trainNumber}
                        </p>
                        <p className="font-semibold text-[#0B1F3A] dark:text-white">{t.name}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 dark:text-slate-200">
                        {first?.stationCode} → {last?.stationCode}
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {t.stops.length} stops
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-200">
                        {first?.departureTime} → {last?.arrivalTime}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-200">
                        {t.coaches.map((c) => c.classCode).join(', ')}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-semibold ${
                            t.active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {t.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleTrain(t.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            t.active
                              ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60'
                              : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                          }`}
                        >
                          {t.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {tab === 'customers' && (
        <div className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[680px]">
              <thead className="bg-slate-50 dark:bg-[#061325] border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-5 py-3.5">Name & Email</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Bookings</th>
                  <th className="px-4 py-3.5">Total Spend</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500 dark:text-slate-400">
                      No registered users found yet.
                    </td>
                  </tr>
                ) : (
                  customers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-[#122E54]/40">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#0B1F3A] dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5 capitalize text-slate-700 dark:text-slate-200">{u.role}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-700 dark:text-slate-200">
                        {u.bookingsCount}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-700 dark:text-slate-200">
                        {formatCurrency(u.totalSpent)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-semibold ${
                            u.active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {u.active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {u.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleCustomer(u.id)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                              u.active
                                ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60'
                                : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                            }`}
                          >
                            {u.active ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BOOKINGS TAB */}
      {tab === 'bookings' && (
        <div className="mt-6 space-y-4">
          <input
            type="text"
            value={bookingSearch}
            onChange={(e) => setBookingSearch(e.target.value)}
            placeholder="Filter by PNR, customer email, or train number..."
            className="w-full max-w-md h-10 px-3.5 text-sm bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:border-[#1D4ED8] focus:outline-none"
          />

          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[820px]">
                <thead className="bg-slate-50 dark:bg-[#061325] border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-5 py-3.5">PNR / Customer</th>
                    <th className="px-4 py-3.5">Train & Route</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Seats</th>
                    <th className="px-4 py-3.5">Fare</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {filteredBookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-500 dark:text-slate-400">
                        {loadingData ? 'Loading bookings...' : 'No bookings recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    filteredBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-[#122E54]/40">
                        <td className="px-5 py-3.5">
                          <p className="font-mono text-xs font-bold text-[#1D4ED8] dark:text-blue-400">{b.pnr}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{b.customerEmail}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#0B1F3A] dark:text-white">
                            {b.trainNumber} · {b.sourceCode} → {b.destinationCode}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{b.classLabel}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-200">
                          {formatDateReadable(b.journeyDate)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-200">
                          {b.seatIds.join(', ')}
                        </td>
                        <td className="px-4 py-3.5 font-mono font-semibold text-[#0B1F3A] dark:text-white">
                          {formatCurrency(b.totalFare)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`text-xs font-semibold ${
                              b.status === 'CONFIRMED'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-[#1D4ED8]/10 dark:bg-blue-900/40 hover:bg-[#1D4ED8]/18 dark:hover:bg-blue-900/60 rounded-md cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            PDF
                          </button>
                          {b.status === 'CONFIRMED' && (
                            <button
                              type="button"
                              onClick={() => handleAdminCancelBooking(b)}
                              className="px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LOGS TAB */}
      {tab === 'logs' && (
        <div className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Administrative actions will be recorded here automatically.
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#1D4ED8] dark:text-blue-400">
                        {log.action}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{log.adminEmail}</span>
                    </div>
                    <p className="text-sm text-[#0B1F3A] dark:text-slate-100 mt-1">{log.summary}</p>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {formatShortDate(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ADD TRAIN MODAL */}
      {showAddTrain && (
        <div
          className="fixed inset-0 z-50 bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                Add new train service
              </h2>
              <button
                type="button"
                onClick={() => setShowAddTrain(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTrain} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Train Number
                  </label>
                  <input
                    required
                    value={newTrainNumber}
                    onChange={(e) => setNewTrainNumber(e.target.value)}
                    placeholder="e.g. 22410"
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Service Type
                  </label>
                  <select
                    value={newTrainType}
                    onChange={(e) => setNewTrainType(e.target.value as TrainDetail['type'])}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="High-Speed Express">High-Speed Express</option>
                    <option value="Superfast">Superfast</option>
                    <option value="Overnight Mail">Overnight Mail</option>
                    <option value="Intercity">Intercity</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Train Name
                </label>
                <input
                  required
                  value={newTrainName}
                  onChange={(e) => setNewTrainName(e.target.value)}
                  placeholder="e.g. Skyline Express"
                  className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Origin Station
                  </label>
                  <select
                    value={newSrc}
                    onChange={(e) => setNewSrc(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {stations.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.city} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Destination Station
                  </label>
                  <select
                    value={newDst}
                    onChange={(e) => setNewDst(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {stations.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.city} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Departure
                  </label>
                  <input
                    type="time"
                    required
                    value={newDep}
                    onChange={(e) => setNewDep(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Arrival
                  </label>
                  <input
                    type="time"
                    required
                    value={newArr}
                    onChange={(e) => setNewArr(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    min={50}
                    required
                    value={newDist}
                    onChange={(e) => setNewDist(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Primary Class
                  </label>
                  <select
                    value={newClassCode}
                    onChange={(e) => setNewClassCode(e.target.value as typeof newClassCode)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="3A">3A Sleeper</option>
                    <option value="2A">2A Sleeper</option>
                    <option value="SL">SL Sleeper</option>
                    <option value="CC">CC Chair Car</option>
                    <option value="EC">EC Executive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Rate (₹/km)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.4"
                    required
                    value={newRate}
                    onChange={(e) => setNewRate(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Seats / Coach
                  </label>
                  <input
                    type="number"
                    min={8}
                    max={72}
                    required
                    value={newSeats}
                    onChange={(e) => setNewSeats(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddTrain(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTrain}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg cursor-pointer"
                >
                  {creatingTrain ? 'Saving...' : 'Create Train'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  accent?: 'blue' | 'orange';
  children: React.ReactNode;
}> = ({ label, accent, children }) => (
  <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
    <p
      className={`font-mono text-2xl sm:text-3xl font-bold mt-2 tabular-nums ${
        accent === 'orange'
          ? 'text-[#EA580C]'
          : accent === 'blue'
            ? 'text-[#1D4ED8] dark:text-blue-400'
            : 'text-[#0B1F3A] dark:text-white'
      }`}
    >
      {children}
    </p>
  </div>
);

const EmptyChartState: React.FC<{ text: string }> = ({ text }) => (
  <div className="h-64 flex items-center justify-center bg-[#F4F7FB] dark:bg-[#061325] border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-6 text-center text-sm text-slate-500 dark:text-slate-400">
    {text}
  </div>
);
