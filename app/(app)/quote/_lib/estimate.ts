// 접수 내역으로 견적서를 만든다. 금액은 모두 여기서 계산하며 AI 가 만들지 않는다.
// 양식은 회사 견적서의 필수 항목(로고, 공급자, 직인, 견적명, 합계금액, 공급가액·세액·합계, 발주 회신 안내, 견적조건, 비고)을 따른다.

import { parseCount, parseDateInput } from "./format";
import { specLabel, type ReceiptRecord } from "./history";
import { UNLOAD_METHODS, itemProductName, itemSpecKg, itemSpecText, type ItemInput, type ReceiptInput, type UnloadMethod } from "./receipt";
import type { Cell, CellStyle, Sheet, SheetImage } from "./xlsx";

export type EstimateLine = {
  product: string;
  spec: string;
  qty: number;
  unitPrice: number;
  /** 임의단가. 직원이 단가를 고치면 false */
  isTemp: boolean;
  /** 견적서 표의 비고 칸 */
  note?: string;
  /** 직접 적은 공급가액·세액·합계. 없으면(null) 단가와 수량으로 계산한다. 견적서에만 쓰고 접수에는 저장하지 않는다. */
  supply?: number | null;
  vat?: number | null;
  total?: number | null;
};

export type VatMode = "excluded" | "included" | "none";
export const VAT_LABEL: Record<VatMode, string> = {
  excluded: "부가세 별도 (10% 더함)",
  included: "부가세 포함 단가",
  none: "부가세 표시 안 함",
};

/** 견적서 한 장의 값. 견적서마다 다르며 화면에서 바로 고친다. */
export type Estimate = {
  number: string;
  date: string;
  /** 견적명. 예: "염화칼슘77 FLAKE 견적의 건" */
  title: string;
  recipient: { name: string; contact: string; phone: string; fax: string };
  lines: EstimateLine[];
  deliveryFee: number;
  truckFee: number;
  vatMode: VatMode;
  /** 견적조건. 접수 내역(지역, 하차지, 작업방법, 결제일)으로 채운다. 한 줄이 한 항목이다. */
  conditions: string;
  /** 이 견적서에만 적는 비고(AI 문구 포함) */
  remarks: string;
};

// ---------- 견적서 기본값(공급자, 직인, 계좌, 고정 문구) ----------

export type Supplier = { regNo: string; name: string; owner: string; address: string; phone: string; fax: string };
export const SUPPLIER_LABEL: Record<keyof Supplier, string> = {
  regNo: "사업자번호",
  name: "상호",
  owner: "대표자",
  address: "소재지",
  phone: "대표전화",
  fax: "팩스번호",
};

/**
 * 견적서마다 같은 값. 이 컴퓨터의 브라우저에만 저장한다(직인 이미지가 저장소나 공용 DB에 올라가지 않게).
 * 회사 정보는 저장소에 넣지 않으므로 기본값은 비어 있다.
 */
export type EstimateTemplate = {
  supplier: Supplier;
  /** 대표자 직인·날인 이미지(data URL). 없으면 빈 글 */
  seal: string;
  bank: { name: string; holder: string; account: string };
  /** 견적 담당자 */
  manager: string;
  /** 견적 유효기간. 예: "견적일로부터 5일까지" */
  validity: string;
  /** 발주 회신 안내 */
  orderNotice: string;
  /** 견적조건 아래에 늘 붙이는 문구(한 줄에 하나) */
  conditionNotes: string;
  /** 비고 아래에 늘 붙이는 문구(한 줄에 하나) */
  remarkNotes: string;
};

export const DEFAULT_TEMPLATE: EstimateTemplate = {
  supplier: { regNo: "", name: "서울케미칼", owner: "", address: "", phone: "", fax: "" },
  seal: "",
  bank: { name: "", holder: "", account: "" },
  manager: "",
  validity: "견적일로부터 5일까지",
  orderNotice: "발주 진행 시 아래에 서명 또는 직인 날인하시어 해당 견적서와 함께 사업자등록증을 1부 팩스 회신바랍니다.",
  conditionNotes: "",
  remarkNotes: "",
};

