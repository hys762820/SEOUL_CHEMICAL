"use client";

// 왼쪽 메뉴 '견적서' 화면. 견적서 기본값과 양식을 고치고, 저장할 때 어느 견적서에 적용할지 고른다.
// - 앞으로 받는 접수에만(기본) / 모든 견적서 / 기간·진행 상태·검색어로 고른 견적서
// 값은 이 컴퓨터의 브라우저에만, 로그인한 사람별로 저장한다(estimate-template.tsx). 다른 사람의 기본값에 영향이 없다.

import { useEffect, useRef, useState } from "react";
import { PageHead } from "@/app/(app)/page-frame";
import { DEFAULT_TEMPLATE, pickTemplate, type EstimateTemplate, type TemplateScope, type TemplateVersion } from "../_lib/estimate";
import { EstimateDocument } from "./estimate-output";
import {
  SAMPLE_ESTIMATE,
  TemplateFields,
  deleteVersions,
  saveVersion,
  scopeLabel,
  useTemplateOwner,
  useVersions,
  type TemplateTab,
} from "./estimate-template";
import { buttonClass, primaryButtonClass } from "./fields";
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

const DOC_WIDTH = 780;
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
          ? "저장 기록이 너무 많습니다. '모든 견적서'로 한 번 저장하면 예전 기록이 정리됩니다."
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
    <div className="@container">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 [&>div:first-child]:mb-0">
        <PageHead title="견적서" />
        <div className="ml-auto flex flex-wrap gap-2">
          {/* 기본값·양식을 한꺼번에 처음 값으로 바꾼다. '저장'을 눌러야 적용되고, 그 전에는 '되돌리기'로 취소한다. */}
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              if (!window.confirm("기본값과 양식을 모두 처음 값으로 바꿀까요? 직인도 지워집니다. '저장'을 누르기 전에는 '되돌리기'로 취소할 수 있습니다.")) return;
              setDraftState(DEFAULT_TEMPLATE);
              setMessage("모두 처음 값으로 바꿨습니다. 확인한 뒤 '저장'을 누르세요.");
            }}
          >
            초기화
          </button>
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
            <EstimateDocument estimate={SAMPLE_ESTIMATE} template={shown} blank />
          </FitDocument>
        </section>
      </div>

      <History
        versions={versions}
        onLoad={(version) => {
          setDraftState(version.template);
          setMessage("그때 값을 불러왔습니다. 확인한 뒤 '저장'을 누르세요.");
        }}
        onDelete={(savedAts) => {
          setMessage(deleteVersions(owner, savedAts) ? `저장 기록 ${savedAts.length}개를 지웠습니다.` : "저장 기록을 지우지 못했습니다.");
        }}
      />

      <ApplyDialog open={applying} receipts={receipts} loadError={loadError} onClose={() => setApplying(false)} onApply={apply} />
    </div>
  );
}

/** 적용 범위마다 다른 색의 작은 표시 */
const SCOPE_TONE: Record<TemplateScope["kind"], string> = {
  all: "bg-[#eef4ff] text-[#1f4f9a]",
  from: "bg-[#eaf8f1] text-[#13683f]",
  ids: "bg-[#fff7e8] text-[#8a5a00]",
};

/**
 * 저장 기록. 최근 것이 위에 오고, 줄마다 저장한 날짜·시각과 적용 범위를 보여 준다.
 * '선택'을 누르면 줄 앞에 체크 칸이 생기고, 고른 기록을 지운다.
 */
