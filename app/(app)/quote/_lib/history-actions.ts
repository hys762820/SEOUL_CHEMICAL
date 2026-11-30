"use server";

// 접수 이력 수정과 파일 이관의 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.

import { redirect } from "next/navigation";
import { requireAllowedUser } from "@/lib/auth/session";
import { importReceipts, updateReceipt, type ImportCounts } from "./history-db";
import { decodeCsv, parseReceiptCsv, type ParsedFile } from "./import-file";

export async function updateReceiptAction(formData: FormData) {
  await requireAllowedUser();

  const id = Number(formData.get("id"));
  const text = (name: string) => String(formData.get(name) ?? "").trim().slice(0, 2000) || null;
  // 돌아갈 주소의 검색 조건만 받는다.
  const back = new URLSearchParams(String(formData.get("back") ?? ""));

  let result = "failed";
  if (Number.isSafeInteger(id) && id > 0) {
    try {
      const updated = await updateReceipt({
        id,
        is_quoted: formData.get("is_quoted") === "on",
        is_ordered: formData.get("is_ordered") === "on",
        payment_terms: text("payment_terms"),
        special_note: text("special_note"),
        memo: text("memo"),
      });
      if (updated) result = "saved";
    } catch {
      // 아래에서 실패를 알린다.
    }
  }
  back.set("id", String(id));
  back.set("result", result);
  redirect(`/quote/history?${back}`);
}

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "preview" | "done";
      total: number;
      skipped: ParsedFile["skipped"];
      incompleteRows: number[];
      duplicateRows: number[];
      counts: ImportCounts;
    };

/** 같은 파일로 '미리보기'(아무것도 바꾸지 않음)와 '가져오기'를 한다. 화면에는 건수와 줄 번호만 돌려준다. */
export async function importAction(_previous: ImportState, formData: FormData): Promise<ImportState> {
  await requireAllowedUser();

  const run = formData.get("mode") === "run";
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "CSV 파일을 고르세요." };
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return { status: "error", message: "CSV 파일만 받습니다. 엑셀에서 '다른 이름으로 저장 > CSV'로 저장해 주세요." };
  }
  if (file.size > 900_000) return { status: "error", message: "파일이 너무 큽니다(900KB까지)." };
  if (run && formData.get("confirmed") !== "on") {
    return { status: "error", message: "실제 거래처 정보를 저장해도 되는지 확인란에 표시하세요." };
  }

  let parsed: ParsedFile;
  try {
    const text = decodeCsv(new Uint8Array(await file.arrayBuffer()));
    parsed = parseReceiptCsv(text, formData.get("price_is_temp") === "on");
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "파일을 읽지 못했습니다." };
  }
  if (parsed.rows.length === 0) return { status: "error", message: "가져올 접수가 없습니다." };

  try {
    const counts = await importReceipts(parsed.rows, !run);
    return {
      status: run ? "done" : "preview",
      total: parsed.rows.length + parsed.skipped.length,
      skipped: parsed.skipped,
      incompleteRows: parsed.incompleteRows,
      duplicateRows: parsed.duplicateRows,
      counts,
    };
  } catch {
    return { status: "error", message: "DB 처리에 실패해 아무것도 바꾸지 않았습니다. quote_ 표 파일이 반영됐는지 확인하세요." };
  }
}
