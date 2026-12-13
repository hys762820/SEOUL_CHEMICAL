import { describe, expect, it, vi } from "vitest";
import { VbplStopError } from "../_adapters/overseas/vn-vbpl/real";
import { runVbplCheck, VBPL_LINKS_TABLE } from "./vn-vbpl";

function setup() {
  const docs = [1, 2].map(id => ({
    id, source: "vn-vanban", doc_key: String(id), doc_type: id + "/2026/TT-BCT",
  }));
  const links = docs.map(d => ({
    doc_source: d.source, doc_key: d.doc_key, vbpl_url: "https://vbpl.vn/" + d.id,
  }));
  const db = {
    from(table: string) {
      return {
        select() { return this; },
        in() { return this; },
        eq() { return this; },
        limit() { return { data: table === VBPL_LINKS_TABLE ? links : docs }; },
      };
    },
  } as unknown as Parameters<typeof runVbplCheck>[0]["db"];
  const record = vi.fn(async () => {});
  const adapter = {
    mode: "real" as const, calls: 1,
    centralSitemap: vi.fn(async () => []),
    detail: vi.fn(async () => null),
  };
  return { db, adapter, record, log: vi.fn(), weekly: true, dryRun: false };
}

describe("베트남 국가 법률 DB 중단 처리", () => {
  it.each(["HTTP 403", "HTTP 412", "HTTP 429", "HTTP 503", "사람 확인 화면"])("%s 사이트맵 차단은 상세 조회 없이 한 번만 기록한다", async reason => {
    const opts = setup();
    opts.adapter.centralSitemap.mockRejectedValue(new VbplStopError(reason));
    const result = await runVbplCheck(opts);
    expect(opts.adapter.detail).not.toHaveBeenCalled();
    expect(result.plan).toBeNull();
    expect(result.errors).toEqual(["사이트맵: " + reason]);
    expect(opts.record).toHaveBeenCalledTimes(1);
    expect(opts.record).toHaveBeenCalledWith(expect.objectContaining({ success: false, error: result.errors[0], itemCount: 0 }));
  });

  it("상세 조회 도중 차단되면 다음 문서를 요청하지 않는다", async () => {
    const opts = setup();
    opts.adapter.detail.mockRejectedValue(new VbplStopError("HTTP 403"));
    const result = await runVbplCheck({ ...opts, dryRun: true });
    expect(result.picks).toHaveLength(2);
    expect(opts.adapter.detail).toHaveBeenCalledTimes(1);
    expect(result.errors.join()).toContain("HTTP 403");
  });

  it("일반 사이트맵 오류는 저장된 주소로 상세 확인을 계속한다", async () => {
    const opts = setup();
    opts.adapter.centralSitemap.mockRejectedValue(new Error("HTTP 500"));
    await runVbplCheck({ ...opts, dryRun: true });
    expect(opts.adapter.detail).toHaveBeenCalledTimes(2);
  });
});