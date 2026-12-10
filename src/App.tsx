import { createPortal } from "react-dom";
import { Component, Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Ctx, DICT, KEY, initialLang, useT, type Key, type Lang } from "./i18n";
import { dName, fieldName } from "./disciplines";
import { Icon, type IconName } from "./icons";
import type { Author, Data, Institution, Work } from "./types";
import { AccountProvider, useAccount, api } from "./accountStore";
// Trang tài khoản và quản trị tách thành các tệp nạp riêng: người chỉ tra cứu không tải mã của chúng.
const BusinessPage = lazy(() => import("./Business").then((m) => ({ default: m.BusinessPage })));
const SchoolPage = lazy(() => import("./School").then((m) => ({ default: m.SchoolPage })));
const CollabPage = lazy(() => import("./Collab").then((m) => ({ default: m.CollabPage })));
const ConnectPage = lazy(() => import("./Connect").then((m) => ({ default: m.ConnectPage })));
const AccountPage = lazy(() => import("./Account").then((m) => ({ default: m.AccountPage })));
const LeaderboardPage = lazy(() => import("./Leaderboard").then((m) => ({ default: m.LeaderboardPage })));
const ProScorePage = lazy(() => import("./ProScore").then((m) => ({ default: m.ProScorePage })));
const AboutPage = lazy(() => import("./About").then((m) => ({ default: m.AboutPage })));
const AdminPage = lazy(() => import("./Admin").then((m) => ({ default: m.AdminPage })));
import { HeroArt } from "./HeroArt";
import { useWorks } from "./wsearch";
import { Pager, PAGE } from "./Pager";
import { StarBtn } from "./StarBtn";
import { ProBadge, ProBadgeTag } from "./Badge";
import { rankOf, useIntlRank } from "./intlPref";
import { Related } from "./Related";
import { StiPilot, stiSearchUrl, hasDiacritics } from "./StiPilot";
import { StiTitle } from "./StiTitle";
import { useStiJournals, useStiLine } from "./stiJournals";
import { useWos, wosLabel } from "./wosIndex";
import { useScopus, scopusStatus } from "./scopusIndex";
import { AvatarFrame } from "./Frame";
import { VisitChip } from "./VisitChip";
import { SupportHost } from "./Support";
import { provName } from "./provinces";
import { fetchDetail } from "./authorDetail";
import { fetchWorks } from "./worksShard";
import { VerifiedTick, VerifiedBadge, ClaimBox, AuthorExtras, AvatarImg, useVerified, useIsMine, useOwnDisc, useNotMine, reportNotMine, useConf, useConfPoints, useRoleDecl } from "./Verified";
import { useHidden } from "./hidden";
import { NoDataHint } from "./NoData";
import { TrustBlock, WhyChips, type WhyKey } from "./Trust";
import { Footer, EcoLink } from "./Footer";
import { evt, startSession } from "./analytics";
import { getTheme, setTheme, type Theme } from "./theme";

type SortKey = "pro" | "worksCount" | "citations" | "name" | "unit" | "lastYear" | "rank";
const SORTS: SortKey[] = ["pro", "worksCount", "citations", "name", "unit", "lastYear", "rank"];
const TEXT_KEYS: SortKey[] = ["name", "unit"], RANK_ASC: SortKey[] = [], RANKED: SortKey[] = ["pro", "worksCount", "citations"]; // huy chương chỉ khi xếp giảm dần theo một chỉ số
const EDUFIND = "https://edufind.isavn.edu.vn";
const CONTACT = "vienisavietnam@gmail.com";
const TOP2_DOI = "https://doi.org/10.17632/btchxktzyw.9";

/** Giải mã đường dẫn băm an toàn: chuỗi % sai (vd. %E0%A4%A) không được làm sập trang. */
function parseRoute(): { kind: string; id: string; query: string } {
  const full = location.hash.replace(/^#\/?/, ""), qi = full.indexOf("?"), raw = qi < 0 ? full : full.slice(0, qi);
  let dec = raw;
  try { dec = decodeURIComponent(raw); } catch { /* giữ nguyên chuỗi gốc */ }
  const [kind = "", ...rest] = dec.split("/");
  return { kind, id: rest.join("/"), query: qi < 0 ? "" : full.slice(qi + 1) };
}
/** Chuẩn hóa để so khớp: bỏ dấu, thường hóa, gộp mọi loại gạch nối/dấu cách (kể cả U+2010, U+2013, NBSP) về một dấu cách. */
const norm = (s: string) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[‐-―−_.,;:()/\\-]+/g, " ").replace(/[  -​ ]/g, " ").replace(/\s+/g, " ").trim();
const idPlain = (s: string) => s.toLowerCase().replace(/[^0-9x]/g, "");
const slug = (s: string) => norm(s).replace(/ /g, "-").slice(0, 40) || "tac-gia";

class Boundary extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="banner demo" role="alert"><p>Đã xảy ra lỗi hiển thị. / Something went wrong. <button className="ghost" onClick={() => { location.hash = "#/"; location.reload(); }}>Tải lại / Reload</button></p></div>;
  }
}

export function App() { return <AccountProvider><AppInner /></AccountProvider>; }

