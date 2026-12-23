import type { Request, Response } from 'express';
import { store } from '../services/store.ts';
import {
  buildAvailabilityCalendar,
  buildCoachSeatLayout,
  calculateClassFare,
  calculateDetailedFareBreakdown,
  calculateDurationMinutes,
  computeAvailabilitySnapshot,
  isValidFutureOrTodayDate,
  normalizeQuota,
  parseTimeToMinutes,
} from '../services/helpers.ts';
import { attachRecommendations } from '../services/recommendation.ts';
import type { CoachClassCode, TrainSearchResult } from '../types.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { POPULAR_CORRIDORS } from '../seed/demoData.ts';

export async function listStations(_req: Request, res: Response): Promise<void> {
  const stations = await store.listStations();
  res.json({ stations, popularCorridors: POPULAR_CORRIDORS, isDemoData: true });
}

export async function searchTrains(req: Request, res: Response): Promise<void> {
  const source = String(req.query.source || '').trim().toUpperCase();
  const destination = String(req.query.destination || '').trim().toUpperCase();
  const dateStr = String(req.query.date || '').trim() || new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const classFilter = String(req.query.classCode || '').trim().toUpperCase();
  const quota = normalizeQuota(String(req.query.quota || 'GENERAL'));
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  const maxDuration = req.query.maxDuration ? Number(req.query.maxDuration) : undefined;
  const trainTypeFilter = String(req.query.trainType || '').trim().toLowerCase();
  const timeWindow = String(req.query.timeWindow || '').trim().toLowerCase(); // morning | afternoon | evening | night
  const arrivalWindow = String(req.query.arrivalWindow || '').trim().toLowerCase();
  const onlyAvailable = String(req.query.onlyAvailable || '') === 'true';
  const sortBy = String(req.query.sortBy || 'recommended').trim().toLowerCase();
  const nowIso = new Date().toISOString();

  if (!source || !destination) {
    res.status(400).json({ error: 'Please select both source and destination stations.' });
    return;
  }
  if (source === destination) {
    res.status(400).json({ error: 'Source and destination stations must be different.' });
    return;
  }
  if (!isValidFutureOrTodayDate(dateStr)) {
    res.status(400).json({ error: 'Please select today or a future journey date.' });
    return;
  }

  const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  const allTrains = await store.listTrains(false);
  const results: TrainSearchResult[] = [];

  for (const train of allTrains) {
    if (!train.daysOfWeek.includes(dayOfWeek)) continue;
    const srcIdx = train.stops.findIndex((s) => s.stationCode === source);
    const dstIdx = train.stops.findIndex((s) => s.stationCode === destination);
    if (srcIdx === -1 || dstIdx === -1 || srcIdx >= dstIdx) continue;

    const srcStop = train.stops[srcIdx];
    const dstStop = train.stops[dstIdx];
    const distanceKm = Math.max(50, dstStop.distanceKm - srcStop.distanceKm);
    const durationMinutes = calculateDurationMinutes(
      srcStop.departureTime,
      srcStop.dayOffset,
      dstStop.arrivalTime,
      dstStop.dayOffset
    );

    if (trainTypeFilter && trainTypeFilter !== 'all' && train.type.toLowerCase() !== trainTypeFilter) continue;

    const classSummaries = [];
    for (const coach of train.coaches) {
      if (classFilter && classFilter !== 'ALL' && coach.classCode !== classFilter) continue;
      const fareBreakdown = calculateDetailedFareBreakdown(coach, train.type, distanceKm, quota);
      const fare = fareBreakdown.totalPerAdult;
      const totalSeats = coach.coachesCount * coach.seatsPerCoach;
      const invState = await store.getBookedAndHeldSeats(train.id, dateStr, coach.classCode);
      const unavailableSet = new Set([...invState.bookedSeats, ...invState.heldByOthers, ...invState.heldByMe]);
      const availableSeats = Math.max(0, totalSeats - unavailableSet.size);
      const availability = computeAvailabilitySnapshot(train.id, dateStr, coach.classCode, totalSeats, availableSeats, quota);
      const availabilityCalendar = buildAvailabilityCalendar(train.id, dateStr, coach.classCode, totalSeats, availableSeats, quota);

      if (onlyAvailable && availability.status !== 'AVAILABLE') continue;

      classSummaries.push({
        classCode: coach.classCode,
        label: coach.label,
        fare,
        fareBreakdown,
        totalSeats,
        availableSeats: availability.status === 'AVAILABLE' ? availability.availableCount : availableSeats,
        availability,
        availabilityCalendar,
        amenities: coach.amenities,
        layoutType: coach.layoutType,
      });
    }

    if (classSummaries.length === 0) continue;

    const lowestFare = Math.min(...classSummaries.map((c) => c.fare));
    const totalAvailableSeats = classSummaries.reduce(
      (acc, c) => acc + (c.availability.status === 'AVAILABLE' ? c.availability.availableCount : 0),
      0
    );

    // Price & duration filters
    if (typeof maxPrice === 'number' && !Number.isNaN(maxPrice) && lowestFare > maxPrice) continue;
    if (typeof maxDuration === 'number' && !Number.isNaN(maxDuration) && durationMinutes > maxDuration) continue;

    // Departure window filter
    const depMins = parseTimeToMinutes(srcStop.departureTime);
    if (timeWindow === 'morning' && !(depMins >= 300 && depMins < 720)) continue;
    if (timeWindow === 'afternoon' && !(depMins >= 720 && depMins < 1020)) continue;
    if (timeWindow === 'evening' && !(depMins >= 1020 && depMins < 1260)) continue;
    if (timeWindow === 'night' && !(depMins >= 1260 || depMins < 300)) continue;

    // Arrival window filter
    const arrMins = parseTimeToMinutes(dstStop.arrivalTime);
    if (arrivalWindow === 'morning' && !(arrMins >= 300 && arrMins < 720)) continue;
    if (arrivalWindow === 'afternoon' && !(arrMins >= 720 && arrMins < 1020)) continue;
    if (arrivalWindow === 'evening' && !(arrMins >= 1020 && arrMins < 1260)) continue;
    if (arrivalWindow === 'night' && !(arrMins >= 1260 || arrMins < 300)) continue;

    const coachComposition: string[] = ['ENG', 'EOG'];
    const amenitySet = new Set<string>();
    for (const c of train.coaches) {
      c.coachPrefixes.forEach((p) => coachComposition.push(p));
      c.amenities.forEach((a) => amenitySet.add(a));
    }
    const pantryAvailable =
      train.type === 'High-Speed Express' || train.type === 'Superfast' || train.type === 'Overnight Mail';
    if (pantryAvailable) {
      coachComposition.splice(Math.max(2, Math.floor(coachComposition.length / 2)), 0, 'PC');
      amenitySet.add('Pantry Car');
    }
    coachComposition.push('GS', 'SLR');
    amenitySet.add('Wheelchair Assistance');
    amenitySet.add('Bio-Vacuum Toilets');
    amenitySet.add('Onboard Charging Points');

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
      sourceCode: srcStop.stationCode,
      sourceName: srcStop.stationName,
      sourceCity: srcStop.city,
      destinationCode: dstStop.stationCode,
      destinationName: dstStop.stationName,
      destinationCity: dstStop.city,
      departureTime: srcStop.departureTime,
      arrivalTime: dstStop.arrivalTime,
      arrivalDayOffset: dstStop.dayOffset - srcStop.dayOffset,
      durationMinutes,
      distanceKm,
      stopsCount: dstIdx - srcIdx - 1,
      runningStatus: 'On Time (Demo Schedule)',
      quota,
      lastUpdated: nowIso,
      classSummaries,
      lowestFare,
      totalAvailableSeats,
      recommendationTags: [],
      isDemoData: true,
      stops: train.stops,
      coachComposition,
      pantryAvailable,
      facilities: Array.from(amenitySet),
      frequencyLabel,
    });
  }

  const enriched = attachRecommendations(results);

  // Apply sorting
  enriched.sort((a, b) => {
    switch (sortBy) {
      case 'price_asc':
        return a.lowestFare - b.lowestFare;
      case 'price_desc':
        return b.lowestFare - a.lowestFare;
      case 'duration':
        return a.durationMinutes - b.durationMinutes;
      case 'departure':
        return parseTimeToMinutes(a.departureTime) - parseTimeToMinutes(b.departureTime);
      case 'arrival':
        return parseTimeToMinutes(a.arrivalTime) - parseTimeToMinutes(b.arrivalTime);
      case 'availability':
        return b.totalAvailableSeats - a.totalAvailableSeats;
      default: {
        const score = (x: TrainSearchResult) =>
          (x.recommendationTags.includes('Best Value') ? 3 : 0) +
          (x.recommendationTags.includes('Fastest') ? 2 : 0) +
          (x.recommendationTags.includes('Cheapest') ? 1 : 0);
        return score(b) - score(a) || a.durationMinutes - b.durationMinutes;
      }
    }
  });

  const recommendations = {
    cheapest: enriched.find((t) => t.recommendationTags.includes('Cheapest')) || null,
    fastest: enriched.find((t) => t.recommendationTags.includes('Fastest')) || null,
    bestValue: enriched.find((t) => t.recommendationTags.includes('Best Value')) || null,
  };

  res.json({
    results: enriched,
    recommendations,
    query: { source, destination, date: dateStr },
    isDemoData: true,
  });
}

