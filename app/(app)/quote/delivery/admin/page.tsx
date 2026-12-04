import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { AdminApp } from "../_components/admin-app";

// 관리자 모드: 기사 링크와 배송 진행 현황 (배송 당일 사무실에서 띄워 두는 화면).
// 링크는 배차 결과 진행 줄 [기사에게 보내기]로 만들고, 여기서는 날짜별로 진행·알림을 본다. 확정했지만 안 보낸 노선도 보인다.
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
  return (
    <>
      <AdminApp today={todayInSeoul()} />
    </>
  );
}
