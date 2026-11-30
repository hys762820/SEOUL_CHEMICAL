"use client";

// 이 파일은 뉴스 화면의 본문(게시판) 역할을 한다.
// 위쪽 탭 세 개로 나눠 보여 준다.
//   - 품목 뉴스: 품목 버튼으로 고른 품목의 국내(네이버)·해외(NewsData) 뉴스를 나란히
//   - 국내 무역 이슈: 네이버 기사 4분류 (수입 규제·관세 / 공급 차질 / 화학물질 규제 / 물류·통관)
//   - KOTRA 소식: 중국·인도·베트남·미국 해외시장뉴스와 단신속보
// 버튼과 검색칸은 DB나 외부 API를 다시 부르지 않고, 이미 받은 기사 안에서만 거른다.
// 세 출처는 서로 다른 칸에 따로 보여 주고 섞지 않는다. 네이버 기사는 제목·언론사·날짜·링크만 보인다.
// 오른쪽 위 "지금 수집" 버튼은 서버에서 수집을 한 번 돌린 뒤 화면을 새로 그린다.

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { collectNewsNow, type CollectNowResult } from "../_lib/actions";
import type { ArticleListResult, DomesticResult, NewsArticle, Outcome, SourceMode } from "../_lib/collect";
import type { Importance } from "../_lib/importance";
import { ACTIVE_PRODUCTS, KOTRA_COUNTRIES } from "../_lib/keywords";
import { dedupeSimilar, formatSeoulDate, formatSeoulDateTime } from "../_lib/text";

type Props = {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  kotra: Outcome<ArticleListResult>;
  domesticDays: number;
  kotraDays: number;
};

type Tab = "products" | "issues" | "kotra";

const ALL = "전체";
const PRODUCT_NAMES = ACTIVE_PRODUCTS.map((p) => p.ko);
const DAY_MS = 24 * 60 * 60 * 1000;

/** 검색어가 제목(번역 제목 포함)에 들어 있는지 (대소문자 무시) */
function matchesSearch(a: NewsArticle, q: string): boolean {
  return !q || a.title.toLowerCase().includes(q) || (a.titleKo?.toLowerCase().includes(q) ?? false);
}

/** 하루 안에 나온 기사인지 */
function isNew(a: NewsArticle): boolean {
  const t = new Date(a.publishedAt).getTime();
  return Number.isFinite(t) && Date.now() - t < DAY_MS;
}

/** 칸 설명 줄 뒤에 붙는 "새 기사 저장" 시각 (새 기사가 없던 수집은 시각이 바뀌지 않는다) */
function savedNote(result: Outcome<{ savedAt?: string }>): string {
  return result.ok && result.data.savedAt ? ` · 새 기사 저장 ${formatSeoulDateTime(result.data.savedAt)}` : "";
}

/**
 * 같은 주소의 기사는 처음 것만 남긴다. (한 기사가 여러 품목·분류에 걸렸거나, DB에 겹쳐 저장된 경우)
 * 목록마다 꼭 거친다. 같은 기사가 두 번 들어가면 화면이 헷갈려, 버튼을 바꿔도 지난 기사가 남는 문제가 생긴다.
 */
function uniqueByUrl(items: NewsArticle[]): NewsArticle[] {
  const seen = new Set<string>();
  const byUrl = items.filter((a) => {
    if (seen.has(a.url)) return false;
    seen.add(a.url);
    return true;
  });
  // 다른 날 수집된 거의 같은 제목의 기사도 하나만 보인다.
  return dedupeSimilar(byUrl);
}

