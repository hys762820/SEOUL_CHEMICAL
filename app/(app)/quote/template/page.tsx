import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { TemplateOwner } from "../_components/estimate-template";
import { TemplateStudio, type ReceiptBrief } from "../_components/template-studio";
import { stageOf } from "../_lib/history";
import { loadAllReceipts } from "../_lib/history-db";

// 왼쪽 메뉴 '견적서'. 견적서 기본값·양식을 고치고 적용할 견적서를 고른다.

export default function TemplatePage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  const user = await requireAllowedUser();
  // 적용할 견적서를 고르는 데 쓰는 접수 요약. 샘플 접수는 뺀다.
  let receipts: ReceiptBrief[] = [];
  let loadError = "";
  try {
    receipts = (await loadAllReceipts())
      .filter((r) => r.source !== "sample")
      .map((r) => ({
        id: r.id,
        quoteNo: r.quote_no,
        date: r.receipt_date,
        name: r.apartment_name,
        products: r.items.map((item) => item.product_name).join(", "),
        stage: stageOf(r).label,
      }));
  } catch (error) {
    loadError = error instanceof Error ? error.message : "접수를 불러오지 못했습니다.";
  }
  return (
    // 견적서 기본값은 로그인한 사람별로 따로 저장한다.
    <TemplateOwner owner={user.id}>
      <TemplateStudio receipts={receipts} loadError={loadError} />
    </TemplateOwner>
  );
}