/** 저장된 글을 읽어 빈 칸은 기본값으로 채운다. 모양이 다르면 기본값 */
export function readTemplate(text: string | null | undefined): EstimateTemplate {
  try {
    const saved = JSON.parse(text || "{}") as Partial<EstimateTemplate>;
    const str = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);
    const supplier = { ...DEFAULT_TEMPLATE.supplier };
    for (const key of Object.keys(supplier) as (keyof Supplier)[]) supplier[key] = str(saved.supplier?.[key], supplier[key]);
    return {
      supplier,
      seal: str(saved.seal, "").startsWith("data:image/") ? str(saved.seal, "") : "",
      bank: {
        name: str(saved.bank?.name, ""),
        holder: str(saved.bank?.holder, ""),
        account: str(saved.bank?.account, ""),
      },
      manager: str(saved.manager, DEFAULT_TEMPLATE.manager),
      validity: str(saved.validity, DEFAULT_TEMPLATE.validity),
      orderNotice: str(saved.orderNotice, DEFAULT_TEMPLATE.orderNotice),
      conditionNotes: str(saved.conditionNotes, DEFAULT_TEMPLATE.conditionNotes),
      remarkNotes: str(saved.remarkNotes, DEFAULT_TEMPLATE.remarkNotes),
    };
  } catch {
    return DEFAULT_TEMPLATE;
  }
}

/** 비고 칸에 들어갈 줄: 입금계좌, 고정 문구, 이 견적서의 비고 */
export function remarkLines(estimate: Estimate, template: EstimateTemplate): string[] {
  const { bank } = template;
  const lines = [
    bank.name && `◈ 입금계좌 : ${bank.name}`,
    bank.holder && `   예금주 : ${bank.holder}`,
    bank.account && `   계좌번호 : ${bank.account}`,
    ...template.remarkNotes.split("\n").map((line) => line.trim() && `◈ ${line.trim().replace(/^◈\s*/, "")}`),
    ...estimate.remarks.split("\n").map((line) => line.trim()),
  ];
  return lines.filter((line): line is string => Boolean(line));
}

export function conditionLines(estimate: Estimate, template: EstimateTemplate): string[] {
  return [...estimate.conditions.split("\n"), ...template.conditionNotes.split("\n")].map((line) => line.trim()).filter(Boolean);
}

// ---------- 접수에서 견적서 만들기 ----------

/** 견적조건 기본 문구. 비어 있는 항목은 빼고 번호를 매긴다. */
export function makeConditions(source: { region: string; floor: string; unload: string; payment: string }): string {
  const items = [
    source.region && `${source.region} 도착도가`,
    source.floor && `하차지 : ${source.floor}`,
    source.unload && `작업방법 : ${source.unload}`,
    source.payment && `결제일 : ${source.payment}`,
    "납품일은 협의 가능",
  ].filter(Boolean);
  return items.map((item, index) => `${index + 1}) ${item}`).join("\n");
}

function makeTitle(lines: EstimateLine[]): string {
  const products = [...new Set(lines.map((line) => line.product).filter(Boolean))];
  return products.length ? `${products.join(", ")} 견적의 건` : "견적의 건";
}

