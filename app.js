/* Interface : arbre, tableau, fiche, enregistrement, impression, imports et exports. */
{
const L = Logique, D = Dessin, esc = D.esc, $ = id => document.getElementById(id), nom = L.nom;
const FIGE = JSON.parse($('donnees').textContent); // fichier de consultation autonome
const lecture = !!FIGE, artefact = !!window.claude?.use && !FIGE;
let E = { titre: '', centre: '', personnes: {}, unions: {} }, photos = {}, demo = false, pret = false;
let vue = 'arbre', sel = '', M = null, filtre = 'tout', mode = 'simple', tri = ['', 1], db = null, depot = null, telech = null;
let T = { x: 0, y: 0, k: 1 };
const urlPhoto = k => photos[k] || (artefact && /^[\w-]+$/.test(k) ? '/_blob/' + k : '');
const dis = (t, ms = 4500) => { const m = $('mot'); m.textContent = t; m.hidden = false; clearTimeout(dis.t); dis.t = setTimeout(() => m.hidden = true, ms); };
const etat = t => $('etat').textContent = t;
const trie = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);

/* ---------- état, annulation ---------- */
const DISPO = /^(ligne|loin|tous)$/;
const cliche = () => { const c = { 'arbre/infos': trie({ titre: E.titre, centre: E.centre, ...(E.cousins ? { cousins: E.cousins } : {}) }) }; for (const p of Object.values(E.personnes)) c['personnes/' + p.id] = trie(p); for (const u of Object.values(E.unions)) c['unions/' + u.id] = trie(u); return c; };
let avant = {}, serveur = {}, pile = [], retour = [], dernier = null;
const pose = (k, j) => { const [t, id] = k.split('/'); if (t === 'arbre') { if (j) { const o = JSON.parse(j); E.titre = String(o.titre || ''); E.centre = String(o.centre || ''); E.cousins = DISPO.test(o.cousins) ? o.cousins : ''; } } else if (j) E[t][id] = JSON.parse(j); else delete E[t][id]; };
function valide(fusion) { // à appeler après chaque modification
  if (lecture) return; const c = cliche(), d = []; for (const k of new Set([...Object.keys(c), ...Object.keys(avant)])) if (c[k] !== avant[k]) d.push([k, avant[k], c[k]]);
  if (!d.length) return; const ok = fusion && dernier && dernier.f === fusion && Date.now() - dernier.t < 1500 && pile.length;
  if (ok) { const p = pile[pile.length - 1]; for (const [k, a, b] of d) { const e = p.find(x => x[0] === k); if (e) e[2] = b; else p.push([k, a, b]); } } else { pile.push(d); if (pile.length > 100) pile.shift(); }
  dernier = { f: fusion, t: Date.now() }; retour = []; avant = c; enregistre();
}
function voyage(de, vers, i) { const d = de.pop(); if (!d) return; d.forEach(e => pose(e[0], e[i])); vers.push(d); L.nettoie(E); avant = cliche(); dernier = null; if (!E.personnes[sel]) sel = ''; enregistre(); tout(); }

