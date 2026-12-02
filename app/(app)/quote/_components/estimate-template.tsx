"use client";

// 견적서 양식과 기본값(공급자, 대표자 직인, 입금계좌, 늘 붙이는 문구). 이 컴퓨터의 브라우저에만 저장한다.
// 직인 이미지가 저장소나 공용 DB에 올라가지 않게 서버로 보내지 않는다. 다른 컴퓨터로 옮길 때는 파일로 내보내고 불러온다.
//
// 저장할 때마다 '적용 시작 시각'과 함께 새 판으로 쌓는다(TemplateVersion). 견적서는 그 접수가 만들어진 시각의 판으로 그리므로,
// 양식이나 기본값을 고쳐도 이미 접수된 견적서는 바뀌지 않는다. 새로 받는 접수부터 새 판을 쓴다.

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_TEMPLATE,
  FONT_LABEL,
  INFO_ROWS,
  OPTIONAL_COLUMNS,
  SUPPLIER_LABEL,
  pickTemplate,
  readTemplate,
  type Estimate,
  type EstimateLayout,
  type EstimateTemplate,
  type ExtraCell,
  type FontKey,
  type Supplier,
  type TemplateVersion,
} from "../_lib/estimate";
import { readStored, useStored, writeStored } from "../_lib/use-stored";
import { EstimateDocument } from "./estimate-output";
import { buttonClass, primaryButtonClass, secondaryButtonClass } from "./fields";

const VERSIONS_KEY = "seoul-chemical:quote-template-versions";
/** 판을 쌓기 전에 한 벌만 저장하던 곳. 판이 없으면 이것을 가장 오래된 판으로 본다. */
const LEGACY_KEY = "seoul-chemical:quote-template";
/** 그보다 전에 공급자만 저장하던 곳 */
const OLD_SUPPLIER_KEY = "seoul-chemical:quote-supplier";
/** 가장 오래된 판의 시작 시각. 판을 쌓기 전에 접수된 견적서는 모두 이 판을 쓴다. */
const BEGINNING = "1970-01-01T00:00:00.000Z";
/** 쌓아 두는 판 수. 넘치면 가장 오래된 판은 남기고 그다음 판부터 지운다. */
const MAX_VERSIONS = 20;

function versionsOf(stored: string, legacy: string, old: string): TemplateVersion[] {
  try {
    const list = JSON.parse(stored || "[]") as { since?: unknown; template?: unknown }[];
    if (Array.isArray(list) && list.length > 0) {
      return list
        .filter((v) => typeof v.since === "string" && !Number.isNaN(Date.parse(v.since)))
        .map((v) => ({ since: v.since as string, template: readTemplate(JSON.stringify(v.template ?? {})) }));
    }
  } catch {
    // 아래에서 예전 저장값을 쓴다.
  }
  if (legacy) return [{ since: BEGINNING, template: readTemplate(legacy) }];
  if (old) return [{ since: BEGINNING, template: readTemplate(`{"supplier":${old}}`) }];
  return [];
}

function readVersions(): TemplateVersion[] {
  return versionsOf(readStored(VERSIONS_KEY), readStored(LEGACY_KEY), readStored(OLD_SUPPLIER_KEY));
}

/**
 * at(접수가 만들어진 시각)에 쓰던 양식·기본값. at 이 없으면(새 접수) 가장 최근 판.
 * 판이 하나도 없으면 회사 정보가 빈 기본값이다.
 */
export function useTemplate(at?: string | null): EstimateTemplate {
  const stored = useStored(VERSIONS_KEY);
  const legacy = useStored(LEGACY_KEY);
  const old = useStored(OLD_SUPPLIER_KEY);
  return pickTemplate(versionsOf(stored, legacy, old), at);
}

/** 새 판으로 저장한다. 저장 공간이 모자라면(직인 이미지가 너무 큰 경우 등) false */
function saveVersion(template: EstimateTemplate): boolean {
  const list = readVersions();
  if (list.length === 0) list.push({ since: BEGINNING, template: DEFAULT_TEMPLATE });
  list.push({ since: new Date().toISOString(), template });
  while (list.length > MAX_VERSIONS) list.splice(1, 1);
  return writeStored(VERSIONS_KEY, JSON.stringify(list));
}

/** 직인 사진을 가로세로 240px 안으로 줄여 PNG 로 바꾼다. */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 240 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("이미지를 읽지 못했습니다."));
    };
    image.src = url;
  });
}

/** 창 오른쪽 미리보기에 쓰는 가짜 견적서 */
const SAMPLE: Estimate = {
  number: "000000-1",
  date: "2026-12-01",
  title: "염화칼슘77 FLAKE 견적의 건",
  recipient: { name: "샘플 A-1 아파트", contact: "담당자 가", phone: "000-1111-0001", fax: "000-3333-0001" },
  lines: [{ product: "염화칼슘77 FLAKE", spec: "20kg", qty: 50, unitPrice: 7500, isTemp: false }],
  deliveryFee: 30000,
  truckFee: 0,
  vatMode: "excluded",
  conditions: "1) 샘플도 가나시 도착도가\n2) 하차지 : 지상 1곳\n3) 작업방법 : 수작업\n4) 결제일 : 10일, 25일\n5) 납품일은 협의 가능",
  remarks: "",
};

const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky";

type Tab = "layout" | "values";

