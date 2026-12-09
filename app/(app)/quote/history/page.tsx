import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ColumnFilterButton } from "../_components/column-filter";
import { smallSecondaryButtonClass } from "../_components/fields";
import { HistoryFilters, PeriodSwitch } from "../_components/history-filters";
import { BulkProgress, DeleteSelected, ExportMenu, SelectAll, SelectBox, SelectToggle } from "../_components/receipt-select";
import { SavedProgress } from "../_components/progress-panel";
import { TempBadge } from "../_components/temp-badge";
import {
  COLUMNS,
  PAGE_SIZES,
  amountOf,
  columnOptions,
  filterReceipts,
  filtersToQuery,
  readFilters,
  sortReceipts,
  specLabel,
  stageCounts,
  type ColumnKey,
  type ReceiptRecord,
} from "../_lib/history";
import { loadAllReceipts } from "../_lib/history-db";

type Search = Promise<Record<string, string | string[] | undefined>>;


export default function HistoryPage(props: { searchParams: Search }) {
  return (
    <Suspense>
      <Screen searchParams={props.searchParams} />
    </Suspense>
  );
}

const won = (value: number | null) => (value === null ? "" : value.toLocaleString("ko-KR"));

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;
/** 넓을 때 쓰는 표의 열. 너비를 적지 않은 아파트명이 남는 자리를 쓴다. */
// 열 너비: 보통은 px 로 고정하고, 표가 넓으면(1200px 이상, 옆 메뉴를 접었을 때 등) 표 너비의 비율로 바꿔 남는 자리가
// 아파트명 한 칸에 몰리지 않고 모든 열에 고르게 나뉜다(2026-12-04 담당자 요청). 아파트명은 남는 자리를 받는다.
const LAYOUT: Record<ColumnKey, { width: string; align: keyof typeof ALIGN }> = {
  no: { width: "w-[88px] @min-[1200px]:w-[8.2%]", align: "left" },
  date: { width: "w-[86px] @min-[1200px]:w-[8%]", align: "left" },
  name: { width: "", align: "left" },
  product: { width: "w-[94px] @min-[1200px]:w-[9.5%]", align: "left" },
  spec: { width: "w-[56px] @min-[1200px]:w-[5.2%]", align: "center" },
  qty: { width: "w-[56px] @min-[1200px]:w-[5.2%]", align: "right" },
  price: { width: "w-[106px] @min-[1200px]:w-[9.8%]", align: "right" },
  amount: { width: "w-[78px] @min-[1200px]:w-[7.2%]", align: "right" },
  status: { width: "w-[122px] @min-[1200px]:w-[11.3%]", align: "left" },
  payment: { width: "w-[66px] @min-[1200px]:w-[7%]", align: "left" },
  contact: { width: "w-[74px] @min-[1200px]:w-[6.9%]", align: "center" },
};

