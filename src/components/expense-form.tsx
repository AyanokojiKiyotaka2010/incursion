'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, MAX_RECEIPT_BYTES } from '@/lib/expense-constants';
import { inr } from '@/lib/format';

interface Props {
  threshold: number;
  events: { id: string; title: string }[];
  clubs: { id: string; name: string }[];
  canChooseClub: boolean;
  defaultClubId: string;
  defaultEventId?: string;
  today: string; // IST 'YYYY-MM-DD'
  aiEnabled?: boolean;
}

const selectClass =
  'h-9 w-full rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

/** Shrinks phone photos to a sensible size before upload. PDFs and small images pass through. */
async function prepareReceipt(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function ExpenseForm({
  threshold,
  events,
  clubs,
  canChooseClub,
  defaultClubId,
  defaultEventId,
  today,
  aiEnabled = false,
}: Props) {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('FOOD');
  const [spentOn, setSpentOn] = useState(today);
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [eventId, setEventId] = useState(defaultEventId ?? '');
  const [clubId, setClubId] = useState(defaultClubId);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const needsReceipt = Number(amount) > threshold;

  function onFile(f: File | null) {
    setError(null);
    if (f && f.size > 20 * 1024 * 1024) {
      setError('That file is too large. Choose a photo or PDF under 4 MB.');
      return;
    }
    setFile(f);
  }

  /** Asks the AI to read the chosen receipt and pre-fill the fields. The user still reviews and saves. */
  async function scanReceipt() {
    if (!file) return;
    setScanning(true);
    setScanNote(null);
    setError(null);
    try {
      const prepared = await prepareReceipt(file);
      const body = new FormData();
      body.set('receipt', prepared, prepared.name);
      const res = await fetch('/api/ai/receipt', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setScanNote(data.error ?? 'Could not read the receipt. Please fill the form in by hand.');
        return;
      }
      const d = data.draft ?? {};
      if (d.amount !== undefined) setAmount(String(d.amount));
      if (d.date) setSpentOn(d.date);
      if (d.vendor) setVendor(d.vendor);
      if (d.category) setCategory(d.category);
      if (d.description && !description) setDescription(d.description);
      const found = ['amount', 'date', 'vendor', 'category', 'description'].filter((k) => d[k] !== undefined);
      setScanNote(
        found.length === 0
          ? 'Could not read anything from that receipt. Please fill the form in by hand.'
          : `Filled from the receipt${d.confidence ? ` (${d.confidence} confidence)` : ''}. Check every field before saving.`,
      );
    } catch {
      setScanNote('Network error. Please fill the form in by hand.');
    } finally {
      setScanning(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (needsReceipt && !file) {
      setError(`A receipt is required for expenses above ${inr(threshold)}.`);
      return;
    }

    setSubmitting(true);
    try {
      const body = new FormData();
      body.set('amount', amount);
      body.set('category', category);
      body.set('spentOn', spentOn);
      body.set('vendor', vendor);
      body.set('description', description);
      if (eventId) body.set('eventId', eventId);
      if (canChooseClub && clubId) body.set('clubId', clubId);
      if (file) {
        const prepared = await prepareReceipt(file);
        if (prepared.size > MAX_RECEIPT_BYTES) {
          setError('The receipt is still larger than 4 MB. Try a smaller photo or a compressed PDF.');
          return;
        }
        body.set('receipt', prepared, prepared.name);
      }

      const res = await fetch('/api/expenses', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Could not save the expense');
        return;
      }
      router.push(`/expenses/${data.id}`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount (₹)</Label>
          <Input id="amount" type="number" required min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <select id="category" className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="spentOn">Date</Label>
          <Input id="spentOn" type="date" required max={today} value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vendor">Vendor (optional)</Label>
          <Input id="vendor" maxLength={100} value={vendor} onChange={(e) => setVendor(e.target.value)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">What was it for?</Label>
        <Input id="description" required minLength={3} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="event">Linked event (optional)</Label>
          <select id="event" className={selectClass} value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">General club expense</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
        {canChooseClub && (
          <div className="space-y-1.5">
            <Label htmlFor="club">Club</Label>
            <select id="club" className={selectClass} value={clubId} onChange={(e) => setClubId(e.target.value)}>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="receipt">Receipt {needsReceipt ? '(required)' : '(optional)'}</Label>
        <Input
          id="receipt"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
        <p className="text-xs text-muted-foreground">
          JPG, PNG, WebP or PDF up to 4 MB. Photos are shrunk automatically. Receipts are stored privately.
        </p>
        {aiEnabled && file && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={scanReceipt} disabled={scanning}>
              {scanning ? 'Reading…' : 'Fill from receipt with AI'}
            </Button>
            {scanNote && <span className="text-xs text-muted-foreground">{scanNote}</span>}
          </div>
        )}
      </div>

      {Number(amount) > threshold && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
          Expenses above {inr(threshold)} are sent to the core team for approval.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={submitting}>
        {submitting ? 'Saving…' : 'Save expense'}
      </Button>
    </form>
  );
}
