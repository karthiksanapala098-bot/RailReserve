import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  ListTree,
  Radio,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  TrainFront,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../services/api';
import type {
  AvailabilityCategory,
  BookingQuota,
  ClassSummary,
  CoachClassCode,
  Station,
  TrainSearchResult,
} from '../types';
import { SearchForm } from '../components/SearchForm';
import { formatCurrency, formatDateReadable, formatDuration, getTomorrowIso } from '../utils/format';

type DetailTab = 'timetable' | 'fare' | 'details' | null;

function parseHhMm(t: string): number {
  const [h, m] = (t || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function computeHaltMinutes(arr: string, dep: string, idx: number, total: number): string {
  if (idx === 0) return 'Source';
  if (idx === total - 1) return 'Ends';
  let diff = parseHhMm(dep) - parseHhMm(arr);
  if (diff < 0) diff += 1440;
  return diff === 0 ? 'Pass' : `${diff}m`;
}

function coachBadgeTone(code: string): string {
  if (code === 'ENG' || code === 'EOG' || code === 'SLR')
    return 'bg-slate-700 text-white border-slate-600';
  if (code === 'PC') return 'bg-amber-600 text-white border-amber-500';
  if (code.startsWith('H')) return 'bg-violet-700 text-white border-violet-600';
  if (code.startsWith('A')) return 'bg-[#1D4ED8] text-white border-blue-600';
  if (code.startsWith('B') || code.startsWith('M'))
    return 'bg-sky-700 text-white border-sky-600';
  if (code.startsWith('E') || code.startsWith('C'))
    return 'bg-emerald-700 text-white border-emerald-600';
  return 'bg-slate-200 dark:bg-slate-800 text-[#0B1F3A] dark:text-slate-200 border-slate-300 dark:border-slate-700';
}

const VALID_QUOTAS: BookingQuota[] = ['GENERAL', 'TATKAL', 'PREMIUM_TATKAL', 'LADIES', 'SENIOR_CITIZEN'];

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const QUOTA_OPTIONS: { value: BookingQuota; label: string }[] = [
  { value: 'GENERAL', label: 'General' },
  { value: 'TATKAL', label: 'Tatkal' },
  { value: 'PREMIUM_TATKAL', label: 'Premium Tatkal' },
  { value: 'LADIES', label: 'Ladies' },
  { value: 'SENIOR_CITIZEN', label: 'Senior Citizen' },
];

function availabilityTone(status: AvailabilityCategory) {
  switch (status) {
    case 'AVAILABLE':
      return {
        text: 'text-emerald-700 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/80',
        dot: 'bg-emerald-500',
      };
    case 'RAC':
      return {
        text: 'text-amber-700 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/80',
        dot: 'bg-amber-500',
      };
    case 'WL':
      return {
        text: 'text-red-700 dark:text-red-400',
        bg: 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/80',
        dot: 'bg-red-500',
      };
    default:
      return {
        text: 'text-slate-600 dark:text-slate-400',
        bg: 'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
      };
  }
}

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const source = (searchParams.get('source') || 'NDLS').toUpperCase();
  const destination = (searchParams.get('destination') || 'MMCT').toUpperCase();
  const date = searchParams.get('date') || getTomorrowIso();
  const initialClass = (searchParams.get('classCode') || 'ALL').toUpperCase();
  const rawQuota = (searchParams.get('quota') || 'GENERAL').toUpperCase() as BookingQuota;
  const initialQuota: BookingQuota = VALID_QUOTAS.includes(rawQuota) ? rawQuota : 'GENERAL';

  const [stations, setStations] = useState<Station[]>([]);
  const [results, setResults] = useState<TrainSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [error, setError] = useState('');

  // Filters & Quota
  const [quota, setQuota] = useState<BookingQuota>(initialQuota);
  const [classFilter, setClassFilter] = useState(initialClass);
  const [trainTypeFilter, setTrainTypeFilter] = useState('all');
  const [timeWindow, setTimeWindow] = useState('all');
  const [arrivalWindow, setArrivalWindow] = useState('all');
  const [maxPrice, setMaxPrice] = useState<number>(10000);
  const [maxDurationHours, setMaxDurationHours] = useState<number>(48);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState('recommended');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Per-train interactive expansion (timetable / fare breakdown / more details)
  const [selectedClassByTrain, setSelectedClassByTrain] = useState<Record<string, CoachClassCode>>({});
  const [activeDetailTabByTrain, setActiveDetailTabByTrain] = useState<Record<string, DetailTab>>({});

  const toggleDetailTab = (trainId: string, tab: Exclude<DetailTab, null>) => {
    setActiveDetailTabByTrain((prev) => ({
      ...prev,
      [trainId]: prev[trainId] === tab ? null : tab,
    }));
  };

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  useEffect(() => {
    api.get<{ stations: Station[] }>('/stations').then((r) => setStations(r.data.stations || []));
  }, []);

  const fetchResults = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          source,
          destination,
          date,
          classCode: classFilter,
          quota,
          sortBy,
        });
        if (timeWindow !== 'all') params.set('timeWindow', timeWindow);
        if (arrivalWindow !== 'all') params.set('arrivalWindow', arrivalWindow);
        if (trainTypeFilter !== 'all') params.set('trainType', trainTypeFilter);
        if (maxPrice < 10000) params.set('maxPrice', String(maxPrice));
        if (maxDurationHours < 48) params.set('maxDuration', String(maxDurationHours * 60));
        if (onlyAvailable) params.set('onlyAvailable', 'true');

        const res = await api.get<{ results: TrainSearchResult[] }>(`/trains/search?${params.toString()}`);
        setResults(res.data.results || []);
        setLastRefreshed(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch (err) {
        setError(extractApiError(err, 'Unable to search trains for that corridor.'));
        setResults([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [source, destination, date, classFilter, quota, timeWindow, arrivalWindow, trainTypeFilter, maxPrice, maxDurationHours, onlyAvailable, sortBy]
  );

  useEffect(() => {
    fetchResults(false);
  }, [fetchResults]);

  const handleSearch = (p: { source: string; destination: string; date: string; classCode: string }) => {
    setClassFilter(p.classCode);
    setCompareIds([]);
    setSearchParams(p);
  };

  const resetFilters = () => {
    setClassFilter('ALL');
    setTrainTypeFilter('all');
    setTimeWindow('all');
    setArrivalWindow('all');
    setMaxPrice(10000);
    setMaxDurationHours(48);
    setOnlyAvailable(false);
    setQuota('GENERAL');
  };

  const toggleCompare = (trainId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(trainId)) return prev.filter((id) => id !== trainId);
      if (prev.length >= 3) return [...prev.slice(1), trainId];
      return [...prev, trainId];
    });
  };

  const comparedTrains = useMemo(
    () => results.filter((r) => compareIds.includes(r.trainId)),
    [results, compareIds]
  );

  const recommendations = useMemo(() => {
    return {
      cheapest: results.find((r) => r.recommendationTags.includes('Cheapest')) || null,
      fastest: results.find((r) => r.recommendationTags.includes('Fastest')) || null,
      bestValue: results.find((r) => r.recommendationTags.includes('Best Value')) || null,
    };
  }, [results]);

  const goSelectSeat = (train: TrainSearchResult, classCode: CoachClassCode, overrideDate?: string) => {
    const q = new URLSearchParams({
      date: overrideDate || train.journeyDate,
      source: train.sourceCode,
      destination: train.destinationCode,
      classCode,
      quota,
    });
    navigate(`/book/${train.trainId}?${q.toString()}`);
  };

  const filterPanelContent = (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white inline-flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
          Advanced Filters
        </h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
        >
          Reset All
        </button>
      </div>

      {/* Availability Toggle */}
      <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700 cursor-pointer">
        <span className="text-xs font-semibold text-[#0B1F3A] dark:text-white">Only Available Seats</span>
        <input
          type="checkbox"
          checked={onlyAvailable}
          onChange={(e) => setOnlyAvailable(e.target.checked)}
          className="w-4 h-4 accent-[#1D4ED8]"
        />
      </label>

      {/* Quota */}
      <div>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Quota</p>
        <div className="grid grid-cols-1 gap-1.5">
          {QUOTA_OPTIONS.map((q) => (
            <button
              key={q.value}
              type="button"
              onClick={() => setQuota(q.value)}
              className={`w-full text-left px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                quota === q.value
                  ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                  : 'bg-white dark:bg-[#061325] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coach Class */}
      <div>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Coach Class</p>
        <div className="flex flex-wrap gap-1.5">
          {['ALL', '1A', '2A', '3A', '3E', 'EC', 'CC', 'SL'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setClassFilter(c)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                classFilter === c
                  ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                  : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
              }`}
            >
              {c === 'ALL' ? 'All' : c}
            </button>
          ))}
        </div>
      </div>

      {/* Train Type */}
      <div>
        <label htmlFor="train-type-filter" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
          Train Type
        </label>
        <select
          id="train-type-filter"
          value={trainTypeFilter}
          onChange={(e) => setTrainTypeFilter(e.target.value)}
          className="w-full h-9 px-2.5 text-xs font-medium bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-md"
        >
          <option value="all">All Train Types</option>
          <option value="High-Speed Express">High-Speed Express</option>
          <option value="Superfast">Superfast</option>
          <option value="Overnight Mail">Overnight Mail</option>
          <option value="Intercity">Intercity</option>
        </select>
      </div>

      {/* Departure Window */}
      <div>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Departure Time</p>
        <div className="space-y-1">
          {[
            { key: 'all', label: 'Anytime' },
            { key: 'morning', label: '05:00 – 12:00 (Morning)' },
            { key: 'afternoon', label: '12:00 – 17:00 (Afternoon)' },
            { key: 'evening', label: '17:00 – 21:00 (Evening)' },
            { key: 'night', label: '21:00 – 05:00 (Night)' },
          ].map((win) => (
            <button
              key={win.key}
              type="button"
              onClick={() => setTimeWindow(win.key)}
              className={`w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                timeWindow === win.key
                  ? 'bg-[#1D4ED8]/10 dark:bg-blue-900/40 text-[#1D4ED8] dark:text-blue-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              {win.label}
            </button>
          ))}
        </div>
      </div>

      {/* Arrival Window */}
      <div>
        <label htmlFor="arrival-window-filter" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
          Arrival Time
        </label>
        <select
          id="arrival-window-filter"
          value={arrivalWindow}
          onChange={(e) => setArrivalWindow(e.target.value)}
          className="w-full h-9 px-2.5 text-xs font-medium bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-md"
        >
          <option value="all">Anytime</option>
          <option value="morning">05:00 – 12:00 (Morning)</option>
          <option value="afternoon">12:00 – 17:00 (Afternoon)</option>
          <option value="evening">17:00 – 21:00 (Evening)</option>
          <option value="night">21:00 – 05:00 (Night)</option>
        </select>
      </div>

      {/* Fare range */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="max-price" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Max Total Fare
          </label>
          <span className="font-mono text-xs font-semibold text-[#0B1F3A] dark:text-white tabular-nums">
            {maxPrice >= 10000 ? 'Any' : formatCurrency(maxPrice)}
          </span>
        </div>
        <input
          id="max-price"
          type="range"
          min={300}
          max={10000}
          step={100}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#1D4ED8]"
        />
      </div>

      {/* Max Duration */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="max-duration" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Max Duration
          </label>
          <span className="font-mono text-xs font-semibold text-[#0B1F3A] dark:text-white tabular-nums">
            {maxDurationHours >= 48 ? 'Any' : `${maxDurationHours}h`}
          </span>
        </div>
        <input
          id="max-duration"
          type="range"
          min={2}
          max={48}
          step={1}
          value={maxDurationHours}
          onChange={(e) => setMaxDurationHours(Number(e.target.value))}
          className="w-full accent-[#EA580C]"
        />
      </div>
    </div>
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {stations.length > 0 && (
        <SearchForm
          stations={stations}
          initialSource={source}
          initialDestination={destination}
          initialDate={date}
          initialClass={classFilter}
          onSearch={handleSearch}
          compact
        />
      )}

      {/* Results Header + Quota Bar + Refresh */}
      <div className="mt-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#EA580C]">
            DEMO NETWORK DATA · Indicative fares & availability (not official IRCTC feed)
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            {source} → {destination}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            {formatDateReadable(date)} · {results.length} {results.length === 1 ? 'train' : 'trains'} found · Quota:{' '}
            <strong className="text-[#0B1F3A] dark:text-white">
              {QUOTA_OPTIONS.find((q) => q.value === quota)?.label}
            </strong>
            {lastRefreshed && <span className="text-slate-400"> · Updated {lastRefreshed}</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] dark:text-white bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </button>

          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => fetchResults(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Availability'}
          </button>

          {compareIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              Compare ({compareIds.length})
            </button>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="whitespace-nowrap">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 px-2.5 text-xs font-semibold text-[#0B1F3A] dark:text-white bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-lg focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="recommended">Recommended</option>
              <option value="departure">Departure Time</option>
              <option value="arrival">Arrival Time</option>
              <option value="price_asc">Lowest Fare</option>
              <option value="duration">Shortest Journey</option>
              <option value="availability">Most Seats Available</option>
              <option value="price_desc">Highest Fare</option>
            </select>
          </label>
        </div>
      </div>

      {/* Color-coded availability legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> RAC (Reservation Against Cancellation)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> WL (Waiting List)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> REGRET / Not Available
        </span>
      </div>

      {/* Recommendations */}
      {!loading && results.length > 1 && (
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { rec: recommendations.bestValue, label: 'Best Value', color: 'text-[#1D4ED8] dark:text-blue-400', border: 'border-[#1D4ED8]/35 dark:border-blue-500/40' },
            { rec: recommendations.cheapest, label: 'Cheapest Fare', color: 'text-emerald-700 dark:text-emerald-400', border: 'border-slate-200 dark:border-slate-800' },
            { rec: recommendations.fastest, label: 'Fastest Train', color: 'text-[#EA580C]', border: 'border-slate-200 dark:border-slate-800' },
          ].map(({ rec, label, color, border }) =>
            rec ? (
              <motion.div
                key={label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-white dark:bg-[#0B1F3A] border ${border} rounded-xl p-4 flex items-center justify-between gap-3 hover:shadow-md transition-shadow`}
              >
                <div>
                  <p className={`text-xs font-semibold ${color}`}>{label}</p>
                  <p className="font-display font-semibold text-[#0B1F3A] dark:text-white text-sm mt-0.5">{rec.trainName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {formatDuration(rec.durationMinutes)} · From {formatCurrency(rec.lowestFare)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goSelectSeat(rec, rec.classSummaries[0].classCode)}
                  className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Book
                </button>
              </motion.div>
            ) : null
          )}
        </div>
      )}

      {/* Mobile Filters Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="lg:hidden overflow-hidden mt-4"
          >
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              {filterPanelContent}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Filter sidebar */}
        <aside className="hidden lg:block lg:col-span-3 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sticky top-20">
          {filterPanelContent}
        </aside>

        {/* Train results list */}
        <div className="lg:col-span-9 min-w-0 space-y-4">
          {error && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            /* Skeleton Loading Cards */
            <div className="space-y-4" aria-label="Loading trains">
              {[0, 1, 2].map((s) => (
                <div
                  key={s}
                  className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 animate-pulse space-y-4"
                >
                  <div className="flex justify-between">
                    <div className="space-y-2 w-1/2">
                      <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                    </div>
                    <div className="h-8 w-24 bg-slate-200 dark:bg-slate-700 rounded" />
                  </div>
                  <div className="grid grid-cols-3 gap-4 py-2">
                    <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded" />
                    <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded" />
                    <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="h-20 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                    <div className="h-20 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                    <div className="h-20 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">No trains matched your filters</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Try resetting filters or changing the quota/date. Popular demo corridors include NDLS → MMCT and SBC → MAS.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            results.map((train) => {
              const isCompared = compareIds.includes(train.trainId);
              const activeClassCode = selectedClassByTrain[train.trainId] || train.classSummaries[0]?.classCode;
              const activeClass: ClassSummary | undefined =
                train.classSummaries.find((c) => c.classCode === activeClassCode) || train.classSummaries[0];
              const activeTab: DetailTab = activeDetailTabByTrain[train.trainId] || null;
              const userSrcIdx = (train.stops || []).findIndex((s) => s.stationCode === train.sourceCode);
              const userDstIdx = (train.stops || []).findIndex((s) => s.stationCode === train.destinationCode);

              return (
                <article
                  key={train.trainId}
                  className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#1D4ED8]/50 dark:hover:border-blue-500/40 transition-colors shadow-xs"
                >
                  {/* Train Header Row */}
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{train.trainNumber}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-medium text-slate-600 dark:text-slate-300">{train.trainType}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">{train.runningStatus}</span>
                        {train.recommendationTags.length > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-semibold text-[#EA580C]">
                              {train.recommendationTags.join(' / ')}
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-bold text-[#0B1F3A] dark:text-white">
                        {train.trainName}
                      </h2>
                      {/* Running days strip */}
                      <div className="mt-2 flex items-center gap-1.5 text-[10px]">
                        <span className="text-slate-400 font-medium mr-1">Runs on:</span>
                        {DAY_LABELS.map((d, di) => {
                          const runs = (train.daysOfWeek || [0, 1, 2, 3, 4, 5, 6]).includes(di);
                          return (
                            <span
                              key={di}
                              className={`w-5 h-5 inline-flex items-center justify-center rounded font-bold ${
                                runs
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-60'
                              }`}
                            >
                              {d}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/tracker?trainId=${train.trainId}`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#061325] border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-blue-400 rounded-md transition-colors cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Live Status
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(train.trainId)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                          isCompared
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                            : 'bg-white dark:bg-[#061325] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-blue-400'
                        }`}
                      >
                        {isCompared ? <Check className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
                        {isCompared ? 'Compared' : 'Compare'}
                      </button>
                    </div>
                  </div>

                  {/* Schedule strip */}
                  <div className="py-4 grid grid-cols-3 gap-4 items-center">
                    <div>
                      <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                        {train.departureTime}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                        {train.sourceCode} · {train.sourceName}
                      </p>
                    </div>

                    <div className="text-center">
                      <p className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatDuration(train.durationMinutes)}
                      </p>
                      <div className="my-1.5 flex items-center gap-1.5">
                        <span className="h-px flex-1 bg-slate-300 dark:bg-slate-600" />
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {train.distanceKm} km · {train.stopsCount === 0 ? 'Non-stop' : `${train.stopsCount} stops`}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                        {train.arrivalTime}
                        {train.arrivalDayOffset > 0 && (
                          <span className="text-xs font-sans font-semibold text-[#EA580C] ml-1">
                            +{train.arrivalDayOffset}d
                          </span>
                        )}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                        {train.destinationCode} · {train.destinationName}
                      </p>
                    </div>
                  </div>

                  {/* Coach Class Cards (color-coded AVAILABLE / RAC / WL / REGRET) */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {train.classSummaries.map((cls) => {
                      const tone = availabilityTone(cls.availability.status);
                      const isSelected = activeClass?.classCode === cls.classCode;
                      return (
                        <button
                          key={cls.classCode}
                          type="button"
                          onClick={() =>
                            setSelectedClassByTrain((prev) => ({ ...prev, [train.trainId]: cls.classCode }))
                          }
                          className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'ring-2 ring-[#1D4ED8] dark:ring-blue-400 border-transparent bg-blue-50/40 dark:bg-blue-950/30'
                              : `${tone.bg} hover:shadow-xs`
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-white">
                              {cls.classCode} <span className="font-sans font-normal text-slate-500 dark:text-slate-400">· {cls.label}</span>
                            </span>
                            <span className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                              {formatCurrency(cls.fare)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className={`inline-flex items-center gap-1.5 text-xs font-bold tabular-nums ${tone.text}`}>
                              <span className={`w-2 h-2 rounded-full ${tone.dot}`} />
                              {cls.availability.codeLabel}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {cls.availability.quota.replace('_', ' ')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Class Action Strip: 5-day Availability + Expandable Fare Breakdown + Book Now */}
                  {activeClass && (
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {/* 5-day availability calendar */}
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {activeClass.availabilityCalendar.map((day) => {
                          const dTone = availabilityTone(day.status);
                          const isCurrent = day.date === train.journeyDate;
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() => goSelectSeat(train, activeClass.classCode, day.date)}
                              className={`shrink-0 px-3 py-2 rounded-lg border text-left transition-all cursor-pointer hover:border-[#EA580C] ${
                                isCurrent
                                  ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                                  : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <p className={`text-[10px] font-medium tabular-nums ${isCurrent ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                                {formatDateReadable(day.date)}
                              </p>
                              <p className={`text-xs font-bold tabular-nums mt-0.5 ${isCurrent ? 'text-white' : dTone.text}`}>
                                {day.codeLabel}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Action Bar: Timetable | Fare Details | More Train Details | Book Now */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleDetailTab(train.trainId, 'timetable')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                              activeTab === 'timetable'
                                ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                                : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Full Timetable
                            {activeTab === 'timetable' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleDetailTab(train.trainId, 'fare')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                              activeTab === 'fare'
                                ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                                : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                            }`}
                          >
                            <Info className="w-3.5 h-3.5" />
                            View Fare Details
                            {activeTab === 'fare' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleDetailTab(train.trainId, 'details')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                              activeTab === 'details'
                                ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                                : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                            }`}
                          >
                            <ListTree className="w-3.5 h-3.5" />
                            More Train Details
                            {activeTab === 'details' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={activeClass.availability.status === 'REGRET'}
                          onClick={() => goSelectSeat(train, activeClass.classCode)}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {activeClass.availability.status === 'REGRET'
                            ? 'Booking Closed (REGRET)'
                            : `Book Now · ${activeClass.classCode} ${formatCurrency(activeClass.fare)}`}
                        </button>
                      </div>

                      <AnimatePresence mode="wait">
                        {/* TAB 1: FULL STATION TIMETABLE (Vertical Railway Timeline) */}
                        {activeTab === 'timetable' && train.stops && train.stops.length > 0 && (
                          <motion.div
                            key="timetable"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                                <div>
                                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A] dark:text-white">
                                    Full Station Timetable · {train.trainNumber}
                                  </h3>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    Highlighted stops reflect your selected boarding ({train.sourceCode}) to destination ({train.destinationCode}) segment.
                                  </p>
                                </div>
                                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                  {train.stops.length} total stops
                                </span>
                              </div>

                              <div className="overflow-x-auto">
                                <div className="min-w-[580px]">
                                  {/* Column Header */}
                                  <div className="grid grid-cols-12 gap-2 px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                    <div className="col-span-5">Station</div>
                                    <div className="col-span-1 text-center">Arr</div>
                                    <div className="col-span-1 text-center">Dep</div>
                                    <div className="col-span-2 text-center">Halt</div>
                                    <div className="col-span-1 text-center">Dist</div>
                                    <div className="col-span-1 text-center">Day</div>
                                    <div className="col-span-1 text-center">PF</div>
                                  </div>

                                  {/* Vertical Railway Timeline Rows */}
                                  <div className="relative">
                                    {train.stops.map((stop, sIdx) => {
                                      const isOrigin = sIdx === 0;
                                      const isFinal = sIdx === train.stops.length - 1;
                                      const isBoarding = stop.stationCode === train.sourceCode;
                                      const isDest = stop.stationCode === train.destinationCode;
                                      const inSegment =
                                        userSrcIdx !== -1 &&
                                        userDstIdx !== -1 &&
                                        sIdx >= userSrcIdx &&
                                        sIdx <= userDstIdx;
                                      const halt = computeHaltMinutes(
                                        stop.arrivalTime,
                                        stop.departureTime,
                                        sIdx,
                                        train.stops.length
                                      );

                                      return (
                                        <div
                                          key={`${stop.stationCode}-${sIdx}`}
                                          className={`grid grid-cols-12 gap-2 items-center px-2 py-2 rounded-md text-xs transition-colors ${
                                            isBoarding || isDest
                                              ? 'bg-blue-100/70 dark:bg-blue-950/60 font-semibold'
                                              : inSegment
                                                ? 'bg-white/70 dark:bg-[#0B1F3A]/60'
                                                : 'opacity-70'
                                          }`}
                                        >
                                          <div className="col-span-5 flex items-center gap-3 min-w-0">
                                            {/* Vertical Rail Track Line + Station Node */}
                                            <div className="relative flex flex-col items-center self-stretch justify-center w-4 shrink-0">
                                              {sIdx > 0 && (
                                                <span
                                                  className={`absolute top-0 bottom-1/2 w-0.5 ${
                                                    inSegment && sIdx > userSrcIdx
                                                      ? 'bg-[#1D4ED8] dark:bg-blue-400'
                                                      : 'bg-slate-300 dark:bg-slate-700'
                                                  }`}
                                                />
                                              )}
                                              {sIdx < train.stops.length - 1 && (
                                                <span
                                                  className={`absolute top-1/2 bottom-0 w-0.5 ${
                                                    inSegment && sIdx < userDstIdx
                                                      ? 'bg-[#1D4ED8] dark:bg-blue-400'
                                                      : 'bg-slate-300 dark:bg-slate-700'
                                                  }`}
                                                />
                                              )}
                                              <span
                                                className={`relative z-10 w-2.5 h-2.5 rounded-full border-2 ${
                                                  isBoarding
                                                    ? 'bg-[#1D4ED8] border-white dark:border-[#061325]'
                                                    : isDest
                                                      ? 'bg-[#EA580C] border-white dark:border-[#061325]'
                                                      : inSegment
                                                        ? 'bg-white dark:bg-[#0B1F3A] border-[#1D4ED8] dark:border-blue-400'
                                                        : 'bg-slate-300 dark:bg-slate-700 border-white dark:border-[#061325]'
                                                }`}
                                              />
                                            </div>

                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-[#0B1F3A] dark:text-white truncate">
                                                  {stop.stationName}
                                                </span>
                                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                                  {stop.stationCode}
                                                </span>
                                                {isBoarding && (
                                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white">
                                                    Boarding
                                                  </span>
                                                )}
                                                {isDest && (
                                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#EA580C] text-white">
                                                    Destination
                                                  </span>
                                                )}
                                                {isOrigin && !isBoarding && (
                                                  <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                                    Origin
                                                  </span>
                                                )}
                                                {isFinal && !isDest && (
                                                  <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                                    Terminus
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                          </div>

                                          <div className="col-span-1 text-center font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                            {isOrigin ? '—' : stop.arrivalTime}
                                          </div>
                                          <div className="col-span-1 text-center font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                            {isFinal ? '—' : stop.departureTime}
                                          </div>
                                          <div className="col-span-2 text-center font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                            {halt}
                                          </div>
                                          <div className="col-span-1 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                            {stop.distanceKm} km
                                          </div>
                                          <div className="col-span-1 text-center font-mono text-slate-500 dark:text-slate-400">
                                            D{stop.dayOffset + 1}
                                          </div>
                                          <div className="col-span-1 text-center font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                            PF {stop.platform}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {/* TAB 2: FARE BREAKDOWN */}
                        {activeTab === 'fare' && (
                          <motion.div
                            key="fare"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700">
                              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200 dark:border-slate-800">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A] dark:text-white">
                                  Fare Breakdown · {activeClass.classCode} ({activeClass.label})
                                </h3>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Quota: {activeClass.fareBreakdown.quota.replace('_', ' ')}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Base Fare</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.baseFare)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Reservation Fee</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.reservationCharge)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Superfast Charge</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.superfastCharge)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Catering / Pantry</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.cateringCharge)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Quota Surcharge</p>
                                  <p className="font-mono font-semibold text-[#EA580C]">
                                    {formatCurrency(activeClass.fareBreakdown.quotaSurcharge)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Taxes (GST)</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.gstAmount)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Other Fee</p>
                                  <p className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                                    {formatCurrency(activeClass.fareBreakdown.otherFee)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">Child (5–11 yrs)</p>
                                  <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                    {formatCurrency(activeClass.fareBreakdown.childFarePerPassenger)}
                                  </p>
                                </div>
                              </div>
                              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">
                                  Total Payable (per Adult)
                                </span>
                                <span className="font-mono font-bold text-base text-[#0B1F3A] dark:text-white">
                                  {formatCurrency(activeClass.fareBreakdown.totalPerAdult)}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {/* TAB 3: MORE TRAIN DETAILS (Coach Composition, Pantry, Facilities, Running Info) */}
                        {activeTab === 'details' && (
                          <motion.div
                            key="details"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700 space-y-4">
                              {/* Coach Composition Strip */}
                              <div>
                                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A] dark:text-white flex items-center gap-1.5 mb-2">
                                  <TrainFront className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                                  Coach Composition (Engine to Rear)
                                </h3>
                                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                                  {(train.coachComposition || []).map((code, ci) => (
                                    <span
                                      key={`${code}-${ci}`}
                                      className={`shrink-0 min-w-[40px] px-2 py-1.5 rounded border font-mono text-[11px] font-bold text-center ${coachBadgeTone(
                                        code
                                      )}`}
                                    >
                                      {code}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {/* Meta Grid */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                                <div className="p-3 rounded-lg bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800">
                                  <p className="text-slate-500 dark:text-slate-400 font-medium">Frequency & Days</p>
                                  <p className="mt-1 font-semibold text-[#0B1F3A] dark:text-white">
                                    {train.frequencyLabel || 'Runs Daily'}
                                  </p>
                                </div>
                                <div className="p-3 rounded-lg bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800">
                                  <p className="text-slate-500 dark:text-slate-400 font-medium inline-flex items-center gap-1">
                                    <UtensilsCrossed className="w-3 h-3 text-[#EA580C]" />
                                    Pantry & Catering
                                  </p>
                                  <p className="mt-1 font-semibold text-[#0B1F3A] dark:text-white">
                                    {train.pantryAvailable
                                      ? 'Pantry Car + E-Catering Available'
                                      : 'Station E-Catering Available'}
                                  </p>
                                </div>
                                <div className="p-3 rounded-lg bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800">
                                  <p className="text-slate-500 dark:text-slate-400 font-medium">Running Status</p>
                                  <p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                    {train.runningStatus}
                                  </p>
                                </div>
                              </div>

                              {/* Onboard & Accessibility Facilities */}
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                  Onboard & Accessibility Facilities
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {(train.facilities || []).map((fac) => (
                                    <span
                                      key={fac}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1F3A] dark:text-slate-200 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-md"
                                    >
                                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                      {fac}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Comparison modal */}
      <AnimatePresence>
        {showCompareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="compare-heading"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-xl max-w-4xl w-full max-h-[85vh] overflow-y-auto p-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 id="compare-heading" className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white">
                  Compare Trains ({source} → {destination})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCompareModal(false)}
                  className="p-2 rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close comparison"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left">
                      <th className="py-3 pr-4 text-xs font-semibold text-slate-500 dark:text-slate-400">Metric</th>
                      {comparedTrains.map((t) => (
                        <th key={t.trainId} className="py-3 px-4 font-display font-bold text-[#0B1F3A] dark:text-white">
                          <div>{t.trainName}</div>
                          <div className="font-mono text-xs font-normal text-slate-500 dark:text-slate-400 mt-0.5">{t.trainNumber}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    <tr>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-medium">Departure / Arrival</td>
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-3 px-4 font-mono text-[#0B1F3A] dark:text-white">
                          {t.departureTime} → {t.arrivalTime}
                          {t.arrivalDayOffset > 0 ? ` (+${t.arrivalDayOffset}d)` : ''}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-medium">Journey Duration</td>
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-3 px-4 font-semibold text-[#0B1F3A] dark:text-white">
                          {formatDuration(t.durationMinutes)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-medium">Lowest Total Fare</td>
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-3 px-4 font-mono font-bold text-[#1D4ED8] dark:text-blue-400">
                          {formatCurrency(t.lowestFare)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-medium">Stops</td>
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-3 px-4 text-[#0B1F3A] dark:text-slate-200">
                          {t.stopsCount === 0 ? 'Non-stop' : `${t.stopsCount} intermediate`}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-medium">Available Seats</td>
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-3 px-4 font-semibold text-emerald-700 dark:text-emerald-400">
                          {t.totalAvailableSeats} seats
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-4 pr-4" />
                      {comparedTrains.map((t) => (
                        <td key={t.trainId} className="py-4 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setShowCompareModal(false);
                              goSelectSeat(t, t.classSummaries[0].classCode);
                            }}
                            className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-md transition-colors cursor-pointer"
                          >
                            Book Now
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
