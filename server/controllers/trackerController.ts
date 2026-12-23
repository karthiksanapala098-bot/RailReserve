import type { Request, Response } from 'express';
import { store } from '../services/store.ts';
import { getTrackingProvider } from '../services/trackingProvider.ts';

function parseProgressParam(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (Number.isNaN(n)) return undefined;
  return Math.max(0, Math.min(100, n));
}

export async function listTrackableTrains(_req: Request, res: Response): Promise<void> {
  const trains = await store.listTrains(false);
  const summary = trains.map((t) => ({
    trainId: t.id,
    trainNumber: t.trainNumber,
    trainName: t.name,
    type: t.type,
    sourceCode: t.stops[0]?.stationCode,
    sourceCity: t.stops[0]?.city,
    destinationCode: t.stops[t.stops.length - 1]?.stationCode,
    destinationCity: t.stops[t.stops.length - 1]?.city,
    departureTime: t.stops[0]?.departureTime,
    arrivalTime: t.stops[t.stops.length - 1]?.arrivalTime,
    stopsCount: t.stops.length,
  }));
  res.json({ trains: summary, isSimulated: true, label: 'DEMO LIVE TRACKING' });
}

export async function trackTrainById(req: Request, res: Response): Promise<void> {
  const train = await store.findTrainById(req.params.trainId);
  if (!train || !train.active) {
    res.status(404).json({ error: 'Train service not found or currently inactive.' });
    return;
  }
  const journeyDate = String(req.query.date || new Date().toISOString().slice(0, 10));
  const progressOverride = parseProgressParam(req.query.progress);
  const provider = getTrackingProvider();
  const snapshot = await provider.getTrackingSnapshot({
    train,
    journeyDate,
    progressOverride,
  });
  res.json({ tracking: snapshot });
}

export async function trackByPnr(req: Request, res: Response): Promise<void> {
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
  const train = await store.findTrainById(booking.trainId);
  if (!train) {
    res.status(404).json({ error: 'Associated train schedule could not be located.' });
    return;
  }
  const progressOverride = parseProgressParam(req.query.progress);
  const provider = getTrackingProvider();
  const snapshot = await provider.getTrackingSnapshot({
    train,
    journeyDate: booking.journeyDate,
    progressOverride,
    pnr: booking.pnr,
    bookingStatus: booking.status,
  });
  res.json({ tracking: snapshot });
}
