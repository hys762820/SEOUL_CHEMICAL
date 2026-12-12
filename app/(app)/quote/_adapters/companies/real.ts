// 실제 구현. 금융감독원 전자공시 OpenDART(키 QUOTE_DART_KEY).
//   고유번호 목록: https://opendart.fss.or.kr/api/corpCode.xml (zip 안에 CORPCODE.xml 하나, 약 12만 곳)
//   기업개황:     https://opendart.fss.or.kr/api/company.json?corp_code=
// 외부로 보내는 것은 고유번호뿐이다. 오류 메시지에 키를 남기지 않는다.

import { inflateRawSync } from "node:zlib";
import type { CompanySource, CorpInfo, CorpListItem } from "./types";

const BASE = "https://opendart.fss.or.kr/api";
const TIME_LIMIT_MS = 15_000;
const LIST_TIME_LIMIT_MS = 30_000;

const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** "+82-2-1234-5678", "82-31-..." → "02-1234-5678" (나머지는 받은 그대로) */
export function koreanPhone(raw: string): string {
  const v = text(raw);
  return v.replace(/^\+?\s*82[\s-]*\(?0?\)?\s*(\d)/, "0$1");
}

export function createDartCompanies(apiKey: string): CompanySource {
  const key = encodeURIComponent(apiKey);

  return {
    isSample: false,
    async list() {
      const response = await fetch(`${BASE}/corpCode.xml?crtfc_key=${key}`, { signal: AbortSignal.timeout(LIST_TIME_LIMIT_MS), cache: "no-store" });
      const buffer = Buffer.from(await response.arrayBuffer());
      // 키 오류 등은 zip 이 아닌 글(XML · JSON)로 온다
      if (buffer.readUInt32LE(0) !== 0x04034b50) {
        const body = buffer.toString("utf8");
        const status = body.match(/<status>([^<]+)<\/status>/)?.[1] ?? body.match(/"status"\s*:\s*"([^"]+)"/)?.[1] ?? "";
        const message = body.match(/<message>([^<]+)<\/message>/)?.[1] ?? body.match(/"message"\s*:\s*"([^"]+)"/)?.[1] ?? `HTTP ${response.status}`;
        throw new Error(`DART 오류: ${status} ${message}`.replace(/\s+/g, " "));
      }
      return parseCorpXml(firstZipFile(buffer).toString("utf8"));
    },
    async info(corpCode) {
      const response = await fetch(`${BASE}/company.json?crtfc_key=${key}&corp_code=${encodeURIComponent(corpCode)}`, { signal: AbortSignal.timeout(TIME_LIMIT_MS), cache: "no-store" });
      const body = await response.text();
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(body) as Record<string, unknown>;
      } catch {
        throw new Error(`DART 오류: HTTP ${response.status}`);
      }
      const status = text(json.status);
      // 013: 조회된 자료가 없음
      if (status === "013") return null;
      if (status !== "000") throw new Error(`DART 오류: ${status} ${text(json.message)}`);
      const info: CorpInfo = {
        corpCode: text(json.corp_code) || corpCode,
        name: text(json.corp_name),
        address: text(json.adres),
        tel: koreanPhone(text(json.phn_no)),
        fax: koreanPhone(text(json.fax_no)),
      };
      return info;
    },
  };
}

/** 고유번호 목록 XML → 목록. <list><corp_code/><corp_name/><stock_code/>...</list> */
export function parseCorpXml(xml: string): CorpListItem[] {
  const items: CorpListItem[] = [];
  const tag = (block: string, name: string) => decodeXml(block.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? "").trim();
  for (const match of xml.matchAll(/<list>([\s\S]*?)<\/list>/g)) {
    const corpCode = tag(match[1], "corp_code");
    const name = tag(match[1], "corp_name");
    if (corpCode && name) items.push({ corpCode, name, stockCode: tag(match[1], "stock_code") });
  }
  return items;
}

function decodeXml(v: string): string {
  return v.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[e] ?? "");
}

/** zip 의 첫 파일을 푼다(DART 목록 zip 은 파일 하나. 라이브러리를 늘리지 않으려고 직접 읽는다) */
export function firstZipFile(zip: Buffer): Buffer {
  // 끝의 중앙 디렉터리 끝 레코드(EOCD)를 찾는다
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("DART 목록 파일을 읽지 못했습니다(zip 끝 없음)");
  const central = zip.readUInt32LE(eocd + 16);
  if (zip.readUInt32LE(central) !== 0x02014b50) throw new Error("DART 목록 파일을 읽지 못했습니다(목차 없음)");
  const method = zip.readUInt16LE(central + 10);
  const compressedSize = zip.readUInt32LE(central + 20);
  const local = zip.readUInt32LE(central + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const data = zip.subarray(start, start + compressedSize);
  if (method === 0) return data;
  if (method === 8) return inflateRawSync(data);
  throw new Error(`DART 목록 파일을 읽지 못했습니다(압축 방식 ${method})`);
}
