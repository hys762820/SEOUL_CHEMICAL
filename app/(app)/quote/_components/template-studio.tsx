"use client";

// 왼쪽 메뉴 '견적서' 화면. 견적서 기본값과 양식을 고치고, 저장할 때 어느 견적서에 적용할지 고른다.
// - 앞으로 받는 접수에만(기본) / 모든 견적서 / 기간·진행 상태·검색어로 고른 견적서
// 값은 이 컴퓨터의 브라우저에만, 로그인한 사람별로 저장한다(estimate-template.tsx). 다른 사람의 기본값에 영향이 없다.

import { useState } from "react";
import { PageHead } from "@/app/(app)/page-frame";
import { DEFAULT_TEMPLATE, pickTemplate, type EstimateTemplate, type TemplateScope } from "../_lib/estimate";
import { EstimateDocument } from "./estimate-output";
import { FitPage } from "./fit-page";
import {
  SAMPLE_ESTIMATE,
  TemplateFields,
  saveVersion,
  useTemplateOwner,
  useVersions,
  type TemplateTab,
} from "./estimate-template";
import { buttonClass, headPrimaryButtonClass, headSecondaryButtonClass, primaryButtonClass } from "./fields";
import { Modal } from "./modal";

/** 적용할 견적서를 고를 때 쓰는 접수 요약 */
export type ReceiptBrief = {
  id: number;
  quoteNo: string;
  date: string;
  name: string;
  products: string;
  stage: string;
};

const STAGE_NAMES = ["견적 대기", "발주 대기", "발주 확정"];

