"use client";

// 접수 상세의 본문: 위쪽 머리(아파트명, 진행 상태, 버튼)와, '접수 내역 | 견적서' 단추로 바꿔 보는 본문 하나.
// - 접수 내역: 모든 항목을 엑셀처럼 촘촘히 늘어놓은 표(기본)
// - 견적서: 그 값으로 만든 견적서 한 장
// 둘은 같은 값을 쓴다. 처음에는 읽기만 하고, '수정'을 누르면 표와 견적서의 칸을 모두 고칠 수 있다.
// 어디서 고쳐도 다른 쪽에 바로 반영되고, '수정 저장'을 눌러야 접수에 저장된다.
// 견적명·견적일·부가세 방식·견적조건 글, 줄의 공급가액·세액·합계 덮어쓰기와 비고는 견적서에만 쓰는 값이라 저장하지 않는다.

import { useState, useTransition } from "react";
import { DownloadButton } from "./download-link";
import { estimateFromInput, lineFromInput, type Estimate, type EstimateLine, type TemplateTarget, type VatMode } from "../_lib/estimate";
import { withCommas } from "../_lib/format";
import { inputFromRecord, stageOf, type ReceiptRecord } from "../_lib/history";
import { saveReceiptEditsAction } from "../_lib/history-actions";
import { PAYMENT_METHODS, PAYMENT_SUGGESTIONS, PRODUCTS, SPECS, UNLOAD_METHODS, unloadLabel, unloadValue, type FieldErrors, type ReceiptInput } from "../_lib/receipt";
import { EstimateWorkspace } from "./estimate-editor";
import { FaxButton, usePdfEstimate, usePrintEstimate, type EstimateEdit } from "./estimate-output";
import { useTemplate } from "./estimate-template";
import { headButtonClass, headPrimaryButtonClass, headSecondaryButtonClass } from "./fields";
import { STAGE_TONE } from "./history-filters";
import { SavedProgress } from "./progress-panel";
import { timeWindowText, type DeliveryAlert, type DeliveryInfo, type OrderFile } from "../_lib/order-files";
import { DateInput } from "./date-input";
import { OrderFiles } from "./order-files";
import { TempBadge } from "./temp-badge";
import { useFlash } from "./use-flash";

type DocOnly = { title: string | null; date: string; vatMode: VatMode; conditions: string | null };
/** 견적서 줄에만 쓰는 값 */
type LineExtra = Pick<EstimateLine, "note" | "supply" | "vat" | "total">;

const money = (value: number) => (value ? withCommas(String(value)) : "");
const numberOf = (text: string) => Number(text.replace(/,/g, "")) || 0;

