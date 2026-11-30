import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import {
  PAGE_SIZE,
  SOURCE_LABEL,
  amountOf,
  readFilters,
  searchPayload,
  specLabel,
  type Filters,
  type ReceiptRecord,
} from "../_lib/history";
import { updateReceiptAction } from "../_lib/history-actions";
import { searchReceipts } from "../_lib/history-db";
import { PRODUCTS, UNLOAD_METHODS } from "../_lib/receipt";

type Search = Promise<Record<string, string | string[] | undefined>>;

const inputClass =
  "w-full min-w-0 rounded-md border border-line bg-white px-2.5 py-1.5 text-ink focus-visible:outline-3 focus-visible:outline-brand-sky";
const buttonClass =
  "cursor-pointer rounded-md bg-brand-navy px-4 py-1.5 font-bold text-white hover:bg-brand-navy-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

export default function HistoryPage(props: { searchParams: Search }) {
  return (
    <Suspense>
      <Screen searchParams={props.searchParams} />
    </Suspense>
  );
}

const won = (value: number | null) => (value === null ? "" : value.toLocaleString("ko-KR"));

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;
/** 왼쪽에 고정하는 열(접수일, 아파트명). 아주 좁은 화면에서는 접수일만 고정한다. */
const STICKY = [
  "sticky left-0 z-[1] bg-inherit shadow-[inset_0_-1px_0_var(--color-line-soft)]",
  "bg-inherit shadow-[inset_0_-1px_0_var(--color-line-soft)] min-[640px]:sticky min-[640px]:left-[96px] min-[640px]:z-[1]",
];
/** 이력 표의 열. 너비를 적지 않은 아파트명이 남는 자리를 쓴다. */
const COLUMNS: { name: string; width: string; align: keyof typeof ALIGN }[] = [
  { name: "접수일", width: "w-[96px]", align: "left" },
  { name: "아파트명", width: "", align: "left" },
  { name: "품목", width: "w-[150px]", align: "left" },
  { name: "규격", width: "w-[60px]", align: "center" },
  { name: "수량", width: "w-[64px]", align: "right" },
  { name: "단가", width: "w-[76px]", align: "right" },
  { name: "단가 구분", width: "w-[80px]", align: "center" },
  { name: "금액", width: "w-[100px]", align: "right" },
  { name: "견적", width: "w-[44px]", align: "center" },
  { name: "발주", width: "w-[44px]", align: "center" },
  { name: "결제일", width: "w-[112px]", align: "left" },
  { name: "담당자", width: "w-[68px]", align: "center" },
];