export async function getTrainById(req: Request, res: Response): Promise<void> {
  const train = await store.findTrainById(req.params.id);
  if (!train) {
    res.status(404).json({ error: 'Train not found.' });
    return;
  }
  res.json({ train, isDemoData: true });
}

export async function getCoachSeatMap(req: AuthenticatedRequest, res: Response): Promise<void> {
  const trainId = req.params.id;
  const classCode = String(req.query.classCode || '').trim().toUpperCase() as CoachClassCode;
  const dateStr = String(req.query.date || '').trim();
  const source = String(req.query.source || '').trim().toUpperCase();
  const destination = String(req.query.destination || '').trim().toUpperCase();

  const train = await store.findTrainById(trainId);
  if (!train || !train.active) {
    res.status(404).json({ error: 'Train service not found or currently inactive.' });
    return;
  }
  if (!isValidFutureOrTodayDate(dateStr)) {
    res.status(400).json({ error: 'Please select a valid journey date.' });
    return;
  }
  const coach = train.coaches.find((c) => c.classCode === classCode);
  if (!coach) {
    res.status(404).json({ error: 'Selected coach class is not available on this train.' });
    return;
  }

  const quota = normalizeQuota(String(req.query.quota || 'GENERAL'));
  const srcStop = train.stops.find((s) => s.stationCode === source) || train.stops[0];
  const dstStop = train.stops.find((s) => s.stationCode === destination) || train.stops[train.stops.length - 1];
  const distanceKm = Math.max(50, dstStop.distanceKm - srcStop.distanceKm);
  const fareBreakdown = calculateDetailedFareBreakdown(coach, train.type, distanceKm, quota);
  const farePerSeat = fareBreakdown.baseFare;

  const { bookedSeats, heldByOthers, heldByMe, holdExpiresAt } = await store.getBookedAndHeldSeats(
    train.id,
    dateStr,
    coach.classCode,
    req.user?.id
  );
  const bookedSet = new Set(bookedSeats);
  const heldSet = new Set(heldByOthers);
  const heldByMeSet = new Set(heldByMe);

  const coachesLayout = coach.coachPrefixes.map((prefix) => {
    const seats = buildCoachSeatLayout(coach, prefix, bookedSet, heldSet, heldByMeSet);
    const availableCount = seats.filter((s) => s.status === 'AVAILABLE' || s.status === 'HELD_BY_ME').length;
    return {
      coachName: prefix,
      availableCount,
      seats,
    };
  });

  const totalSeats = coach.coachesCount * coach.seatsPerCoach;
  const openCount = coachesLayout.reduce((acc, c) => acc + c.availableCount, 0);
  const availability = computeAvailabilitySnapshot(train.id, dateStr, coach.classCode, totalSeats, openCount, quota);

  res.json({
    trainId: train.id,
    trainNumber: train.trainNumber,
    trainName: train.name,
    journeyDate: dateStr,
    sourceCode: srcStop.stationCode,
    sourceName: srcStop.stationName,
    destinationCode: dstStop.stationCode,
    destinationName: dstStop.stationName,
    departureTime: srcStop.departureTime,
    arrivalTime: dstStop.arrivalTime,
    distanceKm,
    classCode: coach.classCode,
    classLabel: coach.label,
    layoutType: coach.layoutType,
    amenities: coach.amenities,
    farePerSeat,
    fareBreakdown,
    availability,
    quota,
    totalSeats,
    availableSeats: openCount,
    heldByMe,
    holdExpiresAt,
    coaches: coachesLayout,
  });
}

