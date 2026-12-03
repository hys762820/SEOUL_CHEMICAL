"use client";

// 견적서 양식과 기본값(공급자, 대표자 직인, 입금계좌, 늘 붙이는 문구). 이 컴퓨터의 브라우저에만, 로그인한 사람별로 따로 저장한다.
// 직인 이미지가 저장소나 공용 DB에 올라가지 않게 서버로 보내지 않는다. 그래서 한 사람이 바꾼 기본값은 다른 사람의 화면에 영향이 없다.
//
// 저장할 때마다 적용 범위(모든 견적서 / 앞으로 받는 접수 / 고른 접수)와 함께 새 판으로 쌓는다(TemplateVersion).
// 견적서는 자기에게 해당하는 판 중 가장 나중에 저장한 판으로 그리므로, 고른 범위 밖의 견적서는 바뀌지 않는다.
// 고치는 화면은 왼쪽 메뉴의 '견적서'(template-studio.tsx)다.

import { createContext, useContext, useEffect, useMemo } from "react";
import {
  DEFAULT_TEMPLATE,
  FONT_LABEL,
  INFO_ROWS,
  OPTIONAL_COLUMNS,
  SUPPLIER_LABEL,
  pickTemplate,
  SEAL_SIZE,
  readSealSize,
  readTemplate,
  type Estimate,
  type EstimateLayout,
  type EstimateTemplate,
  type ExtraCell,
  type FontKey,
  type Supplier,
  type TemplateScope,
  type TemplateTarget,
  type TemplateVersion,
} from "../_lib/estimate";
import { readStored, removeStored, useStored, writeStored } from "../_lib/use-stored";
import { buttonClass, secondaryButtonClass } from "./fields";

const VERSIONS_KEY = "seoul-chemical:quote-template-versions";
/** 판을 쌓기 전에 한 벌만 저장하던 곳. 판이 없으면 이것을 모든 견적서에 쓰는 판으로 본다. */
const LEGACY_KEY = "seoul-chemical:quote-template";
/** 그보다 전에 공급자만 저장하던 곳 */
const OLD_SUPPLIER_KEY = "seoul-chemical:quote-supplier";
/** 판을 나누기 전에 저장한 값의 저장 시각 */
const BEGINNING = "1970-01-01T00:00:00.000Z";
/** 쌓아 두는 판 수. 넘치면 '모든 견적서'로 덮인 옛 판부터 지운다. */
const MAX_VERSIONS = 40;

/** 로그인한 사람(계정 id). 저장 이름 끝에 붙여 사람마다 따로 저장한다. */
const OwnerContext = createContext("");

/** 사람별 저장 이름. 사람을 모르면(로그인 전) 예전처럼 이 컴퓨터 공용 이름이다. */
const keyOf = (owner: string) => (owner ? `${VERSIONS_KEY}:${owner}` : VERSIONS_KEY);

/**
 * 견적서를 그리는 화면을 감싼다. owner 는 서버에서 확인한 로그인 계정 id 다.
 * 사람별로 나누기 전에 이 컴퓨터에 공용으로 저장해 둔 값이 있으면, 처음 들어온 사람의 값으로 옮기고 공용 값은 지운다.
 */
export function TemplateOwner({ owner, children }: { owner: string; children: React.ReactNode }) {
  useEffect(() => {
    if (!owner || readStored(keyOf(owner))) return;
    const shared = versionsOf(readStored(VERSIONS_KEY), readStored(LEGACY_KEY), readStored(OLD_SUPPLIER_KEY));
    if (shared.length === 0) return;
    if (writeStored(keyOf(owner), JSON.stringify(shared))) [VERSIONS_KEY, LEGACY_KEY, OLD_SUPPLIER_KEY].forEach(removeStored);
  }, [owner]);
  return <OwnerContext value={owner}>{children}</OwnerContext>;
}

