// Scénario de bout en bout « accueil » : garde de non-régression de la page d’accueil — lancé par apps/web/e2e/run.mjs (voir apps/web/e2e/LISEZ-MOI.md).
const {chromium}=require('playwright');const fs=require('fs');const crypto=require('crypto');
const B=process.env.E2E_BASE_URL||'http://localhost:3123';const LOG=process.env.E2E_SERVER_LOG||process.argv[2];const T=Date.now();
const b32=s=>{const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,v=0,o=[];for(const c of s.replace(/\s/g,'')){v=(v<<5)|A.indexOf(c);bits+=5;if(bits>=8){o.push((v>>>(bits-8))&255);bits-=8}}return Buffer.from(o)};
const totp=(sec)=>{const m=Buffer.alloc(8);m.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const h=crypto.createHmac('sha1',sec).update(m).digest();const o=h[19]&15;return String((((h[o]&127)<<24)|(h[o+1]<<16)|(h[o+2]<<8)|h[o+3])%1e6).padStart(6,'0')};
const lastLink=(path)=>{const all=[...fs.readFileSync(LOG,'utf8').matchAll(new RegExp(`${B}${path}\\?jeton=[\\w%-]+`,'g'))];return all.at(-1)?.[0]};
const step=async(name,fn)=>{try{await fn();console.log('✓',name)}catch(e){console.log('✗',name,'—',e.message.split('\n')[0]);process.exitCode=1}};
const pw='cheval-agrafe-batterie-violette';
async function account(b,name,email){const p=await (await b.newContext()).newPage({viewport:{width:1280,height:900}});p.on('pageerror',e=>console.log('pageerror',e.message));
 await p.goto(B+'/inscription');await p.fill('input[name=displayName]',name);await p.fill('input[name=email]',email);await p.fill('input[name=password]',pw);await p.check('input[name=consentHealth]');await p.click('button[type=submit]');await p.getByText('un e-mail de confirmation').waitFor();
 await new Promise(r=>setTimeout(r,200));await p.goto(lastLink('/verifier-email'));await p.click('button[type=submit]');await p.getByText('Adresse confirmée').waitFor();
 await p.goto(B+'/connexion');await p.fill('input[name=email]',email);await p.fill('input[name=password]',pw);await p.click('button[type=submit]');await p.waitForURL('**/mfa/configuration');
 const sec=b32(await p.locator('code').textContent());await p.fill('input[name=code]',totp(sec));await p.click('button[type=submit]');await p.getByText('Vos codes de secours').waitFor();await p.click('text=continuer');await p.waitForURL('**/tableau-de-bord');return p}

const {execSync}=require('child_process');
const psql=q=>execSync(`psql ${process.env.E2E_DATABASE_URL} -tAc "${q}"`).toString().trim();
/**
 * La page d'accueil ne doit JAMAIS changer (consigne de la mission d'évolution). Deux contrôles :
 * 1. empreinte SHA-256 des fichiers propres à l'accueil (aucune modification, même d'une virgule) ;
 * 2. structure HTML de l'accueil d'un compte neuf (balises, classes, attributs, textes fixes), pour détecter un
 *    changement INDIRECT venu d'un composant partagé (Card, icônes, couleurs…).
 * Référence : e2e/reference/accueil.json. Ne la régénérer (E2E_ACCUEIL_MAJ=1) que sur décision explicite.
 */
