// Vẽ Canvas 2D khung mô phỏng: trời, mây, kiện hàng + tán dù, 4 vật chế độ 2, nhún tiếp đất,
// vectơ lực, thước độ cao, chú thích khi dừng. Mọi vùng đều cắt bằng ctx.clip() (chống Force Dark).
import { G, C, FF, LAND, WIND, clamp, hash, fmt, fmtV, fmtF, vghOf } from './config.js';
import { S } from './main.js';
import { cdaAt } from './physics.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = () => performance.now() / 1000;
let W = 0, H = 0, lastDraw = 0, fdt = 0;

/* ---------- canvas & chữ có mũi tên vectơ ---------- */
export function fit(c) {
  const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  c.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
  return [r.width, r.height];
}
// Token: @ = có mũi tên vectơ, # = chỉ có chỉ số dưới
const TOK = { '@Fhl': ['F', 'hl', 1], '@Fc': ['F', 'c', 1], '@P': ['P', '', 1], '@a': ['a', '', 1],
  '#vgh1': ['v', 'gh1', 0], '#vgh2': ['v', 'gh2', 0], '#vgh': ['v', 'gh', 0], '#Fc': ['F', 'c', 0] };
const TRE = /(@Fhl|@Fc|@P|@a|#vgh1|#vgh2|#vgh|#Fc)/;
const parts = s => s.split(TRE).filter(Boolean).map(p => TOK[p] ? { b: TOK[p][0], s: TOK[p][1], v: TOK[p][2] } : { t: p });
export function richW(c, s, fs, w) {
  let x = 0;
  for (const p of parts(s)) {
    c.font = `${w} ${fs}px ${FF}`;
    if (p.t != null) { x += c.measureText(p.t).width; continue; }
    x += c.measureText(p.b).width;
    if (p.s) { c.font = `${w} ${fs * .68}px ${FF}`; x += c.measureText(p.s).width + 1; }
  }
  return x;
}
export function rich(c, s, x, y, col, fs, w = 700, align = 'left', halo = true) {
  const Wd = richW(c, s, fs, w);
  if (align === 'center') x -= Wd / 2; else if (align === 'right') x -= Wd;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.lineJoin = 'round';
  for (const pass of halo ? [0, 1] : [1]) {
    let cx = x;
    const seg = (txt, f, dy) => {
      c.font = `${w} ${f}px ${FF}`;
      if (pass === 0) { c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = Math.max(3, fs * .24); c.strokeText(txt, cx, y + dy); }
      else { c.fillStyle = col; c.fillText(txt, cx, y + dy); }
      const ww = c.measureText(txt).width; cx += ww; return ww;
    };
    for (const p of parts(s)) {
      if (p.t != null) { seg(p.t, fs, 0); continue; }
      const x0 = cx, bw = seg(p.b, fs, 0);
      if (p.s) { cx += 1; seg(p.s, fs * .68, fs * .22); }
      if (!p.v) continue;
      const ay = y - fs * .86, x1 = x0 + bw + (p.s ? fs * .12 : 0);
      if (pass === 0) { c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 4; c.beginPath(); c.moveTo(x0, ay); c.lineTo(x1, ay); c.stroke(); }
      else {
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1.4, fs * .08);
        c.beginPath(); c.moveTo(x0 + 1, ay); c.lineTo(x1 - fs * .12, ay); c.stroke();
        c.beginPath(); c.moveTo(x1 + 1, ay); c.lineTo(x1 - fs * .22, ay - fs * .13); c.lineTo(x1 - fs * .22, ay + fs * .13); c.closePath(); c.fill();
      }
    }
  }
  return Wd;
}
function wrapLines(c, s, fs, w, maxW) {
  const out = []; let cur = '';
  for (const wd of s.split(' ')) { const t = cur ? cur + ' ' + wd : wd; if (cur && richW(c, t, fs, w) > maxW) { out.push(cur); cur = wd; } else cur = t; }
  if (cur) out.push(cur); return out;
}
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

/* ---------- mây: dải mềm nhiều lớp, vẽ sẵn ---------- */
function cloudSprite(seed, w, h) {
  const o = document.createElement('canvas'); o.width = w; o.height = h; const c = o.getContext('2d');
  c.filter = 'blur(5px)';
  const n = 9;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), x = w * (0.14 + 0.72 * f + (hash(seed + i) - .5) * .08);
    const rx = w * (0.11 + 0.1 * hash(seed + i * 3)), ry = h * (0.2 + 0.22 * Math.sin(Math.PI * f) + 0.06 * hash(seed + i * 7));
    const y = h * 0.66 - ry * 0.55;
    const g = c.createRadialGradient(x, y - ry * .3, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(255,255,255,.98)'); g.addColorStop(.7, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
  }
  c.filter = 'blur(7px)'; c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(176,204,230,.45)'; c.beginPath(); c.ellipse(w / 2, h * 0.8, w * .42, h * .16, 0, 0, 7); c.fill();
  return o;
}
const CL = [cloudSprite(1, 340, 120), cloudSprite(7, 260, 96), cloudSprite(13, 420, 130)];

