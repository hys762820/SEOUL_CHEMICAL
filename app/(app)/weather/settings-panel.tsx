"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Message } from "@/lib/weather/message";
import { clone, SET_DEF, type Settings } from "@/lib/weather/settings";
import type { StageId } from "@/lib/weather/types";
import { FaxPreview, MailPreview, SmsPreview, TalkPreview } from "./previews";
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

/**
 * 알림 설정: 안내 문구 · 발송 규칙 (메일 연동 탭은 사용자 요청으로 뺐다, 2026-12-06).
 * 저장하면 DB에 남아 모든 직원이 같은 설정을 쓴다(바꾼 사람·시각 기록). 대설 기준은 기상청 특보를 따르므로 설정 항목이 없다.
 */
export function SettingsPanel({ initialTab, onClose }: { initialTab: SettingsTab; onClose?: () => void }) {
  const W = useWeather();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const stage: StageId = 1; // 알림 단계는 ① 예비 안내 하나
  const [pc, setPc] = useState<"fax" | "sms" | "talk" | "mail">(W.ch === "sms" ? "sms" : W.ch === "talk" ? "talk" : W.ch === "mail" ? "mail" : "fax");
  const [D, setD] = useState<Settings>(() => clone(W.settings));
  // 미리보기는 강설 예보 화면의 '알림 미리보기'와 같은 모양(회색 판 + 팩스 한 장 통째로). 팩스가 판보다 크면 비율 그대로 줄여 한 장이 다 보이게 한다 (2026-12-06)
  const boxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const box = boxRef.current;
      if (!box) return;
      const cs = getComputedStyle(box);
      const availH = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      // 문자(.phone)·메일(.mailwin)도 팩스처럼 통째로 줄여 한 화면에 다 보이게 한다 (2026-12-07)
      const mail = box.querySelector<HTMLElement>(":scope > .mailwin");
      if (mail) {
        mail.style.zoom = "";
        mail.style.height = "auto";
        // 줄이면 글 폭이 넓어져 줄바꿈이 줄어드므로 두 번 맞춘다
        for (let i = 0; i < 2; i++) {
          const h = mail.getBoundingClientRect().height;
          const z = (parseFloat(mail.style.zoom) || 1) * (availH / h);
          mail.style.zoom = h > availH && availH > 0 ? String(Math.min(1, Math.floor(z * 1000) / 1000)) : mail.style.zoom;
        }
        return;
      }
      const el = box.querySelector<HTMLElement>(".fax, :scope > .phone, :scope > .talk");
      if (!el) return;
      el.style.zoom = "";
      const h = el.offsetHeight + (el.classList.contains("phone") ? parseFloat(getComputedStyle(el).marginTop) || 0 : 0);
      if (h > availH && availH > 0) el.style.zoom = String(availH / h);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });
  const [saving, setSaving] = useState(false);

  // 미리보기: 선택 지역에 보낼 안내가 없으면 발송 준비 지역 중 첫 곳
  const reg = W.active(W.sel, W.kind) ? W.byKey[W.sel] : (W.regions.find((x) => W.active(x.k, W.kind)) ?? W.byKey[W.sel]);
  const m: Message | null = W.messageFor(reg.k, W.kind, stage, D);

  const field = (path: string, opts: { area?: boolean; num?: boolean; type?: string; placeholder?: string; rows?: number; min?: number; max?: number; step?: number } = {}) => {
    const val = getP(D, path);
    const common = {
      value: val === undefined || val === null ? "" : String(val),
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
          {field(`tpl.${stage}.b`, { area: true, rows: 2 })}
        </label>
        {/* 본문 아래 '넣기' 버튼 줄({지역}·{기간}…)은 사용자 요청으로 뺐다 (2026-12-06). 글자로 직접 적으면 그대로 바뀐다 */}
        <div className="sf-div">공통 문구</div>
        <label className="sf">
          <span>
            마무리 문구 <small>팩스·문자·알림톡·메일</small>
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
  else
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
  return (
    <>
      {/* 제목·설명 줄은 창(지도 화면의 톱니 버튼)으로 열 때만. 설정 페이지에는 페이지 제목이 따로 있어 뺀다 */}
      {onClose ? (
        <div className="set-h">
          <div>
            {/* 4안 (2026-12-08): 굵은 '알림 설정' (아이콘·'기상알림 ›'은 사용자 요청으로 뺐다) */}
            <h3 id="setTitle" className="set-title">
              <b>알림 설정</b>
            </h3>
            {/* 안내 문장(모든 직원 반영)은 사용자 요청으로 뺐다 (2026-12-06). 읽기 전용 경고만 남긴다 */}
            {W.readOnly && <p>저장소 연결 안 됨 · 읽기 전용</p>}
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
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            className={tab === k ? "on" : ""}
            onClick={() => setTab(k)}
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
                  ["talk", "알림톡"],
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
              {/* '경기 · 예비 안내 기준 (지금 예보)' 줄은 사용자 요청으로 뺐다 (2026-12-06) */}
              <div ref={boxRef} className={`set-prev-box sp-same ${pc === "mail" ? "is-mail" : ""}`}>
                {pc === "fax" ? (
                  <div className="sp-fax">
                    <FaxPreview m={m} dateStr={W.cal.days[0][0]} />
                  </div>
                ) : pc === "sms" ? (
                  <SmsPreview m={m} />
                ) : pc === "talk" ? (
                  <TalkPreview m={m} />
                ) : (
                  <MailPreview m={m} timeTxt={W.F.issuedLabel} />
                )}
              </div>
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
