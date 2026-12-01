"use client";

// 이 파일은 뉴스 화면의 "뉴스에게 묻기" 탭(대화창) 역할을 한다.
// 직원이 질문을 적으면 서버(askNewsAction)가 저장된 해외·KOTRA 기사에서 먼저 찾고,
// 없으면 허용한 사이트에서 인터넷 검색을 해 답한다. 답 아래에 근거 기사·출처 링크를 붙인다.
// 대화는 이 화면을 열어 둔 동안만 남는다 (새로 고치면 지워진다).

import { useEffect, useRef, useState, useTransition } from "react";
import { askNewsAction, type ChatReply } from "../_lib/chat-actions";
import { CHAT_QUESTION_MAX, safeHref } from "../_lib/chat";

type OkReply = Extract<ChatReply, { ok: true }>;
type Message =
  | { id: number; role: "user"; text: string; chinese?: boolean }
  | { id: number; role: "assistant"; reply: OkReply; question: string }
  | { id: number; role: "error"; text: string };

const EXAMPLES = [
  "중국 요소 수출 규제 최근 소식 알려줘",
  "가성소다 가격 동향은 어때?",
  "인도 비료 수입 관련 소식 있어?",
  "중국 가성소다 가격 원문 기사 찾아줘",
];

/** "중국 원문 뉴스 전용"일 때 예시 질문 */
const ZH_EXAMPLES = [
  "요소 수출 법정검사(法检) 최근 소식",
  "가성소다(烧碱) 이번 달 가격 동향",
  "소다회(纯碱) 수출 소식",
  "염화칼슘(氯化钙) 시장 소식",
];

