import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ActionButton } from "../_components/action-button";
import { BidNav } from "../_components/bid-nav";
import { ItemForm } from "../_components/item-form";
import { formatDateTime } from "../_lib/format";
import { addItemAction, toggleItemAction } from "../_lib/item-actions";
import { listAllItems, searchItemCandidates } from "../_lib/items";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidItemsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const raw = (await searchParams).q;
  const keyword = ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim();

  const [items, candidates] = await Promise.all([listAllItems(), searchItemCandidates(keyword)]);
  const registered = new Set(items.filter((item) => item.is_active).map((item) => item.detail_item_no));

  return (
    <>
      <BidNav current="/bid/items" />
      <PageHead title="품목 관리" note="여기 등록한 품목의 공고를 수집합니다" />

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">등록된 품목</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[12.5px] text-faint">
                <th className="px-2 py-2 font-semibold">품목</th>
                <th className="px-2 py-2 font-semibold">세부품명번호</th>
                <th className="px-2 py-2 font-semibold">상태</th>
                <th className="px-2 py-2 font-semibold">마지막 변경</th>
                <th className="px-2 py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className={`border-b border-line-soft ${item.is_active ? "text-ink" : "text-faint"}`}>
                  <td className="px-2 py-2 font-semibold">{item.name}</td>
                  <td className="px-2 py-2">{item.detail_item_no ?? "-"}</td>
                  <td className="px-2 py-2">{item.is_active ? "수집 중" : "사용 안 함"}</td>
                  <td className="px-2 py-2 text-[12.5px] text-muted">{item.updated_at ? `${formatDateTime(item.updated_at)} · ${item.updated_by ?? "-"}` : "-"}</td>
                  <td className="px-2 py-2 text-right">
                    <ActionButton
                      action={toggleItemAction}
                      fields={{ id: item.id, active: item.is_active ? "0" : "1" }}
                      label={item.is_active ? "사용 안 함" : "다시 켜기"}
                      pendingLabel="저장 중…"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[12.5px] text-muted">품목은 지우지 않고 &lsquo;사용 안 함&rsquo;으로만 끕니다. 꺼도 이미 받은 공고와 단가 기록은 남습니다.</p>
      </Panel>

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">품목 추가</h2>
        <p className="mb-3 text-[12.5px] text-muted">세부품명번호(숫자 10자리)로 등록합니다. 번호를 모르면 이름으로 찾아 고르세요. 지금까지 받은 공고에 나온 품목에서 찾습니다.</p>

        <form action="/bid/items" className="mb-3 flex flex-wrap items-center gap-2">
          <input type="search" name="q" defaultValue={keyword} minLength={2} placeholder="품목 이름으로 찾기 (두 글자 이상)" aria-label="품목 이름으로 찾기" className="h-8 w-64 rounded-md border border-line bg-white px-2 text-[13px] text-ink" />
          <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale">
            찾기
          </button>
        </form>

        {keyword.length >= 2 &&
          (candidates.length === 0 ? (
            <p className="mb-3 text-[13px] text-muted">
              받은 공고 중에 &lsquo;{keyword}&rsquo;이 들어간 품목이 없습니다.{" "}
              <a href="https://www.g2b.go.kr" target="_blank" rel="noreferrer" className="font-semibold text-brand-navy hover:underline">
                나라장터 ↗
              </a>
              의 품목 검색에서 번호를 찾아 아래 칸에 직접 넣어 주세요.
            </p>
          ) : (
            <ul className="mb-3 divide-y divide-line-soft border-y border-line-soft text-[13.5px]">
              {candidates.map((candidate) => (
                <li key={candidate.no} className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
                  <span className="text-ink">
                    <b>{candidate.name}</b> <span className="text-muted">{candidate.no}</span> <span className="text-[12.5px] text-faint">· 받은 공고 {candidate.noticeCount}건</span>
                  </span>
                  {registered.has(candidate.no) ? (
                    <span className="text-[12.5px] text-faint">등록됨</span>
                  ) : (
                    <ActionButton action={addItemAction} fields={{ name: candidate.name, no: candidate.no }} label="추가" pendingLabel="추가 중…" primary />
                  )}
                </li>
              ))}
            </ul>
          ))}

        <div className="text-[12.5px] text-muted">번호를 알면 직접 넣기</div>
        <div className="mt-1.5">
          <ItemForm />
        </div>
      </Panel>
    </>
  );
}
