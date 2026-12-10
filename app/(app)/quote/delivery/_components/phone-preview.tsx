"use client";

// [임시 · 나중에 지움] 관리자 모드 '📱 기사님 화면 보기' · '🎲 샘플'.
// 카톡을 켜지 않고 기사님 하루 링크를 휴대폰 크기 **따로 창**(팝업)에 띄워 본다. 메인 화면에서 다른 탭 · 다른 화면으로 가도 창은 그대로.
// 진짜 링크라 버튼을 누르면 실제로 처리된다. 창 주소: /quote/delivery/phone?date=…&token=… (app/(driver)/quote/delivery/phone, 로그인 필요)
// [🎲 샘플]: 숨은 '샘플' 기사에게 매번 랜덤 운행(1~2운행 · 2~4곳)을 새로 만들어 카톡 보내기(모의)까지 한 뒤 그 창에 띄운다 (preview-sample.ts).
// 지울 때: 이 파일, app/(driver)/quote/delivery/phone/, _lib/preview-sample.ts 와 PREVIEW_DRIVER_ID·preview-sample-driver 를 쓰는 곳,
// link-actions.ts previewSampleRun·previewDayLinks·previewReset·loadOffice 의 sample, admin-app.tsx 의 PhonePreviewButton · [샘플 날짜],
// day-link-db.ts listDayLinks, driver-link-db.ts resetDriverDay · officeState 의 sample.
//
// 크기: 휴대폰 브라우저의 CSS 화면 크기(폭 × 높이). 기사님은 카톡에서 링크를 열므로
// 카톡 안 브라우저의 위(주소·닫기)·아래(뒤로·공유) 막대만큼 높이가 줄어든다 (대략 위 56 + 아래 48).

import { useEffect, useState } from "react";
import { previewDayLinks, previewReset, previewSampleRun } from "../link-actions";
import { btn } from "./ui";

const PHONES = [
  { id: "s", label: "갤럭시 S", w: 360, h: 780 },
  { id: "a", label: "갤럭시 A", w: 412, h: 915 },
  { id: "i", label: "아이폰", w: 390, h: 844 },
] as const;
/** 카톡 안 브라우저 위·아래 막대 (대략) */
const KAKAO_BARS = 56 + 48;
const WINDOW_NAME = "delivery-phone";

const tempBtn = "cursor-pointer rounded-md border border-dashed border-line px-3 py-1 text-[13px] font-semibold text-muted hover:text-ink disabled:cursor-wait disabled:opacity-60";

/** 휴대폰 창 열기 (이미 열려 있으면 그 창을 새 주소로) */
function openPhoneWindow(date: string, token?: string) {
  const q = new URLSearchParams({ date, ...(token ? { token } : {}) });
  const w = window.open(`/quote/delivery/phone?${q}`, WINDOW_NAME, "popup,width=440,height=980");
  w?.focus();
}

/** 관리자 모드 위쪽 버튼 두 개: [📱 기사님 화면 보기] (그 날짜) · [🎲 샘플] (새 샘플을 만들고 그 창에) */
const menuBtn = "block w-full cursor-pointer rounded-md px-3 py-2 text-left text-[13.5px] font-semibold text-ink hover:bg-canvas disabled:cursor-wait disabled:opacity-60";