export function TemplateDialog({ open, onClose, initialTab = "values" }: { open: boolean; onClose: () => void; initialTab?: Tab }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<EstimateTemplate>(DEFAULT_TEMPLATE);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // 창을 열 때마다 가장 최근 판으로 시작한다.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(pickTemplate(readVersions()));
      setTab(initialTab);
      setMessage("");
    }
  }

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

  async function pickSeal(file: File | undefined) {
    if (!file) return;
    try {
      const seal = await shrinkImage(file);
      setDraft((prev) => ({ ...prev, seal }));
    } catch {
      setMessage("이미지를 읽지 못했습니다. PNG나 JPG 파일을 골라 주세요.");
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "견적서_양식.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("파일로 내보냈습니다. 직인이 들어 있으니 다른 사람이 볼 수 있는 곳에 두지 마세요.");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      setDraft(readTemplate(await file.text()));
      setMessage("파일을 불러왔습니다. 확인한 뒤 '저장'을 누르세요.");
    } catch {
      setMessage("파일을 읽지 못했습니다.");
    }
  }

  const tabButton = (key: Tab, name: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === key}
      className={`h-10 flex-1 cursor-pointer rounded-lg text-[13.5px] font-bold ${tab === key ? "bg-white text-brand-navy shadow-sm" : "text-muted"}`}
      onClick={() => setTab(key)}
    >
      {name}
    </button>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="quote-template-title"
      className="m-auto h-[min(860px,calc(100vh-32px))] w-[min(1180px,calc(100vw-32px))] overflow-hidden rounded-xl border border-line bg-white p-0 text-ink backdrop:bg-black/30"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="grid h-full grid-cols-1 min-[900px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        {/* 왼쪽: 고치는 칸 */}
        <div className="flex min-h-0 flex-col border-r border-line">
          <div className="px-5 pt-5">
            <h2 id="quote-template-title" className="text-[18px] font-extrabold">
              견적서 양식
            </h2>
            <p className="mt-1 text-[12.5px] text-muted">저장하면 지금부터 접수하는 견적서에 적용됩니다. 이미 접수된 견적서는 그대로입니다. 이 컴퓨터에만 저장됩니다.</p>
            <div role="tablist" className="mt-3 flex gap-1 rounded-xl bg-[#f1f3f7] p-1">
              {tabButton("layout", "양식")}
              {tabButton("values", "기본값")}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {tab === "layout" ? (
              <div className="grid gap-5">
                <section className="grid gap-3">
                  <h3 className="text-[14px] font-extrabold text-brand-navy">글자</h3>
                  <div className="grid grid-cols-3 gap-2">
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
                  <div className="grid grid-cols-3 gap-2">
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
                  <div className="grid grid-cols-3 gap-2">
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
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(INFO_ROWS) as (keyof typeof INFO_ROWS)[]).map((key) =>
                      check(INFO_ROWS[key], !layout.hiddenInfo.includes(key), (v) =>
                        setLayout({ hiddenInfo: v ? layout.hiddenInfo.filter((k) => k !== key) : [...layout.hiddenInfo, key] }),
                      ),
                    )}
                  </div>
                  {extras(layout.extraInfo, (cells) => setLayout({ extraInfo: cells }))}
                </section>
              </div>
            ) : (
              <div className="grid gap-5">
                <section>
                  <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">공급자</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => (
                      <div key={key}>{text(SUPPLIER_LABEL[key], draft.supplier[key], (v) => setSupplier(key, v), key === "owner" ? "대표자 이름" : "")}</div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-line-soft p-3">
                    <span className="text-[12.5px] font-semibold text-muted">대표자 직인·날인</span>
                    {draft.seal ? (
                      // 사용자가 올린 data URL 이라 next/image 를 쓰지 않는다.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={draft.seal} alt="직인 미리보기" className="size-14 rounded border border-line-soft object-contain" />
                    ) : (
                      <span className="text-[12.5px] text-faint">없음</span>
                    )}
                    <label className={secondaryButtonClass}>
                      이미지 고르기
                      <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => pickSeal(e.target.files?.[0])} />
                    </label>
                    {draft.seal && (
                      <button type="button" className={buttonClass} onClick={() => setDraft((prev) => ({ ...prev, seal: "" }))}>
                        지우기
                      </button>
                    )}
                  </div>
                </section>
                <section>
                  <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">입금계좌·담당</h3>
                  <div className="grid grid-cols-2 gap-3">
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
            )}
          </div>

          <div className="border-t border-line px-5 py-3">
            {message && (
              <p aria-live="polite" className="mb-2 text-[12.5px] font-semibold text-brand-navy">
                {message}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={buttonClass} onClick={exportFile}>
                내보내기
              </button>
              <label className={buttonClass}>
                불러오기
                <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => importFile(e.target.files?.[0])} />
              </label>
              <button type="button" className={`${buttonClass} ml-auto`} onClick={onClose}>
                취소
              </button>
              <button
                type="button"
                className={primaryButtonClass}
                onClick={() => {
                  if (saveVersion(draft)) onClose();
                  else setMessage("저장하지 못했습니다. 직인 이미지를 더 작은 파일로 바꿔 보세요.");
                }}
              >
                저장
              </button>
            </div>
          </div>
        </div>

        {/* 오른쪽: 고친 양식을 바로 보여 주는 미리보기(가짜 견적서) */}
        <div className="hidden min-h-0 overflow-y-auto bg-[#f6f8fb] p-5 min-[900px]:block">
          <p className="mb-2 text-[12px] font-semibold text-muted">미리보기 (샘플 견적서)</p>
          <div className="rounded-lg border border-line bg-white p-5 [zoom:0.82]">
            <EstimateDocument estimate={SAMPLE} template={draft} />
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** 이력관리 위쪽의 '견적서 양식' 버튼 */
export function TemplateButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
        견적서 양식
      </button>
      <TemplateDialog open={open} initialTab="layout" onClose={() => setOpen(false)} />
    </>
  );
}
