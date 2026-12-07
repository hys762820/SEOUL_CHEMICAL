"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { warnName } from "@/lib/weather/engine";
import { dateTxt, fmt, hm, STAGE_NAMES } from "@/lib/weather/forecast";
import { unitNameOf } from "@/lib/weather/recipients";
import { CH, KIND_NAME, type Channel, type Recipient } from "@/lib/weather/types";
import { FaxPreview, MailPreview, SmsPreview } from "./previews";
import { contactOf, useWeather, type ModalState } from "./store";

/**
 * 묶음 발송 승인 창 — 채널별 단계 승인 (2026-12-07).
 * 1 채널 고르기 → 2 수신처·번호 확인 → 3 미리보기 승인·발송 → 첫 화면으로 돌아와 다음 채널.
 * 승인 창에 담은 묶음 전체를 채널 하나씩 한 번에 보낸다. '승인 후 발송'은 팩스부터 차례로 이어서 진행한다.
 */
const ORDER: Channel[] = ["fax", "sms", "talk", "mail"];
const digits = (v: string) => v.replace(/\D/g, "").length;
/** 번호(메일 주소)가 제대로 적혔는지: 전화번호는 숫자 9~11자리, 메일은 주소 모양 */
const validContact = (ch: Channel, v: string) => (ch === "mail" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) : digits(v) >= 9 && digits(v) <= 11);

