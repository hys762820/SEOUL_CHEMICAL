"use client";

// 견적서 양식과 기본값(공급자, 대표자 직인, 입금계좌, 고정문구). 이 컴퓨터의 브라우저에만, 로그인한 사람별로 따로 저장한다.
// 직인 이미지가 저장소나 공용 DB에 올라가지 않게 서버로 보내지 않는다. 그래서 한 사람이 바꾼 기본값은 다른 사람의 화면에 영향이 없다.
//
// 저장할 때마다 적용 범위(모든 견적서 / 앞으로 받는 접수 / 고른 접수)와 함께 새 판으로 쌓는다(TemplateVersion).
// 견적서는 자기에게 해당하는 판 중 가장 나중에 저장한 판으로 그리므로, 고른 범위 밖의 견적서는 바뀌지 않는다.
// 고치는 화면은 왼쪽 메뉴의 '견적서'(template-studio.tsx)다.

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_TEMPLATE,
  DESIGN_SHORT,
  ESTIMATE_DESIGNS,
  FONT_LABEL,
  SEAL_STAMP_ID,
  stampsOfDesign,
  IMAGE_SIZE,
  INFO_ROWS,
  MAX_STAMPS,
  OPTIONAL_COLUMNS,
  STAMP_SIZE,
  SUPPLIER_LABEL,
  pickTemplate,
  SEAL_SIZE,
  readSealSize,
  readTemplate,
  type DesignKey,
  type Estimate,
  type EstimateLayout,
  type EstimateTemplate,
  type ExtraCell,
  type FontKey,
  type Stamp,
  type Supplier,
  type TemplateScope,
  type TemplateTarget,
  type TemplateVersion,
} from "../_lib/estimate";
import { readStored, removeStored, useStored, writeStored } from "../_lib/use-stored";
import { buttonClass, smallButtonClass } from "./fields";
import { TemplateSelect, type TemplateGroup, type TemplateOption } from "./template-select";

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

// ---------- 이름 붙인 양식(2026-12-07 회사 피드백: 계열사마다 상호·양식이 달라 여러 개 저장해 두고 골라 쓴다) ----------
// 위의 '판'(기본 양식)과 따로 둔다. 기본 양식은 접수에 저절로 적용되고, 이름 붙인 양식은 견적서마다 골라야 적용된다.
// 직인이 들어 있으므로 판과 똑같이 이 컴퓨터의 브라우저에만, 사람별로 저장한다.

const PRESETS_KEY = "seoul-chemical:quote-template-presets";
/** 접수(견적서)마다 고른 양식: { 접수 id: 양식 id } */
const ASSIGN_KEY = "seoul-chemical:quote-template-assign";
/** 접수 화면에서 새로 받는 접수에 쓸 양식 id(저장하면 그 접수에 이어 붙는다) */
const NEXT_KEY = "seoul-chemical:quote-template-next";
/** 즐겨찾기(자주 쓰는 양식) id 목록(2026-12-08 담당자 요청). 사람별 · 이 브라우저에만 */
const FAV_KEY = "seoul-chemical:quote-template-favorites";
/** 저장해 둘 수 있는 양식 수(직인 이미지가 들어 있어 브라우저 저장 공간을 넘지 않게) */
export const MAX_PRESETS = 20;

export type TemplatePreset = { id: string; name: string; savedAt: string; template: EstimateTemplate };

/** 자사 견적 · 비교견적 묶음(디자인으로 정한다, 2026-12-08) */
export const groupOf = (template: EstimateTemplate): TemplateGroup => (template.layout.design === "standard" ? "own" : "compare");
/** 양식 고르기 목록의 칸 */
export const presetOptions = (presets: TemplatePreset[], favorites: string[] = []): TemplateOption[] =>
  presets.map((p) => ({
    id: p.id,
    name: p.name,
    group: groupOf(p.template),
    tag: p.template.layout.design === "standard" ? undefined : DESIGN_SHORT[p.template.layout.design],
    favorite: favorites.includes(p.id),
  }));

