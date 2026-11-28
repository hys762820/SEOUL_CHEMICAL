import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { KindBadge, SampleNotice, UrgentBadge } from "../_components/badges";
import { ReviewForm } from "../_components/review-controls";
import { daysUntil, formatDateTime, formatDday, formatNumber, formatWon } from "../_lib/format";
import { getNoticeTonPrice } from "../_lib/price";
import { getNotice, getResultForNotice, listNoticeVersions, toPriceInput } from "../_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidNoticePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-line-soft py-2 text-[13.5px] last:border-b-0">
      <dt className="w-32 shrink-0 text-faint">{label}</dt>
      <dd className="min-w-0 flex-1 text-ink">{children}</dd>
    </div>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const raw = (await searchParams).id;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const notice = await getNotice(id);
  if (!notice) notFound();

  const [versions, result] = await Promise.all([listNoticeVersions(notice), getResultForNotice(notice)]);
  const now = new Date();
  const price = getNoticeTonPrice(toPriceInput(notice));
  const vatPercent = Math.round((price.vatRatio - 1) * 1000) / 10;

  return (
    <>
      <p className="mb-2 text-[13px]">
        <Link href="/bid" className="font-semibold text-muted hover:text-brand-navy">
          ← 입찰 공고 목록
        </Link>
      </p>
      <PageHead title={notice.notice_name} note={`${notice.notice_no}-${notice.notice_ord}`} />
      {notice.source === "sample" && <SampleNotice />}

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <KindBadge kind={notice.notice_kind} />
        <UrgentBadge name={notice.notice_name} />
        {!notice.is_latest && <span className="text-[12.5px] font-semibold text-red-700">이 차수 뒤에 정정된 공고가 있습니다.</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div>
          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">금액과 수량</h2>
            <dl>
              <Row label="배정예산">{formatWon(notice.budget_amount)} <span className="text-faint">(부가세 포함)</span></Row>
              <Row label="추정가격">{formatWon(notice.estimated_price)} <span className="text-faint">(부가세 제외)</span></Row>
              <Row label="부가세">{formatWon(notice.vat_amount)}</Row>
              <Row label="품목">
                {notice.item_name ?? "-"} {notice.item_no && <span className="text-faint">({notice.item_no})</span>}
                {notice.item_count > 1 && <span className="ml-1 font-semibold text-amber-800">외 {notice.item_count - 1}개 품목</span>}
              </Row>
              <Row label="수량">
                {formatNumber(notice.quantity, 2)} {notice.unit ?? ""}
                {price.tons !== null && notice.unit !== "톤" && <span className="text-faint"> = {formatNumber(price.tons, 3)}톤</span>}
              </Row>
              <Row label="추정단가">{notice.unit_price ? `${formatWon(notice.unit_price)} / ${notice.unit ?? "단위"} (부가세 포함)` : "-"}</Row>
              <Row label="톤당 단가">
                {price.withoutVat === null ? (
                  <span className="text-faint">계산하지 못함</span>
                ) : (
                  <>
                    <b className="text-[15px]">{formatWon(price.withoutVat)}</b> <span className="text-faint">(부가세 제외)</span>
                    <div className="mt-0.5 text-[12.5px] text-muted">
                      부가세 포함 {formatWon(price.withVat)} ÷ {price.vatRatio.toFixed(3)} (부가세 {vatPercent}%)
                    </div>
                  </>
                )}
                {price.note && <div className="mt-0.5 text-[12.5px] font-semibold text-amber-800">{price.note}</div>}
              </Row>
            </dl>
          </Panel>

          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">공고 정보</h2>
            <dl>
              <Row label="공고기관">{notice.notice_inst_name ?? "-"}</Row>
              <Row label="수요기관">{notice.demand_inst_name ?? "-"}</Row>
              <Row label="공고 일시">{formatDateTime(notice.notice_at)}</Row>
              <Row label="입찰 기간">
                {formatDateTime(notice.bid_begin_at)} ~ {formatDateTime(notice.bid_close_at)} <b className="ml-1">{formatDday(daysUntil(notice.bid_close_at, now))}</b>
              </Row>
              <Row label="개찰 일시">{formatDateTime(notice.open_at)}</Row>
              <Row label="입찰·계약 방법">
                {notice.bid_method ?? "-"} · {notice.contract_method ?? "-"}
              </Row>
              <Row label="낙찰 방법">{notice.award_method ?? "-"}</Row>
              {notice.change_reason && <Row label="변경 사유">{notice.change_reason}</Row>}
              <Row label="첨부파일">
                {notice.files.length === 0 ? (
                  "-"
                ) : (
                  <ul className="flex flex-col gap-1">
                    {notice.files.map((file, index) => (
                      <li key={index}>
                        {file.url ? (
                          <a href={file.url} target="_blank" rel="noreferrer" className="text-brand-navy hover:underline">
                            {file.name}
                          </a>
                        ) : (
                          file.name
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Row>
              <Row label="원문">
                {notice.detail_url ? (
                  <a href={notice.detail_url} target="_blank" rel="noreferrer" className="font-semibold text-brand-navy hover:underline">
                    나라장터에서 보기 ↗
                  </a>
                ) : (
                  "-"
                )}
              </Row>
            </dl>
            <p className="mt-2 text-[12.5px] text-faint">참가자격의 세부 조건은 첨부된 공고서에서 확인하세요.</p>
          </Panel>
        </div>

        <div>
          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">검토</h2>
            <ReviewForm key={`${notice.id}-${notice.review_status}-${notice.reviewed_at}`} id={notice.id} status={notice.review_status} memo={notice.review_memo} />
            {notice.reviewed_at && <p className="mt-2 text-[12px] text-faint">마지막 변경 {formatDateTime(notice.reviewed_at)}</p>}
          </Panel>

          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">개찰 결과</h2>
            {result ? (
              <Link href={`/bid/result/detail?id=${result.id}`} className="text-[13.5px] font-semibold text-brand-navy hover:underline">
                {result.bidder_count ? `참여 ${formatNumber(result.bidder_count)}곳 · 낙찰 ${formatWon(result.winner_amount)}` : "개찰 결과 없음(유찰 등)"} →
              </Link>
            ) : (
              <p className="text-[13.5px] text-muted">아직 개찰 결과가 없습니다.</p>
            )}
          </Panel>

          {versions.length > 1 && (
            <Panel>
              <h2 className="mb-2 text-[15px] font-extrabold text-ink">공고 차수</h2>
              <ul className="flex flex-col gap-1.5 text-[13px]">
                {versions.map((version) => (
                  <li key={version.id}>
                    {version.id === notice.id ? (
                      <b>{version.notice_ord}차</b>
                    ) : (
                      <Link href={`/bid/detail?id=${version.id}`} className="font-semibold text-brand-navy hover:underline">
                        {version.notice_ord}차
                      </Link>
                    )}{" "}
                    <span className="text-muted">
                      {version.notice_kind ?? ""} · {formatDateTime(version.notice_at)}
                    </span>
                    {version.change_reason && <div className="text-[12px] text-faint">{version.change_reason}</div>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