function readScope(value: unknown): TemplateScope | null {
  if (!value || typeof value !== "object") return null;
  const scope = value as Record<string, unknown>;
  if (scope.kind === "all") return { kind: "all" };
  if (scope.kind === "from" && typeof scope.since === "string" && !Number.isNaN(Date.parse(scope.since))) return { kind: "from", since: scope.since };
  if (scope.kind === "ids" && Array.isArray(scope.ids)) {
    return { kind: "ids", ids: scope.ids.filter((id): id is number => Number.isSafeInteger(id) && id > 0) };
  }
  return null;
}

function versionsOf(stored: string, legacy: string, old: string): TemplateVersion[] {
  try {
    const list = JSON.parse(stored || "[]") as Record<string, unknown>[];
    // 사람별 저장값이 있으면 비어 있어도(기록을 모두 지움) 그것을 쓴다.
    if (Array.isArray(list) && (list.length > 0 || stored)) {
      return list.flatMap((v): TemplateVersion[] => {
        const template = readTemplate(JSON.stringify(v.template ?? {}));
        const scope = readScope(v.scope);
        if (scope && typeof v.savedAt === "string") return [{ savedAt: v.savedAt, scope, template }];
        // 범위를 나누기 전의 판({ since, template }): 시작 시각 이후 접수에 쓴다.
        if (typeof v.since === "string" && !Number.isNaN(Date.parse(v.since))) {
          return [{ savedAt: v.since, scope: v.since === BEGINNING ? { kind: "all" } : { kind: "from", since: v.since }, template }];
        }
        return [];
      });
    }
  } catch {
    // 아래에서 예전 저장값을 쓴다.
  }
  if (legacy) return [{ savedAt: BEGINNING, scope: { kind: "all" }, template: readTemplate(legacy) }];
  if (old) return [{ savedAt: BEGINNING, scope: { kind: "all" }, template: readTemplate(`{"supplier":${old}}`) }];
  return [];
}

/** 이 사람의 판. 아직 옮기기 전이면 이 컴퓨터 공용 값을 읽는다. */
function pick(own: string, shared: string, legacy: string, old: string): TemplateVersion[] {
  return own ? versionsOf(own, "", "") : versionsOf(shared, legacy, old);
}

function readVersions(owner: string): TemplateVersion[] {
  const own = owner ? readStored(keyOf(owner)) : "";
  return pick(own, readStored(VERSIONS_KEY), readStored(LEGACY_KEY), readStored(OLD_SUPPLIER_KEY)).sort((a, b) => a.savedAt.localeCompare(b.savedAt));
}

/** 지금 화면의 로그인 계정 id */
export function useTemplateOwner(): string {
  return useContext(OwnerContext);
}

/** 이 사람이 저장한 모든 판(저장한 순서) */
export function useVersions(): TemplateVersion[] {
  const owner = useTemplateOwner();
  const own = useStored(owner ? keyOf(owner) : "");
  const shared = useStored(VERSIONS_KEY);
  const legacy = useStored(LEGACY_KEY);
  const old = useStored(OLD_SUPPLIER_KEY);
  return useMemo(
    () => pick(owner ? own : "", shared, legacy, old).sort((a, b) => a.savedAt.localeCompare(b.savedAt)),
    [owner, own, shared, legacy, old],
  );
}

/**
 * target 견적서에 쓰는 양식·기본값. target 이 없으면 아직 저장하지 않은 새 접수(앞으로 받는 접수).
 * 판이 하나도 없으면 회사 정보가 빈 기본값이다.
 */
export function useTemplate(target?: TemplateTarget): EstimateTemplate {
  return pickTemplate(useVersions(), target);
}

/**
 * 새 판으로 저장한다.
 * - full: 판이 너무 많다(모든 견적서에 적용하면 옛 판을 정리할 수 있다).
 * - quota: 저장 공간이 모자라다(직인 이미지가 너무 큰 경우 등).
 */
