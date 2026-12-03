import Link from "next/link";
import { usageQuestion } from "../_lib/applicability";

// "용도에 따라" 법령 줄의 질문(2026-12-03 팀원 피드백). 품목마다:
//   질문 한 줄(법령마다 다름, applicability.ts usageQuestion) / "등록된 용도 · 미확인"(품목에 저장된 용도 값) / "{품목} 수입요건 보기"(품목 상세)
// 변경 내역 자세히 보기(change-item.tsx)와 품목 상세 세관장확인 표(items-tab.tsx)가 같이 쓴다. 서버·클라이언트 어디서나 그릴 수 있다(훅 없음).

export type UseItem = { no: number; nameKo: string; use: string };

export function UseQuestion({ lawName, items, showLink = true }: { lawName: string; items: UseItem[]; showLink?: boolean }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1.5">
      {items.map((it) => (
        <li key={it.no} className="text-[12.5px] text-ink">
          <span className="block font-semibold">{usageQuestion(lawName, it.nameKo)}</span>
          <span className="block">
            등록된 용도 · {it.use?.trim() || "미확인"}
            {showLink && (
              <>
                {" · "}
                <Link href={`/regulation?tab=items&item=${it.no}`} className="font-semibold text-brand-sky hover:underline">
                  {it.nameKo} 수입요건 보기
                </Link>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
