"use client";

import { STAGE_NAMES, dateTxt, fmt, hm } from "@/lib/weather/forecast";
import { reach } from "@/lib/weather/recipients";
import { CH, KIND_NAME, KINDS, type Channel } from "@/lib/weather/types";
import { FaxPreview, Flake, MailPreview, SmsPreview, TalkPreview } from "./previews";
import { useWeather } from "./store";

/** 알림 미리보기 & 발송 — 시·도는 지도·타일에서 고른 지역, 묶음은 '아파트 / 관공서' */
export function Composer() {
  const W = useWeather();
  const r = W.byKey[W.sel];
  const kd = W.kind;
  const SL = W.stagesFor(r.k, kd);
  const can = W.active(r.k, kd);
  const t = W.target(r.k, kd);
  const R = reach(t.list);

  const chTabs = (
    <div className="chtabs" id="chtabs">
      {(Object.keys(CH) as Channel[]).map((c) => (
        <button key={c} className={W.ch === c ? "on" : ""} onClick={() => W.setCh(c)}>
          {CH[c]}
          {c === "fax" && <span className="cur">현재</span>}
          {c === "mail" && <span className="cur new">NEW</span>}
        </button>
      ))}
    </div>
  );
  // '수신처 유형(아파트/관공서)' 줄은 팀 요청으로 뺐다. 유형은 묶음 발송·알림에서 고른 대로(기본 아파트)

  let preview: React.ReactNode, note: React.ReactNode, who: React.ReactNode, sendDisabled: boolean, sendLabel: string;
  const m = can ? W.messageFor(r.k, kd, W.stage) : null;
  if (!m) {
    preview = (
      <div className="empty" style={{ textAlign: "center", maxWidth: 260 }}>
        <Flake color="var(--faint)" size={28} style={{ margin: "0 auto 10px" }} />
        {W.hasKind(r.k, kd) ? (
          <>
            선택한 지역은 발송 준비 단계의 눈 예보가 없어
            <br />
            보낼 안내가 없습니다.
          </>
        ) : (
          <>이 지역에는 {KIND_NAME[kd]} 수신처가 없습니다.</>
        )}
      </div>
    );
    who = (
      <>
        <span>발송 대상</span>
        <br />
        <b>—</b>
      </>
    );
    sendDisabled = true;
    sendLabel = "발송 승인";
  } else {
    const st = SL.find((s) => s.id === W.stage);
    // 예약 발송이 없으므로 미리보기의 보낸 시각은 지금(승인하면 바로 보냄)
    const nowD = new Date(W.data.now);
    const when = `${dateTxt(nowD)} ${hm(nowD)}`;
    if (W.ch === "fax") preview = <FaxPreview m={m} dateStr={W.cal.days[st?.day ?? 0][0]} />;
    else if (W.ch === "sms") preview = <SmsPreview m={m} head={when} />;
    else if (W.ch === "talk") preview = <TalkPreview m={m} />;
    else preview = <MailPreview m={m} timeTxt={when} fit />;
    const have = W.ch === "fax" ? R.fax : W.ch === "mail" ? R.mail : R.sms;
    note = (
      <div className={`chnote ${have === t.list.length ? "info" : ""}`}>
        {have === t.list.length ? "✓" : "⚠"}
        <span>
          {KIND_NAME[kd]} {fmt(t.list.length)}곳 중 {CH[W.ch]} 연락처가 있는 곳 <b>{fmt(have)}곳</b>
          {W.ch === "talk" && " · 알림톡은 채널 개설·템플릿 심사가 필요합니다"}
          {t.optout > 0 && ` · 수신거부 ${fmt(t.optout)}곳 자동 제외`}
        </span>
      </div>
    );
    who = null; // 대상 조정은 발송 승인 창 안에서만 연다
    const done = st?.st === "done";
    sendDisabled = done || W.readOnly || !t.list.length;
    sendLabel = done ? `승인 완료 · ${st?.job?.approvedBy ?? ""}` : "발송 승인";
  }

  const sendOne = () => W.openApprove([{ k: r.k, kind: kd, stage: W.stage }]);
  // 일괄 승인: 지금 고른 시·도(지도·타일에서 고른 지역)의 아파트·관공서·기타 묶음 중 아직 승인 안 한 것을 차례로 승인한다.
  // (예전에는 전국 묶음을 모두 담아, 경기를 보고 있어도 서울 묶음부터 떴다 — 2026-12-04 수정)
  const sendBatch = () => {
    const items = KINDS.filter((k) => W.active(r.k, k) && !W.isDone(r.k, k, W.stage)).map((k) => ({ k: r.k, kind: k, stage: W.stage }));
    W.openApprove(items, `일괄 승인 · ${r.n} · ${STAGE_NAMES[W.stage]}`);
  };

  return (
    <div className="card composer">
      <div className="card-h">
        <div>
          <h2 className="sec-title">알림 미리보기 &amp; 발송</h2>
          <div className="sub" id="compSub">
            {m ? `${KIND_NAME[kd]} · ${r.n} · ${STAGE_NAMES[W.stage]}` : `${r.n} · 보낼 안내 없음`}
          </div>
        </div>
        <button className="gear" id="btnSet" title="알림 설정 (문구·발송 규칙·메일)" aria-label="알림 설정" onClick={() => W.setSettingsOpen("tpl")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
      <div className="card-b">
        {chTabs}
        {/* 알림 단계는 ① 예비 하나라 화면에 따로 보이지 않는다 (안내문은 항상 ① 예비 안내) */}
        <div className={`preview ${W.ch === "mail" && m ? "is-mail" : ""}`} id="preview">
          {preview}
        </div>
        <div id="chnote">{note}</div>
        <div className="sendbar">
          <div className="who" id="who">
            {who}
          </div>
          <div className="btns">
            <button className="btn btn-ghost" id="btnBatch" disabled={W.readOnly} onClick={sendBatch}>
              일괄 승인
            </button>
            <button className="btn btn-primary" id="btnSend" disabled={sendDisabled} onClick={sendOne}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
              </svg>
              {sendLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
