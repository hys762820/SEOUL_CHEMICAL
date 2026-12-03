"use client";

// 견적서를 거래처에 보냈는지(견적서 발송), 거래처가 발주했는지(발주 확정) 체크하는 칸.
// 입력 화면은 ProgressChecks, 저장한 접수(이력, 상세, 견적서)는 바로 저장하는 SavedProgress 를 쓴다.
//
// 이력관리 목록(sweep)에서는 체크 칸을 누른 채 위아래로 끌면 같은 열(견적끼리, 발주끼리)의 여러 줄이
// 한꺼번에 골라진다. 손을 떼면 한 번 확인하고 모두 같은 값으로 저장한다(bulkProgressAction).
//
// 이력관리의 '선택'으로 고른 줄에 '견적·발주 체크/해제'를 누르면 바로 저장하지 않고 해 둔다(staged).
// 일괄 해제는 누른 칸만 푼다(견적 해제는 발주를 그대로 둔다).
// '저장'을 눌러야 저장되고, '선택 취소'를 누르면 체크해 둔 것이 풀린다.

import { useOptimistic, useSyncExternalStore, useTransition } from "react";
import { bulkProgressAction, changeProgressAction } from "../_lib/history-actions";
import { PROGRESS_CHANGES, PROGRESS_LABEL, type ProgressChange } from "../_lib/progress";

type Progress = { isQuoted: boolean; isOrdered: boolean };
type Kind = "quoted" | "ordered";

type Look = {
  /** 여러 접수가 함께 보일 때 화면 낭독기에 알려 줄 접수 이름 */
  subject?: string;
  /** 좁은 표 칸에서는 이름을 줄여 한 줄에 놓는다. */
  compact?: boolean;
};

/** 끌어서 여러 줄을 고르는 데 쓰는 칸별 동작 */
type SweepHandlers = {
  onDown: (kind: Kind, checked: boolean) => void;
  onEnter: (kind: Kind, checked: boolean) => void;
};

export function ProgressChecks({
  isQuoted,
  isOrdered,
  onChange,
  disabled = false,
  subject,
  compact = false,
  sweep,
  marked,
}: Progress &
  Look & {
    onChange: (change: ProgressChange) => void;
    disabled?: boolean;
    sweep?: SweepHandlers;
    /** 끌어서 고른 칸이나 체크해 둔(저장 전) 칸. 파란 테두리로 보여 준다. */
    marked?: Record<Kind, boolean>;
  }) {
  const box = (kind: Kind, checked: boolean, on: ProgressChange, off: ProgressChange) => {
    const label = PROGRESS_LABEL[kind];
    return (
      <label
        title={sweep ? `${label.help} 누른 채 위아래로 끌면 여러 줄을 한꺼번에 바꿉니다.` : label.help}
        className={`flex cursor-pointer items-center gap-1.5 rounded font-semibold whitespace-nowrap text-ink ${
          marked?.[kind] ? "bg-brand-sky-pale ring-2 ring-brand-sky" : ""
        }`}
        onPointerDown={sweep && !disabled ? (e) => e.button === 0 && e.pointerType === "mouse" && sweep.onDown(kind, checked) : undefined}
        onPointerEnter={sweep ? () => sweep.onEnter(kind, checked) : undefined}
        // 여러 줄을 끌어 고른 뒤에는 손을 뗀 칸이 따로 바뀌지 않게 한다.
        onClickCapture={sweep ? (e) => suppressClick && e.preventDefault() : undefined}
      >
        <input
          type="checkbox"
          className="size-4 flex-none cursor-pointer accent-brand-navy disabled:cursor-default disabled:opacity-100"
          checked={checked}
          disabled={disabled}
          aria-label={subject ? `${subject} ${label.name}` : label.name}
          onChange={(e) => onChange(e.target.checked ? on : off)}
        />
        {compact ? label.short : label.name}
      </label>
    );
  };

  return (
    <span className={compact ? "inline-flex items-center gap-x-2 text-[12px] leading-[20px]" : "inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]"}>
      {box("quoted", isQuoted, "sent", "unsent")}
      {box("ordered", isOrdered, "ordered", "unordered")}
    </span>
  );
}

// ---- 끌어서 여러 줄 고르기 ----

/** 끄는 중(picking) 또는 저장 중(saving)인 줄들. 한 화면에 하나뿐이다. */
type Sweep = { kind: Kind; on: boolean; ids: Map<number, string>; saving: boolean };
let sweep: Sweep | null = null;
/** 끌어서 고른 뒤 따라오는 클릭 한 번을 막는다. */
let suppressClick = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const changeOf = (kind: Kind, on: boolean): ProgressChange => (kind === "quoted" ? (on ? "sent" : "unsent") : on ? "ordered" : "unordered");

