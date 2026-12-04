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
      <PageHead title="배차" />
      <OpsBanner today={todayInSeoul()} />
      <DispatchApp today={todayInSeoul()} />
    </>
  );
}
