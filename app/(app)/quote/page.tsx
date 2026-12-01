import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { ReceiptForm } from "./_components/receipt-form";

export default function QuotePage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  // 접수일 기본값. 서버 시간대와 관계없이 서울 날짜를 YYYY-MM-DD 로 만든다.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

  return (
    <>
      <PageHead title="접수" note="통화하면서 입력하고 오른쪽에서 견적서를 함께 봅니다. 다른 화면으로 갈 때는 임시저장할 수 있습니다" />
      <ReceiptForm today={today} />
    </>
  );
}
