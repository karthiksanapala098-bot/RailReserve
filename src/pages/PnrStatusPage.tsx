import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Radio, Search, ShieldCheck } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { RailLoader } from '../components/RailLoader';
import { formatBerthLabel, formatDateReadable } from '../utils/format';

interface PublicPnrStatus {
  pnr: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  classCode: string;
  classLabel: string;
  quota?: string;
  seatCount: number;
  bookingStatus: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  currentStatus?: string;
  chartStatus?: string;
  coachSummary?: { label: string; status: string; coach: string; berthType: string }[];
  cancellationEligible?: boolean;
  cancelledAt?: string | null;
  journeyStatus: 'Scheduled' | 'Boarding Soon' | 'Completed' | 'Cancelled';
}

export const PnrStatusPage: React.FC = () => {
  const [pnrInput, setPnrInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<PublicPnrStatus | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pnrInput.trim().toUpperCase();
    if (!cleaned) {
      setError('Enter your RailReserve PNR number.');
      return;
    }
    setLoading(true);
    setError('');
    setStatus(null);
    try {
      const res = await api.get<{ status: PublicPnrStatus }>(`/pnr/${encodeURIComponent(cleaned)}`);
      setStatus(res.data.status);
    } catch (err) {
      setError(extractApiError(err, 'No booking matched that PNR number.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
      <div className="mb-7">
        <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 mb-1.5">
          Reservation Verification · Demo Network
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white tracking-tight">
          PNR Status Enquiry
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Enter your RailReserve PNR number to check booking status, chart preparation, coach allotment summary, and cancellation eligibility.
        </p>
      </div>

      <motion.form
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleLookup}
        className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs"
      >
        <label htmlFor="pnr-field" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
          RailReserve PNR Number
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="pnr-field"
              type="text"
              value={pnrInput}
              onChange={(e) => setPnrInput(e.target.value.toUpperCase())}
              placeholder="e.g. RR8K4P2M9X"
              maxLength={14}
              className="w-full h-12 pl-10 pr-4 font-mono text-base font-medium text-[#0B1F3A] dark:text-white bg-slate-50 dark:bg-[#061325] border border-slate-300 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none uppercase tracking-wider"
            />
          </div>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            disabled={loading}
            className="h-12 px-6 text-sm font-semibold text-white bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] disabled:from-slate-300 disabled:to-slate-300 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Checking PNR...' : 'Check PNR Status'}
          </motion.button>
        </div>
        {error && (
          <p className="mt-3 text-sm text-red-600 dark:text-red-400 font-medium" role="alert">
            {error}
          </p>
        )}
      </motion.form>

      {loading && (
        <div className="mt-6">
          <RailLoader label="Checking reservation status and chart preparation..." compact />
        </div>
      )}

      {status && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-6 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="font-mono text-xs font-bold text-[#1D4ED8] dark:text-blue-400">PNR {status.pnr}</p>
              <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                {status.trainNumber} · {status.trainName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {status.classLabel} ({status.classCode}) · {(status.quota || 'GENERAL').replace('_', ' ')} Quota · {status.seatCount}{' '}
                {status.seatCount === 1 ? 'passenger' : 'passengers'}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Booking Status</p>
              <p
                className={`text-base font-bold mt-0.5 ${
                  status.bookingStatus === 'CONFIRMED'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {status.bookingStatus}
              </p>
              <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 mt-1">
                {status.chartStatus || 'CHART NOT PREPARED'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 items-center">
            <div>
              <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">{status.departureTime}</p>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mt-0.5">{status.sourceCode}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{status.sourceName}</p>
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {formatDateReadable(status.journeyDate)}
              </p>
              <div className="my-2 flex items-center gap-1">
                <span className="h-px flex-1 bg-slate-300 dark:bg-slate-600" />
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{status.journeyStatus}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">{status.arrivalTime}</p>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mt-0.5">{status.destinationCode}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{status.destinationName}</p>
            </div>
          </div>

          {/* Protected Passenger Summary */}
          {status.coachSummary && status.coachSummary.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#061325] text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 grid grid-cols-4">
                <span>Passenger</span>
                <span>Current Status</span>
                <span>Coach</span>
                <span className="text-right">Berth Type</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {status.coachSummary.map((p) => (
                  <div key={p.label} className="px-4 py-3 grid grid-cols-4 items-center">
                    <span className="font-semibold text-[#0B1F3A] dark:text-white">{p.label}</span>
                    <span className={`font-mono font-bold ${p.status === 'CNF' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {p.status}
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-200">{p.coach}</span>
                    <span className="text-right text-slate-600 dark:text-slate-300">
                      {p.berthType === 'TBD' ? 'After charting' : formatBerthLabel(p.berthType as never)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cancellation & Privacy Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Passenger names & IDs are hidden on public PNR enquiries.
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1F3A] dark:text-slate-200">
              <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
              {status.cancelledAt
                ? `Cancelled on ${formatDateReadable(status.cancelledAt.slice(0, 10))}`
                : status.cancellationEligible
                  ? 'Eligible for cancellation in My Bookings'
                  : 'Cancellation window closed'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={`/tracker?pnr=${encodeURIComponent(status.pnr)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              Open Live Train Status
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B1F3A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              View Full Ticket in My Bookings
            </Link>
          </div>
        </motion.div>
      )}
    </div>
  );
};
