"use client";

// 왼쪽 메뉴 맨 아래 톱니바퀴 버튼과 '환경설정' 팝업.
// 입찰·뉴스·규제의 품목과 키워드를 주제별로 켜고 끈다. 지금은 환경설정 표(settings_toggles)에만 저장하고
// 각 탭의 수집·화면에는 아직 반영하지 않는다(PM 승인 뒤 연동). 각 탭의 지금 값과 다르면 '탭과 다름'으로 보인다.

import { useMemo, useState, useTransition } from "react";
import { GearIcon, Modal } from "../../quote/_components/modal";
import { loadSettingsAction, setToggleAction } from "../_lib/actions";
import { KEYWORD_LABEL, TOPICS, type ItemRow, type KeywordKind, type Topic, type TopicData } from "../_lib/types";

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<TopicData[] | null>(null);
  const [topic, setTopic] = useState<Topic>(TOPICS[0].key);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, startLoading] = useTransition();

  function show() {
    setOpen(true);
    setMessage("");
    startLoading(async () => {
      const result = await loadSettingsAction();
      if (result.ok) setTopics(result.topics);
      else setMessage(result.message);
    });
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
        bodyClassName="px-6 py-4"
      >
        <p className="mb-3 rounded-lg border border-[#e0a73a] bg-[#fbf1dc] px-3 py-2 text-[12.5px] font-semibold text-[#8a5f0e]">
          지금은 환경설정에만 저장됩니다. 각 탭(입찰·뉴스·규제)의 수집과 화면에는 아직 반영되지 않습니다.
        </p>

        {/* 주제 탭: 규제 화면의 탭과 같은 밑줄 탭 */}
        <div role="tablist" aria-label="주제" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] max-[480px]:gap-0">
          {TOPICS.map((t) => {
            const data = topics?.find((d) => d.topic === t.key);
            const on = data?.items.filter((i) => i.enabled).length ?? 0;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={topic === t.key}
                onClick={() => {
                  setTopic(t.key);
                  setExpanded(null);
                }}
                className={`-mb-px cursor-pointer border-b-2 px-3 py-2 text-[14px] whitespace-nowrap max-[480px]:px-2 max-[480px]:text-[13px] ${
                  topic === t.key ? "border-brand-navy font-bold text-brand-navy" : "border-transparent text-ink hover:text-brand-navy"
                }`}
              >
                {t.label}
                {data && !data.error && (
                  <span className="ml-1.5 text-[11.5px] font-semibold text-faint tabular-nums">
                    {on}/{data.items.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-[12.5px] text-muted">{TOPICS.find((t) => t.key === topic)?.note}</p>
          <label className="relative ml-auto w-[220px] max-w-full">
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
            <input
              type="search"
              aria-label="품목·키워드 찾기"
              placeholder="품목·키워드 찾기"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-full rounded-lg border border-line bg-white pr-2.5 pl-8 text-[13px] outline-none focus:border-brand-sky"
            />
          </label>
        </div>

        {message && (
          <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">
            {message}
          </p>
        )}

        {/* 품목 목록: 넓으면 두 줄로 나란히(28종도 조금만 내리면 다 보인다), 좁으면 한 줄 */}
        <div className="mt-2 h-[min(60vh,540px)] overflow-y-auto rounded-lg border border-line">
          {loading && !topics ? (
            <p className="py-10 text-center text-[13px] text-faint">불러오는 중</p>
          ) : current?.error ? (
            <p className="py-10 text-center text-[13px] text-red-700">{current.error}</p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-faint">{query ? "찾는 품목·키워드가 없습니다." : "품목이 없습니다."}</p>
          ) : (
            <ul className="grid min-[640px]:grid-cols-2 min-[640px]:[&>li:nth-child(odd)]:border-r min-[640px]:[&>li:nth-child(odd)]:border-line-soft">
              {items.map((item) => (
                <ItemLine
                  key={item.key}
                  item={item}
                  open={expanded === item.key}
                  onOpen={() => setExpanded(expanded === item.key ? null : item.key)}
                  onToggle={(kind, keyword, enabled) => toggle(topic, item.key, kind, keyword, enabled)}
                />
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </>
  );
}

function ItemLine({
  item,
  open,
  onOpen,
  onToggle,
}: {
  item: ItemRow;
  open: boolean;
  onOpen: () => void;
  onToggle: (kind: KeywordKind | "", keyword: string, enabled: boolean) => void;
}) {
  const kinds = [...new Set(item.keywords.map((k) => k.kind))];
  const changed = item.enabled !== item.tabEnabled || item.keywords.some((k) => k.enabled !== k.tabEnabled);
  return (
    <li className="min-w-0 border-b border-line-soft px-3 py-1.5">
      <div className="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <Switch label={`${item.name} 켜기`} checked={item.enabled} onChange={(value) => onToggle("", "", value)} />
        <span className={`min-w-0 font-semibold ${item.enabled ? "text-ink" : "text-faint"}`}>{item.name}</span>
        {item.sub && <span className="text-[12px] text-faint">{item.sub}</span>}
        {changed && (
          <span title="각 탭의 지금 설정과 다릅니다. 연동하면 이 값으로 바뀝니다." className="rounded-full bg-[#e8eff8] px-2 text-[11px] leading-[18px] font-bold text-[#2c4f80]">
            탭과 다름
          </span>
        )}
        {item.keywords.length > 0 && (
          <button type="button" aria-expanded={open} onClick={onOpen} className="ml-auto cursor-pointer rounded-md px-2 py-1 text-[12.5px] font-semibold text-muted hover:bg-[#eef1f7] hover:text-brand-navy">
            키워드 {item.keywords.filter((k) => k.enabled).length}/{item.keywords.length} {open ? "▴" : "▾"}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2 grid gap-2 pl-[46px]">
          {kinds.map((kind) => (
            <div key={kind}>
              <p className="mb-1 text-[12px] font-bold text-muted">{KEYWORD_LABEL[kind]}</p>
              <div className="flex flex-wrap gap-1.5">
                {item.keywords
                  .filter((k) => k.kind === kind)
                  .map((k) => (
                    <button
                      key={k.keyword}
                      type="button"
                      aria-pressed={k.enabled}
                      title={k.label ? `${k.keyword} ${k.label}` : k.enabled ? "누르면 끕니다" : "누르면 켭니다"}
                      onClick={() => onToggle(k.kind, k.keyword, !k.enabled)}
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                        k.enabled ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-faint line-through"
                      }`}
                    >
                      {k.keyword}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </li>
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
