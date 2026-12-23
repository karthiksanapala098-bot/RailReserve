import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  Menu,
  Moon,
  Radio,
  Repeat,
  ShieldCheck,
  Sun,
  Ticket,
  Timer,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';
import { useNavigationGuard } from '../context/NavigationContext';

const SERVICE_ITEMS = [
  {
    label: 'Circular Journey Booking',
    desc: 'Multi-stop outbound & return pass with 7-day validity',
    to: '/circular-journey',
    icon: Repeat,
    color: 'text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
  },
  {
    label: 'Railway Food Delivery',
    desc: 'Order fresh meals directly to your coach & berth',
    to: '/food-delivery',
    icon: UtensilsCrossed,
    color: 'text-[#EA580C] bg-orange-50 dark:bg-orange-950/50',
  },
  {
    label: 'Anonymous Seat Exchange',
    desc: 'Privacy-first coach & seat swaps without exposing PII',
    to: '/seat-exchange',
    icon: ArrowLeftRight,
    color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
  },
  {
    label: 'Smart Destination Alarm',
    desc: 'Pre-arrival station alerts so you never miss a stop',
    to: '/alarms',
    icon: BellRing,
    color: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
  },
  {
    label: 'Smart Tatkal Queue',
    desc: 'Fair virtual queue room with token & timed checkout',
    to: '/tatkal',
    icon: Timer,
    color: 'text-violet-700 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/50',
  },
  {
    label: 'Reserved & Unreserved Booking',
    desc: 'Fast general QR commuter passes & seat-map bookings',
    to: '/unreserved',
    icon: Ticket,
    color: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50',
  },
];

const RailLogoMark: React.FC = () => (
  <svg
    width="28"
    height="28"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect width="28" height="28" rx="6" fill="#0B1F3A" className="dark:fill-[#1D4ED8]" />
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
);

