"use client";

// 접수 상세의 본문: 엑셀처럼 칸을 늘어놓은 접수 내역(모든 항목을 고칠 수 있음)과 그 아래의 견적서.
// 둘은 같은 값을 쓴다. 표나 견적서 어디서 고쳐도 서로 바로 바뀌고, '수정 저장'을 눌러야 접수에 저장된다.
// 견적명·견적일·부가세 방식·견적조건 글은 견적서에만 쓰는 값이라 저장하지 않는다.

import Link from "next/link";
import { useState, useTransition } from "react";
import { Panel } from "@/app/(app)/page-frame";
import { estimateFromInput, lineFromInput, type Estimate, type EstimateLine, type VatMode } from "../_lib/estimate";
import { withCommas } from "../_lib/format";
import { inputFromRecord, type ReceiptRecord } from "../_lib/history";
import { saveReceiptEditsAction } from "../_lib/history-actions";
import { EMPTY_ITEM, PAYMENT_SUGGESTIONS, PRODUCTS, SPECS, UNLOAD_METHODS, type FieldErrors, type ReceiptInput } from "../_lib/receipt";
import { EstimateWorkspace } from "./estimate-editor";
import type { EstimateEdit } from "./estimate-output";
import { buttonClass, primaryButtonClass } from "./fields";
import { TempBadge } from "./temp-badge";

type DocOnly = { title: string | null; date: string; vatMode: VatMode; conditions: string | null };

const money = (value: number) => (value ? withCommas(String(value)) : "");
const numberOf = (text: string) => Number(text.replace(/,/g, "")) || 0;

export function ReceiptDetail({ record, today }: { record: ReceiptRecord; today: string }) {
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [saving, startSaving] = useTransition();
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);

  const update = (patch: Partial<ReceiptInput>) => {
    setMessage("");
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !(key in patch) && !(patch.items && key.startsWith("items")))));
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  // 임의단가는 저장된 품목과 단가가 그대로인 줄에만 남긴다.
  const lines: EstimateLine[] = draft.items.map((item, index) => {
    const before = record.items[index];
    const same = original.items[index]?.unitPrice === item.unitPrice && original.items[index]?.product === item.product;
    return { ...lineFromInput(item), isTemp: Boolean(before?.price_is_temp && same) };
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
      update({ items: draft.items.map((item, index) => (next[index] ? { ...item, unitPrice: money(next[index].unitPrice) } : item)) });
    }
  };

  function save() {
    startSaving(async () => {
      try {
        const result = await saveReceiptEditsAction(record.id, draft);
        if (result.ok) {
          setErrors({});
          setMessage("저장했습니다.");
        } else {
          setErrors(result.errors);
          setMessage(result.message);
        }
      } catch {
        setMessage("저장 요청에 실패했습니다.");
      }
    });
  }

  return (
    <>
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-extrabold">접수 내역</h2>
          <p aria-live="polite" className={`text-[12.5px] font-semibold ${Object.keys(errors).length ? "text-red-700" : "text-brand-navy"}`}>
            {message || (dirty ? "고친 내용이 있습니다. '수정 저장'을 눌러야 접수에 저장됩니다." : "칸을 눌러 고치면 아래 견적서에 바로 반영됩니다.")}
          </p>
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              className={buttonClass}
              disabled={!dirty || saving}
              onClick={() => {
                setDraft(original);
                setErrors({});
                setMessage("");
              }}
            >
              되돌리기
            </button>
            <button type="button" className={primaryButtonClass} disabled={!dirty || saving} onClick={save}>
              {saving ? "저장 중" : "수정 저장"}
            </button>
          </span>
        </div>
        <ReceiptSheet draft={draft} errors={errors} lines={lines} onChange={update} />
      </Panel>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-extrabold">견적서</h2>
        <Link href={`/quote/estimate?ids=${record.id}`} className="text-[12.5px] font-bold text-brand-sky">
          같은 거래처의 다른 접수와 묶어 만들기 →
        </Link>
      </div>
      <EstimateWorkspace estimate={estimate} edit={{ set }} unsent={record.is_quoted ? [] : [{ id: record.id, quoteNo: record.quote_no }]} />
    </>
  );
}

// ---------- 엑셀처럼 칸을 늘어놓은 접수 내역 ----------

const grid = "grid grid-cols-2 border-t border-l border-[#c9d1de] min-[720px]:grid-cols-6";
const input =
  "h-9 w-full min-w-0 bg-transparent px-2 text-[13px] text-ink outline-none focus:bg-[#fffbe6] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky";

