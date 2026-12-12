// Mô hình rơi có lực cản: m dv/dt = mg − ½ρ·C_D·A(t)·v² (chiều dương hướng xuống).
// Tích phân giải tích từng đoạn (ổn định vô điều kiện), ghi mẫu đồ thị, chạm đất chính xác.
import { G, RHO, DT, TAU_OPEN, CD_CANOPY, CDA_CRATE, C, OBJ, clamp, fmt } from './config.js';
import { S } from './main.js';
import { sfxPop } from './audio.js';

const CAP = 4096;
function mkLane(o) {
  const rec = { n: 0, int: 1 / 30, last: -1 };
  for (const k of ['t', 'v', 'f', 'a']) rec[k] = new Float64Array(CAP);
  return Object.assign({ h: 0, v: 0, Fc: 0, a: G, deployT: null, deployH: null, landed: false,
    tLand: null, vLand: 0, landWall: 0, dist: 0, rec }, o);
}

/** Tạo lại các làn theo S rồi đưa về t = 0. */
export function build() {
  const L = [];
  if (S.mode === 1) {
    const base = { m: S.m, cda1: CDA_CRATE, cda2: CD_CANOPY * S.area, kind: 'crate', h: S.h1 };
    if (S.sub === 'split') {
      L.push(mkLane({ ...base, title: 'KHÔNG BUNG DÙ', color: C.A, cda2: null, legend: 'Không bung dù' }));
      L.push(mkLane({ ...base, title: 'CÓ BUNG DÙ', color: C.B, autoH: Math.min(S.autoH, S.h1 - 50), legend: 'Có bung dù' }));
    } else L.push(mkLane({ ...base, title: 'THẢ ĐƠN · KIỆN HÀNG ' + fmt(S.m, 0) + ' kg', color: C.B, legend: 'Kiện hàng' }));
  } else {
    for (const [k, col, tag] of [[S.A, C.A, 'A'], [S.B, C.B, 'B']]) {
      const o = OBJ[k];
      L.push(mkLane({ kind: k, m: o.m, cda1: o.cda, cda2: null, h: S.h2, color: col,
        title: tag + ' · ' + o.short.toUpperCase(), legend: tag + ': ' + o.short }));
    }
  }
  for (const l of L) { l.h0 = l.h; recPush(l, 0); }
  Object.assign(S, { lanes: L, t: 0, running: false, started: false, done: false, dirty: true });
}

/** C_D·A tại thời điểm t; dù mở theo u³ trong TAU_OPEN giây. */
export function cdaAt(L, t) {
  if (S.mode === 2 && S.env === 'vac') return 0;
  if (L.deployT == null || L.cda2 == null) return L.cda1;
  const u = clamp((t - L.deployT) / TAU_OPEN, 0, 1);
  return L.cda1 + (L.cda2 - L.cda1) * u * u * u;
}

/** Một bước giải tích (điểm giữa). Trả về [v, h]. */
function adv(L, t, v, h, dt) {
  const km = 0.5 * RHO * cdaAt(L, t + dt / 2);
  if (km <= 1e-12) return [v + G * dt, h - (v * dt + 0.5 * G * dt * dt)];
  const vg = Math.sqrt(L.m * G / km), tau = vg / G, u0 = v / vg, x = dt / tau, th = Math.tanh(x);
  return [vg * (u0 + th) / (1 + u0 * th),
          h - vg * tau * (x + Math.log(((1 + u0) + (1 - u0) * Math.exp(-2 * x)) / 2))];
}

export function forces(L, t) {
  if (L.landed) { L.Fc = 0; L.a = 0; return; }
  L.Fc = 0.5 * RHO * cdaAt(L, t) * L.v * L.v;
  L.a = G - L.Fc / L.m;
}

function recPush(L, t) {
  const r = L.rec;
  if (r.n >= CAP) { // đầy: giữ 1/2 mẫu, giãn chu kỳ ghi
    for (let i = 0; i < r.n / 2; i++) for (const k of ['t', 'v', 'f', 'a']) r[k][i] = r[k][2 * i];
    r.n = r.n / 2 | 0; r.int *= 2;
  }
  forces(L, t);
  r.t[r.n] = t; r.v[r.n] = L.v; r.f[r.n] = L.Fc; r.a[r.n] = L.a; r.n++; r.last = t;
}

function stepLane(L, t) {
  if (L.landed) return;
  if (L.autoH != null && L.deployT == null && L.h <= L.autoH) deploy(L, t);
  const [vn, hn] = adv(L, t, L.v, L.h, DT);
  if (hn <= 0) { // nội suy thời điểm chạm đất bằng chia đôi trên nghiệm giải tích
    let lo = 0, hi = DT;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (adv(L, t, L.v, L.h, mid)[1] > 0) lo = mid; else hi = mid; }
    L.v = adv(L, t, L.v, L.h, hi)[0];
    Object.assign(L, { h: 0, dist: L.h0, tLand: t + hi, vLand: L.v });
    recPush(L, L.tLand);
    Object.assign(L, { landed: true, v: 0, Fc: 0, a: 0, landWall: performance.now() / 1000 });
    return;
  }
  L.v = vn; L.h = hn; L.dist = L.h0 - hn;
  if (t + DT - L.rec.last >= L.rec.int - 1e-9) recPush(L, t + DT);
}

export function deploy(L, t) { L.deployT = t; L.deployH = L.h; sfxPop(); }

/** Một bước DT cho mọi làn. Trả về true khi tất cả đã chạm đất. */
export function step() {
  for (const L of S.lanes) stepLane(L, S.t);
  S.t += DT;
  if (S.lanes.every(l => l.landed)) { S.running = false; S.done = true; return true; }
  return false;
}