export function TemplateStudio({ receipts, loadError }: { receipts: ReceiptBrief[]; loadError: string }) {
  const owner = useTemplateOwner();
  const versions = useVersions();
  const current = pickTemplate(versions);
  /** 고치는 중인 값. null 이면 고친 것이 없다(지금 쓰는 값을 보여 준다). */
  const [draft, setDraftState] = useState<EstimateTemplate | null>(null);
  const shown = draft ?? current;
  const setDraft = (update: (prev: EstimateTemplate) => EstimateTemplate) => setDraftState((prev) => update(prev ?? current));
  const [tab, setTab] = useState<TemplateTab>("values");
  const [message, setMessage] = useState("");
  const [applying, setApplying] = useState(false);

  function apply(scope: TemplateScope) {
    const result = saveVersion(owner, shown, scope);
    if (result === "ok") {
      setDraftState(null);
      setApplying(false);
      setMessage(
        scope.kind === "all"
          ? "저장했습니다. 모든 견적서에 적용됩니다."
          : scope.kind === "ids"
            ? `저장했습니다. 고른 견적서 ${scope.ids.length.toLocaleString("ko-KR")}건에 적용됩니다.`
            : "저장했습니다. 지금부터 받는 접수의 견적서에 적용됩니다.",
      );
    } else {
      setMessage(
        result === "full"
          ? "저장한 값이 너무 많이 쌓였습니다. '모든 견적서'로 한 번 저장하면 예전 값이 정리됩니다."
          : "저장하지 못했습니다. 직인 이미지를 더 작은 파일로 바꿔 보세요.",
      );
    }
  }

  const tabButton = (key: TemplateTab, name: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === key}
      className={`h-10 flex-1 cursor-pointer rounded-lg text-[13.5px] font-bold ${tab === key ? "bg-white text-brand-navy shadow-sm" : "text-muted hover:text-brand-navy"}`}
      onClick={() => setTab(key)}
    >
      {name}
    </button>
  );

  return (
    // 넓은 화면에서는 이 화면을 0.99배로 그린다(브라우저 110% 에서 이 화면 90% 를 본 크기 = 접수 화면과 같은 크기, 2026-12-04 담당자 요청). 휴대폰은 그대로다.
    // zoom 안에서는 100vh 가 화면 높이 그대로라, 상자 높이 계산에서 배율로 나눠 화면 높이에 맞춘다.
    <div className="@container [--studio-zoom:1] [zoom:var(--studio-zoom)] min-[900px]:[--studio-zoom:0.99]">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 [&>div:first-child]:mb-0">
        <PageHead title="견적서" />
        <div className="ml-auto flex flex-wrap gap-2">
          {/* 기본값·양식을 한꺼번에 처음 값으로 바꾼다. '저장'을 눌러야 적용되고, 그 전에는 '되돌리기'로 취소한다. */}
          <button
            type="button"
            className={headSecondaryButtonClass}
            onClick={() => {
              if (!window.confirm("기본값과 양식을 모두 처음 값으로 바꿀까요? 직인도 지워집니다. '저장'을 누르기 전에는 '되돌리기'로 취소할 수 있습니다.")) return;
              setDraftState(DEFAULT_TEMPLATE);
              setMessage("모두 처음 값으로 바꿨습니다. 확인한 뒤 '저장'을 누르세요.");
            }}
          >
            초기화
          </button>
          <button type="button" className={headSecondaryButtonClass} disabled={!draft} onClick={() => setDraftState(null)}>
            되돌리기
          </button>
          <button type="button" className={headPrimaryButtonClass} disabled={!draft} onClick={() => setApplying(true)}>
            저장
          </button>
        </div>
      </div>
      {message && (
        <p aria-live="polite" className="mb-3 text-[13px] font-semibold text-brand-navy">
          {message}
        </p>
      )}

      {/* 왼쪽 칸 너비: 보통 460px. 옆 메뉴를 접어 넓어지면(1200px 이상) 왼쪽:오른쪽 = 3:5 로 왼쪽도 넓힌다(2026-12-04 담당자 요청). */}
      <div className="grid grid-cols-1 gap-4 @min-[900px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)] @min-[1200px]:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]">
        {/* 왼쪽: 고치는 칸. 두 상자는 넉넉한 높이(최소 900px)로 두어 상자 안에서 길게 내리지 않는다(대신 화면이 조금 내려간다). */}
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-white @min-[900px]:h-[max(calc(100vh/var(--studio-zoom)-170px),900px)]">
          {/* 탭은 고정하고 아래만 내린다. 내린 글이 탭에 바로 붙어 잘려 보이지 않게 구분선을 두고, 경계에서 글이 서서히 사라지게 한다. */}
          <div className="border-b border-line-soft px-5 pt-[18px] pb-3">
            <div role="tablist" className="flex gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {tabButton("values", "기본값")}
              {tabButton("layout", "양식")}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <div className="h-full overflow-y-auto px-5 pt-5 pb-6">
              <TemplateFields tab={tab} draft={shown} setDraft={setDraft} onMessage={setMessage} />
            </div>
            {/* 위·아래 경계에서 글이 서서히 사라지게 덮는 흰 띠(스크롤 막대는 가리지 않는다) */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 mr-3 h-5 bg-gradient-to-b from-white to-transparent" />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 mr-3 h-5 rounded-b-xl bg-gradient-to-t from-white to-transparent" />
          </div>
        </section>

        {/* 오른쪽: 고친 값을 바로 보여 주는 샘플 견적서 */}
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-white px-5 py-[18px] @min-[900px]:h-[max(calc(100vh/var(--studio-zoom)-170px),900px)]">
          <h2 className="mb-3 font-extrabold">미리보기 (샘플 견적서)</h2>
          {/* 견적서 한 장을 상자에 통째로 맞춰 내리지 않고 본다. */}
          <FitPage className="flex-1 rounded-lg border border-line bg-[#f6f8fb] p-3">
            <EstimateDocument estimate={SAMPLE_ESTIMATE} template={shown} blank />
          </FitPage>
        </section>
      </div>


      <ApplyDialog open={applying} receipts={receipts} loadError={loadError} onClose={() => setApplying(false)} onApply={apply} />
    </div>
  );
}

type Kind = TemplateScope["kind"];

