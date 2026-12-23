import crypto from 'node:crypto';
import type {
  BerthType,
  CoachClassConfig,
  SafeUser,
  SeatLayoutItem,
  UserDoc,
} from '../types.ts';

export function sanitizeUser(user: UserDoc): SafeUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    active: user.active,
    preferredStationCode: user.preferredStationCode || '',
    idDocumentType: user.idDocumentType || '',
    createdAt: user.createdAt,
  };
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function generateUniquePnr(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let body = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    body += chars[bytes[i] % chars.length];
  }
  return `RR${body}`;
}

export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function calculateDurationMinutes(
  depTime: string,
  depDayOffset: number,
  arrTime: string,
  arrDayOffset: number
): number {
  const dep = depDayOffset * 1440 + parseTimeToMinutes(depTime);
  const arr = arrDayOffset * 1440 + parseTimeToMinutes(arrTime);
  const diff = arr - dep;
  return diff > 0 ? diff : diff + 1440;
}

export function calculateClassFare(coach: CoachClassConfig, distanceKm: number): number {
  const raw = Math.round(distanceKm * coach.baseFarePerKm);
  const floored = Math.max(coach.minimumFare, raw);
  // Round neatly to nearest 10
  return Math.round(floored / 10) * 10;
}

export function normalizeQuota(raw?: string): import('../types.ts').BookingQuota {
  const upper = String(raw || 'GENERAL').trim().toUpperCase();
  if (upper === 'TATKAL' || upper === 'PREMIUM_TATKAL' || upper === 'LADIES' || upper === 'SENIOR_CITIZEN') {
    return upper;
  }
  return 'GENERAL';
}

export function calculateDetailedFareBreakdown(
  coach: CoachClassConfig,
  trainType: string,
  distanceKm: number,
  quota: import('../types.ts').BookingQuota = 'GENERAL'
): import('../types.ts').FareBreakdown {
  const baseFare = calculateClassFare(coach, distanceKm);
  const reservationCharge = coach.classCode === '1A' ? 60 : coach.classCode === '2A' ? 50 : coach.classCode === '3A' || coach.classCode === '3E' || coach.classCode === 'EC' || coach.classCode === 'CC' ? 40 : 20;
  const isFastTrain = trainType === 'High-Speed Express' || trainType === 'Superfast';
  const superfastCharge = isFastTrain
    ? coach.classCode === '1A' || coach.classCode === 'EC'
      ? 75
      : coach.classCode === 'SL'
        ? 30
        : 45
    : 0;
  const cateringCharge =
    trainType === 'High-Speed Express' && ['EC', 'CC', '1A', '2A'].includes(coach.classCode)
      ? Math.round(distanceKm > 500 ? 185 : 120)
      : 0;

  let quotaSurcharge = 0;
  if (quota === 'TATKAL') {
    quotaSurcharge = Math.min(coach.classCode === 'SL' ? 200 : 400, Math.round(baseFare * 0.25));
  } else if (quota === 'PREMIUM_TATKAL') {
    quotaSurcharge = Math.min(coach.classCode === 'SL' ? 350 : 750, Math.round(baseFare * 0.48));
  }

  const otherFee = 15; // Portal convenience demo fee
  const taxable = baseFare + reservationCharge + superfastCharge + quotaSurcharge;
  const gstAmount = coach.classCode === 'SL' ? 0 : Math.round(taxable * 0.05);
  const totalPerAdult = baseFare + reservationCharge + superfastCharge + cateringCharge + quotaSurcharge + otherFee + gstAmount;
  const childFarePerPassenger = Math.round(baseFare * 0.5) + reservationCharge + superfastCharge + cateringCharge + otherFee + Math.round((Math.round(baseFare * 0.5) + reservationCharge) * (coach.classCode === 'SL' ? 0 : 0.05));

  return {
    baseFare,
    reservationCharge,
    superfastCharge,
    cateringCharge,
    quotaSurcharge,
    otherFee,
    gstAmount,
    totalPerAdult,
    childFarePerPassenger,
    quota,
    isDemoFare: true,
  };
}

