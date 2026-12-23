import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeftRight, CheckCircle2, QrCode, Ticket } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { RailLoader } from '../components/RailLoader';
import { StationAutocomplete } from '../components/StationAutocomplete';
import type { Station } from '../types';
import { formatCurrency, formatDateReadable, getTomorrowIso } from '../utils/format';

interface UnreservedTicket {
  id: string;
  ticketCode: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  journeyDate: string;
  passengerCount: number;
  ticketType: 'Ordinary' | 'Express / Superfast' | 'Suburban Return' | 'Monthly Pass';
  distanceKm: number;
  unitFare: number;
  totalFare: number;
  validUntil: string;
  status: string;
  createdAt: string;
}

export const UnreservedBookingPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const [params] = useSearchParams();

  const [stations, setStations] = useState<Station[]>([]);
  const [tickets, setTickets] = useState<UnreservedTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [source, setSource] = useState(params.get('from') || 'MMCT');
  const [destination, setDestination] = useState(params.get('to') || 'PUNE');
  const [journeyDate, setJourneyDate] = useState(params.get('date') || getTomorrowIso());
  const [passengerCount, setPassengerCount] = useState(Number(params.get('pax')) || 1);
  const [ticketType, setTicketType] = useState<UnreservedTicket['ticketType']>(
    (params.get('type') as UnreservedTicket['ticketType']) || 'Express / Superfast'
  );
  const [latestTicket, setLatestTicket] = useState<UnreservedTicket | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sRes = await api.get<{ stations: Station[] }>('/stations');
      setStations(sRes.data.stations || []);
      if (user) {
        const tRes = await api.get<{ tickets: UnreservedTicket[] }>('/unreserved/my');
        const list = tRes.data.tickets || [];
        setTickets(list);
        const code = params.get('code');
        if (code) {
          const found = list.find((t) => t.ticketCode === code);
          if (found) setLatestTicket(found);
        }
      }
    } catch (err) {
      notify({ title: 'Could not load stations', description: extractApiError(err, 'Try again shortly.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [user, params, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to issue paperless unreserved tickets.', tone: 'info' });
      return;
    }
    if (source === destination) {
      notify({ title: 'Select different stations', description: 'Origin and destination must differ.', tone: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ ticket: UnreservedTicket }>('/unreserved', {
        source,
        destination,
        journeyDate,
        passengerCount,
        ticketType,
      });
      setLatestTicket(res.data.ticket);
      setTickets((prev) => [res.data.ticket, ...prev]);
      notify({
        title: 'Digital ticket issued',
        description: `Reference ${res.data.ticket.ticketCode} ready for boarding.`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Could not book ticket', description: extractApiError(err, 'Please verify details.'), tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Preparing unreserved ticketing desk..." />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#EA580C] tracking-wide">Paperless Commuter Flow · Demo Network</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            Unreserved Ticket Booking
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Issue quick general, express, suburban return, or monthly commuter passes without seat reservation delays.
          </p>
        </div>
        <Link
          to="/search"
          className="text-sm font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Need a reserved seat? →
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleBook}
          className="lg:col-span-6 min-w-0 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#EA580C]" />
            Quick Ticket Issue
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <StationAutocomplete
                id="unres-page-from"
                label="From Station"
                stations={stations}
                value={source}
                onChange={setSource}
                variant="default"
                accentPin="blue"
              />
            </div>
            <div className="sm:col-span-2 flex justify-center pb-0.5">
              <button
                type="button"
                onClick={() => {
                  const t = source;
                  setSource(destination);
                  setDestination(t);
                }}
                aria-label="Swap stations"
                className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] hover:bg-[#EA580C] hover:text-white hover:border-[#EA580C] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>
            <div className="sm:col-span-5">
              <StationAutocomplete
                id="unres-page-to"
                label="To Station"
                stations={stations}
                value={destination}
                onChange={setDestination}
                variant="default"
                accentPin="orange"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Journey Date</label>
              <input
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={journeyDate}
                onChange={(e) => setJourneyDate(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Passengers</label>
              <select
                value={passengerCount}
                onChange={(e) => setPassengerCount(Number(e.target.value))}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'Adult' : 'Adults'}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Ticket Type</label>
              <select
                value={ticketType}
                onChange={(e) => setTicketType(e.target.value as UnreservedTicket['ticketType'])}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Ordinary">Ordinary</option>
                <option value="Express / Superfast">Express / Superfast</option>
                <option value="Suburban Return">Suburban Return</option>
                <option value="Monthly Pass">Monthly Pass</option>
              </select>
            </div>
          </div>

          {!user ? (
            <Link
              to="/login?redirect=/unreserved"
              className="mt-2 w-full h-11 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
            >
              Sign In to Book Unreserved Ticket
            </Link>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full h-11 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'Generating Digital Ticket...' : 'Book Unreserved Ticket'}
            </button>
          )}
        </form>

        {/* Active Digital Pass Preview */}
        <div className="lg:col-span-6 space-y-5">
          {latestTicket ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl overflow-hidden border border-amber-300/60 dark:border-amber-700/50 bg-white dark:bg-[#0B1F3A] shadow-lg"
            >
              <div className="bg-gradient-to-r from-[#0B1F3A] via-[#122E54] to-[#EA580C] text-white px-6 py-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-200 font-medium inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Digital Unreserved Pass Issued
                  </p>
                  <p className="font-mono text-2xl font-bold tracking-wider mt-0.5">{latestTicket.ticketCode}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center">
                  <QrCode className="w-7 h-7" />
                </div>
              </div>
              <div className="p-6 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Route</span>
                  <span className="font-semibold text-[#0B1F3A] dark:text-white">
                    {latestTicket.sourceCode} → {latestTicket.destinationCode} ({latestTicket.distanceKm} km)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Ticket Type</span>
                  <span className="font-medium text-[#0B1F3A] dark:text-white">{latestTicket.ticketType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Passengers</span>
                  <span className="font-mono text-[#0B1F3A] dark:text-white">{latestTicket.passengerCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Valid Until</span>
                  <span className="text-[#0B1F3A] dark:text-white">{formatDateReadable(latestTicket.validUntil.slice(0, 10))}</span>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Total Fare</span>
                  <span className="font-mono text-2xl font-bold text-[#EA580C] tabular-nums">
                    {formatCurrency(latestTicket.totalFare)}
                  </span>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
              <QrCode className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                Your digital pass appears here
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Choose stations and ticket type to generate an instant paperless ticket reference.
              </p>
            </div>
          )}

          {tickets.length > 0 && (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-3">
                Recent Unreserved History
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLatestTicket(t)}
                    className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-[#122E54]/40 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#EA580C]">{t.ticketCode}</p>
                      <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                        {t.sourceCode} → {t.destinationCode} · {t.ticketType}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-white">
                        {formatCurrency(t.totalFare)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateReadable(t.journeyDate)}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