export function NewsBoard({ domestic, overseas, kotra, domesticDays, kotraDays }: Props) {
  const [tab, setTab] = useState<Tab>("products");
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();

  const issueCount = domestic.ok ? uniqueByUrl(domestic.data.issues.flatMap((g) => g.articles)).length : 0;
  const kotraCount = kotra.ok ? kotra.data.articles.length : 0;

  return (
    <section className="rounded-xl border border-line bg-white px-3 py-4 sm:px-5">
      {/* 탭, 검색칸, 지금 수집 */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="뉴스 종류" className="flex flex-wrap gap-1.5">
          <TabButton active={tab === "products"} onClick={() => setTab("products")}>
            품목 뉴스
          </TabButton>
          <TabButton active={tab === "issues"} onClick={() => setTab("issues")}>
            국내 무역 이슈 <span className="ml-1 opacity-70">{issueCount}</span>
          </TabButton>
          <TabButton active={tab === "kotra"} onClick={() => setTab("kotra")}>
            KOTRA 소식 <span className="ml-1 opacity-70">{kotraCount}</span>
          </TabButton>
        </div>
        <label className="relative ml-auto w-full max-w-[340px] min-w-[200px] flex-1">
          <span className="sr-only">기사 검색</span>
          <SearchIcon />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="제목 검색 (예: 요소, 관세, urea)"
            className="w-full rounded-lg border border-line bg-canvas py-2 pr-3 pl-9 text-[13.5px] outline-none placeholder:text-faint focus:border-brand-sky focus:bg-white"
          />
        </label>
        <CollectButton />
      </div>

      {tab === "products" && <ProductsView domestic={domestic} overseas={overseas} q={q} days={domesticDays} />}
      {tab === "issues" && <IssuesCard result={domestic} q={q} days={domesticDays} />}
      {tab === "kotra" && <KotraCard result={kotra} q={q} days={kotraDays} />}
    </section>
  );
}

// ───────── 지금 수집 버튼 ─────────

/** 누르면 서버에서 세 출처를 수집·저장·번역한 뒤 화면을 새로 그린다. 1~2분쯤 걸린다. */
function CollectButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CollectNowResult | null>(null);

  function onClick() {
    setResult(null);
    startTransition(async () => {
      try {
        const r = await collectNewsNow();
        setResult(r);
        router.refresh();
      } catch {
        setResult({ ok: false, message: "수집 중 문제가 생겼습니다. 잠시 뒤 다시 눌러 주세요." });
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-navy bg-white px-3.5 py-2 text-[13px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-white disabled:hover:text-brand-navy"
      >
        <RefreshIcon spinning={pending} />
        {pending ? "수집 중… (1~2분)" : "지금 수집"}
      </button>
      {result && (
        <p
          role="status"
          className={`w-full rounded-md px-3 py-2 text-[12.5px] ${
            result.ok ? "bg-[#eaf5ee] text-[#1f7a43]" : "bg-[#fff7e0] text-[#7a5200]"
          }`}
        >
          {result.message}
        </p>
      )}
    </>
  );
}

// ───────── 품목 뉴스 (국내 네이버 | 해외 NewsData) ─────────

/**
 * 위쪽 품목 버튼으로 고른 품목의 국내·해외 뉴스를 나란히 보여 준다.
 * 국내(네이버)와 해외는 서로 다른 칸에 두고 섞지 않는다.
 */
function ProductsView({
  domestic,
  overseas,
  q,
  days,
}: {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  q: string;
  days: number;
}) {
  const [product, setProduct] = useState(ALL);

  // 국내: 품목 순서대로, 각 품목 안에서는 네이버가 준 순서대로
  const domesticAll = useMemo(() => (domestic.ok ? domestic.data.products.flatMap((g) => g.articles) : []), [domestic]);
  const domesticSearched = domesticAll.filter((a) => matchesSearch(a, q));
  const overseasSearched = overseas.ok ? overseas.data.articles.filter((a) => matchesSearch(a, q)) : [];

  // 품목 버튼의 숫자 = 국내 + 해외 기사 수.
  // 기사가 0건인 품목은 버튼을 숨기고, 기사가 들어오면 다시 보인다. (지금 고른 품목은 0건이어도 남겨 둔다)
  const chips: [string, number][] = PRODUCT_NAMES.map((name): [string, number] => [
    name,
    uniqueByUrl(domesticSearched.filter((a) => a.category === name)).length +
      uniqueByUrl(overseasSearched.filter((a) => a.product === name)).length,
  ]).filter(([name, n]) => n > 0 || name === product);
  const hiddenCount = PRODUCT_NAMES.length - chips.length;
  const total = uniqueByUrl(domesticSearched).length + uniqueByUrl(overseasSearched).length;

  const domesticShown =
    uniqueByUrl(product === ALL ? domesticSearched : domesticSearched.filter((a) => a.category === product));
  const overseasShown =
    uniqueByUrl(product === ALL ? overseasSearched : overseasSearched.filter((a) => a.product === product));
  const suffix = product === ALL ? "" : ` · ${product}`;

  return (
    <>
      <div className="mb-3 rounded-lg border border-line-soft bg-canvas px-3 py-2.5">
        <p className="mb-2 text-[12.5px] font-bold text-ink">
          품목 <span className="font-normal text-faint">· 숫자는 국내 + 해외 기사 수{hiddenCount > 0 ? ` · 기사가 없는 품목 ${hiddenCount}개는 숨김` : ""}</span>
        </p>
        <ChipRow chips={chips} total={total} value={product} onChange={setProduct} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <NewsCard
          tag="국내"
          tagClass="bg-brand-sky-pale text-brand-sky"
          title={`국내 뉴스 (네이버)${suffix}`}
          sub={`최근 ${days}일${savedNote(domestic)}`}
          mode={domestic.ok ? domestic.data.mode : undefined}
          count={domestic.ok ? domesticShown.length : undefined}
          footer="출처: NAVER"
        >
          {!domestic.ok ? (
            <ErrorNote message={domestic.error} />
          ) : domesticShown.length === 0 ? (
            <EmptyNote />
          ) : (
            domesticShown.map((a) => <NaverItem key={a.url} a={a} showTag={product === ALL} />)
          )}
        </NewsCard>

        <NewsCard
          tag="해외"
          tagClass="bg-[#fff1e6] text-[#b4530f]"
          title={`해외 뉴스${suffix}`}
          sub={`한국어 번역 제목 · 아래 작은 글씨가 영어 원문${savedNote(overseas)}`}
          mode={overseas.ok ? overseas.data.mode : undefined}
          count={overseas.ok ? overseasShown.length : undefined}
          footer={
            <a href="https://newsdata.io" target="_blank" rel="noopener noreferrer" className="hover:text-brand-sky hover:underline">
              Powered by NewsData.io API
            </a>
          }
        >
          {!overseas.ok ? (
            <ErrorNote message={overseas.error} />
          ) : overseasShown.length === 0 ? (
            <EmptyNote />
          ) : (
            overseasShown.map((a) => (
              <ArticleItem
                key={a.url}
                href={a.url}
                title={a.titleKo ?? a.title}
                original={a.titleKo ? a.title : undefined}
                tags={
                  <>
                    <ImportanceBadge value={a.importance} />
                    {isNew(a) && <NewBadge />}
                    {product === ALL && a.product && <Tag>{a.product}</Tag>}
                  </>
                }
                meta={`${a.press} · ${formatSeoulDateTime(a.publishedAt)}`}
              />
            ))
          )}
        </NewsCard>
      </div>
    </>
  );
}

/**
 * 네이버 기사 한 건: 제목·언론사·날짜·원문 링크만 보여 준다. 번역·요약·중요도 표시는 붙이지 않는다.
 * showTag 이면 어느 품목·분류에서 찾았는지 작은 꼬리표를 단다.
 */
function NaverItem({ a, showTag }: { a: NewsArticle; showTag: boolean }) {
  return (
    <ArticleItem
      href={a.url}
      title={a.title}
      tags={showTag && a.category ? <Tag>{a.category}</Tag> : null}
      meta={`${a.press || "언론사 정보 없음"} · ${formatSeoulDateTime(a.publishedAt)}`}
    />
  );
}

// ───────── 국내 무역 이슈 (네이버) ─────────

function IssuesCard({ result, q, days }: { result: Outcome<DomesticResult>; q: string; days: number }) {
  const [category, setCategory] = useState(ALL);

  const all = useMemo(() => (result.ok ? result.data.issues.flatMap((g) => g.articles) : []), [result]);
  const searched = all.filter((a) => matchesSearch(a, q));
  const chips: [string, number][] = result.ok
    ? result.data.issues.map((g) => [g.label, searched.filter((a) => a.category === g.label).length])
    : [];
  const shown = uniqueByUrl(category === ALL ? searched : searched.filter((a) => a.category === category));

  return (
    <NewsCard
      tag="국내"
      tagClass="bg-brand-sky-pale text-brand-sky"
      title="국내 무역 이슈 (네이버)"
      sub={`최근 ${days}일 · 수입 규제·관세 / 공급 차질 / 화학물질 규제 / 물류·통관${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      count={result.ok ? shown.length : undefined}
      chips={<ChipRow chips={chips} total={uniqueByUrl(searched).length} value={category} onChange={setCategory} />}
      footer="출처: NAVER"
      wide
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote />
      ) : (
        shown.map((a) => <NaverItem key={a.url} a={a} showTag={category === ALL} />)
      )}
    </NewsCard>
  );
}

// ───────── KOTRA 소식 ─────────

function KotraCard({ result, q, days }: { result: Outcome<ArticleListResult>; q: string; days: number }) {
  const [country, setCountry] = useState(ALL);
  const [chemicalOnly, setChemicalOnly] = useState(false);

  const searched = result.ok
    ? result.data.articles.filter((a) => matchesSearch(a, q) && (!chemicalOnly || (a.industry?.includes("화학") ?? false)))
    : [];
  // 나라 버튼은 늘 중국 → 인도 → 베트남 순서로 보인다.
  const chips: [string, number][] = KOTRA_COUNTRIES.map((c) => [c, searched.filter((a) => a.country === c).length]);
  const shown = uniqueByUrl(country === ALL ? searched : searched.filter((a) => a.country === country));

  return (
    <NewsCard
      tag="KOTRA"
      tagClass="bg-[#eaf5ee] text-[#1f7a43]"
      title="KOTRA 소식"
      sub={`최근 ${days}일 · ${KOTRA_COUNTRIES.join("·")} · 해외시장뉴스와 단신속보${savedNote(result)}`}
      mode={result.ok ? result.data.mode : undefined}
      count={result.ok ? shown.length : undefined}
      chips={
        <div className="flex flex-wrap items-center gap-1.5">
          <ChipRow chips={chips} total={searched.length} value={country} onChange={setCountry} />
          <button
            type="button"
            aria-pressed={chemicalOnly}
            onClick={() => setChemicalOnly((v) => !v)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-[12.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
              chemicalOnly ? "border-[#1f7a43] bg-[#1f7a43] text-white" : "border-dashed border-[#1f7a43] bg-white text-[#1f7a43]"
            }`}
          >
            {chemicalOnly ? "✓ 화학 관련만" : "화학 관련만"}
          </button>
        </div>
      }
      footer="출처: KOTRA 해외시장뉴스 · KOTRA 단신속보뉴스"
      wide
    >
      {!result.ok ? (
        <ErrorNote message={result.error} />
      ) : shown.length === 0 ? (
        <EmptyNote message={q || chemicalOnly ? undefined : `최근 ${days}일 동안 수집된 ${KOTRA_COUNTRIES.join("·")} 소식이 없습니다.`} />
      ) : (
        shown.map((a) => (
          <ArticleItem
            key={a.url}
            href={a.url}
            title={a.title}
            tags={
              <>
                <Tag>{a.country}</Tag>
                <ImportanceBadge value={a.importance} />
                {isNew(a) && <NewBadge />}
                {a.industry && <Tag>{a.industry.replaceAll(",", " · ")}</Tag>}
              </>
            }
            meta={`${a.press} · ${formatSeoulDate(a.publishedAt)}`}
          />
        ))
      )}
    </NewsCard>
  );
}

// ───────── 공통 조각 ─────────

/** 기사 칸 하나: 머리(출처 표시, 제목, 건수) · 버튼 줄 · 기사 목록(넓은 화면에서는 칸 안에서 스크롤) · 출처 문구 */
function NewsCard(props: {
  tag: string;
  tagClass: string;
  title: string;
  sub: string;
  mode?: SourceMode;
  count?: number;
  chips?: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-4 pt-3.5 pb-3">
        <span className={`rounded-md px-1.5 py-0.5 text-[11.5px] font-bold ${props.tagClass}`}>{props.tag}</span>
        <h2 className="text-[16px] font-bold tracking-[-0.02em] text-ink">{props.title}</h2>
        {props.mode === "sample" && (
          <span className="rounded-md border border-[#e0a100] bg-[#fff7e0] px-1.5 py-0.5 text-[11px] font-semibold text-[#7a5200]">
            샘플 데이터 (저장된 기사 없음)
          </span>
        )}
        {props.count !== undefined && <span className="ml-auto text-[12.5px] font-semibold text-muted">{props.count}건</span>}
        <p className="w-full text-[12px] text-faint">{props.sub}</p>
      </div>
      {props.chips && <div className="px-4 pt-3">{props.chips}</div>}
      <ul
        className={`grid flex-1 content-start gap-2 px-3 py-3 sm:px-4 lg:max-h-[640px] lg:overflow-y-auto ${props.wide ? "md:grid-cols-2" : ""}`}
      >
        {props.children}
      </ul>
      <p className="border-t border-line-soft px-4 py-2 text-right text-[12px] text-faint">{props.footer}</p>
    </div>
  );
}

/** 기사 한 건. 제목을 누르면 원문이 새 창으로 열린다. original 이 있으면 제목 아래에 원문 제목을 작게 보인다. */
function ArticleItem({
  href,
  title,
  original,
  tags,
  meta,
}: {
  href: string;
  title: string;
  original?: string;
  tags: React.ReactNode;
  meta: string;
}) {
  return (
    <li className="rounded-lg border border-line-soft bg-white px-3 py-2.5 hover:border-line hover:bg-canvas">
      {tags && <div className="mb-1 flex flex-wrap items-center gap-1">{tags}</div>}
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-[14px] leading-[1.45] font-semibold text-ink hover:text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {title}
        </a>
      ) : (
        <span className="block text-[14px] leading-[1.45] font-semibold text-ink">{title}</span>
      )}
      {original && <p className="mt-0.5 text-[12.5px] leading-[1.4] text-muted">{original}</p>}
      <div className="mt-1 text-[12px] text-faint">{meta}</div>
    </li>
  );
}

/** "전체"와 항목별 건수 버튼 줄. 0건인 항목은 흐리게 보인다. */
function ChipRow({
  chips,
  total,
  value,
  onChange,
}: {
  chips: [string, number][];
  total: number;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[[ALL, total] as [string, number], ...chips].map(([label, n]) => {
        const active = value === label;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(label)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-[12.5px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
              active
                ? "border-brand-navy bg-brand-navy text-white"
                : n === 0
                  ? "border-line bg-white text-faint"
                  : "border-line bg-white text-muted hover:border-brand-navy hover:text-brand-navy"
            }`}
          >
            {label} <span className={active ? "text-white/70" : "text-faint"}>{n}</span>
          </button>
        );
      })}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`cursor-pointer rounded-lg border px-3.5 py-1.5 text-[13.5px] font-bold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
        active ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-brand-navy"
      }`}
    >
      {children}
    </button>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-canvas px-1.5 py-px text-[11px] font-semibold text-muted">{children}</span>;
}

function NewBadge() {
  return <span className="rounded bg-[#fdeeee] px-1.5 py-px text-[11px] font-bold text-[#c62828]">NEW</span>;
}

/** 긴급·주의만 표시한다. 일반은 표시하지 않아 눈에 덜 띄게 한다. */
function ImportanceBadge({ value }: { value: Importance }) {
  if (value === "일반") return null;
  const style = value === "긴급" ? "bg-[#c62828] text-white" : "bg-[#fff1cc] text-[#7a5200]";
  return <span className={`rounded px-1.5 py-px text-[11px] font-bold ${style}`}>{value}</span>;
}

function EmptyNote({ message = "조건에 맞는 기사가 없습니다." }: { message?: string }) {
  return <li className="py-10 text-center text-[13.5px] text-muted md:col-span-2">{message}</li>;
}

function ErrorNote({ message }: { message: string }) {
  return (
    <li className="rounded-md border border-[#f0b4b4] bg-[#fdeeee] px-3 py-2 text-[13px] text-[#8a1f1f]">
      불러오지 못했습니다: {message}
    </li>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={spinning ? "animate-spin" : ""}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
