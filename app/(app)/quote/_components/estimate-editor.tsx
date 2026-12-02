"use client";

// 견적서. 접수 내역으로 자동으로 채운다. 처음에는 원본만 보여 주고, ⚙ '견적서 수정'을 누르면 문서 안의 칸을 고친다.
// 보이는 문서가 그대로 PDF·엑셀·인쇄가 된다.
// 공급자·직인·계좌·고정 문구는 '견적서 기본값'에서 고친다(이 컴퓨터에 저장).

import { useState, useTransition } from "react";
import type { Estimate } from "../_lib/estimate";
import { markQuotedAction } from "../_lib/history-actions";
import { AskSent, EstimateDocument, SaveMenu, downloadEstimate, usePdfEstimate, usePrintEstimate, type EstimateEdit } from "./estimate-output";
import { TemplateDialog, useTemplate } from "./estimate-template";
import { buttonClass, secondaryButtonClass } from "./fields";

type Unsent = { id: number; quoteNo: string }[];

/**
 * 값을 받아 그리는 견적서(도구 줄 + 문서). 고친 값은 edit 로 돌려준다.
 * unsent: 이 견적서에 담긴 접수 중 아직 '견적서 발송'이 아닌 것. 내보낸 뒤 발송 기록을 묻는다.
 */
export function EstimateWorkspace({
  templateAt,
  estimate,
  edit,
  unsent,
  editNote = "고친 값은 이 견적서에만 쓰입니다.",
}: {
  estimate: Estimate;
  edit: EstimateEdit;
  unsent: Unsent;
  /** 수정 모드에서 보여 줄 안내(고친 값이 어디에 남는지) */
  editNote?: string;
  /** 접수를 만든 시각. 이 시각의 양식·기본값을 쓴다(나중에 고친 양식은 적용하지 않는다). */
  templateAt?: string | null;
}) {
  const template = useTemplate(templateAt);
  const printer = usePrintEstimate(estimate, template);
  const pdf = usePdfEstimate(estimate, template);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** 수정 모드. 기본은 원본 보기다. */
  const [editing, setEditing] = useState(false);
  /** 내보낸 뒤 발송 기록을 물을지 */
  const [asking, setAsking] = useState(false);
  const [marking, startMarking] = useTransition();
  const [sentMessage, setSentMessage] = useState("");

  /** 내보내기 뒤에, 아직 발송으로 기록하지 않은 접수가 있으면 묻는다. */
  async function exported(run: () => unknown) {
    await run();
    setSentMessage("");
    setAsking(unsent.length > 0);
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

  return (
    <div className="rounded-xl border border-line bg-white">
      {/* 도구 줄. 문서 위에 붙어 있어 내리지 않고 저장할 수 있다. */}
      <div className="sticky top-16 z-[5] flex flex-wrap items-center gap-2 rounded-t-xl border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur">
        <SaveMenu
          busy={pdf.busy}
          onPdf={() => exported(pdf.savePdf)}
          onExcel={() => exported(() => downloadEstimate(estimate, template))}
          onPrint={() => exported(printer.print)}
        />
        <button
          type="button"
          aria-pressed={editing}
          className={editing ? secondaryButtonClass : buttonClass}
          title="견적서의 칸을 직접 고칩니다"
          onClick={() => setEditing(!editing)}
        >
          <span aria-hidden>{editing ? "✓" : "⚙"}</span> {editing ? "수정 끝" : "견적서 수정"}
        </button>
        <button type="button" className={buttonClass} onClick={() => setSettingsOpen(true)} title="공급자, 대표자 직인, 입금계좌, 늘 붙이는 문구">
          견적서 기본값
        </button>
        {editing && <p className="ml-auto text-[12px] font-semibold text-brand-navy">회색 칸을 눌러 고칩니다. {editNote}</p>}
        {sentMessage && (
          <p aria-live="polite" className="w-full text-[12.5px] font-semibold text-brand-navy">
            {sentMessage}
          </p>
        )}
        {asking && unsent.length > 0 && (
          <div className="w-full">
            <AskSent
              detail={`보냈다면 견적번호 ${unsent.map((r) => r.quoteNo).join(", ")}의 진행 상태를 '견적서 발송'으로 기록합니다. 팩스·이메일은 이 화면에서 보내지 않습니다.`}
              busy={marking}
              onYes={markSent}
              onNo={() => setAsking(false)}
            />
          </div>
        )}
      </div>
      <div className="mx-auto max-w-[860px] p-6 max-[720px]:p-3">
        <EstimateDocument estimate={estimate} template={template} edit={editing ? edit : undefined} />
      </div>
      {printer.portal}
      {pdf.portal}
      <TemplateDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

/** 값을 스스로 가지는 견적서. 여러 접수를 묶는 견적서 화면에서 쓴다. 고친 값은 접수에 저장하지 않는다. */
export function EstimateEditor({ initial, unsent, templateAt }: { initial: Estimate; unsent: Unsent; templateAt?: string | null }) {
  const [estimate, setEstimate] = useState(initial);
  const set: EstimateEdit["set"] = (key, value) => setEstimate((prev) => ({ ...prev, [key]: value }));
  return <EstimateWorkspace estimate={estimate} edit={{ set }} unsent={unsent} templateAt={templateAt} />;
}