function History({
  versions,
  onLoad,
  onDelete,
}: {
  versions: TemplateVersion[];
  onLoad: (version: TemplateVersion) => void;
  onDelete: (savedAts: string[]) => void;
}) {
  const list = [...versions].reverse();
  const part = (value: string, options: Intl.DateTimeFormatOptions) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", ...options });
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  // 지운 뒤 남지 않은 기록은 고른 것에서 뺀다.
  const chosen = picked.filter((at) => list.some((v) => v.savedAt === at));
  const allPicked = list.length > 0 && chosen.length === list.length;

  function stop() {
    setSelecting(false);
    setPicked([]);
  }

  function remove() {
    if (chosen.length === 0) return;
    const message =
      chosen.length === list.length
        ? "저장 기록을 모두 지울까요? 모든 견적서가 처음 값(빈 기본값)으로 보입니다."
        : `고른 저장 기록 ${chosen.length}개를 지울까요? 지운 기록이 쓰이던 견적서는 그 전에 저장한 값으로 보입니다.`;
    if (!window.confirm(message)) return;
    onDelete(chosen);
    stop();
  }

  return (
    <section className="mt-4 rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line-soft px-5 py-3">
        <h2 className="font-extrabold">저장 기록</h2>
        <span className="text-[12.5px] font-semibold text-muted">{list.length}개</span>
        <span className="text-[12px] text-faint max-[599px]:hidden">불러온 값은 &lsquo;저장&rsquo;을 눌러야 적용됩니다.</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {selecting ? (
            <>
              <button type="button" className={buttonClass} onClick={stop}>
                취소
              </button>
              <button type="button" className={buttonClass} disabled={chosen.length === 0} onClick={remove}>
                선택 삭제{chosen.length > 0 && ` (${chosen.length})`}
              </button>
            </>
          ) : (
            <button type="button" className={buttonClass} disabled={list.length === 0} onClick={() => setSelecting(true)}>
              선택
            </button>
          )}
        </span>
      </div>
      {list.length === 0 ? (
        <p className="px-5 py-6 text-center text-[13px] text-faint">아직 저장한 기록이 없습니다.</p>
      ) : (
        <>
          {selecting && (
            <label className="flex cursor-pointer items-center gap-2.5 border-b border-line-soft px-5 py-2 text-[12.5px] font-bold text-muted">
              <input
                type="checkbox"
                className="size-4 accent-brand-navy"
                checked={allPicked}
                onChange={(e) => setPicked(e.target.checked ? list.map((v) => v.savedAt) : [])}
              />
              전체 선택
            </label>
          )}
          <ol className="max-h-[300px] overflow-y-auto px-2 py-1.5">
            {list.map((version, index) => {
              const first = version.savedAt.startsWith("1970");
              const checked = chosen.includes(version.savedAt);
              const name = first ? "처음 기본값" : part(version.savedAt, { year: "numeric", month: "long", day: "numeric" });
              return (
                <li
                  key={version.savedAt}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${checked ? "bg-brand-sky-pale" : "hover:bg-[#f6f8fb]"}`}
                >
                  {selecting ? (
                    <input
                      type="checkbox"
                      aria-label={`${name} 기록 선택`}
                      className="size-4 flex-none cursor-pointer accent-brand-navy"
                      checked={checked}
                      onChange={(e) => setPicked(e.target.checked ? [...chosen, version.savedAt] : chosen.filter((at) => at !== version.savedAt))}
                    />
                  ) : (
                    <span aria-hidden className={`size-2.5 flex-none rounded-full ${index === 0 ? "bg-brand-navy" : "bg-line"}`} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <strong className="text-[13.5px] tabular-nums">{name}</strong>
                      {!first && <span className="text-[12.5px] text-muted tabular-nums">{part(version.savedAt, { hour: "numeric", minute: "2-digit" })}</span>}
                      {index === 0 && <span className="rounded-full border border-brand-navy px-1.5 text-[11px] leading-[18px] font-bold text-brand-navy">최근</span>}
                    </span>
                    {first ? (
                      <span className="mt-1 block text-[12px] text-faint">처음 쓰던 값</span>
                    ) : (
                      <span className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[11.5px] font-bold ${SCOPE_TONE[version.scope.kind]}`}>
                        {scopeLabel(version)}
                      </span>
                    )}
                  </span>
                  {!selecting && (
                    <button type="button" className={buttonClass} onClick={() => onLoad(version)}>
                      불러오기
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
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
