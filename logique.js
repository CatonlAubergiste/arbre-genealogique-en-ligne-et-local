/* Logique pure de l'arbre : dates, liens, placement automatique, parenté, GEDCOM, CSV. Aucune dépendance au DOM. */
const Logique = (() => {
  const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const annee = s => { const m = String(s || '').match(/\d{3,4}/g); return m ? +m[m.length - 1] : null; };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function cleDate(s) { // nombre triable
    const a = annee(s); if (a == null) return 99999999;
    let m = 0, j = 0, r = String(s).match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-]\d{3,4}/);
    if (r) { j = +r[1]; m = +r[2]; } else {
      const i = MOIS.findIndex(x => String(s).toLowerCase().includes(x)); if (i >= 0) m = i + 1;
      r = String(s).match(/(\d{1,2})\s+[a-zéû]/i); if (r) j = +r[1];
    }
    return a * 10000 + m * 100 + j;
  }
  const nom = p => p ? [p.prenom, p.nom].filter(Boolean).join(' ') || 'Sans nom' : '';
  const personne = o => ({ id: uid(), prenom: '', nom: '', sexe: '', naissance: '', deces: '', desc: '', photo: '', couleur: '', dx: 0, dy: 0, mode: '', rang: '', repA: false, parents: '', ...o });
  const union = o => ({ id: uid(), a: '', b: '', date: '', fin: false, rep: false, vert: '', ordre: Date.now(), ...o });

  function index(E) {
    const enf = {}, uns = {};
    for (const u of Object.values(E.unions)) { enf[u.id] = []; for (const q of [u.a, u.b]) if (q && E.personnes[q]) (uns[q] ||= []).push(u); }
    for (const p of Object.values(E.personnes)) { uns[p.id] ||= []; if (p.parents && enf[p.parents]) enf[p.parents].push(p.id); }
    const k = id => cleDate(E.personnes[id].naissance);
    for (const l of Object.values(enf)) l.sort((a, b) => k(a) - k(b));
    for (const l of Object.values(uns)) l.sort((a, b) => cleDate(a.date) - cleDate(b.date) || a.ordre - b.ordre);
    const parents = id => { const u = E.unions[E.personnes[id]?.parents]; return u ? [u.a, u.b].filter(q => q && E.personnes[q]) : []; };
    const conjoint = (u, id) => u.a === id ? u.b : u.a;
    const enfants = id => uns[id].flatMap(u => enf[u.id]);
    return { enf, uns, parents, conjoint, enfants };
  }
  function marche(depart, suivants) { const v = new Set(depart), f = [...depart]; while (f.length) for (const n of suivants(f.pop())) if (n && !v.has(n)) { v.add(n); f.push(n); } return v; }
  const descendants = (ix, ids) => marche(ids, ix.enfants);
  const ascendants = (ix, ids) => marche(ids, ix.parents);

  const directs = (E, ix) => E.personnes[E.centre] ? ascendants(ix, [E.centre]) : new Set();

  /* Familles rangées en colonne : pour une union, tous les enfants hors lignée directe, avec leur descendance.
     E.cousins : 'ligne', 'loin' (à partir des frères et sœurs des grands-parents) ou 'tous'. union.vert : 'v', 'h' ou '' (réglage général).
     personne.rang prime sur tout : 'proche' reste en ligne avec sa descendance, 'loin' passe en colonne. */
  function colonnes(E, ix, vis) {
    const A = {}, dir = directs(E, ix), par = {}, dans = new Set(), possible = {}; if (E.personnes[E.centre]) { A[E.centre] = 0; const f = [E.centre]; while (f.length) { const q = f.shift(); ix.parents(q).forEach(r => { if (!(r in A)) { A[r] = A[q] + 1; f.push(r); } }); } }
    const seuil = E.cousins === 'ligne' ? 1e9 : E.cousins === 'tous' ? 2 : 3, vu = q => q && vis.has(q);
    const us = Object.values(E.unions).filter(u => vu(u.a) || vu(u.b)), gen = u => Math.max(-1, ...[u.a, u.b].filter(q => q in A).map(q => A[q]));
    us.sort((u, v) => gen(v) - gen(u)); // les ancêtres les plus lointains d'abord
    const herite = new Set(); // personnes en ligne seulement parce qu'un proche est dans leur descendance
    const essai = (u, garde, voulu) => (ix.enf[u.id] || []).filter(k => { if (!vu(k) || dir.has(k) || dans.has(k)) return false; const r = E.personnes[k].rang; if (garde && (r === 'proche' || (r !== 'loin' && !voulu))) return false;
      const S = marche([k], q => ix.uns[q].flatMap(w => [ix.conjoint(w, q), ...ix.enf[w.id]]).filter(vu));
      if ([...S].some(x => E.personnes[x].rang === 'proche')) { if (garde) herite.add(k); return false; }
      for (const x of S) if (dir.has(x) || dans.has(x) || (x !== k && ix.parents(x).some(y => vu(y) && !S.has(y)))) return false;
      if (garde) S.forEach(x => dans.add(x)); return true; });
    const veut = u => u.vert === 'v' || (u.vert !== 'h' && (gen(u) >= seuil || herite.has(u.a) || herite.has(u.b)));
    // une famille demandée en colonne au sein d'une autre colonne y est déjà : l'ordre du plus ancien au plus récent suffit
    const niveau = {}; const prof = u => niveau[u.id] ??= (() => { niveau[u.id] = 0; const p = [u.a, u.b].filter(vu).map(q => E.unions[E.personnes[q].parents]).filter(Boolean); return p.length ? 1 + Math.max(...p.map(prof)) : 0; })();
    us.sort((u, v) => prof(u) - prof(v));
    for (const u of us) { if (dans.has(u.a) || dans.has(u.b)) continue; possible[u.id] = essai(u).length; const k = essai(u, true, veut(u)); if (k.length) par[u.id] = k; }
    return { par, dans, possible };
  }
  /* Une colonne : liste de cases empilées et décalées selon la génération, coupée en plusieurs piles si elle est trop haute. */
  const RETRAIT = 24, HAUT_PILE = 620;
  function empile(E, ix, vis, kids, taille) {
    const fam = kids.map(k => { const L = [], fait = new Set(), mis = new Set(); let y = 0; const mets = (q, d, ec) => { const t = taille(q); mis.add(q); if (L.length) y += ec; L.push({ q, x: d * RETRAIT, y, w: t.w, h: t.h }); y += t.h; };
      const suite = (q, d) => { for (const u of ix.uns[q]) if (!fait.has(u.id)) { fait.add(u.id); const c = ix.conjoint(u, q), neuf = c && vis.has(c) && !mis.has(c); if (neuf) mets(c, d, 3); for (const e of ix.enf[u.id]) if (vis.has(e) && !mis.has(e)) { mets(e, d + 1, 7); suite(e, d + 1); } if (neuf) suite(c, d); } };
      mets(k, 0, 0); suite(k, 0); return { k, L, h: y, w: Math.max(...L.map(o => o.x + o.w)) }; });
    const total = fam.reduce((s, f) => s + f.h + 14, 0), max = Math.max(...fam.map(f => f.h), Math.min(HAUT_PILE, total)), piles = []; let p = null;
    for (const f of fam) { if (!p || p.h + 14 + f.h > max + 1) piles.push(p = { f: [], h: -14, w: 0 }); f.y = p.h + 14; p.h = f.y + f.h; p.w = Math.max(p.w, f.w); p.f.push(f); }
    let x = 0; const R = { cases: {}, dos: [], w: 0, h: Math.max(...piles.map(q => q.h)) };
    for (const q of piles) { R.dos.push({ x: x + 5, k: q.f.map(f => f.k) }); for (const f of q.f) for (const o of f.L) R.cases[o.q] = { x: x + 20 + o.x, y: f.y + o.y, w: o.w, h: o.h }; x += 20 + q.w + 32; }
    R.w = x - 6; return R;
  }

  /* Personnes masquées par les branches repliées. Renvoie {vis:Set, nU:{union:n}, nA:{personne:n}} */
  function visibles(E, ix, filtre) {
    const cache = new Set(), nU = {}, nA = {}, dir = directs(E, ix);
    const autour = (saufU, saufP) => id => {
      const r = []; const pu = E.personnes[id].parents;
      if (pu && E.unions[pu] && !(saufU === pu) && !(saufP === id)) r.push(...ix.parents(id), ...ix.enf[pu].filter(x => x !== saufP));
      for (const u of ix.uns[id]) { r.push(ix.conjoint(u, id)); if (u.id !== saufU) r.push(...ix.enf[u.id].filter(x => x !== saufP)); }
      return r;
    };
    for (const u of Object.values(E.unions)) if (u.rep) { // la lignée directe reste toujours visible
      const k = (ix.enf[u.id] || []).filter(q => !dir.has(q)); if (!k.length) continue; let s = marche(k, autour(u.id));
      if (s.has(u.a) || s.has(u.b) || [...s].some(q => dir.has(q))) s = new Set([...descendants(ix, k)].filter(q => !dir.has(q)));
      nU[u.id] = s.size; s.forEach(x => cache.add(x));
    }
    for (const p of Object.values(E.personnes)) if (p.repA && ix.parents(p.id).length) {
      let s = marche(ix.parents(p.id), autour(null, p.id));
      if (s.has(p.id)) { s = ascendants(ix, ix.parents(p.id)); }
      nA[p.id] = s.size; s.forEach(x => cache.add(x));
    }
    let base = Object.keys(E.personnes);
    if (filtre && filtre !== 'tout' && E.personnes[E.centre]) {
      const g = (filtre === 'asc' ? ascendants : descendants)(ix, [E.centre]);
      if (filtre === 'desc') [...g].forEach(q => ix.uns[q].forEach(u => { const c = ix.conjoint(u, q); if (c) g.add(c); }));
      base = [...g];
    }
    return { vis: new Set(base.filter(x => !cache.has(x))), nU, nA };
  }

  /* ---------- placement automatique ---------- */
  const ECART_COUPLE = 40, ECART = 26, ECART_FAM = 46;
  function placer(E0, ix0, vis0, taille0, col) {
    let E = E0, ix = ix0, vis = vis0, taille = taille0; const blocsCol = {};
    if (col && Object.keys(col.par).length) { // chaque colonne devient une seule grande case fictive
      E = { ...E0, personnes: { ...E0.personnes } }; ix = { ...ix0, enf: { ...ix0.enf }, uns: { ...ix0.uns } }; vis = new Set([...vis0].filter(q => !col.dans.has(q)));
      for (const u in col.par) { const id = '§' + u, B = empile(E0, ix0, vis0, col.par[u], taille0); blocsCol[id] = B; E.personnes[id] = { id, parents: u, sexe: '', naissance: '' }; ix.uns[id] = []; ix.enf[u] = [...ix0.enf[u].filter(q => !col.dans.has(q)), id]; vis.add(id); }
      ix.parents = q => q[0] === '§' ? [E.unions[q.slice(1)].a, E.unions[q.slice(1)].b].filter(r => r && E.personnes[r]) : ix0.parents(q);
      taille = q => blocsCol[q] ? { w: blocsCol[q].w, h: 28 } : taille0(q);
    }
    const ids = [...vis]; if (!ids.length) return { pos: {}, W: 0, H: 0, bus: {} };
    // 1. générations
    const g = {}; const depart = [vis.has(E.centre) ? E.centre : ids[0], ...ids];
    const UV = Object.values(E.unions).map(u => ({ u, m: [u.a, u.b].filter(q => vis.has(q)), k: (ix.enf[u.id] || []).filter(q => vis.has(q)) })).filter(o => o.m.length);
    const uv = Object.fromEntries(UV.map(o => [o.u.id, o])); const comp = {}; let nc = 0;
    for (const d of depart) if (!(d in g)) {
      g[d] = 0; comp[d] = nc; const f = [d];
      while (f.length) {
        const p = f.shift(); const met = (q, v) => { if (vis.has(q) && !(q in g)) { g[q] = v; comp[q] = nc; f.push(q); } };
        ix.parents(p).forEach(q => met(q, g[p] - 1));
        for (const u of ix.uns[p]) { met(ix.conjoint(u, p), g[p]); ix.enf[u.id].forEach(q => met(q, g[p] + 1)); }
        const pu = E.personnes[p].parents; if (uv[pu]) uv[pu].k.forEach(q => met(q, g[p]));
      }
      nc++;
    }
    for (let i = 0, ch = true; ch && i < ids.length + 5; i++) { ch = false;
      for (const { m, k } of UV) { const v = Math.max(...m.map(q => g[q])); m.forEach(q => { if (g[q] < v) { g[q] = v; ch = true; } }); k.forEach(q => { if (g[q] < v + 1) { g[q] = v + 1; ch = true; } }); } }
    // 2. blocs : une personne et ses conjoints successifs, côte à côte
    const bloc = {}, blocs = [];
    for (const d of ids) if (!bloc[d]) {
      const conj = p => ix.uns[p].map(u => ix.conjoint(u, p)).filter(q => q && vis.has(q));
      const tous = [...marche([d], conj)]; const pivot = tous.reduce((a, b) => conj(b).length > conj(a).length ? b : a);
      const vu = new Set([pivot]); const suite = p => conj(p).filter(q => !vu.has(q) && vu.add(q)).flatMap(q => [q, ...suite(q)]);
      let m; const c = conj(pivot);
      if (c.length === 1 && tous.length === 2) { m = [pivot, c[0]]; if (E.personnes[m[0]].sexe === 'F' || E.personnes[m[1]].sexe === 'M') m.reverse(); }
      else if (c.length) { vu.add(c[0]); c.forEach(q => vu.add(q)); const ga = [c[0], ...suite(c[0])].reverse(); m = [...ga, pivot, ...c.slice(1).flatMap(q => [q, ...suite(q)])]; }
      else m = [d];
      const b = { m, g: g[d], x: 0 }; m.forEach(q => bloc[q] = b); blocs.push(b);
    }
    const mesure = b => { let x = 0; b.off = {}; b.m.forEach((q, i) => { const w = taille(q).w; if (i) x += ECART_COUPLE; b.off[q] = blocsCol[q] ? 5 : x + w / 2; x += w; }); b.w = x; };
    blocs.forEach(mesure);
    // 3. ordre initial : ascendance de gauche, bloc, ascendance de droite, descendance
    const gm = Math.min(...blocs.map(b => b.g)), rangs = []; blocs.forEach(b => { b.g -= gm; rangs[b.g] ||= []; }); for (let i = 0; i < rangs.length; i++) rangs[i] ||= [];
    const fait = new Set();
    const visite = b => { if (fait.has(b)) return; fait.add(b);
      const monte = q => { const o = uv[E.personnes[q].parents]; if (o) visite(bloc[o.m[0]]); };
      const mil = Math.ceil(b.m.length / 2); if (b.m.length === 1) { monte(b.m[0]); rangs[b.g].push(b); } else { b.m.slice(0, mil).forEach(monte); rangs[b.g].push(b); b.m.slice(mil).forEach(monte); }
      b.m.forEach(q => ix.uns[q].forEach(u => uv[u.id]?.k.forEach(k => visite(bloc[k])))); };
    depart.forEach(d => visite(bloc[d]));
    // 4. liens parent→enfant
    const X = q => bloc[q].x + bloc[q].off[q];
    const ancre = o => { if (o.m.length < 2) return X(o.m[0]); const b = bloc[o.m[0]], i = b.m.indexOf(o.m[0]), j = b.m.indexOf(o.m[1]);
      if (Math.abs(i - j) === 1) { const l = b.m[Math.min(i, j)]; return X(l) + taille(l).w / 2 + ECART_COUPLE / 2; } return X(b.m[Math.max(i, j)]); };
    const liens = []; UV.forEach(o => o.k.forEach(k => liens.push({ o, k, h: bloc[o.m[0]], b: bloc[k] })));
    const parHaut = new Map(), parBas = new Map(); const aj = (M, c, v) => (M.get(c) || M.set(c, []).get(c)).push(v);
    liens.forEach(l => { aj(parHaut, l.h, l); aj(parBas, l.b, l); });
    const inter = []; liens.forEach(l => (inter[l.h.g] ||= []).push(l));
    const ecart = (a, b) => { const pa = a.m.map(q => E.personnes[q].parents).filter(Boolean), pb = b.m.map(q => E.personnes[q].parents); return pb.some(x => pa.includes(x)) ? ECART : ECART_FAM; };
    const tasse = r => { let x = 0; r.forEach((b, i) => { if (i) x += ecart(r[i - 1], b); b.x = x; x += b.w; }); };
    rangs.forEach(tasse);
    function resout(r, cible) { // régression isotone : au plus près des cibles sans chevauchement
      let cum = 0; const P = [];
      r.forEach((b, i) => { if (i) cum += r[i - 1].w + ecart(r[i - 1], b); b.cum = cum; const [d, w] = cible(b); let e = { s: (d - cum) * w, w, n: 1 };
        while (P.length && P[P.length - 1].s / P[P.length - 1].w > e.s / e.w) { const f = P.pop(); e = { s: e.s + f.s, w: e.w + f.w, n: e.n + f.n }; } P.push(e); });
      let i = 0; for (const e of P) for (let k = 0; k < e.n; k++, i++) r[i].x = e.s / e.w + r[i].cum;
    }
    const cible = (pH, pB) => b => { let s = 0, w = 0;
      for (const l of parBas.get(b) || []) { const v = ancre(l.o), f = blocsCol[l.k] ? .25 : 1; s += (b.x + v - X(l.k)) * pB * f; w += pB * f; }
      const us = new Set((parHaut.get(b) || []).map(l => l.o)); for (const o of us) { const kk = o.k.filter(k => !blocsCol[k]), xs = (kk.length ? kk : o.k).map(X); const c = (Math.min(...xs) + Math.max(...xs)) / 2; s += (b.x + c - ancre(o)) * pH; w += pH; }
      return w ? [s / w, w] : [b.x, .05]; };
    const detend = n => { for (let i = 0; i < n; i++) { for (let r = 1; r < rangs.length; r++) resout(rangs[r], cible(.3, 1)); for (let r = rangs.length - 2; r >= 0; r--) resout(rangs[r], cible(1, .3)); } };
    // 5. améliorations locales : échanges de voisins et inversions de couples
    const cout = bs => { const S = new Set(), H = new Set(); bs.forEach(b => { (parHaut.get(b) || []).forEach(l => { S.add(l); H.add(l); }); (parBas.get(b) || []).forEach(l => S.add(l)); }); let c = 0;
      for (const l of S) { const u = ancre(l.o), v = X(l.k); c += Math.abs(u - v) * (H.has(l) ? .15 : 1); for (const m of inter[l.h.g]) if (m.o !== l.o && (ancre(m.o) - u) * (X(m.k) - v) < 0) c += S.has(m) ? 70 : 140; }
      return c; };
    const gros = ids.length > 500, limite = Date.now() + 500; detend(gros ? 8 : 25);
    for (let t = 0; t < (gros ? 3 : 10); t++) { let mieux = false; if (Date.now() > limite) break;
      for (const r of rangs) {
        for (const b of r) if (b.m.length === 2) { const c = cout([b]); b.m.reverse(); mesure(b); if (cout([b]) < c - 1) mieux = true; else { b.m.reverse(); mesure(b); } }
        for (let i = 0; i + 1 < r.length; i++) { const a = r[i], b = r[i + 1], xa = a.x, xb = b.x, c = cout([a, b]);
          b.x = xa; a.x = xb + b.w - a.w; const ord = (parBas.get(a) || []).some(l => (parBas.get(b) || []).some(m => m.o === l.o)) ? 25 : 1;
          if (cout([a, b]) < c - ord) { r[i] = b; r[i + 1] = a; mieux = true; } else { a.x = xa; b.x = xb; } }
      }
      // déplacement d'un bloc ou d'un petit groupe par-dessus plusieurs voisins
      if (!gros) for (const r of rangs) for (let i = 0; i < r.length && Date.now() < limite; i++) for (const n of [1, 2, 3]) for (let d = 2; d <= 6; d++) {
        if (i + n + d > r.length) break; const seg = r.slice(i, i + n + d), xs = seg.map(b => b.x), c = cout(seg), neuf = [...seg.slice(n), ...seg.slice(0, n)];
        let x = xs[0]; neuf.forEach((b, k) => { if (k) x += ecart(neuf[k - 1], b); b.x = x; x += b.w; });
        if (cout(neuf) < c - 25) { r.splice(i, n + d, ...neuf); mieux = true; } else seg.forEach((b, k) => b.x = xs[k]); }
      detend(gros ? 4 : 12); if (!mieux) break; }
    detend(gros ? 10 : 40);
    // 6. voies horizontales distinctes, puis hauteurs
    const bus = {}, pos = {}; let y = 0; const YR = [];
    const cales = []; // les colonnes descendent sur plusieurs rangées : on y réserve la même largeur
    const etage = () => { let y = 0; rangs.forEach((r, n) => { YR[n] = y; let h = 0; r.forEach(b => b.m && b.m.forEach(q => h = Math.max(h, taille(q).h))); const v = UV.filter(o => o.k.length && bloc[o.m[0]].g === n).length; y += h + 64 + Math.min(4, v) * 9; }); };
    if (Object.keys(blocsCol).length) { etage();
      const milieu = b => b.x + b.w / 2; for (const id in blocsCol) { const b = bloc[id], bas = YR[b.g] + blocsCol[id].h + 24; for (let n = b.g + 1; n < rangs.length && YR[n] < bas; n++) cales.push({ de: b, n }); }
      const pose = () => { rangs.forEach((r, n) => { const c = cales.filter(c => c.n === n).map(c => ({ m: [], off: {}, cale: c.de, x: c.de.x, w: c.de.w })); if (c.length) { const s = [...r.filter(b => !b.cale), ...c].sort((a, b) => milieu(a) - milieu(b)); r.splice(0, r.length, ...s); } }); };
      const cb = (pH, pB) => { const f = cible(pH, pB); return b => b.cale ? [b.cale.x, 6] : f(b); };
      const regle = tours => { pose();
        for (let i = 0; i < tours; i++) { for (let n = 1; n < rangs.length; n++) resout(rangs[n], cb(.3, 1)); for (let n = rangs.length - 2; n >= 0; n--) resout(rangs[n], cb(1, .3)); for (const r of rangs) for (const b of r) if (b.cale) b.cale.x += (b.x - b.cale.x) * .35; }
        // calage exact, de gauche à droite : une colonne et ses réserves partagent la même abscisse
        rangs.forEach(r => r.forEach(b => { if (b.cale) b.x = b.cale.x; })); rangs.forEach(r => r.sort((a, b) => milieu(a) - milieu(b)));
        for (let i = 0, ch = true; ch && i < 400; i++) { ch = false; for (const r of rangs) for (let k = 1; k < r.length; k++) { const a = r[k - 1], b = r[k], A = a.cale || a, B = b.cale || b, m = A.x + A.w + ecart(a, b); if (B.x < m - .5) { B.x = m; ch = true; } } }
        rangs.forEach(r => { for (let k = r.length - 1; k >= 0; k--) if (r[k].cale) r.splice(k, 1); }); };
      // traits passant derrière une colonne, croisements et largeur totale
      const note = () => { let c = 0, x0 = Infinity, x1 = -Infinity; blocs.forEach(b => { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); });
        for (const o of UV) if (o.k.length) { const n = bloc[o.m[0]].g, u = ancre(o), xs = [u, ...o.k.map(X)], g = Math.min(...xs), d = Math.max(...xs); c += (d - g) * .12; for (const q of cales) if (q.n === n + 1 && q.de.x < d && q.de.x + q.de.w > g) c += 260; }
        for (const l of inter) if (l) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].o !== l[j].o && (ancre(l[i].o) - ancre(l[j].o)) * (X(l[i].k) - X(l[j].k)) < 0) c += 90;
        return c + (x1 - x0) * .35; };
      const garde = () => ({ r: rangs.map(r => [...r]), x: blocs.map(b => b.x) }), remets = e => { rangs.forEach((r, n) => r.splice(0, r.length, ...e.r[n])); blocs.forEach((b, i) => b.x = e.x[i]); };
      regle(40); let mieux = garde(), nt = note(); const fin2 = Date.now() + 700;
      for (let tour = 0, ch = true; ch && tour < 4 && Date.now() < fin2; tour++) { ch = false;
        for (const id in blocsCol) { const b = bloc[id], r = rangs[b.g]; if (r.length > 60) continue;
          for (let j = 0; j < r.length && Date.now() < fin2; j++) { const i = r.indexOf(b); if (j === i) continue; r.splice(i, 1); r.splice(j, 0, b); let x = Math.min(...r.map(q => q.x)); r.forEach((q, k) => { if (k) x += ecart(r[k - 1], q); q.x = Math.max(x, q === b ? x : q.x); x = q.x + q.w; });
            regle(12); const v = note(); if (v < nt - 5) { nt = v; mieux = garde(); ch = true; } else remets(mieux); } } }
      remets(mieux); regle(50); if (note() > nt + 60) remets(mieux); }
    const fin = blocs.reduce((m, b) => Math.min(m, b.x), Infinity); blocs.forEach(b => b.x -= fin);
    rangs.forEach((r, n) => { let h = 0; r.forEach(b => b.m.forEach(q => { const t = taille(q); h = Math.max(h, t.h); pos[q] = { x: X(q) - t.w / 2, y, w: t.w, h: t.h, g: n }; }));
      const voies = []; let extra = 0; r.forEach(b => { if (b.m.length > 2) extra = Math.max(extra, (b.m.length - 2) * 8 + 14); });
      const os = UV.filter(o => o.k.length && bloc[o.m[0]].g === n).map(o => { const xs = [ancre(o), ...o.k.flatMap(k => blocsCol[k] ? blocsCol[k].dos.map(d => bloc[k].x + d.x) : [X(k)])]; return { o, a: Math.min(...xs), b: Math.max(...xs) }; }).sort((p, q) => (p.b - p.a) - (q.b - q.a));
      for (const s of os) { let v = 0; if (s.b - s.a > 2) while ((voies[v] ||= []).some(t => t.a < s.b + 10 && t.b > s.a - 10)) v++; (voies[v] ||= []).push(s); s.v = v; }
      const base = y + h + extra + 30; os.forEach(s => bus[s.o.u.id] = base + (voies.length - 1 - s.v) * 9);
      y = base + Math.max(0, voies.length - 1) * 9 + 34; });
    const dos = {}; for (const id in blocsCol) { const B = blocsCol[id], x = bloc[id].x, y0 = pos[id].y; dos[id.slice(1)] = B.dos.map(d => ({ x: x + d.x, k: d.k })); for (const q in B.cases) { const c = B.cases[q]; pos[q] = { x: x + c.x, y: y0 + c.y, w: c.w, h: c.h, g: pos[id].g, col: true }; } delete pos[id]; }
    let W = 0, H = 0; Object.values(pos).forEach(p => { W = Math.max(W, p.x + p.w); H = Math.max(H, p.y + p.h); });
    return { pos, bus, dos, W, H, ngen: rangs.length };
  }

  /* ---------- parenté ---------- */
  function parente(E, ix, c) {
    const s = (p, m, f, n) => p.sexe === 'M' ? m : p.sexe === 'F' ? f : n, arr = n => 'arrière-'.repeat(Math.max(0, n));
    const dist = id => { const d = { [id]: 0 }, f = [id]; while (f.length) { const q = f.shift(); ix.parents(q).forEach(r => { if (!(r in d)) { d[r] = d[q] + 1; f.push(r); } }); } return d; };
    const de = q => { const n = nom(E.personnes[q]); return (/^[aeiouyhàâéèêëîïôûœ]/i.test(n) ? 'd’' : 'de ') + n; };
    const memo = {}; const D = id => memo[id] ||= dist(id);
    function sang(c, id) {
      const p = E.personnes[id]; if (c === id) return ''; const A = D(c), B = D(id); let bb = null;
      for (const k in A) if (k in B && (!bb || A[k] + B[k] < bb[0] + bb[1])) bb = [A[k], B[k]]; if (!bb) return null; const [a, b] = bb;
      if (!b) return a === 1 ? s(p, 'père', 'mère', 'parent') : arr(a - 2) + s(p, 'grand-père', 'grand-mère', 'grand-parent');
      if (!a) return b === 1 ? s(p, 'fils', 'fille', 'enfant') : arr(b - 2) + s(p, 'petit-fils', 'petite-fille', 'petit-enfant');
      if (a === 1 && b === 1) return (E.personnes[c].parents === p.parents ? '' : 'demi-') + s(p, 'frère', 'sœur', 'frère/sœur');
      if (b === 1) return a === 2 ? s(p, 'oncle', 'tante', 'oncle/tante') : arr(a - 3) + s(p, 'grand-oncle', 'grand-tante', 'grand-oncle/tante');
      if (a === 1) return b === 2 ? s(p, 'neveu', 'nièce', 'neveu/nièce') : arr(b - 3) + s(p, 'petit-neveu', 'petite-nièce', 'petit-neveu/nièce');
      const co = s(p, 'cousin', 'cousine', 'cousin(e)');
      if (a === 2 && b === 2) return co + s(p, ' germain', ' germaine', ' germain(e)');
      if (a === 3 && b === 3) return co + ' issu' + s(p, '', 'e', '(e)') + ' de germains';
      return `${co} au ${a + b}e degré`;
    }
    return id => {
      if (!E.personnes[c]) return ''; if (id === c) return 'personne centrale'; const r = sang(c, id); if (r) return r;
      const p = E.personnes[id], ep = s(p, 'mari', 'femme', 'conjoint(e)');
      for (const u of ix.uns[id]) { const q = ix.conjoint(u, id); if (!q) continue; if (q === c) return ep; const l = sang(c, q); if (l) return `${ep} ${de(q)} (${l})`; }
      for (const q in E.personnes) if (sang(c, q) !== null) for (const u of ix.uns[q]) { const k = ix.conjoint(u, q); if (k) { const l = sang(k, id); if (l) return `${l} ${de(k)}`; } }
      return '';
    };
  }

  /* ---------- modifications ---------- */
  const nettoie = E => { const n = {}; for (const p of Object.values(E.personnes)) { if (p.parents && !E.unions[p.parents]) p.parents = ''; if (p.parents) n[p.parents] = 1; }
    for (const u of Object.values(E.unions)) { if (!E.personnes[u.a]) u.a = ''; if (!E.personnes[u.b]) u.b = '';
      if ((!u.a && !u.b) || (!(u.a && u.b) && !n[u.id])) { delete E.unions[u.id]; for (const p of Object.values(E.personnes)) if (p.parents === u.id) p.parents = ''; } }
    if (!E.personnes[E.centre]) E.centre = Object.keys(E.personnes)[0] || ''; };
  const trouveUnion = (E, a, b) => Object.values(E.unions).find(u => (u.a === a && u.b === b) || (u.a === b && u.b === a));
  function definirParent(E, id, i, qui) { // i : 0 premier parent, 1 second
    const p = E.personnes[id], u = E.unions[p.parents], k = i ? 'b' : 'a';
    if (!u) { if (!qui) return; const n = union({ [k]: qui }); E.unions[n.id] = n; p.parents = n.id; return; }
    const autre = i ? u.a : u.b; if (u[k] === qui) return;
    if (!u[k] && qui) { const v = autre && trouveUnion(E, autre, qui); if (v && v !== u) { for (const q of Object.values(E.personnes)) if (q.parents === u.id) q.parents = v.id; } else u[k] = qui; }
    else { const v = qui && autre && trouveUnion(E, autre, qui) || (qui || autre ? Object.values(E.unions).find(w => qui ? false : (w.a === autre && !w.b) || (w.b === autre && !w.a)) || union({ a: i ? autre : qui, b: i ? qui : autre }) : null);
      if (v) E.unions[v.id] = v; p.parents = v ? v.id : ''; }
    nettoie(E);
  }

  /* ---------- GEDCOM ---------- */
  const MG = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function dateGed(s) { const k = cleDate(s); if (k === 99999999) return ''; const a = Math.floor(k / 1e4), m = Math.floor(k / 100) % 100, j = k % 100; const t = String(s).toLowerCase();
    const pre = /vers|environ|~|ca\b/.test(t) ? 'ABT ' : /avant/.test(t) ? 'BEF ' : /après/.test(t) ? 'AFT ' : ''; return pre + [m && j ? j : '', m && m < 13 ? MG[m - 1] : '', a].filter(Boolean).join(' '); }
  function dateFr(s) { s = String(s || '').replace(/@#D\w+@\s*/, ''); const pre = /^ABT|^EST|^CAL/.test(s) ? 'vers ' : /^BEF/.test(s) ? 'avant ' : /^AFT/.test(s) ? 'après ' : ''; const m = s.match(/(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{3,4})\s*$/); if (!m) return s;
    const i = MG.indexOf(m[2]); return pre + (i >= 0 ? (m[1] ? m[1].padStart(2, '0') + '/' : '') + String(i + 1).padStart(2, '0') + '/' : '') + m[3]; }
  function versGedcom(E) {
    const P = Object.values(E.personnes), U = Object.values(E.unions), ip = {}, iu = {}; P.forEach((p, i) => ip[p.id] = `@I${i + 1}@`); U.forEach((u, i) => iu[u.id] = `@F${i + 1}@`);
    const net = s => String(s).replace(/[\r\n]+/g, ' ').replace(/@/g, '@@');
    const L = ['0 HEAD', '1 SOUR ARBRE_FAMILLE', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 SUBM @S1@', '0 @S1@ SUBM', '1 NAME Arbre familial'];
    for (const p of P) { L.push(`0 ${ip[p.id]} INDI`, `1 NAME ${net(p.prenom)} /${net(p.nom)}/`); if (p.sexe) L.push('1 SEX ' + p.sexe);
      for (const [t, d] of [['BIRT', p.naissance], ['DEAT', p.deces]]) if (d) { const g = dateGed(d); L.push(g ? '1 ' + t : `1 ${t} Y`); if (g) L.push('2 DATE ' + g); }
      if (p.desc) { const m = net(p.desc).match(/.{1,200}/gu); L.push('1 NOTE ' + m[0]); m.slice(1).forEach(x => L.push('2 CONC ' + x)); }
      U.forEach(u => { if (u.a === p.id || u.b === p.id) L.push('1 FAMS ' + iu[u.id]); }); if (iu[p.parents]) L.push('1 FAMC ' + iu[p.parents]); }
    for (const u of U) { L.push(`0 ${iu[u.id]} FAM`); let [h, w] = [u.a, u.b]; if (E.personnes[h]?.sexe === 'F' || E.personnes[w]?.sexe === 'M') [h, w] = [w, h]; if (h) L.push('1 HUSB ' + ip[h]); if (w) L.push('1 WIFE ' + ip[w]);
      P.forEach(p => { if (p.parents === u.id) L.push('1 CHIL ' + ip[p.id]); }); if (u.date) { L.push('1 MARR'); const g = dateGed(u.date); if (g) L.push('2 DATE ' + g); } if (u.fin) L.push('1 DIV Y'); }
    return L.concat('0 TRLR').join('\r\n') + '\r\n';
  }
  function deGedcom(t) {
    const E = { titre: 'Arbre importé', centre: '', personnes: {}, unions: {} }, notes = {}, refs = []; let rec = null, sous = '', n = 0;
    const lignes = t.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).map(l => l.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?: (.*))?$/)).filter(Boolean);
    const cle = s => 'g' + s.replace(/\W/g, '');
    for (const [, niv, id, tag, v0] of lignes) { const v = (v0 || '').replace(/@@/g, '@');
      if (niv === '0') { rec = null; sous = ''; if (id && tag === 'INDI') { rec = E.personnes[cle(id)] = personne({ id: cle(id) }); rec.T = 'I'; } else if (id && tag === 'FAM') { rec = E.unions[cle(id)] = union({ id: cle(id), ordre: ++n }); rec.T = 'F'; } else if (id && tag === 'NOTE') { rec = { T: 'N', id, }; notes[id] = v; } continue; }
      if (!rec) continue;
      if (rec.T === 'N') { if (tag === 'CONC') notes[rec.id] += v; if (tag === 'CONT') notes[rec.id] += ' ' + v; continue; }
      if (niv === '1') { sous = tag;
        if (rec.T === 'I') { if (tag === 'NAME' && !rec.prenom && !rec.nom) { const m = v.match(/^([^/]*)(?:\/([^/]*)\/)?/); rec.prenom = m[1].trim(); rec.nom = (m[2] || '').trim(); } else if (tag === 'SEX') rec.sexe = /^[MF]$/.test(v) ? v : ''; else if (tag === 'DEAT') rec.deces ||= '?'; else if (tag === 'NOTE') { if (/^@.+@$/.test(v)) refs.push([rec, v]); else rec.desc += (rec.desc ? ' ' : '') + v; } }
        else { if (tag === 'HUSB') rec.a = cle(v); if (tag === 'WIFE') rec.b = cle(v); if (tag === 'CHIL') (rec.K ||= []).push(cle(v)); if (tag === 'DIV') rec.fin = true; } }
      else if (tag === 'DATE' && niv === '2') { if (rec.T === 'I') { if (sous === 'BIRT') rec.naissance ||= dateFr(v); if (sous === 'DEAT') rec.deces = dateFr(v); } else if (sous === 'MARR') rec.date = dateFr(v); }
      else if (sous === 'NOTE' && rec.T === 'I' && /CON[CT]/.test(tag)) rec.desc += (tag === 'CONT' ? ' ' : '') + v; }
    refs.forEach(([p, r]) => { if (notes[r]) p.desc += (p.desc ? ' ' : '') + notes[r]; });
    for (const u of Object.values(E.unions)) { (u.K || []).forEach(k => { const p = E.personnes[k]; if (p && !p.parents) p.parents = u.id; }); delete u.K; delete u.T; } for (const p of Object.values(E.personnes)) delete p.T;
    nettoie(E); return E;
  }

  /* ---------- CSV ---------- */
  const COL = ['Id', 'Prénom', 'Nom', 'Sexe', 'Naissance', 'Décès', 'Parent 1', 'Parent 2', 'Conjoints', 'Description', 'Lien'];
  function versCSV(E) { const ix = index(E), li = parente(E, ix, E.centre), r = id => id ? `${nom(E.personnes[id])} [${id}]` : '';
    const q = s => /[;"\r\n]/.test(s = String(s ?? '').replace(/^([=+@-])/, "'$1")) ? '"' + s.replace(/"/g, '""') + '"' : s;
    return '\uFEFF' + [COL, ...Object.values(E.personnes).map(p => { const u = E.unions[p.parents]; return [p.id, p.prenom, p.nom, p.sexe, p.naissance, p.deces, r(u?.a), r(u?.b), ix.uns[p.id].map(v => ix.conjoint(v, p.id)).filter(Boolean).map(r).join(' | '), p.desc, li(p.id)]; })].map(l => l.map(q).join(';')).join('\r\n'); }
  function lisCSV(t) { t = t.replace(/^\uFEFF/, ''); const l1 = t.split('\n')[0], sep = [';', '\t', ','].reduce((a, b) => l1.split(b).length > l1.split(a).length ? b : a); const R = []; let l = [], c = '', g = false;
    for (let i = 0; i < t.length; i++) { const x = t[i]; if (g) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else g = false; } else c += x; } else if (x === '"' && !c) g = true; else if (x === sep) { l.push(c); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; l.push(c); c = ''; if (l.some(Boolean)) R.push(l); l = []; } else c += x; }
    l.push(c); if (l.some(Boolean)) R.push(l); return R; }
  const plat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function deCSV(t) {
    const R = lisCSV(t), H = R.shift().map(plat), col = (...n) => H.findIndex(h => n.some(x => h === x || h.startsWith(x + ' '))); const C = { id: col('id'), prenom: col('prenom', 'prenoms'), nom: col('nom', 'nom de famille'), sexe: col('sexe'), naissance: col('naissance', 'date de naissance', 'ne'), deces: col('deces', 'date de deces', 'mort'), desc: col('description', 'desc') };
    const p1 = col('parent 1', 'pere'), p2 = col('parent 2', 'mere'), cj = col('conjoints', 'conjoint', 'conjoint(e)s', 'conjoint(e)');
    if (C.prenom < 0 && C.nom < 0) throw Error('Le tableau doit avoir une ligne de titres avec au moins « Prénom » et « Nom ».');
    const E = { titre: 'Arbre importé', centre: '', personnes: {}, unions: {} }, parNom = {}, L = [];
    for (const r of R) { const p = personne({}); for (const k in C) if (C[k] >= 0 && r[C[k]]) p[k] = r[C[k]].trim().replace(/^'([=+@-])/, '$1'); if (!/^[\w-]+$/.test(p.id) || E.personnes[p.id]) p.id = uid(); const s = p.sexe[0]?.toUpperCase(); p.sexe = s === 'M' || s === 'H' ? 'M' : s === 'F' ? 'F' : ''; E.personnes[p.id] = p; (parNom[plat(nom(p))] ||= []).push(p.id); L.push([p, r]); }
    const qui = s => { s = (s || '').trim(); if (!s) return ''; const m = s.match(/\[([\w-]+)\]\s*$/); if (m && E.personnes[m[1]]) return m[1]; s = s.replace(/\s*\[.*\]$/, ''); const k = plat(s); if (parNom[k]) return parNom[k][0]; const i = s.lastIndexOf(' '), p = personne({ prenom: i > 0 ? s.slice(0, i) : s, nom: i > 0 ? s.slice(i + 1) : '' }); E.personnes[p.id] = p; parNom[k] = [p.id]; return p.id; };
    const lie = (a, b) => { let u = trouveUnion(E, a, b); if (!u) { u = union({ a, b, ordre: Object.keys(E.unions).length }); E.unions[u.id] = u; } return u; };
    for (const [p, r] of L) { const a = qui(r[p1]), b = qui(r[p2]); if ((a || b) && a !== p.id && b !== p.id) p.parents = lie(a, b).id; if (cj >= 0) (r[cj] || '').split('|').map(qui).filter(c => c && c !== p.id).forEach(c => lie(p.id, c)); }
    nettoie(E); return E;
  }
  const vivant = p => !p.deces && !(annee(p.naissance) && annee(p.naissance) < new Date().getFullYear() - 110);
  return { colonnes, directs, uid, annee, cleDate, nom, personne, union, index, descendants, ascendants, visibles, placer, parente, nettoie, trouveUnion, definirParent, versGedcom, deGedcom, versCSV, deCSV, lisCSV, plat, vivant };
})();
if (typeof module !== 'undefined') module.exports = Logique;
