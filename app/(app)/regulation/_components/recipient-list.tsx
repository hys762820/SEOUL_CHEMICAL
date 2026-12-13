"use client";

// 알림 받는 사람 목록(2026-12-13). 환경설정 품목 목록(settings-button.tsx)과 같은 모양: 두 칸, 줄마다 왼쪽 스위치, 나머지를 누르면 펼침(여러 개 같이 펼칠 수 있음).
// - 추가한 순서대로 앞 절반은 왼쪽, 뒤 절반은 오른쪽. 한쪽을 펼쳐도 옆 칸은 움직이지 않는다. 640px 아래는 한 칸.
// - 접어도 저장하지 않은 글은 남는다(펼친 칸을 숨기기만 한다).
// - 실패하면 그 줄에 한국어 한 문장. 빨간색은 쓰지 않는다.

import { useId, useState, useTransition } from "react";
import { formatDate } from "@/lib/shared/date-format";
import { saveRecipientInfoAction } from "../_lib/actions";
import { MEMO_MAX, NAME_MAX, splitColumns, type Recipient } from "../_lib/recipients";
import { RecipientDeleteButton, RecipientSwitch } from "./recipient-actions";

export function RecipientList({ recipients }: { recipients: Recipient[] }) {
  if (recipients.length === 0) return <p className="rounded-lg border border-line bg-white px-4 py-10 text-center text-body text-ink">등록된 받는 사람이 없습니다.</p>;
  const columns = splitColumns(recipients);
  return (
    <div className={`overflow-hidden rounded-lg border border-line bg-white ${columns.length > 1 ? "grid min-[640px]:grid-cols-2" : ""}`}>
      {columns.map((column, i) => (
        <ul key={i} aria-label="알림 받는 사람" className={`min-w-0 ${i === 1 ? "min-[640px]:border-l min-[640px]:border-line" : ""}`}>
          {column.map((r) => (
            <RecipientRow key={r.id} r={r} />
          ))}
        </ul>
      ))}
    </div>
  );
}

function RecipientRow({ r }: { r: Recipient }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(""); // 스위치 저장 실패
  const id = useId();
  const title = r.label || r.email;
  return (
    <li className={`border-b border-line-soft last:border-b-0 min-[640px]:last:border-b ${open ? "bg-[#f6f8fc]" : ""}`}>
      <div className="flex min-h-[50px] items-center gap-3 px-4 py-1.5">
        <RecipientSwitch id={r.id} name={title} enabled={r.enabled} onError={setError} />
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          title={open ? "접기" : "자세히 보기"}
          className="group flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span className={`max-w-full truncate text-body font-semibold group-hover:text-brand-navy ${r.enabled ? "text-ink" : "text-faint"}`}>{title}</span>
            {r.label && <span className={`max-w-full truncate text-sub ${r.enabled ? "text-muted" : "text-faint"}`}>{r.email}</span>}
          </span>
          {r.memo && <span className="flex-none text-sub text-muted">메모 있음</span>}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none text-muted transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      {error && (
        <p role="status" className="px-4 pb-2 text-body font-semibold text-brand-navy">
          {error}
        </p>
      )}
      <div id={id} hidden={!open}>
        <RecipientPanel r={r} name={title} />
      </div>
    </li>
  );
}

const BOX = "rounded-xl border border-line bg-white";
const INPUT = "w-full rounded-md border border-line bg-white px-3 py-1.5 text-body text-ink outline-none focus:border-brand-sky";

/** 펼친 칸: 메일 주소·받기·추가한 날짜 / 이름·메모 / [삭제]와 [저장] */
function RecipientPanel({ r, name }: { r: Recipient; name: string }) {
  const [label, setLabel] = useState(r.label);
  const [memo, setMemo] = useState(r.memo ?? "");
  const [result, setResult] = useState("");
  const [pending, start] = useTransition();
  const id = useId();
  const cell = (title: string, value: string) => (
    <div className="min-w-0 px-4 py-2.5">
      <dt className="text-sub text-muted">{title}</dt>
      <dd className="mt-0.5 text-body font-semibold [overflow-wrap:anywhere] text-ink tabular-nums">{value}</dd>
    </div>
  );
  return (
    <form
      className="grid gap-2.5 px-4 pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        setResult("");
        start(async () => {
          const saved = await saveRecipientInfoAction(r.id, label, r.memo == null ? null : memo);
          setResult(saved.message);
        });
      }}
    >
      <dl className={`${BOX} grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] divide-x divide-line-soft max-[560px]:grid-cols-1 max-[560px]:divide-x-0 max-[560px]:divide-y`}>
        {cell("메일 주소", r.email)}
        {cell("받기", r.enabled ? "켜짐" : "꺼짐")}
        {cell("추가한 날짜", formatDate(r.createdAt))}
      </dl>
      <div className={`${BOX} divide-y divide-line-soft px-4`}>
        <div className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-2 py-3">
          <label htmlFor={`${id}-name`} className="text-sub text-muted">
            이름
          </label>
          <input
            id={`${id}-name`}
            value={label}
            maxLength={NAME_MAX}
            autoComplete="off"
            onChange={(e) => {
              setLabel(e.target.value);
              setResult("");
            }}
            className={INPUT}
          />
        </div>
        {/* 메모 칸이 아직 없는 DB(표 파일 반영 전)에서는 이름만 */}
        {r.memo != null && (
          <div className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-x-2 py-3">
            <label htmlFor={`${id}-memo`} className="pt-1.5 text-sub text-muted">
              메모
            </label>
            <textarea
              id={`${id}-memo`}
              value={memo}
              maxLength={MEMO_MAX}
              rows={2}
              onChange={(e) => {
                setMemo(e.target.value);
                setResult("");
              }}
              className={`${INPUT} block resize-y`}
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RecipientDeleteButton id={r.id} name={name} />
        <span className="ml-auto flex items-center gap-2">
          <span role="status" className="text-body text-brand-navy">
            {result}
          </span>
          <button type="submit" disabled={pending} className="cursor-pointer rounded-md bg-brand-navy px-3 py-1.5 text-body font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-60">
            {pending ? "저장 중" : "저장"}
          </button>
        </span>
      </div>
    </form>
  );
}
