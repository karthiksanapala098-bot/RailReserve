import type { Response } from 'express';
import { z } from 'zod';
import { store } from '../services/store.ts';
import { featuresStore } from '../services/featuresStore.ts';
import { getTrackingProvider } from '../services/trackingProvider.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';

// Utility deterministic distance estimator between two stations when not on same direct train
function estimateStationDistance(srcCode: string, dstCode: string): number {
  const hash = (s: string) => s.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 7), 0);
  const diff = Math.abs(hash(srcCode) - hash(dstCode));
  return Math.max(45, Math.min(1850, 120 + (diff % 980)));
}

// ========================
// 1. UNRESERVED TICKETING
// ========================
const unreservedSchema = z.object({
  source: z.string().trim().min(2).max(10),
  destination: z.string().trim().min(2).max(10),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  passengerCount: z.number().int().min(1).max(6),
  ticketType: z.enum(['Ordinary', 'Express / Superfast', 'Suburban Return', 'Monthly Pass']),
});

export async function createUnreservedTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = unreservedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid unreserved ticket request.' });
    return;
  }
  const { source, destination, journeyDate, passengerCount, ticketType } = parsed.data;
  if (source.toUpperCase() === destination.toUpperCase()) {
    res.status(400).json({ error: 'Origin and destination stations must be different.' });
    return;
  }
  const stations = await store.listStations();
  const srcStn = stations.find((s) => s.code === source.toUpperCase());
  const dstStn = stations.find((s) => s.code === destination.toUpperCase());
  if (!srcStn || !dstStn) {
    res.status(404).json({ error: 'Selected station was not found in the RailReserve network.' });
    return;
  }

  const distanceKm = estimateStationDistance(srcStn.code, dstStn.code);
  const rateMap = {
    Ordinary: 0.28,
    'Express / Superfast': 0.44,
    'Suburban Return': 0.48,
    'Monthly Pass': 3.2,
  };
  const unitFare = Math.max(
    ticketType === 'Monthly Pass' ? 380 : 25,
    Math.round((distanceKm * rateMap[ticketType]) / 5) * 5
  );
  const totalFare = unitFare * passengerCount;

  const validDate = new Date(`${journeyDate}T23:59:59`);
  if (ticketType === 'Monthly Pass') {
    validDate.setDate(validDate.getDate() + 30);
  }

  const ticket = await featuresStore.createUnreservedTicket({
    userId: req.user!.id,
    sourceCode: srcStn.code,
    sourceName: srcStn.name,
    destinationCode: dstStn.code,
    destinationName: dstStn.name,
    journeyDate,
    passengerCount,
    ticketType,
    distanceKm,
    unitFare,
    totalFare,
    validUntil: validDate.toISOString(),
  });

  res.status(201).json({ ticket });
}

export async function listMyUnreservedTickets(req: AuthenticatedRequest, res: Response): Promise<void> {
  const tickets = await featuresStore.listUnreservedByUser(req.user!.id);
  res.json({ tickets });
}

