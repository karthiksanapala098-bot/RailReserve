import type { RouteStop, TrainDoc } from '../types.ts';
import { calculateDurationMinutes, parseTimeToMinutes } from './helpers.ts';

export interface TrackingStopState {
  stationCode: string;
  stationName: string;
  city: string;
  platform: number;
  distanceKm: number;
  scheduledArrival: string;
  scheduledDeparture: string;
  estimatedArrival: string;
  dayOffset: number;
  status: 'COMPLETED' | 'CURRENT' | 'UPCOMING';
  progressPct: number; // 0..100 position along overall route
  schematicX: number; // 0..1000 coordinate for interactive SVG route map
  schematicY: number; // 0..340 coordinate
}

export interface TrackingSnapshot {
  provider: 'demo-schedule-simulator' | 'external-live-api';
  isSimulated: boolean;
  label: string;
  pnr?: string;
  bookingStatus?: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  trainType: TrainDoc['type'];
  journeyDate: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  totalDistanceKm: number;
  coveredDistanceKm: number;
  remainingDistanceKm: number;
  totalDurationMinutes: number;
  elapsedMinutes: number;
  progressPercent: number;
  speedKmh: number;
  delayMinutes: number;
  journeyPhase: 'NOT_STARTED' | 'EN_ROUTE' | 'AT_STATION' | 'COMPLETED';
  currentStationCode: string;
  currentStationName: string;
  nextStationCode: string | null;
  nextStationName: string | null;
  etaToNextMinutes: number | null;
  trainPosition: {
    schematicX: number;
    schematicY: number;
  };
  stops: TrackingStopState[];
  timestamp: string;
}

export interface ITrackingProvider {
  readonly name: TrackingSnapshot['provider'];
  readonly isSimulated: boolean;
  getTrackingSnapshot(params: {
    train: TrainDoc;
    journeyDate: string;
    progressOverride?: number;
    pnr?: string;
    bookingStatus?: string;
  }): Promise<TrackingSnapshot>;
}

/**
 * Generates clean gently curving coordinates across a 1000x340 schematic canvas
 * so every multi-stop corridor renders with strong spatial balance.
 */
function computeSchematicCoords(stops: RouteStop[]): { x: number; y: number }[] {
  const n = stops.length;
  const startX = 90;
  const endX = 910;
  const totalDist = Math.max(1, stops[n - 1].distanceKm - stops[0].distanceKm);

  return stops.map((st, idx) => {
    const ratio = n === 1 ? 0.5 : (st.distanceKm - stops[0].distanceKm) / totalDist;
    const x = Math.round(startX + ratio * (endX - startX));
    // Gentle scenic wave curve so intermediate stations read cleanly
    const wave = Math.sin(ratio * Math.PI * 1.4 - 0.35) * 68;
    const alt = idx % 2 === 0 ? -10 : 12;
    const y = Math.round(170 + wave + (n <= 2 ? 0 : alt));
    return { x, y };
  });
}