/* ---------- enregistrement ---------- */
let attente, enCours = false;
function enregistre() { if (demo || lecture) return; etat('Enregistrement…'); clearTimeout(attente); attente = setTimeout(ecrit, 500); }
const idb = (m, f) => new Promise((ok, non) => { const r = indexedDB.open('arbre-famille', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => non(r.error); r.onsuccess = () => { const t = r.result.transaction('k', m), q = f(t.objectStore('k')); t.oncomplete = () => { ok(q.result); r.result.close(); }; t.onerror = () => non(t.error); }; });
async function ecrit() {
  if (enCours) { attente = setTimeout(ecrit, 300); return; } enCours = true;
  try {
    if (db) {
      const c = cliche(), ks = [...new Set([...Object.keys(c), ...Object.keys(serveur)])].filter(k => c[k] !== serveur[k]); let i = 0;
      const un = async () => { while (i < ks.length) { const k = ks[i++]; if (c[k]) await db.doc(k).set(JSON.parse(c[k])); else await db.doc(k).delete(); if (c[k]) serveur[k] = c[k]; else delete serveur[k]; if (ks.length > 20) etat(`Enregistrement ${i}/${ks.length}`); } };
      await Promise.all(Array.from({ length: 5 }, un)); etat('Enregistré');
    } else { await idb('readwrite', s => s.put({ E, photos }, 'arbre')); etat('Enregistré sur cet appareil'); }
  } catch (e) { console.error(e); etat('Non enregistré'); dis(db ? 'Impossible d’enregistrer : vous n’avez peut-être qu’un accès en lecture, ou la connexion est coupée. Faites une sauvegarde locale depuis « Fichier ».' : 'Impossible d’enregistrer dans ce navigateur. Faites une sauvegarde locale depuis « Fichier ».', 9000); }
  enCours = false;
}
addEventListener('beforeunload', e => { if (!demo && !lecture && $('etat').textContent.startsWith('Enregistrement')) e.preventDefault(); });
function ecoute() { // données partagées entre appareils
  const recu = {}; let premier = true;
  for (const t of ['arbre', 'personnes', 'unions']) db.collection(t).onSnapshot(s => {
    if (s.metadata?.fromCache && !s.docs.length) return; const vus = new Set();
    for (const d of s.docs) { const k = t + '/' + d.id, j = trie(d.data()); vus.add(k); const local = avant[k]; const propre = demo || !pret || local === serveur[k]; serveur[k] = j; if (propre && !demo && local !== j) { pose(k, j); avant[k] = j; recu.ch = true; } else if (demo) (recu.dem ||= {})[k] = j; }
    if (!s.metadata?.fromCache) { for (const k of Object.keys(serveur)) if (k.startsWith(t + '/') && !vus.has(k)) { const propre = avant[k] === serveur[k]; delete serveur[k]; if (propre && !demo) { pose(k); delete avant[k]; recu.ch = true; } } recu[t] = true; }
    if (demo && Object.keys(serveur).some(k => k.startsWith('personnes/'))) { quitteDemo(); }
    if (premier && recu.arbre && recu.personnes && recu.unions) { premier = false; pret = true; if (!Object.keys(E.personnes).length) montreExemple(); else { etat('Enregistré'); demarre(); } }
    else if (pret && !demo && recu.ch) { recu.ch = false; clearTimeout(ecoute.t); ecoute.t = setTimeout(() => { if (glisse || pince) return; if (!E.personnes[sel]) sel = ''; dessine(); if (!document.activeElement?.closest('#fiche,#tableau')) { fiche(); if (vue === 'tableau') tableau(); } if (document.activeElement !== $('titre')) $('titre').value = E.titre; }, 80); }
  }, e => { console.error(e); etat('Hors connexion'); if (!pret) { pret = true; dis('Les données n’ont pas pu être chargées. Rechargez la page pour réessayer.', 9000); } });
}
function quitteDemo() { demo = false; $('bandeau').hidden = true; E = { titre: '', centre: '', personnes: {}, unions: {} }; for (const k in serveur) pose(k, serveur[k]); avant = { ...serveur }; pile = []; retour = []; sel = ''; demarre(); }
function montreExemple() { demo = true; E = familleExemple(); avant = cliche(); $('bandeau').hidden = false; etat(''); demarre(); }
function remplace(N, ph = {}) { const annulable = !demo; demo = false; $('bandeau').hidden = true; if (!annulable) { avant = {}; } E = { titre: String(N.titre || 'Ma famille'), centre: String(N.centre || ''), cousins: DISPO.test(N.cousins) ? N.cousins : '', personnes: {}, unions: {} };
  const ch = (v, n) => String(v ?? '').slice(0, n), num = v => Number.isFinite(+v) ? +v : 0, bon = v => /^[\w-]{1,80}$/.test(v || '') ? v : '';
  for (const p of Object.values(N.personnes || {})) if (bon(p.id)) E.personnes[p.id] = L.personne({ id: p.id, prenom: ch(p.prenom, 200), nom: ch(p.nom, 200), sexe: /^[MF]$/.test(p.sexe) ? p.sexe : '', naissance: ch(p.naissance, 60), deces: ch(p.deces, 60), desc: ch(p.desc, 4000), photo: bon(p.photo), couleur: /^#[0-9a-f]{6}$/i.test(p.couleur) ? p.couleur : '', dx: num(p.dx), dy: num(p.dy), mode: /^(simple|detail)$/.test(p.mode) ? p.mode : '', rang: /^(proche|loin)$/.test(p.rang) ? p.rang : '', repA: !!p.repA, parents: bon(p.parents) });
  for (const u of Object.values(N.unions || {})) if (bon(u.id)) E.unions[u.id] = L.union({ id: u.id, a: bon(u.a), b: bon(u.b), date: ch(u.date, 60), fin: !!u.fin, rep: !!u.rep, vert: /^[vh]$/.test(u.vert) ? u.vert : '', ordre: num(u.ordre) });
  for (const k in ph) if (bon(k) && /^data:image\/(jpeg|png|webp);base64,/.test(ph[k])) photos[k] = ph[k];
  L.nettoie(E); sel = ''; valide(); if (!annulable) pile = []; demarre(); }

/* ---------- arbre ---------- */
const applique = () => $('vue').setAttribute('transform', `translate(${T.x} ${T.y}) scale(${T.k})`);
const ERR = 11;
function dessine() {
  M = D.mise(E, mode, filtre); lignes();
  $('gc').innerHTML = Object.keys(M.pos).map(q => { const p = M.pos[q]; return `<g class="c${q === sel ? ' sel' : ''}${q === E.centre ? ' centre' : ''}" data-id="${esc(q)}" transform="translate(${p.x} ${p.y})">${M.cartes[q].T.map(o => D.svg(o, urlPhoto)).join('')}</g>`; }).join('');
}
function lignes() {
  const { P, N } = D.traits(M); $('gl').innerHTML = P.map(o => D.svg(o)).join('');
  const rond = (x, y, col, t, a) => `<g class="b" ${a} role="button"><circle cx="${x}" cy="${y}" r="${t === '−' ? 15 : 21}" fill="transparent"/><rect class="f" x="${x - (t.length > 1 ? 17 : ERR)}" y="${y - ERR}" width="${t.length > 1 ? 34 : 2 * ERR}" height="${2 * ERR}" rx="${ERR}" stroke="${col}" stroke-width="2"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15" fill="${col}">${t}</text></g>`;
  let b = ''; for (const n of N) { const bas = n.interne ? n.y : n.et.length || M.pos[n.u.a] && M.pos[n.u.b] ? n.y + 16 : n.y + 13;
    n.et.forEach((s, i) => b += `<text class="et" x="${n.x}" y="${n.y - 6 - (n.et.length - 1 - i) * 13}" text-anchor="middle" fill="${n.col}">${s}</text>`);
    if (n.enfants && filtre !== 'asc') b += rond(n.x, bas, n.col, n.replie ? '+' + n.replie : '−', `data-u="${esc(n.u.id)}" aria-label="${n.replie ? 'Développer' : 'Réduire'} les branches de côté"`);
    if (n.vert && !n.replie && filtre !== 'asc') { const x = n.x, y = bas + 25, v = n.vert === 'v'; b += `<g class="b" data-v="${esc(n.u.id)}" role="button" aria-label="${v ? 'Remettre ces familles en ligne' : 'Mettre ces familles en colonne'}"><title>${v ? 'Remettre ces familles en ligne' : 'Mettre ces familles en colonne'}</title><circle cx="${x}" cy="${y + 4}" r="15" fill="transparent"/><rect class="f" x="${x - ERR}" y="${y - ERR}" width="${2 * ERR}" height="${2 * ERR}" rx="5" stroke="${n.col}" stroke-width="2"/><path d="${v ? `M${x - 6} ${y}h12M${x - 5} ${y}v5M${x} ${y}v5M${x + 5} ${y}v5` : `M${x - 4} ${y - 6}v12M${x - 4} ${y - 4}h8M${x - 4} ${y + 1}h8M${x - 4} ${y + 6}h8`}" fill="none" stroke="${n.col}" stroke-width="2"/></g>`; } }
  if (filtre !== 'desc') for (const q in M.pos) if (M.ix.parents(q).length && (M.nA[q] || q === sel)) { const p = M.pos[q]; b += rond(p.x + p.w / 2, p.y - 13, '#4c5b52', M.nA[q] ? '+' + M.nA[q] : '−', `data-a="${esc(q)}" aria-label="${M.nA[q] ? 'Développer' : 'Réduire'} les ascendants"`); }
  $('gb').innerHTML = b;
}
function boite() { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of Object.values(M.pos)) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x + p.w); d = Math.max(d, p.y + p.h); } return c < a ? null : [a, b, c, d]; }
function ajuste() { const b = boite(), r = $('scene').getBoundingClientRect(); if (!b || !r.width) return; const bas = $('outils').offsetHeight + 16; T.k = Math.min(1.25, (r.width - 40) / (b[2] - b[0]), (r.height - bas - 50) / (b[3] - b[1])); T.k = Math.max(.04, T.k); T.x = (r.width - (b[0] + b[2]) * T.k) / 2; T.y = Math.max(28, (r.height - bas - (b[3] - b[1]) * T.k) / 2) - b[1] * T.k; applique(); }
function vaVers(q, k = Math.max(T.k, .85)) { const p = M.pos[q]; if (!p) return false; const r = $('scene').getBoundingClientRect(); T.k = k; T.x = r.width / 2 - (p.x + p.w / 2) * k; T.y = r.height * .42 - (p.y + p.h / 2) * k; applique(); return true; }
function zoom(f, x, y) { const r = $('scene').getBoundingClientRect(); x ??= r.width / 2; y ??= r.height / 2; const k = Math.min(3, Math.max(.04, T.k * f)); T.x = x - (x - T.x) * k / T.k; T.y = y - (y - T.y) * k / T.k; T.k = k; applique(); }
/* souris, stylet et doigts */
const doigts = new Map(); let glisse = null, pince = null; const toile = $('toile');
const local = e => { const r = toile.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
toile.addEventListener('pointerdown', e => {
  if (e.button > 0) return; try { toile.setPointerCapture(e.pointerId); } catch {} doigts.set(e.pointerId, local(e)); document.activeElement?.blur?.();
  if (doigts.size === 2) { finGlisse(true); const [a, b] = [...doigts.values()]; pince = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; }
  if (doigts.size > 2) return; const c = e.target.closest('.c'), b = e.target.closest('.b'); glisse = { p: local(e), t: { ...T }, id: !b && c?.dataset.id, b, bouge: false };
});
toile.addEventListener('pointermove', e => {
  if (!doigts.has(e.pointerId)) return; const q = local(e); doigts.set(e.pointerId, q);
  if (pince && doigts.size >= 2) { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; T.x += x - pince.x; T.y += y - pince.y; zoom(d / (pince.d || 1), x, y); pince = { d, x, y }; return; }
  if (!glisse) return; const dx = q[0] - glisse.p[0], dy = q[1] - glisse.p[1]; if (!glisse.bouge && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 9 : 4)) return;
  if (!glisse.bouge) { glisse.bouge = true; toile.classList.add('tire'); if (glisse.id && !lecture) { let g = new Set([glisse.id]); if ($('groupe').checked) { g = L.descendants(M.ix, [glisse.id]); [...g].forEach(x => M.ix.uns[x].forEach(u => { const c = M.ix.conjoint(u, x); if (c) g.add(c); })); }
    glisse.g = [...g].filter(x => M.pos[x]).map(x => ({ x, p: E.personnes[x], o: { ...M.pos[x] }, dx: E.personnes[x].dx || 0, dy: E.personnes[x].dy || 0, el: $('gc').querySelector(`[data-id="${CSS.escape(x)}"]`) })); } }
  if (glisse.g) { const mx = dx / T.k, my = dy / T.k; for (const g of glisse.g) { g.p.dx = Math.round(g.dx + mx); g.p.dy = Math.round(g.dy + my); const p = M.pos[g.x]; p.x = g.o.x + g.p.dx - g.dx; p.y = g.o.y + g.p.dy - g.dy; g.el?.setAttribute('transform', `translate(${p.x} ${p.y})`); } glisse.r ||= requestAnimationFrame(() => { if (glisse) glisse.r = 0; lignes(); }); }
  else { T.x = glisse.t.x + dx; T.y = glisse.t.y + dy; applique(); }
});
function finGlisse(abandon) { const g = glisse; glisse = null; toile.classList.remove('tire'); if (!g) return; if (g.g) { valide(); dessine(); } else if (!g.bouge && !abandon) {
  if (g.b) { if (g.b.dataset.u) bascule('u', g.b.dataset.u); else if (g.b.dataset.v) bascule('v', g.b.dataset.v); else bascule('a', g.b.dataset.a); } else if (g.id) choisit(g.id); else if (sel) choisit(''); } }
for (const t of ['pointerup', 'pointercancel']) toile.addEventListener(t, e => { doigts.delete(e.pointerId); if (pince) { if (doigts.size < 2) pince = null; } else finGlisse(t === 'pointercancel'); });
toile.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = local(e); if (e.shiftKey && !e.ctrlKey) { T.x -= e.deltaY || e.deltaX; applique(); } else zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016) * (e.ctrlKey ? 4 : 1)), x, y); }, { passive: false });
function bascule(t, id) { // la case touchée reste au même endroit de l'écran
  const o = t !== 'a' ? E.unions[id] : E.personnes[id], rep = t !== 'a' ? [o.a, o.b].find(q => M.pos[q]) : id, a = M.pos[rep]; if (t === 'u') o.rep = !o.rep; else if (t === 'v') o.vert = M.col.par[id] && o.vert !== 'h' ? 'h' : 'v'; else o.repA = !o.repA; valide(); dessine(); const b = M.pos[rep]; if (a && b) { T.x += (a.x - b.x) * T.k; T.y += (a.y - b.y) * T.k; applique(); } if (sel) fiche(); }
function choisit(id, va) { sel = id; if (vue === 'arbre') { dessine(); const large = $('fiche').hidden; fiche(); if (id && (va || (large && !visible(id)))) { if (!M.pos[id]) { deplie(id); } vaVers(id, va ? undefined : T.k); } } else { fiche(); $('tableau').querySelectorAll('tr').forEach(r => r.classList.toggle('sel', r.dataset.id === id)); if (va) $('tableau').querySelector('tr.sel')?.scrollIntoView({ block: 'center' }); } }
const visible = id => { const p = M.pos[id], r = $('scene').getBoundingClientRect(); return p && p.x * T.k + T.x > 0 && (p.x + p.w) * T.k + T.x < r.width && (p.y + p.h) * T.k + T.y < r.height && p.y * T.k + T.y > 0; };
function deplie(id) { filtre = $('filtre').value = 'tout'; for (const o of [...Object.values(E.unions).map(u => [u, 'rep']), ...Object.values(E.personnes).map(p => [p, 'repA'])]) if (o[0][o[1]]) { const V = L.visibles(E, M.ix, 'tout'); if (V.vis.has(id)) break; o[0][o[1]] = false; } valide(); dessine(); }

