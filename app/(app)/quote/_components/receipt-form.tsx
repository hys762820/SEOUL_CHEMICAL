"use client";

// 직원이 통화하면서 입력하는 접수 화면. 입력 순서: 전화번호 → 아파트 확인 → 품목·수량 → 배송 조건 → 메모

import { useRef, useState, useTransition } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { loadCustomerAction, saveReceiptAction, type SaveResult } from "../_lib/actions";
import type { CustomerDetail, CustomerMatch, RecentReceipt } from "../_lib/db";
import { phoneDigits, withCommas } from "../_lib/format";
import {
  CUSTOM,
  EMPTY_ITEM,
  FLOOR_OPTIONS,
  PAYMENT_SUGGESTIONS,
  PRODUCTS,
  SPECS,
  UNLOAD_METHODS,
  emptyReceipt,
  itemSpecKg,
  type CustomerFields,
  type FieldErrors,
  type ItemInput,
  type ReceiptInput,
  type UnloadMethod,
} from "../_lib/receipt";
import { DateField, Field, formatPhoneInput, inputClass } from "./fields";
import { PhoneSearch } from "./phone-search";

const CUSTOMER_KEYS: (keyof CustomerFields)[] = [
  "apartmentName",
  "contactName",
  "mobile",
  "officePhone",
  "fax",
  "email",
  "sido",
  "sigungu",
  "district",
  "addressDetail",
];

const buttonClass =
  "cursor-pointer rounded-md border border-line bg-white px-3 py-1.5 text-[12.5px] font-semibold text-muted hover:bg-brand-sky-pale hover:text-brand-navy focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";

