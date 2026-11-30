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
      <PageHead title="접수·견적" note="통화하면서 입력하는 화면" />
      <ReceiptForm today={today} />
    </>
  );
}
