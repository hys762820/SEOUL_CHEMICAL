// 사료검사기준(농림축산식품부고시, 행정규칙ID 34757) [별표 5] 수입신고대상 사료의 품목(2026-12-09, 80단계). 서버·실행 파일에서만 쓴다.
// - 법령 감시(law-watch.ts)가 개정을 찾으면(run-check.ts 법령 단계, 할당관세 규정과 같은 자리) 앞 판·새 판 별표 5 를 받아
//   우리 품목 HS(품목 목록 hs6 = 표 HS 10자리의 앞 6자리)가 새로 생기거나 빠졌는지 비교해 변경 내역 줄(source 'law', field FEED_IMPORT_FIELD)을 더한다
//   (73단계 지정 고시 기준 변경과 같은 방식). "고시 개정" 줄은 그대로 남긴다. 별표를 못 열면 "고시 개정" 줄에 원문 확인 안내만 붙인다.
// - 별표 파일: 국가법령정보 행정규칙 본문 조회의 별표 pdf(원본은 옛 hwp 라 읽지 못함). 글자는 unpdf(저장소에 이미 있는 패키지, 입찰 분야와 같이 씀).
// - 표 모양(2026-10-26 판): "2. 세관장요건 확인품목 및 BSE 관련 사료 | 품목번호(HS) | 품목 | 세관장요건 확인품목 | BSE 관련 서류검정".
//   HS 는 4자리 머리("2827") 아래 "31 00 00 마그네슘 염화물 ○", 다음 줄 "39 90 00 기타 ○"처럼 칸이 나뉘고, 짧은 줄("20 40", "90")은
//   오른쪽 칸부터 바꿔 쓴다(앞 칸은 위 줄 그대로).

import { extractText, getDocumentProxy } from "unpdf";
import type { LawAdapter } from "../_adapters/law-go-kr";
import type { Change } from "./regulation-check";

import { FEED_IMPORT_FIELD, FEED_RULE } from "./feed-view";
export { FEED_IMPORT_FIELD, FEED_OPEN_FAIL_NOTE, FEED_RULE, FEED_TABLE_LABEL, isFeedImportField } from "./feed-view";

export type FeedRow = { hs: string; name: string; customs: boolean };
export type FeedHit = { no: number; nameKo: string; hs: string; name: string };

/** pdf 글자 → 표 줄(HS 10자리·품목·세관장요건 확인품목 표시) */
export function parseFeedTable(text: string): FeedRow[] {
  const tokens = text.replace(/ /g, " ").split(/\s+/).filter(Boolean);
  const out: FeedRow[] = [];
  let head: string | null = null;
  let groups: string[] = ["", "", ""];
  let i = 0;
  // 표가 시작되기 전(1번 글·표 머리)은 건너뛴다: "품목번호(HS)" 뒤부터
  const start = tokens.findIndex((t) => t.startsWith("품목번호"));
  if (start < 0) return [];
  i = start + 1;
  while (i < tokens.length) {
    const t = tokens[i];
    if (/^\d{4}$/.test(t) && /^\d{2}$/.test(tokens[i + 1] ?? "")) {
      head = t;
      groups = ["", "", ""];
      i++;
      continue;
    }
    if (head && /^\d{2}$/.test(t)) {
      const g: string[] = [];
      while (g.length < 3 && /^\d{2}$/.test(tokens[i] ?? "")) g.push(tokens[i++]);
      // 짧은 줄은 오른쪽 칸부터 바꾼다
      groups = [...groups.slice(0, 3 - g.length), ...g];
      const name: string[] = [];
      while (i < tokens.length && tokens[i] !== "○" && !/^\d{2,4}$/.test(tokens[i]) && !tokens[i].startsWith("품목번호")) name.push(tokens[i++]);
      let marks = 0;
      while (tokens[i] === "○") {
        marks++;
        i++;
      }
      const hs = `${head}${groups.join("")}`;
      if (/^\d{10}$/.test(hs) && name.length) out.push({ hs, name: name.join(" "), customs: marks > 0 });
      continue;
    }
    i++;
  }
  return out;
}