function Cell({ label, error, span = "", children }: { label: string; error?: string; span?: string; children: React.ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col border-r border-b border-[#c9d1de] ${error ? "bg-red-50" : "bg-white"} ${span}`}>
      <span className="bg-[#eef3fa] px-2 py-1 text-[11.5px] font-bold whitespace-nowrap text-muted">{label}</span>
      {children}
      {error && <span className="px-2 pb-1 text-[11px] text-red-700">{error}</span>}
    </label>
  );
}

function ReceiptSheet({
  draft,
  errors,
  lines,
  onChange,
}: {
  draft: ReceiptInput;
  errors: FieldErrors;
  lines: EstimateLine[];
  onChange: (patch: Partial<ReceiptInput>) => void;
}) {
  const text = (key: keyof ReceiptInput, label: string, span = "", options: { list?: string; type?: string } = {}) => (
    <Cell label={label} error={errors[key]} span={span}>
      <input
        className={input}
        type={options.type ?? "text"}
        list={options.list}
        value={draft[key] as string}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </Cell>
  );
  const amount = (key: "deliveryFee" | "undergroundTruckFee", label: string) => (
    <Cell label={label} error={errors[key]}>
      <input className={`${input} text-right`} inputMode="numeric" value={draft[key]} onChange={(e) => onChange({ [key]: withCommas(e.target.value) })} />
    </Cell>
  );
  const setItem = (index: number, patch: Partial<ReceiptInput["items"][number]>) =>
    onChange({ items: draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const cell = "border-r border-b border-[#c9d1de]";
  const head = `${cell} bg-[#eef3fa] px-2 py-1 text-[11.5px] font-bold whitespace-nowrap text-muted`;

  return (
    <div className="grid gap-3">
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
      <datalist id="sheet-payments">
        {PAYMENT_SUGGESTIONS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sheet-floors">
        {["지상", "지상 1곳", "지상 2곳", "지상 3곳", "지상 4곳", "지상 5곳 이상", "지하"].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <section aria-label="거래처">
        <div className={grid}>
          {text("apartmentName", "아파트명 *", "col-span-2")}
          {text("contactName", "담당자")}
          {text("mobile", "핸드폰", "", { type: "tel" })}
          {text("officePhone", "사무실번호", "", { type: "tel" })}
          {text("fax", "팩스", "", { type: "tel" })}
          {text("email", "이메일", "col-span-2", { type: "email" })}
          {text("sido", "도/광역시")}
          {text("sigungu", "시/군/구")}
          {text("district", "구")}
          {text("receiptDate", "접수일 *", "", { type: "date" })}
          {text("addressDetail", "상세주소", "col-span-2 min-[720px]:col-span-6")}
        </div>
      </section>

      <section aria-label="주문 품목" className="overflow-x-auto">
        <table className="w-full min-w-[560px] table-fixed border-collapse border-t border-l border-[#c9d1de] text-[13px] tabular-nums">
          <colgroup>
            <col />
            <col className="w-[110px]" />
            <col className="w-[110px]" />
            <col className="w-[140px]" />
            <col className="w-[130px]" />
            <col className="w-[60px]" />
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
              const error = (field: string) => errors[`items.${index}.${field}`];
              const box = (field: string) => `${cell} ${error(field) ? "bg-red-50" : ""}`;
              return (
                <tr key={index}>
                  <td className={box("product")}>
                    <input aria-label={`${index + 1}번 품목`} className={input} list="sheet-products" value={item.product} onChange={(e) => setItem(index, { product: e.target.value })} />
                  </td>
                  <td className={box("spec")}>
                    <input aria-label={`${index + 1}번 규격`} className={input} list="sheet-specs" value={item.spec} onChange={(e) => setItem(index, { spec: e.target.value })} />
                  </td>
                  <td className={box("qty")}>
                    <input aria-label={`${index + 1}번 주문수량`} className={`${input} text-right`} inputMode="numeric" value={item.qty} onChange={(e) => setItem(index, { qty: withCommas(e.target.value) })} />
                  </td>
                  <td className={box("unitPrice")}>
                    <span className="flex items-center">
                      {lines[index]?.isTemp && (
                        <span className="pl-1.5">
                          <TempBadge />
                        </span>
                      )}
                      <input aria-label={`${index + 1}번 단가`} className={`${input} text-right`} inputMode="numeric" value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: withCommas(e.target.value) })} />
                    </span>
                  </td>
                  <td className={`${cell} px-2 text-right`}>{money(numberOf(item.qty) * numberOf(item.unitPrice))}</td>
                  <td className={`${cell} text-center`}>
                    <button
                      type="button"
                      aria-label={`${index + 1}번 품목 지우기`}
                      title="이 품목 지우기"
                      disabled={draft.items.length === 1}
                      className="cursor-pointer px-2 text-[16px] text-muted hover:text-red-700 disabled:cursor-default disabled:opacity-30"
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
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass} onClick={() => onChange({ items: [...draft.items, { ...EMPTY_ITEM }] })}>
            + 품목 추가
          </button>
          {Object.entries(errors)
            .filter(([key]) => key.startsWith("items"))
            .slice(0, 1)
            .map(([key, value]) => (
              <span key={key} className="text-[12px] text-red-700">
                {value}
              </span>
            ))}
        </div>
      </section>

      <section aria-label="배송·결제·메모">
        <div className={grid}>
          <Cell label="하차방식(수작업, 지게차)">
            <select className={input} value={draft.unloadMethod} onChange={(e) => onChange({ unloadMethod: e.target.value as ReceiptInput["unloadMethod"] })}>
              <option value="">-</option>
              {Object.entries(UNLOAD_METHODS).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </Cell>
          {text("floorInfo", "지상/지하", "", { list: "sheet-floors" })}
          {amount("undergroundTruckFee", "지하독차(원)")}
          {amount("deliveryFee", "배송료(원)")}
          {text("paymentTerms", "결제일", "col-span-2", { list: "sheet-payments" })}
          <Cell label="특이사항" span="col-span-2 min-[720px]:col-span-3">
            <textarea className={`${input} h-16 resize-none py-1.5`} value={draft.specialNote} onChange={(e) => onChange({ specialNote: e.target.value })} />
          </Cell>
          <Cell label="비고 (견적서 비고에도 나옵니다)" span="col-span-2 min-[720px]:col-span-3">
            <textarea className={`${input} h-16 resize-none py-1.5`} value={draft.memo} onChange={(e) => onChange({ memo: e.target.value })} />
          </Cell>
        </div>
      </section>
    </div>
  );
}