/* ---------- bố cục & camera ---------- */
function layout() {
  const rw = clamp(W * 0.12, 88, 130);
  if (S.lanes.length === 2) { const lw = (W - rw) / 2; return { lanes: [{ x: 0, y: 0, w: lw, h: H }, { x: lw + rw, y: 0, w: lw, h: H }], ruler: { x: lw, y: 0, w: rw, h: H } }; }
  return { lanes: [{ x: 0, y: 0, w: W - rw, h: H }], ruler: { x: W - rw, y: 0, w: rw, h: H } };
}
const fsBase = () => clamp(Math.min(W, H) * 0.03, 13, 22);
const headerH = (fs, r) => S.topPad + 10 + fs * 1.6 + fs * 1.35 * (r.w > 360 ? 1 : 2) + 8;
const vecL0 = r => clamp(r.h * 0.11, 40, 92);
function objSize(L, r) {
  if (L.kind === 'crate') return clamp(r.h * 0.075, 30, 56);
  const s = clamp(r.h * 0.03, 10, 20);
  return L.kind === 'ball' ? s * 2.1 : L.kind === 'flat' ? s * 1.2 : s * 2;
}
// Camera: h > 45 m neo vật ~40% khung; h ≤ 45 m chuyển mềm sang khóa mặt đất ở 86%.
function cam(L, r, fs) {
  const s = objSize(L, r);
  if (S.mode === 1) {
    const need = Math.max(vecL0(r) + fs * 1.2, S.lanes.some(l => l.cda2 != null) ? s * 3.4 : 0) + s * 0.9;
    const an = clamp((headerH(fs, r) + need) / r.h, 0.40, 0.62), ppm = r.h * (0.86 - an) / 45;
    const hf = L.h * ppm / r.h, d = (an + hf) - 0.86, w = 0.04, gf = 0.86 + w * Math.log1p(Math.exp(d / w));
    const g = r.y + gf * r.h; return { ppm, y: a => g - a * ppm, ground: g, objY: g - L.h * ppm };
  }
  const g = r.y + 0.86 * r.h, top = r.y + headerH(fs, r) + s * 1.4 + 6, ppm = (g - top) / L.h0;
  return { ppm, y: a => g - a * ppm, ground: g, objY: g - L.h * ppm };
}

/* ---------- cảnh nền ---------- */
function laneScene(L, r, k, fs) {
  const cm = cam(L, r, fs);
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(0, C.sky1); g.addColorStop(1, C.sky2);
  ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
  if (S.mode === 1) {
    for (const [sp, p, sc, al] of [[150, 0.45, 0.65, .7], [95, 1, 1, 1]]) { // 2 tầng mây thị sai
      const hc = L.h * p, top = hc + (cm.objY - r.y) / cm.ppm + 80, bot = hc - (r.y + r.h - cm.objY) / cm.ppm - 80;
      ctx.globalAlpha = al;
      for (let i = Math.floor(bot / sp); i <= Math.ceil(top / sp); i++) {
        const alt = i * sp; if (alt < 110) continue;
        const spr = CL[(i * 7 + (p < 1 ? 1 : 0)) % 3 | 0], s2 = sc * (0.75 + 0.45 * hash(i + 9));
        const y = cm.objY + (hc - alt) * cm.ppm, x = r.x + hash(i * 3.1 + p * 17 + k * 5) * r.w - spr.width * s2 / 2;
        ctx.drawImage(spr, x, y - spr.height * s2 / 2, spr.width * s2, spr.height * s2);
      }
      ctx.globalAlpha = 1;
    }
    // vạch mốc độ cao cục bộ ở mép trái làn
    const paused = S.started && !S.running;
    ctx.strokeStyle = 'rgba(15,34,51,.3)'; ctx.lineWidth = 1.2; ctx.font = `600 ${fs * .76}px ${FF}`;
    ctx.fillStyle = paused ? 'rgba(15,34,51,.28)' : 'rgba(15,34,51,.58)'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const aTop = L.h + (cm.objY - r.y) / cm.ppm, aBot = Math.max(0, L.h - (r.y + r.h - cm.objY) / cm.ppm), hh = headerH(fs, r);
    for (let a = Math.ceil(aBot / 10) * 10; a <= Math.min(aTop, L.h0); a += 10) {
      const y = cm.y(a), big = a % 50 === 0;
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + (big ? 14 : 7), y); ctx.stroke();
      if (big && a > 0 && y > r.y + hh) ctx.fillText(fmt(a, 0) + ' m', r.x + 18, y);
    }
  }
  if (cm.ground < r.y + r.h) {
    ctx.fillStyle = C.grass; ctx.fillRect(r.x, cm.ground, r.w, r.y + r.h - cm.ground);
    ctx.fillStyle = C.grassTop; ctx.fillRect(r.x, cm.ground, r.w, 3);
  }
  // vệt gió lướt ngược lên theo v(t); nhạt dần mượt khi vật dừng/chạm đất
  const tgt = !(S.mode === 2 && S.env === 'vac') && !L.landed ? L.v : 0;
  if (L.wv == null) { L.wv = tgt; L.ws = 0; }
  if (S.running || L.landed) { L.wv += (tgt - L.wv) * (1 - Math.exp(-fdt / WIND.fade)); L.ws += L.wv * cm.ppm * fdt * S.rate; }
  const al = WIND.alpha * Math.min(1, L.wv / WIND.vFull);
  if (al > 0.004) {
    const len = clamp(L.wv * cm.ppm * 0.1, 6, r.h * 0.18), cx = r.x + r.w / 2, os = objSize(L, r);
    ctx.strokeStyle = `rgba(70,115,160,${al})`; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let i = 0; i < WIND.count; i++) {
      const x = r.x + (0.06 + 0.88 * hash(i + k * 31)) * r.w; if (Math.abs(x - cx) < os * 0.9) continue;
      const y = r.y + r.h - (((hash(i + 70) * r.h + L.ws) % r.h + r.h) % r.h); if (y > cm.ground - 4) continue;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + len); ctx.stroke();
    }
  }
  return cm;
}

