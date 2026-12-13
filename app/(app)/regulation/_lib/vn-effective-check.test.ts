import { describe, expect, it, vi } from "vitest";
import { checkVietnamDate, gazetteDate, verifyDate } from "./vn-effective-check";
import type { PoliteClient } from "../_adapters/overseas/common";

const number = "417/2026/NĐ-CP";
const row = {
  id: 499, source: "vn-congbao" as const, doc_key: "471980", doc_type: number + " · Nghị định",
  published_on: "2026-11-20", effective_on: null, effective_on_multi: false,
  url: "https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-417-2026-nd-cp-471980.htm",
};
const html = `<title>Nghị định số ${number} quy định</title><span> - Hiệu lực: 01/03/2027</span>`;
function clients(day = "01-03-2027", code = number, published = "20/11/2026") {
  const pages = [
    '<input type="hidden" name="__VIEWSTATE" value="x"><input id="ctrl_191017_163_txtSearchKeyword">',
    `<table id="ctrl_191017_163_grvDocument"><tr><td><a href="?docid=220347"></a>
     <span class="code">${code}</span><span class="issued-date">${published}</span>
     <span class="substract">Quy định quản lý hải quan</span></td></tr></table>`,
    `<tr><td>Ngày có hiệu lực</td><td>${day}</td></tr>`,
  ];
  const portal = { fetch: vi.fn(async () => new Response(pages.shift())) } as unknown as PoliteClient;
  const gazette = { fetch: vi.fn(async () => new Response(html)) } as unknown as PoliteClient;
  return [portal, gazette] as const;
}

describe("베트남 시행일 교차 확인", () => {
  it("제목에 번호가 없어도 정확한 번호와 공포일로 대조한다", async () => {
    expect(await verifyDate([row], ...clients())).toBe("2027-03-01");
  });
  it("다른 번호, 공포일 또는 잘못된 날짜는 보류한다", async () => {
    expect(await verifyDate([row], ...clients(undefined, "1417/2026/NĐ-CP"))).toBeNull();
    expect(await verifyDate([row], ...clients(undefined, number, "21/11/2026"))).toBeNull();
    expect(await verifyDate([row], ...clients("31-02-2027"))).toBeNull();
    expect(gazetteDate(html.replace("417/", "1417/"), number)).toBeNull();
    expect(gazetteDate(html + html, number)).toBeNull();
  });
  it("두 출처 또는 저장된 날짜가 다르면 충돌이다", async () => {
    expect(await verifyDate([row], ...clients("02-03-2027"))).toBe("conflict");
    expect(await verifyDate([{ ...row, effective_on: "2027-03-02" }], ...clients())).toBe("conflict");
  });
  it("중복·복수 시행일·외부 주소는 요청하지 않는다", async () => {
    const pair = clients();
    expect(await verifyDate([row, row], ...pair)).toBeNull();
    expect(await verifyDate([{ ...row, effective_on_multi: true }], ...pair)).toBeNull();
    expect(await verifyDate([{ ...row, url: row.url.replace("congbao.chinhphu.vn", "example.com") }], ...pair)).toBeNull();
    for (const c of pair) expect(c.fetch).not.toHaveBeenCalled();
  });
  it("모의 실행과 불일치는 저장하지 않고, 일치하면 활성 문서의 빈 시행일과 근거만 갱신한다", async () => {
    const q = {
      from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [row] }), data: [{ id: row.id }],
    };
    const db = q as unknown as Parameters<typeof checkVietnamDate>[0];
    const run = (dry: boolean, date?: string) => checkVietnamDate(db, "docs", ...clients(date), "2026-12-13", dry);
    expect(await run(true)).toContain("2027-03-01");
    expect(await run(false, "02-03-2027")).toContain("불일치");
    expect(q.update).not.toHaveBeenCalled();
    expect(await run(false)).toContain("보완 1건");
    expect(q.update).toHaveBeenCalledWith({ effective_on: "2027-03-01", effective_source: "베트남 정부 문서 포털·전자관보" });
    expect(q.is).toHaveBeenCalledWith("effective_on", null);
    expect(q.eq).toHaveBeenCalledWith("is_active", true);
  });
});
