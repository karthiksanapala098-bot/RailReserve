import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const SPLASH_KEY = 'rr_splash_shown';

interface SplashIntroProps {
  onComplete?: () => void;
}

/**
 * 2-second opening brand introduction shown strictly on initial website entry:
 * 0.0–0.5s: Dark railway background, RailReserve logo smoothly fades in
 * 0.5–1.5s: Subtle track-light sweep & pulse ring around the logo
 * 1.5–2.0s: Smooth fade transition revealing the full dashboard
 */
export const SplashIntro: React.FC<SplashIntroProps> = ({ onComplete }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return false;
    try {
      return !window.sessionStorage.getItem(SPLASH_KEY);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!visible) {
      onComplete?.();
      return;
    }

    // Lock scroll cleanly while intro plays
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    // Start exit cleanly at 1.55s so complete reveal finishes right at 2.0s
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 1550);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [visible, onComplete]);

  return (
    <AnimatePresence
      onExitComplete={() => {
        document.body.style.overflow = '';
        onComplete?.();
      }}
    >
      {visible && (
        <motion.div
          key="rr-splash-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050E1D] overflow-hidden select-none"
          aria-label="RailReserve is loading"
          role="status"
        >
          {/* Subtle ambient radial headlight glow behind logo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: [0, 0.45, 0.65], scale: [0.7, 1.05, 1.15] }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className="pointer-events-none absolute w-[420px] h-[420px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(29,78,216,0.34) 0%, rgba(249,115,22,0.12) 38%, rgba(5,14,29,0) 70%)',
            }}
          />

          {/* Subtle horizontal railway light beam sweeping across behind mark (0.5–1.5s) */}
          <motion.div
            initial={{ x: '-110%', opacity: 0 }}
            animate={{ x: ['-110%', '110%'], opacity: [0, 0.9, 0] }}
            transition={{ delay: 0.45, duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute h-[2px] w-72 sm:w-96 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(253,186,116,0.85) 50%, rgba(255,255,255,0) 100%)',
            }}
          />

          {/* Center RailReserve Emblem & Wordmark (0–0.5s fade in) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex flex-col items-center"
          >
            {/* Elegant rotating subtle arc halo around logo mark */}
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
              <motion.svg
                viewBox="0 0 112 112"
                className="absolute inset-0 w-full h-full"
                initial={{ opacity: 0, rotate: -40 }}
                animate={{ opacity: [0, 1, 0.85], rotate: [-40, 140] }}
                transition={{ delay: 0.35, duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
                aria-hidden="true"
              >
                <circle
                  cx="56"
                  cy="56"
                  r="50"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="1.5"
                />
                <path
                  d="M 56 6 A 50 50 0 0 1 106 56"
                  fill="none"
                  stroke="#F97316"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M 56 106 A 50 50 0 0 1 6 56"
                  fill="none"
                  stroke="#60A5FA"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </motion.svg>

              {/* Crisp RailReserve SVG Logo Mark */}
              <div className="relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-[#0B1F3A] border border-blue-400/30 shadow-2xl flex items-center justify-center">
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 28 28"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M7 19L10.5 9.5C11 8.1 12.2 7.2 13.7 7.2H14.3C15.8 7.2 17 8.1 17.5 9.5L21 19"
                    stroke="#FFFFFF"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                  <path d="M9.8 14H18.2" stroke="#F97316" strokeWidth="2.3" strokeLinecap="round" />
                  <circle cx="11.2" cy="17.2" r="1.25" fill="#FFFFFF" />
                  <circle cx="16.8" cy="17.2" r="1.25" fill="#FFFFFF" />
                  <path d="M6.5 22H21.5" stroke="#FDBA74" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </div>
            </div>

            <motion.h1
              initial={{ opacity: 0, letterSpacing: '0.18em' }}
              animate={{ opacity: 1, letterSpacing: '0.02em' }}
              transition={{ delay: 0.15, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 font-display text-3xl sm:text-4xl font-bold text-white"
            >
              Rail<span className="text-[#F97316]">Reserve</span>
            </motion.h1>

            {/* Minimal rail progress bar (fills smoothly between 0.4s and 1.5s) */}
            <div className="mt-4 w-36 h-[2px] rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.35, duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                className="h-full origin-left bg-gradient-to-r from-[#3B82F6] via-[#F97316] to-[#FDBA74]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
