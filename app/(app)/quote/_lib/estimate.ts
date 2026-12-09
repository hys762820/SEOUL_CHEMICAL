// 접수 내역으로 견적서를 만든다. 금액은 모두 여기서 계산하며 AI 가 만들지 않는다.
// 양식은 회사 견적서의 필수 항목(로고, 공급자, 직인, 견적명, 합계금액, 공급가액·세액·합계, 발주 회신 안내, 견적조건, 비고)을 따른다.

import { parseCount, parseDateInput } from "./format";
import { specLabel, type ReceiptRecord } from "./history";
import { itemProductName, unloadLabel, itemSpecKg, itemSpecText, type ItemInput, type ReceiptInput } from "./receipt";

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
  /**
   * 대표자 직인을 원하는 자리에 찍을 때의 위치(견적서 한 장 기준 %, 가운데 점). null 이면 대표자 이름 옆
   * (비교견적 1 은 회사명 옆)에 찍는다(2026-12-08 담당자 요청: 양식마다 직인 자리가 달라 옮길 수 있어야 함).
   */
  sealAt: { x: number; y: number } | null;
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
  /** 원하는 위치에 찍는 직인들(거래처 직인 등, 2026-12-07 회사 피드백). 대표자 직인(seal)과 따로 둔다 */
  stamps: Stamp[];
};

/**
 * 견적서 위 원하는 자리에 찍는 직인 하나. 위치는 견적서 한 장 기준 백분율(가운데 점)이라
 * 화면 · 미리보기 · PDF · 인쇄에서 크기가 달라도 같은 자리에 찍힌다.
 */
export type Stamp = {
  id: string;
  /** 알아보기 위한 이름. 예: "거래처 직인" */
  name: string;
  /** 이미지(data URL, 흰 바탕을 투명하게 다듬은 PNG) */
  image: string;
  /** 가운데 점의 가로 위치(견적서 너비의 %, 0~100) */
  x: number;
  /** 가운데 점의 세로 위치(견적서 높이의 %, 0~100) */
  y: number;
  /** 크기(견적서 실제 크기 기준 px). 직인은 한 변(STAMP_SIZE), 이미지는 가로 너비(IMAGE_SIZE) */
  size: number;
  /**
   * stamp: 직인(정사각형으로 다듬음). image: 상호 · 로고 이미지(가로세로 비율 그대로, 2026-12-08 비교견적 양식).
   * 예전에 저장한 값에는 없어서 stamp 로 읽는다.
   */
  kind: "stamp" | "image";
  /**
   * 이 직인 · 이미지를 찍는 디자인(2026-12-08 담당자 요청: 디자인을 바꿔도 다른 디자인에 넣은 이미지가 따라오지 않게).
   * 이 값이 생기기 전에 넣은 것은 읽을 때 그 양식의 디자인으로 정한다(readTemplate).
   */
  design?: DesignKey;
};

/** 추가 직인 수와 크기 범위 */
export const MAX_STAMPS = 6;
export const STAMP_SIZE = { min: 24, max: 120, step: 2, initial: 56 } as const;
/** 상호 · 로고 이미지의 가로 너비 범위(견적서 너비 780px 기준) */
export const IMAGE_SIZE = { min: 40, max: 480, step: 4, initial: 120 } as const;

function readStamps(value: unknown): Stamp[] {
  if (!Array.isArray(value)) return [];
  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  return value
    .flatMap((v): Stamp[] => {
      if (!v || typeof v !== "object") return [];
      const s = v as Record<string, unknown>;
      if (typeof s.image !== "string" || !s.image.startsWith("data:image/")) return [];
      const kind = s.kind === "image" ? "image" : "stamp";
      const range = kind === "image" ? IMAGE_SIZE : STAMP_SIZE;
      return [
        {
          id: typeof s.id === "string" && s.id ? s.id : `s${Math.random().toString(36).slice(2, 8)}`,
          name: typeof s.name === "string" ? s.name.slice(0, 30) : "",
          image: s.image,
          x: num(s.x, 0, 100, 50),
          y: num(s.y, 0, 100, 50),
          size: Math.round(num(s.size, range.min, range.max, range.initial)),
          kind,
          ...(typeof s.design === "string" && Object.hasOwn(ESTIMATE_DESIGNS, s.design) ? { design: s.design as DesignKey } : {}),
        },
      ];
    })
    .slice(0, MAX_STAMPS);
}

