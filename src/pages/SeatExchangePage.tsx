import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, Lock, Plus, ShieldCheck } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { RailLoader } from '../components/RailLoader';
import { formatDateReadable, getTomorrowIso } from '../utils/format';

interface ExchangeListing {
  id: string;
  exchangeCode: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  classCode: string;
  currentCoach: string;
  currentSeat: string;
  currentBerth: string;
  preferredCoach: string;
  preferredSeat: string;
  preferredBerth: string;
  note?: string;
  status: 'OPEN' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
  matchedCoach?: string;
  matchedSeat?: string;
  requesterApproved: boolean;
  partnerApproved: boolean;
  isMine: boolean;
  isMatchedWithMe: boolean;
}

export const SeatExchangePage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();

  const [exchanges, setExchanges] = useState<ExchangeListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTrain, setFilterTrain] = useState('');

  // Create form
  const [trainNumber, setTrainNumber] = useState('12952');
  const [trainName, setTrainName] = useState('Capital Blue Express');
  const [journeyDate, setJourneyDate] = useState(getTomorrowIso());
  const [classCode, setClassCode] = useState<'SL' | '3A' | '2A' | '1A' | 'CC' | 'EC'>('3A');
  const [currentCoach, setCurrentCoach] = useState('B1');
  const [currentSeat, setCurrentSeat] = useState('');
  const [currentBerth, setCurrentBerth] = useState('Upper Berth');
  const [preferredCoach, setPreferredCoach] = useState('B1');
  const [preferredSeat, setPreferredSeat] = useState('Any Lower');
  const [preferredBerth, setPreferredBerth] = useState('Lower Berth');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);

  // Swap modal state
  const [swapTarget, setSwapTarget] = useState<ExchangeListing | null>(null);
  const [partnerCoach, setPartnerCoach] = useState('B1');
  const [partnerSeat, setPartnerSeat] = useState('');

  const loadExchanges = useCallback(async () => {
    setLoading(true);
    try {
      const q = filterTrain.trim() ? `?trainNumber=${encodeURIComponent(filterTrain.trim())}` : '';
      const res = await api.get<{ exchanges: ExchangeListing[] }>(`/exchange${q}`);
      setExchanges(res.data.exchanges || []);
    } catch (err) {
      notify({ title: 'Could not load seat exchanges', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [filterTrain, notify]);

  useEffect(() => {
    loadExchanges();
  }, [loadExchanges]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to post an anonymous exchange.', tone: 'info' });
      return;
    }
    setCreating(true);
    try {
      const res = await api.post<{ exchange: ExchangeListing }>('/exchange', {
        trainNumber,
        trainName,
        journeyDate,
        classCode,
        currentCoach,
        currentSeat,
        currentBerth,
        preferredCoach,
        preferredSeat,
        preferredBerth,
        note: note.trim() || undefined,
      });
      setExchanges((prev) => [res.data.exchange, ...prev]);
      setCurrentSeat('');
      setNote('');
      notify({
        title: 'Anonymous listing posted',
        description: `Code ${res.data.exchange.exchangeCode} shows only coach and seat number.`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Could not post listing', description: extractApiError(err, 'Verify seat details.'), tone: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (
    id: string,
    action: 'REQUEST_SWAP' | 'CONFIRM' | 'REJECT',
    extra?: { partnerCoach?: string; partnerSeat?: string }
  ) => {
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to participate in seat exchanges.', tone: 'info' });
      return;
    }
    try {
      const res = await api.post<{ exchange: ExchangeListing }>(`/exchange/${id}/respond`, {
        action,
        ...extra,
      });
      setExchanges((prev) => prev.map((e) => (e.id === id ? res.data.exchange : e)));
      setSwapTarget(null);
      notify({
        title:
          res.data.exchange.status === 'CONFIRMED'
            ? 'Seat swap confirmed!'
            : action === 'REJECT'
              ? 'Exchange declined'
              : 'Swap request recorded',
        description:
          res.data.exchange.status === 'CONFIRMED'
            ? 'Both passengers agreed explicitly to exchange seats.'
            : 'Mutual confirmation is required from both travelers before finalizing.',
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Action failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Privacy-Protected Exchange · Coach & Seat Only
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            Anonymous Seat Exchange
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Offer or request berth swaps with fellow passengers without exposing names, phone numbers, emails, or PNR records. Both passengers must explicitly confirm before a swap locks.
          </p>
        </div>

        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2 max-w-sm">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Public listings strictly omit passenger identity and PNR details on the server before returning data.</span>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Post Exchange Form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5"
        >
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#1D4ED8] dark:text-blue-400" />
            Post Anonymous Request
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Train No.</label>
              <input
                required
                value={trainNumber}
                onChange={(e) => setTrainNumber(e.target.value)}
                className="w-full h-9 px-2.5 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Class</label>
              <select
                value={classCode}
                onChange={(e) => setClassCode(e.target.value as typeof classCode)}
                className="w-full h-9 px-2 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="SL">SL</option>
                <option value="3A">3A</option>
                <option value="2A">2A</option>
                <option value="1A">1A</option>
                <option value="CC">CC</option>
                <option value="EC">EC</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Train Name</label>
            <input
              required
              value={trainName}
              onChange={(e) => setTrainName(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Journey Date</label>
            <input
              type="date"
              required
              value={journeyDate}
              onChange={(e) => setJourneyDate(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">My Coach</label>
              <input
                required
                value={currentCoach}
                onChange={(e) => setCurrentCoach(e.target.value.toUpperCase())}
                placeholder="B1"
                className="w-full h-9 px-2 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">My Seat</label>
              <input
                required
                value={currentSeat}
                onChange={(e) => setCurrentSeat(e.target.value)}
                placeholder="24"
                className="w-full h-9 px-2 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Berth</label>
              <select
                value={currentBerth}
                onChange={(e) => setCurrentBerth(e.target.value)}
                className="w-full h-9 px-1 text-[11px] bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option>Lower Berth</option>
                <option>Middle Berth</option>
                <option>Upper Berth</option>
                <option>Side Lower</option>
                <option>Window Seat</option>
                <option>Aisle Seat</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Want Coach</label>
              <input
                required
                value={preferredCoach}
                onChange={(e) => setPreferredCoach(e.target.value.toUpperCase())}
                className="w-full h-9 px-2 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Want Seat</label>
              <input
                required
                value={preferredSeat}
                onChange={(e) => setPreferredSeat(e.target.value)}
                className="w-full h-9 px-2 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Berth</label>
              <select
                value={preferredBerth}
                onChange={(e) => setPreferredBerth(e.target.value)}
                className="w-full h-9 px-1 text-[11px] bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option>Lower Berth</option>
                <option>Side Lower</option>
                <option>Window Seat</option>
                <option>Aisle Seat</option>
                <option>Upper Berth</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Optional Note (no personal info)
            </label>
            <input
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Senior traveler prefers lower berth"
              className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          {!user ? (
            <Link
              to="/login?redirect=/seat-exchange"
              className="w-full h-10 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center"
            >
              Sign In to Post Request
            </Link>
          ) : (
            <button
              type="submit"
              disabled={creating}
              className="w-full h-10 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {creating ? 'Posting...' : 'Publish Anonymous Listing'}
            </button>
          )}
        </form>

        {/* Listings */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={filterTrain}
              onChange={(e) => setFilterTrain(e.target.value)}
              placeholder="Filter by train number (e.g. 12952)"
              className="h-10 px-3.5 text-sm bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg max-w-xs w-full"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {exchanges.length} anonymous listings
            </span>
          </div>

          {loading ? (
            <RailLoader label="Loading anonymous swap requests..." compact />
          ) : (
            <div className="space-y-3">
              {exchanges.map((ex) => (
                <article
                  key={ex.id}
                  className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{ex.exchangeCode}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">{ex.trainNumber}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{formatDateReadable(ex.journeyDate)}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span
                        className={`font-semibold ${
                          ex.status === 'CONFIRMED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ex.status === 'REJECTED'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-[#EA580C]'
                        }`}
                      >
                        {ex.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#061325] text-sm font-mono font-bold text-[#0B1F3A] dark:text-white">
                        {ex.currentCoach}-{ex.currentSeat}
                        <span className="ml-1.5 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({ex.currentBerth})
                        </span>
                      </div>
                      <ArrowLeftRight className="w-4 h-4 text-[#EA580C]" />
                      <div className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-sm font-mono font-bold text-[#1D4ED8] dark:text-blue-400">
                        {ex.preferredCoach}-{ex.preferredSeat}
                        <span className="ml-1.5 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({ex.preferredBerth})
                        </span>
                      </div>
                    </div>

                    {ex.note && <p className="text-xs text-slate-600 dark:text-slate-300">{ex.note}</p>}
                    {ex.matchedCoach && ex.matchedSeat && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        Matched anonymously with Coach {ex.matchedCoach}, Seat {ex.matchedSeat}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ex.status === 'OPEN' && !ex.isMine && (
                      <button
                        type="button"
                        onClick={() => {
                          setPartnerCoach(ex.preferredCoach);
                          setSwapTarget(ex);
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer"
                      >
                        Offer Seat Swap
                      </button>
                    )}
                    {ex.status === 'PENDING_CONFIRMATION' && (ex.isMine || ex.isMatchedWithMe) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAction(ex.id, 'CONFIRM')}
                          className="px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                        >
                          Confirm Swap
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(ex.id, 'REJECT')}
                          className="px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 rounded-lg cursor-pointer"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {ex.status === 'CONFIRMED' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Mutual Swap Verified
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Offer swap modal */}
      {swapTarget && (
        <div className="fixed inset-0 z-50 bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
              Offer anonymous swap for {swapTarget.currentCoach}-{swapTarget.currentSeat}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Only your coach and seat number will be shared with the other passenger.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Your Coach</label>
                <input
                  value={partnerCoach}
                  onChange={(e) => setPartnerCoach(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 font-mono text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Your Seat No.</label>
                <input
                  value={partnerSeat}
                  onChange={(e) => setPartnerSeat(e.target.value)}
                  placeholder="e.g. 12"
                  className="w-full h-10 px-3 font-mono text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAction(swapTarget.id, 'REQUEST_SWAP', { partnerCoach, partnerSeat })}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer"
              >
                Send Swap Offer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
