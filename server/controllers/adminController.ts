import type { Response } from 'express';
import { z } from 'zod';
import { store } from '../services/store.ts';
import { generateId, sanitizeUser } from '../services/helpers.ts';
import { getStorageMode } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';

const trainStopSchema = z.object({
  stationCode: z.string().trim().min(2).max(8),
  stationName: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(60),
  arrivalTime: z.string().regex(/^\d{2}:\d{2}$/),
  departureTime: z.string().regex(/^\d{2}:\d{2}$/),
  dayOffset: z.number().int().min(0).max(5),
  distanceKm: z.number().min(0).max(5000),
  platform: z.number().int().min(1).max(30),
});

const coachConfigSchema = z.object({
  classCode: z.enum(['1A', '2A', '3A', 'EC', 'CC', 'SL']),
  label: z.string().trim().min(2).max(50),
  coachPrefixes: z.array(z.string().trim().min(1).max(6)).min(1).max(8),
  coachesCount: z.number().int().min(1).max(8),
  seatsPerCoach: z.number().int().min(8).max(72),
  baseFarePerKm: z.number().positive().max(20),
  minimumFare: z.number().positive().max(10000),
  layoutType: z.enum(['sleeper', 'chair']),
  amenities: z.array(z.string().trim().max(40)).max(8),
});

const createTrainSchema = z.object({
  trainNumber: z.string().trim().min(3).max(10),
  name: z.string().trim().min(3).max(80),
  type: z.enum(['High-Speed Express', 'Superfast', 'Overnight Mail', 'Intercity']),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  imageKey: z.enum(['coastal', 'terminal', 'executive', 'sleeper', 'hero']).optional().default('coastal'),
  stops: z.array(trainStopSchema).min(2),
  coaches: z.array(coachConfigSchema).min(1),
});

const updateTrainSchema = createTrainSchema.partial().extend({
  active: z.boolean().optional(),
});

export async function getOverviewAnalytics(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [users, trains, bookings, inventory] = await Promise.all([
    store.listUsers(),
    store.listTrains(true),
    store.listAllBookings(),
    store.listAllInventory(),
  ]);

  const customers = users.filter((u) => u.role === 'customer');
  const activeTrains = trains.filter((t) => t.active);
  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');

  const grossRevenue = confirmedBookings.reduce((sum, b) => sum + b.totalFare, 0);
  const refundedTotal = cancelledBookings.reduce((sum, b) => sum + (b.refundAmount || 0), 0);
  const cancellationChargesRetained = cancelledBookings.reduce(
    (sum, b) => sum + Math.max(0, b.totalFare - (b.refundAmount || 0)),
    0
  );
  const netRevenue = grossRevenue + cancellationChargesRetained;

  // Revenue by date (last 14 dates or active dates)
  const revenueByDateMap = new Map<string, { date: string; revenue: number; bookings: number; cancelled: number }>();
  for (const b of bookings) {
    const key = b.createdAt.slice(0, 10);
    const cur = revenueByDateMap.get(key) || { date: key, revenue: 0, bookings: 0, cancelled: 0 };
    if (b.status === 'CONFIRMED') {
      cur.revenue += b.totalFare;
      cur.bookings += 1;
    } else {
      cur.cancelled += 1;
      cur.revenue += Math.max(0, b.totalFare - (b.refundAmount || 0));
    }
    revenueByDateMap.set(key, cur);
  }
  const revenueTrend = [...revenueByDateMap.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);

  // Popular routes strictly from real bookings
  const routeMap = new Map<string, { route: string; bookings: number; passengers: number; revenue: number }>();
  for (const b of confirmedBookings) {
    const key = `${b.sourceCode} → ${b.destinationCode}`;
    const cur = routeMap.get(key) || { route: key, bookings: 0, passengers: 0, revenue: 0 };
    cur.bookings += 1;
    cur.passengers += b.passengers.length;
    cur.revenue += b.totalFare;
    routeMap.set(key, cur);
  }
  const popularRoutes = [...routeMap.values()].sort((a, b) => b.bookings - a.bookings).slice(0, 8);

  // Bookings by coach class
  const classMap = new Map<string, { classCode: string; label: string; bookings: number; revenue: number }>();
  for (const b of confirmedBookings) {
    const cur = classMap.get(b.classCode) || { classCode: b.classCode, label: b.classLabel, bookings: 0, revenue: 0 };
    cur.bookings += 1;
    cur.revenue += b.totalFare;
    classMap.set(b.classCode, cur);
  }
  const classBreakdown = [...classMap.values()].sort((a, b) => b.revenue - a.revenue);

  // Train occupancy strictly from JourneyInventory + train capacity
  const occupancy = activeTrains.slice(0, 10).map((t) => {
    const totalCapacity = t.coaches.reduce((sum, c) => sum + c.coachesCount * c.seatsPerCoach, 0);
    const invRows = inventory.filter((i) => i.trainId === t.id);
    const bookedSeats = invRows.reduce((sum, i) => sum + i.bookedSeats.length, 0);
    const pct = totalCapacity > 0 ? Math.min(100, Math.round((bookedSeats / totalCapacity) * 100)) : 0;
    return {
      trainId: t.id,
      trainNumber: t.trainNumber,
      name: t.name,
      bookedSeats,
      totalCapacity,
      occupancyPercent: pct,
    };
  });

  res.json({
    storageMode: getStorageMode(),
    kpis: {
      totalUsers: customers.length,
      totalTrains: trains.length,
      activeTrains: activeTrains.length,
      totalBookings: bookings.length,
      confirmedBookings: confirmedBookings.length,
      cancelledBookings: cancelledBookings.length,
      grossRevenue,
      netRevenue,
      refundedTotal,
      passengersBooked: confirmedBookings.reduce((sum, b) => sum + b.passengers.length, 0),
    },
    charts: {
      revenueTrend,
      popularRoutes,
      classBreakdown,
      occupancy,
    },
  });
}

