import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, Calendar, Ticket, TrainFront, Users } from 'lucide-react';
import type { Station } from '../types';
import { getTomorrowIso } from '../utils/format';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StationAutocomplete } from './StationAutocomplete';

interface HeroDualBookingProps {
  stations: Station[];
}

export const HeroDualBooking: React.FC<HeroDualBookingProps> = ({ stations }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useToast();

  // Panel 1: Reserved Ticket Booking (clean initial fields only)
  const [resFrom, setResFrom] = useState('NDLS');
  const [resTo, setResTo] = useState('MMCT');
  const [resDate, setResDate] = useState(getTomorrowIso());
  const [resClass, setResClass] = useState('ALL');
  const [resPax, setResPax] = useState(1);

  // Panel 2: Unreserved Ticket Booking (clean initial fields only)
  const [unFrom, setUnFrom] = useState('MMCT');
  const [unTo, setUnTo] = useState('PUNE');
  const [unDate, setUnDate] = useState(getTomorrowIso());
  const [unPax, setUnPax] = useState(1);
  const [unType, setUnType] = useState<'Ordinary' | 'Express / Superfast' | 'Suburban Return' | 'Monthly Pass'>('Express / Superfast');
  const [unBusy, setUnBusy] = useState(false);

  const handleReservedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resFrom || !resTo || resFrom === resTo) {
      notify({
        title: 'Select valid stations',
        description: 'Origin and destination must be different valid stations.',
        tone: 'error',
      });
      return;
    }
    const q = new URLSearchParams({
      source: resFrom,
      destination: resTo,
      date: resDate,
      classCode: resClass,
      passengers: String(resPax),
    });
    navigate(`/search?${q.toString()}`);
  };

  const handleUnreservedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unFrom || !unTo || unFrom === unTo) {
      notify({
        title: 'Select valid stations',
        description: 'Origin and destination must be different valid stations.',
        tone: 'error',
      });
      return;
    }
    if (!user) {
      const q = new URLSearchParams({
        from: unFrom,
        to: unTo,
        date: unDate,
        pax: String(unPax),
        type: unType,
      });
      navigate(`/unreserved?${q.toString()}`);
      return;
    }
    setUnBusy(true);
    try {
      const res = await api.post<{ ticket: { ticketCode: string; totalFare: number } }>('/unreserved', {
        source: unFrom,
        destination: unTo,
        journeyDate: unDate,
        passengerCount: unPax,
        ticketType: unType,
      });
      notify({
        title: 'Unreserved ticket issued',
        description: `Code ${res.data.ticket.ticketCode} · ₹${res.data.ticket.totalFare}`,
        tone: 'success',
      });
      navigate(`/unreserved?code=${encodeURIComponent(res.data.ticket.ticketCode)}`);
    } catch (err) {
      notify({
        title: 'Booking failed',
        description: extractApiError(err, 'Unable to issue unreserved ticket.'),
        tone: 'error',
      });
    } finally {
      setUnBusy(false);
    }
  };

  const fieldCls =
    'w-full h-10 px-2.5 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none transition-colors';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 tracking-wide';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 items-stretch">
      {/* PANEL 1: RESERVED TICKET BOOKING */}
      <form
        onSubmit={handleReservedSubmit}
        className="rounded-xl bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-200/90 dark:border-slate-700 p-5 flex flex-col justify-between shadow-[0_18px_40px_rgba(6,19,37,0.28)]"
      >
        <div>
          <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0B1F3A] dark:bg-[#1D4ED8] flex items-center justify-center text-white shrink-0">
                <TrainFront className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold leading-tight">
                  Reserved Ticket Booking
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Express & superfast seat reservation
                </p>
              </div>
            </div>
            <span className="hidden sm:inline font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-300 border border-blue-200/70 dark:border-blue-800">
              AC / SL
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <StationAutocomplete
                id="res-from"
                label="From Station"
                stations={stations}
                value={resFrom}
                onChange={setResFrom}
                variant="default"
                accentPin="blue"
              />
            </div>

            <div className="sm:col-span-2 flex justify-center pb-0.5">
              <button
                type="button"
                onClick={() => {
                  const tmp = resFrom;
                  setResFrom(resTo);
                  setResTo(tmp);
                }}
                aria-label="Swap reserved stations"
                title="Swap stations"
                className="w-10 h-10 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] hover:bg-[#1D4ED8] hover:text-white hover:border-[#1D4ED8] text-[#0B1F3A] dark:text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="sm:col-span-5">
              <StationAutocomplete
                id="res-to"
                label="To Station"
                stations={stations}
                value={resTo}
                onChange={setResTo}
                variant="default"
                accentPin="orange"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="res-date" className={labelCls}>Journey Date</label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="res-date"
                  type="date"
                  required
                  value={resDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setResDate(e.target.value)}
                  className={`${fieldCls} pl-8 pr-1.5 text-xs tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="res-class" className={labelCls}>Class Selection</label>
              <select
                id="res-class"
                value={resClass}
                onChange={(e) => setResClass(e.target.value)}
                className={`${fieldCls} text-xs`}
              >
                <option value="ALL">All Classes</option>
                <option value="SL">Sleeper (SL)</option>
                <option value="3A">AC 3-Tier (3A)</option>
                <option value="3E">AC 3-Econ (3E)</option>
                <option value="2A">AC 2-Tier (2A)</option>
                <option value="1A">First AC (1A)</option>
                <option value="CC">Chair Car (CC)</option>
                <option value="EC">Executive (EC)</option>
              </select>
            </div>

            <div>
              <label htmlFor="res-pax" className={labelCls}>Passengers</label>
              <div className="relative">
                <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="res-pax"
                  value={resPax}
                  onChange={(e) => setResPax(Number(e.target.value))}
                  className={`${fieldCls} pl-8 text-xs`}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Passenger' : 'Passengers'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="mt-4 w-full h-10 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          Search Trains
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      {/* PANEL 2: UNRESERVED TICKET BOOKING */}
      <form
        onSubmit={handleUnreservedSubmit}
        className="rounded-xl bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white border border-slate-200/90 dark:border-slate-700 p-5 flex flex-col justify-between shadow-[0_18px_40px_rgba(6,19,37,0.28)]"
      >
        <div>
          <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#EA580C] flex items-center justify-center text-white shrink-0">
                <Ticket className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold leading-tight">
                  Unreserved Ticket Booking
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  General, suburban & monthly commuter passes
                </p>
              </div>
            </div>
            <span className="hidden sm:inline font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-950/50 text-[#EA580C] border border-orange-200/80 dark:border-orange-800">
              Paperless
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <StationAutocomplete
                id="un-from"
                label="From Station"
                stations={stations}
                value={unFrom}
                onChange={setUnFrom}
                variant="default"
                accentPin="blue"
              />
            </div>

            <div className="sm:col-span-2 flex justify-center pb-0.5">
              <button
                type="button"
                onClick={() => {
                  const tmp = unFrom;
                  setUnFrom(unTo);
                  setUnTo(tmp);
                }}
                aria-label="Swap unreserved stations"
                title="Swap stations"
                className="w-10 h-10 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] hover:bg-[#EA580C] hover:text-white hover:border-[#EA580C] text-[#0B1F3A] dark:text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="sm:col-span-5">
              <StationAutocomplete
                id="un-to"
                label="To Station"
                stations={stations}
                value={unTo}
                onChange={setUnTo}
                variant="default"
                accentPin="orange"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="un-date" className={labelCls}>Journey Date</label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="un-date"
                  type="date"
                  required
                  value={unDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setUnDate(e.target.value)}
                  className={`${fieldCls} pl-8 pr-1.5 text-xs tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="un-pax" className={labelCls}>Passenger Count</label>
              <div className="relative">
                <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="un-pax"
                  value={unPax}
                  onChange={(e) => setUnPax(Number(e.target.value))}
                  className={`${fieldCls} pl-8 text-xs`}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Adult' : 'Adults'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="un-type" className={labelCls}>Ticket Type</label>
              <select
                id="un-type"
                value={unType}
                onChange={(e) => setUnType(e.target.value as typeof unType)}
                className={`${fieldCls} text-xs`}
              >
                <option value="Ordinary">Ordinary</option>
                <option value="Express / Superfast">Express / Superfast</option>
                <option value="Suburban Return">Suburban Return</option>
                <option value="Monthly Pass">Monthly Pass</option>
              </select>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={unBusy}
          className="mt-4 w-full h-10 rounded-md bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {unBusy ? 'Issuing Ticket...' : 'Book Unreserved Ticket'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
