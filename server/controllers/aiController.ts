import type { Response } from 'express';
import { z } from 'zod';
import { getGeminiClient } from '../services/geminiClient.ts';
import { store } from '../services/store.ts';
import {
  buildAvailabilityCalendar,
  calculateDetailedFareBreakdown,
  calculateDurationMinutes,
  computeAvailabilitySnapshot,
  getJourneyStatus,
} from '../services/helpers.ts';
import { attachRecommendations } from '../services/recommendation.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import type { CoachClassCode, TrainSearchResult } from '../types.ts';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a message.').max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1500),
      })
    )
    .max(10)
    .optional()
    .default([]),
});

interface SuggestedAction {
  label: string;
  to: string;
}

const RAILRESERVE_TOOLS = [
  {
    type: 'function' as const,
    name: 'searchTrains',
    description:
      'Search real RailReserve demo network trains between two stations (accepts station codes like NDLS, MMCT, SBC, MAS, or city names like Delhi, Mumbai, Bengaluru, Chennai). Returns fares, durations, seat availability, and Cheapest/Fastest/Best Value tags.',
    parameters: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'Origin city name or station code (e.g. NDLS or New Delhi).' },
        destination: { type: 'string', description: 'Destination city name or station code (e.g. MMCT or Mumbai).' },
        date: { type: 'string', description: 'Optional journey date in YYYY-MM-DD format. Defaults to tomorrow.' },
        classCode: { type: 'string', description: 'Optional coach class code: 1A, 2A, 3A, EC, CC, or SL.' },
      },
      required: ['source', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'checkSeatAvailability',
    description: 'Check real available seat counts by coach class for a specific train number or train name on a given date.',
    parameters: {
      type: 'object',
      properties: {
        trainQuery: { type: 'string', description: 'Train number (e.g. 12952) or train name.' },
        date: { type: 'string', description: 'Journey date YYYY-MM-DD (defaults to tomorrow).' },
      },
      required: ['trainQuery'],
    },
  },
  {
    type: 'function' as const,
    name: 'lookupPnrStatus',
    description: 'Look up non-PII public reservation status for a RailReserve PNR number starting with RR.',
    parameters: {
      type: 'object',
      properties: {
        pnr: { type: 'string', description: 'RailReserve PNR code such as RR8K4P2M9X.' },
      },
      required: ['pnr'],
    },
  },
  {
    type: 'function' as const,
    name: 'getMyBookings',
    description: 'Retrieve booking history and journey details for the currently signed-in customer account.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'listNetworkStations',
    description: 'Return all available stations and codes in the RailReserve demo network.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

async function resolveStationCode(query: string): Promise<string | null> {
  const clean = query.trim().toUpperCase();
  const stations = await store.listStations();
  const exact = stations.find((s) => s.code === clean);
  if (exact) return exact.code;
  const lower = query.trim().toLowerCase();
  const byCity = stations.find(
    (s) =>
      s.city.toLowerCase().includes(lower) ||
      s.name.toLowerCase().includes(lower) ||
      lower.includes(s.city.toLowerCase())
  );
  return byCity?.code || null;
}

async function runSearchTrainsTool(
  args: { source?: string; destination?: string; date?: string; classCode?: string },
  actions: SuggestedAction[]
) {
  const srcCode = await resolveStationCode(args.source || '');
  const dstCode = await resolveStationCode(args.destination || '');
  const dateStr =
    args.date && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
      ? args.date
      : new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  if (!srcCode || !dstCode) {
    const stations = await store.listStations();
    return {
      error: 'One or both stations were not found in the RailReserve demo network.',
      availableStations: stations.map((s) => `${s.city} (${s.code})`),
    };
  }
  if (srcCode === dstCode) {
    return { error: 'Origin and destination must be different stations.' };
  }

  const trains = await store.listTrains(false);
  const classFilter = (args.classCode || '').trim().toUpperCase();
  const results: TrainSearchResult[] = [];

  for (const train of trains) {
    const si = train.stops.findIndex((s) => s.stationCode === srcCode);
    const di = train.stops.findIndex((s) => s.stationCode === dstCode);
    if (si === -1 || di === -1 || si >= di) continue;
    const src = train.stops[si];
    const dst = train.stops[di];
    const distanceKm = Math.max(50, dst.distanceKm - src.distanceKm);
    const durationMinutes = calculateDurationMinutes(
      src.departureTime,
      src.dayOffset,
      dst.arrivalTime,
      dst.dayOffset
    );
    const nowIso = new Date().toISOString();
    const classSummaries = [];
    for (const coach of train.coaches) {
      if (classFilter && classFilter !== 'ALL' && coach.classCode !== classFilter) continue;
      const inv = await store.getBookedAndHeldSeats(train.id, dateStr, coach.classCode);
      const totalSeats = coach.coachesCount * coach.seatsPerCoach;
      const unavail = new Set([...inv.bookedSeats, ...inv.heldByOthers, ...inv.heldByMe]).size;
      const openCount = Math.max(0, totalSeats - unavail);
      const fareBreakdown = calculateDetailedFareBreakdown(coach, train.type, distanceKm, 'GENERAL');
      const availability = computeAvailabilitySnapshot(train.id, dateStr, coach.classCode, totalSeats, openCount, 'GENERAL');
      const availabilityCalendar = buildAvailabilityCalendar(train.id, dateStr, coach.classCode, totalSeats, openCount, 'GENERAL');
      classSummaries.push({
        classCode: coach.classCode,
        label: coach.label,
        fare: fareBreakdown.totalPerAdult,
        fareBreakdown,
        totalSeats,
        availableSeats: availability.status === 'AVAILABLE' ? availability.availableCount : openCount,
        availability,
        availabilityCalendar,
        amenities: coach.amenities,
        layoutType: coach.layoutType,
      });
    }
    if (classSummaries.length === 0) continue;
    const coachComposition = ['ENG', 'EOG', ...train.coaches.flatMap((c) => c.coachPrefixes), 'SLR'];
    const pantryAvailable =
      train.type === 'High-Speed Express' || train.type === 'Superfast' || train.type === 'Overnight Mail';
    const facilities = Array.from(
      new Set([
        ...train.coaches.flatMap((c) => c.amenities),
        ...(pantryAvailable ? ['Pantry Car'] : []),
        'Wheelchair Assistance',
      ])
    );
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const frequencyLabel =
      train.daysOfWeek.length === 7
        ? 'Runs Daily'
        : `${train.daysOfWeek.length} days/week (${train.daysOfWeek.map((d) => dayNames[d]).join(', ')})`;

    results.push({
      trainId: train.id,
      trainNumber: train.trainNumber,
      trainName: train.name,
      trainType: train.type,
      imageKey: train.imageKey,
      daysOfWeek: train.daysOfWeek,
      journeyDate: dateStr,
      sourceCode: src.stationCode,
      sourceName: src.stationName,
      sourceCity: src.city,
      destinationCode: dst.stationCode,
      destinationName: dst.stationName,
      destinationCity: dst.city,
      departureTime: src.departureTime,
      arrivalTime: dst.arrivalTime,
      arrivalDayOffset: dst.dayOffset - src.dayOffset,
      durationMinutes,
      distanceKm,
      stopsCount: di - si - 1,
      runningStatus: 'On Time (Demo Schedule)',
      quota: 'GENERAL',
      lastUpdated: nowIso,
      classSummaries,
      lowestFare: Math.min(...classSummaries.map((c) => c.fare)),
      totalAvailableSeats: classSummaries.reduce((acc, c) => acc + c.availableSeats, 0),
      recommendationTags: [],
      isDemoData: true,
      stops: train.stops,
      coachComposition,
      pantryAvailable,
      facilities,
      frequencyLabel,
    });
  }

  const enriched = attachRecommendations(results);
  if (enriched.length > 0) {
    actions.push({
      label: `Open ${srcCode} → ${dstCode} results`,
      to: `/search?source=${srcCode}&destination=${dstCode}&date=${dateStr}`,
    });
  }

  return {
    isDemoData: true,
    corridor: `${srcCode} to ${dstCode}`,
    date: dateStr,
    count: enriched.length,
    trains: enriched.map((t) => ({
      trainNumber: t.trainNumber,
      trainName: t.trainName,
      departure: t.departureTime,
      arrival: t.arrivalTime,
      durationMinutes: t.durationMinutes,
      lowestFareInr: t.lowestFare,
      totalAvailableSeats: t.totalAvailableSeats,
      tags: t.recommendationTags,
      classes: t.classSummaries.map((c) => ({
        classCode: c.classCode,
        fareInr: c.fare,
        availableSeats: c.availableSeats,
      })),
    })),
  };
}

async function runTool(
  name: string,
  args: Record<string, unknown>,
  userId: string | undefined,
  actions: SuggestedAction[]
): Promise<unknown> {
  switch (name) {
    case 'searchTrains':
      return runSearchTrainsTool(
        args as { source?: string; destination?: string; date?: string; classCode?: string },
        actions
      );

    case 'checkSeatAvailability': {
      const q = String(args.trainQuery || '').trim().toLowerCase();
      const dateStr =
        typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
          ? args.date
          : new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const trains = await store.listTrains(false);
      const matched = trains.find(
        (t) => t.trainNumber.toLowerCase() === q || t.name.toLowerCase().includes(q)
      );
      if (!matched) {
        return { error: `No active demo train matched "${args.trainQuery}".` };
      }
      const first = matched.stops[0];
      const last = matched.stops[matched.stops.length - 1];
      const dist = Math.max(50, last.distanceKm - first.distanceKm);
      const classes = [];
      for (const c of matched.coaches) {
        const inv = await store.getBookedAndHeldSeats(matched.id, dateStr, c.classCode as CoachClassCode);
        const total = c.coachesCount * c.seatsPerCoach;
        const used = new Set([...inv.bookedSeats, ...inv.heldByOthers, ...inv.heldByMe]).size;
        classes.push({
          classCode: c.classCode,
          label: c.label,
          fareInr: calculateDetailedFareBreakdown(c, matched.type, dist, 'GENERAL').totalPerAdult,
          availableSeats: Math.max(0, total - used),
          totalSeats: total,
        });
      }
      actions.push({
        label: `Select seats on ${matched.trainNumber}`,
        to: `/book/${matched.id}?date=${dateStr}&source=${first.stationCode}&destination=${last.stationCode}&classCode=${classes[0].classCode}`,
      });
      return {
        isDemoData: true,
        trainNumber: matched.trainNumber,
        trainName: matched.name,
        route: `${first.stationCode} → ${last.stationCode}`,
        date: dateStr,
        classes,
      };
    }

    case 'lookupPnrStatus': {
      const pnr = String(args.pnr || '').trim().toUpperCase();
      const booking = await store.findBookingByPnr(pnr);
      if (!booking) {
        return { found: false, error: `No reservation found for PNR ${pnr}.` };
      }
      actions.push({ label: `Track ${pnr} live (Demo)`, to: `/tracker?pnr=${encodeURIComponent(booking.pnr)}` });
      return {
        found: true,
        isDemoTracking: true,
        pnr: booking.pnr,
        trainNumber: booking.trainNumber,
        trainName: booking.trainName,
        journeyDate: booking.journeyDate,
        route: `${booking.sourceCode} → ${booking.destinationCode}`,
        departureTime: booking.departureTime,
        arrivalTime: booking.arrivalTime,
        classCode: booking.classCode,
        seatCount: booking.seatIds.length,
        bookingStatus: booking.status,
        journeyStatus: getJourneyStatus(booking.journeyDate, booking.status),
      };
    }

    case 'getMyBookings': {
      if (!userId) {
        actions.push({ label: 'Sign In to view bookings', to: '/login?redirect=/dashboard' });
        return {
          authenticated: false,
          message: 'User is not signed in. Invite them to sign in to view personal bookings.',
        };
      }
      const list = await store.listBookingsByUser(userId);
      actions.push({ label: 'Open My Bookings', to: '/dashboard' });
      return {
        authenticated: true,
        count: list.length,
        bookings: list.slice(0, 6).map((b) => ({
          pnr: b.pnr,
          trainNumber: b.trainNumber,
          trainName: b.trainName,
          route: `${b.sourceCode} → ${b.destinationCode}`,
          journeyDate: b.journeyDate,
          departureTime: b.departureTime,
          classCode: b.classCode,
          seats: b.seatIds,
          totalFareInr: b.totalFare,
          status: b.status,
          journeyStatus: getJourneyStatus(b.journeyDate, b.status),
        })),
      };
    }

    case 'listNetworkStations': {
      const stations = await store.listStations();
      return {
        isDemoData: true,
        stations: stations.map((s) => ({ code: s.code, city: s.city, name: s.name })),
      };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

const SYSTEM_INSTRUCTION = `You are RailReserve AI, the friendly, concise railway travel assistant for RailReserve.
Rules you must follow:
1. Ground every train schedule, fare, recommendation (cheapest/fastest/best value), seat availability, and PNR status strictly in the results returned by your tools. NEVER invent train numbers, fares, seat counts, booking confirmations, or live GPS positions.
2. Always remind users briefly when appropriate that RailReserve uses clearly labeled demo railway network data and demo simulated tracking (never claim official IRCTC integration or real satellite train GPS).
3. You can guide users on how to book (Search Trains -> Pick Coach Class -> Select up to 6 seats -> Hold for 6 min -> Enter Passenger Details -> Confirm Booking), cancel eligible bookings (My Bookings -> Cancel), download PDF tickets (My Bookings -> PDF Ticket), check PNR status (PNR Status page), and use Live Tracker (Demo Live Tracking).
4. Keep replies concise, warm, well-structured, and easy to read aloud by browser speech synthesis (avoid long tables or heavy markdown symbols). Use short sentences and plain INR amounts like "₹1,080".
5. Today's date is ${new Date().toISOString().slice(0, 10)}.`;

export async function chatWithAssistant(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
    return;
  }

  let ai;
  try {
    ai = getGeminiClient();
  } catch {
    res.status(503).json({
      error:
        'RailReserve AI is not connected yet because GEMINI_API_KEY is not configured in environment secrets.',
    });
    return;
  }

  const { message, history } = parsed.data;
  const actions: SuggestedAction[] = [];

  // Build stateless conversation input array preserving prior context
  const initialInput: Array<{
    type: 'user_input' | 'model_output' | 'function_result';
    content?: Array<{ type: 'text'; text: string }>;
    call_id?: string;
    name?: string;
    result?: string;
  }> = [];

  for (const h of history.slice(-6)) {
    initialInput.push({
      type: h.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: h.text }],
    });
  }
  initialInput.push({
    type: 'user_input',
    content: [{ type: 'text', text: message }],
  });

  try {
    const turn1 = await ai.interactions.create({
      model: 'gemini-helium',
      input: initialInput as never,
      system_instruction: SYSTEM_INSTRUCTION,
      tools: RAILRESERVE_TOOLS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    let currentSteps = turn1.steps ?? [];
    let finalReply = turn1.output_text || '';
    const collectedInput: unknown[] = [...initialInput, ...currentSteps];

    // Execute up to 2 rounds of function calling cleanly in stateless mode
    for (let round = 0; round < 2; round++) {
      const pendingCalls = currentSteps.filter(
        (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call'
      );
      if (pendingCalls.length === 0) break;

      const resultSteps = await Promise.all(
        pendingCalls.map(async (call) => {
          const out = await runTool(
            call.name,
            (call.arguments as Record<string, unknown>) || {},
            req.user?.id,
            actions
          );
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(out),
          };
        })
      );

      collectedInput.push(...resultSteps);

      const nextTurn = await ai.interactions.create({
        model: 'gemini-helium',
        input: collectedInput as never,
        system_instruction: SYSTEM_INSTRUCTION,
        tools: RAILRESERVE_TOOLS,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      currentSteps = nextTurn.steps ?? [];
      collectedInput.push(...currentSteps);
      finalReply = nextTurn.output_text || finalReply;
    }

    // Deduplicate quick actions
    const seen = new Set<string>();
    const uniqueActions = actions.filter((a) => {
      if (seen.has(a.to)) return false;
      seen.add(a.to);
      return true;
    }).slice(0, 3);

    res.json({
      reply: finalReply.trim() || 'I checked RailReserve for you, but could not generate a response. Please rephrase your question.',
      actions: uniqueActions,
      model: 'gemini-helium',
    });
  } catch (err) {
    const msg = (err as Error)?.message || 'Upstream AI service error';
    console.error('[RailReserve AI Error]', msg);
    if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      res.status(503).json({
        error: 'Unable to reach RailReserve AI. Please verify the Gemini API key in Settings > Secrets.',
      });
      return;
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      res.status(429).json({
        error: 'RailReserve AI is temporarily busy (quota limit reached). Please try again shortly.',
      });
      return;
    }
    res.status(502).json({
      error: 'RailReserve AI encountered a temporary error while responding. Please try again.',
    });
  }
}