/* ---------- nhún tiếp đất ---------- */
function landFx(L) {
  if (!L.landed) return null;
  const s = now() - L.landWall, A = clamp(0.04 + L.vLand / 60 * 0.2, 0.04, 0.2), u = s / LAND.squash;
  const sq = u < 1 && !RM ? A * Math.sin(Math.PI * u) * Math.sqrt(1 - u) : 0;
  const shake = L.vLand > LAND.hard && u < 1 && !RM ? 3 * (1 - u) * Math.sin(s * 70) : 0;
  return { s, A, sq, shake };
}
function drawDust(fx, cx, by, w) {
  if (!fx || fx.s > LAND.dust || RM) return;
  const p = fx.s / LAND.dust, e = 1 - (1 - p) * (1 - p), amt = fx.A / 0.2;
  for (let i = 0; i < 16; i++) {
    const dir = i % 2 ? 1 : -1, k = hash(i + 3);
    const x = cx + dir * (w * 0.4 + e * (14 + 70 * amt) * (0.35 + 0.65 * k)), y = by - 2 - e * (4 + 16 * amt) * hash(i + 11);
    ctx.fillStyle = `rgba(150,128,100,${0.38 * (1 - p) * (0.4 + 0.6 * amt)})`;
    ctx.beginPath(); ctx.ellipse(x, y, 2 + 5 * k * e * (0.5 + amt), 1.5 + 3 * k * e, 0, 0, 7); ctx.fill();
  }
}

