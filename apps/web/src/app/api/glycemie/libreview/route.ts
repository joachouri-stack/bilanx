import { parseLibreViewCsv } from '@bilanx/domain';
import { ForbiddenError } from '@bilanx/profiles';
import { currentSession, glucose } from '@/lib/server/auth';
import { appContext } from '@/lib/server/context';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_BYTES = 30 * 1024 ** 2; // 30 Mo : plusieurs années d'export

/**
 * Fichier CSV LibreView : `?etape=apercu` lit et compte sans rien écrire ; `?etape=importer` enregistre
 * (le même fichier est renvoyé : rien n'est gardé côté serveur entre les deux étapes).
 */
export async function POST(request: Request) {
  const s = await currentSession();
  if (!s?.mfaPassed) return Response.json({ ok: false, error: 'Non connecté.' }, { status: 401 });
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host && origin !== process.env.BILANX_APP_URL?.replace(/\/$/, ''))
    return Response.json({ ok: false, error: 'Origine refusée.' }, { status: 403 });
  const ctx = await appContext();
  if (ctx.active.kind !== 'real') return Response.json({ ok: false, error: 'Le profil de démonstration est en lecture seule.' }, { status: 400 });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return Response.json({ ok: false, error: 'Fichier trop volumineux (30 Mo maximum).' }, { status: 413 });
  const buf = new Uint8Array(await request.arrayBuffer());
  if (buf.length > MAX_BYTES) return Response.json({ ok: false, error: 'Fichier trop volumineux (30 Mo maximum).' }, { status: 413 });
  // Les exports LibreView sont en UTF-8 ; à défaut (ancien tableur), Windows-1252.
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder('windows-1252').decode(buf);
  }
  const parsed = parseLibreViewCsv(text);
  if (!parsed.ok) return Response.json({ ok: false, error: parsed.error }, { status: 400 });
  const importNow = new URL(request.url).searchParams.get('etape') === 'importer';
  try {
    const r = await glucose().importLibreView(ctx.user, ctx.active.access.profileId, parsed.readings, { dryRun: !importNow, device: parsed.device });
    return Response.json({
      ok: true,
      imported: importNow,
      ...r,
      sensor: parsed.readings.filter((x) => x.kind === 'sensor').length,
      capillary: parsed.readings.filter((x) => x.kind === 'capillary').length,
      unit: parsed.unit,
      dateOrderGuessed: parsed.dateOrderGuessed,
      device: parsed.device,
      ignored: parsed.ignored,
      first: parsed.first?.toISOString() ?? null,
      last: parsed.last?.toISOString() ?? null,
      sample: parsed.readings.slice(0, 3).map((x) => ({ at: x.at.toISOString(), mgdl: x.mgdl, kind: x.kind })),
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return Response.json({ ok: false, error: e.message }, { status: 403 });
    throw e;
  }
}
