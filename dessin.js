/* Une seule description du dessin (la « scène ») sert à l'écran, au PDF et au SVG. Unités : px de scène. */
const Dessin = (() => {
  const L = Logique, F = 'Calibri, Carlito, sans-serif';
  const TRAITS = ['#2f7d4f', '#2b6cb0', '#c2571a', '#8a4fb5', '#b03a5b', '#1f8a8a', '#8a6d1b', '#5a67b8'];
  const TEINTES = ['', '#d5ebd0', '#cfe3f7', '#fde2b8', '#f9d3cd', '#e4d8f5', '#c9ece9', '#fff0a3', '#e6e2da'];
  const INK = '#13241b', GRIS = '#4c5b52', LARG = { simple: 172, detail: 250, ligne: 206 };
  const ctx = document.createElement('canvas').getContext('2d');
  const larg = (t, s, b) => { ctx.font = `${b ? 'bold ' : ''}${s}px ${F}`; return ctx.measureText(t).width; };
  function coupe(t, s, b, w, max) {
    const r = []; let l = ''; for (let m of String(t).split(/\s+/)) { while (larg(m, s, b) > w && m.length > 1) { let n = m.length - 1; while (n > 1 && larg(m.slice(0, n), s, b) > w) n--; if (l) { r.push(l); l = ''; } r.push(m.slice(0, n)); m = m.slice(n); }
      const e = l ? l + ' ' + m : m; if (larg(e, s, b) > w && l) { r.push(l); l = m; } else l = e; }
    if (l) r.push(l); if (r.length > max) { r.length = max; let z = r[max - 1]; while (z && larg(z + '…', s, b) > w) z = z.slice(0, -1); r[max - 1] = z.trimEnd() + '…'; } return r;
  }
  const fonce = (c, k = .62) => { const n = parseInt((c || '#ffffff').slice(1), 16); return '#' + [16, 8, 0].map(i => Math.round((n >> i & 255) * k).toString(16).padStart(2, '0')).join(''); };
  const memo = new Map();
  function carte(p, mode) { // primitives relatives au coin haut gauche
    mode = p.mode || mode; if (mode === 'ligne' && p.photo && 0) mode = 'simple'; const cle = [mode, p.prenom, p.nom, p.naissance, p.deces, p.desc, p.photo, p.couleur].join('\u0001'); const v = memo.get(p.id); if (v && v.cle === cle) return v;
    const T = [], fond = p.couleur || '#ffffff', w = LARG[mode], prenom = p.prenom || (p.nom ? '' : 'Sans nom'); let h;
    const txt = (t, x, y, size, bold, fill = INK, a = 'start') => T.push({ t: 'text', s: t, x, y, size, bold, fill, a });
    if (mode === 'detail') {
      const pw = 66, ph = 82, x = 12 + pw + 10, tw = w - x - 10; let y = 25;
      if (p.photo) T.push({ t: 'img', x: 12, y: 12, w: pw, h: ph, key: p.photo });
      else { T.push({ t: 'rect', x: 12, y: 12, w: pw, h: ph, r: 3, fill: fonce(fond, .9) }); txt(((p.prenom || ' ')[0] + (p.nom || ' ')[0]).trim().toUpperCase() || '?', 12 + pw / 2, 12 + ph / 2 + 9, 26, 1, fonce(fond, .6), 'middle'); }
      for (const l of coupe(prenom, 17, 1, tw, 2)) if (l) { txt(l, x, y, 17, 1); y += 18; }
      for (const l of coupe(p.nom.toLocaleUpperCase('fr'), 15, 1, tw, 2)) if (l) { txt(l, x, y, 15, 1); y += 17; }
      y += 3; if (p.naissance) { txt('Né' + (p.sexe === 'F' ? 'e' : p.sexe === 'M' ? '' : '(e)') + ' ' + coupe(p.naissance, 14, 0, tw - 30, 1), x, y, 14, 0, GRIS); y += 16; } if (p.deces) { txt('† ' + coupe(p.deces, 14, 0, tw - 14, 1), x, y, 14, 0, GRIS); y += 16; }
      y = Math.max(y - 6, 12 + ph + 6); if (p.desc) { y += 13; for (const l of coupe(p.desc, 14, 0, w - 24, 9)) { txt(l, 12, y, 14, 0); y += 16; } y -= 8; } h = Math.round(y + 8);
    } else if (mode === 'ligne') { // case compacte des colonnes
      const a = L.annee(p.naissance) || p.naissance, d = L.annee(p.deces) || p.deces, s = a && d ? `${a} – ${d}` : a ? `${a}` : d ? `† ${d}` : ''; const ws = s ? larg(s, 13, 0) + 8 : 0, n = [prenom, p.nom].filter(Boolean).join(' ');
      if (larg(n, 14, 1) + ws <= w - 16) { txt(n, 8, 19, 14, 1); if (s) txt(s, 8 + larg(n, 14, 1) + 8, 19, 13, 0, GRIS); h = 27; } else { const lg = coupe(n, 14, 1, w - 16, 2); let y = 18; lg.forEach(l => { txt(l, 8, y, 14, 1); y += 16; }); if (s) { const dl = larg(lg[lg.length - 1], 14, 1); if (lg.length > 1 && dl + ws <= w - 16) txt(s, 8 + dl + 8, y - 16, 13, 0, GRIS); else { txt(s, 8, y, 13, 0, GRIS); y += 16; } } h = y - 7; }
    } else {
      const im = p.photo ? 46 : 0, cx = (w + im) / 2; if (im) T.push({ t: 'img', x: 7, y: 7, w: 41, h: 51, key: p.photo });
      const lg = coupe([prenom, p.nom].filter(Boolean).join(' '), 15.5, 1, w - 20 - im, 2); let y = 21; lg.forEach(l => { txt(l, cx, y, 15.5, 1, INK, 'middle'); y += 17; });
      const a = L.annee(p.naissance) || p.naissance, d = L.annee(p.deces) || p.deces; const s = a && d ? `${a} – ${d}` : a ? `né${p.sexe === 'F' ? 'e' : p.sexe === 'M' ? '' : '(e)'} ${a}` : d ? `† ${d}` : ''; if (s) { txt(s, cx, y, 14, 0, GRIS, 'middle'); y += 16; } h = Math.max(im ? 65 : 44, y - 5);
    }
    T.unshift({ t: 'rect', x: 0, y: 0, w, h, r: 7, fill: fond, stroke: p.couleur ? fonce(fond, .66) : '#7f9186', sw: 1.2 });
    const r = { cle, w, h, T }; memo.set(p.id, r); return r;
  }
  let cache = {};
  function mise(E, mode, filtre) {
    const ix = L.index(E), V = L.visibles(E, ix, filtre), col = L.colonnes(E, ix, V.vis), t = p => carte(E.personnes[p], col.dans.has(p) ? (mode === 'detail' ? 'simple' : 'ligne') : mode);
    const cle = JSON.stringify([E.centre, col.par, [...V.vis].map(q => { const p = E.personnes[q]; const c = t(q); return [q, p.parents, p.sexe, L.cleDate(p.naissance), c.w, c.h]; }), Object.values(E.unions).map(u => [u.id, u.a, u.b, u.date, u.ordre])]);
    if (cache.cle !== cle) cache = { cle, A: L.placer(E, ix, V.vis, t, col) };
    const pos = {}; for (const q in cache.A.pos) { const a = cache.A.pos[q], p = E.personnes[q]; pos[q] = { ...a, x: a.x + (p.dx || 0), y: a.y + (p.dy || 0) }; }
    return { E, ix, ...V, pos, bus: cache.A.bus, dos: cache.A.dos || {}, col, dir: L.directs(E, ix), mode, cartes: Object.fromEntries([...V.vis].map(q => [q, t(q)])) };
  }
  function traits(M) { // liens de couple et de filiation
    const { E, ix, pos, bus } = M, P = [], N = [], us = Object.values(E.unions); let n = 0;
    for (const u of us) {
      const m = [u.a, u.b].filter(q => pos[q]); const k = (ix.enf[u.id] || []).filter(q => pos[q]); const col = TRAITS[n++ % TRAITS.length]; if (!m.length) continue;
      const repliables = (ix.enf[u.id] || []).filter(q => !M.dir.has(q)).length; let ax, ay, bas; const tr = (pts, dash) => P.push({ t: 'path', pts, stroke: col, sw: 1.8, dash });
      if (M.col.dans.has(m[0])) { // famille à l'intérieur d'une colonne
        const [h, c] = m.length === 2 ? (pos[m[0]].y <= pos[m[1]].y ? m : [m[1], m[0]]) : m, a = pos[h], b = c && pos[c], z = b || a;
        if (b) { const x = Math.min(a.x, b.x) - 6, y1 = a.y + a.h / 2, y2 = b.y + b.h / 2; tr([[a.x, y1], [x, y1], [x, y2], [b.x, y2]], u.fin); }
        if (k.length) { const x = z.x + 12, ys = k.map(q => pos[q].y + pos[q].h / 2); tr([[x, z.y + z.h], [x, Math.max(...ys)]]); k.forEach((q, i) => tr([[x, ys[i]], [pos[q].x, ys[i]]])); }
        N.push({ u, x: z.x + z.w + 14, y: z.y + z.h / 2, col, replie: M.nU[u.id], enfants: repliables, et: [], interne: true }); continue;
      }
      if (m.length === 2) {
        let [a, b] = m.map(q => pos[q]); if (a.x > b.x) [a, b] = [b, a]; const mh = Math.min(a.h, b.h) / 2, ya = a.y + mh, yb = b.y + mh, x1 = a.x + a.w, x2 = b.x;
        const gene = Object.entries(pos).some(([q, c]) => !m.includes(q) && c.x < x2 && c.x + c.w > x1 && c.y < Math.max(ya, yb) + 4 && c.y + c.h > Math.min(ya, yb) - 4);
        if (x2 - x1 >= 12 && !gene) { ax = (x1 + x2) / 2; ay = (ya + yb) / 2; tr([[x1, ya], [ax, ya], [ax, yb], [x2, yb]], u.fin); bas = Math.max(a.y + a.h, b.y + b.h); }
        else { const hub = ix.uns[u.a].length >= ix.uns[u.b].length ? u.a : u.b, h = pos[hub], o = pos[hub === u.a ? u.b : u.a], i = Math.max(1, ix.uns[hub].indexOf(u)); bas = Math.max(a.y + a.h, b.y + b.h) + 6 + i * 6;
          const s = o.x > h.x ? 1 : -1; tr([[h.x + h.w / 2 + s * i * 9, h.y + h.h], [h.x + h.w / 2 + s * i * 9, bas], [o.x + o.w / 2, bas], [o.x + o.w / 2, o.y + o.h]], u.fin); ax = o.x + o.w / 2; ay = bas; }
      } else { const a = pos[m[0]]; const seul = ix.uns[m[0]].length > 1 ? 16 : 0; ax = a.x + a.w / 2 - seul; ay = bas = a.y + a.h; }
      const dos = (M.dos[u.id] || []).map(d => ({ x: d.x, k: d.k.filter(q => pos[q]) })).filter(d => d.k.length), kh = dos.length ? k.filter(q => !dos.some(d => d.k.includes(q))) : k;
      if (k.length) { const hauts = [...kh, ...dos.map(d => d.k[0])].map(q => pos[q].y), mn = Math.min(...hauts); let y = bus[u.id] ?? bas + 20; if (y > mn - 5 || y < bas) y = (bas + mn) / 2;
        const xs = [...kh.map(q => pos[q].x + pos[q].w / 2), ...dos.map(d => d.x)]; tr([[ax, ay], [ax, y]]); const g = Math.min(ax, ...xs), d = Math.max(ax, ...xs); if (d - g > .5) tr([[g, y], [d, y]]); kh.forEach((q, i) => tr([[xs[i], y], [xs[i], pos[q].y]])); for (const d of dos) { const ys = d.k.map(q => pos[q].y + pos[q].h / 2); tr([[d.x, y], [d.x, Math.max(...ys)]]); d.k.forEach((q, i) => tr([[d.x, ys[i]], [pos[q].x, ys[i]]])); } }
      const rang = m.map(q => ix.uns[q].length > 1 ? ix.uns[q].indexOf(u) + 1 : 0).find(Boolean), et = [rang ? (rang === 1 ? '1er' : rang + 'e') : '', L.annee(u.date) || ''].filter(Boolean);
      N.push({ u, x: ax, y: ay, col, replie: M.nU[u.id], enfants: repliables, vert: M.col.par[u.id] ? 'v' : M.col.possible[u.id] ? 'h' : '', et: m.length === 2 ? et : [] });
    }
    return { P, N };
  }
  function scene(M) { // tout, hors commandes d'écran
    const { P, N } = traits(M), S = [...P];
    for (const q in M.pos) { const p = M.pos[q]; for (const o of M.cartes[q].T) S.push({ ...o, x: o.x + p.x, y: o.y + p.y }); }
    for (const n of N) { n.et.forEach((s, i) => S.push({ t: 'text', s: String(s), x: n.x, y: n.y - 5 - (n.et.length - 1 - i) * 13, size: 13, bold: 1, fill: n.col, a: 'middle' })); if (n.replie) S.push({ t: 'text', s: `+ ${n.replie} non affiché${n.replie > 1 ? 's' : ''}`, x: n.interne ? n.x - 8 : n.x, y: n.interne ? n.y + 5 : n.y + 26, size: 13, fill: n.col, a: n.interne ? 'start' : 'middle' }); }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const v = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const o of S) { if (o.t === 'path') o.pts.forEach(p => v(...p)); else if (o.t !== 'text') { v(o.x, o.y); v(o.x + o.w, o.y + o.h); } else { const w = larg(o.s, o.size, o.bold) * (o.a === 'middle' ? .5 : 1); v(o.x - (o.a === 'middle' ? w : 0), o.y - o.size); v(o.x + w, o.y + 3); } }
    return { S, x: x0 - 4, y: y0 - 4, w: x1 - x0 + 8, h: y1 - y0 + 8 };
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const r1 = n => Math.round(n * 10) / 10;
  function svg(o, url) {
    if (o.t === 'rect') return `<rect x="${r1(o.x)}" y="${r1(o.y)}" width="${r1(o.w)}" height="${r1(o.h)}" rx="${o.r || 0}" fill="${esc(o.fill)}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw}"` : ''}/>`;
    if (o.t === 'path') return `<path d="M${o.pts.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L')}" fill="none" stroke="${o.stroke}" stroke-width="${o.sw}" stroke-linejoin="round"${o.dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    if (o.t === 'text') return `<text x="${r1(o.x)}" y="${r1(o.y)}" font-size="${o.size}"${o.bold ? ' font-weight="700"' : ''} fill="${o.fill}"${o.a === 'middle' ? ' text-anchor="middle"' : ''}>${esc(o.s)}</text>`;
    return `<image x="${r1(o.x)}" y="${r1(o.y)}" width="${o.w}" height="${o.h}" preserveAspectRatio="xMidYMid slice" href="${esc(url(o.key))}"/>`;
  }

  /* ---------- découpage en feuilles A4 ---------- */
  const MARGE = 10, ENTETE = 9, COLLE = 8, lettre = c => (c > 25 ? String.fromCharCode(64 + Math.floor(c / 26)) : '') + String.fromCharCode(65 + c % 26);
  function feuilles(sc, sens, cols) {
    const PW = sens === 'paysage' ? 297 : 210, PH = sens === 'paysage' ? 210 : 297, uw = PW - 2 * MARGE, uh = PH - 2 * MARGE - ENTETE;
    let k = ((cols * (uw - COLLE)) + COLLE) / sc.w; k = Math.min(k, .3); if (cols === 1) k = Math.min(k, .3);
    const nb = (l, u) => Math.max(1, Math.ceil((l * k - COLLE - .01) / (u - COLLE))); const nc = nb(sc.w, uw), nl = nb(sc.h, uh);
    const tw = nc * (uw - COLLE) + COLLE, th = nl * (uh - COLLE) + COLLE, ox = (tw - sc.w * k) / 2 - sc.x * k, oy = (nl === 1 ? (th - sc.h * k) / 2 : 0) - sc.y * k; // scène → plan (mm)
    const F = []; let n = 0;
    for (let l = 0; l < nl; l++) for (let c = 0; c < nc; c++) { const x = c * (uw - COLLE), y = l * (uh - COLLE);
      const plein = sc.S.some(o => { const b = o.t === 'path' ? [Math.min(...o.pts.map(p => p[0])), Math.min(...o.pts.map(p => p[1])), Math.max(...o.pts.map(p => p[0])), Math.max(...o.pts.map(p => p[1]))] : o.t === 'text' ? [o.x, o.y, o.x, o.y] : [o.x, o.y, o.x + o.w, o.y + o.h]; return b[0] * k + ox < x + uw && b[2] * k + ox > x && b[1] * k + oy < y + uh && b[3] * k + oy > y; });
      F.push({ l, c, x, y, nom: lettre(l) + (c + 1), n: plein ? ++n : 0 }); }
    return { PW, PH, uw, uh, k, nc, nl, tw, th, ox, oy, F, total: n };
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  async function pdf(sc, f, o) { // o : titre, sens, plan, liste, lignes, donnees(key)->dataURL
    const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4', orientation: o.sens === 'paysage' ? 'l' : 'p', compress: true });
    for (const s of ['normal', 'bold']) { d.addFileToVFS(s + '.ttf', POLICES[s]); d.addFont(s + '.ttf', 'Carlito', s); }
    const T = (s, x, y, mm, b, c = INK, a = 'left') => { d.setFont('Carlito', b ? 'bold' : 'normal'); d.setFontSize(mm * 72 / 25.4); d.setTextColor(...rgb(c)); d.text(String(s).replace(/[^\u0020-\u017f\u2010-\u2026\u20ac]/g, '?'), x, y, { align: a }); };
    let prem = true; const page = () => { if (prem) prem = false; else d.addPage('a4', o.sens === 'paysage' ? 'l' : 'p'); };
    const date = new Date().toLocaleDateString('fr-FR'), nomF = (l, c) => f.F.find(q => q.l === l && q.c === c && q.n)?.nom;
    if (f.total > 1 && o.plan) { page(); T(o.titre, MARGE, 20, 8, 1); T(`Plan d’assemblage : ${f.total} feuilles à coller dans l’ordre de la grille ci-dessous.`, MARGE, 29, 4.6); T(`Coupez les bords marqués de pointillés, puis collez ce bord sur la bande grise (${COLLE} mm) de la feuille voisine.`, MARGE, 35.5, 4.2, 0, GRIS);
      const z = Math.min(f.uw / f.tw, (f.PH - 58) / f.th), X = MARGE + (f.uw - f.tw * z) / 2, Y = 43;
      for (const s of sc.S) { if (s.t === 'path') { d.setDrawColor(...rgb(s.stroke)); d.setLineWidth(.15); for (let i = 1; i < s.pts.length; i++) d.line(X + (s.pts[i - 1][0] * f.k + f.ox) * z, Y + (s.pts[i - 1][1] * f.k + f.oy) * z, X + (s.pts[i][0] * f.k + f.ox) * z, Y + (s.pts[i][1] * f.k + f.oy) * z); } else if (s.t === 'rect' && s.stroke) { d.setDrawColor(...rgb(s.stroke)); d.setLineWidth(.1); d.setFillColor(...rgb(s.fill)); d.rect(X + (s.x * f.k + f.ox) * z, Y + (s.y * f.k + f.oy) * z, s.w * f.k * z, s.h * f.k * z, 'FD'); } }
      d.setLineWidth(.35); d.setDrawColor(19, 36, 27); for (const q of f.F) { const w = (q.c < f.nc - 1 ? f.uw - COLLE : f.uw) * z, h = (q.l < f.nl - 1 ? f.uh - COLLE : f.uh) * z, x = X + q.x * z, y = Y + q.y * z; d.rect(x, y, w, h); const s = Math.min(9, h * .35); if (q.n) { const lw = s * 1.45; d.setFillColor(23, 64, 47); d.rect(x, y, lw, s * 1.15, 'F'); T(q.nom, x + lw / 2, y + s * .86, s * .85, 1, '#ffffff', 'center'); } else T('vide', x + w / 2, y + h / 2, 3.5, 0, GRIS, 'center'); } }
    for (const q of f.F) if (q.n) { page(); const Y0 = MARGE + ENTETE;
      d.setFillColor(23, 64, 47); d.rect(MARGE, MARGE, 15, 7, 'F'); T(q.nom, MARGE + 7.5, MARGE + 5.3, 5.2, 1, '#ffffff', 'center');
      const vo = [['gauche', q.l, q.c - 1], ['droite', q.l, q.c + 1], ['dessus', q.l - 1, q.c], ['dessous', q.l + 1, q.c]].map(([t, l, c]) => nomF(l, c) && `${t} ${nomF(l, c)}`).filter(Boolean);
      T(o.titre, MARGE + 18, MARGE + 5, 4.4, 1); T(`${vo.length ? 'Voisines : ' + vo.join(', ') + '   ·   ' : ''}feuille ${q.n} sur ${f.total}   ·   ${date}`, f.PW - MARGE, MARGE + 5, 3.7, 0, GRIS, 'right');
      d.saveGraphicsState(); d.rect(MARGE, Y0, f.uw, f.uh, null); d.clip(); d.discardPath();
      d.setFillColor(240, 242, 240); if (nomF(q.l, q.c - 1)) d.rect(MARGE, Y0, COLLE, f.uh, 'F'); if (nomF(q.l - 1, q.c)) d.rect(MARGE, Y0, f.uw, COLLE, 'F');
      const x = v => v * f.k + f.ox - q.x + MARGE, y = v => v * f.k + f.oy - q.y + Y0, vu = (a, b, c, e) => c >= MARGE && a <= MARGE + f.uw && e >= Y0 && b <= Y0 + f.uh;
      for (const s of sc.S) {
        if (s.t === 'path') { d.setDrawColor(...rgb(s.stroke)); d.setLineWidth(s.sw * f.k); d.setLineDashPattern(s.dash ? [5 * f.k, 4 * f.k] : [], 0); for (let i = 1; i < s.pts.length; i++) { const [a, b] = s.pts[i - 1], [c, e] = s.pts[i]; if ((a !== c || b !== e) && vu(Math.min(x(a), x(c)) - 1, Math.min(y(b), y(e)) - 1, Math.max(x(a), x(c)) + 1, Math.max(y(b), y(e)) + 1)) d.line(x(a), y(b), x(c), y(e)); } d.setLineDashPattern([], 0); }
        else if (s.t === 'text') { const w = larg(s.s, s.size, s.bold), g = s.a === 'middle' ? w / 2 : 0; if (vu(x(s.x - g), y(s.y - s.size), x(s.x - g + w), y(s.y + 4))) T(s.s, x(s.x), y(s.y), s.size * f.k, s.bold, s.fill, s.a === 'middle' ? 'center' : 'left'); }
        else if (vu(x(s.x), y(s.y), x(s.x + s.w), y(s.y + s.h))) { if (s.t === 'rect') { d.setFillColor(...rgb(s.fill)); if (s.stroke) { d.setDrawColor(...rgb(s.stroke)); d.setLineWidth(s.sw * f.k); } d.roundedRect(x(s.x), y(s.y), s.w * f.k, s.h * f.k, s.r * f.k, s.r * f.k, s.stroke ? 'FD' : 'F'); } else { const im = await o.donnees(s.key); if (im) d.addImage(im, 'JPEG', x(s.x), y(s.y), s.w * f.k, s.h * f.k, s.key, 'FAST'); } } }
      d.restoreGraphicsState(); d.setDrawColor(120, 130, 124); d.setLineWidth(.2); d.setLineDashPattern([1.5, 1.5], 0);
      if (nomF(q.l, q.c + 1)) { const v = MARGE + f.uw; d.line(v, Y0, v, Y0 + f.uh); } if (nomF(q.l + 1, q.c)) { const v = Y0 + f.uh; d.line(MARGE, v, MARGE + f.uw, v); } d.setLineDashPattern([], 0); }
    if (o.liste) { const W = f.uw, C = [['Prénom', .13], ['Nom', .13], ['Naissance', .11], ['Décès', .11], ['Parents', .2], ['Description', .32]], sz = 3.9; let y = 1e9, np = 0;
      for (const l of o.lignes) { d.setFont('Carlito', 'normal'); d.setFontSize(sz * 72 / 25.4); const cs = l.map((t, i) => d.splitTextToSize(String(t || ''), W * C[i][1] - 3)), h = Math.max(1, ...cs.map(c => c.length)) * 4.6 + 2.4;
        if (y + h > f.PH - MARGE) { page(); np++; T(`${o.titre} : liste des personnes, page ${np}`, MARGE, MARGE + 5, 4.6, 1); y = MARGE + 14; let x = MARGE; for (const [t, w] of C) { T(t, x, y, 3.9, 1); x += w * W; } y += 2; d.setDrawColor(19, 36, 27); d.setLineWidth(.4); d.line(MARGE, y, MARGE + W, y); }
        let x = MARGE; cs.forEach((c, i) => { c.forEach((t, j) => T(t, x, y + 4.6 + j * 4.6, sz, i < 2)); x += C[i][1] * W; }); y += h; d.setLineWidth(.1); d.setDrawColor(190, 198, 193); d.line(MARGE, y, MARGE + W, y); } }
    return d.output('blob');
  }
  return { mise, traits, scene, svg, esc, feuilles, pdf, TEINTES, TRAITS, F, MARGE, ENTETE, COLLE, larg };
})();
