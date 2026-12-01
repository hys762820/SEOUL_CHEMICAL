"use client";

// 견적서 기본값(공급자, 대표자 직인, 입금계좌, 늘 붙이는 문구). 이 컴퓨터의 브라우저에만 저장한다.
// 직인 이미지가 저장소나 공용 DB에 올라가지 않게 서버로 보내지 않는다. 다른 컴퓨터로 옮길 때는 파일로 내보내고 불러온다.

import { useEffect, useRef, useState } from "react";
import { DEFAULT_TEMPLATE, SUPPLIER_LABEL, readTemplate, type EstimateTemplate, type Supplier } from "../_lib/estimate";
import { readStored, useStored, writeStored } from "../_lib/use-stored";
import { buttonClass, primaryButtonClass, secondaryButtonClass } from "./fields";

const TEMPLATE_KEY = "seoul-chemical:quote-template";
/** 예전 화면에서 공급자만 따로 저장하던 곳. 기본값이 없으면 여기서 공급자를 가져온다. */
const OLD_SUPPLIER_KEY = "seoul-chemical:quote-supplier";

export function useTemplate(): EstimateTemplate {
  const stored = useStored(TEMPLATE_KEY);
  const old = useStored(OLD_SUPPLIER_KEY);
  if (stored) return readTemplate(stored);
  if (old) return readTemplate(`{"supplier":${old}}`);
  return DEFAULT_TEMPLATE;
}

/** 저장 공간이 모자라면(직인 이미지가 너무 큰 경우 등) false */
function saveTemplate(template: EstimateTemplate): boolean {
  return writeStored(TEMPLATE_KEY, JSON.stringify(template));
}

/** 직인 사진을 가로세로 240px 안으로 줄여 PNG 로 바꾼다. 흰 바탕은 그대로 둔다. */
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

const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink focus-visible:border-brand-sky focus-visible:outline-2 focus-visible:outline-brand-sky";

export function TemplateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<EstimateTemplate>(DEFAULT_TEMPLATE);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // 창을 열 때마다 저장된 값으로 시작한다.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const stored = readStored(TEMPLATE_KEY);
      const old = readStored(OLD_SUPPLIER_KEY);
      setDraft(stored ? readTemplate(stored) : old ? readTemplate(`{"supplier":${old}}`) : DEFAULT_TEMPLATE);
      setMessage("");
    }
  }

  const text = (label: string, value: string, onChange: (value: string) => void, placeholder = "") => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <input className={inputClass} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
  const area = (label: string, value: string, onChange: (value: string) => void, placeholder: string) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <textarea
        className={`${inputClass} h-auto py-2`}
        rows={3}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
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
    link.download = "견적서_기본값.json";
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

  const setSupplier = (key: keyof Supplier, value: string) => setDraft((prev) => ({ ...prev, supplier: { ...prev.supplier, [key]: value } }));
  const setBank = (key: keyof EstimateTemplate["bank"], value: string) => setDraft((prev) => ({ ...prev, bank: { ...prev.bank, [key]: value } }));

  return (
    <dialog
      ref={dialog}
      aria-labelledby="quote-template-title"
      className="m-auto max-h-[calc(100vh-32px)] w-[min(760px,calc(100vw-32px))] overflow-y-auto rounded-xl border border-line bg-white p-5 text-ink backdrop:bg-black/30"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="quote-template-title" className="text-[18px] font-extrabold">
        견적서 기본값
      </h2>
      <p className="mt-1 text-[12.5px] text-muted">모든 견적서에 똑같이 들어가는 값입니다. 이 컴퓨터에만 저장되며, 바꾸면 다음 견적서부터 바로 쓰입니다.</p>

      <section className="mt-4">
        <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">공급자</h3>
        <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2">
          {(Object.keys(SUPPLIER_LABEL) as (keyof Supplier)[]).map((key) => (
            <div key={key}>{text(SUPPLIER_LABEL[key], draft.supplier[key], (v) => setSupplier(key, v), key === "owner" ? "대표자 이름" : "")}</div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-line-soft p-3">
          <span className="text-[12.5px] font-semibold text-muted">대표자 직인·날인</span>
          {draft.seal ? (
            // 사용자가 올린 data URL 이라 next/image 를 쓰지 않는다.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={draft.seal} alt="직인 미리보기" className="size-16 rounded border border-line-soft object-contain" />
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
          <span className="w-full text-[12px] text-faint">배경이 투명한 PNG가 가장 깔끔합니다. 견적서의 대표자 이름 옆에 찍힙니다.</span>
        </div>
      </section>

      <section className="mt-4">
        <h3 className="mb-2 text-[14px] font-extrabold text-brand-navy">입금계좌·담당</h3>
        <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-3">
          {text("은행", draft.bank.name, (v) => setBank("name", v), "예: ○○은행")}
          {text("예금주", draft.bank.holder, (v) => setBank("holder", v))}
          {text("계좌번호", draft.bank.account, (v) => setBank("account", v))}
          {text("견적 담당자", draft.manager, (v) => setDraft((prev) => ({ ...prev, manager: v })))}
          {text("견적 유효기간", draft.validity, (v) => setDraft((prev) => ({ ...prev, validity: v })), "예: 견적일로부터 5일까지")}
        </div>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-3">
        <h3 className="text-[14px] font-extrabold text-brand-navy">늘 붙이는 문구</h3>
        {area("발주 회신 안내", draft.orderNotice, (v) => setDraft((prev) => ({ ...prev, orderNotice: v })), "발주 진행 시 ...")}
        {area("견적조건 아래 문구 (한 줄에 하나)", draft.conditionNotes, (v) => setDraft((prev) => ({ ...prev, conditionNotes: v })), "예: ※ 지게차 지원 불가")}
        {area("비고 아래 문구 (한 줄에 하나)", draft.remarkNotes, (v) => setDraft((prev) => ({ ...prev, remarkNotes: v })), "예: 지하 진입 시 독차 비용 추가 발생")}
      </section>

      <p aria-live="polite" className="mt-3 min-h-5 text-[12.5px] font-semibold text-brand-navy">
        {message}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass} onClick={exportFile}>
          파일로 내보내기
        </button>
        <label className={buttonClass}>
          파일에서 불러오기
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => importFile(e.target.files?.[0])} />
        </label>
        <button type="button" className={`${buttonClass} ml-auto`} onClick={onClose}>
          취소
        </button>
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => {
            if (saveTemplate(draft)) onClose();
            else setMessage("저장하지 못했습니다. 직인 이미지를 더 작은 파일로 바꿔 보세요.");
          }}
        >
          저장
        </button>
      </div>
    </dialog>
  );
}
