"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { STAGE_NAMES } from "@/lib/weather/forecast";
import { mailHTML, mailPlain, type Message } from "@/lib/weather/message";
import { clone, plain, readTestTo, SET_DEF, subscribeTestTo, writeTestTo, type Settings } from "@/lib/weather/settings";
import type { StageId } from "@/lib/weather/types";
import { FaxPreview, LOGO_SRC, MailPreview, SmsPreview } from "./previews";
import { useWeather, type SettingsTab } from "./store";

type Field = HTMLInputElement | HTMLTextAreaElement;

const getP = (o: unknown, p: string): unknown => p.split(".").reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);
function setP(o: Settings, p: string, v: unknown): Settings {
  const n = clone(o) as unknown as Record<string, unknown>;
  const ks = p.split("."),
    last = ks.pop()!;
  (ks.reduce<unknown>((a, k) => (a as Record<string, unknown>)[k], n) as Record<string, unknown>)[last] = v;
  return n as unknown as Settings;
}
const validMail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

/**
 * 알림 설정: 안내 문구 · 발송 규칙 · 메일.
 * 저장하면 DB에 남아 모든 직원이 같은 설정을 쓴다(바꾼 사람·시각 기록). 대설 기준은 기상청 특보를 따르므로 설정 항목이 없다.
 */
