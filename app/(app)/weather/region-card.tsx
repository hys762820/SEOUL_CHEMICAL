"use client";

import { forwardRef } from "react";
import { fmt, lvText, STAGE_NAMES, STAGE_SHORT } from "@/lib/weather/forecast";
import { bundleKey, splitBundle, type BundleKey } from "@/lib/weather/recipients";
import { KIND_NAME, KINDS, type StageId } from "@/lib/weather/types";
import { Flake } from "./previews";
import { useWeather, type RegionView } from "./store";


/** 지역별 강설 예보: 시·도 타일 + 묶음 발송 */
export const RegionCard = forwardRef<HTMLDivElement, { pulse: number }>(function RegionCard({ pulse }, bundleRef) {
  const W = useWeather();
  const { regions, rules } = W;

  const subOf = (r: RegionView) => {
    const f = r.info;
    if (r.warn?.status === "on") return f.ev ? `${W.cal.halfShort(f.ev.start)} 시작 · 특보` : "대설 특보";
    return f.ev ? `${W.cal.halfShort(f.ev.start)} 시작 · ${f.ev.peak}%` : f.max === 1 ? `강설 확률 ${f.maxP}%` : "—";
  };
  const shown = regions.filter((r) => r.info.max >= 1).sort((a, b) => a.info.max - b.info.max);
  const bundlesOf = (k: string) => KINDS.filter((kd) => W.active(k, kd)).map((kd) => bundleKey(kd, k));
  const togglePick = (k: string) => {
    const p = new Set(W.pick),
      bs = bundlesOf(k);
    const all = bs.every((b) => p.has(b));
    bs.forEach((b) => (all ? p.delete(b) : p.add(b)));
    W.setPick(p);
    W.setTodayMode(false);
  };

  return (
    <div className="card col-12">
      {/* 제목을 왼쪽 칸 안에 두어 오른쪽 묶음 발송 상자가 제목 높이부터 범례 줄까지 같은 높이가 되게 한다 */}
      <div className="card-b tilewrap tw-full">
        <div>
          <div className="card-h tw-head">
            <div>
              <h2 className="sec-title">지역별 강설 예보</h2>
              <div className="sub" id="mapSub">
                시·도별 요약 · 선택하면 지도·상세·안내 문구가 함께 바뀝니다
              </div>
            </div>
          </div>
          {/* 60% 이상(내부 알림·발송 준비·대설 특보) 지역만, 내부 알림(60%) → 발송 준비(70%) → 대설 특보 순 (같은 단계는 원래 지역 순) */}
          {!shown.length && <div className="empty tiles-empty">지금 {rules.pop1}% 이상 눈 예보가 있는 지역이 없습니다.</div>}
          <div className="tiles" id="tiles">
            {shown.map((r) => {
              const l = r.info.max,
                bs = bundlesOf(r.k),
                pk = bs.length > 0 && bs.every((b) => W.pick.has(b));
              return (
                <div
                  key={r.k}
                  role="button"
                  tabIndex={0}
                  className={`tile l${l} ${W.sel === r.k ? "sel" : ""} ${pk ? "picked" : ""}`}
                  style={{ cursor: "pointer" }}
                  onClick={() => W.select(r.k)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && W.select(r.k)}
                >
                  {bs.length > 0 && (
                    <span
                      className={`tpick ${pk ? "on" : ""}`}
                      role="checkbox"
                      aria-checked={pk}
                      title={pk ? "묶음 발송에서 빼기" : "묶음 발송에 담기 (아파트·관공서)"}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePick(r.k);
                      }}
                    />
                  )}
                  <span className="t-top">
                    <span className="t-name">{r.n}</span>
                    {/* 내부 알림(60%)·발송 준비(70%) 문구는 보이지 않게 함 (색으로 구분). 대설 특보 문구만 남김 */}
                    {l === 3 && <span className="t-state">{r.warn ? (r.warn.level === "warning" ? "대설경보" : "대설주의보") : lvText(l, rules)}</span>}
                  </span>
                  <span className="t-sub">{subOf(r)}</span>
                  {l === 3 && (
                    <span className="flake">
                      <Flake color="#fff" size={13} />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {/* 범례: 강설 예보 지도와 같은 모양·문구 (60~69% / 70% 이상 / 대설 특보) */}
          <div className="km-legend tiles-legend">
            <span title={`내부 알림: 눈 강수확률 ${rules.pop1}~${rules.pop2 - 1}%`}>
              <i style={{ background: "var(--lv1)" }} />
              {rules.pop1}~{rules.pop2 - 1}%
            </span>
            <span title={`발송 준비: 눈 강수확률 ${rules.pop2}% 이상`}>
              <i style={{ background: "var(--lv2)" }} />
              {rules.pop2}% 이상
            </span>
            <span title="대설 특보: 기상청 특보 (확률과 관계없이 발송 준비)">
              <i style={{ background: "var(--lv3)" }} />
              대설 특보
            </span>
          </div>
        </div>
        <Bundle ref={bundleRef} pulse={pulse} />
      </div>
    </div>
  );
});

const Bundle = forwardRef<HTMLDivElement, { pulse: number }>(function Bundle({ pulse }, ref) {
  const W = useWeather();
  const all: BundleKey[] = W.regions.flatMap((r) => KINDS.filter((kd) => W.active(r.k, kd)).map((kd) => bundleKey(kd, r.k)));
  const today = W.pendingToday();
  const todayKeys = today.map((p) => bundleKey(p.kind, p.k));
  const BQ: Record<"all" | "warn" | "today", BundleKey[]> = {
    all,
    warn: all.filter((b) => W.byKey[splitBundle(b).k].warn?.status === "on"),
    today: todayKeys,
  };
  // 범위 밖으로 나간 묶음은 고른 목록에서 뺀 것으로 본다. 순서: 시·도 순 → 아파트 → 관공서
  const picks = all.filter((b) => W.pick.has(b)).sort((a, b) => {
    const A = splitBundle(a),
      B = splitBundle(b);
    return W.order[A.k] - W.order[B.k] || KINDS.indexOf(A.kind) - KINDS.indexOf(B.kind);
  });
  const stageOf = (b: BundleKey): StageId => {
    if (W.todayMode) {
      const t = today.find((p) => bundleKey(p.kind, p.k) === b);
      if (t) return t.stage;
    }
    return W.bstage;
  };
  const items = picks.map((b) => ({ ...splitBundle(b), stage: stageOf(b) }));
  const todo = items.filter((it) => !W.isDone(it.k, it.kind, it.stage));
  const done = items.length - todo.length;
  const tot = todo.reduce((a, it) => a + W.target(it.k, it.kind).list.length, 0);
  const wn = new Set(todo.filter((it) => W.byKey[it.k].warn?.status === "on").map((it) => it.k)).size;

  const quick = (k: keyof typeof BQ) => {
    W.setPick(new Set(BQ[k]));
    W.setTodayMode(k === "today");
  };
  const go = () => W.openApprove(todo, `묶음 발송 · ${W.todayMode ? "오늘 승인 대기" : STAGE_NAMES[W.bstage]}`);

  return (
    // key를 바꿔 다시 그리면 강조 애니메이션이 한 번 더 돈다
    <div className={`bundle ${pulse ? "pulse" : ""}`} key={`bundle-${pulse}`} ref={ref} id="bundle">
      <div className="bd-h">
        <b className="sec-title">묶음 발송</b>
        <span>묶음 = 수신처 유형 · 시·도. 타일 ○로 고르면 승인 창이 묶음마다 하나씩 차례로 뜹니다</span>
      </div>
      <div className="bd-quick" id="bdQuick">
        {(
          [
            ["all", "발송 준비 전체"],
            ["warn", "대설 특보 지역"],
            ["today", "오늘 승인 대기"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`chip ${k === "today" && W.todayMode ? "on" : ""}`} disabled={!BQ[k].length} onClick={() => quick(k)}>
            {l}
            <em>{BQ[k].length}</em>
          </button>
        ))}
        {picks.length > 0 && (
          <button className="chip ghost" onClick={() => W.setPick(new Set())}>
            선택 해제
          </button>
        )}
      </div>
      <div className="bd-body" id="bdBody">
        {!picks.length ? (
          <div className="bd-empty">
            <div className="bd-ill">
              <i />
              <i className="on" />
              <i className="on" />
              <i />
            </div>
            <b>선택한 묶음이 없습니다</b>
            <span>
              발송 준비 지역 타일의 ○를 누르거나
              <br />위 빠른 선택으로 한 번에 담아 보세요.
            </span>
          </div>
        ) : (
          <>
            <div className="bd-chips">
              {items.map((it) => {
                const r = W.byKey[it.k];
                return (
                  <span key={it.kind + it.k} className={`bchip l${Math.max(2, r.info.max)} ${W.isDone(it.k, it.kind, it.stage) ? "done" : ""}`}>
                    {KIND_NAME[it.kind]} · {r.n}
                    {W.todayMode && <small style={{ marginLeft: 4, opacity: 0.8 }}>{STAGE_SHORT[it.stage]}</small>}
                    <button
                      aria-label={`${KIND_NAME[it.kind]} ${r.n} 빼기`}
                      onClick={() => {
                        const p = new Set(W.pick);
                        p.delete(bundleKey(it.kind, it.k));
                        W.setPick(p);
                      }}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            <div className="bd-sum">
              <div>
                <small>보낼 묶음</small>
                <b>
                  {todo.length}
                  <em>개</em>
                </b>
              </div>
              <div>
                <small>알림 대상</small>
                <b>
                  {fmt(tot)}
                  <em>곳</em>
                </b>
              </div>
              <div>
                <small>대설 특보</small>
                <b>
                  {wn}
                  <em>개 시·도</em>
                </b>
              </div>
            </div>
            {done > 0 && <div className="hint h-info">이미 승인된 {done}개 묶음은 빠집니다.</div>}
            <button className="btn btn-primary bd-go" disabled={!todo.length || W.readOnly} onClick={go}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
              </svg>
              {todo.length ? `${todo.length}개 묶음 차례로 승인` : "보낼 묶음 없음"}
            </button>
          </>
        )}
      </div>
    </div>
  );
});
