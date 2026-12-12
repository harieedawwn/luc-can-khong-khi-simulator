// Đồ thị v(t), F(t), a(t): khung chờ theo chế độ, đường tham chiếu, ghim tối đa 2 lần, phóng to.
import { G, C, FF, clamp, fmt, fmtV, fmtF, vghOf } from './config.js';
import { S } from './main.js';
import { fit, rich } from './renderer.js';

const gc = document.getElementById('gc'), gx = gc.getContext('2d');
const nice = raw => { const p = 10 ** Math.floor(Math.log10(raw || 1)), m = raw / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };
const tickFmt = (v, st) => fmt(v, st >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(st))));
const series = (rec, ch) => ch === 'v' ? rec.v : ch === 'f' ? rec.f : rec.a;
const vac = () => S.mode === 2 && S.env === 'vac';

/** Khung chờ (trước khi Thả) để học sinh dự đoán: dải trục tối thiểu theo chế độ. */
function idleRange(ch) {
  const h0 = S.lanes[0].h0, vff = Math.sqrt(2 * G * h0);
  if (ch === 'v') {
    if (S.mode === 1) return { t: 20, y: 50 };
    const vg = Math.max(...S.lanes.map(l => vghOf(l.m, l.cda1)));
    return { t: 5, y: vac() ? vff * 1.1 : Math.min(vg * 1.15, vff * 1.1) };
  }
  if (ch === 'f') return { t: S.mode === 1 ? 20 : 5, y: Math.max(...S.lanes.map(l => l.m * G)) * 1.2 };
  return { t: S.mode === 1 ? 20 : 5, y: G * 1.15 };
}