// ========================
// 2. CIRCULAR JOURNEY
// ========================
const circularSchema = z.object({
  originCode: z.string().trim().min(2).max(10),
  turnaroundCode: z.string().trim().min(2).max(10),
  intermediateCodes: z.array(z.string().trim().min(2).max(10)).max(6).default([]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classCode: z.enum(['SL', '3A', '2A', 'CC', 'EC']),
  passengerCount: z.number().int().min(1).max(6),
});

export async function createCircularJourney(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = circularSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid circular journey details.' });
    return;
  }
  const { originCode, turnaroundCode, intermediateCodes, startDate, classCode, passengerCount } = parsed.data;
  if (originCode.toUpperCase() === turnaroundCode.toUpperCase()) {
    res.status(400).json({ error: 'Origin and turnaround destination must be different.' });
    return;
  }

  const stations = await store.listStations();
  const findStn = (code: string) => stations.find((s) => s.code === code.toUpperCase());
  const origin = findStn(originCode);
  const turnaround = findStn(turnaroundCode);
  if (!origin || !turnaround) {
    res.status(404).json({ error: 'Origin or turnaround station not found.' });
    return;
  }

  const mids = [...new Set(intermediateCodes.map((c) => c.toUpperCase()))]
    .filter((c) => c !== origin.code && c !== turnaround.code)
    .map(findStn)
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  // Build forward & reverse circular sequence
  let seq = 1;
  const stops = [
    { stationCode: origin.code, stationName: origin.name, city: origin.city, direction: 'OUTBOUND' as const, sequence: seq++, allowBreak: false },
    ...mids.map((m) => ({
      stationCode: m.code,
      stationName: m.name,
      city: m.city,
      direction: 'OUTBOUND' as const,
      sequence: seq++,
      allowBreak: true,
    })),
    { stationCode: turnaround.code, stationName: turnaround.name, city: turnaround.city, direction: 'OUTBOUND' as const, sequence: seq++, allowBreak: true },
    ...[...mids].reverse().map((m) => ({
      stationCode: m.code,
      stationName: m.name,
      city: m.city,
      direction: 'RETURN' as const,
      sequence: seq++,
      allowBreak: true,
    })),
    { stationCode: origin.code, stationName: origin.name, city: origin.city, direction: 'RETURN' as const, sequence: seq++, allowBreak: false },
  ];

  const oneWayDist = estimateStationDistance(origin.code, turnaround.code);
  const distanceKm = Math.round(oneWayDist * 2 + mids.length * 45);
  const classRate = { SL: 0.56, '3A': 1.28, '2A': 1.85, CC: 1.45, EC: 2.35 }[classCode];
  // 8% circular concession vs two standalone single tickets
  const totalFare = Math.round((distanceKm * classRate * 0.92 * passengerCount) / 10) * 10;

  const validDate = new Date(`${startDate}T23:59:59`);
  validDate.setDate(validDate.getDate() + 7);

  const journey = await featuresStore.createCircularJourney({
    userId: req.user!.id,
    originCode: origin.code,
    originName: origin.name,
    turnaroundCode: turnaround.code,
    turnaroundName: turnaround.name,
    stops,
    startDate,
    validUntil: validDate.toISOString(),
    classCode,
    passengerCount,
    distanceKm,
    totalFare,
  });

  res.status(201).json({ journey });
}

export async function listMyCircularJourneys(req: AuthenticatedRequest, res: Response): Promise<void> {
  const journeys = await featuresStore.listCircularByUser(req.user!.id);
  res.json({ journeys });
}

// ========================
// 3. RAILWAY FOOD DELIVERY
// ========================
export async function listFoodVendors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const station = typeof req.query.station === 'string' ? req.query.station : undefined;
  const vendors = featuresStore.listFoodVendors(station);
  res.json({ vendors, isDemoData: true });
}

const foodOrderSchema = z.object({
  trainNumber: z.string().trim().min(2).max(16),
  trainName: z.string().trim().min(2).max(80),
  vendorId: z.string().trim().min(2),
  coach: z.string().trim().min(1).max(6),
  seatNumber: z.string().trim().min(1).max(6),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.number().int().min(1).max(8),
      })
    )
    .min(1)
    .max(10),
});

export async function createFoodOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = foodOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid food order request.' });
    return;
  }
  const vendor = featuresStore.findFoodVendor(parsed.data.vendorId);
  if (!vendor) {
    res.status(404).json({ error: 'Selected station restaurant not found.' });
    return;
  }

  const orderItems = [];
  let subtotal = 0;
  for (const reqItem of parsed.data.items) {
    const menuMatch = vendor.menu.find((m) => m.id === reqItem.itemId);
    if (!menuMatch) {
      res.status(400).json({ error: 'One or more menu items are unavailable at this station.' });
      return;
    }
    subtotal += menuMatch.price * reqItem.quantity;
    orderItems.push({
      itemId: menuMatch.id,
      name: menuMatch.name,
      price: menuMatch.price,
      quantity: reqItem.quantity,
      isVeg: menuMatch.isVeg,
    });
  }

  const deliveryFee = subtotal >= 300 ? 0 : 25;
  const gst = Math.round(subtotal * 0.05);
  const totalAmount = subtotal + deliveryFee + gst;

  const order = await featuresStore.createFoodOrder({
    userId: req.user!.id,
    trainNumber: parsed.data.trainNumber,
    trainName: parsed.data.trainName,
    stationCode: vendor.stationCode,
    stationName: vendor.stationName,
    vendorId: vendor.id,
    vendorName: vendor.restaurantName,
    coach: parsed.data.coach.toUpperCase(),
    seatNumber: parsed.data.seatNumber.toUpperCase(),
    items: orderItems,
    subtotal,
    deliveryFee,
    gst,
    totalAmount,
    etaMinutes: vendor.deliveryWindowMin,
  });

  res.status(201).json({ order });
}

export async function listMyFoodOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await featuresStore.listFoodOrdersByUser(req.user!.id);
  res.json({ orders });
}

