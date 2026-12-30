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
  const personne = o => ({ id: uid(), prenom: '', nom: '', sexe: '', naissance: '', deces: '', desc: '', photo: '', couleur: '', dx: 0, dy: 0, mode: '', repA: false, parents: '', ...o });
  const union = o => ({ id: uid(), a: '', b: '', date: '', fin: false, rep: false, ordre: Date.now(), ...o });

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

  /* Personnes masquées par les branches repliées. Renvoie {vis:Set, nU:{union:n}, nA:{personne:n}} */
  function visibles(E, ix, filtre) {
    const cache = new Set(), nU = {}, nA = {};
    const autour = (saufU, saufP) => id => {
      const r = []; const pu = E.personnes[id].parents;
      if (pu && E.unions[pu] && !(saufU === pu) && !(saufP === id)) r.push(...ix.parents(id), ...ix.enf[pu].filter(x => x !== saufP));
      for (const u of ix.uns[id]) { r.push(ix.conjoint(u, id)); if (u.id !== saufU) r.push(...ix.enf[u.id].filter(x => x !== saufP)); }
      return r;
    };
    for (const u of Object.values(E.unions)) if (u.rep && ix.enf[u.id]?.length) {
      let s = marche(ix.enf[u.id], autour(u.id));
      if (s.has(u.a) || s.has(u.b)) s = descendants(ix, ix.enf[u.id]);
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
  function placer(E, ix, vis, taille) {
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
    const mesure = b => { let x = 0; b.off = {}; b.m.forEach((q, i) => { const w = taille(q).w; if (i) x += ECART_COUPLE; b.off[q] = x + w / 2; x += w; }); b.w = x; };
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
      for (const l of parBas.get(b) || []) { const v = ancre(l.o); s += (b.x + v - X(l.k)) * pB; w += pB; }
      const us = new Set((parHaut.get(b) || []).map(l => l.o)); for (const o of us) { const xs = o.k.map(X); const c = (Math.min(...xs) + Math.max(...xs)) / 2; s += (b.x + c - ancre(o)) * pH; w += pH; }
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
    const bus = {}, pos = {}; let y = 0;
    const fin = blocs.reduce((m, b) => Math.min(m, b.x), Infinity); blocs.forEach(b => b.x -= fin);
    rangs.forEach((r, n) => { let h = 0; r.forEach(b => b.m.forEach(q => { const t = taille(q); h = Math.max(h, t.h); pos[q] = { x: X(q) - t.w / 2, y, w: t.w, h: t.h, g: n }; }));
      const voies = []; let extra = 0; r.forEach(b => { if (b.m.length > 2) extra = Math.max(extra, (b.m.length - 2) * 8 + 14); });
      const os = UV.filter(o => o.k.length && bloc[o.m[0]].g === n).map(o => { const xs = [ancre(o), ...o.k.map(X)]; return { o, a: Math.min(...xs), b: Math.max(...xs) }; }).sort((p, q) => (p.b - p.a) - (q.b - q.a));
      for (const s of os) { let v = 0; if (s.b - s.a > 2) while ((voies[v] ||= []).some(t => t.a < s.b + 10 && t.b > s.a - 10)) v++; (voies[v] ||= []).push(s); s.v = v; }
      const base = y + h + extra + 30; os.forEach(s => bus[s.o.u.id] = base + (voies.length - 1 - s.v) * 9);
      y = base + Math.max(0, voies.length - 1) * 9 + 34; });
    let W = 0, H = 0; Object.values(pos).forEach(p => { W = Math.max(W, p.x + p.w); H = Math.max(H, p.y + p.h); });
    return { pos, bus, W, H, ngen: rangs.length };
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
  return { uid, annee, cleDate, nom, personne, union, index, descendants, ascendants, visibles, placer, parente, nettoie, trouveUnion, definirParent, versGedcom, deGedcom, versCSV, deCSV, lisCSV, plat, vivant };
})();
if (typeof module !== 'undefined') module.exports = Logique;
