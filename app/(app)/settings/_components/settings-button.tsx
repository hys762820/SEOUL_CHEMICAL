"use client";

// 화면 왼쪽 아래 톱니바퀴 버튼과 '환경설정' 팝업.
// 뉴스·규제·입찰의 품목과 키워드를 주제별로 켜고 끄고, 뉴스 키워드와 입찰 품목은 더하고 지운다(각 탭의 품목 관리와 같은 방법).
// 지금은 환경설정 표(settings_toggles)에만 저장하고 각 탭의 수집·화면에는 아직 반영하지 않는다(PM 승인 뒤 연동).
// 각 탭의 지금 값과 다르면 '탭과 다름', 환경설정에서 더한 것은 '더함'으로 보인다.

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { smallButtonClass, smallPrimaryButtonClass } from "../../quote/_components/fields";
import { GearIcon, Modal } from "../../quote/_components/modal";
import { addBidItemAction, addKeywordAction, loadSettingsAction, removeAddedAction, searchBidAction, setToggleAction } from "../_lib/actions";
import {
  KEYWORD_HELP,
  KEYWORD_LABEL,
  TOPICS,
  TOPIC_KINDS,
  type BidCandidate,
  type ItemRow,
  type KeywordKind,
  type Topic,
  type TopicData,
} from "../_lib/types";

const smallInputClass =
  "h-8 min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand-sky";

