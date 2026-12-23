import type { Request, Response } from 'express';
import { z } from 'zod';
import { store } from '../services/store.ts';
import {
  buildAllCoachSeatIds,
  calculateDetailedFareBreakdown,
  calculateDurationMinutes,
  calculateRefundAmount,
  generateId,
  generateUniquePnr,
  getBerthType,
  getJourneyStatus,
  isValidFutureOrTodayDate,
  normalizeQuota,
} from '../services/helpers.ts';
import type { CoachClassCode, PassengerItem } from '../types.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';

const holdSchema = z.object({
  trainId: z.string().min(1),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classCode: z.enum(['1A', '2A', '3A', '3E', 'EC', 'CC', 'SL']),
  seatIds: z.array(z.string().min(2).max(10)).min(1).max(6),
});

const createBookingSchema = z.object({
  trainId: z.string().min(1),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceCode: z.string().min(2).max(8),
  destinationCode: z.string().min(2).max(8),
  classCode: z.enum(['1A', '2A', '3A', '3E', 'EC', 'CC', 'SL']),
  quota: z.enum(['GENERAL', 'TATKAL', 'PREMIUM_TATKAL', 'LADIES', 'SENIOR_CITIZEN']).optional(),
  paymentMethod: z.enum(['UPI', 'Card', 'NetBanking']).optional(),
  idempotencyKey: z.string().min(6).max(80).optional(),
  passengers: z
    .array(
      z.object({
        fullName: z.string().trim().min(2, 'Each passenger name must be at least 2 characters.').max(80),
        age: z.number().int().min(1, 'Age must be between 1 and 120.').max(120),
        gender: z.enum(['Male', 'Female', 'Other']),
        seatId: z.string().min(2).max(10),
        berthPreference: z.string().max(30).optional(),
        category: z.enum(['Adult', 'Child', 'Senior']).optional(),
        idDocumentType: z.string().max(30).optional(),
        idLast4: z.string().regex(/^[A-Za-z0-9]{0,4}$/).optional(),
      })
    )
    .min(1, 'Add at least one passenger.')
    .max(6, 'Maximum 6 passengers per booking.'),
});

const cancelSchema = z.object({
  reason: z.string().trim().min(3).max(200).optional().default('Customer requested cancellation'),
});

export async function holdSeats(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to hold seats.' });
    return;
  }
  const parsed = holdSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid seat hold request.' });
    return;
  }
  const { trainId, journeyDate, classCode, seatIds } = parsed.data;
  if (!isValidFutureOrTodayDate(journeyDate)) {
    res.status(400).json({ error: 'Invalid journey date.' });
    return;
  }
  const uniqueSeats = [...new Set(seatIds)];
  if (uniqueSeats.length !== seatIds.length) {
    res.status(400).json({ error: 'Duplicate seats in selection.' });
    return;
  }

  const train = await store.findTrainById(trainId);
  if (!train || !train.active) {
    res.status(404).json({ error: 'Train not found or inactive.' });
    return;
  }
  const coach = train.coaches.find((c) => c.classCode === classCode);
  if (!coach) {
    res.status(404).json({ error: 'Coach class not found on this train.' });
    return;
  }
  const validSeatIds = new Set(buildAllCoachSeatIds(coach));
  for (const sid of uniqueSeats) {
    if (!validSeatIds.has(sid)) {
      res.status(400).json({ error: `Invalid seat identifier: ${sid}` });
      return;
    }
  }

  try {
    const hold = await store.holdSeatsAtomically({
      userId: req.user.id,
      trainId,
      journeyDate,
      classCode: classCode as CoachClassCode,
      seatIds: uniqueSeats,
      totalSeats: coach.coachesCount * coach.seatsPerCoach,
      ttlMinutes: 6,
    });
    res.json({ hold });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.startsWith('SEAT_UNAVAILABLE:') || msg.startsWith('SEAT_HELD:')) {
      const seat = msg.split(':')[1];
      res.status(409).json({ error: `Seat ${seat} was just reserved by another traveler. Please choose another seat.` });
      return;
    }
    res.status(500).json({ error: 'Unable to lock selected seats right now.' });
  }
}

