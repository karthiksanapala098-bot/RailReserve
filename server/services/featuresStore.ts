import fs from 'node:fs';
import path from 'node:path';
import { generateId } from './helpers.ts';

// ========================
// TYPES
// ========================

export interface UnreservedTicketDoc {
  id: string;
  ticketCode: string;
  userId: string;
  sourceCode: string;
  sourceName: string;
  destinationCode: string;
  destinationName: string;
  journeyDate: string;
  passengerCount: number;
  ticketType: 'Ordinary' | 'Express / Superfast' | 'Suburban Return' | 'Monthly Pass';
  distanceKm: number;
  unitFare: number;
  totalFare: number;
  validUntil: string;
  status: 'ACTIVE' | 'USED' | 'EXPIRED';
  createdAt: string;
}

export interface CircularStopItem {
  stationCode: string;
  stationName: string;
  city: string;
  direction: 'OUTBOUND' | 'RETURN';
  sequence: number;
  allowBreak: boolean;
}

export interface CircularJourneyDoc {
  id: string;
  passCode: string;
  userId: string;
  originCode: string;
  originName: string;
  turnaroundCode: string;
  turnaroundName: string;
  stops: CircularStopItem[];
  startDate: string;
  validUntil: string; // +7 days resume window
  classCode: 'SL' | '3A' | '2A' | 'CC' | 'EC';
  passengerCount: number;
  distanceKm: number;
  totalFare: number;
  status: 'ACTIVE' | 'COMPLETED';
  createdAt: string;
}

export interface FoodMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  prepMinutes: number;
  category: 'Thali' | 'Meals' | 'Snacks' | 'Beverages' | 'Desserts';
  imageKey: 'thali' | 'biryani' | 'snack' | 'chai';
}

export interface FoodVendorDoc {
  id: string;
  stationCode: string;
  stationName: string;
  restaurantName: string;
  cuisine: string;
  rating: number;
  deliveryWindowMin: number;
  menu: FoodMenuItem[];
}

export interface FoodOrderItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  isVeg: boolean;
}

export interface FoodOrderDoc {
  id: string;
  orderCode: string;
  userId: string;
  trainNumber: string;
  trainName: string;
  stationCode: string;
  stationName: string;
  vendorId: string;
  vendorName: string;
  coach: string;
  seatNumber: string;
  items: FoodOrderItem[];
  subtotal: number;
  deliveryFee: number;
  gst: number;
  totalAmount: number;
  etaMinutes: number;
  status: 'PLACED' | 'PREPARING' | 'READY_AT_PLATFORM' | 'DELIVERED_TO_SEAT';
  createdAt: string;
  updatedAt: string;
}

// Privacy-strict: NO name, phone, email, or PNR stored in public exchange listing!
export interface SeatExchangeDoc {
  id: string;
  exchangeCode: string;
  requesterUserId: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  classCode: 'SL' | '3A' | '2A' | '1A' | 'CC' | 'EC';
  currentCoach: string;
  currentSeat: string;
  currentBerth: string;
  preferredCoach: string;
  preferredSeat: string;
  preferredBerth: string;
  note?: string;
  status: 'OPEN' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
  matchedUserId?: string;
  matchedCoach?: string;
  matchedSeat?: string;
  requesterApproved: boolean;
  partnerApproved: boolean;
  createdAt: string;
  updatedAt: string;
}

// Public privacy-safe projection
export interface PublicSeatExchangeView {
  id: string;
  exchangeCode: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  classCode: string;
  currentCoach: string;
  currentSeat: string;
  currentBerth: string;
  preferredCoach: string;
  preferredSeat: string;
  preferredBerth: string;
  note?: string;
  status: SeatExchangeDoc['status'];
  matchedCoach?: string;
  matchedSeat?: string;
  requesterApproved: boolean;
  partnerApproved: boolean;
  isMine: boolean;
  isMatchedWithMe: boolean;
  createdAt: string;
}

export interface DestinationAlarmDoc {
  id: string;
  userId: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  destinationCode: string;
  destinationName: string;
  journeyDate: string;
  alertBeforeMinutes: number; // default 10
  pushEnabled: boolean;
  soundEnabled: boolean;
  preAlertSent: boolean;
  arrivalAlertSent: boolean;
  active: boolean;
  estimatedArrival: string;
  createdAt: string;
}

