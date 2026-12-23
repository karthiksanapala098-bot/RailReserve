import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { isMongoConnected } from '../config/database.ts';
import {
  AdminLogModel,
  BookingModel,
  JourneyInventoryModel,
  SeatHoldModel,
  StationModel,
  TrainModel,
  UserModel,
} from '../models/index.ts';
import { DEMO_STATIONS, DEMO_TRAINS } from '../seed/demoData.ts';
import type {
  AdminLogDoc,
  BookingDoc,
  CoachClassCode,
  JourneyInventoryDoc,
  SeatHoldDoc,
  StationDoc,
  TrainDoc,
  UserDoc,
} from '../types.ts';
import { generateId } from './helpers.ts';

interface DatabaseSnapshot {
  users: UserDoc[];
  stations: StationDoc[];
  trains: TrainDoc[];
  journeyInventory: JourneyInventoryDoc[];
  seatHolds: SeatHoldDoc[];
  bookings: BookingDoc[];
  adminLogs: AdminLogDoc[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'railreserve-db.json');

let memoryDb: DatabaseSnapshot | null = null;
let mutexChain: Promise<void> = Promise.resolve();

async function withMutex<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = mutexChain;
  mutexChain = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function loadLocalDb(): DatabaseSnapshot {
  if (memoryDb) return memoryDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
      memoryDb = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        stations: Array.isArray(parsed.stations) && parsed.stations.length > 0 ? parsed.stations : [...DEMO_STATIONS],
        trains: Array.isArray(parsed.trains) && parsed.trains.length > 0 ? parsed.trains : [...DEMO_TRAINS],
        journeyInventory: Array.isArray(parsed.journeyInventory) ? parsed.journeyInventory : [],
        seatHolds: Array.isArray(parsed.seatHolds) ? parsed.seatHolds : [],
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
        adminLogs: Array.isArray(parsed.adminLogs) ? parsed.adminLogs : [],
      };
      return memoryDb;
    } catch {
      // Corrupted JSON fallback re-seeds cleanly
    }
  }
  memoryDb = {
    users: [],
    stations: [...DEMO_STATIONS],
    trains: [...DEMO_TRAINS],
    journeyInventory: [],
    seatHolds: [],
    bookings: [],
    adminLogs: [],
  };
  saveLocalDb(memoryDb);
  return memoryDb;
}

function saveLocalDb(db: DatabaseSnapshot): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function pruneExpiredHoldsLocal(db: DatabaseSnapshot): boolean {
  const nowMs = Date.now();
  const before = db.seatHolds.length;
  db.seatHolds = db.seatHolds.filter((h) => new Date(h.expiresAt).getTime() > nowMs);
  return db.seatHolds.length !== before;
}

function toPlain<T>(doc: unknown): T {
  if (!doc) return doc as T;
  if (typeof (doc as { toObject?: () => unknown }).toObject === 'function') {
    const obj = (doc as { toObject: () => Record<string, unknown> }).toObject();
    delete obj._id;
    delete obj.__v;
    return obj as unknown as T;
  }
  const copy = { ...(doc as Record<string, unknown>) };
  delete copy._id;
  delete copy.__v;
  return copy as unknown as T;
}

