import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { firstZipFile, koreanPhone, parseCorpXml } from "../../_adapters/companies/real";
import { companyCandidate, spaceAddress } from "../company-candidate";
import { rankCandidates } from "../rank-candidates";

/** 파일 하나짜리 zip(가짜 자료) */
function zipOf(name: string, content: Buffer): Buffer {
  const data = deflateRawSync(content);
  const n = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(n.length, 28);
  central.writeUInt32LE(0, 42);
  const centralAt = local.length + n.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + n.length, 12);
  end.writeUInt32LE(centralAt, 16);
  return Buffer.concat([local, n, data, central, n, end]);
}

describe("기업 공시 정보(DART)", () => {
  it("목록 zip 을 풀어 고유번호 · 이름 · 종목코드를 읽는다", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><result>
      <list><corp_code>00000001</corp_code><corp_name>가나상사</corp_name><stock_code>000001</stock_code></list>
      <list><corp_code>00000002</corp_code><corp_name>다라 &amp; 마</corp_name><stock_code> </stock_code></list></result>`;
    const items = parseCorpXml(firstZipFile(zipOf("CORPCODE.xml", Buffer.from(xml))).toString("utf8"));
    expect(items).toEqual([
      { corpCode: "00000001", name: "가나상사", stockCode: "000001" },
      { corpCode: "00000002", name: "다라 & 마", stockCode: "" },
    ]);
  });

  it("+82 국가번호를 0 으로 바꾼다", () => {
    expect(koreanPhone("+82-2-0000-0011")).toBe("02-0000-0011");
    expect(koreanPhone("82-31-000-0013")).toBe("031-000-0013");
    expect(koreanPhone("02-0000-0011")).toBe("02-0000-0011");
    expect(koreanPhone("1588-0000")).toBe("1588-0000");
  });

  it("번호가 같은 회사를 본사 주소로 후보를 만들고, 지도 후보보다 앞에 둔다", () => {
    const row = { corp_code: "00000001", name: "가나상사(주)", address: "서울특별시 가나구  가나로 11", tel: "02-0000-0011", fax: "02-0000-0012", tel_digits: "0200000011", fax_digits: "0200000012" };
    const c = companyCandidate(row, "0200000012");
    expect(c).toMatchObject({ name: "가나상사(주)", sido: "서울", sigungu: "가나구", source: "dart", category: "본사 팩스", tel: "02-0000-0011", fax: "02-0000-0012" });
    const kakao = { ...c, name: "다른 곳", source: "kakao" as const };
    expect(rankCandidates("0200000012", [kakao, c])[0].source).toBe("dart");
  });

  it("시 · 군 뒤 빠진 띄어쓰기를 넣는다", () => {
    expect(spaceAddress("경상북도 가나시다라동 170")).toBe("경상북도 가나시 다라동 170");
    expect(spaceAddress("경기도 가나시마라구  바로 1")).toBe("경기도 가나시 마라구 바로 1");
    expect(spaceAddress("경기도 시흥시 정왕동")).toBe("경기도 시흥시 정왕동");
    expect(spaceAddress("경기도 군포시")).toBe("경기도 군포시");
    expect(spaceAddress("서울특별시 중구 가나로 1")).toBe("서울특별시 중구 가나로 1");
  });
});
