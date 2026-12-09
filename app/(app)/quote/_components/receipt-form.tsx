"use client";

// 직원이 통화하면서 입력하는 접수 화면.
// 입력 순서: 01 거래처(전화번호 → 아파트 확인) → 02 품목·수량 → 03 배송 조건·결제(결제일, 특이사항, 비고)

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { PageHead } from "@/app/(app)/page-frame";
import type { AddressHit } from "../_adapters/address-search/types";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { loadCustomerAction, saveReceiptAction, type SaveResult } from "../_lib/actions";
import type { CustomerDetail, CustomerMatch, RecentReceipt } from "../_lib/db";
import { DRAFT_KEY, hasContent, parseDrafts, removeDraft, saveDraft, upgradeItem, type Draft, type DraftData } from "../_lib/draft";
import { estimateFromInput, estimateTotals, lineFromInput, type VatMode } from "../_lib/estimate";
import { phoneDigits, withCommas } from "../_lib/format";
import {
  EMPTY_ITEM,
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
import { useStored } from "../_lib/use-stored";
import { Combo } from "./combo";
import { EstimatePreview } from "./estimate-preview";
import { AddressFields } from "./address-search";
import { assignNextPreset, useTemplateOwner } from "./estimate-template";
import { buttonClass, Choices, DateField, Field, FloorField, formatPhoneInput, GrowingTextarea, headPrimaryButtonClass, headSecondaryButtonClass, inputClass, smallButtonClass, smallPrimaryButtonClass } from "./fields";
import { LeaveDialog, SavedDialog, useLeaveGuard } from "./leave-guard";
import { PaymentMethodField } from "./payment-method";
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

const STEPS = ["거래처 정보", "주문 품목", "배송조건·결제"];

/**
 * 거래처 칸이 견적서 미리보기의 어느 칸에 들어가는지(EstimateDocument 의 highlight 이름).
 * 칸을 누르면 미리보기의 그 칸에 연노랑이 차올라 어디에 반영되는지 보여 준다. 견적서에 나오지 않는 칸은 없다.
 */
const FIELD_HL: Partial<Record<keyof CustomerFields, string>> = {
  apartmentName: "to.name",
  contactName: "manager",
  officePhone: "info.phone",
  mobile: "info.phone",
  fax: "info.fax",
  sido: "conditions",
  sigungu: "conditions",
};

/** 수량·단가를 고치면 바뀌는 칸: 그 줄의 공급가액·세액·합계, 합계 줄, 합계금액 */
const itemMoney = (index: number) => `item:${index}:supply item:${index}:vat item:${index}:total totals grand`;

/** 오류가 난 칸이 몇 번째 단계에 있는지 */
function stepOfError(key: string): number {
  if (key.startsWith("items")) return 1;
  if (["undergroundTruckFee", "deliveryFee"].includes(key)) return 2;
  return 0;
}

/** 거래처를 골랐을 때 지난 거래에서 가져온 것과 없는 것을 알려 준다. */
function LoadedNote({ fields }: { fields: CustomerFields }) {
  const parts: [string, string][] = [
    ["팩스 번호", fields.fax],
    ["상세주소", fields.addressDetail],
  ];
  const loaded = parts.filter(([, value]) => value).map(([name]) => name);
  const missing = parts.filter(([, value]) => !value).map(([name]) => name);

  return (
    <p className="mt-1 text-[12.5px] text-muted">
      {loaded.length > 0 && `지난 거래에서 불러옴: ${loaded.join(", ")}`}
      {loaded.length > 0 && missing.length > 0 && " · "}
      {missing.length > 0 && <strong className="text-[#7a5200]">이력에 없음: {missing.join(", ")}</strong>}
    </p>
  );
}

export function ReceiptForm({ today }: { today: string }) {
  /** 로그인한 사람(이 사람의 브라우저에 저장한 견적서 양식을 쓴다) */
  const owner = useTemplateOwner();
  const [input, setInput] = useState<ReceiptInput>(() => emptyReceipt(today));
  const [phoneQuery, setPhoneQuery] = useState("");
  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  /** 자동으로 채운 값. 다른 거래처나 후보를 고르면 이 값만 지운다. */
  const [autoFilled, setAutoFilled] = useState<Partial<CustomerFields>>({});
  const [updateCustomer, setUpdateCustomer] = useState(false);
  /** 고른 AI 후보의 출처. 직원이 맞는지 확인한다. */
  const [sourceUrl, setSourceUrl] = useState("");
  const [step, setStep] = useState(0);
  const [vatMode, setVatMode] = useState<VatMode>("excluded");
  /** 한꺼번에 지우려고 고른 품목 줄 번호 */
  const [checked, setChecked] = useState<number[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<SaveResult | null>(null);
  const [loadMessage, setLoadMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [formKey, setFormKey] = useState(0);
  /** 마지막으로 임시저장한 내용. 지금 내용과 같으면 나갈 때 묻지 않는다. */
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const latestPick = useRef(0);
  const draftId = useRef<string | null>(null);
  const router = useRouter();
  const drafts = parseDrafts(useStored(DRAFT_KEY));

  const data: DraftData = { input, phoneQuery, selected, autoFilled, updateCustomer, sourceUrl, step, vatMode };
  const dirty = hasContent(input, phoneQuery, today);
  const snapshot = JSON.stringify({ input, phoneQuery, customer: selected?.customerId ?? null });
  const unsaved = dirty && snapshot !== savedSnapshot;

  function storeDraft(content: DraftData): boolean {
    draftId.current ??= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return saveDraft({ ...content, id: draftId.current, savedAt: new Date().toISOString() });
  }

  function saveTemporarily(): boolean {
    const ok = storeDraft(data);
    if (ok) setSavedSnapshot(snapshot);
    setDraftMessage(ok ? "임시저장했습니다." : "이 브라우저에는 임시저장할 수 없습니다.");
    return ok;
  }

  // 뒤로 가기처럼 물어볼 수 없이 화면을 벗어나면 자동으로 임시저장한다.
  const latest = useRef({ data, unsaved });
  useEffect(() => {
    latest.current = { data, unsaved };
  });
  useEffect(
    () => () => {
      const current = latest.current;
      if (!current.unsaved) return;
      draftId.current ??= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      saveDraft({ ...current.data, id: draftId.current, savedAt: new Date().toISOString() });
    },
    [],
  );

  useLeaveGuard(unsaved, setLeaveTo);

  /** 고친 칸의 오류 표시는 바로 지운다. */
  function clearErrors(keys: string[]) {
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !keys.includes(key))));
  }

  const set = <K extends keyof ReceiptInput>(key: K, value: ReceiptInput[K]) => {
    setDraftMessage("");
    clearErrors([key]);
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  /** 주소 검색에서 고른 주소로 도/광역시 · 시/군/구 · 구를 채운다(주소 · 상세주소는 AddressFields 가 채움) */
  const applyRegion = (hit: AddressHit) => {
    setDraftMessage("");
    clearErrors(["sido", "sigungu", "district"]);
    setInput((prev) => ({ ...prev, sido: hit.sido, sigungu: hit.sigungu, district: hit.district }));
  };

  const setItem = (index: number, patch: Partial<ItemInput>) => {
    setDraftMessage("");
    clearErrors(Object.keys(patch).map((key) => `items.${index}.${key}`));
    setInput((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  };

  /** 단계를 바꾼다. focus 면 그 단계의 첫 칸으로 커서를 옮긴다. */
  function goTo(next: number, focus = true) {
    // 숨은 칸에는 커서를 둘 수 없으므로 화면을 먼저 바꾼다.
    flushSync(() => setStep(next));
    if (focus) {
      document.getElementById(`quote-step-${next}`)?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    }
  }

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
    // 010 으로 시작하면 핸드폰, 고른 단지의 관리사무소 팩스와 같으면 팩스, 아니면 사무실번호 칸에 넣는다.
    const queryDigits = phoneDigits(phoneQuery);
    const phoneKey = queryDigits.startsWith("010")
      ? "mobile"
      : candidate?.fax && phoneDigits(candidate.fax) === queryDigits
        ? "fax"
        : "officePhone";
    if (phoneQuery && !next[phoneKey]) next[phoneKey] = phoneQuery;

    const filled: Partial<CustomerFields> = {};
    if (candidate) {
      next.apartmentName = filled.apartmentName = candidate.name;
      for (const key of ["sido", "sigungu", "addressDetail"] as const) {
        if (!next[key].trim() && candidate[key]) next[key] = filled[key] = candidate[key];
      }
      // 공동주택 공공자료면 관리사무소 전화 · 팩스도 빈 칸에 채운다
      if (candidate.tel && !next.officePhone.trim()) next.officePhone = filled.officePhone = candidate.tel;
      if (candidate.fax && !next.fax.trim()) next.fax = filled.fax = candidate.fax;
    }
    setInput(next);
    setAutoFilled(filled);
    setSourceUrl(candidate?.sourceUrl ?? "");
    setSelected(null);
    setUpdateCustomer(false);
  }

  /** 빈 화면으로 되돌린다. 임시저장해 둔 것은 지우지 않는다. */
  function reset() {
    latestPick.current += 1;
    draftId.current = null;
    // 화면을 벗어날 때 지운 내용이 다시 임시저장되지 않게 한다.
    latest.current = { ...latest.current, unsaved: false };
    setInput(emptyReceipt(today));
    setPhoneQuery("");
    setSelected(null);
    setAutoFilled({});
    setSourceUrl("");
    setUpdateCustomer(false);
    setStep(0);
    setVatMode("excluded");
    setChecked([]);
    setSavedSnapshot("");
    setDraftMessage("");
    setErrors({});
    setLoadMessage("");
    setLoading(false);
    setFormKey((k) => k + 1);
  }

  function resume(draft: Draft) {
    latestPick.current += 1;
    draftId.current = draft.id;
    const restored = { ...emptyReceipt(today), ...draft.input, items: draft.input.items.map(upgradeItem) };
    setVatMode(draft.vatMode ?? "excluded");
    setChecked([]);
    setInput(restored);
    setPhoneQuery(draft.phoneQuery ?? "");
    setSelected(draft.selected ?? null);
    setAutoFilled(draft.autoFilled ?? {});
    setSourceUrl(draft.sourceUrl ?? "");
    setUpdateCustomer(draft.updateCustomer === true);
    setStep(Math.min(Math.max(draft.step ?? 0, 0), STEPS.length - 1));
    setSavedSnapshot(
      JSON.stringify({ input: restored, phoneQuery: draft.phoneQuery ?? "", customer: draft.selected?.customerId ?? null }),
    );
    setDraftMessage("임시저장한 접수를 불러왔습니다.");
    setErrors({});
    setResult(null);
    setLoading(false);
    setFormKey((k) => k + 1);
  }

  function leave(keep: boolean) {
    const href = leaveTo;
    setLeaveTo(null);
    if (!href) return;
    if (!keep) reset();
    else if (!saveTemporarily()) return;
    else latest.current = { ...latest.current, unsaved: false };
    router.push(href);
  }

  /** 저장한 접수를 알리는 팝업 */
  const [savedOpen, setSavedOpen] = useState(false);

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
      if (saved.status === "saved") {
        // 미리보기에서 고른 양식(있으면)을 이 접수에 이어 붙인다
        assignNextPreset(owner, saved.receiptId);
        if (draftId.current) removeDraft(draftId.current);
        reset();
        setSavedOpen(true);
      }
      const found = saved.status === "invalid" ? saved.errors : {};
      setErrors(found);
      const first = Object.keys(found).map(stepOfError).sort()[0];
      if (first !== undefined) setStep(first);
      setResult(saved);
    });
  }

  /** 과거 접수의 팩스·주소와 품목·규격·수량·단가를 새 접수에 복사한다. 임의단가는 복사하지 않는다. */
  function copyReceipt(receipt: RecentReceipt) {
    setInput((prev) => ({
      ...prev,
      ...(receipt.fax ? { fax: receipt.fax } : {}),
      ...(receipt.addressDetail
        ? {
            sido: receipt.sido,
            sigungu: receipt.sigungu,
            district: receipt.district,
            addressDetail: receipt.addressDetail,
          }
        : {}),
    }));
    setChecked([]);
    set(
      "items",
      receipt.items.map((item) => ({
        product: item.productName,
        spec: item.specKg === null ? (item.specText ?? "") : String(item.specKg),
        qty: item.qty === null ? "" : withCommas(String(item.qty)),
        unitPrice: item.unitPrice === null || item.priceIsTemp ? "" : withCommas(String(item.unitPrice)),
      })),
    );
    goTo(1);
  }

  const differs = selected
    ? CUSTOMER_KEYS.filter((key) => input[key].trim() && input[key].trim() !== selected.fields[key])
    : [];
  const conflicts = differs.filter((key) => selected?.fields[key]);

  const numberOf = (text: string) => Number(text.replace(/,/g, "")) || 0;
  const estimate = estimateFromInput(input, vatMode);

  // 지금 입력 중인 칸(data-hl)을 미리보기의 칸 이름으로 바꾼다. 품목 번호는 견적서의 줄 번호로 바꾼다(빈 품목은 견적서에 없다).
  const [focusHl, setFocusHl] = useState("");
  const lineOf: (number | null)[] = [];
  input.items.reduce((count, item, index) => {
    const line = lineFromInput(item);
    const shown = Boolean(line.product || line.qty > 0);
    lineOf[index] = shown ? count : null;
    return shown ? count + 1 : count;
  }, 0);
  const highlight = new Set(
    focusHl
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((token) => {
        const item = token.match(/^item:(\d+):(\w+)$/);
        if (!item) return [token];
        const line = lineOf[Number(item[1])];
        return line === null || line === undefined ? [] : [`row:${line}:${item[2]}`];
      }),
  );
  const totals = estimateTotals(estimate);
  const totalWeight = input.items.reduce((sum, i) => sum + numberOf(i.qty) * (itemSpecKg(i) || 0), 0);

  /** 고른 품목 줄을 지운다. 모두 지우면 빈 줄 하나를 남긴다. */
  function removeChecked() {
    const rest = input.items.filter((_, index) => !checked.includes(index));
    set("items", rest.length > 0 ? rest : [{ ...EMPTY_ITEM }]);
    setChecked([]);
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !key.startsWith("items"))));
  }

  const text = (key: keyof CustomerFields, label: string, options: { required?: boolean; type?: string; className?: string } = {}) => (
    <Field label={label} required={options.required} error={errors[key]} className={options.className} hl={FIELD_HL[key]}>
      <input
        className={inputClass}
        type={options.type ?? "text"}
        autoComplete="off"
        placeholder={`${label} 입력`}
        aria-invalid={Boolean(errors[key])}
        value={input[key]}
        onChange={(e) => set(key, options.type === "tel" ? formatPhoneInput(e.target) : e.target.value)}
      />
    </Field>
  );

  const money = (key: "deliveryFee" | "undergroundTruckFee", label: string) => (
    <Field label={label} error={errors[key]} hl={key === "deliveryFee" ? "fee:deliveryFee totals grand" : "fee:truckFee totals grand"}>
      <input className={inputClass} inputMode="numeric" placeholder="원" aria-invalid={Boolean(errors[key])} value={input[key]} onChange={(e) => set(key, withCommas(e.target.value))} />
    </Field>
  );

  const panelProps = (index: number) => ({
    id: `quote-step-${index}`,
    role: "tabpanel",
    "aria-labelledby": `quote-tab-${index}`,
    hidden: step !== index,
  });

  return (
    // 넓은 화면에서는 담당자가 고른 크기(브라우저 110% 에서 이 화면 90% 를 본 크기 = 0.99)로 그린다(--quote-zoom). 휴대폰은 그대로다.
    // zoom 안에서는 100vw 가 화면 너비 그대로라, 접수 칸 너비 계산에서 배율로 나눠 브라우저 배율과 같게 맞춘다.
    <div className="@container [--quote-form-height:608px] [--quote-zoom:1] [zoom:var(--quote-zoom)] min-[900px]:[--quote-zoom:0.99]">
    {/*
      접수 칸은 사이드바를 접어도 같은 너비로 둔다(화면 폭 - 760px, 최대 760px). 나머지 폭은 견적서 미리보기가 쓴다.
      사이드바를 접어 생긴 자리는 오른쪽 견적서 미리보기가 쓴다.
    */}
    <div className="grid grid-cols-1 items-start gap-x-4 @min-[900px]:grid-cols-[minmax(0,min(calc(100vw_/_var(--quote-zoom)_-_760px),760px))_minmax(360px,1fr)]">
      {/* 제목 줄. 이력관리와 같은 간격이다. 작성 완료는 마지막 3단계 아래에 있다(Ctrl+Enter 로도 저장). */}
      <div className="mb-3 @min-[900px]:col-span-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 [&>div:first-child]:mb-0">
          <PageHead title="접수" />
          {/* 자리가 좁아 견적서가 아래에 있을 때만 보인다. */}
          <button
            type="button"
            className={`${headSecondaryButtonClass} @min-[900px]:hidden`}
            onClick={() => document.getElementById("quote-preview")?.scrollIntoView({ behavior: "smooth" })}
          >
            견적서 미리보기 ↓
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            <DraftsMenu
              drafts={drafts}
              onResume={(draft) => {
                if (!unsaved || window.confirm("작성 중인 내용이 사라집니다. 임시저장을 불러올까요?")) resume(draft);
              }}
              onRemove={(draft) => {
                if (window.confirm("이 임시저장을 삭제할까요?")) removeDraft(draft.id);
              }}
            />
            <button
              type="button"
              className={headSecondaryButtonClass}
              disabled={!dirty || saving}
              onClick={() => {
                if (!unsaved || window.confirm("작성 중인 내용을 지울까요?")) {
                  reset();
                  setResult(null);
                }
              }}
            >
              작성 취소
            </button>
            <button type="button" className={headPrimaryButtonClass} disabled={!dirty || saving} onClick={saveTemporarily}>
              임시저장
            </button>
          </div>
        </div>

        <div aria-live="polite" className="text-[13px] empty:hidden [&>*]:mt-2">
          {result?.status === "saved" && (
            <div className="flex flex-wrap items-center gap-2">
              <strong className="mr-1 text-[14px] text-brand-navy">저장했습니다. 견적번호 {result.quoteNo}</strong>
              <Link href={`/quote/history/detail?id=${result.receiptId}`} className={headPrimaryButtonClass}>
                견적서 보기 →
              </Link>
              <Link href={`/quote/history?t.no=${encodeURIComponent(result.quoteNo)}`} className={headSecondaryButtonClass}>
                이력관리에서 보기 →
              </Link>
            </div>
          )}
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
          {draftMessage && <p className="font-semibold text-brand-navy">{draftMessage}</p>}
        </div>
      </div>

      <div className="min-w-0">
        <form
          key={formKey}
          noValidate
          // 입력 칸에 들어가면 그 칸이 견적서의 어디에 들어가는지 미리보기에 칠해 보여 준다.
          onFocusCapture={(e) => setFocusHl((e.target as HTMLElement).closest<HTMLElement>("[data-hl]")?.dataset.hl ?? "")}
          onBlurCapture={() => setFocusHl("")}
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
          {/* 넓으면 01~03 단계 모두 같은 높이(02 주문 품목에 품목 한 줄일 때)다. 넘치는 내용은 상자 안에서 내려 본다. */}
          <section className="mb-4 flex flex-col rounded-xl border border-line bg-white px-5 py-4 @min-[900px]:h-[var(--quote-form-height)]">
            <div role="tablist" aria-label="접수 입력 단계" className="grid grid-cols-3 gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {STEPS.map((name, index) => {
                // 이 단계에서 고칠 칸 수. 빨간 점 대신 '확인 N' 작은 글자 표시로 알린다.
                const errorCount = Object.keys(errors).filter((key) => stepOfError(key) === index).length;
                return (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    id={`quote-tab-${index}`}
                    aria-selected={step === index}
                    aria-controls={`quote-step-${index}`}
                    onClick={() => goTo(index, false)}
                    className={`cursor-pointer rounded-lg px-1.5 py-2 text-[13px] leading-tight font-bold break-keep min-[560px]:text-[15px] focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky ${
                      step === index ? "bg-white text-brand-navy shadow-sm" : "text-muted hover:text-brand-navy"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")} {name}
                    {errorCount > 0 && (
                      <span className="ml-1.5 inline-block rounded-md bg-red-50 px-1.5 align-[2px] text-[11px] leading-[18px] font-bold text-red-700 ring-1 ring-red-200">
                        확인 {errorCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <h2 className="mt-4 mb-2.5 text-[17px] font-extrabold">
              {String(step + 1).padStart(2, "0")} {STEPS[step]}
            </h2>

            <div className="-mx-5 min-h-0 flex-1 px-5 @min-[900px]:overflow-y-auto">
            <div {...panelProps(0)}>
              {/* 전화번호 찾기와 거래처명은 넓으면 한 줄에 나란히 둔다. 아파트뿐 아니라 기업(B2B) 거래처도 받으므로 '거래처명'(2026-12-07 회사 피드백). */}
              <div className="grid grid-cols-1 items-start gap-4 min-[720px]:grid-cols-2">
              <div className="min-w-0">
              <PhoneSearch
                value={phoneQuery}
                onChange={setPhoneQuery}
                onPick={(match) => pickCustomer(match.customerId, match)}
                onNew={startNewCustomer}
              />
              <p aria-live="polite" className="mt-1.5 text-[12.5px] font-semibold text-brand-navy">
                {loading ? "거래처를 불러오는 중" : selected ? `기존 거래처: ${selected.fields.apartmentName}` : "신규 거래처로 등록됩니다."}
                {selected && (
                  <button type="button" className={`${buttonClass} ml-2`} onClick={() => startNewCustomer()}>
                    선택 해제
                  </button>
                )}
              </p>
              {/* '고른 후보를 지도 · 출처에서 확인' 링크는 뺐다(2026-12-08 담당자 요청). 후보 목록의 출처 표시는 그대로 */}
              {selected && !loading && <LoadedNote fields={selected.fields} />}
              {loadMessage && (
                <p role="alert" className="mt-1 text-[12px] text-red-700">
                  {loadMessage}
                </p>
              )}
              </div>
              {text("apartmentName", "거래처명", { required: true })}
              </div>

              {/* 넓으면 한 줄에 세 칸씩 놓아 상세주소까지 내리지 않고 보이게 한다. */}
              <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 min-[560px]:grid-cols-2 min-[720px]:grid-cols-3">
                <div data-hl="info.date">
                  <DateField label="접수일" required error={errors.receiptDate} value={input.receiptDate} onChange={(v) => set("receiptDate", v)} />
                </div>
                {text("contactName", "견적 담당자")}
                {text("email", "이메일", { type: "email" })}
                {text("mobile", "핸드폰", { type: "tel" })}
                {text("officePhone", "사무실번호", { type: "tel" })}
                {text("fax", "팩스", { type: "tel", required: true })}
                {/* 주소: [주소 검색]으로 고르면 주소와 도/광역시 · 시/군/구 · 구가 정해진 꼴로 채워지고, 상세주소에 건물명 · 동 · 호수를 덧붙인다.
                    저장은 상세주소 칸 하나에 '주소 + 상세주소'를 합쳐서(배차 · 이력이 그대로 읽음). 2026-12-09 담당자 요청 배치 */}
                <AddressFields value={input.addressDetail} onChange={(v) => set("addressDetail", v)} onRegion={applyRegion} error={errors.addressDetail} hl={FIELD_HL.addressDetail}>
                  {/* 도/광역시 · 시/군/구 · 구(시 아래)를 한 칸에 나란히(검색으로 채워짐, 직접 고쳐도 됨) */}
                  <Field group label="지역 (시·도 · 시/군/구 · 구)" hl={FIELD_HL.sido}>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ["sido", "시·도"],
                          ["sigungu", "시/군/구"],
                          ["district", "구"],
                        ] as const
                      ).map(([key, label]) => (
                        <input
                          key={key}
                          className={`${inputClass} min-w-0 px-2.5`}
                          type="text"
                          autoComplete="off"
                          placeholder={label}
                          aria-label={label}
                          aria-invalid={Boolean(errors[key])}
                          value={input[key]}
                          onChange={(e) => set(key, e.target.value)}
                        />
                      ))}
                    </div>
                  </Field>
                </AddressFields>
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
              {selected && (
                <section className="mt-5 rounded-xl border border-line-soft p-3">
                  <h3 className="mb-2 font-extrabold">이 거래처 최근 접수</h3>
                  {selected.recent.length === 0 && <p className="text-[12.5px] text-faint">접수 이력이 없습니다.</p>}
                  {selected.recent.map((receipt) => (
                    <div key={receipt.id} className="border-t border-line-soft py-2.5">
                      <p className="font-bold">
                        {receipt.receiptDate} <span className="font-normal text-faint">{receipt.quoteNo}</span>
                      </p>
                      <p className="text-[12.5px] break-words text-muted">팩스 {receipt.fax || "없음"}</p>
                      <p className="text-[12.5px] break-words text-muted">
                        주소 {[receipt.sido, receipt.sigungu, receipt.district, receipt.addressDetail].filter(Boolean).join(" ") || "없음"}
                      </p>
                      {receipt.items.map((line, i) => (
                        <p key={i} className="text-[12.5px] text-muted">
                          {line.productName} {line.specKg !== null ? `${line.specKg}kg ` : line.specText && `${line.specText} `}
                          {line.qty !== null && `${line.qty.toLocaleString("ko-KR")}포`}
                          {line.unitPrice !== null && ` · ${line.unitPrice.toLocaleString("ko-KR")}원${line.priceIsTemp ? " (임의단가)" : ""}`}
                        </p>
                      ))}
                      <div className="mt-1 flex flex-wrap gap-2">
                        <button type="button" className={buttonClass} onClick={() => copyReceipt(receipt)}>
                          이전 접수 불러오기
                        </button>
                        <Link href={`/quote/estimate?ids=${receipt.id}`} className={buttonClass}>
                          견적서
                        </Link>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </div>

            <div {...panelProps(1)}>
              {input.items.length > 1 && (
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] font-bold">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-navy"
                      checked={checked.length === input.items.length}
                      onChange={(e) => setChecked(e.target.checked ? input.items.map((_, index) => index) : [])}
                    />
                    전체 선택
                  </label>
                  <button type="button" className={buttonClass} disabled={checked.length === 0} onClick={removeChecked}>
                    선택한 품목 삭제{checked.length > 0 && ` (${checked.length})`}
                  </button>
                </div>
              )}
              {input.items.map((line, index) => {
                const error = (key: string) => errors[`items.${index}.${key}`];
                return (
                  <div key={index} className={`mb-3 rounded-xl border p-3 ${checked.includes(index) ? "border-brand-sky bg-brand-sky-pale" : "border-line-soft"}`}>
                    <div className="mb-2 flex items-center gap-3">
                      <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] font-bold text-muted">
                        {input.items.length > 1 && (
                          <input
                            type="checkbox"
                            className="size-4 accent-brand-navy"
                            checked={checked.includes(index)}
                            onChange={(e) => setChecked(e.target.checked ? [...checked, index] : checked.filter((i) => i !== index))}
                          />
                        )}
                        품목 {index + 1}
                      </label>
                    </div>
                    <div className="grid grid-cols-1 gap-3 min-[720px]:grid-cols-2">
                      <Field group label="품목" required error={error("product")} hl={`item:${index}:product title`}>
                        <Combo label="품목" placeholder="입력하거나 고르세요" options={PRODUCTS} value={line.product} invalid={Boolean(error("product"))} onChange={(v) => setItem(index, { product: v })} />
                      </Field>
                      <Field group label="규격(kg)" required error={error("spec")} hl={`item:${index}:spec`}>
                        <Combo label="규격" placeholder="예: 20, 톤백" options={SPECS} value={line.spec} invalid={Boolean(error("spec"))} onChange={(v) => setItem(index, { spec: v })} />
                      </Field>
                      <Field label="주문수량(포)" required error={error("qty")} hl={`item:${index}:qty ${itemMoney(index)}`}>
                        <input className={inputClass} inputMode="numeric" placeholder="수량" aria-invalid={Boolean(error("qty"))} value={line.qty} onChange={(e) => setItem(index, { qty: withCommas(e.target.value) })} />
                      </Field>
                      <Field label="단가(포, 원)" error={error("unitPrice")} hl={`item:${index}:unitPrice ${itemMoney(index)}`}>
                        <input className={inputClass} inputMode="numeric" placeholder="원" aria-invalid={Boolean(error("unitPrice"))} value={line.unitPrice} onChange={(e) => setItem(index, { unitPrice: withCommas(e.target.value) })} />
                      </Field>
                    </div>
                  </div>
                );
              })}
              <button type="button" className={buttonClass} onClick={() => set("items", [...input.items, { ...EMPTY_ITEM }])}>
                + 품목 추가
              </button>
              {errors.items && <p className="mt-1 text-[12px] text-red-700">{errors.items}</p>}
              <dl className="mt-4 space-y-1 rounded-xl bg-[#f6f8fb] p-3 text-[13px] tabular-nums">
                {[
                  ["품목 금액", estimate.lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0)],
                  ["배송료 + 지하독차 비용", estimate.deliveryFee + estimate.truckFee],
                  ...(vatMode === "none" ? [] : [["부가세", totals.vat]]),
                ].map(([name, value]) => (
                  <div key={name} className="flex justify-between gap-3 text-muted">
                    <dt>{name}</dt>
                    <dd>{Number(value).toLocaleString("ko-KR")}원</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-line pt-1 text-[16px] font-extrabold text-brand-navy">
                  <dt>최종 금액</dt>
                  <dd>{totals.total.toLocaleString("ko-KR")}원</dd>
                </div>
                <div className="flex justify-between gap-3 text-faint">
                  <dt>중량</dt>
                  <dd>{totalWeight.toLocaleString("ko-KR")}kg</dd>
                </div>
              </dl>
            </div>

            <div {...panelProps(2)}>
              {/* 넓은 화면에서는 줄 사이를 넓혀 상자 아래에 빈 곳이 몰리지 않게 한다. 칸 크기는 모두 같다. */}
              <div className="grid grid-cols-1 gap-4 @min-[900px]:gap-9">
                <div data-hl="conditions">
                <Choices
                  legend="하차방식"
                  options={Object.entries(UNLOAD_METHODS) as [UnloadMethod, string][]}
                  value={input.unloadMethod}
                  onChange={(v) => set("unloadMethod", v)}
                />
                </div>
                <div data-hl="conditions">
                  <FloorField value={input.floorInfo} onChange={(v) => set("floorInfo", v)} />
                </div>
                <div className="grid grid-cols-1 items-start gap-4 min-[720px]:grid-cols-3">
                  {money("undergroundTruckFee", "지하독차 비용(원)")}
                  {money("deliveryFee", "배송료(원)")}
                  <Field label="특이사항" hl="conditions">
                    <GrowingTextarea value={input.specialNote} onChange={(v) => set("specialNote", v)} />
                  </Field>
                </div>
              </div>

              {/* 결제 구역. 배송조건과 구분선으로만 나눈다. */}
              <div className="mt-5 grid grid-cols-1 items-start gap-4 border-t border-line-soft pt-4 min-[720px]:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] @min-[900px]:mt-10 @min-[900px]:pt-9">
                {/* 결제방식(2026-12-09 담당자 요청): 계산서 발행(계좌이체)이 기본, 가끔 카드 결제, 그 밖은 직접 입력 */}
                <PaymentMethodField value={input.paymentMethod ?? ""} onChange={(v) => set("paymentMethod", v)} />
                <Field label="결제일" hl="conditions">
                  <input className={inputClass} list="quote-payment-terms" placeholder="예: 10일, 25일" value={input.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} />
                  <datalist id="quote-payment-terms">
                    {PAYMENT_SUGGESTIONS.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </Field>
                <Field label="비고" hl="remarks">
                  <GrowingTextarea value={input.memo} onChange={(v) => set("memo", v)} />
                </Field>
              </div>
            </div>

            </div>

            {/* 이전·다음 줄은 얇게(32px 버튼, 위 여백 12px) 두어 입력 상자 높이를 줄인다. */}
            <div className="mt-3 flex justify-between gap-2 border-t border-line-soft pt-3">
              <button type="button" className={smallButtonClass} disabled={step === 0} onClick={() => goTo(step - 1)}>
                ← 이전
              </button>
              {step < STEPS.length - 1 ? (
                <button type="button" className={`${smallButtonClass} text-ink`} onClick={() => goTo(step + 1)}>
                  다음 →
                </button>
              ) : (
                // 마지막 단계에서는 다음 대신 저장 버튼을 둔다. 저장하면 '견적서 보기' 창이 뜬다.
                <button type="button" className={smallPrimaryButtonClass} disabled={saving || loading} onClick={() => save()}>
                  {saving ? "저장 중" : "작성 완료"}
                </button>
              )}
            </div>
          </section>
        </form>
      </div>

      {/* 접수를 받는 동안 견적서를 옆에서 본다. 자리가 좁으면 입력 칸 아래에 온다. */}
      {/* 넓으면 입력 상자와 같은 높이가 된다. 미리보기 내용이 줄 높이를 늘리지 않게 안쪽 상자를 띄운다. */}
      <aside id="quote-preview" className="relative min-w-0 scroll-mt-20 @min-[900px]:self-stretch">
        <EstimatePreview estimate={estimate} onVatMode={setVatMode} highlight={highlight} />
      </aside>

      <LeaveDialog open={leaveTo !== null} onSave={() => leave(true)} onDiscard={() => leave(false)} onStay={() => setLeaveTo(null)} />
      <SavedDialog
        saved={savedOpen && result?.status === "saved" ? result : null}
        onClose={() => setSavedOpen(false)}
      />
    </div>
    </div>
  );
}

/**
 * '임시저장 불러오기' 버튼. 누르면 이 컴퓨터에 임시저장한 접수가 최근 것부터 줄지어 나오고, 골라서 이어서 작성한다.
 */
function DraftsMenu({ drafts, onResume, onRemove }: { drafts: Draft[]; onResume: (draft: Draft) => void; onRemove: (draft: Draft) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const sorted = [...drafts].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const when = (value: string) =>
    new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} className={headSecondaryButtonClass} disabled={drafts.length === 0} onClick={() => setOpen(!open)}>
        임시저장 불러오기{drafts.length > 0 && <span className="rounded-full bg-brand-navy px-1.5 text-[11.5px] leading-[18px] text-white">{drafts.length}</span>}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="임시저장한 접수"
          className="absolute top-full right-0 z-30 mt-1 w-[360px] max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-white p-2 shadow-[0_8px_24px_rgba(20,40,80,0.16)]"
        >
          <ul className="max-h-[360px] overflow-y-auto">
            {sorted.map((draft) => {
              const products = draft.input.items.map((item) => item.product).filter(Boolean);
              return (
                <li key={draft.id} className="flex items-center gap-2 border-b border-line-soft px-2 py-2 last:border-b-0">
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-pointer rounded-md px-1 py-0.5 text-left hover:bg-brand-sky-pale"
                    onClick={() => {
                      setOpen(false);
                      onResume(draft);
                    }}
                  >
                    <span className="block truncate text-[13.5px] font-bold text-ink">{draft.input.apartmentName || draft.phoneQuery || "거래처명 미입력"}</span>
                    <span className="block truncate text-[12px] text-faint">
                      {when(draft.savedAt)}
                      {products.length > 0 && ` · ${products.join(", ")}`}
                    </span>
                  </button>
                  <button type="button" aria-label="이 임시저장 삭제" title="삭제" className="cursor-pointer px-2 text-[16px] text-muted hover:text-red-700" onClick={() => onRemove(draft)}>
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
