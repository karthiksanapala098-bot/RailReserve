import React from 'react';
import { Link } from 'react-router-dom';
import { useNavigationGuard } from '../context/NavigationContext';

export const Footer: React.FC = () => {
  const { navigateSafely } = useNavigationGuard();

  const onNav = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    navigateSafely(to);
  };

  return (
    <footer className="bg-[#0B1F3A] dark:bg-[#040D1B] text-slate-300 border-t border-[#122E54] dark:border-slate-800">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-8 pb-10 border-b border-white/10">
          <div className="md:col-span-4">
            <Link
              to="/"
              onClick={(e) => onNav(e, '/')}
              className="font-display text-xl font-bold text-white inline-flex items-center gap-2.5"
            >
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <rect width="28" height="28" rx="6" fill="#1D4ED8" />
                <path
                  d="M7 19L10.5 9.5C11 8.1 12.2 7.2 13.7 7.2H14.3C15.8 7.2 17 8.1 17.5 9.5L21 19"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path d="M9.8 14H18.2" stroke="#F97316" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="11.2" cy="17.2" r="1.2" fill="#FFFFFF" />
                <circle cx="16.8" cy="17.2" r="1.2" fill="#FFFFFF" />
                <path d="M6.5 22H21.5" stroke="#FDBA74" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <span>
                Rail<span className="text-[#F97316]">Reserve</span>
              </span>
            </Link>
            <p className="mt-3 text-sm text-slate-300 max-w-sm leading-relaxed">
              Smart reserved & unreserved ticketing, circular journeys, seat delivery food orders, anonymous seat swaps, Tatkal fair queue, live demo tracking, and AI voice assistance.
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-white mb-3">Booking</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/search" onClick={(e) => onNav(e, '/search')} className="hover:text-white transition-colors">Reserved Tickets</Link></li>
              <li><Link to="/unreserved" onClick={(e) => onNav(e, '/unreserved')} className="hover:text-white transition-colors">Unreserved Tickets</Link></li>
              <li><Link to="/circular-journey" onClick={(e) => onNav(e, '/circular-journey')} className="hover:text-white transition-colors">Circular Journey</Link></li>
              <li><Link to="/tatkal" onClick={(e) => onNav(e, '/tatkal')} className="hover:text-white transition-colors">Tatkal Queue</Link></li>
              <li><Link to="/pnr" onClick={(e) => onNav(e, '/pnr')} className="hover:text-white transition-colors">PNR Status</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-white mb-3">Services</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/tracker" onClick={(e) => onNav(e, '/tracker')} className="hover:text-white transition-colors">Live Tracker</Link></li>
              <li><Link to="/food-delivery" onClick={(e) => onNav(e, '/food-delivery')} className="hover:text-white transition-colors">Food Delivery</Link></li>
              <li><Link to="/seat-exchange" onClick={(e) => onNav(e, '/seat-exchange')} className="hover:text-white transition-colors">Seat Exchange</Link></li>
              <li><Link to="/alarms" onClick={(e) => onNav(e, '/alarms')} className="hover:text-white transition-colors">Destination Alarm</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-white mb-3">Account & Ops</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/dashboard" onClick={(e) => onNav(e, '/dashboard')} className="hover:text-white transition-colors">My Bookings</Link></li>
              <li><Link to="/login" onClick={(e) => onNav(e, '/login')} className="hover:text-white transition-colors">User Login</Link></li>
              <li><Link to="/login?mode=admin" onClick={(e) => onNav(e, '/login?mode=admin')} className="hover:text-white transition-colors">Admin Login</Link></li>
              <li><Link to="/register" onClick={(e) => onNav(e, '/register')} className="hover:text-white transition-colors">Create Account</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-white mb-3">Network Notice</h3>
            <p className="text-xs text-slate-300/90 leading-relaxed">
              Routes, fares, vendors, Tatkal queues, and tracking use clearly labeled demo railway data. Independent project with no official IRCTC claim.
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} RailReserve. Demo Railway Reservation Network.</p>
          <p>Atomic seat locking · Privacy-safe swaps · Instant QR & PDF e-tickets</p>
        </div>
      </div>
    </footer>
  );
};
