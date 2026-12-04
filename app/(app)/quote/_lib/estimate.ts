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
  /** 견적서에 찍히는 직인 크기(화면 px, SEAL_SIZE 범위) */
  sealSize: number;
  bank: { name: string; holder: string; account: string };
  /** 견적 유효기간. 예: "견적일로부터 5일까지" */
  validity: string;
  /** 발주 회신 안내 */
  orderNotice: string;
  /** 견적조건 아래에 늘 붙이는 문구(한 줄에 하나) */
  conditionNotes: string;
  /** 비고 아래에 늘 붙이는 문구(한 줄에 하나) */
  remarkNotes: string;
  /** 견적서 양식(글꼴, 크기, 굵기, 칸) */
  layout: EstimateLayout;
};

// ---------- 견적서 양식 ----------

export const FONT_LABEL = { pretendard: "프리텐다드", malgun: "맑은 고딕", batang: "바탕(명조)" } as const;
export type FontKey = keyof typeof FONT_LABEL;
/** 화면(PDF·인쇄)에 쓰는 글꼴 */
export const FONT_CSS: Record<FontKey, string> = {
  pretendard: 'Pretendard, "Malgun Gothic", sans-serif',
  malgun: '"Malgun Gothic", "맑은 고딕", sans-serif',
  batang: 'Batang, "바탕", "Nanum Myeongjo", serif',
};
/** 엑셀에 쓰는 글꼴 이름 */
export const FONT_EXCEL: Record<FontKey, string> = { pretendard: "Pretendard", malgun: "맑은 고딕", batang: "바탕" };

/** 품목 표에서 숨길 수 있는 열. 품명·공급가액·합계는 늘 보인다. */
export const OPTIONAL_COLUMNS = { spec: "규격(kg)", qty: "수량(포)", unitPrice: "단가", vat: "세액", note: "비고" } as const;
export type OptionalColumn = keyof typeof OPTIONAL_COLUMNS;
/** 받는 곳 아래에서 숨길 수 있는 줄. 날짜는 늘 보인다. */
/** 받는 곳 칸. '담당'은 아래 '견적 담당자'와 헷갈려 뺐다(2026-12-04 담당자 요청). */
export const INFO_ROWS = { phone: "연락처", fax: "팩스" } as const;
export type InfoRow = keyof typeof INFO_ROWS;

export type ExtraCell = { label: string; value: string };

export type EstimateLayout = {
  font: FontKey;
  /** 본문 글자 크기(px) */
  fontSize: number;
  /** '견적서' 제목 크기(px) */
  titleSize: number;
  /** 본문을 굵게 */
  bodyBold: boolean;
  /** 머리글 칸(품명, 상호 등)을 굵게 */
  headerBold: boolean;
  /** '이하여백' 아래 빈 줄 수 */
  blankRows: number;
  /** 품목 표에서 보이는 열 */
  columns: Record<OptionalColumn, boolean>;
  /** 공급자 표에서 지운 칸(상호는 지울 수 없다) */
  hiddenSupplier: (keyof Supplier)[];
  /** 공급자 표에 더한 칸 */
  extraSupplier: ExtraCell[];
  /** 받는 곳 아래에서 지운 줄 */
  hiddenInfo: InfoRow[];
  /** 받는 곳 아래에 더한 줄 */
  extraInfo: ExtraCell[];
};

export const DEFAULT_LAYOUT: EstimateLayout = {
  font: "pretendard",
  fontSize: 12.5,
  titleSize: 28,
  bodyBold: false,
  headerBold: true,
  blankRows: 2,
  columns: { spec: true, qty: true, unitPrice: true, vat: true, note: true },
  hiddenSupplier: [],
  extraSupplier: [],
  hiddenInfo: [],
  extraInfo: [],
};