export async function releaseHold(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const { trainId, journeyDate, classCode } = req.body || {};
  if (!trainId || !journeyDate || !classCode) {
    res.status(400).json({ error: 'Missing seat hold release parameters.' });
    return;
  }
  await store.releaseUserHold(req.user.id, String(trainId), String(journeyDate), String(classCode) as CoachClassCode);
  res.json({ ok: true });
}

export async function createBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to confirm your booking.' });
    return;
  }
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details.' });
    return;
  }
  const data = parsed.data;
  if (!isValidFutureOrTodayDate(data.journeyDate)) {
    res.status(400).json({ error: 'Please select today or a future journey date.' });
    return;
  }

  const requestedSeats = data.passengers.map((p) => p.seatId);
  if (new Set(requestedSeats).size !== requestedSeats.length) {
    res.status(400).json({ error: 'Each passenger must be assigned a unique seat.' });
    return;
  }

  const train = await store.findTrainById(data.trainId);
  if (!train || !train.active) {
    res.status(404).json({ error: 'Selected train is unavailable.' });
    return;
  }
  const srcStop = train.stops.find((s) => s.stationCode === data.sourceCode.toUpperCase());
  const dstStop = train.stops.find((s) => s.stationCode === data.destinationCode.toUpperCase());
  if (!srcStop || !dstStop || train.stops.indexOf(srcStop) >= train.stops.indexOf(dstStop)) {
    res.status(400).json({ error: 'Invalid source and destination stops for this train.' });
    return;
  }

  const coach = train.coaches.find((c) => c.classCode === data.classCode);
  if (!coach) {
    res.status(404).json({ error: 'Selected coach class is unavailable.' });
    return;
  }

  const validSeatIds = new Set(buildAllCoachSeatIds(coach));
  for (const sid of requestedSeats) {
    if (!validSeatIds.has(sid)) {
      res.status(400).json({ error: `Seat ${sid} does not exist in ${coach.label}.` });
      return;
    }
  }

  // Server-authoritative fare calculation (never trust client prices!)
  const quota = normalizeQuota(data.quota);
  const distanceKm = Math.max(50, dstStop.distanceKm - srcStop.distanceKm);
  const durationMinutes = calculateDurationMinutes(
    srcStop.departureTime,
    srcStop.dayOffset,
    dstStop.arrivalTime,
    dstStop.dayOffset
  );
  const breakdown = calculateDetailedFareBreakdown(coach, train.type, distanceKm, quota);

  let baseFareTotal = 0;
  let reservationFee = 0;
  let superfastCharge = 0;
  let cateringCharge = 0;
  let quotaSurcharge = 0;
  let otherFee = 0;
  let gstAmount = 0;

  const passengers: PassengerItem[] = data.passengers.map((p) => {
    const [coachName, numStr] = p.seatId.split('-');
    const seatNum = Number(numStr);
    const isChild = p.category === 'Child' && p.age >= 5 && p.age <= 11;
    const pBase = isChild ? Math.round(breakdown.baseFare * 0.5) : breakdown.baseFare;
    const pQuota = isChild ? 0 : breakdown.quotaSurcharge;
    const pGst = coach.classCode === 'SL' ? 0 : Math.round((pBase + breakdown.reservationCharge + breakdown.superfastCharge + pQuota) * 0.05);
    baseFareTotal += pBase;
    reservationFee += breakdown.reservationCharge;
    superfastCharge += breakdown.superfastCharge;
    cateringCharge += breakdown.cateringCharge;
    quotaSurcharge += pQuota;
    otherFee += breakdown.otherFee;
    gstAmount += pGst;

    return {
      fullName: p.fullName,
      age: p.age,
      gender: p.gender,
      seatId: p.seatId,
      coachName,
      berthType: getBerthType(coach.layoutType, seatNum),
      berthPreference: p.berthPreference || 'No Preference',
      category: isChild ? 'Child' : p.age >= 60 ? 'Senior' : 'Adult',
      idDocumentType: p.idDocumentType || '',
      idLast4: p.idLast4 || '',
      fare: pBase + breakdown.reservationCharge + breakdown.superfastCharge + breakdown.cateringCharge + pQuota + breakdown.otherFee + pGst,
    };
  });

  const totalFare = baseFareTotal + reservationFee + superfastCharge + cateringCharge + quotaSurcharge + otherFee + gstAmount;
  const paymentRef = `DEMO-PAY-${generateId('rr').slice(3).toUpperCase()}`;

  // Ensure unique PNR
  let pnr = generateUniquePnr();
  for (let i = 0; i < 5; i++) {
    const exists = await store.findBookingByPnr(pnr);
    if (!exists) break;
    pnr = generateUniquePnr();
  }

  try {
    const booking = await store.commitBookingAtomically({
      totalSeatsInClass: coach.coachesCount * coach.seatsPerCoach,
      booking: {
        id: generateId('bkg'),
        pnr,
        userId: req.user.id,
        customerName: req.user.fullName,
        customerEmail: req.user.email,
        trainId: train.id,
        trainNumber: train.trainNumber,
        trainName: train.name,
        journeyDate: data.journeyDate,
        sourceCode: srcStop.stationCode,
        sourceName: srcStop.stationName,
        destinationCode: dstStop.stationCode,
        destinationName: dstStop.stationName,
        departureTime: srcStop.departureTime,
        arrivalTime: dstStop.arrivalTime,
        durationMinutes,
        distanceKm,
        classCode: coach.classCode,
        classLabel: coach.label,
        passengers,
        seatIds: requestedSeats,
        baseFareTotal,
        reservationFee,
        superfastCharge,
        cateringCharge,
        quotaSurcharge,
        otherFee,
        gstAmount,
        totalFare,
        quota,
        currentStatus: `CNF/${requestedSeats[0] || ''}`,
        chartStatus: data.journeyDate <= new Date().toISOString().slice(0, 10) ? 'PREPARED' : 'NOT_PREPARED',
        paymentMethod: data.paymentMethod || 'UPI',
        paymentRef,
        status: 'CONFIRMED',
        journeyStatus: getJourneyStatus(data.journeyDate, 'CONFIRMED'),
        idempotencyKey: data.idempotencyKey,
      },
    });

    res.status(201).json({ booking });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === 'SEAT_CONFLICT' || msg.startsWith('SEAT_UNAVAILABLE:') || msg.startsWith('SEAT_HELD:')) {
      const seat = msg.includes(':') ? msg.split(':')[1] : 'one or more seats';
      res.status(409).json({
        error: `Seat conflict detected for ${seat}. Another passenger booked or held it first. Please select different seats.`,
      });
      return;
    }
    res.status(500).json({ error: 'Unable to complete booking. No seats were charged.' });
  }
}

