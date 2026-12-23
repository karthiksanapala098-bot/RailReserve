import React from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { NavigationProvider } from './context/NavigationContext';
import { NotificationProvider } from './context/NotificationContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { PageHeaderNav } from './components/PageHeaderNav';
import { Footer } from './components/Footer';
import { RailReserveAIChat } from './components/RailReserveAIChat';
import { SplashIntro } from './components/SplashIntro';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { SeatBookingPage } from './pages/SeatBookingPage';
import { PnrStatusPage } from './pages/PnrStatusPage';
import { LiveTrackerPage } from './pages/LiveTrackerPage';
import { UnreservedBookingPage } from './pages/UnreservedBookingPage';
import { CircularJourneyPage } from './pages/CircularJourneyPage';
import { FoodDeliveryPage } from './pages/FoodDeliveryPage';
import { SeatExchangePage } from './pages/SeatExchangePage';
import { DestinationAlarmPage } from './pages/DestinationAlarmPage';
import { TatkalQueuePage } from './pages/TatkalQueuePage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';

const AppShell: React.FC = () => {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-[#061325] text-[#0B1F3A] dark:text-slate-100 transition-colors duration-200">
      <SplashIntro />
      <Navbar />
      <PageHeaderNav />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/book/:trainId" element={<SeatBookingPage />} />
              <Route path="/pnr" element={<PnrStatusPage />} />
              <Route path="/tracker" element={<LiveTrackerPage />} />
              <Route path="/unreserved" element={<UnreservedBookingPage />} />
              <Route path="/circular-journey" element={<CircularJourneyPage />} />
              <Route path="/food-delivery" element={<FoodDeliveryPage />} />
              <Route path="/seat-exchange" element={<SeatExchangePage />} />
              <Route path="/alarms" element={<DestinationAlarmPage />} />
              <Route path="/tatkal" element={<TatkalQueuePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/dashboard" element={<CustomerDashboardPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      {!isAdminRoute && <RailReserveAIChat />}
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <NotificationProvider>
            <BrowserRouter>
              <NavigationProvider>
                <AppShell />
              </NavigationProvider>
            </BrowserRouter>
          </NotificationProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
