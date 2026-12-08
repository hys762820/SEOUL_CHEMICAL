import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PhoneWindow } from "@/app/(app)/quote/delivery/_components/phone-preview";

// [임시 · 나중에 지움] 관리자 모드 '📱 기사님 화면 보기' · '🎲 샘플'이 여는 휴대폰 크기 따로 창.
// 사무실 사람만 연다 (로그인 · 허용 목록). 메뉴 틀 없이 휴대폰 틀만 보이려고 app/(driver)/ 아래에 둔다 (기사 화면처럼).
// 안에는 진짜 기사 링크(/quote/delivery/d/<토큰>)를 띄운다.

export const metadata: Metadata = { title: "기사님 화면", robots: { index: false, follow: false } };

export default function PhonePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<p className="p-6 text-center text-[13px]">불러오는 중…</p>}>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

const todayInSeoul = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

async function Screen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await requireAllowedUser();
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(one(q.date)) ? one(q.date) : todayInSeoul();
  const token = /^[0-9a-f]{32}$/.test(one(q.token)) ? one(q.token) : undefined;
  return <PhoneWindow date={date} token={token} />;
}
