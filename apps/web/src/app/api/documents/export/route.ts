import { zipSync, type Zippable } from 'fflate';
import { ForbiddenError } from '@bilanx/profiles';
import { cookies } from 'next/headers';
import { currentSession, documents, profiles } from '@/lib/server/auth';
import { PROFILE_COOKIE } from '@/lib/server/context';
import { categoryByKey, categoryOf, EXAM_LABELS, folderByCode, specialtyByCode } from '@/lib/document-categories';

export const dynamic = 'force-dynamic';

const MAX_DOCS = 300;
const MAX_BYTES = 250 * 1024 * 1024;

/**
 * Export ZIP des originaux affichés sur la page Documents (mêmes critères : catégorie, spécialité, dossier,
 * examen, étiquette, recherche, doublons). Fichiers déchiffrés à la volée pour le compte autorisé ;
 * chaque lecture est journalisée par le service des documents.
 */
export async function GET(request: Request) {
  const s = await currentSession();
  if (!s?.mfaPassed) return new Response('Non connecté.', { status: 401 });
  const wanted = (await cookies()).get(PROFILE_COOKIE)?.value;
  const list = await profiles().listProfiles(s.accountId);
  const access = list.find((p) => p.profileId === wanted) ?? list[0];
  if (!access) return new Response('Introuvable.', { status: 404 });
  const q = new URL(request.url).searchParams;
  const cat = categoryByKey(q.get('cat') ?? q.get('type') ?? undefined);
  const spec = q.get('specialite');
  const folder = folderByCode(q.get('dossier'));
  const exam = q.get('examen');
  const tag = (q.get('etiquette') ?? '').toLowerCase();
  const fold = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const words = fold(q.get('q') ?? '').split(/\s+/).filter(Boolean);
  try {
    const all = await documents().list(s, access.profileId);
    const sha = new Map<string, number>();
    for (const d of all) sha.set(d.sha256.toString('hex'), (sha.get(d.sha256.toString('hex')) ?? 0) + 1);
    const docs = all.filter((d) => {
      const hay = fold([d.title, d.issuer, ...d.tags, categoryOf(d.kind).label, specialtyByCode(d.specialty)?.short, specialtyByCode(d.specialty)?.title, d.exam_type ? EXAM_LABELS[d.exam_type] : null, folderByCode(d.folder)?.title, d.document_date].filter(Boolean).join(' '));
      return (
        (!cat || cat.kinds.includes(d.kind)) &&
        (!spec || (spec === 'aucune' ? !d.specialty : d.specialty === spec)) &&
        (!folder || d.folder === folder.code) &&
        (!exam || d.exam_type === exam) &&
        (!tag || d.tags.some((t) => t.toLowerCase() === tag)) &&
        (q.get('doublons') !== '1' || (sha.get(d.sha256.toString('hex')) ?? 0) > 1) &&
        words.every((w) => hay.includes(w))
      );
    });
    if (!docs.length) return new Response('Aucun document à exporter.', { status: 404 });
    if (docs.length > MAX_DOCS) return new Response(`Trop de documents (${docs.length}) : filtrez par dossier, ${MAX_DOCS} au plus.`, { status: 413 });
    const files: Zippable = {};
    let bytes = 0;
    const used = new Set<string>();
    for (const d of docs) {
      const date = d.document_date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d.uploaded_at);
      const base = `${date} - ${d.title.replace(/\.(pdf|jpe?g|png|webp)$/i, '')}`.replace(/[^\p{L}\p{N} ._'’-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
      for (const f of await documents().readFiles(s, access.profileId, d.id)) {
        bytes += f.data.length;
        if (bytes > MAX_BYTES) return new Response('Export trop volumineux : filtrez par dossier.', { status: 413 });
        const ext = f.mime === 'application/pdf' ? 'pdf' : f.mime === 'image/png' ? 'png' : f.mime === 'image/webp' ? 'webp' : 'jpg';
        let name = `${base}${d.page_count > 1 ? ` - p${f.page}` : ''}.${ext}`;
        for (let i = 2; used.has(name); i++) name = `${base} (${i})${d.page_count > 1 ? ` - p${f.page}` : ''}.${ext}`;
        used.add(name);
        files[name] = [new Uint8Array(f.data), { level: 0 }];
      }
    }
    const zip = zipSync(files);
    const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    return new Response(new Uint8Array(zip), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="bilanx-documents-${stamp}.zip"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return new Response('Accès non autorisé.', { status: 403 });
    throw e;
  }
}
