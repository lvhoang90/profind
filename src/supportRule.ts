// Khi nào nhắc nhẹ về đóng góp tự nguyện (src/Support.tsx). Thuần logic để có test; không đụng DOM.
// Nguyên tắc: không nhắc lần đầu; từ lần quay lại thứ hai mới nhắc, thưa, tối đa 3 lần, bấm "Không nhắc lại" là dừng hẳn.
export type SupState = { first: number; shown: number; last: number; off?: boolean; paid?: number };
export const DAY = 864e5;
export const MAX_SHOWN = 3, GAP_DAYS = 30, PAID_QUIET_DAYS = 365;

/** `rv` là số phiên truy cập của trình duyệt này (analytics.ts: profind.rv). */
export function shouldNudge(s: SupState, rv: number, now: number): boolean {
  if (s.off || rv < 2 || s.shown >= MAX_SHOWN) return false;
  if (s.paid && now - s.paid < PAID_QUIET_DAYS * DAY) return false;
  return s.shown === 0 || now - s.last >= GAP_DAYS * DAY;
}
export const parseState = (raw: string | null, now: number): SupState => {
  try { const o = JSON.parse(raw ?? "null"); if (o && typeof o === "object") return { first: Number(o.first) || now, shown: Math.max(0, Number(o.shown) || 0), last: Number(o.last) || 0, off: !!o.off, paid: Number(o.paid) || 0 }; } catch { /* bỏ qua */ }
  return { first: now, shown: 0, last: 0 };
};
