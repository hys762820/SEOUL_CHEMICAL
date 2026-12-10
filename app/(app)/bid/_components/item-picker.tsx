"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { id: number; name: string };
/** 검토 상태 하나. value 가 ""이면 전체. count 가 null 이면 건수를 보여 주지 않는다. */
type Status = { value: string; label: string; count: number | null };
/** 켜고 끄는 조건 하나. 단추 글자에도 label 이 붙는다. */
type Toggle = { key: string; label: string; checked: boolean };

type Props = {
  items: Item[];
  selected: number[];
  /** 품목, 마감 포함 여부, 검토 상태를 뺀 나머지 조건(검색어 등)의 주소 뒷부분 */
  baseQuery: string;
  /** 이 고르기가 있는 화면의 주소. 기본은 입찰 공고(/bid) */
  path?: string;
  /** 값을 주면 목록 아래에 '마감·취소된 공고 포함' 체크 상자가 생긴다(입찰 공고 화면만 쓴다). */
  includeClosed?: boolean;
  /** 품목별 건수. 주면 목록의 품목 이름 옆에 보여 준다. */
  counts?: Record<number, number>;
  /** 주면 같은 창에서 검토 상태도 고른다(입찰 공고 화면만 쓴다). 주소는 ?status= 꼴이다. */
  statuses?: { options: Status[]; selected: string };
  /** 주면 같은 창 오른쪽에 켜고 끄는 조건(예: 낙찰된 공고)을 둔다. 켜면 주소에 key=1 이 붙는다(개찰 결과 화면만 쓴다). */
  toggles?: { title: string; options: Toggle[] };
};

/**
 * 품목 여러 개 고르기. 단추를 누르면 체크 상자 목록이 열리고, '적용'을 눌러야 화면이 바뀐다.
 * 고른 품목은 단추 글자("염화칼슘 외 1개")로만 보여 주고, 빼려면 목록에서 체크를 푼다.
 * 입찰 공고 화면은 같은 창에서 검토 상태와 마감 포함 여부도 함께 고른다("염화칼슘 · 투찰대기").
 * 입찰의 세 화면(입찰 공고, 개찰 결과, 업체 분석)이 같이 쓴다. 단가 추세는 품목을 하나만 본다. 주소는 ?item=1,3 꼴이다.
 */