function startSweep(id: number, quoteNo: string, kind: Kind, checked: boolean) {
  if (sweep?.saving) return;
  sweep = { kind, on: !checked, ids: new Map([[id, quoteNo]]), saving: false };
  // 끄는 동안 글자가 파랗게 잡히지 않게 한다.
  document.body.style.userSelect = "none";
  window.addEventListener("pointerup", finishSweep, { once: true });
  emit();
}

function enterSweep(id: number, quoteNo: string, kind: Kind, checked: boolean) {
  if (!sweep || sweep.saving || sweep.kind !== kind || sweep.ids.has(id) || checked === sweep.on) return;
  sweep.ids.set(id, quoteNo);
  emit();
}

function finishSweep() {
  document.body.style.userSelect = "";
  const current = sweep;
  if (!current || current.saving) return;
  // 한 칸만 눌렀으면 보통 클릭으로 처리한다.
  if (current.ids.size < 2) {
    sweep = null;
    emit();
    return;
  }
  suppressClick = true;
  setTimeout(() => (suppressClick = false), 0);
  const change = changeOf(current.kind, current.on);
  const numbers = [...current.ids.values()];
  const list = numbers.slice(0, 8).join(", ") + (numbers.length > 8 ? ` 외 ${numbers.length - 8}건` : "");
  // 확인 창은 손을 뗀 뒤에 띄운다.
  setTimeout(async () => {
    if (!window.confirm(`${numbers.length}건을 한꺼번에 바꿉니다.\n${list}\n\n${PROGRESS_CHANGES[change].confirm}`)) {
      sweep = null;
      emit();
      return;
    }
    current.saving = true;
    emit();
    try {
      const result = await bulkProgressAction([...current.ids.keys()], change);
      if (!result.ok) window.alert(result.message);
    } catch {
      window.alert("저장 요청에 실패했습니다.");
    }
    sweep = null;
    emit();
  }, 0);
}

// ---- 고른 줄에 체크·해제해 두기(저장 전) ----

/**
 * 해 둔 값. 누른 단추의 칸만 바꾼다(견적 해제는 견적만, 발주 해제는 발주만).
 * 발주 체크만은 견적도 함께 체크한다(implied). 그 뒤 발주를 다시 해제하면 함께 체크한 견적도 원래대로 돌린다.
 */
type StagedSet = { quoted?: boolean; ordered?: boolean; implied?: boolean };
/** 해 둔 줄: 접수 번호 → [견적번호, 바꿀 값] */
let staged = new Map<number, [string, StagedSet]>();
let stagedSaving = false;

function setStaged(next: Map<number, [string, StagedSet]>) {
  staged = next;
  emit();
}

/** 고른 줄에 '견적'이나 '발주'를 체크(on)·해제해 둔다. 같은 칸을 여러 번 누르면 나중 것이 남는다. */
export function stageProgress(rows: [number, string][], kind: Kind, on: boolean) {
  if (stagedSaving) return;
  const next = new Map(staged);
  for (const [id, quoteNo] of rows) {
    const prev = next.get(id)?.[1] ?? {};
    let set: StagedSet;
    if (kind === "quoted") set = { ...prev, quoted: on, implied: false };
    else if (on) set = prev.quoted === undefined || prev.implied ? { ...prev, ordered: true, quoted: true, implied: true } : { ...prev, ordered: true, quoted: true };
    else set = prev.implied ? { ordered: false } : { ...prev, ordered: false };
    next.set(id, [quoteNo, set]);
  }
  setStaged(next);
}

/** 체크해 둔 것을 모두 푼다(저장하지 않음). */
export function clearStaged() {
  if (!stagedSaving && staged.size) setStaged(new Map());
}

/** 체크해 둔 줄 수와 저장 중인지 */
export function useStaged(): { count: number; saving: boolean } {
  const key = useSyncExternalStore(
    subscribe,
    () => `${staged.size}:${stagedSaving}`,
    () => "0:false",
  );
  const [count, saving] = key.split(":");
  return { count: Number(count), saving: saving === "true" };
}

/** 체크해 둔 줄의 견적번호(확인 창에 보여 준다) */
export function stagedNames(): string[] {
  return [...staged.values()].map(([quoteNo]) => quoteNo);
}

/** 해 둔 값을 저장할 동작으로 바꾼다. 발주를 먼저, 견적을 나중에 기록해 누른 값 그대로 남게 한다. */
function changesOf(set: StagedSet): ProgressChange[] {
  const list: ProgressChange[] = [];
  if (set.ordered !== undefined) list.push(set.ordered ? "ordered" : "unordered");
  if (set.quoted !== undefined && !(set.ordered && set.quoted)) list.push(set.quoted ? "sent" : "unquoted");
  return list;
}

