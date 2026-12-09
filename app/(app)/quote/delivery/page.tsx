import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { DispatchApp } from "./_components/dispatch-app";
import { readMode, SAMPLE_FEATURE } from "./_lib/sample-mode";
import { OpsBanner } from "./_components/ops-banner";
import { realSendEnabled } from "@/lib/adapters/sender";
import { mailEnv } from "@/lib/adapters/sender/mail";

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
  const mode = await readMode().catch(() => "real" as const);
  return (
    <>
      {/* 제목 줄(배차 + 날짜)은 DispatchApp 이 그린다. 결제·키 경고는 그 아래 */}
      <DispatchApp today={todayInSeoul()} mode={mode} sampleFeature={SAMPLE_FEATURE} realSend={realSendEnabled()} mailFrom={mailEnv()?.user.replace(/^<|>$/g, "") ?? null} banner={<OpsBanner today={todayInSeoul()} />} />
    </>
  );
}
