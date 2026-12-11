// 일본 消費者庁(caa.go.jp) 식품첨가물 화면 읽기(2026-12-10, 97단계). 사이트에 요청하지 않는 순수 함수만.
// - 식품첨가물 첫 화면(/policies/policy/standards_evaluation/food_additives): 통지 줄 "[令和8年8月28日付け消食基第355号]제목[PDF: …]" (링크 = food_additives/assets/…pdf).
// - 「第2 添加物」 고시문 화면(…/food_additives/second_additive_01): 고시마다 "제목(令和8年8月28日内閣府告示第104号)[PDF]" + "新旧対照表[PDF]".
// - 신구대조표 PDF 글자에서 각조 제목(일본어 이름 바로 뒤 영어 이름)만 꺼낸다. 본문 글자(시약·시험법 속 이름)로는 맞추지 않는다(담당자 결정).

import { decodeHtml, plainText } from "../common";

export const CAA_BASE = "https://www.caa.go.jp";
export const CAA_FOOD_ADDITIVES = `${CAA_BASE}/policies/policy/standards_evaluation/food_additives`;
export const CAA_KOKUJI = `${CAA_BASE}/policies/policy/standards_evaluation/food_additives/second_additive_01`;

const ERA: Record<string, number> = { 令和: 2018, 平成: 1988 };
const ZEN = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
/** "令和8年8月28日" → "2026-08-28" */
export function warekiToIso(s: string): string | null {
  const m = ZEN(s).match(/(令和|平成)\s*(\d+|元)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return null;
  const y = ERA[m[1]] + (m[2] === "元" ? 1 : Number(m[2]));
  return `${y}-${m[3].padStart(2, "0")}-${m[4].padStart(2, "0")}`;
}

/** 식품첨가물 첫 화면의 통지 한 줄 */
export type CaaNotice = { id: string; date: string | null; docNo: string; title: string; url: string };
export function parseNotices(html: string): CaaNotice[] | null {
  if (!/food_additives/.test(html)) return null;
  const out: CaaNotice[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = plainText(decodeHtml(m[2]));
    const head = t.match(/^\[((?:令和|平成)[^\]]*?)付け([^\]]*)\]\s*(.+?)\s*\[\s*PDF[^\]]*\]\s*$/);
    if (!head) continue;
    const url = new URL(decodeHtml(m[1]), CAA_BASE).toString();
    out.push({ id: url, date: warekiToIso(head[1]), docNo: head[2].trim(), title: head[3].replace(/^「|」$/g, "").trim(), url });
  }
  return out;
}

/** 「第2 添加物」 고시 한 줄: 종류(규격기준 개정 / 기존첨가물 명부 개정), 고시 번호·날짜, 고시 PDF, 신구대조표 PDF */
export type CaaKokuji = { id: string; kind: "standards" | "existing"; title: string; number: string; date: string | null; url: string; tableUrl: string | null };
export function parseKokujiList(html: string): CaaKokuji[] | null {
  const anchors = [...html.matchAll(/<a\b[^>]*href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ url: new URL(decodeHtml(m[1]), CAA_BASE).toString(), text: plainText(decodeHtml(m[2])) }));
  if (!anchors.length) return null;
  const out: CaaKokuji[] = [];
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const m = a.text.match(/^(.+?告示|.+?件)\s*[（(]\s*((?:令和|平成)[^）)]*?日)\s*([^）)]*告示第\s*[0-9０-９]+\s*号)\s*[）)]/);
    if (!m) continue;
    const next = anchors[i + 1];
    out.push({
      id: ZEN(m[3]).replace(/\s+/g, ""),
      kind: /既存添加物名簿/.test(m[1]) ? "existing" : "standards",
      title: `${m[1]}(${m[2]}${m[3]})`,
      number: ZEN(m[3]).replace(/\s+/g, ""),
      date: warekiToIso(m[2]),
      url: a.url,
      tableUrl: next && /新旧対照表/.test(next.text) ? next.url : null,
    });
  }
  return out;
}

/**
 * 신구대조표 글자 → 각조 제목(일본어 이름 + 영어 이름). 같은 제목은 한 번.
 * 일본어 이름은 가타카나·한자로 끝나고, 영어 이름은 대문자로 시작하는 낱말에 소문자 3자 이상이 있어야 한다(JIS 번호 등은 빠짐).
 */
export function tableHeadings(text: string): { ja: string; en: string }[] {
  const t = ZEN(text).replace(/\s+/g, " ");
  const out: { ja: string; en: string }[] = [];
  for (const m of t.matchAll(/([ァ-ヶー一-龥々ぁ-ん0-9・，、（）()－\-]{2,60}?) ?([A-Z][a-z]+(?:[ \-,'()][A-Za-z0-9,'()\-]+){0,8})/g)) {
    const ja = m[1].trim();
    const en = m[2].trim();
    if (!/[ァ-ヶ一-龥）)]$/.test(ja) || !/[a-z]{3}/.test(en)) continue;
    if (!out.some((h) => h.ja === ja)) out.push({ ja, en });
  }
  return out;
}

/** 각조 제목의 이름들: 본 이름 + 괄호 안 별명("ピロ亜硫酸ナトリウム（別名亜硫酸水素ナトリウム、メタ重亜硫酸ナトリウム又は…）") */
export function headingNames(ja: string): string[] {
  const main = ja.replace(/[（(].*$/, "").trim();
  const inner = ja.match(/[（(]別名(.+?)[）)]/)?.[1] ?? "";
  return [main, ...inner.split(/、|又は|及び/).map((s) => s.trim())].filter(Boolean);
}
