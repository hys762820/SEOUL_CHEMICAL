"use client";

// 왼쪽 메뉴 '견적서' 화면. 견적서 기본값과 양식을 고치고, 저장할 때 어느 견적서에 적용할지 고른다.
// - 앞으로 받는 접수에만(기본) / 모든 견적서 / 기간·진행 상태·검색어로 고른 견적서
// 값은 이 컴퓨터의 브라우저에만, 로그인한 사람별로 저장한다(estimate-template.tsx). 다른 사람의 기본값에 영향이 없다.
// 맨 위 '양식 보관함'(2026-12-07 회사 피드백): 계열사마다 다른 상호·양식을 이름을 붙여 여러 개 저장해 두고, 접수·견적서 화면에서 골라 쓴다.
//   - '기본 양식'을 고치면 지금처럼 적용 범위를 골라 저장한다(새 접수에 자동 적용).
//   - 이름 붙인 양식을 고르면 그 양식을 고치고 위쪽 '고친 내용 저장'으로 덮어쓴다(견적서마다 골라야 적용).

import { useEffect, useRef, useState } from "react";
import { PageHead } from "@/app/(app)/page-frame";
import { DEFAULT_TEMPLATE, DESIGN_SHORT, ESTIMATE_DESIGNS, SEAL_STAMP_ID, pickTemplate, type DesignKey, type EstimateTemplate, type TemplateScope } from "../_lib/estimate";
import { EstimateDocument } from "./estimate-output";
import { FitPage } from "./fit-page";
import {
  MAX_PRESETS,
  SAMPLE_ESTIMATE,
  TemplateFields,
  deletePreset,
  groupOf,
  presetOptions,
  renamePreset,
  savePreset,
  saveVersion,
  usePresets,
  useTemplateOwner,
  useVersions,
  type TemplateTab,
} from "./estimate-template";
import { buttonClass, headPrimaryButtonClass, headSecondaryButtonClass, primaryButtonClass, smallButtonClass } from "./fields";
import { Modal } from "./modal";
import { GROUP_LABEL, TemplateSelect, type TemplateGroup } from "./template-select";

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
  const presets = usePresets();
  /** 고치는 양식: ""이면 기본 양식, 아니면 이름 붙인 양식 id */
  const [presetId, setPresetId] = useState("");
  const preset = presets.find((p) => p.id === presetId);
  const current = preset ? preset.template : pickTemplate(versions);
  /** 고치는 중인 값. null 이면 고친 것이 없다(지금 쓰는 값을 보여 준다). */
  const [draft, setDraftState] = useState<EstimateTemplate | null>(null);
  const shown = draft ?? current;
  const setDraft = (update: (prev: EstimateTemplate) => EstimateTemplate) => setDraftState((prev) => update(prev ?? current));
  /** 고른 추가 직인(미리보기에서 끌어 옮기는 것) */
  const [activeStamp, setActiveStamp] = useState("");
  /** 위 [자사 견적 | 비교견적] 버튼으로 고른 묶음. null 이면 고치는 양식의 묶음 */
  const [groupPick, setGroupPick] = useState<TemplateGroup | null>(null);
  const group = groupPick ?? groupOf(shown);
  const defaultGroup = groupOf(pickTemplate(versions));
  /** 묶음을 바꾼다. 고치는 양식이 다른 묶음이면 그 묶음의 첫 양식으로 바꾼다(없으면 그대로 두고 아래 디자인 버튼으로 시작) */
  function pickGroup(next: TemplateGroup) {
    setGroupPick(next);
    if (groupOf(shown) === next) return;
    const first = defaultGroup === next ? "" : presets.find((p) => groupOf(p.template) === next)?.id;
    if (first !== undefined) switchTo(first);
    else if (next === "compare") setMessage("저장한 비교견적 양식이 없습니다. 아래 디자인(한자 · 한글 · 자유 견적서) 중 하나를 누르고 [양식 관리 ▾] → '새 양식으로 저장'으로 이름을 붙여 저장하세요.");
  }
  /** 비교견적 디자인 바로 고르기 */
  const setDesign = (design: DesignKey) => setDraft((prev) => ({ ...prev, layout: { ...prev.layout, design } }));

  /** 이름을 묻는 창: 새로 저장 / 이름 바꾸기 */
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);

  /** 다른 양식으로 바꾼다. 고치던 내용이 있으면 먼저 묻는다. */
  function switchTo(id: string) {
    if (id === presetId) return;
    if (draft && !window.confirm("고치던 내용을 저장하지 않고 다른 양식으로 바꿀까요?")) return;
    setPresetId(id);
    setDraftState(null);
    setMessage("");
  }

  /** 이름 붙인 양식으로 저장한다(new: 새로, 아니면 지금 양식을 덮어씀) */
  function storePreset(name: string, asNew: boolean) {
    const result = savePreset(owner, name, shown, asNew ? undefined : presetId);
    if (result.status === "ok") {
      setPresetId(result.id);
      setDraftState(null);
      setNaming(null);
      setMessage(`'${name.trim()}' 양식을 저장했습니다. 접수 · 견적서 화면의 양식 목록에서 선택할 수 있습니다.`);
      return "";
    }
    return result.status === "name"
      ? "이름을 적어 주세요. 같은 이름의 양식이 이미 있으면 다른 이름을 써 주세요."
      : result.status === "full"
        ? `양식은 ${MAX_PRESETS}개까지 저장할 수 있습니다. 쓰지 않는 양식을 지워 주세요.`
        : "저장하지 못했습니다. 직인 이미지를 더 작은 파일로 바꿔 보세요.";
  }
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
          {/* 기본 양식은 적용 범위를 골라 저장, 이름 붙인 양식은 그 양식에 덮어쓴다 */}
          <button
            type="button"
            className={headPrimaryButtonClass}
            disabled={!draft}
            onClick={() => {
              if (!preset) return setApplying(true);
              const problem = storePreset(preset.name, false);
              if (problem) setMessage(problem);
            }}
          >
            {/* 위쪽은 '고친 내용 저장'(지금 양식에 덮어쓰기), 왼쪽 [양식 관리 ▾]는 새로 저장 · 이름 변경 · 삭제(2026-12-08 담당자 요청: 이름이 같아 헷갈림) */}
            {preset ? "고친 내용 저장" : "저장"}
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
          {/* 양식 보관함: 고칠 양식을 고르고, 이름을 붙여 저장 · 이름 바꾸기 · 지우기 */}
          <div className="border-b border-line-soft px-5 pt-[18px] pb-3">
            {/* 양식이 많아도 목록이 길게 늘어지지 않게 높이를 고정한 목록(template-select.tsx) */}
            {/* 자사 견적 · 비교견적을 먼저 고르면 아래 목록에 그 묶음의 양식만 나온다(2026-12-08 담당자 요청) */}
            {/* 줄마다 왼쪽에 같은 너비의 이름(종류 · 편집할 양식 · 디자인)을 두고, 종류는 아래 '기본값 | 양식' 탭과 다른 작은 칩으로 만든다(2026-12-08 담당자 요청) */}
            <div className="mb-2.5 flex items-center gap-2">
              <span className="w-[72px] flex-none text-[13px] font-extrabold text-brand-navy">종류</span>
              <div role="group" aria-label="견적서 종류" className="flex gap-1.5">
                {(["own", "compare"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={group === key}
                    // 종류는 하늘색 칩(아래 '기본값 | 양식' 탭 · 남색 버튼과 구분, 2026-12-08 담당자 요청)
                    className={`h-8 cursor-pointer rounded-full border px-3.5 text-[12.5px] font-bold ${group === key ? "border-brand-sky bg-brand-sky text-white" : "border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy"}`}
                    onClick={() => pickGroup(key)}
                  >
                    {GROUP_LABEL[key]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-[72px] flex-none text-[13px] font-extrabold text-brand-navy">편집할 양식</span>
              <TemplateSelect
                className="flex-1"
                label="편집할 양식"
                value={preset ? presetId : ""}
                options={presetOptions(presets)}
                group={group}
                defaultGroup={defaultGroup}
                onChange={switchTo}
              />
            </div>
            {group === "compare" && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="w-[72px] flex-none text-[13px] font-extrabold text-brand-navy">디자인</span>
                {(Object.keys(ESTIMATE_DESIGNS) as DesignKey[])
                  .filter((key) => key !== "standard")
                  .map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={shown.layout.design === key}
                      title={ESTIMATE_DESIGNS[key]}
                      // 디자인은 테두리 칩(고르면 하늘색 테두리 · 연한 바탕)이라 위 종류 칩과도 구분된다
                      className={`h-8 cursor-pointer rounded-full border px-3 text-[12.5px] font-bold ${shown.layout.design === key ? "border-brand-sky bg-brand-sky-pale text-[#0f6d96]" : "border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy"}`}
                      onClick={() => setDesign(key)}
                    >
                      {DESIGN_SHORT[key]}
                    </button>
                  ))}
              </div>
            )}
            {/* 새 양식으로 저장 · 이름 변경 · 기본 양식으로 지정 · 삭제를 [양식 관리 ▾] 한 버튼의 메뉴로(2026-12-08 담당자 요청: 버튼 네 개가 지저분함) */}
            <div className="mt-3 flex items-center gap-2">
              <PresetMenu
                full={presets.length >= MAX_PRESETS}
                named={Boolean(preset)}
                onNew={() => setNaming("new")}
                onRename={() => setNaming("rename")}
                onDefault={() => setApplying(true)}
                onDelete={() => {
                  if (!preset || !window.confirm(`'${preset.name}' 양식을 삭제할까요? 이 양식을 쓰던 견적서는 기본 양식으로 바뀝니다.`)) return;
                  deletePreset(owner, preset.id);
                  setPresetId("");
                  setDraftState(null);
                  setMessage(`'${preset.name}' 양식을 삭제했습니다.`);
                }}
              />
              <span className="ml-auto text-[11.5px] text-faint tabular-nums">
                저장 양식 {presets.length}/{MAX_PRESETS}
              </span>
            </div>
          </div>
          {/* 탭은 고정하고 아래만 내린다. 내린 글이 탭에 바로 붙어 잘려 보이지 않게 구분선을 두고, 경계에서 글이 서서히 사라지게 한다. */}
          <div className="border-b border-line-soft px-5 pt-3 pb-3">
            <div role="tablist" className="flex gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {tabButton("values", "기본값")}
              {tabButton("layout", "양식")}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <div className="h-full overflow-y-auto px-5 pt-5 pb-6">
              <TemplateFields tab={tab} draft={shown} setDraft={setDraft} onMessage={setMessage} activeStamp={activeStamp} onActiveStamp={setActiveStamp} />
            </div>
            {/* 위·아래 경계에서 글이 서서히 사라지게 덮는 흰 띠(스크롤 막대는 가리지 않는다) */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 mr-3 h-5 bg-gradient-to-b from-white to-transparent" />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 mr-3 h-5 rounded-b-xl bg-gradient-to-t from-white to-transparent" />
          </div>
        </section>

        {/* 오른쪽: 고친 값을 바로 보여 주는 샘플 견적서 */}
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-white px-5 py-[18px] @min-[900px]:h-[max(calc(100vh/var(--studio-zoom)-170px),900px)]">
          <h2 className="mb-3 font-extrabold">
            미리보기 (샘플 견적서)
            <span className="ml-2 text-[13px] font-semibold text-muted">{preset ? preset.name : "기본 양식"}</span>
          </h2>
          {/* 견적서 한 장을 상자에 통째로 맞춰 내리지 않고 본다. */}
          <FitPage className="flex-1 rounded-lg border border-line bg-[#f6f8fb] p-3">
            <EstimateDocument
              estimate={SAMPLE_ESTIMATE}
              template={shown}
              blank
              activeStamp={activeStamp}
              onMoveStamp={(id, x, y) => {
                setActiveStamp(id);
                // 원하는 자리의 대표자 직인은 sealAt 에 둔다
                if (id === SEAL_STAMP_ID) setDraft((prev) => ({ ...prev, sealAt: { x, y } }));
                else setDraft((prev) => ({ ...prev, stamps: prev.stamps.map((s) => (s.id === id ? { ...s, x, y } : s)) }));
              }}
              onRemoveStamp={(id) => {
                const gone = id === SEAL_STAMP_ID ? { name: "대표자 직인" } : shown.stamps.find((s) => s.id === id);
                if (id === SEAL_STAMP_ID) setDraft((prev) => ({ ...prev, seal: "", sealAt: null }));
                else setDraft((prev) => ({ ...prev, stamps: prev.stamps.filter((s) => s.id !== id) }));
                setActiveStamp("");
                setMessage(`지웠습니다: ${gone?.name || "이미지"}. 저장하기 전에는 '되돌리기'로 되살릴 수 있습니다.`);
              }}
            />
          </FitPage>
        </section>
      </div>


      <ApplyDialog open={applying} receipts={receipts} loadError={loadError} onClose={() => setApplying(false)} onApply={apply} />
      <NameDialog
        key={naming ?? "closed"}
        open={naming !== null}
        title={naming === "rename" ? "양식 이름 변경" : "새 양식으로 저장"}
        description={
          naming === "rename"
            ? "접수 · 견적서 화면의 양식 목록에 표시되는 이름입니다."
            : "현재 화면의 설정(편집 중인 내용 포함)을 새 양식으로 저장합니다. 예: 계열사명, 거래처별 양식"
        }
        initial={naming === "rename" ? (preset?.name ?? "") : ""}
        onClose={() => setNaming(null)}
        onSubmit={(name) => {
          if (naming === "rename" && preset) {
            if (!renamePreset(owner, preset.id, name)) return "이름을 적어 주세요. 같은 이름의 양식이 이미 있으면 다른 이름을 써 주세요.";
            setNaming(null);
            setMessage(`양식 이름을 '${name.trim()}'(으)로 변경했습니다.`);
            return "";
          }
          return storePreset(name, true);
        }}
      />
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
                  <input aria-label="검색어" placeholder="견적번호, 거래처명, 품목" className={field} value={query} onChange={(e) => setQuery(e.target.value)} />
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

/** 양식 이름을 묻는 창. onSubmit 이 문제 글을 돌려주면 창에 보여 준다(빈 글이면 성공). */
function NameDialog({
  open,
  title,
  description,
  initial,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description: string;
  initial: string;
  onClose: () => void;
  onSubmit: (name: string) => string;
}) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const submit = () => setProblem(onSubmit(name));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <button type="button" className={buttonClass} onClick={onClose}>
            취소
          </button>
          <button type="button" className={primaryButtonClass} disabled={!name.trim()} onClick={submit}>
            저장
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-semibold text-muted">양식 이름</span>
        <input
          ref={input}
          autoFocus
          maxLength={40}
          className="h-11 w-full rounded-lg border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky"
          placeholder="예: (주) 서울케미칼 · 계열사 A"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setProblem("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && name.trim()) submit();
          }}
        />
      </label>
      {problem && (
        <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">
          {problem}
        </p>
      )}
    </Modal>
  );
}

