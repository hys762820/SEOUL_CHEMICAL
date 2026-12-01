import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { EstimateEditor } from "../../_components/estimate-editor";
import { SavedProgress } from "../../_components/progress-panel";
import { buildEstimate } from "../../_lib/estimate";
import { SOURCE_LABEL, stageOf, type ReceiptRecord } from "../../_lib/history";
import { updateReceiptAction } from "../../_lib/history-actions";
import { loadReceipts } from "../../_lib/history-db";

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

      {/* 견적서가 화면의 중심이다. 넓으면 오른쪽에 결제·메모, 좁으면 견적서 아래에 둔다. */}
      <div className="@container">
        <div className="grid grid-cols-1 items-start gap-4 @min-[1000px]:grid-cols-[minmax(0,1fr)_300px]">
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

          <div className="min-w-0 @min-[1000px]:sticky @min-[1000px]:top-16">
            <Section title="결제·메모" note="여기서 고쳐 저장합니다">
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
        </div>
      </div>
    </>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Panel>
      <h2 className="mb-2 text-[14px] font-extrabold text-brand-navy">
        {title} {note && <span className="text-[12px] font-normal text-faint">{note}</span>}
      </h2>
      {children}
    </Panel>
  );
}
