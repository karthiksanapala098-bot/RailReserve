import React from 'react';
import { Link } from 'react-router-dom';
import { Ticket, TrainFront } from 'lucide-react';
import { CinematicTrain3D } from '../components/CinematicTrain3D';
import { useTheme } from '../context/ThemeContext';
import { getTomorrowIso } from '../utils/format';

export const HomePage: React.FC = () => {
  const { resolvedTheme } = useTheme();

  return (
    <div className="w-full">
      <section className="relative w-full min-h-[calc(100svh-4rem)] sm:min-h-[calc(100vh-4rem)] flex flex-col justify-end bg-[#07162A] text-white overflow-hidden">
        <div className="absolute inset-0 z-0">
          <CinematicTrain3D mood={resolvedTheme === 'dark' ? 'night' : 'golden'} />
          <div className="absolute inset-0 pointer-events-none z-[5] bg-gradient-to-t from-[#051225]/72 via-[#051225]/14 to-transparent" />
        </div>

        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-14 lg:pb-16 pt-24">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 sm:gap-6 max-w-2xl mx-auto">
            <Link
              to={`/search?date=${getTomorrowIso()}`}
              className="group w-full sm:w-auto sm:min-w-[260px] min-h-[60px] px-8 py-4 rounded-2xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-display text-base sm:text-lg font-bold tracking-wide inline-flex items-center justify-center gap-3 shadow-[0_14px_34px_rgba(29,78,216,0.42)] hover:shadow-[0_20px_42px_rgba(29,78,216,0.55)] border border-blue-400/30 transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
            >
              <TrainFront className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
              <span>RESERVED TICKET</span>
            </Link>

            <Link
              to="/unreserved"
              className="group w-full sm:w-auto sm:min-w-[260px] min-h-[60px] px-8 py-4 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-display text-base sm:text-lg font-bold tracking-wide inline-flex items-center justify-center gap-3 shadow-[0_14px_34px_rgba(234,88,12,0.42)] hover:shadow-[0_20px_42px_rgba(234,88,12,0.55)] border border-orange-300/35 transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
            >
              <Ticket className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
              <span>UNRESERVED TICKET</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