export async function seedInitialCatalog(): Promise<void> {
  const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();

  if (isMongoConnected()) {
    const stationCount = await StationModel.countDocuments();
    if (stationCount === 0) {
      await StationModel.insertMany(DEMO_STATIONS);
    }
    const trainCount = await TrainModel.countDocuments();
    if (trainCount === 0) {
      await TrainModel.insertMany(DEMO_TRAINS);
    }
    if (envAdminEmail && envAdminPassword) {
      const existing = await UserModel.findOne({ email: envAdminEmail });
      const passwordHash = await bcrypt.hash(envAdminPassword, 12);
      if (!existing) {
        await UserModel.create({
          id: generateId('usr'),
          fullName: 'RailReserve Administrator',
          email: envAdminEmail,
          passwordHash,
          phone: '',
          role: 'admin',
          active: true,
        });
      } else {
        existing.role = 'admin';
        existing.passwordHash = passwordHash;
        await existing.save();
      }
    }
    return;
  }

  await withMutex(async () => {
    const db = loadLocalDb();
    let changed = false;
    if (db.stations.length === 0) {
      db.stations = [...DEMO_STATIONS];
      changed = true;
    }
    if (db.trains.length === 0) {
      db.trains = [...DEMO_TRAINS];
      changed = true;
    }
    if (envAdminEmail && envAdminPassword) {
      const passwordHash = await bcrypt.hash(envAdminPassword, 12);
      const existing = db.users.find((u) => u.email === envAdminEmail);
      const now = new Date().toISOString();
      if (!existing) {
        db.users.push({
          id: generateId('usr'),
          fullName: 'RailReserve Administrator',
          email: envAdminEmail,
          passwordHash,
          phone: '',
          role: 'admin',
          active: true,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        existing.role = 'admin';
        existing.passwordHash = passwordHash;
        existing.updatedAt = now;
      }
      changed = true;
    }
    if (changed) saveLocalDb(db);
  });
}

// ---------------- USERS ----------------
export const store = {
  async countAdmins(): Promise<number> {
    if (isMongoConnected()) {
      return UserModel.countDocuments({ role: 'admin' });
    }
    const db = loadLocalDb();
    return db.users.filter((u) => u.role === 'admin').length;
  },

  async findUserByEmail(email: string): Promise<UserDoc | null> {
    const normalized = email.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ email: normalized }).lean();
      return doc ? toPlain<UserDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.users.find((u) => u.email === normalized) || null;
  },

  async findUserById(id: string): Promise<UserDoc | null> {
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ id }).lean();
      return doc ? toPlain<UserDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.users.find((u) => u.id === id) || null;
  },

  async listUsers(): Promise<UserDoc[]> {
    if (isMongoConnected()) {
      const docs = await UserModel.find().sort({ createdAt: -1 }).lean();
      return docs.map((d) => toPlain<UserDoc>(d));
    }
    const db = loadLocalDb();
    return [...db.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createUser(input: Omit<UserDoc, 'createdAt' | 'updatedAt'>): Promise<UserDoc> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await UserModel.create({ ...input, email: input.email.toLowerCase() });
      return toPlain<UserDoc>(created);
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      if (db.users.some((u) => u.email === input.email.toLowerCase())) {
        throw new Error('EMAIL_EXISTS');
      }
      const user: UserDoc = {
        ...input,
        email: input.email.toLowerCase(),
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveLocalDb(db);
      return user;
    });
  },

  async claimFirstAdminAtomically(input: Omit<UserDoc, 'role' | 'createdAt' | 'updatedAt'>): Promise<UserDoc> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const existingAdmins = await UserModel.countDocuments({ role: 'admin' });
      if (existingAdmins > 0) throw new Error('ADMIN_ALREADY_CLAIMED');
      const created = await UserModel.create({
        ...input,
        email: input.email.toLowerCase(),
        role: 'admin',
      });
      return toPlain<UserDoc>(created);
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      if (db.users.some((u) => u.role === 'admin')) {
        throw new Error('ADMIN_ALREADY_CLAIMED');
      }
      if (db.users.some((u) => u.email === input.email.toLowerCase())) {
        throw new Error('EMAIL_EXISTS');
      }
      const user: UserDoc = {
        ...input,
        email: input.email.toLowerCase(),
        role: 'admin',
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveLocalDb(db);
      return user;
    });
  },

  async updateUser(id: string, patch: Partial<Pick<UserDoc, 'fullName' | 'phone' | 'preferredStationCode' | 'idDocumentType' | 'active'>>): Promise<UserDoc | null> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const updated = await UserModel.findOneAndUpdate(
        { id },
        { $set: { ...patch, updatedAt: now } },
        { new: true }
      ).lean();
      return updated ? toPlain<UserDoc>(updated) : null;
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      const idx = db.users.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      db.users[idx] = { ...db.users[idx], ...patch, updatedAt: now };
      saveLocalDb(db);
      return db.users[idx];
    });
  },

  // ---------------- STATIONS ----------------
  async listStations(): Promise<StationDoc[]> {
    if (isMongoConnected()) {
      const docs = await StationModel.find().sort({ city: 1 }).lean();
      return docs.map((d) => toPlain<StationDoc>(d));
    }
    const db = loadLocalDb();
    return [...db.stations].sort((a, b) => a.city.localeCompare(b.city));
  },

  async findStationByCode(code: string): Promise<StationDoc | null> {
    const upper = code.trim().toUpperCase();
    if (isMongoConnected()) {
      const doc = await StationModel.findOne({ code: upper }).lean();
      return doc ? toPlain<StationDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.stations.find((s) => s.code === upper) || null;
  },

  // ---------------- TRAINS ----------------
  async listTrains(includeInactive = false): Promise<TrainDoc[]> {
    if (isMongoConnected()) {
      const query = includeInactive ? {} : { active: true };
      const docs = await TrainModel.find(query).sort({ trainNumber: 1 }).lean();
      return docs.map((d) => toPlain<TrainDoc>(d));
    }
    const db = loadLocalDb();
    const list = includeInactive ? db.trains : db.trains.filter((t) => t.active);
    return [...list].sort((a, b) => a.trainNumber.localeCompare(b.trainNumber));
  },

  async findTrainById(id: string): Promise<TrainDoc | null> {
    if (isMongoConnected()) {
      const doc = await TrainModel.findOne({ id }).lean();
      return doc ? toPlain<TrainDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.trains.find((t) => t.id === id) || null;
  },

  async createTrain(train: Omit<TrainDoc, 'createdAt' | 'updatedAt'>): Promise<TrainDoc> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await TrainModel.create(train);
      return toPlain<TrainDoc>(created);
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      if (db.trains.some((t) => t.trainNumber === train.trainNumber)) {
        throw new Error('TRAIN_NUMBER_EXISTS');
      }
      const created: TrainDoc = { ...train, createdAt: now, updatedAt: now };
      db.trains.push(created);
      saveLocalDb(db);
      return created;
    });
  },

  async updateTrain(id: string, patch: Partial<Omit<TrainDoc, 'id' | 'createdAt'>>): Promise<TrainDoc | null> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const updated = await TrainModel.findOneAndUpdate(
        { id },
        { $set: { ...patch, updatedAt: now } },
        { new: true }
      ).lean();
      return updated ? toPlain<TrainDoc>(updated) : null;
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      const idx = db.trains.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      db.trains[idx] = { ...db.trains[idx], ...patch, updatedAt: now };
      saveLocalDb(db);
      return db.trains[idx];
    });
  },

  // ---------------- INVENTORY & SEAT HOLDS ----------------
  async getBookedAndHeldSeats(
    trainId: string,
    journeyDate: string,
    classCode: CoachClassCode,
    currentUserId?: string
  ): Promise<{ bookedSeats: string[]; heldByOthers: string[]; heldByMe: string[]; holdExpiresAt?: string }> {
    const now = new Date();
    if (isMongoConnected()) {
      await SeatHoldModel.deleteMany({ expiresAt: { $lte: now } });
      const inv = await JourneyInventoryModel.findOne({ trainId, journeyDate, classCode }).lean();
      const holds = await SeatHoldModel.find({
        trainId,
        journeyDate,
        classCode,
        expiresAt: { $gt: now },
      }).lean();

      const bookedSeats = inv ? ((inv as unknown as JourneyInventoryDoc).bookedSeats || []) : [];
      const heldByOthers: string[] = [];
      const heldByMe: string[] = [];
      let holdExpiresAt: string | undefined;

      for (const h of holds) {
        const plain = toPlain<SeatHoldDoc>(h);
        if (currentUserId && plain.userId === currentUserId) {
          heldByMe.push(...plain.seatIds);
          holdExpiresAt = new Date(plain.expiresAt).toISOString();
        } else {
          heldByOthers.push(...plain.seatIds);
        }
      }
      return { bookedSeats, heldByOthers, heldByMe, holdExpiresAt };
    }

    const db = loadLocalDb();
    if (pruneExpiredHoldsLocal(db)) saveLocalDb(db);
    const inv = db.journeyInventory.find(
      (i) => i.trainId === trainId && i.journeyDate === journeyDate && i.classCode === classCode
    );
    const holds = db.seatHolds.filter(
      (h) => h.trainId === trainId && h.journeyDate === journeyDate && h.classCode === classCode
    );
    const heldByOthers: string[] = [];
    const heldByMe: string[] = [];
    let holdExpiresAt: string | undefined;

    for (const h of holds) {
      if (currentUserId && h.userId === currentUserId) {
        heldByMe.push(...h.seatIds);
        holdExpiresAt = h.expiresAt;
      } else {
        heldByOthers.push(...h.seatIds);
      }
    }
    return { bookedSeats: inv ? [...inv.bookedSeats] : [], heldByOthers, heldByMe, holdExpiresAt };
  },

  async holdSeatsAtomically(params: {
    userId: string;
    trainId: string;
    journeyDate: string;
    classCode: CoachClassCode;
    seatIds: string[];
    totalSeats: number;
    ttlMinutes?: number;
  }): Promise<SeatHoldDoc> {
    const ttlMs = (params.ttlMinutes ?? 6) * 60 * 1000;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);

    return withMutex(async () => {
      if (isMongoConnected()) {
        await SeatHoldModel.deleteMany({ expiresAt: { $lte: now } });
        // Remove previous hold by same user for same train/date/class
        await SeatHoldModel.deleteMany({
          userId: params.userId,
          trainId: params.trainId,
          journeyDate: params.journeyDate,
          classCode: params.classCode,
        });

        const inv = await JourneyInventoryModel.findOne({
          trainId: params.trainId,
          journeyDate: params.journeyDate,
          classCode: params.classCode,
        }).lean();
        const bookedSet = new Set(inv ? (inv as unknown as JourneyInventoryDoc).bookedSeats : []);
        const otherHolds = await SeatHoldModel.find({
          trainId: params.trainId,
          journeyDate: params.journeyDate,
          classCode: params.classCode,
          userId: { $ne: params.userId },
          expiresAt: { $gt: now },
        }).lean();
        const heldSet = new Set<string>();
        for (const h of otherHolds) {
          for (const s of (h as unknown as SeatHoldDoc).seatIds) heldSet.add(s);
        }

        for (const sid of params.seatIds) {
          if (bookedSet.has(sid)) throw new Error(`SEAT_UNAVAILABLE:${sid}`);
          if (heldSet.has(sid)) throw new Error(`SEAT_HELD:${sid}`);
        }

        const created = await SeatHoldModel.create({
          id: generateId('hld'),
          userId: params.userId,
          trainId: params.trainId,
          journeyDate: params.journeyDate,
          classCode: params.classCode,
          seatIds: params.seatIds,
          expiresAt,
        });
        const plain = toPlain<SeatHoldDoc>(created);
        return { ...plain, expiresAt: expiresAt.toISOString(), createdAt: now.toISOString() };
      }

      const db = loadLocalDb();
      pruneExpiredHoldsLocal(db);
      db.seatHolds = db.seatHolds.filter(
        (h) =>
          !(
            h.userId === params.userId &&
            h.trainId === params.trainId &&
            h.journeyDate === params.journeyDate &&
            h.classCode === params.classCode
          )
      );
      const inv = db.journeyInventory.find(
        (i) => i.trainId === params.trainId && i.journeyDate === params.journeyDate && i.classCode === params.classCode
      );
      const bookedSet = new Set(inv ? inv.bookedSeats : []);
      const heldSet = new Set<string>();
      for (const h of db.seatHolds) {
        if (
          h.trainId === params.trainId &&
          h.journeyDate === params.journeyDate &&
          h.classCode === params.classCode &&
          h.userId !== params.userId
        ) {
          h.seatIds.forEach((s) => heldSet.add(s));
        }
      }

      for (const sid of params.seatIds) {
        if (bookedSet.has(sid)) throw new Error(`SEAT_UNAVAILABLE:${sid}`);
        if (heldSet.has(sid)) throw new Error(`SEAT_HELD:${sid}`);
      }

      const hold: SeatHoldDoc = {
        id: generateId('hld'),
        userId: params.userId,
        trainId: params.trainId,
        journeyDate: params.journeyDate,
        classCode: params.classCode,
        seatIds: [...params.seatIds],
        expiresAt: expiresAt.toISOString(),
        createdAt: now.toISOString(),
      };
      db.seatHolds.push(hold);
      saveLocalDb(db);
      return hold;
    });
  },

  async releaseUserHold(userId: string, trainId: string, journeyDate: string, classCode: CoachClassCode): Promise<void> {
    if (isMongoConnected()) {
      await SeatHoldModel.deleteMany({ userId, trainId, journeyDate, classCode });
      return;
    }
    await withMutex(async () => {
      const db = loadLocalDb();
      const before = db.seatHolds.length;
      db.seatHolds = db.seatHolds.filter(
        (h) => !(h.userId === userId && h.trainId === trainId && h.journeyDate === journeyDate && h.classCode === classCode)
      );
      if (db.seatHolds.length !== before) saveLocalDb(db);
    });
  },

  // ---------------- BOOKINGS (ATOMIC SEAT COMMIT) ----------------
  async commitBookingAtomically(params: {
    booking: Omit<BookingDoc, 'createdAt' | 'updatedAt'>;
    totalSeatsInClass: number;
  }): Promise<BookingDoc> {
    const { booking, totalSeatsInClass } = params;
    const now = new Date();
    const nowIso = now.toISOString();

    return withMutex(async () => {
      if (isMongoConnected()) {
        // Idempotency guard
        if (booking.idempotencyKey) {
          const dup = await BookingModel.findOne({ idempotencyKey: booking.idempotencyKey }).lean();
          if (dup) return toPlain<BookingDoc>(dup);
        }

        await SeatHoldModel.deleteMany({ expiresAt: { $lte: now } });

        // Check active holds by other users
        const otherHolds = await SeatHoldModel.find({
          trainId: booking.trainId,
          journeyDate: booking.journeyDate,
          classCode: booking.classCode,
          userId: { $ne: booking.userId },
          expiresAt: { $gt: now },
        }).lean();
        const heldByOthers = new Set<string>();
        for (const h of otherHolds) {
          for (const s of (h as unknown as SeatHoldDoc).seatIds) heldByOthers.add(s);
        }
        for (const sid of booking.seatIds) {
          if (heldByOthers.has(sid)) throw new Error(`SEAT_HELD:${sid}`);
        }

        // Ensure inventory document exists
        await JourneyInventoryModel.findOneAndUpdate(
          { trainId: booking.trainId, journeyDate: booking.journeyDate, classCode: booking.classCode },
          {
            $setOnInsert: {
              id: generateId('inv'),
              trainId: booking.trainId,
              journeyDate: booking.journeyDate,
              classCode: booking.classCode,
              totalSeats: totalSeatsInClass,
              bookedSeats: [],
            },
          },
          { upsert: true, new: true }
        );

        // Atomic conditional seat reservation: succeeds ONLY if none of seatIds are already booked
        const updatedInv = await JourneyInventoryModel.findOneAndUpdate(
          {
            trainId: booking.trainId,
            journeyDate: booking.journeyDate,
            classCode: booking.classCode,
            bookedSeats: { $nin: booking.seatIds },
          },
          {
            $addToSet: { bookedSeats: { $each: booking.seatIds } },
            $set: { totalSeats: totalSeatsInClass },
          },
          { new: true }
        );

        if (!updatedInv) {
          throw new Error('SEAT_CONFLICT');
        }

        try {
          const created = await BookingModel.create({ ...booking });
          await SeatHoldModel.deleteMany({
            userId: booking.userId,
            trainId: booking.trainId,
            journeyDate: booking.journeyDate,
            classCode: booking.classCode,
          });
          return toPlain<BookingDoc>(created);
        } catch (err) {
          // Rollback seats on booking write failure
          await JourneyInventoryModel.findOneAndUpdate(
            { trainId: booking.trainId, journeyDate: booking.journeyDate, classCode: booking.classCode },
            { $pull: { bookedSeats: { $in: booking.seatIds } } }
          );
          throw err;
        }
      }

      // Local atomic store with mutex + atomic temp-rename write
      const db = loadLocalDb();
      pruneExpiredHoldsLocal(db);

      if (booking.idempotencyKey) {
        const dup = db.bookings.find((b) => b.idempotencyKey === booking.idempotencyKey);
        if (dup) return dup;
      }

      let inv = db.journeyInventory.find(
        (i) => i.trainId === booking.trainId && i.journeyDate === booking.journeyDate && i.classCode === booking.classCode
      );
      if (!inv) {
        inv = {
          id: generateId('inv'),
          trainId: booking.trainId,
          journeyDate: booking.journeyDate,
          classCode: booking.classCode,
          totalSeats: totalSeatsInClass,
          bookedSeats: [],
          updatedAt: nowIso,
        };
        db.journeyInventory.push(inv);
      }

      const bookedSet = new Set(inv.bookedSeats);
      const otherHeldSet = new Set<string>();
      for (const h of db.seatHolds) {
        if (
          h.trainId === booking.trainId &&
          h.journeyDate === booking.journeyDate &&
          h.classCode === booking.classCode &&
          h.userId !== booking.userId
        ) {
          h.seatIds.forEach((s) => otherHeldSet.add(s));
        }
      }

      for (const sid of booking.seatIds) {
        if (bookedSet.has(sid)) throw new Error(`SEAT_UNAVAILABLE:${sid}`);
        if (otherHeldSet.has(sid)) throw new Error(`SEAT_HELD:${sid}`);
      }

      inv.bookedSeats.push(...booking.seatIds);
      inv.totalSeats = totalSeatsInClass;
      inv.updatedAt = nowIso;

      db.seatHolds = db.seatHolds.filter(
        (h) =>
          !(
            h.userId === booking.userId &&
            h.trainId === booking.trainId &&
            h.journeyDate === booking.journeyDate &&
            h.classCode === booking.classCode
          )
      );

      const created: BookingDoc = {
        ...booking,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.bookings.unshift(created);
      saveLocalDb(db);
      return created;
    });
  },

  async cancelBookingAtomically(params: {
    bookingId: string;
    reason: string;
    refundAmount: number;
  }): Promise<BookingDoc | null> {
    const nowIso = new Date().toISOString();
    return withMutex(async () => {
      if (isMongoConnected()) {
        const updated = await BookingModel.findOneAndUpdate(
          { id: params.bookingId, status: 'CONFIRMED' },
          {
            $set: {
              status: 'CANCELLED',
              journeyStatus: 'Cancelled',
              refundAmount: params.refundAmount,
              cancelledAt: nowIso,
              cancellationReason: params.reason,
              updatedAt: nowIso,
            },
          },
          { new: true }
        ).lean();
        if (!updated) return null;
        const b = toPlain<BookingDoc>(updated);
        await JourneyInventoryModel.findOneAndUpdate(
          { trainId: b.trainId, journeyDate: b.journeyDate, classCode: b.classCode },
          { $pull: { bookedSeats: { $in: b.seatIds } } }
        );
        return b;
      }

      const db = loadLocalDb();
      const idx = db.bookings.findIndex((b) => b.id === params.bookingId && b.status === 'CONFIRMED');
      if (idx === -1) return null;
      const target = db.bookings[idx];
      db.bookings[idx] = {
        ...target,
        status: 'CANCELLED',
        journeyStatus: 'Cancelled',
        refundAmount: params.refundAmount,
        cancelledAt: nowIso,
        cancellationReason: params.reason,
        updatedAt: nowIso,
      };

      const inv = db.journeyInventory.find(
        (i) => i.trainId === target.trainId && i.journeyDate === target.journeyDate && i.classCode === target.classCode
      );
      if (inv) {
        const releaseSet = new Set(target.seatIds);
        inv.bookedSeats = inv.bookedSeats.filter((s) => !releaseSet.has(s));
        inv.updatedAt = nowIso;
      }
      saveLocalDb(db);
      return db.bookings[idx];
    });
  },

  async listBookingsByUser(userId: string): Promise<BookingDoc[]> {
    if (isMongoConnected()) {
      const docs = await BookingModel.find({ userId }).sort({ createdAt: -1 }).lean();
      return docs.map((d) => toPlain<BookingDoc>(d));
    }
    const db = loadLocalDb();
    return db.bookings.filter((b) => b.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async listAllBookings(): Promise<BookingDoc[]> {
    if (isMongoConnected()) {
      const docs = await BookingModel.find().sort({ createdAt: -1 }).lean();
      return docs.map((d) => toPlain<BookingDoc>(d));
    }
    const db = loadLocalDb();
    return [...db.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async findBookingById(id: string): Promise<BookingDoc | null> {
    if (isMongoConnected()) {
      const doc = await BookingModel.findOne({ id }).lean();
      return doc ? toPlain<BookingDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.bookings.find((b) => b.id === id) || null;
  },

  async findBookingByPnr(pnr: string): Promise<BookingDoc | null> {
    const clean = pnr.trim().toUpperCase();
    if (isMongoConnected()) {
      const doc = await BookingModel.findOne({ pnr: clean }).lean();
      return doc ? toPlain<BookingDoc>(doc) : null;
    }
    const db = loadLocalDb();
    return db.bookings.find((b) => b.pnr.toUpperCase() === clean) || null;
  },

  async listAllInventory(): Promise<JourneyInventoryDoc[]> {
    if (isMongoConnected()) {
      const docs = await JourneyInventoryModel.find().lean();
      return docs.map((d) => toPlain<JourneyInventoryDoc>(d));
    }
    const db = loadLocalDb();
    return [...db.journeyInventory];
  },

  // ---------------- ADMIN LOGS ----------------
  async addAdminLog(log: Omit<AdminLogDoc, 'id' | 'createdAt'>): Promise<AdminLogDoc> {
    const entry: AdminLogDoc = {
      id: generateId('log'),
      ...log,
      createdAt: new Date().toISOString(),
    };
    if (isMongoConnected()) {
      const created = await AdminLogModel.create(entry);
      return toPlain<AdminLogDoc>(created);
    }
    return withMutex(async () => {
      const db = loadLocalDb();
      db.adminLogs.unshift(entry);
      if (db.adminLogs.length > 500) db.adminLogs = db.adminLogs.slice(0, 500);
      saveLocalDb(db);
      return entry;
    });
  },

  async listAdminLogs(limit = 100): Promise<AdminLogDoc[]> {
    if (isMongoConnected()) {
      const docs = await AdminLogModel.find().sort({ createdAt: -1 }).limit(limit).lean();
      return docs.map((d) => toPlain<AdminLogDoc>(d));
    }
    const db = loadLocalDb();
    return db.adminLogs.slice(0, limit);
  },
};
