type Part = 'DD' | 'MM' | 'YYYY';

/** The order this device writes dates in, so typed dates match the ones shown elsewhere in the app. */
export function dateOrder(sample = new Date(2001, 10, 22).toLocaleDateString()): Part[] {
  const at = { DD: sample.indexOf('22'), MM: sample.indexOf('11'), YYYY: sample.indexOf('2001') };
  const parts: Part[] = ['DD', 'MM', 'YYYY'];
  return Object.values(at).includes(-1) ? parts : parts.sort((a, b) => at[a] - at[b]);
}

/** Adds the slashes as a date is typed. */
export function formatDateInput(text: string, order: Part[]) {
  // Typing "5/" means "05/".
  const digits = text.replace(/(^|\D)(\d)\D$/, (_, before, digit) => `${before}0${digit}`).replace(/\D/g, '');
  let from = 0;
  return order
    .map((part) => digits.slice(from, (from += part.length)))
    .filter(Boolean)
    .join('/');
}

/** Reads a typed date as midday that day, or as `now` if it is today. Null if it isn't a real past date. */
export function parseDateInput(text: string, order: Part[], now: number): number | null {
  const typed = text.split('/');
  if (typed.length !== 3 || typed.some((t, i) => t.length !== order[i].length)) return null;
  const [day, month, year] = (['DD', 'MM', 'YYYY'] as const).map((part) => Number(typed[order.indexOf(part)]));
  const date = new Date(year, month - 1, day, 12);
  // Dates like 31 February roll over into the next month.
  if (year < 1970 || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  const today = new Date(now);
  if (date.toDateString() === today.toDateString()) return now;
  return date.getTime() < now ? date.getTime() : null;
}