export async function advanceFoodOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = String(req.params.id || '');
  const nextStatus = req.body?.status;
  if (!['PREPARING', 'READY_AT_PLATFORM', 'DELIVERED_TO_SEAT'].includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid order status transition.' });
    return;
  }
  const updated = await featuresStore.advanceFoodOrderStatus(id, req.user!.id, nextStatus);
  if (!updated) {
    res.status(404).json({ error: 'Food order not found.' });
    return;
  }
  res.json({ order: updated });
}

// ========================
// 4. ANONYMOUS SEAT EXCHANGE
// ========================
export async function listSeatExchanges(req: AuthenticatedRequest, res: Response): Promise<void> {
  const trainNumber = typeof req.query.trainNumber === 'string' ? req.query.trainNumber : undefined;
  const exchanges = featuresStore.listExchanges(req.user?.id, trainNumber);
  res.json({ exchanges });
}

const createExchangeSchema = z.object({
  trainNumber: z.string().trim().min(2).max(16),
  trainName: z.string().trim().min(2).max(80),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classCode: z.enum(['SL', '3A', '2A', '1A', 'CC', 'EC']),
  currentCoach: z.string().trim().min(1).max(6),
  currentSeat: z.string().trim().min(1).max(12),
  currentBerth: z.string().trim().min(2).max(30),
  preferredCoach: z.string().trim().min(1).max(12),
  preferredSeat: z.string().trim().min(1).max(20),
  preferredBerth: z.string().trim().min(2).max(30),
  note: z.string().trim().max(140).optional(),
});

export async function createSeatExchange(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createExchangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid seat exchange listing.' });
    return;
  }
  const result = await featuresStore.createExchange({
    requesterUserId: req.user!.id,
    ...parsed.data,
  });
  if ('error' in result) {
    res.status(409).json(result);
    return;
  }
  res.status(201).json({ exchange: result });
}

const respondExchangeSchema = z.object({
  action: z.enum(['REQUEST_SWAP', 'CONFIRM', 'REJECT']),
  partnerCoach: z.string().trim().max(6).optional(),
  partnerSeat: z.string().trim().max(12).optional(),
});

export async function respondSeatExchange(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = respondExchangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exchange action.' });
    return;
  }
  const result = await featuresStore.respondExchange({
    id: String(req.params.id || ''),
    userId: req.user!.id,
    ...parsed.data,
  });
  if ('error' in result) {
    res.status(400).json(result);
    return;
  }
  res.json({ exchange: result });
}

// ========================
// 5. SMART DESTINATION ALARMS
// ========================
const createAlarmSchema = z.object({
  trainId: z.string().trim().min(2),
  destinationCode: z.string().trim().min(2).max(10),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  alertBeforeMinutes: z.number().int().min(2).max(60).default(10),
  pushEnabled: z.boolean().default(true),
  soundEnabled: z.boolean().default(true),
});

export async function createDestinationAlarm(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createAlarmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid destination alarm setup.' });
    return;
  }
  const train = await store.findTrainById(parsed.data.trainId);
  if (!train) {
    res.status(404).json({ error: 'Train not found.' });
    return;
  }
  const stop = train.stops.find((s) => s.stationCode === parsed.data.destinationCode.toUpperCase());
  if (!stop) {
    res.status(400).json({ error: 'Selected destination is not a stop on this train route.' });
    return;
  }

  const provider = getTrackingProvider();
  const snap = await provider.getTrackingSnapshot({ train, journeyDate: parsed.data.journeyDate });
  const stopSnap = snap.stops.find((s) => s.stationCode === stop.stationCode);

  const alarm = await featuresStore.createAlarm({
    userId: req.user!.id,
    trainId: train.id,
    trainNumber: train.trainNumber,
    trainName: train.name,
    destinationCode: stop.stationCode,
    destinationName: stop.stationName,
    journeyDate: parsed.data.journeyDate,
    alertBeforeMinutes: parsed.data.alertBeforeMinutes,
    pushEnabled: parsed.data.pushEnabled,
    soundEnabled: parsed.data.soundEnabled,
    estimatedArrival: stopSnap?.estimatedArrival || stop.arrivalTime,
  });

  res.status(201).json({ alarm });
}

export async function listMyAlarms(req: AuthenticatedRequest, res: Response): Promise<void> {
  const alarms = await featuresStore.listAlarmsByUser(req.user!.id);
  res.json({ alarms });
}