/* ---------- fiche ---------- */
const phrases = t => (String(t).trim().match(/[^.!?…]+[.!?…]*/g) || []).filter(s => /\S/.test(s)).length;
function fiche() {
  const f = $('fiche'), p = E.personnes[sel]; const change = f.hidden !== !p; f.hidden = !p; if (!p) { f.innerHTML = ''; return; } const ix = L.index(E), li = L.parente(E, ix, E.centre)(sel);
  const bt = (id, x = '') => `<div class="pers"><button data-va="${esc(id)}">${esc(nom(E.personnes[id]))}${x}</button></div>`;
  const u = E.unions[p.parents], fr = u ? ix.enf[u.id].filter(q => q !== sel) : [], demi = ix.parents(sel).flatMap(q => ix.enfants(q)).filter((q, i, a) => q !== sel && !fr.includes(q) && a.indexOf(q) === i);
  const src = p.photo && urlPhoto(p.photo), dates = [p.naissance && 'Naissance : ' + p.naissance, p.deces && 'Décès : ' + p.deces].filter(Boolean).map(esc).join('<br>');
  const pa = i => { const q = u && (i ? u.b : u.a); const t = E.personnes[q]?.sexe; const n = t === 'M' ? 'père' : t === 'F' ? 'mère' : ''; return q ? `<div class="pers"><button data-va="${esc(q)}">${esc(nom(E.personnes[q]))} <span class="note">${n}</span></button>${lecture ? '' : `<button data-par="${i}" title="Changer">Changer</button>`}</div>` : lecture ? '' : `<button data-par="${i}">+ ${i ? 'Mère' : 'Père'}</button> `; };
  const tete = `<div class="t">${lecture ? (src ? `<div id="photo" class="on" style="flex:none"><img src="${esc(src)}" alt=""></div>` : '') : `<button id="photo" class="${src ? 'on' : ''}" aria-label="Photo">${src ? `<img src="${esc(src)}" alt="Photo">` : '<svg viewBox="0 0 24 24" width="30" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg><br>Ajouter une photo'}</button>`}<div><h2>${esc(nom(p))}</h2><p class="note">${esc(li)}</p></div><button id="ferme" aria-label="Fermer la fiche">Fermer</button></div>`;
  const corps = lecture ? `<p style="margin-top:12px">${dates}</p><p>${esc(p.desc)}</p>` : `<div class="rang"><button id="metPhoto" class="fort">${src ? 'Changer la photo' : 'Choisir une photo'}</button>${src ? '<button id="cadrePhoto">Recadrer</button><button id="otePhoto">Retirer</button>' : ''}<button id="reprendPhoto">Reprendre une photo de l’arbre</button></div>
  <div class="deux"><label class="l">Prénom<input id="f_prenom" data-c="prenom" value="${esc(p.prenom)}" autocomplete="off"></label><label class="l">Nom<input id="f_nom" data-c="nom" value="${esc(p.nom)}" autocomplete="off"></label>
  <label class="l">Date de naissance<input id="f_naissance" data-c="naissance" value="${esc(p.naissance)}" placeholder="12/03/1902 ou 1902" autocomplete="off"></label><label class="l">Date de décès<input id="f_deces" data-c="deces" value="${esc(p.deces)}" autocomplete="off"></label></div>
  <label class="l">Sexe<select id="f_sexe" data-c="sexe"><option value="">Non précisé</option><option value="F"${p.sexe === 'F' ? ' selected' : ''}>Femme</option><option value="M"${p.sexe === 'M' ? ' selected' : ''}>Homme</option></select></label>
  ${L.directs(E, ix).has(sel) ? '<p class="note" style="margin:10px 0 0">Lignée directe : toujours affichée en ligne.</p>' : `<div class="rang" style="gap:6px 18px" role="group" aria-label="Place dans l’arbre"><label class="coche"><input type="checkbox" id="r_proche" data-r="proche"${p.rang === 'proche' ? ' checked' : ''}>Parent proche <span class="note">(en ligne)</span></label><label class="coche"><input type="checkbox" id="r_loin" data-r="loin"${p.rang === 'loin' ? ' checked' : ''}>Cousin éloigné <span class="note">(en colonne)</span></label></div>`}
  <label class="l">Description <span id="nph"></span><textarea id="f_desc" data-c="desc">${esc(p.desc)}</textarea></label>`;
  f.innerHTML = tete + corps + `<h3>Parents</h3>${pa(0)}${pa(1)}${!lecture || fr.length + demi.length ? '<h3>Frères et sœurs</h3>' : ''}${fr.map(q => bt(q)).join('')}${demi.map(q => bt(q, ' <span class="note">demi</span>')).join('')}${lecture ? '' : u ? '<button data-frere>+ Frère ou sœur</button>' : '<p class="note">Ajoutez d’abord un parent.</p>'}
  <h3>Couples et enfants</h3>${ix.uns[sel].map(v => { const c = ix.conjoint(v, sel); return `<div class="fam">${c ? `<div class="pers"><button data-va="${esc(c)}"><b>${esc(nom(E.personnes[c]))}</b></button></div>` : `<p class="note">Autre parent non précisé</p>${lecture ? '' : `<button data-autre="${v.id}">+ Autre parent</button>`}`}
    ${lecture ? (v.date ? `<p class="note">Union : ${esc(v.date)}${v.fin ? ', séparés' : ''}</p>` : '') : c ? `<div class="ligne"><input type="text" id="u_${v.id}" data-ud="${v.id}" value="${esc(v.date)}" placeholder="Date d’union" aria-label="Date d’union" autocomplete="off"><label><input type="checkbox" id="s_${v.id}" data-uf="${v.id}"${v.fin ? ' checked' : ''}>Séparés</label></div>` : ''}
    ${ix.enf[v.id].map(q => bt(q)).join('')}${!lecture && ix.enf[v.id].length ? `<label class="l" style="margin:4px 0 8px">Enfants et petits-enfants (hors lignée directe)<select id="v_${v.id}" data-uv="${v.id}"><option value="">Selon le réglage général</option><option value="v"${v.vert === 'v' ? ' selected' : ''}>En colonne, à la verticale</option><option value="h"${v.vert === 'h' ? ' selected' : ''}>En ligne, à l’horizontale</option></select></label>` : ''}${lecture ? '' : `<button data-enf="${v.id}">+ Enfant</button>`}</div>`; }).join('')}
  ${lecture ? '' : `<div class="rang"><button data-conj>+ ${ix.uns[sel].some(v => ix.conjoint(v, sel)) ? 'Remariage ou autre union' : 'Conjoint(e)'}</button>${ix.uns[sel].length ? '' : '<button data-enf="">+ Enfant</button>'}</div>
  <h3>Couleur de la case</h3><div class="teintes">${D.TEINTES.map(c => `<button data-t="${c}" aria-pressed="${p.couleur === c}" aria-label="${c ? 'Couleur ' + c : 'Blanc'}" style="background:${c || '#fff'}"></button>`).join('')}<input type="color" id="f_coul" value="${p.couleur || '#ffffff'}" aria-label="Autre couleur" style="width:48px;min-height:40px;padding:3px"></div>
  <div class="rang"><button data-etend="desc">Étendre à la descendance</button><button data-etend="asc">Étendre à la famille d’origine</button></div>
  <h3>Affichage</h3><select id="f_mode" aria-label="Taille de cette case"><option value="">Case comme les autres</option><option value="simple"${p.mode === 'simple' ? ' selected' : ''}>Toujours simple</option><option value="detail"${p.mode === 'detail' ? ' selected' : ''}>Toujours détaillée</option></select>
  <div class="rang">${ix.parents(sel).length ? `<button id="repA">${p.repA ? 'Développer' : 'Réduire'} les ascendants</button>` : ''}${sel !== E.centre ? '<button id="centre">Définir comme personne centrale</button>' : ''}<button id="suppr" class="danger">Supprimer cette personne</button></div>`}`;
  compte(); f.scrollTop = f.dataset.id === sel ? f.scrollTop : 0; f.dataset.id = sel; if (change && vue === 'arbre') applique();
}
const compte = () => { const n = $('nph'); if (n) { const c = phrases($('f_desc').value); n.textContent = `(${c} sur 3 phrases)`; n.style.color = c > 3 ? 'var(--vif)' : ''; } };
$('fiche').addEventListener('input', e => { const p = E.personnes[sel], c = e.target.dataset.c; if (!p) return; if (c) { p[c] = e.target.value; compte(); valide(sel + c); clearTimeout(fiche.t); fiche.t = setTimeout(() => { vue === 'arbre' ? dessine() : tableau(); }, 200); } else if (e.target.id === 'f_coul') { p.couleur = e.target.value; valide(sel + 'coul'); redessine(); } });
$('fiche').addEventListener('change', e => { const p = E.personnes[sel], d = e.target.dataset; if (!p) return; if (d.c) { fiche.t && clearTimeout(fiche.t); if (e.target.matches('select')) fiche(); else $('fiche').querySelector('h2').textContent = nom(p); redessine(); } if (d.ud) { E.unions[d.ud].date = e.target.value.trim(); valide(); redessine(); } if (d.r) { p.rang = e.target.checked ? d.r : ''; valide(); redessine(); fiche(); if (vue === 'arbre' && !visible(sel)) vaVers(sel, T.k); } if (d.uv) { E.unions[d.uv].vert = e.target.value; valide(); redessine(); } if (d.uf) { E.unions[d.uf].fin = e.target.checked; valide(); redessine(); } if (e.target.id === 'f_mode') { p.mode = e.target.value; valide(); redessine(); } });
$('fiche').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const p = E.personnes[sel], d = b.dataset, ix = L.index(E);
  if (d.va) return choisit(d.va, true); if (b.id === 'ferme') return choisit(''); if (lecture) return;
  if (b.id === 'photo' || b.id === 'metPhoto') prendPhoto(sel);
  else if (b.id === 'cadrePhoto') recadre(sel).catch(x => { console.error(x); dis('Cette photo n’a pas pu être ouverte.'); });
  else if (b.id === 'reprendPhoto') reprend(sel);
  else if (b.id === 'otePhoto') { p.photo = ''; fini(); }
  else if (d.par !== undefined) choixParent(sel, +d.par);
  else if ('frere' in d) choisir('Ajouter un frère ou une sœur', { nom: p.nom, exclus: [sel, ...L.ascendants(ix, [sel]), ...L.descendants(ix, [sel])], libre: q => !E.personnes[q].parents }, q => { E.personnes[q].parents = p.parents; });
  else if (d.enf !== undefined) { const u = E.unions[d.enf], pere = u && [u.a, u.b].map(q => E.personnes[q]).find(q => q?.sexe === 'M') || p; const id = sel; choisir('Ajouter un enfant', { nom: pere.nom, exclus: [...L.ascendants(ix, [sel, u && ix.conjoint(u, sel)].filter(Boolean)), sel], libre: q => !E.personnes[q].parents }, q => { let v = u; if (!v) { v = L.union(E.personnes[id].sexe === 'F' ? { b: id } : { a: id }); E.unions[v.id] = v; } E.personnes[q].parents = v.id; }); }
  else if ('conj' in d) { const id = sel; choisir('Ajouter un conjoint ou une conjointe', { exclus: [id, ...ix.uns[id].map(u => ix.conjoint(u, id))], sexe: p.sexe === 'F' ? 'M' : p.sexe === 'M' ? 'F' : '' }, q => { const u = L.union({ a: id, b: q }); E.unions[u.id] = u; }); }
  else if (d.autre) { const u = E.unions[d.autre], id = sel; choisir('Ajouter l’autre parent', { exclus: [id, ...ix.enf[u.id], ...L.descendants(ix, ix.enf[u.id])], sexe: p.sexe === 'F' ? 'M' : p.sexe === 'M' ? 'F' : '' }, q => { const v = L.trouveUnion(E, id, q); if (v) ix.enf[u.id].forEach(k => E.personnes[k].parents = v.id); else if (u.a) u.b = q; else u.a = q; L.nettoie(E); }); }
  else if (d.t !== undefined) { p.couleur = d.t; fini(); }
  else if (d.etend) { let g; if (d.etend === 'desc') { g = L.descendants(ix, [sel]); [...g].forEach(x => ix.uns[x].forEach(u => { const c = ix.conjoint(u, x); if (c) g.add(c); })); } else { const X = JSON.parse(JSON.stringify(E)); Object.values(X.unions).forEach(u => u.rep = false); Object.values(X.personnes).forEach(q => q.repA = q.id === sel); const V = L.visibles(X, L.index(X)).vis; g = new Set([sel, ...Object.keys(E.personnes).filter(x => !V.has(x))]); }
    g.forEach(x => E.personnes[x].couleur = p.couleur); fini(); dis(`Couleur appliquée à ${g.size} personne${g.size > 1 ? 's' : ''}.`); }
  else if (b.id === 'repA') bascule('a', sel);
  else if (b.id === 'centre') { E.centre = sel; fini(); if (vue === 'arbre') vaVers(sel); }
  else if (b.id === 'suppr') confirme(`Supprimer ${nom(p)} ?`, 'Ses enfants et ses parents restent dans l’arbre. Vous pourrez annuler.', 'Supprimer', () => { delete E.personnes[sel]; L.nettoie(E); sel = ''; fini(); });
});
const redessine = () => { vue === 'arbre' ? dessine() : tableau(); };
function fini() { valide(); redessine(); fiche(); }
function choixParent(id, i) { const ix = L.index(E), p = E.personnes[id], u = E.unions[p.parents], act = u && (i ? u.b : u.a); choisir(act ? 'Changer ce parent' : i ? 'Ajouter la mère' : 'Ajouter le père', { nom: i ? '' : p.nom, sexe: i ? 'F' : 'M', exclus: [...L.descendants(ix, [id]), u && (i ? u.a : u.b)], retirer: act }, q => L.definirParent(E, id, i, q)); }