export function saveVersion(owner: string, template: EstimateTemplate, scope: TemplateScope): "ok" | "full" | "quota" {
  let list = readVersions(owner);
  if (list.length === 0) list.push({ savedAt: BEGINNING, scope: { kind: "all" }, template: DEFAULT_TEMPLATE });
  list.push({ savedAt: new Date().toISOString(), scope, template });
  if (list.length > MAX_VERSIONS) {
    // '모든 견적서' 판보다 먼저 저장한 판은 어느 견적서에도 쓰이지 않으므로 지워도 된다.
    let lastAll = -1;
    list.forEach((v, i) => {
      if (v.scope.kind === "all") lastAll = i;
    });
    if (lastAll > 0) list = list.slice(lastAll);
    if (list.length > MAX_VERSIONS) return "full";
  }
  return writeStored(keyOf(owner), JSON.stringify(list)) ? "ok" : "quota";
}

/** 고른 판(저장 시각)을 지운다. 지운 판을 쓰던 견적서는 그 전에 저장한 판으로 그린다. */
export function deleteVersions(owner: string, savedAts: string[]): boolean {
  const list = readVersions(owner).filter((v) => !savedAts.includes(v.savedAt));
  return writeStored(keyOf(owner), JSON.stringify(list));
}

/** 판의 적용 범위를 사람이 읽는 말로 */
export function scopeLabel(version: TemplateVersion): string {
  const { scope } = version;
  if (version.savedAt === BEGINNING) return "처음 값";
  if (scope.kind === "all") return "모든 견적서";
  if (scope.kind === "ids") return `고른 견적서 ${scope.ids.length.toLocaleString("ko-KR")}건`;
  return "저장 뒤 받은 접수";
}

/**
 * 직인 사진을 견적서에 찍기 좋게 다듬는다.
 * 흰 바탕은 투명하게 바꾸고, 도장 둘레의 빈 곳을 잘라 낸 뒤 정사각형 가운데에 놓는다(가로세로 240px 안).
 * 사진마다 여백이 달라 도장이 한쪽으로 쏠리거나 크기가 들쭉날쭉해 보이지 않게 한다.
 */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      // 큰 사진은 먼저 줄여서 읽는다.
      const first = Math.min(1, 800 / Math.max(image.width, image.height));
      const work = document.createElement("canvas");
      work.width = Math.max(1, Math.round(image.width * first));
      work.height = Math.max(1, Math.round(image.height * first));
      const context = work.getContext("2d", { willReadFrequently: true });
      if (!context) return reject(new Error("이미지를 읽지 못했습니다."));
      context.drawImage(image, 0, 0, work.width, work.height);

      const pixels = context.getImageData(0, 0, work.width, work.height);
      const data = pixels.data;
      let left = work.width, top = work.height, right = -1, bottom = -1;
      for (let y = 0; y < work.height; y++) {
        for (let x = 0; x < work.width; x++) {
          const i = (y * work.width + x) * 4;
          // 거의 흰색이면 투명하게 한다. 연한 가장자리는 조금만 비치게 남긴다.
          const light = Math.min(data[i], data[i + 1], data[i + 2]);
          if (light > 235) data[i + 3] = 0;
          else if (light > 200) data[i + 3] = Math.round(data[i + 3] * ((235 - light) / 35));
          if (data[i + 3] > 24) {
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
        }
      }
      context.putImageData(pixels, 0, 0);
      // 모두 흰색이면 그대로 쓴다.
      if (right < 0) [left, top, right, bottom] = [0, 0, work.width - 1, work.height - 1];

      const width = right - left + 1;
      const height = bottom - top + 1;
      const side = Math.max(width, height);
      const size = Math.min(240, Math.round(side * 1.06));
      const scale = size / (side * 1.06);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      canvas
        .getContext("2d")
        ?.drawImage(work, left, top, width, height, (size - width * scale) / 2, (size - height * scale) / 2, width * scale, height * scale);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("이미지를 읽지 못했습니다."));
    };
    image.src = url;
  });
}