const path=require('path');const REF=path.join(__dirname,'..','reference','accueil.json');const WEB=path.join(__dirname,'..','..');
const FILES=['src/app/(app)/tableau-de-bord/page.tsx','src/components/dashboard-cards.tsx','src/components/key-moments-weeks.tsx','src/components/weight-card.tsx','src/components/dashboard-sparkline.tsx','src/lib/server/dashboard-data.ts'];
const hashes=()=>Object.fromEntries(FILES.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(WEB,f))).digest('hex')]));
// Structure normalisée (et styles calculés : couleurs, tailles, espacements) : chiffres → #, noms de jours et de mois → ~ ; frères identiques consécutifs fusionnés.
const shapeOf=(p)=>p.evaluate(()=>{
  const KEEP=['role','aria-label','aria-current','aria-hidden','href','type','name','id','viewBox','d','points','style'];
  const CSS=['display','color','background-color','background-image','font-size','font-weight','font-family','line-height','padding','margin','gap','border-radius','border-color','border-width','box-shadow','opacity','grid-template-columns'];
  const norm=(s)=>s.replace(/\d+/g,'#').replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv|févr|avr|juil|sept|oct|nov|déc)\.?\b/gi,'~').replace(/\s+/g,' ').trim();
  const sig=(el)=>{const a=KEEP.filter(k=>el.hasAttribute(k)).map(k=>`${k}="${norm(el.getAttribute(k))}"`).join(' ');const cs=getComputedStyle(el);const st=CSS.map(k=>cs.getPropertyValue(k).replace(/\s+/g,' ').trim()).join('|');return `<${el.tagName.toLowerCase()}${el.getAttribute('class')?` class="${norm(el.getAttribute('class'))}"`:''}${a?' '+a:''} css="${st}">`};
  const walk=(el,d)=>{const lines=[];const pad='  '.repeat(d);lines.push(pad+sig(el));
    let prev=null;for(const n of el.childNodes){let out=[];if(n.nodeType===3){const t=norm(n.textContent);if(t)out=[pad+'  '+JSON.stringify(t)]}else if(n.nodeType===1)out=walk(n,d+1);
      const key=out.join('\n');if(key&&key!==prev)lines.push(...out);if(key)prev=key}
    return lines};
  return walk(document.querySelector('main'),0).join('\n')});
(async()=>{const b=await chromium.launch();let A;
await step('compte neuf',async()=>{A=await account(b,'Jo',`accueil+${T}@exemple.fr`)});
// Trois vues : ordinateur clair, ordinateur sombre, téléphone sombre (390 px).
const VIEWS=[['vide',{width:1280,height:900},'light'],['vide_sombre',{width:1280,height:900},'dark'],['vide_telephone',{width:390,height:844},'dark']];
const shapes={};await step('structure de l’accueil lue (clair, sombre, téléphone)',async()=>{for(const [k,vp,cs] of VIEWS){await A.setViewportSize(vp);await A.emulateMedia({colorScheme:cs});await A.goto(B+'/tableau-de-bord');await A.waitForLoadState('networkidle');shapes[k]=await shapeOf(A);if(shapes[k].length<500)throw Error('structure vide')}});
if(process.env.E2E_ACCUEIL_MAJ==='1'){fs.writeFileSync(REF,JSON.stringify({files:hashes(),...shapes},null,1));console.log('✓ référence de l’accueil enregistrée');await b.close();return}
const ref=JSON.parse(fs.readFileSync(REF,'utf8'));
// L'identifiant des formulaires Next.js ($ACTION_ID_…) varie d'une construction à l'autre : ignoré des deux côtés.
// Carte « Salle de sport » : badge « Encore N séances », jours de la semaine et résumé du mois dépendent de la date du test : contenu ignoré.
const JOUR=[l=>l.includes('aria-label="Séances de la semaine en cours"'),l=>l.includes('class="mb-# inline-flex shrink-# items-center'),l=>l.includes('role="img"')&&l.includes('séance')];
const stable=s=>{let d=-1;return s.split('\n').flatMap(l=>{const p=l.search(/\S/);if(d>=0&&p>d)return [];d=JOUR.some(t=>t(l))?p:-1;return d<0?[l]:[' '.repeat(p)+'<date>']}).join('\n').replace(/\$ACTION_ID_[0-9a-f#]+/g,'$ACTION_ID_~')};
for(const o of [shapes,ref])for(const [k] of VIEWS)if(o[k])o[k]=stable(o[k]);
await step('fichiers de l’accueil inchangés (empreintes)',async()=>{const h=hashes();const changed=FILES.filter(f=>h[f]!==ref.files[f]);if(changed.length)throw Error('modifiés : '+changed.join(', '))});
for(const [k] of VIEWS)await step(`accueil identique — ${k.replace('vide','ordinateur clair').replace('ordinateur clair_sombre','ordinateur sombre').replace('ordinateur clair_telephone','téléphone sombre')}`,async()=>{const shape=shapes[k];if(shape!==ref[k]){const a=shape.split('\n'),r=(ref[k]||'').split('\n');const i=a.findIndex((l,n)=>l!==r[n]);throw Error(`écart ligne ${i+1} : « ${(r[i]||'').trim().slice(0,140)} » devenu « ${(a[i]||'').trim().slice(0,140)} »`)}});
await b.close()})();
