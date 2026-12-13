"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { warnName } from "@/lib/weather/engine";
import { dateTxt, fmt, hm, STAGE_NAMES } from "@/lib/weather/forecast";
import { unitNameOf } from "@/lib/weather/recipients";
import { bytes, forRecipient, smsText, type Message } from "@/lib/weather/message";
import { CH, KIND_NAME, type Channel, type Recipient } from "@/lib/weather/types";
import { FaxPreview, MailPreview, SmsPreview, TalkPreview } from "./previews";
import { download, elementToJpg, makeZip, safeName, uniqueNames } from "./_lib/jpg";
import { contactOf, useWeather, type ModalState } from "./store";

/**
 * 묶음 발송 승인 창 — 채널별 단계 승인 (2026-12-07).
 * 1 채널 고르기 → 2 수신처·번호 확인 → 3 알림 미리보기(2026-12-09) → 4 최종 확인 및 발송 → 첫 화면으로 돌아와 다음 채널.
 * 승인 창에 담은 묶음 전체를 채널 하나씩 한 번에 보낸다. '승인 후 발송'은 팩스부터 차례로 이어서 진행한다.
 */
const ORDER: Channel[] = ["fax", "sms", "talk", "mail"];
const STEPS = ["채널 고르기", "번호 확인", "알림 미리보기", "최종 확인 및 발송"];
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
  // '이 채널은 안 보냄' 확인 (2026-12-12)
  const [askSkip, setAskSkip] = useState<Channel | null>(null);
  const [skipTip, setSkipTip] = useState(false); // 확인 상자 질문 끝 ? 말풍선 (누르면 열고 닫음 · 마우스를 올려도 보임)
  // 창을 열거나 단계를 넘기면 누른 버튼이 사라져 포커스가 창 밖으로 나간다 → 창으로 되돌려 Esc 닫기가 되게 (2026-12-13)
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!boxRef.current?.contains(document.activeElement)) boxRef.current?.focus({ preventScroll: true });
  }, [step, M.each]);
  // '안 보냄' 확인 상자는 채널 칸 아래에 생기므로 가운데 칸을 내려 보이게 한다
  const askRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (askSkip) askRef.current?.scrollIntoView({ block: "nearest" });
  }, [askSkip]);

  // 묶음 이름: 시·도별로 유형을 모아 '충남 · 아파트, 기타'
  const byRegion = new Map<string, string[]>();
  for (const it of items) byRegion.set(it.k, [...(byRegion.get(it.k) ?? []), KIND_NAME[it.kind]]);
  const bundleLabel = [...byRegion].map(([k, ks]) => `${W.byKey[k].n} · ${ks.join(", ")}`).join(" / ");

  // 4 최종 확인 및 발송을 마치면 다시 1 채널 고르기로
  const flowIdx = step === "check" ? 1 : step === "preview" ? 2 : step === "approve" ? 3 : 0;
  const [outputBusy, setOutputBusy] = useState(false);
  const locked = !!M.busy || (step === "approve" && outputBusy);
  const flow = (
    <div className="af-flow">
      {STEPS.map((t, i) => {
        if (i >= flowIdx) return (
          <span key={t} className={i === flowIdx ? "on" : ""} aria-current={i === flowIdx ? "step" : undefined}>
            {i + 1}. {t}
          </span>
        );
        const target = (["home", "check", "preview"] as const)[i];
        return (
          <button
            key={t}
            className="done"
            type="button"
            disabled={locked}
            aria-label={t + " 단계로 돌아가기"}
            onClick={() => W.setModal({ ...M, step: target, auto: target === "home" ? false : M.auto })}
          >
            ✓ {t}
          </button>
        );
      })}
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
      const left = new Set(W.chanRecipients(it, c).map((r) => r.id));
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
        // has: 이 채널로 아직 받지 않은 곳만 (이미 보냈거나 '안 보냄'으로 정한 곳은 빼고 · 2026-12-12)
        .map(([name, list]) => ({ it, name, list, row: rows.find((u) => u.name === name), has: list.filter((r) => contactOf(r, c) && left.has(r.id)) }));
    });

  let body: React.ReactNode;
  if (step === "home") {
    const next = W.nextChan(M);
    body = (
      <>
        <div className="af-body" key="home">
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
          {/* 값만 보여 준다 (누를 수 없음). 01안(2026-12-10): 묶음 × 특보마다 한 줄 제목 '아파트 서울 ● 대설경보' + 시·군·구 이름을 쉼표로.
              같은 묶음에 경보·주의보가 섞이면 줄을 나눈다(경보 → 주의보 → 특보 없음) */}
          <div className="sigs-box sigs-list">
            {groups.flatMap((g) => {
              const head = `${KIND_NAME[g.kind]} ${W.byKey[g.k].n}`;
              if (!g.rows.length)
                return [
                  <div key={g.k + g.kind} className="sl-row">
                    <div className="sl-head">{head}</div>
                    <div className="sl-names">—</div>
                  </div>,
                ];
              const by = new Map<string, { lv: string; names: string[] }>();
              for (const u of g.rows) {
                const w = u.warn ? warnName(u.warn) : "";
                const lv = u.warn ? (u.warn.level === "warning" ? "w" : "a") : "";
                const e = by.get(w) ?? { lv, names: [] };
                e.names.push(u.name);
                by.set(w, e);
              }
              const rank = (lv: string) => (lv === "w" ? 0 : lv === "a" ? 1 : 2);
              return [...by.entries()]
                .sort((a, b) => rank(a[1].lv) - rank(b[1].lv))
                .map(([w, e]) => (
                  <div key={g.k + g.kind + w} className="sl-row">
                    <div className="sl-head">
                      {head}
                      {w && (
                        <>
                          <b className={`wdot ${e.lv}`} />
                          {w}
                        </>
                      )}
                    </div>
                    <div className="sl-names">{e.names.join(", ")}</div>
                  </div>
                ));
            })}
          </div>
        </div>
        <div className="field">
          <label>
            채널
          </label>
          <div className="af-chs">
            {ORDER.map((c) => {
              // 채널별 승인 완료 (2026-12-12): 저장된 발송 건으로 '승인 완료 HH:MM'·'안 보냄'을 정한다 (창을 다시 열어도 그대로)
              const cs = W.chanState(M, c);
              const n = cs.left;
              const sent = cs.st === "sent";
              const skipped = cs.st === "skipped";
              const usable = W.chanUsable(M, c);
              const at = cs.at ? hm(new Date(cs.at)) : "";
              const [cls, st] = sent
                ? ["done", `승인 완료 ${at}${mock ? " (모의)" : ""}`]
                : skipped
                  ? ["skip", `안 보냄 ${at}`]
                  : c === "talk"
                    ? ["none", "보낼 수 없음"]
                    : !usable
                      ? ["none", c === "mail" ? "메일 주소 없음" : "보낼 곳 없음"]
                      : c === next
                        ? ["next", "다음 차례"]
                        : ["wait", "대기"];
              const canSkip = c !== "talk" && usable && !W.readOnly;
              return (
                <div key={c} className="af-chw">
                  <button type="button" className={`af-ch ${cls}`} disabled={!usable || !!M.busy} onClick={() => W.startChan(c)}>
                    <b>{CH[c]}</b>
                    <small>{c === "talk" ? "연동 전" : sent || skipped ? `${fmt(cs.total)}곳` : n < cs.total ? `${fmt(n)}곳 남음 (전체 ${fmt(cs.total)})` : `${fmt(n)}곳`}</small>
                    <span className={`st ${cls}`}>{st}</span>
                  </button>
                  {canSkip && (
                    <button type="button" className="af-skip" disabled={!!M.busy} onClick={() => setAskSkip(c)}>
                      이 채널은 안 보냄
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {askSkip && (
            <div className="af-ask" ref={askRef} role="alertdialog" aria-label="채널 안 보냄 확인">
              {/* 설명 글은 질문 끝 ? 말풍선으로 (2026-12-12) */}
              <b className="af-ask-q">
                {CH[askSkip]} {fmt(W.chanCount(M, askSkip))}곳에는 이번 {STAGE_NAMES[M.stage]}를 보내지 않을까요?
                <span className={`af-qm ${skipTip ? "open" : ""}`}>
                  <button type="button" aria-label="안 보냄 설명" aria-expanded={skipTip} onClick={() => setSkipTip(!skipTip)}>
                    ?
                  </button>
                  <span className="af-tip" role="tooltip">
                    이 채널은 &apos;안 보냄&apos;으로 끝나고, 발송 이력에 &apos;안 보냄&apos;으로 남습니다 (보낸 것으로 세지 않음). 발송 이력에서 취소하면 다시 보낼 수 있습니다.
                  </span>
                </span>
              </b>
              <div className="btns">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setAskSkip(null);
                    setSkipTip(false);
                  }}
                >
                  취소
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!!M.busy}
                  onClick={() => {
                    const c = askSkip;
                    setAskSkip(null);
                    setSkipTip(false);
                    void W.skipChannel(c);
                  }}
                >
                  안 보냄
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
        <div className="btns af-foot">
          <button className="btn btn-ghost" id="mCancel" onClick={close}>
            취소
          </button>
          <button className="btn btn-primary" id="mOk" disabled={!next || !!M.busy || W.readOnly} onClick={() => W.startChan(next, true)}>
            다음
          </button>
        </div>
      </>
    );
  } else if (step === "check" && ch) {
    const gs = sigGroups(ch);
    const okN = gs.reduce((a, g) => a + g.has.length, 0);
    body = (
      <>
        <div className="af-body" key="check">
        <div className="field">
          <label>
            {CH[ch]}
            {ch === "mail" ? "을" : "를"} 받을 거래처 ({fmt(total)}곳)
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
        </div>
        </div>
        <div className="btns af-foot">
          {/* '이 채널 보내지 않기'는 뺐다 (2026-12-08). 보내지 않을 채널은 첫 화면에서 고르지 않으면 된다 */}
          <button className="btn btn-ghost" onClick={W.backStep}>
            이전
          </button>
          <button className="btn btn-primary" disabled={!okN} onClick={W.toPreviewStep}>
            다음
          </button>
        </div>
      </>
    );
  } else if (step === "preview" && ch) {
    body = <PreviewStep M={M} ch={ch} bundleLabel={bundleLabel} sigGroups={sigGroups} />;
  } else if (step === "approve" && ch) {
    body = <ApproveStep onOutputBusy={setOutputBusy} M={M} ch={ch} items={items} sigGroups={sigGroups} />;
  }

  return (
    <div className="scrim open" id="scrim" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="mnav af-nav">
        {/* 4단계가 같은 크기·같은 틀 (2026-12-13): 위 제목·단계 탭 고정 · 가운데(.af-body)만 스크롤 · 아래 버튼(.af-foot) 고정 */}
        <div className="modal af" role="dialog" aria-modal="true" aria-label={M.title || "발송 승인"} tabIndex={-1} ref={boxRef}>
          <div className="af-top">
            <h3 id="mTitle">{step === "home" || !ch ? M.title || "발송 승인" : `${CH[ch]} 보내기 · ${STEPS[flowIdx]}`}</h3>
            {xBtn}
            {flow}
          </div>
          {body}
        </div>
      </div>
    </div>
  );
}

/** 문구에 채워지지 않은 칸: [담당자 연락처] 같은 대괄호 칸, {지역} 같은 자동 칸 */
const blanksOf = (m: Message) => {
  const src = [m.title, ...m.lines, m.subject, m.set.closing, m.set.phone, m.set.optout].join("\n");
  return [...new Set(src.match(/\[[^\]\n]+\]|\{[^}\n]+\}/g) ?? [])].filter((x) => x !== `[${m.set.company}]`);
};

/**
 * 3 알림 미리보기 (2026-12-09, A1 방식): 채널 탭 + 실제 안내문.
 * 안내문은 발송과 같은 함수(W.messageFor → FaxPreview·SmsPreview 등)로 만든다.
 * 탭은 보기만 바꾼다. 이번에 보내는 채널은 1단계에서 고른 채널(M.chan).
 * 시·군·구 고르기 (2026-12-10): 받는 곳은 자기 시·군·구 값의 안내문을 받으므로(발송도 시·군·구별), 미리보기도 시·군·구를 골라 본다.
 *   칩은 묶음(시·도 · 유형)별로 나눠 보여 주고, 처음엔 첫 시·군·구. 채널 탭을 바꿔도 고른 시·군·구는 그대로(그 채널에 없으면 첫 곳).
 */
function PreviewStep({
  M,
  ch,
  bundleLabel,
  sigGroups,
}: {
  M: ModalState;
  ch: Channel;
  bundleLabel: string;
  sigGroups: (c: Channel) => { it: { k: string; kind: ModalState["kind"] }; name: string; has: Recipient[] }[];
}) {
  const W = useWeather();
  const [tab, setTab] = useState<Channel>(ch);
  const nowD = new Date(W.data.now);
  const whenTxt = `${dateTxt(nowD)} ${hm(nowD)}`;
  const firstOf = (c: Channel) => sigGroups(c).find((g) => g.has.length);
  const msgOf = (c: Channel) => {
    const g = firstOf(c);
    return g ? W.messageFor(g.it.k, g.it.kind, M.stage, undefined, g.name) : null;
  };
  type SigG = ReturnType<typeof sigGroups>[number];
  const gKey = (x: SigG) => `${x.it.k}|${x.it.kind}|${x.name}`;
  const [sel, setSel] = useState<string | null>(null);
  const groups = sigGroups(tab).filter((x) => x.has.length);
  const g = groups.find((x) => gKey(x) === sel) ?? groups[0];
  const m0 = g ? W.messageFor(g.it.k, g.it.kind, M.stage, undefined, g.name) : null;
  // 관공서는 받는 곳 이름이 들어간다: 미리보기는 그 시·군·구의 첫 받는 곳 이름으로 (2026-12-10)
  const m = m0 ? forRecipient(m0, g?.has[0]?.name) : null;
  // 고른 칩이 칩 상자 스크롤 밖에 있으면 보이게 (채널 탭을 바꿨을 때 등)
  const gk = g ? gKey(g) : "";
  useEffect(() => {
    document.querySelector(".af-pv-sig button.on")?.scrollIntoView({ block: "nearest" });
  }, [gk, tab]);
  // 칩: 묶음(시·도 · 유형)별 한 줄
  const byBundle = new Map<string, SigG[]>();
  for (const x of groups) byBundle.set(`${x.it.k}|${x.it.kind}`, [...(byBundle.get(`${x.it.k}|${x.it.kind}`) ?? []), x]);
  const n = W.chanCount(M, tab);
  // 빈칸 검사는 이번에 보내는 채널의 안내문으로 한다 (탭을 바꿔도 같은 결과)
  const sendMsg = msgOf(ch);
  const blanks = sendMsg ? blanksOf(sendMsg) : [];
  const empty = tab === "talk" ? "알림톡은 아직 연동 전이라 보낼 수 없어요" : !n || !m ? (tab === "mail" ? "메일 주소가 있는 곳이 없어요" : "이 채널은 보낼 곳이 없어요") : null;
  let pv: React.ReactNode = null;
  if (m && !empty) pv = tab === "fax" ? <FaxPreview m={m} dateStr={W.cal.days[0][0]} /> : tab === "mail" ? <MailPreview m={m} timeTxt={whenTxt} fit /> : <SmsPreview m={m} head={whenTxt} />;
  const first = g?.has[0];
  const smsB = m && tab === "sms" ? bytes(smsText(m)) : 0;
  return (
    <>
      <div className="af-body">
      <div className="mhead af-pv-head">
        <span>
          <small>묶음</small>
          <b>{bundleLabel}</b>
        </span>
        <span>
          <small>단계</small>
          <b>{STAGE_NAMES[M.stage]}</b>
        </span>
        <span>
          <small>채널</small>
          <b>{CH[ch]}</b>
        </span>
        <span>
          <small>대상</small>
          <b>{fmt(W.chanCount(M, ch))}곳</b>
        </span>
      </div>
      <div className="af-pv-tabs" role="tablist">
        {ORDER.map((c) => {
          const k = W.chanCount(M, c);
          return (
            <button key={c} type="button" role="tab" aria-selected={tab === c} className={`${tab === c ? "on" : ""} ${c === "talk" || !k ? "off" : ""}`} onClick={() => setTab(c)}>
              {CH[c]}
              <small>{c === "talk" ? "연동 전" : `${fmt(k)}곳${c === ch ? " · 이번 발송" : ""}`}</small>
            </button>
          );
        })}
      </div>
      {!empty && groups.length > 1 && (
        <div className="af-pv-sig">
          <div className="t">
            <span>미리볼 시·군·구</span>
          </div>
          <div className="rows">
            {[...byBundle.values()].map((gs) => (
              <div key={`${gs[0].it.k}|${gs[0].it.kind}`} className="row">
                {byBundle.size > 1 && (
                  <small>
                    {W.byKey[gs[0].it.k]?.n} · {KIND_NAME[gs[0].it.kind]}
                  </small>
                )}
                {gs.map((x) => (
                  <button key={gKey(x)} type="button" className={g && gKey(x) === gKey(g) ? "on" : ""} onClick={() => setSel(gKey(x))}>
                    {x.name}
                    <em>{x.has.length}</em>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="af-pv">
        <div className={`af-pv-box ${tab}`}>{empty ? <div className="af-pv-empty">{empty}</div> : pv}</div>
        <div className="af-pv-info">
          {blanks.length > 0 && (
            <div className="af-pv-warn">
              <b>⚠ 채워지지 않은 칸이 있어요</b>
              {blanks.join(", ")} — 알림 설정에서 채운 뒤 다음으로 갈 수 있어요.
            </div>
          )}
          {!empty && (
            <>
              <div className="it">
                <small>받는 곳</small>
                <b>{first?.name ?? "—"}</b>
                {(g?.has.length ?? 0) > 1 && <em>외 {fmt((g?.has.length ?? 1) - 1)}곳</em>}
                {g && groups.length > 1 && <em>({g.name})</em>}
              </div>
              {tab === "sms" && (
                <div className="it">
                  <small>글자 수</small>
                  <b>{fmt(smsB)} bytes</b>
                  <em>{smsB > 90 ? "LMS(장문)" : "SMS"}</em>
                </div>
              )}
              {m && (
                <div className="it">
                  <small>보내는 곳</small>
                  <b>{tab === "fax" || tab === "mail" ? m.set.company : m.set.sender}</b>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      </div>
      <div className="btns af-foot">
        {blanks.length > 0 && <span className="af-pv-hint">빈칸을 채워야 다음으로 갈 수 있어요</span>}
        <button className="btn btn-ghost" onClick={W.backStep}>
          이전
        </button>
        <button className="btn btn-primary" disabled={blanks.length > 0} onClick={W.toApproveStep}>
          다음 · 최종 확인
        </button>
      </div>
    </>
  );
}

/**
 * 3 미리보기 승인·발송: 시·군·구 버튼을 누르면 그 지역 안내문을 팝업창으로 크게 띄운다 (2026-12-07).
 * 팝업에서 이전·다음 지역으로 넘겨 볼 수 있고, 본 곳은 버튼에 ✓. 오른쪽 '알림 미리보기'도 그 지역을 따라 바뀐다
 */
function ApproveStep({
  onOutputBusy,
  M,
  ch,
  items,
  sigGroups,
}: {
  onOutputBusy: (busy: boolean) => void;
  M: ModalState;
  ch: Channel;
  items: ReturnType<ReturnType<typeof useWeather>["flowItems"]>;
  sigGroups: (c: Channel) => { it: { k: string; kind: ModalState["kind"] }; name: string; has: Recipient[]; row?: { unit: boolean } }[];
}) {
  const W = useWeather();
  const tabs = sigGroups(ch).filter((g) => g.has.length && g.row?.unit);
  const PS = W.previewSel;
  const key = (g: (typeof tabs)[number]) => `${g.it.k}|${g.it.kind}|${g.name}`;
  // 처음 들어오면 첫 줄을 미리보기에 띄운다
  const first = tabs[0];
  useEffect(() => {
    if (first && !(PS && tabs.some((g) => g.it.k === PS.k && g.it.kind === PS.kind && g.name === PS.name))) W.setPreviewSel({ k: first.it.k, kind: first.it.kind, name: first.name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const many = items.length > 1;
  const n = tabs.reduce((a, g) => a + g.has.length, 0) + sigGroups(ch).filter((g) => g.has.length && !g.row?.unit).reduce((a, g) => a + g.has.length, 0);
  // 개별 발송 (2026-12-08): 시·군·구 줄마다 [미리보기] [인쇄] [발송]. 보낸 줄은 '✓ 보냄'
  const each = !!M.each;
  const sentKey = (g: (typeof tabs)[number]) => `${ch}|${g.it.k}|${g.it.kind}|${g.name}`;
  const isSent = (g: (typeof tabs)[number]) => !!M.sentUnits?.includes(sentKey(g));
  const sentN = tabs.filter(isSent).length;
  const left = tabs.filter((g) => !isSent(g)).reduce((a, g) => a + g.has.length, 0);
  // 인쇄 먼저, 발송은 따로 (2026-12-08 A안): [🖨] 버튼은 보낼 안내문을 숨은 틀에 그려 브라우저 인쇄 창만 연다('PDF로 저장'도 됨).
  // 브라우저는 인쇄 창의 '인쇄'와 '취소'를 구별해 알려 주지 않으므로, 창이 닫히면(인쇄·취소 모두) 이 화면 그대로 돌아오고 아무것도 보내지 않는다.
  // 인쇄 창을 한 번 연 줄(또는 일괄)은 버튼이 '발송'으로 바뀌고, 그 버튼을 눌러야 보낸다
  const [printing, setPrinting] = useState<{ gs: typeof tabs; after: () => void } | null>(null);
  const [printed, setPrinted] = useState<Set<string>>(() => new Set());
  const markPrinted = (k: string) => setPrinted((x) => new Set(x).add(k));
  // 문자는 인쇄하지 않는다 (2026-12-10): 문자 발송 API를 붙일 예정이라 인쇄 단계·프린터 모양 없이 [개별 발송]·[일괄 발송]이 바로 보낸다
  const canPrint = ch !== "sms";
  const ready = (k: string) => !canPrint || printed.has(k);
  useEffect(() => {
    if (!printing) return;
    const src = document.getElementById("afPrintSrc");
    if (!src) return;
    const styles = [...document.querySelectorAll("style, link[rel=stylesheet]")].map((e) => e.outerHTML).join("");
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    doc.open();
    doc.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>서울케미칼_${CH[ch]}_안내문</title>${styles}<style>@page{size:A4;margin:12mm}html,body{margin:0;background:#fff}.wx .pg{page-break-after:always;break-after:page;display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:4mm}.wx .pg:last-child{page-break-after:auto;break-after:auto}.wx .pg-h{font:700 13px Pretendard,sans-serif;color:#34445A}.wx .pg .fax{zoom:1.8;max-width:360px;width:360px;box-shadow:none}.wx .pg .phone,.wx .pg .talk{zoom:1.3;box-shadow:none}.wx .pg .mailwin{width:640px;box-shadow:none}</style></head><body><div class="wx">${src.innerHTML}</div></body></html>`,
    );
    doc.close();
    const done = () => {
      setTimeout(() => frame.remove(), 1000);
      const { after } = printing;
      setPrinting(null);
      after();
    };
    frame.onload = () =>
      void (doc.fonts?.ready ?? Promise.resolve()).then(() => {
        frame.contentWindow!.focus();
        frame.contentWindow!.print();
        done();
      });
  }, [printing, ch]);
  const nowD = new Date(W.data.now);
  const whenTxt = `${dateTxt(nowD)} ${hm(nowD)}`;
  const PrIcon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9V3h12v6" />
      <rect x="3" y="9" width="18" height="8" rx="2" />
      <path d="M6 14h12v7H6z" />
    </svg>
  );
  const DlIcon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
  /** 인쇄 창만 연다. 창이 닫히면 printKey 를 '인쇄함'으로 표시 (발송은 하지 않음) */
  const printOnly = (gs: typeof tabs, printKey: string) => (gs.length ? setPrinting({ gs, after: () => markPrinted(printKey) }) : markPrinted(printKey));
  // JPG 저장 (2026-12-10 05안): 목록 아래 저장 바. 일괄 화면은 전부, 개별 화면은 체크한 시·군·구만. 보내지는 않는다
  const [saving, setSaving] = useState<{ id: number; gs: typeof tabs; total: number } | null>(null);
  // 진행 숫자는 따로 둔다: 숨은 안내문(61장 등)을 숫자가 바뀔 때마다 다시 그리면 한 장에 1초 넘게 걸림
  const [saveDone, setSaveDone] = useState(0);
  const [saveErr, setSaveErr] = useState("");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  /** 장 수: 아파트·기타는 시·군·구 한 장, 관공서는 받는 곳 이름이 들어가 한 곳에 한 장 */
  const pageCount = (gs: typeof tabs) => gs.reduce((a, g) => a + (g.it.kind === "gov" ? g.has.length : 1), 0);
  const ymd = `${nowD.getFullYear()}${String(nowD.getMonth() + 1).padStart(2, "0")}${String(nowD.getDate()).padStart(2, "0")}`;
  const fileOf = (g: (typeof tabs)[number], to?: string) => safeName(`${g.name}_${KIND_NAME[g.it.kind]}${to ? `_${to}` : ""}_${CH[ch]}_안내문`) + ".jpg";
  const saveJpg = (gs: typeof tabs) => {
    if (!gs.length) return;
    setSaveErr("");
    setSaveDone(0);
    setSaving({ id: Date.now(), gs, total: pageCount(gs) });
  };
  useEffect(() => {
    if (!saving) return;
    let stop = false;
    void (async () => {
      try {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        await document.fonts?.ready;
        const src = document.getElementById("afJpgSrc");
        if (!src) return;
        const out: { name: string; blob: Blob }[] = [];
        for (const pg of [...src.querySelectorAll<HTMLElement>(".pg")]) {
          if (stop) return;
          out.push({ name: pg.dataset.file ?? "안내문.jpg", blob: await elementToJpg(pg.lastElementChild as HTMLElement) });
          setSaveDone(out.length);
        }
        const names = uniqueNames(out.map((o) => o.name));
        out.forEach((o, i) => (o.name = names[i]));
        if (out.length === 1) download(out[0].blob, out[0].name);
        else if (out.length) download(await makeZip(out), `서울케미칼_${CH[ch]}_안내문_${ymd}.zip`);
      } catch (e) {
        if (!stop) setSaveErr(`JPG를 만들지 못했습니다 (${e instanceof Error ? e.message : String(e)})`);
      } finally {
        if (!stop) setSaving(null);
      }
    })();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saving?.id]);
  const outputBusy = !!printing || !!saving;
  useEffect(() => {
    onOutputBusy(outputBusy);
    return () => onOutputBusy(false);
  }, [onOutputBusy, outputBusy]);
  const busy = !!M.busy || outputBusy;
  const ALL = "__all__";
  const LEFT = "__left__";
  const pv = (g: (typeof tabs)[number], to?: string) => {
    const m0 = W.messageFor(g.it.k, g.it.kind, M.stage, undefined, g.name);
    if (!m0) return null;
    const m = forRecipient(m0, to ?? g.has[0]?.name);
    return ch === "fax" ? <FaxPreview m={m} dateStr={W.cal.days[0][0]} /> : ch === "mail" ? <MailPreview m={m} timeTxt={whenTxt} /> : ch === "talk" ? <TalkPreview m={m} /> : <SmsPreview m={m} head={whenTxt} />;
  };
  // JPG로 바꿀 안내문: 저장을 누를 때 한 번만 그린다
  const jpgSrc = useMemo(
    () =>
      saving &&
      createPortal(
        // JPG로 바꿀 안내문을 화면 밖에 그린다 (.pg 하나가 그림 한 장, data-file 이 파일 이름)
        <div id="afJpgSrc" className="wx" aria-hidden="true" style={{ position: "fixed", left: -10000, top: 0, width: 900 }}>
          {saving.gs.flatMap((g) =>
            g.it.kind === "gov"
              ? g.has.map((r) => (
                  <div key={key(g) + r.id} className="pg" data-file={fileOf(g, r.name)}>
                    {pv(g, r.name)}
                  </div>
                ))
              : [
                  <div key={key(g)} className="pg" data-file={fileOf(g)}>
                    {pv(g)}
                  </div>,
                ],
          )}
        </div>,
        document.body,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saving?.id],
  );
  return (
    <>
      <div className="af-body" key={each ? "each" : "all"}>
      <div className="field">
        <label>{each ? "최종 발송 지역 — 한 곳씩 보냅니다" : "최종 발송 지역"}</label>
        {each ? (
          <div className={`af-each ${canPrint ? "pick" : ""}`}>
            {tabs.map((g) => (
              <div key={key(g)} className={`af-each-r ${isSent(g) ? "sent" : ""}`}>
                {canPrint && (
                <input
                  type="checkbox"
                  className="af-pick"
                  aria-label={`${g.name} JPG 저장에 고르기`}
                  checked={picked.has(key(g))}
                  onChange={(e) =>
                    setPicked((x) => {
                      const y = new Set(x);
                      if (e.target.checked) y.add(key(g));
                      else y.delete(key(g));
                      return y;
                    })
                  }
                />
                )}
                <span className="nm">
                  {g.name}
                  <small>
                    {many ? `${KIND_NAME[g.it.kind]} · ` : ""}
                    {g.has.length}곳
                  </small>
                </span>
                {isSent(g) ? (
                  <span className="af-sent">✓ 보냄</span>
                ) : ready(key(g)) ? (
                  <button type="button" className="btn btn-primary sm" title="이 시·군·구에 발송" disabled={busy || W.readOnly} onClick={() => void W.sendChan({ k: g.it.k, kind: g.it.kind, name: g.name })}>
                    발송
                  </button>
                ) : (
                  <button type="button" className="btn btn-ghost sm af-ico" title="이 시·군·구 안내문 인쇄 (닫으면 이 화면으로 돌아옴)" disabled={busy} onClick={() => printOnly([g], key(g))}>
                    {PrIcon}
                    인쇄
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          // 최종 확인 및 발송 (2026-12-08): 미리보기 없이 보낼 지역 목록만 (누를 수 없음)
          <div className="af-final">
            {tabs.map((g) => (
              <span key={key(g)}>
                {g.name}
                <small>
                  {many ? `${KIND_NAME[g.it.kind]} · ` : ""}
                  {g.has.length}곳
                </small>
              </span>
            ))}
          </div>
        )}
        {/* 문자는 JPG 받기 없음 (2026-12-11) */}
        {!canPrint ? null : each ? (
          <div className="af-jpg">
            <span>
              <b>{fmt(tabs.filter((g) => picked.has(key(g))).length)}곳</b> 고름 ·{" "}
              <button type="button" className="af-jpg-all" disabled={busy} onClick={() => setPicked(picked.size === tabs.length ? new Set() : new Set(tabs.map(key)))}>
                {picked.size === tabs.length ? "모두 풀기" : "전체 고르기"}
              </button>
            </span>
            <button type="button" className="btn btn-ghost sm af-ico" disabled={busy || !picked.size} onClick={() => saveJpg(tabs.filter((g) => picked.has(key(g))))}>
              {DlIcon}
              {saving ? `만드는 중… ${saveDone}/${saving.total}` : "고른 곳 JPG 받기"}
            </button>
          </div>
        ) : (
          <div className="af-jpg">
            <span>
              보낼 안내문 <b>{fmt(pageCount(tabs))}장</b> · 발송 전에 그림 파일로 보관할 수 있어요
            </span>
            <button type="button" className="btn btn-ghost sm af-ico" disabled={busy || !tabs.length} onClick={() => saveJpg(tabs)}>
              {DlIcon}
              {saving ? `만드는 중… ${saveDone}/${saving.total}` : pageCount(tabs) > 1 ? "JPG 모두 받기 (ZIP)" : "JPG 받기"}
            </button>
          </div>
        )}
        {saveErr && <div className="af-jpg-err">{saveErr}</div>}
      </div>
      </div>
      <div className="btns af-foot">
        {each ? (
          <>
            <button className="btn btn-ghost" onClick={() => W.setModal({ ...M, each: false })} disabled={!!M.busy}>
              ‹ 이전
            </button>
            {sentN > 0 && left > 0 && (
              ready(LEFT) ? (
                <button className="btn btn-ghost" disabled={busy || W.readOnly} onClick={() => void W.sendChan()}>
                  {M.busy ? "보내는 중…" : `남은 ${fmt(left)}곳 일괄 발송`}
                </button>
              ) : (
                <button className="btn btn-ghost af-ico" disabled={busy} onClick={() => printOnly(tabs.filter((g) => !isSent(g)), LEFT)}>
                  {PrIcon}
                  남은 {fmt(left)}곳 인쇄
                </button>
              )
            )}
            <button className="btn btn-primary" disabled={busy} onClick={W.finishChan}>
              완료
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-ghost" onClick={W.backStep} disabled={busy}>
              ‹ 이전
            </button>
            {/* 🖨 개별 발송: 시·군·구 목록을 연다 (줄마다 [🖨 인쇄] → 창을 닫으면 [발송]) · 🖨 일괄 발송: 전체 인쇄 창 → 창을 닫으면 버튼이 '일괄 발송'(발송) */}
            <button className={`btn btn-ghost ${canPrint ? "af-ico" : ""}`} disabled={busy || !tabs.length || W.readOnly} onClick={() => W.setModal({ ...M, each: true })}>
              {canPrint && PrIcon}
              개별 발송
            </button>
            {ready(ALL) ? (
              <button className="btn btn-primary" disabled={busy || !n || W.readOnly} onClick={() => void W.sendChan()}>
                {M.busy ? "보내는 중…" : "일괄 발송"}
              </button>
            ) : (
              <button className="btn btn-primary af-ico" title="전체 안내문 인쇄 (닫으면 이 화면으로 돌아옴)" disabled={busy || !n} onClick={() => printOnly(tabs, ALL)}>
                {PrIcon}
                일괄 발송
              </button>
            )}
          </>
        )}
      </div>
      {printing &&
        createPortal(
          <div id="afPrintSrc" aria-hidden="true" style={{ position: "fixed", left: -10000, top: 0, width: 900 }}>
            {printing.gs.map((g) =>
              // 관공서는 받는 곳 이름이 들어가 한 곳에 한 장 (2026-12-10)
              g.it.kind === "gov" ? (
                g.has.map((r) => (
                  <div key={key(g) + r.id} className="pg">
                    <div className="pg-h">
                      {g.name} · {KIND_NAME[g.it.kind]} · {CH[ch]} 안내문 · {r.name}
                    </div>
                    {pv(g, r.name)}
                  </div>
                ))
              ) : (
                <div key={key(g)} className="pg">
                  <div className="pg-h">
                    {g.name} · {KIND_NAME[g.it.kind]} · {CH[ch]} 안내문 ({g.has.length}곳)
                  </div>
                  {pv(g)}
                </div>
              ),
            )}
          </div>,
          document.body,
        )}
      {jpgSrc}
    </>
  );
}