export function ApproveFlow({ M }: { M: ModalState }) {
  const W = useWeather();
  const step = M.step ?? "home";
  const items = W.flowItems(M);
  const groups = items.map((it) => ({ ...it, rows: W.unitRows(it.k, it.kind) }));
  const total = items.reduce((a, it) => a + W.target(it.k, it.kind).list.length, 0);
  const optout = items.reduce((a, it) => a + W.target(it.k, it.kind).optout, 0);
  const mock = !W.data.realSend || W.sample;
  const close = W.cancelModal;
  const ch = M.chan;

  // 묶음 이름: 시·도별로 유형을 모아 '충남 · 아파트, 기타'
  const byRegion = new Map<string, string[]>();
  for (const it of items) byRegion.set(it.k, [...(byRegion.get(it.k) ?? []), KIND_NAME[it.kind]]);
  const bundleLabel = [...byRegion].map(([k, ks]) => `${W.byKey[k].n} · ${ks.join(", ")}`).join(" / ");

  // 3 미리보기·발송을 마치면 다시 1 채널 고르기로 ('4 다음 채널' 단계는 1이 같은 일을 해서 뺐다, 2026-12-07)
  const flowIdx = step === "check" ? 1 : step === "approve" ? 2 : 0;
  const flow = (
    <div className="af-flow">
      {/* 세 칸 밑줄 탭 (2026-12-07): 지금 단계에 파란 밑줄 · 끝난 단계는 ✓ */}
      {["채널 고르기", "번호 확인", "미리보기·발송"].map((t, i) => (
        <span key={t} className={i === flowIdx ? "on" : i < flowIdx ? "done" : ""}>
          {i < flowIdx ? `✓ ${t}` : `${i + 1}. ${t}`}
        </span>
      ))}
    </div>
  );
  const xBtn = (
    <button type="button" className="x modal-x" aria-label="닫기" title="닫기" onClick={W.closeModal}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
  const adjust = (k = M.k, kind = M.kind) => {
    W.setModal(null);
    W.openDrawer(k, kind, M); // 수신처 보기에서 '묶음 발송으로 돌아가기'로 이 창을 다시 연다
  };

  /* 수신처를 받을 안내문 줄(시·군·구)별로: [묶음, 줄 이름, 수신처들] */
  const sigGroups = (c: Channel) =>
    items.flatMap((it) => {
      const rows = W.unitRows(it.k, it.kind);
      const m = new Map<string, Recipient[]>();
      for (const r of W.target(it.k, it.kind).list) {
        const n = unitNameOf(it.k, r.sigungu) ?? "시·군·구 미정";
        m.set(n, [...(m.get(n) ?? []), r]);
      }
      // 순서는 첫 화면 '포함한 시·군·구'와 같게 (특보 → 높은 값 순, 미정은 뒤)
      const at = (n: string) => {
        const i = rows.findIndex((u) => u.name === n);
        return i < 0 ? 1e9 : i;
      };
      return [...m]
        .sort((a, b) => at(a[0]) - at(b[0]))
        .map(([name, list]) => ({ it, name, list, row: rows.find((u) => u.name === name), has: list.filter((r) => contactOf(r, c)) }));
    });

  let body: React.ReactNode;
  if (step === "home") {
    const next = W.nextChan(M);
    body = (
      <>
        <h3 id="mTitle">{M.title || "발송 승인"}</h3>
        {flow}
        <div className="mhead" id="mHead">
          <span>
            <small>묶음</small>
            <b>{bundleLabel}</b>
          </span>
          <span>
            <small>단계</small>
            <b>{STAGE_NAMES[M.stage]}</b>
          </span>
          <span>
            <small>대상{optout ? ` (수신거부 ${optout} 제외)` : ""}</small>
            <b>{fmt(total)}곳</b>{" "}
            <button className="link" onClick={() => adjust()}>
              대상 조정
            </button>
          </span>
        </div>
        <div className="field">
          <label>포함한 시·군·구</label>
          {/* 값만 보여 준다 (누를 수 없음) */}
          <div className="sigs-box sigs-vals">
            {groups.map((g) => (
              <div key={g.k + g.kind} className="sv-group">
                {groups.length > 1 && (
                  <span className="sv-gname">
                    {KIND_NAME[g.kind]} · {W.byKey[g.k].n}
                  </span>
                )}
                {g.rows.length
                  ? g.rows.map((u) => (
                      <span key={u.name} className="sv plain">
                        <b>{u.name}</b>
                        {u.unit ? <em>{u.peak}%</em> : <em className="sv-sd">시·도 값</em>}
                        {u.warn && <i>{warnName(u.warn)}</i>}
                      </span>
                    ))
                  : "—"}
              </div>
            ))}
          </div>
        </div>
        <div className="field">
          <label>
            채널 <span className="af-sub">누르면 번호 확인 → 미리보기 승인 → 발송</span>
          </label>
          <div className="af-chs">
            {ORDER.map((c) => {
              const n = W.chanCount(M, c);
              const sent = M.sent?.includes(c);
              const skipped = M.skipped?.includes(c);
              const usable = W.chanUsable(M, c);
              const [cls, st] = sent
                ? ["done", `✓ 발송 완료${mock ? " (모의)" : ""}`]
                : c === "talk"
                  ? ["none", "보낼 수 없음"]
                  : !usable
                    ? ["none", c === "mail" ? "메일 주소 없음" : "보낼 곳 없음"]
                    : skipped
                      ? ["wait", "건너뜀"]
                      : c === next
                        ? ["next", "다음 차례"]
                        : ["wait", "대기"];
              return (
                <button key={c} type="button" className={`af-ch ${cls}`} disabled={!usable || sent || !!M.busy} onClick={() => W.startChan(c)}>
                  <b>{CH[c]}</b>
                  <small>{c === "talk" ? "연동 전" : sent ? `${fmt(n)}곳 · 보냄` : `${fmt(n)}곳`}</small>
                  <span className={`st ${cls}`}>{st}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="btns">
          <button className="btn btn-ghost" id="mCancel" onClick={close}>
            취소
          </button>
          <button className="btn btn-primary" id="mOk" disabled={!next || !!M.busy || W.readOnly} onClick={() => W.startChan(next, true)}>
            승인 후 발송
          </button>
        </div>
      </>
    );
  } else if (step === "check" && ch) {
    const gs = sigGroups(ch);
    const okN = gs.reduce((a, g) => a + g.has.length, 0);
    const missN = gs.reduce((a, g) => a + g.list.length - g.has.length, 0);
    body = (
      <>
        <h3 id="mTitle">
          {CH[ch]} 보내기 <span className="af-stepno">2 번호 확인</span>
        </h3>
        {flow}
        <div className="field">
          <label>
            {CH[ch]}
            {ch === "mail" ? "을" : "를"} 받을 거래처 (대상 {fmt(total)}곳 중, 시·군·구별)
          </label>
          <div className="af-list">
            {gs.map((g) => (
              <div key={g.it.k + g.it.kind + g.name}>
                <div className="af-g">
                  {g.name}
                  <small>
                    {KIND_NAME[g.it.kind]}
                    {g.row?.unit ? ` · ${g.row.peak}%` : ""}
                    {g.row?.warn ? ` · ${warnName(g.row.warn)}` : ""}
                  </small>
                </div>
                {g.list.map((r) => {
                  const v = contactOf(r, ch);
                  const ok = !!v && validContact(ch, v);
                  return (
                    <div key={r.id} className={`af-r ${v ? (ok ? "" : "warn") : "off"}`}>
                      <span className="nm">
                        {r.name}
                        {v && !ok && <small>번호 모양이 이상합니다 · 확인해 주세요</small>}
                      </span>
                      <span className="no">{v ?? "— 없음"}</span>
                      {ok ? (
                        <span className="ok">✓ 번호 확인</span>
                      ) : (
                        <button type="button" className="fix" onClick={() => adjust(g.it.k, g.it.kind)}>
                          ⚠ 번호 고치기
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="af-sum">
            {CH[ch]} 보낼 곳 <b>{fmt(okN)}곳</b>
            {missN > 0 && (
              <>
                {" "}
                · 번호 없음 <b className="red">{fmt(missN)}곳</b> (빠짐)
              </>
            )}
          </div>
        </div>
        <div className="btns">
          <button type="button" className="af-skip" onClick={W.skipChan}>
            이 채널 보내지 않기
          </button>
          <button className="btn btn-ghost" onClick={W.backStep}>
            처음으로
          </button>
          <button className="btn btn-primary" disabled={!okN} onClick={W.toApproveStep}>
            다음: {CH[ch]} 미리보기 확인 ›
          </button>
        </div>
      </>
    );
  } else if (step === "approve" && ch) {
    body = <ApproveStep M={M} ch={ch} items={items} flow={flow} sigGroups={sigGroups} />;
  }

  return (
    <div className="scrim open" id="scrim" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="mnav">
        <div className="modal af" role="dialog" aria-modal="true" aria-label={M.title || "발송 승인"}>
          {xBtn}
          {body}
        </div>
      </div>
    </div>
  );
}

/**
 * 3 미리보기 승인·발송: 시·군·구 버튼을 누르면 그 지역 안내문을 팝업창으로 크게 띄운다 (2026-12-07).
 * 팝업에서 이전·다음 지역으로 넘겨 볼 수 있고, 본 곳은 버튼에 ✓. 오른쪽 '알림 미리보기'도 그 지역을 따라 바뀐다
 */
function ApproveStep({
  M,
  ch,
  items,
  flow,
  sigGroups,
}: {
  M: ModalState;
  ch: Channel;
  items: ReturnType<ReturnType<typeof useWeather>["flowItems"]>;
  flow: React.ReactNode;
  sigGroups: (c: Channel) => { it: { k: string; kind: ModalState["kind"] }; name: string; has: Recipient[]; row?: { unit: boolean } }[];
}) {
  const W = useWeather();
  const tabs = sigGroups(ch).filter((g) => g.has.length && g.row?.unit);
  const PS = W.previewSel;
  const cur = tabs.find((g) => PS && g.it.k === PS.k && g.it.kind === PS.kind && g.name === PS.name) ?? tabs[0];
  const key = (g: (typeof tabs)[number]) => `${g.it.k}|${g.it.kind}|${g.name}`;
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  // 팝업: 보고 있는 지역 순번과 그릴 곳(화면 맨 위층 .wx)
  const [pop, setPop] = useState<{ i: number; host: HTMLElement } | null>(null);
  const openPop = (i: number, host: HTMLElement) => {
    const g = tabs[i];
    if (!g) return;
    setSeen((x) => new Set(x).add(key(g)));
    W.setPreviewSel({ k: g.it.k, kind: g.it.kind, name: g.name });
    setPop({ i, host });
  };
  useEffect(() => {
    if (!pop) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), setPop(null));
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [pop]);
  // 처음 들어오면 첫 줄을 미리보기에 띄운다
  const first = tabs[0];
  useEffect(() => {
    if (first && !(PS && tabs.some((g) => g.it.k === PS.k && g.it.kind === PS.kind && g.name === PS.name))) W.setPreviewSel({ k: first.it.k, kind: first.it.kind, name: first.name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const many = items.length > 1;
  const n = tabs.reduce((a, g) => a + g.has.length, 0) + sigGroups(ch).filter((g) => g.has.length && !g.row?.unit).reduce((a, g) => a + g.has.length, 0);
  return (
    <>
      <h3 id="mTitle">
        {CH[ch]} 보내기 <span className="af-stepno">3 미리보기·발송</span>
      </h3>
      {flow}
      <div className="field">
        <label>
          시·군·구별 {CH[ch]} 미리보기 — 누르면 팝업창으로 크게 봅니다 (본 곳은 ✓)
        </label>
        <div className="af-tabs">
          {tabs.map((g, i) => (
            <button
              type="button"
              key={key(g)}
              className={`${cur && key(cur) === key(g) ? "on" : ""} ${seen.has(key(g)) && !(cur && key(cur) === key(g)) ? "ck" : ""}`}
              onClick={(e) => openPop(i, (e.currentTarget.closest(".wx") as HTMLElement | null) ?? document.body)}
            >
              <span className="eye">▶</span>
              {g.name}
              <small>
                {many ? `${KIND_NAME[g.it.kind]} · ` : ""}
                {g.has.length}곳
              </small>
            </button>
          ))}
        </div>
        <div className="af-sum">
          {CH[ch]} <b>{fmt(n)}곳</b>에 보냅니다 · 시·군·구마다 그 지역 값으로 들어갑니다
        </div>
      </div>
      <div className="btns">
        <button type="button" className="af-skip" onClick={W.skipChan} disabled={!!M.busy}>
          이 채널 보내지 않기
        </button>
        <button className="btn btn-ghost" onClick={W.backStep} disabled={!!M.busy}>
          ‹ 이전
        </button>
        <button className="btn btn-primary" disabled={!!M.busy || !n || W.readOnly} onClick={W.sendChan}>
          {M.busy ? "보내는 중…" : `${CH[ch]} 승인하고 발송`}
        </button>
      </div>
      {pop && tabs[pop.i] && createPortal(<PreviewPopup ch={ch} stage={M.stage} g={tabs[pop.i]} i={pop.i} n={tabs.length} many={many} onGo={(j) => openPop(j, pop.host)} onClose={() => setPop(null)} />, pop.host)}
    </>
  );
}

/** 시·군·구 안내문 팝업: 그 지역 수신처가 받을 안내문 한 장 (팩스·문자·메일) */
function PreviewPopup({
  ch,
  stage,
  g,
  i,
  n,
  many,
  onGo,
  onClose,
}: {
  ch: Channel;
  stage: ModalState["stage"];
  g: { it: { k: string; kind: ModalState["kind"] }; name: string; has: Recipient[] };
  i: number;
  n: number;
  many: boolean;
  onGo: (j: number) => void;
  onClose: () => void;
}) {
  const W = useWeather();
  const m = W.messageFor(g.it.k, g.it.kind, stage, undefined, g.name);
  const nowD = new Date(W.data.now);
  const when = `${dateTxt(nowD)} ${hm(nowD)}`;
  return (
    <div className="af-pop-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="af-pop" role="dialog" aria-modal="true" aria-label={`${g.name} ${CH[ch]} 미리보기`}>
        <div className="af-pop-h">
          <b>
            {g.name} · {CH[ch]} 미리보기
          </b>
          <small>
            {many ? `${KIND_NAME[g.it.kind]} · ` : ""}
            {g.has.length}곳
          </small>
          <button type="button" className="x" aria-label="닫기" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className={`af-pop-b ${ch === "mail" ? "is-mail" : ""}`}>
          {!m ? (
            <div className="empty">미리볼 안내문이 없습니다</div>
          ) : ch === "fax" ? (
            <FaxPreview m={m} dateStr={W.cal.days[0][0]} />
          ) : ch === "mail" ? (
            <MailPreview m={m} timeTxt={when} />
          ) : (
            <SmsPreview m={m} head={when} />
          )}
        </div>
        <div className="af-pop-f">
          <button type="button" className="btn btn-ghost sm" disabled={i === 0} onClick={() => onGo(i - 1)}>
            ‹ 이전 지역
          </button>
          <span className="af-pop-n">
            {i + 1} / {n}
          </span>
          <button type="button" className="btn btn-ghost sm" disabled={i >= n - 1} onClick={() => onGo(i + 1)}>
            다음 지역 ›
          </button>
          <button type="button" className="btn btn-primary sm af-pop-ok" onClick={onClose}>
            확인했어요 ✓
          </button>
        </div>
      </div>
    </div>
  );
}
