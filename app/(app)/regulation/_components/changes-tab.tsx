import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { markChangeReviewed } from "../_lib/actions";
import { diffLines, isLong, shorten } from "../_lib/line-diff";
import { displayField, isPastHistory, isRegulationSource, sortChanges } from "../_lib/screen-data";
import type { ChangeRow, LastRun } from "../_lib/screen-data";
import { AppliesBadge } from "./applies-badge";
import { FILTER_LABEL, SOURCE_LABEL, seoulDateTime, seoulDay, viewHref } from "./view";
import type { ViewState } from "./view";

// 바뀐 내역 탭. 확인 안 한 것이 위, 그 안에서 해당 여부 순서(항상 → 확인 필요 → 용도에 따라 → 해당 없음), 같으면 최신 순.
// 확인한 줄은 아래로 내려가고 흐리게 보인다. "확인한 것도 보기"를 끄면 숨긴다.

export function ChangesTab({
  changes,
  lastRun,
  view,
  alertsOff,
  today,
}: {
  changes: ChangeRow[];
  lastRun: LastRun | null;
  view: ViewState;
  alertsOff: Set<number>; // 알림 꺼진 품목: 목록에는 보이고 "알림 꺼짐" 표시
  today: string; // 서울 오늘 YYYY-MM-DD ("시행 예정" 표시용)
}) {
  if (view.filter === "failed") return <FailedSources lastRun={lastRun} view={view} />;

  const filtered = changes.filter((c) => {
    if (view.filter === "regulation") return isRegulationSource(c.source);
    if (view.filter === "law") return c.source === "law";
    if (view.filter === "check") return c.applies === "확인 필요";
    return true;
  });
  const rows = sortChanges(view.hideReviewed ? filtered.filter((c) => !c.reviewed) : filtered);
  const reviewedCount = filtered.filter((c) => c.reviewed).length;

  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="text-muted">
          {view.filter ? (
            <>
              <b className="text-ink">{FILTER_LABEL[view.filter]}</b>만 보는 중 ·{" "}
              <Link href={viewHref(view, { filter: null })} className="text-brand-sky hover:underline">
                모두 보기
              </Link>
            </>
          ) : (
            <>확인 안 한 것이 위에 있습니다.</>
          )}
        </div>
        <Link
          href={viewHref(view, { hideReviewed: !view.hideReviewed })}
          className="inline-flex items-center gap-1.5 text-muted hover:text-ink"
          role="switch"
          aria-checked={!view.hideReviewed}
        >
          <span
            className={`inline-block h-4 w-7 rounded-full p-0.5 transition-colors ${view.hideReviewed ? "bg-line" : "bg-brand-sky"}`}
          >
            <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${view.hideReviewed ? "" : "translate-x-3"}`} />
          </span>
          확인한 것도 보기{reviewedCount > 0 ? ` (${reviewedCount})` : ""}
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted">
          {view.filter === "law"
            ? "바뀐 법령이 없습니다. 매일 오전 7시 10분에 국가법령정보로 확인합니다."
            : "바뀐 내역이 없습니다. 매일 오전 7시 10분에 확인합니다."}
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((c) => (
            <ChangeLine key={c.id} c={c} alertsOff={c.itemNo != null && alertsOff.has(c.itemNo)} today={today} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ChangeLine({ c, alertsOff, today }: { c: ChangeRow; alertsOff: boolean; today: string }) {
  const past = isPastHistory(c.field);
  const upcoming = c.effectiveOn != null && c.effectiveOn > today;
  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-[13.5px] ${c.reviewed ? "opacity-45" : ""}`}>
      {/* 날짜: 1줄 개정일 · 시행일, 2줄 감지일(과거 이력은 "-") */}
      <span className="w-[200px] shrink-0 text-[12px] leading-snug whitespace-nowrap text-faint tabular-nums">
        <span className="block text-ink" title="개정일 · 시행일">
          개정 {c.revisedOn ?? "-"} · 시행 {c.effectiveOn ?? "-"}
        </span>
        <span className="block" title={past ? "과거 이력은 매일 실행이 찾은 것이 아니라 감지일이 없습니다" : seoulDateTime(c.detectedAt)}>
          감지 {past ? "-" : seoulDay(c.detectedAt)}
          {upcoming && (
            <span className="ml-1.5 rounded-full border border-brand-sky px-1.5 text-[10.5px] font-semibold text-brand-sky">시행 예정</span>
          )}
        </span>
      </span>
      <span className="w-[120px] shrink-0 font-semibold text-ink" title={c.source === "law" ? (c.nameKo ?? "") : undefined}>
        {c.itemNo != null ? `${c.itemNo}. ${c.nameKo ?? ""}` : c.source === "law" ? (c.nameKo ?? c.key) : c.key}
      </span>
      <span className="w-[72px] shrink-0 text-muted">
        {SOURCE_LABEL[c.source] ?? c.source}
        {past && (
          <span
            className="mt-0.5 block w-fit rounded-full bg-line-soft px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap text-faint"
            title="매일 실행에서 찾은 것이 아니라 국가법령정보·고시 지난 판에서 가져온 과거 개정 이력입니다"
          >
            과거 이력
          </span>
        )}
      </span>
      <span
        className={`w-[56px] shrink-0 font-semibold ${
          c.changeType === "추가" ? "text-brand-sky" : c.changeType === "삭제" ? "text-brand-navy" : "text-ink"
        }`}
      >
        {c.changeType}
      </span>
      <div className="min-w-[220px] flex-1 break-words text-ink">
        <Describe c={c} />
      </div>
      {alertsOff && (
        <span
          className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-faint"
          title="이 품목은 알림이 꺼져 있어 메일과 위쪽 카드 숫자에서 빠집니다"
        >
          알림 꺼짐
        </span>
      )}
      <AppliesBadge applies={c.applies} />
      {c.reviewed ? (
        <span className="w-[76px] text-center text-[12px] text-faint">확인함</span>
      ) : (
        <form action={markChangeReviewed.bind(null, c.id)}>
          <button
            type="submit"
            className="w-[76px] rounded-md border border-line bg-white px-2 py-1 text-[12.5px] font-semibold text-brand-navy hover:border-brand-navy"
          >
            확인했음
          </button>
        </form>
      )}
    </li>
  );
}