export interface TatkalQueueEntryDoc {
  id: string;
  token: string;
  userId: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  sourceCode: string;
  destinationCode: string;
  journeyDate: string;
  classCode: 'SL' | '3A' | '2A' | '1A' | 'CC' | 'EC';
  passengerCount: number;
  initialPosition: number;
  joinedAt: string;
  readyAt: string; // simulated turn release timestamp
  status: 'WAITING' | 'READY' | 'CONFIRMED' | 'EXPIRED';
  paymentRef?: string;
  confirmedPnr?: string;
  totalFare?: number;
}

interface FeaturesSnapshot {
  unreservedTickets: UnreservedTicketDoc[];
  circularJourneys: CircularJourneyDoc[];
  foodOrders: FoodOrderDoc[];
  seatExchanges: SeatExchangeDoc[];
  destinationAlarms: DestinationAlarmDoc[];
  tatkalQueue: TatkalQueueEntryDoc[];
}

// ========================
// SEEDED DEMO VENDORS
// ========================

export const DEMO_FOOD_VENDORS: FoodVendorDoc[] = [
  {
    id: 'vnd-ndls-1',
    stationCode: 'NDLS',
    stationName: 'New Delhi Central',
    restaurantName: 'Rajdhani Kitchen Express',
    cuisine: 'North Indian · Pure Veg',
    rating: 4.6,
    deliveryWindowMin: 18,
    menu: [
      { id: 'itm-1', name: 'Deluxe Maharaja Veg Thali', description: 'Paneer butter masala, dal makhani, jeera rice, 2 butter naans, raita & gulab jamun', price: 290, isVeg: true, prepMinutes: 15, category: 'Thali', imageKey: 'thali' },
      { id: 'itm-2', name: 'Chole Bhature Combo', description: 'Spiced Punjabi chole, 2 fluffy bhature, pickled onions & sweet lassi', price: 180, isVeg: true, prepMinutes: 12, category: 'Meals', imageKey: 'snack' },
      { id: 'itm-3', name: 'Masala Kulhad Chai (2 cups)', description: 'Fresh cardamom-ginger tea served in insulated flask', price: 75, isVeg: true, prepMinutes: 8, category: 'Beverages', imageKey: 'chai' },
    ],
  },
  {
    id: 'vnd-brc-1',
    stationCode: 'BRC',
    stationName: 'Vadodara Junction',
    restaurantName: 'Gujarat Express Diner',
    cuisine: 'Gujarati · Jain Options',
    rating: 4.5,
    deliveryWindowMin: 16,
    menu: [
      { id: 'itm-4', name: 'Kathiyawadi Special Thali', description: 'Gujarati kadhi, sev tamatar, bajra rotla, khichdi & papad', price: 245, isVeg: true, prepMinutes: 14, category: 'Thali', imageKey: 'thali' },
      { id: 'itm-5', name: 'Khaman Dhokla Box', description: 'Steamed fluffy gram-flour dhokla with mustard tempering & mint chutney', price: 110, isVeg: true, prepMinutes: 10, category: 'Snacks', imageKey: 'snack' },
      { id: 'itm-6', name: 'Jain Dal Khichdi Bowl', description: 'Comforting ghee-tempered moong dal khichdi (no onion/garlic)', price: 175, isVeg: true, prepMinutes: 12, category: 'Meals', imageKey: 'thali' },
    ],
  },
  {
    id: 'vnd-mmct-1',
    stationCode: 'MMCT',
    stationName: 'Mumbai Central',
    restaurantName: 'Coastal Spice Co.',
    cuisine: 'Maharashtrian · Biryani',
    rating: 4.7,
    deliveryWindowMin: 15,
    menu: [
      { id: 'itm-7', name: 'Hyderabadi Chicken Dum Biryani', description: 'Aromatic basmati rice layered with saffron chicken, mirchi ka salan & raita', price: 320, isVeg: false, prepMinutes: 16, category: 'Meals', imageKey: 'biryani' },
      { id: 'itm-8', name: 'Mumbai Vada Pav Duo', description: 'Classic crispy potato fritters in toasted pav with dry garlic chutney', price: 95, isVeg: true, prepMinutes: 8, category: 'Snacks', imageKey: 'snack' },
      { id: 'itm-9', name: 'Filter Coffee Flask (2 cups)', description: 'Slow-brewed South Indian chicory filter coffee', price: 90, isVeg: true, prepMinutes: 7, category: 'Beverages', imageKey: 'chai' },
    ],
  },
  {
    id: 'vnd-bpl-1',
    stationCode: 'BPL',
    stationName: 'Bhopal Junction',
    restaurantName: 'Nawab Heritage Pantry',
    cuisine: 'Mughlai · Fast Track Snacks',
    rating: 4.4,
    deliveryWindowMin: 14,
    menu: [
      { id: 'itm-10', name: 'Paneer Tikka Biryani Bowl', description: 'Chargrilled cottage cheese folded into fragrant spiced rice', price: 270, isVeg: true, prepMinutes: 14, category: 'Meals', imageKey: 'biryani' },
      { id: 'itm-11', name: 'Bhopali Poha & Jalebi', description: 'Steamed flattened rice with sev, pomegranate & crisp hot jalebi', price: 125, isVeg: true, prepMinutes: 10, category: 'Snacks', imageKey: 'snack' },
      { id: 'itm-12', name: 'Royal Gulab Jamun (4 pcs)', description: 'Warm saffron-cardamom milk dumplings', price: 105, isVeg: true, prepMinutes: 6, category: 'Desserts', imageKey: 'thali' },
    ],
  },
  {
    id: 'vnd-sbc-1',
    stationCode: 'SBC',
    stationName: 'Bengaluru City Terminal',
    restaurantName: 'Deccan Tiffin Express',
    cuisine: 'South Indian · Fresh Filter',
    rating: 4.8,
    deliveryWindowMin: 15,
    menu: [
      { id: 'itm-13', name: 'Ghee Roast Masala Dosa Combo', description: 'Crispy golden dosa with spiced potato filling, sambar & 3 chutneys', price: 165, isVeg: true, prepMinutes: 12, category: 'Meals', imageKey: 'snack' },
      { id: 'itm-14', name: 'Idli Vada Breakfast Box', description: '3 soft rice idlis with 1 crispy medu vada & hot sambar', price: 130, isVeg: true, prepMinutes: 10, category: 'Snacks', imageKey: 'snack' },
      { id: 'itm-15', name: 'Mysore Pak & Filter Coffee', description: 'Traditional ghee sweet paired with fresh filter coffee', price: 140, isVeg: true, prepMinutes: 7, category: 'Desserts', imageKey: 'chai' },
    ],
  },
  {
    id: 'vnd-mas-1',
    stationCode: 'MAS',
    stationName: 'Chennai Central',
    restaurantName: 'Marina Express Foods',
    cuisine: 'Tamil · Continental',
    rating: 4.6,
    deliveryWindowMin: 16,
    menu: [
      { id: 'itm-16', name: 'South Indian Mini Meals', description: 'Sambar rice, curd rice, poriyal, appalam & pickle box', price: 215, isVeg: true, prepMinutes: 12, category: 'Thali', imageKey: 'thali' },
      { id: 'itm-17', name: 'Egg Fried Rice & Gobi 65', description: 'Wok-tossed spiced rice with crispy cauliflower florets', price: 240, isVeg: false, prepMinutes: 14, category: 'Meals', imageKey: 'biryani' },
      { id: 'itm-18', name: 'Fresh Tender Coconut Water', description: 'Chilled sealed bottle ready for platform delivery', price: 65, isVeg: true, prepMinutes: 5, category: 'Beverages', imageKey: 'chai' },
    ],
  },
];

