import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { smallButtonClass, smallSecondaryButtonClass } from "../_components/fields";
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
      <PageHead title="접수이력 불러오기" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link href="/quote/history" className={smallButtonClass}>
          ← 이력관리
        </Link>
        <a href="/quote/history/export" download className={smallSecondaryButtonClass}>
          전체 내보내기
        </a>
      </div>
      <ImportForm />
    </>
  );
}
