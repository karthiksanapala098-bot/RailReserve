import mongoose, { Schema } from 'mongoose';

const userSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, default: '' },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
    active: { type: Boolean, default: true },
    preferredStationCode: { type: String, default: '' },
    idDocumentType: { type: String, default: '' },
  },
  { timestamps: true, collection: 'users' }
);

const stationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    zone: { type: String, required: true },
    platforms: { type: Number, required: true, min: 1 },
  },
  { collection: 'stations' }
);

const routeStopSchema = new Schema(
  {
    stationCode: { type: String, required: true },
    stationName: { type: String, required: true },
    city: { type: String, required: true },
    arrivalTime: { type: String, required: true },
    departureTime: { type: String, required: true },
    dayOffset: { type: Number, default: 0 },
    distanceKm: { type: Number, required: true },
    platform: { type: Number, default: 1 },
  },
  { _id: false }
);

const coachConfigSchema = new Schema(
  {
    classCode: { type: String, enum: ['1A', '2A', '3A', 'EC', 'CC', 'SL'], required: true },
    label: { type: String, required: true },
    coachPrefixes: [{ type: String, required: true }],
    coachesCount: { type: Number, required: true },
    seatsPerCoach: { type: Number, required: true },
    baseFarePerKm: { type: Number, required: true },
    minimumFare: { type: Number, required: true },
    layoutType: { type: String, enum: ['sleeper', 'chair'], required: true },
    amenities: [{ type: String }],
  },
  { _id: false }
);

const trainSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    trainNumber: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['High-Speed Express', 'Superfast', 'Overnight Mail', 'Intercity'],
      required: true,
    },
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    active: { type: Boolean, default: true, index: true },
    imageKey: { type: String, default: 'coastal' },
    stops: [routeStopSchema],
    coaches: [coachConfigSchema],
  },
  { timestamps: true, collection: 'trains' }
);

const journeyInventorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    trainId: { type: String, required: true, index: true },
    journeyDate: { type: String, required: true, index: true },
    classCode: { type: String, enum: ['1A', '2A', '3A', 'EC', 'CC', 'SL'], required: true },
    totalSeats: { type: Number, required: true },
    bookedSeats: [{ type: String }],
  },
  { timestamps: true, collection: 'journey_inventory' }
);
journeyInventorySchema.index({ trainId: 1, journeyDate: 1, classCode: 1 }, { unique: true });

const seatHoldSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    trainId: { type: String, required: true, index: true },
    journeyDate: { type: String, required: true, index: true },
    classCode: { type: String, enum: ['1A', '2A', '3A', 'EC', 'CC', 'SL'], required: true },
    seatIds: [{ type: String, required: true }],
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true, collection: 'seat_holds' }
);

const passengerSchema = new Schema(
  {
    fullName: { type: String, required: true },
    age: { type: Number, required: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    seatId: { type: String, required: true },
    coachName: { type: String, required: true },
    berthType: { type: String, required: true },
    fare: { type: Number, required: true },
  },
  { _id: false }
);

const bookingSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    pnr: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    trainId: { type: String, required: true, index: true },
    trainNumber: { type: String, required: true },
    trainName: { type: String, required: true },
    journeyDate: { type: String, required: true, index: true },
    sourceCode: { type: String, required: true },
    sourceName: { type: String, required: true },
    destinationCode: { type: String, required: true },
    destinationName: { type: String, required: true },
    departureTime: { type: String, required: true },
    arrivalTime: { type: String, required: true },
    durationMinutes: { type: Number, required: true },
    distanceKm: { type: Number, required: true },
    classCode: { type: String, enum: ['1A', '2A', '3A', 'EC', 'CC', 'SL'], required: true },
    classLabel: { type: String, required: true },
    passengers: [passengerSchema],
    seatIds: [{ type: String, required: true }],
    baseFareTotal: { type: Number, required: true },
    reservationFee: { type: Number, required: true },
    gstAmount: { type: Number, required: true },
    totalFare: { type: Number, required: true },
    status: { type: String, enum: ['CONFIRMED', 'CANCELLED', 'COMPLETED'], default: 'CONFIRMED', index: true },
    journeyStatus: { type: String, enum: ['Scheduled', 'Boarding Soon', 'Completed', 'Cancelled'], default: 'Scheduled' },
    refundAmount: { type: Number },
    cancelledAt: { type: String },
    cancellationReason: { type: String },
    idempotencyKey: { type: String, sparse: true, unique: true },
  },
  { timestamps: true, collection: 'bookings' }
);

const adminLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    adminId: { type: String, required: true },
    adminEmail: { type: String, required: true },
    action: { type: String, required: true },
    entityType: { type: String, enum: ['Train', 'Booking', 'User', 'System', 'Auth'], required: true },
    entityId: { type: String, required: true },
    summary: { type: String, required: true },
  },
  { timestamps: true, collection: 'admin_logs' }
);

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const StationModel = mongoose.models.Station || mongoose.model('Station', stationSchema);
export const TrainModel = mongoose.models.Train || mongoose.model('Train', trainSchema);
export const JourneyInventoryModel =
  mongoose.models.JourneyInventory || mongoose.model('JourneyInventory', journeyInventorySchema);
export const SeatHoldModel = mongoose.models.SeatHold || mongoose.model('SeatHold', seatHoldSchema);
export const BookingModel = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export const AdminLogModel = mongoose.models.AdminLog || mongoose.model('AdminLog', adminLogSchema);