export async function getMyBookings(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const bookings = await store.listBookingsByUser(req.user.id);
  const enriched = bookings.map((b) => ({
    ...b,
    journeyStatus: getJourneyStatus(b.journeyDate, b.status),
  }));
  res.json({ bookings: enriched });
}

export async function getBookingByPnr(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const booking = await store.findBookingByPnr(req.params.pnr);
  if (!booking) {
    res.status(404).json({ error: 'No booking found for that PNR.' });
    return;
  }
  if (booking.userId !== req.user.id && req.user.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to view this booking.' });
    return;
  }
  res.json({
    booking: { ...booking, journeyStatus: getJourneyStatus(booking.journeyDate, booking.status) },
  });
}

export async function lookupPublicPnr(req: Request, res: Response): Promise<void> {
  const pnr = String(req.params.pnr || '').trim().toUpperCase();
  if (!/^RR[A-Z0-9]{6,10}$/.test(pnr)) {
    res.status(400).json({ error: 'Enter a valid RailReserve PNR (e.g. RR8K4P2M9X).' });
    return;
  }
  const booking = await store.findBookingByPnr(pnr);
  if (!booking) {
    res.status(404).json({ error: 'No reservation matched that PNR number.' });
    return;
  }
  // Return non-PII journey status summary only
  const todayStr = new Date().toISOString().slice(0, 10);
  const chartPrepared = booking.journeyDate <= todayStr || booking.chartStatus === 'PREPARED';
  res.json({
    status: {
      pnr: booking.pnr,
      trainNumber: booking.trainNumber,
      trainName: booking.trainName,
      journeyDate: booking.journeyDate,
      sourceCode: booking.sourceCode,
      sourceName: booking.sourceName,
      destinationCode: booking.destinationCode,
      destinationName: booking.destinationName,
      departureTime: booking.departureTime,
      arrivalTime: booking.arrivalTime,
      classCode: booking.classCode,
      classLabel: booking.classLabel,
      quota: booking.quota || 'GENERAL',
      seatCount: booking.seatIds.length,
      bookingStatus: booking.status,
      currentStatus: booking.currentStatus || (booking.status === 'CONFIRMED' ? 'CONFIRMED' : booking.status),
      chartStatus: chartPrepared ? 'CHART PREPARED' : 'CHART NOT PREPARED',
      coachSummary: booking.passengers.map((p, idx) => ({
        label: `Passenger ${idx + 1}`,
        status: booking.status === 'CANCELLED' ? 'CAN' : 'CNF',
        coach: chartPrepared ? p.coachName : 'Allotted',
        berthType: chartPrepared ? p.berthType : 'TBD',
      })),
      cancellationEligible: booking.status === 'CONFIRMED' && booking.journeyDate >= todayStr,
      cancelledAt: booking.cancelledAt || null,
      journeyStatus: getJourneyStatus(booking.journeyDate, booking.status),
    },
  });
}

