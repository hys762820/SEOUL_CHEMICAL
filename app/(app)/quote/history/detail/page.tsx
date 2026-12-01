import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SavedProgress } from "../../_components/progress-panel";
import { ReceiptDetail } from "../../_components/receipt-detail";
import { SOURCE_LABEL, stageOf, type ReceiptRecord } from "../../_lib/history";
import { loadReceipts } from "../../_lib/history-db";

type Search = Promise<Record<string, string | string[] | undefined>>;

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

      {/* 엑셀처럼 늘어놓은 접수 내역(모두 고칠 수 있음)과 그 값으로 만든 견적서 */}
      <ReceiptDetail record={r} today={today} />
    </>
  );
}
