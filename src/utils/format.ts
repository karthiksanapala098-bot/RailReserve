export const IMAGE_ASSETS: Record<'hero' | 'coastal' | 'terminal' | 'executive' | 'sleeper', string> = {
  hero: '/src/assets/images/hero_express_train_1798008747862.jpg',
  coastal: '/src/assets/images/route_coastal_corridor_1798008748510.jpg',
  terminal: '/src/assets/images/route_metropolitan_terminal_1798008956256.jpg',
  executive: '/src/assets/images/coach_executive_cabin_1798008750742.jpg',
  sleeper: '/src/assets/images/coach_sleeper_berth_1798008749994.jpg',
};

export const CINEMATIC_RAIL_SCENES = {
  distant: '/src/assets/images/indian_rail_approach_distant_1798037086441.jpg',
  closeup: '/src/assets/images/indian_rail_approach_closeup_1798037087366.jpg',
  coaches: '/src/assets/images/indian_rail_coaches_passby_1798037089324.jpg',
  night: '/src/assets/images/indian_rail_approach_night_mist_1798037089790.jpg',
} as const;

export function formatCurrency(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDateReadable(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatBerthLabel(berth: string): string {
  return berth
    .split('_')
    .map((p) => p.charAt(0) + p.slice(1).toLowerCase())
    .join(' ');
}

export function getTomorrowIso(): string {
  const d = new Date(Date.now() + 86400000);
  return d.toISOString().slice(0, 10);
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
