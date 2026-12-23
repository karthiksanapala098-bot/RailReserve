import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, CheckCircle2, MapPin, Repeat } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { RailLoader } from '../components/RailLoader';
import { StationAutocomplete } from '../components/StationAutocomplete';
import type { Station } from '../types';
import { formatCurrency, formatDateReadable, getTomorrowIso } from '../utils/format';

interface CircularStop {
  stationCode: string;
  stationName: string;
  city: string;
  direction: 'OUTBOUND' | 'RETURN';
  sequence: number;
  allowBreak: boolean;
}

interface CircularJourney {
  id: string;
  passCode: string;
  originCode: string;
  originName: string;
  turnaroundCode: string;
  turnaroundName: string;
  stops: CircularStop[];
  startDate: string;
  validUntil: string;
  classCode: string;
  passengerCount: number;
  distanceKm: number;
  totalFare: number;
  status: string;
}

export const CircularJourneyPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();

  const [stations, setStations] = useState<Station[]>([]);
  const [journeys, setJourneys] = useState<CircularJourney[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [originCode, setOriginCode] = useState('NDLS');
  const [turnaroundCode, setTurnaroundCode] = useState('MMCT');
  const [intermediateCodes, setIntermediateCodes] = useState<string[]>(['BRC', 'JP']);
  const [startDate, setStartDate] = useState(getTomorrowIso());
  const [classCode, setClassCode] = useState<'SL' | '3A' | '2A' | 'CC' | 'EC'>('3A');
  const [passengerCount, setPassengerCount] = useState(1);
  const [latestPass, setLatestPass] = useState<CircularJourney | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sRes = await api.get<{ stations: Station[] }>('/stations');
      setStations(sRes.data.stations || []);
      if (user) {
        const jRes = await api.get<{ journeys: CircularJourney[] }>('/circular/my');
        setJourneys(jRes.data.journeys || []);
      }
    } catch (err) {
      notify({ title: 'Could not load network stations', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleIntermediate = (code: string) => {
    if (code === originCode || code === turnaroundCode) return;
    setIntermediateCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : prev.length < 4 ? [...prev, code] : prev
    );
  };

  // Visual loop points computed on SVG oval/corridor
  const loopNodes = useMemo(() => {
    const validMids = intermediateCodes.filter((c) => c !== originCode && c !== turnaroundCode);
    const out = [originCode, ...validMids, turnaroundCode];
    const ret = [...validMids].reverse().map((c) => `${c}`);
    const full = [...out, ...ret];
    const cx = 420;
    const cy = 155;
    const rx = 310;
    const ry = 95;
    return full.map((code, idx) => {
      const angle = Math.PI + (idx / Math.max(1, full.length)) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(angle) * rx);
      const y = Math.round(cy + Math.sin(angle) * ry);
      const stn = stations.find((s) => s.code === code);
      return {
        key: `${code}-${idx}`,
        code,
        city: stn?.city || code,
        x,
        y,
        direction: idx < out.length ? ('OUTBOUND' as const) : ('RETURN' as const),
        isTerminal: code === originCode || code === turnaroundCode,
      };
    });
  }, [originCode, turnaroundCode, intermediateCodes, stations]);

  const handleBookCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to issue a circular journey pass.', tone: 'info' });
      return;
    }
    if (originCode === turnaroundCode) {
      notify({ title: 'Choose different turnaround station', tone: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ journey: CircularJourney }>('/circular', {
        originCode,
        turnaroundCode,
        intermediateCodes: intermediateCodes.filter((c) => c !== originCode && c !== turnaroundCode),
        startDate,
        classCode,
        passengerCount,
      });
      setLatestPass(res.data.journey);
      setJourneys((prev) => [res.data.journey, ...prev]);
      notify({
        title: 'Circular Journey Pass issued',
        description: `Pass ${res.data.journey.passCode} · Valid for 7-day break/resume travel.`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Booking failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Building circular corridor map..." />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 tracking-wide">
          Multi-Stop Return Loop · 7-Day Resumption Window
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
          Circular Journey Ticket Booking
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
          Book a single outbound and reverse return ticket along permitted intermediate stations. Step off at any selected stop and resume your journey within 7 days (subject to railway rules).
        </p>
      </div>

      {/* Interactive SVG Circular Route Map */}
      <div className="mt-6 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Repeat className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
            Interactive Circular Route Map (Outbound + Reverse Return)
          </h2>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" /> Outbound leg
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" /> Reverse return leg
            </span>
          </div>
        </div>

        <div className="bg-[#F4F7FB] dark:bg-[#061325] border border-slate-200 dark:border-slate-800 rounded-xl p-2 overflow-hidden">
          <svg viewBox="0 0 840 310" className="w-full h-auto max-h-[300px]" role="img" aria-label="Circular railway journey route map">
            {/* Base loop oval */}
            <ellipse
              cx="420"
              cy="155"
              rx="310"
              ry="95"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeDasharray="10 8"
              className="text-slate-300 dark:text-slate-700"
            />
            {/* Outbound upper arc */}
            <path
              d="M 110 155 A 310 95 0 0 1 730 155"
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Return lower arc */}
            <path
              d="M 730 155 A 310 95 0 0 1 110 155"
              fill="none"
              stroke="#EA580C"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Direction labels inside loop */}
            <text x="420" y="132" textAnchor="middle" className="fill-[#1D4ED8] dark:fill-blue-400 text-[12px] font-semibold">
              Outbound: {originCode} → {turnaroundCode} →
            </text>
            <text x="420" y="182" textAnchor="middle" className="fill-[#EA580C] text-[12px] font-semibold">
              ← Reverse Return: {turnaroundCode} → {originCode}
            </text>
            <text x="420" y="157" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono">
              7-Day Break / Resume Validity
            </text>

            {loopNodes.map((node) => (
              <g key={node.key} transform={`translate(${node.x}, ${node.y})`}>
                <circle
                  r={node.isTerminal ? 12 : 9}
                  fill={node.direction === 'OUTBOUND' ? '#1D4ED8' : '#EA580C'}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  y={node.y <= 155 ? -18 : 26}
                  textAnchor="middle"
                  className="fill-[#0B1F3A] dark:fill-white font-mono text-[12px] font-bold"
                >
                  {node.code}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleBookCircular}
          className="lg:col-span-7 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StationAutocomplete
              id="circ-origin"
              label="Origin / Final Return Station"
              stations={stations}
              value={originCode}
              onChange={setOriginCode}
              variant="default"
              accentPin="blue"
            />
            <StationAutocomplete
              id="circ-turnaround"
              label="Turnaround Station (Reverse Start)"
              stations={stations}
              value={turnaroundCode}
              onChange={setTurnaroundCode}
              variant="default"
              accentPin="orange"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Select up to 4 intermediate permitted stations (break-journey eligible):
            </p>
            <div className="flex flex-wrap gap-2">
              {stations
                .filter((s) => s.code !== originCode && s.code !== turnaroundCode)
                .map((s) => {
                  const active = intermediateCodes.includes(s.code);
                  return (
                    <button
                      key={s.code}
                      type="button"
                      onClick={() => toggleIntermediate(s.code)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                          : 'bg-slate-50 dark:bg-[#061325] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                      }`}
                    >
                      {s.city} ({s.code})
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Start Date</label>
              <input
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Class</label>
              <select
                value={classCode}
                onChange={(e) => setClassCode(e.target.value as typeof classCode)}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="SL">Sleeper (SL)</option>
                <option value="3A">AC 3-Tier (3A)</option>
                <option value="2A">AC 2-Tier (2A)</option>
                <option value="CC">Chair Car (CC)</option>
                <option value="EC">Executive (EC)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Passengers</label>
              <select
                value={passengerCount}
                onChange={(e) => setPassengerCount(Number(e.target.value))}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          {!user ? (
            <Link
              to="/login?redirect=/circular-journey"
              className="w-full h-11 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center"
            >
              Sign In to Book Circular Journey
            </Link>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'Issuing Circular Pass...' : 'Book Circular Journey Ticket (8% Loop Savings)'}
            </button>
          )}
        </form>

        <div className="lg:col-span-5 space-y-5">
          {latestPass && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#0B1F3A] border border-blue-300 dark:border-blue-800 rounded-2xl p-6"
            >
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Circular Journey Pass Confirmed
              </div>
              <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white mt-1">{latestPass.passCode}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Valid {formatDateReadable(latestPass.startDate)} → {formatDateReadable(latestPass.validUntil.slice(0, 10))}
              </p>

              <ol className="mt-4 space-y-2 text-xs">
                {latestPass.stops.map((st) => (
                  <li key={`${st.sequence}-${st.stationCode}`} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="inline-flex items-center gap-2">
                      <MapPin className={`w-3.5 h-3.5 ${st.direction === 'OUTBOUND' ? 'text-[#1D4ED8]' : 'text-[#EA580C]'}`} />
                      <strong className="font-mono text-[#0B1F3A] dark:text-white">{st.stationCode}</strong>
                      <span className="text-slate-600 dark:text-slate-300">{st.city}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {st.direction === 'OUTBOUND' ? 'Outbound' : 'Return'}{st.allowBreak ? ' · Break OK' : ''}
                    </span>
                  </li>
                ))}
              </ol>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-xs text-slate-500 dark:text-slate-400">{latestPass.distanceKm} km loop · {latestPass.classCode}</span>
                <span className="font-mono text-xl font-bold text-[#EA580C] tabular-nums">
                  {formatCurrency(latestPass.totalFare)}
                </span>
              </div>
            </motion.div>
          )}

          {journeys.length > 0 && (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white mb-3">
                My Circular Passes
              </h3>
              <div className="space-y-2">
                {journeys.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setLatestPass(j)}
                    className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#061325] hover:bg-blue-50 dark:hover:bg-[#122E54] flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#1D4ED8] dark:text-blue-400">{j.passCode}</p>
                      <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                        {j.originCode} ⇄ {j.turnaroundCode}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {formatCurrency(j.totalFare)}
                    </span>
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