function readLayout(value: unknown): EstimateLayout {
  const saved = (value && typeof value === "object" ? value : {}) as Partial<EstimateLayout>;
  const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && v >= min && v <= max ? v : fallback);
  const cells = (v: unknown): ExtraCell[] =>
    Array.isArray(v)
      ? v
          .filter((c): c is ExtraCell => Boolean(c) && typeof c.label === "string" && typeof c.value === "string")
          .slice(0, 6)
          .map((c) => ({ label: c.label.slice(0, 20), value: c.value.slice(0, 100) }))
      : [];
  const columns = { ...DEFAULT_LAYOUT.columns };
  for (const key of Object.keys(columns) as OptionalColumn[]) {
    if (typeof saved.columns?.[key] === "boolean") columns[key] = saved.columns[key];
  }
  return {
    font: saved.font && Object.hasOwn(FONT_LABEL, saved.font) ? saved.font : DEFAULT_LAYOUT.font,
    fontSize: num(saved.fontSize, 10, 16, DEFAULT_LAYOUT.fontSize),
    titleSize: num(saved.titleSize, 18, 40, DEFAULT_LAYOUT.titleSize),
    bodyBold: typeof saved.bodyBold === "boolean" ? saved.bodyBold : DEFAULT_LAYOUT.bodyBold,
    headerBold: typeof saved.headerBold === "boolean" ? saved.headerBold : DEFAULT_LAYOUT.headerBold,
    blankRows: num(saved.blankRows, 0, 10, DEFAULT_LAYOUT.blankRows),
    columns,
    hiddenSupplier: Array.isArray(saved.hiddenSupplier)
      ? saved.hiddenSupplier.filter((k): k is keyof Supplier => Object.hasOwn(SUPPLIER_LABEL, k) && k !== "name")
      : [],
    extraSupplier: cells(saved.extraSupplier),
    hiddenInfo: Array.isArray(saved.hiddenInfo) ? saved.hiddenInfo.filter((k): k is InfoRow => Object.hasOwn(INFO_ROWS, k)) : [],
    extraInfo: cells(saved.extraInfo),
  };
}

/** 공급자 표의 줄: 지우지 않은 기본 칸 + 더한 칸 */
export function supplierRows(template: EstimateTemplate): { key: string; label: string; value: string; owner: boolean }[] {
  const base = (Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[])
    .filter((key) => !template.layout.hiddenSupplier.includes(key))
    .map((key) => ({ key, label: SUPPLIER_LABEL[key], value: template.supplier[key], owner: key === "owner" }));
  const extra = template.layout.extraSupplier.map((cell, i) => ({ key: `extra-${i}`, label: cell.label, value: cell.value, owner: false }));
  return [...base, ...extra];
}

// ---------- 기본값의 판(版) ----------

/**
 * 판이 어느 견적서에 쓰이는지.
 * - all: 모든 견적서(이미 접수된 것 포함)
 * - from: since 이후에 만든 접수(앞으로 받는 접수)
 * - ids: 고른 접수만
 */
export type TemplateScope = { kind: "all" } | { kind: "from"; since: string } | { kind: "ids"; ids: number[] };

/**
 * 기본값·양식을 저장할 때마다 적용 범위와 함께 새 판으로 쌓는다(savedAt 은 저장한 시각).
 * 견적서는 자기에게 해당하는 판 중 가장 나중에 저장한 판으로 그린다. 그래서 고른 범위 밖의 견적서는 바뀌지 않는다.
 */
export type TemplateVersion = { savedAt: string; scope: TemplateScope; template: EstimateTemplate };

/** 견적서가 어느 접수의 것인지. 없으면 아직 저장하지 않은 새 접수 */
export type TemplateTarget = { id: number; createdAt: string } | null | undefined;

export function scopeCovers(scope: TemplateScope, target: TemplateTarget): boolean {
  if (scope.kind === "all") return true;
  if (scope.kind === "ids") return Boolean(target) && scope.ids.includes(target!.id);
  return !target || Date.parse(target.createdAt) >= Date.parse(scope.since);
}

