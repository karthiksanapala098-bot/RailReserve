import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Clock,
  Info,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  TrainFront,
} from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { RailLoader } from '../components/RailLoader';
import { formatDuration } from '../utils/format';

interface TrackableTrainSummary {
  trainId: string;
  trainNumber: string;
  trainName: string;
  type: string;
  sourceCode: string;
  sourceCity: string;
  destinationCode: string;
  destinationCity: string;
  departureTime: string;
  arrivalTime: string;
  stopsCount: number;
}

interface TrackingStopState {
  stationCode: string;
  stationName: string;
  city: string;
  platform: number;
  distanceKm: number;
  scheduledArrival: string;
  scheduledDeparture: string;
  estimatedArrival: string;
  dayOffset: number;
  status: 'COMPLETED' | 'CURRENT' | 'UPCOMING';
  progressPct: number;
  schematicX: number;
  schematicY: number;
}

interface TrackingSnapshot {
  provider: string;
  isSimulated: boolean;
  label: string;
  pnr?: string;
  bookingStatus?: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  trainType: string;
  journeyDate: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  totalDistanceKm: number;
  coveredDistanceKm: number;
  remainingDistanceKm: number;
  totalDurationMinutes: number;
  elapsedMinutes: number;
  progressPercent: number;
  speedKmh: number;
  delayMinutes: number;
  journeyPhase: 'NOT_STARTED' | 'EN_ROUTE' | 'AT_STATION' | 'COMPLETED';
  currentStationCode: string;
  currentStationName: string;
  nextStationCode: string | null;
  nextStationName: string | null;
  etaToNextMinutes: number | null;
  trainPosition: {
    schematicX: number;
    schematicY: number;
  };
  stops: TrackingStopState[];
  timestamp: string;
}

