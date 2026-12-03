import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { DispatchApp } from "./_components/dispatch-app";
import { OpsBanner } from "./_components/ops-banner";

export default function DeliveryPage() {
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
      <PageHead title="배차" note="배차 날짜 → 엑셀 올리기 → 배차 목록·약속 시간 → 배차 계획(추천 기사) → 노선·도착 예정 → 승인 → 출고지시서" />
      <OpsBanner today={todayInSeoul()} />
      <DispatchApp today={todayInSeoul()} />
    </>
  );
}
