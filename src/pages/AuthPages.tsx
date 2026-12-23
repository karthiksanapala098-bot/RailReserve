import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, extractApiError } from '../services/api';
import { TrainImage } from '../components/TrainImage';

type LoginMode = 'user' | 'admin';
type LangCode = 'en' | 'hi' | 'te' | 'ta';

const COPY: Record<
  LangCode,
  {
    userTitle: string;
    adminTitle: string;
    emailUser: string;
    emailAdmin: string;
    password: string;
    remember: string;
    forgot: string;
    loginBtn: string;
    adminBtn: string;
    noAccount: string;
    registerLink: string;
  }
> = {
  en: {
    userTitle: 'Sign in to RailReserve',
    adminTitle: 'Administrator Sign In',
    emailUser: 'Email or Mobile Number',
    emailAdmin: 'Admin Email or Username',
    password: 'Password',
    remember: 'Remember me',
    forgot: 'Forgot password?',
    loginBtn: 'Login',
    adminBtn: 'Secure Login',
    noAccount: 'New to RailReserve?',
    registerLink: 'Create Account',
  },
  hi: {
    userTitle: 'RailReserve में लॉग इन करें',
    adminTitle: 'प्रशासक लॉग इन',
    emailUser: 'ईमेल या मोबाइल नंबर',
    emailAdmin: 'एडमिन ईमेल',
    password: 'पासवर्ड',
    remember: 'मुझे याद रखें',
    forgot: 'पासवर्ड भूल गए?',
    loginBtn: 'लॉग इन',
    adminBtn: 'सुरक्षित लॉग इन',
    noAccount: 'नए उपयोगकर्ता हैं?',
    registerLink: 'खाता बनाएं',
  },
  te: {
    userTitle: 'RailReserve లో సైన్ ఇన్ చేయండి',
    adminTitle: 'అడ్మిన్ లాగిన్',
    emailUser: 'ఇమెయిల్ లేదా మొబైల్ నంబర్',
    emailAdmin: 'అడ్మిన్ ఇమెయిల్',
    password: 'పాస్‌వర్డ్',
    remember: 'నన్ను గుర్తుంచుకో',
    forgot: 'పాస్‌వర్డ్ మర్చిపోయారా?',
    loginBtn: 'లాగిన్',
    adminBtn: 'సురక్షిత లాగిన్',
    noAccount: 'కొత్త వినియోగదారులా?',
    registerLink: 'ఖాతా సృష్టించండి',
  },
  ta: {
    userTitle: 'RailReserve இல் உள்நுழையவும்',
    adminTitle: 'நிர்வாகி உள்நுழைவு',
    emailUser: 'மின்னஞ்சல் அல்லது மொபைல் எண்',
    emailAdmin: 'நிர்வாகி மின்னஞ்சல்',
    password: 'கடவுச்சொல்',
    remember: 'என்னை நினைவில் கொள்',
    forgot: 'கடவுச்சொல் மறந்ததா?',
    loginBtn: 'உள்நுழைக',
    adminBtn: 'பாதுகாப்பான உள்நுழைவு',
    noAccount: 'புதிய பயனரா?',
    registerLink: 'கணக்கை உருவாக்கு',
  },
};

const REMEMBER_EMAIL_KEY = 'rr_remember_email';

const RailLogoMark: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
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

