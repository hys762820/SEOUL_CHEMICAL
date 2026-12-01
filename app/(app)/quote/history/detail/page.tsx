import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { EstimateEditor } from "../../_components/estimate-editor";
import { SavedProgress } from "../../_components/progress-panel";
import { TempBadge } from "../../_components/temp-badge";
import { buildEstimate } from "../../_lib/estimate";
import { SOURCE_LABEL, amountOf, specLabel, stageOf, type ReceiptRecord } from "../../_lib/history";
import { updateReceiptAction } from "../../_lib/history-actions";
import { loadReceipts } from "../../_lib/history-db";
import { UNLOAD_METHODS } from "../../_lib/receipt";

type Search = Promise<Record<string, string | string[] | undefined>>;

const inputClass =
  "w-full min-w-0 rounded-md border border-line bg-white px-2.5 py-1.5 text-ink focus-visible:outline-3 focus-visible:outline-brand-sky";
const buttonClass =
  "cursor-pointer rounded-md bg-brand-navy px-4 py-1.5 font-bold text-white hover:bg-brand-navy-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

// 주소는 /quote/history/detail?id=번호 다. [id] 같은 동적 주소는 공용 레이아웃(usePathname)과 맞지 않아 쓰지 않는다.
export default function ReceiptDetailPage(props: { searchParams: Search }) {
  return (
    <Suspense>
      <Screen searchParams={props.searchParams} />
    </Suspense>
  );
}

const won = (value: number | null) => (value === null ? "-" : `${value.toLocaleString("ko-KR")}원`);