export function ItemPicker({
  items,
  selected,
  baseQuery,
  path = "/bid",
  includeClosed,
  counts,
  statuses,
  toggles,
}: Props) {
  const router = useRouter();
  const withClosed = includeClosed !== undefined;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number[]>(selected);
  const [draftClosed, setDraftClosed] = useState(includeClosed ?? false);
  const [draftStatus, setDraftStatus] = useState(statuses?.selected ?? "");
  const togglesNow = () =>
    Object.fromEntries(
      (toggles?.options ?? []).map((option) => [option.key, option.checked]),
    );
  const [draftToggles, setDraftToggles] =
    useState<Record<string, boolean>>(togglesNow);
  // 오른쪽 칸(검토 상태나 켜고 끄는 조건)이 있으면 창을 넓혀 두 칸을 나란히 둔다.
  const side = Boolean(statuses || toggles);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const hrefFor = (ids: number[], closed: boolean, status: string) => {
    const query = new URLSearchParams(baseQuery);
    if (status) query.set("status", status);
    for (const [key, on] of Object.entries(draftToggles))
      if (on) query.set(key, "1");
    if (closed) query.set("closed", "1");
    if (ids.length > 0)
      query.set("item", [...ids].sort((a, b) => a - b).join(","));
    const text = query.toString();
    return text ? `${path}?${text}` : path;
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node))
        setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const chosen = items.filter((item) => selected.includes(item.id));
  const itemLabel =
    chosen.length === 0
      ? "전체 품목"
      : chosen.length === 1
        ? chosen[0].name
        : `${chosen[0].name} 외 ${chosen.length - 1}개`;
  // 마감·취소된 공고까지 보는 중이면 단추 글자에 적어, 창을 열지 않아도 알 수 있게 한다.
  const statusLabel = statuses?.options.find(
    (option) => option.value && option.value === statuses.selected,
  )?.label;
  const toggleLabels = (toggles?.options ?? [])
    .filter((option) => option.checked)
    .map((option) => option.label);
  const label = [
    itemLabel,
    statusLabel,
    ...toggleLabels,
    includeClosed ? "마감 포함" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // 품목을 꼭 하나는 골라야 하는 화면에서는 하나만 고른 것이 기본이라 강조하지 않는다.
  const active =
    chosen.length > 0 ||
    includeClosed === true ||
    Boolean(statusLabel) ||
    toggleLabels.length > 0;
  const allChosen =
    items.length > 0 && items.every((item) => draft.includes(item.id));
  const heading = "px-2 pt-1 pb-1 text-[12px] font-bold text-faint";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* 여러 조건을 고르는 드롭다운은 단추 글자가 곧 지금 조건이라 이름표를 붙이지 않는다. */}
      {!side && (
        <span className="text-[12.5px] font-semibold text-faint">품목</span>
      )}
      <div ref={box} className="relative">
        <button
          ref={button}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          aria-label={side ? `필터: ${label}` : undefined}
          onClick={() => {
            setDraft(selected);
            setDraftClosed(includeClosed ?? false);
            setDraftStatus(statuses?.selected ?? "");
            setDraftToggles(togglesNow());
            setOpen(!open);
          }}
          className={`flex h-8 min-w-[170px] items-center justify-between gap-3 rounded-md border px-2.5 text-[13px] font-bold ${
            active
              ? "border-brand-navy bg-brand-sky-pale text-brand-navy"
              : "border-line bg-white text-ink"
          }`}
        >
          {label}
          <span aria-hidden className="text-[10px] text-faint">
            ▼
          </span>
        </button>
        {open && (
          <div
            className={`absolute top-9 left-0 z-20 ${side ? "w-[480px]" : "w-[280px]"} max-w-[86vw] rounded-lg border border-line bg-white p-2 shadow-lg`}
          >
            {/* 검토 상태도 고르는 화면은 품목과 검토 상태를 옆으로 나란히 둔다. */}
            <div className={side ? "flex gap-2" : undefined}>
              <div className={side ? "min-w-0 flex-1" : undefined}>
                <div className="flex items-center justify-between pr-1">
                  <div className={heading}>품목</div>
                  {/* 모두 고른 상태면 같은 자리에서 모두 푼다. */}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft(allChosen ? [] : items.map((item) => item.id))
                    }
                    className="h-6 rounded bg-brand-navy px-2 text-[12px] font-bold text-white hover:bg-brand-navy-hover"
                  >
                    {allChosen ? "전체 해제" : "전체 선택"}
                  </button>
                </div>
                <ul className="max-h-[250px] overflow-auto">
                  {items.map((item) => {
                    const checked = draft.includes(item.id);
                    const count = counts?.[item.id];
                    return (
                      <li key={item.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              setDraft(
                                event.target.checked
                                  ? [...draft, item.id]
                                  : draft.filter((id) => id !== item.id),
                              )
                            }
                            className="h-4 w-4 accent-brand-navy"
                          />
                          <span className="flex-1">{item.name}</span>
                          {count !== undefined && (
                            <span
                              className={`text-[12.5px] font-semibold ${checked ? "text-brand-navy" : "text-faint"}`}
                            >
                              {count.toLocaleString("ko-KR")}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {statuses && (
                <div className="min-w-0 flex-1 border-l border-line-soft pl-2">
                  <div className={heading}>검토 상태</div>
                  <ul role="radiogroup" aria-label="검토 상태">
                    {statuses.options.map((option) => {
                      const checked = draftStatus === option.value;
                      return (
                        <li key={option.value || "all"}>
                          <label
                            className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}
                          >
                            <input
                              type="radio"
                              name="review-status"
                              checked={checked}
                              onChange={() => setDraftStatus(option.value)}
                              className="h-4 w-4 accent-brand-navy"
                            />
                            <span className="flex-1">{option.label}</span>
                            {option.count !== null && (
                              <span
                                className={`text-[12.5px] font-semibold ${checked ? "text-brand-navy" : "text-faint"}`}
                              >
                                {option.count.toLocaleString("ko-KR")}
                              </span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {toggles && (
                <div className="min-w-0 flex-1 border-l border-line-soft pl-2">
                  <div className={heading}>{toggles.title}</div>
                  <ul>
                    {toggles.options.map((option) => {
                      const checked = draftToggles[option.key] ?? false;
                      return (
                        <li key={option.key}>
                          <label
                            className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) =>
                                setDraftToggles({
                                  ...draftToggles,
                                  [option.key]: event.target.checked,
                                })
                              }
                              className="h-4 w-4 accent-brand-navy"
                            />
                            {option.label}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
            {withClosed && (
              <label
                className={`mt-1.5 flex cursor-pointer items-center gap-2 border-t border-line-soft px-2 pt-2 pb-0.5 text-[13.5px] ${draftClosed ? "font-bold text-brand-navy" : "text-ink"}`}
              >
                <input
                  type="checkbox"
                  checked={draftClosed}
                  onChange={(event) => setDraftClosed(event.target.checked)}
                  className="h-4 w-4 accent-brand-navy"
                />
                마감·취소된 공고 포함
              </label>
            )}
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line-soft px-1 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[12.5px] font-semibold text-muted underline"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(
                    hrefFor(
                      draft,
                      withClosed && draftClosed,
                      statuses ? draftStatus : "",
                    ),
                  );
                }}
                className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover"
              >
                적용
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
