"use client";

import { useEffect, useRef, useState } from "react";
import { slotLevel, tmLabel, warnName, type Level, type SnowWarn } from "@/lib/weather/engine";
import { fmt, lvText } from "@/lib/weather/forecast";
import { CODE, KOREA, LOFF } from "@/lib/weather/korea-map";
import { Flake } from "./previews";
import { useWeather } from "./store";

const LVC = ["#F3F5F8", "#B9D3F4", "#4A86DC", "#0B2A66"]; // weather.css의 --lv0~3과 같은 값 (지역 타일 등)
/**
 * 지도 색 (팀 기준 2026-12-04): 눈 강수확률 60~69% 옅은 파랑 → 70% 이상 진한 파랑 → 대설 특보 남색. 60% 미만은 색 없음.
 * 단계(0~3)는 알림 설정의 기준(내부 알림 60% · 발송 준비 70%)을 따른다. 지역 타일과 같은 색(LVC)
 */
const shade = (lv: number) => ({ fill: LVC[lv], dark: lv >= 2 });
/** 지도 좌표(korea-map.ts와 같은 투영). 독도 = 동도·서도 가운데, 울릉도 = 섬 가운데 */
/**
 * 지도 그림 손질 (그림에서만. 지역 판단·예보·수신처는 그대로, 2026-12-04):
 * - 서쪽 먼 섬(인천 백령·대청 쪽, 전남 가거·흑산 쪽)은 그리지 않는다
 * - 울릉도·독도는 실제 위치(동해 먼 곳) 대신 남해 쪽 빈 자리(ISLE_AT)에 모아 그린다
 */