export function PhonePreviewButton({ date, menu = false }: { date: string; dateLabel?: string; /** 펼침 메뉴 안의 줄로 */ menu?: boolean }) {
  const btn = menu ? menuBtn : tempBtn;
  const [making, setMaking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function sample() {
    setMaking(true);
    setErr(null);
    const r = await previewSampleRun().catch(() => ({ ok: false as const, error: "샘플을 만들지 못했습니다" }));
    setMaking(false);
    if (!r.ok) return setErr(r.error);
    openPhoneWindow(r.date, r.token);
  }
  return (
    <>
      <button type="button" onClick={() => openPhoneWindow(date)} className={btn} title="임시 버튼: 카톡을 켜지 않고 기사님 화면을 휴대폰 크기 창으로 봅니다 (다른 화면으로 가도 창은 그대로)">
        📱 기사님 화면 보기
      </button>
      <button type="button" onClick={() => void sample()} disabled={making} className={btn} title="임시 버튼: 가짜 운행을 매번 랜덤으로 새로 만들어 카톡 보내기(모의)까지 하고 휴대폰 창으로 봅니다">
        {making ? "만드는 중…" : "🎲 샘플"}
      </button>
      {err && <span className={`text-[12.5px] font-semibold text-[#b42318] ${menu ? "block px-3 py-1" : ""}`}>{err}</span>}
    </>
  );
}

/** 휴대폰 창 안 (app/(driver)/quote/delivery/phone/page.tsx) */
export function PhoneWindow({ date: firstDate, token: firstToken }: { date: string; token?: string }) {
  const [date, setDate] = useState(firstDate);
  const [want, setWant] = useState(firstToken);
  const [links, setLinks] = useState<{ truckId: string; driverName: string; token: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [phone, setPhone] = useState<(typeof PHONES)[number]["id"]>("s");
  const [kakao, setKakao] = useState(true);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    previewDayLinks(date)
      .then((r) => {
        if (!alive) return;
        if (!r.ok) return setError(r.error);
        setLinks(r.links);
        const first = r.links.find((l) => l.token === want) ?? r.links[0];
        setToken(first?.token ?? "");
      })
      .catch(() => alive && setError("링크를 읽지 못했습니다"));
    return () => {
      alive = false;
    };
  }, [date, want]);

  // 창 크기에 맞춰 휴대폰 틀을 줄인다 (안의 글자 크기 비율은 그대로)
  const [win, setWin] = useState({ w: 440, h: 980 });
  useEffect(() => {
    const f = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  const label = links?.find((l) => l.token === token)?.driverName ?? "";
  useEffect(() => {
    document.title = `📱 ${label || "기사님"} 화면`;
  }, [label]);

  /** [리셋]: 그 기사의 그날 운행을 출발 전으로 + 이 브라우저에 기억한 휴대폰 뒷자리도 지움 */
  async function reset() {
    const l = links?.find((x) => x.token === token);
    if (!l || !window.confirm(`${l.driverName} 기사님 운행을 처음(출발 전) 상태로 되돌릴까요?\n출발·도착·완료 기록과 안내 문자 기록이 지워집니다.`)) return;
    setBusy("리셋 중…");
    const r = await previewReset(date, l.truckId).catch(() => ({ ok: false as const, error: "처리하지 못했습니다" }));
    setBusy(null);
    if (!r.ok) return setNote(r.error);
    for (const k of Object.keys(window.localStorage)) if (k.startsWith("delivery-driver-pin")) window.localStorage.removeItem(k);
    setNote(`리셋함 · 운행 ${r.trips}개`);
    setReload((n) => n + 1);
  }

  /** [🎲 새 샘플]: 이 창에서 바로 새로 만들어 띄운다 */
  async function newSample() {
    setBusy("샘플 만드는 중…");
    const r = await previewSampleRun().catch(() => ({ ok: false as const, error: "샘플을 만들지 못했습니다" }));
    setBusy(null);
    if (!r.ok) return setNote(r.error);
    window.history.replaceState(null, "", `/quote/delivery/phone?${new URLSearchParams({ date: r.date, token: r.token })}`);
    setNote(`새 샘플 · ${r.trips.map((n, i) => `${i + 1}번째 ${n}곳`).join(" · ")}`);
    setDate(r.date);
    setWant(r.token);
    setReload((n) => n + 1);
  }

  const p = PHONES.find((x) => x.id === phone)!;
  const h = kakao ? p.h - KAKAO_BARS : p.h;
  const scale = Math.min(1, (win.h - 92) / (h + 20), (win.w - 16) / (p.w + 20));
  const sel = "rounded border border-line bg-white px-1 py-0.5 text-[12px]";

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#e9edf2] px-2 pt-2 text-[12px] text-ink">
      <div className="mb-1.5 flex w-full max-w-[440px] flex-wrap items-center gap-1">
        {links && links.length > 0 && (
          <select className={sel} value={token} onChange={(e) => setToken(e.target.value)} aria-label="기사">
            {links.map((l) => (
              <option key={l.token} value={l.token}>
                {l.driverName}
              </option>
            ))}
          </select>
        )}
        <select className={sel} value={phone} onChange={(e) => setPhone(e.target.value as typeof phone)} aria-label="휴대폰">
          {PHONES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label} {x.w}×{x.h}
            </option>
          ))}
        </select>
        <label className="flex cursor-pointer items-center gap-1" title="카톡에서 링크를 열면 위·아래 막대만큼 화면이 줄어듭니다 (대략 104)">
          <input type="checkbox" checked={kakao} onChange={(e) => setKakao(e.target.checked)} className="accent-brand-navy" />
          카톡 안
        </label>
        <button type="button" className={btn.small} onClick={() => setReload((n) => n + 1)}>
          새로고침
        </button>
        <button type="button" className={btn.small} disabled={!!busy || !token} onClick={() => void reset()}>
          리셋
        </button>
        <button type="button" className={btn.small} disabled={!!busy} onClick={() => void newSample()}>
          🎲 새 샘플
        </button>
      </div>
      <p className="mb-1.5 w-full max-w-[440px] text-[11.5px] text-muted">
        {busy ?? note ?? "임시 · 진짜 링크라 버튼을 누르면 실제로 처리됩니다"}
        {scale < 1 && !busy ? ` · ${Math.round(scale * 100)}%` : ""}
      </p>
      {error ? (
        <p className="mt-6 font-semibold text-[#b42318]">{error}</p>
      ) : !links ? (
        <p className="mt-6 text-muted">불러오는 중…</p>
      ) : !token ? (
        <p className="mt-6 max-w-[360px] text-center text-muted">이 날짜에 기사님께 보낸 링크가 없습니다. 확정 목록에서 링크를 먼저 만들거나 [🎲 새 샘플]을 누르세요.</p>
      ) : (
        // 휴대폰 틀
        <div style={{ width: (p.w + 20) * scale, height: (h + 20) * scale }}>
          <div style={{ width: p.w + 20, height: h + 20, transform: `scale(${scale})`, transformOrigin: "top left" }} className="rounded-[28px] bg-[#111] p-2.5 shadow-xl">
            <iframe
              key={`${token}-${reload}`}
              src={`/quote/delivery/d/${token}`}
              title="기사님 화면"
              style={{ width: p.w, height: h }}
              className="rounded-[18px] bg-white"
              // 휴대폰처럼 스크롤 막대를 숨긴다 (같은 사이트라 안에 스타일을 넣을 수 있음). 스크롤은 그대로 됨
              onLoad={(e) => {
                const doc = e.currentTarget.contentDocument;
                if (!doc || doc.getElementById("phone-preview-noscroll")) return;
                const st = doc.createElement("style");
                st.id = "phone-preview-noscroll";
                // 기사 화면은 화면 전체 상자(DriverShell)가 스크롤되므로 모든 요소에
                st.textContent = "*{scrollbar-width:none}*::-webkit-scrollbar{display:none}";
                doc.head.appendChild(st);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
