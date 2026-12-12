"use client";

import { forwardRef } from "react";
import { fmt, lvText, STAGE_NAMES } from "@/lib/weather/forecast";
import {
  bundleKey,
  splitBundle,
  type BundleKey,
} from "@/lib/weather/recipients";
import {
  CH,
  KIND_NAME,
  KINDS,
  type RecipientKind,
  type StageId,
} from "@/lib/weather/types";
import { useWeather, type RegionView } from "./store";

// 지역별 강설 예보는 막대형 하나만 쓴다 (B 타일형 · 보기 버튼은 2026-12-10 삭제)

/** 지역별 강설 예보: 시·도 타일 + 묶음 발송. summary: 제목 줄 오른쪽 숫자 칩 (강설 예보 알림 화면이 넘겨줌) */
export const RegionCard = forwardRef<
  HTMLDivElement,
  { pulse: number; summary?: React.ReactNode }
>(function RegionCard({ pulse, summary }, bundleRef) {
  const W = useWeather();
  const { regions, rules } = W;
  // 고른 시간대(위쪽 ‹ 날짜 ›) 값 (2026-12-12): 대설 특보는 지금 발표 상태라 늘 3, 아니면 그 시간대 강수확률로 단계
  const pOf = (r: RegionView) => W.pNow(r.cells);
  const lvOf = (r: RegionView) =>
    r.info.max === 3
      ? 3
      : pOf(r) >= rules.pop2
        ? 2
        : pOf(r) >= rules.pop1
          ? 1
          : 0;
  // 나오는 지역은 그대로: 3일 안에 60% 이상 또는 특보.
  // 순서 (2026-12-12 담당자 요청): 고른 시간대 눈 강수확률이 높은 순. 같으면 대설경보 → 대설주의보 → 특보 없음, 그다음 원래 지역 순.
  //   (예전에는 특보를 늘 위에 두어, 시간대를 옮겨도 1번부터 순서가 거의 그대로였다)
  const warnRank = (r: RegionView) =>
    r.warn?.status === "on" ? (r.warn.level === "warning" ? 2 : 1) : 0;
  const shown = regions
    .filter((r) => r.info.max >= 1)
    .sort(
      (a, b) =>
        pOf(b) - pOf(a) ||
        warnRank(b) - warnRank(a) ||
        W.order[a.k] - W.order[b.k],
    );
  // 담을 수 있는 묶음 = 보낼 곳이 있고 아직 승인 안 한 묶음 (모두 승인된 지역은 ○가 없다)
  // 2026-12-12: 발송 준비가 아닌 지역도 담을 수 있다 (직접 선택 · 60% 이상인 시간대를 강설 기간으로)
  const bundlesOf = (k: string) =>
    KINDS.filter((kd) => W.pickable(k, kd) && !W.isDone(k, kd, W.bstage)).map(
      (kd) => bundleKey(kd, k),
    );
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
          {summary && <div className="rc-sum">{summary}</div>}
        </div>
        <div className="card-b">
          {!shown.length && (
            <div className="empty tiles-empty">
              지금 {rules.pop1}% 이상 눈 예보가 있는 지역이 없습니다.
            </div>
          )}
          {/* 확률 막대 순위표(2단): 지역마다 한 줄, 막대 길이 = 눈 강수확률(특보는 꽉 참). 많아지면 이 상자 안에서만 스크롤 */}
          {/* 세로 순서 (2026-12-08): 왼쪽 열을 위→아래로 먼저 채우고 이어서 오른쪽 열 (1~6 / 7~12)
              지역 이름 옆 빨간 (n) = 지역 창의 '알림 대상'과 같은 값(아직 승인 안 한 보낼 곳). 0곳이면 붙이지 않는다 (2026-12-09) */}
          <div
            className={`rk-list ${shown.some((r) => W.remainOf(r.k) > 0) ? "has-n" : ""}`}
            id="tiles"
            style={{
              gridAutoFlow: "column",
              gridTemplateRows: `repeat(${Math.max(1, Math.ceil(shown.length / 2))}, auto)`,
            }}
          >
            {shown.map((r, i) => {
              const l = lvOf(r),
                bs = bundlesOf(r.k),
                pk = bs.length > 0 && pickedIn(r.k);
              const warnName = r.warn
                ? r.warn.level === "warning"
                  ? "대설경보"
                  : "대설주의보"
                : lvText(l, rules);
              // 2026-12-12 담당자 요청: 막대(특보는 다 꽉 차서 차이가 안 보임)를 빼고, 특보 지역도 눈 강수확률(%)을 같이 보인다.
              //   가운데 칸 = 특보 종류(점 + 대설경보 / 대설주의보), 오른쪽 칸 = 고른 시간대 눈 강수확률
              const p = pOf(r);
              return (
                <div
                  key={r.k}
                  role="button"
                  tabIndex={0}
                  className={`rk-row l${l} ${W.sel === r.k ? "sel" : ""}`}
                  title={l === 3 ? `${r.n} ${warnName}` : undefined}
                  // 경보·주의보 색 구분 (2순위 04안, 2026-12-09): 이름 앞 색 점. w=대설경보 분홍 · a=대설주의보 노랑
                  data-w={
                    r.warn
                      ? r.warn.level === "warning"
                        ? "w"
                        : "a"
                      : undefined
                  }
                  onClick={() => W.select(r.k)}
                  onKeyDown={(e) =>
                    (e.key === "Enter" || e.key === " ") && W.select(r.k)
                  }
                >
                  <span className="rb-rk">{i + 1}</span>
                  <b className="rb-n">{r.n}</b>
                  <span className="rb-w">
                    {l === 3 && (r.warn ? warnName : "대설 특보")}
                  </span>
                  <span
                    className={`rb-p ${p >= rules.pop2 ? "hi" : p >= rules.pop1 ? "mid" : ""}`}
                  >
                    {p}%
                  </span>
                  {/* 최고 시각('토 오전')은 없앴다 (2026-12-12): 값이 고른 시간대 값이라 */}
                  <span className="rb-s" />
                  {bs.length > 0 ? (
                    <span
                      className={`rb-pk ${pk ? "on" : ""}`}
                      role="checkbox"
                      aria-checked={pk}
                      title={
                        pk
                          ? "묶음 발송에서 빼기"
                          : W.viaSlot(r.k)
                            ? `묶음 발송에 담기 · 직접 선택 (예보 기준 ${rules.pop1}% 미만 — 지도에서 고른 시간대로 안내)`
                            : !W.ready(r.k)
                              ? `묶음 발송에 담기 · 직접 선택 (발송 준비가 아님 — ${rules.pop1}% 이상인 시간대로 안내)`
                              : KINDS.some(
                                    (kd) =>
                                      W.pickable(r.k, kd) && W.wideOf(r.k, kd),
                                  )
                                ? "묶음 발송에 담기 · 직접 선택 (기준을 넘은 시·군·구에 거래처가 없어 시·도 전체로)"
                                : "묶음 발송에 담기 (아파트·관공서)"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePick(r.k);
                      }}
                    />
                  ) : (
                    // 담을 묶음이 없는 줄도 칸은 둔다 (2026-12-12): 누를 수 없는 회색 ○ + 이유
                    <span
                      className="rb-pk off"
                      aria-disabled="true"
                      title={
                        KINDS.some((kd) => W.pickable(r.k, kd))
                          ? `이번 ${STAGE_NAMES[W.bstage]} 승인을 모두 마쳤습니다`
                          : "보낼 곳(연락처가 있는 거래처)이 없습니다"
                      }
                      onClick={(e) => e.stopPropagation()}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {/* 범례: 강설 예보 지도와 같은 모양·문구 (60~69% / 70% 이상 / 대설 특보) */}
          <div className="km-legend tiles-legend">
            <span
              title={`내부 알림: 눈 강수확률 ${rules.pop1}~${rules.pop2 - 1}%`}
            >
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

const Bundle = forwardRef<HTMLDivElement, { pulse: number }>(function Bundle(
  { pulse },
  ref,
) {
  const W = useWeather();
  const all: BundleKey[] = W.regions.flatMap((r) =>
    KINDS.filter(
      (kd) => W.sendable(r.k, kd) && !W.isDone(r.k, kd, W.bstage),
    ).map((kd) => bundleKey(kd, r.k)),
  );
  const today = W.pendingToday();
  const todayKeys = today.map((p) => bundleKey(p.kind, p.k));
  const BQ: Record<"all" | "warn" | "today", BundleKey[]> = {
    all,
    warn: all.filter((b) => W.byKey[splitBundle(b).k].warn?.status === "on"),
    today: todayKeys,
  };
  // 범위 밖으로 나간 묶음은 고른 목록에서 뺀 것으로 본다. 순서: 시·도 순 → 아파트 → 관공서
  // 직접 선택한 묶음(발송 준비가 아닌 지역 · 2026-12-12)도 담긴다. 빠른 선택(all)에는 넣지 않는다
  const canPick: BundleKey[] = W.regions.flatMap((r) =>
    KINDS.filter(
      (kd) => W.pickable(r.k, kd) && !W.isDone(r.k, kd, W.bstage),
    ).map((kd) => bundleKey(kd, r.k)),
  );
  const picks = canPick
    .filter((b) => W.pick.has(b))
    .sort((a, b) => {
      const A = splitBundle(a),
        B = splitBundle(b);
      return (
        W.order[A.k] - W.order[B.k] ||
        KINDS.indexOf(A.kind) - KINDS.indexOf(B.kind)
      );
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
  // 알림 대상 = 아직 끝나지 않은 채널로 받을 곳 (채널별 승인 완료 · 2026-12-12)
  const tot = todo.reduce(
    (a, it) => a + W.remainList(it.k, it.kind, it.stage).length,
    0,
  );
  const wn = new Set(
    todo.filter((it) => W.byKey[it.k].warn?.status === "on").map((it) => it.k),
  ).size;

  const quick = (k: keyof typeof BQ) => {
    W.setPick(new Set(BQ[k]));
    W.setTodayMode(k === "today");
  };
  const go = () =>
    W.openApprove(
      todo,
      `묶음 발송 · ${W.todayMode ? "오늘 승인 대기" : STAGE_NAMES[W.bstage]}`,
    );

  return (
    // key를 바꿔 다시 그리면 강조 애니메이션이 한 번 더 돈다
    <div
      className={`bundle ${pulse ? "pulse" : ""}`}
      key={`bundle-${pulse}`}
      ref={ref}
      id="bundle"
    >
      <div className="bd-h">
        <b className="sec-title">
          <span className="wx-no">3</span>묶음 발송
        </b>
      </div>
      {/* 2026-12-12: 빠른 선택은 '빠른 선택' 이름표 + 네모난 회색 단추로, 담은 지역 칩(흰 카드)과 모양을 다르게 */}
      <div className="bd-quick" id="bdQuick">
        <span className="bd-lbl">빠른 선택</span>
        {(
          [
            ["all", "발송 준비 전체"],
            ["warn", "대설 특보 지역"],
            ["today", "오늘 승인 대기"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            className={`chip ${k === "today" && W.todayMode ? "on" : ""}`}
            disabled={!BQ[k].length}
            onClick={() => quick(k)}
          >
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
          <div
            className={`bd-empty ${picks.length ? "bd-sizer" : ""}`}
            aria-hidden={picks.length > 0 || undefined}
          >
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
            {/* 2026-12-12 담당자 요청: '아파트 · 서울' 칩이 종류마다 따로 늘어서 지저분 → 지역 하나에 칩 하나(지역 이름 + 담은 종류).
                × 는 그 지역 묶음을 모두 뺀다(지역별 강설 예보의 ○와 같은 단위). 종류 글자를 누르면 그 종류만 빠지고, 뺀 종류는 흐린 '+ 종류'로 남아 다시 누르면 담긴다 */}
            <div className="bd-chips">
              {[...new Set(items.map((it) => it.k))].map((k) => {
                const r = W.byKey[k];
                const its = items.filter((it) => it.k === k);
                const allDone = its.every((it) =>
                  W.isDone(it.k, it.kind, it.stage),
                );
                const man = its.some((it) => W.manualOf(it.k, it.kind));
                // 담을 수 있는데 뺀 종류: 흐린 '+ 기타'로 남겨 다시 누르면 담긴다 (2026-12-12 담당자 요청)
                const left = KINDS.filter(
                  (kd) =>
                    W.pickable(k, kd) &&
                    !W.isDone(k, kd, W.bstage) &&
                    !its.some((it) => it.kind === kd),
                );
                const setKinds = (
                  add: RecipientKind[],
                  del: RecipientKind[],
                ) => {
                  const p = new Set(W.pick);
                  add.forEach((kd) => p.add(bundleKey(kd, k)));
                  del.forEach((kd) => p.delete(bundleKey(kd, k)));
                  W.setPick(p);
                };
                return (
                  <span
                    key={k}
                    className={`bchip rg ${allDone ? "done" : ""} ${man ? "man" : ""}`}
                  >
                    <b>{r.n}</b>
                    <span className="bc-kinds">
                      {its.map((it) => {
                        const part = W.isDone(it.k, it.kind, it.stage)
                          ? []
                          : W.chanDoneOf(it.k, it.kind, it.stage);
                        return (
                          <button
                            key={it.kind}
                            type="button"
                            className="bc-kind"
                            title={`${KIND_NAME[it.kind]} 빼기${W.manualOf(it.k, it.kind) ? " · 직접 선택" : ""}${part.length ? ` · ${part.map((c) => CH[c]).join("·")} 완료` : ""}`}
                            onClick={() => setKinds([], [it.kind])}
                          >
                            {KIND_NAME[it.kind]}
                            {part.length > 0 && <em className="bc-part">✓</em>}
                          </button>
                        );
                      })}
                      {left.map((kd) => (
                        <button
                          key={kd}
                          type="button"
                          className="bc-kind add"
                          title={`${KIND_NAME[kd]} 다시 담기`}
                          onClick={() => setKinds([kd], [])}
                        >
                          + {KIND_NAME[kd]}
                        </button>
                      ))}
                    </span>
                    {man && <em className="bc-man">직접</em>}
                    <button
                      className="bc-x"
                      aria-label={`${r.n} 묶음 모두 빼기`}
                      title={`${r.n} 모두 빼기`}
                      onClick={() =>
                        setKinds(
                          [],
                          its.map((it) => it.kind),
                        )
                      }
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            {/* 2026-12-12: 요약 세 칸 + 긴 버튼 → 한 줄(왼쪽 요약 글자 · 오른쪽 크기에 맞는 발송 버튼) */}
            <div className="bd-foot">
              <p className="bd-meta">
                <b>{todo.length}</b>개 묶음 · <b>{fmt(tot)}</b>곳
                {wn > 0 && (
                  <>
                    {" "}
                    · 대설 특보 <b>{wn}</b>개 시·도
                  </>
                )}
              </p>
              <button
                className="btn btn-primary bd-go"
                disabled={!todo.length || W.readOnly}
                onClick={go}
                title={
                  todo.length
                    ? `${todo.length}개 묶음 차례로 승인 후 발송`
                    : "보낼 묶음 없음"
                }
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
                </svg>
                {todo.length ? "승인 후 발송" : "보낼 묶음 없음"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
