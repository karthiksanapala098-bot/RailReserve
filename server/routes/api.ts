import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  claimFirstAdmin,
  getAdminBootstrapStatus,
  login,
  logout,
  me,
  register,
  updateProfile,
} from '../controllers/authController.ts';
import {
  getCoachSeatMap,
  getTrainById,
  listFeaturedRoutes,
  listStations,
  searchTrains,
} from '../controllers/trainController.ts';
import {
  cancelBooking,
  createBooking,
  getBookingByPnr,
  getCustomerDashboardStats,
  getMyBookings,
  holdSeats,
  lookupPublicPnr,
  releaseHold,
} from '../controllers/bookingController.ts';
import {
  createTrainAdmin,
  getAdminLogs,
  getOverviewAnalytics,
  listAllBookingsAdmin,
  listAllTrainsAdmin,
  listCustomersAdmin,
  toggleCustomerStatusAdmin,
  toggleTrainStatusAdmin,
  updateTrainAdmin,
} from '../controllers/adminController.ts';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth.ts';
import { getStorageMode } from '../config/database.ts';
import { listTrackableTrains, trackByPnr, trackTrainById } from '../controllers/trackerController.ts';
import { chatWithAssistant } from '../controllers/aiController.ts';
import {
  advanceFoodOrder,
  confirmTatkalBooking,
  createCircularJourney,
  createDestinationAlarm,
  createFoodOrder,
  createSeatExchange,
  createUnreservedTicket,
  deleteDestinationAlarm,
  getTatkalStatus,
  getTatkalTokenStatus,
  joinTatkalQueue,
  listFoodVendors,
  listMyAlarms,
  listMyCircularJourneys,
  listMyFoodOrders,
  listMyTatkalTokens,
  listMyUnreservedTickets,
  listSeatExchanges,
  respondSeatExchange,
  updateDestinationAlarm,
} from '../controllers/featuresController.ts';

export const apiRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a moment and try again.' },
});

const bookingLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many reservation requests. Please slow down briefly.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many assistant messages. Please wait a moment before sending another.' },
});

// Public metadata
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, storageMode: getStorageMode(), service: 'RailReserve API' });
});

// Auth routes
apiRouter.post('/auth/register', authLimiter, register);
apiRouter.post('/auth/login', authLimiter, login);
apiRouter.post('/auth/logout', logout);
apiRouter.get('/auth/me', requireAuth, me);
apiRouter.put('/auth/profile', requireAuth, updateProfile);
apiRouter.get('/auth/admin-bootstrap', getAdminBootstrapStatus);
apiRouter.post('/auth/admin-bootstrap', authLimiter, claimFirstAdmin);

// Public railway catalog & search
apiRouter.get('/stations', listStations);
apiRouter.get('/routes/featured', listFeaturedRoutes);
apiRouter.get('/trains/search', searchTrains);
apiRouter.get('/trains/:id', getTrainById);
apiRouter.get('/trains/:id/seats', optionalAuth, getCoachSeatMap);
apiRouter.get('/pnr/:pnr', lookupPublicPnr);

// Demo Live Journey Tracker (pluggable provider layer)
apiRouter.get('/tracker/trains', listTrackableTrains);
apiRouter.get('/tracker/train/:trainId', trackTrainById);
apiRouter.get('/tracker/pnr/:pnr', trackByPnr);

// RailReserve AI Voice & Text Assistant (server-side Gemini API + real backend tools)
apiRouter.post('/ai/chat', optionalAuth, aiLimiter, chatWithAssistant);

// Protected customer booking routes
apiRouter.post('/seats/hold', requireAuth, bookingLimiter, holdSeats);
apiRouter.post('/seats/release', requireAuth, releaseHold);
apiRouter.post('/bookings', requireAuth, bookingLimiter, createBooking);
apiRouter.get('/bookings/my', requireAuth, getMyBookings);
apiRouter.get('/bookings/pnr/:pnr', requireAuth, getBookingByPnr);
apiRouter.post('/bookings/:id/cancel', requireAuth, bookingLimiter, cancelBooking);
apiRouter.get('/dashboard/customer', requireAuth, getCustomerDashboardStats);

// Protected admin operations routes
apiRouter.get('/admin/analytics', requireAuth, requireAdmin, getOverviewAnalytics);
apiRouter.get('/admin/trains', requireAuth, requireAdmin, listAllTrainsAdmin);
apiRouter.post('/admin/trains', requireAuth, requireAdmin, createTrainAdmin);
apiRouter.put('/admin/trains/:id', requireAuth, requireAdmin, updateTrainAdmin);
apiRouter.patch('/admin/trains/:id/toggle', requireAuth, requireAdmin, toggleTrainStatusAdmin);
apiRouter.get('/admin/customers', requireAuth, requireAdmin, listCustomersAdmin);
apiRouter.patch('/admin/customers/:id/toggle', requireAuth, requireAdmin, toggleCustomerStatusAdmin);
apiRouter.get('/admin/bookings', requireAuth, requireAdmin, listAllBookingsAdmin);
apiRouter.get('/admin/logs', requireAuth, requireAdmin, getAdminLogs);

// 1. Unreserved Ticket Booking
apiRouter.post('/unreserved', requireAuth, bookingLimiter, createUnreservedTicket);
apiRouter.get('/unreserved/my', requireAuth, listMyUnreservedTickets);

// 2. Circular Journey Ticket Booking
apiRouter.post('/circular', requireAuth, bookingLimiter, createCircularJourney);
apiRouter.get('/circular/my', requireAuth, listMyCircularJourneys);

// 3. Railway Food Delivery
apiRouter.get('/food/vendors', listFoodVendors);
apiRouter.post('/food/orders', requireAuth, bookingLimiter, createFoodOrder);
apiRouter.get('/food/orders/my', requireAuth, listMyFoodOrders);
apiRouter.patch('/food/orders/:id/status', requireAuth, advanceFoodOrder);

// 4. Anonymous Seat Exchange (strict privacy: coach & seat only)
apiRouter.get('/exchange', optionalAuth, listSeatExchanges);
apiRouter.post('/exchange', requireAuth, bookingLimiter, createSeatExchange);
apiRouter.post('/exchange/:id/respond', requireAuth, bookingLimiter, respondSeatExchange);

// 5. Smart Destination Alarms
apiRouter.post('/alarms', requireAuth, createDestinationAlarm);
apiRouter.get('/alarms/my', requireAuth, listMyAlarms);
apiRouter.patch('/alarms/:id', requireAuth, updateDestinationAlarm);
apiRouter.delete('/alarms/:id', requireAuth, deleteDestinationAlarm);

// 6. Smart Tatkal Virtual Queue
apiRouter.get('/tatkal/status', getTatkalStatus);
apiRouter.post('/tatkal/join', requireAuth, bookingLimiter, joinTatkalQueue);
apiRouter.get('/tatkal/token/:id', requireAuth, getTatkalTokenStatus);
apiRouter.get('/tatkal/my', requireAuth, listMyTatkalTokens);
apiRouter.post('/tatkal/token/:id/confirm', requireAuth, bookingLimiter, confirmTatkalBooking);