/** 저장할 때 적용 범위를 고르는 창 */
function ApplyDialog({
  open,
  receipts,
  loadError,
  onClose,
  onApply,
}: {
  open: boolean;
  receipts: ReceiptBrief[];
  loadError: string;
  onClose: () => void;
  onApply: (scope: TemplateScope) => void;
}) {
  const [kind, setKind] = useState<Kind>("from");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  /** 조건에 맞지만 뺀 접수 */
  const [excluded, setExcluded] = useState<number[]>([]);

  // 창을 열 때마다 처음 상태로 시작한다.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setKind("from");
      setFrom("");
      setTo("");
      setStage("");
      setQuery("");
      setExcluded([]);
    }
  }

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matched = receipts.filter(
    (r) =>
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      (!stage || r.stage === stage) &&
      words.every((word) => `${r.quoteNo} ${r.name} ${r.products}`.toLowerCase().includes(word)),
  );
  const chosen = matched.filter((r) => !excluded.includes(r.id));
  const allChosen = matched.length > 0 && chosen.length === matched.length;
  const count = (n: number) => n.toLocaleString("ko-KR");

  function submit() {
    if (kind === "all") {
      if (!window.confirm(`이미 접수된 견적서 ${count(receipts.length)}건도 모두 새 값으로 바뀝니다. 적용할까요?`)) return;
      onApply({ kind: "all" });
    } else if (kind === "ids") {
      if (chosen.length === 0) return;
      onApply({ kind: "ids", ids: chosen.map((r) => r.id) });
    } else {
      onApply({ kind: "from", since: new Date().toISOString() });
    }
  }

  const field = "h-10 min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink";
  const option = (value: Kind, name: string) => (
    <label
      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[13.5px] font-bold ${
        kind === value ? "border-brand-navy bg-brand-sky-pale text-brand-navy" : "border-line"
      }`}
    >
      <input type="radio" name="template-scope" className="size-4 accent-brand-navy" checked={kind === value} onChange={() => setKind(value)} />
      {name}
    </label>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="어느 견적서에 적용할까요?"
      description="고친 기본값·양식을 저장할 범위를 고릅니다. 이 컴퓨터의 브라우저에만 저장됩니다."
      footer={
        <>
          <button type="button" className={buttonClass} onClick={onClose}>
            취소
          </button>
          <button type="button" className={primaryButtonClass} disabled={kind === "ids" && chosen.length === 0} onClick={submit}>
            {kind === "ids" ? `${count(chosen.length)}건에 적용` : kind === "all" ? "모든 견적서에 적용" : "적용"}
          </button>
        </>
      }
    >
      <div className="grid gap-2">
        {option("from", "앞으로 받는 접수의 견적서에만")}
        {option("all", `모든 견적서에 (이미 접수된 ${count(receipts.length)}건 포함)`)}
        {option("ids", "기간·조건으로 고른 견적서에만")}
      </div>

        <div className="mt-4">
          {kind === "from" && <p className="text-[13px] text-muted">이미 접수된 견적서는 그대로입니다.</p>}
          {kind === "all" && <p className="text-[13px] font-semibold text-red-700">이미 보낸 견적서를 다시 내려받으면 새 값으로 나옵니다.</p>}
          {kind === "ids" &&
            (loadError ? (
              <p className="text-[13px] text-red-700">{loadError}</p>
            ) : (
              <div className="grid gap-2">
                <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] min-[520px]:items-center">
                  <span className="text-[12.5px] font-semibold text-muted">접수일</span>
                  <input type="date" aria-label="접수일 시작" className={field} value={from} onChange={(e) => setFrom(e.target.value)} />
                  <span className="text-center text-muted max-[519px]:hidden">~</span>
                  <input type="date" aria-label="접수일 끝" className={field} value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
                <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <select aria-label="진행 상태" className={field} value={stage} onChange={(e) => setStage(e.target.value)}>
                    <option value="">진행 상태 전체</option>
                    {STAGE_NAMES.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <input aria-label="검색어" placeholder="견적번호, 아파트명, 품목" className={field} value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="rounded-lg border border-line">
                  <label className="flex cursor-pointer items-center gap-2 border-b border-line bg-[#f6f8fb] px-3 py-2 text-[13px] font-bold">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-navy"
                      checked={allChosen}
                      disabled={matched.length === 0}
                      onChange={(e) => setExcluded(e.target.checked ? [] : matched.map((r) => r.id))}
                    />
                    조건에 맞는 {count(matched.length)}건 중 {count(chosen.length)}건 고름
                  </label>
                  <ul className="max-h-[280px] overflow-y-auto">
                    {matched.length === 0 && <li className="px-3 py-4 text-center text-[13px] text-faint">조건에 맞는 접수가 없습니다.</li>}
                    {matched.map((r) => (
                      <li key={r.id} className="border-b border-line-soft last:border-b-0">
                        <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-[13px] hover:bg-brand-sky-pale">
                          <input
                            type="checkbox"
                            className="size-4 flex-none accent-brand-navy"
                            checked={!excluded.includes(r.id)}
                            onChange={(e) => setExcluded(e.target.checked ? excluded.filter((id) => id !== r.id) : [...excluded, r.id])}
                          />
                          <span className="w-[74px] flex-none text-faint tabular-nums">{r.date.slice(2).replaceAll("-", ".")}</span>
                          <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                          <span className="hidden max-w-[34%] truncate text-faint min-[520px]:inline">{r.products}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
        </div>
    </Modal>
  );
}
