// 일본 NITE-CHRIP 업데이트 이력 시험(92단계). 사이트에 요청하지 않는다: 이력 화면은 작은 글, 별지는 시험 안에서 exceljs 로 만든다.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseSubXlsx, parseUpdateHistory, type NiteSheet } from "../_adapters/overseas/jp-nite/parse";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { NITE_RUN_SOURCE, niteChangeView, niteLatestState, niteNoteWithState, niteTargetRounds, planNite, sheetKind } from "./jp-nite";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = "2026-12-10T21:30:00.000Z";
const PERCARB = ITEMS.find((i) => i.no === 12)!; // 과탄산소다

const HISTORY = `<div class="description2"><span class="T-cell-2"> <strong>2026年11月24日</strong> </span><br />
更新の詳細については、<a href="../dt/excel/oshirase/CHRIPver20261124sub.xlsx">更新別紙</a>をご覧ください。
<ol><li>化審法：監視化学物質 <br />&nbsp;&nbsp;次の5物質を削除しました。<br> ペルフルオロドデカン酸</li><li>麻薬及び向精神薬取締法 <br />データを見直し</ol>
<span class="T-cell-2"> <strong>2026年6月17日</strong> </span><br /><a href="../dt/excel/oshirase/CHRIPver20260617sub.xlsx">更新別紙</a><ol><li>化審法：（取消）優先評価化学物質 <br />追加しました。</ol>
<span class="T-cell-2"> <strong>2023年3月14日</strong> </span><ol><li>化審法：優先評価化学物質 <br />…</ol></div>`;

const sheets = (cas: string): NiteSheet[] => [
  { sheet: "更新履歴（Update history）", id: null, nameJa: "", rows: [] },
  { sheet: "RJ_01_021", id: "RJ_01_021", nameJa: "化審法：（取消）優先評価化学物質", rows: [{ cas, change: "追加" }, { cas: "0000-00-0", change: "追加" }] },
  { sheet: "RJ_01_040", id: "RJ_01_040", nameJa: "化審法：既存化学物質", rows: [{ cas, change: "修正" }] }, // 제외(번호 연결 정비)
  { sheet: "CI_04_002", id: "CI_04_002", nameJa: "日本産業衛生学会：許容濃度", rows: [{ cas, change: "追加" }] }, // 제외(제3자)
  { sheet: "RX_99_001", id: "RX_99_001", nameJa: "新しい情報源", rows: [{ cas, change: "追加" }] }, // 처음 보는 정보원
];

describe("화면·별지 읽기", () => {
  it("이력: 회차 날짜·별지 주소·법 줄(최신 먼저)", () => {
    const r = parseUpdateHistory(HISTORY)!;
    expect(r.map((x) => [x.date, x.subUrl?.split("/").pop() ?? null])).toEqual([
      ["2026-11-24", "CHRIPver20261124sub.xlsx"],
      ["2026-06-17", "CHRIPver20260617sub.xlsx"],
      ["2023-03-14", null],
    ]);
    expect(r[0].items.map((i) => i.law)).toEqual(["化審法：監視化学物質", "麻薬及び向精神薬取締法"]);
    expect(r[0].subUrl).toBe("https://www.chem-info.nite.go.jp/chem/chrip/chrip_search/dt/excel/oshirase/CHRIPver20261124sub.xlsx");
    expect(parseUpdateHistory("<html>Access denied</html>")).toBeNull();
  });

  it("별지 엑셀: 시트 ID·일본어 이름·머리 행 아래 CAS·更新内容(exceljs)", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("RJ_01_020");
    ws.addRow(["RJ_01_020"]);
    ws.addRow(["化審法：優先評価化学物質"]);
    ws.addRow(["Japan CSCL: Priority Assessment Chemical Substances"]);
    ws.addRow(["CHRIP_ID", "通し番号/Registration Number", "化審法整理番号/MITI Number", "CAS RN", "更新内容/Update detail"]);
    ws.addRow(["C1", "218", "2-68", PERCARB.cas, "削除/delete"]);
    wb.addWorksheet("一般情報_名称").addRow(["CHRIP_ID", "CAS RN"]);
    const s = await parseSubXlsx(new Uint8Array(await wb.xlsx.writeBuffer()));
    expect(s[0]).toEqual({ sheet: "RJ_01_020", id: "RJ_01_020", nameJa: "化審法：優先評価化学物質", rows: [{ cas: PERCARB.cas, change: "削除" }] });
    expect(s[1]).toMatchObject({ id: null, rows: [] });
  });
});

