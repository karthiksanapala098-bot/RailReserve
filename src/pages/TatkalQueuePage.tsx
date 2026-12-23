import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, ShieldCheck, Timer, TrainFront } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { RailLoader } from '../components/RailLoader';
import { formatCurrency, getTomorrowIso } from '../utils/format';

interface EligibleTrain {
  trainId: string;
  trainNumber: string;
  trainName: string;
  sourceCode: string;
  destinationCode: string;
  departureTime: string;
  classes: string[];
  tatkalSeatsAvailable: number;
}

interface TatkalToken {
  id: string;
  token: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  sourceCode: string;
  destinationCode: string;
  journeyDate: string;
  classCode: string;
  passengerCount: number;
  initialPosition: number;
  status: 'WAITING' | 'READY' | 'CONFIRMED' | 'EXPIRED';
  confirmedPnr?: string;
  paymentRef?: string;
  totalFare?: number;
}

export const TatkalQueuePage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { refreshNotifications } = useNotifications();

  const [acWindow, setAcWindow] = useState('');
  const [nonAcWindow, setNonAcWindow] = useState('');
  const [eligibleTrains, setEligibleTrains] = useState<EligibleTrain[]>([]);
  const [loading, setLoading] = useState(true);

  const [tatkalMode, setTatkalMode] = useState<'TATKAL' | 'PREMIUM_TATKAL'>('TATKAL');
  const [selectedTrainId, setSelectedTrainId] = useState('');
  const [classCode, setClassCode] = useState<'SL' | '3A' | '2A' | '1A' | 'CC' | 'EC'>('3A');
  const [passengerCount, setPassengerCount] = useState(1);
  const [journeyDate, setJourneyDate] = useState(getTomorrowIso());
  const [joining, setJoining] = useState(false);

  const [activeToken, setActiveToken] = useState<TatkalToken | null>(null);
  const [queuePos, setQueuePos] = useState(0);
  const [waitSec, setWaitSec] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [confirming, setConfirming] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{
        acWindow: string;
        nonAcWindow: string;
        eligibleTrains: EligibleTrain[];
      }>('/tatkal/status');
      setAcWindow(res.data.acWindow);
      setNonAcWindow(res.data.nonAcWindow);
      const list = res.data.eligibleTrains || [];
      setEligibleTrains(list);
      if (list.length > 0 && !selectedTrainId) setSelectedTrainId(list[0].trainId);

      if (user) {
        const myRes = await api.get<{ tokens: TatkalToken[] }>('/tatkal/my');
        const active = (myRes.data.tokens || []).find((t) => t.status === 'WAITING' || t.status === 'READY');
        if (active) setActiveToken(active);
      }
    } catch (err) {
      notify({ title: 'Could not load Tatkal status', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [user, selectedTrainId, notify]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Poll real backend queue position until turn is READY
  useEffect(() => {
    if (!user || !activeToken || activeToken.status !== 'WAITING') return;
    const poll = async () => {
      try {
        const res = await api.get<{
          entry: TatkalToken;
          currentPosition: number;
          estimatedWaitSeconds: number;
          progressPct: number;
        }>(`/tatkal/token/${activeToken.id}`);
        setActiveToken(res.data.entry);
        setQueuePos(res.data.currentPosition);
        setWaitSec(res.data.estimatedWaitSeconds);
        setProgressPct(res.data.progressPct);
        if (res.data.entry.status === 'READY') {
          await refreshNotifications();
          notify({
            title: 'Your Tatkal turn has arrived!',
            description: `Token ${res.data.entry.token} is now unlocked for confirmation.`,
            tone: 'success',
          });
        }
      } catch {
        // Ignore transient poll error
      }
    };
    poll();
    const id = window.setInterval(poll, 1200);
    return () => window.clearInterval(id);
  }, [user, activeToken?.id, activeToken?.status, notify, refreshNotifications]);

  const handleJoinQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to join the Tatkal virtual queue.', tone: 'info' });
      return;
    }
    setJoining(true);
    try {
      const res = await api.post<{ entry: TatkalToken }>('/tatkal/join', {
        trainId: selectedTrainId,
        journeyDate,
        classCode,
        passengerCount,
      });
      setActiveToken(res.data.entry);
      setQueuePos(res.data.entry.initialPosition);
      setProgressPct(res.data.entry.status === 'READY' ? 100 : 12);
      await refreshNotifications();
      notify({
        title: `Joined Tatkal Queue (${res.data.entry.token})`,
        description: 'Duplicate requests are blocked automatically while your slot advances.',
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Queue join failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setJoining(false);
    }
  };

  const handleConfirmSlot = async () => {
    if (!activeToken) return;
    setConfirming(true);
    try {
      const res = await api.post<{ entry: TatkalToken }>(`/tatkal/token/${activeToken.id}/confirm`);
      setActiveToken(res.data.entry);
      await refreshNotifications();
      notify({
        title: 'Tatkal ticket confirmed!',
        description: `PNR ${res.data.entry.confirmedPnr} · Payment ref ${res.data.entry.paymentRef}`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Could not confirm booking', description: extractApiError(err, 'Wait until turn is ready.'), tone: 'error' });
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Checking Tatkal booking queue availability..." />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            Fair Virtual Queue · Demo Simulation Mode (Not Official Railway Queue)
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            Tatkal & Premium Tatkal Queue
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Compare Tatkal and Premium Tatkal quotas, review opening timings and eligibility, and test a fair token-based queue workflow. This demo queue does not guarantee an official railway booking position.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5">
            <p className="text-slate-500 dark:text-slate-400">AC Classes Window</p>
            <p className="font-semibold text-[#0B1F3A] dark:text-white">{acWindow}</p>
          </div>
          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5">
            <p className="text-slate-500 dark:text-slate-400">Non-AC (Sleeper) Window</p>
            <p className="font-semibold text-[#0B1F3A] dark:text-white">{nonAcWindow}</p>
          </div>
        </div>
      </div>

      {/* Separate Tatkal vs Premium Tatkal Selector */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTatkalMode('TATKAL')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            tatkalMode === 'TATKAL'
              ? 'bg-violet-50/70 dark:bg-violet-950/35 border-violet-500 ring-2 ring-violet-500/30'
              : 'bg-white dark:bg-[#0B1F3A] border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">Tatkal Quota (TQ)</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Fixed capped surcharge (demo ~25%, max ₹200 SL / ₹400 AC) · Up to 4 passengers · No concession
          </p>
        </button>
        <button
          type="button"
          onClick={() => setTatkalMode('PREMIUM_TATKAL')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            tatkalMode === 'PREMIUM_TATKAL'
              ? 'bg-orange-50/70 dark:bg-orange-950/30 border-[#EA580C] ring-2 ring-[#EA580C]/30'
              : 'bg-white dark:bg-[#0B1F3A] border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">Premium Tatkal (PT)</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Dynamic demand fare (demo ~48%, max ₹350 SL / ₹750 AC) · Confirmed berths only · Photo ID required
          </p>
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleJoinQueue}
          className="lg:col-span-5 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Timer className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            Enter {tatkalMode === 'PREMIUM_TATKAL' ? 'Premium Tatkal' : 'Tatkal'} Queue
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Train Service</label>
            <select
              value={selectedTrainId}
              onChange={(e) => setSelectedTrainId(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {eligibleTrains.map((t) => (
                <option key={t.trainId} value={t.trainId}>
                  {t.trainNumber} · {t.trainName} ({t.tatkalSeatsAvailable} Tatkal seats)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-1">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Class</label>
              <select
                value={classCode}
                onChange={(e) => setClassCode(e.target.value as typeof classCode)}
                className="w-full h-11 px-2 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="SL">SL</option>
                <option value="3A">3A</option>
                <option value="2A">2A</option>
                <option value="1A">1A</option>
                <option value="CC">CC</option>
                <option value="EC">EC</option>
              </select>
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Passengers</label>
              <select
                value={passengerCount}
                onChange={(e) => setPassengerCount(Number(e.target.value))}
                className="w-full h-11 px-2 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Date</label>
              <input
                type="date"
                value={journeyDate}
                onChange={(e) => setJourneyDate(e.target.value)}
                className="w-full h-11 px-2 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-start gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            Eligibility: Max 4 passengers per booking, valid ID at boarding. Demo simulation only — not an official railway queue.
          </p>

          <Link
            to={`/search?classCode=${classCode}&date=${journeyDate}`}
            className="block text-center text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline"
          >
            Or compare {tatkalMode === 'PREMIUM_TATKAL' ? 'Premium Tatkal' : 'Tatkal'} fares in Search Trains →
          </Link>

          {!user ? (
            <Link
              to="/login?redirect=/tatkal"
              className="w-full h-11 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center"
            >
              Sign In to Join Queue
            </Link>
          ) : (
            <button
              type="submit"
              disabled={joining}
              className="w-full h-11 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {joining ? 'Assigning Queue Token...' : `Join ${tatkalMode === 'PREMIUM_TATKAL' ? 'Premium Tatkal' : 'Tatkal'} Queue`}
            </button>
          )}
        </form>

        {/* Live Virtual Queue Monitor */}
        <div className="lg:col-span-7">
          {!activeToken ? (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
              <TrainFront className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                No active Tatkal queue token
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Select a train and join the fair virtual queue to receive a live position token.
              </p>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                    Active Queue Token
                  </p>
                  <p className="font-mono text-3xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                    {activeToken.token}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {activeToken.trainNumber} · {activeToken.trainName} ({activeToken.sourceCode} → {activeToken.destinationCode}) · {activeToken.classCode}
                  </p>
                </div>

                <div className="text-right tabular-nums">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeToken.status === 'WAITING' ? 'Queue Position' : 'Slot Status'}
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#EA580C]">
                    {activeToken.status === 'WAITING'
                      ? `#${queuePos}`
                      : activeToken.status === 'READY'
                        ? 'Your Turn'
                        : 'Confirmed'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>Queue progress</span>
                  <span>
                    {activeToken.status === 'WAITING'
                      ? `Est. wait ${waitSec}s (demo speed)`
                      : `${progressPct}% complete`}
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-100 dark:bg-[#061325] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      activeToken.status === 'CONFIRMED'
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-[#1D4ED8] to-[#EA580C]'
                    }`}
                    style={{ width: `${activeToken.status === 'CONFIRMED' || activeToken.status === 'READY' ? 100 : progressPct}%` }}
                  />
                </div>
              </div>

              {activeToken.status === 'WAITING' && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#061325] p-4 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                  Keep this screen open. Your checkout button unlocks automatically as soon as your queue turn arrives.
                </div>
              )}

              {activeToken.status === 'READY' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-sm text-emerald-800 dark:text-emerald-300 font-medium">
                    Slot unlocked! Confirm your Tatkal demo reservation below ({activeToken.passengerCount} passenger(s), {activeToken.classCode}).
                  </div>
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={handleConfirmSlot}
                    className="w-full h-11 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {confirming ? 'Processing Demo Payment...' : 'Confirm Tatkal Booking & Pay'}
                  </button>
                </div>
              )}

              {activeToken.status === 'CONFIRMED' && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-5 space-y-2">
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-5 h-5" /> Tatkal Booking Confirmed
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 tabular-nums">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">PNR Number</p>
                      <p className="font-mono font-bold text-[#0B1F3A] dark:text-white">{activeToken.confirmedPnr}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Payment Reference</p>
                      <p className="font-mono font-bold text-[#0B1F3A] dark:text-white">{activeToken.paymentRef}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Total Paid (incl. Tatkal)</p>
                      <p className="font-mono font-bold text-[#EA580C]">
                        {formatCurrency(activeToken.totalFare || 0)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveToken(null)}
                    className="mt-3 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Start another Tatkal queue request
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
