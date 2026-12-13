"use client";

// 견적서 문서와 내보내기(PDF·인쇄). 입력 화면의 미리보기, 접수 상세, 견적서 화면이 함께 쓴다.
// 양식은 회사 견적서의 필수 항목을 따른다: 로고, 견적번호, 받는 곳, 공급자(대표자 직인), 견적명, 합계금액,
// 품목별 공급가액·세액·합계, 발주 회신 안내, 견적조건, 비고(입금계좌), 견적 담당자, 유효기간.

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  FONT_CSS,
  TEMP_NOTICE,
  VAT_LABEL,
  ownConditionLines,
  templateConditionLines,
  estimateRows,
  estimateTotals,
  koreanDate,
  bankRows,
  remarkLines,
  placedStamps,
  sealInline,
  supplierRows,
  type Estimate,
  type EstimateLine,
  type EstimateTemplate,
  type Stamp,
  type VatMode,
} from "../_lib/estimate";
import { jpegToPdf } from "../_lib/pdf";
import { ComparisonBody } from "./estimate-compare";
import { buttonClass, headPrimaryButtonClass, primaryButtonClass } from "./fields";
import { Modal } from "./modal";
import { snapshot } from "./snapshot";

export const won = (value: number) => value.toLocaleString("ko-KR");
const LOGO_SRC = "/brand/seoul-chemical-color.svg";

