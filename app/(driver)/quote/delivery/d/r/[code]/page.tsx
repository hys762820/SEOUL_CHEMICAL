import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DriverShell } from "@/app/(app)/quote/delivery/_components/driver-screen";
import { OptoutForm } from "@/app/(app)/quote/delivery/_components/optout-form";
import { optoutInfo, OPTOUT_CODE_RE } from "@/app/(app)/quote/delivery/_lib/optout-db";

// 고객(아파트 관리사무소 등) 안내 문자 끝의 수신거부 링크. 로그인 없이 연다 (proxy.ts 의 "/quote/delivery/d" 공개 경로 안).
// 링크를 여는 것만으로는 거부되지 않는다 (카톡 미리보기 등이 열어도 안전하게). [그만 받기]를 눌러야 거부.

export const metadata: Metadata = {
  title: "배송 안내 문자 수신거부",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function OptoutPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<DriverShell message="불러오는 중…" />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await connection();
  if (!OPTOUT_CODE_RE.test(code)) return <DriverShell message="없는 링크입니다." />;
  const info = await optoutInfo(code).catch(() => null);
  if (!info) return <DriverShell message="없는 링크입니다." />;
  return (
    <DriverShell>
      <OptoutForm code={code} apt={info.apt} already={info.out} />
    </DriverShell>
  );
}