// ---------- 견적서 양식 ----------

export const FONT_LABEL = { pretendard: "프리텐다드", malgun: "맑은 고딕", batang: "바탕(명조)" } as const;
export type FontKey = keyof typeof FONT_LABEL;
/** 화면(PDF·인쇄)에 쓰는 글꼴 */
export const FONT_CSS: Record<FontKey, string> = {
  pretendard: 'Pretendard, "Malgun Gothic", sans-serif',
  malgun: '"Malgun Gothic", "맑은 고딕", sans-serif',
  batang: 'Batang, "바탕", "Nanum Myeongjo", serif',
};

/** 품목 표에서 숨길 수 있는 열. 품명·공급가액·합계는 늘 보인다. */
export const OPTIONAL_COLUMNS = { spec: "규격(kg)", qty: "수량(포)", unitPrice: "단가", vat: "세액", note: "비고" } as const;
export type OptionalColumn = keyof typeof OPTIONAL_COLUMNS;
/** 받는 곳 아래에서 숨길 수 있는 줄. 날짜는 늘 보인다. */
/** 받는 곳 칸. '담당'은 아래 '견적 담당자'와 헷갈려 뺐다(2026-12-04 담당자 요청). */
export const INFO_ROWS = { phone: "연락처", fax: "팩스" } as const;
export type InfoRow = keyof typeof INFO_ROWS;

export type ExtraCell = { label: string; value: string };

/**
 * 견적서 디자인(2026-12-08 회사 피드백). standard 는 서울케미칼 견적서, 나머지는 거래처에 함께 주는 '비교견적'용 양식이다.
 * 처음 5종을 만들었다가 모양이 비슷해 제목만 다른 3종으로 줄였다(2026-12-08 담당자 요청): 한자 제목 c1 · 한글 제목 c5 · 제목 없음(로고 자리) c4.
 * 키는 예전 이름을 그대로 쓰고, 지운 c2 · c3 으로 저장한 양식은 읽을 때 c1 · c5 로 바꾼다(OLD_DESIGNS).
 * 공급자 값은 기본값 탭 값(기본 상호 서울케미칼). c4 로고 자리는 비워 '원하는 위치 직인 · 이미지'로 이미지를 얹는다.
 */
export const ESTIMATE_DESIGNS = {
  standard: "기본 견적서 (서울케미칼)",
  c1: "한자 견적서 (見積書)",
  c5: "한글 견적서 (견 적 서)",
  c4: "자유 견적서 (제목 없이 로고 자리)",
} as const;
export type DesignKey = keyof typeof ESTIMATE_DESIGNS;
/** 버튼 · 목록에 쓰는 짧은 이름(2026-12-08 담당자 요청: 숫자 대신 이름으로) */
export const DESIGN_SHORT: Record<DesignKey, string> = { standard: "기본 견적서", c1: "한자 견적서", c5: "한글 견적서", c4: "자유 견적서" };
/** 지운 디자인 → 남긴 디자인 */
const OLD_DESIGNS: Record<string, DesignKey> = { c2: "c1", c3: "c5" };