export function drawGraph() {
  if (!S.graph) return;
  const [GW, GH] = fit(gc); if (GW < 40 || GH < 40) return;
  const c = gx; c.clearRect(0, 0, GW, GH);
  const fs = clamp(Math.min(GW, GH) * 0.045, 11, 17), ch = S.tab;
  const pl = fs * 3.6, pr = 24, pt = 26, pb = fs * 2.6, x0 = pl, x1 = GW - pr, y0 = pt, y1 = GH - pb;
  const all = S.lanes.map(l => ({ rec: l.rec, n: l.rec.n, col: l.color, pin: 0 }));
  S.pins.forEach((p, j) => p.forEach(s => all.push({ rec: s, n: s.n, col: s.col, pin: j + 1 })));
  const idle = idleRange(ch);
  let tMax = idle.t, yMax = idle.y, yMin = 0;
  for (const s of all) { const a = series(s.rec, ch); for (let i = 0; i < s.n; i++) { yMax = Math.max(yMax, a[i]); yMin = Math.min(yMin, a[i]); } tMax = Math.max(tMax, s.rec.t[s.n - 1] || 0); }
  // đường tham chiếu
  const refs = [];
  if (ch === 'v' && !vac()) {
    const seen = {};
    for (const l of S.lanes) {
      const vs = [[vghOf(l.m, l.cda1), l.cda2 != null ? '#vgh1' : '#vgh']];
      if (l.cda2 != null) vs.push([vghOf(l.m, l.cda2), '#vgh2']);
      for (const [v, n] of vs) { const key = v.toFixed(3); if (seen[key] || v > yMax * 1.02) continue; seen[key] = 1; refs.push({ y: v, lab: n + ' = ' + fmtV(v) + ' m/s', col: l.color }); }
    }
  }
  if (ch === 'f') for (const l of S.lanes) refs.push({ y: l.m * G, lab: 'P = ' + fmtF(l.m * G) + ' N', col: l.color });
  if (ch === 'a') refs.push({ y: G, lab: 'g = 9,8 m/s²', col: C.ink2 });
  const xs = nice(tMax / 5); tMax = Math.ceil(tMax * 1.04 / xs) * xs;
  const ys = nice(((yMax - yMin) || 1) / 5); yMax = Math.ceil(yMax / ys - 1e-9) * ys; yMin = yMin < 0 ? Math.floor(yMin * 1.03 / ys) * ys : 0;
  const X = t => x0 + t / tMax * (x1 - x0), Y = v => y1 - (v - yMin) / (yMax - yMin) * (y1 - y0);
  // trục: đầu mũi tên lú ra ngoài vùng vẽ ≥ 12 px
  c.strokeStyle = C.ink; c.fillStyle = C.ink; c.lineWidth = 1.6; const yz = Y(0);
  c.beginPath(); c.moveTo(x0, y1 + 4); c.lineTo(x0, y0 - 14); c.moveTo(x0 - 4, yz); c.lineTo(x1 + 14, yz); c.stroke();
  c.beginPath(); c.moveTo(x0, y0 - 20); c.lineTo(x0 - 5, y0 - 9); c.lineTo(x0 + 5, y0 - 9); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(x1 + 20, yz); c.lineTo(x1 + 9, yz - 5); c.lineTo(x1 + 9, yz + 5); c.closePath(); c.fill();
  c.font = `600 ${fs * .82}px ${FF}`; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillStyle = C.ink2;
  for (let t = 0; t <= tMax + 1e-9; t += xs) { const x = X(t); c.fillRect(x - .5, yz, 1, 4); if (t > 0) c.fillText(tickFmt(t, xs), x, Math.min(y1, yz) + 6); }
  c.textAlign = 'right'; c.textBaseline = 'middle';
  for (let v = yMin; v <= yMax + 1e-9; v += ys) { const y = Y(v); c.fillRect(x0 - 4, y - .5, 4, 1); c.fillText(tickFmt(v, ys), x0 - 7, y); }
  rich(c, ch === 'v' ? 'v (m/s)' : ch === 'f' ? '#Fc (N)' : 'a (m/s²)', x0 + 10, y0 - 4, C.ink, fs * .9, 800, 'left', false);
  rich(c, 't (s)', x1 + 4, y1 + fs * 1.9 > GH ? y1 - 6 : y1 + fs * 1.9, C.ink, fs * .9, 800, 'right', false);
  // vùng đường cong: cắt sạch
  c.save(); c.beginPath(); c.rect(x0 + 1, y0 - 2, x1 - x0 + 2, y1 - y0 + 4); c.clip();
  c.lineWidth = 1.4; c.setLineDash([6, 5]);
  if (ch === 'v') { c.strokeStyle = 'rgba(15,34,51,.32)'; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(tMax), Y(G * tMax)); c.stroke(); }
  for (const r of refs) { c.strokeStyle = r.col; c.globalAlpha = .6; c.beginPath(); c.moveTo(x0, Y(r.y)); c.lineTo(x1, Y(r.y)); c.stroke(); c.globalAlpha = 1; }
  c.setLineDash([]); c.lineJoin = 'round';
  for (const s of all) {
    if (s.n < 1) continue; const a = series(s.rec, ch);
    c.strokeStyle = s.col; c.lineWidth = s.pin ? 2 : 3.2; c.globalAlpha = s.pin ? 0.45 : 1; c.setLineDash(s.pin ? [7, 5] : []);
    c.beginPath(); for (let i = 0; i < s.n; i++) { const x = X(s.rec.t[i]), y = Y(a[i]); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    if (!s.pin) { const i = s.n - 1; c.beginPath(); c.arc(X(s.rec.t[i]), Y(a[i]), 4, 0, 7); c.fillStyle = s.col; c.fill(); }
  }
  c.globalAlpha = 1; c.setLineDash([]);
  if (ch === 'v') { const tt = Math.min(tMax, yMax * 0.92 / G); rich(c, 'v = gt', X(tt) - 6, Y(G * tt) + fs * 1.1, C.ink2, fs * .8, 700, 'right'); }
  const used = [];
  for (const r of refs) { let y = Y(r.y) - 5; if (y < y0 + fs) y = Y(r.y) + fs * 1.1; while (used.some(u => Math.abs(u - y) < fs * 1.1)) y -= fs * 1.1; used.push(y); rich(c, r.lab, x1 - 4, y, r.col, fs * .82, 800, 'right'); }
  c.restore();
}

export function legendHTML() {
  const ref = S.tab === 'v' ? (vac() ? 'nét đứt xám: v = gt' : 'nét đứt: v = gt và tiệm cận v<sub>gh</sub>') : S.tab === 'f' ? 'nét đứt: trọng lượng P' : 'nét đứt: g';
  return S.lanes.map(l => `<span><b style="background:${l.color}"></b>${l.legend}</span>`).join('') + `<span>${ref}</span>` + (S.pins.length ? `<span>mờ: ${S.pins.length} lần ghim</span>` : '');
}

/** Ghim đường hiện tại (giữ tối đa 2). */
export function pin() {
  if (!S.started) return;
  S.pins.push(S.lanes.map(l => { const r = l.rec, n = r.n; return { n, col: l.color, t: r.t.slice(0, n), v: r.v.slice(0, n), f: r.f.slice(0, n), a: r.a.slice(0, n) }; }));
  if (S.pins.length > 2) S.pins.shift();
}

/** Bật/tắt phóng to đồ thị toàn vùng. */
export function setBig(on) {
  document.getElementById('gcard').classList.toggle('big', on);
  const b = document.getElementById('bigBtn'); b.textContent = on ? '⤡' : '⤢'; b.setAttribute('aria-label', on ? 'Thu nhỏ đồ thị' : 'Phóng to đồ thị');
  S.dirty = true;
}
