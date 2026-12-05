"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { dateTxt, hm } from "@/lib/weather/forecast";
import { CH, KIND_NAME, type Channel } from "@/lib/weather/types";
import { FaxPreview, Flake, MailPreview, SmsPreview, TalkPreview } from "./previews";
import { useWeather } from "./store";

/**
 * 알림 미리보기 — 시·도는 지도·타일에서 고른 지역. 승인·발송은 '묶음 발송'에서 한다.
 * 2안(2026-12-05): '일괄 승인'·'발송 승인' 버튼을 빼고, 채널 탭을 제목 줄로 올려 미리보기를 크게 보여 준다.
 */
export function Composer() {
  const W = useWeather();
  const r = W.byKey[W.sel];
  const kd = W.kind;
  const SL = W.stagesFor(r.k, kd);
  const can = W.active(r.k, kd);
  // 미리보기를 작게 보여 주고(한 화면에 들어오게), '크게 보기'로 원래 크기 창을 연다. ✕·바깥 클릭·Esc로 닫힘
  // 크게 보기 창을 그릴 곳(화면 맨 위층 .wx). 비어 있으면 닫힌 상태. 카드 안에 그리면 아래 카드가 창을 덮는다
  const [bigHost, setBigHost] = useState<HTMLElement | null>(null);
  const big = !!bigHost;
  const setBig = (open: false) => open || setBigHost(null);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);

  const chTabs = (
    <div className="chtabs" id="chtabs">
      {(Object.keys(CH) as Channel[]).map((c) => (
        <button key={c} className={W.ch === c ? "on" : ""} onClick={() => W.setCh(c)}>
          {CH[c]}
        </button>
      ))}
    </div>
  );
  // '수신처 유형(아파트/관공서)' 줄은 팀 요청으로 뺐다. 유형은 묶음 발송·알림에서 고른 대로(기본 아파트)

  let preview: React.ReactNode;
  const m = can ? W.messageFor(r.k, kd, W.stage) : null;
  if (!m) {
    // 이 지역에 이 유형 수신처가 없으면 빈 상자 (\'이 지역에는 … 수신처가 없습니다\' 문구는 팀 요청으로 뺐다)
    preview = W.hasKind(r.k, kd) ? (
      <div className="empty" style={{ textAlign: "center", maxWidth: 260 }}>
        <Flake color="var(--faint)" size={28} style={{ margin: "0 auto 10px" }} />
        선택한 지역은 발송 준비 단계의 눈 예보가 없어
        <br />
        보낼 안내가 없습니다.
      </div>
    ) : null;
  } else {
    const st = SL.find((s) => s.id === W.stage);
    // 예약 발송이 없으므로 미리보기의 보낸 시각은 지금(승인하면 바로 보냄)
    const nowD = new Date(W.data.now);
    const when = `${dateTxt(nowD)} ${hm(nowD)}`;
    if (W.ch === "fax") preview = <FaxPreview m={m} dateStr={W.cal.days[st?.day ?? 0][0]} />;
    else if (W.ch === "sms") preview = <SmsPreview m={m} head={when} />;
    else if (W.ch === "talk") preview = <TalkPreview m={m} />;
    else preview = <MailPreview m={m} timeTxt={when} fit />;
  }

  return (
    <div className="card composer">
      <div className="card-h comp-head">
        <div>
          {/* 부제('아파트 · 경기 · 예비 안내', '경북 · 보낼 안내 없음')는 팀 요청으로 뺐다 */}
          <h2 className="sec-title">알림 미리보기</h2>
        </div>
        {/* 2안: 채널 탭을 제목 오른쪽으로 올려 한 줄을 아낀다 */}
        {chTabs}
        <button className="gear" id="btnSet" title="알림 설정 (문구·발송 규칙·메일)" aria-label="알림 설정" onClick={() => W.setSettingsOpen("tpl")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
      <div className="card-b">
        {/* 알림 단계는 ① 예비 하나라 화면에 따로 보이지 않는다 (안내문은 항상 ① 예비 안내) */}
        <div className={`preview ${W.ch === "mail" && m ? "is-mail" : ""}`} id="preview">
          {preview}
          {m && (W.ch === "fax" || W.ch === "mail") && (
            <button
              type="button"
              className="prev-big-btn"
              onClick={(e) => setBigHost((e.currentTarget.closest(".wx") as HTMLElement | null) ?? document.body)}
              title="미리보기를 원래 크기로 크게 보기"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </button>
          )}
        </div>
        {big &&
          m &&
          createPortal(
            <div className="scrim open" onClick={(e) => e.target === e.currentTarget && setBig(false)}>
              <div className="modal prev-big" role="dialog" aria-modal="true" aria-label={`${CH[W.ch]} 미리보기`}>
                <button type="button" className="x modal-x" aria-label="닫기" title="닫기 (Esc)" onClick={() => setBig(false)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                <h3 id="mTitle">
                  {CH[W.ch]} 미리보기 <small style={{ fontSize: 12, color: "var(--muted)", marginLeft: 8 }}>{`${KIND_NAME[kd]} · ${r.n}`}</small>
                </h3>
                <div className={`preview prev-big-box ${W.ch === "mail" ? "is-mail" : ""}`}>{preview}</div>
              </div>
            </div>,
            bigHost!,
          )}
        {/* '일괄 승인'·'발송 승인' 버튼은 뺐다 (2안): 승인·발송은 묶음 발송에서 한다 */}
      </div>
    </div>
  );
}
