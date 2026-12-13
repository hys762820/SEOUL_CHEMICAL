"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { dateTxt, fmt, hm, REGION_NAME, STAGE_NAMES, whenTxt } from "@/lib/weather/forecast";
import { batches, jobTime, type Batch } from "@/lib/weather/history";
import { formatDate, formatDateTime } from "@/lib/shared/date-format";
import { TAB_LIST, tabClass } from "@/lib/shared/tab-style";
import { CH, KIND_NAME, type Channel, type JobRow } from "@/lib/weather/types";
import { SampleToggle } from "../status-bar";
import { useWeather } from "../store";
import { Pager } from "../pager";
import { historyXlsxAction } from "../actions";

const PER = 8;
const HTABS = [
  ["all", "전체"],
  ["sent", "발송 완료"],
  ["canceled", "취소·실패"],
] as const;
type Tab = (typeof HTABS)[number][0];
const ST_NAME: Record<JobRow["status"], string> = { scheduled: "예약", sent: "발송 완료", canceled: "취소", failed: "실패", skipped: "안 보냄" };

/** '예보 확인 → 발송 준비 완료' 걸린 분 (알림이 처음 뜬 시각 → 승인 시각). 측정용 */
const leadMin = (j: JobRow) => (j.alertFirstSeenAt ? Math.max(0, Math.round((new Date(j.approvedAt).getTime() - new Date(j.alertFirstSeenAt).getTime()) / 60e3)) : null);

