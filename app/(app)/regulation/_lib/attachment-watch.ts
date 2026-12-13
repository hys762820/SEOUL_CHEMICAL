import { createHash } from "node:crypto";
import { extractText, getDocumentProxy } from "unpdf";
import type { LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import type { Change } from "./regulation-check";

export const QUANTITY_RULE = "유해화학물질의 규정수량에 관한 규정";
export function fingerprint(text: string) {
  return createHash("sha256").update(text.normalize("NFKC").replace(/\s+/g, "")).digest("hex");
}
export function quantityCas(text: string) {
  const clean = text.normalize("NFKC").replace(/[‐‑–−]/g, "-").replace(/\s*-\s*/g, "-");
  const codes = new Set(clean.match(/(?<![\d-])\d{2,7}-\d{2}-\d(?![\d-])/g));
  if (codes.size < 100) throw new Error("별표 2의 CAS 판독 부족. 기존 기준 유지");
  return codes;
}
export async function readQuantity(adapter: LawAdapter, v: LawVersion) {
  const d = await adapter.getAdmrulDetail(v.versionKey);
  const url = d.byl.find(b => Number(b.no) === 2 && !Number(b.branch) && /규정수량/.test(b.title))?.pdfUrl;
  if (!url) throw new Error("규정수량 별표 2 PDF 없음");
  const f = await adapter.downloadFile(url);
  const pdf = await getDocumentProxy(new Uint8Array(f.bytes));
  try {
    const { text } = await extractText(pdf, { mergePages: true });
    return { codes: quantityCas(text), hash: fingerprint(text) };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export function compareAttachment(keys: Map<string, string>, id: string, v: LawVersion, hash: string, review: string): Change[] {
  const prior = keys.get(id);
  const current = [v.versionKey, v.effectiveOn ?? "?", hash].join(":");
  keys.set(id, current);
  if (!prior || prior === current) return [];
  const [prevVersion, prevDate, prevHash] = prior.split(":");
  if (prevHash === hash && prevDate === (v.effectiveOn ?? "?")) return [];
  // 새 지정고시 판은 별도 품목 비교로 처리한다. 같은 판 파일 교체나 시행일 정정은 재검토한다.
  if (id !== "수량2" && prevVersion !== v.versionKey && prevDate === (v.effectiveOn ?? "?")) return [];
  return [{
    source: "law", change_type: "값 변경", item_no: null, name_ko: v.name,
    key: id + "@" + fingerprint(prior + current).slice(0, 24), field: "별표·첨부 재확인",
    before_value: "이전 판 " + prevVersion + " · 시행 " + prevDate,
    after_value: [prevHash !== hash ? "첨부 내용 변경" : "", prevDate !== (v.effectiveOn ?? "?") ? "시행일 변경" : "", review].filter(Boolean).join(" · "),
    applies: "확인 필요", revised_on: v.promulgatedOn, effective_on: v.effectiveOn,
  }];
}