export const Navbar: React.FC = () => {
  const { user } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { notifications, unreadCount, markAllRead } = useNotifications();
  const { navigateSafely } = useNavigationGuard();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileServicesExpanded, setMobileServicesExpanded] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const servicesRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const clearHoverTimer = () => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const handleServicesMouseEnter = () => {
    clearHoverTimer();
    setServicesOpen(true);
    setNotifOpen(false);
  };

  const handleServicesMouseLeave = () => {
    clearHoverTimer();
    hoverCloseTimer.current = window.setTimeout(() => {
      setServicesOpen(false);
    }, 160);
  };

  const handleLinkClick = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setServicesOpen(false);
    setNotifOpen(false);
    setMobileOpen(false);
    navigateSafely(to);
  };

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    if (path === '/search') return location.pathname.startsWith('/search') || location.pathname.startsWith('/book');
    return location.pathname.startsWith(path);
  };

  const isServiceActive = [
    '/unreserved',
    '/circular-journey',
    '/food-delivery',
    '/seat-exchange',
    '/tatkal',
    '/alarms',
    '/admin',
  ].some((p) => location.pathname.startsWith(p));

  const centerLinks = [
    { label: 'Home', to: '/' },
    { label: 'Trains', to: '/search' },
    { label: 'Booking', to: '/pnr' },
    { label: 'My Bookings', to: '/dashboard' },
  ];

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (servicesRef.current && !servicesRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setServicesOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      clearHoverTimer();
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    setServicesOpen(false);
    setNotifOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  const handlePrimaryAction = () => {
    setMobileOpen(false);
    if (user) {
      navigateSafely(user.role === 'admin' ? '/admin' : '/dashboard');
    } else {
      navigateSafely('/login');
    }
  };

  const toneStyle = (tone: string) => {
    switch (tone) {
      case 'alarm':
        return 'bg-amber-500/15 text-amber-600 dark:text-amber-300';
      case 'food':
        return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
      case 'tatkal':
        return 'bg-orange-500/15 text-orange-600 dark:text-orange-300';
      default:
        return 'bg-blue-500/15 text-blue-600 dark:text-blue-300';
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[#0B1F3A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* LEFT: Brand logo + railway mark */}
        <Link
          to="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="font-display text-xl font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0 inline-flex items-center gap-2.5"
        >
          <RailLogoMark />
          <span>
            Rail<span className="text-[#EA580C]">Reserve</span>
          </span>
        </Link>

        {/* CENTRE: Home, Trains, Booking, Services (Dropdown), My Bookings */}
        <nav className="hidden lg:flex items-center gap-6" aria-label="Primary Navigation">
          {centerLinks.slice(0, 3).map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.label}
                to={item.to}
                onClick={(e) => handleLinkClick(e, item.to)}
                className={`group relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#0B1F3A] dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {item.label}
                <span
                  className={`absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#EA580C] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </Link>
            );
          })}

          {/* Services Dropdown (Hover + Click) */}
          <div
            className="relative"
            ref={servicesRef}
            onMouseEnter={handleServicesMouseEnter}
            onMouseLeave={handleServicesMouseLeave}
          >
            <button
              type="button"
              onClick={() => {
                setServicesOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-expanded={servicesOpen}
              aria-haspopup="menu"
              className={`group relative inline-flex items-center gap-1 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isServiceActive || servicesOpen
                  ? 'text-[#0B1F3A] dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
              }`}
            >
              Services
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${servicesOpen ? 'rotate-180 text-[#EA580C]' : ''}`}
              />
              <span
                className={`absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#EA580C] transition-transform duration-200 origin-left ${
                  isServiceActive || servicesOpen ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                }`}
              />
            </button>

            <AnimatePresence>
              {servicesOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute left-1/2 -translate-x-1/2 mt-3 w-[580px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1F3A] shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#071529] flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      RailReserve Services
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">6 passenger tools</span>
                  </div>

                  <div className="p-2.5 grid grid-cols-2 gap-1.5">
                    {SERVICE_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.to);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          role="menuitem"
                          onClick={(e) => handleLinkClick(e, item.to)}
                          className={`group flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                            active
                              ? 'bg-blue-50 dark:bg-blue-950/50 border-[#1D4ED8]/30 dark:border-blue-500/40'
                              : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5 hover:border-slate-200 dark:hover:border-slate-700'
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${item.color}`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[#0B1F3A] dark:text-white leading-tight group-hover:text-[#1D4ED8] dark:group-hover:text-blue-400 transition-colors">
                              {item.label}
                            </span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                              {item.desc}
                            </span>
                            <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#EA580C]">
                              Open Service
                              <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>

                  <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#071529] flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Need PNR lookup or seat availability?
                    </span>
                    <div className="flex items-center gap-4">
                      <Link
                        to="/pnr"
                        onClick={(e) => handleLinkClick(e, '/pnr')}
                        className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline"
                      >
                        PNR Status
                      </Link>
                      <Link
                        to="/admin"
                        onClick={(e) => handleLinkClick(e, '/admin')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#EA580C]"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Admin
                      </Link>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {centerLinks.slice(3).map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.label}
                to={item.to}
                onClick={(e) => handleLinkClick(e, item.to)}
                className={`group relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#0B1F3A] dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {item.label}
                <span
                  className={`absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#EA580C] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </Link>
            );
          })}
        </nav>

        {/* RIGHT: Live Status, Notification icon, Theme Toggle, Login / Profile */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/tracker"
            onClick={(e) => handleLinkClick(e, '/tracker')}
            className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              isActive('/tracker')
                ? 'bg-[#1D4ED8]/10 border-[#1D4ED8]/40 text-[#1D4ED8] dark:text-blue-400'
                : 'bg-slate-50 dark:bg-[#061325] border-slate-200 dark:border-slate-700 text-[#0B1F3A] dark:text-slate-200 hover:border-[#1D4ED8]'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-[#EA580C]" />
            Live Status
          </Link>

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setServicesOpen(false);
              }}
              aria-label="Open notifications"
              aria-expanded={notifOpen}
              className="relative w-9 h-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-slate-200 hover:border-[#1D4ED8] dark:hover:border-blue-400 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 inline-flex items-center justify-center rounded-full bg-[#EA580C] text-white text-[10px] font-bold leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[4.25rem] sm:top-auto sm:mt-3 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1F3A] shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0B1F3A] dark:text-white">Alerts & Updates</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bell className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">All caught up</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {user
                        ? 'Active destination alarms, food orders, and Tatkal tokens appear here.'
                        : 'Sign in to receive journey alarms and order updates.'}
                    </p>
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigateSafely(n.to);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer ${
                          n.read ? 'opacity-75' : 'bg-blue-50/40 dark:bg-blue-950/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0B1F3A] dark:text-white leading-snug">
                            {n.title}
                          </p>
                          <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded ${toneStyle(n.tone)}`}>
                            {n.timestamp.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{n.message}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-slate-200 hover:border-[#1D4ED8] dark:hover:border-blue-400 transition-colors cursor-pointer"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-4 h-4 text-[#FDBA74]" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] dark:bg-[#EA580C] hover:bg-[#1D4ED8] dark:hover:bg-[#C2410C] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-3.5 h-3.5" />
            {user ? user.fullName.split(' ')[0] : 'Login / Register'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-[#0B1F3A] dark:text-white rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile & tablet menu drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1F3A]"
          >
            <div className="px-4 py-4 max-h-[82vh] overflow-y-auto space-y-3">
              <div className="space-y-1">
                {[
                  { label: 'Home', to: '/' },
                  { label: 'Trains', to: '/search' },
                  { label: 'PNR / Booking', to: '/pnr' },
                  { label: 'My Bookings', to: '/dashboard' },
                  { label: 'Live Status', to: '/tracker' },
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={(e) => handleLinkClick(e, item.to)}
                    className={`block px-3 py-2.5 text-sm font-medium rounded-md ${
                      isActive(item.to)
                        ? 'bg-[#1D4ED8]/10 dark:bg-blue-900/40 text-[#1D4ED8] dark:text-blue-400 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {/* Touch-friendly expandable Services accordion */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setMobileServicesExpanded((v) => !v)}
                  aria-expanded={mobileServicesExpanded}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-sm font-semibold text-[#0B1F3A] dark:text-white rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span>Services ({SERVICE_ITEMS.length})</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${mobileServicesExpanded ? 'rotate-180 text-[#EA580C]' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {mobileServicesExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-1 pl-2 space-y-1">
                        {SERVICE_ITEMS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.to}
                              to={item.to}
                              onClick={(e) => handleLinkClick(e, item.to)}
                              className="flex items-start gap-2.5 px-3 py-2.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <span className={`mt-0.5 inline-flex items-center justify-center w-8 h-8 rounded-md shrink-0 ${item.color}`}>
                                <Icon className="w-4 h-4" />
                              </span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-[#0B1F3A] dark:text-white">{item.label}</span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400">{item.desc}</span>
                              </span>
                            </Link>
                          );
                        })}
                        <Link
                          to="/admin"
                          onClick={(e) => handleLinkClick(e, '/admin')}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                          Operations Admin
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-md transition-colors cursor-pointer"
                >
                  {user ? `Account (${user.fullName.split(' ')[0]})` : 'Login / Register'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
