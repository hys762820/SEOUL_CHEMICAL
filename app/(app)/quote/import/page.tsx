import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { ImportForm } from "../_components/import-form";

const linkButtonClass =
  "rounded-md border border-brand-navy bg-white px-4 py-1.5 font-bold text-brand-navy hover:bg-brand-sky-pale focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";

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
      <PageHead title="접수내역 가져오기" note="회사 파일을 접수 이력에 넣는 화면" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link href="/quote/history" className={linkButtonClass}>
          ← 접수 이력
        </Link>
        <span className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
          이력을 파일로 받으려면
          <a href="/quote/history/export" download className={linkButtonClass}>
            전체 내보내기
          </a>
        </span>
      </div>
      <ImportForm />
    </>
  );
}