/* choisir ou créer une personne */
function choisir(titre, o, fait) {
  const d = $('dChoix'), ex = new Set(o.exclus || []); let s = o.sexe || '';
  d.innerHTML = `<h2 id="dcT">${esc(titre)}</h2><h3>Nouvelle personne</h3><form style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><input id="cP" placeholder="Prénom" aria-label="Prénom" autocomplete="off"><input id="cN" placeholder="Nom" aria-label="Nom" value="${esc(o.nom || '')}" autocomplete="off"><select id="cS" aria-label="Sexe"><option value="">Sexe non précisé</option><option value="F"${s === 'F' ? ' selected' : ''}>Femme</option><option value="M"${s === 'M' ? ' selected' : ''}>Homme</option></select><button class="fort">Ajouter</button></form>
  <h3>Ou relier une personne déjà dans l’arbre</h3><input id="cR" type="search" placeholder="Chercher un nom" aria-label="Chercher un nom" autocomplete="off"><div class="choix" id="cL"></div><div class="pied">${o.retirer ? '<button id="cX" class="danger">Retirer ce lien</button>' : ''}<button id="cF">Fermer</button></div>`;
  const l = () => { const q = L.plat($('cR').value), r = Object.values(E.personnes).filter(p => !ex.has(p.id) && (!o.libre || o.libre(p.id)) && L.plat(nom(p)).includes(q)).sort((a, b) => nom(a).localeCompare(nom(b), 'fr')).slice(0, 60); $('cL').innerHTML = r.map(p => `<button data-q="${esc(p.id)}">${esc(nom(p))}<small>${esc([p.naissance, p.deces].filter(Boolean).join(' – '))}</small></button>`).join('') || '<p class="note" style="padding:10px;margin:0">Personne ne correspond.</p>'; };
  const ok = q => { d.close(); fait(q); L.nettoie(E); fini(); if (vue === 'arbre' && sel && !visible(sel)) vaVers(sel, T.k); };
  l(); $('cR').oninput = l; $('cL').onclick = e => { const b = e.target.closest('button'); if (b) ok(b.dataset.q); };
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const p = L.personne({ prenom: $('cP').value.trim(), nom: $('cN').value.trim(), sexe: $('cS').value }); E.personnes[p.id] = p; ok(p.id); };
  $('cF').onclick = () => d.close(); if (o.retirer) $('cX').onclick = () => ok(''); d.showModal(); $('cP').focus();
}
function confirme(t, x, b, oui) { const d = $('dInfo'); d.innerHTML = `<h2>${esc(t)}</h2><p style="margin-top:10px">${esc(x)}</p><div class="pied"><button id="iN">Fermer</button><button id="iO" class="fort">${esc(b)}</button></div>`; $('iN').onclick = () => d.close(); $('iO').onclick = () => { d.close(); oui(); }; d.showModal(); }

/* ---------- photos ---------- */
function prendPhoto(id) { $('fPhoto').dataset.id = id; $('fPhoto').click(); }
const enBlob = u => { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };
async function range(u) { if (depot && !demo) { const r = await depot.upload(enBlob(u)); photos[r.id] = u; return r.id; } if (db && !demo) throw Error('photo'); const k = L.uid(); photos[k] = u; return k; }
$('fPhoto').onchange = async e => { const f = e.target.files[0], id = e.target.dataset.id; e.target.value = ''; if (!f || !E.personnes[id]) return; const u = URL.createObjectURL(f); try { await cadre(id, u, f.size); } catch (x) { console.error(x); dis('Cette image n’a pas pu être ouverte. Essayez avec un fichier JPEG ou PNG.'); } finally { URL.revokeObjectURL(u); } };
async function recadre(id) { const u = await donneesPhoto(E.personnes[id].photo); if (!u) return dis('Cette photo n’a pas pu être ouverte.'); await cadre(id, u, enBlob(u).size); }