export function ReceiptDetail({
  record,
  today,
  files,
  delivery,
  alert,
}: {
  record: ReceiptRecord;
  today: string;
  /** 이 접수로 배차에 간 가장 최근 변경 알림(발주 확정 건만) */
  alert: DeliveryAlert | null;
  /** 거래처가 보낸 발주서 파일 */
  files: OrderFile[];
  /** 배차 탭에서 정한 값. 이력관리에서는 보기만 하고 견적서에는 쓰지 않는다. */
  delivery: DeliveryInfo;
}) {
  const [original, setOriginal] = useState(() => inputFromRecord(record));
  const [draft, setDraft] = useState(original);
  // 저장한 뒤 서버가 새 값을 보내면 그 값으로 다시 시작한다.
  const [seen, setSeen] = useState(record);
  if (record !== seen) {
    const next = inputFromRecord(record);
    setSeen(record);
    setOriginal(next);
    setDraft(next);
  }
  const [doc, setDoc] = useState<DocOnly>({ title: null, date: today, vatMode: "excluded", conditions: null });
  const [extras, setExtras] = useState<LineExtra[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  // 저장 안내는 몇 초 뒤, 그리고 다른 탭에 갔다 오면 지워진다. 오류 안내는 고칠 때까지 남긴다.
  const [message, setMessage] = useFlash();
  const [saving, startSaving] = useTransition();
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);
  /** '수정'을 눌렀는지. 견적서(⚙)에서 고쳐 바뀐 값이 있어도 저장 버튼이 보이게 고치는 중으로 본다. */
  const [editMode, setEditMode] = useState(false);
  const editing = editMode || dirty;
  /** 본문에 보여 줄 것. 기본은 접수 내역 표다. */
  const [view, setView] = useState<"sheet" | "estimate">("sheet");

  function cancel() {
    setDraft(original);
    setDoc({ title: null, date: today, vatMode: "excluded", conditions: null });
    setExtras([]);
    setErrors({});
    setMessage("");
    setEditMode(false);
  }

  const update = (patch: Partial<ReceiptInput>) => {
    setMessage("");
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !(key in patch) && !(patch.items && key.startsWith("items")))));
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  // 임의단가는 저장된 품목과 단가가 그대로인 줄에만 남긴다.
  const lines: EstimateLine[] = draft.items.map((item, index) => {
    const before = record.items[index];
    const same = original.items[index]?.unitPrice === item.unitPrice && original.items[index]?.product === item.product;
    return { ...lineFromInput(item), isTemp: Boolean(before?.price_is_temp && same), ...extras[index] };
  });
  const base = estimateFromInput(draft, doc.vatMode);
  const estimate: Estimate = {
    ...base,
    number: record.quote_no,
    date: doc.date,
    lines,
    title: doc.title ?? base.title,
    conditions: doc.conditions ?? base.conditions,
    remarks: draft.memo,
  };

  const set: EstimateEdit["set"] = (key, value) => {
    if (key === "title") setDoc((prev) => ({ ...prev, title: value as string }));
    else if (key === "date") setDoc((prev) => ({ ...prev, date: value as string }));
    else if (key === "vatMode") setDoc((prev) => ({ ...prev, vatMode: value as VatMode }));
    else if (key === "conditions") setDoc((prev) => ({ ...prev, conditions: value as string }));
    else if (key === "remarks") update({ memo: value as string });
    else if (key === "deliveryFee") update({ deliveryFee: money(value as number) });
    else if (key === "truckFee") update({ undergroundTruckFee: money(value as number) });
    else if (key === "recipient") {
      const to = value as Estimate["recipient"];
      // 견적서의 연락처는 사무실번호(없으면 핸드폰)다. 같은 칸을 고친다.
      const phoneKey = draft.officePhone.trim() || !draft.mobile.trim() ? "officePhone" : "mobile";
      update({ apartmentName: to.name, contactName: to.contact, fax: to.fax, [phoneKey]: to.phone });
    } else if (key === "lines") {
      const next = value as EstimateLine[];
      // 품명·규격·수량·단가는 접수 품목에, 나머지는 견적서에만 남긴다.
      update({
        items: draft.items.map((item, index) => {
          const line = next[index];
          if (!line) return item;
          return { product: line.product, spec: line.spec.replace(/kg$/, ""), qty: money(line.qty), unitPrice: money(line.unitPrice) };
        }),
      });
      setExtras(next.map((line) => ({ note: line.note, supply: line.supply, vat: line.vat, total: line.total })));
    }
  };

  function save() {
    startSaving(async () => {
      try {
        const result = await saveReceiptEditsAction(record.id, draft);
        if (result.ok) {
          setErrors({});
          setEditMode(false);
          setMessage(
            result.ordered
              ? "저장했습니다. 발주일이 들어가 '발주 확정'으로 체크했습니다."
              : result.unordered
                ? "저장했습니다. 발주일을 지워 '발주 확정' 체크를 풀었습니다."
                : "저장했습니다.",
          );
        } else {
          setErrors(result.errors);
          setMessage(result.message, true);
        }
      } catch {
        setMessage("저장 요청에 실패했습니다.", true);
      }
    });
  }

  return (
    <>
      {/* 접수 내역 보기에서는 흰 카드가 화면 아래 끝까지 늘어난다(2026-12-05 담당자 요청).
          위쪽 메뉴 64 + 본문 위 여백 24 + '← 이력관리 목록' 줄 40 + 아래 여백 24 + 카드 아래 4 = 156px 을 뺀 높이. */}
      <section className={`mb-1 rounded-xl border border-line bg-white px-4 pt-2.5 pb-3 ${view === "sheet" ? "min-[900px]:min-h-[calc(100dvh-156px)]" : ""}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 text-[20px] leading-tight font-extrabold tracking-[-0.03em] break-words">{draft.apartmentName || record.apartment_name}</h1>
          <span className="flex items-center gap-3">
            <StageBadge record={record} />
            <SavedProgress key={record.id} receiptId={record.id} quoteNo={record.quote_no} isQuoted={record.is_quoted} isOrdered={record.is_ordered} />
            {alert && <AlertBadge alert={alert} />}
          </span>
          <span className="ml-auto flex flex-wrap gap-2">
            {/* 접수 내역에서는 이 접수를 회사 접수내역 양식 엑셀로(이력관리 내보내기와 같은 양식, 다시 불러오기 가능), 견적서에서는 견적서를 받는다. */}
            {view === "sheet" ? (
              dirty ? (
                <button type="button" className={headPrimaryButtonClass} disabled title="고친 내용을 먼저 저장하세요. 저장한 내용으로 내려받습니다.">
                  엑셀 내려받기
                </button>
              ) : (
                <DownloadButton href={`/quote/history/export?ids=${record.id}`} fallbackName={`접수내역_${record.quote_no}.xlsx`} className={headPrimaryButtonClass}>
                  엑셀 내려받기
                </DownloadButton>
              )
            ) : (
              <DetailDownload estimate={estimate} target={{ id: record.id, createdAt: record.created_at }} />
            )}
            {editing ? (
              <>
                <button type="button" className={headButtonClass} disabled={saving} onClick={cancel}>
                  취소
                </button>
                <button type="button" className={headPrimaryButtonClass} disabled={!dirty || saving} onClick={save}>
                  {saving ? "저장 중" : "수정 저장"}
                </button>
              </>
            ) : (
              <button
                type="button"
                className={headSecondaryButtonClass}
                onClick={() => {
                  setMessage("");
                  setEditMode(true);
                }}
              >
                수정
              </button>
            )}
          </span>
        </div>
        {/* 본문 바꾸기: 접수 내역 표(기본) | 견적서. 두 쪽은 같은 값을 쓴다. */}
        <div className="mt-1.5 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <ViewSwitch view={view} onChange={setView} />
          <p aria-live="polite" className={`text-[12.5px] font-semibold ${Object.keys(errors).length ? "text-red-700" : dirty ? "text-brand-navy" : "text-faint"}`}>
            {message ||
              (dirty
                ? "고친 내용이 있습니다. '수정 저장'을 눌러야 접수에 저장됩니다."
                : editing
                  ? view === "sheet"
                    ? "칸을 눌러 고치면 견적서에도 바로 반영됩니다."
                    : "회색 칸을 눌러 고치면 접수 내역에도 바로 반영됩니다."
                  : "")}
          </p>
        </div>
        {view === "sheet" && (
          <>
            <ReceiptSheet quoteNo={record.quote_no} draft={draft} errors={errors} lines={lines} readOnly={!editing} delivery={delivery} onChange={update} />
            <OrderFiles receiptId={record.id} files={files} />
          </>
        )}
      </section>

      {view === "estimate" && (
        <EstimateWorkspace
          target={{ id: record.id, createdAt: record.created_at }}
          estimate={estimate}
          edit={{ set }}
          editing={editing}
          hideSave
          // 글자를 읽을 수 있게 너비에 맞춰(실제 크기까지) 그린다. 길면 화면을 내려 본다.
          fitWidthOnly
          unsent={[]}
          editNote="접수 항목은 위 '수정 저장'으로 저장됩니다."
          askAfterExport={false}
        />
      )}
    </>
  );
}

/** 배차 알림 상태. 발주 확정 건의 배차용 값(주소·품목·연락처 등)이 바뀌면 DB가 배차에 알림을 남긴다. */
function AlertBadge({ alert }: { alert: DeliveryAlert }) {
  const when = (value: string) =>
    new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
  const what = { ordered: "발주 확정", unordered: "발주 확정 취소", updated: "내용 변경", deleted: "접수 삭제" }[alert.kind];
  return alert.acknowledged_at ? (
    <span className="text-[12px] text-faint" title={`배차에 알린 '${what}'을 배차가 확인했습니다.`}>
      배차 확인함 · {when(alert.acknowledged_at)}
      {alert.acknowledged_by && ` · ${alert.acknowledged_by.split("@")[0]}`}
    </span>
  ) : (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-[#e0a73a] bg-[#fbf1dc] px-2.5 py-0.5 text-[12px] font-bold text-[#8a5f0e]"
      title="발주 확정 건이라 바뀐 내용을 배차에 알렸습니다. 배차가 확인하면 '배차 확인함'으로 바뀝니다."
    >
      <span aria-hidden className="size-1.5 rounded-full bg-[#e0a73a]" />
      배차에 알림({what}) · 확인 전
    </span>
  );
}

/** 진행 단계. 이력관리 단계 카드와 같은 색(견적 대기 머스터드, 발주 대기 파랑, 발주 확정 초록)으로 칠한다. */
function StageBadge({ record }: { record: ReceiptRecord }) {
  const stage = stageOf(record);
  const tone = STAGE_TONE[stage.key];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-2.5 py-0.5 text-[12.5px] font-extrabold whitespace-nowrap"
      style={{ background: tone.soft, borderColor: tone.color, color: tone.ink }}
    >
      <span aria-hidden className="size-2 rounded-full" style={{ background: tone.color }} />
      {stage.label}
    </span>
  );
}

/** '접수 내역 | 견적서' 붙은 단추 두 개. 고른 쪽이 남색으로 채워진다. */
function ViewSwitch({ view, onChange }: { view: "sheet" | "estimate"; onChange: (view: "sheet" | "estimate") => void }) {
  // 옅은 회색 판 위의 두 칸. 고른 칸은 남색으로 떠오르고, 칸마다 아이콘(표 / 문서)으로 무엇을 보는지 바로 알 수 있다(2026-12-05 담당자 요청).
  const item = (key: "sheet" | "estimate", name: string, icon: React.ReactNode) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === key}
      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3.5 text-[12.5px] font-bold transition-colors focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky ${
        view === key ? "bg-brand-navy text-white shadow-[0_2px_6px_rgba(31,42,97,0.25)]" : "text-muted hover:bg-white hover:text-brand-navy"
      }`}
      onClick={() => onChange(key)}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon}
      </svg>
      {name}
    </button>
  );
  return (
    <span role="tablist" aria-label="보기" className="inline-flex gap-1 rounded-lg border border-line bg-[#eef1f6] p-[3px]">
      {item(
        "sheet",
        "접수 내역",
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M3 15h18M9 4v16" />
        </>,
      )}
      {item(
        "estimate",
        "견적서",
        <>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </>,
      )}
    </span>
  );
}