export type EstimateLayout = {
  /** 견적서 디자인(기본 · 비교견적 1~3) */
  design: DesignKey;
  /** 비교견적 1: 아래 칸을 나눠 견적조건은 왼쪽, 비고는 오른쪽에 적는다(2026-12-08 담당자 요청). false 면 모두 왼쪽 */
  remarksRight: boolean;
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
  design: "standard",
  remarksRight: false,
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
    design: saved.design && Object.hasOwn(ESTIMATE_DESIGNS, saved.design) ? saved.design : (OLD_DESIGNS[saved.design ?? ""] ?? DEFAULT_LAYOUT.design),
    remarksRight: typeof saved.remarksRight === "boolean" ? saved.remarksRight : DEFAULT_LAYOUT.remarksRight,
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

/** 공급자 상호 기본값. 기본값 탭에서 고칠 수 있지만, 저장한 값이 없거나 비어 있으면 늘 이 값(2026-12-06 담당자 요청) */
export const DEFAULT_SUPPLIER_NAME = "(주) 서울케미칼";
/** 예전 기본값. 사람이 고친 값이 아니므로 읽을 때 새 기본값으로 바꾼다 */
const OLD_DEFAULT_SUPPLIER_NAMES = ["서울케미칼", "(주)서울케미칼"];

export const DEFAULT_TEMPLATE: EstimateTemplate = {
  supplier: { regNo: "", name: DEFAULT_SUPPLIER_NAME, owner: "", address: "", phone: "", fax: "" },
  seal: "",
  // 대표자 직인 기본 크기: 크기 막대(20~48)의 한가운데 34px(2026-12-08 담당자 요청: 막대가 가운데일 때 표 한 칸에 알맞게 꽉 찬 크기)
  sealSize: 34,
  sealAt: null,
  bank: { name: "", holder: "", account: "" },
  validity: "견적일로부터 5일까지",
  orderNotice: "발주 진행 시 아래에 서명 또는 직인 날인하시어 해당 견적서와 함께 사업자등록증을 1부 팩스 회신바랍니다.",
  conditionNotes: "",
  remarkNotes: "",
  layout: DEFAULT_LAYOUT,
  stamps: [],
};

/** 위치 값(%)을 읽는다. 모양이 다르면 null */
function readPoint(value: unknown): { x: number; y: number } | null {
  const v = value as { x?: unknown; y?: unknown } | null;
  if (!v || typeof v.x !== "number" || typeof v.y !== "number" || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return null;
  return { x: Math.min(100, Math.max(0, v.x)), y: Math.min(100, Math.max(0, v.y)) };
}

/** 원하는 자리에 찍는 대표자 직인을 직인 목록과 같은 모양으로 다룰 때의 id */
export const SEAL_STAMP_ID = "__seal";
/** 원하는 자리에 찍을 때 대표자 직인 크기 = 이름 옆 크기의 1.6배(이름 옆은 표 한 줄 높이에 맞춰 작다) */
const FREE_SEAL_SCALE = 1.6;

/** 지금 디자인에 찍는 직인 · 이미지(디자인을 정하지 않은 예전 것 포함) */
export function stampsOfDesign(template: EstimateTemplate): Stamp[] {
  return template.stamps.filter((s) => !s.design || s.design === template.layout.design);
}

/** 견적서 위에 얹는 것 전부: 원하는 자리의 대표자 직인(있으면) + 지금 디자인의 직인 · 이미지 */
export function placedStamps(template: EstimateTemplate): Stamp[] {
  const seal: Stamp[] =
    template.seal && template.sealAt
      ? [{ id: SEAL_STAMP_ID, name: "대표자 직인", image: template.seal, ...template.sealAt, size: Math.round(template.sealSize * FREE_SEAL_SCALE), kind: "stamp" }]
      : [];
  return [...seal, ...stampsOfDesign(template)];
}

/** 대표자 직인을 이름 옆에 찍는가(원하는 자리로 옮기지 않았을 때) */
export const sealInline = (template: EstimateTemplate) => Boolean(template.seal) && !template.sealAt;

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
    // 상호는 늘 있어야 한다: 비었거나 예전 기본값이면 기본 상호
    if (!supplier.name.trim() || OLD_DEFAULT_SUPPLIER_NAMES.includes(supplier.name.trim())) supplier.name = DEFAULT_SUPPLIER_NAME;
    const layout = readLayout(saved.layout);
    return {
      supplier,
      seal: str(saved.seal, "").startsWith("data:image/") ? str(saved.seal, "") : "",
      sealSize: readSealSize(saved.sealSize),
      sealAt: readPoint(saved.sealAt),
      bank: {
        name: str(saved.bank?.name, ""),
        holder: str(saved.bank?.holder, ""),
        account: str(saved.bank?.account, ""),
      },
      validity: str(saved.validity, DEFAULT_TEMPLATE.validity),
      orderNotice: str(saved.orderNotice, DEFAULT_TEMPLATE.orderNotice),
      conditionNotes: str(saved.conditionNotes, DEFAULT_TEMPLATE.conditionNotes),
      remarkNotes: str(saved.remarkNotes, DEFAULT_TEMPLATE.remarkNotes),
      layout,
      // 디자인을 정하지 않은 예전 직인 · 이미지는 저장할 때의 디자인에 찍은 것으로 본다
      stamps: readStamps(saved.stamps).map((st) => (st.design ? st : { ...st, design: layout.design })),
    };
  } catch {
    return DEFAULT_TEMPLATE;
  }
}