/* éditeur : la photo glisse sous un cadre fixe ; seule la zone du cadre est enregistrée */
const RATIO = 82 / 66, poids = o => o < 1e6 ? Math.max(1, Math.round(o / 1000)) + ' Ko' : (o / 1e6).toFixed(1).replace('.', ',') + ' Mo';
const toileDe = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return [c, x]; };
async function cadre(id, url, octets) {
  const img = new Image(); img.src = url; await img.decode(); const nw = img.naturalWidth, nh = img.naturalHeight; if (!nw || !nh) throw Error('image vide');
  const d = $('dPhoto'), max = Math.min(1, 3800 / Math.max(nw, nh)); let [S, sx] = toileDe(nw * max, nh * max), P, k = 1, kmin = 1, x = 0, y = 0, sortie = null, minuteur; sx.drawImage(img, 0, 0, S.width, S.height); img.src = '';
  let qui = new Set([id]), autres = new Set(); const ix = L.index(E), p0 = E.personnes[id];
  [...ix.uns[id].map(u => ix.conjoint(u, id)), ...(ix.enf[p0.parents] || []), ...ix.enfants(id), ...ix.parents(id)].filter(q => q && q !== id).forEach(q => autres.add(q)); if (p0.photo) for (const q in E.personnes) if (E.personnes[q].photo === p0.photo) autres.add(q); autres.delete(id);
  d.innerHTML = `<h2 id="phT">Recadrer la photo</h2><div class="phg"><div><canvas id="phC" tabindex="0" aria-label="Photo à placer sous le cadre. Glissez pour déplacer, pincez ou utilisez la molette pour agrandir."></canvas>
    <div class="phz"><button id="phM" aria-label="Réduire">−</button><input type="range" id="phZ" min="0" max="100" value="0" aria-label="Agrandissement"><button id="phP" aria-label="Agrandir">+</button><button id="phR">Tourner</button></div><p class="note">Glissez la photo sous le cadre. La partie assombrie sera supprimée du fichier.</p></div>
    <div><h3 style="margin-top:0">Pour qui ?</h3><div id="phQ"></div><input id="phS" type="search" placeholder="Ajouter une autre personne" aria-label="Ajouter une autre personne" autocomplete="off"><div id="phL" class="choix" hidden></div>
    <h3>Taille du fichier</h3><select id="phD" aria-label="Résolution"><option value="240">Légère (240 pixels de large)</option><option value="400" selected>Normale (400 pixels de large)</option><option value="800">Haute, pour grande impression (800 pixels)</option></select>
    <label class="l" for="phJ">Qualité JPEG : <b id="phJt"></b></label><input type="range" id="phJ" min="40" max="95" step="5" value="85"><p id="phO" class="phO"></p><p id="phA" class="note" style="color:var(--vif)"></p></div></div>
    <div class="pied"><button id="phF">Fermer</button><button id="phE">Enregistrer et recadrer pour quelqu’un d’autre</button><button id="phV" class="fort">Enregistrer</button></div>`;
  const C = $('phC'), g = C.getContext('2d'); let W, H, cw, ch, cx, cy, dpr;
  const apercuS = () => { const r = Math.min(1, 1400 / Math.max(S.width, S.height)); let q; [P, q] = toileDe(S.width * r, S.height * r); q.drawImage(S, 0, 0, P.width, P.height); };
  const borne = () => { k = Math.min(Math.max(k, kmin), kmin * 12); x = Math.min(cx, Math.max(cx + cw - S.width * k, x)); y = Math.min(cy, Math.max(cy + ch - S.height * k, y)); };
  const trace = () => { borne(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#2a332e'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(P, x, y, S.width * k, S.height * k); g.fillStyle = '#0b1a12b8'; g.beginPath(); g.rect(0, 0, W, H); g.rect(cx, cy, cw, ch); g.fill('evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(cx, cy, cw, ch);
    $('phZ').value = Math.log(k / kmin) / Math.log(12) * 100; sortie = null; clearTimeout(minuteur); minuteur = setTimeout(mesure, 180); };
  const centre = () => { kmin = Math.max(cw / S.width, ch / S.height); k = kmin; x = cx + (cw - S.width * k) / 2; y = cy + (ch - S.height * k) * .3; trace(); };
  const grossit = (f, px = cx + cw / 2, py = cy + ch / 2) => { const n = Math.min(Math.max(k * f, kmin), kmin * 12); x = px - (px - x) * n / k; y = py - (py - y) * n / k; k = n; trace(); };
  const decoupe = () => { // réduction par moitiés pour garder une image nette
    if (sortie) return sortie; let sw = cw / k, sh = ch / k, a = (cx - x) / k, b = (cy - y) / k, s = S; const w = Math.max(1, Math.round(Math.min(+$('phD').value, sw))), h = Math.round(w * RATIO);
    while (sw > w * 2) { const [c, q] = toileDe(sw / 2, sh / 2); q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.drawImage(s, a, b, sw, sh, 0, 0, c.width, c.height); s = c; a = b = 0; sw = c.width; sh = c.height; }
    const [c, q] = toileDe(w, h); q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); q.drawImage(s, a, b, sw, sh, 0, 0, w, h); const u = c.toDataURL('image/jpeg', $('phJ').value / 100); return sortie = { u, w, h, o: Math.round((u.length - 23) * .75), net: cw / k }; };
  function mesure() { if (!d.open) return; const r = decoupe(); $('phO').innerHTML = `<b>${poids(r.o)}</b> au lieu de ${poids(octets)}<br><span class="note">${r.w} × ${r.h} pixels, image d’origine ${nw} × ${nh}</span>`; $('phA').textContent = r.net < 130 ? 'La zone choisie est très petite : la photo sera floue à l’impression.' : ''; }
  const gens = () => { $('phQ').innerHTML = [...qui, ...[...autres].filter(q => !qui.has(q))].map(q => `<label class="coche"><input type="checkbox" data-q="${esc(q)}"${qui.has(q) ? ' checked' : ''}>${esc(nom(E.personnes[q]))}${E.personnes[q].photo && q !== id ? ' <span class="note">(a déjà une photo)</span>' : ''}</label>`).join(''); bouton(); };
  const bouton = () => { $('phV').disabled = $('phE').disabled = !qui.size; $('phV').textContent = qui.size > 1 ? `Enregistrer pour ${qui.size} personnes` : 'Enregistrer'; };
  const taille = () => { const r = C.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1); C.width = W * dpr; C.height = H * dpr; ch = Math.min(H - 28, (W - 28) * RATIO); cw = ch / RATIO; cx = (W - cw) / 2; cy = (H - ch) / 2; };
  gens(); apercuS(); if (!d.open) d.showModal(); taille(); centre(); $('phJt').textContent = '85 %';
  const suit = new ResizeObserver(() => { const r = C.getBoundingClientRect(); if (r.width && Math.abs(r.width - W) + Math.abs(r.height - H) > 1) { const z = k / kmin, mx = (cx + cw / 2 - x) / k, my = (cy + ch / 2 - y) / k; taille(); kmin = Math.max(cw / S.width, ch / S.height); k = kmin * z; x = cx + cw / 2 - mx * k; y = cy + ch / 2 - my * k; trace(); } }); suit.observe(C);
  const D2 = new Map(), pos = e => { const r = C.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  C.onpointerdown = e => { try { C.setPointerCapture(e.pointerId); } catch {} D2.set(e.pointerId, pos(e)); };
  C.onpointermove = e => { const a = D2.get(e.pointerId); if (!a) return; const n = pos(e); if (D2.size === 1) { x += n[0] - a[0]; y += n[1] - a[1]; D2.set(e.pointerId, n); trace(); } else { const o = [...D2].find(([i]) => i !== e.pointerId)[1], da = Math.hypot(a[0] - o[0], a[1] - o[1]), dn = Math.hypot(n[0] - o[0], n[1] - o[1]); x += (n[0] - a[0]) / 2; y += (n[1] - a[1]) / 2; D2.set(e.pointerId, n); grossit(dn / (da || 1), (n[0] + o[0]) / 2, (n[1] + o[1]) / 2); } };
  C.onpointerup = C.onpointercancel = e => D2.delete(e.pointerId);
  C.onwheel = e => { e.preventDefault(); grossit(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0015)), ...pos(e)); };
  C.onkeydown = e => { const m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (m) { e.preventDefault(); x += m[0]; y += m[1]; trace(); } else if (e.key === '+' || e.key === '-') grossit(e.key === '+' ? 1.15 : 1 / 1.15); };
  $('phZ').oninput = e => grossit(kmin * 12 ** (e.target.value / 100) / k); $('phP').onclick = () => grossit(1.2); $('phM').onclick = () => grossit(1 / 1.2);
  $('phR').onclick = () => { const [c, q] = toileDe(S.height, S.width); q.translate(c.width, 0); q.rotate(Math.PI / 2); q.drawImage(S, 0, 0); S = c; apercuS(); centre(); };
  $('phD').onchange = trace; $('phJ').oninput = e => { $('phJt').textContent = e.target.value + ' %'; trace(); };
  $('phQ').onchange = e => { const q = e.target.dataset.q; if (e.target.checked) qui.add(q); else { qui.delete(q); autres.add(q); } bouton(); };
  $('phS').oninput = () => { const q = L.plat($('phS').value), r = q ? Object.values(E.personnes).filter(p => !qui.has(p.id) && L.plat(nom(p)).includes(q)).slice(0, 8) : []; $('phL').hidden = !q; $('phL').innerHTML = r.map(p => `<button data-q="${esc(p.id)}">${esc(nom(p))}<small>${esc(L.annee(p.naissance) || '')}</small></button>`).join('') || '<p class="note" style="padding:10px;margin:0">Personne ne correspond.</p>'; };
  $('phL').onclick = e => { const b = e.target.closest('button'); if (b) { qui.add(b.dataset.q); $('phS').value = ''; $('phL').hidden = true; gens(); } };
  const garde = async encore => { const l = [...qui].filter(q => E.personnes[q]); if (!l.length) return; const bs = [$('phV'), $('phE')]; bs.forEach(b => b.disabled = true);
    try { const c = await range(decoupe().u); l.forEach(q => { E.personnes[q].photo = c; autres.add(q); }); fini(); dis(l.length > 1 ? `Photo enregistrée pour ${l.length} personnes.` : `Photo enregistrée pour ${nom(E.personnes[l[0]])}.`);
      if (encore) { qui = new Set(); l.forEach(q => autres.delete(q)); id = ''; gens(); $('phT').textContent = 'Recadrer la même photo pour quelqu’un d’autre'; $('phS').focus(); } else d.close(); }
    catch (x) { console.error(x); $('phA').textContent = x.message === 'photo' ? 'Seuls le propriétaire et les éditeurs de l’arbre peuvent ajouter des photos.' : 'La photo n’a pas pu être enregistrée. Vérifiez la connexion, puis réessayez.'; bouton(); } };
  $('phV').onclick = () => garde(false); $('phE').onclick = () => garde(true); $('phF').onclick = () => d.close();
  d.onclose = () => { suit.disconnect(); clearTimeout(minuteur); d.innerHTML = ''; S = P = sortie = null; };
}
function reprend(id) { // même photo, déjà présente dans l'arbre
  const G = {}; for (const p of Object.values(E.personnes)) if (p.photo && urlPhoto(p.photo)) (G[p.photo] ||= []).push(nom(p)); const d = $('dInfo');
  d.innerHTML = `<h2>Reprendre une photo de l’arbre</h2><p class="note" style="margin-top:6px">La même photo servira aux deux personnes, sans alourdir l’arbre.</p><div class="gal">${Object.entries(G).filter(([k]) => k !== E.personnes[id].photo).map(([k, n]) => `<button data-k="${esc(k)}"><img src="${esc(urlPhoto(k))}" alt="">${esc(n.slice(0, 2).join(', '))}${n.length > 2 ? ` et ${n.length - 2} autre${n.length > 3 ? 's' : ''}` : ''}</button>`).join('') || '<p>Aucune autre photo dans l’arbre pour le moment.</p>'}</div><div class="pied"><button id="iN">Fermer</button></div>`;
  $('iN').onclick = () => d.close(); d.querySelector('.gal').onclick = e => { const b = e.target.closest('button'); if (b) { E.personnes[id].photo = b.dataset.k; d.close(); fini(); dis('Photo reprise. Utilisez « Recadrer » pour cadrer autrement.'); } }; d.showModal();
}
const cacheP = {}; async function donneesPhoto(k) { if (photos[k]) { if (photos[k].startsWith('data:image/jpeg')) return photos[k]; } if (k in cacheP) return cacheP[k]; try { const i = new Image(); i.src = urlPhoto(k); await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return cacheP[k] = c.toDataURL('image/jpeg', .86); } catch { return cacheP[k] = null; } }

