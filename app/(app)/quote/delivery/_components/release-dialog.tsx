"use client";

// 출고지시서 보내기 창: [인쇄 · 팩스]와 [이메일 보내기]를 한 곳에서.
// 팩스는 회사 자리마다 연결된 복합기 팩스 프린터로 보낸다 (인쇄 창에서 팩스 프린터를 고름 · 0원).
// 메일은 공용 발송 어댑터로 보낸다. REAL_SEND_ENABLED=true 가 아니면 모의 발송.
// 받는 메일 주소는 이 브라우저에 기억해 다음에 그대로 채운다.

import { useEffect, useState } from "react";
import { btn, input } from "./ui";

const MAIL_KEY = "delivery.releaseMail";

export function ReleaseDialog({
  title = "출고지시서 보내기",
  summary,
  trips = 0,
  realSend,
  mailFrom,
  top,
  onExcel,
  excelBusy = false,
  excelEmpty = false,
  onPrint,
  onMail,
  onClose,
}: {
  /** 제목 아래 칸 (배차 이력: 날짜 · 기간 고르기) */
  top?: React.ReactNode;
  /** 있으면 맨 위에 [엑셀 받기] (배차 이력) */
  onExcel?: () => void;
  excelBusy?: boolean;
  /** 고른 기간에 줄이 없음: 엑셀 칸은 보이되 버튼만 막음 */
  excelEmpty?: boolean;
  /** 창 제목 (배차 이력에서도 씀) */
  title?: string;
  /** 제목 아래 한 줄. 없으면 '운행 n개 · n장' */
  summary?: string;
  /** 보낼 운행 수 (운행마다 한 장) */
  trips?: number;
  realSend: boolean;
  /** 보내는 메일 계정 (공용 메일 설정). 없으면 null */
  mailFrom: string | null;
  onPrint: () => void;
  onMail: (to: string) => Promise<{ ok: true; simulated: boolean } | { ok: false; error: string }>;
  onClose: () => void;
}) {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    // 처음 열 때 지난번 주소를 채운다 (localStorage 는 브라우저에서만 읽힘)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTo(window.localStorage.getItem(MAIL_KEY) ?? "");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send() {
    const addr = to.trim();
    if (!addr) return setSaid({ ok: false, text: "받는 메일 주소를 적어 주세요." });
    setBusy(true);
    setSaid(null);
    try {
      const r = await onMail(addr);
      if (r.ok) {
        window.localStorage.setItem(MAIL_KEY, addr);
        setSaid({ ok: true, text: r.simulated ? `모의 발송: 실제로 보내지 않았어요 (${addr})` : `${addr} 로 보냈어요` });
      } else setSaid({ ok: false, text: r.error });
    } catch (e) {
      setSaid({ ok: false, text: e instanceof Error ? e.message : "메일을 보내지 못했습니다" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start">
          <div>
            <h2 className="text-[17px] font-bold text-ink">{title}</h2>
            <p className="mt-0.5 text-[13px] text-muted">{summary ?? `운행 ${trips}개 · ${trips}장`}</p>
          </div>
          <button type="button" className="-mr-1 ml-auto rounded-md px-2 text-[22px] leading-none text-muted hover:bg-canvas hover:text-ink" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        {top}
        {/* 엑셀 (배차 이력) */}
        {onExcel && (
          <div className="mb-3 flex items-center gap-3 rounded-xl border border-line px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <b className="text-[14.5px] text-ink">엑셀</b>
              <p className="mt-0.5 text-[12.5px] text-muted">{excelEmpty ? "이 기간에는 끝난 배송이 없어요" : "회사 배차 현황 양식으로 받아요"}</p>
            </div>
            <button type="button" className={`${btn.primary} w-[96px] shrink-0 justify-center`} disabled={excelBusy || excelEmpty} onClick={onExcel}>
              {excelBusy ? "만드는 중…" : "엑셀 받기"}
            </button>
          </div>
        )}
        {/* 인쇄 · 팩스 */}
        <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <b className="text-[14.5px] text-ink">인쇄 · 팩스</b>
            <p className="mt-0.5 text-[12.5px] text-muted">팩스 프린터를 고르면 팩스로 가요</p>
          </div>
          <button type="button" className={`${btn.primary} w-[96px] shrink-0 justify-center`} onClick={onPrint}>
            인쇄하기
          </button>
        </div>

        {/* 이메일 */}
        <div className="mt-3 rounded-xl border border-line px-4 py-3.5">
          <div className="flex items-baseline gap-2">
            <b className="text-[14.5px] text-ink">이메일</b>
            <span className="min-w-0 truncate text-[12.5px] text-muted" title="보내는 메일 (공용 메일 설정)">
              {mailFrom ? `${mailFrom} 에서 보냄` : "보내는 메일 설정 안 됨"}
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="email"
              className={`${input} min-w-0 flex-1`}
              value={to}
              placeholder="받는 메일 주소"
              aria-label="받는 메일"
              title="한 번 보낸 주소는 다음에 그대로 채워져요"
              onChange={(e) => setTo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !busy && void send()}
            />
            <button type="button" className={`${btn.primary} w-[96px] shrink-0 justify-center`} disabled={busy} onClick={() => void send()} title={realSend ? undefined : "모의 발송: 실제로 보내지 않아요"}>
              {busy ? "보내는 중…" : "보내기"}
            </button>
          </div>
          {said && <p className={`mt-2 text-[12.5px] font-semibold ${said.ok ? "text-[#1e7a3c]" : "text-[#b42318]"}`}>{said.text}</p>}
        </div>
      </div>
    </div>
  );
}