export async function listFeaturedRoutes(_req: Request, res: Response): Promise<void> {
  const trains = await store.listTrains(false);
  const stations = await store.listStations();
  const stationMap = new Map(stations.map((s) => [s.code, s]));

  const routes = POPULAR_CORRIDORS.map((c) => {
    const matching = trains.filter((t) => {
      const si = t.stops.findIndex((s) => s.stationCode === c.source);
      const di = t.stops.findIndex((s) => s.stationCode === c.destination);
      return si !== -1 && di !== -1 && si < di;
    });

    let lowestFare = c.fromFare;
    let fastestMins = 9999;
    for (const t of matching) {
      const src = t.stops.find((s) => s.stationCode === c.source)!;
      const dst = t.stops.find((s) => s.stationCode === c.destination)!;
      const dist = Math.max(50, dst.distanceKm - src.distanceKm);
      const dur = calculateDurationMinutes(src.departureTime, src.dayOffset, dst.arrivalTime, dst.dayOffset);
      if (dur < fastestMins) fastestMins = dur;
      for (const coach of t.coaches) {
        const fare = calculateClassFare(coach, dist);
        if (fare < lowestFare) lowestFare = fare;
      }
    }

    return {
      sourceCode: c.source,
      sourceCity: stationMap.get(c.source)?.city || c.source,
      destinationCode: c.destination,
      destinationCity: stationMap.get(c.destination)?.city || c.destination,
      distanceKm: c.distanceKm,
      trainsCount: matching.length,
      fromFare: lowestFare,
      fastestMinutes: fastestMins === 9999 ? 0 : fastestMins,
    };
  });

  res.json({ routes, isDemoData: true });
}