/** Smooth emerging Indian passenger train scene for lower section of login/register pages */
const LoginTrainVisual: React.FC = () => {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div className="relative w-full h-44 sm:h-52 lg:h-60 overflow-hidden bg-[#07162C] border-t border-slate-200 dark:border-slate-800">
      {/* Subtle gently panning realistic scenic Indian train background */}
      <motion.div
        initial={prefersReduced ? { scale: 1.04 } : { scale: 1.06, x: '-2%' }}
        animate={prefersReduced ? { scale: 1.04 } : { x: ['-2%', '2%', '-2%'] }}
        transition={prefersReduced ? undefined : { duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-0"
      >
        <TrainImage
          imageKey="hero"
          alt="Indian express passenger train travelling across scenic tracks"
          className="w-full h-full object-cover object-center opacity-85"
        />
      </motion.div>

      {/* Deep navy edge fade tying cleanly into upper login section */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#F4F7FB] dark:from-[#061325] via-transparent to-[#050E1D]/85 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#050E1D]/75 via-transparent to-[#050E1D]/75 pointer-events-none" />

      {/* Animated rail sheen line emerging across lower track */}
      {!prefersReduced && (
        <motion.div
          animate={{ x: ['-120%', '140%'] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: 'linear' }}
          className="pointer-events-none absolute bottom-5 h-[2px] w-56 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(253,186,116,0.9) 50%, rgba(255,255,255,0) 100%)',
          }}
        />
      )}

      {/* Subtle grounded railway caption */}
      <div className="relative z-10 h-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pb-4 flex items-end justify-between text-xs text-slate-200/90">
        <span className="font-medium drop-shadow">
          RailReserve · Safe, reliable reservations across India&apos;s rail network (Demo)
        </span>
        <span className="hidden sm:inline font-mono text-[#FDBA74] drop-shadow">
          HTTP-only Auth · Role-Based Access
        </span>
      </div>
    </div>
  );
};

