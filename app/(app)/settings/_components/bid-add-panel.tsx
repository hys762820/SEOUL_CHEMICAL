"use client";

// 환경설정 › 나라장터 입찰 › '+ 품목 추가'(2026-12-12 입찰 연동, sanghyeop, 병합 담당 승인). 입찰 탭에 있던 품목 추가와 같은 방법:
//   받은 공고에서 찾기(API 안 부름) / 조달청 물품 목록에서 찾기(API 1회) / 번호로 추가(조달청 목록에서 번호를 확인한 뒤 추가).
// 추가하면 bid_items 에 바로 들어가 다음 정각 수집부터 반영된다. 이름은 조달청이 정한 세부품명으로 들어간다.

import { NOTICE_ERROR, NOTICE_OK } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useState, useTransition } from "react";
import { smallButtonClass, smallPrimaryButtonClass } from "../../quote/_components/fields";
import { addBidItemAction, checkBidItemNoAction, searchBidItemsAction } from "../_lib/actions";
import type { BidFound, ItemRow } from "../_lib/types";

const smallInputClass =
  "h-8 min-w-0 rounded-lg border border-line bg-white px-2.5 text-body text-ink outline-none placeholder:text-faint focus:border-brand-sky";

type Mode = "notices" | "catalog" | "number";
const MODES: { key: Mode; label: string; placeholder: string; button: string; hint: string }[] = [
  { key: "notices", label: "받은 공고에서 찾기", placeholder: "품목 이름 (두 글자 이상)", button: "찾기", hint: "지금까지 받은 공고에 나온 품목만 나옵니다" },
  { key: "catalog", label: "조달청 목록에서 찾기", placeholder: "품목 이름 (두 글자 이상)", button: "찾기", hint: "아직 공고를 받지 않은 품목도 찾습니다" },
  { key: "number", label: "번호로 추가", placeholder: "세부품명번호 10자리", button: "확인", hint: "조달청 목록에 있는 번호만 추가됩니다" },
];

export function BidAddPanel({ have, onSaved }: { have: ItemRow[]; onSaved: () => void }) {
  const active = new Set(have.filter((i) => i.enabled).map((i) => i.key));
  const off = new Set(have.filter((i) => !i.enabled).map((i) => i.key));
  const [mode, setMode] = useState<Mode>("notices");
  const [word, setWord] = useState("");
  const [found, setFound] = useState<BidFound[] | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, startBusy] = useTransition();
  const current = MODES.find((m) => m.key === mode) ?? MODES[0];

  function choose(next: Mode) {
    setMode(next);
    setFound(null);
    setNote("");
    setError("");
    setDone("");
  }

  function look() {
    setError("");
    setDone("");
    setNote("");
    startBusy(async () => {
      if (mode === "number") {
        const r = await checkBidItemNoAction(word);
        if (r.ok) setFound([r.found]);
        else {
          setFound(null);
          setError(r.message);
        }
        return;
      }
      const r = await searchBidItemsAction(word, mode);
      if (r.ok) {
        setFound(r.found);
        setNote(r.note ?? "");
      } else {
        setFound(null);
        setError(r.message);
      }
    });
  }

  function add(item: BidFound) {
    setError("");
    setDone("");
    startBusy(async () => {
      const r = await addBidItemAction(item.no, item.name);
      if (r.ok) {
        setDone(r.message);
        onSaved();
      } else setError(r.message);
    });
  }

  return (
    <div className="mt-2.5 grid gap-2 rounded-lg border border-line bg-white px-3 py-2.5" role="region" aria-label="입찰 품목 추가">
      <div role="tablist" aria-label="찾는 곳" className="flex flex-wrap gap-1.5">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={m.key === mode}
            onClick={() => choose(m.key)}
            className={`h-7 cursor-pointer rounded-full border px-3 text-sub font-semibold ${m.key === mode ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-brand-navy"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          look();
        }}
      >
        <input
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder={current.placeholder}
          aria-label={current.placeholder}
          inputMode={mode === "number" ? "numeric" : undefined}
          maxLength={50}
          className={`${smallInputClass} w-[260px] max-w-full`}
        />
        <button type="submit" disabled={busy || word.trim().length < 2} className={mode === "number" ? smallPrimaryButtonClass : smallButtonClass}>
          {busy ? "확인 중…" : current.button}
        </button>
        <span className="text-sub text-muted">{current.hint}</span>
      </form>
      {found && (
        <ul className="max-h-[220px] overflow-y-auto rounded-md border border-line bg-white">
          {found.length === 0 && <li className="px-3 py-2 text-sub text-faint">찾는 품목이 없습니다. 다른 말로 찾거나 번호로 추가해 주세요.</li>}
          {found.map((c) => (
            <li key={c.no} className="flex items-center gap-2 border-b border-line-soft px-3 py-1.5 text-body last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate font-semibold text-ink">{c.name}</span>
                  <span className="text-sub text-faint tabular-nums">{c.no}</span>
                  {mode !== "number" && <span className="text-sub whitespace-nowrap text-faint">공고 {c.noticeCount.toLocaleString("ko-KR")}건</span>}
                  {c.inUse === false && <span className="text-sub whitespace-nowrap text-faint">· 조달청이 쓰지 않는 번호</span>}
                </div>
                {c.description && <div className="mt-0.5 line-clamp-2 text-sub text-muted">{c.description}</div>}
              </div>
              {active.has(c.no) ? (
                <span className="flex-none text-sub font-semibold whitespace-nowrap text-faint">등록됨</span>
              ) : (
                <button type="button" disabled={busy} onClick={() => add(c)} className={`${smallButtonClass} h-7 flex-none`}>
                  {off.has(c.no) ? "다시 켜기" : "추가"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-sub text-muted">{note}</p>}
      {mode !== "number" && found && found.length > 0 && <p className="text-sub text-muted">이름이 같아도 다른 품목이 있으니 번호와 설명을 보고 고르세요.</p>}
      {error && (
        <p role="alert" className={NOTICE_ERROR}>
          <WarnIcon />
          <span>{error}</span>
        </p>
      )}
      {done && <p role="status" className={NOTICE_OK}>{done}</p>}
    </div>
  );
}