/* ---------- tableau ---------- */
const COLS = [['prenom', 'Prénom', 140], ['nom', 'Nom', 140], ['naissance', 'Naissance', 115], ['deces', 'Décès', 115], ['sexe', 'Sexe', 90], ['p0', 'Père', 150], ['p1', 'Mère', 150], ['conj', 'Conjoint(e)s', 170], ['desc', 'Description', 330], ['lien', 'Lien de parenté', 170], ['rang', 'Place dans l’arbre', 165], ['couleur', 'Couleur', 70]], TXT = ['prenom', 'nom', 'naissance', 'deces'];
function tableau() {
  const ix = L.index(E), dir = L.directs(E, ix), li = L.parente(E, ix, E.centre), n = q => q ? nom(E.personnes[q]) : ''; const lg = Object.values(E.personnes).map(p => { const u = E.unions[p.parents]; return { p, p0: u?.a || '', p1: u?.b || '', conj: ix.uns[p.id].map(v => ix.conjoint(v, p.id)).filter(Boolean), lien: li(p.id) }; });
  const v = l => { const c = tri[0]; return c === 'naissance' || c === 'deces' ? L.cleDate(l.p[c]) : c === 'p0' || c === 'p1' ? n(l[c]) : c === 'conj' ? l.conj.map(n).join() : c === 'lien' ? l.lien : l.p[c] || ''; };
  if (tri[0]) lg.sort((a, b) => { const x = v(a), y = v(b); return (typeof x === 'number' ? x - y : x === '' ? (y === '' ? 0 : 1) : y === '' ? -1 : x.localeCompare(y, 'fr')) * tri[1]; });
  const ro = lecture ? ' readonly' : '', fx = lg.length < 250 ? ' fixe' : '', s = $('tableau'), top = s.scrollTop, gau = s.scrollLeft;
  s.innerHTML = `<table><thead><tr><th style="width:58px"></th><th style="width:84px"><button disabled style="opacity:1">Photo</button></th>${COLS.map(([c, t, w]) => `<th class="${c === 'prenom' ? fx : ''}" style="width:${w}px" aria-sort="${tri[0] === c ? (tri[1] > 0 ? 'ascending' : 'descending') : 'none'}"><button data-tri="${c}">${t}${tri[0] === c ? (tri[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>${lg.map(l => { const p = l.p, src = p.photo && urlPhoto(p.photo);
    const lien = (q, i) => lecture ? `<div class="lien">${esc(n(q))}</div>` : `<button data-pp="${i}" class="${q ? '' : 'vide'}">${q ? esc(n(q)) : 'Choisir'}</button>`;
    return `<tr data-id="${esc(p.id)}" class="${p.id === sel ? 'sel' : ''}"><td><button class="ph" data-ouvre aria-label="Ouvrir la fiche de ${esc(nom(p))}">Fiche</button></td><td>${lecture ? (src ? `<div class="ph"><img src="${esc(src)}" alt="" loading="lazy"></div>` : '') : `<button class="ph" data-photo aria-label="${src ? 'Changer' : 'Ajouter'} la photo de ${esc(nom(p))}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : '+ Photo'}</button>`}</td>` + TXT.map(c => `<td class="${c === 'prenom' ? fx : ''}"><input data-c="${c}" value="${esc(p[c])}" aria-label="${c}"${ro} autocomplete="off"></td>`).join('') + `<td>${lecture ? `<div class="lien">${p.sexe}</div>` : `<select data-c="sexe" aria-label="Sexe"><option value=""></option><option${p.sexe === 'F' ? ' selected' : ''}>F</option><option${p.sexe === 'M' ? ' selected' : ''}>M</option></select>`}</td><td>${lien(l.p0, 0)}</td><td>${lien(l.p1, 1)}</td><td><button data-ouvre class="${l.conj.length ? '' : 'vide'}">${esc(l.conj.map(n).join(', ')) || (lecture ? '' : 'Ajouter')}</button></td><td><textarea data-c="desc" aria-label="Description"${ro}>${esc(p.desc)}</textarea></td><td><div class="lien">${esc(l.lien)}</div></td><td>${dir.has(p.id) ? '<div class="lien">Lignée directe</div>' : lecture ? `<div class="lien">${{ proche: 'Parent proche', loin: 'Cousin éloigné' }[p.rang] || ''}</div>` : `<select data-c="rang" aria-label="Place dans l’arbre"><option value="">Automatique</option><option value="proche"${p.rang === 'proche' ? ' selected' : ''}>Parent proche</option><option value="loin"${p.rang === 'loin' ? ' selected' : ''}>Cousin éloigné</option></select>`}</td><td style="text-align:center"><span class="past" style="background:${p.couleur || '#fff'}"></span></td></tr>`; }).join('')}</tbody></table>${lecture ? '' : '<button id="ajoutL" class="fort">Ajouter une personne</button>'}`;
  s.scrollTop = top; s.scrollLeft = gau;
}
const TB = $('tableau'), ligne = el => E.personnes[el.closest('tr')?.dataset.id];
TB.addEventListener('input', e => { const p = ligne(e.target), c = e.target.dataset.c; if (p && c && !lecture) { p[c] = e.target.value; valide(p.id + c); } });
TB.addEventListener('change', e => { const p = ligne(e.target); if (p && p.id === sel) fiche(); });
TB.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tri) { tri = [b.dataset.tri, tri[0] === b.dataset.tri ? -tri[1] : 1]; return tableau(); }
  if (b.id === 'ajoutL') { const p = L.personne({}); E.personnes[p.id] = p; L.nettoie(E); tri = ['', 1]; valide(); tableau(); const i = TB.querySelector(`tr[data-id="${p.id}"] input`); i.scrollIntoView({ block: 'center' }); return i.focus(); }
  const p = ligne(b); if (!p) return; if ('photo' in b.dataset) prendPhoto(p.id); else if (b.dataset.pp !== undefined) choixParent(p.id, +b.dataset.pp); else choisit(p.id); });
TB.addEventListener('keydown', e => { if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.matches('input')) return; e.preventDefault(); const r = e.target.closest('tr'), n = e.key === 'ArrowUp' ? r.previousElementSibling : r.nextElementSibling; n?.querySelector(`[data-c="${e.target.dataset.c}"]`)?.focus(); });
TB.addEventListener('paste', e => { // collage de cellules venant d'Excel
  const t = e.clipboardData.getData('text/plain'), i0 = TXT.indexOf(e.target.dataset.c); if (lecture || i0 < 0 || !/[\t\n]/.test(t.trim())) return; e.preventDefault(); const R = L.lisCSV(t.includes('\t') ? t : t.replace(/;/g, ',')).map(r => r), ids = [...TB.querySelectorAll('tbody tr')].map(r => r.dataset.id); let n = ids.indexOf(e.target.closest('tr').dataset.id); for (const r of R) { let p = E.personnes[ids[n++]]; if (!p) { p = L.personne({}); E.personnes[p.id] = p; } r.forEach((c, i) => { if (TXT[i0 + i]) p[TXT[i0 + i]] = c.trim(); }); } fini(); dis(`${R.length} ligne${R.length > 1 ? 's' : ''} collée${R.length > 1 ? 's' : ''}.`); });

/* ---------- impression ---------- */
let sc, dec; const opt = () => ({ sens: $('sPor').checked ? 'portrait' : 'paysage', cols: +$('cols').value });
function apercu() {
  const o = opt(); dec = D.feuilles(sc, o.sens, o.cols); const f = dec, pt = 15.5 * f.k * 72 / 25.4;
  $('gros').textContent = `${f.total} feuille${f.total > 1 ? 's' : ''} A4`; $('colsT').textContent = `${o.cols} feuille${o.cols > 1 ? 's' : ''} de large`;
  $('detail').textContent = `Une fois assemblé : ${Math.round(f.tw / 10)} × ${Math.round(f.th / 10)} cm. Noms imprimés en ${pt.toFixed(pt < 10 ? 1 : 0).replace('.', ',')} points${pt < 6 ? ', difficile à lire : agrandissez le dessin.' : pt < 8 ? ', petit mais lisible.' : ', bien lisible.'}`;
  $('iPlan').disabled = f.total < 2;
  $('apercu').innerHTML = `<svg viewBox="-2 -2 ${f.tw + 4} ${f.th + 4}">${f.F.map(q => `<rect x="${q.x}" y="${q.y}" width="${f.uw}" height="${f.uh}" fill="${q.n ? '#fff' : '#ffffff40'}"/>`).join('')}<g transform="translate(${f.ox} ${f.oy}) scale(${f.k})">${sc.S.map(s => D.svg(s, urlPhoto)).join('')}</g>${f.F.map(q => { const w = q.c < f.nc - 1 ? f.uw - D.COLLE : f.uw, h = q.l < f.nl - 1 ? f.uh - D.COLLE : f.uh, t = Math.max(8, f.tw / 38); return `<rect x="${q.x}" y="${q.y}" width="${w}" height="${h}" fill="none" stroke="#c8432b" stroke-width="${f.tw / 500}" stroke-dasharray="${f.tw / 120}"/>` + (q.n ? `<rect x="${q.x}" y="${q.y}" width="${t * 1.5}" height="${t * 1.2}" fill="#17402f"/><text x="${q.x + t * .75}" y="${q.y + t * .92}" font-size="${t * .9}" font-weight="700" fill="#fff" text-anchor="middle">${q.nom}</text>` : ''); }).join('')}</svg>`;
}
const largeur = () => $('cols').value = Math.min(12, Math.max(1, Math.ceil((sc.w * .17 - 8) / ($('sPor').checked ? 182 : 269)))); // noms à environ 7,5 points
function ouvreImp() { if (!Object.keys(E.personnes).length) return dis('Ajoutez d’abord une personne.'); M = D.mise(E, mode, filtre); sc = D.scene(M); if (ouvreImp.v !== sc.w) { ouvreImp.v = sc.w; largeur(); } apercu(); $('dImp').showModal(); }
for (const i of ['cols', 'sPay', 'sPor']) $(i).addEventListener('input', apercu);
const nomFic = x => (E.titre || 'Arbre').replace(/[^\p{L}\d ._-]/gu, '').trim().slice(0, 60) + x;
$('faitPdf').onclick = async () => { const b = $('faitPdf'); if (!window.jspdf) return dis('Le module PDF se charge encore, réessayez dans un instant.'); b.disabled = true; b.textContent = 'Création…'; await new Promise(r => setTimeout(r, 30));
  try { const ix = M.ix, ls = Object.values(E.personnes).sort((a, z) => a.nom.localeCompare(z.nom, 'fr') || a.prenom.localeCompare(z.prenom, 'fr')).map(p => [p.prenom, p.nom, p.naissance, p.deces, ix.parents(p.id).map(q => nom(E.personnes[q])).join(' et '), p.desc]); await sauve(nomFic('.pdf'), await D.pdf(sc, dec, { titre: E.titre || 'Arbre de famille', sens: opt().sens, plan: $('iPlan').checked, liste: $('iListe').checked, lignes: ls, donnees: donneesPhoto })); } catch (e) { console.error(e); dis('Le PDF n’a pas pu être créé.'); }
  b.disabled = false; b.textContent = 'Créer le PDF'; };

/* ---------- fichiers ---------- */
async function sauve(filename, data) {
  if (artefact) { telech ||= await window.claude.use('downloads'); if (!telech) return dis('Le téléchargement n’est pas disponible ici.'); try { await telech.save({ filename, data }); dis('Fichier prêt : ' + filename); return true; } catch (e) { if (e.code !== 'declined') dis(e.code === 'host_unavailable' ? 'Cette application ne peut pas enregistrer de fichier. Ouvrez l’arbre dans un navigateur.' : 'Le fichier n’a pas pu être enregistré. Réessayez.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); dis('Fichier prêt : ' + filename); return true;
}
function zip(nomF, texte) { const e = new TextEncoder(), n = e.encode(nomF), d = e.encode(texte); let c = -1; for (const b of d) { c ^= b; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } c = ~c >>> 0; const h = (s, o) => { const v = new DataView(new ArrayBuffer(s)); o.forEach(([p, l, x]) => l === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true)); return new Uint8Array(v.buffer); };
  const lo = h(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x800], [12, 2, 0x21], [14, 4, c], [18, 4, d.length], [22, 4, d.length], [26, 2, n.length]]), ce = h(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x800], [14, 2, 0x21], [16, 4, c], [20, 4, d.length], [24, 4, d.length], [28, 2, n.length]]), o = 30 + n.length + d.length; return new Blob([lo, n, d, ce, n, h(22, [[0, 4, 0x06054b50], [8, 2, 1], [10, 2, 1], [12, 4, 46 + n.length], [16, 4, o]])]); }
