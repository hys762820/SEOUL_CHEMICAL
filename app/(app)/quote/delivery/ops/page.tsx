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
      <PageHead title="배차 운영 관리" note="기사 관리 · 문자 수신거부 · API 관리" />
      {/* 이력관리 '← 이력관리 목록'과 같은 모양 (quote/_components/fields.tsx 의 smallButtonClass) */}
      <p className="mb-3">
        <Link
          href="/quote/delivery"
          className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[12.5px] font-bold whitespace-nowrap text-muted hover:bg-brand-sky-pale hover:text-brand-navy focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
        >
          <span aria-hidden>←</span> 배차로 돌아가기
        </Link>
      </p>
      <OpsApp today={todayInSeoul()} />
    </>
  );
}
