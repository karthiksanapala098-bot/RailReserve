import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  Lock,
  Printer,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNavigationGuard } from '../context/NavigationContext';
import { useToast } from '../context/ToastContext';
import { RailLoader } from '../components/RailLoader';
import type { Booking, BookingQuota, SeatLayoutItem, SeatMapResponse } from '../types';
import { formatBerthLabel, formatCurrency, formatDateReadable } from '../utils/format';
import { downloadBookingPdf } from '../utils/pdfTicket';

interface PassengerDraft {
  seatId: string;
  fullName: string;
  age: string;
  gender: 'Male' | 'Female' | 'Other';
  berthPreference: string;
  category: 'Adult' | 'Child' | 'Senior';
  idDocumentType: string;
  idLast4: string;
}

const TEN_STEPS = [
  'Search',
  'Train',
  'Date/Class',
  'Availability',
  'Coach/Seat',
  'Passengers',
  'Summary',
  'Fare',
  'Payment',
  'Confirmed',
];

const BERTH_PREFS = [
  'No Preference',
  'Lower Berth',
  'Middle Berth',
  'Upper Berth',
  'Side Lower',
  'Side Upper',
  'Window Seat',
];

export const SeatBookingPage: React.FC = () => {
  const { trainId } = useParams<{ trainId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { setGuard, clearGuard } = useNavigationGuard();
  const { notify } = useToast();

  const date = searchParams.get('date') || new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const source = (searchParams.get('source') || '').toUpperCase();
  const destination = (searchParams.get('destination') || '').toUpperCase();
  const classCode = (searchParams.get('classCode') || '3A').toUpperCase();
  const quota = ((searchParams.get('quota') || 'GENERAL').toUpperCase() as BookingQuota);

  const [seatMap, setSeatMap] = useState<SeatMapResponse | null>(null);
  const [activeCoachIdx, setActiveCoachIdx] = useState(0);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [passengers, setPassengers] = useState<PassengerDraft[]>([]);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Stage inside the booking page: 'seats' -> 'review' (Steps 7-9: summary, fare, payment)
  const [stage, setStage] = useState<'seats' | 'review'>('seats');
  const [fareExpanded, setFareExpanded] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [holding, setHolding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [idempotencyKey] = useState(() => `idemp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const loadSeatMap = useCallback(
    async (isRefresh = false) => {
      if (!trainId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const q = new URLSearchParams({ date, source, destination, classCode, quota });
        const res = await api.get<SeatMapResponse>(`/trains/${trainId}/seats?${q.toString()}`);
        setSeatMap(res.data);
        if (res.data.heldByMe.length > 0 && res.data.holdExpiresAt) {
          setSelectedSeats(res.data.heldByMe);
          setHoldExpiresAt(res.data.holdExpiresAt);
        }
      } catch (err) {
        setError(extractApiError(err, 'Unable to load coach seat layout.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [trainId, date, source, destination, classCode, quota]
  );

  useEffect(() => {
    loadSeatMap(false);
  }, [loadSeatMap]);

  // Register unsaved navigation guard whenever user has seats or passenger data in progress
  useEffect(() => {
    if (confirmedBooking) {
      clearGuard();
      return;
    }
    const dirty = selectedSeats.length > 0 || stage === 'review';
    setGuard(
      dirty,
      stage === 'review'
        ? 'You are in the final review and payment step. Leaving now will exit your unfinished booking.'
        : 'You have selected seats and entered passenger details. Leave without completing your reservation?'
    );
    return () => clearGuard();
  }, [selectedSeats.length, stage, confirmedBooking, setGuard, clearGuard]);

  useEffect(() => {
    setPassengers((prev) =>
      selectedSeats.map((seatId, idx) => {
        const existing = prev.find((p) => p.seatId === seatId);
        if (existing) return existing;
        return {
          seatId,
          fullName: idx === 0 && user ? user.fullName : '',
          age: '28',
          gender: 'Male',
          berthPreference: 'No Preference',
          category: 'Adult',
          idDocumentType: 'National ID',
          idLast4: '',
        };
      })
    );
  }, [selectedSeats, user]);

  useEffect(() => {
    if (!holdExpiresAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0) setHoldExpiresAt(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [holdExpiresAt]);

  const toggleSeat = (seat: SeatLayoutItem) => {
    if (seat.status === 'BOOKED' || seat.status === 'HELD') return;
    setError('');
    setSelectedSeats((prev) => {
      if (prev.includes(seat.seatId)) {
        return prev.filter((id) => id !== seat.seatId);
      }
      if (prev.length >= 6) {
        setError('Maximum 6 seats can be reserved in a single booking.');
        return prev;
      }
      return [...prev, seat.seatId];
    });
  };

  const removeSeatAndPassenger = (seatId: string) => {
    setSelectedSeats((prev) => prev.filter((s) => s !== seatId));
  };

  const handleQuotaChange = (nextQuota: BookingQuota) => {
    const q = new URLSearchParams(searchParams);
    q.set('quota', nextQuota);
    setSearchParams(q);
  };

  const handleLockSeats = async () => {
    if (!user) {
      clearGuard();
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (selectedSeats.length === 0 || !seatMap) return;
    setHolding(true);
    setError('');
    try {
      const res = await api.post<{ hold: { expiresAt: string } }>('/seats/hold', {
        trainId: seatMap.trainId,
        journeyDate: seatMap.journeyDate,
        classCode: seatMap.classCode,
        seatIds: selectedSeats,
      });
      setHoldExpiresAt(res.data.hold.expiresAt);
      notify({
        title: 'Seats locked for 6 minutes',
        description: `Held ${selectedSeats.join(', ')} while you complete details and payment.`,
        tone: 'success',
      });
      await loadSeatMap(true);
    } catch (err) {
      const msg = extractApiError(err, 'Could not lock selected seats.');
      setError(msg);
      notify({ title: 'Seat hold failed', description: msg, tone: 'error' });
      await loadSeatMap(true);
    } finally {
      setHolding(false);
    }
  };

  const validatePassengers = () => {
    if (selectedSeats.length === 0) {
      setError('Select at least one seat before continuing.');
      return null;
    }
    const formatted = [];
    for (const p of passengers) {
      const name = p.fullName.trim();
      const ageNum = Number(p.age);
      if (name.length < 2) {
        setError(`Enter the full name for passenger assigned to seat ${p.seatId}.`);
        return null;
      }
      if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
        setError(`Enter a valid age (1–120) for ${name}.`);
        return null;
      }
      formatted.push({
        seatId: p.seatId,
        fullName: name,
        age: ageNum,
        gender: p.gender,
        berthPreference: p.berthPreference,
        category: p.category,
        idDocumentType: p.idDocumentType,
        idLast4: p.idLast4.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4),
      });
    }
    return formatted;
  };

  const proceedToReview = () => {
    const valid = validatePassengers();
    if (!valid) return;
    setError('');
    setStage('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmBooking = async () => {
    if (!seatMap) return;
    if (!user) {
      clearGuard();
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const formattedPassengers = validatePassengers();
    if (!formattedPassengers) {
      setStage('seats');
      return;
    }

    setConfirming(true);
    setError('');
    try {
      const res = await api.post<{ booking: Booking }>('/bookings', {
        trainId: seatMap.trainId,
        journeyDate: seatMap.journeyDate,
        sourceCode: seatMap.sourceCode,
        destinationCode: seatMap.destinationCode,
        classCode: seatMap.classCode,
        quota,
        paymentMethod,
        idempotencyKey,
        passengers: formattedPassengers,
      });
      clearGuard();
      setConfirmedBooking(res.data.booking);
      setHoldExpiresAt(null);
      notify({
        title: 'Booking confirmed!',
        description: `PNR ${res.data.booking.pnr} is ready for download.`,
        tone: 'success',
      });
    } catch (err) {
      const msg = extractApiError(err, 'Booking confirmation failed. Please try again.');
      setError(msg);
      notify({ title: 'Confirmation error', description: msg, tone: 'error' });
      await loadSeatMap(true);
    } finally {
      setConfirming(false);
    }
  };

  const fareSummary = useMemo(() => {
    if (!seatMap?.fareBreakdown) {
      return { base: 0, res: 0, sf: 0, cat: 0, quotaFee: 0, other: 0, gst: 0, total: 0 };
    }
    const bd = seatMap.fareBreakdown;
    let base = 0;
    let res = 0;
    let sf = 0;
    let cat = 0;
    let quotaFee = 0;
    let other = 0;
    let gst = 0;
    for (const p of passengers) {
      const ageNum = Number(p.age) || 28;
      const isChild = p.category === 'Child' && ageNum >= 5 && ageNum <= 11;
      const pBase = isChild ? Math.round(bd.baseFare * 0.5) : bd.baseFare;
      const pQuota = isChild ? 0 : bd.quotaSurcharge;
      const pGst =
        seatMap.classCode === 'SL'
          ? 0
          : Math.round((pBase + bd.reservationCharge + bd.superfastCharge + pQuota) * 0.05);
      base += pBase;
      res += bd.reservationCharge;
      sf += bd.superfastCharge;
      cat += bd.cateringCharge;
      quotaFee += pQuota;
      other += bd.otherFee;
      gst += pGst;
    }
    return {
      base,
      res,
      sf,
      cat,
      quotaFee,
      other,
      gst,
      total: base + res + sf + cat + quotaFee + other + gst,
    };
  }, [seatMap, passengers]);

  const activeStepNumber = confirmedBooking ? 10 : stage === 'review' ? 9 : selectedSeats.length > 0 ? 6 : 5;

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <RailLoader label="Loading coach seat map, quota availability, and fares..." />
      </div>
    );
  }

  // STEP 10: Booking Confirmation & PNR Screen
  if (confirmedBooking) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
        <TenStepIndicator activeStep={10} />
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 sm:p-8 shadow-xl"
        >
          <div className="flex items-start gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}
            >
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </motion.div>
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Booking Confirmed · Demo Transaction ({confirmedBooking.paymentMethod || 'UPI'})
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                Your e-ticket is confirmed
              </h1>
              <div className="mt-3 inline-flex items-center gap-3 px-4 py-2 rounded-lg bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">PNR</span>
                <span className="font-mono text-lg font-bold tracking-wider text-[#1D4ED8] dark:text-blue-400">
                  {confirmedBooking.pnr}
                </span>
              </div>
            </div>
          </div>

          <div className="py-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-200 dark:border-slate-800 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Train</p>
              <p className="font-semibold text-[#0B1F3A] dark:text-white mt-0.5">
                {confirmedBooking.trainNumber} · {confirmedBooking.trainName}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {confirmedBooking.classLabel} ({confirmedBooking.classCode}) · {(confirmedBooking.quota || 'GENERAL').replace('_', ' ')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Route & Date</p>
              <p className="font-semibold text-[#0B1F3A] dark:text-white mt-0.5">
                {confirmedBooking.sourceCode} → {confirmedBooking.destinationCode}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                {formatDateReadable(confirmedBooking.journeyDate)} · {confirmedBooking.departureTime}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Paid</p>
              <p className="font-mono text-xl font-bold text-[#EA580C] tabular-nums mt-0.5">
                {formatCurrency(confirmedBooking.totalFare)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                {confirmedBooking.paymentRef || 'DEMO-CONFIRMED'}
              </p>
            </div>
          </div>

          <div className="py-5">
            <h2 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white mb-3">Passengers & Allotted Berths</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              {confirmedBooking.passengers.map((p) => (
                <div key={p.seatId} className="px-4 py-3 flex items-center justify-between text-sm bg-slate-50/50 dark:bg-[#061325]/60">
                  <div>
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">
                      {p.fullName}{' '}
                      {p.category && p.category !== 'Adult' && (
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 ml-1">({p.category})</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.age} yrs · {p.gender} · Allotted: {formatBerthLabel(p.berthType)}
                      {p.berthPreference && p.berthPreference !== 'No Preference' ? ` (Pref: ${p.berthPreference})` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#1D4ED8] dark:text-blue-400">{p.seatId}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => {
                downloadBookingPdf(confirmedBooking);
                notify({ title: 'PDF ticket downloaded', tone: 'success' });
              }}
              className="py-3 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-3 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Ticket
            </button>
            <Link
              to={`/tracker?pnr=${encodeURIComponent(confirmedBooking.pnr)}`}
              className="py-3 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              <Radio className="w-4 h-4" />
              Track Status
            </Link>
            <Link
              to="/dashboard"
              className="py-3 px-4 inline-flex items-center justify-center text-xs font-semibold text-[#0B1F3A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              My Bookings
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!seatMap) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">Coach seat map unavailable</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{error || 'The requested train or class could not be loaded.'}</p>
        <Link to="/search" className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg">
          Back to Search
        </Link>
      </div>
    );
  }

  const activeCoach = seatMap.coaches[activeCoachIdx] || seatMap.coaches[0];
  const availTone =
    seatMap.availability.status === 'AVAILABLE'
      ? 'text-emerald-700 dark:text-emerald-400'
      : seatMap.availability.status === 'RAC'
        ? 'text-amber-700 dark:text-amber-400'
        : seatMap.availability.status === 'WL'
          ? 'text-red-700 dark:text-red-400'
          : 'text-slate-500';

  const getSeatButtonStyle = (seat: SeatLayoutItem) => {
    const isSelected = selectedSeats.includes(seat.seatId);
    if (seat.status === 'BOOKED') {
      return 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed';
    }
    if (seat.status === 'HELD') {
      return 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 cursor-not-allowed';
    }
    if (isSelected) {
      return 'bg-[#EA580C] border-[#C2410C] text-white shadow-sm cursor-pointer';
    }
    return 'bg-white dark:bg-[#0B1F3A] border-slate-300 dark:border-slate-600 text-[#0B1F3A] dark:text-slate-100 hover:border-[#1D4ED8] dark:hover:border-blue-400 hover:bg-[#1D4ED8]/5 cursor-pointer';
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <TenStepIndicator activeStep={activeStepNumber} />

      {/* Train Summary Strip + Quota Switcher + Refresh */}
      <div className="mt-5 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono font-semibold text-[#1D4ED8] dark:text-blue-400">
            {seatMap.trainNumber} · {seatMap.classLabel} ({seatMap.classCode}) · DEMO FARE & INVENTORY
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">{seatMap.trainName}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
            {seatMap.sourceCode} ({seatMap.departureTime}) → {seatMap.destinationCode} ({seatMap.arrivalTime}) ·{' '}
            {formatDateReadable(seatMap.journeyDate)} · {seatMap.distanceKm} km
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Quota"
            value={quota}
            onChange={(e) => handleQuotaChange(e.target.value as BookingQuota)}
            className="h-9 px-3 text-xs font-semibold bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="GENERAL">General Quota</option>
            <option value="TATKAL">Tatkal Quota</option>
            <option value="PREMIUM_TATKAL">Premium Tatkal</option>
            <option value="LADIES">Ladies Quota</option>
            <option value="SENIOR_CITIZEN">Senior Citizen</option>
          </select>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadSeatMap(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <div className="text-right">
            <p className={`text-xs font-bold tabular-nums ${availTone}`}>{seatMap.availability.codeLabel}</p>
            <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
              {formatCurrency(seatMap.fareBreakdown.totalPerAdult)} <span className="text-[10px] font-sans font-normal text-slate-400">/adult</span>
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </div>
      )}

      {stage === 'seats' ? (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* STEP 5: Visual Coach & Seat Map */}
          <section className="lg:col-span-7 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">Step 5 · Choose Coach & Seats (max 6)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {seatMap.layoutType === 'sleeper' ? 'Sleeper bay layout (Lower, Middle, Upper, Side Lower, Side Upper)' : 'Chair car 2+2 layout (Window & Aisle)'}
                </p>
              </div>
              {secondsLeft > 0 && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  Held {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {seatMap.coaches.map((coach, idx) => (
                <button
                  key={coach.coachName}
                  type="button"
                  onClick={() => setActiveCoachIdx(idx)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    idx === activeCoachIdx
                      ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                      : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                >
                  Coach {coach.coachName} · <span className="font-normal opacity-80">{coach.availableCount} open</span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-sm bg-white dark:bg-[#0B1F3A] border border-slate-300 dark:border-slate-600 inline-block" /> Available</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-sm bg-[#EA580C] border border-[#C2410C] inline-block" /> Selected</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-sm bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 inline-block" /> Held</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded-sm bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 inline-block" /> Occupied</span>
            </div>

            <div className="mt-5 p-4 bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              {seatMap.layoutType === 'sleeper' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-[300px]">
                  {Array.from({ length: Math.ceil(activeCoach.seats.length / 8) }).map((_, bayIdx) => {
                    const baySeats = activeCoach.seats.slice(bayIdx * 8, bayIdx * 8 + 8);
                    return (
                      <div key={bayIdx} className="bg-white dark:bg-[#0B1F3A]/80 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                        <p className="text-[11px] font-semibold text-slate-400 mb-2">Bay {bayIdx + 1}</p>
                        <div className="grid grid-cols-4 gap-2">
                          {baySeats.map((seat) => (
                            <motion.button
                              key={seat.seatId}
                              type="button"
                              whileTap={seat.status === 'AVAILABLE' || seat.status === 'HELD_BY_ME' ? { scale: 0.92 } : undefined}
                              disabled={seat.status === 'BOOKED' || seat.status === 'HELD'}
                              onClick={() => toggleSeat(seat)}
                              title={`${seat.seatId} (${formatBerthLabel(seat.berthType)}) — ${seat.status}`}
                              className={`h-14 rounded-md border flex flex-col items-center justify-center transition-colors ${getSeatButtonStyle(seat)}`}
                            >
                              <span className="font-mono text-xs font-bold">{seat.seatNumber}</span>
                              <span className="text-[9px] font-medium opacity-80">
                                {seat.berthType === 'SIDE_LOWER' ? 'SL' : seat.berthType === 'SIDE_UPPER' ? 'SU' : seat.berthType.slice(0, 1) + seat.berthType.slice(1, 2).toLowerCase()}
                              </span>
                            </motion.button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5 max-w-md mx-auto min-w-[280px]">
                  {Array.from({ length: Math.ceil(activeCoach.seats.length / 4) }).map((_, rowIdx) => {
                    const rowSeats = activeCoach.seats.slice(rowIdx * 4, rowIdx * 4 + 4);
                    return (
                      <div key={rowIdx} className="grid grid-cols-5 gap-2 items-center">
                        {rowSeats.slice(0, 2).map((seat) => (
                          <motion.button
                            key={seat.seatId}
                            type="button"
                            whileTap={seat.status === 'AVAILABLE' || seat.status === 'HELD_BY_ME' ? { scale: 0.92 } : undefined}
                            disabled={seat.status === 'BOOKED' || seat.status === 'HELD'}
                            onClick={() => toggleSeat(seat)}
                            className={`h-12 rounded-md border flex flex-col items-center justify-center transition-colors ${getSeatButtonStyle(seat)}`}
                          >
                            <span className="font-mono text-xs font-bold">{seat.seatNumber}</span>
                            <span className="text-[9px] opacity-80">{seat.berthType === 'WINDOW' ? 'Win' : 'Aisle'}</span>
                          </motion.button>
                        ))}
                        <div className="text-center font-mono text-[10px] text-slate-400">R{rowIdx + 1}</div>
                        {rowSeats.slice(2, 4).map((seat) => (
                          <motion.button
                            key={seat.seatId}
                            type="button"
                            whileTap={seat.status === 'AVAILABLE' || seat.status === 'HELD_BY_ME' ? { scale: 0.92 } : undefined}
                            disabled={seat.status === 'BOOKED' || seat.status === 'HELD'}
                            onClick={() => toggleSeat(seat)}
                            className={`h-12 rounded-md border flex flex-col items-center justify-center transition-colors ${getSeatButtonStyle(seat)}`}
                          >
                            <span className="font-mono text-xs font-bold">{seat.seatNumber}</span>
                            <span className="text-[9px] opacity-80">{seat.berthType === 'WINDOW' ? 'Win' : 'Aisle'}</span>
                          </motion.button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Selected: <span className="font-mono font-semibold text-[#0B1F3A] dark:text-white">{selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None yet'}</span>
              </p>
              <button
                type="button"
                disabled={selectedSeats.length === 0 || holding}
                onClick={handleLockSeats}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                {holding ? 'Locking...' : user ? 'Hold seats for 6 min' : 'Sign in to hold seats'}
              </button>
            </div>
          </section>

          {/* STEP 6: Passenger Management & Berth Preferences */}
          <section className="lg:col-span-5 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">Step 6 · Passenger Details</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Berth preferences are requests only; specific berths are guaranteed only once allotted.
              </p>
            </div>

            {passengers.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 dark:bg-[#061325] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-500 dark:text-slate-400">
                Select seats on the coach layout to add passengers (up to 6).
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
                {passengers.map((p, idx) => (
                  <div key={p.seatId} className="p-4 bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                        Passenger {idx + 1} · <span className="font-mono text-[#1D4ED8] dark:text-blue-400">{p.seatId}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSeatAndPassenger(p.seatId)}
                        className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={p.fullName}
                      onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, fullName: e.target.value } : it)))}
                      placeholder="Full name (as on ID)"
                      className="w-full h-10 px-3 text-sm bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg focus:border-[#1D4ED8] focus:outline-none"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={p.age}
                        onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, age: e.target.value } : it)))}
                        placeholder="Age"
                        className="h-10 px-2.5 text-sm bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg tabular-nums"
                      />
                      <select
                        value={p.gender}
                        onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, gender: e.target.value as PassengerDraft['gender'] } : it)))}
                        className="h-10 px-2 text-xs bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                      <select
                        value={p.category}
                        onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, category: e.target.value as PassengerDraft['category'] } : it)))}
                        className="h-10 px-2 text-xs bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg"
                      >
                        <option value="Adult">Adult</option>
                        <option value="Child">Child (5–11)</option>
                        <option value="Senior">Senior</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={p.berthPreference}
                        onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, berthPreference: e.target.value } : it)))}
                        className="h-9 px-2 text-xs bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg"
                      >
                        {BERTH_PREFS.map((bp) => (
                          <option key={bp} value={bp}>{bp}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={4}
                        value={p.idLast4}
                        onChange={(e) => setPassengers((prev) => prev.map((it) => (it.seatId === p.seatId ? { ...it, idLast4: e.target.value } : it)))}
                        placeholder="ID last 4 (optional)"
                        className="h-9 px-2.5 text-xs bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Expandable Fare Preview */}
            <FareBreakdownBox
              expanded={fareExpanded}
              onToggle={() => setFareExpanded((v) => !v)}
              fareSummary={fareSummary}
              seatCount={selectedSeats.length}
            />

            <button
              type="button"
              disabled={selectedSeats.length === 0}
              onClick={proceedToReview}
              className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] disabled:from-slate-300 disabled:to-slate-300 dark:disabled:from-slate-700 dark:disabled:to-slate-700 rounded-xl transition-all cursor-pointer"
            >
              Review Summary & Proceed to Payment →
            </button>
          </section>
        </div>
      ) : (
        /* STEPS 7, 8 & 9: Summary, Full Fare Breakdown & Secure Payment */
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <section className="lg:col-span-7 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white">Step 7 · Booking Summary</h2>
              <button
                type="button"
                onClick={() => setStage('seats')}
                className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
              >
                Edit Seats & Passengers
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700 text-sm">
              <p className="font-bold text-[#0B1F3A] dark:text-white">
                {seatMap.trainNumber} · {seatMap.trainName} ({seatMap.classCode})
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                {seatMap.sourceCode} ({seatMap.departureTime}) → {seatMap.destinationCode} ({seatMap.arrivalTime}) ·{' '}
                {formatDateReadable(seatMap.journeyDate)} · Quota: {quota.replace('_', ' ')}
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              {passengers.map((p, i) => (
                <div key={p.seatId} className="px-4 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">
                      {i + 1}. {p.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.age} yrs · {p.gender} · {p.category} · Pref: {p.berthPreference}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{p.seatId}</span>
                </div>
              ))}
            </div>

            {/* STEP 9: Payment */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#EA580C]" />
                Step 9 · Secure Payment (Demo Mode)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No real card or bank charge occurs. The server verifies and recalculates the total payable fare before issuing your PNR.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {(['UPI', 'Card', 'NetBanking'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-3 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      paymentMethod === m
                        ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                        : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">Step 8 · Complete Fare Breakdown</h2>
            <FareBreakdownBox
              expanded={true}
              onToggle={() => {}}
              fareSummary={fareSummary}
              seatCount={selectedSeats.length}
              alwaysOpen
            />

            {!user && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg text-xs text-[#1E40AF] dark:text-blue-300">
                Sign in or create an account before confirming your reservation.
              </div>
            )}

            <button
              type="button"
              disabled={confirming}
              onClick={handleConfirmBooking}
              className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] disabled:from-slate-400 disabled:to-slate-400 rounded-xl shadow-md transition-all cursor-pointer"
            >
              {confirming
                ? 'Validating & Issuing PNR...'
                : user
                  ? `Pay ${formatCurrency(fareSummary.total)} (Demo) & Confirm`
                  : 'Sign In & Confirm Booking'}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Server-verified fare & atomic double-booking protection
            </div>
          </section>
        </motion.div>
      )}
    </div>
  );
};

const FareBreakdownBox: React.FC<{
  expanded: boolean;
  onToggle: () => void;
  fareSummary: { base: number; res: number; sf: number; cat: number; quotaFee: number; other: number; gst: number; total: number };
  seatCount: number;
  alwaysOpen?: boolean;
}> = ({ expanded, onToggle, fareSummary, seatCount, alwaysOpen }) => {
  const show = alwaysOpen || expanded;
  return (
    <div className="rounded-xl bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-700 overflow-hidden">
      {!alwaysOpen && (
        <button
          type="button"
          onClick={onToggle}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[#0B1F3A] dark:text-white cursor-pointer"
        >
          <span>Fare Breakdown ({seatCount} pax)</span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[#EA580C]">
            {formatCurrency(fareSummary.total)}
            {show ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
      )}
      <AnimatePresence initial={false}>
        {show && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 py-3 space-y-1.5 text-xs tabular-nums border-t border-slate-200 dark:border-slate-700/80">
              <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Base Fare</span><span>{formatCurrency(fareSummary.base)}</span></div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Reservation Charges</span><span>{formatCurrency(fareSummary.res)}</span></div>
              {fareSummary.sf > 0 && <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Superfast Charges</span><span>{formatCurrency(fareSummary.sf)}</span></div>}
              {fareSummary.cat > 0 && <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Catering Charges</span><span>{formatCurrency(fareSummary.cat)}</span></div>}
              {fareSummary.quotaFee > 0 && <div className="flex justify-between text-[#EA580C] font-medium"><span>Quota Surcharge</span><span>{formatCurrency(fareSummary.quotaFee)}</span></div>}
              <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Other Fees (Portal Demo)</span><span>{formatCurrency(fareSummary.other)}</span></div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>Applicable Taxes (GST)</span><span>{formatCurrency(fareSummary.gst)}</span></div>
              <div className="pt-2 mt-1 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold text-sm text-[#0B1F3A] dark:text-white">
                <span>Total Payable</span>
                <span className="font-mono text-[#EA580C]">{formatCurrency(fareSummary.total)}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const TenStepIndicator: React.FC<{ activeStep: number }> = ({ activeStep }) => {
  return (
    <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-xl p-3 overflow-x-auto">
      <ol className="flex items-center gap-1.5 min-w-[700px]" aria-label="10-step booking progress">
        {TEN_STEPS.map((label, idx) => {
          const num = idx + 1;
          const done = num < activeStep;
          const current = num === activeStep;
          return (
            <li key={label} className="flex items-center gap-1.5 flex-1">
              <span
                className={`w-5 h-5 rounded-full inline-flex items-center justify-center font-mono text-[10px] font-bold shrink-0 transition-colors ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : current
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {num}
              </span>
              <span
                className={`text-[11px] whitespace-nowrap ${
                  current
                    ? 'font-bold text-[#0B1F3A] dark:text-white'
                    : done
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {label}
              </span>
              {idx < TEN_STEPS.length - 1 && (
                <span className={`h-px flex-1 ${done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
