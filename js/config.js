// Thông số vật lý, màu, nhãn, giá trị mặc định + hàm định dạng số kiểu Việt Nam.
// Đổi số/màu/nhãn ở đây, không cần đụng logic.

export const G = 9.8;            // m/s²
export const RHO = 1.225;        // kg/m³
export const DT = 1 / 120;       // bước tích phân cố định (s)
export const MAX_FRAME_DT = 0.05;
export const TAU_OPEN = 3.0;     // thời gian mở tán dù (s)
export const CD_CANOPY = 1.4;    // C_D tán dù tròn ⇒ C_D·A = 1,4·S
export const CDA_CRATE = 0.378;  // C_D·A kiện hàng chưa mở dù (m²)
export const SLOW = 0.25;        // tốc độ khi bật «Làm chậm» (so với thời gian thực)
export const SPEED = 1.5;        // tốc độ phát mặc định (1 = thời gian thực); t hiển thị vẫn là thời gian vật lí

// Vệt gió: độ đậm tối đa, v (m/s) đạt độ đậm tối đa, số vệt, thời gian nhạt dần (s)
export const WIND = { alpha: 0.2, vFull: 20, count: 10, fade: 0.45 };

export const FF = '"Be Vietnam Pro","Segoe UI",Roboto,"Noto Sans",Arial,sans-serif';

export const C = {
  P: '#C81E1E', F: '#0B5ED7', H: '#6D28D9',    // vectơ P, F_c, F_hl
  A: '#0F766E', B: '#C2410C',                  // làn A / làn B
  ink: '#0F2233', ink2: '#41566B',
  safe: '#15803D', hard: '#B91C1C',
  grass: '#78A86C', grassTop: '#5E8F55', sky1: '#CFE8FA', sky2: '#EAF5FD',
};

// 4 vật chuẩn SGK (chế độ 2)
export const OBJ = {
  steel: { short: 'Bi thép',      m: 0.0327, cda: 1.48e-4 },
  glass: { short: 'Bi thủy tinh', m: 0.0105, cda: 1.48e-4 },
  ball:  { short: 'Giấy vo tròn', m: 0.0050, cda: 8.80e-4 },
  flat:  { short: 'Giấy phẳng',   m: 0.0050, cda: 0.0717 },
};

// Giá trị mặc định khi mở trang
export const DEFAULTS = {
  mode: 1, sub: 'split', env: 'air',
  h1: 1000, h1Min: 500, h1Max: 2000, h1Step: 50,
  h2: 20, h2Min: 5, h2Max: 100, h2Step: 1, h2Balls: 50,   // h2Balls: cặp chỉ có bi
  autoH: 600, m: 50, area: 18.0,
  A: 'ball', B: 'flat',
  vec: true, graph: true, slow: false, fhl: false, sfx: false, tab: 'v',
};

// Ngưỡng nhãn tiếp đất (m/s) và hoạt ảnh nhún
export const LAND = { safe: 8, hard: 20, squash: 0.25, dust: 0.7, canopyFold: 1.4 };

// ---------- tiện ích ----------
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const vghOf = (m, cda) => Math.sqrt(2 * m * G / (RHO * cda));

/** Số kiểu VN: dấu phẩy thập phân, nhóm nghìn bằng khoảng trắng không ngắt. */
export function fmt(x, d) {
  const neg = x < 0 && Math.abs(x) >= 0.5 * 10 ** -d;
  let [i, f] = Math.abs(x).toFixed(d).split('.');
  i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (neg ? '−' : '') + i + (f ? ',' + f : '');
}
export const fmtV = v => fmt(v, Math.abs(v) < 2 ? 2 : 1);
export const fmtF = F => fmt(F, F >= 100 ? 0 : F >= 10 ? 1 : F >= 1 ? 2 : 3);
