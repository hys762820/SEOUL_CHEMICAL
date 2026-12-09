import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { KindBadge, SampleNotice } from "../_components/badges";
import { EstimatePanel } from "../_components/estimate-panel";
import { NoticeItemsTable } from "../_components/notice-items-table";
import { ReviewForm } from "../_components/review-controls";
import { daysUntil, formatDateTime, formatDday, formatNumber, formatWon } from "../_lib/format";
import { getBasisKind, getNoticeTonPrice } from "../_lib/price";
import { lotItem } from "../_lib/notice-items";
import { getNotice, listNoticeItems, listResultsForNotice, listNoticeVersions, toPriceInput } from "../_lib/queries";
import { defaultSummaryModel, getSummarizer, SUMMARY_MODELS } from "../_adapters/claude";
import { AttachmentList } from "../_components/attachment-list";
import { ConditionsTable } from "../_components/conditions-table";
import { EligibilityText } from "../_components/eligibility-text";
import { buildConditions } from "../_lib/conditions";
import { ConfirmTonsForm, SummarizeForm } from "../_components/summary-panel";
import { getSummary, pdfFilesOf } from "../_lib/summary";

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
  const params = await searchParams;
  const raw = params.id;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const notice = await getNotice(id);
  if (!notice) notFound();

  const [versions, results, summary, noticeItems] = await Promise.all([
    listNoticeVersions(notice),
    listResultsForNotice(notice),
    getSummary(notice.id),
    notice.item_count > 1 ? listNoticeItems(notice) : Promise.resolve([]),
  ]);
  const now = new Date();
  const confirmedTons = summary?.tons_confirmed_at ? summary.tons : null;
  const price = getNoticeTonPrice({ ...toPriceInput(notice), confirmedTons });
  const sampleSummary = getSummarizer().mode === "sample";
  // 샘플 요약은 샘플 공고에만 붙인다. 실제 공고는 AI 키가 있어야 요약한다.
  const canSummarize = sampleSummary ? notice.source === "sample" : pdfFilesOf(notice).length > 0;
  const vatPercent = Math.round((price.vatRatio - 1) * 1000) / 10;
  // 예전 형식(문장)으로 만든 요약은 칸이 없다.
  const hasFields = !!summary?.fields?.length;
  // AI가 칸을 하나도 채우지 못한 요약. 읽은 PDF가 공고서가 아니었을 때 생긴다.
  const emptySummary = hasFields && summary!.fields!.every((field) => !field.value);
  const conditions = buildConditions(notice, summary?.fields ?? null);
  // 조달청 수량과 공고서 수량이 다르면 조달청 수량으로 낸 톤당 단가가 틀릴 수 있다. 톤수를 확인한 공고는 그 톤수로 계산하므로 알리지 않는다.
  const quantityCell = conditions.flatMap((group) => group.cells).find((cell) => cell.key === "quantity")!;
  const quantityDiffers = quantityCell.verdict === "diff" && confirmedTons === null;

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
              <Row label="추정 톤당 단가">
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
                {price.withoutVat !== null && quantityDiffers && (
                  <div className="mt-0.5 text-[12.5px] font-semibold text-amber-800">조달청 수량과 공고서 수량({quantityCell.read})이 달라 이 단가가 맞지 않을 수 있습니다. 공고서를 확인하세요.</div>
                )}
              </Row>
            </dl>
            {noticeItems.length > 0 ? (
              <NoticeItemsTable items={noticeItems} base={toPriceInput(notice)} />
            ) : (
              notice.item_count > 1 && <p className="mt-2 text-[12.5px] text-muted">품목별 수량을 아직 받지 않았습니다. 입찰 공고 화면에서 &lsquo;지금 수집&rsquo;을 누르면 받습니다.</p>
            )}
          </Panel>

          <EstimatePanel notice={notice} tons={price.tons} noticeTonPrice={price.withoutVat} vatRatio={price.vatRatio} />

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
              <Row label="참가자격 등록 마감">
                {notice.qualify_deadline ? (
                  <>
                    {formatDateTime(notice.qualify_deadline)} <b className="ml-1">{formatDday(daysUntil(notice.qualify_deadline, now))}</b>
                    <div className="mt-0.5 text-[12.5px] text-muted">이때까지 나라장터에 입찰참가자격이 등록돼 있어야 합니다.</div>
                  </>
                ) : (
                  "-"
                )}
              </Row>
              <Row label="입찰·계약 방법">
                {notice.bid_method ?? "-"} · {notice.contract_method ?? "-"}
              </Row>
              <Row label="낙찰 방법">{notice.award_method ?? "-"}</Row>
              <Row label="기초금액">
                {notice.basis?.length ? (
                  notice.basis.map((row) => {
                    const kind = getBasisKind(row.amount, notice.budget_amount);
                    return (
                    <div key={row.bidClassNo}>
                      {notice.basis!.length > 1 && <span className="text-muted">입찰 분류 {row.bidClassNo}: </span>}
                      <b>{formatWon(row.amount)}</b>
                      {kind === "unit" && <span className="ml-1 rounded border border-line bg-canvas px-1 py-px text-[11.5px] font-bold text-muted">단위당 단가</span>}
                      {kind === "unclear" && <span className="ml-1 text-[12.5px] font-semibold text-amber-800">배정예산과 차이가 큽니다. 공고서를 확인하세요.</span>}
                      <span className="ml-1 text-[12.5px] text-muted">
                        {row.rangeLow !== null && row.rangeHigh !== null ? `예비가격 범위 ${row.rangeLow}% ~ +${Math.abs(row.rangeHigh)}%` : ""}
                        {row.openedAt ? ` · 공개 ${formatDateTime(row.openedAt)}` : ""}
                      </span>
                      {kind === "unit" && <div className="text-[12.5px] text-muted">단가계약이라 기초금액이 총액이 아니라 단위당 단가로 나옵니다.</div>}
                    </div>
                    );
                  })
                ) : (
                  <span className="text-faint">{notice.basis_checked_at ? "아직 공개 전" : "-"}</span>
                )}
              </Row>
              {notice.change_reason && <Row label="변경 사유">{notice.change_reason}</Row>}
              <Row label="첨부파일">
                <AttachmentList notice={notice} />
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
          </Panel>

          <Panel>
            <EligibilityText notice={notice} heading="h2" />
          </Panel>

          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">AI 조건 요약</h2>
            {sampleSummary &&
              (notice.source === "sample" ? (
                <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                  AI 키(ANTHROPIC_API_KEY)가 없어 <b>샘플 요약</b>이 나옵니다. 내용은 지어낸 것입니다.
                </p>
              ) : (
                <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">AI 키(ANTHROPIC_API_KEY)가 없어 요약을 새로 만들 수 없습니다. 이미 만든 요약은 그대로 보입니다.</p>
              ))}
            <ConditionsTable groups={conditions} emptyLabel={!hasFields ? "요약 전이라 비어 있는 항목" : emptySummary ? "AI가 읽지 못한 항목" : "공고서에 없는 항목"} />
            {emptySummary && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                AI가 읽은 PDF({summary?.source_file ?? "첨부파일"})에서 조건을 찾지 못했습니다. 공고서가 아닌 파일일 수 있습니다. 공고문이 hwp로만 올라온 공고라면 첨부파일을 직접 확인해 주세요.
              </p>
            )}
            {hasFields && !!summary?.notes?.length && (
              <div className="mt-3">
                <h3 className="mb-1 text-[13.5px] font-extrabold text-ink">특이사항</h3>
                <ul className="list-disc space-y-0.5 pl-5 text-[13.5px] text-ink">
                  {summary.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
            {summary && !hasFields && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">이 공고의 요약은 예전 형식(문장)으로 만든 것이라 표에 나오지 않습니다. &lsquo;다시 만들기&rsquo;를 눌러 주세요.</p>
            )}
            {summary ? (
              <>
                <dl className="mt-3">
                  <Row label="읽은 톤수">
                    {summary.tons ? (
                      <>
                        <b>{formatNumber(summary.tons, 3)}톤</b>{" "}
                        {summary.tons_confirmed_at ? (
                          <span className="text-[12.5px] font-semibold text-emerald-800">확인됨 · {summary.tons_confirmed_by} · {formatDateTime(summary.tons_confirmed_at)}</span>
                        ) : (
                          <span className="text-[12.5px] font-semibold text-amber-800">확인 전이라 단가 계산에 쓰지 않습니다</span>
                        )}
                        {summary.tons_quote && <div className="mt-1 border-l-2 border-line pl-2 text-[12.5px] text-muted">{summary.tons_quote}</div>}
                      </>
                    ) : (
                      <span className="text-faint">공고서에서 톤수를 찾지 못했습니다. 아는 값이 있으면 직접 넣어 확인하세요.</span>
                    )}
                    <div className="mt-2">
                      <ConfirmTonsForm key={`${summary.created_at}-${summary.tons_confirmed_at}`} noticeId={notice.id} tons={summary.tons} confirmed={!!summary.tons_confirmed_at} />
                    </div>
                  </Row>
                </dl>
                <p className="mt-3 text-[12.5px] text-faint">
                  &lsquo;조달청&rsquo;은 조달청이 정해진 값으로 준 것이고, &lsquo;AI&rsquo;는 AI가 {summary.source_file ?? "공고서"}에서 읽은 것입니다({summary.model}, {formatDateTime(summary.created_at)}
                  {summary.created_by ? `, ${summary.created_by}` : ""}). 참가 가능 여부는 판정하지 않습니다. 두 값이 다르면 공고서 원문을 확인하세요.
                </p>
              </>
            ) : (
              <p className="mt-3 text-[13.5px] text-muted">
                {canSummarize
                  ? "아직 공고서를 읽지 않았습니다. AI가 공고서(PDF)를 읽어 빈 칸을 채웁니다. 마감 전 공고는 수집할 때 자동으로 요약합니다."
                  : "이 공고에는 PDF 공고서가 없어 AI가 읽을 수 없습니다. 조달청이 준 값만 보입니다. 첨부파일을 직접 확인해 주세요."}
              </p>
            )}
            {canSummarize && (
              <div className="mt-3">
                <SummarizeForm noticeId={notice.id} models={[...SUMMARY_MODELS]} defaultModel={defaultSummaryModel()} exists={!!summary} sample={sampleSummary} />
              </div>
            )}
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
            {results.length === 0 ? (
              <p className="text-[13.5px] text-muted">아직 개찰 결과가 없습니다.</p>
            ) : (
              <ul className="space-y-1.5">
                {results.map((result) => {
                  // 품목을 나눠 입찰한 공고는 어느 품목의 결과인지 함께 적는다.
                  const lot = lotItem(noticeItems, result.bid_class_no);
                  return (
                    <li key={result.id}>
                      <Link href={`/bid/result/detail?id=${result.id}`} className="text-[13.5px] font-semibold text-brand-navy hover:underline">
                        {lot && <span className="text-ink">{lot.item_name ?? `${result.bid_class_no}번`} · </span>}
                        {!lot && results.length > 1 && <span className="text-ink">{result.bid_class_no}번 · </span>}
                        {!result.bidder_count
                          ? "개찰 결과 없음(유찰 등)"
                          : `참여 ${formatNumber(result.bidder_count)}곳 · ${result.winner_amount ? `낙찰 ${formatWon(result.winner_amount)}` : "낙찰자 미정"}`}{" "}
                        →
                      </Link>
                    </li>
                  );
                })}
              </ul>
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
