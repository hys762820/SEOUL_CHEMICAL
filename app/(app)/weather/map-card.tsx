"use client";

import { useEffect, useState } from "react";
import { slotLevel, tmLabel, warnName, type SnowWarn } from "@/lib/weather/engine";
import { fmt, lvText } from "@/lib/weather/forecast";
import { CODE, KOREA, LOFF } from "@/lib/weather/korea-map";
import { Flake } from "./previews";
import { useWeather } from "./store";

const LVC = ["#F3F5F8", "#B9D3F4", "#4A86DC", "#0B2A66"]; // weather.css의 --lv0~3과 같은 값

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
  const [slot, setSlot] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [timeline, setTimeline] = useState(false);
  const [tip, setTip] = useState<{ k: string; x: number; y: number; w: number } | null>(null);

  // 재생: 0칸부터 13칸까지 0.85초마다 넘기고, 끝나면 처음으로 돌아간다.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (slot >= 13) {
        setPlaying(false);
        setSlot(0);
      } else setSlot(slot + 1);
    }, 850);
    return () => clearTimeout(t);
  }, [playing, slot]);

  const stop = () => setPlaying(false);
  const step = (d: number) => {
    stop();
    setSlot((s) => Math.max(0, Math.min(13, s + d)));
  };
  const play = () => {
    if (playing) return stop();
    setTimeline(true);
    setSlot(0);
    setPlaying(true);
  };

  const out = slot >= win;
  const lvAt = (k: string, i: number) => slotLevel(byKey[k].cells[i], rules, byKey[k].warn);
  const evCount = regions.filter((r) => lvAt(r.k, slot) >= 2).length;
  const warnCount = regions.filter((r) => r.warn?.status === "on").length;
  const counts = Array.from({ length: 14 }, (_, i) => regions.filter((r) => lvAt(r.k, i) >= 2).length);
  const mx = Math.max(1, ...counts);
  const midSlot = regions.some((r) => r.cells[slot].src === "mid");

  // 선택 지역을 맨 위에 그려 테두리가 가려지지 않게 한다.
  const shapes = [...KOREA.f].sort((a, b) => Number(CODE[a.c] === W.sel) - Number(CODE[b.c] === W.sel));
  const tipReg = tip ? byKey[tip.k] : null;
  const tipCell = tipReg?.cells[slot];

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
          <b id="slotLbl">{cal.slotLabel(slot)}</b>
          <button className="km-rnd" aria-label="다음 시간대" disabled={slot === 13} onClick={() => step(1)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        <div className="km-ctrl">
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
          <button className={`km-link ${timeline ? "on" : ""}`} id="kmToggle" aria-expanded={timeline} onClick={() => setTimeline((o) => !o)}>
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
          {[
            ["var(--lv0)", "없음", "눈 예보 없음"],
            ["var(--lv1)", `${rules.pop1}%`, `내부 알림: 눈 강수확률 ${rules.pop1}% 이상 (직원 팝업만)`],
            ["var(--lv2)", `${rules.pop2}%`, `발송 준비: 눈 강수확률 ${rules.pop2}% 이상 (담당자 승인 후 고객 안내)`],
            ["var(--lv3)", "특보", "대설 특보: 기상청 특보 (확률과 관계없이 발송 준비)"],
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
          <div className={`km-map ${out ? "dim" : ""}`} id="kmMap">
            <svg id="kmSvg" viewBox="100 52 390 556" role="img" aria-label="대한민국 시·도별 강설 예보 지도">
              <g>
                {shapes.map((f) => {
                  const k = CODE[f.c];
                  return (
                    <path
                      key={f.c}
                      className={`prov ${k === W.sel ? "sel" : ""}`}
                      d={f.d}
                      fill={LVC[lvAt(k, slot)]}
                      onClick={() => W.select(k)}
                      onMouseMove={(ev) => {
                        const box = (ev.currentTarget.ownerSVGElement?.parentElement ?? ev.currentTarget).getBoundingClientRect();
                        setTip({ k, x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width });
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
                  const c = byKey[k].cells[slot],
                    l = lvAt(k, slot),
                    outside = !!o[2];
                  return (
                    <g key={f.c}>
                      {outside && (
                        <>
                          <line className="lead" x1={f.x} y1={f.y} x2={lx} y2={ly - 4} />
                          <circle className="dot" cx={f.x} cy={f.y} r="2.2" />
                        </>
                      )}
                      <text className={`lbl ${l === 3 && !outside ? "inv" : ""}`} x={lx} y={ly} textAnchor="middle">
                        <tspan className="n" x={lx}>
                          {byKey[k].n}
                        </tspan>
                        <tspan className="p" x={lx} dy="14">
                          {l === 3 ? "특보" : c.p >= 30 ? c.p + "%" : ""}
                        </tspan>
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="km-slotbig" id="kmBig">
              <span className="kb-chip">
                발송 준비 <b>{evCount}</b>개 시·도 · 대설 특보 <b>{warnCount}</b>곳
              </span>
              {(out || midSlot) && (
                <>
                  <br />
                  <em>{out ? "72시간 범위 밖 · 7일 보기에서 알림 대상" : "권역 예보(중기예보) 구간"}</em>
                </>
              )}
            </div>
            <div
              className="km-tip"
              id="kmTip"
              // 말풍선 폭(약 230px)만큼 오른쪽 끝에서 안쪽으로 밀어 지도 밖으로 나가지 않게 한다
              style={tip ? { opacity: 1, left: Math.max(8, Math.min(tip.x + 14, tip.w - 238)), top: tip.y + 14 } : { opacity: 0 }}
            >
              {tipReg && tipCell && (
                <>
                  <b>{tipReg.n}</b> · {lvText(lvAt(tipReg.k, slot), rules)}
                  <br />
                  {cal.slotLabel(slot)} {tipCell.p ? `눈 강수확률 ${tipCell.p}%` : tipCell.pAll ? `강수확률 ${tipCell.pAll}% (눈 아님)` : "강수 없음"}
                  {tipCell.sno ? ` · 신적설 ${tipCell.sno}` : ""}
                  {tipCell.src === "mid" ? " · 권역 예보" : ""}
                  {tipReg.warn && (
                    <>
                      <br />
                      기상청 {tipReg.warn.status === "on" ? warnName(tipReg.warn) : "대설 특보 해제"} · {tmLabel(tipReg.warn.issuedAt)} 발표
                    </>
                  )}
                  <br />
                  수신처 아파트 {fmt(W.target(tipReg.k, "apt").all.length)} · 관공서 {fmt(W.target(tipReg.k, "gov").all.length)}
                </>
              )}
            </div>
            <RegionDetail />
          </div>
        </div>
      </div>
    </div>
  );
}

function RegionDetail() {
  const W = useWeather();
  const r = W.byKey[W.sel],
    inf = r.info;
  const ta = W.target(r.k, "apt"),
    tg = W.target(r.k, "gov");
  const drill = (
    <button className="btn btn-ghost drill" onClick={() => W.openDrawer(r.k)}>
      수신처 보기
    </button>
  );
  if (!inf.ev)
    return (
      <div className="detail km-ov" id="detail">
        <div className="dh">
          <b>{r.n}</b>
          <span className={`badge b${inf.max}`}>{lvText(inf.max, W.rules)}</span>
        </div>
        <WarnBadge w={r.warn} />
        <div className="empty">
          {W.win === 6 ? "72시간" : "7일"} 안에 발송 준비 단계의 눈 예보가 없습니다.
          {inf.max === 1 ? (
            <>
              <br />눈 강수확률 최고 {inf.maxP}% — <b>내부 확인 단계</b>입니다. {W.rules.pop2}% 이상이 되면 안내 일정이 생깁니다.
            </>
          ) : (
            <>
              <br />
              고객 안내를 보내지 않습니다.
            </>
          )}
        </div>
        {W.win === 6 && (
          <button className="btn btn-ghost" onClick={() => W.setWin(14)}>
            7일 예보 보기
          </button>
        )}
        {drill}
      </div>
    );
  const ev = inf.ev;
  return (
    <div className="detail km-ov" id="detail">
      <div className="dh">
        <b>{r.n}</b>
        <span className={`badge b${inf.max}`}>
          {inf.max === 3 && <Flake color="#fff" size={11} />}
          {lvText(inf.max, W.rules)}
        </span>
      </div>
      <WarnBadge w={r.warn} />
      <dl className="dl">
        <dt>강설 기간</dt>
        <dd>
          {W.cal.halfShort(ev.start)} → {W.cal.halfShort(ev.end)}
        </dd>
        <dt>눈 강수확률</dt>
        <dd>{ev.peak ? `최대 ${ev.peak}%` : "—"}</dd>
        <dt>기상청 신적설</dt>
        <dd>{ev.sno ?? "—"}</dd>
        {ev.mid && (
          <>
            <dt>예보 단위</dt>
            <dd>권역 예보 포함</dd>
          </>
        )}
        <dt>알림 대상</dt>
        <dd
          style={{ color: "var(--blue)" }}
          title={`아파트 관리실 ${fmt(ta.list.length)} · 관공서 ${fmt(tg.list.length)}${ta.optout + tg.optout ? ` · 수신거부 제외 ${fmt(ta.optout + tg.optout)}` : ""}`}
        >
          {fmt(ta.list.length + tg.list.length)}곳
        </dd>
      </dl>
      {drill}
    </div>
  );
}
