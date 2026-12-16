// Scénario de bout en bout « performance » (un an de données : temps de réponse des pages principales) — lancé par apps/web/e2e/run.mjs (voir apps/web/e2e/LISEZ-MOI.md).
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
// Seuils volontairement larges (machine de test partagée) : ils détectent une régression grossière, pas un réglage fin.
const LIMIT=4000;
(async()=>{const b=await chromium.launch();let A;const email=`perf+${T}@exemple.fr`;const times=[];
await step('compte et un an de données (capteur toutes les 15 min, pas, ressenti, sommeil)',async()=>{A=await account(b,'Jo',email);const [aid,pid]=psql(`select a.id||'|'||pa.profile_id from account a join profile_access pa on pa.account_id=a.id where a.email='${email}'`).split('|');
 psql(`insert into glucose_reading(profile_id,measured_at,value_mgdl,kind) select '${pid}', g, 110+60*sin(extract(epoch from g)/20000)+(random()*20), 'sensor' from generate_series(now()-interval '365 days', now()-interval '15 minutes', interval '15 minutes') g`);
 psql(`insert into activity_daily(profile_id,day,steps) select '${pid}', d::date, 3000+(random()*9000)::int from generate_series(current_date-365, current_date-1, interval '1 day') d`);
 psql(`insert into journal_entry(profile_id,kind,occurred_at,score,created_by) select '${pid}', k, d+interval '12 hours', (random()*10)::int, '${aid}' from generate_series(current_date-365, current_date-1, interval '1 day') d, unnest(array['mood','energy','fatigue']::event_kind[]) k`);
 psql(`insert into journal_entry(profile_id,kind,occurred_at,ended_at,created_by) select '${pid}','sleep', d-interval '1 hour', d+interval '6 hours'+(random()*interval '2 hours'), '${aid}' from generate_series(current_date-365, current_date-1, interval '1 day') d`);
 const n=psql(`select count(*) from glucose_reading where profile_id='${pid}'`);if(Number(n)<35000)throw Error(n)});
const timed=async(label,fn)=>{const t0=Date.now();await fn();const ms=Date.now()-t0;times.push(`${label} ${ms} ms`);if(ms>LIMIT)throw Error(`${label} : ${ms} ms (> ${LIMIT})`)};
for(const [u,wait] of [['/tableau-de-bord',null],['/glycemie',null],['/glycemie?periode=90',null],['/activite',null],['/sommeil',null],['/croisements?periode=180','Liens observés'],['/synthese',null],['/sources',null],['/rapports',null]])
 await step(`page ${u} en moins de ${LIMIT/1000} s`,async()=>{await A.goto(B+u);/* deuxième chargement : sans la compilation à froid */await timed(u,async()=>{const r=await A.goto(B+u);if(r.status()!==200)throw Error(r.status());if(wait)await A.getByRole('region',{name:wait}).waitFor()})});
await step('rapport PDF et CSV sur 1 an',async()=>{await timed('PDF 1 an',async()=>{const r=await A.request.get(B+'/api/rapports?jours=365');if(r.status()!==200)throw Error(r.status())});await timed('CSV 1 an',async()=>{const r=await A.request.get(B+'/api/rapports?jours=365&format=csv');if(r.status()!==200)throw Error(r.status())})});
console.log('  temps : '+times.join(' · '));
await b.close()})();