export function ReceiptForm({ today }: { today: string }) {
  const [input, setInput] = useState<ReceiptInput>(() => emptyReceipt(today));
  const [phoneQuery, setPhoneQuery] = useState("");
  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  /** 자동으로 채운 값. 다른 거래처나 후보를 고르면 이 값만 지운다. */
  const [autoFilled, setAutoFilled] = useState<Partial<CustomerFields>>({});
  const [updateCustomer, setUpdateCustomer] = useState(false);
  /** 고른 AI 후보의 출처. 직원이 맞는지 확인한다. */
  const [sourceUrl, setSourceUrl] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<SaveResult | null>(null);
  const [loadMessage, setLoadMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [formKey, setFormKey] = useState(0);
  const latestPick = useRef(0);

  const set = <K extends keyof ReceiptInput>(key: K, value: ReceiptInput[K]) =>
    setInput((prev) => ({ ...prev, [key]: value }));

  const setItem = (index: number, patch: Partial<ItemInput>) =>
    setInput((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));

  /** 앞서 자동으로 채운 값을 지운 입력 상태 */
  function withoutFilled(prev: ReceiptInput): ReceiptInput {
    const next = { ...prev };
    for (const key of CUSTOMER_KEYS) {
      if (autoFilled[key] && next[key] === autoFilled[key]) next[key] = "";
    }
    return next;
  }

  async function pickCustomer(customerId: number, match?: CustomerMatch) {
    const request = ++latestPick.current;
    setLoading(true);
    setLoadMessage("");
    setResult(null);
    try {
      const loaded = await loadCustomerAction(customerId);
      if (request !== latestPick.current) return;
      if (!loaded.ok) return setLoadMessage(loaded.message);

      const fields = { ...loaded.customer.fields };
      // 검색에 맞은 번호가 있으면 그 번호를 채운다.
      if (match) {
        const key = ({ mobile: "mobile", office: "officePhone", fax: "fax" } as const)[match.phoneType];
        fields[key] = match.phone;
      }

      // 이미 입력한 칸은 덮어쓰지 않고 빈 칸만 채운다.
      const base = withoutFilled(input);
      const filled: Partial<CustomerFields> = {};
      for (const key of CUSTOMER_KEYS) {
        if (!base[key].trim() && fields[key]) filled[key] = fields[key];
      }
      setInput((prev) => {
        const next = withoutFilled(prev);
        for (const key of CUSTOMER_KEYS) {
          if (!next[key].trim() && fields[key]) next[key] = fields[key];
        }
        return next;
      });
      setSelected({ ...loaded.customer, fields });
      setAutoFilled(filled);
      setSourceUrl("");
      setUpdateCustomer(false);
      setErrors({});
    } catch {
      if (request === latestPick.current) setLoadMessage("거래처를 불러오는 요청에 실패했습니다.");
    } finally {
      if (request === latestPick.current) setLoading(false);
    }
  }

  /** 신규 거래처로 입력한다. 찾은 후보를 골랐으면 이름과 빈 주소 칸을 채운다. */
  function startNewCustomer(candidate?: PhoneCandidate) {
    latestPick.current += 1;
    setLoading(false);
    setLoadMessage("");
    setResult(null);

    const next = withoutFilled(input);
    // 010 으로 시작하면 핸드폰, 아니면 사무실번호 칸에 넣는다.
    const phoneKey = phoneDigits(phoneQuery).startsWith("010") ? "mobile" : "officePhone";
    if (phoneQuery && !next[phoneKey]) next[phoneKey] = phoneQuery;

    const filled: Partial<CustomerFields> = {};
    if (candidate) {
      next.apartmentName = filled.apartmentName = candidate.name;
      for (const key of ["sido", "sigungu", "addressDetail"] as const) {
        if (!next[key].trim() && candidate[key]) next[key] = filled[key] = candidate[key];
      }
    }
    setInput(next);
    setAutoFilled(filled);
    setSourceUrl(candidate?.sourceUrl ?? "");
    setSelected(null);
    setUpdateCustomer(false);
  }

  function reset() {
    latestPick.current += 1;
    setInput(emptyReceipt(today));
    setPhoneQuery("");
    setSelected(null);
    setAutoFilled({});
    setSourceUrl("");
    setUpdateCustomer(false);
    setErrors({});
    setLoadMessage("");
    setLoading(false);
    setFormKey((k) => k + 1);
  }

  function save(allowDuplicate = false) {
    if (saving || loading) return;
    startSaving(async () => {
      let saved: SaveResult;
      try {
        saved = await saveReceiptAction({
          input,
          customerId: selected?.customerId ?? null,
          updateCustomer,
          allowDuplicate,
        });
      } catch {
        saved = { status: "error", message: "저장 요청에 실패했습니다. 입력한 내용은 그대로 있습니다." };
      }
      if (saved.status === "saved") reset();
      setErrors(saved.status === "invalid" ? saved.errors : {});
      setResult(saved);
    });
  }

  /** 과거 접수의 품목·규격·수량·단가를 새 접수에 복사한다. 임의 단가는 복사하지 않는다. */
  function copyReceipt(receipt: RecentReceipt) {
    set(
      "items",
      receipt.items.map((item) => {
        const spec = item.specKg === null ? (item.specText ?? "") : String(item.specKg);
        const listedProduct = PRODUCTS.includes(item.productName);
        const listedSpec = SPECS.includes(spec);
        return {
          product: listedProduct ? item.productName : CUSTOM,
          customProduct: listedProduct ? "" : item.productName,
          spec: !spec || listedSpec ? spec : CUSTOM,
          customSpec: listedSpec ? "" : spec,
          qty: item.qty === null ? "" : withCommas(String(item.qty)),
          unitPrice: item.unitPrice === null || item.priceIsTemp ? "" : withCommas(String(item.unitPrice)),
        };
      }),
    );
  }

  const differs = selected
    ? CUSTOMER_KEYS.filter((key) => input[key].trim() && input[key].trim() !== selected.fields[key])
    : [];
  const conflicts = differs.filter((key) => selected?.fields[key]);

  const numberOf = (text: string) => Number(text.replace(/,/g, "")) || 0;
  const totalAmount = input.items.reduce((sum, i) => sum + numberOf(i.qty) * numberOf(i.unitPrice), 0);
  const totalWeight = input.items.reduce((sum, i) => sum + numberOf(i.qty) * (itemSpecKg(i) || 0), 0);

  const text = (key: keyof CustomerFields, label: string, options: { required?: boolean; type?: string; className?: string } = {}) => (
    <Field label={label} required={options.required} error={errors[key]} className={options.className}>
      <input
        className={inputClass}
        type={options.type ?? "text"}
        autoComplete="off"
        aria-invalid={Boolean(errors[key])}
        value={input[key]}
        onChange={(e) => set(key, options.type === "tel" ? formatPhoneInput(e.target) : e.target.value)}
      />
    </Field>
  );

  const checkbox = (key: "isQuoted" | "isOrdered", label: string) => (
    <label className="flex cursor-pointer items-center gap-1.5 font-semibold">
      <input type="checkbox" className="size-4 accent-brand-navy" checked={input[key]} onChange={(e) => set(key, e.target.checked)} />
      {label}
    </label>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1fr)_320px]">
      <form
        key={formKey}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        // 통화 중 Enter 로 저장되지 않게 한다. Ctrl+Enter 로 저장한다.
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            save();
          } else if (e.target instanceof HTMLInputElement) {
            e.preventDefault();
          }
        }}
      >
        <Panel>
          <PhoneSearch
            value={phoneQuery}
            onChange={setPhoneQuery}
            onPick={(match) => pickCustomer(match.customerId, match)}
            onNew={startNewCustomer}
          />
          <p aria-live="polite" className="mt-2 text-[12.5px] font-semibold text-brand-navy">
            {loading ? "거래처를 불러오는 중" : selected ? `기존 거래처: ${selected.fields.apartmentName}` : "신규 거래처로 등록됩니다."}
            {selected && (
              <button type="button" className={`${buttonClass} ml-2`} onClick={() => startNewCustomer()}>
                선택 해제
              </button>
            )}
          </p>
          {sourceUrl && (
            <a href={sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[12.5px] font-bold text-brand-sky underline">
              고른 AI 후보의 출처 확인하기
            </a>
          )}
          {loadMessage && (
            <p role="alert" className="mt-1 text-[12px] text-red-700">
              {loadMessage}
            </p>
          )}

          <div className="mt-3 grid grid-cols-1 gap-3 min-[720px]:grid-cols-3">
            {text("apartmentName", "아파트명", { required: true, className: "min-[720px]:col-span-2" })}
            {text("contactName", "담당자")}
            {text("mobile", "핸드폰", { type: "tel" })}
            {text("officePhone", "사무실번호", { type: "tel" })}
            {text("fax", "팩스", { type: "tel" })}
            {text("sido", "도/광역시")}
            {text("sigungu", "시/군/구")}
            {text("district", "구 (시 아래)")}
            {text("addressDetail", "상세주소", { className: "min-[720px]:col-span-2" })}
            {text("email", "이메일", { type: "email" })}
          </div>

          {conflicts.length > 0 && selected && (
            <p className="mt-3 text-[12.5px] text-muted">
              저장된 거래처 정보와 다른 칸이 {conflicts.length}개 있습니다.
              <button
                type="button"
                className={`${buttonClass} ml-2`}
                onClick={() =>
                  setInput((prev) => ({
                    ...prev,
                    ...Object.fromEntries(conflicts.map((key) => [key, selected.fields[key]])),
                  }))
                }
              >
                기존 정보로 바꾸기
              </button>
            </p>
          )}
          {differs.length > 0 && (
            <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold">
              <input type="checkbox" className="size-4 accent-brand-navy" checked={updateCustomer} onChange={(e) => setUpdateCustomer(e.target.checked)} />
              바뀐 내용을 거래처 정보에도 저장
            </label>
          )}
        </Panel>

        <Panel>
          {input.items.map((item, index) => {
            const error = (key: string) => errors[`items.${index}.${key}`];
            return (
              <div key={index} className="mb-3 grid grid-cols-1 gap-3 border-b border-line-soft pb-3 min-[720px]:grid-cols-4">
                <Field label="품목" required error={error("product")}>
                  <select className={inputClass} aria-invalid={Boolean(error("product"))} value={item.product} onChange={(e) => setItem(index, { product: e.target.value })}>
                    <option value="">선택</option>
                    {PRODUCTS.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                    <option value={CUSTOM}>직접입력</option>
                  </select>
                  {item.product === CUSTOM && (
                    <input className={`${inputClass} mt-1`} aria-label="품목 직접입력" placeholder="품목 이름" value={item.customProduct} onChange={(e) => setItem(index, { customProduct: e.target.value })} />
                  )}
                </Field>
                <Field label="규격(kg)" required error={error("spec")}>
                  <select className={inputClass} aria-invalid={Boolean(error("spec"))} value={item.spec} onChange={(e) => setItem(index, { spec: e.target.value })}>
                    <option value="">선택</option>
                    {SPECS.map((spec) => (
                      <option key={spec}>{spec}</option>
                    ))}
                    <option value={CUSTOM}>직접입력</option>
                  </select>
                  {item.spec === CUSTOM && (
                    <input className={`${inputClass} mt-1`} aria-label="규격 직접입력" placeholder="예: 10, 17리터" value={item.customSpec} onChange={(e) => setItem(index, { customSpec: e.target.value })} />
                  )}
                </Field>
                <Field label="주문수량(포)" required error={error("qty")}>
                  <input className={inputClass} inputMode="numeric" aria-invalid={Boolean(error("qty"))} value={item.qty} onChange={(e) => setItem(index, { qty: withCommas(e.target.value) })} />
                </Field>
                <Field label="단가(포, 원)" error={error("unitPrice")}>
                  <input className={inputClass} inputMode="numeric" aria-invalid={Boolean(error("unitPrice"))} value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: withCommas(e.target.value) })} />
                </Field>
                {input.items.length > 1 && (
                  <button type="button" className={`${buttonClass} justify-self-start`} onClick={() => set("items", input.items.filter((_, i) => i !== index))}>
                    이 품목 삭제
                  </button>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className={buttonClass} onClick={() => set("items", [...input.items, { ...EMPTY_ITEM }])}>
              + 품목 추가
            </button>
            <p className="font-bold text-brand-navy">
              금액 {totalAmount.toLocaleString("ko-KR")}원 · 중량 {totalWeight.toLocaleString("ko-KR")}kg
            </p>
          </div>
          {errors.items && <p className="mt-1 text-[12px] text-red-700">{errors.items}</p>}
        </Panel>

        <Panel>
          <div className="grid grid-cols-1 gap-3 min-[720px]:grid-cols-3">
            <fieldset>
              <legend className="mb-1 text-[12.5px] font-semibold text-muted">하차방식</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1 py-1.5">
                {(Object.entries(UNLOAD_METHODS) as [UnloadMethod, string][]).map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input type="radio" name="unloadMethod" className="size-4 accent-brand-navy" checked={input.unloadMethod === value} onChange={() => set("unloadMethod", value)} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="지상/지하">
              <select className={inputClass} value={input.floorInfo} onChange={(e) => set("floorInfo", e.target.value)}>
                <option value="">선택</option>
                {FLOOR_OPTIONS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </Field>
            <Field label="지하독차 비용(원)" error={errors.undergroundTruckFee}>
              <input className={inputClass} inputMode="numeric" aria-invalid={Boolean(errors.undergroundTruckFee)} value={input.undergroundTruckFee} onChange={(e) => set("undergroundTruckFee", withCommas(e.target.value))} />
            </Field>
            <Field label="배송료(원)" error={errors.deliveryFee}>
              <input className={inputClass} inputMode="numeric" aria-invalid={Boolean(errors.deliveryFee)} value={input.deliveryFee} onChange={(e) => set("deliveryFee", withCommas(e.target.value))} />
            </Field>
            <DateField label="접수일" required error={errors.receiptDate} value={input.receiptDate} onChange={(v) => set("receiptDate", v)} />
            <Field label="결제일">
              <input className={inputClass} list="quote-payment-terms" placeholder="예: 10일, 25일" value={input.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} />
              <datalist id="quote-payment-terms">
                {PAYMENT_SUGGESTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </Field>
            <div className="flex items-center gap-5">
              {checkbox("isQuoted", "견적")}
              {checkbox("isOrdered", "발주")}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[720px]:grid-cols-2">
            <Field label="특이사항">
              <textarea className={inputClass} rows={2} value={input.specialNote} onChange={(e) => set("specialNote", e.target.value)} />
            </Field>
            <Field label="비고">
              <textarea className={inputClass} rows={2} value={input.memo} onChange={(e) => set("memo", e.target.value)} />
            </Field>
          </div>

          <div aria-live="polite" className="mt-3">
            {result?.status === "saved" && <p className="font-bold text-brand-navy">저장했습니다. 견적번호 {result.quoteNo}</p>}
            {result?.status === "invalid" && <p className="text-red-700">표시한 칸을 확인하세요.</p>}
            {result?.status === "error" && <p className="text-red-700">{result.message}</p>}
            {result?.status === "duplicate" && (
              <div className="rounded-md border border-[#e0a100] bg-[#fff7e0] px-3 py-2 text-[#7a5200]">
                <p className="font-bold">같은 전화번호를 가진 거래처가 있습니다.</p>
                {result.customers.map((c) => (
                  <button key={c.customerId} type="button" className={`${buttonClass} mt-1 mr-2`} onClick={() => pickCustomer(c.customerId)}>
                    {c.name} ({c.phone}) 선택
                  </button>
                ))}
                <button type="button" className={`${buttonClass} mt-1`} disabled={saving} onClick={() => save(true)}>
                  그래도 신규 거래처로 저장
                </button>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <small className="mr-auto text-[12px] text-faint">Ctrl+Enter 로 저장</small>
            <button type="button" className={buttonClass} onClick={() => { reset(); setResult(null); }}>
              새로 입력
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="cursor-pointer rounded-md bg-brand-navy px-5 py-2 font-bold text-white hover:bg-brand-navy-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50"
            >
              {saving ? "저장 중" : "저장"}
            </button>
          </div>
        </Panel>
      </form>

      <aside>
        <Panel>
          <h2 className="mb-2 font-extrabold">이 거래처 최근 접수</h2>
          {!selected && <p className="text-[12.5px] text-faint">거래처를 선택하면 최근 접수 5건이 보입니다.</p>}
          {selected && selected.recent.length === 0 && <p className="text-[12.5px] text-faint">접수 이력이 없습니다.</p>}
          {selected?.recent.map((receipt) => (
            <div key={receipt.id} className="border-t border-line-soft py-2.5">
              <p className="font-bold">
                {receipt.receiptDate} <span className="font-normal text-faint">{receipt.quoteNo}</span>
              </p>
              {receipt.items.map((item, i) => (
                <p key={i} className="text-[12.5px] text-muted">
                  {item.productName} {item.specKg !== null ? `${item.specKg}kg ` : item.specText && `${item.specText} `}
                  {item.qty !== null && `${item.qty.toLocaleString("ko-KR")}포`}
                  {item.unitPrice !== null && ` · ${item.unitPrice.toLocaleString("ko-KR")}원${item.priceIsTemp ? " (임시 단가)" : ""}`}
                </p>
              ))}
              <button type="button" className={`${buttonClass} mt-1`} onClick={() => copyReceipt(receipt)}>
                이전 접수 불러오기
              </button>
            </div>
          ))}
        </Panel>
      </aside>
    </div>
  );
}