const INITIAL_ANONYMOUS_EXCHANGES: SeatExchangeDoc[] = [
  {
    id: 'exc-seed-1',
    exchangeCode: 'EX-4082',
    requesterUserId: 'demo-anon-1',
    trainNumber: '12952',
    trainName: 'Capital Blue Express',
    journeyDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    classCode: '3A',
    currentCoach: 'B2',
    currentSeat: '14',
    currentBerth: 'Upper Berth',
    preferredCoach: 'B1',
    preferredSeat: 'Any Lower',
    preferredBerth: 'Lower Berth',
    note: 'Prefer lower berth for senior traveler comfort.',
    status: 'OPEN',
    requesterApproved: true,
    partnerApproved: false,
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
  {
    id: 'exc-seed-2',
    exchangeCode: 'EX-5119',
    requesterUserId: 'demo-anon-2',
    trainNumber: '12952',
    trainName: 'Capital Blue Express',
    journeyDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    classCode: '2A',
    currentCoach: 'A1',
    currentSeat: '09',
    currentBerth: 'Side Lower',
    preferredCoach: 'A2',
    preferredSeat: 'Any Lower',
    preferredBerth: 'Lower Berth',
    note: 'Would like to sit closer to coach A2 bay.',
    status: 'OPEN',
    requesterApproved: true,
    partnerApproved: false,
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'exc-seed-3',
    exchangeCode: 'EX-6294',
    requesterUserId: 'demo-anon-3',
    trainNumber: '12004',
    trainName: 'Avadh Executive Chair',
    journeyDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
    classCode: 'CC',
    currentCoach: 'C1',
    currentSeat: '22',
    currentBerth: 'Window Seat',
    preferredCoach: 'C1',
    preferredSeat: 'Aisle Seat',
    preferredBerth: 'Aisle Seat',
    note: 'Happy to swap window for aisle seat in C1.',
    status: 'OPEN',
    requesterApproved: true,
    partnerApproved: false,
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    updatedAt: new Date(Date.now() - 3600000).toISOString(),
  },
];

// ========================
// ATOMIC FILE PERSISTENCE
// ========================

const DATA_DIR = path.resolve(process.cwd(), '.data');
const FEATURES_FILE = path.join(DATA_DIR, 'railreserve-features.json');

let memoryStore: FeaturesSnapshot | null = null;
let chain: Promise<void> = Promise.resolve();

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((r) => (release = r));
  const prev = chain;
  chain = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function loadStore(): FeaturesSnapshot {
  if (memoryStore) return memoryStore;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(FEATURES_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(FEATURES_FILE, 'utf8')) as Partial<FeaturesSnapshot>;
      memoryStore = {
        unreservedTickets: Array.isArray(parsed.unreservedTickets) ? parsed.unreservedTickets : [],
        circularJourneys: Array.isArray(parsed.circularJourneys) ? parsed.circularJourneys : [],
        foodOrders: Array.isArray(parsed.foodOrders) ? parsed.foodOrders : [],
        seatExchanges:
          Array.isArray(parsed.seatExchanges) && parsed.seatExchanges.length > 0
            ? parsed.seatExchanges
            : [...INITIAL_ANONYMOUS_EXCHANGES],
        destinationAlarms: Array.isArray(parsed.destinationAlarms) ? parsed.destinationAlarms : [],
        tatkalQueue: Array.isArray(parsed.tatkalQueue) ? parsed.tatkalQueue : [],
      };
      return memoryStore;
    } catch {
      // Fallback re-seed
    }
  }
  memoryStore = {
    unreservedTickets: [],
    circularJourneys: [],
    foodOrders: [],
    seatExchanges: [...INITIAL_ANONYMOUS_EXCHANGES],
    destinationAlarms: [],
    tatkalQueue: [],
  };
  saveStore(memoryStore);
  return memoryStore;
}

