// 접수 내역으로 견적서를 만든다. 금액은 모두 여기서 계산하며 AI 가 만들지 않는다.

import { parseCount, parseDateInput } from "./format";
import { specLabel, type ReceiptRecord } from "./history";
import { itemProductName, itemSpecKg, itemSpecText, type ItemInput, type ReceiptInput } from "./receipt";
import type { Cell, CellStyle, Sheet } from "./xlsx";

export type EstimateLine = {
  product: string;
  spec: string;
  qty: number;
  unitPrice: number;
  /** 임의단가. 직원이 단가를 고치면 false */
  isTemp: boolean;
};

export type VatMode = "excluded" | "included" | "none";
export const VAT_LABEL: Record<VatMode, string> = {
  excluded: "부가세 별도 (10% 더함)",
  included: "부가세 포함 단가",
  none: "부가세 표시 안 함",
};

export type Supplier = { name: string; regNo: string; owner: string; address: string; phone: string; fax: string };
export const SUPPLIER_LABEL: Record<keyof Supplier, string> = {
  name: "상호",
  regNo: "사업자등록번호",
  owner: "대표자",
  address: "주소",
  phone: "전화",
  fax: "팩스",
};
/** 회사 정보는 저장소에 넣지 않는다. 직원이 화면에 적으면 그 브라우저에 남는다. */
export const EMPTY_SUPPLIER: Supplier = { name: "서울케미칼", regNo: "", owner: "", address: "", phone: "", fax: "" };

export type Estimate = {
  number: string;
  date: string;
  recipient: { name: string; contact: string; phone: string; fax: string; address: string };
  lines: EstimateLine[];
  deliveryFee: number;
  truckFee: number;
  vatMode: VatMode;
  paymentTerms: string;
  validity: string;
  intro: string;
  remarks: string;
};

export function buildEstimate(receipts: ReceiptRecord[], today: string): Estimate {
  // 받는 쪽 정보는 가장 최근 접수의 것을 쓴다.
  const sorted = [...receipts].sort((a, b) => a.receipt_date.localeCompare(b.receipt_date) || a.id - b.id);
  const latest = sorted[sorted.length - 1];
  const sum = (pick: (r: ReceiptRecord) => number | null) => sorted.reduce((total, r) => total + (pick(r) ?? 0), 0);

  return {
    number: sorted[0].quote_no,
    date: today,
    recipient: {
      name: latest.apartment_name,
      contact: latest.contact_name ?? "",
      phone: latest.office_phone ?? latest.mobile ?? "",
      fax: latest.fax ?? "",
      address: latest.address_detail ?? [latest.sido, latest.sigungu, latest.district].filter(Boolean).join(" "),
    },
    lines: sorted.flatMap((r) =>
      r.items.map((item) => ({
        product: item.product_name,
        spec: specLabel(item),
        qty: item.qty ?? 0,
        unitPrice: item.unit_price ?? 0,
        isTemp: item.price_is_temp,
      })),
    ),
    deliveryFee: sum((r) => r.delivery_fee),
    truckFee: sum((r) => r.underground_truck_fee),
    vatMode: "excluded",
    paymentTerms: latest.payment_terms ?? "",
    validity: "견적일로부터 30일",
    intro: "",
    remarks: "",
  };
}

/** 입력 칸의 품목 한 줄을 견적 줄로 바꾼다. 읽지 못하는 숫자는 0 */
export function lineFromInput(item: ItemInput): EstimateLine {
  const amount = (text: string) => {
    const value = parseCount(text);
    return value !== null && value <= 2_000_000_000 ? value : 0;
  };
  const kg = itemSpecKg(item);
  return {
    product: itemProductName(item),
    spec: Number.isNaN(kg) ? itemSpecText(item) : `${kg}kg`,
    qty: amount(item.qty),
    unitPrice: amount(item.unitPrice),
    isTemp: false,
  };
}

/** 저장하기 전의 접수로 만든 견적서. 견적번호는 저장할 때 부여되므로 비워 둔다. */
export function estimateFromInput(input: ReceiptInput, vatMode: VatMode): Estimate {
  const amount = (text: string) => lineFromInput({ product: "", spec: "", qty: text, unitPrice: "" }).qty;
  return {
    number: "",
    date: parseDateInput(input.receiptDate) ?? input.receiptDate,
    recipient: {
      name: input.apartmentName.trim(),
      contact: input.contactName.trim(),
      phone: input.officePhone.trim() || input.mobile.trim(),
      fax: input.fax.trim(),
      address: input.addressDetail.trim(),
    },
    lines: input.items.map(lineFromInput).filter((line) => line.product || line.qty > 0),
    deliveryFee: amount(input.deliveryFee),
    truckFee: amount(input.undergroundTruckFee),
    vatMode,
    paymentTerms: input.paymentTerms.trim(),
    validity: "견적일로부터 30일",
    intro: "",
    remarks: "",
  };
}

