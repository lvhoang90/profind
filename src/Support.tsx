import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "./i18n";
import { Icon } from "./icons";
import { evt } from "./analytics";
import { shouldNudge, parseState, tomorrow, GAP_DAYS, DAY, type SupState } from "./supportRule";

// Đóng góp tự nguyện cho ProFind. Không gắn với tính năng nào, không đăng nhập, không lưu gì ở máy chủ.
// Tài khoản nhận dùng chung với các ứng dụng khác của ISA (ISA Calculator, ISA Dictionary).
const TK = { bin: "970448", stk: "0932956067", ten: "LUONG VIET HOANG", nh: "OCB (Phương Đông)", momo: "0932956067", ma: "PROFIND ung ho" };
const SKEY = "profind.sup", EV = "profind:support", AMOUNTS = [20000, 50000, 100000];
const read = (): SupState => { const n = Date.now(); try { return parseState(localStorage.getItem(SKEY), n); } catch { return parseState(null, n); } };
const write = (s: SupState) => { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* bỏ qua */ } };
const rvOf = () => { try { return Number(localStorage.getItem("profind.rv")) || 1; } catch { return 1; } };

/** Mở hộp thoại đóng góp từ bất kỳ đâu (chân trang, trang giới thiệu, lời nhắc). */
export const openSupport = (from = "footer") => { evt("support_open"); window.dispatchEvent(new CustomEvent(EV, { detail: from })); };
const spaced = (s: string) => s.replace(/(\d{4})(\d{3})(\d{3})/, "$1 $2 $3");
const qrUrl = (kind: "bank" | "momo", amount: number) =>
  `https://img.vietqr.io/image/${kind === "momo" ? "971025" : TK.bin}-${kind === "momo" ? TK.momo : TK.stk}-qr_only.svg?${amount ? `amount=${amount}&` : ""}addInfo=${encodeURIComponent(TK.ma)}&accountName=${encodeURIComponent(TK.ten)}`;

function Dialog({ onClose }: { onClose: () => void }) {
  const { t, num } = useT();
  const [kind, setKind] = useState<"bank" | "momo">("bank"), [amount, setAmount] = useState(50000), [other, setOther] = useState(false), [custom, setCustom] = useState(""), [thanks, setThanks] = useState(false), [qrErr, setQrErr] = useState(false), [copied, setCopied] = useState("");
  const box = useRef<HTMLDivElement>(null), closeBtn = useRef<HTMLButtonElement>(null);
  const amt = other ? Math.max(0, Math.min(50000000, Math.floor(Number(custom.replace(/\D/g, "")) || 0))) : amount;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null; closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button,a[href],input")].filter((x) => !x.hasAttribute("disabled"));
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key, true); const ov = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key, true); document.body.style.overflow = ov; prev?.focus?.(); };
  }, [onClose]);
  useEffect(() => setQrErr(false), [kind, amt]);
  const copy = async (v: string, id: string) => {
    try { await navigator.clipboard.writeText(v); } catch { const a = document.createElement("textarea"); a.value = v; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); } catch { /* bỏ qua */ } a.remove(); }
    setCopied(id); setTimeout(() => setCopied(""), 1500);
  };
  const paid = () => { evt("support_paid"); write({ ...read(), paid: Date.now() }); setThanks(true); };
  const row = (id: string, label: string, val: string, mono = false) => (
    <div className="sup-row"><span>{label}</span><b className={mono ? "mono" : ""}>{val}</b>{id && <button type="button" className="sup-cp" onClick={() => copy(id === "stk" ? TK.stk : id === "momo" ? TK.momo : TK.ma, id)}>{copied === id ? t("supCopied") : t("supCopy")}</button>}</div>
  );
  return (
    <div className="sup-bg" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sup-box" role="dialog" aria-modal="true" aria-labelledby="sup-t" ref={box}>
        <div className="sup-h"><span className="sup-ht" aria-hidden="true"><Icon n="star" size={20} /></span><h2 id="sup-t">{t("supTitle")}</h2><button type="button" className="sup-x" ref={closeBtn} onClick={onClose} aria-label={t("supClose")}>✕</button></div>
        {thanks ? (
          <div className="sup-ok" role="status"><h3>{t("supThanksT")}</h3><p>{t("supThanksB")}</p><button type="button" className="sup-go" onClick={onClose}>{t("supClose")}</button></div>
        ) : (<>
          <p className="sup-lead">{t("supLead")}</p>
          <div className="sup-tabs" role="tablist">{(["bank", "momo"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "bank" ? t("supBank") : "MoMo"}</button>)}</div>
          <div className="sup-lb">{t("supAmount")}</div>
          <div className="sup-amt">{AMOUNTS.map((v) => <button key={v} type="button" aria-pressed={!other && amount === v} className={!other && amount === v ? "on" : ""} onClick={() => { setOther(false); setAmount(v); }}>{num(v)}đ</button>)}<button type="button" aria-pressed={other} className={other ? "on" : ""} onClick={() => setOther(true)}>{t("supOther")}</button></div>
          {other && <input className="sup-in" inputMode="numeric" autoComplete="off" aria-label={t("supOtherPh")} placeholder={t("supOtherPh")} value={custom} onChange={(e) => setCustom(e.target.value)} />}
          <div className="sup-pay">
            <figure className="sup-qr"><div className="k">{qrErr ? <p>{t("supQrErr")}</p> : <img alt={t("supQrAlt")} src={qrUrl(kind, amt)} width="180" height="180" onError={() => setQrErr(true)} />}</div><figcaption>{t("supQrHint")}</figcaption></figure>
            <div className="sup-info">
              {kind === "bank" ? <>{row("", t("supBank"), TK.nh)}{row("stk", t("supAcc"), spaced(TK.stk), true)}{row("", t("supName"), TK.ten)}</> : <>{row("", t("supTo"), "MoMo · Napas 247")}{row("momo", t("supMomo"), spaced(TK.momo), true)}{row("", t("supName"), TK.ten)}</>}
              {row("ma", t("supMemo"), TK.ma, true)}
            </div>
          </div>
          <button type="button" className="sup-go" onClick={paid}>{t("supPaid")}</button>
          <p className="sup-free">{t("supFree")}</p>
        </>)}
      </div>
    </div>
  );
}