function AppInner() {
  const { user } = useAccount();
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [sysDark, setSysDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  // Bấm logo hoặc liên kết "#/" khi đang ở trang chủ/tìm kiếm: hash không đổi nên báo cho danh sách tự về trạng thái ban đầu.
  useEffect(() => { const h = (e: MouseEvent) => { const a = (e.target as Element | null)?.closest?.("a"); if (a && a.getAttribute("href") === "#/" && /^#?\/?(\?.*)?$/.test(location.hash)) { e.preventDefault(); window.dispatchEvent(new Event("profind:home")); } }; document.addEventListener("click", h); return () => document.removeEventListener("click", h); }, []);
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: dark)"), f = () => setSysDark(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const dark = theme === "dark" || (theme === "auto" && sysDark); // chỉ hai trạng thái trên nút: sáng hoặc tối (mặc định theo hệ thống cho tới khi người dùng chọn)
  const [lang, setLang] = useState<Lang>(initialLang);
  const [rawData, setData] = useState<Data | null>(null);
  const hid = useHidden();
  // Hồ sơ ẩn theo yêu cầu: bỏ khỏi danh sách; hồ sơ ẩn điểm: xóa điểm, hạng, huy hiệu (công trình vẫn giữ).
  const data = useMemo(() => {
    if (!rawData || (!hid.profile.size && !hid.score.size)) return rawData;
    return { ...rawData, authors: rawData.authors.filter((a) => !hid.profile.has(a.id)).map((a) => (hid.score.has(a.id) ? { ...a, pro: null, proLo: null, proHi: null, proR10: null, proR90: null, proStab: null, proParts: null, proConf: null, proRank: null, proRankAll: null, proTier: null, rankable: false } : a)) };
  }, [rawData, hid]);
  const [err, setErr] = useState(false);
  const [route, setRoute] = useState(parseRoute);
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  const locale = lang === "vi" ? "vi-VN" : "en-US";
  const num = (n: number, d = 0) => n.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  const t = (k: Key, v?: Record<string, string | number>) => { let s: string = DICT[lang][k]; for (const [a, b] of Object.entries(v ?? {})) s = s.replace(`{${a}}`, String(b)); return s; };

  const load = () => {
    setErr(false);
    // Đơn vị do quản trị viên đặt tay (Redis) ghi đè đơn vị trong dữ liệu dựng sẵn; lỗi/thiếu thì bỏ qua.
    const ov = fetch("/api/account?op=inst").then((r) => (r.ok ? r.json() : { map: {} })).then((j: { map?: Record<string, { now: string[]; past?: string[] }> }) => j.map ?? {}).catch(() => ({}) as Record<string, { now: string[]; past?: string[] }>);
    // Không chờ API đơn vị đặt tay: hiện dữ liệu dựng sẵn ngay khi tải xong tệp lite, rồi áp dụng đơn vị đặt tay khi có (nếu có).
    const apply = (d: Data, map: Record<string, { now: string[]; past?: string[] }>): Data => ({ ...d, types: d.types ?? {}, disciplines: d.disciplines ?? [], meta: d.meta ?? ({} as Data["meta"]), authors: d.authors.map((a) => { const o = map[a.id]; const base = { ...a, institutions: a.institutions ?? [], disciplines: a.disciplines ?? [] }; if (!o?.now?.length) return base; const past = (o.past ?? []).filter((u) => !o.now.includes(u)); return { ...base, institutions: [...o.now, ...past], instPast: past.length ? past : undefined }; }) });
    fetch("./data/profind-lite.json").then((r) => { if (!r.ok) throw new Error("http"); return r.json(); }).then((d: Data) => {
      if (!d || !Array.isArray(d.authors) || !Array.isArray(d.institutions)) throw new Error("shape");
      setData(apply(d, {}));
      void ov.then((map) => { if (Object.keys(map).length) setData(apply(d, map)); });
    }).catch(() => setErr(true));
  };
  // Bộ dữ liệu tác giả (~5 MB) chỉ tải khi cần: trang tài khoản và quản trị không dùng nên mở nhanh hơn.
  const needData = !/^(tai-khoan|ket-noi|quan-tri|gioi-thieu|pro-score|bang-xep-hang)/.test(location.hash.replace(/^#\/?/, ""));
  useEffect(() => { if (needData && !data) load(); }, [needData, route.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { startSession(); }, []);
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem(KEY, lang); } catch { /* bỏ qua */ } }, [lang]);
  useEffect(() => { const f = () => setRoute(parseRoute()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const { kind, id } = route;
  const author = data && id ? data.authors.find((a) => a.id === id) ?? null : null;
  const view: "list" | "author" | "corr" | "nf" | "acc" | "conn" | "adm" | "about" | "pro" | "lb" | "collab" | "school" | "biz" = kind === "doanh-nghiep" ? "biz" : kind === "nha-truong" ? "school" : kind === "hop-tac" ? "collab" : kind === "ket-noi" ? "conn" : kind === "bang-xep-hang" ? "lb" : kind === "pro-score" ? "pro" : kind === "gioi-thieu" ? "about" : kind === "tai-khoan" ? "acc" : kind === "quan-tri" ? "adm" : kind === "dinh-chinh" ? "corr" : kind === "tac-gia" ? (data && !author ? "nf" : "author") : "list";

  // Tiêu đề tab, mô tả và đưa tiêu điểm về nội dung chính khi đổi trang (trình đọc màn hình biết đã chuyển trang).
  useEffect(() => {
    document.title = view === "lb" ? `${lang === "vi" ? "Bảng xếp hạng" : "Leaderboard"} | ProFind™` : view === "pro" ? "PRO-SCORE1000™ | ProFind™" : view === "biz" ? `${t("fBiz")} | ProFind™` : view === "school" ? `${t("fSchool")} | ProFind™` : view === "collab" ? `${t("fCollab")} | ProFind™` : view === "about" ? `${t("fAbout2")} | ProFind™` : view === "acc" ? `${t("accTitle")} | ProFind™` : view === "adm" ? "Quản trị | ProFind™" : view === "author" && author ? `${author.name} | ProFind™` : view === "corr" ? `${t("corrTitle")} | ProFind™` : view === "nf" ? `${t("notFound").split(".")[0]} | ProFind™` : t("docTitle");
    const k = data?.meta?.authors ? Math.floor(data.meta.authors / 1000) * 1000 : 0; // số tác giả làm tròn xuống nghìn, luôn theo dữ liệu hiện hành
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("metaDesc").replace("{k}", k.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")));
    if (first.current) { first.current = false; return; }
    scrollTo(0, 0); mainRef.current?.focus({ preventScroll: true });
  }, [view, author?.id, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const HTitle = (view === "list" ? "h1" : "p") as "h1" | "p";
  return (
    <Ctx.Provider value={{ lang, t, num }}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>{t("skip")}</a>
      <header className="top">
        <HeroArt />
        <div className="wrap hd">
          <a className="brand" href="#/" aria-label="ProFind"><img className="logo" src="./logo-disc.svg" alt="" width="40" height="40" /><b>Pro<i>Find</i><sup className="tm">™</sup></b></a>
          <div className="hd-tools">
            <button className="icon-btn" onClick={() => { const n: Theme = dark ? "light" : "dark"; setTheme(n); setThemeState(n); evt("theme"); }} aria-label={dark ? t("themeToLight") : t("themeToDark")} title={dark ? t("themeToLight") : t("themeToDark")}><Icon n={dark ? "moon" : "sun"} size={20} /></button>
          <div className="lang" role="group" aria-label={t("langLabel")}>
            {(["vi", "en"] as const).map((l) => <button key={l} lang={l} className={`lang-${l}`} aria-pressed={lang === l} aria-label={l === "vi" ? "Tiếng Việt" : "English"} onClick={() => { setLang(l); evt("lang"); }}>{l.toUpperCase()}</button>)}
          </div>
            {user?.isAdmin && <a className="admin-chip" href="#/quan-tri" aria-label="Quản trị"><Icon n="grid" size={18} /><span>Quản trị</span></a>}
            <a className={`acct-btn${user ? " in" : ""}`} href="#/tai-khoan" aria-label={user ? t("mySpace") : t("login")} title={user ? user.email : t("login")}><Icon n="user" size={18} /><span>{user ? (user.name || user.email).split(/[\s@]/)[0] : t("login")}</span></a>
          </div>
        </div>
        {view === "list" && data ? <div className="wrap" id="hero-slot" /> : <div className="wrap"><HTitle className="ht">{t("sub")}</HTitle>{view === "list" && <p className="tag">{t("tagline")}</p>}</div>}
      </header>
      <main className="wrap" id="main" tabIndex={-1} ref={mainRef}>
        {data?.meta.demo && <p className="banner demo" role="note"><Icon n="info" />{t("demo")}</p>}
        <Boundary key={`${view}/${author?.id ?? ""}`}>
          {view === "lb" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><LeaderboardPage lang={lang} num={num} /></Suspense>
            : view === "pro" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><ProScorePage /></Suspense>
            : view === "about" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><AboutPage section={new URLSearchParams(route.query).get("m") ?? ""} /></Suspense>
            : view === "biz" ? (!data ? <p className="empty" role="status">{t("loading")}</p> : <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><BusinessPage d={data} query={route.query} /></Suspense>)
            : view === "school" ? (!data ? <p className="empty" role="status">{t("loading")}</p> : <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><SchoolPage d={data} query={route.query} /></Suspense>)
            : view === "collab" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><CollabPage query={route.query} /></Suspense>
            : view === "conn" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><ConnectPage /></Suspense>
            : view === "acc" ? <Suspense fallback={<p className="empty" role="status">{t("loading")}</p>}><AccountPage tab={id} /></Suspense>
            : view === "adm" ? <Suspense fallback={<p className="empty" role="status">Đang tải…</p>}><AdminPage tab={id} /></Suspense>
            : err ? <div className="empty" role="alert"><p>{t("err")}</p><button className="ghost" onClick={load}>{t("retry")}</button></div>
            : !data ? <p className="empty" role="status">{t("loading")}</p>
            : view === "corr" ? <Correction key={author?.id ?? "none"} a={author} />
            : view === "nf" ? <div className="empty" role="alert"><p>{hid.profile.has(id) ? t("hiddenProfile") : t("notFound")}</p><p><a href="#/">{t("back")}</a></p></div>
            : view === "author" && author ? <AuthorLoader a={author} d={data} />
            : <List d={data} query={route.query} />}
        </Boundary>
      </main>
      <Footer data={data} />
      <VisitChip />
      <SupportHost route={kind} />
    </Ctx.Provider>
  );
}

const range = (page: number, total: number, num: (n: number) => string) => total === 0 ? "0" : `${num(Math.min(page * PAGE + 1, total))}–${num(Math.min((page + 1) * PAGE, total))}`;

function Th({ k, label, cls, title, sort, dir, pick }: { k: SortKey; label: string; cls?: string; title?: string; sort: SortKey; dir: 1 | -1; pick: (k: SortKey) => void }) {
  const on = sort === k;
  return <th scope="col" className={cls} title={title} aria-sort={on ? (dir === 1 ? "ascending" : "descending") : "none"}><button type="button" className={`thb${on ? " on" : ""}`} onClick={() => pick(k)}>{label}<span aria-hidden="true" className="ar">{on ? (dir === 1 ? "▲" : "▼") : "↕"}</span></button></th>;
}

const countryName = (code: string | null | undefined, lang: Lang) => { if (!code) return ""; try { return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code; } catch { return code; } };
const instLabel = (i: Institution | undefined, lang: Lang, fallback = "") => (i ? (lang === "vi" ? i.name : i.en || i.name) : fallback);

function Top2Tag({ a, cls }: { a: Author; cls: string }) {
  const { lang, t, num } = useT();
  if (!a.top2) return null;
  const y = a.top2.scope === "y2025", tag = t(y ? "top2TagY" : "top2Tag");
  const self = a.top2.selfPct == null ? "-" : `${num(Math.round(a.top2.selfPct * 1000) / 10, 1)}%`, ns = a.top2.inNs == null ? "" : t(a.top2.inNs ? "top2NsYes" : "top2NsNo");
  const rn = a.top2.rankNs == null ? "" : lang === "en" ? `, ${num(a.top2.rankNs)} (ranked with self-citations excluded)` : `, ${num(a.top2.rankNs)} (xếp khi loại tự trích dẫn)`, tip = t("top2Tip", { r: num(a.top2.rank), rn, f: fieldName(a.top2.field, lang), c: t(y ? "top2Year" : "top2Career"), s: self, n: ns });
  return <a className={cls} href={TOP2_DOI} target="_blank" rel="noopener" title={tip} aria-label={`${tag}. ${tip} ${t("newTab")}`}>★ {tag}</a>;
}

function List({ d, query }: { d: Data; query: string }) {
  const { lang, t, num } = useT();
  const { user, cfg, saveSearch } = useAccount();
  const qp = useMemo(() => new URLSearchParams(query), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState(qp.get("q") ?? ""), [disc, setDisc] = useState(qp.get("d") ?? ""), [type, setType] = useState(qp.get("ty") ?? ""), [prov, setProv] = useState(qp.get("pv") ?? ""), [sort, setSort] = useState<SortKey>(() => (SORTS.includes(qp.get("st") as SortKey) ? (qp.get("st") as SortKey) : "pro")), [dir, setDir] = useState<1 | -1>(qp.get("di") === "1" ? 1 : -1);
  const pick2 = (k: SortKey) => { setSort(k); setDir(TEXT_KEYS.includes(k) ? 1 : -1); };
  const pick = (k: SortKey) => { if (k === sort) setDir((dir * -1) as 1 | -1); else { setSort(k); setDir(TEXT_KEYS.includes(k) || RANK_ASC.includes(k) ? 1 : -1); } };
  const [scope, setScope] = useState(qp.get("sc") === "all" ? "all" : "vn"), [instSel, setInstSel] = useState(qp.get("i") ?? ""), [withPast, setWithPast] = useState(qp.get("pa") === "1"), [page, setPage] = useState(0), [ssMsg, setSsMsg] = useState(""), [browse, setBrowse] = useState(qp.get("b") === "1"), [top2only, setTop2only] = useState(qp.get("t2") === "1"), [slot, setSlot] = useState<HTMLElement | null>(null), [showF, setShowF] = useState(() => matchMedia("(min-width: 900px)").matches);
  useEffect(() => { setSlot(document.getElementById("hero-slot")); }, []);
  const [jn, setJn] = useState<Record<string, { t: string; p: string }> | null>(null);
  const dq = useDeferredValue(q);
  const [wsPage, setWsPage] = useState(0), works = useWorks(dq, wsPage);
  const [tab, setTab] = useState<"a" | "w">(qp.get("tb") === "w" ? "w" : "a"), autoW = useRef(false); // autoW: tab Công trình do tự chuyển (không có tác giả), tự quay về khi truy vấn mới có tác giả
  const instById = useMemo(() => new Map(d.institutions.map((i) => [i.id, i])), [d]);
  // Đơn vị con thuộc đơn vị cha (data/unit-parent.json): lọc theo đơn vị cha gồm cả người ở đơn vị con; cột đơn vị chỉ hiện đơn vị cụ thể nhất.
  const inUnit = (u: string, root: string) => { for (let x: string | undefined = u, n = 0; x && n < 4; x = instById.get(x)?.parent, n++) if (x === root) return true; return false; };
  // Chỉ liệt kê đơn vị đang có tác giả (trong phạm vi đã chọn), kèm số tác giả; chọn từ danh sách, không gõ tự do.
  const instOpts = useMemo(() => {
    const c = new Map<string, number>();
    for (const a of d.authors) { if (scope === "vn" && a.suspect) continue; const seen = new Set<string>(); for (const i of a.institutions) { if (a.instPast?.includes(i)) continue; for (let x: string | undefined = i, n = 0; x && n < 4; x = instById.get(x)?.parent, n++) seen.add(x); } for (const i of seen) c.set(i, (c.get(i) ?? 0) + 1); }
    return d.institutions.filter((i) => c.has(i.id)).sort((a, b) => instLabel(a, lang).localeCompare(instLabel(b, lang), lang)).map((i) => [i.id, `${instLabel(i, lang)} (${num(c.get(i.id)!)})`] as string[]);
  }, [d, scope, lang, num, instById]);
  // Chuỗi tìm theo tên tạp chí/ISSN nằm ở tệp riêng, chỉ tải khi người dùng bắt đầu gõ.
  useEffect(() => {
    if (jn || q.trim().length < 2) return;
    fetch("./data/jn.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((m: Record<string, string>) => {
      const o: Record<string, { t: string; p: string }> = {}; for (const k in m) o[k] = { t: m[k], p: m[k].replace(/-/g, "") }; setJn(o);
    }).catch(() => setJn({}));
  }, [q, jn]);
  // Từ để tìm kiếm của mỗi tác giả: từ trong tên cộng từ trong tên đơn vị (tiếng Việt, tiếng Anh, tên viết tắt), đã bỏ dấu.
  const hay = useMemo(() => new Map(d.authors.map((a) => [a.id, { n: norm(a.name).split(" "), i: [...new Set(a.institutions.flatMap((i) => { const x = instById.get(i); return x ? norm(`${x.name} ${x.en ?? ""} ${x.abbr ?? ""}`).split(" ") : []; }))] }])), [d, instById]);
  // Bộ lọc nằm trong đường dẫn (#/?q=…&d=…) để chia sẻ, mở lại và dùng nút Quay lại của trình duyệt.
  useEffect(() => {
    const u = new URLSearchParams(Object.entries({ q: q.trim(), d: disc, ty: type, pv: prov, i: instSel, pa: instSel && withPast ? "1" : "", sc: scope === "all" ? "all" : "", t2: top2only ? "1" : "", b: browse ? "1" : "", st: sort !== "pro" ? sort : "", di: dir === 1 ? "1" : "", tb: tab === "w" ? "w" : "" }).filter(([, v]) => v));
    const h = `#/${u.toString() ? "?" + u : ""}`; if (h !== (location.hash || "#/")) history.replaceState(null, "", h);
  }, [q, disc, type, prov, instSel, withPast, scope, top2only, browse, sort, dir, tab]);
  useEffect(() => { const id = window.setTimeout(() => { if (q.trim().length >= 3) evt("search", undefined, q.trim()); }, 1200); return () => window.clearTimeout(id); }, [q]);
  const hasFilter = !!(q.trim() || disc || type || prov || instSel || top2only), home = !hasFilter && !browse;
  const clearAll = () => { setQ(""); setDisc(""); setType(""); setProv(""); setInstSel(""); setWithPast(false); setTop2only(false); setBrowse(false); setPage(0); setTab("a"); };
  useEffect(() => { const h = () => { clearAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }; window.addEventListener("profind:home", h); return () => window.removeEventListener("profind:home", h); }); // eslint-disable-line react-hooks/exhaustive-deps
  const doSave = async () => {
    if (!user) { try { sessionStorage.setItem("profind.ret", location.hash || "#/"); sessionStorage.setItem("profind.reason", "ss"); } catch { /* bỏ qua */ } evt("save_gate"); location.hash = "#/tai-khoan"; return; }
    const label = [q.trim(), disc && dName(disc, lang), instSel && instLabel(instById.get(instSel), lang)].filter(Boolean).join(" · ");
    try { await saveSearch({ q: q.trim(), d: disc, ty: type, i: instSel, sc: scope === "all" ? "all" : "vn", label }); setSsMsg(t("searchSaved")); } catch (e: any) { setSsMsg(e?.message || t("saveFail")); }
    window.setTimeout(() => setSsMsg(""), 4000);
  };
  const [intlRank, setIntlRank] = useIntlRank();
  const rows = useMemo(() => {
    const toks = norm(dq).split(" ").filter(Boolean);
    const rawId = dq.replace(/https?:\/\/(www\.)?orcid\.org\//i, "").replace(/^\s*(issn|orcid)\s*:?/i, "").replace(/[\s-]/g, "").toLowerCase(), isId = /^[0-9x]{6,}$/.test(rawId), idQ = /^a\d{6,}$/.test(rawId) ? rawId : "";
    // Khớp đủ tên (mọi từ khóa nằm trong tên người) được xếp lên trước các hồ sơ chỉ khớp nhờ đơn vị hoặc tạp chí.
    const nameFull = (x: Author) => { const w = hay.get(x.id)?.n ?? norm(x.name).split(" "); return toks.every((tk, i) => w.some((y) => (i === toks.length - 1 ? y.startsWith(tk) : y === tk))); };
    return d.authors.filter((a) => {
      if (scope === "vn" && a.suspect) return false;
      if (disc && !a.disciplines.includes(disc)) return false;
      if (instSel && !(withPast ? a.institutions : a.institutions.filter((i) => !a.instPast?.includes(i))).some((i) => inUnit(i, instSel))) return false;
      if (type && !a.institutions.some((i) => instById.get(i)?.type === type)) return false;
      if (prov && !a.institutions.some((i) => !a.instPast?.includes(i) && instById.get(i)?.city === prov)) return false;
      if (top2only && !a.top2) return false;
      if (!toks.length) return true;
      if (idQ) return a.id.toLowerCase() === idQ;
      if (isId) return idPlain(a.orcid ?? "").includes(rawId) || (jn?.[a.id]?.p.includes(rawId) ?? false);
      // Tên và đơn vị: mỗi từ khóa phải trùng trọn một từ trong tên hoặc tên đơn vị (từ cuối gõ dở được khớp theo tiền tố), không khớp chuỗi con ("dat" không ra "Datta", "Sinh Cong Lam" không ra "trần văn đạt").
      // Tên: mọi từ khóa trùng trọn một từ trong tên (từ cuối gõ dở khớp theo tiền tố). Đơn vị: mọi từ khóa nằm trong tên đơn vị, hoặc tên + cụm từ đơn vị từ 2 từ trở lên
      // (ví dụ "le thanh ha kinh te"). Một từ lẻ không đủ để khớp đơn vị, tránh "tran van dat" ra người tên Tran ở "Viện … Trái đất".
      const h = hay.get(a.id) ?? { n: norm(a.name).split(" "), i: [] as string[] };
      const hit = (ws: string[], x: string, i: number) => ws.some((w) => (i === toks.length - 1 ? w.startsWith(x) : w === x));
      const rest = toks.map((x, i) => [x, i] as const).filter(([x, i]) => !hit(h.n, x, i));
      if (rest.length === 0 || (rest.every(([x, i]) => hit(h.i, x, i)) && (rest.length === toks.length || rest.length >= 2))) return true;
      // Tạp chí/ISSN: khớp cả cụm từ, không khớp từng từ rời (tránh "tran van dat" khớp "Transactions ... data").
      const j = jn?.[a.id]?.t; return !!j && j.includes(toks.join(" "));
    }).sort((a, b) => {
      if (toks.length && !isId && !idQ) { const pn = Number(!nameFull(a)) - Number(!nameFull(b)); if (pn) return pn; }
      let c = 0;
      if (sort === "name") c = a.name.localeCompare(b.name, "vi");
      else if (sort === "unit") { const u = (x: Author) => x.institutions.map((i) => instLabel(instById.get(i), lang, i)).join(", "); c = u(a).localeCompare(u(b), "vi"); }
      else if (sort === "rank") c = (rankOf(a, intlRank) ?? Infinity) === (rankOf(b, intlRank) ?? Infinity) ? 0 : (rankOf(a, intlRank) ?? Infinity) < (rankOf(b, intlRank) ?? Infinity) ? -1 : 1;
      else c = ((a[sort] ?? 0) as number) - ((b[sort] ?? 0) as number);
      return c * dir || (rankOf(a, intlRank) ?? Infinity) - (rankOf(b, intlRank) ?? Infinity) || (b.pro ?? -1) - (a.pro ?? -1) || b.worksCount - a.worksCount || a.name.localeCompare(b.name, "vi");
    });
  }, [d, dq, disc, type, prov, instSel, withPast, sort, dir, scope, instById, jn, lang, hay, top2only, intlRank]);
  useEffect(() => setWsPage(0), [dq]);
  useEffect(() => setPage(0), [dq, disc, type, prov, instSel, withPast, sort, dir, scope, top2only]);
  // "Vì sao xuất hiện": chỉ tính cho các dòng của trang đang xem, từ dữ liệu sẵn có ở client.
  const worksAuthors = useMemo(() => new Set(works.items.map((w) => w.authorId)), [works.items]);
  const why = useMemo(() => {
    const m = new Map<string, WhyKey[]>(), toks = norm(dq).split(" ").filter(Boolean);
    if (!toks.length) return m;
    const rawId = dq.replace(/https?:\/\/(www\.)?orcid\.org\//i, "").replace(/^\s*(issn|orcid)\s*:?/i, "").replace(/[\s-]/g, "").toLowerCase();
    const isId = /^[0-9x]{6,}$/.test(rawId), isPid = /^a\d{6,}$/.test(rawId), phrase = toks.join(" ");
    const last = toks.length - 1, hit = (ws: string[], x: string, i: number) => ws.some((w) => (i === last ? w.startsWith(x) : w === x));
    for (const a of rows.slice(page * PAGE, (page + 1) * PAGE)) {
      const k: WhyKey[] = [], h = hay.get(a.id);
      if (isPid) { if (a.id.toLowerCase() === rawId) k.push("whyId"); }
      else if (isId) { if (idPlain(a.orcid ?? "").includes(rawId)) k.push("whyOrcid"); if (jn?.[a.id]?.p.includes(rawId)) k.push("whyJn"); }
      else {
        const nameHit = toks.filter((x, i) => hit(h?.n ?? [], x, i)).length;
        if (nameHit) k.push("whyName");
        if (nameHit < toks.length && h && toks.some((x, i) => hit(h.i, x, i))) k.push("whyInst");
        if (phrase.length >= 3 && a.disciplines.some((s) => norm(dName(s, lang)).includes(phrase))) k.push("whyDisc");
        if (jn?.[a.id]?.t.includes(phrase)) k.push("whyJn");
        if (worksAuthors.has(a.id)) k.push("whyWork");
      }
      m.set(a.id, k);
    }
    return m;
  }, [rows, page, dq, hay, jn, lang, worksAuthors]);
  // Số liệu cho trang chủ (phạm vi Việt Nam): ngành và đơn vị nổi bật.
  const home$ = useMemo(() => {
    const vn = d.authors.filter((a) => !a.suspect), dc = new Map<string, number>(), ic = new Map<string, number>();
    for (const a of vn) { for (const x of a.disciplines) dc.set(x, (dc.get(x) ?? 0) + 1); const seen = new Set<string>(); for (const u0 of a.institutions) { if (a.instPast?.includes(u0)) continue; for (let x: string | undefined = u0, n = 0; x && n < 4; x = instById.get(x)?.parent, n++) if (!seen.has(x)) { seen.add(x); ic.set(x, (ic.get(x) ?? 0) + 1); } } } // đếm như bộ lọc: đang công tác, gồm đơn vị con
    const rk = (a: Author) => rankOf(a, intlRank);
    return { honor: vn.filter((a) => rk(a) != null && rk(a)! <= 10).sort((x, y) => (rk(x) ?? 99) - (rk(y) ?? 99)).map((a) => ({ a, r: rk(a)! })), n: vn.length, top2: vn.filter((a) => a.top2).length, fields: [...dc].sort((a, b) => b[1] - a[1]).slice(0, 10), insts: [...ic].sort((a, b) => b[1] - a[1]).slice(0, 10), nInst: ic.size };
  }, [d, instById, intlRank]);
  const [topWorks, setTopWorks] = useState<{ t: string; y: number; j: string; c: number; a: string; n: string; w: string }[]>([]);
  const [pool, setPool] = useState<typeof topWorks>([]), [myDisc, setMyDisc] = useState<string[]>([]);
  useEffect(() => { if (!home || pool.length) return; fetch("data/top-works.json").then((r) => r.json()).then((j) => setPool(j.works ?? [])).catch(() => {}); }, [home]);
  // Ngành/liên ngành người dùng đã khai ở hồ sơ khoa học (nếu có): công trình nổi bật ưu tiên đúng ngành đó
  useEffect(() => { if (!user) { setMyDisc([]); return; } let on = true; api<{ authors: { profile: { disc?: string[] } }[] }>("author-mine").then((j) => on && setMyDisc([...new Set(j.authors.flatMap((a) => a.profile.disc ?? []))])).catch(() => {}); return () => { on = false; }; }, [user]);
  // Bốc ngẫu nhiên mỗi lần mở trang: công trình trên 1000 trích dẫn, ưu tiên trùng ngành đã khai, thiếu thì bổ sung ngẫu nhiên từ kho chung
  useEffect(() => {
    if (!pool.length) return;
    const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const hit = myDisc.length ? pool.filter((w) => (w as { f?: string[] }).f?.some((k) => myDisc.includes(k))) : [];
    setTopWorks([...shuffle(hit), ...shuffle(pool.filter((w) => !hit.includes(w)))].slice(0, 6));
  }, [pool, myDisc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!q.trim()) { setTab("a"); autoW.current = false; } else if (dq === q && works.forQ === q.trim() && rows.length === 0 && works.total > 0) { autoW.current = true; setTab("w"); } else if (autoW.current && rows.length > 0) { autoW.current = false; setTab("a"); } }, [q, dq, rows.length, works.total, works.forQ]);
  const quick = (fn: () => void) => () => { fn(); setBrowse(false); };
  const hero = (
    <div className={`hero-home${home ? " big" : ""}`}>
      {home && <p className="hero-kicker"><Icon n="spark" size={16} />{t("heroKicker")}</p>}
      <h1 className="ht">{t("sub")}</h1>
      {home && <p className="tag">{t("heroLead")}</p>}
      <label className="bigsearch"><Icon n="search" size={22} /><span className="sr">{t("search")}</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPh")} autoComplete="off" enterKeyHint="search" /></label>
      {home && <p className="trys"><span>{t("tryLabel")}</span>{[["Đồng Tháp", () => setQ("Đồng Tháp")], ["Quản lý Giáo dục", () => setDisc("giao-duc")], ["Bách khoa", () => setQ("Bách khoa")], ["ISSN 1859-1531", () => setQ("1859-1531")]].map(([l, fn]) => <button key={l as string} type="button" onClick={fn as () => void}>{l as string}</button>)}</p>}
    </div>
  );
  return (
    <>
      {slot && createPortal(hero, slot)}
      {home ? (
        <section className="home" aria-label={t("title")}>
          <div className="hstats">
            <div><Icon n="scholar" size={26} /><b>{num(home$.n)}</b><span>{t("stResearchers")}</span></div>
            <div><Icon n="scroll" size={26} /><b>{num(d.meta.works)}</b><span>{t("stWorks")}</span></div>
            <div><Icon n="building" size={26} /><b>{num(home$.nInst)}</b><span>{t("stInst")}</span></div>
          </div>
          <div className="hgroup"><h2><Icon n="star" size={18} />{t("featured")}</h2>
            <p className="hchips">{home$.top2 > 0 && <button type="button" className="gold" onClick={quick(() => setTop2only(true))}>★ {t("top2Tag")}<em>{num(home$.top2)}</em></button>}<button type="button" className="all" onClick={() => setBrowse(true)}>{t("browseAll")} →</button></p></div>
          {home$.honor.length > 0 && <div className="hgroup honor"><h2><Icon n="trophy" size={18} />{t("honorH")}<small>{t("honorSub")}</small><a className="hmore" href="#/bang-xep-hang">{lang === "vi" ? "Bảng xếp hạng đơn vị, ngành" : "Leaderboard"} →</a> <a className="hmore" href="#/pro-score">{t("proMore")} →</a></h2>
            <label className="chk"><input type="checkbox" checked={intlRank} onChange={(e) => setIntlRank(e.target.checked)} /> {lang === "vi" ? "Gồm cả hồ sơ liên kết quốc tế" : "Include international-link profiles"}</label>
            <ol className="hon">{home$.honor.map(({ a, r }) => <li key={a.id}><a href={`#/tac-gia/${encodeURIComponent(a.id)}`}><ProBadge rank={r} size={40} /><span className="hn"><b>{a.name}{a.intl && <> <span className="badge">{t("intlTag")}</span></>}</b><small>{a.institutions.slice(0, 1).map((i) => instLabel(instById.get(i), lang, i)).join("")}</small></span><span className="hs">{num(a.pro ?? 0, 1)}<small>#{r}</small></span></a></li>)}</ol></div>}
          <div className="hcols">
            <div className="hgroup"><h2><Icon n="discipline" size={18} />{t("topFields")}<small>{t("byAuthors")}</small></h2>
              <ol className="rank">{home$.fields.slice(0, 8).map(([f, n]) => <li key={f}><button type="button" onClick={quick(() => setDisc(f))} style={{ "--w": `${Math.round((n / home$.fields[0][1]) * 100)}%` } as React.CSSProperties}><span>{dName(f, lang)}</span><em>{num(n)}</em></button></li>)}</ol></div>
            <div className="hgroup"><h2><Icon n="building" size={18} />{t("topInst")}<small>{t("byAuthors")}</small></h2>
              <ol className="rank">{home$.insts.slice(0, 8).map(([i, n]) => <li key={i}><button type="button" onClick={quick(() => setInstSel(i))} style={{ "--w": `${Math.round((n / home$.insts[0][1]) * 100)}%` } as React.CSSProperties}><span>{instLabel(instById.get(i), lang, i)}</span><em>{num(n)}</em></button></li>)}</ol></div>
          </div>
          {topWorks.length > 0 && <div className="hgroup"><h2><Icon n="book" size={18} />{t("topWorks")}</h2>
            <ol className="tw">{topWorks.slice(0, 6).map((w) => <li key={w.a + w.w}><a href={`#/tac-gia/${w.a}`}><b>{num(w.c)}<small>{t("cites")}</small></b><span className="tt">{w.t}</span><span className="tm">{w.n} · {w.j ? `${w.j} · ` : ""}{w.y}</span></a></li>)}</ol></div>}
        </section>
      ) : (
      <>
      <div className="fbar">
        <button type="button" className="ghost sm" aria-expanded={showF} onClick={() => setShowF(!showF)}><Icon n="filter" size={16} />{t("filters")}{(disc ? 1 : 0) + (type ? 1 : 0) + (instSel ? 1 : 0) + (top2only ? 1 : 0) + (scope === "all" ? 1 : 0) > 0 && <em className="cnt">{(disc ? 1 : 0) + (type ? 1 : 0) + (instSel ? 1 : 0) + (top2only ? 1 : 0) + (scope === "all" ? 1 : 0)}</em>}</button>
        <button type="button" className="ghost sm" onClick={clearAll}>{t("backHome")}</button>
      </div>
      {showF && <section className="filters" aria-label={t("filters")}>
        <Sel icon="discipline" label={t("discipline")} v={disc} set={setDisc} all={t("all")} opts={d.disciplines.map((s) => [s, dName(s, lang)])} />
        <Sel icon="building" label={t("instType")} v={type} set={setType} all={t("all")} opts={Object.entries(d.types).filter(([k]) => d.institutions.some((i) => i.type === k)).map(([k, v]) => [k, v[lang]])} />
        <Sel icon="building" label={t("province")} v={prov} set={setProv} all={t("all")} opts={[...new Set(d.institutions.map((i) => i.city).filter((c): c is string => !!c))].sort((x, y) => provName(x, lang).localeCompare(provName(y, lang), lang)).map((c) => [c, provName(c, lang)] as [string, string])} />
        <Sel icon="building" label={t("inst")} v={instSel} set={setInstSel} all={t("all")} opts={instOpts} />
        {instSel && <label className="chk"><input type="checkbox" checked={withPast} onChange={(e) => setWithPast(e.target.checked)} /> {t("withPast")}</label>}
        <Sel icon="shield" label={t("scope")} v={scope} set={(v) => { setScope(v); setInstSel(""); }} opts={[["vn", t("scopeVn")], ["all", t("scopeAll")]]} />
        <div className="sel sortg"><span><Icon n="sort" size={14} />{t("sort")}</span>
          <div className="sortrow">
            <select aria-label={t("sort")} value={sort} onChange={(e) => pick2(e.target.value as SortKey)}>{([["pro", "byScore"], ["worksCount", "byWorks"], ["citations", "byCit"], ["name", "byName"], ["unit", "byUnit"], ["lastYear", "byYear"]] as const).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
            <button type="button" className="dirbtn" onClick={() => setDir((dir * -1) as 1 | -1)} aria-label={dir === 1 ? t("dirAsc") : t("dirDesc")} title={dir === 1 ? t("dirAsc") : t("dirDesc")}><span aria-hidden="true">{dir === 1 ? "↑" : "↓"}</span></button>
          </div>
        </div>
        <label className="chk top2f"><input type="checkbox" checked={top2only} onChange={(e) => setTop2only(e.target.checked)} />★ {t("top2Only")}</label>
        <label className="chk"><input type="checkbox" checked={intlRank} onChange={(e) => setIntlRank(e.target.checked)} /> {lang === "vi" ? "Hạng gồm cả hồ sơ liên kết quốc tế" : "Rank includes international-link profiles"}</label>
      </section>}
      {q.trim() && <div className="rtabs" role="tablist" aria-label={t("title")}>
        <button type="button" role="tab" aria-selected={tab === "a"} onClick={() => setTab("a")}><Icon n="scholar" size={16} />{t("tabAuthors")}<em>{num(rows.length)}</em></button>
        <button type="button" role="tab" aria-selected={tab === "w"} onClick={() => { autoW.current = false; setTab("w"); }}><Icon n="scroll" size={16} />{t("tabWorks")}<em>{works.busy ? "…" : num(works.total)}</em></button>
      </div>}
      {q.trim() && tab === "w" ? (
        <section className="wsrch" aria-live="polite">
          {works.err ? <p className="empty">{t("wErr")}</p> : works.items.length === 0 ? <p className="empty">{works.busy ? t("loading") : t("wNone")}</p> : <>
            <p className="meta">{t("wHint")}</p>
            <ol>{works.items.map((w, i) => <li key={`${w.authorId}${i}${w.title}`}>
              <b className="wsc">{num(w.cit)}<small>{t("cites")}</small></b>
              <div><a className="wst" href={w.doi ? `https://doi.org/${w.doi}` : `#/tac-gia/${encodeURIComponent(w.authorId)}`} {...(w.doi ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{w.title}</a>
                <p className="meta"><a href={`#/tac-gia/${encodeURIComponent(w.authorId)}`}>{w.author}</a>{w.journal ? ` · ${w.journal}` : ""} · {w.year}</p></div>
              <StarBtn k={`w|${w.id}`} meta={{ t: w.title, s: [w.author, w.journal, w.year].filter(Boolean).join(" · "), u: w.doi ? `https://doi.org/${w.doi}` : `https://openalex.org/${String(w.id).split("-").pop()}` }} />
            </li>)}</ol>
            <Pager page={wsPage} total={works.total} set={setWsPage} top />
          </>}
        </section>
      ) : (
      <>
      <div className="statusrow">
        <p className="meta" role="status" aria-live="polite">{t("shown", { n: range(page, rows.length, num), t: num(rows.length) })}</p>
        {cfg?.enabled !== false && hasFilter && <button type="button" className="ghost sm" onClick={() => void doSave()}><Icon n="star" size={16} />{user ? t("saveSearchBtn") : t("saveGate")}</button>}<span className="meta" role="status">{ssMsg}</span>
      </div>
      {rows.length === 0 ? <div><NoDataHint q={q} /><p className="empty">{t("none")} <a href="#/dinh-chinh">{t("suggestAdd")}</a><br /><span className="meta">{t("ecoEmpty")} <EcoLink app="edufind" place="empty">{t("ecoEmptyB")}<span className="sr"> {t("newTab")}</span></EcoLink></span></p></div> : (
        <div className="table-wrap"><table className="cards tlist">
          <caption className="sr">{t("title")}: {t("shown", { n: range(page, rows.length, num), t: num(rows.length) })}</caption>
          <thead><tr>
            <th scope="col" className="num" title={t("sttTip")}>{t("stt")}</th>
            <Th k="name" label={t("author")} sort={sort} dir={dir} pick={pick} />
            <Th k="unit" label={t("unit")} sort={sort} dir={dir} pick={pick} />
            <Th k="worksCount" cls="num" label={t("works")} sort={sort} dir={dir} pick={pick} />
            <Th k="pro" cls="num" label={t("scoreHead")} sort={sort} dir={dir} pick={pick} />
            <Th k="citations" cls="num" title={t("citTip")} label={t("cit")} sort={sort} dir={dir} pick={pick} />
            <Th k="lastYear" label={t("years")} sort={sort} dir={dir} pick={pick} />
          </tr></thead>
          <tbody>{rows.slice(page * PAGE, (page + 1) * PAGE).map((a, idx) => { const pos = page * PAGE + idx + 1, medal = RANKED.includes(sort) && dir === -1; return (
            <tr key={a.id}>
              <td className="num rankc" data-l={t("stt")}><span className={`rk r${medal ? Math.min(pos, 4) : 4}`}>{num(pos)}</span></td>
              <td className="who"><StarBtn className="inrow" k={`a|${a.id}`} meta={{ t: a.name, s: a.institutions.slice(0, 2).map((i) => instLabel(instById.get(i), lang, i)).join(", "), sc: a.pro ?? undefined, rk: rankOf(a, intlRank) ?? undefined }} /><a href={`#/tac-gia/${encodeURIComponent(a.id)}`}>{a.name}</a><VerifiedTick id={a.id} size={15} /><ProBadge rank={rankOf(a, intlRank)} size={24} className="inrow" />{a.bigFlag && <span className="bigtag" title={t("bigTitle") + ": " + t("bigText", { n: num(a.bigWorks ?? 0), p: num(a.bigShare ?? 0) })}><Icon n="users" size={12} /></span>}{a.claimed && <><Icon n="check" size={14} className="ok" /><span className="sr"> {t("claimedSr")}</span></>}{a.foreign && <span className="tagf">{t("foreignTag")}</span>}{a.suspect && <span className="tagf">{t("suspectTag")}</span>}{a.abroadMain && <span className="tagf">{t("abroadTag")}</span>}<Top2Tag a={a} cls="top2" /><div className="meta">{a.disciplines.map((s) => dName(s, lang)).join(" · ")}</div><WhyChips why={why.get(a.id) ?? []} /></td>
              <td data-l={t("unit")}>{(() => { const cur = a.institutions.filter((i) => !a.instPast?.includes(i)); return cur.filter((i) => !cur.some((j) => j !== i && inUnit(j, i))); })().map((i) => instLabel(instById.get(i), lang, i)).join(", ")}{a.instPast?.length ? <small className="past" title="Đơn vị trước đây, theo cơ quan ghi trên các công trình gần đây"> · {lang === "vi" ? "trước đây" : "formerly"}: {a.instPast.map((i) => instLabel(instById.get(i), lang, i)).join(", ")}</small> : null}</td>
              <td className={`num${a.worksCount >= 1000 ? " lg" : ""}`} data-l={t("works")}>{num(a.worksCount)}</td><td className="num" data-l={t("scoreShort")}><span className="score">{a.pro == null ? "-" : num(a.pro, 1)}</span></td><td className={`num${a.citations >= 100000 ? " lg" : ""}`} data-l={t("cit")}>{num(a.citations)}</td>
              <td className="meta yrs" data-l={t("years")}>{a.firstYear ?? "-"}–{a.lastYear ?? "-"}</td>
            </tr>); })}</tbody>
        </table></div>)}
      <Pager page={page} total={rows.length} set={setPage} top />
      </>
      )}
      </>
      )}
    </>
  );
}

type WSort = "year" | "cit";
const initials = (n: string) => { const w = n.replace(/[^\p{L}\s-]/gu, " ").split(/[\s-]+/).filter(Boolean); return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

/** Hồ sơ trong profind-lite.json không có các trường chi tiết (xem scripts/build-lite.mjs): tải khối chi tiết của hồ sơ rồi ghép lại trước khi hiển thị. */
function AuthorLoader({ a, d }: { a: Author; d: Data }) {
  const { t } = useT(), [det, setDet] = useState<Partial<Author> | null>(null);
  useEffect(() => { let off = false; setDet(null); fetchDetail(a.id).then((x) => { if (!off) setDet(x); }).catch(() => { if (!off) setDet({}); }); return () => { off = true; }; }, [a.id]);
  if (det === null) return <p className="empty" role="status">{t("loading")}</p>;
  return <AuthorPage key={a.id} a={{ ...a, ...det }} d={d} />;
}
function AuthorPage({ a, d }: { a: Author; d: Data }) {
  const hid = useHidden();
  const { lang, t, num } = useT();
  const { user, cfg, favs, toggleFav, recordView } = useAccount();
  const ownDisc = useOwnDisc(a.id), mine = useIsMine(a.id), isVerified = useVerified(a.id) !== null;
  const [worksAll, setWorks] = useState<Work[] | null>(null), [localXw, setLocalXw] = useState<string[]>([]);
  const xwSet = useNotMine(a.id, localXw);
  const works = useMemo(() => (worksAll && xwSet.size ? worksAll.filter((w) => !xwSet.has(w.id)) : worksAll), [worksAll, xwSet]);
  const [werr, setWerr] = useState(false), [tick, setTick] = useState(0), [wpage, setWpage] = useState(0);
  const extraRaw = useExtraWorks(a.id), [xpage, setXpage] = useState(0);
  const roleDecl = useRoleDecl(a.id), conf = useConf(a.id), confPt = useConfPoints((ownDisc ?? a.disciplines)[0]), pts = (x: number) => num(x, Math.round(x * 100) % 100 === 0 ? 0 : Math.round(x * 100) % 10 === 0 ? 1 : 2);
  const extra = useMemo(() => (extraRaw && xwSet.size ? extraRaw.filter((w) => !xwSet.has(`${a.id}-${w.id}`)) : extraRaw), [extraRaw, xwSet, a.id]); // công trình chủ hồ sơ đã báo "không phải của tôi" ẩn ngay, như phần tính điểm
  const confN = (extra ?? []).filter((w) => conf.ids.has(`${a.id}-${w.id}`)).length; // kỷ yếu chủ hồ sơ khai: hiện điểm ngay, chưa tính vào PRO-SCORE và hạng
  const [wsort, setWsort] = useState<WSort>("year"), [onlyLead, setOnlyLead] = useState(false), [allInst, setAllInst] = useState(false);
  // Hủy yêu cầu cũ khi đổi hồ sơ: không để công trình của hồ sơ trước hiện (và xuất CSV) ở hồ sơ sau.
  useEffect(() => {
    setWorks(null); setWerr(false); setWpage(0); setWsort("year"); setOnlyLead(false); setAllInst(false);
    if (a.worksCount === 0) { setWorks([]); return; }
    const ac = new AbortController();
    fetchWorks(a.id, ac.signal).then((w) => {
      setWorks([...w].sort((x, y) => y.year - x.year));
    }).catch(() => { if (ac.signal.aborted) return; setWerr(true); setWorks([]); });
    return () => ac.abort();
  }, [a.id, a.worksCount, tick]);
  useEffect(() => setWpage(0), [wsort, onlyLead]);
  useEffect(() => { recordView({ k: `a|${a.id}`, t: a.name, s: a.institutions.map((i) => instByIdRef.get(i)?.name).filter(Boolean).slice(0, 2).join(", ") }); evt("author_view", a.id, a.name); }, [a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const instById = useMemo(() => new Map(d.institutions.map((i) => [i.id, i])), [d]);
  const instByIdRef = instById;
  const inst = a.institutions.map((i) => instById.get(i)).filter((x): x is Institution => !!x);
  const csv = () => {
    evt("csv");
    // Chống chèn công thức (CSV injection): ô văn bản bắt đầu bằng = + - @ hoặc tab/xuống dòng được thêm dấu nháy đơn.
    const cell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const body = [["year", "title", "doi", "journal", "issn", "quartile", "quartile_reference", "citations", "role"], ...shown.map((w) => [w.year, w.title, w.doi ?? "", w.journal, w.issn, w.quartile ?? "", w.jq ?? "", w.citations, w.role])].map((r) => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: `${slug(a.name)}-${a.id}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  // Chia sẻ hồ sơ: sao chép liên kết kèm lời giới thiệu ngắn, dễ dán vào Zalo, Facebook, LinkedIn. Chỉ dùng dữ liệu công khai; hồ sơ ẩn điểm thì không nêu hạng và điểm.
  const [intlRank] = useIntlRank(), myRank = rankOf(a, intlRank);
  const [shared, setShared] = useState(false);
  const shareText = () => {
    const vi = lang === "vi", ranked = a.pro != null && myRank != null, score = a.pro?.toFixed(1) ?? "";
    const link = `${location.origin}/?utm_source=share&utm_medium=profile${user?.ref ? `&ref=${user.ref}` : ""}#/tac-gia/${encodeURIComponent(a.id)}`;
    const head = ranked ? `${myRank! <= 10 ? "🏆" : "⭐"} ${a.name} ${vi ? `đang đứng hạng #${myRank} bảng xếp hạng PRO-SCORE1000™ (${score}/100)` : `ranks #${myRank} on the PRO-SCORE1000™ leaderboard (${score}/100)`}`
      : `📖 ${vi ? `Hồ sơ nhà khoa học ${a.name} trên ProFind™` : `${a.name}'s researcher profile on ProFind™`}`;
    const stats = [`${num(a.worksCount)} ${vi ? "công trình" : "works"}`, a.citations > 0 ? `${num(a.citations)} ${vi ? "trích dẫn" : "citations"}` : ""].filter(Boolean);
    const top2 = vi ? "nằm trong danh sách Top 2% nhà khoa học có ảnh hưởng nhất thế giới" : "is on the global Top 2% most-influential scientists list";
    const body = vi ? `Tác giả có ${stats.join(", ")}${a.top2 ? ` và ${top2}` : ""}.` : `The author has ${stats.join(", ")}${a.top2 ? ` and ${top2}` : ""}.`;
    const cta = vi ? "Xem hồ sơ, công trình và so sánh trên ProFind™:" : "See the profile, works and comparisons on ProFind™:";
    return `${head}\n\n${body}\n\n${cta} ${link}`;
  };
  const shareProfile = async () => {
    const text = shareText(); evt("share_profile", a.id, a.name);
    try { await navigator.clipboard.writeText(text); }
    catch { try { const ta = Object.assign(document.createElement("textarea"), { value: text }); document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); } catch { window.prompt(lang === "vi" ? "Sao chép nội dung chia sẻ:" : "Copy to share:", text); return; } }
    setShared(true); setTimeout(() => setShared(false), 2500);
  };
  const saveAuthor = async () => {
    if (!user) { try { sessionStorage.setItem("profind.ret", location.hash); sessionStorage.setItem("profind.reason", "fav"); } catch { /* bỏ qua */ } evt("save_gate"); location.hash = "#/tai-khoan"; return; }
    try { await toggleFav(`a|${a.id}`, { t: a.name, s: inst.slice(0, 2).map((i) => instLabel(i, lang)).join(", "), sc: a.pro ?? undefined, rk: myRank ?? undefined }); } catch (e: any) { alert(e?.message || t("saveFail")); }
  };
  const openWork = (w: Work) => { recordView({ k: `w|${w.id}`, t: w.title, s: [w.journal, w.year].filter(Boolean).join(" · "), u: w.doi ? `https://doi.org/${w.doi}` : `https://openalex.org/${w.id.split("-").pop()}` }); evt("work_open", w.id, w.title); };
  const pool = d.meta.rankPool ?? 0;
  const rk = (v: number | null) => (v ? <>#{num(v)}</> : <span title={t("rankNoneTip")}>–</span>);
  const roleCell = (w: Work) => (w.role === "lead" ? t("lead") : t("co"));
  // Thống kê cho hai biểu đồ, tính từ danh sách công trình đã tải.
  const stat = useMemo(() => {
    const ws = works ?? [], byYear = new Map<number, { lead: number; co: number }>();
    const cat = { q1: 0, q2: 0, q3: 0, q4: 0, dom: 0, unm: 0, not: 0 };
    for (const w of ws) {
      const y = byYear.get(w.year) ?? { lead: 0, co: 0 }; y[w.role === "lead" ? "lead" : "co"]++; byYear.set(w.year, y);
      if (w.role !== "lead") cat.not++;
      else if (w.score === null) cat.unm++;
      else if (w.scoreKind === "domestic") cat.dom++;
      else { const q = (w.quartile ?? "").toUpperCase(); if (q === "Q1") cat.q1++; else if (q === "Q2") cat.q2++; else if (q === "Q3") cat.q3++; else cat.q4++; }
    }
    const ys = [...byYear.keys()]; const y0 = ys.length ? Math.max(Math.min(...ys), new Date().getFullYear() - 10) : 0, y1 = ys.length ? Math.max(...ys) : -1;
    const bars: { y: number; lead: number; co: number }[] = []; for (let y = y0; y <= y1; y++) bars.push({ y, ...(byYear.get(y) ?? { lead: 0, co: 0 }) });
    return { bars, max: Math.max(1, ...bars.map((b) => b.lead + b.co)), cat };
  }, [works]);
  const shown = useMemo(() => {
    const l = (works ?? []).filter((w) => !onlyLead || w.role === "lead");
    return wsort === "year" ? l : [...l].sort((x, y) => (wsort === "cit" ? y.citations - x.citations : 0) || y.year - x.year);
  }, [works, wsort, onlyLead]);
  const hue = hueOf(a.id);
  const stiJ = useStiJournals(), stiLine = useStiLine(stiJ), wos = useWos(), scopus = useScopus();
  return (
    <article className="ap">
      <p><a className="backl" href="#/">{t("back")}</a></p>
      <header className="hero hero2">
        <AvatarFrame a={a}><div className="av" style={{ background: `linear-gradient(135deg,hsl(${hue} 75% 52%),hsl(${(hue + 55) % 360} 80% 42%))` }} aria-hidden="true"><AvatarImg id={a.id} fallback={initials(a.name)} /></div></AvatarFrame>
        <div className="hero-main">
          <div className="hname"><h1 className="au">{a.name}</h1><VerifiedTick id={a.id} size={28} /></div>
          <StiTitle id={a.id} hidden={hid.profile.has(a.id) || hid.score.has(a.id)} />
          <div className="hstat"><VerifiedBadge id={a.id} /><ProBadgeTag rank={myRank} />{a.intl && <span className="badge">{t("intlTag")}</span>}<Top2Tag a={a} cls="badge top2b" />{a.suspect && <span className="badge warnb">{t("suspectTag")}</span>}{a.abroadMain && <span className="badge warnb">{t("abroadTag")}</span>}{a.claimed && <span className="badge"><Icon n="check" size={16} />{t("claimedBadge")}</span>}</div>
          <ul className="chips">{(allInst ? inst : inst.slice(0, 4)).map((i) => { const past = a.instPast?.includes(i.id); return <li key={i.id} className={past ? "pastchip" : undefined} title={past ? "Đơn vị trước đây, theo cơ quan ghi trên các công trình gần đây" : undefined}><Icon n="building" size={14} />{past ? (lang === "vi" ? "Trước đây: " : "Formerly: ") : ""}{i.type === "other" ? instLabel(i, lang) : <a href={`/don-vi/${encodeURIComponent(i.id)}/`}>{instLabel(i, lang)}</a>}</li>; })}{inst.length > 4 && <li className="more"><button type="button" onClick={() => setAllInst(!allInst)} aria-expanded={allInst}>{allInst ? t("instLess") : t("instMore", { n: num(inst.length - 4) })}</button></li>}</ul>
          {a.bigFlag && <p className="bigflag" role="note"><Icon n="users" size={18} /><span><b>{t("bigTitle")}</b> {t("bigText", { n: num(a.bigWorks ?? 0), p: num(a.bigShare ?? 0) })}</span></p>}
          {(ownDisc ?? a.disciplines).length > 0 && <p className="hdisc" title={!ownDisc && a.discBasis ? t(("discBasis_" + a.discBasis) as "discUncertain") : undefined}>{(ownDisc ?? a.disciplines).map((s) => dName(s, lang) + (!ownDisc && a.discShares && a.disciplines.length > 1 && a.discShares[s] ? ` ${a.discShares[s]}%` : "")).join(" · ")}{!ownDisc && a.discBasis === "khac-biet" && <small className="meta"> · {t("discUncertain")}</small>}</p>}
          <ul className="hlinks" aria-label="Định danh học thuật">{a.scholar && <li className="idl scholar"><a href={`https://scholar.google.com/citations?user=${a.scholar}&hl=${lang === "vi" ? "vi" : "en"}`} target="_blank" rel="noopener"><i className="idk">Google Scholar</i><span className="sr"> {t("newTab")}</span></a></li>}{a.orcid && <li className="idl orcid"><a href={`https://orcid.org/${a.orcid}`} target="_blank" rel="noopener"><i className="idk">ORCID</i><span className="idv">{a.orcid}</span><span className="sr"> {t("newTab")}</span></a></li>}<li className="idl sti"><a href={stiSearchUrl(a.name)} target="_blank" rel="noopener noreferrer" title={hasDiacritics(a.name) ? t("stiLinkTip") : `${t("stiLinkTip")} ${t("stiAscii")}`}><i className="idk">STI</i><span className="idv">{t("stiLink")}</span><span className="sr"> {t("newTab")}</span></a></li></ul>
          <p className="actions-row">{cfg?.enabled !== false && <button className={`ghost light${favs.has(`a|${a.id}`) ? " on" : ""}`} aria-pressed={favs.has(`a|${a.id}`)} onClick={() => void saveAuthor()}><Icon n="star" size={16} />{!user ? t("saveGate") : favs.has(`a|${a.id}`) ? t("savedA") : t("saveA")}</button>}<button className="ghost light" onClick={() => void shareProfile()} aria-live="polite"><Icon n="external" size={16} />{shared ? (lang === "vi" ? "Đã sao chép ✓" : "Copied ✓") : (lang === "vi" ? "Chia sẻ" : "Share")}</button><button className="ghost light" onClick={csv} disabled={!works?.length}><Icon n="download" size={16} />{t("csv")}</button><a className="ghost-link light" href={`#/hop-tac?a=${encodeURIComponent(a.id)}&n=${encodeURIComponent(a.name)}`}><Icon n="link" size={16} />{t("collabAbout")}</a><a className="ghost-link light" href={mine ? "#/tai-khoan" : `#/dinh-chinh/${encodeURIComponent(a.id)}`}><Icon n="user" size={16} />{mine ? "Quản lý hồ sơ của tôi" : isVerified ? "Đính chính / gỡ hồ sơ" : t("corrLink")}</a></p>
        </div>
      </header>
      <div className="kpis">
        <div className="kpi k-rank"><span className="kic"><Icon n="trophy" size={20} /></span><b>{rk(myRank)}</b><span>{t("rank")} · PRO-SCORE1000™</span><small>{myRank ? t("rankOf", { n: num(intlRank ? d.meta.rankPoolAll ?? pool : pool) }) : t("rankNone")}{a.proR10 != null && a.proR90 != null && a.proR10 !== a.proR90 ? ` · ${num(a.proR10)}–${num(a.proR90)}` : ""}</small></div>
        <div className="kpi k-score"><span className="kic"><Icon n="check" size={20} /></span><b>{a.pro == null ? "-" : num(a.pro, 1)}<em>/100</em></b><span>PRO-SCORE1000™</span></div>
        <div className="kpi"><span className="kic"><Icon n="book" size={20} /></span><b>{num(a.worksCount)}</b><span>{t("counted")}</span>{a.oaWorks != null && a.oaWorks > a.worksCount && <small title={t("oaWorksNote", { n: num(a.oaWorks) })}>{t("oaWorksShort", { n: num(a.oaWorks) })}</small>}{confN > 0 && <small>{t("confKpi", { n: num(confN), p: pts(confN * confPt) })}</small>}</div>
        <div className="kpi"><span className="kic"><Icon n="chart" size={20} /></span><b>{num(a.citations)}</b><span title={t("citTip")}>{t("cit")}</span><small title={t("citTip")}>{a.scholarCit ? `Google Scholar ${num(a.scholarCit)} (${t("selfDecl")}) · ` : ""}{t("citNote")}{a.hIndex ? ` · ${t("hIdx")} ${a.hIndex}` : ""} · {t("rank")} {rk(a.rankCit)}</small></div>
        <div className="kpi"><span className="kic"><Icon n="link" size={20} /></span><b>{Math.round(a.matchedRate * 100)}%</b><span>{t("matched")}</span><i className="bar" role="presentation"><u style={{ width: `${Math.round(a.matchedRate * 100)}%` }} /></i></div>
      </div>
      <TrustBlock a={a} verified={isVerified} built={d.meta.built} />
      <Related disciplines={a.disciplines} works={works} edufind={EDUFIND} />
      {a.suspect && <p className="banner demo" role="note"><Icon n="info" />{t("suspectNote")}</p>}
      {a.intl && <p className="banner" role="note"><Icon n="info" />{t("intlNote", { n: num(a.vnWorks5 ?? 0), r: a.proRankAll != null ? `#${num(a.proRankAll)}` : "-" })}</p>}
      {a.abroadMain && !a.intl && <p className="banner demo" role="note"><Icon n="info" />{a.abroadBasis === "main" ? (a.mainCountryWorks == null ? t("abroadNoteMain2").replace("{c}", countryName(a.mainCountry, lang)) : t("abroadNoteMain").replace("{c}", countryName(a.mainCountry, lang)).replace("{w}", num(a.mainCountryWorks ?? 0)).replace("{v}", num(a.mainCountryVn ?? 0))) : a.abroadBasis === "recent" ? t("abroadNoteRecent").replace("{y}", (d.meta.abroad?.window ?? []).join(", ")).replace("{p}", num(a.vnRecent ?? 0, 1)).replace("{m}", String(d.meta.abroad?.recentMinShare ?? "")) : t("abroadNoteOverall").replace("{p}", num(a.vnShare ?? 0, 1)).replace("{m}", String(d.meta.abroad?.maxVnShare ?? ""))}</p>}
      {hid.score.has(a.id) ? <p className="banner" role="note"><Icon n="info" />{t("hiddenScore")}</p> : <p className="meta prodisc" role="note">{t("proDisc")} {mine ? <a href="#/tai-khoan">Quản lý quyền riêng tư của hồ sơ</a> : <a href={`#/dinh-chinh/${encodeURIComponent(a.id)}`}>{t("proHide")}</a>}</p>}
      <AuthorExtras id={a.id} />
      <StiPilot id={a.id} institutions={a.institutions} />
      {works && works.length > 0 && (
        <div className="insights">
          <section className="card" aria-label={t("chartYear")}>
            <h2>{t("chartYear")}</h2>
            <div className="ybars" role="img" aria-label={stat.bars.map((b) => `${b.y}: ${b.lead + b.co}`).join(", ")}>
              {stat.bars.map((b) => <div key={b.y} className="yb" title={`${b.y}: ${b.lead + b.co} (${t("lead")}: ${b.lead})`}><span className="yn">{b.lead + b.co || ""}</span><div className="yc" style={{ height: `${((b.lead + b.co) / stat.max) * 100}%` }}><i className="yco" style={{ flex: b.co }} /><i className="yle" style={{ flex: b.lead }} /></div><span className="yl">{String(b.y).slice(2)}</span></div>)}
            </div>
            <p className="legend"><span><i className="sw yle" />{t("lead")}</span><span><i className="sw yco" />{t("co")}</span></p>
          </section>
          {a.proParts && <section className="card" aria-label="PRO-SCORE1000™">
            <h2>PRO-SCORE1000™ <small className="meta">{t("proConf" + a.proConf as "proConf0")}</small></h2>
            <ul className="hbars">{(["impact", "output", "lead", "quality", "momentum", "steady", "recog"] as const).map((k) => <li key={k}><span>{t(("pp_" + k) as "pp_impact")}</span><i className="hb"><u className="c1" style={{ width: `${a.proParts![k]}%` }} /></i><b>{a.proParts![k]}</b></li>)}</ul>
            {a.proStab != null && a.proTier && <p className="meta"><b>{t("proStab", { n: String(a.proStab), t: t(("topN") as "topN", { n: num(Number(a.proTier.slice(1))) }) })}</b></p>}
            <p className="meta">{t("proNote")} <a href="#/pro-score">{t("proMore")}</a></p>
          </section>}
        </div>)}
      <section className="wlist" aria-label={t("paper")}>
        <div className="wbar">
          <h2>{t("paper")} <small>{num(shown.length)}</small></h2>
          <div className="wtools">
            <label className="sel inl"><span>{t("sortWorks")}</span><select value={wsort} onChange={(e) => setWsort(e.target.value as WSort)}><option value="year">{t("sNewest")}</option><option value="cit">{t("sCited")}</option></select></label>
            <label className="chk"><input type="checkbox" checked={onlyLead} onChange={(e) => setOnlyLead(e.target.checked)} />{t("onlyLead")}</label>
          </div>
        </div>
        {works === null ? <p className="empty" role="status">{t("loading")}</p>
          : werr ? <div className="empty" role="alert"><p>{t("workErr")}</p><button className="ghost" onClick={() => setTick(tick + 1)}>{t("retry")}</button></div>
          : works.length === 0 ? <p className="empty">{t("noWorks")}</p>
          : shown.length === 0 ? <p className="empty">{t("none")}</p> : (
          <ol className="wk-list">{shown.slice(wpage * PAGE, (wpage + 1) * PAGE).map((w) => (
            <li key={w.id} className="wk">
              <span className="wy">{w.year}</span>
              <div className="wm">
                <a className="wt2" onClick={() => openWork(w)} href={w.doi ? `https://doi.org/${w.doi}` : `https://openalex.org/${w.id.split("-").pop()}`} target="_blank" rel="noopener">{w.title}<span className="sr"> {t("newTab")}</span></a>
                <div className="wsrc">{w.journal && <span>{w.journal}</span>}{w.issn ? <span className="issn">ISSN {w.issn}</span> : <span className="issn noissn">{t("noIssn")}</span>}{wosLabel(wos, w.issn) && <span className="issn wos" title={t("wosTip", { i: wosLabel(wos, w.issn) })}>WoS {wosLabel(wos, w.issn)}</span>}{scopusStatus(scopus, w.issn) && <span className="issn scopus" title={t(scopusStatus(scopus, w.issn) === "A" ? "scopusTip" : "scopusOldTip")}>{t(scopusStatus(scopus, w.issn) === "A" ? "scopusLbl" : "scopusOldLbl")}</span>}{stiLine(w.issn) && <span className="issn sti-j" title={t("stiJTip")}>{stiLine(w.issn)}</span>}</div>
                <div className="wlinks">{(w.na ?? 0) >= 50 && <span className="chip big" title={t("bigWorkTip")}><Icon n="users" size={13} />{(w.na ?? 0) > 100 ? t("authorsOver100") : t("authorsN", { n: String(w.na) })}</span>}{w.doi ? <a className="chip" onClick={() => openWork(w)} href={`https://doi.org/${w.doi}`} target="_blank" rel="noopener">DOI ↗<span className="sr"> {t("newTab")}</span></a> : <span className="chip mute">{t("noDoi")}</span>}{w.scoreDiscipline && <a className="chip" target="_blank" rel="noopener" href={`${EDUFIND}/${w.scoreDiscipline}/?${w.scoreKind === "scopus" ? "tab=international&" : ""}q=${encodeURIComponent(w.issn)}`}>{t("lookup")} ↗<span className="sr"> {t("newTab")}</span></a>}</div>
              </div>
              <div className="wr">
                <StarBtn k={`w|${w.id}`} meta={{ t: w.title, s: [a.name, w.journal, w.year].filter(Boolean).join(" · "), u: w.doi ? `https://doi.org/${w.doi}` : `https://openalex.org/${w.id.split("-").pop()}` }} />
                {w.quartile ? <span className={`pill sc ${w.quartile.toLowerCase()}`} title={`SJR ${w.quartile} (SCImago, dữ liệu Scopus)`}>{w.quartile}<small>SJR</small></span> : w.jq ? <span className={`pill sc ${w.jq.toLowerCase()} ref`} title={t("jqTip", { q: w.jq })}>{w.jq}<small>SJR</small></span> : <span className="pill none">{t("noQ")}</span>}
                <span className="wc"><Icon n="chart" size={14} />{num(w.citations)}<span className="sr"> {t("cit")}</span></span>
                <span className={`role ${w.role}${roleDecl.ids.has(`${a.id}-${w.id}`) ? " decl" : ""}`} title={roleDecl.ids.has(`${a.id}-${w.id}`) ? t("roleDeclTip") : undefined}>{roleDecl.ids.has(`${a.id}-${w.id}`) && w.role !== "lead" ? t("roleDecl") : roleCell(w)}</span>
                {mine && w.role !== "lead" && (() => { const wid = `${a.id}-${w.id}`, on = roleDecl.ids.has(wid); return <button type="button" className="linkbtn" onClick={() => { if (on || confirm(t("roleAsk"))) void roleDecl.mark(wid, !on).catch((e) => alert((e as Error).message)); }}>{on ? t("roleOff") : t("roleOn")}</button>; })()}
                {mine && <button type="button" className="linkbtn" onClick={() => { if (confirm("Bài này không phải của bạn (OpenAlex gán nhầm người trùng tên)? Bài sẽ ẩn khỏi hồ sơ.")) void reportNotMine(a.id, w.id).then(() => setLocalXw((x) => [...x, w.id])).catch((e) => alert((e as Error).message)); }}>Không phải bài của tôi</button>}
              </div>
            </li>))}</ol>)}
        {works && <Pager page={wpage} total={shown.length} set={(p) => setWpage(p)} />}
      </section>
      {extra && extra.length > 0 && <section className="card extra-works" aria-labelledby="xtw"><h2 id="xtw">{t("extraH")} <small>({num(extra.length)})</small></h2><p className="meta">{t("extraNote")}</p>{confN > 0 && <p className="banner"><Icon n="check" />{t("confSum", { n: num(confN), p: pts(confN * confPt) })}</p>}
        <ol className="wk-list">{extra.slice(xpage * PAGE, (xpage + 1) * PAGE).map((w) => (
          <li key={w.id} className="wk"><span className="wy">{w.y}</span>
            <div className="wm"><a className="wt2" href={w.d ? `https://doi.org/${w.d}` : w.u ?? `https://openalex.org/${w.id}`} target="_blank" rel="noopener">{w.t}<span className="sr"> {t("newTab")}</span></a>
              <div className="wsrc">{w.j && <span>{w.j}</span>}{w.ty && <span className="issn">{EXTRA_TYPE[w.ty]?.[lang === "vi" ? 0 : 1] ?? w.ty}</span>}{conf.ids.has(`${a.id}-${w.id}`) && <span className="issn" title={t("confTip")}>{t("confBadge", { p: pts(confPt) })}</span>}</div></div>
            <div className="wr"><span className="wc"><Icon n="chart" size={14} />{num(w.c)}<span className="sr"> {t("cit")}</span></span>
              {mine && ["conference-paper", "proceedings-article", "article"].includes(w.ty) && (() => { const wid = `${a.id}-${w.id}`, on = conf.ids.has(wid); return <button type="button" className="linkbtn" onClick={() => { if (on || confirm(t("confAsk"))) void conf.mark(wid, !on).catch((e) => alert((e as Error).message)); }}>{on ? t("confOff") : t("confOn")}</button>; })()}
              {mine && <button type="button" className="linkbtn" onClick={() => { const wid = `${a.id}-${w.id}`; if (confirm("Bài này không phải của bạn (OpenAlex gán nhầm người trùng tên)? Bài sẽ ẩn khỏi hồ sơ.")) void reportNotMine(a.id, wid).then(() => setLocalXw((x) => [...x, wid])).catch((e) => alert((e as Error).message)); }}>Không phải bài của tôi</button>}</div></li>))}</ol>
        <Pager page={xpage} total={extra.length} set={setXpage} />
      </section>}
      <section className="next compact" aria-labelledby="ecoa"><h2 id="ecoa">{t("ecoHeadAuthor")}</h2>
        <div className="next-grid">
          {([["edufind", "ecoAuthorEdu", "book"], ["ami", "ecoAuthorAmi", "link"], ["may", "ecoAuthorMay", "spark"]] as const).map(([app, k, ic]) => <EcoLink key={app} app={app} place="author" className="ncard link"><span className="kic"><Icon n={ic} size={20} /></span><span>{t(k)}</span><Icon n="external" size={14} /><span className="sr"> {t("newTab")}</span></EcoLink>)}
        </div>
      </section>
    </article>
  );
}

/** "Công trình khác (không tính điểm)": chỉ có ở hồ sơ trong data/full-works-authors.json hoặc đã xác thực (scripts/fetch-extra-works.mjs). Chỉ mục nhỏ tải một lần; không có thì không gọi thêm. */
const EXTRA_TYPE: Record<string, [string, string]> = { "conference-paper": ["Kỷ yếu hội nghị", "Conference paper"], "proceedings-article": ["Kỷ yếu hội nghị", "Conference paper"], article: ["Bài báo", "Article"], preprint: ["Bản thảo", "Preprint"], registration: ["Đăng ký nghiên cứu", "Study registration"], book: ["Sách", "Book"], "book-chapter": ["Chương sách", "Book chapter"], dissertation: ["Luận văn", "Dissertation"], report: ["Báo cáo", "Report"], review: ["Tổng quan", "Review"], letter: ["Thư", "Letter"], editorial: ["Bài xã luận", "Editorial"], dataset: ["Bộ dữ liệu", "Dataset"] };
type ExtraWork = { id: string; t: string; y: number; j: string; ty: string; d: string; c: number; u?: string }; // u: đường dẫn công khai khi bài không có DOI/OpenAlex (công trình bổ sung theo danh sách tác giả)
let extraIndex: Promise<Record<string, number>> | null = null;
function useExtraWorks(id: string) {
  const [rows, setRows] = useState<ExtraWork[] | null>(null);
  useEffect(() => {
    let on = true; setRows(null);
    extraIndex ??= fetch("./data/extra-index.json").then((r) => (r.ok ? r.json() : { n: {} })).then((j) => (j?.n ?? {}) as Record<string, number>).catch(() => ({}));
    void extraIndex.then((n) => { if (!on || !n[id]) return; return fetch(`./data/extra/${encodeURIComponent(id)}.json`).then((r) => (r.ok ? r.json() : [])).then((w) => { if (on && Array.isArray(w)) setRows(w as ExtraWork[]); }); }).catch(() => { /* không có thì thôi */ });
    return () => { on = false; };
  }, [id]);
  return rows;
}

function Correction({ a }: { a: Author | null }) {
  const { t, lang } = useT();
  const [state, setState] = useState<"idle" | "sending" | "ok" | "err">("idle");
  const [code, setCode] = useState("send");
  const [kind, setKind] = useState(a ? "claim" : "add");
  const [ref, setRef] = useState(""), [orc, setOrc] = useState(""), [known, setKnown] = useState<{ id: string; name: string } | null>(null);
  // Đề nghị bổ sung nhưng người dùng dán đường dẫn/mã hồ sơ hoặc ORCID đã có: báo ngay để họ chuyển sang xác nhận.
  useEffect(() => {
    if (a || kind !== "add") { setKnown(null); return; }
    const id = /\bA\d{6,12}\b/.exec(ref)?.[0], ok = (/\d{4}-?\d{4}-?\d{4}-?\d{3}[\dXx]/.exec(ref + " " + orc)?.[0] ?? "").replace(/-/g, "").toUpperCase();
    if (!id && !ok) { setKnown(null); return; }
    let live = true;
    fetch("./data/suggest.json").then((r) => r.json()).then((d: { a: (string | number)[][] }) => {
      const r = d.a.find((x) => (id && x[0] === id) || (ok && String(x[6] ?? "").replace(/-/g, "").toUpperCase() === ok));
      if (live) setKnown(r ? { id: String(r[0]), name: String(r[1]) } : null);
    }).catch(() => live && setKnown(null));
    return () => { live = false; };
  }, [a, kind, ref, orc]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setState("sending");
    const f = new FormData(e.currentTarget);
    f.set("lang", lang); f.set("author", a?.id ?? ""); f.set("authorName", a?.name ?? String(f.get("ref") ?? ""));
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch("/api/correction", { method: "POST", body: f, signal: ac.signal });
      const j = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      // Chỉ coi là thành công khi máy chủ trả {ok:true}; mọi phản hồi 2xx khác (HTML, {ok:false}) là lỗi.
      if (r.ok && j && j.ok === true) setState("ok"); else { setCode(j?.error ?? (r.status === 429 ? "rate" : "send")); setState("err"); }
    } catch { setCode("net"); setState("err"); } finally { clearTimeout(to); }
  };
  // Thông báo theo mã lỗi máy chủ (từ điển cục bộ vi/en; không dùng chung câu "gửi email trực tiếp" cho mọi lỗi).
  const E: Record<string, [string, string]> = {
    rate: [t("eRate"), t("eRate")], "not-configured": [t("eConf"), t("eConf")], net: [t("eNet"), t("eNet")],
    orcid: ["Mã ORCID chưa đúng định dạng (0000-0000-0000-0000).", "The ORCID format is not valid (0000-0000-0000-0000)."],
    origin: ["Yêu cầu không đến từ trang ProFind. Hãy tải lại trang rồi gửi lại.", "The request did not come from the ProFind site. Reload the page and try again."],
    "too-large": ["Nội dung gửi quá lớn, hãy rút gọn.", "The submission is too large; please shorten it."],
    "bad-request": ["Dữ liệu gửi lên không đọc được, hãy tải lại trang và thử lại.", "The submitted data could not be read; reload the page and try again."],
    scholar: ["Đường dẫn Google Scholar chưa đúng (dạng https://scholar.google.com/citations?user=…).", "The Google Scholar link is not valid (format https://scholar.google.com/citations?user=…)."],
    email: ["Email chưa đúng định dạng.", "The email format is not valid."],
    kind: [t("eBad"), t("eBad")], empty: [t("eBad"), t("eBad")],
  };
  const msg = E[code]?.[0] ? (lang === "en" ? E[code][1] : E[code][0]) : t("sendErr");
  const direct = !E[code] || code === "not-configured" || code === "net" || code === "rate";
  return (
    <article className="corr">
      <p><a href={a ? `#/tac-gia/${encodeURIComponent(a.id)}` : "#/"}>{t("back")}</a></p>
      <h1>{t("corrTitle")}{a && <>: {a.name}</>}</h1>
      <p className="meta">{t("corrLead")}</p>
      <p className="meta">{t("corrPrivacy")}</p>
      <div role="status" aria-live="polite">{state === "ok" && <p className="banner"><Icon n="check" />{t("sent")}</p>}</div>
      {a && (kind === "claim" || kind === "remove" || kind === "hide") && <ClaimBox key={kind} authorId={a.id} authorName={a.name} knownOrcid={a.orcid ?? ""} mode={kind === "remove" ? "remove" : kind === "hide" ? "hide" : "claim"} />}
      {state !== "ok" && !(a && (kind === "claim" || kind === "remove" || kind === "hide")) && (
        <form onSubmit={submit} className="form">
          <fieldset><legend className="sr">{t("corrTitle")}</legend>
            {([...(a ? [] : [["add", "kAdd"]]), ["claim", "kClaim"], ["correct", "kCorrect"], ...(a ? [["hide", "kHide"]] : []), ["remove", "kRemove"]] as [string, string][]).map(([k, l]) => <label key={k} className="radio"><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />{t(l as "kClaim")}</label>)}
          </fieldset>
          {!a && <label className="sel"><span>{t("fRef")}</span><input name="ref" required maxLength={160} value={ref} onChange={(e) => setRef(e.target.value)} /></label>}
          {known && <p className="banner" role="status"><Icon n="check" />{t("knownA")} <a href={`#/tac-gia/${encodeURIComponent(known.id)}`}>{known.name}</a>. {t("knownB")}</p>}
          <label className="sel"><span>{t("fName")}</span><input name="name" required maxLength={120} autoComplete="name" /></label>
          <label className="sel"><span>{t("fEmail")}</span><input name="email" type="email" required maxLength={160} autoComplete="email" /></label>
          <label className="sel"><span>{t("fScholar")}</span><input name="scholar" type="url" maxLength={300} placeholder="https://scholar.google.com/citations?user=…" /></label>
          <label className="sel"><span>{t("fOrcid")}</span><input name="orcid" maxLength={40} defaultValue={a?.orcid ?? ""} onChange={(e) => setOrc(e.target.value)} placeholder="0000-0000-0000-0000" pattern="\d{4}-?\d{4}-?\d{4}-?\d{3}[\dXx]|" title="0000-0000-0000-0000" /></label>
          <label className="sel"><span>{t("fMsg")}</span><textarea name="msg" rows={5} maxLength={4000} required={kind === "correct"} /></label>
          <input name="_honey" className="honey" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <p><button className="primary" disabled={state === "sending"}>{state === "sending" ? t("sending") : t("send")}</button></p>
          <div role="alert">{state === "err" && <p className="banner demo">{msg}{direct && <> <a href={`mailto:${CONTACT}?subject=${encodeURIComponent("[ProFind] " + (a?.name ?? ""))}`}>{CONTACT}</a></>}</p>}</div>
        </form>)}
    </article>
  );
}

function Sel({ icon, label, v, set, opts, all }: { icon: IconName; label: string; v: string; set: (s: string) => void; opts: string[][]; all?: string }) {
  return <label className="sel"><span><Icon n={icon} size={14} />{label}</span><select value={v} onChange={(e) => set(e.target.value)}>{all !== undefined && <option value="">{all}</option>}{opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>;
}