/** 우리 품목이 든 줄(품목 hs6 = 표 HS 앞 6자리) */
export function feedItemHits(rows: readonly FeedRow[], items: readonly { no: number; nameKo: string; hs6: string }[]): FeedHit[] {
  const out: FeedHit[] = [];
  for (const it of items) {
    if (!/^\d{6}$/.test(String(it.hs6 ?? ""))) continue;
    for (const r of rows) if (r.hs.startsWith(it.hs6)) out.push({ no: it.no, nameKo: it.nameKo, hs: r.hs, name: r.name });
  }
  return out.sort((a, b) => a.no - b.no || a.hs.localeCompare(b.hs));
}

const hsDot = (hs: string) => `${hs.slice(0, 4)}.${hs.slice(4, 6)}-${hs.slice(6)}`;
export const feedHitText = (h: FeedHit) => `${h.no}. ${h.nameKo} — HS ${hsDot(h.hs)} ${h.name}`;

/** 그 판의 별표 5 줄(본문 조회 1번 + pdf 1번). 줄을 하나도 못 읽으면 오류 */
export async function loadFeedTable(adapter: LawAdapter, versionKey: string): Promise<FeedRow[]> {
  const d = await adapter.getAdmrulDetail(versionKey);
  const b =
    d.byl.find((x) => x.kind === "별표" && /수입신고\s*대상\s*사료의\s*품목/.test(x.title)) ??
    d.byl.find((x) => x.kind === "별표" && x.no === "0005" && (!x.branch || x.branch === "00"));
  if (!b?.pdfUrl) throw new Error("별표 5 pdf 링크가 없음");
  const f = await adapter.downloadFile(b.pdfUrl);
  const pdf = await getDocumentProxy(new Uint8Array(f.bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  const rows = parseFeedTable(Array.isArray(text) ? text.join("\n") : text);
  if (rows.length === 0) throw new Error("별표 5 표 줄을 읽지 못함");
  return rows;
}

const keyOf = (h: FeedHit) => `${h.no}|${h.hs}`;

export function feedDiff(before: readonly FeedHit[], after: readonly FeedHit[]): { added: FeedHit[]; removed: FeedHit[] } {
  const b = new Set(before.map(keyOf));
  const a = new Set(after.map(keyOf));
  return { added: after.filter((h) => !b.has(keyOf(h))), removed: before.filter((h) => !a.has(keyOf(h))) };
}

/** 비교 결과 → 변경 내역 줄(품목·HS 한 줄씩). 날짜는 새 판 발령일·시행일 */
export function feedChanges(
  diff: { added: FeedHit[]; removed: FeedHit[] },
  version: { promulgatedOn: string | null; effectiveOn: string | null; promulgationNo: string },
  history = false,
): Change[] {
  const field = `${history ? "[과거 이력] " : ""}${FEED_IMPORT_FIELD}`;
  const tail = `${FEED_RULE} 제${version.promulgationNo}호(${version.promulgatedOn ?? "-"} 발령)`;
  const one = (h: FeedHit, added: boolean): Change => ({
    source: "law",
    change_type: added ? "추가" : "삭제",
    item_no: h.no,
    name_ko: FEED_RULE,
    key: h.hs,
    field,
    before_value: added ? null : `${feedHitText(h)} · 사료로 수입하면 수입신고 대상`,
    after_value: added ? `${feedHitText(h)} · 사료로 수입하면 수입신고 대상 · ${tail}` : `수입신고 대상에서 빠짐 · ${tail}`,
    applies: "용도에 따라",
    revised_on: version.promulgatedOn,
    effective_on: version.effectiveOn,
  });
  return [...diff.added.map((h) => one(h, true)), ...diff.removed.map((h) => one(h, false))];
}
