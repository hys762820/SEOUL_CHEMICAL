"use client";

import { forwardRef, useSyncExternalStore } from "react";
import { fmt, lvText, STAGE_NAMES, STAGE_SHORT } from "@/lib/weather/forecast";
import { bundleKey, splitBundle, type BundleKey } from "@/lib/weather/recipients";
import { KIND_NAME, KINDS, type StageId } from "@/lib/weather/types";
import { Flake } from "./previews";
import { useWeather, type RegionView } from "./store";

/**
 * 지역별 강설 예보 보기 방식 (2안, 2026-12-05): A = 확률 막대 목록, B = 직사각형 타일(초반 모양).
 * 고른 방식은 이 브라우저에 기억한다 (서버 그림은 늘 A)
 */
const VIEW_KEY = "wx-region-view";
type RcView = "A" | "B";
const subscribeView = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(VIEW_KEY, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(VIEW_KEY, cb);
  };
};
const readView = (): RcView => (localStorage.getItem(VIEW_KEY) === "B" ? "B" : "A");
const saveView = (v: RcView) => {
  localStorage.setItem(VIEW_KEY, v);
  window.dispatchEvent(new Event(VIEW_KEY));
};

/** 지역별 강설 예보: 시·도 타일 + 묶음 발송. summary: 제목 줄 오른쪽 숫자 칩 (강설 예보 알림 화면이 넘겨줌) */
export const RegionCard = forwardRef<HTMLDivElement, { pulse: number; summary?: React.ReactNode }>(function RegionCard({ pulse, summary }, bundleRef) {
  const W = useWeather();
  const { regions, rules } = W;
  const mode = useSyncExternalStore(subscribeView, readView, (): RcView => "A");
  // B(타일)의 아래 줄: 시작 시각 · 확률 (특보면 '특보')
  const subOf = (r: RegionView) => {
    const f = r.info;
    if (r.warn?.status === "on") {
      const wn = r.warn.level === "warning" ? "대설경보" : "대설주의보";
      return f.ev ? `${W.cal.halfShort(f.ev.start)} 시작 · ${wn}` : wn;
    }
    return f.ev ? `${W.cal.halfShort(f.ev.start)} 시작 · ${f.ev.peak}%` : f.max === 1 ? `강설 확률 ${f.maxP}%` : "—";
  };

  // 시작 시각: 발송 준비 구간이 있으면 그 시작, 없으면(60~69%) 처음으로 내부 알림 기준을 넘는 때
  const startOf = (r: RegionView) => {
    if (r.info.ev) return W.cal.halfShort(r.info.ev.start);
    const i = r.cells.findIndex((c) => c.p >= rules.pop1);
    return i >= 0 ? W.cal.halfShort(i) : "";
  };
  // 60% 이상 지역만, 높은 순(대설 특보 → 확률 높은 순, 같으면 원래 지역 순)
  const shown = regions
    .filter((r) => r.info.max >= 1)
    .sort((a, b) => b.info.max - a.info.max || b.info.maxP - a.info.maxP || W.order[a.k] - W.order[b.k]);
  // 담을 수 있는 묶음 = 보낼 곳이 있고 아직 승인 안 한 묶음 (모두 승인된 지역은 ○가 없다)
  const bundlesOf = (k: string) => KINDS.filter((kd) => W.sendable(k, kd) && !W.isDone(k, kd, W.bstage)).map((kd) => bundleKey(kd, k));
  // ○ 표시와 묶음 칩이 늘 같게: 이 지역 묶음이 하나라도 담겨 있으면 ○는 체크, 누르면 이 지역 묶음을 모두 뺀다.
  // (예전에는 '모두 담겼을 때만' 체크라, 오늘 승인 대기로 관공서·기타만 담긴 서울이 ○는 빈 채 칩에 보였다 — 2026-12-04 수정)
  const pickedIn = (k: string) => bundlesOf(k).some((b) => W.pick.has(b)); // 칩에 보이는 묶음과 같은 기준
  const togglePick = (k: string) => {
    const p = new Set(W.pick);
    if (pickedIn(k)) KINDS.forEach((kd) => p.delete(bundleKey(kd, k)));
    else bundlesOf(k).forEach((b) => p.add(b));
    W.setPick(p);
    W.setTodayMode(false);
  };

  // 위쪽 '강설 예보 지도(7) · 알림 미리보기(5)'와 같은 7:5 카드 두 개로 나눈다.
  // 그래서 묶음 발송 카드의 왼쪽 경계·제목이 알림 미리보기 카드와 같은 열에 서고, 두 제목 모두 카드 위 테두리에서 같은 높이다 (2026-12-05)
  return (
    <>
      <div className="card col-7 rc-card">
        <div className="card-h">
          <div>
            <h2 className="sec-title">
              <span className="wx-no">2</span>지역별 강설 예보
            </h2>
          </div>
          {/* 2안: A 막대형 / B 타일형 아이콘 버튼 */}
          <div className="rc-view" role="group" aria-label="보기 방식">
            <button type="button" className={mode === "A" ? "on" : ""} aria-pressed={mode === "A"} title="A 막대형" onClick={() => saveView("A")}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h11M4 18h7" />
              </svg>
            </button>
            <button type="button" className={mode === "B" ? "on" : ""} aria-pressed={mode === "B"} title="B 타일형" onClick={() => saveView("B")}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="3" y="4" width="8" height="7" rx="1.5" />
                <rect x="13" y="4" width="8" height="7" rx="1.5" />
                <rect x="3" y="13" width="8" height="7" rx="1.5" />
                <rect x="13" y="13" width="8" height="7" rx="1.5" />
              </svg>
            </button>
          </div>
          {summary && <div className="rc-sum">{summary}</div>}
        </div>
        <div className="card-b">
          {!shown.length && <div className="empty tiles-empty">지금 {rules.pop1}% 이상 눈 예보가 있는 지역이 없습니다.</div>}
          {/* 확률 막대 순위표(2단): 지역마다 한 줄, 막대 길이 = 눈 강수확률(특보는 꽉 참). 많아지면 이 상자 안에서만 스크롤 */}
          {mode === "B" && (
            // B 타일형 (초반 모양): 지역 색 타일 · 특보 이름 · 시작 시각 · 확률 · ○로 묶음 담기. 순서는 A와 같다
            <div className="tiles rc-tiles" id="tiles">
              {shown.map((r) => {
                const l = r.info.max,
                  bs = bundlesOf(r.k),
                  pk = bs.length > 0 && pickedIn(r.k);
                return (
                  <div
                    key={r.k}
                    role="button"
                    tabIndex={0}
                    // 특보 타일 (2026-12-09 09안): 흰 바탕 + 왼쪽 남색 띠 + 경보·주의보 점. 막대형 한 줄과 같은 모양
                    className={`tile l${l} ${l === 3 && r.warn ? "t-warn" : ""} ${W.sel === r.k ? "sel" : ""} ${pk ? "picked" : ""}`}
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
                      <span className="t-name">
                        {r.n}
                        {/* 지역 이름 옆 알림 대상 수는 피드백으로 뺐다 (2026-12-09): 기상 정보 목록이라 보낼 곳 수는 지도·묶음 발송에서 본다 */}
                      </span>
                      {l === 3 && (
                        <span className="t-state">
                          {r.warn && <b className={`wdot ${r.warn.level === "warning" ? "w" : "a"}`} />}
                          {r.warn ? (r.warn.level === "warning" ? "대설경보" : "대설주의보") : lvText(l, rules)}
                        </span>
                      )}
                    </span>
                    <span className="t-sub">{subOf(r)}</span>
                    {l === 3 && !r.warn && (
                      <span className="flake">
                        <Flake color="#fff" size={13} />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {mode === "A" && (
          // 세로 순서 (2026-12-08): 왼쪽 열을 위→아래로 먼저 채우고 이어서 오른쪽 열 (1~6 / 7~12)
          // 지역 이름 옆 빨간 (n) = 지역 창의 '알림 대상'과 같은 값(아직 승인 안 한 보낼 곳). 0곳이면 붙이지 않는다 (2026-12-09)
          <div
            className={`rk-list ${shown.some((r) => W.remainOf(r.k) > 0) ? "has-n" : ""}`}
            id="tiles"
            style={{ gridAutoFlow: "column", gridTemplateRows: `repeat(${Math.max(1, Math.ceil(shown.length / 2))}, auto)` }}
          >
            {shown.map((r, i) => {
              const l = r.info.max,
                bs = bundlesOf(r.k),
                pk = bs.length > 0 && pickedIn(r.k);
              const w = l === 3 ? 100 : r.info.maxP;
              const warnName = r.warn ? (r.warn.level === "warning" ? "대설경보" : "대설주의보") : lvText(l, rules);
              // 특보는 종류 그대로 (대설경보 / 대설주의보, 2026-12-08)
              const val = l === 3 ? (r.warn ? warnName : "특보") : `${r.info.maxP}%`;
              return (
                <div
                  key={r.k}
                  role="button"
                  tabIndex={0}
                  className={`rk-row l${l} ${W.sel === r.k ? "sel" : ""}`}
                  title={l === 3 ? `${r.n} ${warnName}` : undefined}
                  // 경보·주의보 색 구분 (2순위 04안, 2026-12-09): 이름 앞 색 점. w=대설경보 분홍 · a=대설주의보 노랑
                  data-w={r.warn ? (r.warn.level === "warning" ? "w" : "a") : undefined}
                  onClick={() => W.select(r.k)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && W.select(r.k)}
                >
                  <span className="rb-rk">{i + 1}</span>
                  <b className="rb-n">
                    {r.n}
                  </b>
                  <span className="rb-tr">
                    <i style={{ width: `${w}%` }} />
                  </span>
                  <span className="rb-v">
                    {val}
                  </span>
                  <span className="rb-s">{startOf(r)}</span>
                  {bs.length > 0 ? (
                    <span
                      className={`rb-pk ${pk ? "on" : ""}`}
                      role="checkbox"
                      aria-checked={pk}
                      title={pk ? "묶음 발송에서 빼기" : "묶음 발송에 담기 (아파트·관공서)"}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePick(r.k);
                      }}
                    />
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
          )}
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
            {/* 경보·주의보 점 (2026-12-09): 막대형 줄·타일·지도 이름표의 점과 같은 뜻 */}
            <span title="대설경보 지역">
              <b className="wdot w" />
              대설경보
            </span>
            <span title="대설주의보 지역">
              <b className="wdot a" />
              대설주의보
            </span>
          </div>
        </div>
      </div>
      <div className="card col-5 bd-card">
        <Bundle ref={bundleRef} pulse={pulse} />
      </div>
    </>
  );
});

const Bundle = forwardRef<HTMLDivElement, { pulse: number }>(function Bundle({ pulse }, ref) {
  const W = useWeather();
  const all: BundleKey[] = W.regions.flatMap((r) => KINDS.filter((kd) => W.sendable(r.k, kd) && !W.isDone(r.k, kd, W.bstage)).map((kd) => bundleKey(kd, r.k)));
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
        <b className="sec-title">
          <span className="wx-no">3</span>묶음 발송
        </b>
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
        {/* 높이 고정 (2026-12-09): 빈 안내는 늘 그려 두고(담았을 때는 안 보이는 자리 잡기), 담은 내용은 그 자리 안에 겹쳐 그린다.
            그래서 지역을 담거나 빼도 카드·지도·페이지 높이가 바뀌지 않는다 */}
        {
          <div className={`bd-empty ${picks.length ? "bd-sizer" : ""}`} aria-hidden={picks.length > 0 || undefined}>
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
        }
        {picks.length > 0 && (
          <div className="bd-fill">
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
            {/* 알림 미리보기 카드를 없애고 발송 창 3단계로 옮겼다 (2026-12-09). 도입 초기 안내 — 익숙해지면 지운다 */}
            <div className="bd-guide">
              ⓘ 발송 시작 → 채널 고르기 → 번호 확인 → <b>알림 미리보기</b> → 최종 확인 순서로 진행돼요.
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
            <button className="btn btn-primary bd-go" disabled={!todo.length || W.readOnly} onClick={go}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
              </svg>
              {todo.length ? `${todo.length}개 묶음 차례로 승인 후 발송` : "보낼 묶음 없음"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