export async function updateDestinationAlarm(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = String(req.params.id || '');
  const updated = await featuresStore.updateAlarm(id, req.user!.id, {
    active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
    pushEnabled: typeof req.body?.pushEnabled === 'boolean' ? req.body.pushEnabled : undefined,
    soundEnabled: typeof req.body?.soundEnabled === 'boolean' ? req.body.soundEnabled : undefined,
    alertBeforeMinutes: typeof req.body?.alertBeforeMinutes === 'number' ? req.body.alertBeforeMinutes : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Destination alarm not found.' });
    return;
  }
  res.json({ alarm: updated });
}

export async function deleteDestinationAlarm(req: AuthenticatedRequest, res: Response): Promise<void> {
  const ok = await featuresStore.deleteAlarm(String(req.params.id || ''), req.user!.id);
  if (!ok) {
    res.status(404).json({ error: 'Destination alarm not found.' });
    return;
  }
  res.json({ ok: true });
}

// ========================
// 6. SMART TATKAL QUEUE
// ========================
export async function getTatkalStatus(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const trains = await store.listTrains(true);
  const now = new Date();
  res.json({
    acWindow: '10:00 AM IST (1 day prior to journey)',
    nonAcWindow: '11:00 AM IST (1 day prior to journey)',
    demoMode: true,
    serverTime: now.toISOString(),
    eligibleTrains: trains.slice(0, 8).map((t) => ({
      trainId: t.id,
      trainNumber: t.trainNumber,
      trainName: t.name,
      sourceCode: t.stops[0]?.stationCode,
      destinationCode: t.stops[t.stops.length - 1]?.stationCode,
      departureTime: t.stops[0]?.departureTime,
      classes: t.coaches.map((c) => c.classCode),
      tatkalSeatsAvailable: 12 + (t.trainNumber.charCodeAt(t.trainNumber.length - 1) % 18),
    })),
  });
}

const joinTatkalSchema = z.object({
  trainId: z.string().trim().min(2),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classCode: z.enum(['SL', '3A', '2A', '1A', 'CC', 'EC']),
  passengerCount: z.number().int().min(1).max(4),
});

export async function joinTatkalQueue(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = joinTatkalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Tatkal queue request.' });
    return;
  }
  const train = await store.findTrainById(parsed.data.trainId);
  if (!train) {
    res.status(404).json({ error: 'Selected train not found.' });
    return;
  }
  const result = await featuresStore.joinTatkalQueue({
    userId: req.user!.id,
    trainId: train.id,
    trainNumber: train.trainNumber,
    trainName: train.name,
    sourceCode: train.stops[0].stationCode,
    destinationCode: train.stops[train.stops.length - 1].stationCode,
    journeyDate: parsed.data.journeyDate,
    classCode: parsed.data.classCode,
    passengerCount: parsed.data.passengerCount,
  });
  if ('error' in result) {
    res.status(409).json(result);
    return;
  }
  res.status(201).json({ entry: result });
}

export async function getTatkalTokenStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const entry = await featuresStore.getTatkalToken(String(req.params.id || ''), req.user!.id);
  if (!entry) {
    res.status(404).json({ error: 'Tatkal queue token not found.' });
    return;
  }
  const msLeft = Math.max(0, new Date(entry.readyAt).getTime() - Date.now());
  const progressPct = entry.status === 'READY' || entry.status === 'CONFIRMED' ? 100 : Math.min(96, Math.round(((14000 - msLeft) / 14000) * 100));
  const currentPosition = entry.status === 'WAITING' ? Math.max(1, Math.ceil((msLeft / 14000) * entry.initialPosition)) : 0;

  res.json({
    entry,
    currentPosition,
    estimatedWaitSeconds: Math.ceil(msLeft / 1000),
    progressPct,
  });
}

export async function listMyTatkalTokens(req: AuthenticatedRequest, res: Response): Promise<void> {
  const tokens = await featuresStore.listTatkalByUser(req.user!.id);
  res.json({ tokens });
}

export async function confirmTatkalBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = String(req.params.id || '');
  const entry = await featuresStore.getTatkalToken(id, req.user!.id);
  if (!entry) {
    res.status(404).json({ error: 'Queue token not found.' });
    return;
  }
  // Server-authoritative Tatkal fare calculation (+20% Tatkal surcharge)
  const baseClassFare = { SL: 540, '3A': 1490, '2A': 2180, '1A': 3450, CC: 980, EC: 1740 }[entry.classCode];
  const totalFare = Math.round(baseClassFare * 1.2 * entry.passengerCount);

  const result = await featuresStore.confirmTatkalToken(id, req.user!.id, totalFare);
  if ('error' in result) {
    res.status(400).json(result);
    return;
  }
  res.json({ entry: result });
}
