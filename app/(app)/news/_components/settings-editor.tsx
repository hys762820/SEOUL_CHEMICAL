"use client";

// 이 파일은 "품목·키워드" 화면에서 설정을 고치는 조각들 역할을 한다.
//   - 품목 표: 품목 켜고 끄기, "편집"을 누르면 해외 검색어·국내 검색어·국내 제외어를 더하거나 뺄 수 있다
//   - 공통 제외어: 국내 / 해외 모든 기사에 적용할 제외어를 더하거나 뺀다
//   - 숨긴 기사: 뉴스 화면에서 숨긴 기사 목록과 되돌리기
// 코드에 들어 있는 기본값(회색 꼬리표)은 여기서 지울 수 없고, 화면에서 더한 것(파란 꼬리표)만 지울 수 있다.
// 바꾼 내용은 DB에 저장되고 다음 수집부터 적용된다.

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { DOMESTIC_COMMON_EXCLUDE, OVERSEAS_EXCLUDE_WORDS, PRODUCTS } from "../_lib/keywords";
import type { ExtraExcludeWord, ProductOverride } from "../_lib/rules";
import {
  addExcludeWordAction,
  addProductAction,
  addProductTermAction,
  deleteProductAction,
  removeExcludeWordAction,
  removeProductTermAction,
  restoreAiExcludedAction,
  toggleProductAction,
  unhideArticleAction,
  type ActionResult,
} from "../_lib/settings-actions";
import type { HiddenArticle } from "../_lib/settings-store";
import type { AiExcludedArticle } from "../_lib/store";
import { shortSeoulDate, shortSeoulDateTime } from "../_lib/text";

type TermKind = "extraEnTerms" | "extraKoQueries" | "extraKoExclude";

/** 서버 동작을 부르고, 결과 문구를 보여 주고, 화면을 새로 그린다. */
function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  function act(work: () => Promise<ActionResult>, after?: () => void) {
    startTransition(async () => {
      let r: ActionResult;
      try {
        r = await work();
      } catch {
        // 인터넷이 끊기거나 서버가 응답하지 않으면 아무 표시 없이 끝나지 않게 알린다
        r = { ok: false, message: "인터넷 연결이 끊겼거나 서버에 닿지 못했습니다. 잠시 뒤 다시 눌러 주세요." };
      }
      setResult(r);
      if (r.ok) after?.();
      router.refresh();
    });
  }
  return { pending, result, act };
}

/**
 * 결과 문구. sticky 면 표 아래에 두되 화면 아래쪽에 붙어 보이게 한다.
 * (28줄짜리 품목 표 아래쪽을 고치다 오류가 나도, 위로 올라가지 않고 바로 보이게)
 */
function ResultNote({ result, sticky = false }: { result: ActionResult | null; sticky?: boolean }) {
  if (!result) return null;
  return (
    <p
      role="status"
      className={`rounded-md px-3 py-2 text-[13.5px] ${sticky ? "sticky bottom-3 z-10 mt-3 shadow-md" : "mb-3"} ${
        result.ok ? "bg-[#eaf5ee] text-[#1f7a43]" : "border border-[#f0b4b4] bg-[#fdeeee] text-[#a11d1d]"
      }`}
    >
      {result.message}
    </p>
  );
}

// ───────── 품목 표 ─────────