/* ---------- kiện hàng + tán dù ---------- */
function drawCanopy(L, ax, ay, w, s, fx, by) {
  const eo = t => 1 - (1 - t) * (1 - t);
  const p2 = clamp((s - 0.25) / 0.9, 0, 1), q = clamp((s - 0.7) / 2.3, 0, 1);   // 3 pha: hộp bật → dây căng → vòm nở
  const fold = fx ? clamp(fx.s / LAND.canopyFold, 0, 1) : 0, fe = fold * fold * (3 - 2 * fold);
  const Ll = w * 2 * (0.25 + 0.75 * eo(p2)) * (1 - 0.3 * fe), R = w * 1.75 * (0.16 + 0.84 * eo(q)) * (1 - 0.15 * fe);
  const ry = R * (1.05 - 0.45 * eo(q)) * (1 - 0.8 * fe);
  const sway = (RM ? 0 : 0.11 * Math.exp(-Math.max(0, s - 1.2) / 2.2) * Math.sin(2.5 * Math.max(0, s - 0.8))) * (1 - fe);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(sway);
  const cy = -Ll + fe * (by - ay - 2 + Ll), dx = fe * (R * 1.05 + w * 0.15), N = 8;
  ctx.translate(dx, 0); const ox = -dx;
  ctx.strokeStyle = 'rgba(71,85,105,.85)'; ctx.lineWidth = 0.9; ctx.beginPath();            // dây treo mảnh
  for (let i = 0; i <= N; i++) { const a = Math.PI + i / N * Math.PI; ctx.moveTo(ox, 0); ctx.lineTo(Math.cos(a) * R, cy); }
  ctx.stroke();
  const dome = () => { ctx.beginPath(); ctx.moveTo(-R, cy); ctx.ellipse(0, cy, R, ry, 0, Math.PI, 2 * Math.PI); ctx.lineTo(-R, cy); };
  ctx.save(); ctx.shadowColor = 'rgba(15,34,51,.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4; dome(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
  for (let i = 0; i < N; i++) {                                                               // múi cam–trắng
    const a0 = Math.PI + i / N * Math.PI, a1 = Math.PI + (i + 1) / N * Math.PI;
    ctx.beginPath(); ctx.moveTo(0, cy + ry * 0.1); ctx.ellipse(0, cy, R, ry, 0, a0, a1); ctx.closePath();
    ctx.fillStyle = i % 2 ? '#FFFFFF' : '#EA580C'; ctx.fill();
  }
  const sh = ctx.createRadialGradient(-R * .35, cy - ry * .7, R * .1, 0, cy, R * 1.1);         // khối sáng tối
  sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(.65, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(60,20,5,.18)');
  dome(); ctx.fillStyle = sh; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, cy, R, Math.max(1.5, ry * 0.16), 0, 0, Math.PI); ctx.fillStyle = 'rgba(124,45,18,.35)'; ctx.fill(); // lòng dù
  ctx.strokeStyle = 'rgba(154,52,18,.7)'; ctx.lineWidth = 1; dome(); ctx.stroke();
  ctx.restore();
  return fe > 0 ? null : { x: ax - R - 4, y: ay - Ll - ry - 4, w: 2 * R + 8, h: ry * 1.2 + 8, bottom: ay - Ll + ry * 0.16 };
}
function drawCrate(L, cx, by, w, fx) {
  const h = w * 0.82, x = cx - w / 2, y = by - h;
  const s = L.deployT == null ? -1 : S.t - L.deployT;
  const pw = w * 0.56, ph = h * 0.3, px = cx - pw / 2, py = y - ph - 2;
  ctx.strokeStyle = 'rgba(51,65,85,.8)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 5, y); ctx.lineTo(px + 3, py + ph); ctx.moveTo(x + w - 5, y); ctx.lineTo(px + pw - 3, py + ph); ctx.stroke();
  const canopy = s >= 0 ? drawCanopy(L, cx, py + 2, w, s, fx, by) : null;
  // hộp dù
  const pg = ctx.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, '#4A7A5E'); pg.addColorStop(1, '#2E4D3B');
  ctx.fillStyle = pg; rr(px, py, pw, ph, 4); ctx.fill(); ctx.strokeStyle = 'rgba(15,30,20,.35)'; ctx.lineWidth = 1; ctx.stroke();
  if (s >= 0) { const p1 = clamp(s / 0.35, 0, 1); ctx.save(); ctx.translate(px, py); ctx.rotate(-p1 * 1.9); ctx.fillStyle = '#5B8C6F'; rr(0, -3, pw * 0.5, 3.5, 1.5); ctx.fill(); ctx.restore(); }
  else { ctx.fillStyle = '#F59E0B'; rr(cx - 2, py + ph * .25, 4, ph * .5, 2); ctx.fill(); }
  // thân: bóng mềm, viền mảnh
  ctx.save(); ctx.shadowColor = 'rgba(15,34,51,.28)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  const bg = ctx.createLinearGradient(0, y, 0, by); bg.addColorStop(0, '#F4F7FA'); bg.addColorStop(1, '#C9D4DF');
  ctx.fillStyle = bg; rr(x, y, w, h, 5); ctx.fill(); ctx.restore();
  ctx.strokeStyle = '#6B7C8F'; ctx.lineWidth = 1.2; rr(x, y, w, h, 5); ctx.stroke();
  ctx.fillStyle = 'rgba(100,116,139,.16)'; ctx.fillRect(x + 3, y + 3, w - 6, h * 0.13); ctx.fillRect(x + 3, by - 3 - h * 0.13, w - 6, h * 0.13);
  for (const sx of [cx - w * 0.31, cx + w * 0.2]) {                                         // đai cam
    const sg = ctx.createLinearGradient(sx, 0, sx + w * .11, 0); sg.addColorStop(0, '#F59E0B'); sg.addColorStop(1, '#D97706');
    ctx.fillStyle = sg; ctx.fillRect(sx, y + 1, w * 0.11, h - 2);
    ctx.fillStyle = 'rgba(146,64,14,.45)'; ctx.fillRect(sx, y + 1, 0.8, h - 2); ctx.fillRect(sx + w * .11 - .8, y + 1, 0.8, h - 2);
  }
  const ey = y + h / 2, er = h * 0.17;                                                      // mắt cảm biến
  ctx.beginPath(); ctx.arc(cx, ey, er, 0, 7); ctx.fillStyle = '#334155'; ctx.fill();
  const eg = ctx.createRadialGradient(cx - er * .3, ey - er * .3, 1, cx, ey, er * .72);
  eg.addColorStop(0, '#E0F2FE'); eg.addColorStop(.5, '#38BDF8'); eg.addColorStop(1, '#0369A1');
  ctx.beginPath(); ctx.arc(cx, ey, er * .72, 0, 7); ctx.fillStyle = eg; ctx.fill();
  ctx.beginPath(); ctx.arc(cx - er * .25, ey - er * .28, er * .16, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
  ctx.fillStyle = '#94A3B8'; for (const [a, b] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, by - 5], [x + w - 5, by - 5]]) { ctx.beginPath(); ctx.arc(a, b, 1.5, 0, 7); ctx.fill(); }
  return { h, top: py, canopy };
}

