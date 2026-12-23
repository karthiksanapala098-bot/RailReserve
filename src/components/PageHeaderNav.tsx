import React from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';
import { useNavigationGuard } from '../context/NavigationContext';

interface Crumb {
  label: string;
  to?: string;
}

function getBreadcrumbs(pathname: string): Crumb[] {
  if (pathname === '/') return [{ label: 'Home' }];
  if (pathname.startsWith('/search')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Booking', to: '/search' },
      { label: 'Reserved Booking' },
    ];
  }
  if (pathname.startsWith('/book/')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Booking', to: '/search' },
      { label: 'Train Search', to: '/search' },
      { label: 'Seat Selection & Payment' },
    ];
  }
  if (pathname.startsWith('/unreserved')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Booking', to: '/search' },
      { label: 'Unreserved Ticket' },
    ];
  }
  if (pathname.startsWith('/circular-journey')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Booking', to: '/search' },
      { label: 'Circular Journey' },
    ];
  }
  if (pathname.startsWith('/tatkal')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Booking', to: '/search' },
      { label: 'Tatkal & Premium Tatkal' },
    ];
  }
  if (pathname.startsWith('/pnr')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Journey Services' },
      { label: 'PNR Status' },
    ];
  }
  if (pathname.startsWith('/tracker')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Journey Services' },
      { label: 'Live Train Status' },
    ];
  }
  if (pathname.startsWith('/food-delivery')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Smart Services' },
      { label: 'Food Delivery' },
    ];
  }
  if (pathname.startsWith('/seat-exchange')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Smart Services' },
      { label: 'Anonymous Seat Exchange' },
    ];
  }
  if (pathname.startsWith('/alarms')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Smart Services' },
      { label: 'Destination Alarm' },
    ];
  }
  if (pathname.startsWith('/dashboard')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Account' },
      { label: 'My Bookings' },
    ];
  }
  if (pathname.startsWith('/admin')) {
    return [
      { label: 'Home', to: '/' },
      { label: 'Operations' },
      { label: 'Admin Dashboard' },
    ];
  }
  if (pathname.startsWith('/login')) {
    return [{ label: 'Home', to: '/' }, { label: 'Sign In' }];
  }
  if (pathname.startsWith('/register')) {
    return [{ label: 'Home', to: '/' }, { label: 'Create Account' }];
  }
  return [{ label: 'Home', to: '/' }, { label: 'Page' }];
}

export const PageHeaderNav: React.FC = () => {
  const { pathname } = useLocation();
  const { goBack, navigateSafely, canGoBack } = useNavigationGuard();

  if (pathname === '/') return null;

  const crumbs = getBreadcrumbs(pathname);

  return (
    <div className="bg-white/80 dark:bg-[#081A33]/85 border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={goBack}
          className="group inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-[#0B1F3A] dark:text-slate-100 bg-slate-100 dark:bg-[#0D2240] hover:bg-[#1D4ED8] hover:text-white dark:hover:bg-[#EA580C] border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] dark:hover:border-[#EA580C] rounded-lg transition-all duration-200 cursor-pointer shrink-0"
          aria-label={canGoBack ? 'Go back to previous page' : 'Return to homepage'}
        >
          <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
          <span>{canGoBack ? 'Back' : 'Home'}</span>
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-xs sm:text-sm min-w-0">
          {crumbs.map((crumb, idx) => {
            const isLast = idx === crumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                )}
                {isLast || !crumb.to ? (
                  <span
                    className={`truncate ${
                      isLast
                        ? 'font-semibold text-[#0B1F3A] dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {crumb.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateSafely(crumb.to!)}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-amber-300 font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {idx === 0 && <Home className="w-3.5 h-3.5" />}
                    <span>{crumb.label}</span>
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