export function ProductsEditor({ overrides }: { overrides: ProductOverride[] }) {
  const { pending, result, act } = useAction();
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const byProduct = new Map(overrides.map((o) => [o.product, o]));
  // 기본 품목 + 직원이 직접 더한 품목(설정 표에 기본 품목에 없는 이름으로 저장된 줄)
  const known = new Set(PRODUCTS.map((p) => p.ko));
  const rows = [
    ...PRODUCTS.map((p) => ({ name: p.ko, custom: false, defaultOn: p.enabled, base: { extraEnTerms: p.enTerms, extraKoQueries: p.koQueries, extraKoExclude: p.koExclude ?? [] } })),
    ...overrides
      .filter((o) => !known.has(o.product))
      .map((o) => ({ name: o.product, custom: true, defaultOn: true, base: { extraEnTerms: [], extraKoQueries: [], extraKoExclude: [] } })),
  ];
  // 품목 찾기 (2026-12-03 팀 의견): 이름·검색어에 찾는 말이 들어간 품목만
  const q = query.trim().toLowerCase();
  const shown = q
    ? rows.filter((r) => {
        const o = byProduct.get(r.name);
        const words = [r.name, ...r.base.extraEnTerms, ...r.base.extraKoQueries, ...(o?.extraEnTerms ?? []), ...(o?.extraKoQueries ?? [])];
        return words.some((w) => w.toLowerCase().includes(q));
      })
    : rows;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="품목 찾기 (예: 요소, urea)"
          aria-label="품목 찾기"
          className="w-full max-w-[280px] rounded-md border border-line bg-canvas px-3 py-1.5 text-[14px] outline-none focus:border-brand-sky focus:bg-white"
        />
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-expanded={adding}
          className="ml-auto cursor-pointer rounded-md bg-brand-navy px-3 py-1.5 text-[13.5px] font-bold text-white hover:opacity-90"
        >
          {adding ? "닫기" : "+ 품목 추가"}
        </button>
      </div>
      {adding && (
        <AddProductForm
          pending={pending}
          onAdd={(name, en, ko, done) =>
            act(() => addProductAction(name, en, ko), () => {
              done();
              setAdding(false);
            })
          }
        />
      )}
      {q && shown.length === 0 && <p className="py-3 text-[14px] text-muted">찾는 품목이 없습니다.</p>}
      {/* 2026-12-06: 품목 28종이 화면 한 장을 넘어서, 표 안에서만 위아래로 넘긴다 (제목 줄은 위에 붙어 있음) */}
      <div className="max-h-[min(480px,58vh)] overflow-auto rounded-lg border border-line-soft">
        <table className="w-full min-w-[760px] border-collapse text-[14px] [&_tbody>tr>td:first-child]:pl-3">
          <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_var(--color-line)]">
            <tr className="text-left text-[13px] text-muted [&>th:first-child]:pl-3">
              <th className="py-2 pr-3 font-semibold">품목</th>
              <th className="py-2 pr-3 font-semibold">사용 · 편집</th>
              <th className="py-2 pr-3 font-semibold">해외 검색어 (영어)</th>
              <th className="py-2 pr-3 font-semibold">국내 검색어</th>
              <th className="py-2 pr-3 font-semibold">국내 제외어</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const o = byProduct.get(r.name);
              const enabled = o?.enabled ?? r.defaultOn;
              const isOpen = open === r.name;
              return (
                <ProductRow
                  key={r.name}
                  name={r.name}
                  custom={r.custom}
                  enabled={enabled}
                  isOpen={isOpen}
                  pending={pending}
                  base={r.base}
                  extra={{
                    extraEnTerms: o?.extraEnTerms ?? [],
                    extraKoQueries: o?.extraKoQueries ?? [],
                    extraKoExclude: o?.extraKoExclude ?? [],
                  }}
                  onToggle={() => act(() => toggleProductAction(r.name, !enabled))}
                  onOpen={() => setOpen(isOpen ? null : r.name)}
                  onAdd={(kind, value, done) => act(() => addProductTermAction(r.name, kind, value), done)}
                  onRemove={(kind, value) => act(() => removeProductTermAction(r.name, kind, value))}
                  onDelete={
                    r.custom
                      ? () => {
                          if (window.confirm(`품목 "${r.name}"를 지울까요? 이 품목으로 모은 기사는 화면에서 보이지 않게 됩니다.`)) {
                            act(() => deleteProductAction(r.name));
                          }
                        }
                      : undefined
                  }
                />
              );
            })}
          </tbody>
        </table>
      </div>
      <ResultNote result={result} sticky />
    </>
  );
}

