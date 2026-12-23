export type UserRole = 'customer' | 'admin';

export type CoachClassCode = '1A' | '2A' | '3A' | '3E' | 'EC' | 'CC' | 'SL';

export type BookingQuota = 'GENERAL' | 'TATKAL' | 'PREMIUM_TATKAL' | 'LADIES' | 'SENIOR_CITIZEN';

export type AvailabilityCategory = 'AVAILABLE' | 'RAC' | 'WL' | 'REGRET';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export type BerthType = 'LOWER' | 'MIDDLE' | 'UPPER' | 'SIDE_LOWER' | 'SIDE_UPPER' | 'WINDOW' | 'AISLE' | 'MIDDLE_SEAT';

export interface FareBreakdown {
  baseFare: number;
  reservationCharge: number;
  superfastCharge: number;
  cateringCharge: number;
  quotaSurcharge: number;
  otherFee: number;
  gstAmount: number;
  totalPerAdult: number;
  childFarePerPassenger: number;
  quota: BookingQuota;
  isDemoFare: boolean;
}

export interface AvailabilitySnapshot {
  status: AvailabilityCategory;
  codeLabel: string; // e.g. "AVAILABLE 42", "RAC 12", "WL 05", "REGRET"
  availableCount: number;
  racPosition?: number;
  wlPosition?: number;
  quota: BookingQuota;
  lastUpdated: string;
}

export interface AvailabilityCalendarItem {
  date: string;
  status: AvailabilityCategory;
  codeLabel: string;
}

export interface UserDoc {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  active: boolean;
  preferredStationCode?: string;
  idDocumentType?: 'Passport' | 'National ID' | 'Driver License' | '';
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  active: boolean;
  preferredStationCode?: string;
  idDocumentType?: string;
  createdAt: string;
}

export interface StationDoc {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  platforms: number;
}

export interface RouteStop {
  stationCode: string;
  stationName: string;
  city: string;
  arrivalTime: string; // HH:mm
  departureTime: string; // HH:mm
  dayOffset: number;
  distanceKm: number;
  platform: number;
}

export interface CoachClassConfig {
  classCode: CoachClassCode;
  label: string;
  coachPrefixes: string[];
  coachesCount: number;
  seatsPerCoach: number;
  baseFarePerKm: number;
  minimumFare: number;
  layoutType: 'sleeper' | 'chair';
  amenities: string[];
}

export interface TrainDoc {
  id: string;
  trainNumber: string;
  name: string;
  type: 'High-Speed Express' | 'Superfast' | 'Overnight Mail' | 'Intercity';
  daysOfWeek: number[]; // 0=Sun..6=Sat
  active: boolean;
  imageKey: 'coastal' | 'terminal' | 'executive' | 'sleeper' | 'hero';
  stops: RouteStop[];
  coaches: CoachClassConfig[];
  createdAt: string;
  updatedAt: string;
}

export interface SeatLayoutItem {
  seatId: string; // e.g., "B1-14"
  coachName: string; // e.g., "B1"
  seatNumber: number;
  berthType: BerthType;
  row: number;
  col: number;
  bay: number;
  status: 'AVAILABLE' | 'BOOKED' | 'HELD' | 'HELD_BY_ME';
}

export interface JourneyInventoryDoc {
  id: string;
  trainId: string;
  journeyDate: string; // YYYY-MM-DD
  classCode: CoachClassCode;
  totalSeats: number;
  bookedSeats: string[]; // seatIds e.g. ["B1-1", "B1-2"]
  updatedAt: string;
}

export interface SeatHoldDoc {
  id: string;
  userId: string;
  trainId: string;
  journeyDate: string;
  classCode: CoachClassCode;
  seatIds: string[];
  expiresAt: string;
  createdAt: string;
}

export interface PassengerItem {
  fullName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  seatId: string;
  coachName: string;
  berthType: BerthType;
  berthPreference?: string;
  category?: 'Adult' | 'Child' | 'Senior';
  idDocumentType?: string;
  idLast4?: string;
  fare: number;
}

export interface BookingDoc {
  id: string;
  pnr: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm: number;
  classCode: CoachClassCode;
  classLabel: string;
  passengers: PassengerItem[];
  seatIds: string[];
  baseFareTotal: number;
  reservationFee: number;
  gstAmount: number;
  totalFare: number;
  status: BookingStatus;
  journeyStatus: 'Scheduled' | 'Boarding Soon' | 'Completed' | 'Cancelled';
  quota?: BookingQuota;
  currentStatus?: string;
  chartStatus?: 'PREPARED' | 'NOT_PREPARED';
  superfastCharge?: number;
  cateringCharge?: number;
  quotaSurcharge?: number;
  otherFee?: number;
  paymentMethod?: string;
  paymentRef?: string;
  refundAmount?: number;
  cancelledAt?: string;
  cancellationReason?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLogDoc {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  entityType: 'Train' | 'Booking' | 'User' | 'System' | 'Auth';
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface TrainSearchResult {
  trainId: string;
  trainNumber: string;
  trainName: string;
  trainType: TrainDoc['type'];
  imageKey: TrainDoc['imageKey'];
  daysOfWeek: number[];
  journeyDate: string;
  sourceCode: string;
  sourceName: string;
  sourceCity: string;
  destinationCode: string;
  destinationName: string;
  destinationCity: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  durationMinutes: number;
  distanceKm: number;
  stopsCount: number;
  runningStatus: string;
  quota: BookingQuota;
  lastUpdated: string;
  classSummaries: {
    classCode: CoachClassCode;
    label: string;
    fare: number;
    fareBreakdown: FareBreakdown;
    totalSeats: number;
    availableSeats: number;
    availability: AvailabilitySnapshot;
    availabilityCalendar: AvailabilityCalendarItem[];
    amenities: string[];
    layoutType: 'sleeper' | 'chair';
  }[];
  lowestFare: number;
  totalAvailableSeats: number;
  recommendationTags: ('Cheapest' | 'Fastest' | 'Best Value')[];
  isDemoData: boolean;
  stops: RouteStop[];
  coachComposition: string[];
  pantryAvailable: boolean;
  facilities: string[];
  frequencyLabel: string;
}