/* ---------- 4 vật chế độ 2 ---------- */
function drawSmall(L, cx, by, s, k) {
  const R = s / 2;
  if (L.kind === 'steel' || L.kind === 'glass') {
    const cy = by - R, steel = L.kind === 'steel';
    const g = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .08, cx, cy, R);
    if (steel) { g.addColorStop(0, '#FFFFFF'); g.addColorStop(.35, '#CBD5E1'); g.addColorStop(.8, '#64748B'); g.addColorStop(1, '#334155'); }
    else { g.addColorStop(0, 'rgba(240,253,255,.95)'); g.addColorStop(.6, 'rgba(125,211,252,.5)'); g.addColorStop(1, 'rgba(8,145,178,.8)'); }
    ctx.save(); ctx.shadowColor = 'rgba(15,34,51,.25)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    if (steel) { ctx.beginPath(); ctx.arc(cx, cy, R * .92, 0.25 * Math.PI, 0.75 * Math.PI); ctx.strokeStyle = 'rgba(160,200,150,.55)'; ctx.lineWidth = R * .14; ctx.stroke(); }
    else { ctx.strokeStyle = 'rgba(22,163,74,.85)'; ctx.lineWidth = R * .16; ctx.beginPath(); ctx.moveTo(cx - R * .55, cy + R * .2); ctx.bezierCurveTo(cx - R * .1, cy - R * .5, cx + R * .2, cy + R * .5, cx + R * .55, cy - R * .05); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(cx - R * .35, cy - R * .42, R * .26, R * .14, -0.6, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.strokeStyle = steel ? 'rgba(30,41,59,.6)' : 'rgba(14,116,144,.7)'; ctx.lineWidth = 1; ctx.stroke();
    return { cy, half: R, w: s };
  }
  if (L.kind === 'ball') {                                                                   // giấy vo: mặt gấp nhiều mảng
    const cy = by - R, n = 12, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = R * (0.82 + 0.2 * hash(i * 7 + 3)); pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
    ctx.save(); ctx.shadowColor = 'rgba(15,34,51,.22)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = '#F1F5F9'; ctx.fill(); ctx.restore();
    const ic = [cx - R * .12, cy - R * .1];
    for (let i = 0; i < n; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % n]], l = 86 + 14 * hash(i + 31) - (i > 3 && i < 9 ? 6 : 0);
      ctx.beginPath(); ctx.moveTo(...ic); ctx.lineTo(...a); ctx.lineTo(...b); ctx.closePath(); ctx.fillStyle = `hsl(214 20% ${l}%)`; ctx.fill();
    }
    ctx.strokeStyle = 'rgba(100,116,139,.35)'; ctx.lineWidth = .8;
    ctx.beginPath(); for (let i = 0; i < n; i += 2) { ctx.moveTo(...ic); ctx.lineTo(...pts[i]); } ctx.stroke();
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.strokeStyle = 'rgba(71,85,105,.7)'; ctx.lineWidth = 1; ctx.stroke();
    return { cy, half: R, w: s };
  }
  const w = s * 4.4, th = s * 0.55, cy = by - th / 2;                                       // giấy phẳng: tấm mỏng chao nhẹ
  const flut = (S.env === 'vac' || L.landed || RM) ? 0 : 0.16 * Math.sin(S.t * 2.3 + k) * Math.min(1, L.v / 0.8);
  ctx.save(); ctx.translate(cx, by); ctx.rotate(flut);
  ctx.shadowColor = 'rgba(15,34,51,.2)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  const pg = ctx.createLinearGradient(-w / 2, -th, w / 2, 0); pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(1, '#E2E8F0');
  ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2 + th * .6, -th); ctx.lineTo(w / 2, -th); ctx.lineTo(w / 2 - th * .6, 0); ctx.closePath();
  ctx.fillStyle = pg; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.strokeStyle = 'rgba(100,116,139,.8)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = 'rgba(148,163,184,.55)'; ctx.beginPath(); ctx.moveTo(th * .1, -th); ctx.lineTo(-th * .5, 0); ctx.stroke();
  ctx.restore();
  return { cy, half: th / 2 + 2, w };
}
function drawObj(L, cx, by, r, k) {
  const s = objSize(L, r), fx = landFx(L);
  ctx.save();
  if (fx && (fx.sq || fx.shake)) { ctx.translate(cx + fx.shake, by); ctx.scale(1 + fx.sq * 0.6, 1 - fx.sq); ctx.translate(-cx, -by); }
  let o;
  if (L.kind === 'crate') { const c = drawCrate(L, cx, by, s, fx); o = { cy: by - c.h / 2, half: c.h / 2, w: s, top: c.top, canopy: c.canopy }; }
  else { o = drawSmall(L, cx, by, s, k); o.top = o.cy - o.half; }
  ctx.restore();
  drawDust(fx, cx, by, o.w);
  return o;
}

