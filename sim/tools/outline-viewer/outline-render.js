// RoboLab outline reconstruction: maths + drawing, a faithful port of the app's snap drawing
// (snapPoint / snapInset / snapPath / drawDepthSnap stroke in src/depth-snap-image.js).
// Plain script, no imports, so the viewer works by double-clicking the HTML file.
(function (root) {
  'use strict';
  const DASH = [6, 4];
  const distortPoint = (x, y, p) => { const r2 = x * x + y * y, s = 1 + p.k1 * r2 + p.k2 * r2 * r2; return [x * s + 2 * p.p1 * x * y + p.p2 * (r2 + 2 * x * x), y * s + p.p1 * (r2 + 2 * y * y) + 2 * p.p2 * x * y]; };

  // UV (0..1 of the undistorted image) -> pixel, through the camera distortion if any.
  function snapPoint(p, width, height, camera) {
    camera = camera || {}; const D = camera.D || [];
    if (!D.some(v => v)) return [p[0] * width, p[1] * height];
    const a = distortPoint((p[0] * width - camera.cx) / camera.fx, (p[1] * height - camera.cy) / camera.fy, { k1: D[0] || 0, k2: D[1] || 0, p1: D[2] || 0, p2: D[3] || 0 });
    return [a[0] * camera.fx + camera.cx, a[1] * camera.fy + camera.cy];
  }
  // Camera-window closure vertices (third element 1) are moved inside the window by half a stroke width.
  function snapInset(p, W, H, inset) {
    if (!inset || !p[2]) return p;
    const du = inset / W, dv = inset / H, e = 1e-6;
    return [p[0] <= e ? du : p[0] >= 1 - e ? 1 - du : p[0], p[1] <= e ? dv : p[1] >= 1 - e ? 1 - dv : p[1]];
  }
  function snapPath(ctx, points, W, H, camera, forceClosed, inset) {
    camera = camera || {}; inset = inset || 0;
    if (!points || !points.length) return;
    const f = snapPoint(snapInset(points[0], W, H, inset), W, H, camera); ctx.moveTo(f[0], f[1]);
    for (let i = 1; i < points.length; i++) {
      const a = snapInset(points[i - 1], W, H, inset), b = snapInset(points[i], W, H, inset), D = camera.D || [];
      const n = D.some(v => v) ? Math.max(1, Math.ceil(Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H) / 4)) : 1;
      for (let k = 1; k <= n; k++) { const q = snapPoint([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], W, H, camera); ctx.lineTo(q[0], q[1]); }
    }
    const a = points[0], b = points[points.length - 1];
    if (forceClosed || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8) ctx.closePath();
  }
  // Stroke exactly like the app: one path, round joins, dash 6/4 (or solid).
  function drawOutline(ctx, paths, W, H, camera, style) {
    style = Object.assign({ color: '#000000', lineWidth: 1, dashed: true }, style || {});
    if (!paths || !paths.length) return;
    ctx.save(); ctx.beginPath();
    for (const points of paths) snapPath(ctx, points, W, H, camera, false, style.lineWidth / 2);
    ctx.strokeStyle = style.color; ctx.lineWidth = style.lineWidth; ctx.lineJoin = 'round'; ctx.setLineDash(style.dashed ? DASH : []); ctx.stroke(); ctx.restore();
  }

  // ---- CSV (depth/image-outlines.csv) ----
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, ''); const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    const columns = rows.shift() || []; return { columns, rows: rows.map(r => Object.fromEntries(columns.map((k, i) => [k, r[i]]))) };
  }
  // Rows -> { imageName: { source: { layer: [path,...] } } }; path = [[u,v] or [u,v,1], ...] in vertex order.
  function groupOutlines(rows) {
    const out = {};
    for (const r of rows) {
      const img = ((out[r.image_name] ||= {})[r.source] ||= {})[r.layer] ||= { w: +r.image_width, h: +r.image_height, paths: new Map() };
      const pid = +r.path_id; if (!img.paths.has(pid)) img.paths.set(pid, []);
      img.paths.get(pid).push([+r.vertex, +r.u, +r.v, +r.camera_edge_closure]);
    }
    for (const img of Object.values(out)) for (const src of Object.values(img)) for (const lay of Object.values(src))
      lay.paths = [...lay.paths.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p.sort((a, b) => a[0] - b[0]).map(([, u, v, c]) => c ? [u, v, 1] : [u, v]));
    return out;
  }
  // ---- patches (depth/image-patches.csv): the app's 16 x 16 grid with the depth value of every measured cell ----
  const baseName = s => String(s == null ? '' : s).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  const IMAGE_COLUMNS = ['image_name', 'image', 'image_file', 'image_filename', 'image_path', 'file_name', 'filename', 'file', 'snap_name', 'name'];
  // Rows -> { byImage: { baseName: [cell,...] }, imageColumn, columns }. cell = { id, x0,y0,x1,y1 (source pixels, or null), range, z (metres), status }.
  function groupPatches(parsed) {
    const cols = parsed.columns, imageColumn = IMAGE_COLUMNS.find(c => cols.includes(c)) || null, byImage = {};
    if (!imageColumn) return { byImage, imageColumn, columns: cols };
    const num = v => (v === undefined || v === '' || !Number.isFinite(+v)) ? null : +v;
    for (const r of parsed.rows) {
      let id = num(r.patch_id), row = num(r.row), col = num(r.column);
      if (id === null && row !== null && col !== null) id = (row - 1) * 16 + col;
      if (id === null) continue;
      const list = (byImage[baseName(r[imageColumn])] ||= []);
      if (list.some(c => c.id === id)) continue;                       // a patch shared by two regions is drawn once
      list.push({ id, x0: num(r.x0_px), y0: num(r.y0_px), x1: num(r.x1_exclusive_px), y1: num(r.y1_exclusive_px), range: num(r.range_median_m), z: num(r.z_median_m), status: r.status || '' });
    }
    return { byImage, imageColumn, columns: cols };
  }
  // Same look as the app's on-screen patches: teal cell, small patch number, dark pill with the value in cm (2 decimals).
  function drawPatches(ctx, cells, W, H, key) {
    if (!cells || !cells.length) return 0;
    ctx.save(); ctx.textBaseline = 'alphabetic';
    for (const c of cells) {
      const id0 = c.id - 1, r0 = Math.floor(id0 / 16), c0 = id0 % 16;
      const x0 = c.x0 != null ? c.x0 : c0 * W / 16, y0 = c.y0 != null ? c.y0 : r0 * H / 16, x1 = c.x1 != null ? c.x1 : (c0 + 1) * W / 16, y1 = c.y1 != null ? c.y1 : (r0 + 1) * H / 16;
      const w = x1 - x0, h = y1 - y0, f = Math.max(8, w / 6);
      ctx.strokeStyle = '#46f0bf'; ctx.lineWidth = Math.max(1, f / 7); ctx.strokeRect(x0 + .5, y0 + .5, w - 1, h - 1);
      ctx.fillStyle = '#caffeb'; ctx.font = (f * 0.9) + 'px system-ui, Segoe UI, sans-serif'; ctx.fillText(String(c.id), x0 + f * .3, y0 + f * 1.1);
      const v = key === 'z' ? c.z : c.range, mixed = /mixed/i.test(c.status);
      let text = mixed ? 'Mixed' : '—', size = f;
      if (!mixed && v !== null) for (const [d, u, k] of [[2, 'cm', 1], [2, '', 1], [2, '', .82], [1, '', .82], [0, '', .82]]) {
        size = f * k; ctx.font = 'bold ' + size + 'px system-ui, Segoe UI, sans-serif'; text = (v * 100).toFixed(d) + u;
        if (ctx.measureText(text).width + f * .55 <= w - f * .3) break;
      }
      ctx.font = 'bold ' + size + 'px system-ui, Segoe UI, sans-serif';
      const pw = Math.min(w - f * .3, ctx.measureText(text).width + f * .55), ph = f * 1.2, px = x0 + f * .15, py = y1 - f * .4 - ph;
      ctx.fillStyle = 'rgba(5,24,32,0.86)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#e3fff3'; ctx.fillText(text, px + f * .27, py + ph * .76);
    }
    ctx.restore(); return cells.length;
  }
  // ---- dots (depth/image-dots.csv): the sample dots and the trail dots, one row per dot per recorded image ----
  // kind: 'sample' (put by the person) or 'trail' (dropped under a front wheel during a trail run). state: visible | occluded | out_of_range (the file only lists dots inside the picture).
  const DOT_STATES = { visible: ['visible'], seen: ['visible', 'occluded'], all: ['visible', 'occluded', 'out_of_range'] };
  // Rows -> { byImage: { baseName: [dot,...] }, imageColumn, columns }. dot = { kind, id, side, seq, colour, state, u, v, range, z, surface, w, h }.
  function groupDots(parsed) {
    const cols = parsed.columns, imageColumn = IMAGE_COLUMNS.find(c => cols.includes(c)) || null, byImage = {};
    if (!imageColumn) return { byImage, imageColumn, columns: cols };
    const num = v => (v === undefined || v === '' || !Number.isFinite(+v)) ? null : +v;
    for (const r of parsed.rows) {
      const u = num(r.u), v = num(r.v); if (u === null || v === null) continue;
      (byImage[baseName(r[imageColumn])] ||= []).push({ kind: r.dot_kind || 'sample', id: num(r.dot_id), side: r.side || '', seq: num(r.trail_seq), colour: /^#[0-9a-f]{6}$/i.test(r.colour_hex || '') ? r.colour_hex : '#ffffff',
        state: r.state || 'visible', u, v, range: num(r.range_m), z: num(r.z_depth_m), surface: r.surface || '', w: num(r.image_width), h: num(r.image_height) });
    }
    return { byImage, imageColumn, columns: cols };
  }
  // Same look as the app's dots: dark ring, the dot's own colour, thin white ring (sizes are screen pixels at about 900 px wide, scaled up for bigger images). Trail dots are smaller.
  const DOT_LOOK = { sample: [8.5, 6.5, 1.7], trail: [5.6, 4.2, 1.1] };
  // opts.states: which states to draw (default visible only), opts.kinds: which kinds. Dots that are not "visible" are drawn fainter. Returns how many dots were drawn.
  // Positions go through the same lens-distortion step as the outline, so a dot lands on the same pixel the outline would.
  function drawDots(ctx, dots, W, H, camera, opts) {
    opts = Object.assign({ states: DOT_STATES.visible, kinds: ['sample', 'trail'] }, opts || {});
    const list = (dots || []).filter(d => opts.states.includes(d.state) && opts.kinds.includes(d.kind));
    const k = Math.max(1, Math.max(W, H) / 900);
    const order = list.slice().sort((a, b) => (a.kind === 'sample') - (b.kind === 'sample') || (a.state === 'visible') - (b.state === 'visible'));   // trail first, sample dots on top
    ctx.save();
    for (const d of order) {
      const p = snapPoint([d.u, d.v], W, H, camera), look = DOT_LOOK[d.kind] || DOT_LOOK.sample;
      ctx.globalAlpha = d.state === 'visible' ? 1 : .45;
      ctx.beginPath(); ctx.arc(p[0], p[1], look[0] * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(2,10,14,0.92)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], look[1] * k, 0, Math.PI * 2); ctx.fillStyle = d.colour; ctx.fill(); ctx.lineWidth = look[2] * k; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    ctx.restore(); return list.length;
  }
  // Numbers for the info panel: how many dots of this image there are by kind and state, how many the current filter draws, and one line per sample dot.
  function summarizeDots(dots, opts) {
    opts = Object.assign({ states: DOT_STATES.visible, kinds: ['sample', 'trail'] }, opts || {});
    const all = dots || [], shown = all.filter(d => opts.states.includes(d.state) && opts.kinds.includes(d.kind)), count = (list, key) => list.reduce((m, d) => (m[d[key]] = (m[d[key]] || 0) + 1, m), {});
    const fmt = o => Object.entries(o).map(([k, n]) => k + ' ' + n).join(', ') || 'none';
    const lines = shown.filter(d => d.kind === 'sample').slice(0, 12).map(d => 'sample #' + d.id + ' · ' + (d.surface || 'surface') + ' · ' + (d.range === null ? '—' : d.range.toFixed(2) + ' m') + ' · ' + d.state);
    const trail = shown.filter(d => d.kind === 'trail'), left = trail.filter(d => d.side === 'left').length, right = trail.filter(d => d.side === 'right').length;
    if (trail.length) lines.push('trail dots: ' + left + ' left, ' + right + ' right' + (left + right < trail.length ? ', ' + (trail.length - left - right) + ' other' : ''));
    return { shown: shown.length, byKind: count(shown, 'kind'), allByState: fmt(count(all, 'state')), lines };
  }
  root.RobolabOutline = { DASH, distortPoint, snapPoint, snapInset, snapPath, drawOutline, parseCSV, groupOutlines, baseName, groupPatches, drawPatches, DOT_STATES, groupDots, drawDots, summarizeDots };
})(typeof globalThis !== 'undefined' ? globalThis : this);