// ---------- 접수 내역: '이름 | 값'을 옆으로 붙여 촘촘히 늘어놓는다 ----------

const line = "border-r border-b border-[#c9d1de]";
const labelCell = `${line} flex items-center bg-[#eef3fa] px-3 text-[13px] font-bold whitespace-nowrap text-ink`;
const input =
  "h-[38px] w-full min-w-0 bg-transparent px-3 text-[14.5px] text-ink outline-none focus:bg-[#fffbe6] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky read-only:cursor-default read-only:focus:bg-transparent disabled:cursor-default disabled:opacity-100";
/** 넓으면 한 줄에 '이름 | 값' 네 쌍, 좁으면 한 쌍 */
const pairs = "grid grid-cols-[auto_minmax(0,1fr)] border-t border-l border-[#c9d1de] min-[900px]:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]";

/** tone: grey(배차 쪽 값: 발주일, 배차 탭에서 정하는 값) */
function Pair({
  label,
  error,
  span = "",
  tone,
  title,
  children,
}: {
  label: string;
  error?: string;
  span?: string;
  tone?: "grey";
  title?: string;
  children: React.ReactNode;
}) {
  const cellTone = error ? "bg-red-50" : tone === "grey" ? "bg-[#f6f7f9]" : "bg-white";
  return (
    <>
      <span className={labelCell} title={title}>
        {label}
      </span>
      <div className={`${line} min-w-0 ${cellTone} ${span}`} title={error ?? title}>
        {children}
      </div>
    </>
  );
}

