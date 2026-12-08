"use client";

// 배차 결과 제목 줄 오른쪽의 다음 할 일 버튼 하나: [남은 노선 확정하기] → [카톡 링크 · 출고지시서 →] → [관리자 모드 열기 →].
// (예전의 '배차 확정 → 기사에게 보냄 → 관리자 모드' 진행 줄은 뺐다. 확정·보냄은 노선 카드에 보인다)

import Link from "next/link";
import type { Progress } from "../_lib/send-progress";
import { btn } from "./ui";

export function SendAction({
  progress,
  sending,
  adminHref,
  onLockAll,
  onSend,
}: {
  progress: Progress;
  sending: boolean;
  adminHref: string;
  onLockAll: () => void;
  onSend: () => void;
}) {
  const { total, locked, sent, changed } = progress;
  if (locked < total) {
    return (
      <button type="button" className={btn.primary} onClick={onLockAll}>
        남은 운행 확정하기 ({total - locked}개)
      </button>
    );
  }
  if (sent < total) {
    return (
      <button type="button" className={btn.primary} onClick={onSend} disabled={sending}>
        {sending ? "보내는 중…" : changed && sent + changed === total ? "기사님 화면 업데이트 →" : "카톡 링크 · 출고지시서 →"}
      </button>
    );
  }
  return (
    <Link href={adminHref} className={btn.primary}>
      관리자 모드 열기 →
    </Link>
  );
}
