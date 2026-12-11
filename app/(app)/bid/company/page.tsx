import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ActionButton } from "../_components/action-button";
import { SampleNotice } from "../_components/badges";
import { AnalysisRebuild } from "../_components/analysis-rebuild";
import { CompanyTabs } from "../_components/company-tabs";
import { ItemPicker } from "../_components/item-picker";
import { lastPageOf, PAGE_SIZE, Pager, parsePage } from "../_components/pager";
import { Segmented } from "../_components/segmented";
import { REBUILD_STEPS } from "../_lib/analysis";
import { getAnalysisTime, getPendingCount, listCompaniesOfItems, type CompanySort } from "../_lib/company";
import { refreshAnalysisAction } from "../_lib/company-actions";
import { formatNumber } from "../_lib/format";
import { formatDate, formatDateTime } from "@/lib/shared/date-format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** 받아 오는 업체 수. 이것을 PAGE_SIZE 씩 나눠 쪽으로 보여 준다 */
const LIMIT = 300;

export default function BidCompanyPage({ searchParams }: { searchParams: SearchParams }) {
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
  const source = currentSource();
  const items = await listItems();
  const itemIds = parseItemIds(
    one(params.item),
    items.map((item) => item.id),
  );
  const itemText = itemIds.join(",");
  const keyword = one(params.q).slice(0, 40);
  const sort: CompanySort = one(params.sort) === "valid" ? "valid" : "win";
  const [companies, analyzedAt, pending] = await Promise.all([listCompaniesOfItems({ itemIds, keyword, sort, limit: LIMIT }), getAnalysisTime(), getPendingCount()]);
  const page = parsePage(one(params.p), lastPageOf(companies.length));
  const pageRows = companies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // 품목을 뺀 나머지 조건의 주소 뒷부분. 품목 고르기와 정렬 단추가 같이 쓴다.
  const rest = (nextSort: CompanySort) => {
    const query = new URLSearchParams();
    if (nextSort === "valid") query.set("sort", "valid");
    if (keyword) query.set("q", keyword);
    return query;
  };
  const sortHref = (nextSort: CompanySort) => {
    const query = rest(nextSort);
    if (itemText) query.set("item", itemText);
    const text = query.toString();
    return text ? `/bid/company?${text}` : "/bid/company";
  };

  return (
    <>
      <PageHead title="업체 분석" note={pending > 0 ? `아직 집계하지 않은 개찰 ${formatNumber(pending)}건` : analyzedAt ? `집계 최신 · 마지막 변경 ${formatDateTime(analyzedAt)}` : "아직 집계한 적이 없습니다"} />
      {source === "sample" && <SampleNotice />}
      <CompanyTabs active="company" />

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemPicker key={itemText} path="/bid/company" items={items.map((item) => ({ id: item.id, name: item.name }))} selected={itemIds} baseQuery={rest(sort).toString()} />
          <form action="/bid/company" className="flex items-center gap-2">
            {itemText && <input type="hidden" name="item" value={itemText} />}
            {sort === "valid" && <input type="hidden" name="sort" value="valid" />}
            <input type="search" name="q" defaultValue={keyword} placeholder="업체명 또는 사업자번호" aria-label="업체명 또는 사업자번호" className="h-8 w-56 rounded-md border border-line bg-white px-2 text-body text-ink" />
            <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-body font-bold text-brand-navy hover:bg-brand-sky-pale">
              찾기
            </button>
          </form>
          <Segmented
            label="정렬"
            options={[
              { label: "낙찰 많은 순", href: sortHref("win"), active: sort === "win" },
              { label: "투찰 많은 순", href: sortHref("valid"), active: sort === "valid" },
            ]}
          />
        </div>

        <p className="mb-3 text-sub text-muted">
          개찰 순위표에 나온 업체입니다. 업체는 사업자번호로 묶습니다(이름이 같은 다른 업체가 있습니다). &lsquo;유효 투찰&rsquo;은 낙찰하한선 미달 등으로 무효가 된 투찰을 뺀 수입니다. 업체명을 누르면 그 업체가 쓴
          톤당 단가를 봅니다.
          {itemIds.length > 1 && " 품목을 여러 개 골라 횟수는 고른 품목을 더한 값입니다."}
        </p>

        {companies.length === 0 ? (
          <p className="py-10 text-center text-muted">{analyzedAt ? "조건에 맞는 업체가 없습니다." : "아직 집계하지 않았습니다. 아래 ‘지금 집계’를 눌러 주세요."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-body">
              <thead>
                <tr className="border-b border-line text-left text-sub text-faint">
                  <th className="px-2 py-2 font-semibold">업체</th>
                  <th className="px-2 py-2 font-semibold">사업자번호</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰</th>
                  <th className="px-2 py-2 text-right font-semibold">유효 투찰</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰 비율</th>
                  <th className="px-2 py-2 font-semibold">최근 투찰</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((company) => (
                  <tr key={company.biz_no} className="border-b border-line-soft">
                    <td className="px-2 py-2">
                      <Link href={`/bid/company/detail?biz=${company.biz_no}${itemIds.length === 1 ? `&item=${itemIds[0]}` : ""}`} className="font-semibold text-brand-navy hover:underline">
                        {company.name ?? "(이름 없음)"}
                      </Link>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-muted">{company.biz_no}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-ink">{formatNumber(company.bid_count)}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-ink">{formatNumber(company.valid_count)}</td>
                    <td className="px-2 py-2 text-right font-semibold whitespace-nowrap text-ink">{formatNumber(company.win_count)}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{company.valid_count > 0 ? `${((company.win_count / company.valid_count) * 100).toFixed(1)}%` : "-"}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-muted">{formatDate(company.last_bid_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager
          page={page}
          total={companies.length}
          shown={pageRows.length}
          href={(to) => {
            const query = new URLSearchParams(sortHref(sort).split("?")[1] ?? "");
            if (to > 1) query.set("p", String(to));
            const text = query.toString();
            return text ? `/bid/company?${text}` : "/bid/company";
          }}
          cap={companies.length >= LIMIT ? `앞의 ${LIMIT}곳까지만 넘겨 볼 수 있습니다. 업체명이나 사업자번호로 찾아 주세요.` : undefined}
        />
      </Panel>

      <Panel>
        <h2 className="mb-2 text-body font-bold text-ink">집계</h2>
        <p className="mb-3 text-sub text-muted">
          업체별 횟수와 1순위·낙찰자 집계는 미리 계산해 둔 값입니다. 개찰 결과를 받을 때 바뀐 개찰만 자동으로 다시 집계합니다.
          {pending > 0 ? ` 지금 집계하지 않은 개찰이 ${formatNumber(pending)}건 있습니다.` : " 지금은 집계할 개찰이 없습니다."} 조달청 API는 부르지 않습니다.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton action={refreshAnalysisAction} fields={{}} label="지금 집계" pendingLabel="집계하는 중…" primary={pending > 0} />
          <AnalysisRebuild steps={REBUILD_STEPS} />
        </div>
        <p className="mt-2 text-sub text-faint">&lsquo;전체 다시 집계&rsquo;는 숫자가 맞지 않아 보이거나 품목을 바꾼 뒤에만 씁니다. 5분쯤 걸리고, 끝날 때까지 이 창을 열어 두어야 합니다.</p>
      </Panel>
    </>
  );
}
