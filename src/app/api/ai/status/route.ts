import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { requireApiUser } from '@/lib/rbac';
import { aiEnabled, aiModel, listModels } from '@/services/ai';

export const dynamic = 'force-dynamic';

// CORE-only check: is the key set, and does the configured model exist for it?
export async function GET() {
  return handle(async () => {
    const auth = await requireApiUser('admin:manage');
    if (auth.response) return auth.response;

    if (!aiEnabled()) {
      return NextResponse.json({ configured: false, hint: 'Set GEMINI_API_KEY in your environment and restart.' });
    }
    const models = await listModels();
    const model = aiModel();
    return NextResponse.json({
      configured: true,
      model,
      modelFound: models.includes(model),
      hint: models.includes(model)
        ? 'Everything looks fine.'
        : 'The configured model was not found. Set GEMINI_MODEL to one of the names below.',
      availableFlashModels: models.filter((m) => /flash/i.test(m) && !/(image|tts|live|embed)/i.test(m)).slice(0, 15),
    });
  });
}