/** 품목 직접 추가: 이름, 해외 검색어(영어 이름), 국내 검색어(없으면 이름으로 찾음) */
function AddProductForm({ pending, onAdd }: { pending: boolean; onAdd: (name: string, en: string, ko: string, done: () => void) => void }) {
  const [name, setName] = useState("");
  const [en, setEn] = useState("");
  const [ko, setKo] = useState("");
  const input = "rounded-md border border-line bg-white px-2.5 py-1.5 text-[14px] outline-none focus:border-brand-sky";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(name, en, ko, () => {
          setName("");
          setEn("");
          setKo("");
        });
      }}
      className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-line-soft bg-canvas px-3 py-2.5"
    >
      <label className="grid gap-0.5 text-[13px] font-semibold text-muted">
        품목 이름
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 황산나트륨" className={input} required />
      </label>
      <label className="grid gap-0.5 text-[13px] font-semibold text-muted">
        해외 검색어 (영어)
        <input value={en} onChange={(e) => setEn(e.target.value)} placeholder="예: sodium sulfate" className={input} required />
      </label>
      <label className="grid gap-0.5 text-[13px] font-semibold text-muted">
        국내 검색어 (선택)
        <input value={ko} onChange={(e) => setKo(e.target.value)} placeholder="비우면 품목 이름으로 찾음" className={input} />
      </label>
      <button type="submit" disabled={pending} className="cursor-pointer rounded-md bg-brand-navy px-3 py-1.5 text-[13.5px] font-bold text-white disabled:opacity-60">
        더하기
      </button>
    </form>
  );
}