const ULL_FROM = { x: 545.2, y: 182.6 }; // 원래 울릉도 가운데
const ISLE_AT = { x: 318, y: 560 }; // 옮겨 그릴 울릉도 가운데
const ULL_MOVE = { dx: ISLE_AT.x - ULL_FROM.x, dy: ISLE_AT.y - ULL_FROM.y };
const subBox = (p: string) => {
  const n = [...p.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((a) => [+a[1], +a[2]]);
  return { x0: Math.min(...n.map((a) => a[0])), x1: Math.max(...n.map((a) => a[0])) };
};
const SHAPES = KOREA.f.map((f) => {
  const keep: string[] = [],
    moved: string[] = [];
  for (const sp of f.d.split("Z").filter((x) => x.trim())) {
    const b = subBox(sp);
    if ((f.c === "23" && b.x1 < 70) || (f.c === "36" && b.x1 < 120)) continue; // 서쪽 먼 섬
    if (f.c === "37" && b.x0 > 500) moved.push(sp + "Z"); // 울릉도
    else keep.push(sp + "Z");
  }
  return { ...f, d: keep.join(""), moved: moved.join("") };
});
const ULL_D = SHAPES.find((f) => f.c === "37")?.moved ?? "";
const DOKDO = { x: ISLE_AT.x + 40, y: ISLE_AT.y + 12 };
/** 강설 기간 안에서 눈 강수확률이 가장 높은 반나절 칸 (같으면 앞쪽) */
const peakSlot = (cells: { p: number }[], ev: { start: number; end: number }) => {
  let best = ev.start;
  for (let i = ev.start; i <= ev.end; i++) if (cells[i] && cells[i].p > cells[best].p) best = i;
  return best;
};
/** 단계 문구를 보일지: 내부 알림(60%)·발송 준비(70%)는 보이지 않게 함(색으로 구분). 없음·대설 특보만 글자로 */
const showsLv = (l: number) => l !== 1 && l !== 2;
const ULLEUNG = ISLE_AT;

/** 대설 특보 배지: 대설주의보 / 대설경보 (해제는 별도 표시) */
export function WarnBadge({ w }: { w: SnowWarn | null }) {
  if (!w) return null;
  if (w.status === "off")
    return (
      <span className="wbadge off" title={`기상청 대설 특보 해제 · ${tmLabel(w.issuedAt)} 발표`}>
        특보 해제
      </span>
    );
  return (
    <span className={`wbadge ${w.level}`} title={`기상청 ${warnName(w)} · ${tmLabel(w.issuedAt)} 발표`}>
      {warnName(w)}
    </span>
  );
}

/** 강설 예보 지도 카드: 시간대 이동 · 재생 · 7일 타임라인 · 지도 · 선택 지역 상세 */
/** summary: 지도 카드 위쪽에 놓는 숫자 칩 줄 (강설 예보 알림 화면이 넘겨줌) */
export function MapCard({ summary }: { summary?: React.ReactNode } = {}) {
  const W = useWeather();
  const { regions, byKey, rules, cal, win } = W;
  // 처음 보는 시간대는 오늘(지금이 오후면 오늘 오후). ‹ ›·날짜 달력·재생·7일 보기로 바꾼다
  const todaySlot = (new Date(W.data.now).getUTCHours() + 9) % 24 >= 12 ? 1 : 0;
  const [slot, setSlot] = useState(todaySlot);
  // 처음(날짜를 아직 안 옮김)에는 지도 색을 3일·7일 중 가장 높은 단계로 칠해 상세 창·알림과 맞춘다.
  // ‹ ›·달력·재생·7일 보기로 날짜를 옮기면 그 시간대로 칠한다
  const [moved, setMoved] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const ymdIso = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
  /** 달력에서 고른 날짜로 이동 (오전·오후는 지금 보던 그대로) */
  const pickDate = (iso: string) => {
    const di = cal.days.findIndex((d) => ymdIso(d[3]) === iso);
    if (di < 0) return;
    setPlaying(false);
    setMoved(true);
    setSlot(di * 2 + (slot % 2));
  };
  const [playing, setPlaying] = useState(false);
  const [timeline, setTimeline] = useState(false);
  const [tip, setTip] = useState<{ k: string; x: number; y: number; w: number; h: number } | null>(null);
  // 지역 알림창: 지도에서 지역을 누르면 지도를 흐리게 하고 가운데에 띄운다. ✕·바깥 클릭·Esc로 닫는다 (처음에는 닫힌 상태)
  const [detailOpen, setDetailOpen] = useState(false);
  const openRegion = (k: string) => {
    W.select(k);
    setTip(null);
    setDetailOpen(true);
  };
  const closeDetail = () => setDetailOpen(false);
  useEffect(() => {
    if (!detailOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDetailOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailOpen]);

  // 재생: 0칸부터 13칸까지 0.85초마다 넘기고, 끝나면 처음으로 돌아간다.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (slot >= 13) {
        setPlaying(false);
        setMoved(false);
        setSlot(todaySlot);
      } else setSlot(slot + 1);
    }, 850);
    return () => clearTimeout(t);
  }, [playing, slot, todaySlot]);

  const stop = () => setPlaying(false);
  const step = (d: number) => {
    stop();
    setMoved(true);
    setSlot((s) => Math.max(0, Math.min(13, s + d)));
  };
  const play = () => {
    if (playing) return stop();
    setTimeline(true);
    setMoved(true);
    setSlot(0);
    setPlaying(true);
  };

  const out = slot >= win;
  const lvAt = (k: string, i: number) => slotLevel(byKey[k].cells[i], rules, byKey[k].warn);
  const span = Array.from({ length: win }, (_, i) => i); // 3일=6칸, 7일=14칸
  /** 지금 칠하는 단계·예보 칸: 처음은 기간 중 가장 높은 것, 날짜를 옮기면 그 시간대 */
  const lvNow = (k: string): Level => (moved ? lvAt(k, slot) : (Math.max(0, ...span.map((i) => lvAt(k, i))) as Level));
  const cellNow = (k: string) => (moved ? byKey[k].cells[slot] : span.map((i) => byKey[k].cells[i]).reduce((a, c) => (c.p > a.p ? c : a)));
  const shadeOf = (k: string) => shade(lvNow(k));
  const counts = Array.from({ length: 14 }, (_, i) => regions.filter((r) => lvAt(r.k, i) >= 2).length);
  const mx = Math.max(1, ...counts);
  const midSlot = regions.some((r) => r.cells[slot].src === "mid");
  const slotTxt = cal.slotLabel(slot);

  // 선택 지역을 맨 위에 그려 테두리가 가려지지 않게 한다.
  const shapes = [...SHAPES].sort((a, b) => Number(CODE[a.c] === W.sel) - Number(CODE[b.c] === W.sel));
  const tipReg = tip ? byKey[tip.k] : null;
  const tipCell = tipReg ? cellNow(tipReg.k) : undefined;

  return (
    <div className="card">
      {/* 제목 줄: 왼쪽 '강설 예보 지도'(가장 크게) · 가운데 ‹ 보는 시간 › · 오른쪽 7일 재생 / 7일 보기 */}
      <div className="card-h km-head">
        <div className="km-title">
          <h2>강설 예보 지도</h2>
        </div>
        <div className="km-time">
          <button className="km-rnd" aria-label="이전 시간대" disabled={slot === 0} onClick={() => step(-1)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          {/* 날짜를 누르면 달력이 열려 7일 안에서 날짜를 고른다 */}
          <button
            type="button"
            className="km-date"
            id="slotLbl"
            title="날짜를 눌러 달력에서 고르기"
            onClick={() => {
              const el = dateRef.current;
              if (!el) return;
              try {
                el.showPicker();
              } catch {
                el.focus();
              }
            }}
          >
            {slotTxt}
          </button>
          <input
            ref={dateRef}
            type="date"
            className="km-date-in"
            aria-label="날짜 고르기"
            tabIndex={-1}
            min={ymdIso(cal.days[0][3])}
            max={ymdIso(cal.days[cal.days.length - 1][3])}
            value={ymdIso(cal.days[slot >> 1][3])}
            onChange={(e) => pickDate(e.target.value)}
          />
          <button className="km-rnd" aria-label="다음 시간대" disabled={slot === 13} onClick={() => step(1)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        <div className="km-ctrl">
          {/* 7일 재생은 '7일 보기'를 펼쳤을 때만 보인다 */}
          {timeline && (
            <button className={`km-play ${playing ? "on" : ""}`} id="kmPlay" title="7일 예보를 차례로 재생" onClick={play}>
              <i>
                {playing ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                )}
              </i>
              {playing ? `재생 중 ${slot + 1}/14` : "7일 재생"}
            </button>
          )}
          <button
            className={`km-link ${timeline ? "on" : ""}`}
            id="kmToggle"
            aria-expanded={timeline}
            onClick={() => {
              // 7일 보기를 접으면 재생 버튼도 사라지므로 재생 중이면 멈춘다
              if (timeline) stop();
              setTimeline(!timeline);
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
              <path d="M3.5 10h17M8 3v4M16 3v4" />
            </svg>
            7일 보기
            <svg className="tgl" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>
      <div className="km-sum">
        {summary}
        {/* 지도 색 설명 (래퍼런스 e4_legend: 칩 줄 끝에 색 네모 + 짧은 글자). 자세한 뜻은 마우스를 올리면 보인다 */}
        <span className="km-legend">
          {/* 눈 강수확률 60~69% → 70% 이상 → 대설 특보 (옅은 파랑 → 진한 파랑 → 남색) */}
          {[
            [LVC[1], `${rules.pop1}~${rules.pop2 - 1}%`, `내부 알림: 눈 강수확률 ${rules.pop1}~${rules.pop2 - 1}%`],
            [LVC[2], `${rules.pop2}% 이상`, `발송 준비: 눈 강수확률 ${rules.pop2}% 이상`],
            [LVC[3], "대설 특보", "대설 특보: 기상청 특보 (확률과 관계없이 발송 준비)"],
          ].map(([bg, label, t]) => (
            <span key={label} title={t}>
              <i style={{ background: bg }} />
              {label}
            </span>
          ))}
        </span>
      </div>

      <div className={`km-collapse ${timeline ? "open" : ""}`} id="kmCollapse">
        <div className="km-collapse-in">
          <div className="km-strip" id="kmStrip">
            {cal.days.map((d, di) => (
              <div className="km-day" key={di}>
                <div className={`dl2 ${di === 0 ? "today" : ""}`}>
                  {d[0]} {d[1]}
                </div>
                <div className="pair">
                  {[0, 1].map((h) => {
                    const i = di * 2 + h,
                      c = counts[i];
                    return (
                      <button
                        key={h}
                        className={`slot ${i === slot ? "on" : ""} ${i >= win ? "out" : ""}`}
                        title={`${cal.slotLabel(i)} · 발송 준비 ${c}개 시·도`}
                        onClick={() => {
                          stop();
                          setMoved(true);
                          setSlot(i);
                        }}
                      >
                        <span className="c">{c || ""}</span>
                        <span className="fill" style={{ height: `${(c / mx) * 62}%` }} />
                        <span className={`h ${c ? "" : "z"}`}>{h ? "오후" : "오전"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card-b">
        <div className="kmtop" id="km">
          <div className={`km-map ${out ? "dim" : ""} ${detailOpen ? "ov-open" : ""}`} id="kmMap">
            <svg id="kmSvg" viewBox="85 58 380 556" role="img" aria-label="대한민국 시·도별 강설 예보 지도 (울릉도·독도 포함)">
              <g>
                {/* 독도(경북 울릉군): 지도 자료에 없어 따로 그린다. 위치는 제주·울릉도 경계로 맞춘 같은 투영식으로 계산 (동도 131.87°E 37.24°N) */}
                <circle
                  className={`isle ${W.sel === "gyeongbuk" ? "sel" : ""}`}
                  cx={DOKDO.x}
                  cy={DOKDO.y}
                  r="2.6"
                  fill={shadeOf("gyeongbuk").fill}
                  onClick={() => openRegion("gyeongbuk")}
                  onMouseMove={(ev) => {
                    const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                    setTip({ k: "gyeongbuk", x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                  }}
                  onMouseLeave={() => setTip(null)}
                >
                  <title>독도 (경북 울릉군)</title>
                </circle>
                {/* 옮겨 그린 울릉도 (경북) */}
                <path
                  className={`prov ${W.sel === "gyeongbuk" ? "sel" : ""}`}
                  d={ULL_D}
                  transform={`translate(${ULL_MOVE.dx} ${ULL_MOVE.dy})`}
                  fill={shadeOf("gyeongbuk").fill}
                  onClick={() => openRegion("gyeongbuk")}
                  onMouseMove={(ev) => {
                    const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                    setTip({ k: "gyeongbuk", x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                  }}
                  onMouseLeave={() => setTip(null)}
                />
                {shapes.map((f) => {
                  const k = CODE[f.c];
                  return (
                    <path
                      key={f.c}
                      className={`prov ${k === W.sel ? "sel" : ""}`}
                      d={f.d}
                      fill={shadeOf(k).fill}
                      onClick={() => openRegion(k)}
                      onMouseMove={(ev) => {
                        const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                        setTip({ k, x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height });
                      }}
                      onMouseLeave={() => setTip(null)}
                    />
                  );
                })}
              </g>
              <g>
                {KOREA.f.map((f) => {
                  const k = CODE[f.c],
                    o = LOFF[k] || [0, 0],
                    lx = +(f.x + o[0]).toFixed(1),
                    ly = +(f.y + o[1]).toFixed(1);
                  const c = cellNow(k),
                    l = lvNow(k),
                    outside = !!o[2];
                  return (
                    <g key={f.c}>
                      {outside && (
                        <>
                          <line className="lead" x1={f.x} y1={f.y} x2={lx} y2={ly - 4} />
                          <circle className="dot" cx={f.x} cy={f.y} r="2.2" />
                        </>
                      )}
                      <text className={`lbl ${shadeOf(k).dark && !outside ? "inv" : ""}`} x={lx} y={ly} textAnchor="middle">
                        <tspan className="n" x={lx}>
                          {byKey[k].n}
                        </tspan>
                        <tspan className="p" x={lx} dy="14">
                          {l === 3 ? "특보" : c.p >= 60 ? c.p + "%" : ""}
                        </tspan>
                      </text>
                    </g>
                  );
                })}
                {/* 섬 이름: 울릉도는 경북 경계 자료 안에 있고, 독도는 위에서 따로 그린 점 */}
                <text className="lbl isl" x={ULLEUNG.x} y={ULLEUNG.y + 17} textAnchor="middle">
                  <tspan className="n">울릉도</tspan>
                </text>
                <text className="lbl isl" x={DOKDO.x} y={DOKDO.y + 16} textAnchor="middle">
                  <tspan className="n">독도</tspan>
                </text>
              </g>
            </svg>
            {/* '발송 준비 n개 시·도 · 대설 특보 n곳' 칩은 뺐다(팀 요청). 72시간 밖·권역 예보 구간 안내만 남김 */}
            {(out || midSlot) && (
              <div className="km-slotbig" id="kmBig">
                <em>{out ? "3일 범위 밖 · 7일 보기에서 알림 대상" : "권역 예보(중기예보) 구간"}</em>
              </div>
            )}
            <div
              className="km-tip"
              id="kmTip"
              // 말풍선 폭(약 230px)만큼 오른쪽 끝에서 안쪽으로 밀어 지도 밖으로 나가지 않게 한다
              // 아래쪽 절반이면 말풍선을 마우스 위에 띄워 지도 아래로 잘리지 않게 한다 (제주 등)
              style={
                tip
                  ? { opacity: 1, left: Math.max(8, Math.min(tip.x + 14, tip.w - 238)), ...(tip.y > tip.h / 2 ? { bottom: tip.h - tip.y + 14 } : { top: tip.y + 14 }) }
                  : { opacity: 0 }
              }
            >
              {tipReg && tipCell && (
                <>
                  <b>{tipReg.n}</b>
                  {/* 내부 알림(60%)·발송 준비(70%) 문구는 빼고 없음·대설 특보만 */}
                  {!showsLv(lvNow(tipReg.k)) ? "" : ` · ${lvText(lvNow(tipReg.k), rules)}`}
                  <br />
                  {moved ? slotTxt : cal.slotLabel(Math.max(0, tipReg.cells.indexOf(tipCell)))}{" "}
                  {tipCell.p ? `눈 강수확률 ${tipCell.p}%` : tipCell.pAll ? `강수확률 ${tipCell.pAll}% (눈 아님)` : "강수 없음"}
                  {tipCell.sno ? ` · 신적설 ${tipCell.sno}` : ""}
                  {tipCell.src === "mid" ? " · 권역 예보" : ""}
                  {tipReg.info.ev && tipReg.info.ev.peak > 0 && (
                    <>
                      <br />
                      강설 예보 {cal.halfShort(tipReg.info.ev.start)} → {cal.halfShort(tipReg.info.ev.end)} · 최대 {tipReg.info.ev.peak}% (
                      {cal.halfShort(peakSlot(tipReg.cells, tipReg.info.ev))})
                    </>
                  )}
                  {tipReg.warn && (
                    <>
                      <br />
                      기상청 {tipReg.warn.status === "on" ? warnName(tipReg.warn) : "대설 특보 해제"} · {tmLabel(tipReg.warn.issuedAt)} 발표
                    </>
                  )}
                  <br />
                  {/* 실제로 보낼 곳 수(켜진 시·군·구 · 연락처 있음 · 수신거부 제외) = 지역 알림창의 '알림 대상'과 같은 값 */}
                  알림 대상 {fmt(W.remainOf(tipReg.k))}곳
                </>
              )}
            </div>
            {detailOpen && (
              <>
                <div className="km-scrim" onClick={closeDetail} aria-hidden="true" />
                <RegionDetail onClose={closeDetail} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RegionDetail({ onClose }: { onClose: () => void }) {
  const W = useWeather();
  const r = W.byKey[W.sel],
    inf = r.info;
  // 알림 대상 = 아직 승인 안 한 보낼 곳 (묶음 발송의 '알림 대상'과 같은 값). 이미 승인한 곳은 '승인 완료'로 따로 보인다
  const ra = W.remainOf(r.k, "apt"),
    rg = W.remainOf(r.k, "gov"),
    re = W.remainOf(r.k, "etc"),
    dn = W.doneOf(r.k);
  const drill = (
    <button className="btn btn-ghost drill" onClick={() => W.openDrawer(r.k)}>
      수신처 보기
    </button>
  );
  if (!inf.ev)
    return (
      <div className="detail km-ov" id="detail" role="dialog" aria-label="지역 알림">
        <button type="button" className="x km-ov-x" aria-label="닫기" title="닫기 (Esc)" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="dh">
          <b>{r.n}</b>
          <span className="dh-r">
            {showsLv(inf.max) && r.warn?.status !== "on" && <span className={`badge b${inf.max}`}>{lvText(inf.max, W.rules)}</span>}
            <WarnBadge w={r.warn} />
          </span>
        </div>
        <div className="empty">강설 예보가 없습니다.</div>
        {drill}
      </div>
    );
  const ev = inf.ev;
  return (
    <div className="detail km-ov" id="detail" role="dialog" aria-label="지역 알림">
      <button type="button" className="x km-ov-x" aria-label="닫기" title="닫기 (Esc)" onClick={onClose}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <div className="dh">
        <b>{r.n}</b>
        {/* 배지는 하나만: 특보(대설주의보·대설경보)가 발령 중이면 그 배지만, 아니면 단계 배지(대설 특보) */}
        {showsLv(inf.max) && r.warn?.status !== "on" && (
          <span className={`badge b${inf.max}`}>
            {inf.max === 3 && <Flake color="#fff" size={11} />}
            {lvText(inf.max, W.rules)}
          </span>
        )}
        {/* 특보 배지는 이름 줄 오른쪽에 (창 높이를 서울과 같게 하려고 따로 줄을 쓰지 않음) */}
        <span className="dh-r">
          <WarnBadge w={r.warn} />
        </span>
      </div>
      <dl className="dl">
        <dt>강설 기간</dt>
        <dd>
          {W.cal.halfShort(ev.start)} → {W.cal.halfShort(ev.end)}
        </dd>
        <dt>눈 강수확률</dt>
        {/* 60% 이상이면 '알림 대상'과 같은 파란색 */}
        {/* 다가오는 강설 기간 중 최댓값과 그 시점. 지도 위에서 고른 시간대 값은 말풍선에 나온다 */}
        <dd style={ev.peak && ev.peak >= 60 ? { color: "var(--blue)" } : undefined} title="강설 기간 중 가장 높은 눈 강수확률과 그 시점">
          {ev.peak ? `${ev.peak}%` : "—"}
        </dd>
        <dt>기상청 신적설</dt>
        <dd>{ev.sno ?? "—"}</dd>
        {ev.mid && (
          <>
            <dt>예보 단위</dt>
            <dd>권역 예보 포함</dd>
          </>
        )}
        <dt>알림 대상</dt>
        <dd style={{ color: "var(--blue)" }} title={`아직 승인 안 한 보낼 곳 · 아파트 ${fmt(ra)} · 관공서 ${fmt(rg)} · 기타 ${fmt(re)}`}>
          {fmt(ra + rg + re)}곳
        </dd>
        {dn > 0 && (
          <>
            <dt>승인 완료</dt>
            <dd title="이미 승인해 보낸(보내는 중인) 곳">{fmt(dn)}곳</dd>
          </>
        )}
      </dl>
      {drill}
    </div>
  );
}