async function avecPhotos(X = E) { const ph = {}; for (const p of Object.values(X.personnes)) if (p.photo) { const u = await donneesPhoto(p.photo); if (u) ph[p.photo] = u; } return { format: 'arbre-famille', version: 1, ...X, photos: ph }; }
const discret = () => { const X = JSON.parse(JSON.stringify(E)); for (const p of Object.values(X.personnes)) if (L.vivant(p)) { p.naissance = p.desc = p.photo = ''; } return X; };
function partage(titre, texte, suite) { const d = $('dInfo'); d.innerHTML = `<h2>${titre}</h2><p style="margin-top:10px">${texte}</p><label style="display:flex;gap:9px;align-items:center"><input type="checkbox" id="viv" checked>Ne donner que le nom des personnes vivantes</label><p class="note" style="margin-top:6px">Leur date de naissance, leur photo et leur description seront retirées du fichier.</p><div class="pied"><button id="iN">Fermer</button><button id="iO" class="fort">Créer le fichier</button></div>`; $('iN').onclick = () => d.close(); $('iO').onclick = async () => { const X = $('viv').checked ? discret() : E; d.close(); try { await suite(X); } catch (e) { console.error(e); dis('Le fichier n’a pas pu être créé.'); } }; d.showModal(); }
async function autonome(X) { let h; if (window.PAGE_SOURCE) h = window.PAGE_SOURCE; else { const q = await fetch('modele.txt'); if (!q.ok) throw Error('modele.txt'); h = await q.text(); } const j = JSON.stringify(await avecPhotos(X)).replace(/</g, '\\u003c'), m = '<script id="donnees" type="application/json">'; const i = h.indexOf(m) + m.length, k = h.indexOf('<\/script>', i); await sauve(nomFic(' (consultation).html'), new Blob([h.slice(0, i), j, h.slice(k)], { type: 'text/html' })); }
function image(X) { const m = D.mise(X, mode, filtre), s = D.scene(m); return Promise.all([...new Set(s.S.filter(o => o.t === 'img').map(o => o.key))].map(async k => [k, await donneesPhoto(k)])).then(l => { const ph = Object.fromEntries(l); return sauve(nomFic('.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.x} ${s.y} ${s.w} ${s.h}" width="${s.w}" height="${s.h}" font-family="Calibri, Carlito, sans-serif"><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="#fff"/>${s.S.map(o => D.svg(o, k => ph[k] || '')).join('')}</svg>`); }); }
/* sauvegarde locale : un fichier .json avec les photos. Chrome et Edge sur PC laissent choisir le dossier et remplacer le fichier précédent. */
async function faitSauvegarde() {
  if (lecture) return; if (demo) return dis('Ceci est la famille d’exemple. Commencez votre arbre avant de le sauvegarder.');
  const j = new Date(), filename = nomFic(` ${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}.json`);
  const note = () => { try { localStorage.setItem('arbre-sauvegarde', String(Date.now())); } catch {} dateSauvegarde(); };
  try {
    if (!artefact && window.showSaveFilePicker) { const f = await showSaveFilePicker({ id: 'arbre', suggestedName: filename, types: [{ description: 'Sauvegarde de l’arbre', accept: { 'application/json': ['.json'] } }] }); const w = await f.createWritable(); await w.write(JSON.stringify(await avecPhotos())); await w.close(); dis('Sauvegarde faite : ' + f.name); note(); }
    else if (await sauve(filename, JSON.stringify(await avecPhotos()))) note();
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); dis('La sauvegarde n’a pas pu être faite. Réessayez.'); } }
}
function ouvreSauvegarde() { if (!lecture) $('fSauve').click(); }
function dateSauvegarde() { let t = 0; try { t = +localStorage.getItem('arbre-sauvegarde'); } catch {} const d = $('derniere'); if (d) d.textContent = t ? 'Dernière sauvegarde sur cet appareil : ' + new Date(t).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'Aucune sauvegarde faite sur cet appareil.'; }
const MENU = [
  ['Ouvrir une sauvegarde locale', 'Ctrl+O', ouvreSauvegarde, 1],
  ['Faire une sauvegarde locale', 'Ctrl+S', faitSauvegarde, 1],
  ['Page à envoyer', 'HTML à consulter hors ligne', () => partage('Page à envoyer', 'Un seul fichier HTML, à ouvrir dans un navigateur d’ordinateur. Vos proches peuvent parcourir l’arbre et le tableau, les replier et les imprimer, sans rien modifier.', autonome), 1],
  ['Tableau pour Excel', 'CSV', () => partage('Tableau pour Excel', 'Un fichier CSV qui s’ouvre dans Excel. Il peut être modifié puis réimporté.', X => sauve(nomFic('.csv'), L.versCSV(X)))],
  ['GEDCOM', 'pour Geneanet, Heredis, Gramps', () => partage('GEDCOM', `Le format commun aux logiciels de généalogie, sans les photos.${artefact ? ' Il est livré dans un fichier zip à décompresser.' : ''}`, X => artefact ? sauve(nomFic(' gedcom.zip'), zip('arbre.ged', L.versGedcom(X))) : sauve(nomFic('.ged'), L.versGedcom(X)))],
  ['Image du dessin', 'SVG', () => partage('Image du dessin', 'L’arbre tel qu’il est affiché, en une seule image agrandissable sans perte.', image)],
  ['Importer un autre fichier', 'CSV ou GEDCOM', () => $('fImport').click(), 1],
  ['Nouvel arbre vide', '', () => confirme('Commencer un nouvel arbre ?', 'L’arbre actuel sera retiré. Faites d’abord une sauvegarde locale si vous voulez le garder.', 'Nouvel arbre', nouveau), 1]];
$('menu').innerHTML = MENU.map((m, i) => lecture && m[3] ? '' : `<button data-i="${i}">${m[0]}<small>${m[1]}</small></button>${i === 1 ? '<p id="derniere" class="note" style="margin:0;padding:8px 14px;border-bottom:1px solid var(--trait)"></p>' : ''}`).join(''); dateSauvegarde();
$('menu').onclick = e => { const b = e.target.closest('button'); if (b) { menu(false); MENU[b.dataset.i][2](); } };
const menu = o => { $('menu').hidden = !o; $('fichier').setAttribute('aria-expanded', o); };
$('fichier').onclick = e => { e.stopPropagation(); menu($('menu').hidden); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('.pop')) menu(false); if (!e.target.closest('#rech')) $('qr').hidden = true; });
function nouveau() { const p = L.personne({}); remplace({ titre: 'Ma famille', centre: p.id, personnes: { [p.id]: p }, unions: {} }); affiche('arbre'); choisit(p.id, true); $('f_prenom').focus(); dis('Commencez par vous-même, puis ajoutez parents, conjoint et enfants depuis la fiche.', 7000); }
$('fImport').onchange = $('fSauve').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try {
  const b = await f.arrayBuffer(); let t = new TextDecoder('utf-8').decode(b); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(b); let N, ph = {};
  if (/^\s*\{/.test(t)) { N = JSON.parse(t); if (!N.personnes) throw Error('Ce fichier JSON n’est pas une sauvegarde d’arbre.'); ph = N.photos || {}; } else N = /^\uFEFF?\s*0\s+HEAD/.test(t) ? L.deGedcom(t) : L.deCSV(t); const n = Object.keys(N.personnes).length; if (!n) throw Error('Aucune personne trouvée dans ce fichier.');
  const faire = async () => { let nb = 0; const deja = {}; if (demo) { demo = false; } if (depot) for (const p of Object.values(N.personnes)) if (deja[p.photo]) p.photo = deja[p.photo]; else if (ph[p.photo]) { dis(`Copie des photos : ${++nb}`, 60000); try { const r = await depot.upload(enBlob(ph[p.photo])); photos[r.id] = ph[p.photo]; deja[p.photo] = r.id; p.photo = r.id; } catch { p.photo = ''; } } avant = $('bandeau').hidden ? avant : {}; remplace(N, ph); dis(`Arbre ouvert : ${n} personne${n > 1 ? 's' : ''}.`); };
  if (demo) faire(); else confirme(`Ouvrir ce fichier de ${n} personnes ?`, 'Il remplacera l’arbre affiché. Vous pourrez annuler.', 'Ouvrir', faire); } catch (x) { console.error(x); dis(x instanceof SyntaxError ? 'Ce fichier est abîmé ou incomplet.' : x.message, 8000); } };

/* ---------- barre du haut ---------- */
function affiche(v) { vue = v; $('scene').hidden = v !== 'arbre'; $('tableau').hidden = v === 'arbre'; $('vArbre').setAttribute('aria-pressed', v === 'arbre'); $('vTab').setAttribute('aria-pressed', v !== 'arbre'); if (v === 'arbre') { dessine(); if (sel && !visible(sel)) vaVers(sel, T.k); } else tableau(); try { localStorage.setItem('arbre-vue', v); } catch {} }
$('vArbre').onclick = () => affiche('arbre'); $('vTab').onclick = () => affiche('tableau');
$('titre').oninput = e => { E.titre = e.target.value; valide('titre'); };
$('q').oninput = () => { const q = L.plat($('q').value), r = q ? Object.values(E.personnes).filter(p => q.split(/\s+/).every(m => L.plat(nom(p)).includes(m))).slice(0, 12) : []; $('qr').hidden = !q; $('qr').innerHTML = r.map(p => `<button data-q="${esc(p.id)}">${esc(nom(p))}<small>${esc(L.annee(p.naissance) || '')}</small></button>`).join('') || '<p class="note" style="padding:10px;margin:0">Personne ne correspond.</p>'; };
$('q').onfocus = $('q').oninput; $('q').onkeydown = e => { if (e.key === 'Enter') $('qr').querySelector('button')?.click(); }; $('qr').onclick = e => { const b = e.target.closest('button'); if (b) { $('qr').hidden = true; $('q').value = ''; choisit(b.dataset.q, true); } };
$('annuler').onclick = () => voyage(pile, retour, 1); $('refaire').onclick = () => voyage(retour, pile, 2);
addEventListener('keydown', e => { if (e.key === 'Escape') { menu(false); $('qr').hidden = true; } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !lecture && !document.querySelector('dialog[open]')) { const k = e.key.toLowerCase(); if (k === 's') { e.preventDefault(); return faitSauvegarde(); } if (k === 'o') { e.preventDefault(); return ouvreSauvegarde(); } } if (!(e.ctrlKey || e.metaKey) || lecture || e.target.matches('input:not([type=checkbox]),textarea') || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? voyage(retour, pile, 2) : voyage(pile, retour, 1); } if (k === 'y') { e.preventDefault(); voyage(retour, pile, 2); } });
$('imprimer').onclick = ouvreImp; $('commence').onclick = nouveau; $('bImport').onclick = ouvreSauvegarde;
$('zp').onclick = () => zoom(1.25); $('zm').onclick = () => zoom(.8); $('ajuste').onclick = ajuste;
$('mode').onchange = e => { mode = e.target.value; dessine(); ajuste(); try { localStorage.setItem('arbre-cases', mode); } catch {} }; $('filtre').onchange = e => { filtre = e.target.value; dessine(); ajuste(); };
const regleCousins = v => { E.cousins = v; valide(); $('cousins').value = $('iCousins').value = v; dessine(); };
$('cousins').onchange = e => { regleCousins(e.target.value); ajuste(); };
$('iCousins').onchange = e => { regleCousins(e.target.value); sc = D.scene(M); ouvreImp.v = sc.w; largeur(); apercu(); };
$('replace').onclick = () => { for (const p of Object.values(E.personnes)) p.dx = p.dy = 0; valide(); dessine(); ajuste(); };
function tout() { $('titre').value = E.titre; $('cousins').value = $('iCousins').value = E.cousins || 'loin'; if (vue === 'arbre') dessine(); else tableau(); fiche(); }
function demarre() { tout(); requestAnimationFrame(() => { if (vue === 'arbre') { ajuste(); if (T.k < .42 && E.centre) vaVers(E.centre, innerWidth < 760 ? .7 : .6); } }); }