const fileNameOf = (estimate: Estimate) =>
  `견적서_${estimate.number || estimate.recipient.name || estimate.date}`.replace(/[\\/:*?"<>|]/g, "_");

function saveFile(bytes: Uint8Array<ArrayBuffer>, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 견적서를 PDF 파일로 바로 내려받는다(인쇄 창 없이). 화면 밖에 견적서를 그려 그림으로 뜬 뒤 A4 한 쪽에 넣는다.
 * 돌려받은 portal 을 화면 어딘가에 넣어 둔다.
 */
export function usePdfEstimate(estimate: Estimate, template: EstimateTemplate) {
  const [rendering, setRendering] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  async function savePdf() {
    if (rendering) return;
    flushSync(() => setRendering(true));
    try {
      const node = box.current;
      if (!node) throw new Error();
      const canvas = await snapshot(node);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error();
      saveFile(jpegToPdf(new Uint8Array(await blob.arrayBuffer()), canvas.width, canvas.height), `${fileNameOf(estimate)}.pdf`, "application/pdf");
    } catch {
      window.alert("PDF 파일을 만들지 못했습니다. 저장 메뉴의 '인쇄'에서 'PDF로 저장'을 골라 주세요.");
    } finally {
      setRendering(false);
    }
  }

  const portal =
    rendering &&
    createPortal(
      // 화면 밖에 실제 크기로 그린다.
      <div aria-hidden className="pointer-events-none fixed top-0 left-[-10000px]">
        <div ref={box} className="w-[820px] bg-white p-5 font-pretendard text-ink">
          <EstimateDocument estimate={estimate} template={template} />
        </div>
      </div>,
      document.body,
    );

  return { savePdf, busy: rendering, portal };
}

/**
 * 인쇄할 때는 body 에 붙인 견적서만 남긴다. A4 한 장(210×297mm)에 위·아래·양옆 여백 15mm 를 두고 위에서부터 놓는다(가로는 가운데).
 * 넘치지 않게 print() 에서 크기(zoom)를 맞춘다. 종이 여백을 0으로 두어 브라우저 머리글·바닥글(주소, 날짜)도 나오지 않는다.
 * 화면에서는 보이지 않는 곳에 그려 두고 높이를 잰다.
 */
const PRINT_CSS = `
.quote-print-root { position: fixed; top: 0; left: -10000px; visibility: hidden; }
@media print {
  @page { size: A4; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(.quote-print-root) { display: none !important; }
  .quote-print-root {
    position: static !important; visibility: visible !important; display: flex !important;
    align-items: flex-start; justify-content: center; box-sizing: border-box;
    width: 210mm; height: 296mm; padding: 15mm; overflow: hidden;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
}`;
/** 견적서를 그리는 너비(px) */
const PRINT_WIDTH = 780;
/** A4 에서 여백 15mm 를 뺀 자리(px, 96dpi): 180×266mm */
const PRINT_AREA = { width: 680, height: 1005 };

/** 견적서를 PDF 로 저장(인쇄)한다. 돌려받은 portal 을 화면 어딘가에 넣어 둔다. */
export function usePrintEstimate(estimate: Estimate, template: EstimateTemplate) {
  const [printing, setPrinting] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  function print() {
    flushSync(() => setPrinting(true));
    // 종이 한 장에 다 들어가게 줄인다(너비는 늘 조금 줄고, 품목이 많아 길면 더 줄인다).
    const node = page.current;
    if (node) {
      node.style.zoom = "1";
      const height = node.offsetHeight || PRINT_AREA.height;
      node.style.zoom = String(Math.min(PRINT_AREA.width / PRINT_WIDTH, PRINT_AREA.height / height));
    }
    // PDF 로 저장할 때 파일 이름이 되도록 잠시 제목을 바꾼다.
    const title = document.title;
    document.title = fileNameOf(estimate);
    window.addEventListener(
      "afterprint",
      () => {
        document.title = title;
        setPrinting(false);
      },
      { once: true },
    );
    window.print();
  }

  const portal =
    printing &&
    createPortal(
      <div className="quote-print-root bg-white font-pretendard text-ink">
        <style>{PRINT_CSS}</style>
        <div ref={page} style={{ width: PRINT_WIDTH }}>
          <EstimateDocument estimate={estimate} template={template} />
        </div>
      </div>,
      document.body,
    );

  return { print, portal };
}

/**
 * FAX 보내기(2026-12-07 회사 피드백: 견적서를 클릭 몇 번으로 팩스로).
 * 지금은 회사 복합기의 PC-FAX(프린터처럼 설치된 FAX 드라이버)로 보낸다. 웹 화면이 그 프로그램을 직접 누를 수는 없어서:
 *   버튼 → 받는 팩스번호 확인(고칠 수 있음) → [인쇄 창 열기 · 번호 복사] → 인쇄 창에서 FAX 프린터를 고르고 번호를 붙여 넣어 보낸다.
 * 앱이 직접 보내지 않으므로 '모의 발송' 규칙 대상이 아니다(직원이 복합기로 보낸다).
 * 공용 팩스 발송(lib/adapters/sender, 기상 담당)에 PDF 첨부가 생기면, 이 버튼이 접수의 팩스번호로 바로 보내도록 바꾼다(quote.md).
 */
export function FaxButton({
  fax,
  onPrint,
  onPdf,
  pdfBusy = false,
  disabled = false,
  small = true,
}: {
  fax: string;
  /** 인쇄 창 열기(FAX 프린터 · 일반 인쇄 모두) */
  onPrint: () => void;
  /** 있으면 버튼 오른쪽 ▾ 에 'PDF로 내려받기 · 인쇄'를 둔다(내려받기 버튼을 따로 두지 않게 합침, 2026-12-07 담당자 요청) */
  onPdf?: () => void;
  pdfBusy?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);
  const [number, setNumber] = useState(fax);
  const [copied, setCopied] = useState(false);
  const digits = number.replace(/[^\d]/g, "");

  async function copy(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(number.trim());
      setCopied(true);
      return true;
    } catch {
      return false;
    }
  }

  const base = small ? headPrimaryButtonClass : primaryButtonClass;
  const item = (label: string, run: () => void) => (
    <button
      type="button"
      role="menuitem"
      className="flex h-10 w-full cursor-pointer items-center rounded-md px-3 text-left text-body font-bold text-ink hover:bg-brand-sky-pale focus-visible:outline-2 focus-visible:outline-brand-sky"
      onClick={() => {
        setMenu(false);
        run();
      }}
    >
      {label}
    </button>
  );
  return (
    <>
      {/* 한 덩어리 버튼: 왼쪽 FAX 보내기, 오른쪽 ▾ 내려받기 메뉴 */}
      <div ref={box} className="relative inline-flex">
        <button
          type="button"
          disabled={disabled || pdfBusy}
          className={`${base} ${onPdf ? "rounded-r-none" : ""}`}
          onClick={() => {
            setNumber(fax);
            setCopied(false);
            setOpen(true);
          }}
        >
          <FaxIcon /> {pdfBusy ? "만드는 중…" : "FAX 보내기"}
        </button>
        {onPdf && (
          <>
            <button
              type="button"
              aria-label="내려받기 메뉴(PDF · 인쇄)"
              title="PDF로 내려받기 · 인쇄"
              aria-haspopup="menu"
              aria-expanded={menu}
              disabled={disabled || pdfBusy}
              className={`${base} -ml-px rounded-l-none border-l-white/30 !px-2`}
              onClick={() => setMenu(!menu)}
            >
              <span aria-hidden>▾</span>
            </button>
            {menu && (
              <div role="menu" className="absolute top-full right-0 z-30 mt-1 w-48 rounded-lg border border-line bg-white p-1 shadow-[0_8px_24px_rgba(20,40,80,0.16)]">
                {item("PDF로 내려받기 (.pdf)", onPdf)}
                {item("인쇄", onPrint)}
              </div>
            )}
          </>
        )}
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="FAX 보내기"
        description="회사 복합기의 PC-FAX로 보냅니다. 인쇄 창에서 FAX 프린터를 고르면 됩니다."
        footer={
          <>
            <button type="button" className={buttonClass} onClick={() => setOpen(false)}>
              취소
            </button>
            <button
              type="button"
              className={primaryButtonClass}
              onClick={async () => {
                if (digits.length >= 7) await copy();
                setOpen(false);
                // 창이 닫힌 뒤 인쇄 창을 연다(창이 인쇄에 같이 찍히지 않게).
                setTimeout(onPrint, 50);
              }}
            >
              {digits.length >= 7 ? "번호 복사하고 인쇄 창 열기" : "인쇄 창 열기"}
            </button>
          </>
        }
      >
        <label className="block">
          <span className="mb-1 block text-sub font-semibold text-muted">받는 곳 팩스번호</span>
          <span className="flex gap-2">
            <input
              className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-card font-bold tracking-[0.02em] text-ink tabular-nums focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky"
              inputMode="tel"
              value={number}
              placeholder="예: 02-000-0000"
              onChange={(e) => {
                setNumber(e.target.value);
                setCopied(false);
              }}
            />
            <button type="button" className={buttonClass} disabled={digits.length < 7} onClick={() => void copy()}>
              {copied ? "복사함" : "번호 복사"}
            </button>
          </span>
        </label>
        {digits.length < 7 && (
          <p className={`mt-1.5 ${NOTICE_ERROR}`}>
            <WarnIcon />
            <span>팩스번호가 없습니다. 접수의 팩스 칸을 채우거나 여기에 적어 주세요.</span>
          </p>
        )}
        <ol className="mt-4 grid gap-1.5 rounded-lg bg-[#f6f8fb] px-4 py-3 text-body text-ink">
          <li>
            <b className="text-brand-navy">1.</b> 아래 버튼을 누르면 팩스번호가 복사되고 인쇄 창이 열립니다.
          </li>
          <li>
            <b className="text-brand-navy">2.</b> 인쇄 창 <b>대상(프린터)</b>에서 복합기 <b>FAX</b> 프린터를 고릅니다. 크롬은 한 번 고르면 다음부터 기억합니다.
          </li>
          <li>
            <b className="text-brand-navy">3.</b> 인쇄(보내기)를 누르면 뜨는 팩스 창의 받는 번호 칸에 <b>붙여 넣기(Ctrl+V)</b> 하고 보냅니다.
          </li>
        </ol>
        <p className="mt-2 text-sub text-faint">FAX 프린터가 목록에 없으면 복합기 PC-FAX 드라이버가 이 컴퓨터에 설치되어 있는지 확인해 주세요.</p>
      </Modal>
    </>
  );
}

function FaxIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9V3h9l3 3v3" />
      <rect x="3" y="9" width="18" height="9" rx="2" />
      <path d="M7 18v3h10v-3M7 13h4" />
    </svg>
  );
}