export function buildEstimate(receipts: ReceiptRecord[], today: string): Estimate {
  // 받는 쪽 정보는 가장 최근 접수의 것을 쓴다.
  const sorted = [...receipts].sort((a, b) => a.receipt_date.localeCompare(b.receipt_date) || a.id - b.id);
  const latest = sorted[sorted.length - 1];
  const sum = (pick: (r: ReceiptRecord) => number | null) => sorted.reduce((total, r) => total + (pick(r) ?? 0), 0);
  const lines = sorted.flatMap((r) =>
    r.items.map((item) => ({
      product: item.product_name,
      spec: specLabel(item),
      qty: item.qty ?? 0,
      unitPrice: item.unit_price ?? 0,
      isTemp: item.price_is_temp,
    })),
  );

  return {
    number: sorted[0].quote_no,
    date: today,
    title: makeTitle(lines),
    recipient: {
      name: latest.apartment_name,
      contact: latest.contact_name ?? "",
      phone: latest.office_phone ?? latest.mobile ?? "",
      fax: latest.fax ?? "",
    },
    lines,
    deliveryFee: sum((r) => r.delivery_fee),
    truckFee: sum((r) => r.underground_truck_fee),
    vatMode: "excluded",
    conditions: makeConditions({
      region: [latest.sido, latest.sigungu].filter(Boolean).join(" "),
      floor: latest.floor_info ?? "",
      unload: latest.unload_method ? UNLOAD_METHODS[latest.unload_method] : "",
      payment: latest.payment_terms ?? "",
    }),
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
  const lines = input.items.map(lineFromInput).filter((line) => line.product || line.qty > 0);
  return {
    number: "",
    date: parseDateInput(input.receiptDate) ?? input.receiptDate,
    title: makeTitle(lines),
    recipient: {
      name: input.apartmentName.trim(),
      contact: input.contactName.trim(),
      phone: input.officePhone.trim() || input.mobile.trim(),
      fax: input.fax.trim(),
    },
    lines,
    deliveryFee: amount(input.deliveryFee),
    truckFee: amount(input.undergroundTruckFee),
    vatMode,
    conditions: makeConditions({
      region: [input.sido, input.sigungu].map((v) => v.trim()).filter(Boolean).join(" "),
      floor: input.floorInfo.trim(),
      unload: input.unloadMethod ? UNLOAD_METHODS[input.unloadMethod as UnloadMethod] : "",
      payment: input.paymentTerms.trim(),
    }),
    remarks: "",
  };
}

// ---------- 금액 ----------

export type EstimateRow = EstimateLine & { supply: number; vat: number; total: number; fee?: "deliveryFee" | "truckFee" };

/** 줄 하나의 공급가액·세액·합계. 원 단위 아래는 버린다. */
export function taxOf(amount: number, mode: VatMode) {
  if (mode === "excluded") {
    const vat = Math.floor(amount / 10);
    return { supply: amount, vat, total: amount + vat };
  }
  if (mode === "included") {
    const supply = Math.round(amount / 1.1);
    return { supply, vat: amount - supply, total: amount };
  }
  return { supply: amount, vat: 0, total: amount };
}

/** 견적서 표의 줄: 품목, 배송료, 지하독차. 배송료·지하독차 줄은 금액이 없어도 양식처럼 늘 둔다. */
export function estimateRows(estimate: Estimate): EstimateRow[] {
  const row = (line: EstimateLine, fee?: EstimateRow["fee"]): EstimateRow => {
    const auto = taxOf(line.qty * line.unitPrice, estimate.vatMode);
    const supply = line.supply ?? auto.supply;
    // 공급가액만 고쳤으면 세액은 그 값의 10%로 다시 계산한다.
    const vat = line.vat ?? (line.supply == null ? auto.vat : estimate.vatMode === "none" ? 0 : Math.floor(supply / 10));
    const total = line.total ?? (line.supply == null && line.vat == null ? auto.total : supply + vat);
    return { ...line, fee, supply, vat, total };
  };
  const fee = (product: string, amount: number, key: "deliveryFee" | "truckFee") =>
    row({ product, spec: "", qty: amount > 0 ? 1 : 0, unitPrice: amount, isTemp: false }, key);
  return [
    ...estimate.lines.map((line) => row(line)),
    fee("배송료", estimate.deliveryFee, "deliveryFee"),
    fee("지하독차", estimate.truckFee, "truckFee"),
  ];
}

export function estimateTotals(estimate: Estimate): { supply: number; vat: number; total: number } {
  return estimateRows(estimate).reduce(
    (sum, row) => ({ supply: sum.supply + row.supply, vat: sum.vat + row.vat, total: sum.total + row.total }),
    { supply: 0, vat: 0, total: 0 },
  );
}

export const TEMP_NOTICE = "※ 임의단가가 포함된 견적서입니다. 실제 단가를 확인하기 전에는 보내지 마세요.";

/** "2026-12-01" → "2026. 12. 1" */
export function koreanDate(value: string): string {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return found ? `${found[1]}. ${Number(found[2])}. ${Number(found[3])}` : value;
}

// ---------- 엑셀 ----------

export type EstimateImages = { logo?: SheetImage; seal?: SheetImage };

/** 화면의 견적서와 같은 배치의 엑셀. 열은 품명, 규격, 수량, 단가, 공급가액, 세액, 합계, 비고 8개다. */
export function estimateSheet(estimate: Estimate, template: EstimateTemplate, images: EstimateImages = {}): Sheet {
  const s = (value: string | number | null, style: CellStyle): Cell => ({ value, style });
  const rows: Cell[][] = [];
  const merges: string[] = [];
  const heights: Record<number, number> = {};
  const put = (row: number, col: number, cell: Cell) => {
    while (rows.length <= row) rows.push([]);
    rows[row][col] = cell;
  };
  const merge = (row: number, from: number, to: number, cell: Cell, style: CellStyle = typeof cell === "object" && cell ? cell.style : "plain") => {
    put(row, from, cell);
    for (let c = from + 1; c <= to; c++) put(row, c, s(null, style));
    if (to > from) merges.push(`${col(from)}${row + 1}:${col(to)}${row + 1}`);
  };
  const col = (index: number) => String.fromCharCode(65 + index);
  const money = (value: number) => (value ? value : null);
  const t = template.supplier;
  const to = estimate.recipient;

  // 위쪽 왼편: 견적번호, 제목(로고), 받는 곳, 날짜, 연락처
  merge(0, 0, 1, s(`견적번호 : ${estimate.number || "-"}`, "boxCenter"), "boxCenter");
  merge(1, 0, 3, s("견  적  서", "title"));
  merge(2, 0, 3, s(null, "plain"));
  merge(3, 0, 3, s(`${to.name} 귀하`, "underline"));
  merge(4, 0, 3, s(`날      짜 : ${koreanDate(estimate.date)}`, "plain"));
  merge(5, 0, 3, s(`연 락 처 : ${to.phone}${to.fax ? `      팩  스 : ${to.fax}` : ""}`, "plain"));
  heights[1] = 30;
  heights[2] = 22;

  // 위쪽 오른편: 공급자 표
  (Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).forEach((key, index) => {
    put(index, 4, s(index === 0 ? "공급자" : null, "label"));
    put(index, 5, s(SUPPLIER_LABEL[key], "label"));
    merge(index, 6, 7, s(t[key], "boxCenter"), "boxCenter");
  });
  merges.push("E1:E6");
  heights[2] = Math.max(heights[2], 30);

  // 견적명, 합계금액
  const totals = estimateTotals(estimate);
  merge(7, 0, 1, s("견적명", "label"), "label");
  merge(7, 2, 7, s(estimate.title, "boxCenter"), "boxCenter");
  merge(8, 0, 1, s("합계금액", "label"), "label");
  merge(8, 2, 7, s(`₩${totals.total.toLocaleString("ko-KR")}`, "boxBold"), "boxBold");

  // 품목 표
  let r = 9;
  ["품명", "규격(kg)", "수량(포)", "단가", "공급가액", "세액", "합계", "비고"].forEach((name, c) => put(r, c, s(name, "label")));
  for (const row of estimateRows(estimate)) {
    r++;
    const spec = row.spec.replace(/kg$/, "");
    put(r, 0, s(row.product, "boxCenter"));
    put(r, 1, Number.isFinite(Number(spec)) && spec ? s(Number(spec), "boxCenter") : s(spec, "boxCenter"));
    put(r, 2, s(row.fee ? null : money(row.qty), "number"));
    put(r, 3, row.isTemp ? s(row.unitPrice, "tempPrice") : s(money(row.unitPrice), "number"));
    put(r, 4, s(money(row.supply), "number"));
    put(r, 5, s(money(row.vat), "number"));
    put(r, 6, s(money(row.total), "number"));
    put(r, 7, s(row.note || (row.isTemp ? "임의단가" : null), "boxCenter"));
  }
  r++;
  merge(r, 0, 7, s("이하여백", "boxCenter"), "boxCenter");
  // 양식처럼 빈 줄을 두어 표 높이를 맞춘다.
  for (let blank = estimateRows(estimate).length; blank < 6; blank++) {
    r++;
    for (let c = 0; c < 8; c++) put(r, c, s(null, "boxCenter"));
  }

  // 발주 회신 안내
  r++;
  merge(r, 0, 7, s(template.orderNotice, "noticeCenter"), "noticeCenter");
  heights[r] = 32;
  r++;
  merge(r, 0, 5, s("\"위와 같이 발주함\"", "boldCenter"), "boldCenter");
  merge(r, 6, 7, s("서명 또는 직인", "faintCenter"), "faintCenter");
  heights[r] = 30;

  // 합계
  r++;
  merge(r, 0, 3, s("합계", "label"), "label");
  put(r, 4, s(totals.supply, "total"));
  put(r, 5, s(totals.vat, "total"));
  put(r, 6, s(totals.total, "total"));
  put(r, 7, s(null, "total"));

  // 견적조건과 비고
  r += 2;
  merge(r, 0, 3, s("◆ 견적조건", "bold"));
  merge(r, 4, 7, s("◆ 비고", "bold"));
  const left = conditionLines(estimate, template);
  const right = remarkLines(estimate, template);
  if (estimate.lines.some((line) => line.isTemp)) right.push(TEMP_NOTICE);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    r++;
    merge(r, 0, 3, s(left[i] ?? null, "plainWrap"));
    merge(r, 4, 7, s(right[i] ?? null, "plainWrap"));
  }
  r += 2;
  merge(r, 4, 7, s(`견적 담당자 : ${template.manager}`, "plain"));
  r++;
  merge(r, 4, 7, s(`견적유효기간 : ${template.validity}`, "plain"));

  const placed: SheetImage[] = [];
  // 로고는 '견 적 서' 오른쪽, 직인은 대표자 칸 오른쪽 끝에 얹는다.
  if (images.logo) placed.push({ ...images.logo, col: 2, row: 1, offsetX: 30, offsetY: 4 });
  // 직인은 대표자 이름 바로 오른쪽. 이름은 G:H 칸 가운데에 있으므로 그 끝에서 한 칸 띄운다.
  if (images.seal) {
    const nameEnd = 104 + Math.round((t.owner.length * 13) / 2);
    placed.push({ ...images.seal, col: 6, row: 2, offsetX: t.owner ? nameEnd + 10 : 84, offsetY: 1 });
  }

  return { name: "견적서", rows, merges, heights, images: placed, widths: [22, 10, 10, 11, 13, 12, 14, 14] };
}