/** target 견적서에 쓸 판. 해당하는 판이 없으면 가장 먼저 저장한 판(그것도 없으면 빈 기본값). */
export function pickTemplate(versions: TemplateVersion[], target?: TemplateTarget): EstimateTemplate {
  if (versions.length === 0) return DEFAULT_TEMPLATE;
  const sorted = [...versions].sort((a, b) => a.savedAt.localeCompare(b.savedAt));
  let chosen = sorted[0];
  for (const version of sorted) if (scopeCovers(version.scope, target)) chosen = version;
  return chosen.template;
}

export const DEFAULT_TEMPLATE: EstimateTemplate = {
  supplier: { regNo: "", name: "서울케미칼", owner: "", address: "", phone: "", fax: "" },
  seal: "",
  sealSize: 28,
  bank: { name: "", holder: "", account: "" },
  validity: "견적일로부터 5일까지",
  orderNotice: "발주 진행 시 아래에 서명 또는 직인 날인하시어 해당 견적서와 함께 사업자등록증을 1부 팩스 회신바랍니다.",
  conditionNotes: "",
  remarkNotes: "",
  layout: DEFAULT_LAYOUT,
};

/** 직인 크기 범위(화면 px). 표 한 줄 높이는 36px 이다. */
export const SEAL_SIZE = { min: 20, max: 48, step: 2 } as const;

export function readSealSize(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : DEFAULT_TEMPLATE.sealSize;
  return Math.min(SEAL_SIZE.max, Math.max(SEAL_SIZE.min, n));
}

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
      sealSize: readSealSize(saved.sealSize),
      bank: {
        name: str(saved.bank?.name, ""),
        holder: str(saved.bank?.holder, ""),
        account: str(saved.bank?.account, ""),
      },
      validity: str(saved.validity, DEFAULT_TEMPLATE.validity),
      orderNotice: str(saved.orderNotice, DEFAULT_TEMPLATE.orderNotice),
      conditionNotes: str(saved.conditionNotes, DEFAULT_TEMPLATE.conditionNotes),
      remarkNotes: str(saved.remarkNotes, DEFAULT_TEMPLATE.remarkNotes),
      layout: readLayout(saved.layout),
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
    // 접수의 비고를 견적서 비고에 넣는다. 여러 접수면 같은 글은 한 번만, 접수 순서대로.
    remarks: [...new Set(sorted.map((r) => r.memo?.trim() ?? "").filter(Boolean))].join("\n"),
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
    // 접수의 비고는 견적서 비고에 그대로 나온다(접수 상세와 같다).
    remarks: input.memo.trim(),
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

/**
 * 화면의 견적서와 같은 배치의 엑셀. 양식의 열 보이기, 빈 줄 수, 더한·지운 칸, 글꼴을 따른다.
 * (글자 크기와 굵기는 화면·PDF·인쇄에만 적용된다.)
 */