export function estimateTotals(estimate: Estimate): { supply: number; vat: number; total: number } {
  const sum =
    estimate.lines.reduce((total, line) => total + line.qty * line.unitPrice, 0) +
    estimate.deliveryFee +
    estimate.truckFee;
  if (estimate.vatMode === "excluded") {
    const vat = Math.floor(sum / 10);
    return { supply: sum, vat, total: sum + vat };
  }
  if (estimate.vatMode === "included") {
    const supply = Math.round(sum / 1.1);
    return { supply, vat: sum - supply, total: sum };
  }
  return { supply: sum, vat: 0, total: sum };
}

export const TEMP_NOTICE = "※ 임의단가가 포함된 견적서입니다. 실제 단가를 확인하기 전에는 보내지 마세요.";

/** 견적서에 적는 줄: 품목과 배송 관련 비용 */
export function estimateRows(estimate: Estimate) {
  const fee = (product: string, amount: number) => ({ product, spec: "", qty: 1, unitPrice: amount, isTemp: false });
  return [
    ...estimate.lines,
    ...(estimate.deliveryFee > 0 ? [fee("배송료", estimate.deliveryFee)] : []),
    ...(estimate.truckFee > 0 ? [fee("지하독차 비용", estimate.truckFee)] : []),
  ];
}

export function estimateSheet(estimate: Estimate, supplier: Supplier): Sheet {
  const s = (value: string | number | null, style: CellStyle): Cell => ({ value, style });
  const rows: Cell[][] = [];
  const merges: string[] = [];
  /** A 열부터 F 열까지 한 칸으로 */
  const wide = (value: string, style: CellStyle) => {
    rows.push([s(value, style), ...Array<Cell>(5).fill(s(null, style))]);
    merges.push(`A${rows.length}:F${rows.length}`);
  };
  const pair = (left: [string, string], right: [string, string]) => {
    rows.push([s(left[0], "header"), s(left[1], "text"), s(null, "text"), s(right[0], "header"), s(right[1], "text"), s(null, "text")]);
    merges.push(`B${rows.length}:C${rows.length}`, `E${rows.length}:F${rows.length}`);
  };

  wide("견 적 서", "title");
  rows.push([]);
  pair(["견적번호", estimate.number], ["견적일", estimate.date]);
  const to = estimate.recipient;
  pair(["받는 곳", to.name], ["상호", supplier.name]);
  pair(["담당자", to.contact], ["등록번호", supplier.regNo]);
  pair(["전화", to.phone], ["대표자", supplier.owner]);
  pair(["팩스", to.fax], ["전화/팩스", [supplier.phone, supplier.fax].filter(Boolean).join(" / ")]);
  pair(["주소", to.address], ["주소", supplier.address]);
  rows.push([]);
  if (estimate.intro) wide(estimate.intro, "plain");

  const totals = estimateTotals(estimate);
  rows.push(["No", "품목", "규격", "수량", "단가", "금액"].map((name) => s(name, "header")));
  estimateRows(estimate).forEach((line, index) => {
    rows.push([
      s(index + 1, "text"),
      s(line.isTemp ? `${line.product} (임의단가)` : line.product, "text"),
      s(line.spec, "text"),
      s(line.qty, "number"),
      s(line.unitPrice, "number"),
      s(line.qty * line.unitPrice, "number"),
    ]);
  });
  const total = (label: string, amount: number) => {
    rows.push([s(label, "header"), s(null, "header"), s(null, "header"), s(null, "header"), s(null, "header"), s(amount, "total")]);
    merges.push(`A${rows.length}:E${rows.length}`);
  };
  if (estimate.vatMode !== "none") {
    total("공급가액", totals.supply);
    total("부가세", totals.vat);
  }
  total("합계", totals.total);

  rows.push([]);
  if (estimate.lines.some((line) => line.isTemp)) wide(TEMP_NOTICE, "notice");
  if (estimate.paymentTerms) wide(`결제 조건: ${estimate.paymentTerms}`, "plain");
  if (estimate.validity) wide(`유효 기간: ${estimate.validity}`, "plain");
  for (const line of estimate.remarks.split("\n").filter((l) => l.trim())) wide(line, "plain");

  return { name: "견적서", rows, merges, widths: [10, 30, 10, 10, 13, 16] };
}