/**
 * 고치는 동안 오른쪽에 보여 주는 가짜 견적서. 받는 곳만 가짜 값이고, 견적서마다 달라지는 칸
 * (견적명, 품목, 금액, 견적조건·비고의 접수 내용)은 비워 양식에서 정하는 값만 보이게 한다.
 */
export const SAMPLE_ESTIMATE: Estimate = {
  number: "000000-1",
  date: "2026-12-01",
  title: "",
  recipient: { name: "샘플 A-1 아파트", contact: "담당자 가", phone: "000-1111-0001", fax: "000-3333-0001" },
  lines: [{ product: "", spec: "", qty: 0, unitPrice: 0, isTemp: false }],
  deliveryFee: 0,
  truckFee: 0,
  vatMode: "excluded",
  conditions: "",
  remarks: "",
};

const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky";

export type TemplateTab = "values" | "layout";

/** 양식·기본값을 고치는 칸. tab 에 따라 한쪽만 보여 준다. */
export function TemplateFields({
  tab,
  draft,
  setDraft,
  onMessage,
}: {
  tab: TemplateTab;
  draft: EstimateTemplate;
  setDraft: (update: (prev: EstimateTemplate) => EstimateTemplate) => void;
  onMessage: (message: string) => void;
}) {
  const setLayout = (patch: Partial<EstimateLayout>) => setDraft((prev) => ({ ...prev, layout: { ...prev.layout, ...patch } }));
  const setSupplier = (key: keyof Supplier, value: string) => setDraft((prev) => ({ ...prev, supplier: { ...prev.supplier, [key]: value } }));
  const setBank = (key: keyof EstimateTemplate["bank"], value: string) => setDraft((prev) => ({ ...prev, bank: { ...prev.bank, [key]: value } }));
  const layout = draft.layout;

  const text = (label: string, value: string, onChange: (value: string) => void, placeholder = "") => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <input className={inputClass} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
  const area = (label: string, value: string, onChange: (value: string) => void, placeholder: string) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <textarea className={`${inputClass} h-auto py-2`} rows={2} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
  const select = (label: string, value: string, options: [string, string][], onChange: (value: string) => void) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  const check = (label: string, checked: boolean, onChange: (checked: boolean) => void, disabled = false) => (
    <label key={label} className={`flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-[13px] ${disabled ? "text-faint" : "cursor-pointer"}`}>
      <input type="checkbox" className="size-4 accent-brand-navy" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
  /** 더한 칸 목록(이름 | 값 | 지우기) */
  const extras = (cells: ExtraCell[], onChange: (cells: ExtraCell[]) => void) => (
    <div className="grid gap-2">
      {cells.map((cell, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] gap-2">
          <input aria-label="칸 이름" placeholder="칸 이름" className={inputClass} value={cell.label} onChange={(e) => onChange(cells.map((c, j) => (j === i ? { ...c, label: e.target.value } : c)))} />
          <input aria-label="칸 내용" placeholder="내용" className={inputClass} value={cell.value} onChange={(e) => onChange(cells.map((c, j) => (j === i ? { ...c, value: e.target.value } : c)))} />
          <button type="button" className={buttonClass} onClick={() => onChange(cells.filter((_, j) => j !== i))}>
            칸 삭제
          </button>
        </div>
      ))}
      {cells.length < 6 && (
        <button type="button" className={`${buttonClass} w-fit`} onClick={() => onChange([...cells, { label: "", value: "" }])}>
          + 칸 추가
        </button>
      )}
    </div>
  );

  const setSealSize = (size: number) => setDraft((prev) => ({ ...prev, sealSize: readSealSize(size) }));

  async function pickSeal(file: File | undefined) {
    if (!file) return;
    if (!/\.(png|jpe?g)$/i.test(file.name) && !/^image\/(png|jpeg)$/.test(file.type)) {
      onMessage("PNG나 JPG 이미지 파일을 골라 주세요.");
      return;
    }
    try {
      const seal = await shrinkImage(file);
      setDraft((prev) => ({ ...prev, seal }));
    } catch {
      onMessage("이미지를 읽지 못했습니다. PNG나 JPG 파일을 골라 주세요.");
    }
  }

  if (tab === "layout") {
    return (
      <div className="grid gap-5">
        <section className="grid gap-3">
          <h3 className="text-[14px] font-extrabold text-brand-navy">글자</h3>
          <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
            {select("글꼴", layout.font, Object.entries(FONT_LABEL), (v) => setLayout({ font: v as FontKey }))}
            {select(
              "본문 크기",
              String(layout.fontSize),
              [11, 11.5, 12, 12.5, 13, 13.5, 14, 15].map((n) => [String(n), `${n}px`]),
              (v) => setLayout({ fontSize: Number(v) }),
            )}
            {select(
              "제목 크기",
              String(layout.titleSize),
              [22, 24, 26, 28, 30, 32, 36].map((n) => [String(n), `${n}px`]),
              (v) => setLayout({ titleSize: Number(v) }),
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {check("본문 굵게", layout.bodyBold, (v) => setLayout({ bodyBold: v }))}
            {check("머리글 칸 굵게", layout.headerBold, (v) => setLayout({ headerBold: v }))}
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-[14px] font-extrabold text-brand-navy">품목 표</h3>
          <p className="-mt-2 text-[12px] text-faint">체크를 풀면 그 열을 지웁니다. 품명·공급가액·합계는 늘 있습니다.</p>
          <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3">
            {(Object.keys(OPTIONAL_COLUMNS) as (keyof typeof OPTIONAL_COLUMNS)[]).map((key) =>
              check(OPTIONAL_COLUMNS[key], layout.columns[key], (v) => setLayout({ columns: { ...layout.columns, [key]: v } })),
            )}
          </div>
          {select(
            "'이하여백' 아래 빈 줄",
            String(layout.blankRows),
            [0, 1, 2, 3, 4, 5, 6].map((n) => [String(n), `${n}줄`]),
            (v) => setLayout({ blankRows: Number(v) }),
          )}
        </section>

        <section className="grid gap-3">
          <h3 className="text-[14px] font-extrabold text-brand-navy">공급자 칸</h3>
          <p className="-mt-2 text-[12px] text-faint">체크를 풀면 그 칸을 지웁니다. 상호는 늘 있습니다.</p>
          <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3">
            {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) =>
              check(
                SUPPLIER_LABEL[key],
                !layout.hiddenSupplier.includes(key),
                (v) => setLayout({ hiddenSupplier: v ? layout.hiddenSupplier.filter((k) => k !== key) : [...layout.hiddenSupplier, key] }),
                key === "name",
              ),
            )}
          </div>
          {extras(layout.extraSupplier, (cells) => setLayout({ extraSupplier: cells }))}
        </section>

        <section className="grid gap-3">
          <h3 className="text-[14px] font-extrabold text-brand-navy">받는 곳 칸</h3>
          <p className="-mt-2 text-[12px] text-faint">날짜는 늘 있습니다. 더한 칸은 모든 견적서에 같은 내용으로 나옵니다.</p>
          <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3">
            {(Object.keys(INFO_ROWS) as (keyof typeof INFO_ROWS)[]).map((key) =>
              check(INFO_ROWS[key], !layout.hiddenInfo.includes(key), (v) =>
                setLayout({ hiddenInfo: v ? layout.hiddenInfo.filter((k) => k !== key) : [...layout.hiddenInfo, key] }),
              ),
            )}
          </div>
          {extras(layout.extraInfo, (cells) => setLayout({ extraInfo: cells }))}
        </section>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <section>
        <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">공급자</h3>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
          {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => (
            <div key={key}>{text(SUPPLIER_LABEL[key], draft.supplier[key], (v) => setSupplier(key, v), key === "owner" ? "대표자 이름" : "")}</div>
          ))}
        </div>
        {/* 직인: 왼쪽 작은 정사각형 칸에 미리보기, 오른쪽 위에 이름·안내, 아래 한 줄에 버튼과 크기 막대 */}
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-line-soft bg-[#fafbfd] px-3 py-2.5">
          <span className="flex size-[52px] flex-none items-center justify-center rounded-md border border-dashed border-line bg-white">
            {draft.seal ? (
              // 사용자가 올린 data URL 이라 next/image 를 쓰지 않는다.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={draft.seal} alt="직인 미리보기" className="size-[44px] object-contain" />
            ) : (
              <span className="text-[11px] text-faint">없음</span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[13px] font-bold text-ink">대표자 직인·날인</span>
              <span className="text-[11.5px] text-faint">PNG·JPG, 흰 바탕·여백 자동 정리</span>
            </span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="flex gap-1.5">
                <label className={`${secondaryButtonClass}`}>
                  {draft.seal ? "다른 이미지" : "이미지 고르기"}
                  <input
                    type="file"
                    // 확장자로 적는다. 형식 이름(MIME)만 적으면 일부 Windows 창에서 파일이 보이지 않는다.
                    accept=".png,.jpg,.jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      void pickSeal(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {draft.seal && (
                  <button type="button" className={`${buttonClass}`} onClick={() => setDraft((prev) => ({ ...prev, seal: "" }))}>
                    지우기
                  </button>
                )}
              </span>
              {draft.seal && (
                // 견적서에 찍히는 크기. 오른쪽 미리보기에 바로 보인다. 막대는 방향키로도 움직인다.
                <span className="flex min-w-[150px] flex-1 items-center gap-2">
                  <span className="text-[12px] font-semibold whitespace-nowrap text-muted">크기</span>
                  <input
                    type="range"
                    aria-label="직인 크기"
                    min={SEAL_SIZE.min}
                    max={SEAL_SIZE.max}
                    step={SEAL_SIZE.step}
                    value={draft.sealSize}
                    // 얇은 막대(4px)와 작은 동그라미. 고른 곳까지는 남색으로 채운다.
                    className="h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-sky [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-brand-navy [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand-navy"
                    style={{
                      background: `linear-gradient(to right, var(--color-brand-navy) ${((draft.sealSize - SEAL_SIZE.min) / (SEAL_SIZE.max - SEAL_SIZE.min)) * 100}%, var(--color-line) 0)`,
                    }}
                    onChange={(e) => setSealSize(Number(e.target.value))}
                  />
                  <span className="w-[36px] text-right text-[12px] font-bold text-ink tabular-nums">
                    {Math.round((draft.sealSize / DEFAULT_TEMPLATE.sealSize) * 100)}%
                  </span>
                </span>
              )}
            </span>
          </span>
        </div>
      </section>
      <section>
        <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">입금계좌·담당</h3>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
          {text("은행", draft.bank.name, (v) => setBank("name", v), "예: ○○은행")}
          {text("예금주", draft.bank.holder, (v) => setBank("holder", v))}
          {text("계좌번호", draft.bank.account, (v) => setBank("account", v))}
          {text("견적 담당자", draft.manager, (v) => setDraft((prev) => ({ ...prev, manager: v })))}
          {text("견적 유효기간", draft.validity, (v) => setDraft((prev) => ({ ...prev, validity: v })), "예: 견적일로부터 5일까지")}
        </div>
      </section>
      <section className="grid gap-3">
        <h3 className="text-[14px] font-extrabold text-brand-navy">늘 붙이는 문구</h3>
        {area("발주 회신 안내", draft.orderNotice, (v) => setDraft((prev) => ({ ...prev, orderNotice: v })), "발주 진행 시 ...")}
        {area("견적조건 아래 문구 (한 줄에 하나)", draft.conditionNotes, (v) => setDraft((prev) => ({ ...prev, conditionNotes: v })), "예: ※ 지게차 지원 불가")}
        {area("비고 아래 문구 (한 줄에 하나)", draft.remarkNotes, (v) => setDraft((prev) => ({ ...prev, remarkNotes: v })), "예: 지하 진입 시 독차 비용 추가 발생")}
      </section>
    </div>
  );
}
