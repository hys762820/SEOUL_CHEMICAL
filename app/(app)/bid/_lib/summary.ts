import { extractText, getDocumentProxy } from "unpdf";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSummarizer, type SummaryField } from "../_adapters/claude";
import type { NoticeRow } from "./queries";

/**
 * 참가자격 요약. 공고에 붙은 PDF에서 글자를 뽑아 AI에 보내고 결과를 저장한다.
 * - 글자는 무료 패키지(unpdf)로 뽑는다. 글자가 하나도 안 뽑히는 PDF(스캔본)만 파일째로 보낸다.
 * - hwp·hwpx·zip 은 읽지 않는다.
 */

/** 한 번에 읽는 PDF 수와 크기 */
const MAX_FILES = 4;
const MAX_BYTES = 15 * 1024 * 1024;
/** 파일째로 보내는 PDF(스캔본)의 합계. Claude API가 한 번에 받는 크기와 쪽수 안쪽으로 둔다. */
const MAX_SCANNED_BYTES = 20 * 1024 * 1024;
const MAX_SCANNED_PAGES = 100;
/** 첨부 주소가 다른 주소로 넘기는 것을 따라가는 횟수 */
const MAX_REDIRECTS = 3;
/** 이보다 긴 글은 보내지 않고 알린다(잘라서 보내면 조건이 빠질 수 있다). */
const MAX_CHARS = 200_000;
const MIN_HANGUL = 200;
/** 입찰 공고서에 나오는 낱말. 띄어쓰기를 지운 글에서 찾는다. */
const NOTICE_WORDS = ["입찰참가자격", "참가자격", "낙찰자", "입찰보증금", "개찰", "투찰", "입찰에부치는", "견적", "예정가격"];
const NOTICE_MIN_WORDS = 4;
const NOTICE_HEAD_CHARS = 400;

/** 첨부된 PDF에 입찰 공고서가 없다는 오류. AI를 부르지 않고 낸다. */
export class NoNoticeDocumentError extends Error {}

/**
 * 뽑은 글이 입찰 공고서인지. 시방서, 규격서, 계약 일반조건, 안내문을 공고서로 읽지 않으려고 본다.
 * 앞머리(띄어쓰기를 뺀 400자)에 '공고'가 있고, 공고서에 나오는 낱말이 4개 이상이어야 한다.
 * 낱말 수만 보면 '계약 일반조건'이나 '입찰 및 계약집행기준' 같은 예규가 걸리고, 파일 이름만 보면 공고명을 이름으로 쓴 공고서를 놓친다.
 */
export function looksLikeNoticeDocument(text: string): boolean {
  const flat = text.replace(/\s+/g, "");
  if (!flat.slice(0, NOTICE_HEAD_CHARS).includes("공고")) return false;
  return NOTICE_WORDS.filter((word) => flat.includes(word)).length >= NOTICE_MIN_WORDS;
}

export type SummaryRow = {
  notice_id: number;
  model: string;
  source_file: string | null;
  input_kind: "text" | "pdf" | "sample";
  /** 요약 표의 칸. 예전 형식(문장)으로 만든 요약은 null 이라 다시 만들어야 한다. */
  fields: SummaryField[] | null;
  notes: string[] | null;
  tons: number | null;
  tons_quote: string | null;
  tons_confirmed_at: string | null;
  tons_confirmed_by: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  created_by: string | null;
  created_at: string;
};

export async function getSummary(noticeId: number): Promise<SummaryRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_notice_summaries").select("*").eq("notice_id", noticeId).maybeSingle();
  if (error) throw new Error(`요약 조회 실패: ${error.message}`);
  return (data as SummaryRow | null) ?? null;
}

/** 공고에 요약할 수 있는 PDF가 있는지 */
export function pdfFilesOf(notice: Pick<NoticeRow, "files">): Array<{ name: string; url: string }> {
  return notice.files
    .filter((file): file is { name: string; url: string } => !!file.url && /\.pdf$/i.test(file.name))
    .sort((a, b) => Number(/공고/.test(b.name)) - Number(/공고/.test(a.name)));
}

/** 첨부 주소는 나라장터 것만 받는다. */
function isG2bUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && (url.hostname === "g2b.go.kr" || url.hostname.endsWith(".g2b.go.kr"));
  } catch {
    return false;
  }
}

async function download(url: string): Promise<Uint8Array> {
  // 다른 주소로 넘겨질 때마다 나라장터 주소인지 다시 확인한다.
  let current = url;
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isG2bUrl(current)) throw new Error("첨부 주소가 나라장터 주소가 아닙니다.");
    const next = await fetch(current, { signal: AbortSignal.timeout(30_000), cache: "no-store", redirect: "manual" });
    const location = next.status >= 300 && next.status < 400 ? next.headers.get("location") : null;
    if (!location) {
      res = next;
      break;
    }
    current = new URL(location, current).toString();
  }
  if (!res) throw new Error("첨부 주소가 여러 번 다른 주소로 넘어가 받지 않았습니다.");
  if (!res.ok) throw new Error(`첨부파일을 받지 못했습니다(HTTP ${res.status}).`);
  const buffer = new Uint8Array(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new Error("첨부파일이 너무 큽니다(15MB 초과).");
  return buffer;
}