export async function listAllTrainsAdmin(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const trains = await store.listTrains(true);
  res.json({ trains });
}

export async function createTrainAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createTrainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid train configuration.' });
    return;
  }
  try {
    const train = await store.createTrain({
      id: `trn-${parsed.data.trainNumber}-${generateId('x').slice(-4)}`,
      ...parsed.data,
      active: true,
    });
    if (req.user) {
      await store.addAdminLog({
        adminId: req.user.id,
        adminEmail: req.user.email,
        action: 'CREATE_TRAIN',
        entityType: 'Train',
        entityId: train.trainNumber,
        summary: `Added train ${train.trainNumber} (${train.name}) with ${train.stops.length} stops.`,
      });
    }
    res.status(201).json({ train });
  } catch (err) {
    if ((err as Error).message === 'TRAIN_NUMBER_EXISTS') {
      res.status(409).json({ error: 'A train with this number already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create train.' });
  }
}

export async function updateTrainAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = updateTrainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid train update fields.' });
    return;
  }
  const updated = await store.updateTrain(req.params.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Train not found.' });
    return;
  }
  if (req.user) {
    await store.addAdminLog({
      adminId: req.user.id,
      adminEmail: req.user.email,
      action: 'UPDATE_TRAIN',
      entityType: 'Train',
      entityId: updated.trainNumber,
      summary: `Updated schedule/configuration for train ${updated.trainNumber} (${updated.name}).`,
    });
  }
  res.json({ train: updated });
}

export async function toggleTrainStatusAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const existing = await store.findTrainById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Train not found.' });
    return;
  }
  const nextActive = !existing.active;
  const updated = await store.updateTrain(existing.id, { active: nextActive });
  if (req.user && updated) {
    await store.addAdminLog({
      adminId: req.user.id,
      adminEmail: req.user.email,
      action: nextActive ? 'ACTIVATE_TRAIN' : 'DEACTIVATE_TRAIN',
      entityType: 'Train',
      entityId: updated.trainNumber,
      summary: `${nextActive ? 'Activated' : 'Deactivated'} train ${updated.trainNumber} (${updated.name}).`,
    });
  }
  res.json({ train: updated });
}

export async function listCustomersAdmin(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [users, bookings] = await Promise.all([store.listUsers(), store.listAllBookings()]);
  const enriched = users.map((u) => {
    const userBookings = bookings.filter((b) => b.userId === u.id);
    const totalSpent = userBookings
      .filter((b) => b.status === 'CONFIRMED')
      .reduce((sum, b) => sum + b.totalFare, 0);
    return {
      ...sanitizeUser(u),
      bookingsCount: userBookings.length,
      totalSpent,
    };
  });
  res.json({ users: enriched });
}

export async function toggleCustomerStatusAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const target = await store.findUserById(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.user && target.id === req.user.id) {
    res.status(400).json({ error: 'You cannot deactivate your own active admin account.' });
    return;
  }
  const updated = await store.updateUser(target.id, { active: !target.active });
  if (req.user && updated) {
    await store.addAdminLog({
      adminId: req.user.id,
      adminEmail: req.user.email,
      action: updated.active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      entityType: 'User',
      entityId: updated.email,
      summary: `${updated.active ? 'Reactivated' : 'Deactivated'} account ${updated.email}.`,
    });
  }
  res.json({ user: updated ? sanitizeUser(updated) : null });
}

export async function listAllBookingsAdmin(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const bookings = await store.listAllBookings();
  res.json({ bookings });
}

export async function getAdminLogs(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const logs = await store.listAdminLogs(120);
  res.json({ logs });
}