function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  const total = (parseTimeToMinutes(hhmm) + deltaMinutes + 1440 * 5) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class DemoScheduleTrackingProvider implements ITrackingProvider {
  readonly name = 'demo-schedule-simulator' as const;
  readonly isSimulated = true;

  async getTrackingSnapshot(params: {
    train: TrainDoc;
    journeyDate: string;
    progressOverride?: number;
    pnr?: string;
    bookingStatus?: string;
  }): Promise<TrackingSnapshot> {
    const { train, journeyDate, progressOverride, pnr, bookingStatus } = params;
    const stops = train.stops;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const totalDistanceKm = Math.max(1, last.distanceKm - first.distanceKm);
    const totalDurationMinutes = Math.max(
      1,
      calculateDurationMinutes(first.departureTime, first.dayOffset, last.arrivalTime, last.dayOffset)
    );

    const coords = computeSchematicCoords(stops);
    const stopPcts = stops.map((s) => ((s.distanceKm - first.distanceKm) / totalDistanceKm) * 100);

    // Deterministic demo delay (0 or 5–12 min) from trainNumber hash so it stays consistent per train
    const numSeed = train.trainNumber.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const delayMinutes = numSeed % 3 === 0 ? 0 : (numSeed % 3) * 4 + 3;

    // Derive default progress from current clock vs schedule, or use client scrub override (0..100)
    let progressPercent: number;
    if (typeof progressOverride === 'number' && !Number.isNaN(progressOverride)) {
      progressPercent = Math.max(0, Math.min(100, progressOverride));
    } else {
      const now = new Date();
      const clockMins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
      const depMins = parseTimeToMinutes(first.departureTime);
      const elapsedSchedule = (clockMins - depMins + 1440) % 1440;
      const liveRatio = Math.min(1, elapsedSchedule / totalDurationMinutes);
      // Keep demo view interesting (never stuck at 0% on initial load)
      progressPercent = liveRatio > 0.02 && liveRatio < 0.99 ? Math.round(liveRatio * 1000) / 10 : 38.5;
    }

    const elapsedMinutes = Math.round((progressPercent / 100) * totalDurationMinutes);
    const coveredDistanceKm = Math.round((progressPercent / 100) * totalDistanceKm);
    const remainingDistanceKm = Math.max(0, totalDistanceKm - coveredDistanceKm);

    // Locate segment
    let segIdx = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      if (progressPercent >= stopPcts[i] && progressPercent <= stopPcts[i + 1]) {
        segIdx = i;
        break;
      }
      if (progressPercent > stopPcts[i + 1]) {
        segIdx = i + 1;
      }
    }
    if (segIdx >= stops.length - 1) segIdx = Math.max(0, stops.length - 2);

    const segStartPct = stopPcts[segIdx];
    const segEndPct = stopPcts[segIdx + 1] ?? 100;
    const segSpan = Math.max(0.01, segEndPct - segStartPct);
    const segT = Math.max(0, Math.min(1, (progressPercent - segStartPct) / segSpan));

    const startCoord = coords[segIdx];
    const endCoord = coords[segIdx + 1] ?? coords[segIdx];
    const trainPosition = {
      schematicX: Math.round(startCoord.x + (endCoord.x - startCoord.x) * segT),
      schematicY: Math.round(startCoord.y + (endCoord.y - startCoord.y) * segT),
    };

    const stopStates: TrackingStopState[] = stops.map((s, idx) => {
      const pct = stopPcts[idx];
      let status: TrackingStopState['status'] = 'UPCOMING';
      if (progressPercent >= pct + 1.5 || (idx === stops.length - 1 && progressPercent >= 99.5)) {
        status = 'COMPLETED';
      } else if (Math.abs(progressPercent - pct) <= 1.5) {
        status = 'CURRENT';
      }
      return {
        stationCode: s.stationCode,
        stationName: s.stationName,
        city: s.city,
        platform: s.platform,
        distanceKm: s.distanceKm - first.distanceKm,
        scheduledArrival: s.arrivalTime,
        scheduledDeparture: s.departureTime,
        estimatedArrival: addMinutesToTime(s.arrivalTime, idx === 0 ? 0 : delayMinutes),
        dayOffset: s.dayOffset - first.dayOffset,
        status,
        progressPct: Math.round(pct * 10) / 10,
        schematicX: coords[idx].x,
        schematicY: coords[idx].y,
      };
    });

    const isAtStation = stopStates.some((s) => s.status === 'CURRENT');
    const journeyPhase: TrackingSnapshot['journeyPhase'] =
      progressPercent <= 0.5
        ? 'NOT_STARTED'
        : progressPercent >= 99.5
          ? 'COMPLETED'
          : isAtStation
            ? 'AT_STATION'
            : 'EN_ROUTE';

    const currentStop = stopStates[segIdx];
    const nextStop = progressPercent >= 99.5 ? null : stopStates[segIdx + 1] || null;

    const avgSpeed = Math.round(totalDistanceKm / Math.max(1, totalDurationMinutes / 60));
    const speedKmh =
      journeyPhase === 'EN_ROUTE'
        ? Math.max(68, Math.min(130, avgSpeed + Math.round(Math.sin(progressPercent * 0.25) * 14)))
        : 0;

    const etaToNextMinutes = nextStop
      ? Math.max(
          1,
          Math.round(((nextStop.progressPct - progressPercent) / 100) * totalDurationMinutes)
        )
      : null;

    return {
      provider: this.name,
      isSimulated: this.isSimulated,
      label: 'DEMO LIVE TRACKING',
      pnr,
      bookingStatus,
      trainId: train.id,
      trainNumber: train.trainNumber,
      trainName: train.name,
      trainType: train.type,
      journeyDate,
      sourceCode: first.stationCode,
      sourceName: first.stationName,
      destinationCode: last.stationCode,
      destinationName: last.stationName,
      departureTime: first.departureTime,
      arrivalTime: last.arrivalTime,
      totalDistanceKm,
      coveredDistanceKm,
      remainingDistanceKm,
      totalDurationMinutes,
      elapsedMinutes,
      progressPercent,
      speedKmh,
      delayMinutes,
      journeyPhase,
      currentStationCode: currentStop.stationCode,
      currentStationName: currentStop.stationName,
      nextStationCode: nextStop?.stationCode || null,
      nextStationName: nextStop?.stationName || null,
      etaToNextMinutes,
      trainPosition,
      stops: stopStates,
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Factory hook for plugging in an authorized external live railway API provider later.
 * Currently returns DemoScheduleTrackingProvider since no live tracking API is connected.
 */
export function getTrackingProvider(): ITrackingProvider {
  return new DemoScheduleTrackingProvider();
}