/** [양식 관리 ▾] 메뉴: 새 양식으로 저장 · (이름 붙인 양식이면) 이름 변경 · 기본 양식으로 지정 · 삭제 */
function PresetMenu({
  full,
  named,
  onNew,
  onRename,
  onDefault,
  onDelete,
}: {
  full: boolean;
  named: boolean;
  onNew: () => void;
  onRename: () => void;
  onDefault: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const item = (label: string, onClick: () => void, opts: { disabled?: boolean; danger?: boolean; hint?: string } = {}) => (
    <button
      type="button"
      role="menuitem"
      disabled={opts.disabled}
      title={opts.hint}
      className={`block w-full cursor-pointer px-3 py-2 text-left text-[12.5px] font-semibold hover:bg-brand-sky-pale disabled:cursor-not-allowed disabled:text-faint ${opts.danger ? "text-red-700" : "text-ink"}`}
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      {label}
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} className={smallButtonClass} onClick={() => setOpen((v) => !v)}>
        양식 관리 <span aria-hidden className="ml-0.5 text-[10px]">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute top-full left-0 z-30 mt-1 min-w-[180px] overflow-hidden rounded-lg border border-line bg-white py-1 shadow-lg">
          {item("새 양식으로 저장", onNew, { disabled: full, hint: full ? "양식은 20개까지 저장합니다" : "지금 보이는 값을 이름을 붙여 새 양식으로 저장" })}
          {named && item("이름 변경", onRename)}
          {named && item("기본 양식으로 지정", onDefault, { hint: "이 양식을 기본 양식으로 지정해 새 접수에 자동 적용합니다" })}
          {named && <div className="my-1 border-t border-line-soft" />}
          {named && item("삭제", onDelete, { danger: true })}
        </div>
      )}
    </div>
  );
}
