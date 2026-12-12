import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { EstimateEditor } from "../_components/estimate-editor";
import { TemplateOwner } from "../_components/estimate-template";
import { buttonClass, headButtonClass, secondaryButtonClass } from "../_components/fields";
import { SavedProgress } from "../_components/progress-panel";
import { buildEstimate } from "../_lib/estimate";
import { specLabel, type ReceiptRecord } from "../_lib/history";
import { loadReceipts, readIds, searchReceipts } from "../_lib/history-db";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function EstimatePage(props: { searchParams: Search }) {
  return (
    <Suspense>
      <Screen searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: { searchParams: Search }) {
  const user = await requireAllowedUser();

  const params = await searchParams;
  const ids = readIds([params.ids].flat().join(","));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

  let receipts: ReceiptRecord[] = [];
  let others: ReceiptRecord[] = [];
  let failed = false;
  try {
    receipts = await loadReceipts(ids);
    if (receipts.length > 0) {
      const latest = receipts[receipts.length - 1];
      const same = await searchReceipts({ name: latest.apartment_name, limit: 30 });
      others = same.rows.filter((r) => r.customer_id === latest.customer_id);
    }
  } catch {
    failed = true;
  }

  const back = (
    <p className="mb-3">
      <Link href={ids.length ? `/quote/history/detail?id=${ids[0]}` : "/quote/history"} className={headButtonClass}>
        <span aria-hidden>←</span> 접수 내역
      </Link>
    </p>
  );

  if (failed || receipts.length === 0) {
    return (
      <>
        <PageHead title="견적서" />
        {back}
        <Panel>
          <p className="py-10 text-center text-muted">
            {failed ? "접수를 불러오지 못했습니다." : "이력관리에서 접수를 고르면 견적서가 함께 보입니다."}
          </p>
        </Panel>
      </>
    );
  }

  const included = new Set(receipts.map((r) => r.id));
  const key = receipts.map((r) => r.id).join(",");

  return (
    <>
      <PageHead title="견적서" note="접수 내역으로 작성" />
      {back}
      {/* 진행 상태와 함께 담을 접수는 한 상자에 작게 둔다. 견적서가 화면의 중심이다. */}
      <div className="mb-3 rounded-card shadow-card border border-line bg-white px-4 py-3">
        <ul className="space-y-1">
          {receipts.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <strong className="w-28 text-body text-brand-navy">{r.quote_no}</strong>
              <SavedProgress receiptId={r.id} quoteNo={r.quote_no} isQuoted={r.is_quoted} isOrdered={r.is_ordered} />
            </li>
          ))}
        </ul>
        {others.length > 1 && (
          <details className="mt-2 border-t border-line-soft pt-2">
            <summary className={`${secondaryButtonClass} list-none [&::-webkit-details-marker]:hidden`}>
              같은 거래처의 접수 {others.length}건 중에서 함께 담을 접수 고르기
            </summary>
            <form key={key} action="/quote/estimate" className="mt-2">
              <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto min-[900px]:grid-cols-2">
                {others.map((r) => (
                  <label key={r.id} className="flex min-w-0 items-center gap-2 text-body">
                    <input type="checkbox" name="ids" value={r.id} defaultChecked={included.has(r.id)} className="size-4 accent-brand-navy" />
                    <span>
                      {r.receipt_date} · {r.quote_no} · {r.items.map((i) => `${i.product_name} ${specLabel(i)} ${i.qty ?? "-"}포`).join(", ")}
                    </span>
                  </label>
                ))}
              </div>
              <button type="submit" className={`${buttonClass} mt-2`}>
                고른 접수로 다시 만들기
              </button>
            </form>
          </details>
        )}
      </div>
      {/* 고른 접수가 바뀌면 처음부터 다시 만든다. */}
      <TemplateOwner owner={user.id}>
        <EstimateEditor
          key={key}
          initial={buildEstimate(receipts, today)}
          unsent={receipts.filter((r) => !r.is_quoted).map((r) => ({ id: r.id, quoteNo: r.quote_no }))}
          // 여러 접수를 묶으면 가장 먼저 만든 접수의 양식을 쓴다.
          target={[...receipts].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r) => ({ id: r.id, createdAt: r.created_at }))[0]}
        />
      </TemplateOwner>
    </>
  );
}
