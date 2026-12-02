"use client";

// 왼쪽 메뉴 '견적서' 화면. 견적서 기본값과 양식을 고치고, 저장할 때 어느 견적서에 적용할지 고른다.
// - 앞으로 받는 접수에만(기본) / 모든 견적서 / 기간·진행 상태·검색어로 고른 견적서
// 값은 이 컴퓨터의 브라우저에만 저장한다(estimate-template.tsx).

import { useEffect, useRef, useState } from "react";
import { PageHead } from "@/app/(app)/page-frame";
import { pickTemplate, readTemplate, type EstimateTemplate, type TemplateScope } from "../_lib/estimate";
import { EstimateDocument } from "./estimate-output";
import { SAMPLE_ESTIMATE, TemplateFields, saveVersion, scopeLabel, useVersions, type TemplateTab } from "./estimate-template";
import { buttonClass, primaryButtonClass } from "./fields";

/** 적용할 견적서를 고를 때 쓰는 접수 요약 */
export type ReceiptBrief = {
  id: number;
  quoteNo: string;
  date: string;
  name: string;
  products: string;
  stage: string;
};

const DOC_WIDTH = 780;
const STAGE_NAMES = ["견적 대기", "발주 대기", "발주 확정"];

export function TemplateStudio({ receipts, loadError }: { receipts: ReceiptBrief[]; loadError: string }) {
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
    const result = saveVersion(shown, scope);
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
          ? "저장 기록이 너무 많습니다. '모든 견적서'로 한 번 저장하면 예전 기록이 정리됩니다."
          : "저장하지 못했습니다. 직인 이미지를 더 작은 파일로 바꿔 보세요.",
      );
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(shown, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "견적서_기본값.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("파일로 내보냈습니다. 직인이 들어 있으니 다른 사람이 볼 수 있는 곳에 두지 마세요.");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const loaded = readTemplate(await file.text());
      setDraftState(loaded);
      setMessage("파일을 불러왔습니다. 확인한 뒤 '저장'을 누르세요.");
    } catch {
      setMessage("파일을 읽지 못했습니다.");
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

  const when = (value: string) =>
    new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="@container">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 [&>div:first-child]:mb-0">
        <PageHead title="견적서" />
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={exportFile}>
            파일로 내보내기
          </button>
          <label className={buttonClass}>
            파일에서 불러오기
            <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => importFile(e.target.files?.[0])} />
          </label>
          <button type="button" className={buttonClass} disabled={!draft} onClick={() => setDraftState(null)}>
            되돌리기
          </button>
          <button type="button" className={primaryButtonClass} disabled={!draft} onClick={() => setApplying(true)}>
            저장
          </button>
        </div>
      </div>
      {message && (
        <p aria-live="polite" className="mb-3 text-[13px] font-semibold text-brand-navy">
          {message}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 @min-[900px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        {/* 왼쪽: 고치는 칸 */}
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-white @min-[900px]:h-[calc(100vh-170px)] @min-[900px]:min-h-[560px]">
          <div className="px-5 pt-[18px]">
            <div role="tablist" className="flex gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {tabButton("values", "기본값")}
              {tabButton("layout", "양식")}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <TemplateFields tab={tab} draft={shown} setDraft={setDraft} onMessage={setMessage} />
          </div>
        </section>

        {/* 오른쪽: 고친 값을 바로 보여 주는 샘플 견적서 */}
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-white px-5 py-[18px] @min-[900px]:h-[calc(100vh-170px)] @min-[900px]:min-h-[560px]">
          <h2 className="mb-3 font-extrabold">미리보기 (샘플 견적서)</h2>
          <FitDocument>
            <EstimateDocument estimate={SAMPLE_ESTIMATE} template={shown} />
          </FitDocument>
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-line bg-white px-5 py-[18px]">
        <h2 className="mb-2 font-extrabold">저장 기록</h2>
        {versions.length === 0 ? (
          <p className="text-[13px] text-faint">아직 저장한 기록이 없습니다.</p>
        ) : (
          <ul className="max-h-[240px] overflow-y-auto">
            {[...versions].reverse().map((version) => (
              <li key={version.savedAt} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-soft py-2 first:border-t-0">
                <span className="text-[13px] font-bold tabular-nums">{version.savedAt.startsWith("1970") ? "처음" : when(version.savedAt)}</span>
                <span className="rounded-full bg-[#eef1f7] px-2 py-0.5 text-[12px] font-semibold text-muted">{scopeLabel(version)}</span>
                <button
                  type="button"
                  className={`${buttonClass} ml-auto`}
                  onClick={() => {
                    setDraftState(version.template);
                    setMessage("그때 값을 불러왔습니다. 확인한 뒤 '저장'을 누르세요.");
                  }}
                >
                  이 값 불러오기
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ApplyDialog open={applying} receipts={receipts} loadError={loadError} onClose={() => setApplying(false)} onApply={apply} />
    </div>
  );
}

/** 견적서를 상자 너비에 맞게 줄여 보여 준다(상자 안에서 내려 본다). */
function FitDocument({ children }: { children: React.ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(900);
  useEffect(() => {
    const box = frame.current;
    const doc = page.current;
    if (!box || !doc) return;
    const fit = () => {
      setHeight(doc.offsetHeight);
      // 상자 안쪽 여백(p-3)을 뺀 너비에 맞춘다.
      setScale(Math.min(1, (box.clientWidth - 26) / DOC_WIDTH));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(doc);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={frame} className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line bg-[#f6f8fb] p-3">
      <div className="mx-auto overflow-hidden bg-white shadow-sm" style={{ width: DOC_WIDTH * scale, height: height * scale }}>
        <div ref={page} className="origin-top-left p-4" style={{ width: DOC_WIDTH, transform: `scale(${scale})` }}>
          {children}
        </div>
      </div>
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
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>("from");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  /** 조건에 맞지만 뺀 접수 */
  const [excluded, setExcluded] = useState<number[]>([]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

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
    <dialog
      ref={dialog}
      aria-labelledby="template-apply-title"
      className="m-auto max-h-[calc(100vh-32px)] w-[min(640px,calc(100vw-32px))] overflow-hidden rounded-xl border border-line bg-white p-0 text-ink backdrop:bg-black/30"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="flex max-h-[calc(100vh-32px)] flex-col">
        <div className="px-5 pt-5">
          <h2 id="template-apply-title" className="text-[18px] font-extrabold">
            어느 견적서에 적용할까요?
          </h2>
          <div className="mt-3 grid gap-2">
            {option("from", "앞으로 받는 접수의 견적서에만")}
            {option("all", `모든 견적서에 (이미 접수된 ${count(receipts.length)}건 포함)`)}
            {option("ids", "기간·조건으로 고른 견적서에만")}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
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

        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" className={buttonClass} onClick={onClose}>
            취소
          </button>
          <button type="button" className={primaryButtonClass} disabled={kind === "ids" && chosen.length === 0} onClick={submit}>
            {kind === "ids" ? `${count(chosen.length)}건에 적용` : kind === "all" ? "모든 견적서에 적용" : "적용"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