type Result = { ok: true } | { ok: false; message: string };

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<TopicData[] | null>(null);
  const [topic, setTopic] = useState<Topic>(TOPICS[0].key);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, startLoading] = useTransition();

  function reload() {
    startLoading(async () => {
      const result = await loadSettingsAction();
      if (result.ok) setTopics(result.topics);
      else setMessage(result.message);
    });
  }

  function show() {
    setOpen(true);
    setMessage("");
    reload();
  }

  function chooseTopic(key: Topic) {
    setTopic(key);
    setExpanded(null);
    setAdding(false);
    setQuery("");
    setMessage("");
  }

  /** 화면 값을 먼저 바꾸고 저장한다. 실패하면 되돌린다. */
  function toggle(topicKey: Topic, itemKey: string, kind: KeywordKind | "", keyword: string, enabled: boolean) {
    const apply = (value: boolean) =>
      setTopics((prev) =>
        prev?.map((t) =>
          t.topic !== topicKey
            ? t
            : {
                ...t,
                items: t.items.map((item) =>
                  item.key !== itemKey
                    ? item
                    : kind === ""
                      ? { ...item, enabled: value }
                      : { ...item, keywords: item.keywords.map((k) => (k.kind === kind && k.keyword === keyword ? { ...k, enabled: value } : k)) },
                ),
              },
        ) ?? null,
      );
    apply(enabled);
    setMessage("");
    void setToggleAction({ topic: topicKey, itemKey, kind, keyword }, enabled).then((result) => {
      if (!result.ok) {
        apply(!enabled);
        setMessage(result.message);
      }
    });
  }

  /** 더하기·지우기: 저장한 뒤 목록을 다시 읽는다. 실패하면 문구를 돌려준다. */
  async function change(run: () => Promise<Result>): Promise<string> {
    setMessage("");
    const result = await run();
    if (!result.ok) return result.message;
    reload();
    return "";
  }

  const meta = TOPICS.find((t) => t.key === topic) ?? TOPICS[0];
  const current = topics?.find((t) => t.topic === topic);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!current || !q) return current?.items ?? [];
    return current.items.filter((item) => [item.name, item.sub ?? "", ...item.keywords.map((k) => k.keyword)].some((text) => text.toLowerCase().includes(q)));
  }, [current, query]);

  return (
    <>
      <button
        type="button"
        aria-label="환경설정"
        title="환경설정"
        aria-haspopup="dialog"
        onClick={show}
        // 넓은 화면: 화면 왼쪽 아래 구석(왼쪽·아래 20px)에 지름 36px 동그라미로 고정. 개발 화면의 Next 'N' 표시와 같은 자리·크기다.
        // 좁은 화면: 메뉴 줄 오른쪽 끝에 그대로 둔다.
        className="grid size-9 cursor-pointer place-items-center rounded-full border border-line bg-white text-muted shadow-[0_2px_8px_rgba(16,32,64,0.12)] outline-none hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:bg-[#e3e8f2] focus-visible:text-brand-navy min-[721px]:fixed min-[721px]:bottom-5 min-[721px]:left-5 min-[721px]:z-40"
      >
        <GearIcon />
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="환경설정"
        description="주제별로 품목과 키워드를 켜고 끕니다."
        bodyClassName="px-6 py-4 max-[480px]:px-4"
      >
        <p className="mb-3 rounded-lg border border-[#e0a73a] bg-[#fbf1dc] px-3 py-2 text-[12.5px] font-semibold text-[#8a5f0e]">
          지금은 환경설정에만 저장됩니다. 각 탭(뉴스·규제·입찰)의 수집과 화면에는 아직 반영되지 않습니다.
        </p>

        {/* 주제 탭: 규제 화면의 탭과 같은 밑줄 탭 */}
        <div role="tablist" aria-label="주제" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] max-[480px]:gap-0">
          {TOPICS.map((t) => {
            const data = topics?.find((d) => d.topic === t.key);
            const on = data?.items.filter((i) => i.enabled).length ?? 0;
            const active = topic === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="settings-panel"
                onClick={() => chooseTopic(t.key)}
                className={`-mb-px cursor-pointer border-b-[3px] px-3 py-2 text-[14px] whitespace-nowrap outline-none focus-visible:bg-[#eef1f7] max-[480px]:px-2 max-[480px]:text-[13px] ${
                  active ? "border-brand-navy font-bold text-brand-navy" : "border-transparent text-muted hover:text-brand-navy"
                }`}
              >
                {t.label}
                {data && !data.error && (
                  <span className={`ml-1.5 text-[11.5px] font-semibold tabular-nums ${active ? "text-brand-navy" : "text-faint"}`}>
                    {on}/{data.items.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div id="settings-panel" role="tabpanel" aria-label={`${meta.label} 품목과 키워드`}>
          {/* 지금 어느 탭의 품목·키워드를 고치는지 */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[#c9d6ea] bg-[#f2f6fc] px-3 py-2">
            <span className="rounded-md bg-brand-navy px-2 py-0.5 text-[12px] font-bold text-white">{meta.label}</span>
            <span className="min-w-0 text-[13px] text-ink">
              지금 고치는 곳: <b className="font-bold text-brand-navy">{meta.tab}</b>
              <span className="text-muted"> · {meta.note}</span>
            </span>
            <Link
              href={meta.href}
              onClick={() => setOpen(false)}
              className="ml-auto text-[12.5px] font-semibold whitespace-nowrap text-brand-navy underline-offset-2 hover:underline"
            >
              {meta.label} 화면 열기 →
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="relative w-[240px] max-w-full">
              <SearchIcon />
              <input
                type="search"
                aria-label="품목·키워드 찾기"
                placeholder="품목·키워드 찾기"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={`${smallInputClass} w-full pl-8`}
              />
            </label>
            {topic === "bid" && (
              <button type="button" aria-expanded={adding} onClick={() => setAdding((v) => !v)} className={`${smallButtonClass} ml-auto`}>
                {adding ? "품목 추가 닫기" : "+ 품목 추가"}
              </button>
            )}
          </div>

          {topic === "bid" && adding && <BidAddPanel have={current?.items ?? []} onAdd={(name, no) => change(() => addBidItemAction(name, no))} />}

          {message && (
            <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">
              {message}
            </p>
          )}

          {/* 품목 목록: 넓으면 두 줄로 나란히, 좁으면 한 줄. 펼친 품목은 한 줄을 다 쓴다. */}
          <div className="mt-2 h-[min(56vh,520px)] overflow-x-hidden overflow-y-auto rounded-lg border border-line">
            {!topics ? (
              <p className="py-10 text-center text-[13px] text-faint">{loading ? "불러오는 중" : ""}</p>
            ) : current?.error ? (
              <p className="py-10 text-center text-[13px] text-red-700">{current.error}</p>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-faint">{query ? "찾는 품목·키워드가 없습니다." : "품목이 없습니다."}</p>
            ) : (
              <ul className="-mr-px grid min-[640px]:grid-cols-2">
                {items.map((item) => (
                  <ItemLine
                    key={item.key}
                    topic={topic}
                    item={item}
                    open={expanded === item.key}
                    onOpen={() => setExpanded(expanded === item.key ? null : item.key)}
                    onToggle={(kind, keyword, enabled) => toggle(topic, item.key, kind, keyword, enabled)}
                    onAddKeyword={(kind, keyword) =>
                      change(() =>
                        addKeywordAction(
                          { topic, itemKey: item.key, kind, keyword },
                          item.keywords.filter((k) => k.kind === kind).map((k) => k.keyword),
                        ),
                      )
                    }
                    onRemove={(kind, keyword) => change(() => removeAddedAction({ topic, itemKey: item.key, kind, keyword }))}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}

function SearchIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ItemLine({
  topic,
  item,
  open,
  onOpen,
  onToggle,
  onAddKeyword,
  onRemove,
}: {
  topic: Topic;
  item: ItemRow;
  open: boolean;
  onOpen: () => void;
  onToggle: (kind: KeywordKind | "", keyword: string, enabled: boolean) => void;
  onAddKeyword: (kind: KeywordKind, keyword: string) => Promise<string>;
  onRemove: (kind: KeywordKind | "", keyword: string) => Promise<string>;
}) {
  const [error, setError] = useState("");
  const kinds = TOPIC_KINDS[topic];
  const changed = !item.added && (item.enabled !== item.tabEnabled || item.keywords.some((k) => k.enabled !== k.tabEnabled));
  const on = item.keywords.filter((k) => k.enabled).length;
  return (
    <li className={`min-w-0 border-r border-b border-line-soft px-3 py-1.5 ${open ? "col-span-full bg-[#fafbfd]" : ""}`}>
      <div className="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <Switch label={`${item.name} 켜기`} checked={item.enabled} onChange={(value) => onToggle("", "", value)} />
        <span className={`min-w-0 font-semibold ${item.enabled ? "text-ink" : "text-faint"}`}>{item.name}</span>
        {item.sub && <span className="min-w-0 truncate text-[12px] text-faint">{item.sub}</span>}
        {item.added && <Badge title="환경설정에서 더한 품목입니다. 연동하면 각 탭에 생깁니다.">더함</Badge>}
        {changed && <Badge title="각 탭의 지금 설정과 다릅니다. 연동하면 이 값으로 바뀝니다.">탭과 다름</Badge>}
        <span className="ml-auto flex items-center gap-1">
          {item.added && (
            <button
              type="button"
              onClick={() => void onRemove("", "").then(setError)}
              className="cursor-pointer rounded-md px-2 py-1 text-[12.5px] font-semibold text-muted hover:bg-red-50 hover:text-red-700"
            >
              지우기
            </button>
          )}
          {kinds.length > 0 && (
            <button
              type="button"
              aria-expanded={open}
              onClick={onOpen}
              className={`cursor-pointer rounded-md px-2 py-1 text-[12.5px] font-semibold outline-none hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:bg-[#e3e8f2] ${
                open ? "bg-[#eef1f7] text-brand-navy" : "text-muted"
              }`}
            >
              키워드 {on}/{item.keywords.length} {open ? "▴" : "▾"}
            </button>
          )}
        </span>
      </div>
      {error && <p className="mt-1 text-[12px] font-semibold text-red-700">{error}</p>}
      {open && (
        <div className={`mt-2 mb-1.5 grid gap-2 ${kinds.length > 1 ? "min-[640px]:grid-cols-3" : ""}`}>
          {kinds.map(({ kind, addable }) => (
            <KeywordBox
              key={kind}
              kind={kind}
              words={item.keywords.filter((k) => k.kind === kind)}
              addable={addable}
              onToggle={(keyword, enabled) => onToggle(kind, keyword, enabled)}
              onAdd={(keyword) => onAddKeyword(kind, keyword)}
              onRemove={(keyword) => onRemove(kind, keyword)}
            />
          ))}
        </div>
      )}
    </li>
  );
}

/** 키워드 묶음 하나(뉴스 품목 관리의 '해외 검색어'·'국내 검색어'·'국내 제외어' 칸과 같은 모양) */
function KeywordBox({
  kind,
  words,
  addable,
  onToggle,
  onAdd,
  onRemove,
}: {
  kind: KeywordKind;
  words: ItemRow["keywords"];
  addable: boolean;
  onToggle: (keyword: string, enabled: boolean) => void;
  onAdd: (keyword: string) => Promise<string>;
  onRemove: (keyword: string) => Promise<string>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  function add() {
    const word = text.trim();
    if (!word) return;
    startSaving(async () => {
      const message = await onAdd(word);
      setError(message);
      if (!message) setText("");
    });
  }

  return (
    <div className="min-w-0 rounded-lg border border-line bg-white px-3 py-2.5">
      <p className="text-[12.5px] font-bold text-ink">{KEYWORD_LABEL[kind]}</p>
      <p className="mt-0.5 text-[11.5px] text-faint">{KEYWORD_HELP[kind]}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {words.length === 0 && <span className="text-[12px] text-faint">없음</span>}
        {words.map((k) => (
          <span
            key={k.keyword}
            className={`inline-flex max-w-full items-center rounded-md border text-[12px] leading-[22px] ${
              k.enabled ? "border-[#d5dcea] bg-[#eef1f7] text-ink" : "border-line bg-white text-faint"
            }`}
          >
            <button
              type="button"
              aria-pressed={k.enabled}
              title={k.label ? `${k.keyword} ${k.label}` : k.enabled ? "누르면 끕니다" : "누르면 켭니다"}
              onClick={() => onToggle(k.keyword, !k.enabled)}
              className={`min-w-0 cursor-pointer truncate px-2 ${k.enabled ? "" : "line-through"}`}
            >
              {k.keyword}
            </button>
            {k.added && (
              <button
                type="button"
                aria-label={`${k.keyword} 지우기`}
                title="지우기"
                onClick={() => void onRemove(k.keyword).then(setError)}
                className="-ml-1 cursor-pointer px-1.5 text-faint hover:text-red-700"
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {addable && (
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="더할 말"
            aria-label={`${KEYWORD_LABEL[kind]} 더할 말`}
            maxLength={50}
            className={`${smallInputClass} flex-1`}
          />
          <button type="submit" disabled={saving || !text.trim()} className={smallPrimaryButtonClass}>
            더하기
          </button>
        </form>
      )}
      {error && <p className="mt-1 text-[12px] font-semibold text-red-700">{error}</p>}
    </div>
  );
}

/** 입찰 품목 추가(입찰 '품목 관리'와 같은 방법: 이름으로 찾아 고르거나, 이름과 세부품명번호를 직접 넣는다) */
function BidAddPanel({ have, onAdd }: { have: ItemRow[]; onAdd: (name: string, no: string) => Promise<string> }) {
  const haveNames = new Set(have.map((i) => i.name));
  const haveNos = new Set(have.map((i) => i.sub?.replace(/\D/g, "") ?? ""));
  const [word, setWord] = useState("");
  const [found, setFound] = useState<BidCandidate[] | null>(null);
  const [name, setName] = useState("");
  const [no, setNo] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, startBusy] = useTransition();

  function search() {
    setError("");
    setDone("");
    startBusy(async () => {
      const result = await searchBidAction(word);
      if (result.ok) setFound(result.candidates);
      else setError(result.message);
    });
  }

  function add(itemName: string, itemNo: string) {
    setError("");
    setDone("");
    startBusy(async () => {
      const message = await onAdd(itemName, itemNo);
      if (message) setError(message);
      else {
        setDone(`'${itemName}'을(를) 더했습니다.`);
        setName("");
        setNo("");
      }
    });
  }

  return (
    <div className="mt-2 rounded-lg border border-line bg-[#fafbfd] px-3 py-3">
      <p className="text-[12px] text-muted">세부품명번호(숫자 10자리)로 더합니다. 번호를 모르면 이름으로 찾아 고르세요. 지금까지 받은 공고에 나온 품목에서 찾습니다.</p>
      <form
        className="mt-2 flex flex-wrap gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="품목 이름으로 찾기 (두 글자 이상)" aria-label="품목 이름으로 찾기" className={`${smallInputClass} w-[260px] max-w-full`} />
        <button type="submit" disabled={busy || word.trim().length < 2} className={smallButtonClass}>
          찾기
        </button>
      </form>
      {found && (
        <ul className="mt-2 max-h-[160px] overflow-y-auto rounded-md border border-line bg-white">
          {found.length === 0 && <li className="px-3 py-2 text-[12.5px] text-faint">받은 공고에서 찾지 못했습니다. 아래에 직접 넣어 주세요.</li>}
          {found.map((c) => (
            <li key={c.no} className="flex items-center gap-2 border-b border-line-soft px-3 py-1.5 text-[13px] last:border-b-0">
              <span className="min-w-0 truncate font-semibold text-ink">{c.name}</span>
              <span className="text-[12px] text-faint tabular-nums">{c.no}</span>
              <span className="text-[12px] text-faint">공고 {c.noticeCount}건</span>
              {haveNames.has(c.name) || haveNos.has(c.no) ? (
                <span className="ml-auto text-[12px] font-semibold whitespace-nowrap text-faint">이미 있음</span>
              ) : (
                <button type="button" disabled={busy} onClick={() => add(c.name, c.no)} className={`${smallButtonClass} ml-auto h-7`}>
                  더하기
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[12px] font-semibold text-muted">번호를 알면 직접 넣기</p>
      <form
        className="mt-1 flex flex-wrap gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add(name.trim(), no);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="품목 이름" aria-label="품목 이름" maxLength={50} className={`${smallInputClass} w-[180px] max-w-full`} />
        <input
          value={no}
          onChange={(e) => setNo(e.target.value)}
          placeholder="세부품명번호 10자리"
          aria-label="세부품명번호"
          inputMode="numeric"
          maxLength={13}
          className={`${smallInputClass} w-[180px] max-w-full`}
        />
        <button type="submit" disabled={busy || !name.trim() || !no.trim()} className={smallPrimaryButtonClass}>
          더하기
        </button>
      </form>
      {error && <p className="mt-1.5 text-[12px] font-semibold text-red-700">{error}</p>}
      {done && <p className="mt-1.5 text-[12px] font-semibold text-[#2c6b3f]">{done}</p>}
    </div>
  );
}

function Badge({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <span title={title} className="rounded-full bg-[#e8eff8] px-2 text-[11px] leading-[18px] font-bold whitespace-nowrap text-[#2c4f80]">
      {children}
    </span>
  );
}

/** 켜기·끄기 스위치 */
function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 flex-none cursor-pointer rounded-full transition-colors ${checked ? "bg-brand-navy" : "bg-[#c9d1de]"}`}
    >
      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${checked ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}
