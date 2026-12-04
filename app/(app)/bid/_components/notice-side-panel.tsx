import Link from "next/link";
import { buildConditions } from "../_lib/conditions";
import { formatDateTime, formatNumber, formatWon } from "../_lib/format";
import { lotItem } from "../_lib/notice-items";
import { getBasisKind, getNoticeTonPrice } from "../_lib/price";
import { listNoticeItems, listNoticeVersions, listResultsForNotice, toPriceInput, type NoticeRow } from "../_lib/queries";
import { getSummary } from "../_lib/summary";
import { KindBadge, UrgentBadge } from "./badges";
import { ConditionsCompact } from "./conditions-compact";
import { EstimatePanel } from "./estimate-panel";
import { ReviewForm } from "./review-controls";
import { ReviewSegment } from "./review-segment";
import { ScheduleBox } from "./schedule-box";

export const SIDE_TABS = [
  { value: "info", label: "공고 정보" },
  { value: "price", label: "가격 분석" },
  { value: "log", label: "메모와 결과" },
] as const;
export type SideTab = (typeof SIDE_TABS)[number]["value"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 first:mt-3">
      <h3 className="mb-1.5 text-[12.5px] font-extrabold text-brand-navy">{title}</h3>
      {children}
    </section>
  );
}

/** 항목과 값 두 칸짜리 표. 값은 왼쪽에 붙인다. */
function InfoTable({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full table-fixed border-collapse text-[13px]">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-line-soft align-top last:border-b-0">
              <th scope="row" className="w-[92px] border-r border-line-soft bg-canvas px-2.5 py-1.5 text-left font-medium break-words text-muted">
                {label}
              </th>
              <td className="px-2.5 py-1.5 font-semibold break-words text-ink">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 입찰 공고 화면의 오른쪽 칸. 목록에서 고른 공고 한 건을 탭 세 개로 보여 준다.
 * 공고명, 단추, 탭은 위에 고정이고 탭 내용만 따로 스크롤된다.
 * 공고 상세 화면과 같은 자료를 읽는다. AI 요약 만들기와 톤수 확인은 상세 화면에만 있다.
 */
export async function NoticeSidePanel({
  notice,
  tab,
  periodValue,
  now,
  tabHref,
  periodHref,
}: {
  notice: NoticeRow;
  tab: SideTab;
  periodValue: string;
  now: Date;
  tabHref: (tab: SideTab) => string;
  periodHref: (period: string) => string;
}) {
  const summary = await getSummary(notice.id);
  const confirmedTons = summary?.tons_confirmed_at ? summary.tons : null;
  const price = getNoticeTonPrice({ ...toPriceInput(notice), confirmedTons });

  return (
    <aside aria-label="고른 공고" className="hidden min-h-0 flex-col rounded-xl border border-line bg-white min-[1500px]:flex">
      <div className="flex-none px-[18px] pt-4">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <KindBadge kind={notice.notice_kind} />
          <UrgentBadge name={notice.notice_name} />
        </div>
        <h2 className="text-[16.5px] leading-snug font-extrabold tracking-[-0.01em] text-ink">{notice.notice_name}</h2>
        <p className="mt-0.5 mb-2.5 text-[12px] break-words text-faint">
          {notice.notice_no}-{notice.notice_ord} · {notice.item_name ?? "품목 없음"} · {notice.demand_inst_name ?? "-"}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {notice.detail_url ? (
            <a href={notice.detail_url} target="_blank" rel="noreferrer" className="rounded-lg bg-brand-navy py-2 text-center text-[13px] font-bold text-white hover:bg-brand-navy-hover">
              나라장터 열기 ↗
            </a>
          ) : (
            <span className="rounded-lg bg-line-soft py-2 text-center text-[13px] font-bold text-faint">나라장터 주소 없음</span>
          )}
          <Link href={`/bid/detail?id=${notice.id}`} className="rounded-lg border border-brand-navy/30 bg-white py-2 text-center text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale">
            전체 화면으로 보기
          </Link>
        </div>
        <div className="mt-2.5">
          <ReviewSegment key={`${notice.id}-${notice.review_status}`} id={notice.id} status={notice.review_status} />
        </div>
        <nav aria-label="공고 내용" className="mt-3 grid grid-cols-3 border-b border-line">
          {SIDE_TABS.map((t) => (
            <Link
              key={t.value}
              href={tabHref(t.value)}
              scroll={false}
              prefetch={false}
              aria-current={t.value === tab ? "page" : undefined}
              className={`-mb-px border-b-2 py-2 text-center text-[13.5px] font-bold ${t.value === tab ? "border-brand-navy text-brand-navy" : "border-transparent text-muted hover:text-brand-navy"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* 공고나 탭이 바뀌면 key 가 달라져 이 칸의 스크롤이 맨 위로 돌아간다. */}
      <div key={`${notice.id}-${tab}`} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto rounded-b-xl px-[18px] pb-[18px] [scrollbar-gutter:stable]">
        {tab === "info" && <InfoTab notice={notice} now={now} summary={summary} price={price} />}
        {tab === "price" && (
          <div className="pt-3">
            <EstimatePanel notice={notice} tons={price.tons} noticeTonPrice={price.withoutVat} periodValue={periodValue} periodHref={periodHref} bare />
          </div>
        )}
        {tab === "log" && <LogTab notice={notice} />}
      </div>
    </aside>
  );
}

function InfoTab({ notice, now, summary, price }: { notice: NoticeRow; now: Date; summary: Awaited<ReturnType<typeof getSummary>>; price: ReturnType<typeof getNoticeTonPrice> }) {
  const hasFields = !!summary?.fields?.length;
  const emptySummary = hasFields && summary!.fields!.every((field) => !field.value);
  const conditions = buildConditions(notice, summary?.fields ?? null);

  return (
    <>
      {!notice.is_latest && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-700">이 차수 뒤에 정정된 공고가 있습니다.</p>}
      {notice.change_reason && (
        <Section title="달라진 점">
          <p className="border-l-[3px] border-amber-300 py-0.5 pl-2.5 text-[13.5px] text-ink">{notice.change_reason}</p>
        </Section>
      )}

      <Section title="일정">
        <ScheduleBox notice={notice} now={now} />
      </Section>

      <Section title="조건 요약">
        <ConditionsCompact groups={conditions} emptyText={!hasFields ? "요약 전" : emptySummary ? "읽지 못함" : "공고서에 없음"} />
        {hasFields && !!summary?.notes?.length && (
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13px] text-ink">
            {summary.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[12px] text-faint">
          출처의 &lsquo;조달청&rsquo;은 조달청이 준 값, &lsquo;AI&rsquo;는 AI가 공고서에서 읽은 값입니다. 참가 가능 여부는 판정하지 않습니다. 두 값이 다르면 공고서 원문을 확인하세요. 요약 만들기와 톤수 확인은 전체 화면에서 합니다.
        </p>
      </Section>

      <Section title="금액과 수량">
        <InfoTable
          rows={[
            [
              "배정예산",
              <>
                {formatWon(notice.budget_amount)} <span className="font-normal text-faint">부가세 포함</span>
              </>,
            ],
            [
              "추정가격",
              <>
                {formatWon(notice.estimated_price)} <span className="font-normal text-faint">부가세 제외</span>
              </>,
            ],
            [
              "수량",
              <>
                {formatNumber(notice.quantity, 2)} {notice.unit ?? ""}
                {price.tons !== null && notice.unit !== "톤" && <span className="font-normal text-faint"> = {formatNumber(price.tons, 3)}톤</span>}
                {notice.item_count > 1 && <span className="ml-1 text-amber-800">외 {notice.item_count - 1}개 품목</span>}
              </>,
            ],
            [
              "톤당 단가",
              price.withoutVat === null ? (
                <span className="font-normal text-faint">계산하지 못함</span>
              ) : (
                <>
                  {formatWon(price.withoutVat)} <span className="font-normal text-faint">부가세 제외</span>
                  {price.note && <div className="text-[12.5px] text-amber-800">{price.note}</div>}
                </>
              ),
            ],
          ]}
        />
      </Section>

      <Section title="공고 정보">
        <InfoTable
          rows={[
            ["공고기관", notice.notice_inst_name ?? "-"],
            ["수요기관", notice.demand_inst_name ?? "-"],
            ["입찰·계약 방법", `${notice.bid_method ?? "-"} · ${notice.contract_method ?? "-"}`],
            ["낙찰 방법", notice.award_method ?? "-"],
            [
              "기초금액",
              notice.basis?.length ? (
                notice.basis.map((row) => {
                  const kind = getBasisKind(row.amount, notice.budget_amount);
                  return (
                    <div key={row.bidClassNo}>
                      {notice.basis!.length > 1 && <span className="font-normal text-muted">입찰 분류 {row.bidClassNo}: </span>}
                      {formatWon(row.amount)}
                      {kind === "unit" && <span className="ml-1 rounded border border-line bg-canvas px-1 py-px text-[11.5px] font-bold text-muted">단위당 단가</span>}
                      {kind === "unclear" && <div className="text-[12.5px] text-amber-800">배정예산과 차이가 큽니다. 공고서를 확인하세요.</div>}
                    </div>
                  );
                })
              ) : (
                <span className="font-normal text-faint">{notice.basis_checked_at ? "아직 공개 전" : "-"}</span>
              ),
            ],
          ]}
        />
      </Section>
    </>
  );
}

async function LogTab({ notice }: { notice: NoticeRow }) {
  const [versions, results, noticeItems] = await Promise.all([listNoticeVersions(notice), listResultsForNotice(notice), notice.item_count > 1 ? listNoticeItems(notice) : Promise.resolve([])]);

  return (
    <>
      <Section title="검토 메모">
        <ReviewForm key={`${notice.id}-${notice.review_status}-${notice.reviewed_at}`} id={notice.id} status={notice.review_status} memo={notice.review_memo} />
        {notice.reviewed_at && <p className="mt-1.5 text-[12px] text-faint">마지막 변경 {formatDateTime(notice.reviewed_at)}</p>}
      </Section>

      <Section title="개찰 결과">
        {results.length === 0 ? (
          <p className="rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-muted">아직 개찰 결과가 없습니다.</p>
        ) : (
          <ul className="space-y-1.5">
            {results.map((result) => {
              const lot = lotItem(noticeItems, result.bid_class_no);
              return (
                <li key={result.id}>
                  <Link href={`/bid/result/detail?id=${result.id}`} className="text-[13.5px] font-semibold text-brand-navy hover:underline">
                    {lot && <span className="text-ink">{lot.item_name ?? `${result.bid_class_no}번`} · </span>}
                    {!lot && results.length > 1 && <span className="text-ink">{result.bid_class_no}번 · </span>}
                    {!result.bidder_count ? "개찰 결과 없음(유찰 등)" : `참여 ${formatNumber(result.bidder_count)}곳 · ${result.winner_amount ? `낙찰 ${formatWon(result.winner_amount)}` : "낙찰자 미정"}`} →
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="첨부파일">
        {notice.files.length === 0 ? (
          <p className="text-[13px] text-faint">첨부파일이 없습니다.</p>
        ) : (
          <ul className="space-y-1 text-[13.5px]">
            {notice.files.map((file, index) => (
              <li key={index} className="break-words">
                {file.url ? (
                  <a href={file.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-navy hover:underline">
                    {file.name}
                  </a>
                ) : (
                  file.name
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {versions.length > 1 && (
        <Section title="공고 차수">
          <ul className="space-y-1.5 text-[13px]">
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
        </Section>
      )}
    </>
  );
}
