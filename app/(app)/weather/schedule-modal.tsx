"use client";

import { fmt, isoDate, STAGE_NAMES, whenTxt } from "@/lib/weather/forecast";
import { includedRowNames } from "@/lib/weather/recipients";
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
  // '포함한 시·군·구' = 수신처 보기에서 실제로 보낼 곳이 있는 줄 (경기·충북은 시 단위로 묶음, 같은 순서). 지난 예약 수정 창은 저장된 목록
  const sigs = M.job ? M.job.sigungu : includedRowNames(r.agg, t.list, W.rules, W.win);
  const n = M.job ? M.job.targetCount : t.list.length;
  const now = new Date();

  const hints: [string, string][] = [];
  let err = false;
  // 예약 발송은 없앴다: 승인하면 바로 보낸다. (아래는 지난 '예약 수정' 창에만 남는 검사)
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
  // 채널별 '연락처가 있는 n곳에만 갑니다' 안내는 팀 요청으로 뺐다 (연락처 없는 곳은 수신처 보기 목록에서도 빠진다)
  // '알림톡은 채널 개설·템플릿 심사가 필요합니다.' 안내는 팀 요청으로 뺐다
  // '모의 발송입니다 …' 안내 상자는 팀 요청으로 뺐다. 팀 규칙(AGENTS.md: 화면에 '모의 발송' 표시)은 승인 버튼 글자로 지킨다
  const mock = !W.data.realSend || W.sample;

  const okLabel = M.busy ? "처리 중…" : M.mode === "edit" ? "변경 저장" : M.send === "now" ? (mock ? "승인하고 즉시 발송 (모의 발송)" : "승인하고 즉시 발송") : "승인하고 예약";
  const title = M.mode === "edit" ? "예약 수정" : M.title || "발송 승인";
  const close = W.cancelModal;
  // C안: 묶음이 2개 이상이면 창 양옆 화살표로 앞뒤 묶음을 오가고, 제목 옆 점으로 위치를 보여 준다 (초록 = 승인 완료, 긴 점 = 지금)
  const nav = M.mode === "approve" && W.queueN > 1;
  const doneHere = nav && W.queueDone.has(W.queueIdx);

  return (
    <div className="scrim open" id="scrim" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="mnav">
      {nav && (
        <>
          <button type="button" className="mnav-arr prev" aria-label="이전 묶음" title="이전 묶음" disabled={W.queueIdx === 0 || !!M.busy} onClick={() => W.goQueue(W.queueIdx - 1)}>
            ‹
          </button>
          <button type="button" className="mnav-arr next" aria-label="다음 묶음" title="다음 묶음" disabled={W.queueIdx >= W.queueN - 1 || !!M.busy} onClick={() => W.goQueue(W.queueIdx + 1)}>
            ›
          </button>
        </>
      )}
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        {/* 오른쪽 위 닫기·아래 '취소': 남은 묶음까지 모두 멈추고 창 전체를 닫는다. 앞뒤 묶음은 양옆 화살표로 오간다 */}
        <button type="button" className="x modal-x" aria-label="닫기" title="닫기" onClick={W.closeModal}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h3 id="mTitle">
          {title}
          {nav && (
            <span className="mnav-dots" aria-label={`${W.queueN}개 묶음 중 ${W.queueIdx + 1}번째`}>
              {Array.from({ length: W.queueN }, (_, i) => (
                <i key={i} className={`${i === W.queueIdx ? "on" : ""} ${W.queueDone.has(i) ? "done" : ""}`} title={W.queueDone.has(i) ? "승인 완료" : undefined} />
              ))}
            </span>
          )}
        </h3>
        {/* 승인 창 설명('… 묶음 하나만 승인합니다. 승인자: …')은 팀 요청으로 뺐다. 지난 예약 수정 창에만 안내가 남는다 */}
        {M.mode === "edit" && <p id="mDesc">발송 일시·채널을 바꿀 수 있습니다.</p>}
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
                  W.openDrawer(M.k, M.kind, M); // '묶음 발송으로 돌아가기'로 이 창을 다시 열 수 있게 넘긴다
                }}
              >
                대상 조정
              </button>
            )}
          </span>
        </div>
        <div className="field">
          <label>
            포함한 시·군·구
          </label>
          <div className="sigs-box">{sigs.join(", ") || "—"}</div>
        </div>
        {/* 발송 방식(예약/즉시) 고르기는 없앴다. 예전에 예약한 건을 고치는 '예약 수정' 창에서만 일시를 보여 준다 */}
        {M.mode === "edit" && M.send === "sched" && (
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
            채널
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
            취소
          </button>
          <button className="btn btn-primary" id="mOk" disabled={err || !!M.busy || doneHere} onClick={W.confirmModal}>
            {doneHere ? "승인 완료" : okLabel}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