async function Screen({ searchParams }: { searchParams: Search }) {
  await requireAllowedUser();

  const search = await searchParams;
  const id = Math.trunc(Number([search.id].flat()[0]));
  // 목록의 검색 조건만 받아 다시 주소로 만든다. 다른 사이트 주소는 들어갈 수 없다.
  const from = new URLSearchParams(String([search.from].flat()[0] ?? "").slice(0, 4000));
  const listHref = from.size ? `/quote/history?${from}` : "/quote/history";
  const result = String([search.result].flat()[0] ?? "");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

  let record: ReceiptRecord | undefined;
  let failed = false;
  try {
    record = Number.isSafeInteger(id) && id > 0 ? (await loadReceipts([id]))[0] : undefined;
  } catch {
    failed = true;
  }

  const back = (
    <p className="mb-3">
      <Link href={listHref} className="text-[12.5px] font-bold text-brand-sky">
        ← 이력관리 목록으로
      </Link>
    </p>
  );

  if (!record) {
    return (
      <>
        <PageHead title="접수 내역" />
        {back}
        <Panel>
          <p className="py-10 text-center text-muted">{failed ? "접수를 불러오지 못했습니다." : "없는 접수입니다. 목록에서 다시 골라 주세요."}</p>
        </Panel>
      </>
    );
  }

  const r = record;
  const itemTotal = r.items.reduce((sum, item) => sum + (amountOf(item) ?? 0), 0);

  return (
    <>
      {back}
      <div className="mb-4 rounded-xl border border-line bg-white px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-[12.5px] font-bold text-muted">
              견적번호 <span className="text-[15px] text-brand-navy">{r.quote_no}</span> · 접수일 {r.receipt_date} · {SOURCE_LABEL[r.source]}
            </p>
            <h1 className="mt-1 text-[24px] leading-tight font-extrabold tracking-[-0.03em] break-words text-ink">{r.apartment_name}</h1>
            <p className="text-[12.5px] text-faint">{[r.sido, r.sigungu, r.district].filter(Boolean).join(" ")}</p>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="rounded-full bg-brand-sky-pale px-2.5 py-0.5 text-[12px] font-bold text-brand-navy">{stageOf(r).label}</span>
            <SavedProgress key={r.id} receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
          </div>
        </div>
      </div>

      {/* 넓으면 왼쪽에 접수 내역, 오른쪽에 견적서. 좁으면 위아래로 놓는다. */}
      <div className="@container">
        <div className="grid grid-cols-1 items-start gap-4 @min-[1000px]:grid-cols-[minmax(340px,400px)_minmax(0,1fr)]">
          <div className="min-w-0">
            <Section title="거래처">
              <Facts
                rows={[
                  ["아파트명", r.apartment_name],
                  ["담당자", r.contact_name],
                  ["핸드폰", r.mobile],
                  ["사무실번호", r.office_phone],
                  ["팩스", r.fax],
                  ["이메일", r.email],
                  ["주소", [r.sido, r.sigungu, r.district].filter(Boolean).join(" ")],
                  ["상세주소", r.address_detail],
                ]}
              />
            </Section>

            <Section title="주문 품목">
              <table className="w-full table-fixed border-collapse text-[12.5px] tabular-nums">
                <colgroup>
                  <col />
                  <col className="w-[52px]" />
                  <col className="w-[48px]" />
                  <col className="w-[92px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th scope="col" className="py-1 text-left font-semibold">품목·규격</th>
                    <th scope="col" className="py-1 text-right font-semibold">수량</th>
                    <th scope="col" className="py-1 text-right font-semibold">단가</th>
                    <th scope="col" className="py-1 text-right font-semibold">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {r.items.map((item) => (
                    <tr key={item.line_no} className="border-b border-line-soft align-top">
                      <td className="py-1.5 pr-1 break-words">
                        {item.product_name}
                        <span className="block text-[11.5px] text-faint">{specLabel(item)}</span>
                      </td>
                      <td className="py-1.5 text-right">{item.qty === null ? "-" : `${item.qty.toLocaleString("ko-KR")}포`}</td>
                      <td className="py-1.5 text-right">
                        {item.unit_price === null ? "-" : item.unit_price.toLocaleString("ko-KR")}
                        {item.price_is_temp && (
                          <span className="mt-0.5 block">
                            <TempBadge />
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 text-right">{amountOf(item) === null ? "-" : amountOf(item)!.toLocaleString("ko-KR")}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={3} className="pt-2 text-right font-semibold text-muted">
                      품목 금액
                    </th>
                    <td className="pt-2 text-right font-extrabold text-brand-navy">{itemTotal.toLocaleString("ko-KR")}</td>
                  </tr>
                </tfoot>
              </table>
            </Section>

            <Section title="배송 조건">
              <Facts
                rows={[
                  ["하차방식", r.unload_method ? UNLOAD_METHODS[r.unload_method] : null],
                  ["지상/지하", r.floor_info],
                  ["지하독차 비용", r.underground_truck_fee === null ? null : won(r.underground_truck_fee)],
                  ["배송료", r.delivery_fee === null ? null : won(r.delivery_fee)],
                ]}
              />
            </Section>

            <Section title="결제·메모">
              {/* 진행 상태만 바꿨을 때는 적고 있던 칸이 지워지지 않게, 칸의 값으로 다시 그린다. */}
              <form key={JSON.stringify([r.payment_terms, r.special_note, r.memo])} action={updateReceiptAction} className="grid gap-3">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="from" value={from.toString()} />
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold text-muted">결제일</span>
                  <input className={inputClass} name="payment_terms" defaultValue={r.payment_terms ?? ""} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold text-muted">특이사항</span>
                  <textarea className={inputClass} name="special_note" rows={2} defaultValue={r.special_note ?? ""} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold text-muted">비고</span>
                  <textarea className={inputClass} name="memo" rows={2} defaultValue={r.memo ?? ""} />
                </label>
                <div className="flex items-center justify-end gap-3">
                  <p aria-live="polite" className="font-bold text-brand-navy">
                    {result === "saved" && "수정했습니다."}
                    {result === "failed" && <span className="text-red-700">수정하지 못했습니다.</span>}
                  </p>
                  <button type="submit" className={buttonClass}>
                    수정 저장
                  </button>
                </div>
              </form>
              {r.edited_at && (
                <p className="mt-2 text-[12px] text-faint">
                  마지막 수정 {new Date(r.edited_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                </p>
              )}
            </Section>
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-extrabold">견적서</h2>
              <Link href={`/quote/estimate?ids=${r.id}`} className="text-[12.5px] font-bold text-brand-sky">
                같은 거래처의 다른 접수와 묶어 만들기 →
              </Link>
            </div>
            <EstimateEditor
              key={r.id}
              initial={buildEstimate([r], today)}
              ids={String(r.id)}
              unsent={r.is_quoted ? [] : [{ id: r.id, quoteNo: r.quote_no }]}
            />
          </div>
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Panel>
      <h2 className="mb-2 text-[14px] font-extrabold text-brand-navy">{title}</h2>
      {children}
    </Panel>
  );
}

/** 이름과 값 목록. 빈 값은 '-'로 보여 줘 어떤 항목이 비었는지 알 수 있게 한다. */
function Facts({ rows }: { rows: [string, string | null][] }) {
  return (
    <dl className="grid gap-y-1 text-[13px]">
      {rows.map(([name, value]) => (
        <div key={name} className="flex gap-3 border-b border-line-soft py-1 last:border-b-0">
          <dt className="w-[84px] flex-none text-faint">{name}</dt>
          <dd className={`min-w-0 break-words ${value ? "" : "text-faint"}`}>{value || "-"}</dd>
        </div>
      ))}
    </dl>
  );
}
