import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

interface NavigationGuardState {
  active: boolean;
  message: string;
}

interface NavigationContextValue {
  canGoBack: boolean;
  previousPath: string | null;
  goBack: () => void;
  navigateSafely: (to: string) => void;
  setGuard: (active: boolean, message?: string) => void;
  clearGuard: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

const DEFAULT_GUARD_MESSAGE =
  'You have unfinished booking or passenger information on this page. Leaving now may discard your entered details.';

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const navType = useNavigationType();

  const [historyStack, setHistoryStack] = useState<string[]>([location.pathname + location.search]);
  const [guard, setGuardState] = useState<NavigationGuardState>({ active: false, message: DEFAULT_GUARD_MESSAGE });
  const [pendingAction, setPendingAction] = useState<{ run: () => void } | null>(null);
  const guardRef = useRef(guard);
  guardRef.current = guard;

  // Maintain accurate internal navigation stack for Back button & browser back/forward
  useEffect(() => {
    const current = location.pathname + location.search;
    setHistoryStack((prev) => {
      if (navType === 'POP') {
        const idx = prev.lastIndexOf(current);
        if (idx >= 0) return prev.slice(0, idx + 1);
        return [current];
      }
      if (navType === 'REPLACE') {
        if (prev.length === 0) return [current];
        const copy = [...prev];
        copy[copy.length - 1] = current;
        return copy;
      }
      if (prev[prev.length - 1] === current) return prev;
      return [...prev.slice(-24), current];
    });
  }, [location.pathname, location.search, navType]);

  // Warn on browser tab refresh/close when booking flow is dirty
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!guardRef.current.active) return;
      e.preventDefault();
      e.returnValue = guardRef.current.message;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const setGuard = useCallback((active: boolean, message?: string) => {
    setGuardState({ active, message: message || DEFAULT_GUARD_MESSAGE });
  }, []);

  const clearGuard = useCallback(() => {
    setGuardState({ active: false, message: DEFAULT_GUARD_MESSAGE });
  }, []);

  const previousPath = historyStack.length > 1 ? historyStack[historyStack.length - 2] : null;
  const canGoBack = historyStack.length > 1;

  const executeOrConfirm = useCallback((run: () => void) => {
    if (guardRef.current.active) {
      setPendingAction({ run });
    } else {
      run();
    }
  }, []);

  const goBack = useCallback(() => {
    executeOrConfirm(() => {
      clearGuard();
      if (historyStack.length > 1) {
        navigate(-1);
      } else {
        navigate('/');
      }
    });
  }, [executeOrConfirm, clearGuard, historyStack.length, navigate]);

  const navigateSafely = useCallback(
    (to: string) => {
      const current = location.pathname + location.search;
      if (to === current) return;
      executeOrConfirm(() => {
        clearGuard();
        navigate(to);
      });
    },
    [location.pathname, location.search, executeOrConfirm, clearGuard, navigate]
  );

  const confirmLeave = () => {
    const action = pendingAction;
    setPendingAction(null);
    clearGuard();
    action?.run();
  };

  return (
    <NavigationContext.Provider value={{ canGoBack, previousPath, goBack, navigateSafely, setGuard, clearGuard }}>
      {children}

      {/* Unsaved Booking Confirmation Modal */}
      <AnimatePresence>
        {pendingAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-[#061325]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="leave-guard-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                  <h2 id="leave-guard-title" className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                    Leave unfinished booking?
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                  aria-label="Stay on page"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{guard.message}</p>
              <div className="mt-6 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Stay & Continue
                </button>
                <button
                  type="button"
                  onClick={confirmLeave}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer"
                >
                  Leave Page
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </NavigationContext.Provider>
  );
};

export function useNavigationGuard(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigationGuard must be used inside NavigationProvider');
  return ctx;
}
