"use client";

import { Fragment, useState } from "react";
import { dateTxt, fmt, hm, REGION_NAME, STAGE_NAMES, whenTxt } from "@/lib/weather/forecast";
import { batches, jobTime, type Batch } from "@/lib/weather/history";
import { CH, KIND_NAME, type Channel, type JobRow } from "@/lib/weather/types";
import { useWeather } from "../store";

const PER = 8;
const HTABS = [
  ["all", "전체"],
  ["scheduled", "예약 대기"],
  ["sent", "발송 완료"],
  ["canceled", "취소·실패"],
] as const;
type Tab = (typeof HTABS)[number][0];
const ST_NAME: Record<JobRow["status"], string> = { scheduled: "예약", sent: "발송 완료", canceled: "취소", failed: "실패" };

/** '예보 확인 → 발송 준비 완료' 걸린 분 (알림이 처음 뜬 시각 → 승인 시각). 측정용 */
const leadMin = (j: JobRow) => (j.alertFirstSeenAt ? Math.max(0, Math.round((new Date(j.approvedAt).getTime() - new Date(j.alertFirstSeenAt).getTime()) / 60e3)) : null);

/** 발송 이력 · 예약 관리 */
export function HistoryView() {
  const W = useWeather();
  const [tab, setTab] = useState<Tab>("all");
  const [reg, setReg] = useState("");
  const [stage, setStage] = useState("");
  const [ch, setCh] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Set<string>>(() => new Set());

  const H = W.live.jobs;
  const retried = new Set(H.filter((j) => j.retryOf).map((j) => j.retryOf!));
  const inTab = (h: JobRow, k: Tab) => k === "all" || h.status === k || (k === "canceled" && h.status === "failed");
  const filtered = H.filter(
    (h) => inTab(h, tab) && (!reg || h.regionKey === reg) && (!stage || h.stage === Number(stage)) && (!ch || h.channels.includes(ch as Channel)) && (!kind || h.kind === kind),
  ).sort((a, b) => jobTime(b).localeCompare(jobTime(a)));
  const sent = H.filter((h) => h.status === "sent"),
    sched = H.filter((h) => h.status === "scheduled");
  const tot = sent.reduce((a, h) => a + h.ok + h.fail, 0),
    ok = sent.reduce((a, h) => a + h.ok, 0),
    fail = tot - ok;
  const leads = H.map(leadMin).filter((x): x is number => x !== null);
  const avgLead = leads.length ? Math.round(leads.reduce((a, b) => a + b, 0) / leads.length) : null;
  const cnt = (k: Tab) => batches(H.filter((h) => inTab(h, k)), W.order, retried).length;

  const B = batches(filtered, W.order, retried),
    pages = Math.max(1, Math.ceil(B.length / PER)),
    pg = Math.min(page, pages);
  const view = B.slice((pg - 1) * PER, pg * PER);
  const from = B.length ? (pg - 1) * PER + 1 : 0,
    to = Math.min(B.length, pg * PER);

  const name = (x: JobRow) => `${KIND_NAME[x.kind]} · ${REGION_NAME[x.regionKey] ?? x.regionKey}`;
  const resCell = (x: JobRow | Batch) => {
    const st = "status" in x ? x.status : x.st;
    const edited = "editedAt" in x && x.editedAt;
    if (st === "scheduled") return <span className="badge st-next">예약됨{edited ? " · 수정됨" : ""}</span>;
    if (st === "canceled") return <span className="badge st-sched">취소됨</span>;
    const n = x.ok + x.fail,
      r = n ? (x.ok / n) * 100 : 0;
    return (
      <div className="rate">
        <span className="rbar">
          <i style={{ width: `${r}%` }} />
        </span>
        <b>{n ? r.toFixed(1) + "%" : "—"}</b>
        {!!x.fail && <span className="failtxt">실패 {fmt(x.fail)}</span>}
        {st === "failed" && <span className="failtxt">발송 실패</span>}
      </div>
    );
  };
  const itemAct = (x: JobRow, label?: string) => {
    if (W.readOnly) return null;
    if (x.status === "scheduled")
      return (
        <>
          <button className="mini" onClick={() => W.openEdit(x)}>
            수정
          </button>
          <button className="mini danger" onClick={() => W.cancelJobs([x.id])}>
            취소
          </button>
        </>
      );
    if (x.status === "sent" && x.fail && !retried.has(x.id))
      return (
        <button className="mini" onClick={() => W.resendJobs([x.id])}>
          {label ?? "재발송"}
        </button>
      );
    return retried.has(x.id) ? <span className="mut2">재발송 예약됨</span> : null;
  };
  const batchAct = (b: Batch) => {
    if (b.items.length === 1) return itemAct(b.items[0], `실패 ${fmt(b.fail)}곳 재발송`);
    if (W.readOnly) return null;
    if (b.st === "scheduled")
      return (
        <button className="mini danger" onClick={() => W.cancelJobs(b.items.map((x) => x.id))}>
          회차 전체 취소
        </button>
      );
    if (b.toResend.length)
      return (
        <button className="mini" onClick={() => W.resendJobs(b.toResend.map((x) => x.id))}>
          실패 {fmt(b.toResend.reduce((a, x) => a + x.fail, 0))}곳 재발송
        </button>
      );
    return null;
  };

  const exportCsv = () => {
    const csv = [
      ["발송(예약)일시", "유형", "지역", "포함 시·군·구", "단계", "채널", "대상", "수신거부 제외", "상태", "성공", "실패", "승인자", "승인 시각", "알림 처음 뜬 시각", "알림→승인(분)", "예보 발표", "샘플"],
      ...filtered.map((x) => [
        whenTxt(new Date(jobTime(x))),
        KIND_NAME[x.kind],
        REGION_NAME[x.regionKey] ?? x.regionKey,
        x.sigungu.join(" "),
        STAGE_NAMES[x.stage],
        x.channels.map((c) => CH[c]).join("+"),
        x.targetCount,
        x.optoutCount,
        ST_NAME[x.status],
        x.status === "sent" || x.status === "failed" ? x.ok : "",
        x.status === "sent" || x.status === "failed" ? x.fail : "",
        x.approvedBy,
        whenTxt(new Date(x.approvedAt)),
        x.alertFirstSeenAt ? whenTxt(new Date(x.alertFirstSeenAt)) : "",
        leadMin(x) ?? "",
        x.issuedAt,
        x.isSample ? "샘플 예보" : "",
      ]),
    ]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = "서울케미칼_강설알림_발송이력.csv";
    a.click();
    W.toast(`${filtered.length}건을 CSV로 내보냈습니다`);
  };

  const sel = (value: string, onChange: (v: string) => void, opts: [string, string][]) => (
    <select
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
        setPage(1);
      }}
    >
      {opts.map(([k, l]) => (
        <option key={k} value={k}>
          {l}
        </option>
      ))}
    </select>
  );
  const today = dateTxt(new Date(W.data.now));

  return (
    <section>
      <div className="pagehead">
        <div>
          <div className="crumb">
            <span className="p1">1순위</span>기상 알림 · 발송 기록
          </div>
          <h1>발송 이력 · 예약 관리</h1>
          <p>
            최근 120일 승인·발송 기록입니다. {W.data.realSend ? "" : "모든 발송은 모의 발송입니다. "}
            {W.sample ? "‘샘플로 보기’에서 승인한 건은 ‘샘플’로 표시됩니다." : ""}
          </p>
        </div>
      </div>
      <div className="card">
        <div className="card-h">
          <div>
            <h2>발송 이력 · 예약 관리</h2>
            <div className="sub">묶음(유형 · 시·도)별 승인 건 · 회차로 묶어 보기</div>
          </div>
          <button className="btn btn-ghost" id="hCsv" onClick={exportCsv}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
            </svg>
            CSV 내보내기
          </button>
        </div>
        <div className="card-b">
          <div className="hstats" id="hStats">
            <div className="hs amber">
              <small>예약 대기</small>
              <b>
                {sched.length}
                <em>건</em>
              </b>
            </div>
            <div className="hs">
              <small>발송 완료</small>
              <b>
                {sent.length}
                <em>건</em>
              </b>
            </div>
            <div className="hs">
              <small>평균 성공률 · 실패</small>
              <b>
                {tot ? ((ok / tot) * 100).toFixed(1) : "—"}
                <em>% · {fmt(fail)}</em>
              </b>
            </div>
            <div className="hs" title="내부 알림이 처음 뜬 시각부터 승인까지 (성공 기준 30분 → 10분 측정용)">
              <small>알림→승인 평균</small>
              <b>
                {avgLead ?? "—"}
                <em>분</em>
              </b>
            </div>
          </div>
          <div className="htools">
            <div className="seg" id="hTabs">
              {HTABS.map(([k, l]) => (
                <button
                  key={k}
                  className={tab === k ? "on" : ""}
                  onClick={() => {
                    setTab(k);
                    setPage(1);
                  }}
                >
                  {l} <span className="tc">{cnt(k)}</span>
                </button>
              ))}
            </div>
            <div className="hfilters">
              {sel(kind, setKind, [["", "전체 유형"], ["apt", "아파트"], ["gov", "관공서"]])}
              {sel(reg, setReg, [["", "전체 지역"], ...W.regions.map((r): [string, string] => [r.k, r.n])])}
              {sel(stage, setStage, [["", "전체 단계"], ...Object.entries(STAGE_NAMES)])}
              {sel(ch, setCh, [["", "전체 채널"], ...Object.entries(CH)])}
            </div>
          </div>
          <div className="hist-wrap">
            <table className="hist" id="hist">
              <thead>
                <tr>
                  <th style={{ width: 28 }} />
                  <th style={{ width: 150 }}>발송 일시</th>
                  <th>단계</th>
                  <th>묶음</th>
                  <th>채널</th>
                  <th className="r">대상</th>
                  <th style={{ width: 200 }}>결과</th>
                  <th>승인자</th>
                  <th className="r">관리</th>
                </tr>
              </thead>
              <tbody>
                {view.map((b) => {
                  const multi = b.items.length > 1,
                    isOpen = open.has(b.key);
                  const names = b.items.map(name);
                  const at = new Date(b.at);
                  const x0 = b.items[0];
                  return (
                    <Fragment key={b.key}>
                      <tr
                        className={`brow tg ${isOpen ? "open" : ""} ${b.st === "canceled" ? "cx" : ""}`}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("button")) return;
                          const o = new Set(open);
                          if (o.has(b.key)) o.delete(b.key);
                          else o.add(b.key);
                          setOpen(o);
                        }}
                      >
                        <td>
                          <span className="chev2">›</span>
                        </td>
                        <td className="when">
                          <b>{dateTxt(at)}</b> {hm(at)}
                          {dateTxt(at) === today && (
                            <>
                              {" "}
                              <span className="tdy2">오늘</span>
                            </>
                          )}
                        </td>
                        <td>
                          {STAGE_NAMES[b.s]}
                          {b.retry && <span className="mut2"> · 재발송</span>}
                          {x0.isSample && <span className="cnt2">샘플</span>}
                        </td>
                        <td className="regs">
                          {names.length > 2 ? (
                            <>
                              {names.slice(0, 2).join(" / ")} <span className="more2">외 {names.length - 2}</span>
                            </>
                          ) : (
                            names.join(" / ")
                          )}
                          {multi && <span className="cnt2">{b.items.length}개 묶음</span>}
                        </td>
                        <td>
                          {[...new Set(b.items.flatMap((x) => x.channels))].map((c) => (
                            <span key={c} className="chtag">
                              {CH[c]}
                            </span>
                          ))}
                        </td>
                        <td className="r">{fmt(b.n)}곳</td>
                        <td>{resCell(b.items.length === 1 ? x0 : b)}</td>
                        <td className="mut2">{[...new Set(b.items.map((x) => x.approvedBy))].join(", ")}</td>
                        <td className="r act">{batchAct(b)}</td>
                      </tr>
                      {isOpen &&
                        b.items.map((x) => (
                          <tr key={x.id} className={`sub ${x.status === "canceled" ? "cx" : ""}`}>
                            <td />
                            <td className="mut2">승인 {whenTxt(new Date(x.approvedAt))}</td>
                            <td className="mut2">{leadMin(x) !== null ? `알림→승인 ${leadMin(x)}분` : "└"}</td>
                            <td style={{ whiteSpace: "normal" }}>
                              <b>{name(x)}</b>
                              <div className="mut2">
                                시·군·구 {x.sigungu.length}곳: {x.sigungu.join(", ")}
                                {x.optoutCount ? ` · 수신거부 ${x.optoutCount}곳 제외` : ""}
                                {x.excludedIds.length ? ` · 개별 제외 ${x.excludedIds.length}곳` : ""}
                              </div>
                            </td>
                            <td>
                              {x.channels.map((c) => (
                                <span key={c} className="chtag">
                                  {CH[c]}
                                </span>
                              ))}
                            </td>
                            <td className="r">{fmt(x.targetCount)}곳</td>
                            <td>{resCell(x)}</td>
                            <td className="mut2">{x.approvedBy}</td>
                            <td className="r act">{multi ? itemAct(x) : null}</td>
                          </tr>
                        ))}
                    </Fragment>
                  );
                })}
                {!view.length && (
                  <tr>
                    <td colSpan={9} className="empty" style={{ textAlign: "center", padding: 28 }}>
                      {W.readOnly ? "저장소에 연결되지 않아 이력을 볼 수 없습니다" : "조건에 맞는 이력이 없습니다"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hpager" id="hPager">
            <span>
              발송 회차 {B.length}회 중 {from}–{to} · 묶음별 {filtered.length}건
            </span>
            <div>
              <button className="pg" disabled={pg <= 1} onClick={() => setPage(pg - 1)}>
                ‹
              </button>
              {Array.from({ length: pages }, (_, i) => i + 1).map((i) => (
                <button key={i} className={`pg ${i === pg ? "on" : ""}`} onClick={() => setPage(i)}>
                  {i}
                </button>
              ))}
              <button className="pg" disabled={pg >= pages} onClick={() => setPage(pg + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
