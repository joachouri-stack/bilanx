import { contactInitials } from '@bilanx/domain';

/** Dégradés vifs (texte blanc lisible en thème clair comme sombre). */
const GRADIENTS = [
  'linear-gradient(135deg,#0c4a56,#13697a 55%,#5fb3c2)',
  'linear-gradient(135deg,#2f6b4a,#8dbfa0)',
  'linear-gradient(135deg,#5a3fa8,#b39ae3)',
  'linear-gradient(135deg,#a85a1c,#e9a462)',
  'linear-gradient(135deg,#a33a6c,#e98bb7)',
  'linear-gradient(135deg,#2f3c98,#8f9be8)',
];

/** Couleur stable pour un même contact (dérivée du nom). */
export function contactGradient(c: { firstName: string | null; lastName: string | null }): string {
  const s = `${c.firstName ?? ''}${c.lastName ?? ''}`.toLowerCase();
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GRADIENTS[h % GRADIENTS.length]!;
}

export function ContactAvatar({ c, size = 'md' }: { c: { firstName: string | null; lastName: string | null }; size?: 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'size-20 text-[26px] ring-4 ring-white/20' : 'size-12 text-[16px]';
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold tracking-wide text-white shadow-md ${dim}`} style={{ background: contactGradient(c) }}>
      {contactInitials(c)}
    </span>
  );
}
