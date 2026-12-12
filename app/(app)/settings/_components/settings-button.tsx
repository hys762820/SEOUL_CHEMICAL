"use client";

// 화면 왼쪽 아래 톱니바퀴 버튼과 '환경설정' 팝업.
// 뉴스·규제·입찰의 품목과 키워드를 주제별로 켜고 끄고, 품목·키워드를 추가하고 지운다(각 탭의 품목 관리와 같은 값).
// 뉴스·입찰은 환경설정 표(settings_toggles)에만 저장하고 각 탭의 수집·화면에는 아직 반영하지 않는다(PM 승인 뒤 연동).
// 각 탭의 지금 값과 다르면 '탭과 다름', 환경설정에서 추가한 것은 '더함'으로 보인다.
// 규제는 2026-12-11(규제 110단계, minji 허락)부터 연동: 품목 켜기 = 알림 받기, 품목 추가는 규제 탭과 같은 조회·미리보기(regulation-add-panel.tsx),
// 추가 품목은 '품목 빼기', HS코드는 보기 전용(규제 탭이 지금 조회하는 10자리).

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { smallButtonClass, smallPrimaryButtonClass } from "../../quote/_components/fields";
import { GearIcon, Modal } from "../../quote/_components/modal";
import { addItemAction, addKeywordAction, loadSettingsAction, removeAddedAction, searchBidAction, setToggleAction } from "../_lib/actions";
import { RegulationAddPanel } from "./regulation-add-panel";
import { RegulationHsPanel, type HsBusy } from "./regulation-hs-panel";
import { KEYWORD_LABEL, READONLY_KINDS, TOPICS, TOPIC_KINDS, type BidCandidate, type ItemRow, type KeywordKind, type NewItem, type Topic, type TopicData } from "../_lib/types";

const smallInputClass =
  "h-8 min-w-0 rounded-lg border border-line bg-white px-2.5 text-body text-ink outline-none placeholder:text-faint focus:border-brand-sky";

/** 키워드 종류마다 칩 색(켜졌을 때). 꺼지면 흰 바탕에 흐린 글자 + 가운데 줄 */
const CHIP_COLOR: Record<KeywordKind, string> = {
  en_term: "border-[#c9d9fa] bg-[#ebf2fe] text-[#1e4fb8]",
  ko_query: "border-[#c3e6cf] bg-[#e9f7ee] text-[#1e7a3e]",
  ko_exclude: "border-red-200 bg-red-50 text-red-700",
  hs_code: "border-[#dcd2f7] bg-[#f3effd] text-[#5a3fc0]",
};

type Result = { ok: true } | { ok: false; message: string };
type Meta = (typeof TOPICS)[number];