function ProductRow(props: {
  name: string;
  custom?: boolean;
  onDelete?: () => void;
  enabled: boolean;
  isOpen: boolean;
  pending: boolean;
  base: Record<TermKind, string[]>;
  extra: Record<TermKind, string[]>;
  onToggle: () => void;
  onOpen: () => void;
  onAdd: (kind: TermKind, value: string, done: () => void) => void;
  onRemove: (kind: TermKind, value: string) => void;
}) {
  const { name, enabled, isOpen, pending, base, extra } = props;
  const summary = (kind: TermKind) => [...base[kind], ...extra[kind]].join(", ") || "—";

  return (
    <>
      <tr className={`border-b border-line-soft align-top ${enabled ? "" : "text-faint"}`}>
        <td className="py-2 pr-3 font-semibold whitespace-nowrap text-ink">
          {name}
          {props.custom && (
            <>
              <span className="ml-1.5 rounded bg-brand-sky-pale px-1 py-px text-[11.5px] font-bold text-brand-sky">직접 추가</span>
              <button
                type="button"
                onClick={props.onDelete}
                disabled={pending}
                className="ml-1 cursor-pointer text-[12.5px] font-semibold text-muted hover:text-[#c62828]"
              >
                지우기
              </button>
            </>
          )}
        </td>
        <td className="py-2 pr-3 whitespace-nowrap">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={`${name} 사용`}
            disabled={pending}
            onClick={props.onToggle}
            className={`relative inline-flex h-5 w-9 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky disabled:cursor-wait ${
              enabled ? "bg-[#1f9d55]" : "bg-line"
            }`}
          >
            <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-4.5" : "translate-x-0.5"}`} />
          </button>
          <button
            type="button"
            onClick={props.onOpen}
            aria-expanded={isOpen}
            className="ml-2 cursor-pointer rounded border border-line px-2 py-0.5 text-[13px] font-semibold text-muted hover:border-brand-navy hover:text-brand-navy"
          >
            {isOpen ? "닫기" : "편집"}
          </button>
        </td>
        <td className="py-2 pr-3">{summary("extraEnTerms")}</td>
        <td className="py-2 pr-3">{summary("extraKoQueries")}</td>
        <td className="py-2 pr-3 text-muted">{summary("extraKoExclude")}</td>

      </tr>
      {isOpen && (
        <tr className="border-b border-line-soft bg-canvas">
          <td colSpan={5} className="px-3 py-3">
            <div className="grid gap-3 md:grid-cols-3">
              <TermEditor
                label="해외 검색어 (영어)"
                hint="예: sodium hydroxide. 모두 합쳐 100자까지"
                base={base.extraEnTerms}
                extra={extra.extraEnTerms}
                pending={pending}
                onAdd={(v, done) => props.onAdd("extraEnTerms", v, done)}
                onRemove={(v) => props.onRemove("extraEnTerms", v)}
              />
              <TermEditor
                label="국내 검색어"
                hint="국내 기사에서 찾을 말. 제목에 이 말이 있는 기사를 모은다"
                base={base.extraKoQueries}
                extra={extra.extraKoQueries}
                pending={pending}
                onAdd={(v, done) => props.onAdd("extraKoQueries", v, done)}
                onRemove={(v) => props.onRemove("extraKoQueries", v)}
              />
              <TermEditor
                label="국내 제외어"
                hint="제목에 이 말이 있으면 이 품목 뉴스에서 뺀다"
                base={base.extraKoExclude}
                extra={extra.extraKoExclude}
                pending={pending}
                onAdd={(v, done) => props.onAdd("extraKoExclude", v, done)}
                onRemove={(v) => props.onRemove("extraKoExclude", v)}
              />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** 꼬리표 목록 + 더하기 칸. 기본값(회색)은 지울 수 없고 더한 것(파랑)만 지울 수 있다. */
function TermEditor(props: {
  label: string;
  hint: string;
  base: string[];
  extra: string[];
  pending: boolean;
  onAdd: (value: string, done: () => void) => void;
  onRemove: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <div className="rounded-lg border border-line-soft bg-white px-3 py-2.5">
      <p className="text-[13.5px] font-bold text-ink">{props.label}</p>
      <p className="mb-1.5 text-[12.5px] text-faint">{props.hint}</p>
      <div className="mb-2 flex flex-wrap gap-1">
        {props.base.map((w) => (
          <span key={`b-${w}`} className="rounded bg-canvas px-1.5 py-px text-[12.5px] text-muted" title="기본값 (코드에 들어 있음)">
            {w}
          </span>
        ))}
        {props.extra.map((w) => (
          <span key={`e-${w}`} className="inline-flex items-center gap-1 rounded bg-brand-sky-pale px-1.5 py-px text-[12.5px] font-semibold text-brand-sky">
            {w}
            <button
              type="button"
              disabled={props.pending}
              onClick={() => props.onRemove(w)}
              aria-label={`${w} 빼기`}
              className="cursor-pointer text-[13px] leading-none hover:text-[#c62828]"
            >
              ×
            </button>
          </span>
        ))}
        {props.base.length + props.extra.length === 0 && <span className="text-[12.5px] text-faint">없음</span>}
      </div>
      <AddForm value={value} setValue={setValue} pending={props.pending} onAdd={(v) => props.onAdd(v, () => setValue(""))} />
    </div>
  );
}

function AddForm({
  value,
  setValue,
  pending,
  onAdd,
  placeholder = "더할 말",
}: {
  value: string;
  setValue: (v: string) => void;
  pending: boolean;
  onAdd: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onAdd(value);
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={40}
        className="min-w-0 flex-1 rounded border border-line px-2 py-1 text-[13.5px] outline-none focus:border-brand-sky"
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        className="cursor-pointer rounded bg-brand-navy px-2.5 py-1 text-[13px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        더하기
      </button>
    </form>
  );
}

// ───────── 공통 제외어 ─────────

export function ExcludeWordsEditor({ extras }: { extras: ExtraExcludeWord[] }) {
  const { pending, result, act } = useAction();
  return (
    <>
      <ResultNote result={result} />
      <div className="grid gap-3 md:grid-cols-2">
        <ExcludeBox
          title="국내 기사 공통 제외어"
          hint=""
          base={DOMESTIC_COMMON_EXCLUDE}
          extras={extras.filter((w) => w.scope === "domestic")}
          pending={pending}
          onAdd={(v, done) => act(() => addExcludeWordAction("domestic", v), done)}
          onRemove={(id) => act(() => removeExcludeWordAction(id))}
        />
        <ExcludeBox
          title="해외 기사 제목 제외어"
          hint=""
          base={OVERSEAS_EXCLUDE_WORDS}
          extras={extras.filter((w) => w.scope === "overseas")}
          pending={pending}
          onAdd={(v, done) => act(() => addExcludeWordAction("overseas", v), done)}
          onRemove={(id) => act(() => removeExcludeWordAction(id))}
        />
      </div>
    </>
  );
}

function ExcludeBox(props: {
  title: string;
  hint: string;
  base: string[];
  extras: ExtraExcludeWord[];
  pending: boolean;
  onAdd: (value: string, done: () => void) => void;
  onRemove: (id: number) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <div className="rounded-lg border border-line-soft px-3 py-2.5">
      <p className="text-[14px] font-bold text-ink">{props.title}</p>
      {props.hint && <p className="mb-1.5 text-[12.5px] text-faint">{props.hint}</p>}
      <div className="mb-2 flex flex-wrap gap-1">
        {props.base.map((w) => (
          <span key={`b-${w}`} className="rounded bg-canvas px-1.5 py-px text-[12.5px] text-muted" title="기본값 (코드에 들어 있음)">
            {w}
          </span>
        ))}
        {props.extras.map((w) => (
          <span key={w.id} className="inline-flex items-center gap-1 rounded bg-brand-sky-pale px-1.5 py-px text-[12.5px] font-semibold text-brand-sky">
            {w.word}
            <button
              type="button"
              disabled={props.pending}
              onClick={() => props.onRemove(w.id)}
              aria-label={`${w.word} 빼기`}
              className="cursor-pointer text-[13px] leading-none hover:text-[#c62828]"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <AddForm value={value} setValue={setValue} pending={props.pending} onAdd={(v) => props.onAdd(v, () => setValue(""))} placeholder="더할 제외어" />
    </div>
  );
}

// ───────── 숨긴 기사 ─────────

export function HiddenArticlesList({ hidden }: { hidden: HiddenArticle[] }) {
  const { pending, result, act } = useAction();
  // 뉴스 화면의 "숨긴 기사 보기"(…/settings#hidden)로 오면 이 칸으로 내려간다.
  // 화면이 늦게 채워져서(불러오는 중 화면 뒤) 브라우저가 스스로는 내려가지 못했다 (2026-12-06)
  useEffect(() => {
    if (window.location.hash === "#hidden") document.getElementById("hidden")?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <>
      <ResultNote result={result} />
      {hidden.length === 0 ? (
        <p className="py-4 text-center text-[14px] text-muted">숨긴 기사가 없습니다.</p>
      ) : (
        // 2026-12-06: 숨긴 기사가 늘어도 화면이 길어지지 않게 목록 안에서 넘긴다
        <ul className="grid max-h-[340px] gap-1.5 overflow-y-auto pr-1">
          {hidden.map((h) => (
            <li key={h.link} className="flex items-start gap-2 rounded-lg border border-line-soft px-3 py-2">
              <div className="min-w-0 flex-1">
                <a href={h.link} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-ink hover:text-brand-sky hover:underline">
                  {h.title}
                </a>
                <p className="text-[12.5px] text-faint">
                  {shortSeoulDateTime(h.hiddenAt)}에 숨김{h.hiddenBy ? ` · ${h.hiddenBy}` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => act(() => unhideArticleAction(h.link))}
                className="shrink-0 cursor-pointer rounded border border-line px-2 py-0.5 text-[13px] font-semibold text-muted hover:border-brand-navy hover:text-brand-navy disabled:cursor-wait"
              >
                되돌리기
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * AI 가 "관련 적음"으로 봐서 뉴스 화면에서 뺀 기사 (2026-12-07).
 * 필요한 기사가 잘못 빠졌으면 "되돌리기"로 다시 보이게 한다(다음 수집 때 AI 가 다시 빼지 않는다).
 */
export function AiExcludedList({ items }: { items: AiExcludedArticle[] }) {
  const { pending, result, act } = useAction();
  return (
    <>
      <ResultNote result={result} />
      {items.length === 0 ? (
        <p className="py-4 text-center text-[14px] text-muted">최근 30일 동안 AI가 뺀 기사가 없습니다.</p>
      ) : (
        // 숨긴 기사 목록처럼 목록 안에서 넘긴다 (화면이 길어지지 않게)
        <ul className="grid max-h-[340px] gap-1.5 overflow-y-auto pr-1">
          {items.map((a) => (
            <li key={a.link} className="flex items-start gap-2 rounded-lg border border-line-soft px-3 py-2">
              <div className="min-w-0 flex-1">
                <a href={a.link} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-ink hover:text-brand-sky hover:underline">
                  {a.title}
                </a>
                <p className="text-[12.5px] text-faint">
                  {[a.press, a.publishedAt ? shortSeoulDate(a.publishedAt) : ""].filter(Boolean).join(" · ")}
                </p>
                <p className="text-[12.5px] text-muted">AI 판단: {a.reason}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => act(() => restoreAiExcludedAction(a.link))}
                className="shrink-0 cursor-pointer rounded border border-line px-2 py-0.5 text-[13px] font-semibold text-muted hover:border-brand-navy hover:text-brand-navy disabled:cursor-wait"
              >
                되돌리기
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

