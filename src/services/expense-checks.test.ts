import { describe, expect, it } from 'vitest';
import { EXPENSE_CATEGORIES } from '@/lib/expense-constants';
import { formatFromUrl, sniffMime } from '@/lib/receipt-utils';
import { aggregate, expenseAnomalies, type ExpenseLike } from './expense-checks';

const day = (iso: string) => new Date(`${iso}+05:30`);
const base: ExpenseLike = { amount: 1200, vendor: 'PrintWorks', description: 'Poster printing', spentOn: day('2026-10-10T12:00'), receiptHash: 'abc' };

describe('expenseAnomalies', () => {
  it('flags the same receipt file', () => {
    expect(expenseAnomalies(base, [{ ...base, amount: 5, vendor: 'Other', spentOn: day('2026-09-01T12:00') }])).toEqual([
      'DUPLICATE_RECEIPT',
    ]);
  });

  it('flags same amount, vendor and day (case-insensitive)', () => {
    const other = { ...base, receiptHash: 'zzz', vendor: ' printworks ', description: 'Something else', spentOn: day('2026-10-10T18:00') };
    expect(expenseAnomalies({ ...base, receiptHash: null }, [other])).toEqual(['POSSIBLE_DUPLICATE']);
  });

  it('flags same amount, day and description when no vendor was entered', () => {
    const a = { ...base, receiptHash: null, vendor: null, description: 'i dont know' };
    expect(expenseAnomalies(a, [{ ...a, description: ' I Dont Know ' }])).toEqual(['POSSIBLE_DUPLICATE']);
  });

  it('does not flag different days, or a missing vendor with different descriptions', () => {
    const nextDay = { ...base, receiptHash: 'zzz', spentOn: day('2026-10-11T12:00') };
    const noVendor = { ...base, receiptHash: 'zzz', vendor: null, description: 'Banner printing' };
    expect(expenseAnomalies({ ...base, receiptHash: null }, [nextDay])).toEqual([]);
    expect(expenseAnomalies({ ...base, vendor: null, receiptHash: null }, [noVendor])).toEqual([]);
  });
});

describe('aggregate', () => {
  it('sums approved and pending per category and ignores rejected', () => {
    const res = aggregate(
      [
        { category: 'FOOD', status: 'APPROVED', amount: 1000 },
        { category: 'FOOD', status: 'PENDING', amount: 500 },
        { category: 'FOOD', status: 'REJECTED', amount: 9999 },
        { category: 'VENUE', status: 'APPROVED', amount: 2500 },
      ],
      { FOOD: 4000 },
      EXPENSE_CATEGORIES,
    );
    expect(res.approved).toBe(3500);
    expect(res.pending).toBe(500);
    expect(res.byCategory.find((c) => c.category === 'FOOD')).toEqual({
      category: 'FOOD',
      allocated: 4000,
      approved: 1000,
      pending: 500,
    });
    expect(res.byCategory).toHaveLength(EXPENSE_CATEGORIES.length);
  });
});

describe('receipt utils', () => {
  it('sniffs real file types from their first bytes', () => {
    expect(sniffMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffMime(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe('application/pdf');
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffMime(webp)).toBe('image/webp');
  });

  it('rejects everything else', () => {
    expect(sniffMime(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull(); // Windows .exe
    expect(sniffMime(new Uint8Array([]))).toBeNull();
  });

  it('reads the extension from a Cloudinary URL', () => {
    expect(formatFromUrl('https://res.cloudinary.com/x/image/authenticated/v1/clubsync/receipts/abc.pdf')).toBe('pdf');
    expect(formatFromUrl('https://res.cloudinary.com/x/image/authenticated/v1/a/b.JPG?x=1')).toBe('jpg');
    expect(formatFromUrl(null)).toBeUndefined();
  });
});