export const LiveTrackerPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPnr = searchParams.get('pnr') || '';
  const initialTrainId = searchParams.get('trainId') || '';

  const [trains, setTrains] = useState<TrackableTrainSummary[]>([]);
  const [pnrInput, setPnrInput] = useState(initialPnr);
  const [activeMode, setActiveMode] = useState<'pnr' | 'train'>(initialPnr ? 'pnr' : 'train');
  const [selectedTrainId, setSelectedTrainId] = useState(initialTrainId);
  const [snapshot, setSnapshot] = useState<TrackingSnapshot | null>(null);
  const [selectedStop, setSelectedStop] = useState<TrackingStopState | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Simulation playback controls + auto/manual refresh
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(10);
  const [simProgress, setSimProgress] = useState<number | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState('');

  const loadSnapshot = useCallback(
    async (opts: { pnr?: string; trainId?: string; progress?: number }) => {
      setError('');
      try {
        const q = typeof opts.progress === 'number' ? `?progress=${opts.progress.toFixed(1)}` : '';
        if (opts.pnr) {
          const res = await api.get<{ tracking: TrackingSnapshot }>(
            `/tracker/pnr/${encodeURIComponent(opts.pnr.trim().toUpperCase())}${q}`
          );
          setSnapshot(res.data.tracking);
          setSimProgress(res.data.tracking.progressPercent);
          setSelectedStop((prev) =>
            prev
              ? res.data.tracking.stops.find((s) => s.stationCode === prev.stationCode) || res.data.tracking.stops[0]
              : res.data.tracking.stops[0]
          );
        } else if (opts.trainId) {
          const res = await api.get<{ tracking: TrackingSnapshot }>(
            `/tracker/train/${encodeURIComponent(opts.trainId)}${q}`
          );
          setSnapshot(res.data.tracking);
          setSimProgress(res.data.tracking.progressPercent);
          setSelectedStop((prev) =>
            prev
              ? res.data.tracking.stops.find((s) => s.stationCode === prev.stationCode) || res.data.tracking.stops[0]
              : res.data.tracking.stops[0]
          );
        }
      } catch (err) {
        setError(extractApiError(err, 'Unable to load tracking snapshot.'));
        setSnapshot(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLastRefreshed(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    },
    []
  );

  const handleManualRefresh = useCallback(() => {
    if (!snapshot) return;
    setRefreshing(true);
    if (activeMode === 'pnr' && snapshot.pnr) {
      loadSnapshot({ pnr: snapshot.pnr, progress: simProgress ?? undefined });
    } else {
      loadSnapshot({ trainId: snapshot.trainId, progress: simProgress ?? undefined });
    }
  }, [snapshot, activeMode, simProgress, loadSnapshot]);

  // Optional 15s automatic refresh
  useEffect(() => {
    if (!autoRefresh || !snapshot) return;
    const id = window.setInterval(() => {
      handleManualRefresh();
    }, 15000);
    return () => window.clearInterval(id);
  }, [autoRefresh, snapshot, handleManualRefresh]);

  // Load trackable train list initially
  useEffect(() => {
    api
      .get<{ trains: TrackableTrainSummary[] }>('/tracker/trains')
      .then((res) => {
        const list = res.data.trains || [];
        setTrains(list);
        if (initialPnr) {
          setActiveMode('pnr');
          loadSnapshot({ pnr: initialPnr });
        } else if (initialTrainId) {
          setSelectedTrainId(initialTrainId);
          loadSnapshot({ trainId: initialTrainId });
        } else if (list.length > 0) {
          setSelectedTrainId(list[0].trainId);
          loadSnapshot({ trainId: list[0].trainId });
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        setError(extractApiError(err, 'Could not load train list.'));
        setLoading(false);
      });
  }, [initialPnr, initialTrainId, loadSnapshot]);

  // Smooth local simulation loop advancing progress along configured schedule
  useEffect(() => {
    if (!isPlaying || !snapshot || simProgress === null || simProgress >= 100) return;
    const id = window.setInterval(() => {
      setSimProgress((prev) => {
        if (prev === null) return null;
        const step = 0.08 * speedMultiplier;
        const next = Math.min(100, prev + step);
        if (next >= 100) setIsPlaying(false);
        return next;
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [isPlaying, snapshot, simProgress, speedMultiplier]);

  // Derive live interpolated display snapshot directly from simProgress
  const liveView = useMemo(() => {
    if (!snapshot) return null;
    const pct = simProgress ?? snapshot.progressPercent;
    const stops = snapshot.stops;
    let segIdx = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      if (pct >= stops[i].progressPct && pct <= stops[i + 1].progressPct) {
        segIdx = i;
        break;
      }
      if (pct > stops[i + 1].progressPct) segIdx = i + 1;
    }
    if (segIdx >= stops.length - 1) segIdx = Math.max(0, stops.length - 2);
    const a = stops[segIdx];
    const b = stops[segIdx + 1] || a;
    const span = Math.max(0.01, b.progressPct - a.progressPct);
    const t = Math.max(0, Math.min(1, (pct - a.progressPct) / span));

    const trainX = a.schematicX + (b.schematicX - a.schematicX) * t;
    const trainY = a.schematicY + (b.schematicY - a.schematicY) * t;

    const updatedStops: TrackingStopState[] = stops.map((s, idx) => {
      let status: TrackingStopState['status'] = 'UPCOMING';
      if (pct >= s.progressPct + 1.5 || (idx === stops.length - 1 && pct >= 99.5)) {
        status = 'COMPLETED';
      } else if (Math.abs(pct - s.progressPct) <= 1.5) {
        status = 'CURRENT';
      }
      return { ...s, status };
    });

    const nextStop = pct >= 99.5 ? null : updatedStops[segIdx + 1] || null;
    const coveredKm = Math.round((pct / 100) * snapshot.totalDistanceKm);
    const etaMins = nextStop
      ? Math.max(1, Math.round(((nextStop.progressPct - pct) / 100) * snapshot.totalDurationMinutes))
      : null;
    const speedKmh =
      pct <= 0.5 || pct >= 99.5
        ? 0
        : Math.max(68, Math.min(128, Math.round(snapshot.totalDistanceKm / Math.max(1, snapshot.totalDurationMinutes / 60) + Math.sin(pct * 0.3) * 10)));

    const prevStop = segIdx >= 0 ? updatedStops[segIdx] : null;
    const curStop = updatedStops.find((s) => s.status === 'CURRENT') || prevStop;

    return {
      pct,
      trainX,
      trainY,
      stops: updatedStops,
      coveredKm,
      remainingKm: Math.max(0, snapshot.totalDistanceKm - coveredKm),
      prevStop,
      curStop,
      nextStop,
      etaMins,
      speedKmh,
      phaseLabel:
        pct >= 99.5 ? 'Arrived at destination' : pct <= 0.5 ? 'Awaiting departure' : 'In transit (Simulated)',
    };
  }, [snapshot, simProgress]);

  const handleSearchPnr = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pnrInput.trim().toUpperCase();
    if (!clean) {
      setError('Enter a RailReserve PNR number.');
      return;
    }
    setActiveMode('pnr');
    setLoading(true);
    setSearchParams({ pnr: clean });
    loadSnapshot({ pnr: clean });
  };

  const handleSelectTrain = (trainId: string) => {
    setSelectedTrainId(trainId);
    setActiveMode('train');
    setLoading(true);
    setPnrInput('');
    setSearchParams({ trainId });
    loadSnapshot({ trainId });
  };

  const fullPathD = useMemo(() => {
    if (!liveView || liveView.stops.length === 0) return '';
    return liveView.stops
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${s.schematicX} ${s.schematicY}`)
      .join(' ');
  }, [liveView]);

  const completedPathD = useMemo(() => {
    if (!liveView || liveView.stops.length === 0) return '';
    const pts: string[] = [];
    for (const s of liveView.stops) {
      if (s.progressPct <= liveView.pct) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${s.schematicX} ${s.schematicY}`);
      }
    }
    if (pts.length === 0) {
      const first = liveView.stops[0];
      return `M ${first.schematicX} ${first.schematicY} L ${liveView.trainX} ${liveView.trainY}`;
    }
    pts.push(`L ${liveView.trainX.toFixed(1)} ${liveView.trainY.toFixed(1)}`);
    return pts.join(' ');
  }, [liveView]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#EA580C] tracking-wide mb-1.5">
            DEMO LIVE TRACKING · Simulated from Configured Schedules
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1F3A] dark:text-white">
            Live Train Tracker
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl">
            Enter a RailReserve PNR or select a demo corridor train to preview simulated journey progress, upcoming stops, and an interactive schematic route map.
          </p>
        </div>

        <div className="flex items-start gap-2 max-w-sm text-xs text-slate-600 dark:text-slate-300 bg-blue-50 dark:bg-[#0B1F3A] border border-blue-200 dark:border-blue-800/70 rounded-xl p-3">
          <Info className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0 mt-0.5" />
          <span>
            No external live GPS railway API is connected. Positions and ETAs are simulated from RailReserve demo schedules via a pluggable tracking provider layer.
          </span>
        </div>
      </div>

      {/* Controls Bar: PNR Lookup + Train Switcher */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleSearchPnr}
          className="lg:col-span-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={pnrInput}
              onChange={(e) => setPnrInput(e.target.value.toUpperCase())}
              placeholder="Track by PNR (e.g. RR8K4P2M9X)"
              className="w-full h-11 pl-9 pr-3 font-mono text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:border-[#1D4ED8] focus:outline-none uppercase"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Track PNR
          </button>
        </form>

        <div className="lg:col-span-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <label htmlFor="tracker-train-select" className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Or browse demo train:
          </label>
          <select
            id="tracker-train-select"
            value={activeMode === 'train' ? selectedTrainId : ''}
            onChange={(e) => e.target.value && handleSelectTrain(e.target.value)}
            className="flex-1 h-11 px-3 text-sm font-medium bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="" disabled>Select a train service...</option>
            {trains.map((t) => (
              <option key={t.trainId} value={t.trainId}>
                {t.trainNumber} · {t.trainName} ({t.sourceCode} → {t.destinationCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="mt-5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <RailLoader label="Preparing schematic route map and journey schedule..." />
      ) : snapshot && liveView ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 space-y-6"
        >
          {/* Journey Summary Strip */}
          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{snapshot.trainNumber}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-semibold text-[#EA580C]">{snapshot.label}</span>
                  {snapshot.pnr && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">PNR {snapshot.pnr}</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                  {snapshot.trainName}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {snapshot.sourceCode} ({snapshot.departureTime}) → {snapshot.destinationCode} ({snapshot.arrivalTime}) ·{' '}
                  {formatDuration(snapshot.totalDurationMinutes)} · {snapshot.totalDistanceKm} km
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 text-sm tabular-nums">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Progress</p>
                  <p className="font-mono text-xl font-bold text-[#1D4ED8] dark:text-blue-400">
                    {Math.round(liveView.pct)}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Sim Speed</p>
                  <p className="font-mono text-xl font-bold text-[#0B1F3A] dark:text-white">
                    {liveView.speedKmh} <span className="text-xs font-sans font-normal text-slate-500">km/h</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Distance Left</p>
                  <p className="font-mono text-xl font-bold text-[#0B1F3A] dark:text-white">
                    {liveView.remainingKm} <span className="text-xs font-sans font-normal text-slate-500">km</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Next Stop ETA</p>
                  <p className="font-mono text-xl font-bold text-[#EA580C]">
                    {liveView.etaMins !== null ? `${liveView.etaMins}m` : 'Arrived'}
                  </p>
                </div>
              </div>
            </div>

            {/* Linear animated progress bar + Playback controls */}
            <div className="pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">{liveView.phaseLabel}</span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {liveView.coveredKm} km covered · Demo schedule offset:{' '}
                  {snapshot.delayMinutes === 0 ? 'On time' : `+${snapshot.delayMinutes} min`}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={liveView.pct}
                  aria-label="Scrub simulated journey progress"
                  onChange={(e) => {
                    setIsPlaying(false);
                    setSimProgress(Number(e.target.value));
                  }}
                  className="flex-1 accent-[#EA580C] cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (liveView.pct >= 100) setSimProgress(0);
                      setIsPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B1F3A] dark:bg-[#1D4ED8] hover:bg-[#1D4ED8] dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      activeMode === 'pnr' && snapshot.pnr
                        ? loadSnapshot({ pnr: snapshot.pnr })
                        : loadSnapshot({ trainId: snapshot.trainId })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Clock
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={refreshing}
                    onClick={handleManualRefresh}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-md transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    {refreshing ? 'Refreshing...' : 'Refresh'}
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRefresh}
                      onChange={(e) => setAutoRefresh(e.target.checked)}
                      className="accent-[#1D4ED8]"
                    />
                    Auto (15s)
                  </label>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                    {[1, 10, 60].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setSpeedMultiplier(mult)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          speedMultiplier === mult
                            ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
                        }`}
                      >
                        {mult}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {lastRefreshed && (
                <p className="text-[11px] text-slate-400">Last refreshed: {lastRefreshed}</p>
              )}
            </div>

            {/* Previous / Current / Next Station Cards */}
            <div className="pt-5 mt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#061325] border border-slate-200 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400 font-medium">Previous Station</p>
                <p className="font-bold text-[#0B1F3A] dark:text-white mt-0.5 truncate">
                  {liveView.prevStop ? `${liveView.prevStop.stationCode} · ${liveView.prevStop.stationName}` : '—'}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                  Dep {liveView.prevStop?.scheduledDeparture || '—'} · PF {liveView.prevStop?.platform || '—'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800">
                <p className="text-[#1D4ED8] dark:text-blue-400 font-semibold">Current Location (Sim)</p>
                <p className="font-bold text-[#0B1F3A] dark:text-white mt-0.5 truncate">
                  {liveView.curStop ? `${liveView.curStop.stationCode} · ${liveView.curStop.stationName}` : liveView.phaseLabel}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                  {liveView.coveredKm} km travelled · {snapshot.delayMinutes === 0 ? 'On Time' : `+${snapshot.delayMinutes}m delay`}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/80">
                <p className="text-[#EA580C] font-semibold">Next Station</p>
                <p className="font-bold text-[#0B1F3A] dark:text-white mt-0.5 truncate">
                  {liveView.nextStop ? `${liveView.nextStop.stationCode} · ${liveView.nextStop.stationName}` : 'Final Destination Reached'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                  {liveView.nextStop
                    ? `ETA ${liveView.nextStop.estimatedArrival} (${liveView.etaMins}m) · PF ${liveView.nextStop.platform}`
                    : 'Journey completed'}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Schematic Route Map */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                  Interactive Schematic Route Map
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Click any station node to inspect details
                </span>
              </div>

              <div className="relative flex-1 min-h-[260px] bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex items-center justify-center p-2">
                <svg viewBox="0 0 1000 340" className="w-full h-full max-h-[340px]" role="img" aria-label={`Schematic corridor map from ${snapshot.sourceName} to ${snapshot.destinationName}`}>
                  {/* Subtle coordinate grid */}
                  <defs>
                    <pattern id="rr-map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path
                        d="M 40 0 L 0 0 0 40"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.6"
                        className="text-slate-300/70 dark:text-slate-800"
                      />
                    </pattern>
                  </defs>
                  <rect width="1000" height="340" fill="url(#rr-map-grid)" />

                  {/* Remaining route track */}
                  <path
                    d={fullPathD}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="10 8"
                    className="text-slate-300 dark:text-slate-700"
                  />

                  {/* Completed route track */}
                  <path
                    d={completedPathD}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Station nodes */}
                  {liveView.stops.map((st) => {
                    const isSelected = selectedStop?.stationCode === st.stationCode;
                    const fill =
                      st.status === 'COMPLETED'
                        ? '#1D4ED8'
                        : st.status === 'CURRENT'
                          ? '#EA580C'
                          : '#FFFFFF';
                    const stroke =
                      st.status === 'UPCOMING' ? '#64748B' : st.status === 'CURRENT' ? '#C2410C' : '#0B1F3A';
                    return (
                      <g
                        key={st.stationCode}
                        transform={`translate(${st.schematicX}, ${st.schematicY})`}
                        onClick={() => setSelectedStop(st)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle r="18" fill="#1D4ED8" opacity="0.18" />
                        )}
                        <circle r="10" fill={fill} stroke={stroke} strokeWidth="3" />
                        <text
                          y="-20"
                          textAnchor="middle"
                          className="fill-[#0B1F3A] dark:fill-white font-mono text-[13px] font-bold"
                        >
                          {st.stationCode}
                        </text>
                        <text
                          y="28"
                          textAnchor="middle"
                          className="fill-slate-600 dark:fill-slate-300 text-[11px] font-medium"
                        >
                          {st.city}
                        </text>
                      </g>
                    );
                  })}

                  {/* Animated Moving Train Marker */}
                  <g
                    transform={`translate(${liveView.trainX}, ${liveView.trainY})`}
                    style={{ transition: 'transform 450ms linear' }}
                  >
                    <circle r="19" fill="#EA580C" opacity="0.2" />
                    <circle r="13" fill="#EA580C" stroke="#FFFFFF" strokeWidth="2.5" />
                    <g transform="translate(-7, -7)">
                      <TrainFront width={14} height={14} className="text-white" />
                    </g>
                  </g>
                </svg>
              </div>
            </div>

            {/* Selected Station Inspector */}
            <aside className="lg:col-span-4 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400">Station Details</p>
                {selectedStop ? (
                  <>
                    <h3 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                      {selectedStop.stationName}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                      {selectedStop.city} · Code <span className="font-mono font-semibold">{selectedStop.stationCode}</span>
                    </p>

                    <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800 text-sm tabular-nums">
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Status</span>
                        <span
                          className={`font-semibold ${
                            selectedStop.status === 'COMPLETED'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : selectedStop.status === 'CURRENT'
                                ? 'text-[#EA580C]'
                                : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {selectedStop.status}
                        </span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Scheduled Arrival</span>
                        <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                          {selectedStop.scheduledArrival}
                        </span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Estimated Arrival</span>
                        <span className="font-mono font-semibold text-[#1D4ED8] dark:text-blue-400">
                          {selectedStop.estimatedArrival}
                        </span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Scheduled Departure</span>
                        <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                          {selectedStop.scheduledDeparture}
                        </span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Platform</span>
                        <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                          PF {selectedStop.platform}
                        </span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Distance from Origin</span>
                        <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">
                          {selectedStop.distanceKm} km
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">Click any station on the map to inspect details.</p>
                )}
              </div>

              <p className="mt-6 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                Schematic map (not live GPS coordinates)
              </p>
            </aside>
          </div>

          {/* Animated Stop-by-Stop Vertical Timeline */}
          <section className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white mb-5">
              Journey Stop Timeline
            </h3>

            <ol className="relative space-y-5 ml-3 border-l-2 border-slate-200 dark:border-slate-700 pl-6">
              {liveView.stops.map((st, idx) => {
                const isDone = st.status === 'COMPLETED';
                const isCur = st.status === 'CURRENT';
                return (
                  <motion.li
                    key={st.stationCode}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.25 }}
                    className="relative"
                  >
                    <span
                      className={`absolute -left-[33px] top-1.5 w-4 h-4 rounded-full border-2 ${
                        isCur
                          ? 'bg-[#EA580C] border-white dark:border-[#0B1F3A] ring-4 ring-[#EA580C]/25'
                          : isDone
                            ? 'bg-[#1D4ED8] border-white dark:border-[#0B1F3A]'
                            : 'bg-white dark:bg-[#061325] border-slate-400 dark:border-slate-500'
                      }`}
                    />
                    <div
                      onClick={() => setSelectedStop(st)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-[#122E54]/60 cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">
                            {st.stationCode}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Platform {st.platform}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={`font-semibold ${
                              isDone
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : isCur
                                  ? 'text-[#EA580C]'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isDone ? 'Departed' : isCur ? 'At station' : 'Upcoming'}
                          </span>
                        </div>
                        <p className="font-display font-semibold text-[#0B1F3A] dark:text-white mt-0.5">
                          {st.stationName}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 text-xs sm:text-sm tabular-nums text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Arr <strong className="font-mono text-[#0B1F3A] dark:text-white">{st.estimatedArrival}</strong>
                        </span>
                        <span>
                          Dep <strong className="font-mono text-[#0B1F3A] dark:text-white">{st.scheduledDeparture}</strong>
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">{st.distanceKm} km</span>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </section>
        </motion.div>
      ) : (
        <div className="mt-8 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <TrainFront className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
            Select a train or enter a PNR to begin tracking
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Track simulated stop progress and schematic route positions for any active RailReserve corridor.
          </p>
        </div>
      )}
    </div>
  );
};
