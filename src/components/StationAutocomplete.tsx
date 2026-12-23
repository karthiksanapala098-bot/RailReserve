import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, MapPin, Search, X } from 'lucide-react';
import type { Station } from '../types';

const RECENT_KEY = 'rr_recent_stations';

function loadRecentCodes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => typeof c === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecentCode(code: string) {
  try {
    const prev = loadRecentCodes().filter((c) => c !== code);
    localStorage.setItem(RECENT_KEY, JSON.stringify([code, ...prev].slice(0, 5)));
  } catch {
    // Ignore storage errors
  }
}

interface StationAutocompleteProps {
  id: string;
  label: string;
  stations: Station[];
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  variant?: 'default' | 'dark';
  accentPin?: 'blue' | 'orange';
}

export const StationAutocomplete: React.FC<StationAutocompleteProps> = ({
  id,
  label,
  stations,
  value,
  onChange,
  placeholder = 'Search city, station or code',
  variant = 'default',
  accentPin = 'blue',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedStation = useMemo(
    () => stations.find((s) => s.code === value) || null,
    [stations, value]
  );

  const formatDisplay = (s: Station | null) => (s ? `${s.city} (${s.code})` : '');

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(formatDisplay(selectedStation));
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery(formatDisplay(selectedStation));
    }
  }, [selectedStation, open]);

  useEffect(() => {
    if (open) {
      setRecentCodes(loadRecentCodes());
    }
  }, [open]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(formatDisplay(selectedStation));
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [selectedStation]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isExactDisplay =
      selectedStation &&
      q === `${selectedStation.city} (${selectedStation.code})`.toLowerCase();

    if (!q || isExactDisplay) {
      const recents = recentCodes
        .map((c) => stations.find((s) => s.code === c))
        .filter((s): s is Station => !!s);
      const rest = stations.filter((s) => !recentCodes.includes(s.code));
      return [...recents, ...rest].slice(0, 12);
    }

    return stations
      .filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          s.state.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, stations, recentCodes, selectedStation]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [filtered.length, query]);

  const commitStation = (station: Station) => {
    saveRecentCode(station.code);
    onChange(station.code);
    setQuery(formatDisplay(station));
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (open && filtered[highlightIdx]) {
        e.preventDefault();
        commitStation(filtered[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(formatDisplay(selectedStation));
      inputRef.current?.blur();
    }
  };

  const isDark = variant === 'dark';

  const labelCls = isDark
    ? 'block text-[11px] font-semibold text-slate-200 mb-1 tracking-wide'
    : 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  const inputCls = isDark
    ? 'w-full h-10 pl-8 pr-7 text-sm font-medium rounded-md border border-slate-500/50 bg-[#0A1E38] text-white placeholder:text-slate-400 focus:border-[#F59E0B] focus:bg-[#0D2546] focus:outline-none transition-colors'
    : 'w-full h-11 pl-9 pr-8 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none transition-colors';

  const dropdownCls = isDark
    ? 'bg-[#0B1F3A] border border-slate-600/70 text-white shadow-2xl'
    : 'bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 text-[#0B1F3A] dark:text-white shadow-xl';

  const pinColor = accentPin === 'orange' ? 'text-[#EA580C]' : isDark ? 'text-blue-400' : 'text-[#1D4ED8] dark:text-blue-400';

  const showRecentHeader =
    (!query.trim() ||
      (selectedStation &&
        query.trim().toLowerCase() === formatDisplay(selectedStation).toLowerCase())) &&
    recentCodes.some((c) => stations.some((s) => s.code === c));

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label htmlFor={id} className={labelCls}>
          {label}
        </label>
      )}
      <div className="relative">
        <MapPin className={`w-3.5 h-3.5 ${pinColor} absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none`} />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          autoComplete="off"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={inputCls}
        />
        {open ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Clear search"
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              inputRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
      </div>

      {open && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 z-50 rounded-lg overflow-hidden min-w-[240px] max-h-64 overflow-y-auto ${dropdownCls}`}
        >
          {showRecentHeader && (
            <div
              className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 border-b ${
                isDark
                  ? 'text-slate-400 border-slate-700 bg-[#071529]'
                  : 'text-slate-500 dark:text-slate-400 border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#071529]'
              }`}
            >
              <Clock className="w-3 h-3" />
              Recent & Popular Stations
            </div>
          )}

          {filtered.length === 0 ? (
            <div className={`px-3 py-4 text-xs text-center ${isDark ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
              No valid station matched &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((station, idx) => {
              const isHighlighted = idx === highlightIdx;
              const isSelected = station.code === value;
              const isRecent = recentCodes.includes(station.code);
              return (
                <button
                  key={station.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitStation(station);
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2.5 transition-colors cursor-pointer border-b last:border-b-0 ${
                    isDark ? 'border-slate-700/60' : 'border-slate-100 dark:border-slate-800/70'
                  } ${
                    isHighlighted
                      ? isDark
                        ? 'bg-[#1D4ED8]/45 text-white'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-[#0B1F3A] dark:text-white'
                      : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">{station.name}</span>
                      {isRecent && showRecentHeader && (
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-[#EA580C]">Recent</span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] truncate ${
                        isDark ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {station.city}, {station.state}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[11px] font-bold px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-[#EA580C] text-white'
                        : isDark
                          ? 'bg-white/10 text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-[#0B1F3A] dark:text-blue-300'
                    }`}
                  >
                    {station.code}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