function ReceiptSheet({
  quoteNo,
  draft,
  errors,
  lines,
  readOnly,
  delivery,
  onChange,
}: {
  quoteNo: string;
  draft: ReceiptInput;
  errors: FieldErrors;
  lines: EstimateLine[];
  /** '수정'을 누르기 전에는 읽기만 한다. */
  readOnly: boolean;
  /** 배차 탭에서 정한 값(보기만 함) */
  delivery: DeliveryInfo;
  onChange: (patch: Partial<ReceiptInput>) => void;
}) {
  const text = (key: keyof ReceiptInput, label: string, span = "", options: { list?: string; type?: string } = {}) => (
    <Pair label={label} error={errors[key]} span={span}>
      <input
        aria-label={label}
        className={input}
        type={options.type ?? "text"}
        readOnly={readOnly}
        list={readOnly ? undefined : options.list}
        value={draft[key] as string}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </Pair>
  );
  const amount = (key: "deliveryFee" | "undergroundTruckFee", label: string) => (
    <Pair label={label} error={errors[key]}>
      <input aria-label={label} className={`${input} text-right`} inputMode="numeric" readOnly={readOnly} value={draft[key]} onChange={(e) => onChange({ [key]: withCommas(e.target.value) })} />
    </Pair>
  );
  const setItem = (index: number, patch: Partial<ReceiptInput["items"][number]>) =>
    onChange({ items: draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const head = `${line} bg-[#eef3fa] px-3 py-1.5 text-[13px] font-bold whitespace-nowrap text-ink`;
  const errorList = Object.values(errors);

  return (
    <div className="grid gap-2">
      <datalist id="sheet-products">
        {PRODUCTS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-specs">
        {SPECS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-payment-methods">
        {PAYMENT_METHODS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-payments">
        {PAYMENT_SUGGESTIONS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-unloads">
        {Object.values(UNLOAD_METHODS).map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-floors">
        {["지상", "지상 1곳", "지상 2곳", "지상 3곳", "지상 4곳", "지상 5곳 이상", "지하"].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <div className={pairs}>
        <Pair label="견적번호">
          <span className="flex h-[38px] items-center px-3 text-[14.5px] font-bold text-ink">{quoteNo}</span>
        </Pair>
        {text("receiptDate", "접수일 *", "", { type: "date" })}
        {text("apartmentName", "거래처명 *")}
        {text("contactName", "견적 담당자")}
        {text("mobile", "핸드폰", "", { type: "tel" })}
        {text("officePhone", "사무실번호", "", { type: "tel" })}
        {text("fax", "팩스", "", { type: "tel" })}
        {text("email", "이메일", "", { type: "email" })}
        {/* 구는 시/군/구에 합쳤다('성남시 분당구', 2026-12-09 담당자 요청). 한 줄 4쌍: 도 · 시군구 · 결제방식 · 결제일, 다음 줄 상세주소 */}
        {text("sido", "도/광역시")}
        {text("sigungu", "시/군/구")}
        {text("paymentMethod", "결제방식", "", { list: "sheet-payment-methods" })}
        {text("paymentTerms", "결제일", "", { list: "sheet-payments" })}
        {text("addressDetail", "상세주소", "min-[900px]:col-span-7")}
        {/* 하차방식: 고칠 때는 다른 칸처럼 직접 적을 수 있고, 수작업·지게차·직상·택배를 제안한다. 평소에는 글자만 보인다. */}
        <Pair label="하차방식" error={errors.unloadMethod}>
          {readOnly ? (
            <span className="flex h-[38px] items-center px-3 text-[14.5px] text-ink">{unloadLabel(draft.unloadMethod)}</span>
          ) : (
            <input
              aria-label="하차방식"
              className={input}
              list="sheet-unloads"
              value={unloadLabel(draft.unloadMethod)}
              aria-invalid={Boolean(errors.unloadMethod)}
              onChange={(e) => onChange({ unloadMethod: unloadValue(e.target.value) })}
            />
          )}
        </Pair>
        {text("floorInfo", "지상/지하", "", { list: "sheet-floors" })}
        {amount("undergroundTruckFee", "지하독차(원)")}
        {amount("deliveryFee", "배송료(원)")}
        {/* 특이사항은 비고에 합쳤다(2026-12-09 담당자 요청, mergeSpecialIntoMemo) */}
        {/* 발주일: 배차 쪽 값이라 옆 세 칸과 같은 옅은 회색. 넣고 '수정 저장'하면 '발주 확정'이 자동으로 체크된다. 옆 세 칸은 배차 탭에서 정하는 값이라 여기서는 보기만 한다. */}
        <Pair label="발주일" tone="grey" error={errors.orderDate} title="발주일을 넣고 저장하면 '발주 확정'이 자동으로 체크됩니다.">
          {readOnly ? (
            // 고치는 중이 아니면 날짜 고르기 표시('연도-월-일')를 보이지 않고 글자만 보인다.
            <span className="flex h-[38px] items-center px-3 text-[14.5px] text-ink">{draft.orderDate ?? ""}</span>
          ) : (
            // 달력은 연 · 월을 목록에서 고르는 날짜 칸(date-input.tsx, 2026-12-10 담당자 요청)
            <DateInput
              label="발주일"
              className="flex h-[38px] w-full px-3 text-[14.5px] text-ink focus-within:bg-[#fffbe6]"
              value={draft.orderDate ?? ""}
              onChange={(v) => onChange({ orderDate: v })}
            />
          )}
        </Pair>
        {(
          [
            ["납품요청일", delivery.deliveryDate ?? ""],
            ["배송 희망 시간", timeWindowText(delivery)],
            ["배송지 담당자", delivery.siteContact ?? ""],
          ] as const
        ).map(([label, value]) => (
          <Pair key={label} label={label} tone="grey" title="배차 탭에서 정하는 값입니다. 견적서에는 나오지 않습니다.">
            <span className="flex h-[38px] items-center px-3 text-[14.5px] text-ink">{value}</span>
          </Pair>
        ))}
        {text("memo", "비고", "min-[900px]:col-span-7")}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] table-fixed border-collapse border-t border-l border-[#c9d1de] text-[14.5px] tabular-nums">
          <colgroup>
            <col />
            <col className="w-[100px]" />
            <col className="w-[110px]" />
            <col className="w-[150px]" />
            <col className="w-[120px]" />
            <col className="w-[40px]" />
          </colgroup>
          <thead>
            <tr>
              {["품목 *", "규격(kg) *", "주문수량(포) *", "단가(포)", "금액", ""].map((name, i) => (
                <th key={i} scope="col" className={`${head} ${i >= 2 && i <= 4 ? "text-right" : "text-left"}`}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.items.map((item, index) => {
              const bad = (field: string) => (errors[`items.${index}.${field}`] ? "bg-red-50" : "");
              return (
                <tr key={index}>
                  <td className={`${line} ${bad("product")}`}>
                    <input aria-label={`${index + 1}번 품목`} className={input} readOnly={readOnly} list={readOnly ? undefined : "sheet-products"} value={item.product} onChange={(e) => setItem(index, { product: e.target.value })} />
                  </td>
                  <td className={`${line} ${bad("spec")}`}>
                    <input aria-label={`${index + 1}번 규격`} className={input} readOnly={readOnly} list={readOnly ? undefined : "sheet-specs"} value={item.spec} onChange={(e) => setItem(index, { spec: e.target.value })} />
                  </td>
                  <td className={`${line} ${bad("qty")}`}>
                    <input aria-label={`${index + 1}번 주문수량`} className={`${input} text-right`} inputMode="numeric" readOnly={readOnly} value={item.qty} onChange={(e) => setItem(index, { qty: withCommas(e.target.value) })} />
                  </td>
                  <td className={`${line} ${bad("unitPrice")}`}>
                    <span className="flex items-center">
                      {lines[index]?.isTemp && (
                        <span className="pl-1.5">
                          <TempBadge />
                        </span>
                      )}
                      <input aria-label={`${index + 1}번 단가`} className={`${input} text-right`} inputMode="numeric" readOnly={readOnly} value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: withCommas(e.target.value) })} />
                    </span>
                  </td>
                  <td className={`${line} px-3 text-right`}>{money(numberOf(item.qty) * numberOf(item.unitPrice))}</td>
                  <td className={`${line} text-center`}>
                    <button
                      type="button"
                      aria-label={`${index + 1}번 품목 지우기`}
                      title="이 품목 지우기"
                      disabled={readOnly || draft.items.length === 1}
                      className={`cursor-pointer px-2 text-[16px] text-muted hover:text-red-700 disabled:cursor-default disabled:opacity-30 ${readOnly ? "invisible" : ""}`}
                      onClick={() => onChange({ items: draft.items.filter((_, i) => i !== index) })}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {errorList.length > 0 && <p className="text-[12px] text-red-700">{[...new Set(errorList)].join(" · ")}</p>}
    </div>
  );
}

/** 접수 상세 위쪽의 '견적서 내려받기'. 아래 견적서와 같은 내용을 PDF·엑셀·인쇄로 받는다. */
function DetailDownload({ estimate, target }: { estimate: Estimate; target: TemplateTarget }) {
  const template = useTemplate(target);
  const printer = usePrintEstimate(estimate, template);
  const pdf = usePdfEstimate(estimate, template);
  return (
    <>
      {/* FAX 보내기(회사 복합기 PC-FAX) + ▾ PDF · 인쇄. 진행 상태 체크가 바로 옆에 있어 보낸 뒤 따로 묻지 않는다 */}
      <FaxButton fax={estimate.recipient.fax} onPrint={printer.print} onPdf={() => void pdf.savePdf()} pdfBusy={pdf.busy} />
      {printer.portal}
      {pdf.portal}
    </>
  );
}