export const LoginPage: React.FC = () => {
  const { login, user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '';
  const initialMode: LoginMode =
    searchParams.get('mode') === 'admin' || redirect.startsWith('/admin') ? 'admin' : 'user';

  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [lang, setLang] = useState<LangCode>('en');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [canClaimFirstAdmin, setCanClaimFirstAdmin] = useState(false);

  const t = COPY[lang];
  const isAdmin = mode === 'admin';

  useEffect(() => {
    if (mode === 'admin') {
      api
        .get<{ canClaimFirstAdmin: boolean }>('/auth/admin-bootstrap')
        .then((res) => setCanClaimFirstAdmin(Boolean(res.data?.canClaimFirstAdmin)))
        .catch(() => setCanClaimFirstAdmin(false));
    }
  }, [mode]);

  useEffect(() => {
    if (user && !submitting) {
      const target =
        redirect && redirect.startsWith('/')
          ? redirect
          : user.role === 'admin'
            ? '/admin'
            : '/dashboard';
      navigate(target, { replace: true });
    }
  }, [user, submitting, redirect, navigate]);

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setError('');
    setForgotOpen(false);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'admin') nextParams.set('mode', 'admin');
    else nextParams.delete('mode');
    setSearchParams(nextParams, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const identifier = email.trim();
      // Store only email hint (never passwords!) when Remember Me is enabled
      try {
        if (rememberMe && !isAdmin) localStorage.setItem(REMEMBER_EMAIL_KEY, identifier);
        else if (!rememberMe) localStorage.removeItem(REMEMBER_EMAIL_KEY);
      } catch {
        // Ignore storage errors
      }

      const signedIn = await login(identifier, password);
      if (isAdmin && signedIn.role !== 'admin') {
        notify({
          title: 'Passenger account signed in',
          description: 'This account does not have admin privileges. Redirected to User Dashboard.',
          tone: 'info',
        });
        navigate('/dashboard', { replace: true });
        return;
      }
      notify({
        title: `Welcome back, ${signedIn.fullName.split(' ')[0]}`,
        description: isAdmin ? 'Admin portal unlocked.' : 'Ready for your next journey.',
        tone: 'success',
      });
      const target =
        redirect && redirect.startsWith('/')
          ? redirect
          : signedIn.role === 'admin'
            ? '/admin'
            : '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid credentials. Please verify your email and password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] justify-between bg-[#F4F7FB] dark:bg-[#061325]">
      {/* UPPER SECTION: Minimal Centered Login Form */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 pt-8 pb-6 sm:pt-10 sm:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[440px] bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-[0_14px_38px_rgba(11,31,58,0.08)] p-6 sm:p-8"
        >
          {/* Top Bar: Logo + Language Selector */}
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
              <RailLogoMark />
              <span>
                Rail<span className="text-[#EA580C]">Reserve</span>
              </span>
            </Link>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#061325] border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as LangCode)}
                aria-label="Select language"
                className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option value="en" className="bg-white dark:bg-[#0B1F3A]">English</option>
                <option value="hi" className="bg-white dark:bg-[#0B1F3A]">हिन्दी</option>
                <option value="te" className="bg-white dark:bg-[#0B1F3A]">తెలుగు</option>
                <option value="ta" className="bg-white dark:bg-[#0B1F3A]">தமிழ்</option>
              </select>
            </label>
          </div>

          {/* Separate User Login vs Admin Login Tabs */}
          <div
            role="tablist"
            aria-label="Account Login Type"
            className="mt-5 grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-[#061325] border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isAdmin}
              onClick={() => switchMode('user')}
              className={`h-9 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                !isAdmin
                  ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              User Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isAdmin}
              onClick={() => switchMode('admin')}
              className={`h-9 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isAdmin
                  ? 'bg-[#EA580C] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Login
            </button>
          </div>

          <h1 className="mt-5 font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
            {isAdmin ? t.adminTitle : t.userTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'Protected operations portal for authorized administrators only.'
              : 'Access your bookings, seat holds, PNR history, and smart services.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {isAdmin ? t.emailAdmin : t.emailUser}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isAdmin ? 'admin@organization.com' : 'you@example.com'}
                  className="w-full h-11 pl-9 pr-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t.password}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-9 pr-10 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!isAdmin && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[#1D4ED8]"
                  />
                  {t.remember}
                </label>

                <button
                  type="button"
                  onClick={() => setForgotOpen((v) => !v)}
                  className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t.forgot}
                </button>
              </div>
            )}

            <AnimatePresence>
              {forgotOpen && !isAdmin && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-slate-700 dark:text-slate-200 flex items-start justify-between gap-2">
                    <span>
                      Password resets by email are not enabled in this demo environment. Create a new passenger account or sign in with your registered email and password.
                    </span>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(false)}
                      aria-label="Close notice"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <div
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`w-full h-11 text-sm font-semibold text-white rounded-lg inline-flex items-center justify-center gap-2 transition-all hover:shadow-md cursor-pointer disabled:bg-slate-400 dark:disabled:bg-slate-700 ${
                isAdmin ? 'bg-[#EA580C] hover:bg-[#C2410C]' : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
              }`}
            >
              {submitting ? 'Signing in...' : isAdmin ? t.adminBtn : t.loginBtn}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {isAdmin && canClaimFirstAdmin && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              No administrator account exists yet.{' '}
              <Link to="/admin" className="font-semibold underline">
                Open first-time Admin Setup →
              </Link>
            </div>
          )}

          {!isAdmin && (
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-600 dark:text-slate-300">
              {t.noAccount}{' '}
              <Link to="/register" className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline">
                {t.registerLink}
              </Link>
            </div>
          )}
        </motion.div>
      </div>

      {/* LOWER SECTION: Emerging Moving Indian Passenger Train Visual */}
      <LoginTrainVisual />
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await register(fullName.trim(), email.trim(), password, phone.trim());
      notify({ title: 'Account created', description: 'Welcome to RailReserve.', tone: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Could not create your account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] justify-between bg-[#F4F7FB] dark:bg-[#061325]">
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 pt-8 pb-6 sm:pt-10 sm:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[460px] bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-[0_14px_38px_rgba(11,31,58,0.08)] p-6 sm:p-8"
        >
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
              <RailLogoMark />
              <span>
                Rail<span className="text-[#EA580C]">Reserve</span>
              </span>
            </Link>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Passenger Account
            </span>
          </div>

          <h1 className="mt-5 font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
            Create Account
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline">
              Sign in instead
            </Link>
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Priya Nair"
                  className="w-full h-11 pl-9 pr-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@example.com"
                  className="w-full h-11 pl-9 pr-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mobile Number (optional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full h-11 pl-9 pr-3.5 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-11 pl-9 pr-10 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-[#061325] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-400 dark:disabled:bg-slate-700 rounded-lg inline-flex items-center justify-center gap-2 transition-all hover:shadow-md cursor-pointer"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </div>

      {/* LOWER SECTION: Emerging Moving Indian Passenger Train Visual */}
      <LoginTrainVisual />
    </div>
  );
};
