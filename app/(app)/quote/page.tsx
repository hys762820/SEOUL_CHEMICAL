import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { TemplateOwner } from "./_components/estimate-template";
import { ReceiptForm } from "./_components/receipt-form";

export default function QuotePage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  const user = await requireAllowedUser();
  // 접수일 기본값. 서버 시간대와 관계없이 서울 날짜를 YYYY-MM-DD 로 만든다.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

  return (
    // 제목 줄(접수, 작성 취소·임시저장)은 ReceiptForm 이 그린다.
    // 견적서 기본값은 로그인한 사람별로 따로 쓴다.
    <TemplateOwner owner={user.id}>
      <ReceiptForm today={today} />
    </TemplateOwner>
  );
}