export function estimateSheet(estimate: Estimate, template: EstimateTemplate, images: EstimateImages = {}): Sheet & { fontName: string } {
  const layout = template.layout;
  const s = (value: string | number | null, style: CellStyle): Cell => ({ value, style });
  const rows: Cell[][] = [];
  const merges: string[] = [];
  const heights: Record<number, number> = {};
  const col = (index: number) => String.fromCharCode(65 + index);
  const put = (row: number, c: number, cell: Cell) => {
    while (rows.length <= row) rows.push([]);
    rows[row][c] = cell;
  };
  const merge = (row: number, from: number, to: number, cell: Cell, style: CellStyle = typeof cell === "object" && cell ? cell.style : "plain") => {
    put(row, from, cell);
    for (let c = from + 1; c <= to; c++) put(row, c, s(null, style));
    if (to > from) merges.push(`${col(from)}${row + 1}:${col(to)}${row + 1}`);
  };
  const money = (value: number) => (value ? value : null);
  const to = estimate.recipient;

  // 품목 표의 열. 보이는 열만 왼쪽부터 채운다.
  type Column = { key: string; name: string; width: number };
  const columns: Column[] = [
    { key: "product", name: "품명", width: 22 },
    ...(layout.columns.spec ? [{ key: "spec", name: "규격(kg)", width: 10 }] : []),
    ...(layout.columns.qty ? [{ key: "qty", name: "수량(포)", width: 10 }] : []),
    ...(layout.columns.unitPrice ? [{ key: "unitPrice", name: "단가", width: 11 }] : []),
    { key: "supply", name: "공급가액", width: 13 },
    ...(layout.columns.vat ? [{ key: "vat", name: "세액", width: 12 }] : []),
    { key: "total", name: "합계", width: 14 },
    ...(layout.columns.note ? [{ key: "note", name: "비고", width: 14 }] : []),
  ];
  const last = columns.length - 1;
  const at = (key: string) => columns.findIndex((c) => c.key === key);
  // 위쪽: 왼쪽 절반은 받는 곳, 오른쪽 절반은 공급자
  const split = Math.max(2, Math.floor(columns.length / 2));

  // 왼쪽: 견적번호, 제목(로고), 받는 곳, 날짜, 연락처 등
  merge(0, 0, 1, s(`견적번호 : ${estimate.number || "-"}`, "boxCenter"), "boxCenter");
  merge(1, 0, split - 1, s("견  적  서", "title"));
  merge(2, 0, split - 1, s(null, "plain"));
  merge(3, 0, split - 1, s(`${to.name} 귀하`, "underline"));
  const info: string[] = [`날      짜 : ${koreanDate(estimate.date)}`];
  if (!layout.hiddenInfo.includes("phone")) info.push(`연 락 처 : ${to.phone}`);
  if (!layout.hiddenInfo.includes("fax")) info.push(`팩      스 : ${to.fax}`);
  for (const cell of layout.extraInfo) info.push(`${cell.label} : ${cell.value}`);
  info.forEach((text, i) => merge(4 + i, 0, split - 1, s(text, "plain")));
  heights[1] = 30;
  heights[2] = 22;

  // 오른쪽: 공급자 표
  const suppliers = supplierRows(template);
  suppliers.forEach((row, index) => {
    put(index, split, s(index === 0 ? "공급자" : null, "label"));
    put(index, split + 1, s(row.label, "label"));
    merge(index, split + 2, last, s(row.value, "boxCenter"), "boxCenter");
  });
  if (suppliers.length > 1) merges.push(`${col(split)}1:${col(split)}${suppliers.length}`);
  const ownerRow = suppliers.findIndex((row) => row.owner);
  if (ownerRow >= 0) heights[ownerRow] = Math.max(heights[ownerRow] ?? 0, 30);

  // 견적명, 합계금액
  let r = Math.max(4 + info.length, suppliers.length) + 1;
  const totals = estimateTotals(estimate);
  merge(r, 0, 1, s("견적명", "label"), "label");
  merge(r, 2, last, s(estimate.title, "boxCenter"), "boxCenter");
  r++;
  merge(r, 0, 1, s("합계금액", "label"), "label");
  merge(r, 2, last, s(`₩${totals.total.toLocaleString("ko-KR")}`, "boxBold"), "boxBold");

  // 품목 표
  r++;
  columns.forEach((c, i) => put(r, i, s(c.name, "label")));
  const list = estimateRows(estimate);
  for (const row of list) {
    r++;
    const spec = row.spec.replace(/kg$/, "");
    const cells: Record<string, Cell> = {
      product: s(row.product, "boxCenter"),
      spec: Number.isFinite(Number(spec)) && spec ? s(Number(spec), "boxCenter") : s(spec, "boxCenter"),
      qty: s(row.fee ? null : money(row.qty), "number"),
      unitPrice: row.isTemp ? s(row.unitPrice, "tempPrice") : s(money(row.unitPrice), "number"),
      supply: s(money(row.supply), "number"),
      vat: s(money(row.vat), "number"),
      total: s(money(row.total), "number"),
      note: s(row.note || (row.isTemp ? "임의단가" : null), "boxCenter"),
    };
    columns.forEach((c, i) => put(r, i, cells[c.key]));
  }
  r++;
  merge(r, 0, last, s("이하여백", "boxCenter"), "boxCenter");
  for (let blank = 0; blank < layout.blankRows; blank++) {
    r++;
    for (let c = 0; c <= last; c++) put(r, c, s(null, "boxCenter"));
  }

  // 발주 회신 안내
  r++;
  merge(r, 0, last, s(template.orderNotice, "noticeCenter"), "noticeCenter");
  heights[r] = 32;
  r++;
  merge(r, 0, Math.max(0, last - 2), s("\"위와 같이 발주함\"", "boldCenter"), "boldCenter");
  merge(r, Math.max(1, last - 1), last, s("서명 또는 직인", "faintCenter"), "faintCenter");
  heights[r] = 30;

  // 합계
  r++;
  const supplyAt = at("supply");
  merge(r, 0, supplyAt - 1, s("합계", "label"), "label");
  put(r, supplyAt, s(totals.supply, "total"));
  if (at("vat") >= 0) put(r, at("vat"), s(totals.vat, "total"));
  put(r, at("total"), s(totals.total, "total"));
  if (at("note") >= 0) put(r, at("note"), s(null, "total"));

  // 견적조건과 비고: 화면과 같은 표. 머리 줄 아래에 칸 하나씩(여러 줄을 합쳐 줄글로 넣는다), 맨 아래에 담당자·유효기간.
  r += 2;
  merge(r, 0, split - 1, s("견적조건", "label"), "label");
  merge(r, split, last, s("비고", "label"), "label");
  const left = conditionLines(estimate, template);
  const right = remarkLines(estimate, template);
  if (estimate.lines.some((line) => line.isTemp)) right.push(TEMP_NOTICE);
  const tall = Math.max(6, left.length, right.length);
  const top = r + 1;
  for (let i = 0; i < tall; i++) {
    r++;
    for (let c = 0; c <= last; c++) put(r, c, s(i === 0 && (c === 0 || c === split) ? (c === 0 ? left : right).join("\n") : null, "boxTop"));
  }
  merges.push(`${col(0)}${top + 1}:${col(split - 1)}${r + 1}`, `${col(split)}${top + 1}:${col(last)}${r + 1}`);
  r++;
  merge(r, 0, split - 1, s(`견적 담당자 : ${to.contact}`, "text"), "text");
  merge(r, split, last, s(`견적유효기간 : ${template.validity}`, "text"), "text");

  const placed: SheetImage[] = [];
  // 로고는 '견 적 서' 오른쪽, 직인은 대표자 이름 바로 오른쪽에 얹는다.
  if (images.logo) placed.push({ ...images.logo, col: 2, row: 1, offsetX: 30, offsetY: 4 });
  if (images.seal && ownerRow >= 0) {
    const valueWidth = columns.slice(split + 2).reduce((sum, c) => sum + c.width * 7.5, 0);
    const owner = template.supplier.owner;
    const nameEnd = valueWidth / 2 + Math.round((owner.length * 13) / 2);
    placed.push({
      ...images.seal,
      col: split + 2,
      row: ownerRow,
      offsetX: owner ? Math.round(nameEnd + 2) : Math.max(0, Math.round(valueWidth / 2 - images.seal.width / 2)),
      offsetY: 1,
    });
  }

  return {
    name: "견적서",
    rows,
    merges,
    heights,
    images: placed,
    widths: columns.map((c) => c.width),
    fontName: FONT_EXCEL[layout.font],
  };
}
