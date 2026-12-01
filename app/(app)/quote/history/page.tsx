import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { HistoryFilters } from "../_components/history-filters";
import { SavedProgress } from "../_components/progress-panel";
import {
  LONG_WAIT_DAYS,
  PAGE_SIZE,
  SOURCE_LABEL,
  amountOf,
  filterOptions,
  filterReceipts,
  readFilters,
  specLabel,
  stageCounts,
  waitingDays,
  type ReceiptRecord,
} from "../_lib/history";
import { updateReceiptAction } from "../_lib/history-actions";
import { loadAllReceipts } from "../_lib/history-db";
import { UNLOAD_METHODS } from "../_lib/receipt";

type Search = Promise<Record<string, string | string[] | undefined>>;

const inputClass =
  "w-full min-w-0 rounded-md border border-line bg-white px-2.5 py-1.5 text-ink focus-visible:outline-3 focus-visible:outline-brand-sky";
const buttonClass =
  "cursor-pointer rounded-md bg-brand-navy px-4 py-1.5 font-bold text-white hover:bg-brand-navy-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";
const outlineButtonClass =
  "cursor-pointer rounded-md border border-brand-navy bg-white px-4 py-1.5 font-bold text-brand-navy hover:bg-brand-sky-pale focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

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
const COLUMNS: { name: string; width: string; align: keyof typeof ALIGN }[] = [
  { name: "견적번호", width: "w-[86px]", align: "left" },
  { name: "접수일", width: "w-[88px]", align: "left" },
  { name: "아파트명", width: "", align: "left" },
  { name: "품목", width: "w-[132px]", align: "left" },
  { name: "규격", width: "w-[46px]", align: "center" },
  { name: "수량", width: "w-[44px]", align: "right" },
  { name: "단가", width: "w-[120px]", align: "right" },
  { name: "금액", width: "w-[82px]", align: "right" },
  { name: "진행 상태", width: "w-[72px]", align: "center" },
  { name: "결제일", width: "w-[88px]", align: "left" },
  { name: "담당자", width: "w-[56px]", align: "center" },
];