async function Screen({ searchParams }: { searchParams: Search }) {
  await requireAllowedUser();

  const params = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  // 기간이 없으면 최근 1달(readFilters). 목록·카드가 같은 기간을 쓴다.
  const filters = readFilters(params, today);
  const sizeParam = Math.trunc(Number(params.size));
  const size = (PAGE_SIZES as readonly number[]).includes(sizeParam) ? sizeParam : PAGE_SIZES[0];

  let all: ReceiptRecord[];
  try {
    all = await loadAllReceipts();
  } catch (error) {
    return (
      <>
        <PageHead title="이력관리" />
        <Panel>
          <p className="py-10 text-center text-muted">이력을 불러오지 못했습니다. {error instanceof Error ? error.message : ""}</p>
        </Panel>
      </>
    );
  }

  const found = sortReceipts(filterReceipts(all, filters), filters.sort);
  const pages = Math.max(1, Math.ceil(found.length / size));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const first = (page - 1) * size;
  const rows = found.slice(first, first + size);
  // 날짜 범위에서 연도를 바로 고를 수 있게, 이력이 있는 연도를 최근 것부터 넘긴다.
  const years = [...new Set(all.map((r) => r.receipt_date.slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
  const options = columnOptions(all, filters);

  const query = filtersToQuery(filters);
  const listHref = (extra: Record<string, string>) => {
    const next = new URLSearchParams(query);
    if (size !== PAGE_SIZES[0]) next.set("size", String(size));
    for (const [key, value] of Object.entries(extra)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next.size ? `/quote/history?${next}` : "/quote/history";
  };
  // 상세에서 '목록으로'를 누르면 지금 보던 조건과 페이지로 돌아온다.
  const from = listHref({ page: page > 1 ? String(page) : "" }).replace(/^\/quote\/history\??/, "");
  const detailHref = (id: number) => `/quote/history/detail?id=${id}${from ? `&from=${encodeURIComponent(from)}` : ""}`;

  const filterButton = (key: ColumnKey, label: string, variant: "header" | "chip") => (
    <ColumnFilterButton
      column={key}
      label={label}
      options={options[key]}
      filters={filters}
      size={size}
      variant={variant}
      align={variant === "chip" ? "left" : ["payment", "contact", "amount"].includes(key) ? "right" : "left"}
    />
  );

  return (
    // '선택'을 누르면 이 상자에 data-selecting 이 붙어 체크 칸이 펼쳐진다.
    // 기본 크기를 브라우저 110% 로 본 것처럼 키운다(2026-12-05 담당자 요청: 글자가 작다). 위쪽 메뉴·왼쪽 메뉴는 그대로, 휴대폰(900px 아래)도 그대로.
    // 목록 상자가 화면 아래까지 채운다(접수가 적거나 없어도 아래에 큰 빈 곳이 남지 않게, 2026-12-06 담당자 요청).
    // 위쪽 메뉴(64) + 본문 위아래 여백(48)을 뺀 높이. 900px 이상은 1.1배로 그리므로 1.1로 나눈다.
    // 창을 줄여도 전체화면 때 모양(표)을 그대로 두고 브라우저가 가로·세로로 스크롤한다(2026-12-06 담당자 요청).
    // 최소 너비 1040px(1.1배면 약 1144px): 표 모양이 유지되는 가장 작은 너비. 1180px 이었을 때 1530px 화면에서 옆 메뉴를 펴면 오른쪽으로 밀려 잘렸다(2026-12-07).
    // 휴대폰(720px 이하)은 최소 너비 없이 카드 모양 그대로.
    <div
      id="receipt-list"
      className="group/list flex flex-col min-[721px]:min-h-[calc(100dvh-112px)] min-[721px]:min-w-[1040px] min-[900px]:min-h-[calc((100dvh-112px)/1.1)] min-[900px]:[zoom:1.1]"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 [&>div:first-child]:mb-0">
        {/* 제목 바로 옆에 기간 빠른 선택(1주 · 1달 · 전체, 기본 1달). 목록·카드·내보내기가 같은 기간을 쓴다. */}
        <div className="flex flex-wrap items-center gap-3 [&>div:first-child]:mb-0">
          <PageHead title="이력관리" />
          <PeriodSwitch filters={filters} size={size} today={today} />
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href="/quote/import" className={smallSecondaryButtonClass}>
            불러오기
          </Link>
          {/* 회사 접수내역 양식의 엑셀(.xlsx)로 받는다. 검색 결과 전체, 고른 이력, 기간 중에서 고른다. */}
          <ExportMenu key={`export-${query}&${page}`} query={query.toString()} found={found.length} />
        </div>
      </div>
      <HistoryFilters filters={filters} counts={stageCounts(all, filters, today)} size={size} years={years} today={today} />

      {/* 공용 Panel 과 같은 모양에 남는 높이를 채우는 상자(아래 여백 없음) */}
      <section className="flex flex-1 flex-col rounded-xl border border-line bg-white px-5 py-[18px]">
        {/* 목록 상자 맨 위의 작은 도구 줄: '선택'(누르면 줄 앞에 체크 칸)과 고른 뒤의 동작. 눈에 덜 띄게 작게 둔다.
            상자 위쪽 여백(18px)을 당겨 버튼 위·아래 빈 곳을 똑같이 10px 로 맞춘다. */}
        <div className="-mt-2 mb-2.5 flex flex-wrap items-center gap-1.5">
          <SelectToggle />
          {/* 페이지나 조건이 바뀌면 고른 것을 처음부터 센다. */}
          <BulkProgress key={`progress-${query}&${page}`} />
          <DeleteSelected key={`${query}&${page}`} />
        </div>
        {/* 자리가 좁으면(분할 화면, 휴대폰) 표 대신 카드로 보여 준다. 가로로 밀지 않는다. */}
        <div className="@container">
          <div className="mb-3 flex flex-wrap gap-1.5 @min-[950px]:hidden" aria-label="항목별 정렬·필터">
            {COLUMNS.map((column) => (
              <span key={column.key}>{filterButton(column.key, column.label, "chip")}</span>
            ))}
          </div>

          <table className="hidden w-full table-fixed border-collapse text-[12.5px] tabular-nums @min-[950px]:table">
            <colgroup>
              {/* 선택 칸은 평소에 너비 0으로 접혀 있다. 열이 밀리지 않게 칸은 남겨 둔다. */}
              <col className="w-0 group-data-[selecting=true]/list:w-[34px]" />
              <col className="w-[44px]" />
              {COLUMNS.map((column) => (
                <col key={column.key} className={LAYOUT[column.key].width} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-y border-line bg-[#f6f8fb] text-muted">
                <th scope="col" className="p-0 text-center group-data-[selecting=true]/list:px-1.5">
                  <SelectAll key={`${query}&${page}`} />
                </th>
                <th scope="col" className="px-1 py-1 text-center font-semibold">
                  번호
                </th>
                {COLUMNS.map((column) => (
                  <th key={column.key} scope="col" className={`px-1 py-1 ${ALIGN[LAYOUT[column.key].align]}`}>
                    {filterButton(column.key, column.label, "header")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, index) => (
                // 줄 어디를 눌러도 상세로 간다. 진행 상태 체크는 그 위에 따로 눌린다.
                <tr key={r.id} className="relative h-[40px] border-b border-line-soft bg-white align-middle hover:bg-brand-sky-pale">
                  <td className="p-0 text-center group-data-[selecting=true]/list:px-1.5">
                    <SelectBox id={r.id} quoteNo={r.quote_no} />
                  </td>
                  {/* 검색 결과 안에서의 순번. 페이지를 넘겨도 이어서 센다. */}
                  <td className="px-1 py-1 text-center text-faint">{first + index + 1}</td>
                  <td className="relative z-10 px-1.5 py-1">
                    <SavedProgress compact sweep receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
                  </td>
                  <td className="px-1.5 py-1 font-bold whitespace-nowrap text-brand-navy">{r.quote_no}</td>
                  <td className="px-1.5 py-1 whitespace-nowrap">
                    {r.receipt_date}
                  </td>
                  <td className="px-1.5 py-1">
                    <Link
                      href={detailHref(r.id)}
                      title={[r.apartment_name, r.sido, r.sigungu].filter(Boolean).join(" · ")}
                      className="block truncate font-bold text-brand-navy after:absolute after:inset-0 after:content-[''] focus-visible:outline-3 focus-visible:outline-brand-sky"
                    >
                      {r.apartment_name}
                    </Link>
                  </td>
                  <Lines record={r} value={(i) => <span title={i.product_name}>{i.product_name}</span>} />
                  <Lines record={r} value={specLabel} align="center" />
                  <Lines record={r} value={(i) => won(i.qty)} align="right" />
                  <Lines record={r} value={(i) => <UnitPrice item={i} />} align="right" />
                  <Lines record={r} value={(i) => won(amountOf(i))} align="right" />
                  <td className="px-1.5 py-1" title={r.payment_terms ?? ""}>
                    <span className="block truncate">{r.payment_terms ?? "-"}</span>
                  </td>
                  <td className="truncate px-1.5 py-1 text-center" title={r.contact_name ?? ""}>
                    {r.contact_name ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="grid grid-cols-1 gap-2 @min-[600px]:grid-cols-2 @min-[950px]:hidden">
            {rows.map((r, index) => (
              <Card key={r.id} number={first + index + 1} record={r} href={detailHref(r.id)} />
            ))}
          </ul>
        </div>
        {/* 없으면 안내를 남는 자리 가운데에, 페이지 줄은 상자 맨 아래에 */}
        {rows.length === 0 && <p className="grid flex-1 place-items-center py-8 text-center text-muted">조건에 맞는 접수가 없습니다.</p>}
        <div className="mt-auto">
          <Pager page={page} pages={pages} size={size} total={found.length} href={listHref} />
        </div>
      </section>
    </div>
  );
}

/**
 * 페이지 번호 줄. 번호는 가운데, 왼쪽에 총 건수와 쪽 이동 칸, 오른쪽에 한 페이지에 볼 건수.
 * 페이지가 많으면 처음·끝 번호와 지금 페이지 둘레만 보여 주고 사이는 '…'로 줄인다. 번호를 적어 바로 갈 수도 있다.
 */
function Pager({
  page,
  pages,
  size,
  total,
  href,
}: {
  page: number;
  pages: number;
  size: number;
  total: number;
  href: (extra: Record<string, string>) => string;
}) {
  const to = (n: number) => href({ page: n > 1 ? String(n) : "" });
  const numbers = pageNumbers(page, pages);
  const step = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-[13px] font-bold tabular-nums min-[480px]:h-9 min-[480px]:min-w-9";
  const arrow = (n: number, label: string, name: string) =>
    n < 1 || n > pages ? (
      <span className={`${step} text-line`} aria-hidden>
        {label}
      </span>
    ) : (
      <Link href={to(n)} aria-label={name} className={`${step} text-muted hover:bg-[#f1f3f7] hover:text-brand-navy`} scroll={false}>
        {label}
      </Link>
    );
  // 쪽 이동 칸은 지금 검색 조건을 그대로 실어 보낸다.
  const keep = [...new URLSearchParams(href({ page: "" }).replace(/^\/quote\/history\??/, ""))];

  return (
    <div className="mt-4 grid grid-cols-1 items-center justify-items-center gap-3 text-[12.5px] text-muted min-[820px]:grid-cols-[1fr_auto_1fr]">
      <nav aria-label="페이지" className="flex items-center gap-0.5 min-[820px]:col-start-2 min-[820px]:row-start-1">
        {arrow(page - 1, "‹", "이전 페이지")}
        {numbers.map((n, i) =>
          n === 0 ? (
            // 글자 '…'는 아래쪽에 붙어 보여서, 가운데에 작은 점 세 개를 그린다.
            <span key={`gap-${i}`} className={`${step} gap-[3px] text-faint`} aria-hidden>
              <span className="size-[3px] rounded-full bg-current" />
              <span className="size-[3px] rounded-full bg-current" />
              <span className="size-[3px] rounded-full bg-current" />
            </span>
          ) : n === page ? (
            <span key={n} aria-current="page" className={`${step} bg-brand-navy text-white`}>
              {n}
            </span>
          ) : (
            <Link key={n} href={to(n)} className={`${step} text-ink hover:bg-[#f1f3f7]`} scroll={false}>
              {n}
            </Link>
          ),
        )}
        {arrow(page + 1, "›", "다음 페이지")}
      </nav>
      <form action="/quote/history" className="flex items-center gap-1.5 tabular-nums min-[820px]:col-start-1 min-[820px]:row-start-1 min-[820px]:justify-self-start">
        <span className="text-faint">총 {total.toLocaleString("ko-KR")}건</span>
        {pages > 1 && (
          <>
            <span aria-hidden className="text-line">
              |
            </span>
            {keep.map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
            <input
              name="page"
              type="number"
              min={1}
              max={pages}
              aria-label={`갈 페이지 (1~${pages})`}
              placeholder={String(page)}
              className="h-8 w-14 rounded-md border border-line bg-white px-1.5 text-center text-[12.5px] text-ink [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="text-faint">/ {pages.toLocaleString("ko-KR")}쪽</span>
          </>
        )}
      </form>
      {/* 한 페이지에 볼 건수. 붙어 있는 세 칸 중 하나를 누른다. */}
      <span role="group" aria-label="한 페이지에 볼 건수" className="inline-flex rounded-lg bg-[#f1f3f7] p-0.5 min-[820px]:justify-self-end">
        {PAGE_SIZES.map((n) =>
          n === size ? (
            <span key={n} aria-current="true" className="rounded-md bg-white px-2.5 py-1 text-[12px] font-bold text-brand-navy shadow-sm">
              {n}개
            </span>
          ) : (
            <Link
              key={n}
              href={href({ size: n === PAGE_SIZES[0] ? "" : String(n), page: "" })}
              className="rounded-md px-2.5 py-1 text-[12px] font-semibold text-muted hover:text-brand-navy"
              scroll={false}
            >
              {n}개
            </Link>
          ),
        )}
      </span>
    </div>
  );
}

/** 보여 줄 페이지 번호. 0 은 '…'. 늘 7칸 이하(1 … 4 5 6 … 40). */
function pageNumbers(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 0, pages];
  if (page >= pages - 3) return [1, 0, pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, 0, page - 1, page, page + 1, 0, pages];
}

/** 단가 칸. 임의단가는 같은 칸에서 숫자 앞에 표시해 숫자의 오른쪽 줄을 맞춘다. */
function UnitPrice({ item }: { item: ReceiptRecord["items"][number] }) {
  return (
    <span className="flex items-center justify-between gap-1">
      {item.price_is_temp && <TempBadge />}
      <span className="ml-auto">{won(item.unit_price)}</span>
    </span>
  );
}

/** 좁은 화면에서 접수 한 건. 카드 어디를 눌러도 상세로 간다. */
function Card({ number, record: r, href }: { number: number; record: ReceiptRecord; href: string }) {
  return (
    <li className="relative flex min-w-0 flex-col rounded-lg border border-line p-3 text-[13px] tabular-nums hover:border-brand-sky">
      {/* 진행 상태를 맨 위에 두어 바로 체크한다. */}
      <div className="relative z-10 mb-2 border-b border-line-soft pb-2">
        <SavedProgress sweep receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
      </div>
      <p className="flex flex-wrap items-center justify-between gap-x-2">
        <span className="flex items-center gap-2">
          <SelectBox id={r.id} quoteNo={r.quote_no} />
          <span className="text-[12px] text-faint">{number}</span>
          <strong className="text-[14px] text-brand-navy">{r.quote_no}</strong>
        </span>
        <span className="text-[11.5px] text-faint">
          접수일 {r.receipt_date}
        </span>
      </p>
      <Link href={href} className="mt-1 font-bold break-words text-brand-navy after:absolute after:inset-0 after:content-['']">
        {r.apartment_name}
      </Link>
      <p className="text-[11.5px] text-faint">{[r.sido, r.sigungu].filter(Boolean).join(" ")}</p>
      {r.items.map((item) => (
        <div key={item.line_no} className="mt-2 border-t border-line-soft pt-2">
          <p className="break-words">
            {item.product_name} {specLabel(item)} {item.qty !== null && `· ${won(item.qty)}포`}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3">
            <span className="flex items-center gap-1 text-muted">
              {item.unit_price !== null && `단가 ${won(item.unit_price)}원`}
              {item.price_is_temp && <TempBadge />}
            </span>
            <strong className="ml-auto">{amountOf(item) !== null && `${won(amountOf(item))}원`}</strong>
          </div>
        </div>
      ))}
      <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-line-soft pt-2 text-[12px]">
        {[
          ["결제방식", r.payment_method ?? null],
          ["결제일", r.payment_terms],
          ["담당자", r.contact_name],
        ].map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-faint">{name}</dt>
            <dd className="break-words">{value ?? "-"}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

/** 품목이 여러 줄이면 열마다 같은 높이의 줄로 맞춘다. */
function Lines({
  record,
  value,
  align = "left",
}: {
  record: ReceiptRecord;
  value: (item: ReceiptRecord["items"][number]) => React.ReactNode;
  align?: keyof typeof ALIGN;
}) {
  return (
    <td className={`px-1.5 py-1 ${ALIGN[align]}`}>
      {record.items.map((item) => (
        <span key={item.line_no} className="block h-[20px] truncate leading-[20px]">
          {value(item)}
        </span>
      ))}
    </td>
  );
}
