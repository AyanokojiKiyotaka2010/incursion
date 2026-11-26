/**
 * Email via Resend's HTTP API (no SDK). Does nothing unless RESEND_API_KEY is set, so email is
 * strictly optional. With Resend's free test sender, mail can only be delivered to the account owner.
 */
export async function sendEmail(to: string[], subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || to.length === 0) return false;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? 'ClubSync <onboarding@resend.dev>',
        to,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      console.error('Email failed', res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Email failed', err);
    return false;
  }
}
