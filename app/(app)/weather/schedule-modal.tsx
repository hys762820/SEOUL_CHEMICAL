"use client";

import { fmt, isoDate, STAGE_NAMES, whenTxt } from "@/lib/weather/forecast";
import { reach } from "@/lib/weather/recipients";
import { CH, KIND_NAME, type Channel } from "@/lib/weather/types";
import { useWeather, type ModalState } from "./store";

/** 발송 승인 · 예약 편집 창. 묶음(유형·시·도) 하나씩 승인한다 */
export function ScheduleModal() {
  const W = useWeather();
  const M = W.modal;
  if (!M) return <div className="scrim" id="scrim" />;

  const set = (p: Partial<ModalState>) => W.setModal({ ...M, ...p });
  const r = W.byKey[M.k];
  const t = W.target(M.k, M.kind);
  const sigs = M.job ? M.job.sigungu : [...W.sigOnOf(M.k, M.kind)];
  const n = M.job ? M.job.targetCount : t.list.length;
  const R = reach(t.list);
  const now = new Date();

  const hints: [string, string][] = [];
  let err = false;
  if (M.send === "sched") {
    const w = W.modalWhen(M);
    if (!w) {
      hints.push(["err", "발송 일시를 입력하세요."]);
      err = true;
    } else {
      if (w <= now) {
        hints.push(["err", "지금 이후로 정해 주세요."]);
        err = true;
      }
      const ev = r.info.ev;
      if (ev && M.stage < 3 && w >= new Date(`${W.cal.days[ev.start >> 1][3].replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")}T${ev.start % 2 ? "12" : "06"}:00:00+09:00`))
        hints.push(["warn", `강설 시작(${W.cal.halfShort(ev.start)}) 이후입니다 — 사전 살포 안내로는 늦을 수 있습니다.`]);
      const h = Number(M.time.slice(0, 2));
      if (h < 9 || h >= 18) hints.push(["info", "관리사무소 근무시간(09~18시) 밖입니다 — 팩스 확인이 늦을 수 있습니다."]);
      if (!err) hints.push(["ok", `${whenTxt(w)} 발송 예정`]);
    }
  }
  if (!M.ch.size) {
    hints.push(["err", "채널을 하나 이상 고르세요."]);
    err = true;
  }
  if (M.mode === "approve" && !n) {
    hints.push(["err", "보낼 대상이 없습니다 (시·군·구·수신거부 확인)."]);
    err = true;
  }
  [...M.ch].forEach((c) => {
    const have = c === "fax" ? R.fax : c === "mail" ? R.mail : R.sms;
    if (M.mode === "approve" && have < n) hints.push(["warn", `${CH[c]}: 연락처가 있는 ${fmt(have)}곳에만 갑니다 (${fmt(n - have)}곳 없음).`]);
  });
  if (M.ch.has("talk")) hints.push(["warn", "알림톡은 채널 개설·템플릿 심사가 필요합니다."]);
  if (!W.data.realSend || W.sample) hints.push(["info", "모의 발송입니다. 승인해도 실제로 팩스·문자·메일이 나가지 않습니다."]);

  const okLabel = M.busy ? "처리 중…" : M.mode === "edit" ? "변경 저장" : M.send === "now" ? "승인하고 즉시 발송" : "승인하고 예약";
  const title = M.mode === "edit" ? "예약 수정" : M.title || "발송 승인 · 예약";
  const close = W.cancelModal;

  return (
    <div className="scrim open" id="scrim" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        {/* 오른쪽 위 닫기: '취소' 단추와 같다 (여러 묶음을 차례로 승인 중이면 이 묶음만 건너뜀) */}
        <button type="button" className="x modal-x" aria-label="닫기" title="닫기" onClick={close}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h3 id="mTitle">
          {title}
          {M.mode === "approve" && W.queueLeft > 0 && <small style={{ fontSize: 12, color: "var(--muted)", marginLeft: 8 }}>뒤에 {W.queueLeft}개 묶음이 더 있습니다</small>}
        </h3>
        <p id="mDesc">
          {M.mode === "edit"
            ? "발송 일시·채널을 바꿀 수 있습니다."
            : `${KIND_NAME[M.kind]} · ${r.n} 묶음 하나만 승인합니다. 승인자: ${W.data.user}`}
        </p>
        <div className="mhead" id="mHead">
          <span>
            <small>묶음</small>
            <b>
              {KIND_NAME[M.kind]} · {r.n}
            </b>
          </span>
          <span>
            <small>단계</small>
            <b>{STAGE_NAMES[M.stage]}</b>
          </span>
          <span>
            <small>대상{t.optout && M.mode === "approve" ? ` (수신거부 ${t.optout} 제외)` : ""}</small>
            <b>{fmt(n)}곳</b>{" "}
            {M.mode === "approve" && (
              <button
                className="link"
                onClick={() => {
                  W.setModal(null);
                  W.openDrawer(M.k, M.kind);
                }}
              >
                대상 조정
              </button>
            )}
          </span>
        </div>
        <div className="field">
          <label>
            포함한 시·군·구 <small>{sigs.length}곳</small>
          </label>
          <div className="sigs-box">{sigs.join(", ") || "—"}</div>
        </div>
        <div className="field" id="mModeF">
          <label>발송 방식</label>
          <div className="seg">
            <button className={M.send === "sched" ? "on" : ""} onClick={() => set({ send: "sched" })}>
              예약 발송
            </button>
            <button className={M.send === "now" ? "on" : ""} onClick={() => set({ send: "now" })}>
              즉시 발송
            </button>
          </div>
        </div>
        {M.send === "sched" && (
          <div className="field" id="mWhenF">
            <label>발송 일시</label>
            <div className="row2">
              <input type="date" min={isoDate(now)} value={M.date} onChange={(e) => set({ date: e.target.value })} />
              <input type="time" step="600" value={M.time} onChange={(e) => set({ time: e.target.value })} />
            </div>
          </div>
        )}
        <div className="field">
          <label>
            채널 <small>여러 개 선택 가능 · {M.kind === "apt" ? "아파트 기본: 팩스(+문자)" : "관공서 기본: 문자·메일"}</small>
          </label>
          <div className="cchips" id="mCh">
            {(Object.keys(CH) as Channel[]).map((k) => (
              <button
                key={k}
                className={`cchip ${M.ch.has(k) ? "on" : ""}`}
                onClick={() => {
                  const c = new Set(M.ch);
                  if (c.has(k)) c.delete(k);
                  else c.add(k);
                  set({ ch: c });
                }}
              >
                <i />
                {CH[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="hints" id="mHint">
          {hints.map(([k, m], i) => (
            <div key={i} className={`hint h-${k}`}>
              {m}
            </div>
          ))}
        </div>
        <div className="btns">
          <button className="btn btn-ghost" id="mCancel" onClick={close}>
            {M.mode === "approve" && W.queueLeft > 0 ? "이 묶음 건너뛰기" : "취소"}
          </button>
          <button className="btn btn-primary" id="mOk" disabled={err || !!M.busy} onClick={W.confirmModal}>
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