/* ---------- vectơ lực ---------- */
// Tuyến tính 1:1 trong [0; 1,5P]; trên 1,5P nén mềm bằng log, có dấu ngắt //.
const vlen = (F, P, L0) => { const q = F / P; return q <= 1.5 ? q * L0 : L0 * (1.5 + 1.1 * Math.log(1 + (q - 1.5) / 1.1)); };
function arrow(x, y0, y1, col, brk) {
  const dir = Math.sign(y1 - y0) || 1, hl = 12; ctx.lineCap = 'round';
  for (const pass of [0, 1]) { ctx.strokeStyle = pass ? col : 'rgba(255,255,255,.85)'; ctx.lineWidth = pass ? 4 : 8; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1 - dir * hl * 0.8); ctx.stroke(); }
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x - 8, y1 - dir * hl * 1.3); ctx.lineTo(x + 8, y1 - dir * hl * 1.3); ctx.closePath(); ctx.fill();
  if (brk == null) return;
  for (const [lw, c] of [[6, 'rgba(255,255,255,.95)'], [2.2, col]]) { ctx.lineWidth = lw; ctx.strokeStyle = c; for (const o of [-4, 4]) { ctx.beginPath(); ctx.moveTo(x - 8, brk + o + 4); ctx.lineTo(x + 8, brk + o - 4); ctx.stroke(); } }
}
function placeLabel(s, cands, col, fs, boxes, r) {
  const f = fs * .95, w = richW(ctx, s, f, 800), h = f * 1.4;
  let b = null;
  for (const [x, y] of cands) { const c = { x: clamp(x, r.x + 4, r.x + r.w - w - 4), y: y - f * 1.1, w, h }; if (!boxes.some(k => hit(k, c))) { b = c; break; } }
  if (!b) b = { x: clamp(cands[0][0], r.x + 4, r.x + r.w - w - 4), y: cands[0][1] - f * 1.1, w, h };
  boxes.push(b); rich(ctx, s, b.x, b.y + f * 1.1, col, f, 800);
}
function drawVectors(L, cx, o, r, fs, boxes, paused) {
  const P = L.m * G, L0 = vecL0(r), cy = o.cy, air = !(S.mode === 2 && S.env === 'vac');
  const yLim = r.y + headerH(fs, r) + 10, labels = [];
  const yP = cy + L0; arrow(cx, cy, yP, C.P, null);
  labels.push(['@P', [[cx + 12, yP + 2], [cx - 30, yP + 2]], C.P]);
  let top = cy, bot = yP;
  if (air && L.Fc > P * 0.004) {
    const raw = vlen(L.Fc, P, L0), lf = Math.min(raw, cy - yLim), big = L.Fc > 1.5 * P, tip = cy - lf;
    arrow(cx, cy, tip, C.F, big ? cy - Math.min(L0 * 1.275, lf * .8) : null);
    const txt = big || paused ? '@Fc = ' + fmtF(L.Fc) + ' N' : '@Fc', cb = o.canopy ? o.canopy.bottom : tip, fw = richW(ctx, txt, fs * .95, 800);
    labels.push([txt, [[cx + 12, tip + fs * .9], [cx + 12, cb + fs * 1.4], [cx - 14 - fw, cb + fs * 1.4], [cx + 12, (cb + cy) / 2], [cx - 14 - fw, tip + fs * .9]], C.F]);
    top = tip;
  }
  if (S.fhl) {
    const F = P - (air ? L.Fc : 0);
    if (Math.abs(F) > P * 0.01) {
      const l = Math.min(vlen(Math.abs(F), P, L0), F < 0 ? cy - yLim : 1e9), y1 = cy + Math.sign(F) * l;
      arrow(cx + 20, cy, y1, C.H, Math.abs(F) > 1.5 * P ? cy + Math.sign(F) * Math.min(L0 * 1.275, l * .8) : null);
      labels.push(['@Fhl', [[cx + 32, F > 0 ? y1 - 4 : y1 + fs * 1.1], [cx + 32, cy + (F > 0 ? fs * 1.2 : -fs * .4)]], C.H]);
      top = Math.min(top, y1); bot = Math.max(bot, y1);
    }
  }
  boxes.push({ x: cx - 10, y: top - 4, w: 34, h: bot - top + 8 });
  for (const [s, c, col] of labels) placeLabel(s, c, col, fs, boxes, r);
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, 7); ctx.fill();
}

