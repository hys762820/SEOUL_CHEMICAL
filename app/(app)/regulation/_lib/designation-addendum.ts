// 유해화학물질 지정 고시의 부칙(시행일·경과조치) 원문 읽기(2026-12-12, 정확성 1단계). 서버에서만 쓴다. DB 쓰기 없음.
// 새로 지정된 물질을 이미 다루던 곳은 표시·수입신고·영업허가마다 지켜야 할 날이 따로 있다. 요약하지 않고 그 판 부칙을 그대로 보여 준다.
// 고시 전문(hwpx) 첨부에는 지난 부칙이 모두 들어 있어, 그 판의 발령일이 적힌 마지막 부칙만 고른다. 못 찾으면 null(짐작하지 않음).

import type { LawAdapter } from "../_adapters/law-go-kr";
import { DESIGNATION_NOTICES } from "./chem-designation";
import { readHwpxLines } from "./hwpx-lite";

/** 본문 줄들에서 그 발령일(YYYY-MM-DD)의 부칙 줄만. "부 칙(2026.09.18.)" 다음 줄부터 다음 부칙·별표 앞까지 */
export function addendumOf(lines: readonly string[], promulgatedOn: string): string[] | null {
  const day = promulgatedOn.split("-").map(Number);
  const heads = lines.flatMap((l, i) => {
    const m = l.match(/^부\s*칙\s*[(（<\[]?\s*(\d{4})[.\-년]\s*(\d{1,2})[.\-월]\s*(\d{1,2})/);
    return m ? [{ i, ok: Number(m[1]) === day[0] && Number(m[2]) === day[1] && Number(m[3]) === day[2] }] : [];
  });
  const at = heads.findLastIndex((h) => h.ok);
  if (at < 0) return null;
  const end = heads[at + 1]?.i ?? lines.length;
  const body = lines.slice(heads[at].i + 1, end);
  const stop = body.findIndex((l) => /^[\[［<]?\s*별표/.test(l));
  const out = (stop < 0 ? body : body.slice(0, stop)).slice(0, 30);
  return out.length ? out : null;
}

const cache = new Map<string, string[] | null>();

/** 고시 이름·번호·발령일 → 그 판 부칙. 첨부가 없거나 부칙을 못 찾으면 null, 요청 실패는 throw */
export async function loadDesignationAddendum(adapter: LawAdapter, name: string, no: string, promulgatedOn: string): Promise<string[] | null> {
  const key = `${name}|${no}`;
  if (cache.has(key)) return cache.get(key)!;
  const notice = DESIGNATION_NOTICES.find((n) => n.name === name);
  if (!notice) return null;
  const same = (v: { name: string; promulgationNo: string | null }) => v.name === name && v.promulgationNo === no;
  const version =
    (await adapter.searchCurrent("admrul", notice.query)).find(same) ??
    (await adapter.searchHistory("admrul", notice.query, { from: promulgatedOn, to: promulgatedOn, maxPages: 1 })).find(same);
  if (!version) return null;
  const detail = await adapter.getAdmrulDetail(version.versionKey);
  const file = detail.attachments.find((a) => /\.hwpx$/i.test(a.name) && /전문/.test(a.name)) ?? detail.attachments.find((a) => /\.hwpx$/i.test(a.name) && !/고시안|개정안|신구/.test(a.name));
  const found = file ? addendumOf(readHwpxLines(Buffer.from((await adapter.downloadFile(file.url)).bytes)), promulgatedOn) : null;
  cache.set(key, found);
  return found;
}