export function SettingsPanel({ initialTab, onClose }: { initialTab: SettingsTab; onClose?: () => void }) {
  const W = useWeather();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const stage: StageId = 1; // 알림 단계는 ① 예비 안내 하나
  const [pc, setPc] = useState<"fax" | "sms" | "mail">(initialTab === "mail" ? "mail" : W.ch === "sms" ? "sms" : W.ch === "mail" ? "mail" : "fax");
  const [D, setD] = useState<Settings>(() => clone(W.settings));
  // 알림 설정 페이지의 '크게 보기' 창 (Esc로 닫힘)
  const [bigPrev, setBigPrev] = useState(false);
  useEffect(() => {
    if (!bigPrev) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBigPrev(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bigPrev]);
  // 테스트 받는 주소는 이 브라우저(localStorage)에만 둔다. 서버에서 그릴 때는 빈 값
  const testTo = useSyncExternalStore(subscribeTestTo, readTestTo, () => "");
  const [saving, setSaving] = useState(false);
  const last = useRef<Field | null>(null);

  // 미리보기: 선택 지역에 보낼 안내가 없으면 발송 준비 지역 중 첫 곳
  const reg = W.active(W.sel, W.kind) ? W.byKey[W.sel] : (W.regions.find((x) => W.active(x.k, W.kind)) ?? W.byKey[W.sel]);
  const m: Message | null = W.messageFor(reg.k, W.kind, stage, D);

  const field = (path: string, opts: { area?: boolean; num?: boolean; type?: string; placeholder?: string; rows?: number; min?: number; max?: number; step?: number } = {}) => {
    const val = getP(D, path);
    const common = {
      value: val === undefined || val === null ? "" : String(val),
      onFocus: (e: React.FocusEvent<Field>) => (last.current = e.currentTarget),
      onChange: (e: React.ChangeEvent<Field>) => setD(setP(D, path, opts.num ? Number(e.target.value) || 0 : e.target.value)),
      "data-f": path,
      disabled: W.readOnly,
    };
    return opts.area ? (
      <textarea {...common} rows={opts.rows ?? 4} />
    ) : (
      <input {...common} type={opts.type} placeholder={opts.placeholder} min={opts.min} max={opts.max} step={opts.step} />
    );
  };
  const insertVar = (v: string) => {
    const el = last.current;
    if (!el?.dataset.f) return;
    const path = el.dataset.f;
    const a = el.selectionStart ?? el.value.length,
      b = el.selectionEnd ?? a;
    setD(setP(D, path, el.value.slice(0, a) + v + el.value.slice(b)));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = a + v.length;
    });
  };
  const vars = (title?: boolean) => (
    <div className="vars">
      <span>넣기</span>
      {["지역", "기간", "시작", "확률", "적설", ...(title ? ["제목"] : [])].map((v) => (
        <button type="button" key={v} onMouseDown={(e) => e.preventDefault()} onClick={() => insertVar(`{${v}}`)}>
          {`{${v}}`}
        </button>
      ))}
    </div>
  );

  const save = async () => {
    setSaving(true);
    await W.saveSettings(D);
    setSaving(false);
    onClose?.();
  };
  const reset = () => {
    setD(clone(SET_DEF));
    W.toast("기본 문구·규칙으로 되돌렸습니다 (저장해야 적용)");
  };
  const cancel = () => {
    if (onClose) onClose();
    else setD(clone(W.settings));
  };

  /* 메일 테스트: 실제 발송 없이 내 메일 앱이나 .eml 파일로 확인한다 */
  const to = testTo.trim();
  const openMailto = () => {
    if (!m) return;
    location.href = `mailto:${validMail(to) ? encodeURIComponent(to) : ""}?subject=${encodeURIComponent(plain(m.subject))}&body=${encodeURIComponent(mailPlain(m))}`;
  };
  const downloadEml = async () => {
    if (!m) return;
    const logo = await fetch(LOGO_SRC).then((r) => r.text());
    const B = "----sc-" + Date.now(),
      wrap = (s: string) => s.replace(/.{76}/g, "$&\r\n");
    const eml = [
      `To: ${validMail(to) ? to : ""}`,
      `Subject: =?UTF-8?B?${b64(plain(m.subject))}?=`,
      "X-Unsent: 1",
      "MIME-Version: 1.0",
      `Content-Type: multipart/related; boundary="${B}"; type="text/html"`,
      "",
      `--${B}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      wrap(b64(`<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">${mailHTML(m, "cid:sclogo")}</body></html>`)),
      `--${B}`,
      'Content-Type: image/svg+xml; name="seoulchemical.svg"',
      "Content-Transfer-Encoding: base64",
      "Content-ID: <sclogo>",
      'Content-Disposition: inline; filename="seoulchemical.svg"',
      "",
      wrap(b64(logo)),
      `--${B}--`,
      "",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([eml], { type: "message/rfc822" }));
    a.download = `서울케미칼_${m.regionName}_${plain(m.title)}.eml`;
    a.click();
    W.toast(".eml 파일을 열면 메일 프로그램에서 서식 그대로 볼 수 있습니다");
  };

  let form: React.ReactNode;
  if (tab === "tpl")
    form = (
      <>
        {/* 알림 단계는 ① 예비 안내 하나라 고르는 칸을 두지 않는다 (stage는 늘 1) */}
        <label className="sf">
          <span>제목</span>
          {field(`tpl.${stage}.t`)}
        </label>
        <label className="sf">
          <span>
            본문 <small>줄바꿈 = 문단 나눔</small>
          </span>
          {field(`tpl.${stage}.b`, { area: true })}
        </label>
        {vars()}
        <div className="sf-div">공통 문구</div>
        <label className="sf">
          <span>
            마무리 문구 <small>팩스·메일</small>
          </span>
          {field("closing")}
        </label>
        <div className="sf2">
          <label className="sf">
            <span>주문 문의 번호</span>
            {field("phone")}
          </label>
          <label className="sf">
            <span>
              수신거부 번호 <small>문자</small>
            </span>
            {field("optout")}
          </label>
        </div>
        <div className="sf2">
          <label className="sf">
            <span>발신 표기</span>
            {field("sender")}
          </label>
          <label className="sf">
            <span>회사명</span>
            {field("company")}
          </label>
        </div>
      </>
    );
  else if (tab === "rule")
    form = (
      <>
        <label className="sf">
          <span>내부 알림 기준 (직원 팝업만)</span>
          <div className="sunit">
            눈 예보 강수확률{field("rules.pop1", { type: "number", num: true, min: 10, max: 100, step: 5 })}
            <em>% 이상</em>
          </div>
        </label>
        <label className="sf">
          <span>발송 준비 기준 (담당자 승인 후 고객 안내)</span>
          <div className="sunit">
            눈 예보 강수확률{field("rules.pop2", { type: "number", num: true, min: 10, max: 100, step: 5 })}
            <em>% 이상</em>
          </div>
        </label>
        {/* '단계별 기본 발송 시각' 칸은 예약 발송을 없애면서 뺐다 (승인하면 바로 보냄) */}
      </>
    );
  else
    form = (
      <>
        <label className="sf">
          <span>메일 제목</span>
          {field("mailSubject")}
        </label>
        {vars(true)}
        <label className="sf">
          <span>
            테스트 받는 주소
          </span>
          <input
            type="email"
            placeholder="me@example.com"
            value={testTo}
            onChange={(e) => writeTestTo(e.target.value)}
          />
        </label>
        <div className="sf-div">
          테스트
        </div>
        <div className="st-test">
          <button type="button" className="btn btn-ghost sm" onClick={openMailto}>
            내 메일 앱으로 열기
          </button>
          <button type="button" className="btn btn-ghost sm" onClick={downloadEml}>
            .eml 내려받기
          </button>
        </div>
      </>
    );

  return (
    <>
      {/* 제목·설명 줄은 창(지도 화면의 톱니 버튼)으로 열 때만. 설정 페이지에는 페이지 제목이 따로 있어 뺀다 */}
      {onClose ? (
        <div className="set-h">
          <div>
            <h3 id="setTitle">알림 설정</h3>
            <p>안내 문구·발송 규칙을 바꾸면 모든 직원의 미리보기와 일정에 반영됩니다.{W.readOnly ? " (저장소 연결 안 됨 · 읽기 전용)" : ""}</p>
          </div>
          <button className="x" aria-label="닫기" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ) : (
        W.readOnly && (
          <div className="set-h">
            <p>저장소 연결 안 됨 · 읽기 전용</p>
          </div>
        )
      )}
      <div className="set-tabs">
        {(
          [
            ["tpl", "안내 문구"],
            ["rule", "발송 규칙"],
            ["mail", "메일 연동"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            className={tab === k ? "on" : ""}
            onClick={() => {
              setTab(k);
              if (k === "mail") setPc("mail");
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="set-body">
        <div className="set-form">{form}</div>
        <div className="set-prev">
          <div className="set-prev-h">
            <b className="sec-title">미리보기</b>
            <div className="seg">
              {(
                [
                  ["fax", "팩스"],
                  ["sms", "문자"],
                  ["mail", "메일"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} className={pc === k ? "on" : ""} onClick={() => setPc(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          {m ? (
            <>
              <div className="set-prev-sub">
                {reg.n} · {STAGE_NAMES[stage]} 기준 (지금 예보)
              </div>
              <div className={`set-prev-box ${!onClose ? "sp-fit" : ""} ${pc === "mail" ? "is-mail" : ""}`}>
                {pc === "fax" ? (
                  <div className="sp-fax">
                    <FaxPreview m={m} dateStr={W.cal.days[0][0]} />
                  </div>
                ) : pc === "sms" ? (
                  <SmsPreview m={m} />
                ) : (
                  <MailPreview m={m} timeTxt={W.F.issuedLabel} fit={!onClose} />
                )}
                {/* 알림 설정 페이지에서는 미리보기를 작게 보여 주고(한 화면에 들어오게) 크게 보기로 원래 크기 창을 연다 */}
                {!onClose && pc !== "sms" && (
                  <button type="button" className="prev-big-btn" aria-label="크게 보기" onClick={() => setBigPrev(true)} title="미리보기를 원래 크기로 크게 보기">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                    </svg>
                  </button>
                )}
              </div>
              {bigPrev && (
                <div className="scrim open" onClick={(e) => e.target === e.currentTarget && setBigPrev(false)}>
                  <div className="modal prev-big" role="dialog" aria-modal="true" aria-label="미리보기 크게 보기">
                    <button type="button" className="x modal-x" aria-label="닫기" title="닫기 (Esc)" onClick={() => setBigPrev(false)}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                    <h3 id="mTitle">미리보기</h3>
                    <div className={`preview prev-big-box ${pc === "mail" ? "is-mail" : ""}`}>
                      {pc === "fax" ? <FaxPreview m={m} dateStr={W.cal.days[0][0]} /> : pc === "sms" ? <SmsPreview m={m} /> : <MailPreview m={m} timeTxt={W.F.issuedLabel} fit />}
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="empty">지금은 발송 준비 단계의 예보가 없어 미리볼 안내문이 없습니다. ‘샘플로 보기’로 확인할 수 있습니다.</div>
          )}
        </div>
      </div>
      <div className="set-f">
        <button className="btn btn-ghost" onClick={reset} disabled={W.readOnly}>
          기본값으로 되돌리기
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn btn-ghost" onClick={cancel}>
          취소
        </button>
        <button className="btn btn-primary" onClick={save} disabled={W.readOnly || saving}>
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>
    </>
  );
}