export function NewsChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [zhOnly, setZhOnly] = useState(false); // "중국 원문 뉴스 전용"을 골랐는지
  const [pending, startTransition] = useTransition();
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);

  // 새 말이 붙으면 대화 칸을 맨 아래로 내린다
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending]);

  /** chinese 가 true 면 중국어 원문 사이트에서만 찾는다 ("중국어 원문 기사로 다시 찾기" 버튼) */
  function send(text: string, chinese = zhOnly) {
    const question = text.trim();
    if (question.length < 2 || pending) return;
    // 서버로 보내는 이전 대화: 직원 질문과 AI 답 본문만
    const history = messages.flatMap((m) =>
      m.role === "user"
        ? [{ role: "user", text: m.text }]
        : m.role === "assistant"
          ? [{ role: "assistant", text: m.reply.text }]
          : [],
    );
    setMessages((prev) => [
      ...prev,
      { id: nextId.current++, role: "user", text: question, chinese },
    ]);
    setInput("");
    startTransition(async () => {
      let reply: ChatReply;
      try {
        reply = await askNewsAction(question, history, chinese);
      } catch {
        reply = {
          ok: false,
          message:
            "답을 받지 못했습니다. 인터넷 연결을 확인하고 다시 보내 주세요.",
        };
      }
      if (reply.remaining !== undefined) setRemaining(reply.remaining);
      // 답을 못 받았으면 적어 둔 질문을 입력칸에 되돌려 다시 적지 않아도 되게 한다 (그 사이 새로 적은 글이 있으면 그대로 둔다)
      if (!reply.ok) setInput((now) => (now.trim() ? now : question));
      setMessages((prev) => [
        ...prev,
        reply.ok
          ? { id: nextId.current++, role: "assistant", reply, question }
          : { id: nextId.current++, role: "error", text: reply.message },
      ]);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* 찾는 범위 고르기 */}
      <div role="group" aria-label="찾는 범위" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={!zhOnly}
          onClick={() => setZhOnly(false)}
          className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[14px] font-bold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
            !zhOnly ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-brand-navy"
          }`}
        >
          전체 뉴스
        </button>
        <button
          type="button"
          aria-pressed={zhOnly}
          onClick={() => setZhOnly(true)}
          className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[14px] font-bold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
            zhOnly ? "border-[#c62828] bg-[#c62828] text-white" : "border-line bg-white text-muted hover:text-[#c62828]"
          }`}
        >
          중국 원문 뉴스 전용
        </button>
      </div>

      {zhOnly ? (
        <div className="rounded-lg border border-[#f3c4c4] bg-[#fdf6f6] px-3.5 py-3 text-[14px] leading-[1.6] text-muted">
          <b className="text-[#c62828]">중국 원문 뉴스 전용</b>: 중국어로 쓴 중국 현지 기사(신화통신, 국가통계국, 생의사,
          룽중자쉰 등)에서만 찾아 한국어로 답하고, 원문 기사 링크와 한국어 제목을 붙입니다. 품목 이름을 한자로 함께 적으면 더 잘
          찾습니다 (예: 가성소다 烧碱, 소다회 纯碱, 요소 尿素, 염화칼슘 氯化钙).
          <br />
          <span className="text-[13px] text-faint">
            AI 가 쓴 답이라 틀릴 수 있습니다. 중요한 내용은 원문 기사를 꼭 열어 확인하세요.
          </span>
        </div>
      ) : (
      <div className="rounded-lg bg-canvas px-3.5 py-3 text-[14px] leading-[1.6] text-muted">
        저장된 <b className="text-ink">해외 뉴스·KOTRA 기사</b>에서 먼저 찾고,
        없으면 믿을 만한 사이트(KOTRA, 무역협회, 중국 정부·중국 원료 가격, 블룸버그,
        화학·비료·해운 전문지 등)에서 찾아 답합니다. 중국어 원문 기사만 보려면 위의 &quot;중국 원문 뉴스 전용&quot;을
        누르세요.
        <br />
        <span className="text-[13px] text-faint">
          AI 가 쓴 답이라 틀릴 수 있습니다. 중요한 내용은 답 아래 출처 기사를 꼭
          열어 확인하세요. 국내(네이버) 기사는 AI 에 넣지 않습니다.
        </span>
      </div>
      )}

      <div
        ref={listRef}
        aria-live="polite"
        className="flex max-h-[60vh] min-h-[220px] flex-col gap-3 overflow-y-auto rounded-lg border border-line-soft p-3"
      >
        {messages.length === 0 && !pending && (
          <div className="m-auto flex max-w-[560px] flex-col items-center gap-2.5 py-6 text-center">
            <p className="text-[14.5px] text-muted">이런 걸 물어볼 수 있어요</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {(zhOnly ? ZH_EXAMPLES : EXAMPLES).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => send(ex)}
                  className="cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-[14px] text-ink hover:border-brand-sky hover:text-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div
              key={m.id}
              className="ml-auto max-w-[85%] rounded-xl bg-brand-navy px-3.5 py-2 text-[15px] leading-[1.55] whitespace-pre-wrap text-white"
            >
              {m.chinese && (
                <span className="mr-1.5 rounded bg-white/20 px-1.5 py-px text-[12px] font-bold">
                  중국 원문 뉴스 전용
                </span>
              )}
              {m.text}
            </div>
          ) : m.role === "error" ? (
            <div
              key={m.id}
              role="alert"
              className="max-w-[85%] rounded-xl border border-[#f3c4c4] bg-[#fdeeee] px-3.5 py-2 text-[14.5px] text-[#b71c1c]"
            >
              {m.text}
            </div>
          ) : (
            <Answer
              key={m.id}
              reply={m.reply}
              disabled={pending}
              onRetryChinese={() => send(m.question, true)}
            />
          ),
        )}

        {pending && (
          <div className="max-w-[85%] rounded-xl border border-line-soft bg-white px-3.5 py-2.5 text-[14.5px] text-muted">
            <span className="inline-block animate-pulse">기사를 찾는 중…</span>
            <span className="ml-1 text-[13px] text-faint">
              (인터넷까지 찾으면 30초~1분 걸릴 수 있어요)
            </span>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex flex-col gap-1.5"
      >
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">질문</span>
            <textarea
              value={input}
              onChange={(e) =>
                setInput(e.target.value.slice(0, CHAT_QUESTION_MAX))
              }
              onKeyDown={(e) => {
                // Enter 로 보내기, Shift+Enter 는 줄바꿈. 한글 입력 중(조합 중) Enter 는 보내지 않는다.
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={2}
              placeholder={zhOnly ? "예: 염화칼슘(氯化钙) 수출 소식 있어?" : "예: 중국 염화칼슘 수출 소식 있어?"}
              className="block w-full resize-none rounded-lg border border-line bg-white px-3 py-2 text-[15px] leading-[1.5] outline-none placeholder:text-faint focus:border-brand-sky"
            />
          </label>
          <button
            type="submit"
            disabled={pending || input.trim().length < 2}
            className="cursor-pointer rounded-lg bg-brand-navy px-4 py-2.5 text-[14.5px] font-bold whitespace-nowrap text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? "답 기다리는 중" : "보내기"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-faint">
          <span>Enter 보내기 · Shift+Enter 줄바꿈</span>
          <span>
            {input.length}/{CHAT_QUESTION_MAX}자
          </span>
          {remaining !== null && <span>오늘 남은 질문 {remaining}번</span>}
          {messages.length > 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setMessages([])}
              className="ml-auto cursor-pointer underline hover:text-brand-sky disabled:cursor-not-allowed disabled:opacity-40"
            >
              대화 지우기
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** AI 답 한 개: 본문 + 근거 기사 + 인터넷 출처 */
function Answer({
  reply,
  disabled,
  onRetryChinese,
}: {
  reply: OkReply;
  disabled: boolean;
  onRetryChinese: () => void;
}) {
  const byN = new Map(reply.articles.map((a) => [a.n, a]));
  const hasChinese = reply.webSources.some((s) => s.chinese);
  return (
    <div
      className={`max-w-[92%] rounded-xl border bg-white px-3.5 py-2.5 ${
        reply.chinese ? "border-[#f3c4c4] border-l-4 border-l-[#c62828]" : "border-line-soft"
      }`}
    >
      <div className="mb-1 flex flex-wrap gap-1">
        {reply.mode === "sample" && (
          <span className="rounded bg-[#fff4e0] px-1.5 py-px text-[12px] font-bold text-[#a15c00]">
            모의 답변 (AI 키 없음)
          </span>
        )}
        {reply.chinese ? (
          <span className="rounded bg-[#c62828] px-1.5 py-px text-[12px] font-bold text-white">중국 원문 뉴스 전용</span>
        ) : (
          reply.usedWeb && (
            <span className="rounded bg-[#e8f3fc] px-1.5 py-px text-[12px] font-bold text-brand-sky">인터넷 검색함</span>
          )
        )}
      </div>
      <div className="flex flex-col gap-1 text-[15px] leading-[1.65] text-ink">
        {reply.text.split("\n").map((line, i) =>
          line.trim() === "" ? null : (
            <p
              key={i}
              className={
                line.trimStart().startsWith("- ") ? "pl-3 -indent-3" : undefined
              }
            >
              {withRefs(line, byN)}
            </p>
          ),
        )}
      </div>

      {(reply.articles.length > 0 || reply.webSources.length > 0) && (
        <div className="mt-2.5 border-t border-line-soft pt-2 text-[13.5px]">
          {reply.articles.length > 0 && (
            <>
              <p className="mb-1 font-semibold text-muted">
                근거 기사 (저장된 기사)
              </p>
              <ol className="mb-2 flex flex-col gap-1">
                {reply.articles.map((a) => (
                  <li key={a.n} className="flex gap-1.5">
                    <span className="shrink-0 font-semibold text-brand-sky">
                      [{a.n}]
                    </span>
                    <span className="min-w-0">
                      <a
                        href={safeHref(a.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-ink hover:text-brand-sky hover:underline"
                      >
                        {a.title}
                      </a>
                      <span className="ml-1 text-faint">
                        {a.from} · {a.date}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {reply.webSources.length > 0 && (
            <>
              <p className="mb-1 font-semibold text-muted">
                {reply.webSources.every((w) => w.cited === false) ? "AI 가 찾아본 페이지" : "인터넷 출처"}{" "}
                <span className="font-normal text-faint">(누르면 원문 기사가 열립니다)</span>
              </p>
              <ul className="flex flex-col gap-1">
                {/* 중국어 원문 기사를 먼저 보여 준다 */}
                {[...reply.webSources]
                  .sort((x, y) => Number(!!y.chinese) - Number(!!x.chinese))
                  .map((s) => (
                    <li key={s.url} className="break-words">
                      {s.titleKo ? (
                        // 중국어 원문: 한국어 제목(가장 크고 굵게)을 위에, 중국어 원문 제목(굵게)을 아래에
                        <a
                          href={safeHref(s.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block rounded-md py-1 hover:bg-white"
                        >
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#fdeeee] px-1.5 py-px text-[12px] font-bold text-[#c62828]">
                              중국어 원문
                            </span>
                            <span className="text-[16.5px] leading-[1.4] font-extrabold text-ink group-hover:text-brand-sky group-hover:underline">
                              {s.titleKo}
                            </span>
                          </span>
                          <span lang="zh-CN" className="mt-0.5 block text-[15px] leading-[1.4] font-bold text-[#444]">
                            {s.title}
                            <span className="ml-1.5 text-[13px] font-normal text-faint">{hostOf(s.url)}</span>
                          </span>
                        </a>
                      ) : (
                        <>
                          {s.chinese && (
                            <span className="mr-1 rounded bg-[#fdeeee] px-1.5 py-px text-[12px] font-bold text-[#c62828]">
                              중국어 원문
                            </span>
                          )}
                          <a
                            href={safeHref(s.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            lang={s.chinese ? "zh-CN" : undefined}
                            className={`hover:text-brand-sky hover:underline ${
                              s.chinese ? "text-[15px] font-bold text-ink" : "text-ink"
                            }`}
                          >
                            {s.title}
                          </a>
                          <span className="ml-1 text-faint">{hostOf(s.url)}</span>
                        </>
                      )}
                    </li>
                  ))}
              </ul>
            </>
          )}
        </div>
      )}
      {/* 중국어 원문 출처가 없을 때: 중국어 원문에서 다시 찾기 */}
      {!hasChinese && reply.mode === "real" && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line-soft pt-2 text-[13.5px]">
          <span className="text-muted">
            {reply.chinese
              ? "중국어 원문 기사를 찾지 못했습니다. 품목 이름이나 기간을 바꿔 다시 물어봐 주세요."
              : "중국어 원문 기사가 없는 답입니다."}
          </span>
          {!reply.chinese && (
            <button
              type="button"
              disabled={disabled}
              onClick={onRetryChinese}
              className="cursor-pointer rounded-lg border border-[#c62828] bg-white px-2.5 py-1 text-[13.5px] font-bold text-[#c62828] hover:bg-[#fdeeee] focus-visible:outline-2 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-40"
            >
              중국 원문 뉴스 전용으로 다시 찾기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 글 속 [번호] 를 기사 링크로 바꾼다. 목록에 없는 번호는 그대로 둔다. */
function withRefs(
  line: string,
  byN: Map<number, OkReply["articles"][number]>,
): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(/\[(\d{1,4})\]/g)) {
    const a = byN.get(Number(m[1]));
    if (!a || m.index === undefined) continue;
    parts.push(line.slice(last, m.index));
    parts.push(
      <a
        key={`${m.index}-${a.n}`}
        href={safeHref(a.url)}
        target="_blank"
        rel="noopener noreferrer"
        title={a.title}
        className="mx-px align-super text-[11.5px] font-bold text-brand-sky hover:underline"
      >
        [{a.n}]
      </a>,
    );
    last = m.index + m[0].length;
  }
  parts.push(line.slice(last));
  return parts;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