/** 체크해 둔 것을 저장한다. 실패하면 알림 문구를 돌려준다. */
export async function saveStaged(): Promise<string> {
  if (stagedSaving || staged.size === 0) return "";
  stagedSaving = true;
  emit();
  const groups = new Map<ProgressChange, number[]>();
  for (const [id, [, set]] of staged) for (const change of changesOf(set)) groups.set(change, [...(groups.get(change) ?? []), id]);
  let message = "";
  try {
    for (const change of ["ordered", "unordered", "sent", "unquoted"] as const) {
      const ids = groups.get(change);
      if (!ids?.length) continue;
      const result = await bulkProgressAction(ids, change);
      if (!result.ok) {
        message = result.message;
        break;
      }
    }
  } catch {
    message = "저장 요청에 실패했습니다.";
  }
  stagedSaving = false;
  setStaged(new Map());
  return message;
}

const flag = (value: boolean | undefined) => (value === undefined ? "" : value ? "1" : "0");

/** 이 줄에 해 둔 값("견적,발주:저장중", 없으면 "") */
function useStagedState(id: number): string {
  return useSyncExternalStore(
    subscribe,
    () => {
      const set = staged.get(id)?.[1];
      return set ? `${flag(set.quoted)},${flag(set.ordered)}:${stagedSaving}` : "";
    },
    () => "",
  );
}

/** 이 줄이 끌어서 고른 줄인지, 저장 중이면 보여 줄 값 */
function useSweepState(id: number): string {
  return useSyncExternalStore(
    subscribe,
    () => (sweep?.ids.has(id) ? `${sweep.kind}:${sweep.on}:${sweep.saving}` : ""),
    () => "",
  );
}

/**
 * 저장한 접수의 체크. 한 번 확인한 뒤 바로 저장한다.
 * sweep 이면(이력관리 목록) 끌어서 여러 줄을 한꺼번에 바꿀 수 있다.
 */
export function SavedProgress({
  receiptId,
  quoteNo,
  isQuoted,
  isOrdered,
  compact,
  sweep: canSweep = false,
}: Progress & { receiptId: number; quoteNo: string; compact?: boolean; sweep?: boolean }) {
  const [saving, startSaving] = useTransition();
  // 저장하는 동안에도 누른 모습이 보이게 한다. 실패하면 원래 값으로 돌아간다.
  const [shown, setShown] = useOptimistic<Progress>({ isQuoted, isOrdered });
  const state = useSweepState(receiptId);
  const [kind, on, bulkSaving] = state ? (state.split(":") as [Kind, string, string]) : [];
  const [stagedFlags, stagedBusy] = useStagedState(receiptId).split(":");
  const stagedChange = Boolean(stagedFlags);

  function change(next: ProgressChange) {
    const { set, confirm } = PROGRESS_CHANGES[next];
    if (saving || !window.confirm(`견적번호 ${quoteNo}\n${confirm}`)) return;
    startSaving(async () => {
      setShown({ isQuoted: set.is_quoted ?? isQuoted, isOrdered: set.is_ordered ?? isOrdered });
      try {
        const result = await changeProgressAction(receiptId, next);
        if (!result.ok) window.alert(result.message);
      } catch {
        window.alert("저장 요청에 실패했습니다.");
      }
    });
  }

  // 여러 줄을 저장하는 동안에는 바뀔 값을 미리 보여 준다.
  let view = shown;
  if (kind && bulkSaving === "true") {
    const { set } = PROGRESS_CHANGES[changeOf(kind, on === "true")];
    view = { isQuoted: set.is_quoted ?? shown.isQuoted, isOrdered: set.is_ordered ?? shown.isOrdered };
  }
  // 체크해 둔(아직 저장하지 않은) 값은 파란 테두리로 보여 준다.
  const marked = { quoted: kind === "quoted", ordered: kind === "ordered" };
  if (stagedChange) {
    const [q, o] = stagedFlags.split(",");
    const next = { isQuoted: q ? q === "1" : view.isQuoted, isOrdered: o ? o === "1" : view.isOrdered };
    marked.quoted ||= next.isQuoted !== view.isQuoted;
    marked.ordered ||= next.isOrdered !== view.isOrdered;
    view = next;
  }

  return (
    <ProgressChecks
      {...view}
      compact={compact}
      subject={quoteNo}
      disabled={saving || bulkSaving === "true" || stagedBusy === "true"}
      // 체크해 둔(저장 전) 줄은 '저장'이나 '선택 취소'로만 바뀐다. 흐리게 보이지 않게 칸은 막지 않는다.
      onChange={stagedChange ? () => {} : change}
      marked={marked}
      sweep={
        canSweep
          ? {
              onDown: (k, checked) => startSweep(receiptId, quoteNo, k, checked),
              onEnter: (k, checked) => enterSweep(receiptId, quoteNo, k, checked),
            }
          : undefined
      }
    />
  );
}