export function computeAvailabilitySnapshot(
  trainId: string,
  dateStr: string,
  classCode: string,
  totalSeats: number,
  openSeatsFromDb: number,
  quota: import('../types.ts').BookingQuota = 'GENERAL'
): import('../types.ts').AvailabilitySnapshot {
  const nowIso = new Date().toISOString();
  // Deterministic pressure factor so demo status feels realistic & stable per train/date/class/quota
  const seedStr = `${trainId}:${dateStr}:${classCode}:${quota}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }

  let effectiveOpen = openSeatsFromDb;
  if (quota === 'TATKAL' || quota === 'PREMIUM_TATKAL') {
    effectiveOpen = Math.min(openSeatsFromDb, Math.max(0, Math.floor(totalSeats * 0.16) - (hash % 6)));
  } else if (quota === 'LADIES' || quota === 'SENIOR_CITIZEN') {
    effectiveOpen = Math.min(openSeatsFromDb, Math.max(0, 6 - (hash % 4)));
  } else {
    // Only apply slight WL/RAC simulation on high-demand dates when bucket hits specific demand hash
    const pressure = hash % 100;
    if (pressure >= 88 && effectiveOpen > 0) {
      effectiveOpen = 0;
    } else if (pressure >= 76 && effectiveOpen > 10) {
      const racPos = (hash % 14) + 1;
      return {
        status: 'RAC',
        codeLabel: `RAC ${String(racPos).padStart(2, '0')}`,
        availableCount: 0,
        racPosition: racPos,
        quota,
        lastUpdated: nowIso,
      };
    }
  }

  if (effectiveOpen > 0) {
    return {
      status: 'AVAILABLE',
      codeLabel: `AVAILABLE ${effectiveOpen}`,
      availableCount: effectiveOpen,
      quota,
      lastUpdated: nowIso,
    };
  }

  if ((hash % 17) === 0 && (quota === 'TATKAL' || quota === 'PREMIUM_TATKAL')) {
    return {
      status: 'REGRET',
      codeLabel: 'REGRET',
      availableCount: 0,
      quota,
      lastUpdated: nowIso,
    };
  }

  const wlPos = (hash % 18) + 2;
  return {
    status: 'WL',
    codeLabel: `WL ${String(wlPos).padStart(2, '0')}`,
    availableCount: 0,
    wlPosition: wlPos,
    quota,
    lastUpdated: nowIso,
  };
}

export function buildAvailabilityCalendar(
  trainId: string,
  startDateStr: string,
  classCode: string,
  totalSeats: number,
  openSeatsFromDb: number,
  quota: import('../types.ts').BookingQuota
): import('../types.ts').AvailabilityCalendarItem[] {
  const base = new Date(`${startDateStr}T00:00:00Z`);
  const items: import('../types.ts').AvailabilityCalendarItem[] = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const snap = computeAvailabilitySnapshot(trainId, iso, classCode, totalSeats, Math.max(0, openSeatsFromDb - (i === 0 ? 0 : (i % 3) * 2)), quota);
    items.push({ date: iso, status: snap.status, codeLabel: snap.codeLabel });
  }
  return items;
}

export function calculateBookingTotals(seatCount: number, farePerSeat: number) {
  const baseFareTotal = seatCount * farePerSeat;
  const reservationFee = seatCount * 25;
  const gstAmount = Math.round((baseFareTotal + reservationFee) * 0.05);
  const totalFare = baseFareTotal + reservationFee + gstAmount;
  return { baseFareTotal, reservationFee, gstAmount, totalFare };
}

export function buildAllCoachSeatIds(coach: CoachClassConfig): string[] {
  const ids: string[] = [];
  for (let c = 0; c < coach.coachPrefixes.length; c++) {
    const coachName = coach.coachPrefixes[c];
    for (let s = 1; s <= coach.seatsPerCoach; s++) {
      ids.push(`${coachName}-${s}`);
    }
  }
  return ids;
}

export function getBerthType(layoutType: 'sleeper' | 'chair', seatNumber: number): BerthType {
  if (layoutType === 'sleeper') {
    const mod = ((seatNumber - 1) % 8) + 1;
    switch (mod) {
      case 1:
      case 4:
        return 'LOWER';
      case 2:
      case 5:
        return 'MIDDLE';
      case 3:
      case 6:
        return 'UPPER';
      case 7:
        return 'SIDE_LOWER';
      default:
        return 'SIDE_UPPER';
    }
  }
  const mod = ((seatNumber - 1) % 4) + 1;
  if (mod === 1 || mod === 4) return 'WINDOW';
  return 'AISLE';
}

export function buildCoachSeatLayout(
  coach: CoachClassConfig,
  coachName: string,
  bookedSet: Set<string>,
  heldSet: Set<string>,
  heldByMeSet: Set<string>
): SeatLayoutItem[] {
  const items: SeatLayoutItem[] = [];
  for (let s = 1; s <= coach.seatsPerCoach; s++) {
    const seatId = `${coachName}-${s}`;
    const berthType = getBerthType(coach.layoutType, s);
    let status: SeatLayoutItem['status'] = 'AVAILABLE';
    if (bookedSet.has(seatId)) {
      status = 'BOOKED';
    } else if (heldByMeSet.has(seatId)) {
      status = 'HELD_BY_ME';
    } else if (heldSet.has(seatId)) {
      status = 'HELD';
    }

    if (coach.layoutType === 'sleeper') {
      const bay = Math.floor((s - 1) / 8) + 1;
      const pos = (s - 1) % 8;
      const row = bay * 2 - (pos < 3 || pos === 6 ? 1 : 0);
      const col = pos < 6 ? (pos % 3) + 1 : 4;
      items.push({ seatId, coachName, seatNumber: s, berthType, row, col, bay, status });
    } else {
      const row = Math.floor((s - 1) / 4) + 1;
      const col = ((s - 1) % 4) + 1;
      items.push({ seatId, coachName, seatNumber: s, berthType, row, col, bay: row, status });
    }
  }
  return items;
}

export function isValidFutureOrTodayDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return parsed.getTime() >= todayUtc.getTime() - 86400000; // Allow local TZ boundary
}

export function getJourneyStatus(journeyDate: string, status: string): 'Scheduled' | 'Boarding Soon' | 'Completed' | 'Cancelled' {
  if (status === 'CANCELLED') return 'Cancelled';
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  if (journeyDate < todayStr) return 'Completed';
  if (journeyDate === todayStr) return 'Boarding Soon';
  return 'Scheduled';
}

export function calculateRefundAmount(totalFare: number, journeyDate: string): number {
  const now = new Date();
  const journey = new Date(`${journeyDate}T00:00:00Z`);
  const diffHours = (journey.getTime() - now.getTime()) / 3600000;
  if (diffHours >= 48) {
    return Math.round(totalFare * 0.9); // 90% refund
  }
  if (diffHours >= 12) {
    return Math.round(totalFare * 0.75); // 75% refund
  }
  return Math.round(totalFare * 0.5); // 50% refund same-day
}

export function safeCsvRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
