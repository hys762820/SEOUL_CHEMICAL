import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { AdminApp } from "../_components/admin-app";
import { readMode } from "../_lib/sample-mode";
import { realSendEnabled } from "@/lib/adapters/sender";
import { mailEnv } from "@/lib/adapters/sender/mail";

// 관리자 모드: 오늘 배송 지켜보기 (배송 당일 사무실에서 띄워 두는 화면). 기사 한 명에 카드 하나, 문제 있는 기사가 맨 위.
// 링크 만들기·카톡 복사는 배차 화면 [확정 목록]에서만 한다. 다른 날짜는 보지 않는다 (지난 기록은 [배송 완료]).
export default function DeliveryAdminPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

const todayInSeoul = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

async function Screen() {
  await requireAllowedUser();
  const mode = await readMode().catch(() => "real" as const);
  return (
    <>
      <AdminApp today={todayInSeoul()} sampleMode={mode === "sample"} realSend={realSendEnabled()} mailFrom={mailEnv()?.user.replace(/^<|>$/g, "") ?? null} />
    </>
  );
}
