"use client";

// 왼쪽 메뉴 '견적서' 화면. 견적서 기본값과 양식을 고치고, 저장할 때 어느 견적서에 적용할지 고른다.
// - 앞으로 받는 접수에만(기본) / 모든 견적서 / 기간·진행 상태·검색어로 고른 견적서
// 값은 이 컴퓨터의 브라우저에만, 로그인한 사람별로 저장한다(estimate-template.tsx). 다른 사람의 기본값에 영향이 없다.
// 맨 위 '양식 보관함'(2026-12-07 회사 피드백): 계열사마다 다른 상호·양식을 이름을 붙여 여러 개 저장해 두고, 접수·견적서 화면에서 골라 쓴다.
//   - '기본 양식'을 고치면 지금처럼 적용 범위를 골라 저장한다(새 접수에 자동 적용).
//   - 이름 붙인 양식을 고르면 그 양식을 고치고 위쪽 '고친 내용 저장'으로 덮어쓴다(견적서마다 골라야 적용).

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { SearchField } from "@/lib/shared/ui/search-field";
import { useEffect, useRef, useState } from "react";
import { PageHead } from "@/app/(app)/page-frame";
import { formatDate } from "@/lib/shared/date-format";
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
  toggleFavorite,
  useFavorites,
  savePreset,
  saveVersion,
  usePresets,
  useTemplateOwner,
  useVersions,
  type TemplateTab,
} from "./estimate-template";
import { buttonClass, headPrimaryButtonClass, headSecondaryButtonClass, primaryButtonClass } from "./fields";
import { DateInput } from "./date-input";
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
  const favorites = useFavorites();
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
    else if (next === "compare") setMessage("저장한 비교견적 양식이 없습니다. 한자 · 한글 · 자유 중 하나를 고르고 [저장] → '새 양식으로 저장'을 누르세요.");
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
  /** 고른 양식을 지운다(묻고 나서) */
  function deleteCurrent() {
    if (!preset || !window.confirm(`'${preset.name}' 양식을 삭제할까요? 이 양식을 쓰던 견적서는 기본 양식으로 바뀝니다.`)) return;
    deletePreset(owner, preset.id);
    setPresetId("");
    setDraftState(null);
    setMessage(`'${preset.name}' 양식을 삭제했습니다.`);
  }
  /** [저장]을 눌러 저장 방법을 고르는 창 */
  const [choosing, setChoosing] = useState(false);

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
      className={`h-10 flex-1 cursor-pointer rounded-lg text-body font-bold ${tab === key ? "bg-white text-brand-navy shadow-sm" : "text-muted hover:text-brand-navy"}`}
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
          {/* 기본값 · 양식을 한꺼번에 처음 값으로 바꾼다. 저장을 눌러야 적용된다. ('되돌리기'는 2026-12-08 담당자 요청으로 뺐다) */}
          <button
            type="button"
            className={headSecondaryButtonClass}
            onClick={() => {
              if (!window.confirm("기본값과 양식을 모두 처음 값으로 바꿀까요? 직인도 지워집니다. 저장을 누르기 전에는 적용되지 않습니다.")) return;
              setDraftState(DEFAULT_TEMPLATE);
              setMessage("모두 처음 값으로 바꿨습니다. 확인한 뒤 '저장'을 누르세요.");
            }}
          >
            초기화
          </button>
          {/* [저장]을 누르면 어떻게 저장할지 고르는 창(2026-12-08 담당자 요청: 적용 범위 고르기 · 새 양식으로 저장 · 이름 변경 등을 한곳에서) */}
          <button type="button" className={headPrimaryButtonClass} onClick={() => setChoosing(true)}>
            저장
          </button>
        </div>
      </div>
      {/* 결과 알림: 화면 아래 가운데에 작게 떴다가 몇 초 뒤 저절로 사라진다. [확인]을 누르면 바로 닫힌다(2026-12-08 담당자 요청) */}
      <Toast message={message} onClose={() => setMessage("")} />

      {/* 왼쪽 칸 너비: 보통 460px. 옆 메뉴를 접어 넓어지면(1200px 이상) 왼쪽:오른쪽 = 3:5 로 왼쪽도 넓힌다(2026-12-04 담당자 요청). */}
      <div className="grid grid-cols-1 gap-4 @min-[900px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)] @min-[1200px]:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]">
        {/* 왼쪽: 고치는 칸. 두 상자는 넉넉한 높이(최소 900px)로 두어 상자 안에서 길게 내리지 않는다(대신 화면이 조금 내려간다). */}
        <section className="flex min-h-0 flex-col rounded-card shadow-card border border-line bg-white @min-[900px]:h-[max(calc(100vh/var(--studio-zoom)-170px),900px)]">
          {/* 양식 보관함: 고칠 양식을 고르고, 이름을 붙여 저장 · 이름 바꾸기 · 지우기 */}
          <div className="border-b border-line-soft px-5 py-2">
            {/* 양식이 많아도 목록이 길게 늘어지지 않게 높이를 고정한 목록(template-select.tsx) */}
            {/* 자사 견적 · 비교견적을 먼저 고르면 아래 목록에 그 묶음의 양식만 나온다(2026-12-08 담당자 요청) */}
            {/* 두 줄로 줄임(2026-12-08 담당자 요청: 자리를 넓게 차지함).
                1줄: [자사 | 비교] 작은 토글 + 편집할 양식 목록. 2줄: (비교견적이면) [한자 | 한글 | 자유] 토글 + [양식 관리 ▾] + 저장 양식 수.
                고른 칸은 남색(2026-12-08 담당자 요청으로 보라 → 남색) */}
            {/* 한 줄: [자사 | 비교] + (비교견적이면) [한자 | 한글 | 자유] + [양식 관리 ▾] + 저장 양식 수.
                편집할 양식 목록은 오른쪽 미리보기 제목 줄로 옮겼다(2026-12-08 담당자 요청) */}
            <div className="flex flex-wrap items-center gap-2">
              <Segment
                label="견적서 종류"
                value={group}
                options={(["own", "compare"] as const).map((key) => [key, key === "own" ? "자사" : "비교"])}
                titles={GROUP_LABEL}
                onChange={(key) => pickGroup(key as TemplateGroup)}
              />
              {group === "compare" && (
                <Segment
                  tone="soft-sky"
                  label="비교견적 디자인"
                  value={shown.layout.design}
                  options={(Object.keys(ESTIMATE_DESIGNS) as DesignKey[]).filter((key) => key !== "standard").map((key) => [key, DESIGN_SHORT[key].replace(" 견적서", "")])}
                  titles={ESTIMATE_DESIGNS}
                  onChange={(key) => setDesign(key as DesignKey)}
                />
              )}

            </div>
          </div>
          {/* 탭은 고정하고 아래만 내린다. 내린 글이 탭에 바로 붙어 잘려 보이지 않게 구분선을 두고, 경계에서 글이 서서히 사라지게 한다. */}
          <div className="border-b border-line-soft px-5 py-2.5">
            <div role="tablist" className="flex gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {tabButton("values", "기본값")}
              {tabButton("layout", "양식")}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            {/* 오른쪽은 스크롤 막대 자리만큼 더 비운다(줄 끝 버튼이 막대에 가리지 않게) */}
            <div className="h-full overflow-y-auto pt-5 pr-6 pb-6 pl-5 [scrollbar-gutter:stable]">
              <TemplateFields tab={tab} draft={shown} setDraft={setDraft} onMessage={setMessage} activeStamp={activeStamp} onActiveStamp={setActiveStamp} />
            </div>
            {/* 위·아래 경계에서 글이 서서히 사라지게 덮는 흰 띠(스크롤 막대는 가리지 않는다) */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 mr-3 h-5 bg-gradient-to-b from-white to-transparent" />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 mr-3 h-5 rounded-b-xl bg-gradient-to-t from-white to-transparent" />
          </div>
        </section>

        {/* 오른쪽: 고친 값을 바로 보여 주는 샘플 견적서 */}
        <section className="flex min-h-0 flex-col rounded-card shadow-card border border-line bg-white px-5 py-[18px] @min-[900px]:h-[max(calc(100vh/var(--studio-zoom)-170px),900px)]">
          {/* 제목 옆에서 편집할 양식을 고른다(2026-12-08 담당자 요청: 저장한 양식 고르기를 미리보기 제목 자리로) */}
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="font-bold whitespace-nowrap">미리보기</h2>
            {/* 저장한 양식 고르기(작게, 2026-12-08 담당자 요청) */}
            <TemplateSelect
              className="w-[420px] max-w-full"
              size="xs"
              label="편집할 양식"
              value={preset ? presetId : ""}
              options={presetOptions(presets, favorites)}
              group={group}
              defaultGroup={defaultGroup}
              onChange={switchTo}
              onToggleFavorite={(id) => toggleFavorite(owner, id)}
            />
            {/* 고른 양식의 이름 변경 · 삭제는 목록 바로 옆에서(2026-12-08 담당자 요청) */}
            {preset && (
              <span className="flex gap-1">
                <IconButton label="이 양식 이름 변경" onClick={() => setNaming("rename")}>
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                </IconButton>
                <IconButton label="이 양식 삭제" danger onClick={deleteCurrent}>
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                </IconButton>
              </span>
            )}
          </div>
          {/* 견적서 한 장을 상자에 통째로 맞춰 내리지 않고 본다. */}
          <FitPage className="flex-1 rounded-card border border-line bg-[#f6f8fb] p-3">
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
                setMessage(`지웠습니다: ${gone?.name || "이미지"}. 저장해야 적용됩니다.`);
              }}
            />
          </FitPage>
        </section>
      </div>


      <SaveChoice
        open={choosing}
        presetName={preset?.name ?? ""}
        changed={Boolean(draft)}
        full={presets.length >= MAX_PRESETS}
        count={presets.length}
        onClose={() => setChoosing(false)}
        onOverwrite={() => {
          setChoosing(false);
          if (!preset) return;
          const problem = storePreset(preset.name, false);
          if (problem) setMessage(problem);
        }}
        onDefault={() => {
          setChoosing(false);
          setApplying(true);
        }}
        onNew={() => {
          setChoosing(false);
          setNaming("new");
        }}
      />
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

  const field = "h-10 min-w-0 rounded-lg border border-line bg-white px-2.5 text-body text-ink";
  const option = (value: Kind, name: string) => (
    <label
      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-body font-bold ${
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
      description="바꾼 기본값 · 양식을 저장할 범위를 고릅니다. 이 컴퓨터의 브라우저에만 저장됩니다."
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
          {kind === "from" && <p className="text-body text-muted">이미 접수된 견적서는 그대로입니다.</p>}
          {kind === "all" && <p className="text-body font-semibold text-red-700">이미 보낸 견적서를 다시 내려받으면 새 값으로 나옵니다.</p>}
          {kind === "ids" &&
            (loadError ? (
              <p className="text-body text-red-700">{loadError}</p>
            ) : (
              <div className="grid gap-2">
                <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] min-[520px]:items-center">
                  <span className="text-sub font-semibold text-muted">접수일</span>
                  <DateInput label="접수일 시작" className={`${field} pr-1.5`} value={from} onChange={setFrom} />
                  <span className="text-center text-muted max-[519px]:hidden">~</span>
                  <DateInput label="접수일 끝" className={`${field} pr-1.5`} value={to} onChange={setTo} />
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
                  <SearchField size="lg" ariaLabel="검색어" placeholder="견적번호·거래처명·품목 찾기" value={query} onChange={(v) => setQuery(v)} />
                </div>
                <div className="rounded-lg border border-line">
                  <label className="flex cursor-pointer items-center gap-2 border-b border-line bg-[#f6f8fb] px-3 py-2 text-body font-bold">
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
                    {matched.length === 0 && <li className="px-3 py-4 text-center text-body text-faint">조건에 맞는 접수가 없습니다.</li>}
                    {matched.map((r) => (
                      <li key={r.id} className="border-b border-line-soft last:border-b-0">
                        <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-body hover:bg-brand-sky-pale">
                          <input
                            type="checkbox"
                            className="size-4 flex-none accent-brand-navy"
                            checked={!excluded.includes(r.id)}
                            onChange={(e) => setExcluded(e.target.checked ? excluded.filter((id) => id !== r.id) : [...excluded, r.id])}
                          />
                          <span className="w-[88px] flex-none text-faint tabular-nums">{formatDate(r.date)}</span>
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
        <span className="mb-1 block text-sub font-semibold text-muted">양식 이름</span>
        <input
          ref={input}
          autoFocus
          maxLength={40}
          className="h-11 w-full rounded-lg border border-line bg-white px-3 text-body text-ink focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky"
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
        <p role="alert" className={`mt-2 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{problem}</span>
        </p>
      )}
    </Modal>
  );
}


/** 작은 토글(고른 것은 남색). 종류 · 디자인 고르기에 쓴다 */
function Segment({
  tone = "navy",
  label,
  value,
  options,
  titles,
  onChange,
}: {
  /** 고른 칸 색: 종류는 남색, 디자인은 로고 하늘색(#1c96cc)의 채도를 살짝 낮춘 #348ab2(2026-12-08 담당자 요청) */
  tone?: "navy" | "soft-sky";
  label: string;
  value: string;
  options: [string, string][];
  titles?: Record<string, string>;
  onChange: (key: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-none rounded-lg border border-line bg-[#f1f3f7] p-0.5">
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          title={titles?.[key]}
          className={`h-7 cursor-pointer rounded-md px-2.5 text-body font-bold whitespace-nowrap ${value === key ? `${tone === "soft-sky" ? "bg-[#348ab2]" : "bg-brand-navy"} text-white shadow-sm` : "text-muted hover:bg-white hover:text-brand-navy"}`}
          onClick={() => onChange(key)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/**
 * [저장]을 누르면 뜨는 창: 어떻게 저장할지 고른다(2026-12-08 담당자 요청).
 * - 기본 양식(새 접수에 자동 적용)으로 저장 → 적용 범위(앞으로 받는 접수 / 모든 견적서 / 고른 견적서)를 고르는 창
 * - 이름 붙인 양식을 고치는 중이면 그 양식에 덮어쓰기
 * - 새 양식으로 저장(이름 입력). 이름 변경 · 삭제는 미리보기 옆 양식 목록 바로 옆 버튼(2026-12-08 담당자 요청)
 */
function SaveChoice({
  open,
  presetName,
  changed,
  full,
  count,
  onClose,
  onOverwrite,
  onDefault,
  onNew,
}: {
  open: boolean;
  /** 고치는 중인 이름 붙인 양식. 기본 양식이면 "" */
  presetName: string;
  /** 고친 것이 있는지 */
  changed: boolean;
  full: boolean;
  count: number;
  onClose: () => void;
  onOverwrite: () => void;
  onDefault: () => void;
  onNew: () => void;
}) {
  const option = (title: string, detail: string, onClick: () => void, opts: { disabled?: boolean; primary?: boolean } = {}) => (
    // 설명 글은 화면에 쓰지 않고 마우스를 올렸을 때만 보인다(2026-12-08 담당자 요청: 작은 글씨 없애기)
    <button
      type="button"
      disabled={opts.disabled}
      title={detail}
      className={`flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-4 py-3 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
        opts.primary ? "border-brand-navy bg-[#f3f5fb] hover:bg-[#e9edf8]" : "border-line bg-white hover:bg-brand-sky-pale"
      }`}
      onClick={onClick}
    >
      <span className="text-body font-bold text-ink">{title}</span>
    </button>
  );
  return (
    <Modal open={open} onClose={onClose} title="저장" description={presetName ? `지금 고치는 양식: '${presetName}'` : "지금 고치는 양식: 기본 양식(새 접수에 자동 적용)"}>
      <div className="grid gap-2">
        {presetName &&
          option(`'${presetName}'에 변경 사항 저장`, changed ? "이 양식을 고른 견적서에 바로 적용됩니다." : "고친 내용이 없습니다.", onOverwrite, { disabled: !changed, primary: true })}
        {option(
          presetName ? "기본 양식으로 지정해 저장" : "기본 양식에 저장",
          "새 접수에 자동으로 쓰는 양식입니다. 다음 창에서 적용할 범위(앞으로 받는 접수 · 모든 견적서 · 고른 견적서)를 고릅니다.",
          onDefault,
          { disabled: !presetName && !changed, primary: !presetName },
        )}
        {option("새 양식으로 저장", full ? "양식은 20개까지 저장합니다. 쓰지 않는 양식을 지워 주세요." : `지금 화면의 설정을 이름을 붙여 새로 저장합니다(저장한 양식 ${count}/20).`, onNew, { disabled: full })}
      </div>
    </Modal>
  );
}

/** 작은 알림. 글 길이에 따라 3~7초 뒤 사라진다 */
function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  // 화면이 다시 그려져도 시간이 처음부터 다시 세어지지 않게 닫는 함수는 ref 로 둔다
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!message || message.endsWith("…")) return;
    const timer = window.setTimeout(() => close.current(), Math.min(7000, 2500 + message.length * 45));
    return () => window.clearTimeout(timer);
  }, [message]);
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 z-50 flex max-w-[min(560px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-lg bg-brand-navy px-4 py-2.5 text-body font-semibold text-white shadow-lg"
    >
      <span className="min-w-0">{message}</span>
      <button type="button" className="flex-none cursor-pointer rounded-md bg-white/15 px-2.5 py-1 text-body font-bold hover:bg-white/25" onClick={onClose}>
        확인
      </button>
    </div>
  );
}

/** 작은 그림 버튼(이름 변경 · 삭제) */
function IconButton({ label, danger = false, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex size-8 cursor-pointer items-center justify-center rounded-md border border-line bg-white text-muted ${danger ? "hover:border-[#e8b4b4] hover:bg-[#fdf2f2] hover:text-red-700" : "hover:bg-brand-sky-pale hover:text-brand-navy"}`}
      onClick={onClick}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
