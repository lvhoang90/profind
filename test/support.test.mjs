import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shouldNudge, parseState, DAY, MAX_SHOWN } from "../src/supportRule.ts";

const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const now = Date.UTC(2026, 11, 10), fresh = () => parseState(null, now);

test("không nhắc người dùng lần đầu, nhắc từ lần quay lại thứ hai", () => {
  assert.equal(shouldNudge(fresh(), 1, now), false);
  assert.equal(shouldNudge(fresh(), 2, now), true);
  assert.equal(shouldNudge(fresh(), 9, now), true);
});
test("thưa: sau một lần nhắc phải chờ 30 ngày, tối đa 3 lần", () => {
  const s = { ...fresh(), shown: 1, last: now - 5 * DAY };
  assert.equal(shouldNudge(s, 5, now), false);
  assert.equal(shouldNudge({ ...s, last: now - 31 * DAY }, 5, now), true);
  assert.equal(shouldNudge({ ...s, shown: MAX_SHOWN, last: now - 400 * DAY }, 5, now), false);
});
test("Không nhắc lại, hoặc đã đóng góp trong năm: dừng", () => {
  assert.equal(shouldNudge({ ...fresh(), off: true }, 5, now), false);
  assert.equal(shouldNudge({ ...fresh(), paid: now - 10 * DAY }, 5, now), false);
  assert.equal(shouldNudge({ ...fresh(), paid: now - 400 * DAY }, 5, now), true);
});
test("trạng thái hỏng không làm sập", () => {
  for (const raw of ["", "{", "null", "[]", '"x"']) assert.equal(parseState(raw, now).shown, 0);
});
test("cam kết miễn phí: lời nhắc và hộp thoại nói rõ tự nguyện, không chặn tính năng", () => {
  const i = rd("src/i18n.ts");
  assert.match(i, /supFree: "[^"]*tự nguyện[^"]*vẫn dùng đầy đủ/);
  assert.match(i, /supFree: "[^"]*voluntary[^"]*every feature/i);
  const s = rd("src/Support.tsx");
  assert.doesNotMatch(s, /disabled=\{!user|requireLogin|paywall/i, "không gắn đóng góp với tính năng nào");
});
test("CSP cho phép ảnh mã QR và sự kiện ẩn danh được khai báo", () => {
  assert.match(rd("vercel.json"), /img-src[^"]*https:\/\/img\.vietqr\.io/);
  for (const e of ["support_open", "support_nudge", "support_nudge_open", "support_nudge_later", "support_nudge_never", "support_paid"]) assert.match(rd("api/visit.js"), new RegExp(`"${e}"`));
});