export async function cancelBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const parsed = cancelSchema.safeParse(req.body || {});
  const reason = parsed.success ? parsed.data.reason : 'Customer requested cancellation';

  const existing = await store.findBookingById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (existing.userId !== req.user.id && req.user.role !== 'admin') {
    res.status(403).json({ error: 'You cannot cancel another passenger’s reservation.' });
    return;
  }
  if (existing.status !== 'CONFIRMED') {
    res.status(400).json({ error: 'Only confirmed bookings can be cancelled.' });
    return;
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (existing.journeyDate < todayStr && req.user.role !== 'admin') {
    res.status(400).json({ error: 'Completed past journeys are no longer eligible for cancellation.' });
    return;
  }

  const refundAmount = calculateRefundAmount(existing.totalFare, existing.journeyDate);
  const updated = await store.cancelBookingAtomically({
    bookingId: existing.id,
    reason,
    refundAmount,
  });
  if (!updated) {
    res.status(409).json({ error: 'This booking was already cancelled.' });
    return;
  }

  if (req.user.role === 'admin') {
    await store.addAdminLog({
      adminId: req.user.id,
      adminEmail: req.user.email,
      action: 'CANCEL_BOOKING',
      entityType: 'Booking',
      entityId: updated.pnr,
      summary: `Cancelled booking ${updated.pnr} with ₹${refundAmount} refund.`,
    });
  }

  res.json({ booking: updated });
}

export async function getCustomerDashboardStats(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const bookings = await store.listBookingsByUser(req.user.id);
  const todayStr = new Date().toISOString().slice(0, 10);

  let upcoming = 0;
  let completed = 0;
  let cancelled = 0;
  let totalSpent = 0;
  let totalRefunded = 0;
  let totalDistanceKm = 0;

  for (const b of bookings) {
    if (b.status === 'CANCELLED') {
      cancelled++;
      totalRefunded += b.refundAmount || 0;
    } else if (b.journeyDate < todayStr) {
      completed++;
      totalSpent += b.totalFare;
      totalDistanceKm += b.distanceKm;
    } else {
      upcoming++;
      totalSpent += b.totalFare;
      totalDistanceKm += b.distanceKm;
    }
  }

  res.json({
    stats: {
      totalBookings: bookings.length,
      upcoming,
      completed,
      cancelled,
      totalSpent,
      totalRefunded,
      totalDistanceKm,
    },
    recentBookings: bookings.slice(0, 5).map((b) => ({
      ...b,
      journeyStatus: getJourneyStatus(b.journeyDate, b.status),
    })),
  });
}
