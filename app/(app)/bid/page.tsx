import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { AlertPanel } from "./_components/alert-panel";
import { KindBadge, SampleNotice, UrgentBadge } from "./_components/badges";
import { CollectPanel } from "./_components/collect-panel";
import { ReviewSelect } from "./_components/review-controls";
import { listUnreadAlerts } from "./_lib/alerts";
import { daysUntil, formatDate, formatDateTime, formatDday, formatNumber, formatWon, isReviewStatus, REVIEW_STATUSES } from "./_lib/format";
import { getNoticeTonPrice } from "./_lib/price";
import { countByStatus, currentSource, getLastRuns, listItems, listNotices, toPriceInput } from "./_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const now = new Date();

  const status = one(params.status);
  const itemId = Number(one(params.item)) || undefined;
  const keyword = one(params.q);
  const includeClosed = one(params.closed) === "1";
  const filter = { status: isReviewStatus(status) ? status : undefined, itemId, keyword: keyword || undefined, includeClosed };

  const [items, notices, counts, runs, alerts] = await Promise.all([listItems(), listNotices(filter, now), countByStatus(now), getLastRuns(), listUnreadAlerts()]);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  // 지금 걸린 조건을 유지한 채 하나만 바꾼 주소
  const href = (change: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { status: filter.status, item: itemId ? String(itemId) : undefined, q: keyword || undefined, closed: includeClosed ? "1" : undefined, ...change };
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    const query = next.toString();
    return query ? `/bid?${query}` : "/bid";
  };
  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[13px] ${active ? "border-brand-navy bg-brand-navy font-bold text-white" : "border-line bg-white font-semibold text-muted hover:text-brand-navy"}`;

  return (
    <>
      <PageHead title="입찰 공고" note={runs.lastSuccessAt ? `마지막 수집 ${formatDateTime(runs.lastSuccessAt)}` : "아직 수집한 적이 없습니다"} />
      {currentSource() === "sample" && <SampleNotice />}
      <AlertPanel rows={alerts.rows} total={alerts.total} />

      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="text-[13px] text-muted">
            수집 품목: {items.length ? items.map((item) => item.name).join(", ") : "없음"}
            {runs.last && !runs.last.success && <p className="mt-1 font-semibold text-red-700">마지막 수집이 실패했습니다: {runs.last.error}</p>}
          </div>
          <CollectPanel />
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link href={href({ status: undefined })} className={tab(!filter.status)}>
            전체 {includeClosed ? "" : total}
          </Link>
          {REVIEW_STATUSES.map((s) => (
            <Link key={s.value} href={href({ status: s.value })} className={tab(filter.status === s.value)}>
              {s.label} {includeClosed ? "" : (counts[s.value] ?? 0)}
            </Link>
          ))}
          <Link href={href({ closed: includeClosed ? undefined : "1" })} className={`ml-auto text-[13px] font-semibold ${includeClosed ? "text-brand-navy" : "text-muted hover:text-brand-navy"}`}>
            {includeClosed ? "✓ 마감·취소된 공고 포함" : "마감·취소된 공고 포함"}
          </Link>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-semibold text-faint">품목</span>
          <Link href={href({ item: undefined })} className={tab(!itemId)}>
            전체
          </Link>
          {items.map((item) => (
            <Link key={item.id} href={href({ item: String(item.id) })} className={tab(itemId === item.id)}>
              {item.name}
            </Link>
          ))}
        </div>

        <form action="/bid" className="mb-4 flex flex-wrap items-center gap-2">
          {filter.status && <input type="hidden" name="status" value={filter.status} />}
          {includeClosed && <input type="hidden" name="closed" value="1" />}
          {itemId && <input type="hidden" name="item" value={itemId} />}
          <input type="search" name="q" defaultValue={keyword} placeholder="공고명 검색" aria-label="공고명 검색" className="h-8 w-56 rounded-md border border-line bg-white px-2 text-[13px] text-ink" />
          <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale">
            찾기
          </button>
        </form>

        {notices.length === 0 ? (
          <p className="py-10 text-center text-muted">조건에 맞는 공고가 없습니다. &lsquo;지금 수집&rsquo;을 누르거나 조건을 바꿔 보세요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">마감</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 text-right font-semibold">수량</th>
                  <th className="px-2 py-2 text-right font-semibold">배정예산</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가(부가세 제외)</th>
                  <th className="px-2 py-2 font-semibold">검토 상태</th>
                </tr>
              </thead>
              <tbody>
                {notices.map((notice) => {
                  const price = getNoticeTonPrice(toPriceInput(notice));
                  const days = daysUntil(notice.bid_close_at, now);
                  const closing = days !== null && days >= 0 && days <= 2;
                  return (
                    <tr key={notice.id} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <div className={closing ? "font-bold text-red-700" : "font-semibold text-ink"}>{formatDday(days)}</div>
                        <div className="text-[12px] text-faint">{formatDate(notice.bid_close_at)}</div>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <KindBadge kind={notice.notice_kind} />
                          <UrgentBadge name={notice.notice_name} />
                          <Link href={`/bid/detail?id=${notice.id}`} className="font-semibold text-brand-navy hover:underline">
                            {notice.notice_name}
                          </Link>
                        </div>
                        <div className="mt-0.5 text-[12px] text-faint">
                          {notice.notice_no}-{notice.notice_ord} · {notice.item_name ?? "품목 없음"} · {notice.contract_method ?? "-"}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-muted">{notice.demand_inst_name ?? "-"}</td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">
                        {formatNumber(notice.quantity, 2)} {notice.unit ?? ""}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatWon(notice.budget_amount)}</td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        {notice.item_count > 1 ? (
                          <span className="text-faint">품목 {notice.item_count}개</span>
                        ) : price.withoutVat === null ? (
                          <span className="text-faint">공고서 확인</span>
                        ) : (
                          <span className="font-semibold text-ink">{formatWon(price.withoutVat)}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <ReviewSelect key={`${notice.id}-${notice.review_status}`} id={notice.id} status={notice.review_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