/**
 * 견적서를 내보낸 뒤 '견적서 발송'으로 기록할지 묻는 안내.
 * 인쇄 창을 취소했는지, 파일만 받고 보내지 않았는지는 알 수 없으므로 자동으로 체크하지 않고 직원이 고르게 한다.
 */
export function AskSent({ detail, busy = false, onYes, onNo }: { detail: string; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div role="status" className="rounded-lg border border-brand-sky bg-brand-sky-pale px-3 py-2.5 text-body">
      <p className="font-bold text-brand-navy">이 견적서를 거래처에 보냈나요?</p>
      <p className="mt-0.5 break-words text-muted">{detail}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={primaryButtonClass} onClick={onYes}>
          {busy ? "기록하는 중…" : "보냈음, 견적서 발송 체크"}
        </button>
        <button type="button" disabled={busy} className={buttonClass} onClick={onNo}>
          아직 안 보냄
        </button>
      </div>
    </div>
  );
}

// ---------- 문서 ----------

/** 견적서 안에서 바로 고칠 때 쓰는 함수. 없으면 읽기 전용(인쇄용)이다. */
export type EstimateEdit = {
  set: <K extends keyof Estimate>(key: K, value: Estimate[K]) => void;
};

export const amountOf = (text: string) => {
  const n = Number(text.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n <= 2_000_000_000 ? n : 0;
};

/** 문서 속 글처럼 보이는 입력 칸. 마우스를 올리거나 누르면 테두리가 보여 고칠 수 있는 곳임을 알린다. */
export function Inline({
  value,
  onChange,
  label,
  placeholder,
  className = "",
  multiline = false,
  type = "text",
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  type?: string;
}) {
  const look = `w-full min-w-0 rounded-sm border border-dashed border-transparent bg-[#f3f6fb] px-1 py-0.5 text-inherit hover:border-line focus:border-brand-sky focus:bg-white focus:outline-none placeholder:font-normal placeholder:text-faint ${className}`;
  return multiline ? (
    <textarea
      aria-label={label}
      placeholder={placeholder}
      rows={Math.max(2, value.split("\n").length)}
      className={`${look} resize-none leading-[1.6]`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <input aria-label={label} placeholder={placeholder} type={type} className={look} value={value} onChange={(e) => onChange(e.target.value)} />
  );
}

/** 비고 줄 앞에 붙는 기호. 입금계좌 줄과 같은 모양이다. */
const BULLET = "◈ ";

/**
 * 비고 입력 칸. 비어 있는 칸을 누르면 '◈ '로 시작하고, Enter 로 줄을 바꾸면 새 줄도 '◈ '로 시작한다.
 * 기호는 글자일 뿐이라 Backspace 로 지울 수 있다. 기호만 남기고 나가면 비운다.
 */
function BulletArea({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder?: string }) {
  // 칸의 글자를 직접 바꾸고(커서는 넣은 글자 뒤) 같은 값을 알린다. 값이 같으므로 React 가 커서를 옮기지 않는다.
  const insert = (element: HTMLTextAreaElement, text: string) => {
    element.setRangeText(text, element.selectionStart, element.selectionEnd, "end");
    onChange(element.value);
  };
  return (
    <textarea
      aria-label={label}
      placeholder={placeholder}
      rows={Math.max(2, value.split("\n").length)}
      className="w-full min-w-0 resize-none rounded-sm border border-dashed border-transparent bg-[#f3f6fb] px-1 py-0.5 leading-[1.6] text-inherit placeholder:font-normal placeholder:text-faint hover:border-line focus:border-brand-sky focus:bg-white focus:outline-none"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => {
        if (!value) insert(e.currentTarget, BULLET);
      }}
      onBlur={() => {
        if (value.trim() === BULLET.trim()) onChange("");
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
        e.preventDefault();
        insert(e.currentTarget, `\n${BULLET}`);
      }}
    />
  );
}

const line = "border border-[#5b6475]";
const box = `${line} px-2 py-2`;

/** 칸에 연노랑이 아래에서 차오르는 표시(접수 입력 중인 항목이 견적서 어디에 들어가는지 보여 준다). */
const FILL = "bg-[linear-gradient(#fde9a3,#fde9a3)] bg-bottom bg-no-repeat transition-[background-size] duration-300 ease-out";

/**
 * blank: 견적서마다 달라지는 금액 칸(합계금액, 합계 줄)을 비운다. 양식만 보여 줄 때 쓴다.
 * highlight: 칠할 칸 이름들. to.name, info.date|phone|fax, title, grand(합계금액), totals(합계 줄), conditions,
 *   remarks(비고), manager(견적 담당자), row:{줄}(그 줄 전체), row:{줄}:{열}, fee:deliveryFee|truckFee(그 줄 전체), money(공급가액·세액·합계 모든 칸).
 *   주지 않으면(PDF·인쇄 등) 아무것도 칠하지 않는다.
 */
export function EstimateDocument({
  estimate,
  template,
  edit,
  blank = false,
  highlight,
  onMoveStamp,
  onRemoveStamp,
  activeStamp,
}: {
  estimate: Estimate;
  template: EstimateTemplate;
  edit?: EstimateEdit;
  blank?: boolean;
  highlight?: ReadonlySet<string>;
  /** 주면 추가 직인을 끌어 옮길 수 있다('견적서' 메뉴 미리보기). 위치는 견적서 한 장 기준 %다 */
  onMoveStamp?: (id: string, x: number, y: number) => void;
  /** 주면 고른 직인 · 이미지 오른쪽 위에 [×] 가 나와 지운다 */
  onRemoveStamp?: (id: string) => void;
  /** 고르고 있는 직인(테두리로 표시) */
  activeStamp?: string;
}) {
  const page = useRef<HTMLElement>(null);
  const hl = (...keys: string[]) =>
    highlight ? `${FILL} ${keys.some((key) => highlight.has(key)) ? "hl-on bg-[length:100%_100%]" : "bg-[length:100%_0%]"}` : "";
  const layout = template.layout;
  const rows = estimateRows(estimate);
  const totals = estimateTotals(estimate);
  const to = estimate.recipient;
  const setTo = (key: keyof Estimate["recipient"], value: string) => edit?.set("recipient", { ...to, [key]: value });
  const money = (value: number) => (value ? won(value) : "");
  // 양식 문구는 접수에서 온 견적조건 번호 다음부터 이어 매긴다(내용 없는 번호 줄은 뺌)
  const conditions = templateConditionLines(estimate, template);
  const remarks = remarkLines({ ...estimate, remarks: "" }, template);
  const bank = bankRows(template);
  // 머리글 칸(품명, 상호 등)의 굵기는 양식에서 정한다.
  const label = `${line} bg-[#eef3fa] px-2 py-2 text-center ${layout.headerBold ? "font-bold" : "font-normal"}`;
  const suppliers = supplierRows(template);

  // 품목 표의 열. 양식에서 숨긴 열은 빠진다.
  type Column = { key: string; name: string; width: string };
  const columns: Column[] = [
    { key: "product", name: "품명", width: "w-[22%]" },
    ...(layout.columns.spec ? [{ key: "spec", name: "규격(kg)", width: "w-[9%]" }] : []),
    ...(layout.columns.qty ? [{ key: "qty", name: "수량(포)", width: "w-[9%]" }] : []),
    ...(layout.columns.unitPrice ? [{ key: "unitPrice", name: "단가", width: "w-[12%]" }] : []),
    { key: "supply", name: "공급가액", width: "w-[13%]" },
    ...(layout.columns.vat ? [{ key: "vat", name: "세액", width: "w-[11%]" }] : []),
    { key: "total", name: "합계", width: "w-[13%]" },
    ...(layout.columns.note ? [{ key: "note", name: "비고", width: "" }] : []),
  ];
  const span = columns.length;
  const supplyAt = columns.findIndex((c) => c.key === "supply");
  // 아래 '견적조건 | 비고' 표의 가운데 선을 품목 표 '공급가액' 열 왼쪽 선(= 합계 칸 오른쪽 끝)에 맞춘다(2026-12-08 담당자 요청)
  const leftPct = columns.slice(0, supplyAt).reduce((sum, c) => sum + (Number(c.width.match(/(\d+)%/)?.[1]) || 0), 0);

  // 비교견적 양식(c1~c5)은 따로 그린다. 직인 · 이미지는 같은 방식으로 위에 얹는다
  if (layout.design !== "standard") {
    return (
      <article
        ref={page}
        className="relative mx-auto max-w-[780px] leading-[1.5] text-ink tabular-nums"
        style={{ fontFamily: FONT_CSS[layout.font], fontSize: `${layout.fontSize}px`, fontWeight: layout.bodyBold ? 600 : 400 }}
      >
        <ComparisonBody estimate={estimate} template={template} edit={edit} blank={blank} hl={hl} />
        {placedStamps(template).map((stamp) => (
          <StampMark key={stamp.id} stamp={stamp} page={page} active={stamp.id === activeStamp} onMove={onMoveStamp} onRemove={onRemoveStamp} />
        ))}
      </article>
    );
  }

  const infoRows: { key: string; name: string; value: string; onChange?: (v: string) => void; type?: string }[] = [
    { key: "date", name: "날 짜", value: estimate.date, onChange: (v) => edit?.set("date", v), type: "date" },
    ...(!layout.hiddenInfo.includes("phone") ? [{ key: "phone", name: "연락처", value: to.phone, onChange: (v: string) => setTo("phone", v) }] : []),
    ...(!layout.hiddenInfo.includes("fax") ? [{ key: "fax", name: "팩 스", value: to.fax, onChange: (v: string) => setTo("fax", v) }] : []),
    ...layout.extraInfo.map((cell, i) => ({ key: `extra-${i}`, name: cell.label, value: cell.value })),
  ];

  return (
    <article
      ref={page}
      className="relative mx-auto max-w-[780px] leading-[1.5] text-ink tabular-nums"
      style={{ fontFamily: FONT_CSS[layout.font], fontSize: `${layout.fontSize}px`, fontWeight: layout.bodyBold ? 600 : 400 }}
    >
      {/* 머리: 맨 위에 견적번호. 그 아래 왼쪽은 제목·받는 곳, 오른쪽은 공급자(제목 줄부터 시작) */}
      <p className={`${line} w-fit px-3 py-1 font-semibold whitespace-nowrap`}>견적번호 : {estimate.number || "저장 후 부여"}</p>
      <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 min-[600px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] print:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col justify-between gap-5">
          <div className="flex items-center gap-3">
            <h2 className="font-extrabold tracking-[0.35em] whitespace-nowrap" style={{ fontSize: `${layout.titleSize}px` }}>
              견적서
            </h2>
            {/* 회사 로고. 저장소의 브랜드 파일이다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO_SRC} alt="서울케미칼" className="h-10 w-auto" />
          </div>
          {/* 받는 곳과 날짜·연락처·팩스는 한 덩어리로 공급자 표의 아래 끝에 맞춘다(팩스 밑이 비지 않게). */}
          <div>
            {/* '귀하'는 이름 바로 뒤에 한 칸 띄워 붙이고, 둘을 칸 가운데에 둔다. 이름이 길면 줄을 바꾸고, '귀하'는 마지막 줄 끝에 따라간다.
                고칠 때만 입력칸이 남는 너비를 채운다. */}
            {edit ? (
              <div className="flex items-end gap-1.5 border-b-2 border-ink pb-1 text-[1.2em] font-bold">
                <span className={`min-w-0 flex-1 rounded-sm ${hl("to.name")}`}>
                  <Inline label="받는 곳" value={to.name} onChange={(v) => setTo("name", v)} />
                </span>
                <span className="flex-none whitespace-nowrap">귀하</span>
              </div>
            ) : (
              <p className="border-b-2 border-ink pb-1 text-center text-[1.2em] font-bold break-words">
                <span className={`rounded-sm ${hl("to.name")}`}>{to.name}</span>
                <span className="whitespace-nowrap">{" "}귀하</span>
              </p>
            )}
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
            {infoRows.map((row) => (
              <div key={row.key} className="contents">
                <dt className="font-semibold whitespace-nowrap">{row.name} :</dt>
                <dd className={`min-w-0 rounded-sm ${hl(`info.${row.key}`)}`}>
                  {edit && row.onChange ? (
                    <Inline label={row.name} type={row.type} value={row.value} onChange={row.onChange} className={row.type === "date" ? "w-[150px]" : ""} />
                  ) : row.type === "date" ? (
                    koreanDate(row.value)
                  ) : (
                    row.value
                  )}
                </dd>
              </div>
            ))}
            </dl>
          </div>
        </div>

        <table className="w-full table-fixed border-collapse self-start">
          <colgroup>
            <col className="w-8" />
            <col className="w-[92px]" />
            <col />
          </colgroup>
          <tbody>
            {suppliers.map((row, index) => (
              <tr key={row.key}>
                {index === 0 && (
                  <th scope="rowgroup" rowSpan={suppliers.length} className={`${label} px-1 [writing-mode:vertical-rl]`}>
                    공 급 자
                  </th>
                )}
                <th scope="row" className={label}>
                  {row.label}
                </th>
                <td className={`${box} h-[36px] py-1 text-center break-words`}>
                  {row.owner && sealInline(template) ? (
                    // 직인은 자리를 차지하지 않게 띄워 얹는다. 그래서 직인을 넣거나 크기를 바꿔도 칸 높이가 그대로다.
                    // 글자 줄(높이 고정)의 오른쪽에 직인 너비와 틈(4px)만큼 빈 자리를 두어, 이름과 직인이 겹치지 않고
                    // 한 덩어리로 칸 가운데에 온다. 덩어리는 다른 칸 글자와 같은 한 줄 높이다(이름이 없으면 보이지 않는 글자 하나로 줄을 만든다).
                    <span
                      className="relative mx-auto block w-fit whitespace-nowrap"
                      style={{ paddingRight: row.value ? template.sealSize + 4 : template.sealSize }}
                    >
                      {row.value || "​"}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={template.seal}
                        alt="직인"
                        className="pointer-events-none absolute top-1/2 right-0 max-w-none -translate-y-1/2 object-contain mix-blend-multiply"
                        style={{ width: template.sealSize, height: template.sealSize }}
                      />
                    </span>
                  ) : (
                    row.value
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 견적명, 합계금액 */}
      <table className="mt-8 w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[120px]" />
          <col />
        </colgroup>
        <tbody>
          <tr>
            <th scope="row" className={label}>
              견적명
            </th>
            <td className={`${box} text-center font-semibold ${hl("title")}`}>{edit ? <Inline label="견적명" className="text-center" value={estimate.title} onChange={(v) => edit.set("title", v)} /> : estimate.title}</td>
          </tr>
          <tr>
            <th scope="row" className={label}>
              합계금액
            </th>
            <td className={`${box} text-center text-[1.2em] font-extrabold ${hl("grand", "money")}`}>
              {!blank && `₩${won(totals.total)}`}
              {edit && (
                <select
                  aria-label="부가세 방식"
                  className="ml-3 rounded border border-line bg-white px-1.5 py-0.5 align-middle text-body font-normal"
                  value={estimate.vatMode}
                  onChange={(e) => edit.set("vatMode", e.target.value as VatMode)}
                >
                  {Object.entries(VAT_LABEL).map(([mode, name]) => (
                    <option key={mode} value={mode}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 품목 */}
      <div className="overflow-x-auto">
        <table className="-mt-px w-full min-w-[620px] table-fixed border-collapse print:min-w-0">
          <colgroup>
            {columns.map((c) => (
              <col key={c.key} className={c.width} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={label}>
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const lineAt = estimate.lines[index];
              const editable = Boolean(edit && lineAt && !row.fee);
              // 수정 모드에서는 품목 줄의 모든 칸을 고친다. 공급가액·세액·합계는 비우면 자동 계산으로 돌아간다.
              const setLine = (patch: Partial<EstimateLine>) =>
                edit?.set(
                  "lines",
                  estimate.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)),
                );
              const cellEdit = (name: string, value: string, onChange: (v: string) => void, align = "", placeholder = "") => (
                <Inline label={`${row.product || `${index + 1}번`} ${name}`} className={align} placeholder={placeholder} value={value} onChange={onChange} />
              );
              const override = (key: "supply" | "vat" | "total", name: string) =>
                editable
                  ? cellEdit(name, lineAt[key] != null ? won(lineAt[key]!) : "", (v) => setLine({ [key]: v.trim() ? amountOf(v) : null }), "text-right", won(row[key]))
                  : money(row[key]);
              const cell: Record<string, [string, React.ReactNode]> = {
                product: ["text-center", editable ? cellEdit("품명", lineAt.product, (v) => setLine({ product: v }), "text-center") : row.product],
                spec: [
                  "text-center",
                  editable
                    ? cellEdit("규격", lineAt.spec.replace(/kg$/, ""), (v) => setLine({ spec: /^\d+(\.\d+)?$/.test(v.trim()) ? `${v.trim()}kg` : v }), "text-center")
                    : row.spec.replace(/kg$/, ""),
                ],
                qty: ["text-right", editable ? cellEdit("수량", lineAt.qty ? won(lineAt.qty) : "", (v) => setLine({ qty: amountOf(v) }), "text-right", "0") : row.fee ? "" : money(row.qty)],
                unitPrice: [
                  "text-right",
                  edit ? (
                    <Inline
                      label={`${row.product} 단가`}
                      className="text-right"
                      placeholder={row.fee ? "금액" : "0"}
                      value={row.unitPrice ? won(row.unitPrice) : ""}
                      onChange={(v) => (row.fee ? edit.set(row.fee, amountOf(v)) : setLine({ unitPrice: amountOf(v), isTemp: false }))}
                    />
                  ) : (
                    money(row.unitPrice)
                  ),
                ],
                supply: ["text-right", override("supply", "공급가액")],
                vat: ["text-right", override("vat", "세액")],
                total: ["text-right", override("total", "합계")],
                note: [
                  "text-center text-[0.92em]",
                  editable ? (
                    cellEdit("비고", lineAt.note ?? "", (v) => setLine({ note: v }), "text-center", row.isTemp ? "임의단가" : "")
                  ) : row.note ? (
                    row.note
                  ) : (
                    row.isTemp && <span className="font-bold text-red-700">임의단가</span>
                  ),
                ],
              };
              // 배송료·지하독차 줄은 수량 칸이 없어도 금액을 단가 칸에 적는다. 단가 열을 숨겼으면 공급가액으로 보인다.
              const prefix = row.fee ? `fee:${row.fee}` : `row:${index}`;
              const isMoney = (key: string) => key === "supply" || key === "vat" || key === "total";
              return (
                // 양식만 볼 때(blank) 빈 품목 줄도 다른 줄과 같은 높이로 보인다.
                <tr key={index} className={blank ? "h-[31px]" : ""}>
                  {columns.map((c) => (
                    <td key={c.key} className={`${box} ${cell[c.key][0]} ${hl(prefix, `${prefix}:${c.key}`, isMoney(c.key) ? "money" : "")}`}>
                      {cell[c.key][1]}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <td colSpan={span} className={`${box} text-center text-muted`}>
                이하여백
              </td>
            </tr>
            {Array.from({ length: layout.blankRows }, (_, i) => (
              <tr key={`blank-${i}`} className="h-[36px]">
                {columns.map((c) => (
                  <td key={c.key} className={box} />
                ))}
              </tr>
            ))}
            <tr>
              <td colSpan={span} className={`${box} py-4 text-center`}>
                <p className="font-semibold">{template.orderNotice}</p>
                <p className="mt-3 flex items-center justify-center gap-6">
                  <strong className="text-[1.25em] whitespace-nowrap">&quot;위와 같이 발주함&quot;</strong>
                  <span className="whitespace-nowrap text-faint">서명 또는 직인</span>
                </p>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" colSpan={supplyAt} className={label}>
                합계
              </th>
              <td className={`${box} text-right ${hl("totals", "money")}`}>{!blank && won(totals.supply)}</td>
              {layout.columns.vat && <td className={`${box} text-right ${hl("totals", "money")}`}>{!blank && won(totals.vat)}</td>}
              <td className={`${box} text-right ${hl("totals", "money")}`}>{!blank && won(totals.total)}</td>
              {layout.columns.note && <td className={box} />}
            </tr>
          </tfoot>
        </table>
      </div>

      {estimate.lines.some((l) => l.isTemp) && (
        <p className="mt-2 font-bold text-red-700">
          {TEMP_NOTICE}
          {edit && <span className="font-normal"> 단가 칸을 고치면 표시가 사라집니다.</span>}
        </p>
      )}

      {/* 견적조건과 비고: 위 품목 표와 같은 선의 표. 칸은 최소 200px(A4 에서 약 4.5cm)이고, 글이 많으면 아래로 늘어난다. */}
      <table className="mt-5 w-full table-fixed border-collapse leading-[1.7]">
        <thead>
          <tr>
            <th scope="col" className={label} style={{ width: `${leftPct}%` }}>
              견적조건
            </th>
            <th scope="col" className={label}>
              비고
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="h-[200px] align-top">
            <td className={`${box} px-3 ${hl("conditions")}`}>
              {edit ? (
                <Inline label="견적조건" multiline value={estimate.conditions} onChange={(v) => edit.set("conditions", v)} />
              ) : (
                ownConditionLines(estimate).map((l, i) => <p key={i}>{l}</p>)
              )}
              {conditions.map((l, i) => (
                <p key={`fixed-${i}`} className={edit ? "text-muted" : ""}>
                  {l}
                </p>
              ))}
            </td>
            <td className={`${box} px-3 ${hl("remarks")}`}>
              {/* 순서: 접수에서 적은 비고가 맨 위, 그 아래 양식의 입금계좌 · 고정문구(2026-12-08 담당자 요청) */}
              {edit ? (
                <div className="mb-1">
                  <BulletArea label="이 견적서의 비고" placeholder="비고 (선택)" value={estimate.remarks} onChange={(v) => edit.set("remarks", v)} />
                </div>
              ) : (
                estimate.remarks
                  .split("\n")
                  .filter((l) => l.trim())
                  .map((l, i) => <p key={`own-${i}`}>{l}</p>)
              )}
              {/* 입금계좌: '◈' 뒤에 이름을 같은 너비(네 글자)로 고르게 벌려 세우고 ':'를 한 줄로 맞춘다.
                  ◈ 입금계좌 : 기업은행
                    예 금 주 : 홍길동
                    계좌번호 : 0123456789 */}
              {bank.length > 0 && (
                <div className={`grid grid-cols-[auto_auto_auto_minmax(0,1fr)] gap-x-1.5 ${edit ? "text-muted" : ""}`}>
                  {bank.map(([name, value], i) => (
                    <div key={name} className="contents">
                      <span aria-hidden={i > 0}>{i === 0 ? "◈" : ""}</span>
                      {/* 이름 칸 너비는 가장 긴 이름(입금계좌·계좌번호)에 맞고, 짧은 이름은 글자를 고르게 벌려 채운다(예 금 주). */}
                      <span className="flex justify-between">
                        <span className="sr-only">{name}</span>
                        {[...name].map((ch, k) => (
                          <span key={k} aria-hidden>
                            {ch}
                          </span>
                        ))}
                      </span>
                      <span>:</span>
                      <span className="break-words">{value}</span>
                    </div>
                  ))}
                </div>
              )}
              {remarks.map((l, i) => (
                <p key={i} className={`whitespace-pre-wrap ${edit ? "text-muted" : ""}`}>
                  {l}
                </p>
              ))}
            </td>
          </tr>
          <tr>
            {/* 견적 담당자는 접수의 '견적 담당자' 칸 값이다(고정값 아님, 2026-12-04 담당자 요청). */}
            <td className={`${box} px-3 ${hl("manager")}`}>
              <span className="flex items-center gap-1.5">
                <span className="font-semibold whitespace-nowrap">견적 담당자 :</span>
                {edit ? <Inline label="견적 담당자" value={to.contact} onChange={(v) => setTo("contact", v)} /> : to.contact}
              </span>
            </td>
            <td className={`${box} px-3`}>
              <span className="font-semibold">견적유효기간</span> : {template.validity}
            </td>
          </tr>
        </tbody>
      </table>
      {/* 원하는 자리에 찍는 직인(2026-12-07 회사 피드백). 견적서 위에 겹쳐 그려 화면 · PDF · 인쇄에 같은 자리로 나온다 */}
      {placedStamps(template).map((stamp) => (
        <StampMark key={stamp.id} stamp={stamp} page={page} active={stamp.id === activeStamp} onMove={onMoveStamp} onRemove={onRemoveStamp} />
      ))}
    </article>
  );
}

/**
 * 추가 직인 · 이미지 하나. onMove 가 있으면 끌어 옮긴다(마우스 · 터치, 방향키로 1%씩).
 * onRemove 가 있으면 고르거나 마우스를 올렸을 때 오른쪽 위에 [×] 가 나와 바로 지운다(Delete · Backspace 키도, 2026-12-08 담당자 요청).
 */
function StampMark({
  stamp,
  page,
  active,
  onMove,
  onRemove,
}: {
  stamp: Stamp;
  page: React.RefObject<HTMLElement | null>;
  active: boolean;
  onMove?: (id: string, x: number, y: number) => void;
  onRemove?: (id: string) => void;
}) {
  const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  const moveTo = (clientX: number, clientY: number) => {
    const box = page.current?.getBoundingClientRect();
    if (!box || !onMove || box.width === 0 || box.height === 0) return;
    onMove(stamp.id, clamp(((clientX - box.left) / box.width) * 100), clamp(((clientY - box.top) / box.height) * 100));
  };
  // 상호 · 로고 이미지는 가로 너비만 정하고 높이는 비율대로
  const style: React.CSSProperties = { left: `${stamp.x}%`, top: `${stamp.y}%`, width: stamp.size, height: stamp.kind === "image" ? "auto" : stamp.size };
  if (!onMove) {
    // 사용자가 올린 data URL 이라 next/image 를 쓰지 않는다.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={stamp.image} alt="" aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 object-contain" style={style} />;
  }
  const label = stamp.name || (stamp.kind === "image" ? "이미지" : "직인");
  return (
    <div className="group absolute -translate-x-1/2 -translate-y-1/2" style={style}>
      <button
        type="button"
        aria-label={`${label} 위치 옮기기 (끌거나 방향키${onRemove ? ", Delete 키로 지우기" : ""})`}
        title={`${label} · 끌어서 옮깁니다`}
        className={`block size-full cursor-move touch-none rounded-md p-0 outline-none ${
          active ? "ring-2 ring-brand-sky ring-offset-1" : "hover:ring-2 hover:ring-brand-sky/50"
        } focus-visible:ring-2 focus-visible:ring-brand-sky`}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus();
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e.clientX, e.clientY);
        }}
        onKeyDown={(e) => {
          if ((e.key === "Delete" || e.key === "Backspace") && onRemove) {
            e.preventDefault();
            onRemove(stamp.id);
            return;
          }
          const step = e.shiftKey ? 5 : 1;
          const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (!d || !onMove) return;
          e.preventDefault();
          onMove(stamp.id, clamp(stamp.x + d[0]), clamp(stamp.y + d[1]));
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stamp.image} alt="" draggable={false} className={`pointer-events-none block w-full object-contain ${stamp.kind === "image" ? "h-auto" : "h-full"}`} />
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={`${label} 지우기`}
          title={`${label} 지우기`}
          className={`absolute -top-2.5 -right-2.5 flex size-5 cursor-pointer items-center justify-center rounded-full border border-white bg-[#d93b3b] text-body leading-none font-bold text-white shadow focus-visible:opacity-100 ${
            active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
          onClick={() => onRemove(stamp.id)}
        >
          ×
        </button>
      )}
    </div>
  );
}
