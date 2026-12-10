import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead } from "@/app/(app)/page-frame";
import { headButtonClass, headSecondaryButtonClass } from "../_components/fields";
import { ApartmentSync } from "../_components/apartment-sync";
import { CompanySync } from "../_components/company-sync";
import { DownloadButton } from "../_components/download-link";
import { ImportForm } from "../_components/import-form";
import { getApartmentProgress } from "../_lib/apartments";
import { getCompanyProgress } from "../_lib/companies";


export default function ImportPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  const [apartments, companies] = await Promise.all([getApartmentProgress().catch(() => null), getCompanyProgress().catch(() => null)]);
  return (
    <>
      <PageHead title="접수이력 불러오기" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link href="/quote/history" className={headButtonClass}>
          ← 이력관리
        </Link>
        <DownloadButton href="/quote/history/export" fallbackName="접수내역_전체.xlsx" className={headSecondaryButtonClass}>
          전체 내보내기
        </DownloadButton>
      </div>
      <ImportForm />
      {/* 공공자료 받기: 아파트(K-apt) · 기업 공시(DART). 표가 아직 반영되지 않았으면 숨긴다. 넓은 화면에서는 나란히 */}
      {(apartments || companies) && (
        <div className="mt-6 grid gap-3 min-[1100px]:grid-cols-2">
          {apartments && <ApartmentSync initial={apartments} />}
          {companies && <CompanySync initial={companies} />}
        </div>
      )}
    </>
  );
}
