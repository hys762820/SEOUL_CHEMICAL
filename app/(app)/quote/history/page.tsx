import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ProgressPanel } from "../_components/progress-panel";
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
  { name: "접수일", width: "w-[92px]", align: "left" },
  { name: "아파트명", width: "", align: "left" },
  { name: "품목", width: "w-[148px]", align: "left" },
  { name: "규격", width: "w-[54px]", align: "center" },
  { name: "수량", width: "w-[56px]", align: "right" },
  { name: "단가", width: "w-[136px]", align: "right" },
  { name: "금액", width: "w-[94px]", align: "right" },
  { name: "진행 상태", width: "w-[84px]", align: "center" },
  { name: "결제일·담당자", width: "w-[104px]", align: "left" },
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
  // 목록 아래쪽에서 눌러도 상세가 바로 보이게 상세 자리로 간다.
  const detailHref = (id: number) => `${href({ page: String(page), id: String(id) })}#receipt-detail`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [&>div:first-child]:mb-0">
        <PageHead title="접수 이력" note={`검색 결과 ${data.total.toLocaleString("ko-KR")}건 · 아파트명을 누르면 상세와 견적서`} />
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
      <FilterForm filters={filters} />
      {open && (
        <div id="receipt-detail" className="scroll-mt-20">
          <Detail record={open} back={`${query}${query.size ? "&" : ""}page=${page}`} result={String(params.result ?? "")} close={href({ page: String(page) })} />
        </div>
      )}

      <Panel>
        {/* 자리가 좁으면(분할 화면, 휴대폰) 표 대신 카드로 보여 준다. 가로로 밀지 않는다. */}
        <div className="@container">
          <table className="hidden w-full table-fixed border-collapse text-[13px] tabular-nums @min-[900px]:table">
            <colgroup>
              {COLUMNS.map((column) => (
                <col key={column.name} className={column.width} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-y border-line bg-[#f6f8fb] text-muted">
                {COLUMNS.map((column) => (
                  <th key={column.name} scope="col" className={`px-2 py-2.5 font-semibold whitespace-nowrap ${ALIGN[column.align]}`}>
                    {column.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className={`h-[52px] border-b border-line-soft align-middle ${r.id === openId ? "bg-brand-sky-pale" : "bg-white hover:bg-[#f9fafc]"}`}>
                  <td className="px-2 py-1.5">
                    <span className="block">{r.receipt_date}</span>
                    <span className="block truncate text-[11.5px] text-faint" title={r.quote_no}>
                      {r.quote_no}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <Link href={detailHref(r.id)} title={r.apartment_name} className="block truncate font-bold text-brand-navy underline-offset-2 hover:underline">
                      {r.apartment_name}
                    </Link>
                    <span className="block truncate text-[11.5px] text-faint">{[r.sido, r.sigungu].filter(Boolean).join(" ")}</span>
                  </td>
                  <Lines record={r} value={(i) => i.product_name} />
                  <Lines record={r} value={specLabel} align="center" />
                  <Lines record={r} value={(i) => won(i.qty)} align="right" />
                  <Lines record={r} value={(i) => <UnitPrice item={i} />} align="right" />
                  <Lines record={r} value={(i) => won(amountOf(i))} align="right" />
                  <td className="px-1 py-1.5 text-center">
                    <StatusChip record={r} />
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="block truncate" title={r.payment_terms ?? ""}>
                      {r.payment_terms ?? "-"}
                    </span>
                    <span className="block truncate text-[11.5px] text-faint">{r.contact_name}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="grid grid-cols-1 gap-2 @min-[600px]:grid-cols-2 @min-[900px]:hidden">
            {data.rows.map((r) => (
              <Card key={r.id} record={r} href={detailHref(r.id)} selected={r.id === openId} />
            ))}
          </ul>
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

function StatusChip({ record: r }: { record: ReceiptRecord }) {
  const [label, color] = r.is_ordered
    ? ["발주 확정", "bg-brand-navy text-white"]
    : r.is_quoted
      ? ["발송 완료", "bg-brand-sky-pale text-brand-navy"]
      : ["발송 전", "bg-[#f1f3f7] text-faint"];
  return <span className={`inline-block flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap ${color}`}>{label}</span>;
}

/** 좁은 화면에서 접수 한 건 */
function Card({ record: r, href, selected }: { record: ReceiptRecord; href: string; selected: boolean }) {
  const extra = [r.payment_terms && `결제일 ${r.payment_terms}`, r.contact_name && `담당 ${r.contact_name}`].filter(Boolean);
  return (
    <li className={`min-w-0 rounded-lg border p-3 text-[13px] tabular-nums ${selected ? "border-brand-sky bg-brand-sky-pale" : "border-line"}`}>
      <div className="flex items-start justify-between gap-2">
        <Link href={href} className="min-w-0 font-bold break-words text-brand-navy underline underline-offset-2">
          {r.apartment_name}
        </Link>
        <StatusChip record={r} />
      </div>
      <p className="text-[11.5px] text-faint">{[r.receipt_date, r.quote_no, [r.sido, r.sigungu].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</p>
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
      {extra.length > 0 && <p className="mt-2 text-[11.5px] break-words text-faint">{extra.join(" · ")}</p>}
    </li>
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
      <form key={JSON.stringify(filters)} action="/quote/history" className="grid grid-cols-2 gap-3 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5">
        {input("from", "접수일 시작", "date")}
        {input("to", "접수일 끝", "date")}
        {input("name", "아파트명")}
        {input("phone", "전화번호", "tel")}
        {select("product", "품목", PRODUCTS.map((p) => [p, p]))}
        {input("region", "지역(도·시·구)")}
        {select("quoted", "견적 발송", [["yes", "발송 완료"], ["no", "발송 전"]])}
        {select("ordered", "발주 확정", [["yes", "확정"], ["no", "미확정"]])}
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

      <div className="mt-4">
        <ProgressPanel key={r.id} receiptId={r.id} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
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
