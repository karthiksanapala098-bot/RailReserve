import React, { useState } from 'react';
import { ArrowLeftRight, Calendar, Search } from 'lucide-react';
import type { Station } from '../types';
import { getTodayIso } from '../utils/format';
import { StationAutocomplete } from './StationAutocomplete';

interface SearchFormProps {
  stations: Station[];
  initialSource?: string;
  initialDestination?: string;
  initialDate?: string;
  initialClass?: string;
  onSearch: (params: { source: string; destination: string; date: string; classCode: string }) => void;
  compact?: boolean;
  glass?: boolean;
}

export const SearchForm: React.FC<SearchFormProps> = ({
  stations,
  initialSource = 'NDLS',
  initialDestination = 'MMCT',
  initialDate,
  initialClass = 'ALL',
  onSearch,
  compact = false,
  glass = false,
}) => {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [source, setSource] = useState(initialSource);
  const [destination, setDestination] = useState(initialDestination);
  const [date, setDate] = useState(initialDate || tomorrow);
  const [classCode, setClassCode] = useState(initialClass);
  const [error, setError] = useState('');

  const handleSwap = () => {
    setSource(destination);
    setDestination(source);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!source || !destination) {
      setError('Select both origin and destination stations.');
      return;
    }
    if (source === destination) {
      setError('Origin and destination must be different stations.');
      return;
    }
    setError('');
    onSearch({ source, destination, date, classCode });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`border rounded-xl shadow-xs ${
        glass
          ? 'bg-white/95 dark:bg-[#0B1F3A]/95 border-slate-200 dark:border-slate-700'
          : 'bg-white dark:bg-[#0B1F3A] border-slate-200 dark:border-slate-800'
      } ${compact ? 'p-4' : 'p-5 sm:p-6'}`}
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        {/* Source */}
        <div className="md:col-span-3">
          <StationAutocomplete
            id="rr-source"
            label="From Station"
            stations={stations}
            value={source}
            onChange={(code) => {
              setSource(code);
              setError('');
            }}
            variant="default"
            accentPin="blue"
          />
        </div>

        {/* Swap button */}
        <div className="hidden md:flex md:col-span-1 justify-center pb-1">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap origin and destination"
            aria-label="Swap origin and destination"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] text-[#1D4ED8] dark:text-blue-400 hover:bg-[#1D4ED8] hover:text-white hover:border-[#1D4ED8] transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        {/* Destination */}
        <div className="md:col-span-3">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="rr-destination" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              To Station
            </label>
            <button
              type="button"
              onClick={handleSwap}
              className="md:hidden text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
            >
              Swap
            </button>
          </div>
          <StationAutocomplete
            id="rr-destination"
            label=""
            stations={stations}
            value={destination}
            onChange={(code) => {
              setDestination(code);
              setError('');
            }}
            variant="default"
            accentPin="orange"
          />
        </div>

        {/* Journey Date */}
        <div className="md:col-span-2">
          <label htmlFor="rr-date" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Journey Date
          </label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="rr-date"
              type="date"
              min={getTodayIso()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 pl-9 pr-2.5 text-sm font-medium text-[#0B1F3A] dark:text-white bg-slate-50 dark:bg-[#061325] border border-slate-200 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none transition-colors tabular-nums"
            />
          </div>
        </div>

        {/* Coach Class */}
        <div className="md:col-span-1">
          <label htmlFor="rr-class" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Class
          </label>
          <select
            id="rr-class"
            value={classCode}
            onChange={(e) => setClassCode(e.target.value)}
            className="w-full h-11 px-2 text-sm font-medium text-[#0B1F3A] dark:text-white bg-slate-50 dark:bg-[#061325] border border-slate-200 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:outline-none transition-colors"
          >
            <option value="ALL">All</option>
            <option value="1A">1A</option>
            <option value="2A">2A</option>
            <option value="3A">3A</option>
            <option value="3E">3E</option>
            <option value="EC">EC</option>
            <option value="CC">CC</option>
            <option value="SL">SL</option>
          </select>
        </div>

        {/* Submit */}
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Search Trains
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-2.5 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </form>
  );
};
