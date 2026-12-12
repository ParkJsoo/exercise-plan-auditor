export const weekdayNames = ['월','화','수','목','금','토','일'] as const;

export function isoWeekday(date: string): number {
  const day = new Date(date + 'T00:00:00Z').getUTCDay();
  return day === 0 ? 7 : day;
}

export function validWeekdays(days: unknown): days is number[] {
  return Array.isArray(days) && days.length >= 1 && days.length <= 7 &&
    new Set(days).size === days.length && [...days].every(day => Number.isInteger(day) && day >= 1 && day <= 7);
}

// Offsets are relative to the plan start, even when the first day is not Monday.
// At most C(7,3) = 35 patterns. Include the gap to the next week's first session.
// For fixed frequency and total gap of 7, sum of squares orders patterns by variance.
export function weekPatterns(start: string, days: number[] | null | undefined, count: number): number[][] {
  if (days == null) return [Array.from({length:count}, (_,i) => Math.floor(i*7/count))];
  const first = isoWeekday(start);
  const offsets = days.map(day => (day - first + 7) % 7).sort((a,b) => a-b);
  const patterns: {offsets:number[]; minimum:number; squares:number}[] = [];
  function choose(index: number, selected: number[]) {
    if (selected.length === count) {
      const gaps = selected.map((day,i) => (selected[i+1] ?? selected[0]+7) - day);
      patterns.push({offsets:selected, minimum:Math.min(...gaps), squares:gaps.reduce((n,gap) => n+gap*gap,0)});
      return;
    }
    for (let i=index; i<=offsets.length-(count-selected.length); i++) choose(i+1, [...selected,offsets[i]]);
  }
  choose(0, []);
  // Stable sorting preserves chronological combination order on ties.
  return patterns.sort((a,b) => b.minimum-a.minimum || a.squares-b.squares).map(p => p.offsets);
}
