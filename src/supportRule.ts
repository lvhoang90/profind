// Khi nào nhắc nhẹ về đóng góp tự nguyện (src/Support.tsx). Thuần logic để có test; không đụng DOM.
// Nguyên tắc: không nhắc lần đầu; từ lần quay lại thứ hai mới nhắc; "Để sau" thì sang ngày hôm sau nhắc lại, các trường hợp khác thưa 30 ngày;
// tối đa 5 lần hiện; bấm "Không nhắc lại" là dừng hẳn.
export type SupState = { first: number; shown: number; last: number; next?: number; off?: boolean; paid?: number };
export const DAY = 864e5;
export const MAX_SHOWN = 5, GAP_DAYS = 30, PAID_QUIET_DAYS = 365;
/** 0 giờ sáng ngày hôm sau theo giờ máy người dùng. */
export const tomorrow = (now: number) => { const d = new Date(now); d.setHours(24, 0, 0, 0); return d.getTime(); };

/** `rv` là số phiên truy cập của trình duyệt này (analytics.ts: profind.rv). */
export function shouldNudge(s: SupState, rv: number, now: number): boolean {
  if (s.off || rv < 2 || s.shown >= MAX_SHOWN) return false;
  if (s.paid && now - s.paid < PAID_QUIET_DAYS * DAY) return false;
  if (s.shown === 0) return true;
  return now >= (s.next ?? s.last + GAP_DAYS * DAY);
}
export const parseState = (raw: string | null, now: number): SupState => {
  try { const o = JSON.parse(raw ?? "null"); if (o && typeof o === "object") return { first: Number(o.first) || now, shown: Math.max(0, Number(o.shown) || 0), last: Number(o.last) || 0, next: Number(o.next) || undefined, off: !!o.off, paid: Number(o.paid) || 0 }; } catch { /* bỏ qua */ }
  return { first: now, shown: 0, last: 0 };
};