/* ---------- chú thích khi dừng & nhãn tiếp đất ---------- */
function notes(L) {
  if (L.landed) return ['Chạm đất lúc t = ' + fmt(L.tLand, 2) + ' s', 'v chạm đất = ' + fmtV(L.vLand) + ' m/s'];
  const P = L.m * G, q = L.Fc / P, vac = S.mode === 2 && S.env === 'vac', vg = vghOf(L.m, cdaAt(L, S.t) || 1);
  let a;
  if (vac) a = ['Chân không: chỉ có @P', '⇒ a = g = 9,8 m/s², mọi vật rơi như nhau'];
  else if (q > 1.03) a = ['#Fc > P ⇒ @a hướng lên', '⇒ rơi chậm dần, không bay lên'];
  else if (q > 0.97) a = ['#Fc ≈ P ⇒ a ≈ 0', '⇒ rơi đều với #vgh ≈ ' + fmtV(vg) + ' m/s'];
  else a = ['#Fc < P ⇒ @a hướng xuống', '⇒ rơi nhanh dần, #Fc tăng theo v'];
  a.push('P = ' + fmtF(P) + ' N' + (vac ? '' : ' · #Fc = ' + fmtF(L.Fc) + ' N'));
  a.push('a = ' + fmt(L.a, 1) + ' m/s²' + (L.a < -0.05 ? ' (hướng lên)' : ''));
  return a;
}
function drawNotes(L, r, cx, o, fs, boxes) {
  const f = fs * .92, lh = f * 1.32, maxW = Math.min(r.w - 30, fs * 19), lines = [];
  notes(L).forEach((s, i) => wrapLines(ctx, s, f, i < 2 ? 800 : 600, maxW).forEach(t => lines.push([t, i < 2])));
  const bw = Math.max(...lines.map(([t, b]) => richW(ctx, t, f, b ? 800 : 600))), bh = lines.length * lh + 4;
  const minY = r.y + headerH(fs, r), maxY = r.y + r.h - bh - 6, cy = o.cy;
  const cands = [[cx + o.w / 2 + 70, cy - bh / 2], [cx - o.w / 2 - 24 - bw, cy - bh / 2], [r.x + 22, cy + o.half + 30], [r.x + 22, o.top - bh - 30], [r.x + 22, minY], [r.x + 22, maxY]];
  let pos = null;
  for (const [x0, y0] of cands) {
    for (let dy = 0; dy <= r.h && !pos; dy += lh) for (const sg of [1, -1]) {
      const b = { x: clamp(x0, r.x + 22, r.x + r.w - bw - 8), y: clamp(y0 + sg * dy, minY, maxY), w: bw, h: bh };
      if (b.x + bw <= r.x + r.w - 4 && !boxes.some(k => hit(k, b))) { pos = b; break; }
    }
    if (pos) break;
  }
  pos = pos || { x: r.x + 8, y: minY, w: bw, h: bh }; boxes.push(pos);
  lines.forEach(([t, b], i) => rich(ctx, t, pos.x, pos.y + f + i * lh, b ? C.ink : C.ink2, f, b ? 800 : 600));
}
function drawLandLabel(L, r, cx, o, fs, boxes) {
  const v = L.vLand, [txt, col] = v < LAND.safe ? ['Hạ cánh an toàn', C.safe] : v > LAND.hard ? ['Va chạm mạnh', C.hard] : ['Chạm đất khá mạnh', '#B45309'];
  const s = txt + ' (' + fmtV(v) + ' m/s)', f = fs * 1.02, w = richW(ctx, s, f, 800);
  const ys = [o.top - f * 1.6, o.top - f * 3.4, r.y + headerH(fs, r) + f * 1.4];
  let b = null;
  for (const y of ys) { const c = { x: clamp(cx - w / 2, r.x + 6, r.x + r.w - w - 6), y: y - f, w, h: f * 1.35 }; if (!boxes.some(k => hit(k, c))) { b = c; break; } }
  b = b || { x: clamp(cx - w / 2, r.x + 6, r.x + r.w - w - 6), y: ys[0] - f, w, h: f * 1.35 };
  boxes.push(b); rich(ctx, s, b.x, b.y + f, col, f, 800);
}
function drawHeader(L, r, fs) {
  const x = r.x + 10, y = r.y + S.topPad + 10; ctx.font = `800 ${fs * .82}px ${FF}`;
  const tw = Math.min(ctx.measureText(L.title).width, r.w - 40);
  ctx.fillStyle = L.color; rr(x, y, tw + 18, fs * 1.45, fs * .72); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, tw + 12, fs * 1.45); ctx.clip(); ctx.fillText(L.title, x + 9, y + fs * .75); ctx.restore();
  const t = L.landed ? L.tLand : S.t, hs = 'h = ' + fmt(L.h, S.mode === 1 ? 0 : 1) + ' m', vs = 'v = ' + fmtV(L.landed ? 0 : L.v) + ' m/s', ts = 't = ' + fmt(t, 1) + ' s';
  const yy = y + fs * 1.45 + fs * 1.2;
  if (r.w > 360) rich(ctx, hs + '   ' + vs + '   ' + ts, x, yy, C.ink, fs, 800);
  else { rich(ctx, hs + '   ' + ts, x, yy, C.ink, fs * .95, 800); rich(ctx, vs, x, yy + fs * 1.3, C.ink, fs * .95, 800); }
}