const hangul = (text: string) => (text.match(/[가-힣]/g) ?? []).length;

export async function summarizeNotice(notice: NoticeRow, model: string, userEmail: string): Promise<SummaryRow> {
  const summarizer = getSummarizer();
  const db = createSupabaseAdminClient();

  let text = "";
  let pdfs: Array<{ name: string; base64: string }> = [];
  let sourceFile: string | null = null;
  let inputKind: SummaryRow["input_kind"] = "sample";

  if (summarizer.mode === "real") {
    const files = pdfFilesOf(notice).slice(0, MAX_FILES);
    if (files.length === 0) throw new Error("이 공고에는 PDF 공고서가 없습니다. 첨부파일을 직접 확인해 주세요.");

    const docs: Array<{ name: string; text: string; isNotice: boolean }> = [];
    const scanned: Array<{ name: string; buffer: Uint8Array; pages: number }> = [];
    for (const file of files) {
      const buffer = await download(file.url);
      // unpdf 가 넘겨받은 버퍼를 비우는 경우가 있어 복사본을 준다.
      const pdf = await getDocumentProxy(buffer.slice());
      const extracted = (await extractText(pdf, { mergePages: true })).text;
      if (hangul(extracted) >= MIN_HANGUL) {
        docs.push({ name: file.name, text: `=== 파일: ${file.name} ===\n${extracted}`, isNotice: looksLikeNoticeDocument(extracted) });
      } else {
        scanned.push({ name: file.name, buffer, pages: pdf.numPages });
      }
    }

    if (docs.length === 0 && scanned.length === 0) throw new Error("PDF에서 읽을 내용을 찾지 못했습니다.");
    // 글자가 뽑힌 PDF 가운데 공고서가 없고 스캔본도 없으면 AI를 부르지 않는다. 스캔본은 내용을 알 수 없어 그대로 보낸다.
    if (!docs.some((doc) => doc.isNotice) && scanned.length === 0) {
      throw new NoNoticeDocumentError(
        `첨부된 PDF(${docs.map((doc) => doc.name).join(", ")}) 가운데 입찰 공고서가 없어 요약하지 않았습니다. 공고문이 hwp로만 올라온 공고일 수 있습니다. 첨부파일을 직접 확인해 주세요.`,
      );
    }
    // 공고서를 먼저 싣고, 나머지(시방서 등)는 길이 한도 안에서만 싣는다. 수백 쪽짜리 예규가 함께 붙은 공고가 있다.
    const used: string[] = [];
    const parts: string[] = [];
    let length = 0;
    for (const doc of [...docs.filter((d) => d.isNotice), ...docs.filter((d) => !d.isNotice)]) {
      if (length + doc.text.length > MAX_CHARS) {
        if (doc.isNotice) throw new Error("공고서가 너무 길어 요약하지 못했습니다. 첨부파일을 직접 확인해 주세요.");
        continue;
      }
      parts.push(doc.text);
      used.push(doc.name);
      length += doc.text.length;
    }
    text = parts.join("\n\n");
    const scannedBytes = scanned.reduce((sum, file) => sum + file.buffer.length, 0);
    const scannedPages = scanned.reduce((sum, file) => sum + file.pages, 0);
    if (scannedBytes > MAX_SCANNED_BYTES || scannedPages > MAX_SCANNED_PAGES) {
      // 일부만 보내면 조건이 빠진 요약이 나오므로 보내지 않고 알린다.
      throw new Error(`스캔본 공고서가 너무 커서 요약하지 못했습니다(${scannedPages}쪽, ${Math.ceil(scannedBytes / 1024 / 1024)}MB). 첨부파일을 직접 확인해 주세요.`);
    }
    // 글자가 안 뽑히는 PDF(스캔본)만 파일째로 보낸다. 공고서가 스캔본이고 시방서만 글자인 공고가 있어 둘을 함께 보낸다.
    pdfs = scanned.map((file) => ({ name: file.name, base64: Buffer.from(file.buffer).toString("base64") }));
    sourceFile = [...used, ...scanned.map((file) => file.name)].join(", ");
    inputKind = scanned.length > 0 ? "pdf" : "text";
  }

  const output = await summarizer.summarize({ text, pdfs, noticeName: notice.notice_name, itemName: notice.item_name, model });

  const row = {
    notice_id: notice.id,
    model: output.model,
    source_file: sourceFile,
    input_kind: inputKind,
    fields: output.fields,
    notes: output.notes,
    tons: output.tons,
    tons_quote: output.tonsQuote || null,
    // 다시 만들면 톤수 확인은 처음부터 다시 받는다.
    tons_confirmed_at: null,
    tons_confirmed_by: null,
    input_tokens: output.inputTokens,
    output_tokens: output.outputTokens,
    created_by: userEmail,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await db.from("bid_notice_summaries").upsert(row, { onConflict: "notice_id" }).select("*").single();
  if (error || !data) throw new Error(`요약 저장 실패: ${error?.message ?? "행 없음"}`);
  return data as SummaryRow;
}