/** compact: 왼쪽 메뉴를 접었을 때(56px) 그 가운데에 놓는다(왼쪽 10px). 펼쳤을 때·홈은 왼쪽 20px. */
export function SettingsButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<TopicData[] | null>(null);
  const [topic, setTopic] = useState<Topic>(TOPICS[0].key);
  const [query, setQuery] = useState("");
  /** 펼친 품목(여러 개를 같이 펼칠 수 있다) */
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, startLoading] = useTransition();
  /** 규제 HS 목록 파일을 올리거나 저장하는 중(regulation-hs-panel.tsx). 이때 닫기·탭 바꾸기는 한 번 묻는다 */
  const [hsBusy, setHsBusy] = useState<HsBusy | null>(null);
  /** 물은 뒤 할 일(닫기 또는 탭 바꾸기). null 이면 묻고 있지 않음 */
  const [leaving, setLeaving] = useState<{ run: () => void } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const onHsBusy = useCallback((busy: HsBusy | null) => {
    setHsBusy(busy);
    if (!busy) setLeaving(null); // 일이 끝나면 묻던 것도 거둔다
  }, []);

  /** 올리는 중이면 먼저 묻고, 아니면 바로 한다 */
  function guarded(run: () => void) {
    if (hsBusy) setLeaving({ run });
    else run();
  }
  function leave() {
    const next = leaving;
    setHsBusy(null);
    setLeaving(null);
    next?.run();
  }
  // Esc 를 잇달아 누르면 브라우저가 묻지 않고 창을 닫을 수 있다. 올리는 중이면 다시 열고 묻는다(팝업 틀은 공용이라 여기서 처리)
  useEffect(() => {
    if (!open) return;
    const dialog = body.current?.closest("dialog");
    const onNativeClose = () => {
      if (hsBusy) {
        dialog?.showModal();
        setLeaving({ run: () => setOpen(false) });
      } else setOpen(false);
    };
    dialog?.addEventListener("close", onNativeClose);
    return () => dialog?.removeEventListener("close", onNativeClose);
  }, [open, hsBusy]);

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
    setExpanded(new Set());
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

  /** 추가·지우기: 저장한 뒤 목록을 다시 읽는다. 실패하면 문구를 돌려준다. */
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
  /** 10개를 넘으면 앞 절반·뒤 절반 두 단, 아니면 한 단 */
  const columns = useMemo(() => {
    if (items.length <= 10) return [items];
    const half = Math.ceil(items.length / 2);
    return [items.slice(0, half), items.slice(half)];
  }, [items]);

  return (
    <>
      <button
        type="button"
        aria-label="환경설정"
        title="환경설정"
        aria-haspopup="dialog"
        onClick={show}
        // 넓은 화면: 화면 왼쪽 아래 구석(왼쪽·아래 20px)에 36px 칸으로 고정. 개발 화면의 Next 'N' 표시와 같은 자리·크기다.
        // 테두리·바탕·그림자 없이 톱니바퀴만 보인다(2026-12-05 담당자 요청). 마우스를 올리면 남색으로 살짝 돈다. 키보드로 오면 하늘색 테두리.
        // 좁은 화면: 메뉴 줄 오른쪽 끝에 그대로 둔다.
        className={`grid size-9 cursor-pointer place-items-center rounded-lg text-muted outline-none transition-[left,color,rotate] duration-200 hover:rotate-[30deg] hover:text-brand-navy focus-visible:text-brand-navy focus-visible:ring-2 focus-visible:ring-brand-sky motion-reduce:transition-none min-[721px]:fixed min-[721px]:bottom-5 min-[721px]:z-40 ${compact ? "min-[721px]:left-2.5" : "min-[721px]:left-5"}`}
      >
        {/* 테두리 없이 아이콘만이라 조금 크게(24px, 2026-12-05 담당자 요청) */}
        <GearIcon size={24} />
      </button>

      <Modal
        open={open}
        onClose={() => guarded(() => setOpen(false))}
        size="xl"
        title={
          // 다른 화면의 팝업과 달리 톱니바퀴 표시와 옅은 회청색 바탕으로 환경설정임을 드러낸다.
          <span className="flex items-center gap-2.5">
            <span className="grid size-8 flex-none place-items-center rounded-lg bg-[#e6f4df] text-[#3d8a26]">
              <GearIcon />
            </span>
            환경설정
          </span>
        }
        bodyClassName="bg-[#f4f6fa] px-6 pt-2.5 pb-4 max-[480px]:px-4"
      >
        {/* 올리는 중에 닫거나 탭을 바꾸려 할 때(일이 먼저 끝나면 저절로 사라진다) */}
        {leaving && hsBusy && <LeaveQuestion busy={hsBusy} onStay={() => setLeaving(null)} onLeave={leave} />}
        {/* 주제 탭 줄: 왼쪽 밑줄 탭(고른 탭은 바탕을 조금 진하게), 오른쪽 품목 추가 버튼과 찾기 칸. 좁으면 찾기 칸이 아래로 내려간다. */}
        <div className="flex flex-wrap items-end gap-x-3 border-b border-line">
          <div role="tablist" aria-label="주제" className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] max-[480px]:gap-0">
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
                  onClick={() => t.key !== topic && guarded(() => chooseTopic(t.key))}
                  className={`cursor-pointer rounded-t-lg border-b-[3px] px-3.5 py-2 text-body whitespace-nowrap outline-none max-[480px]:px-2 max-[480px]:text-body ${
                    active
                      ? "border-brand-navy bg-[#dfe6f2] font-bold text-brand-navy"
                      : "border-transparent text-muted hover:bg-[#eaeef5] hover:text-brand-navy focus-visible:bg-[#eaeef5]"
                  }`}
                >
                  {t.label}
                  {data && !data.error && (
                    <span className={`ml-1.5 text-sub font-semibold tabular-nums ${active ? "text-brand-navy" : "text-faint"}`}>
                      {on}/{data.items.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-1.5 pb-1.5 max-[640px]:w-full max-[640px]:pt-1">
            <button type="button" aria-expanded={adding} onClick={() => setAdding((v) => !v)} className={smallButtonClass}>
              {adding ? "추가 닫기" : "+ 품목 추가"}
            </button>
            <label className="relative w-[220px] max-w-full max-[640px]:flex-1">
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
          </div>
        </div>

        <div ref={body} id="settings-panel" role="tabpanel" aria-label={`${meta.label} 품목과 키워드`}>
          {topic === "regulation" && <RegulationHsPanel onBusy={onHsBusy} />}
          {adding &&
            (topic === "regulation" ? (
              <RegulationAddPanel key={topic} onSaved={reload} />
            ) : (
              <AddPanel key={topic} topic={topic} have={current?.items ?? []} onAdd={(input) => change(() => addItemAction(input))} />
            ))}

          {message && (
            <p role="alert" className="mt-2 text-body font-semibold text-red-700">
              {message}
            </p>
          )}

          {/* 규제는 위에 HS 목록 파일 한 줄이 더 있어 그만큼 낮춘다 */}
          <div className={`mt-2.5 ${topic === "regulation" ? "h-[min(calc(70vh-56px),644px)]" : "h-[min(70vh,700px)]"} overflow-x-hidden overflow-y-auto rounded-lg border border-line bg-white`}>
            {!topics ? (
              <p className="py-10 text-center text-body text-faint">{loading ? "불러오는 중" : ""}</p>
            ) : current?.error ? (
              <p className="py-10 text-center text-body text-red-700">{current.error}</p>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-body text-faint">{query ? "찾는 품목·키워드가 없습니다." : "품목이 없습니다."}</p>
            ) : (
              // 품목이 10개를 넘으면 왼쪽·오른쪽 두 단(앞 절반·뒤 절반, 위에서 아래로 가나다순), 10개 이하면 한 줄에 한 품목.
              // 두 단은 서로 따로 움직인다: 한쪽 품목을 펼치면 그 단의 아래 품목만 펼친 만큼 내려가고, 옆 단은 그대로다.
              <div className={columns.length > 1 ? "grid min-[640px]:grid-cols-2" : ""}>
                {columns.map((column, ci) => (
                  <div key={ci} className={`min-w-0 ${ci === 1 ? "min-[640px]:border-l min-[640px]:border-line-soft" : ""}`}>
                  {column.map((item, i) => (
                    <ItemBlock
                      key={item.key}
                      meta={meta}
                      topic={topic}
                      item={item}
                      open={expanded.has(item.key)}
                      nextOpen={expanded.has(item.key) && !!column[i + 1] && expanded.has(column[i + 1].key)}
                      onOpen={() =>
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (!next.delete(item.key)) next.add(item.key);
                          return next;
                        })
                      }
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
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}

/** HS 목록 파일을 올리는 중에 닫거나 탭을 바꾸려 할 때 묻는 줄. 저장 마무리는 멈출 수 없어 기다리게 한다 */
function LeaveQuestion({ busy, onStay, onLeave }: { busy: HsBusy; onStay: () => void; onLeave: () => void }) {
  return (
    <div role="alertdialog" aria-label="올리는 중" className="sticky top-0 z-20 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-brand-navy bg-brand-sky-pale px-4 py-2.5 text-body text-ink">
      <p className="min-w-0 flex-1 font-semibold">
        {busy === "finish"
          ? "저장을 마무리하는 중이에요. 잠시만 기다려 주세요."
          : busy === "save"
            ? "HS 목록을 저장하는 중이에요. 멈추고 나갈까요? 지금 목록은 그대로예요."
            : "파일을 올리는 중이에요. 멈추고 나갈까요?"}
      </p>
      <button type="button" autoFocus onClick={onStay} className={smallPrimaryButtonClass}>
        {busy === "finish" ? "알겠어요" : "계속하기"}
      </button>
      {busy !== "finish" && (
        <button type="button" onClick={onLeave} className={smallButtonClass}>
          멈추고 나가기
        </button>
      )}
    </div>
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

/** 품목 하나: 스위치 + 이름 줄(누르면 바로 아래에 자세히가 열린다) */
function ItemBlock({
  meta,
  topic,
  item,
  open,
  nextOpen,
  onOpen,
  onToggle,
  onAddKeyword,
  onRemove,
}: {
  meta: Meta;
  topic: Topic;
  item: ItemRow;
  open: boolean;
  /** 이 품목과 바로 아래 품목이 둘 다 펼쳐짐(둘 사이 선을 조금 진하게) */
  nextOpen: boolean;
  onOpen: () => void;
  onToggle: (kind: KeywordKind | "", keyword: string, enabled: boolean) => void;
  onAddKeyword: (kind: KeywordKind, keyword: string) => Promise<string>;
  onRemove: (kind: KeywordKind | "", keyword: string) => Promise<string>;
}) {
  const hasKeywords = TOPIC_KINDS[topic].length > 0;
  const changed = !item.added && (item.enabled !== item.tabEnabled || item.keywords.some((k) => k.enabled !== k.tabEnabled));
  return (
    <div className={`min-w-0 border-b transition-colors ${nextOpen ? "border-[#d6dde9]" : "border-line-soft"} ${open ? "bg-[#f6f8fc]" : ""}`}>
      <div className="flex items-center gap-3 px-4 py-1.5">
        <Switch label={`${item.name} 켜기`} checked={item.enabled} onChange={(value) => onToggle("", "", value)} />
        <button
          type="button"
          aria-expanded={open}
          onClick={onOpen}
          title={open ? "접기" : "자세히 보기"}
          className="group flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
        >
          <span className={`min-w-0 truncate font-semibold group-hover:text-brand-navy ${item.enabled ? "text-ink" : "text-faint"}`}>{item.name}</span>
          {item.added && <Badge title="환경설정에서 추가한 품목입니다. 연동하면 각 탭에 생깁니다.">더함</Badge>}
          {item.removable && <Badge title="기본 품목이 아니라 추가한 품목입니다. 뺄 수 있습니다.">추가 품목</Badge>}
          {changed && <Badge title="각 탭의 지금 설정과 다릅니다. 연동하면 이 값으로 바뀝니다.">탭과 다름</Badge>}
          <span className={`ml-auto flex flex-none items-center gap-1 text-body font-semibold whitespace-nowrap ${open ? "text-brand-navy" : "text-muted"}`}>
            {hasKeywords && `키워드 ${item.keywords.filter((k) => k.enabled).length}/${item.keywords.length}`}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>
      </div>
      {open && <ItemDetail meta={meta} topic={topic} item={item} onToggle={onToggle} onAddKeyword={onAddKeyword} onRemove={onRemove} />}
    </div>
  );
}

/** 펼친 품목의 자세히: 정보 표 3칸(영문명·CAS 번호·세부품명번호 / 상태 / 마지막 변경) + 키워드 줄 */
function ItemDetail({
  meta,
  topic,
  item,
  onToggle,
  onAddKeyword,
  onRemove,
}: {
  meta: Meta;
  topic: Topic;
  item: ItemRow;
  onToggle: (kind: KeywordKind | "", keyword: string, enabled: boolean) => void;
  onAddKeyword: (kind: KeywordKind, keyword: string) => Promise<string>;
  onRemove: (kind: KeywordKind | "", keyword: string) => Promise<string>;
}) {
  const [error, setError] = useState("");
  /** 추가 품목 빼기는 한 번 더 묻는다(규제 탭 [빼기]와 같게) */
  const [confirming, setConfirming] = useState(false);
  const kinds = TOPIC_KINDS[topic];
  return (
    // 위아래 두 카드(정보 표, 키워드)를 같은 너비로 두고, 좌우 여백은 품목 줄과 같게 양쪽 16px.
    <div className="grid gap-2 px-4 pb-3">
      {/* 정보 표 3칸(첫 칸을 조금 넓게). 값 줄의 높이를 같게 맞춘다. 상태는 스위치(연두)와 겹치지 않게 분홍(켜짐)·회색(꺼짐) */}
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)] divide-x divide-[#edf0f5] rounded-xl border border-[#e3e8f1] bg-white shadow-[0_1px_3px_rgba(16,32,64,0.06)] max-[560px]:grid-cols-1 max-[560px]:divide-x-0 max-[560px]:divide-y">
        <InfoCell icon={topic === "news" ? "globe" : topic === "regulation" ? "flask" : "hash"} label={meta.sub} color="text-[#1c96cc]">
          <span className="font-semibold [overflow-wrap:anywhere] text-ink tabular-nums">{item.sub ?? "-"}</span>
        </InfoCell>
        <InfoCell icon="status" label="상태" color={item.enabled ? "text-[#e0457b]" : "text-[#98a2b6]"}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 text-body leading-[22px] font-bold ${
              item.enabled ? "bg-[#fde8ef] text-ink" : "bg-[#eef0f4] text-muted"
            }`}
          >
            <span className={`size-1.5 rounded-full ${item.enabled ? "bg-[#e0457b]" : "bg-[#b4bccb]"}`} />
            {item.enabled ? meta.on : meta.off}
          </span>
        </InfoCell>
        <InfoCell icon="clock" label="마지막 변경" color="text-[#7a5cd0]">
          <span className="min-w-0 truncate tabular-nums" title={item.changedBy}>
            <span className="font-semibold text-ink">{item.changedAt ?? "-"}</span>
            {item.changedBy && <span className="ml-1.5 text-sub text-faint">{item.changedBy}</span>}
          </span>
        </InfoCell>
      </div>

      {kinds.length > 0 && (
        <div className="divide-y divide-[#edf0f5] rounded-xl border border-[#e3e8f1] bg-white px-3.5 shadow-[0_1px_3px_rgba(16,32,64,0.06)]">
          {kinds.map(({ kind, addable }) => (
            <KeywordLine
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

      {item.removable && (
        // 규제 추가 품목: 빼면 규제 매일 확인·알림에서 빠진다(기본 28종은 뺄 수 없음). 빨간색 없이 한 번 더 묻는다
        <div className="flex items-center gap-2">
          {error && <p className="text-body font-semibold text-brand-navy">{error}</p>}
          {confirming ? (
            <span className="ml-auto flex items-center gap-1.5 text-body text-ink">
              {item.name}을(를) 뺄까요? 매일 확인과 알림에서 빠집니다.
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  void onRemove("", "").then(setError);
                }}
                className="cursor-pointer rounded-md bg-brand-navy px-2 py-0.5 font-semibold text-white"
              >
                빼기
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="cursor-pointer rounded-md px-2 py-0.5 font-semibold text-muted hover:bg-[#eaeef5]">
                취소
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="ml-auto cursor-pointer rounded-md px-2 py-0.5 text-sub font-semibold text-muted hover:bg-[#eaeef5] hover:text-brand-navy">
              품목 빼기
            </button>
          )}
        </div>
      )}

      {(item.added || (error && !item.removable)) && (
        <div className="flex items-center gap-2">
          {error && <p className="text-body font-semibold text-red-700">{error}</p>}
          {item.added && (
            <button
              type="button"
              onClick={() => void onRemove("", "").then(setError)}
              className="ml-auto cursor-pointer rounded-md px-2 py-0.5 text-sub font-semibold text-muted hover:bg-red-50 hover:text-red-700"
            >
              품목 지우기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const INFO_ICON: Record<"globe" | "flask" | "hash" | "status" | "clock", React.ReactNode> = {
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  flask: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3M7.5 15h9" />,
  hash: <path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" />,
  status: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
};

/** 정보 표의 한 칸: 위 줄 = 작은 색 아이콘(바탕 없음) + 이름, 아래 줄 = 값(세 칸 모두 같은 높이) */
function InfoCell({
  icon,
  label,
  color,
  children,
}: {
  icon: keyof typeof INFO_ICON;
  label: string;
  /** 아이콘 색(text-[...] 클래스) */
  color: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 px-3.5 py-2.5 text-body">
      <p className="flex items-center gap-1.5 text-sub font-semibold text-faint">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`flex-none ${color}`}
        >
          {INFO_ICON[icon]}
        </svg>
        {label}
      </p>
      <div className="mt-1 flex min-h-6 items-center">{children}</div>
    </div>
  );
}

/** 키워드 한 종류: 왼쪽 이름, 오른쪽 칩들(누르면 켜고 끔) + 맨 끝 '+ 추가' 칩(누르면 그 자리에서 입력) */
function KeywordLine({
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
  const [error, setError] = useState("");
  return (
    <div className="flex items-start gap-3 py-2 max-[480px]:flex-col max-[480px]:gap-1">
      <span className="w-[76px] flex-none pt-[3px] text-sub font-bold text-muted">{KEYWORD_LABEL[kind]}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          {words.length === 0 && !addable && <span className="pt-[3px] text-sub text-faint">없음</span>}
          {READONLY_KINDS.includes(kind) &&
            words.map((k) => (
              // 보기 전용(규제 HS코드): 누르지 않고 이름만(설명은 마우스를 올리면)
              <span key={k.keyword} title={k.label || undefined} className={`inline-flex h-6 max-w-full items-center rounded-md border px-2 text-body tabular-nums ${CHIP_COLOR[kind]}`}>
                {k.keyword}
              </span>
            ))}
          {!READONLY_KINDS.includes(kind) && words.map((k) => (
            <span
              key={k.keyword}
              className={`inline-flex h-6 max-w-full items-center rounded-md border text-body ${k.enabled ? CHIP_COLOR[kind] : "border-line bg-white text-faint"}`}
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
                  className="-ml-1 cursor-pointer px-1.5 opacity-60 hover:text-red-700 hover:opacity-100"
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {addable && <AddChip label={KEYWORD_LABEL[kind]} onAdd={onAdd} onError={setError} />}
        </div>
        {error && <p className="mt-1 text-body font-semibold text-red-700">{error}</p>}
      </div>
    </div>
  );
}

/** '+ 추가' 칩. 누르면 그 자리에서 짧은 입력 칸이 되고, Enter 로 추가, Esc 로 닫는다. */
function AddChip({ label, onAdd, onError }: { label: string; onAdd: (keyword: string) => Promise<string>; onError: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [saving, startSaving] = useTransition();

  function close() {
    setEditing(false);
    setText("");
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          onError("");
          setEditing(true);
        }}
        className="inline-flex h-6 cursor-pointer items-center rounded-md border border-dashed border-[#b9c4d6] px-2 text-sub font-semibold text-muted hover:border-brand-navy hover:text-brand-navy"
      >
        + 추가
      </button>
    );
  }
  return (
    <form
      className="inline-flex h-6 items-center overflow-hidden rounded-md border border-brand-sky bg-white"
      onSubmit={(e) => {
        e.preventDefault();
        const word = text.trim();
        if (!word) return close();
        startSaving(async () => {
          const message = await onAdd(word);
          onError(message);
          if (!message) close();
        });
      }}
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            // 팝업 전체가 닫히지 않고 입력 칸만 닫히게 한다.
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        onBlur={() => {
          if (!text.trim() && !saving) close();
        }}
        placeholder="키워드 입력"
        aria-label={`${label} 입력`}
        maxLength={50}
        className="h-full w-[130px] px-2 text-sub text-ink outline-none placeholder:text-faint"
      />
      <button type="submit" disabled={saving || !text.trim()} className="h-full cursor-pointer bg-brand-navy px-2 text-sub font-bold text-white disabled:cursor-default disabled:opacity-50">
        추가
      </button>
    </form>
  );
}

/** 직접 입력 칸(주제마다 각 탭의 품목 추가와 같은 값) */
const DIRECT_FIELDS: Record<Topic, { field: "code" | "en" | "cas" | "hs"; placeholder: string; width: string; numeric?: boolean }[]> = {
  bid: [{ field: "code", placeholder: "세부품명번호", width: "w-[140px]", numeric: true }],
  news: [{ field: "en", placeholder: "영문명", width: "w-[200px]" }],
  regulation: [
    { field: "cas", placeholder: "CAS 번호", width: "w-[130px]" },
    { field: "hs", placeholder: "HS코드 10자리", width: "w-[170px]", numeric: true },
  ],
};

/** 품목 추가: 입찰은 '품목 찾기'(받은 공고에 나온 품목) + '직접 입력', 뉴스·규제는 '직접 입력' */
function AddPanel({ topic, have, onAdd }: { topic: Topic; have: ItemRow[]; onAdd: (input: NewItem) => Promise<string> }) {
  const haveNames = new Set(have.map((i) => i.name));
  const haveNos = new Set(have.map((i) => i.sub?.replace(/\D/g, "") ?? ""));
  const [word, setWord] = useState("");
  const [found, setFound] = useState<BidCandidate[] | null>(null);
  const [form, setForm] = useState<Omit<NewItem, "topic">>({ name: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, startBusy] = useTransition();
  const fields = DIRECT_FIELDS[topic];

  function search() {
    setError("");
    setDone("");
    startBusy(async () => {
      const result = await searchBidAction(word);
      if (result.ok) setFound(result.candidates);
      else setError(result.message);
    });
  }

  function add(input: Omit<NewItem, "topic">) {
    setError("");
    setDone("");
    startBusy(async () => {
      const message = await onAdd({ topic, ...input });
      if (message) setError(message);
      else {
        setDone(`'${input.name.trim()}' 추가됨`);
        setForm({ name: "" });
      }
    });
  }

  return (
    <div className="mt-2.5 grid gap-2 rounded-lg border border-line bg-white px-3 py-2.5">
      {topic === "bid" && (
        <>
          <form
            className="flex flex-wrap items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <span className="w-[64px] text-body font-bold text-ink">품목 찾기</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="품목 이름" aria-label="품목 이름으로 찾기" className={`${smallInputClass} w-[220px] max-w-full`} />
            <button type="submit" disabled={busy || word.trim().length < 2} className={smallButtonClass}>
              찾기
            </button>
          </form>
          {found && (
            <ul className="max-h-[160px] overflow-y-auto rounded-md border border-line bg-white">
              {found.length === 0 && <li className="px-3 py-2 text-sub text-faint">찾는 품목이 없습니다. 직접 입력하세요.</li>}
              {found.map((c) => (
                <li key={c.no} className="flex items-center gap-2 border-b border-line-soft px-3 py-1.5 text-body last:border-b-0">
                  <span className="min-w-0 truncate font-semibold text-ink">{c.name}</span>
                  <span className="text-sub text-faint tabular-nums">{c.no}</span>
                  <span className="text-sub text-faint">공고 {c.noticeCount}건</span>
                  {haveNames.has(c.name) || haveNos.has(c.no) ? (
                    <span className="ml-auto text-sub font-semibold whitespace-nowrap text-faint">이미 있음</span>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => add({ name: c.name, code: c.no })} className={`${smallButtonClass} ml-auto h-7`}>
                      추가
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add(form);
        }}
      >
        <span className="w-[64px] text-body font-bold text-ink">직접 입력</span>
        <input
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder="품목 이름"
          aria-label="품목 이름"
          maxLength={50}
          className={`${smallInputClass} w-[160px] max-w-full`}
        />
        {fields.map((f) => (
          <input
            key={f.field}
            value={form[f.field] ?? ""}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.field]: e.target.value }))}
            placeholder={f.placeholder}
            aria-label={f.placeholder}
            inputMode={f.numeric ? "numeric" : undefined}
            maxLength={f.field === "hs" ? 60 : 100}
            className={`${smallInputClass} ${f.width} max-w-full`}
          />
        ))}
        <button type="submit" disabled={busy || !form.name.trim() || fields.some((f) => !(form[f.field] ?? "").trim())} className={smallPrimaryButtonClass}>
          추가
        </button>
      </form>
      {error && <p className="text-body font-semibold text-red-700">{error}</p>}
      {done && <p className="text-body font-semibold text-[#2c6b3f]">{done}</p>}
    </div>
  );
}

function Badge({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <span title={title} className="flex-none rounded-full bg-[#e8eff8] px-2 text-tag leading-[18px] font-bold whitespace-nowrap text-[#2c4f80]">
      {children}
    </span>
  );
}

/** 켜기·끄기 스위치(켜짐 = 연두색) */
function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[18px] w-[32px] flex-none cursor-pointer rounded-full transition-colors ${checked ? "bg-[#5fb63f]" : "bg-[#c9d1de]"}`}
    >
      <span className={`absolute top-[2px] size-[14px] rounded-full bg-white shadow transition-[left] ${checked ? "left-[16px]" : "left-[2px]"}`} />
    </button>
  );
}
