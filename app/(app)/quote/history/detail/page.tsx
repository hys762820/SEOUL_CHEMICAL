import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { smallButtonClass } from "../../_components/fields";
import { TemplateOwner } from "../../_components/estimate-template";
import { ReceiptDetail } from "../../_components/receipt-detail";
import type { ReceiptRecord } from "../../_lib/history";
import { listOrderFiles, loadDeliveryAlert, loadDeliveryInfo, loadReceipts } from "../../_lib/history-db";
import { EMPTY_DELIVERY, type DeliveryInfo, type OrderFile } from "../../_lib/order-files";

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
  const user = await requireAllowedUser();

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
    <p className="mb-2">
      <Link href={listHref} className={smallButtonClass}>
        <span aria-hidden>←</span> 이력관리 목록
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
  // 발주서 파일과 배차에서 정한 값(납품요청일·희망 시간·배송지 담당자). 못 읽어도 접수 내역은 보여 준다.
  const [files, delivery, alert] = await Promise.all([
    listOrderFiles(r.id).catch((): OrderFile[] => []),
    loadDeliveryInfo(r.quote_no).catch((): DeliveryInfo => EMPTY_DELIVERY),
    loadDeliveryAlert(r.id).catch(() => null),
  ]);

  return (
    <>
      {back}
      {/* 엑셀처럼 늘어놓은 접수 내역(모두 고칠 수 있음)과 그 값으로 만든 견적서 */}
      <TemplateOwner owner={user.id}>
        <ReceiptDetail record={r} today={today} files={files} delivery={delivery} alert={alert} />
      </TemplateOwner>
    </>
  );
}
