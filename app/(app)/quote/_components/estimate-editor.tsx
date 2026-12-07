"use client";

// 견적서. 접수 내역으로 자동으로 채운다. 처음에는 원본만 보여 주고, 톱니바퀴(견적서 수정)를 누르면 문서 안의 칸을 고친다.
// 보이는 문서가 그대로 PDF·인쇄가 된다.
// 공급자·직인·계좌·고정 문구와 양식은 왼쪽 메뉴 '견적서'에서 고친다(이 컴퓨터에 저장).

import { useState, useTransition } from "react";
import type { Estimate, TemplateTarget } from "../_lib/estimate";
import { markQuotedAction } from "../_lib/history-actions";
import { AskSent, EstimateDocument, FaxButton, SaveMenu, usePdfEstimate, usePrintEstimate, type EstimateEdit } from "./estimate-output";
import { PresetPicker, usePresets, useTemplate } from "./estimate-template";
import { FitPage } from "./fit-page";
import { GearIcon } from "./modal";

type Unsent = { id: number; quoteNo: string }[];

/**
 * 값을 받아 그리는 견적서(도구 줄 + 문서). 고친 값은 edit 로 돌려준다.
 * unsent: 이 견적서에 담긴 접수 중 아직 '견적서 발송'이 아닌 것. 내보낸 뒤 발송 기록을 묻는다.
 */
export function EstimateWorkspace({
  target,
  estimate,
  edit,
  unsent,
  editNote = "고친 값은 이 견적서에만 쓰입니다.",
  askAfterExport = true,
  editing: controlled,
  hideSave = false,
  tools,
  fitHeight = "min-[900px]:h-[calc(100vh-150px)]",
  fitWidthOnly = false,
}: {
  estimate: Estimate;
  edit: EstimateEdit;
  unsent: Unsent;
  /** 수정 모드에서 보여 줄 안내(고친 값이 어디에 남는지) */
  editNote?: string;
  /** 어느 접수의 견적서인지. 그 접수에 적용된 양식·기본값을 쓴다. */
  target?: TemplateTarget;
  /** 내보낸 뒤 '견적서를 보냈나요?'를 물을지. 이력관리 상세는 진행 상태 체크가 바로 위에 있어 묻지 않는다. */
  askAfterExport?: boolean;
  /** 수정 모드를 바깥에서 정한다(접수 상세의 '수정' 버튼). 주면 톱니바퀴를 숨긴다. */
  editing?: boolean;
  /** 내려받기 버튼을 위쪽에 따로 두었으면 도구 줄에서 뺀다. */
  hideSave?: boolean;
  /** 도구 줄에 더 놓을 것 */
  tools?: React.ReactNode;
  /** 넓은 화면에서 견적서 한 장을 맞출 상자 높이(위에 다른 상자가 있으면 그만큼 줄인다) */
  fitHeight?: string;
  /** 높이에 맞추지 않고 너비에만 맞춰 읽을 수 있는 크기로 그린다(길면 화면을 내려 본다). */
  fitWidthOnly?: boolean;
}) {
  const template = useTemplate(target);
  /** 저장한 양식이 있으면 도구 줄에 '양식' 고르기를 둔다 */
  const presetCount = usePresets().length;
  const canPick = Boolean(target) && presetCount > 0;
  const printer = usePrintEstimate(estimate, template);
  const pdf = usePdfEstimate(estimate, template);
  /** 수정 모드. 기본은 원본 보기다. */
  const [ownEditing, setEditing] = useState(false);
  const editing = controlled ?? ownEditing;
  /** 내보낸 뒤 발송 기록을 물을지 */
  const [asking, setAsking] = useState(false);
  const [marking, startMarking] = useTransition();
  const [sentMessage, setSentMessage] = useState("");

  /** 내보내기 뒤에, 아직 발송으로 기록하지 않은 접수가 있으면 묻는다. */
  async function exported(run: () => unknown) {
    await run();
    setSentMessage("");
    setAsking(askAfterExport && unsent.length > 0);
  }

  function markSent() {
    startMarking(async () => {
      try {
        const result = await markQuotedAction(unsent.map((r) => r.id));
        setSentMessage(result.ok ? "'견적서 발송'으로 기록했습니다." : result.message);
      } catch {
        setSentMessage("저장 요청에 실패했습니다.");
      }
      setAsking(false);
    });
  }

  // 도구 줄에 놓을 것이 없으면(접수 상세에서 읽기만 할 때) 줄을 그리지 않는다.
  const hasTools = !hideSave || controlled === undefined || Boolean(tools) || canPick || editing || Boolean(sentMessage) || asking;

  return (
    <div className="rounded-xl border border-line bg-white">
      {/* 도구 줄. 문서 위에 붙어 있어 내리지 않고 저장할 수 있다. */}
      <div className={`${hasTools ? "" : "hidden"} sticky top-16 z-[5] flex flex-wrap items-center gap-2 rounded-t-xl border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur`}>
        {!hideSave && (
          <>
            {/* FAX 보내기(회사 복합기 PC-FAX). 보낸 뒤 '견적서 발송'으로 기록할지 묻는다 */}
            <FaxButton fax={estimate.recipient.fax} onPrint={() => void exported(printer.print)} />
            <SaveMenu
              secondary
              busy={pdf.busy}
              onPdf={() => exported(pdf.savePdf)}
              onPrint={() => exported(printer.print)}
            />
          </>
        )}
        {controlled === undefined && <GearButton editing={editing} onClick={() => setEditing(!editing)} />}
        {tools}
        {/* 이 견적서에 쓸 양식(2026-12-07 회사 피드백). 고른 양식은 이 접수에 기억된다 */}
        {target && <PresetPicker target={target} className={editing ? "" : "ml-auto"} />}
        {editing && <p className="ml-auto text-[12px] font-semibold text-brand-navy">회색 칸을 눌러 고칩니다. {editNote}</p>}
        {sentMessage && (
          <p aria-live="polite" className="w-full text-[12.5px] font-semibold text-brand-navy">
            {sentMessage}
          </p>
        )}
        {asking && unsent.length > 0 && (
          <div className="w-full">
            <AskSent
              detail={`보냈다면 견적번호 ${unsent.map((r) => r.quoteNo).join(", ")}의 진행 상태를 '견적서 발송'으로 기록합니다. (FAX 는 복합기로 보내므로 보냈는지 이 화면은 알 수 없습니다.)`}
              busy={marking}
              onYes={markSent}
              onNo={() => setAsking(false)}
            />
          </div>
        )}
      </div>
      {editing ? (
        // 고칠 때는 실제 크기로 그려 칸을 누르기 쉽게 한다.
        <div className="mx-auto max-w-[860px] p-6 max-[720px]:p-3">
          <EstimateDocument estimate={estimate} template={template} edit={edit} />
        </div>
      ) : (
        // 볼 때는 한 장을 화면 높이에 맞춰 줄여, 내리지 않고 한눈에 본다(넓은 화면).
        <FitPage widthOnly={fitWidthOnly} className={`${hasTools ? "rounded-b-xl" : "rounded-xl"} bg-white p-4 ${fitWidthOnly ? "" : `${fitHeight} min-[900px]:min-h-[420px]`}`}>
          <EstimateDocument estimate={estimate} template={template} />
        </FitPage>
      )}
      {printer.portal}
      {pdf.portal}
    </div>
  );
}