function saveStore(data: FeaturesSnapshot): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FEATURES_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, FEATURES_FILE);
}

function sanitizeExchange(doc: SeatExchangeDoc, currentUserId?: string): PublicSeatExchangeView {
  return {
    id: doc.id,
    exchangeCode: doc.exchangeCode,
    trainNumber: doc.trainNumber,
    trainName: doc.trainName,
    journeyDate: doc.journeyDate,
    classCode: doc.classCode,
    currentCoach: doc.currentCoach,
    currentSeat: doc.currentSeat,
    currentBerth: doc.currentBerth,
    preferredCoach: doc.preferredCoach,
    preferredSeat: doc.preferredSeat,
    preferredBerth: doc.preferredBerth,
    note: doc.note,
    status: doc.status,
    matchedCoach: doc.matchedCoach,
    matchedSeat: doc.matchedSeat,
    requesterApproved: doc.requesterApproved,
    partnerApproved: doc.partnerApproved,
    isMine: Boolean(currentUserId && doc.requesterUserId === currentUserId),
    isMatchedWithMe: Boolean(currentUserId && doc.matchedUserId === currentUserId),
    createdAt: doc.createdAt,
  };
}

export const featuresStore = {
  // Unreserved Tickets
  async createUnreservedTicket(doc: Omit<UnreservedTicketDoc, 'id' | 'ticketCode' | 'createdAt' | 'status'>): Promise<UnreservedTicketDoc> {
    return withLock(async () => {
      const db = loadStore();
      const entry: UnreservedTicketDoc = {
        ...doc,
        id: generateId('uts'),
        ticketCode: `UTS${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      };
      db.unreservedTickets.unshift(entry);
      saveStore(db);
      return entry;
    });
  },
  async listUnreservedByUser(userId: string): Promise<UnreservedTicketDoc[]> {
    const db = loadStore();
    return db.unreservedTickets.filter((t) => t.userId === userId);
  },

  // Circular Journeys
  async createCircularJourney(doc: Omit<CircularJourneyDoc, 'id' | 'passCode' | 'createdAt' | 'status'>): Promise<CircularJourneyDoc> {
    return withLock(async () => {
      const db = loadStore();
      const entry: CircularJourneyDoc = {
        ...doc,
        id: generateId('cir'),
        passCode: `CIR${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      };
      db.circularJourneys.unshift(entry);
      saveStore(db);
      return entry;
    });
  },
  async listCircularByUser(userId: string): Promise<CircularJourneyDoc[]> {
    const db = loadStore();
    return db.circularJourneys.filter((c) => c.userId === userId);
  },

  // Food Delivery
  listFoodVendors(stationCode?: string): FoodVendorDoc[] {
    if (!stationCode) return DEMO_FOOD_VENDORS;
    const upper = stationCode.trim().toUpperCase();
    return DEMO_FOOD_VENDORS.filter((v) => v.stationCode === upper);
  },
  findFoodVendor(vendorId: string): FoodVendorDoc | undefined {
    return DEMO_FOOD_VENDORS.find((v) => v.id === vendorId);
  },
  async createFoodOrder(doc: Omit<FoodOrderDoc, 'id' | 'orderCode' | 'status' | 'createdAt' | 'updatedAt'>): Promise<FoodOrderDoc> {
    return withLock(async () => {
      const db = loadStore();
      const now = new Date().toISOString();
      const entry: FoodOrderDoc = {
        ...doc,
        id: generateId('fod'),
        orderCode: `RF${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        status: 'PLACED',
        createdAt: now,
        updatedAt: now,
      };
      db.foodOrders.unshift(entry);
      saveStore(db);
      return entry;
    });
  },
  async listFoodOrdersByUser(userId: string): Promise<FoodOrderDoc[]> {
    const db = loadStore();
    return db.foodOrders.filter((o) => o.userId === userId);
  },
  async advanceFoodOrderStatus(orderId: string, userId: string, nextStatus: FoodOrderDoc['status']): Promise<FoodOrderDoc | null> {
    return withLock(async () => {
      const db = loadStore();
      const idx = db.foodOrders.findIndex((o) => o.id === orderId && o.userId === userId);
      if (idx === -1) return null;
      db.foodOrders[idx] = {
        ...db.foodOrders[idx],
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      saveStore(db);
      return db.foodOrders[idx];
    });
  },

  // Anonymous Seat Exchange (STRICT PRIVACY PROJECTION)
  listExchanges(currentUserId?: string, trainNumber?: string): PublicSeatExchangeView[] {
    const db = loadStore();
    const filtered = trainNumber
      ? db.seatExchanges.filter((e) => e.trainNumber === trainNumber.trim())
      : db.seatExchanges;
    return filtered.map((e) => sanitizeExchange(e, currentUserId));
  },
  async createExchange(params: {
    requesterUserId: string;
    trainNumber: string;
    trainName: string;
    journeyDate: string;
    classCode: SeatExchangeDoc['classCode'];
    currentCoach: string;
    currentSeat: string;
    currentBerth: string;
    preferredCoach: string;
    preferredSeat: string;
    preferredBerth: string;
    note?: string;
  }): Promise<PublicSeatExchangeView | { error: string }> {
    return withLock(async () => {
      const db = loadStore();
      const dup = db.seatExchanges.find(
        (e) =>
          e.status !== 'REJECTED' &&
          e.trainNumber === params.trainNumber &&
          e.journeyDate === params.journeyDate &&
          e.currentCoach.toUpperCase() === params.currentCoach.toUpperCase() &&
          e.currentSeat.toUpperCase() === params.currentSeat.toUpperCase()
      );
      if (dup) {
        return { error: 'An active exchange listing already exists for this coach and seat on that date.' };
      }
      const now = new Date().toISOString();
      const entry: SeatExchangeDoc = {
        ...params,
        id: generateId('exc'),
        exchangeCode: `EX-${Math.floor(1000 + Math.random() * 9000)}`,
        currentCoach: params.currentCoach.toUpperCase(),
        currentSeat: params.currentSeat.toUpperCase(),
        preferredCoach: params.preferredCoach.toUpperCase(),
        status: 'OPEN',
        requesterApproved: true,
        partnerApproved: false,
        createdAt: now,
        updatedAt: now,
      };
      db.seatExchanges.unshift(entry);
      saveStore(db);
      return sanitizeExchange(entry, params.requesterUserId);
    });
  },
  async respondExchange(params: {
    id: string;
    userId: string;
    action: 'REQUEST_SWAP' | 'CONFIRM' | 'REJECT';
    partnerCoach?: string;
    partnerSeat?: string;
  }): Promise<PublicSeatExchangeView | { error: string }> {
    return withLock(async () => {
      const db = loadStore();
      const idx = db.seatExchanges.findIndex((e) => e.id === params.id);
      if (idx === -1) return { error: 'Seat exchange listing not found.' };
      const cur = db.seatExchanges[idx];
      const now = new Date().toISOString();

      if (params.action === 'REJECT') {
        if (cur.requesterUserId !== params.userId && cur.matchedUserId !== params.userId) {
          return { error: 'You are not authorized to decline this listing.' };
        }
        db.seatExchanges[idx] = { ...cur, status: 'REJECTED', updatedAt: now };
        saveStore(db);
        return sanitizeExchange(db.seatExchanges[idx], params.userId);
      }

      if (params.action === 'REQUEST_SWAP') {
        if (cur.requesterUserId === params.userId) {
          return { error: 'You cannot swap with your own seat listing.' };
        }
        if (cur.status !== 'OPEN') {
          return { error: 'This exchange request is no longer open.' };
        }
        if (!params.partnerCoach || !params.partnerSeat) {
          return { error: 'Please provide your coach and seat number.' };
        }
        db.seatExchanges[idx] = {
          ...cur,
          status: 'PENDING_CONFIRMATION',
          matchedUserId: params.userId,
          matchedCoach: params.partnerCoach.toUpperCase(),
          matchedSeat: params.partnerSeat.toUpperCase(),
          partnerApproved: true,
          updatedAt: now,
        };
        saveStore(db);
        return sanitizeExchange(db.seatExchanges[idx], params.userId);
      }

      // CONFIRM — requires BOTH passengers to agree explicitly
      if (cur.status !== 'PENDING_CONFIRMATION') {
        return { error: 'This swap is not awaiting confirmation.' };
      }
      if (cur.requesterUserId === params.userId) {
        cur.requesterApproved = true;
      } else if (cur.matchedUserId === params.userId) {
        cur.partnerApproved = true;
      } else {
        return { error: 'Only participating passengers can confirm this seat swap.' };
      }
      cur.status = cur.requesterApproved && cur.partnerApproved ? 'CONFIRMED' : 'PENDING_CONFIRMATION';
      cur.updatedAt = now;
      db.seatExchanges[idx] = cur;
      saveStore(db);
      return sanitizeExchange(cur, params.userId);
    });
  },

  // Destination Alarms
  async createAlarm(doc: Omit<DestinationAlarmDoc, 'id' | 'preAlertSent' | 'arrivalAlertSent' | 'active' | 'createdAt'>): Promise<DestinationAlarmDoc> {
    return withLock(async () => {
      const db = loadStore();
      const entry: DestinationAlarmDoc = {
        ...doc,
        id: generateId('alm'),
        preAlertSent: false,
        arrivalAlertSent: false,
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.destinationAlarms.unshift(entry);
      saveStore(db);
      return entry;
    });
  },
  async listAlarmsByUser(userId: string): Promise<DestinationAlarmDoc[]> {
    const db = loadStore();
    return db.destinationAlarms.filter((a) => a.userId === userId);
  },
  async updateAlarm(id: string, userId: string, patch: Partial<Pick<DestinationAlarmDoc, 'active' | 'pushEnabled' | 'soundEnabled' | 'alertBeforeMinutes' | 'preAlertSent' | 'arrivalAlertSent'>>): Promise<DestinationAlarmDoc | null> {
    return withLock(async () => {
      const db = loadStore();
      const idx = db.destinationAlarms.findIndex((a) => a.id === id && a.userId === userId);
      if (idx === -1) return null;
      db.destinationAlarms[idx] = { ...db.destinationAlarms[idx], ...patch };
      saveStore(db);
      return db.destinationAlarms[idx];
    });
  },
  async deleteAlarm(id: string, userId: string): Promise<boolean> {
    return withLock(async () => {
      const db = loadStore();
      const before = db.destinationAlarms.length;
      db.destinationAlarms = db.destinationAlarms.filter((a) => !(a.id === id && a.userId === userId));
      if (db.destinationAlarms.length === before) return false;
      saveStore(db);
      return true;
    });
  },

  // Tatkal Virtual Queue
  async joinTatkalQueue(params: {
    userId: string;
    trainId: string;
    trainNumber: string;
    trainName: string;
    sourceCode: string;
    destinationCode: string;
    journeyDate: string;
    classCode: TatkalQueueEntryDoc['classCode'];
    passengerCount: number;
  }): Promise<TatkalQueueEntryDoc | { error: string }> {
    return withLock(async () => {
      const db = loadStore();
      // Duplicate prevention: one active token per user+train+date
      const existing = db.tatkalQueue.find(
        (q) =>
          q.userId === params.userId &&
          q.trainId === params.trainId &&
          q.journeyDate === params.journeyDate &&
          (q.status === 'WAITING' || q.status === 'READY')
      );
      if (existing) return existing;

      const initialPosition = Math.floor(8 + Math.random() * 14);
      const waitMs = 14_000; // fast interactive demo queue progression (~14s to reach turn)
      const nowMs = Date.now();
      const entry: TatkalQueueEntryDoc = {
        ...params,
        id: generateId('tkl'),
        token: `TK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        initialPosition,
        joinedAt: new Date(nowMs).toISOString(),
        readyAt: new Date(nowMs + waitMs).toISOString(),
        status: 'WAITING',
      };
      db.tatkalQueue.unshift(entry);
      saveStore(db);
      return entry;
    });
  },
  async getTatkalToken(id: string, userId: string): Promise<TatkalQueueEntryDoc | null> {
    return withLock(async () => {
      const db = loadStore();
      const idx = db.tatkalQueue.findIndex((q) => q.id === id && q.userId === userId);
      if (idx === -1) return null;
      const entry = db.tatkalQueue[idx];
      if (entry.status === 'WAITING' && Date.now() >= new Date(entry.readyAt).getTime()) {
        db.tatkalQueue[idx] = { ...entry, status: 'READY' };
        saveStore(db);
        return db.tatkalQueue[idx];
      }
      return entry;
    });
  },
  async listTatkalByUser(userId: string): Promise<TatkalQueueEntryDoc[]> {
    const db = loadStore();
    return db.tatkalQueue.filter((q) => q.userId === userId);
  },
  async confirmTatkalToken(id: string, userId: string, totalFare: number): Promise<TatkalQueueEntryDoc | { error: string }> {
    return withLock(async () => {
      const db = loadStore();
      const idx = db.tatkalQueue.findIndex((q) => q.id === id && q.userId === userId);
      if (idx === -1) return { error: 'Queue token not found.' };
      const entry = db.tatkalQueue[idx];
      if (entry.status === 'CONFIRMED') return entry;
      if (Date.now() < new Date(entry.readyAt).getTime()) {
        return { error: 'Your queue turn has not arrived yet. Please wait for your slot.' };
      }
      const pnr = `RT${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const payRef = `PAY${Date.now().toString(36).toUpperCase()}`;
      db.tatkalQueue[idx] = {
        ...entry,
        status: 'CONFIRMED',
        confirmedPnr: pnr,
        paymentRef: payRef,
        totalFare,
      };
      saveStore(db);
      return db.tatkalQueue[idx];
    });
  },
};