const presetKeyOf = (owner: string) => `${PRESETS_KEY}:${owner}`;
const assignKeyOf = (owner: string) => `${ASSIGN_KEY}:${owner}`;
const nextKeyOf = (owner: string) => `${NEXT_KEY}:${owner}`;
const favKeyOf = (owner: string) => `${FAV_KEY}:${owner}`;

function idsOf(text: string): string[] {
  try {
    const v = JSON.parse(text || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** 즐겨찾기한 양식 id */
export function useFavorites(): string[] {
  const owner = useTemplateOwner();
  const text = useStored(owner ? favKeyOf(owner) : "");
  return useMemo(() => idsOf(owner ? text : ""), [owner, text]);
}

/** 즐겨찾기를 켜고 끈다 */
export function toggleFavorite(owner: string, id: string): void {
  if (!owner || !id) return;
  const list = idsOf(readStored(favKeyOf(owner)));
  writeStored(favKeyOf(owner), JSON.stringify(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
}

function presetsOf(text: string): TemplatePreset[] {
  try {
    const list = JSON.parse(text || "[]") as Record<string, unknown>[];
    if (!Array.isArray(list)) return [];
    return list.flatMap((p): TemplatePreset[] =>
      typeof p.id === "string" && typeof p.name === "string" && p.name.trim()
        ? [{ id: p.id, name: p.name.trim(), savedAt: typeof p.savedAt === "string" ? p.savedAt : BEGINNING, template: readTemplate(JSON.stringify(p.template ?? {})) }]
        : [],
    );
  } catch {
    return [];
  }
}

function assignOf(text: string): Record<string, string> {
  try {
    const map = JSON.parse(text || "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(map).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}

/** 이 사람이 저장한 이름 붙인 양식(이름 가나다순) */
export function usePresets(): TemplatePreset[] {
  const owner = useTemplateOwner();
  const text = useStored(owner ? presetKeyOf(owner) : "");
  return useMemo(() => presetsOf(owner ? text : "").sort((a, b) => a.name.localeCompare(b.name, "ko")), [owner, text]);
}

/**
 * 이름 붙인 양식을 저장한다. id 를 주면 그 양식을 덮어쓰고, 없으면 새로 만든다.
 * 같은 이름이 이미 있으면 'name'(이름을 바꿔 달라), 너무 많으면 'full', 저장 공간이 모자라면 'quota'.
 */
export function savePreset(owner: string, name: string, template: EstimateTemplate, id?: string): { status: "ok"; id: string } | { status: "name" | "full" | "quota" } {
  const list = presetsOf(readStored(presetKeyOf(owner)));
  const clean = name.trim();
  if (!clean || list.some((p) => p.name === clean && p.id !== id)) return { status: "name" };
  const savedAt = new Date().toISOString();
  let next: TemplatePreset[];
  let newId = id;
  if (id && list.some((p) => p.id === id)) {
    next = list.map((p) => (p.id === id ? { id, name: clean, savedAt, template } : p));
  } else {
    if (list.length >= MAX_PRESETS) return { status: "full" };
    newId = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    next = [...list, { id: newId, name: clean, savedAt, template }];
  }
  return writeStored(presetKeyOf(owner), JSON.stringify(next)) ? { status: "ok", id: newId! } : { status: "quota" };
}

/** 이름만 바꾼다. 같은 이름이 있으면 false */
export function renamePreset(owner: string, id: string, name: string): boolean {
  const list = presetsOf(readStored(presetKeyOf(owner)));
  const clean = name.trim();
  if (!clean || list.some((p) => p.name === clean && p.id !== id)) return false;
  return writeStored(presetKeyOf(owner), JSON.stringify(list.map((p) => (p.id === id ? { ...p, name: clean } : p))));
}

/** 양식을 지운다. 그 양식을 고른 견적서는 기본 양식으로 돌아간다. */
export function deletePreset(owner: string, id: string): void {
  const list = presetsOf(readStored(presetKeyOf(owner)));
  writeStored(presetKeyOf(owner), JSON.stringify(list.filter((p) => p.id !== id)));
  const map = assignOf(readStored(assignKeyOf(owner)));
  writeStored(assignKeyOf(owner), JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, v]) => v !== id))));
  if (readStored(nextKeyOf(owner)) === id) removeStored(nextKeyOf(owner));
  writeStored(favKeyOf(owner), JSON.stringify(idsOf(readStored(favKeyOf(owner))).filter((x) => x !== id)));
}

/** 견적서(접수)에 고른 양식 id. 고르지 않았으면 ""(기본 양식) */
function useChosenPresetId(target?: TemplateTarget): string {
  const owner = useTemplateOwner();
  const assign = useStored(owner ? assignKeyOf(owner) : "");
  const next = useStored(owner ? nextKeyOf(owner) : "");
  if (!owner) return "";
  if (target) return assignOf(assign)[String(target.id)] ?? "";
  return next;
}

/**
 * 견적서에 쓸 양식을 고른다. presetId 가 ""면 기본 양식.
 * target 이 없으면(접수 화면의 새 접수) 앞으로 받는 접수에 쓸 양식으로 기억하고, 저장할 때 assignPreset 으로 그 접수에 붙인다.
 */
export function choosePreset(owner: string, target: TemplateTarget, presetId: string): void {
  if (!owner) return;
  if (!target) {
    if (presetId) writeStored(nextKeyOf(owner), presetId);
    else removeStored(nextKeyOf(owner));
    return;
  }
  const map = assignOf(readStored(assignKeyOf(owner)));
  if (presetId) map[String(target.id)] = presetId;
  else delete map[String(target.id)];
  writeStored(assignKeyOf(owner), JSON.stringify(map));
}

/** 접수 화면에서 저장한 새 접수에, 그때 고른 양식을 이어 붙인다(고른 것이 없으면 아무것도 하지 않음). */
export function assignNextPreset(owner: string, receiptId: number): void {
  const next = owner ? readStored(nextKeyOf(owner)) : "";
  if (!next) return;
  const map = assignOf(readStored(assignKeyOf(owner)));
  map[String(receiptId)] = next;
  writeStored(assignKeyOf(owner), JSON.stringify(map));
}

/**
 * target 견적서에 쓰는 양식·기본값. target 이 없으면 아직 저장하지 않은 새 접수(앞으로 받는 접수).
 * 그 견적서에 이름 붙인 양식을 골랐으면 그 양식, 아니면 기본 양식(판). 판이 하나도 없으면 처음 값이다.
 */
export function useTemplate(target?: TemplateTarget): EstimateTemplate {
  const versions = useVersions();
  const presets = usePresets();
  const chosen = useChosenPresetId(target);
  const preset = chosen ? presets.find((p) => p.id === chosen) : undefined;
  return preset ? preset.template : pickTemplate(versions, target);
}

/** 견적서 위 '양식' 고르기(기본 양식 / 이름 붙인 양식). 저장한 양식이 없으면 그리지 않는다(고를 것이 없어 자리만 차지함). */
export function PresetPicker({ target, className = "" }: { target?: TemplateTarget; className?: string }) {
  const owner = useTemplateOwner();
  const presets = usePresets();
  const versions = useVersions();
  const chosen = useChosenPresetId(target);
  const favorites = useFavorites();
  const exists = presets.some((p) => p.id === chosen);
  if (!owner || presets.length === 0) return null;
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`} title="이 견적서에 적용할 양식(공급자 상호 · 직인 · 계좌 · 문구 · 모양). 양식은 왼쪽 메뉴 '견적서'에서 저장합니다.">
      <span className="text-[12.5px] font-semibold whitespace-nowrap text-muted">양식</span>
      <TemplateSelect
        size="sm"
        className="w-[220px] max-w-full"
        label="견적서 양식"
        value={exists ? chosen : ""}
        options={presetOptions(presets, favorites)}
        defaultGroup={groupOf(pickTemplate(versions, target))}
        onChange={(id) => choosePreset(owner, target ?? null, id)}
        onToggleFavorite={(id) => toggleFavorite(owner, id)}
      />
    </div>
  );
}

/**
 * 즐겨찾기한 양식을 바로 고르는 단추 줄(2026-12-08 담당자 요청: 자주 쓰는 견적서 북마크).
 * 즐겨찾기는 양식 목록의 별(☆)로 켜고 끈다. 즐겨찾기가 없으면 그리지 않는다. 부르는 곳에서 한 줄을 통째로 차지하게 둔다.
 */
export function FavoritePresets({ target, className = "" }: { target?: TemplateTarget; className?: string }) {
  const owner = useTemplateOwner();
  const presets = usePresets();
  const favorites = useFavorites();
  const chosen = useChosenPresetId(target);
  const favs = presets.filter((p) => favorites.includes(p.id));
  if (!owner || favs.length === 0) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="즐겨찾는 양식">
      <span className="text-[12px] font-bold whitespace-nowrap text-[#c88a00]">★ 즐겨찾기</span>
      {favs.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={chosen === p.id}
          title={`${p.name} 양식으로 바꾸기`}
          className={`h-7 max-w-[200px] cursor-pointer truncate rounded-full border px-2.5 text-[12px] font-semibold ${chosen === p.id ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:bg-brand-sky-pale"}`}
          onClick={() => choosePreset(owner, target ?? null, p.id)}
        >
          {p.name}
        </button>
      ))}
    </div>
  );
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

/**
 * 직인 사진을 견적서에 찍기 좋게 다듬는다.
 * 흰 바탕은 투명하게 바꾸고, 도장 둘레의 빈 곳을 잘라 낸 뒤 정사각형 가운데에 놓는다(가로세로 240px 안).
 * 사진마다 여백이 달라 도장이 한쪽으로 쏠리거나 크기가 들쭉날쭉해 보이지 않게 한다.
 * square 가 false 면(상호 · 로고 이미지) 빈 곳만 잘라 내고 가로세로 비율을 그대로 둔다(긴 쪽 960px 안).
 */
function shrinkImage(file: File, square = true): Promise<string> {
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
      if (!square) {
        const ratio = Math.min(1, 960 / Math.max(width, height));
        const out = document.createElement("canvas");
        out.width = Math.max(1, Math.round(width * ratio));
        out.height = Math.max(1, Math.round(height * ratio));
        out.getContext("2d")?.drawImage(work, left, top, width, height, 0, 0, out.width, out.height);
        return resolve(out.toDataURL("image/png"));
      }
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
  // 견적 담당자(contact)는 접수마다 달라 비워 둔다.
  recipient: { name: "샘플 A-1 아파트", contact: "", phone: "000-1111-0001", fax: "000-3333-0001" },
  lines: [{ product: "", spec: "", qty: 0, unitPrice: 0, isTemp: false }],
  deliveryFee: 0,
  truckFee: 0,
  vatMode: "excluded",
  conditions: "",
  remarks: "",
};

/** 대표자 직인을 '원하는 위치'로 바꿀 때 처음 놓는 자리(디자인마다, 미리보기에서 옮긴다) */
const SEAL_SLOT: Record<DesignKey, { x: number; y: number }> = {
  standard: { x: 86, y: 20 },
  c1: { x: 84, y: 12 },
  c4: { x: 90, y: 11 },
  c5: { x: 90, y: 11 },
};

/** 직인 · 이미지 한 줄: [그림 | 이름 | 크기(짧은 막대) | 자리 | ×](2026-12-08 담당자 요청: 막대가 길 필요 없음) */
const ROW = "flex min-w-0 items-center gap-1.5 rounded-md border bg-white px-2 py-1.5";

/** 줄 끝의 작은 지우기 버튼 */
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${label} 지우기`}
      title="지우기"
      className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-md border border-line text-[15px] leading-none text-muted hover:border-[#e8b4b4] hover:bg-[#fdf2f2] hover:text-red-700"
      onClick={onClick}
    >
      ×
    </button>
  );
}

/** 직인 · 이미지 줄의 [자리] 고르기 */
function PlaceSelect({ value, inlineLabel, onChange }: { value: "inline" | "free"; inlineLabel: string; onChange: (v: "inline" | "free") => void }) {
  return (
    // 짧은 이름으로 좁게(2026-12-08 담당자 요청: 줄 끝이 스크롤 막대에 가려짐). 마우스를 올리면 뜻이 나온다
    <select
      aria-label="자리"
      title={value === "inline" ? `${inlineLabel}에 찍습니다` : "미리보기에서 끌어 원하는 자리로 옮깁니다"}
      className="h-7 w-[76px] flex-none rounded-md border border-line bg-white px-1 text-[12px] text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
      value={value}
      onChange={(e) => onChange(e.target.value as "inline" | "free")}
    >
      <option value="inline">{inlineLabel}</option>
      <option value="free">원하는 곳</option>
    </select>
  );
}

/** 직인 · 이미지 줄의 작은 그림(없으면 '없음') */
function Thumb({ src }: { src: string }) {
  return (
    <span className="flex size-9 flex-none items-center justify-center rounded border border-dashed border-line bg-white">
      {src ? (
        // 사용자가 올린 data URL 이라 next/image 를 쓰지 않는다.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-8 object-contain" />
      ) : (
        <span className="text-[10.5px] text-faint">없음</span>
      )}
    </span>
  );
}

/** 얇은 크기 막대(4px, 동그라미 10px). 고른 곳까지 남색. 방향키로도 움직인다 */
function SizeRange({ label, min, max, step, value, onChange, shown }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; shown?: string }) {
  return (
    <span className="flex flex-none items-center gap-1.5">
      <span className="text-[12px] font-semibold whitespace-nowrap text-muted">크기</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        className="h-1 w-[56px] cursor-pointer appearance-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-sky [&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-brand-navy [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand-navy"
        style={{ background: `linear-gradient(to right, var(--color-brand-navy) ${((value - min) / (max - min)) * 100}%, var(--color-line) 0)` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {shown && <span className="w-[36px] text-right text-[12px] font-bold text-ink tabular-nums">{shown}</span>}
    </span>
  );
}

/** 디자인마다 상호 · 로고 이미지를 처음 놓는 자리(견적서 한 장 기준 %, 미리보기에서 옮긴다) */
const IMAGE_SLOT: Record<DesignKey, { x: number; y: number }> = {
  standard: { x: 30, y: 6 },
  c1: { x: 68, y: 8 },
  c4: { x: 24, y: 7.5 },
  c5: { x: 79, y: 10 },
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
  activeStamp,
  onActiveStamp,
}: {
  tab: TemplateTab;
  draft: EstimateTemplate;
  setDraft: (update: (prev: EstimateTemplate) => EstimateTemplate) => void;
  onMessage: (message: string) => void;
  /** 고른 추가 직인(미리보기에 테두리) */
  activeStamp?: string;
  onActiveStamp?: (id: string) => void;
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


  // 파일 창은 숨긴 입력을 버튼이 직접 연다(라벨로 감싸면 일부 브라우저 · 확대 화면에서 창이 안 뜰 때가 있다, 2026-12-08)
  const imageInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  // 결과 안내는 칸 안에 글로 남기지 않고 화면 아래 작은 알림으로(2026-12-08 담당자 요청: 글이 쌓여 화면이 어지러움)
  const setStampNote = onMessage;

  const inlineLabel = draft.layout.design === "c1" ? "회사명 옆" : "이름 옆";
  /** 이 디자인에 찍는 직인 · 이미지만 목록에 보인다(디자인마다 따로, 2026-12-08 담당자 요청) */
  const shownStamps = stampsOfDesign(draft);

  /** 대표자 직인을 원하는 위치의 이미지로 바꾼다(처음 자리는 디자인마다 정한 곳) */
  function sealToFree() {
    if (shownStamps.length >= MAX_STAMPS) {
      setStampNote(`${MAX_STAMPS}개를 다 넣어 옮길 수 없습니다. 하나를 지우고 다시 해 주세요.`);
      return;
    }
    const id = `s${Date.now().toString(36)}`;
    setDraft((prev) => ({
      ...prev,
      seal: "",
      sealAt: null,
      stamps: [
        ...prev.stamps,
        { id, name: "대표자 직인", image: prev.seal, ...SEAL_SLOT[prev.layout.design], size: Math.min(IMAGE_SIZE.max, Math.max(IMAGE_SIZE.min, Math.round(prev.sealSize * 1.6))), kind: "image", design: prev.layout.design },
      ],
    }));
    onActiveStamp?.(id);
    setStampNote("대표자 직인을 '원하는 곳'으로 바꿨습니다. 오른쪽 미리보기에서 끌어 옮기세요.");
  }

  /** 이 직인 · 이미지를 대표자 직인(이름 옆)으로. 원래 대표자 직인은 원하는 위치로 옮긴다 */
  function stampToSeal(stamp: Stamp) {
    setDraft((prev) => {
      const rest = prev.stamps.filter((s) => s.id !== stamp.id);
      const old: Stamp[] = prev.seal
        ? [{ id: `s${Date.now().toString(36)}`, name: "예전 대표자 직인", image: prev.seal, ...SEAL_SLOT[prev.layout.design], size: Math.round(prev.sealSize * 1.6), kind: "image", design: prev.layout.design }]
        : [];
      return { ...prev, seal: stamp.image, sealAt: null, sealSize: readSealSize(Math.round(stamp.size / 1.6)), stamps: [...rest, ...old] };
    });
    setStampNote(`'${stamp.name || "이미지"}'를 대표자 직인(${inlineLabel})으로 바꿨습니다.`);
  }

  const setStamp = (id: string, patch: Partial<Stamp>) =>
    setDraft((prev) => ({ ...prev, stamps: prev.stamps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  async function addStamp(file: File | undefined, kind: Stamp["kind"] = "stamp") {
    if (!file) return;
    if (!/\.(png|jpe?g)$/i.test(file.name) && !/^image\/(png|jpeg)$/.test(file.type)) {
      onMessage("PNG나 JPG 이미지 파일을 골라 주세요.");
      setStampNote("PNG나 JPG 이미지 파일을 골라 주세요.");
      return;
    }
    try {
      setStampNote("이미지를 다듬는 중…");
      // 대표자 직인이 아직 없으면 처음 넣는 것을 대표자 직인(이름 옆)으로 둔다
      if (!draft.seal) {
        const seal = await shrinkImage(file);
        setDraft((prev) => ({ ...prev, seal, sealAt: null }));
        const done = `대표자 직인으로 넣었습니다(${file.name}). 다른 자리에 찍으려면 [자리]를 '원하는 곳'으로 바꾸세요.`;
        onMessage(done);
        setStampNote(done);
        return;
      }
      const image = await shrinkImage(file, kind === "stamp");
      const id = `s${Date.now().toString(36)}`;
      // 처음 자리: 직인은 '위와 같이 발주함' 서명 칸 근처, 이미지는 고른 디자인의 상호 · 로고 자리. 미리보기에서 끌어 옮긴다.
      const at = kind === "image" ? IMAGE_SLOT[draft.layout.design] : { x: 72, y: 62 };
      setDraft((prev) => {
        const count = stampsOfDesign(prev).filter((st) => st.kind === kind).length;
        const name = kind === "image" ? `이미지 ${count + 1}` : count === 0 ? "거래처 직인" : `직인 ${count + 1}`;
        const size = kind === "image" ? IMAGE_SIZE.initial : STAMP_SIZE.initial;
        // 지금 디자인에만 찍는다. 개수 제한도 디자인마다
        if (stampsOfDesign(prev).length >= MAX_STAMPS) return prev;
        return { ...prev, stamps: [...prev.stamps, { id, name, image, ...at, size, kind, design: prev.layout.design }] };
      });
      onActiveStamp?.(id);
      const done = `${kind === "image" ? "이미지" : "직인"}를 넣었습니다(${file.name}). 오른쪽 미리보기에서 끌어 원하는 자리로 옮기고, 크기 막대로 크기를 맞추세요(방향키로 세밀하게).`;
      onMessage(done);
      setStampNote(done);
    } catch {
      onMessage("이미지를 읽지 못했습니다. PNG나 JPG 파일을 골라 주세요.");
      setStampNote("이미지를 읽지 못했습니다. PNG나 JPG 파일을 골라 주세요.");
    }
  }

  if (tab === "layout") {
    return (
      <div className="grid gap-5">
        <section className="grid gap-3">
          <h3 className="text-[14px] font-extrabold text-brand-navy">디자인</h3>
          {select("견적서 디자인", layout.design, Object.entries(ESTIMATE_DESIGNS), (v) => setLayout({ design: v as DesignKey }))}
          {layout.design === "c1" && check("아래 칸을 나눠 비고는 오른쪽 칸에", layout.remarksRight, (v) => setLayout({ remarksRight: v }))}
          {layout.design !== "standard" && (
            <p className="-mt-1 rounded-md bg-[#fff7e0] px-3 py-2 text-[12px] leading-[1.6] text-[#7a5200]">
              공급자 값(회사명 · 주소 · 등록번호 · 전화 · 팩스)은 &lsquo;기본값&rsquo; 탭 값이 나옵니다. 자유 견적서의 로고 자리는 비어 있으니 &lsquo;기본값&rsquo; 탭의 <b>+ 직인 · 이미지 추가</b>로 이미지를 넣고, 오른쪽 미리보기에서 끌어 위치를, 크기 막대로 크기를 맞추세요.
              다른 회사의 상호 · 로고 · 직인은 넣지 마세요.
            </p>
          )}
        </section>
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
        {/* 직인 · 이미지 한 칸(2026-12-08 담당자 요청: 대표자 직인 칸과 원하는 위치 칸을 합쳐 자리를 줄임).
            줄마다 [그림 | 이름 | 크기 막대 | 버튼] 한 줄. 첫 줄은 대표자 직인(대표자 이름 옆 고정), 아래는 미리보기에서 끌어 옮기는 직인 · 이미지.
            추가 버튼은 하나: 가로세로 비율을 그대로 두고 다듬는다(직인 · 상호 · 로고 모두). 칸에 파일을 끌어다 놓아도 된다. */}
        <div
          className={`mt-3 rounded-lg border px-3 py-2.5 ${dropping ? "border-brand-sky bg-brand-sky-pale" : "border-line-soft bg-[#fafbfd]"}`}
          onDragOver={(e) => {
            if (shownStamps.length >= MAX_STAMPS || !e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setDropping(true);
          }}
          onDragLeave={() => setDropping(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDropping(false);
            if (shownStamps.length < MAX_STAMPS) void addStamp(e.dataTransfer.files?.[0], "image");
          }}
        >
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[13px] font-bold text-ink">직인 · 이미지</span>
          </p>
          <ul className="mt-2 grid gap-1.5">
            {/* 직인 · 이미지를 한 목록으로(2026-12-08 담당자 요청: 대표자 직인과 추가가 겹쳐 하나로 통일).
                줄마다 [자리]: 대표자 이름 옆(비교견적 1 은 회사명 옆, 한 개만) 또는 원하는 위치(미리보기에서 끌어 옮김) */}
            {draft.seal && (
              <li
                className={`${ROW} ${activeStamp === SEAL_STAMP_ID ? "border-brand-sky" : "border-line-soft"}`}
                onPointerDown={() => draft.sealAt && onActiveStamp?.(SEAL_STAMP_ID)}
              >
                <Thumb src={draft.seal} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink">대표자 직인</span>
                <SizeRange label="대표자 직인 크기" min={SEAL_SIZE.min} max={SEAL_SIZE.max} step={SEAL_SIZE.step} value={draft.sealSize} onChange={setSealSize} />
                <PlaceSelect value={draft.sealAt ? "free" : "inline"} inlineLabel={inlineLabel} onChange={(v) => (v === "free" ? sealToFree() : setDraft((prev) => ({ ...prev, sealAt: null })))} />
                <RemoveButton label="대표자 직인" onClick={() => setDraft((prev) => ({ ...prev, seal: "", sealAt: null }))} />
              </li>
            )}
            {shownStamps.map((stamp) => {
              const range = stamp.kind === "image" ? IMAGE_SIZE : STAMP_SIZE;
              return (
                <li
                  key={stamp.id}
                  className={`${ROW} ${stamp.id === activeStamp ? "border-brand-sky" : "border-line-soft"}`}
                  onFocusCapture={() => onActiveStamp?.(stamp.id)}
                  onPointerDown={() => onActiveStamp?.(stamp.id)}
                >
                  <Thumb src={stamp.image} />
                  <input
                    aria-label="이름"
                    className="h-7 min-w-[60px] flex-1 rounded-md border border-line px-2 text-[12.5px] text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
                    value={stamp.name}
                    maxLength={30}
                    placeholder="이름"
                    onChange={(e) => setStamp(stamp.id, { name: e.target.value })}
                  />
                  <SizeRange label={`${stamp.name || "이미지"} 크기`} min={range.min} max={range.max} step={range.step} value={stamp.size} onChange={(size) => setStamp(stamp.id, { size })} />
                  <PlaceSelect value="free" inlineLabel={inlineLabel} onChange={(v) => v === "inline" && stampToSeal(stamp)} />
                  <RemoveButton label={stamp.name || "이미지"} onClick={() => setDraft((prev) => ({ ...prev, stamps: prev.stamps.filter((s) => s.id !== stamp.id) }))} />
                </li>
              );
            })}
            {!draft.seal && shownStamps.length === 0 && <li className="px-1 text-[12px] text-faint">아직 없습니다. 처음 넣는 것은 대표자 직인(대표자 이름 옆)이 됩니다.</li>}
          </ul>
          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            {shownStamps.length < MAX_STAMPS ? (
              <>
                <button type="button" className={smallButtonClass} onClick={() => imageInput.current?.click()}>
                  + 직인 · 이미지 추가
                </button>
              </>
            ) : (
              <span className="text-[11.5px] text-faint">{MAX_STAMPS}개를 다 넣었습니다. 더 넣으려면 하나를 지우세요.</span>
            )}
            <input
              ref={imageInput}
              type="file"
              accept=".png,.jpg,.jpeg"
              hidden
              onChange={(e) => {
                void addStamp(e.target.files?.[0], "image");
                e.target.value = "";
              }}
            />
          </span>
          <p className="mt-1.5 text-center text-[11.5px] text-[#7a5200]">서울케미칼의 상호 · 로고 · 직인만 넣으세요. 다른 회사 것은 넣으면 안 됩니다.</p>
        </div>
      </section>
      <section>
        <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">입금계좌·유효기간</h3>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
          {text("은행", draft.bank.name, (v) => setBank("name", v), "예: ○○은행")}
          {text("예금주", draft.bank.holder, (v) => setBank("holder", v))}
          {text("계좌번호", draft.bank.account, (v) => setBank("account", v))}
          {text("견적 유효기간", draft.validity, (v) => setDraft((prev) => ({ ...prev, validity: v })), "예: 견적일로부터 5일까지")}
        </div>
      </section>
      <section className="grid gap-3">
        <h3 className="text-[14px] font-extrabold text-brand-navy">고정문구</h3>
        {area("발주 회신 안내", draft.orderNotice, (v) => setDraft((prev) => ({ ...prev, orderNotice: v })), "발주 진행 시 ...")}
        {area("견적조건 아래 문구", draft.conditionNotes, (v) => setDraft((prev) => ({ ...prev, conditionNotes: v })), "예: ※ 지게차 지원 불가")}
        {area("비고 아래 문구", draft.remarkNotes, (v) => setDraft((prev) => ({ ...prev, remarkNotes: v })), "예: 지하 진입 시 독차 비용 추가 발생")}
      </section>
    </div>
  );
}