/* ---------- thước độ cao toàn hành trình ---------- */
function rulerStep(h0) {
  const p = 10 ** Math.floor(Math.log10(h0 / 5));
  for (const m of [1, 2, 2.5, 3, 4, 5, 10, 20]) { const st = m * p; if (Math.floor(h0 / st + 1e-9) + 1 <= 6) return st; }
  return h0 / 5;
}
function drawRuler(r, fs) {
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = 'rgba(15,34,51,.12)'; ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
  const h0 = S.lanes[0].h0, cx = r.x + r.w / 2;
  const top = r.y + S.topPad + fs * 3.6, bot = r.y + 0.86 * r.h, y = a => bot - a / h0 * (bot - top);
  ctx.fillStyle = C.ink2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${fs * .8}px ${FF}`; ctx.fillText('Độ cao', cx, r.y + S.topPad + fs * 1.2);
  ctx.font = `600 ${fs * .72}px ${FF}`; ctx.fillText('(m)', cx, r.y + S.topPad + fs * 2.2);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, bot); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 14, bot); ctx.lineTo(cx + 14, bot); ctx.stroke();     // vạch 0 m
  const st = rulerStep(h0), half = r.w / 2 - 16;
  ctx.font = `700 10px ${FF}`; const rf = Math.min(fs * .8, 10 * half / ctx.measureText(fmt(h0, 0)).width);
  ctx.font = `700 ${rf}px ${FF}`; ctx.textAlign = 'right'; ctx.fillStyle = C.ink; ctx.lineWidth = 1.2;
  const sub = st / (st % 3 === 0 || String(st).startsWith('3') ? 3 : 2);
  for (let a = 0; a <= h0 + 1e-9; a += sub) { const yy = y(a); ctx.beginPath(); ctx.moveTo(cx, yy); ctx.lineTo(cx + 5, yy); ctx.stroke(); } // vạch phụ
  ctx.lineWidth = 2;
  const marks = []; for (let a = 0; a <= h0 + 1e-9; a += st) marks.push(a);
  if (h0 - marks[marks.length - 1] > 1e-9) { if (y(marks[marks.length - 1]) - y(h0) < rf * 1.4) marks.pop(); marks.push(h0); }
  for (const a of marks) { const yy = y(a); ctx.beginPath(); ctx.moveTo(cx - 7, yy); ctx.lineTo(cx + 7, yy); ctx.stroke(); ctx.fillText(fmt(a, 0), cx - 14, yy); }
  // mốc bung dù: nhãn ở nửa phải, không đè số
  const dl = S.lanes.find(l => l.cda2 != null && (l.autoH != null || l.deployH != null));
  if (dl) {
    const ad = dl.autoH != null ? dl.autoH : dl.deployH;
    if (ad != null) {
      const yy = y(ad); ctx.setLineDash([4, 3]); ctx.strokeStyle = C.B; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + 2, yy); ctx.lineTo(r.x + r.w - 3, yy); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `800 10px ${FF}`; const lf = Math.min(fs * .72, 10 * (half + 6) / ctx.measureText('Bung').width);
      ctx.font = `800 ${lf}px ${FF}`; ctx.fillStyle = C.B; ctx.textAlign = 'left';
      ctx.fillText('Bung', cx + 8, yy - lf * 1.75); ctx.fillText('dù', cx + 8, yy - lf * .7);
    }
  }
  // chấm vị trí thực h(t) nằm trên trục, không chạm cột số
  S.lanes.forEach((L, i) => {
    const mx = cx + (S.lanes.length === 2 ? (i ? 5 : -5) : 0), yy = y(L.h);
    ctx.beginPath(); ctx.arc(mx, yy, 6, 0, 7); ctx.fillStyle = L.color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
  });
  ctx.textAlign = 'left';
}

/* ---------- toàn khung ---------- */
export function drawStage() {
  const tn = now(); fdt = Math.min(0.05, tn - (lastDraw || tn)); lastDraw = tn;
  [W, H] = fit(cv); if (W < 10 || H < 10) return;
  ctx.clearRect(0, 0, W, H);
  const lay = layout(), fs = fsBase(), paused = S.started && !S.running;
  lay.lanes.forEach((r, k) => {
    const L = S.lanes[k];
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    const cm = laneScene(L, r, k, fs), cx = r.x + r.w * (S.vec ? 0.42 : 0.5);
    const boxes = [{ x: r.x, y: r.y, w: r.w, h: headerH(fs, r) }];
    const o = drawObj(L, cx, cm.objY, r, k);
    boxes.push({ x: cx - o.w / 2 - 4, y: o.top - 4, w: o.w + 8, h: cm.objY - o.top + 8 });
    if (o.canopy) boxes.push(o.canopy);
    if (S.vec && !L.landed) drawVectors(L, cx, o, r, fs, boxes, paused);
    if (S.mode === 1 && L.landed) drawLandLabel(L, r, cx, o, fs, boxes);
    if ((paused || S.done) && S.started) drawNotes(L, r, cx, o, fs, boxes);
    drawHeader(L, r, fs);
    ctx.restore();
  });
  const R = lay.ruler; ctx.save(); ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip(); drawRuler(R, fs); ctx.restore();
}
/** Còn hoạt ảnh tiếp đất đang chạy? (để vòng lặp vẽ tiếp khi mô phỏng đã dừng) */
export const animating = () => S.lanes.some(l => l.landed && (now() - l.landWall < Math.max(LAND.dust, LAND.canopyFold) + 0.1 || l.wv > 0.05));