describe("고르기·계획", () => {
  it("정보원 구분: 남김·제외(번호 정비·제3자·一般情報)·새 정보원", () => {
    expect(sheetKind({ id: "RJ_01_021" })).toBe("keep");
    expect(sheetKind({ id: "RJ_01_040" })).toBe("exclude");
    expect(sheetKind({ id: "RJ_04_002" })).toBe("exclude");
    expect(sheetKind({ id: "CI_04_002" })).toBe("exclude");
    expect(sheetKind({ id: "RX_99_001" })).toBe("new");
    expect(sheetKind({ id: null })).toBe("other");
  });

  it("별지를 받을 회차: 첫 실행은 없음, 상태가 있으면 처음 보는 회차, --baseline 은 since 이후 별지 있는 회차", () => {
    const r = parseUpdateHistory(HISTORY)!;
    expect(niteTargetRounds(r, null, { baseline: false, since: "9999" })).toEqual([]);
    expect(niteTargetRounds(r, ["2026-06-17", "2023-03-14"], { baseline: false, since: "9999" }).map((x) => x.date)).toEqual(["2026-11-24"]);
    expect(niteTargetRounds(r, ["2026-11-24", "2026-06-17"], { baseline: true, since: "2026-01-01" }).map((x) => x.date)).toEqual(["2026-11-24", "2026-06-17"]);
  });

  it("남김 시트에서 우리 품목 CAS 줄만, CAS 는 어디에도 남기지 않음, 새 정보원은 이름만", () => {
    const targets = parseUpdateHistory(HISTORY)!.filter((x) => x.date === "2026-06-17");
    const p = planNite({ targets, subs: new Map([["2026-06-17", sheets(PERCARB.cas)]]), items: ITEMS, known: new Set(), egovRecent: [], baseline: true, now: NOW, rounds: 3 });
    expect(p.docs.map((d) => [d.doc_type, d.title, d.item_nos, d.published_on])).toEqual([["일본 화학물질 지정 취소", "化審法：（取消）優先評価化学物質（지정 취소）", [12], "2026-06-17"]]);
    expect(p.docs[0].matched_terms).toContain("기준 등록");
    expect(p.newSources).toEqual(["RX_99_001 新しい情報源"]);
    expect(JSON.stringify(p)).not.toContain(PERCARB.cas); // 저장 글·열쇠·요약 어디에도 CAS 없음
    const again = planNite({ targets, subs: new Map([["2026-06-17", sheets(PERCARB.cas)]]), items: ITEMS, known: new Set(p.docs.map((d) => d.doc_key)), egovRecent: [], baseline: true, now: NOW, rounds: 3 });
    expect(again.docs).toEqual([]);
  });

  it("지정 취소 목록（取消）: 追加 → 지정 취소, 削除 → 지정 취소 철회, 쉬운 말 한 줄, 다른 （取消） 정보원도 같은 규칙", () => {
    const targets = parseUpdateHistory(HISTORY)!.filter((x) => x.date === "2026-06-17");
    const sub: NiteSheet[] = [
      { sheet: "RJ_01_021", id: "RJ_01_021", nameJa: "化審法：（取消）優先評価化学物質", rows: [{ cas: PERCARB.cas, change: "削除" }] },
      { sheet: "RJ_01_020", id: "RJ_01_020", nameJa: "化審法：優先評価化学物質", rows: [{ cas: PERCARB.cas, change: "追加" }] },
    ];
    const p = planNite({ targets, subs: new Map([["2026-06-17", sub]]), items: ITEMS, known: new Set(), egovRecent: [], baseline: false, now: NOW, rounds: 3 });
    expect(p.docs.map((d) => [d.doc_type, d.title])).toEqual([
      ["일본 화학물질 지정 취소", "化審法：（取消）優先評価化学物質（지정 취소 철회）"],
      ["일본 화학물질 목록 추가", "化審法：優先評価化学物質（追加）"], // （取消） 없는 목록은 그대로
    ]);
    expect(p.docs[0].summary.split("\n")[0]).toBe("우선평가화학물질 지정 취소가 철회됨(다시 지정)");
    expect(p.docs[0].summary).toContain("변경: 지정 취소 철회");
    expect(p.docs[1].summary.split("\n")[0]).toBe("회차: 2026-06-17");
    // 다른 （取消） 정보원(지금 남김 목록 밖 이름도): 같은 규칙, 한국어 이름이 없으면 일본어 그대로
    expect(niteChangeView("化審法：（取消）優先評価化学物質", "追加")).toEqual({ changeKo: "지정 취소", kind: "일본 화학물질 지정 취소", plain: "우선평가화학물질 지정에서 빠짐" });
    expect(niteChangeView("化審法：（取消）監視化学物質", "追加").plain).toBe("감시화학물질 지정에서 빠짐");
    expect(niteChangeView("某法：(取消)指定物質", "削除")).toEqual({ changeKo: "지정 취소 철회", kind: "일본 화학물질 지정 취소", plain: "指定物質 지정 취소가 철회됨(다시 지정)" });
    expect(niteChangeView("化審法：監視化学物質", "削除")).toEqual({ changeKo: "삭제", kind: "일본 화학물질 목록 삭제", plain: null });
  });

  it("상태 = STATE 가 있는 가장 최근 성공 기록(본 회차 날짜), 실행 기록에도 CAS 없음", () => {
    const rounds = parseUpdateHistory(HISTORY)!;
    const note = niteNoteWithState("매일", rounds);
    expect(niteLatestState([{ success: true, note, started_at: "2026-12-09T21:30:00Z" }, { success: false, note: "x", started_at: "2026-12-10T21:30:00Z" }])).toEqual(["2026-11-24", "2026-06-17", "2023-03-14"]);
    expect(note).not.toMatch(/\b\d{2,7}-\d{2}-\d\b/); // CAS 모양(끝 검사 숫자 한 자리). 날짜 2026-11-24 는 걸리지 않음
    expect(note).not.toContain(PERCARB.cas);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: NITE_RUN_SOURCE, startedAt: NOW, success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 일본 NITE-CHRIP 업데이트 이력", key: "" }]);
  });
});
