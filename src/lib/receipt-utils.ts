/** Identify a receipt by its first bytes, so a renamed file cannot pass as an image or PDF. */
export function sniffMime(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  const at = (i: number, ...vals: number[]) => vals.every((v, k) => b[i + k] === v);
  if (b.length >= 3 && at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (b.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (b.length >= 4 && at(0, 0x25, 0x50, 0x44, 0x46)) return 'application/pdf'; // %PDF
  if (b.length >= 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'; // RIFF....WEBP
  return null;
}

/** File extension from a stored Cloudinary URL, e.g. "pdf" or "jpg". */
export function formatFromUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const m = /\.([a-z0-9]+)(?:\?|#|$)/i.exec(url.split('/').pop() ?? '');
  return m ? m[1].toLowerCase() : undefined;
}