async function Screen({ searchParams }: { searchParams: Search }) {
  await requireAllowedUser();

  const params = await searchParams;
  const filters = readFilters(params);
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const openId = Math.trunc(Number(params.id)) || 0;

  let data: { total: number; rows: ReceiptRecord[] };
  let open: ReceiptRecord | undefined;
  try {
    data = await searchReceipts({ ...searchPayload(filters), limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    if (openId > 0) open = (await searchReceipts({ id: openId })).rows[0];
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

  const query = new URLSearchParams(filters as Record<string, string>);
  const href = (extra: Record<string, string>) => `/quote/history?${new URLSearchParams({ ...Object.fromEntries(query), ...extra })}`;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <>
      <PageHead title="접수 이력" note={`검색 결과 ${data.total.toLocaleString("ko-KR")}건 · 아파트명을 누르면 상세와 견적서`} />
      <p className="mb-3 text-right">
        <Link href="/quote/import" className="text-[12.5px] font-bold text-brand-sky">
          회사 접수내역 파일 가져오기 →
        </Link>
      </p>
      <FilterForm filters={filters} />
      {open && <Detail record={open} back={`${query}${query.size ? "&" : ""}page=${page}`} result={String(params.result ?? "")} close={href({ page: String(page) })} />}

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] table-fixed border-collapse text-[13px] tabular-nums">
            <colgroup>
              {COLUMNS.map((column) => (
                <col key={column.name} className={column.width} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-y border-line bg-[#f6f8fb] text-muted">
                {COLUMNS.map((column, index) => (
                  <th key={column.name} scope="col" className={`px-2 py-2.5 font-semibold whitespace-nowrap ${ALIGN[column.align]} ${STICKY[index] ?? ""}`}>
                    {column.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className={`h-[52px] border-b border-line-soft align-middle ${r.id === openId ? "bg-brand-sky-pale" : "bg-white hover:bg-[#f9fafc]"}`}>
                  <td className={`px-2 py-1.5 ${STICKY[0]}`}>
                    <span className="block">{r.receipt_date}</span>
                    <span className="block truncate text-[11.5px] text-faint" title={r.quote_no}>
                      {r.quote_no}
                    </span>
                  </td>
                  <td className={`px-2 py-1.5 ${STICKY[1]}`}>
                    <Link
                      href={href({ page: String(page), id: String(r.id) })}
                      title={r.apartment_name}
                      className="block truncate font-bold text-brand-navy underline-offset-2 hover:underline"
                    >
                      {r.apartment_name}
                    </Link>
                    <span className="block truncate text-[11.5px] text-faint">{[r.sido, r.sigungu].filter(Boolean).join(" ")}</span>
                  </td>
                  <Lines record={r} value={(i) => i.product_name} />
                  <Lines record={r} value={specLabel} align="center" />
                  <Lines record={r} value={(i) => won(i.qty)} align="right" />
                  <Lines record={r} value={(i) => won(i.unit_price)} align="right" />
                  <Lines record={r} value={(i) => (i.price_is_temp ? <TempBadge /> : "")} align="center" />
                  <Lines record={r} value={(i) => won(amountOf(i))} align="right" />
                  <td className="px-2 py-1.5 text-center">{r.is_quoted ? "O" : "-"}</td>
                  <td className="px-2 py-1.5 text-center">{r.is_ordered ? "O" : "-"}</td>
                  <td className="truncate px-2 py-1.5" title={r.payment_terms ?? ""}>
                    {r.payment_terms ?? "-"}
                  </td>
                  <td className="truncate px-2 py-1.5 text-center">{r.contact_name ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.rows.length === 0 && <p className="py-8 text-center text-muted">조건에 맞는 접수가 없습니다.</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
          <span>
            <TempBadge /> 회사 요청으로 넣은 임의의 단가
          </span>
          <span className="flex items-center gap-3 font-semibold">
            {page > 1 && <Link href={href({ page: String(page - 1) })}>← 이전</Link>}
            {page} / {pages}
            {page < pages && <Link href={href({ page: String(page + 1) })}>다음 →</Link>}
          </span>
          <a href={`/quote/history/export?${query}`} download className={buttonClass}>
            검색 결과 엑셀(구글 스프레드시트) 내려받기
          </a>
        </div>
      </Panel>
    </>
  );
}

function TempBadge() {
  return (
    <span className="rounded border border-[#e0a100] bg-[#fff7e0] px-1 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#7a5200]">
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

function FilterForm({ filters }: { filters: Filters }) {
  const field = (name: keyof Filters, label: string, control: React.ReactNode) => (
    <label key={name} className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      {control}
    </label>
  );
  const input = (name: keyof Filters, label: string, type = "text") =>
    field(name, label, <input className={inputClass} type={type} name={name} defaultValue={filters[name] ?? ""} />);
  const select = (name: keyof Filters, label: string, options: [string, string][]) =>
    field(
      name,
      label,
      <select className={inputClass} name={name} defaultValue={filters[name] ?? ""}>
        <option value="">전체</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>,
    );

  return (
    <Panel>
      {/* 조건이 바뀌면 칸의 기본값도 다시 그린다. */}
      <form key={JSON.stringify(filters)} action="/quote/history" className="grid grid-cols-1 gap-3 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5">
        {input("from", "접수일 시작", "date")}
        {input("to", "접수일 끝", "date")}
        {input("name", "아파트명")}
        {input("phone", "전화번호", "tel")}
        {select("product", "품목", PRODUCTS.map((p) => [p, p]))}
        {input("region", "지역(도·시·구)")}
        {select("quoted", "견적", [["yes", "보냄"], ["no", "안 보냄"]])}
        {select("ordered", "발주", [["yes", "발주"], ["no", "미발주"]])}
        {select("source", "출처", Object.entries(SOURCE_LABEL))}
        <div className="flex items-end gap-3">
          <button type="submit" className={buttonClass}>
            검색
          </button>
          <Link href="/quote/history" className="py-1.5 text-[12.5px] font-semibold text-muted">
            조건 지우기
          </Link>
        </div>
      </form>
    </Panel>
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
          {r.apartment_name} <span className="text-[12.5px] font-normal text-faint">{r.quote_no} · 접수 {r.receipt_date}</span>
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

      <form key={`${r.id}-${r.edited_at}`} action={updateReceiptAction} className="mt-4 border-t border-line-soft pt-3">
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="back" value={back} />
        <div className="grid grid-cols-1 gap-3 min-[720px]:grid-cols-3">
          <div className="flex items-center gap-5 font-semibold">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="is_quoted" defaultChecked={r.is_quoted} className="size-4 accent-brand-navy" />
              견적
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="is_ordered" defaultChecked={r.is_ordered} className="size-4 accent-brand-navy" />
              발주
            </label>
          </div>
          <label className="block min-[720px]:col-span-2">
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
