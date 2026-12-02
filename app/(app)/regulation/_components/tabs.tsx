import Link from "next/link";
import { viewHref } from "./view";
import type { Tab, ViewState } from "./view";

// 탭 4개. 하위 주소 대신 ?tab=... 으로 나눈다.
const TABS: { tab: Tab; label: string }[] = [
  { tab: "changes", label: "바뀐 내역" },
  { tab: "items", label: "품목별 현재 규제" },
  { tab: "laws", label: "관련 법령" },
  { tab: "recipients", label: "알림 받는 사람" },
];

export function Tabs({ view }: { view: ViewState }) {
  return (
    <nav className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
      {TABS.map((t) => {
        const active = view.tab === t.tab;
        return (
          <Link
            key={t.tab}
            // 탭 버튼으로 바뀐 내역에 갈 때는 품목 거르기를 넘기지 않는다(전체 목록). 품목 거르기는 [이 품목 바뀐 내역],
            // 관련 품목 태그, 카드의 해당 품목 태그, 품목 선택 상자로만 건다. 다른 탭으로는 item을 넘긴다(품목 탭에서 그 품목이 골라짐).
            href={viewHref(view, t.tab === "changes" ? { tab: t.tab, q: "", item: null } : { tab: t.tab, q: "" })}
            className={`-mb-px border-b-2 px-3 py-2 text-[14px] whitespace-nowrap ${
              active ? "border-brand-navy font-bold text-brand-navy" : "border-transparent text-muted hover:text-ink"
            }`}
            aria-current={active ? "page" : undefined}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
