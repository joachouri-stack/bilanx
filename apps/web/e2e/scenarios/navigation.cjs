// Scénario de bout en bout « navigation » (audit de tous les boutons : menu, onglets, accueil, pages ; téléphone et ordinateur) — lancé par apps/web/e2e/run.mjs (voir apps/web/e2e/LISEZ-MOI.md).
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
const {devices}=require('playwright');
const {execSync}=require('child_process');
const psql=q=>execSync(`psql ${process.env.E2E_DATABASE_URL} -tAc "${q}"`).toString().trim();
const SLOW=3000;const report=[];const log=(...a)=>report.push(a.join(' '));
(async()=>{const b=await chromium.launch();let A,M;const email=`nav+${T}@exemple.fr`;const errors=[];let menu=[];
const watch=(p,tag)=>{p.on('pageerror',e=>errors.push(`${tag} ${p.url()} : ${e.message.split('\n')[0]}`));p.on('console',m=>{if(m.type()==='error'&&!/favicon|Failed to load resource/.test(m.text()))errors.push(`${tag} console ${p.url()} : ${m.text().slice(0,160)}`)})};
const h1=p=>p.locator('main h1').first();
await step('compte et 30 jours de données',async()=>{A=await account(b,'Jo',email);watch(A,'ordi');const [aid,pid]=psql(`select a.id||'|'||pa.profile_id from account a join profile_access pa on pa.account_id=a.id where a.email='${email}'`).split('|');
 psql(`insert into glucose_reading(profile_id,measured_at,value_mgdl,kind) select '${pid}', g, 120+50*sin(extract(epoch from g)/20000), 'sensor' from generate_series(now()-interval '30 days', now()-interval '15 minutes', interval '15 minutes') g`);
 psql(`insert into activity_daily(profile_id,day,steps) select '${pid}', d::date, 4000+(random()*6000)::int from generate_series(current_date-30, current_date-1, interval '1 day') d`);
 psql(`insert into journal_entry(profile_id,kind,occurred_at,score,created_by) select '${pid}','mood', d+interval '12 hours', 6, '${aid}' from generate_series(current_date-30, current_date-1, interval '1 day') d`);
 M=await (await b.newContext({...devices['iPhone 13'],colorScheme:'dark'})).newPage();watch(M,'tél');await M.context().addCookies(await A.context().cookies());await M.goto(B+'/tableau-de-bord');await h1(M).waitFor()});

const openMenu=async()=>{await M.getByRole('navigation',{name:'Navigation mobile'}).getByRole('button',{name:'Menu'}).click();const s=M.locator('#menu-complet');await s.waitFor({state:'visible'});return s};
const reach=async(p,path,t0)=>{await p.waitForURL(u=>new URL(u).pathname===path,{timeout:15000});await h1(p).waitFor({timeout:15000});return Date.now()-t0};

await step('téléphone : chaque entrée du menu (ouvrir Menu → toucher l’entrée)',async()=>{const s=await openMenu();
 // Toutes les rubriques ouvertes pour lister les liens.
 for(const sum of await s.locator('details > summary').all()){const d=sum.locator('..');if((await d.getAttribute('open'))===null)await sum.click()}
 menu=[...new Set(await s.locator('a[href^="/"]').evaluateAll(as=>as.map(a=>a.getAttribute('href'))))];await M.keyboard.press('Escape');
 const fails=[];
 for(const href of menu){const path=href.split('#')[0];try{const s=await openMenu();let link=s.locator(`a[href="${href}"]`).first();if(!(await link.isVisible())){const d=s.locator('details',{has:link});await d.locator('> summary').click()}
   const t0=Date.now();await link.click();const ms=await reach(M,path,t0);log('menu',href,ms+' ms');if(ms>SLOW)fails.push(`${href} lent (${ms} ms)`);
   if(await M.locator('#menu-complet').isVisible())fails.push(`${href} : menu resté ouvert`)}
  catch(e){fails.push(`${href} : ${e.message.split('\n')[0]}`)}}
 log('entrées du menu testées :',menu.length);if(fails.length)throw Error(fails.join(' | '))});

await step('téléphone : onglets du bas (Accueil, Glycémie, Documents) depuis chaque rubrique',async()=>{const fails=[];const tabs=M.getByRole('navigation',{name:'Navigation mobile'});
 for(const from of ['/rendez-vous','/medicaments','/glossaire','/sources'])for(const [name,path] of [['Accueil','/tableau-de-bord'],['Glycémie','/glycemie'],['Documents','/documents']]){await M.goto(B+from);await h1(M).waitFor();const t0=Date.now();await tabs.getByRole('link',{name}).click();try{const ms=await reach(M,path,t0);log('onglet',from,'→',name,ms+' ms');if(ms>SLOW)fails.push(`${from}→${name} lent ${ms}`)}catch(e){fails.push(`${from}→${name} : ${e.message.split('\n')[0]}`)}}
 if(fails.length)throw Error(fails.join(' | '))});

await step('téléphone : bouton ＋ (ajout rapide) puis chaque ajout, et retour',async()=>{const fails=[];await M.goto(B+'/tableau-de-bord');await h1(M).waitFor();
 // L'appareil photo ne s'ouvre pas en test : la feuille « Ajouter » s'ouvre après l'annulation simulée.
 const openAdd=async()=>{await M.evaluate(()=>{const i=document.querySelector('nav[aria-label="Navigation mobile"] input[type=file]');if(i)i.click=()=>setTimeout(()=>i.dispatchEvent(new Event('cancel')),50)});await M.getByRole('navigation',{name:'Navigation mobile'}).getByRole('button',{name:/^Ajouter/}).click();const s=M.locator('#ajout-rapide');await s.waitFor({state:'visible'});return s};
 const hrefs=[...new Set(await (await openAdd()).locator('a[href^="/"]').evaluateAll(as=>as.map(a=>a.getAttribute('href'))))];await M.keyboard.press('Escape');
 for(const href of hrefs){try{const s=await openAdd();const t0=Date.now();await s.locator(`a[href="${href}"]`).first().click();const ms=await reach(M,new URL(B+href).pathname,t0);log('ajout',href,ms+' ms');if(ms>SLOW)fails.push(`${href} lent ${ms}`);await M.getByRole('navigation',{name:'Navigation mobile'}).getByRole('link',{name:'Accueil'}).click();await reach(M,'/tableau-de-bord',Date.now())}catch(e){fails.push(`${href} : ${e.message.split('\n')[0]}`)}}
 log('ajouts testés :',hrefs.length);if(fails.length)throw Error(fails.join(' | '))});

await step('téléphone : chaque lien de l’accueil, puis retour à l’Accueil (onglet et bouton Retour)',async()=>{const fails=[];await M.goto(B+'/tableau-de-bord');await h1(M).waitFor();
 const hrefs=[...new Set(await M.locator('main a[href^="/"]').evaluateAll(as=>as.map(a=>a.getAttribute('href'))))].filter(h=>!h.startsWith('/api/'));
 for(const [i,href] of hrefs.entries()){try{await M.goto(B+'/tableau-de-bord');await h1(M).waitFor();const all=M.locator(`main a[href="${href}"]`);const link=all.locator('visible=true').first();if(!(await link.count())){const info=await all.first().evaluate(e=>{const cs=getComputedStyle(e);const anc=e.closest('[hidden],details:not([open]),.hidden,[aria-hidden=true]');return `masqué (display ${cs.display}, ${anc?anc.tagName+'.'+(anc.className||'').toString().slice(0,60):'?'}) texte « ${e.textContent.trim().slice(0,40)} »`});log('accueil',href,info);continue}await link.scrollIntoViewIfNeeded();const t0=Date.now();
   // Appui sur le haut de l'élément (titre de carte), comme un doigt : le centre d'une grande carte peut tomber entre deux tuiles.
   const box=await link.boundingBox();await link.click({timeout:8000,position:box&&box.height>120?{x:Math.min(40,box.width/2),y:24}:undefined}).catch(async e=>{const who=await link.evaluate(el=>{const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const top=document.elementFromPoint(x,y);return `${Math.round(r.width)}×${Math.round(r.height)} à (${Math.round(x)},${Math.round(y)}) recouvert par ${top?top.tagName+'.'+String(top.className).slice(0,60)+' « '+(top.textContent||'').trim().slice(0,30)+' »':'rien'}`});throw Error('clic impossible : '+who)});const path=new URL(B+href).pathname;const ms=await reach(M,path,t0);log('accueil',href,ms+' ms');if(ms>SLOW)fails.push(`${href} lent ${ms}`);
   if(i%2){await M.goBack();await reach(M,'/tableau-de-bord',Date.now())}else{await M.getByRole('navigation',{name:'Navigation mobile'}).getByRole('link',{name:'Accueil'}).click();await reach(M,'/tableau-de-bord',Date.now())}
   // L'accueil doit rester utilisable : son premier lien répond.
   await M.locator('main a[href^="/"]').first().waitFor()}catch(e){fails.push(`${href} : ${e.message.split('\n')[0]}`)}}
 log('liens de l’accueil testés :',hrefs.length);if(fails.length)throw Error(fails.join(' | '))});

await step('téléphone : deux touches rapides de suite (la seconde l’emporte) et Retour/Suivant',async()=>{await M.goto(B+'/medicaments');await h1(M).waitFor();const tabs=M.getByRole('navigation',{name:'Navigation mobile'});await tabs.getByRole('link',{name:'Documents'}).click();await tabs.getByRole('link',{name:'Glycémie'}).click();await reach(M,'/glycemie',Date.now());const h=await h1(M).innerText();if(!/Glycémie/.test(h))throw Error('titre '+h);
 for(const u of ['/journal','/sommeil','/analyses'])await M.goto(B+u);await M.goBack();await reach(M,'/sommeil',Date.now());await M.goBack();await reach(M,'/journal',Date.now());await M.goForward();await reach(M,'/sommeil',Date.now());const s=await openMenu();await s.getByRole('link',{name:'Rendez-vous'}).first().click();await reach(M,'/rendez-vous',Date.now())});

await step('réseau lent : retour visuel immédiat après un appui (barre de chargement, indicateur sur l’onglet)',async()=>{await M.goto(B+'/journal');await h1(M).waitFor();
 // Chaque page met 1,5 s de plus à arriver, comme sur un téléphone en 4G médiocre.
 await M.route('**/*',async r=>{if(r.request().headers()['rsc']==='1'||r.request().headers()['next-router-state-tree'])await new Promise(z=>setTimeout(z,1500));await r.continue().catch(()=>{})});
 const status=M.getByRole('status').filter({hasText:'Chargement de la page…'});
 const s=await openMenu();const t0=Date.now();await s.getByRole('link',{name:'Médicaments'}).first().click();await status.waitFor({timeout:400});const shown=Date.now()-t0;await reach(M,'/medicaments',t0);await status.waitFor({state:'detached',timeout:3000});log('retour visuel menu en',shown+' ms');
 const tabs=M.getByRole('navigation',{name:'Navigation mobile'});const t1=Date.now();await tabs.getByRole('link',{name:'Glycémie'}).click();await tabs.getByRole('link',{name:'Glycémie'}).locator('.animate-spin').waitFor({timeout:400});await status.waitFor({timeout:400});log('retour visuel onglet en',(Date.now()-t1)+' ms');await reach(M,'/glycemie',t1);
 // Accueil : la barre apparaît aussi pour ses liens (sans modifier l'accueil).
 await M.goto(B+'/tableau-de-bord');await h1(M).waitFor();const l=M.locator('main a[href="/salle-de-sport"]').locator('visible=true').first();await l.scrollIntoViewIfNeeded();const t2=Date.now();await l.click();await status.waitFor({timeout:400});log('retour visuel accueil en',(Date.now()-t2)+' ms');await reach(M,'/salle-de-sport',t2);
 await M.unrouteAll({behavior:'ignoreErrors'})});
await step('ordinateur : chaque lien du menu latéral',async()=>{const fails=[];await A.goto(B+'/tableau-de-bord');const aside=A.locator('aside');for(const sum of await aside.locator('details > summary').all()){const d=sum.locator('..');if((await d.getAttribute('open'))===null&&!(await d.getAttribute('data-profils')))await sum.click()}
 const hrefs=[...new Set(await aside.locator('nav a[href^="/"]').evaluateAll(as=>as.map(a=>a.getAttribute('href'))))];
 for(const href of hrefs){try{let link=aside.locator(`nav a[href="${href}"]`).first();if(!(await link.isVisible()))await aside.locator('details',{has:link}).locator('> summary').click();const t0=Date.now();await link.click();const ms=await reach(A,href.split('#')[0],t0);log('latéral',href,ms+' ms');if(ms>SLOW)fails.push(`${href} lent ${ms}`);const cur=await aside.locator('a[aria-current=page]').first().getAttribute('href');if(cur.split('#')[0]!==href.split('#')[0]&&!href.includes('#'))fails.push(`${href} : lien actif ${cur}`)}catch(e){fails.push(`${href} : ${e.message.split('\n')[0]}`)}}
 log('liens du menu latéral :',hrefs.length);if(fails.length)throw Error(fails.join(' | '))});

await step('ordinateur : sur chaque page, tous les liens répondent et tous les boutons repliables s’ouvrent',async()=>{const fails=[];const seen=new Map();let nLinks=0,nToggles=0,nButtons=0;
 const pages=[...new Set(menu.map(h=>h.split('#')[0]))];
 for(const path of pages){await A.goto(B+path);await h1(A).waitFor();const main=A.locator('main');
  // Boutons et liens visibles : un nom accessible.
  const unnamed=await main.locator('button:visible, a[href]:visible, summary:visible').evaluateAll(els=>els.filter(e=>!(e.getAttribute('aria-label')||e.textContent||'').trim()&&!e.querySelector('img[alt]')&&!e.getAttribute('aria-labelledby')).map(e=>e.outerHTML.slice(0,80)));
  if(unnamed.length)fails.push(`${path} sans nom : ${unnamed.join(' ; ')}`);
  nButtons+=await main.locator('button:visible').count();
  for(const h of await main.locator('a[href^="/"]').evaluateAll(as=>as.map(a=>a.getAttribute('href')))){const u=h.split('#')[0];if(!u||u.startsWith('/api/')||seen.has(u))continue;const r=await A.request.get(B+u,{maxRedirects:0});seen.set(u,r.status());nLinks++;if(r.status()>=400)fails.push(`${path} → ${u} : ${r.status()}`)}
  const sums=await main.locator('details > summary:visible').all();
  for(const sum of sums.slice(0,15)){const d=sum.locator('..');const before=(await d.getAttribute('open'))!==null;await sum.click();await A.waitForTimeout(80);const after=(await d.getAttribute('open'))!==null;nToggles++;if(before===after)fails.push(`${path} : « ${(await sum.innerText()).trim().slice(0,40)} » ne s’ouvre/ferme pas`);await sum.click()}
  const pressed=await main.locator('button[aria-pressed]:visible').all();
  for(const p of pressed.slice(0,8)){if((await p.getAttribute('aria-pressed'))==='true')continue;const name=((await p.getAttribute('aria-label'))||(await p.innerText())).trim();const t0=Date.now();await p.click();nToggles++;
   // Choix unique (période) : le bouton touché devient « appuyé » ; bascule (séance) : son libellé change et un bouton de plus est « appuyé ».
   try{await A.waitForFunction(([n])=>[...document.querySelectorAll('main button[aria-pressed=true]')].some(b=>((b.getAttribute('aria-label')||b.textContent)||'').trim().startsWith(n.split(' : ')[0])),[name],{timeout:6000});log('bouton',path,name.slice(0,40),(Date.now()-t0)+' ms')}catch{fails.push(`${path} : bouton « ${name} » sans effet après 6 s`)}}
 }
 log(`pages : ${pages.length} · liens vérifiés : ${nLinks} · boutons visibles : ${nButtons} · ouvertures/fermetures testées : ${nToggles}`);if(fails.length)throw Error(fails.join(' | '))});

await step('aucune erreur JavaScript pendant tout l’audit',async()=>{if(errors.length)throw Error([...new Set(errors)].slice(0,12).join(' | '))});
const slow=report.filter(l=>/ (\d+) ms$/.test(l)).map(l=>[l,+l.match(/ (\d+) ms$/)[1]]).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0]);
console.log('  '+report.filter(l=>!/ ms$|masqué/.test(l)).join(' · '));console.log('  plus lents : '+slow.join(' · '));
fs.writeFileSync('navigation-rapport.txt',report.join('\n')+'\n\nErreurs :\n'+errors.join('\n'));
await b.close()})();