/* ---------- démarrage ---------- */
(async () => {
  for (const [w, b] of [['400', 'normal'], ['700', 'bold']]) try { const f = new FontFace('Carlito', `url(data:font/ttf;base64,${POLICES[b]})`, { weight: w }); await f.load(); document.fonts.add(f); } catch {}
  try { vue = localStorage.getItem('arbre-vue') === 'tableau' ? 'tableau' : 'arbre'; mode = localStorage.getItem('arbre-cases') === 'detail' ? 'detail' : 'simple'; } catch {} if (lecture) vue = 'arbre'; $('mode').value = mode;
  $('scene').hidden = vue !== 'arbre'; $('tableau').hidden = vue === 'arbre'; $('vArbre').setAttribute('aria-pressed', vue === 'arbre'); $('vTab').setAttribute('aria-pressed', vue !== 'arbre');
  if (lecture) { document.querySelectorAll('.edit').forEach(e => e.hidden = true); $('titre').readOnly = true; photos = FIGE.photos || {}; const { photos: _, ...x } = FIGE; E = { titre: x.titre || '', centre: x.centre, cousins: x.cousins || '', personnes: x.personnes, unions: x.unions }; etat('Consultation seule'); return demarre(); }
  if (artefact) { etat('Chargement…'); const [a, b] = await Promise.all([window.claude.use('db'), window.claude.use('assets')]); db = a; depot = b; if (db) return ecoute(); }
  try { const r = await idb('readonly', s => s.get('arbre')); pret = true; if (r?.E && Object.keys(r.E.personnes).length) { E = r.E; const use = new Set(Object.values(E.personnes).map(p => p.photo)); photos = Object.fromEntries(Object.entries(r.photos || {}).filter(([k]) => use.has(k))); avant = cliche(); etat('Enregistré sur cet appareil'); return demarre(); } } catch (e) { console.error(e); }
  pret = true; montreExemple();
})();
}