async function Screen({ searchParams }: { searchParams: Search }) {
  await requireAllowedUser();

  const params = await searchParams;
  const filters = readFilters(params);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const openId = Math.trunc(Number(params.id)) || 0;

  let all: ReceiptRecord[];
  try {
    all = await loadAllReceipts();
  } catch (error) {
    return (
      <>
        <PageHead title="접수 이력" />
        <Panel>
          <p className="py-10 text-center text-muted">이력을 불러오지 못했습니다. {error instanceof Error ? error.message : ""}</p>
        </Panel>
      </>
    );
  }

  const found = filterReceipts(all, filters);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const rows = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const open = all.find((r) => r.id === openId);

  const query = new URLSearchParams(filters as Record<string, string>);
  const href = (extra: Record<string, string>) => `/quote/history?${new URLSearchParams({ ...Object.fromEntries(query), ...extra })}`;
  // 목록 아래쪽에서 눌러도 상세가 바로 보이게 상세 자리로 간다.
  const detailHref = (id: number) => `${href({ page: String(page), id: String(id) })}#receipt-detail`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [&>div:first-child]:mb-0">
        <PageHead title="접수 이력" note={`검색 결과 ${found.length.toLocaleString("ko-KR")}건 · 아파트명을 누르면 상세와 견적서`} />
        <div className="ml-auto flex gap-2">
          <Link href="/quote/import" className={outlineButtonClass}>
            가져오기
          </Link>
          {/* 지금 검색 조건의 결과 전체를 엑셀(.xlsx)로 받는다. */}
          <a href={`/quote/history/export?${query}`} download className={buttonClass} title="검색 결과를 엑셀(구글 스프레드시트) 파일로 받기">
            내보내기
          </a>
        </div>
      </div>
      <HistoryFilters filters={filters} options={filterOptions(all)} counts={stageCounts(all, filters, today)} />
      {open && (
        <div id="receipt-detail" className="scroll-mt-20">
          <Detail record={open} back={`${query}${query.size ? "&" : ""}page=${page}`} result={String(params.result ?? "")} close={href({ page: String(page) })} />
        </div>
      )}

      <Panel>
        {/* 자리가 좁으면(분할 화면, 휴대폰) 표 대신 카드로 보여 준다. 가로로 밀지 않는다. */}
        <div className="@container">
          <table className="hidden w-full table-fixed border-collapse text-[12.5px] tabular-nums @min-[950px]:table">
            <colgroup>
              {COLUMNS.map((column) => (
                <col key={column.name} className={column.width} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-y border-line bg-[#f6f8fb] text-muted">
                {COLUMNS.map((column) => (
                  <th key={column.name} scope="col" className={`px-1.5 py-2.5 font-semibold whitespace-nowrap ${ALIGN[column.align]}`}>
                    {column.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`h-[52px] border-b border-line-soft align-middle ${r.id === openId ? "bg-brand-sky-pale" : "bg-white hover:bg-[#f9fafc]"}`}>
                  <td className="px-1.5 py-1.5 font-bold break-all text-brand-navy">{r.quote_no}</td>
                  <td className="px-1.5 py-1.5">
                    {r.receipt_date}
                    <LongWait record={r} today={today} />
                  </td>
                  <td className="px-1.5 py-1.5">
                    <Link href={detailHref(r.id)} title={r.apartment_name} className="block truncate font-bold text-brand-navy underline-offset-2 hover:underline">
                      {r.apartment_name}
                    </Link>
                    <span className="block truncate text-[11.5px] text-faint">{[r.sido, r.sigungu].filter(Boolean).join(" ")}</span>
                  </td>
                  <Lines record={r} value={(i) => <span title={i.product_name}>{i.product_name}</span>} />
                  <Lines record={r} value={specLabel} align="center" />
                  <Lines record={r} value={(i) => won(i.qty)} align="right" />
                  <Lines record={r} value={(i) => <UnitPrice item={i} />} align="right" />
                  <Lines record={r} value={(i) => won(amountOf(i))} align="right" />
                  <td className="px-1.5 py-1.5 text-center">
                    <SavedProgress compact receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
                  </td>
                  <td className="px-1.5 py-1.5" title={r.payment_terms ?? ""}>
                    <span className="line-clamp-2 break-words break-keep">{r.payment_terms ?? "-"}</span>
                  </td>
                  <td className="truncate px-1.5 py-1.5 text-center" title={r.contact_name ?? ""}>
                    {r.contact_name ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="grid grid-cols-1 gap-2 @min-[600px]:grid-cols-2 @min-[950px]:hidden">
            {rows.map((r) => (
              <Card key={r.id} record={r} href={detailHref(r.id)} selected={r.id === openId} today={today} />
            ))}
          </ul>
        </div>
        {rows.length === 0 && <p className="py-8 text-center text-muted">조건에 맞는 접수가 없습니다.</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
          <span>
            <TempBadge /> 회사 요청으로 넣은 임의의 단가
          </span>
          <span className="flex items-center gap-3 font-semibold">
            {page > 1 && <Link href={href({ page: String(page - 1) })}>← 이전</Link>}
            {page} / {pages}
            {page < pages && <Link href={href({ page: String(page + 1) })}>다음 →</Link>}
          </span>
        </div>
      </Panel>
    </>
  );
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

/** 좁은 화면에서 접수 한 건 */
function Card({ record: r, href, selected, today }: { record: ReceiptRecord; href: string; selected: boolean; today: string }) {
  return (
    <li className={`flex min-w-0 flex-col rounded-lg border p-3 text-[13px] tabular-nums ${selected ? "border-brand-sky bg-brand-sky-pale" : "border-line"}`}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <strong className="text-[14px] text-brand-navy">{r.quote_no}</strong>
        <span className="text-[11.5px] text-faint">
          접수일 {r.receipt_date} <LongWait record={r} today={today} inline />
        </span>
      </p>
      <Link href={href} className="mt-1 font-bold break-words text-brand-navy underline underline-offset-2">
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
          ["결제일", r.payment_terms],
          ["담당자", r.contact_name],
        ].map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-faint">{name}</dt>
            <dd className="break-words">{value ?? "-"}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto pt-2">
        <SavedProgress receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
      </div>
    </li>
  );
}

/** 발주를 오래 기다리는 접수. 다시 연락할 곳을 찾기 쉽게 접수일 옆에 경과일을 표시한다. */
function LongWait({ record, today, inline = false }: { record: ReceiptRecord; today: string; inline?: boolean }) {
  const days = waitingDays(record, today);
  if (days === null || days < LONG_WAIT_DAYS) return null;
  return (
    <span
      title={`견적 발송 후 발주를 기다리는 접수입니다. 접수일부터 ${days}일 지났습니다.`}
      className={`${inline ? "ml-1 inline-block" : "mt-0.5 block w-fit"} rounded border border-[#e0a100] bg-[#fff7e0] px-1 text-[11px] leading-[16px] font-bold whitespace-nowrap text-[#7a5200]`}
    >
      {days}일 지남
    </span>
  );
}

/** 표의 한 줄 높이(22px) 안에 들어가야 숫자가 다른 열과 같은 높이에 놓인다. */
function TempBadge() {
  return (
    <span className="inline-block flex-none rounded border border-[#e0a100] bg-[#fff7e0] px-1 text-[11px] leading-[16px] font-bold whitespace-nowrap text-[#7a5200]">
      임의단가
    </span>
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
    <td className={`px-2 py-1.5 ${ALIGN[align]}`}>
      {record.items.map((item) => (
        <span key={item.line_no} className="block h-[22px] truncate leading-[22px]">
          {value(item)}
        </span>
      ))}
    </td>
  );
}

function Detail({ record: r, back, result, close }: { record: ReceiptRecord; back: string; result: string; close: string }) {
  const facts: [string, string | null][] = [
    ["담당자", r.contact_name],
    ["핸드폰", r.mobile],
    ["사무실번호", r.office_phone],
    ["팩스", r.fax],
    ["이메일", r.email],
    ["주소", [r.sido, r.sigungu, r.district].filter(Boolean).join(" ")],
    ["상세주소", r.address_detail],
    ["하차방식", r.unload_method ? UNLOAD_METHODS[r.unload_method] : null],
    ["지상/지하", r.floor_info],
    ["지하독차 비용", r.underground_truck_fee === null ? null : `${won(r.underground_truck_fee)}원`],
    ["배송료", r.delivery_fee === null ? null : `${won(r.delivery_fee)}원`],
    ["출처", SOURCE_LABEL[r.source]],
    ["수정 일시", r.edited_at ? new Date(r.edited_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : null],
  ];

  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-extrabold">
          <span className="mr-2 text-brand-navy">{r.quote_no}</span>
          {r.apartment_name} <span className="text-[12.5px] font-normal text-faint">접수 {r.receipt_date}</span>
        </h2>
        <span className="flex items-center gap-4">
          <Link href={`/quote/estimate?ids=${r.id}`} className={buttonClass}>
            견적서 만들기
          </Link>
          <Link href={close} className="text-[12.5px] font-semibold text-muted">
            닫기
          </Link>
        </span>
      </div>
      <ul className="mt-2">
        {r.items.map((item) => (
          <li key={item.line_no}>
            {item.product_name} {specLabel(item)} {item.qty !== null && `${won(item.qty)}포`}
            {item.unit_price !== null && ` × ${won(item.unit_price)}원`} {item.price_is_temp && <TempBadge />}
          </li>
        ))}
      </ul>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-[13px] min-[720px]:grid-cols-2">
        {facts
          .filter(([, value]) => value)
          .map(([name, value]) => (
            <div key={name} className="flex gap-2">
              <dt className="w-24 flex-none text-faint">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line-soft px-3 py-2.5">
        <span className="text-[12.5px] font-semibold text-muted">진행 상태</span>
        <SavedProgress key={r.id} receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
      </div>

      {/* 진행 상태만 바꿨을 때는 적고 있던 칸이 지워지지 않게, 칸의 값으로 다시 그린다. */}
      <form
        key={JSON.stringify([r.id, r.payment_terms, r.special_note, r.memo])}
        action={updateReceiptAction}
        className="mt-4 border-t border-line-soft pt-3"
      >
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="back" value={back} />
        <div className="grid grid-cols-1 gap-3 min-[720px]:grid-cols-3">
          <label className="block min-[720px]:col-span-3">
            <span className="mb-1 block text-[12px] font-semibold text-muted">결제일</span>
            <input className={inputClass} name="payment_terms" defaultValue={r.payment_terms ?? ""} />
          </label>
          <label className="block min-[720px]:col-span-3">
            <span className="mb-1 block text-[12px] font-semibold text-muted">특이사항</span>
            <textarea className={inputClass} name="special_note" rows={2} defaultValue={r.special_note ?? ""} />
          </label>
          <label className="block min-[720px]:col-span-3">
            <span className="mb-1 block text-[12px] font-semibold text-muted">비고</span>
            <textarea className={inputClass} name="memo" rows={2} defaultValue={r.memo ?? ""} />
          </label>
        </div>
        <div className="mt-3 flex items-center justify-end gap-3">
          <p aria-live="polite" className="font-bold text-brand-navy">
            {result === "saved" && "수정했습니다."}
            {result === "failed" && <span className="text-red-700">수정하지 못했습니다.</span>}
          </p>
          <button type="submit" className={buttonClass}>
            수정 저장
          </button>
        </div>
      </form>
    </Panel>
  );
}
