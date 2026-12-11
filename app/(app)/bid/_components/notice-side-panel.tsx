import Link from "next/link";
import { buildConditions } from "../_lib/conditions";
import { formatWon } from "../_lib/format";
import { getBasisKind } from "../_lib/price";
import type { NoticeRow } from "../_lib/queries";
import { getSummary } from "../_lib/summary";
import { AttachmentList } from "./attachment-list";
import { KindBadge, StatusBadge } from "./badges";
import { ConditionsTable } from "./conditions-table";
import { EligibilityText } from "./eligibility-text";
import { FitHeightAside } from "./fit-height-aside";
import { ScheduleBox } from "./schedule-box";

export const SIDE_TABS = [
  { value: "info", label: "공고 정보" },
  { value: "conditions", label: "AI 조건 요약" },
] as const;
export type SideTab = (typeof SIDE_TABS)[number]["value"];

type Summary = Awaited<ReturnType<typeof getSummary>>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 first:mt-3">
      <h3 className="mb-1.5 text-[12.5px] font-extrabold text-brand-navy">{title}</h3>
      {children}
    </section>
  );
}

/**
 * 항목과 값 두 칸짜리 표. 값은 왼쪽에 붙인다.
 * 칸 너비를 미리 정하는 표(table-fixed)라 이름 칸 너비를 글자에 맞춰 늘릴 수 없다.
 * 가장 긴 이름('입찰·계약 방법')이 한 줄에 들어가는 너비로 둔다.
 */
function InfoTable({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full table-fixed border-collapse text-[13px]">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-line-soft align-top last:border-b-0">
              <th scope="row" className="w-[112px] whitespace-nowrap border-r border-line-soft bg-canvas px-2.5 py-1.5 text-left font-medium text-muted">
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
 * 입찰 공고 화면의 오른쪽 칸. 목록에서 고른 공고 한 건을 탭 두 개(공고 정보, AI 조건 요약)로 보여 준다.
 * 위 메뉴(4rem) 아래 창에 붙어 있어 목록을 스크롤해도 제자리에 있다.
 * 공고명, 단추, 탭은 위에 고정이고(검토 상태는 왼쪽 목록에서 바꾼다) 탭 내용만 따로 스크롤된다.
 * 가격 분석, 검토 메모, 개찰 결과, 공고 차수, AI 요약 만들기와 톤수 확인은 전체 화면(공고 상세)에만 있다.
 */
export async function NoticeSidePanel({
  notice,
  tab,
  now,
  tabHref,
}: {
  notice: NoticeRow;
  tab: SideTab;
  now: Date;
  tabHref: (tab: SideTab) => string;
}) {
  const summary = await getSummary(notice.id);

  return (
    <FitHeightAside label="고른 공고" className="sticky top-[76px] hidden h-[calc(100vh-100px)] flex-col rounded-xl border border-line bg-white min-[1500px]:flex">
      <div className="flex-none px-[18px] pt-4">
        <div className="mb-1 flex min-h-[26px] items-center gap-1.5">
          <KindBadge kind={notice.notice_kind} />
          {/* 검토 상태는 보여 주기만 한다. 바꾸는 것은 왼쪽 목록에서 한다. */}
          <StatusBadge status={notice.review_status} />
          <div className="ml-auto flex flex-none items-center gap-1.5">
            {notice.detail_url && (
              <a href={notice.detail_url} target="_blank" rel="noreferrer" className="rounded-md bg-brand-navy px-2 py-1 text-[12px] font-bold whitespace-nowrap text-white hover:bg-brand-navy-hover">
                나라장터 ↗
              </a>
            )}
            <Link href={`/bid/detail?id=${notice.id}`} className="rounded-md border border-brand-navy/30 bg-white px-2 py-1 text-[12px] font-bold whitespace-nowrap text-brand-navy hover:bg-brand-sky-pale">
              전체 화면
            </Link>
          </div>
        </div>
        <h2 className="text-[16.5px] leading-snug font-extrabold tracking-[-0.01em] text-ink">{notice.notice_name}</h2>
        <nav aria-label="공고 내용" className="mt-2 grid grid-cols-2 border-b border-line">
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
      <div key={`${notice.id}-${tab}`} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain rounded-b-xl px-[18px] pb-[18px] [scrollbar-gutter:stable]">
        {tab === "info" && <InfoTab notice={notice} now={now} />}
        {tab === "conditions" && <ConditionsTab notice={notice} summary={summary} />}
      </div>
    </FitHeightAside>
  );
}

function InfoTab({ notice, now }: { notice: NoticeRow; now: Date }) {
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

      <Section title="공고 정보">
        <InfoTable
          rows={[
            ["공고번호", `${notice.notice_no}-${notice.notice_ord}`],
            ["품목", notice.item_name ?? "품목 없음"],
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
                      {kind === "unit" && <span className="ml-1 rounded border border-line bg-canvas px-1 py-px text-[11.5px] font-bold text-muted whitespace-nowrap">단위당 단가</span>}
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

      <section className="mt-4 first:mt-3">
        <EligibilityText notice={notice} heading="h3" />
      </section>

      <Section title={`첨부파일${notice.files.length ? ` ${notice.files.length}개` : ""}`}>
        <AttachmentList notice={notice} />
      </Section>
    </>
  );
}

/** AI 조건 요약 탭. AI가 공고서에서 읽은 조건을 조달청 값과 함께 표로만 보여 준다. 특이사항, 요약 만들기는 전체 화면에 있다. */
function ConditionsTab({ notice, summary }: { notice: NoticeRow; summary: Summary }) {
  const hasFields = !!summary?.fields?.length;
  const emptySummary = hasFields && summary!.fields!.every((field) => !field.value);
  const conditions = buildConditions(notice, summary?.fields ?? null);

  return (
    <div className="mt-3">
      {/* 빈 칸이 '찾지 못함'인지 '아직 안 읽음'인지 알 수 있게, 요약이 없거나 하나도 못 읽었을 때만 알린다. */}
      {(!hasFields || emptySummary) && (
        <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          {!hasFields ? "아직 AI 요약이 없어 조달청 값만 나옵니다. 요약은 전체 화면에서 만듭니다." : "AI가 PDF에서 조건을 하나도 찾지 못했습니다. 첨부파일을 직접 확인해 주세요."}
        </p>
      )}
      <ConditionsTable compact groups={conditions} />
    </div>
  );
}

