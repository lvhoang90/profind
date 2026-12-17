// Nạp trước bộ nhớ đệm tác giả ghim (data/raw/_pinned-*.json) theo LÔ: một lượt works?filter=author.id:A|B|... trả công trình của nhiều tác giả,
// tốn ~20 lần ít lượt gọi hơn ingest-openalex.mjs (mỗi tác giả một lượt). Định dạng tệp đệm GIỐNG HỆT ingest-openalex.mjs nên chạy ingest sau đó chỉ đọc đệm.
//   node scripts/prefetch-pinned.mjs --mailto <email> [--from 2021] [--batch 25] [--limit N] [--budget 8000]
// Chỉ nạp tác giả ghim chưa có đệm; dừng khi đã dùng quá --budget credit (đọc từ /rate-limit) hoặc gặp 429 liên tục.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { arg } from "./lib/cli.mjs";
const mailto = arg("mailto"); if (!mailto) throw new Error("Cần --mailto.");
const KEY = process.env.OPENALEX_API_KEY; if (!KEY) throw new Error("Thiếu OPENALEX_API_KEY.");
const from = +arg("from", 2021), batch = +arg("batch", 25), limit = +arg("limit", 1e9), budget = +arg("budget", 8000);
const short = (id) => (id ?? "").replace("https://openalex.org/", "");
const cleanDoi = (d) => (d ? String(d).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase() || null : null);
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
const get = async (url) => {
  const u = url + (url.includes("?") ? "&" : "?") + `mailto=${encodeURIComponent(mailto)}&api_key=${KEY}`;
  for (let t = 0; t < 6; t++) {
    let r; try { r = await fetch(u); } catch { await sleep(2000 * 2 ** Math.min(t, 4)); continue; }
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    await sleep(1500 * 2 ** Math.min(t, 5));
  }
  throw new Error("Hết lượt thử");
};
const used = async () => { const r = await fetch("https://api.openalex.org/rate-limit", { headers: { Authorization: `Bearer ${KEY}` } }); return (await r.json()).rate_limit.credits_used; };
mkdirSync("data/raw", { recursive: true });
const allInst = JSON.parse(readFileSync("data/institutions.json", "utf8")).institutions;
const byRor = new Map(allInst.filter((i) => i.ror).map((i) => [i.ror.replace("https://ror.org/", ""), i.id]));
const key = (p) => p.orcid ?? p.oaId;
const todo = JSON.parse(readFileSync("data/pinned-orcids.json", "utf8")).authors.filter((p) => !existsSync(`data/raw/_pinned-${key(p)}.json`)).slice(0, limit);
console.log(`Cần nạp ${todo.length} tác giả ghim.`);
const start = await used(); let done = 0, gone = 0;
for (let i = 0; i < todo.length; i += batch) {
  const used0 = await used(); if (used0 - start > budget) { console.log(`Dừng: đã dùng ${used0 - start} credit (>= ${budget}).`); break; }
  const chunk = todo.slice(i, i + batch), recs = [];
  const lim = 5, q = [...chunk]; await Promise.all(Array.from({ length: lim }, async () => { for (let pin; (pin = q.shift()); ) {
    try {
      const r = await get(pin.orcid ? `https://api.openalex.org/authors/orcid:${pin.orcid}` : `https://api.openalex.org/authors/${pin.oaId}`);
      if (!r) { gone++; return; }
      const id = short(r.id);
      const mapped = (r.last_known_institutions ?? []).map((x) => byRor.get((x.ror ?? "").replace("https://ror.org/", ""))).filter(Boolean);
      recs.push({ pin, id, author: { id, name: r.display_name, orcid: pin.orcid ?? (r.orcid ? r.orcid.replace("https://orcid.org/", "") : null), institutions: [...new Set([pin.institution, ...mapped].filter(Boolean))], disciplines: [], demo: false, pinned: true }, works: [] });
    } catch (e) { gone++; }
  } }));
  const byId = new Map(recs.map((x) => [x.id, x]));
  if (byId.size) {
    let cur = "*";
    while (cur) {
      const w = await get(`https://api.openalex.org/works?filter=author.id:${[...byId.keys()].join("|")},from_publication_date:${from}-01-01&per-page=100&cursor=${cur}&select=id,doi,title,publication_year,cited_by_count,primary_location,authorships`);
      if (!w) throw new Error("Không tra được works");
      for (const x of w.results) {
        const s = x.primary_location?.source, issn = s?.issn_l ?? s?.issn?.[0]; if (!issn) continue;
        const as = x.authorships ?? [], nCorr = as.filter((z) => z.is_corresponding).length;
        const seen = new Set();
        for (const pos of as) {
          const id = short(pos.author.id), rec = byId.get(id); if (!rec || seen.has(id)) continue; seen.add(id);
          const lead = pos.author_position === "first" || (pos.is_corresponding && nCorr === 1);
          rec.works.push({ id: `${id}-${short(x.id)}`, authorId: id, doi: cleanDoi(x.doi), title: x.title, year: x.publication_year, journal: s.display_name, issn, issns: s.issn ?? [issn], citations: x.cited_by_count, role: lead ? "lead" : "co", corr: nCorr, demo: false });
        }
      }
      cur = w.meta.next_cursor && w.results.length ? w.meta.next_cursor : null;
    }
  }
  for (const rec of recs) { writeFileSync(`data/raw/_pinned-${key(rec.pin)}.json`, JSON.stringify({ authors: [rec.author], works: rec.works })); done++; }
  if ((i / batch) % 20 === 0) console.log(`${i + chunk.length}/${todo.length} (ghi ${done}, không tra được ${gone})`);
}
console.log(`Xong: ghi ${done} tệp đệm, ${gone} không tra được; dùng ${(await used()) - start} credit.`);
