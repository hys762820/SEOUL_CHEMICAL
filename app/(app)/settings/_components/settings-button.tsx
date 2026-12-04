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
  const [topic, setTopic] = useState<Topic>("bid");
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
        className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted outline-none hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:bg-[#e3e8f2] focus-visible:text-brand-navy"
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

        {/* 주제 탭 */}
        <div role="tablist" aria-label="주제" className="grid grid-cols-3 gap-1 rounded-xl bg-[#f1f3f7] p-1">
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
                className={`cursor-pointer rounded-lg px-2 py-1.5 text-[13.5px] font-bold ${topic === t.key ? "bg-white text-brand-navy shadow-sm" : "text-muted hover:text-brand-navy"}`}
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
          <input
            type="search"
            aria-label="품목·키워드 찾기"
            placeholder="품목·키워드 찾기"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ml-auto h-8 w-[220px] max-w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand-sky"
          />
        </div>

        {message && (
          <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">
            {message}
          </p>
        )}

        <div className="mt-2 h-[min(52vh,460px)] overflow-y-auto rounded-lg border border-line">
          {loading && !topics ? (
            <p className="py-10 text-center text-[13px] text-faint">불러오는 중</p>
          ) : current?.error ? (
            <p className="py-10 text-center text-[13px] text-red-700">{current.error}</p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-faint">{query ? "찾는 품목·키워드가 없습니다." : "품목이 없습니다."}</p>
          ) : (
            <ul className="divide-y divide-line-soft">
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
    <li className="px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
