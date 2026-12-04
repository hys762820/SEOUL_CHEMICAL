import { Suspense } from "react";
import Link from "next/link";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { OpsApp } from "../_components/ops-app";

export default function DeliveryOpsPage() {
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
      <PageHead title="배차 운영 관리" note="기사 관리 · API 관리" />
      <Link href="/quote/delivery" className="mb-3 inline-block text-[13px] font-semibold text-brand-sky hover:underline">
        ← 배차로 돌아가기
      </Link>
      <OpsApp today={todayInSeoul()} />
    </>
  );
}