/** Hộp thoại + lời nhắc nhẹ. Lời nhắc không chặn gì, không lấy tiêu điểm, chỉ hiện từ lần quay lại thứ hai (xem supportRule.ts). */
export function SupportHost({ route }: { route: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false), [nudge, setNudge] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => { const h = () => { setNudge(false); setOpen(true); }; window.addEventListener(EV, h); return () => window.removeEventListener(EV, h); }, []);
  useEffect(() => { // liên kết trực tiếp #/ung-ho
    const f = () => { if (/^#\/?ung-ho/.test(location.hash)) { history.replaceState(null, "", "#/"); openSupport("link"); } };
    f(); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => { // dấu mốc lần đầu thấy ProFind
    const s = read(); try { if (!localStorage.getItem(SKEY)) write(s); } catch { /* bỏ qua */ }
  }, []);
  const quiet = /^(quan-tri|tai-khoan|ket-noi|dinh-chinh)/.test(route);
  useEffect(() => {
    if (quiet || open || nudge) return;
    if (!shouldNudge(read(), rvOf(), Date.now())) return;
    const h = setTimeout(() => { // chờ người dùng đã dùng một lúc, và không chen vào hộp thoại khác
      if (document.visibilityState !== "visible" || document.querySelector('[aria-modal="true"]')) return;
      const s = read(); if (!shouldNudge(s, rvOf(), Date.now())) return;
      const n = Date.now(); write({ ...s, shown: s.shown + 1, last: n, next: n + GAP_DAYS * DAY }); evt("support_nudge"); setNudge(true);
    }, 45000);
    return () => clearTimeout(h);
  }, [quiet, open, nudge, route]);
  const later = () => { evt("support_nudge_later"); write({ ...read(), next: tomorrow(Date.now()) }); setNudge(false); }; // "Để sau": ngày hôm sau nhắc lại
  const never = () => { evt("support_nudge_never"); write({ ...read(), off: true }); setNudge(false); };
  return (<>
    {nudge && !open && (
      <aside className="sup-nudge" aria-label={t("supNudgeT")}>
        <button type="button" className="sup-nx" onClick={later} aria-label={t("supClose")}>✕</button>
        <b>{t("supNudgeT")}</b>
        <p>{t("supNudgeB")}</p>
        <div className="sup-nb"><button type="button" className="sup-go" onClick={() => { evt("support_nudge_open"); openSupport("nudge"); }}>{t("supNudgeGo")}</button><button type="button" className="sup-ln" onClick={later}>{t("supLater")}</button><button type="button" className="sup-ln" onClick={never}>{t("supNever")}</button></div>
      </aside>
    )}
    {open && <Dialog onClose={close} />}
  </>);
}
