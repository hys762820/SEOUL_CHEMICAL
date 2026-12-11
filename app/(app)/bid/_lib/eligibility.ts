import { extractText, getDocumentProxy } from "unpdf";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { downloadAttachment } from "./attachment";
import type { NoticeRow } from "./queries";
import { findEligibilitySection } from "./eligibility-section";
import { looksLikeNoticeDocument } from "./summary";

/**
 * 공고서의 '입찰참가자격' 원문. AI를 쓰지 않고 PDF에서 그 항목만 글자 그대로 잘라 보여 준다.
 * - 항목을 자르는 규칙은 eligibility-section.ts 에 있다.
 * - 공고를 처음 열 때 만들어 bid_notice_eligibility 에 둔다. 받기에 실패하면 저장하지 않고 다음에 다시 받는다.
 */

/** 한 번에 읽는 PDF 수 */
const MAX_FILES = 4;
/** 글자가 이보다 적게 뽑히면 스캔본으로 본다 */
const MIN_HANGUL = 200;

export type Eligibility =
  | { status: "found"; fileIndex: number; fileName: string; page: number; endPage: number; text: string }
  | { status: "not_found"; fileIndex: number; fileName: string }
  | { status: "no_notice" }
  | { status: "scanned" }
  | { status: "error"; message: string };

type Row = { status: string; file_index: number | null; file_name: string | null; page: number | null; end_page: number | null; text: string | null };

function fromRow(row: Row): Eligibility {
  if (row.status === "found" && row.file_index !== null && row.page !== null && row.text)
    return { status: "found", fileIndex: row.file_index, fileName: row.file_name ?? "", page: row.page, endPage: row.end_page ?? row.page, text: row.text };
  if (row.status === "not_found" && row.file_index !== null) return { status: "not_found", fileIndex: row.file_index, fileName: row.file_name ?? "" };
  return { status: row.status === "scanned" ? "scanned" : "no_notice" };
}

const hangul = (text: string) => (text.match(/[가-힣]/g) ?? []).length;

/** 공고 PDF에서 항목을 찾는다. 받기에 실패한 파일이 있고 아무것도 못 찾았으면 오류로 낸다. */
async function extract(notice: Pick<NoticeRow, "files">): Promise<Eligibility> {
  const files = notice.files
    .map((file, index) => ({ ...file, index }))
    .filter((file): file is { name: string; url: string; index: number } => !!file.url && /\.pdf$/i.test(file.name))
    .sort((a, b) => Number(/공고/.test(b.name)) - Number(/공고/.test(a.name)))
    .slice(0, MAX_FILES);

  let noticeFile: { index: number; name: string } | null = null;
  let scanned = false;
  let failed: string | null = null;
  for (const file of files) {
    try {
      const buffer = await downloadAttachment(file.url);
      // unpdf 가 넘겨받은 버퍼를 비우는 경우가 있어 복사본을 준다.
      const pdf = await getDocumentProxy(buffer.slice());
      const pages = (await extractText(pdf, { mergePages: false })).text;
      const all = pages.join("\n");
      if (hangul(all) < MIN_HANGUL) {
        scanned = true;
        continue;
      }
      if (!looksLikeNoticeDocument(all)) continue;
      const section = findEligibilitySection(pages);
      if (section) return { status: "found", fileIndex: file.index, fileName: file.name, ...section };
      noticeFile ??= { index: file.index, name: file.name };
    } catch (error) {
      failed = error instanceof Error ? error.message : "첨부파일을 받지 못했습니다.";
    }
  }
  if (noticeFile) return { status: "not_found", fileIndex: noticeFile.index, fileName: noticeFile.name };
  if (failed) return { status: "error", message: failed };
  return { status: scanned ? "scanned" : "no_notice" };
}

export async function getEligibility(notice: Pick<NoticeRow, "id" | "files" | "source">): Promise<Eligibility> {
  if (notice.source === "sample") return { status: "error", message: "샘플 공고라 공고서가 없습니다." };
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_notice_eligibility").select("status, file_index, file_name, page, end_page, text").eq("notice_id", notice.id).maybeSingle();
  if (error) return { status: "error", message: `원문 조회 실패: ${error.message}` };
  if (data) return fromRow(data as Row);

  const result = await extract(notice);
  if (result.status === "error") return result;
  const row = {
    notice_id: notice.id,
    status: result.status,
    file_index: "fileIndex" in result ? result.fileIndex : null,
    file_name: "fileName" in result ? result.fileName : null,
    page: result.status === "found" ? result.page : null,
    end_page: result.status === "found" ? result.endPage : null,
    text: result.status === "found" ? result.text : null,
  };
  // 저장에 실패해도 찾은 것은 보여 준다. 다음에 열 때 다시 받는다.
  await db.from("bid_notice_eligibility").upsert(row, { onConflict: "notice_id" });
  return result;
}