/** 비고 칸의 입금계좌 줄(이름, 값). 화면에서는 이름 너비를 맞춰 ':'가 한 줄로 서게 그린다. */
export function bankRows(template: EstimateTemplate): [label: string, value: string][] {
  const { bank } = template;
  return (
    [
      ["입금계좌", bank.name],
      ["예금주", bank.holder],
      ["계좌번호", bank.account],
    ] as [string, string][]
  ).filter(([, value]) => value);
}

/** 비고 칸에 들어갈 줄: 이 견적서(접수)의 비고가 먼저, 양식의 고정 문구는 그 아래(2026-12-08 담당자 요청) */
export function remarkLines(estimate: Estimate, template: EstimateTemplate): string[] {
  const lines = [
    ...estimate.remarks.split("\n").map((line) => line.trim()),
    ...template.remarkNotes.split("\n").map((line) => line.trim() && `◈ ${line.trim().replace(/^◈\s*/, "")}`),
  ];
  return lines.filter((line): line is string => Boolean(line));
}

/** "1) …", "2. …" 같은 번호 머리 */
const NUMBERED = /^\s*\d{1,2}\s*(?:\)|\.(?=\s|$))\s*/; // "1.5톤" 같은 숫자는 번호로 보지 않는다

/**
 * 견적조건 줄 번호를 이어서 다시 매긴다(2026-12-09 담당자 요청: '2)' 아래에 다시 '1)'이 나오던 문제).
 * 번호가 붙은 줄만 start 다음 번호부터 1씩 늘리고, 번호만 있고 내용이 없는 줄('1)')과 빈 줄은 뺀다. 번호 없는 줄(※ …)은 그대로.
 */
export function renumberLines(lines: string[], start = 0): string[] {
  let n = start;
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (NUMBERED.test(line)) {
      const body = line.replace(NUMBERED, "").trim();
      if (body) out.push(`${++n}) ${body}`);
    } else {
      out.push(line);
    }
  }
  return out;
}

const numberedCount = (lines: string[]) => lines.filter((line) => NUMBERED.test(line)).length;

/** 이 견적서의 견적조건(접수에서 온 것) 줄. 번호를 다시 매긴다 */
export function ownConditionLines(estimate: Estimate): string[] {
  return renumberLines(estimate.conditions.split("\n"));
}

/** 양식의 '견적조건 아래 문구' 줄. 번호는 이 견적서의 견적조건 번호 다음부터 이어 매긴다 */
export function templateConditionLines(estimate: Estimate, template: EstimateTemplate): string[] {
  return renumberLines(template.conditionNotes.split("\n"), numberedCount(ownConditionLines(estimate)));
}

export function conditionLines(estimate: Estimate, template: EstimateTemplate): string[] {
  return [...ownConditionLines(estimate), ...templateConditionLines(estimate, template)];
}

// ---------- 접수에서 견적서 만들기 ----------

/** 견적조건 기본 문구. 비어 있는 항목은 빼고 번호를 매긴다. */
export function makeConditions(source: { region: string; floor: string; unload: string; payment: string; method?: string; special?: string }): string {
  const items = [
    source.region && `${source.region} 도착도가`,
    source.floor && `하차지 : ${source.floor}`,
    source.unload && `작업방법 : ${source.unload}`,
    // 결제방식(2026-12-09 담당자 요청: 접수에서 고른 결제방식이 견적서에도 나오게)
    source.method?.trim() && `결제방식 : ${source.method.trim()}`,
    source.payment && `결제일 : ${source.payment}`,
    // 접수의 특이사항도 견적조건에 적는다(2026-12-08 담당자 요청). 여러 줄이면 한 줄로 잇는다
    source.special?.trim() && `특이사항 : ${source.special.trim().split(/\s*[\r\n]+\s*/).join(", ")}`,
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
      unload: unloadLabel(latest.unload_method),
      payment: latest.payment_terms ?? "",
      method: latest.payment_method ?? "",
      special: latest.special_note ?? "",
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
      unload: unloadLabel(input.unloadMethod),
      payment: input.paymentTerms.trim(),
      method: input.paymentMethod ?? "",
      special: input.specialNote,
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