/** 값을 스스로 가지는 견적서. 여러 접수를 묶는 견적서 화면에서 쓴다. 고친 값은 접수에 저장하지 않는다. */
export function EstimateEditor({ initial, unsent, target }: { initial: Estimate; unsent: Unsent; target?: TemplateTarget }) {
  const [estimate, setEstimate] = useState(initial);
  const set: EstimateEdit["set"] = (key, value) => setEstimate((prev) => ({ ...prev, [key]: value }));
  return <EstimateWorkspace estimate={estimate} edit={{ set }} unsent={unsent} target={target} />;
}

/**
 * 톱니바퀴 버튼(기상알림 설정 버튼과 같은 모양). 마우스를 올리면 '견적서 수정'(수정 중이면 '수정 끝')이 흐릿하게 뜬다.
 * 수정 중에는 연한 바탕으로 켜져 있음을 보여 준다.
 */
function GearButton({ editing, onClick }: { editing: boolean; onClick: () => void }) {
  const name = editing ? "수정 끝" : "견적서 수정";
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-pressed={editing}
        aria-label={name}
        // 테두리 있는 네모 칸 안의 선 톱니바퀴. 마우스를 올리면 살짝 돈다. 수정 중에는 남색 테두리와 옅은 바탕.
        className={`grid size-[35px] flex-none cursor-pointer place-items-center rounded-[9px] border transition-[color,background-color,border-color,rotate] duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
          editing
            ? "border-brand-navy bg-brand-sky-pale text-brand-navy"
            : "border-line bg-white text-muted hover:rotate-[30deg] hover:bg-[#eef1f5] hover:text-ink"
        }`}
        onClick={onClick}
      >
        <GearIcon />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full left-1/2 z-10 mt-1 -translate-x-1/2 rounded-md bg-white px-2 py-1 text-[12px] font-semibold whitespace-nowrap text-muted opacity-0 shadow-[0_2px_8px_rgba(20,40,80,0.12)] transition-opacity group-focus-within:opacity-70 group-hover:opacity-70"
      >
        {name}
      </span>
    </span>
  );
}
