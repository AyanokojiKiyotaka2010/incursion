const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function inr(value: number | string | { toString(): string }): string {
  return inrFmt.format(Number(value.toString()));
}

const inrCompactFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Short form for chart labels, e.g. ₹23K. */
export function inrCompact(value: number): string {
  return inrCompactFmt.format(value);
}
