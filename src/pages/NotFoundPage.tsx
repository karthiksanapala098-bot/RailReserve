import React from 'react';
import { Link } from 'react-router-dom';
import { TrainFront } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="max-w-xl mx-auto px-4 py-20 text-center">
      <div className="w-16 h-16 mx-auto rounded-2xl bg-[#1D4ED8]/10 dark:bg-blue-900/40 flex items-center justify-center text-[#1D4ED8] dark:text-blue-400 mb-5">
        <TrainFront className="w-8 h-8" />
      </div>
      <p className="font-mono text-sm font-bold text-[#EA580C]">404 · Wrong Platform</p>
      <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white">
        This page has departed
      </h1>
      <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300">
        The route you requested could not be found. Return to the main concourse to search trains or track your journey.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors"
        >
          Back to Home
        </Link>
        <Link
          to="/tracker"
          className="px-5 py-2.5 text-sm font-semibold text-[#0B1F3A] dark:text-white bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] rounded-lg transition-colors"
        >
          Open Live Tracker
        </Link>
      </div>
    </div>
  );
};
