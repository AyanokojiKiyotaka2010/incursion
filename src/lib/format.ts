const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function inr(value: number | string | { toString(): string }): string {
  return inrFmt.format(Number(value.toString()));
}