/**
 * 무엇이 무엇으로.
 * - 120자 이하: 그대로
 * - 값 변경이고 긴 값: 줄 단위로 비교해 빠진 줄(흐리게+취소선, "빠짐")과 새로 생긴 줄(진하게, "추가")만
 * - 추가·삭제이고 긴 값: 앞 120자 + "…"
 * - 긴 값은 아래 [전체 보기](<details>)로 전·후 원문 전체를 줄바꿈 그대로 펼친다(기본 접힘)
 * 저장된 값은 그대로이고 보여주는 방법만 다르다(line-diff.ts, 알림 메일과 같은 함수).
 */
function Describe({ c }: { c: ChangeRow }) {
  const field = displayField(c.field);
  const long = isLong(c.beforeValue, c.afterValue);
  if (!long) {
    if (c.changeType === "값 변경") return <>{`${field}: ${c.beforeValue ?? ""} → ${c.afterValue ?? ""}`}</>;
    const value = (c.changeType === "추가" ? c.afterValue : c.beforeValue) ?? "";
    // 세관장확인은 값 안에 줄 이름(법령/기관/서류)이 이미 들어 있다.
    return <>{c.source === "customs" ? value : `${field}: ${value}`}</>;
  }

  let summary: React.ReactNode;
  if (c.changeType === "값 변경") {
    const d = diffLines(c.beforeValue ?? "", c.afterValue ?? "");
    summary = (
      <>
        <span>
          {field}: <b>빠짐 {d.removed.length}줄 / 추가 {d.added.length}줄</b>
        </span>
        <ul className="mt-1 space-y-0.5 text-[12.5px]">
          {d.removed.map((l, i) => (
            <li key={`r${i}`} className="text-faint line-through">
              <span className="mr-1 rounded bg-line-soft px-1 text-[10.5px] font-semibold text-muted no-underline">빠짐</span>
              {l}
            </li>
          ))}
          {d.added.map((l, i) => (
            <li key={`a${i}`} className="font-semibold text-ink">
              <span className="mr-1 rounded bg-brand-sky-pale px-1 text-[10.5px] font-semibold text-brand-navy">추가</span>
              {l}
            </li>
          ))}
        </ul>
      </>
    );
  } else {
    const value = (c.changeType === "추가" ? c.afterValue : c.beforeValue) ?? "";
    const short = shorten(value);
    summary = <>{c.source === "customs" ? short : `${field}: ${short}`}</>;
  }

  return (
    <>
      {summary}
      <details className="mt-1 text-[12.5px]">
        <summary className="cursor-pointer text-brand-sky hover:underline">전체 보기</summary>
        <div className="mt-1 grid gap-2 md:grid-cols-2">
          {c.beforeValue != null && (
            <div className="rounded-md border border-line-soft bg-canvas px-2.5 py-1.5">
              <p className="mb-0.5 text-[11.5px] font-semibold text-muted">전</p>
              <p className="whitespace-pre-wrap text-ink">{c.beforeValue}</p>
            </div>
          )}
          {c.afterValue != null && (
            <div className="rounded-md border border-line-soft bg-white px-2.5 py-1.5">
              <p className="mb-0.5 text-[11.5px] font-semibold text-muted">후</p>
              <p className="whitespace-pre-wrap text-ink">{c.afterValue}</p>
            </div>
          )}
        </div>
      </details>
    </>
  );
}

function FailedSources({ lastRun, view }: { lastRun: LastRun | null; view: ViewState }) {
  return (
    <Panel>
      <div className="mb-3 text-[12.5px] text-muted">
        <b className="text-ink">조회 실패</b>만 보는 중 ·{" "}
        <Link href={viewHref(view, { filter: null })} className="text-brand-sky hover:underline">
          모두 보기
        </Link>
      </div>
      {!lastRun ? (
        <p className="py-10 text-center text-muted">아직 실행 기록이 없습니다.</p>
      ) : lastRun.failedSources.length === 0 ? (
        <p className="py-10 text-center text-muted">
          가장 최근 실행({seoulDateTime(lastRun.startedAt)})에서 실패한 출처가 없습니다.
        </p>
      ) : (
        <div className="py-2 text-[13.5px] text-ink">
          <p>가장 최근 실행({seoulDateTime(lastRun.startedAt)})에서 조회에 실패한 출처:</p>
          <ul className="mt-2 list-disc pl-5">
            {lastRun.failedSources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-muted">
            실패한 출처는 삭제 여부를 판단하지 않고 다음 실행에서 다시 확인합니다. 자세한 오류는 collection_runs 표에 있습니다.
          </p>
        </div>
      )}
    </Panel>
  );
}
