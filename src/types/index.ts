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
  codeLabel: string;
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

export interface User {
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

export interface Station {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  platforms: number;
}

export interface FeaturedRoute {
  sourceCode: string;
  sourceCity: string;
  destinationCode: string;
  destinationCity: string;
  distanceKm: number;
  trainsCount: number;
  fromFare: number;
  fastestMinutes: number;
}

export interface ClassSummary {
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
}

export interface TrainSearchResult {
  trainId: string;
  trainNumber: string;
  trainName: string;
  trainType: 'High-Speed Express' | 'Superfast' | 'Overnight Mail' | 'Intercity';
  imageKey: 'coastal' | 'terminal' | 'executive' | 'sleeper' | 'hero';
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
  classSummaries: ClassSummary[];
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

export interface SeatLayoutItem {
  seatId: string;
  coachName: string;
  seatNumber: number;
  berthType: BerthType;
  row: number;
  col: number;
  bay: number;
  status: 'AVAILABLE' | 'BOOKED' | 'HELD' | 'HELD_BY_ME';
}

export interface SeatMapResponse {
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
  distanceKm: number;
  classCode: CoachClassCode;
  classLabel: string;
  layoutType: 'sleeper' | 'chair';
  amenities: string[];
  farePerSeat: number;
  fareBreakdown: FareBreakdown;
  availability: AvailabilitySnapshot;
  quota: BookingQuota;
  totalSeats: number;
  availableSeats: number;
  heldByMe: string[];
  holdExpiresAt?: string;
  coaches: {
    coachName: string;
    availableCount: number;
    seats: SeatLayoutItem[];
  }[];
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

export interface Booking {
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
  createdAt: string;
}

export interface RouteStop {
  stationCode: string;
  stationName: string;
  city: string;
  arrivalTime: string;
  departureTime: string;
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

export interface TrainDetail {
  id: string;
  trainNumber: string;
  name: string;
  type: 'High-Speed Express' | 'Superfast' | 'Overnight Mail' | 'Intercity';
  daysOfWeek: number[];
  active: boolean;
  imageKey: 'coastal' | 'terminal' | 'executive' | 'sleeper' | 'hero';
  stops: RouteStop[];
  coaches: CoachClassConfig[];
}

export interface AdminLog {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface CustomerStats {
  totalBookings: number;
  upcoming: number;
  completed: number;
  cancelled: number;
  totalSpent: number;
  totalRefunded: number;
  totalDistanceKm: number;
}

export interface AdminAnalytics {
  storageMode: 'mongodb' | 'local-atomic-store';
  kpis: {
    totalUsers: number;
    totalTrains: number;
    activeTrains: number;
    totalBookings: number;
    confirmedBookings: number;
    cancelledBookings: number;
    grossRevenue: number;
    netRevenue: number;
    refundedTotal: number;
    passengersBooked: number;
  };
  charts: {
    revenueTrend: { date: string; revenue: number; bookings: number; cancelled: number }[];
    popularRoutes: { route: string; bookings: number; passengers: number; revenue: number }[];
    classBreakdown: { classCode: string; label: string; bookings: number; revenue: number }[];
    occupancy: {
      trainId: string;
      trainNumber: string;
      name: string;
      bookedSeats: number;
      totalCapacity: number;
      occupancyPercent: number;
    }[];
  };
}
