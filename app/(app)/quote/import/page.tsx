import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { ImportForm } from "../_components/import-form";

export default function ImportPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  return (
    <>
      <PageHead title="이력 가져오기" note="회사 접수내역 파일 이관" />
      <p className="mb-3">
        <Link href="/quote/history" className="text-[12.5px] font-bold text-brand-sky">
          ← 접수 이력으로
        </Link>
      </p>
      <ImportForm />
    </>
  );
}
