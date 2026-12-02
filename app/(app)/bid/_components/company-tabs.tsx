import Link from "next/link";

/** 업체 분석의 두 화면을 오가는 탭 */
export function CompanyTabs({ active }: { active: "company" | "gap" }) {
  const look = (on: boolean) => `border-b-2 px-1 pb-2 text-[14px] ${on ? "border-brand-navy font-extrabold text-brand-navy" : "border-transparent font-semibold text-muted hover:text-brand-navy"}`;
  return (
    <div className="mb-4 flex gap-5 border-b border-line">
      <Link href="/bid/company" className={look(active === "company")}>
        업체별 단가
      </Link>
      <Link href="/bid/company/gap" className={look(active === "gap")}>
        1순위와 낙찰자 차이
      </Link>
    </div>
  );
}