/** 발송 이력 */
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
  // 취소된 재발송은 재발송하지 않은 것으로 본다 (다시 재발송할 수 있게)
  const retried = new Set(H.filter((j) => j.retryOf && j.status !== "canceled").map((j) => j.retryOf!));
  const inTab = (h: JobRow, k: Tab) => k === "all" || h.status === k || (k === "canceled" && h.status === "failed");
  const filtered = H.filter(
    (h) => inTab(h, tab) && (!reg || h.regionKey === reg) && (!stage || h.stage === Number(stage)) && (!ch || h.channels.includes(ch as Channel)) && (!kind || h.kind === kind),
  ).sort((a, b) => jobTime(b).localeCompare(jobTime(a)));
  const sent = H.filter((h) => h.status === "sent");
  const cnt = (k: Tab) => batches(H.filter((h) => inTab(h, k)), W.order, retried).length;

  const B = batches(filtered, W.order, retried),
    pages = Math.max(1, Math.ceil(B.length / PER)),
    pg = Math.min(page, pages);
  const view = B.slice((pg - 1) * PER, pg * PER);

  const name = (x: JobRow) => `${KIND_NAME[x.kind]} · ${REGION_NAME[x.regionKey] ?? x.regionKey}`;
  const resCell = (x: JobRow | Batch) => {
    const st = "status" in x ? x.status : x.st;
    const edited = "editedAt" in x && x.editedAt;
    if (st === "scheduled") return <span className="badge st-next">예약됨{edited ? " · 수정됨" : ""}</span>;
    if (st === "canceled") return <span className="badge st-sched">취소됨</span>;
    // 승인 창 '이 채널은 안 보냄' (2026-12-12): 보낸 것으로 세지 않는다
    if (st === "skipped") return <span className="badge st-skip">안 보냄</span>;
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
    // '안 보냄' 취소: 그 채널이 다시 '다음 차례'가 되고 묶음이 묶음 발송에 돌아온다
    if (x.status === "skipped")
      return (
        <button className="mini danger" onClick={() => W.undoSkips([x.id])}>
          취소
        </button>
      );
    if ((x.status === "sent" || x.status === "failed") && x.fail && !retried.has(x.id))
      return (
        <button className="mini" onClick={() => W.resendJobs([x.id])}>
          {label ?? "재발송"}
        </button>
      );
    return retried.has(x.id) ? <span className="mut2">재발송함</span> : null;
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
    if (b.st === "skipped")
      return (
        <button className="mini danger" onClick={() => W.undoSkips(b.items.map((x) => x.id))}>
          안 보냄 전체 취소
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

  // 내보내기 (2026-12-08): '내보내기 ▾' 아래 엑셀 · CSV. 두 파일 모두 같은 줄(지금 거른 목록)
  const [expOpen, setExpOpen] = useState(false);
  const [expBusy, setExpBusy] = useState(false);
  const expRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!expOpen) return;
    const close = (e: MouseEvent) => !expRef.current?.contains(e.target as Node) && setExpOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setExpOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [expOpen]);
  const exportRows = (): (string | number)[][] => [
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
    ];
  const download = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const exportCsv = () => {
    setExpOpen(false);
    const csv = exportRows()
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    download(new Blob(["﻿" + csv], { type: "text/csv" }), "서울케미칼_강설알림_발송이력.csv");
    W.toast(`${filtered.length}건을 CSV로 내보냈습니다`);
  };
  const exportXlsx = async () => {
    setExpOpen(false);
    setExpBusy(true);
    try {
      const r = await historyXlsxAction(exportRows());
      if (!("b64" in r)) return W.toast(r.msg);
      const bin = atob(r.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      download(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "서울케미칼_강설알림_발송이력.xlsx");
      W.toast(`${filtered.length}건을 엑셀로 내보냈습니다`);
    } finally {
      setExpBusy(false);
    }
  };

  // 필터 창: 버튼을 누르면 펼치고, 바깥을 누르거나 Esc 로 닫는다
  const [fltOpen, setFltOpen] = useState(false);
  const fltRef = useRef<HTMLDivElement>(null);
  const fltN = [kind, reg, stage, ch].filter(Boolean).length;
  useEffect(() => {
    if (!fltOpen) return;
    const close = (e: MouseEvent) => !fltRef.current?.contains(e.target as Node) && setFltOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFltOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [fltOpen]);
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
          <h1>발송 이력</h1>
        </div>
        <div className="head-actions">
          <SampleToggle />
        </div>
      </div>
      <div className="card">
        {/* 상자 안 제목 줄은 뺐다. CSV 내보내기는 '발송 완료' 칸과 같은 줄 오른쪽에 두어 표를 위로 올린다 */}
        <div className="card-b" style={{ paddingTop: 20 }}>
          <div className="hstats" id="hStats">
            <div className="hs">
              <small>발송 완료</small>
              <b>
                {sent.length}
                <em>건</em>
              </b>
            </div>
            <div style={{ justifySelf: "end", alignSelf: "start" }}>
              <span className="umenu-w hexp" ref={expRef}>
                <button className="btn btn-ghost" id="hExport" aria-haspopup="menu" aria-expanded={expOpen} disabled={expBusy} onClick={() => setExpOpen((o) => !o)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
                  </svg>
                  {expBusy ? "만드는 중…" : "내보내기"}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                {expOpen && (
                  <div className="umenu" role="menu">
                    <button role="menuitem" onClick={exportXlsx}>
                      엑셀 <small>.xlsx</small>
                    </button>
                    <button role="menuitem" onClick={exportCsv}>
                      CSV <small>.csv</small>
                    </button>
                  </div>
                )}
              </span>
            </div>
          </div>
          <div className="htools">
            <div className={`${TAB_LIST} htabs`} id="hTabs" role="tablist" aria-label="발송 상태">
              {HTABS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  className={`team-tab ${tabClass(tab === k)}`}
                  onClick={() => {
                    setTab(k);
                    setPage(1);
                  }}
                >
                  {l} <span>{cnt(k)}</span>
                </button>
              ))}
            </div>
            {/* 유형·지역·단계·채널 고르기를 '필터' 버튼 하나로 합쳤다 (2026-12-08). 고른 개수가 버튼에 붙는다 */}
            <div className="hfilters" ref={fltRef}>
              <button
                type="button"
                className={`btn btn-ghost hf-btn ${fltN ? "on" : ""}`}
                aria-haspopup="dialog"
                aria-expanded={fltOpen}
                onClick={() => setFltOpen((o) => !o)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 5h18l-7 8v6l-4-2v-4z" />
                </svg>
                필터
                {fltN > 0 && <i className="hf-n">{fltN}</i>}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              {fltOpen && (
                <div className="hf-pop" role="dialog" aria-label="필터">
                  <b className="hf-t">필터</b>
                  <label>
                    <span>유형</span>
                    {sel(kind, setKind, [["", "전체 유형"], ["apt", "아파트"], ["gov", "관공서"], ["etc", "기타"]])}
                  </label>
                  <label>
                    <span>지역</span>
                    {sel(reg, setReg, [["", "전체 지역"], ...W.regions.map((r): [string, string] => [r.k, r.n])])}
                  </label>
                  <label>
                    <span>단계</span>
                    {sel(stage, setStage, [["", "전체 단계"], ...Object.entries(STAGE_NAMES)])}
                  </label>
                  <label>
                    <span>채널</span>
                    {sel(ch, setCh, [["", "전체 채널"], ...Object.entries(CH)])}
                  </label>
                  <div className="hf-f">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={!fltN}
                      onClick={() => {
                        setKind("");
                        setReg("");
                        setStage("");
                        setCh("");
                        setPage(1);
                      }}
                    >
                      초기화
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => setFltOpen(false)}>
                      닫기
                    </button>
                  </div>
                </div>
              )}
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
                          <b>{formatDate(at)}</b> {hm(at)}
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
                            <td className="mut2">승인 {formatDateTime(x.approvedAt)}</td>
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
          <Pager page={pg} pages={pages} onPage={setPage} />
        </div>
      </div>
    </section>
  );
}
