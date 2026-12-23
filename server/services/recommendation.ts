import type { TrainSearchResult } from '../types.ts';

export function attachRecommendations(results: TrainSearchResult[]): TrainSearchResult[] {
  if (results.length === 0) return results;

  const minFare = Math.min(...results.map((r) => r.lowestFare));
  const maxFare = Math.max(...results.map((r) => r.lowestFare));
  const minDur = Math.min(...results.map((r) => r.durationMinutes));
  const maxDur = Math.max(...results.map((r) => r.durationMinutes));

  const fareRange = Math.max(1, maxFare - minFare);
  const durRange = Math.max(1, maxDur - minDur);

  let bestIdx = 0;
  let bestScore = -Infinity;

  const scored = results.map((r, idx) => {
    const fareNorm = 1 - (r.lowestFare - minFare) / fareRange;
    const speedNorm = 1 - (r.durationMinutes - minDur) / durRange;
    const availNorm = Math.min(1, r.totalAvailableSeats / 60);
    const score = speedNorm * 0.42 + fareNorm * 0.38 + availNorm * 0.2;
    if (score > bestScore && r.totalAvailableSeats > 0) {
      bestScore = score;
      bestIdx = idx;
    }
    return { r, idx };
  });

  const cheapestId = results.find((r) => r.lowestFare === minFare)?.trainId;
  const fastestId = results.find((r) => r.durationMinutes === minDur)?.trainId;
  const bestId = results[bestIdx]?.trainId;

  return scored.map(({ r }) => {
    const tags: TrainSearchResult['recommendationTags'] = [];
    if (r.trainId === cheapestId) tags.push('Cheapest');
    if (r.trainId === fastestId) tags.push('Fastest');
    if (r.trainId === bestId && (!tags.includes('Cheapest') || !tags.includes('Fastest') || results.length > 1)) {
      tags.push('Best Value');
    }
    return { ...r, recommendationTags: tags };
  });
}
