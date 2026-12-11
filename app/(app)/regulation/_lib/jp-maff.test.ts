// 일본 농림수산성 비료 고시·통지 목록 시험(90단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 글자.
import { describe, expect, it } from "vitest";
import { maffEraDate, parseFertList, type FertRow } from "../_adapters/overseas/jp-maff/parse";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { MAFF_RUN_SOURCE, fertItemNos, fertKind, latestState, noteWithState, planMaff, stateFromNote, stateOf } from "./jp-maff";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = "2026-12-10T21:30:00.000Z";

const li = (no: string, short: string, pdf: string, title: string, size: string, paren: string) =>
  `<li><strong>${no}：</strong><span><strong>${short}</strong></span><br><a href="./attach/pdf/${pdf}">「${title}」(PDF : ${size})</a><br>（<span>${paren}</span>）<br><br></li>`;
const page = (kokuji: string[], tuti: string[]) =>
  `<h1>肥料関連の告示・通知一覧</h1><h2><a id="kokuji"></a>告示</h2><ul>${kokuji.join("")}</ul><h2><a id="tuti"></a>通知</h2><ul>${tuti.join("")}</ul><footer><ul><li><a href="/x">サイトマップ</a></li></ul></footer>`;
const K07 = li("07", "普通肥料の公定規格等", "kokuji-52.pdf", "肥料の品質の確保等に関する法律に基づき普通肥料の公定規格を定める等の件", "1,063KB", "昭和61年2月22日農林水産省告示第284号");
const K01 = li("01", "特殊肥料等の指定", "kokuji-1.pdf", "特殊肥料等を指定する件", "180KB", "昭和25年6月20日農林省告示第177号");
const T02 = li("02", "", "tuti-2.pdf", "肥料取締法に基づく告示の一部改正に伴う措置等について", "47KB", "昭和60年1月21日60農蚕第54号");
const rows = (k: string[], t: string[]) => parseFertList(page(k, t))!;

describe("화면 읽기", () => {
  it("告示·通知 줄: 번호·짧은 제목·제목·주소·PDF 크기·처음 날짜·번호, 바깥 줄은 넣지 않음", () => {
    const r = rows([K07], [T02]);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      section: "告示",
      no: "07",
      shortTitle: "普通肥料の公定規格等",
      title: "「肥料の品質の確保等に関する法律に基づき普通肥料の公定規格を定める等の件」",
      url: "https://www.maff.go.jp/j/syouan/nouan/kome/k_hiryo/attach/pdf/kokuji-52.pdf",
      pdfSize: "1,063KB",
      date: "1986-02-22",
      number: "農林水産省告示第284号",
    });
    expect(r[1]).toMatchObject({ section: "通知", no: "02", date: "1985-01-21" });
    expect(parseFertList("<html>maintenance</html>")).toBeNull();
    expect(maffEraDate("令和5年9月1月")).toBeNull();
  });
});

describe("관련 품목", () => {
  it("한국 비료 표 5개 + 일본 비료 관련 4개(CAS 로 연결, 번호가 바뀌어도 맞음)", () => {
    expect(fertItemNos(ITEMS)).toEqual([2, 6, 7, 8, 18, 20, 23, 24, 25]);
    // 질산칼륨이 다른 번호(추가 품목)로 와도 CAS 로 찾는다
    const moved = ITEMS.filter((i) => i.no !== 18).concat([{ ...ITEMS.find((i) => i.no === 18)!, no: 41, custom: true }]);
    expect(fertItemNos(moved)).toContain(41);
  });
});

describe("바뀐 것 찾기", () => {
  const base: FertRow[] = rows([K01, K07], [T02]);
  const prev = base.map(stateOf);
  const plan = (now: FertRow[]) => planMaff({ rows: now, prev, items: ITEMS, egovRecent: [], now: NOW });

  it("첫 실행(상태 없음)은 기준만, 같은 목록이면 바뀐 줄 0", () => {
    expect(planMaff({ rows: base, prev: null, items: ITEMS, egovRecent: [], now: NOW })).toMatchObject({ baseline: true, docs: [] });
    expect(plan(base).docs).toEqual([]);
  });

  it("공정규격 PDF 크기 바뀜 → '비료 규격 고시 개정' + 원문 확인, 관련 품목 9개", () => {
    const p = plan(rows([K01, K07.replace("1,063KB", "1,120KB")], [T02]));
    expect(p.docs.map((d) => d.doc_type)).toEqual(["비료 규격 고시 개정"]);
    expect(p.docs[0].summary).toContain("원문 PDF 크기 1,063KB → 1,120KB");
    expect(p.docs[0].summary).toContain("바뀐 내용은 원문에서 확인");
    expect(p.docs[0].item_nos).toEqual([2, 6, 7, 8, 18, 20, 23, 24, 25]);
    expect(p.docs[0].published_on).toBe("2026-12-11");
  });

  it("새 고시·통지, 줄 없어짐, 주소만 바뀐 같은 줄은 개정", () => {
    const K24 = li("24", "新しい指定", "kokuji-24.pdf", "新しい件", "50KB", "令和8年12月1日農林水産省告示第999号");
    const T03 = li("03", "", "tuti-3.pdf", "新しい通知", "40KB", "令和8年12月2日8消安第1号");
    const p = plan(rows([K07.replace("kokuji-52.pdf", "kokuji-52-r8.pdf"), K24], [T02, T03]));
    expect(p.docs.map((d) => [d.doc_type, d.published_on])).toEqual([
      ["비료 규격 고시 개정", "2026-12-11"],
      ["비료 고시", "2026-12-01"],
      ["비료 통지", "2026-12-02"],
      ["비료 고시 삭제", "2026-12-11"],
    ]);
    expect(p.docs[0].summary).toContain("원문 주소 바뀜");
    expect(fertKind({ section: "通知", shortTitle: "", title: "" }, "change")).toBe("비료 통지 개정");
  });

  it("상태는 실행 기록 note 에(성공한 날만), 다시 읽힘", () => {
    const note = noteWithState("매일, 요청 1번", base);
    expect(stateFromNote(note)).toEqual(prev);
    expect(stateFromNote("요청 1번, 계획 없음")).toBeNull();
  });

  it("지난 상태 = STATE 가 있는 가장 최근 성공 기록(실패한 날·STATE 없는 기록은 건너뜀)", () => {
    const older = noteWithState("매일", base);
    const newer = noteWithState("매일", rows([K01, K07.replace("1,063KB", "1,120KB")], [T02]));
    const recs = [
      { success: true, note: older, started_at: "2026-12-08T21:30:00Z" },
      { success: true, note: newer, started_at: "2026-12-09T21:30:00Z" },
      { success: false, note: "요청 1번, 계획 없음", started_at: "2026-12-10T21:30:00Z" }, // 실패한 날
      { success: true, note: "STATE 없는 기록", started_at: "2026-12-10T22:00:00Z" },
    ];
    expect(latestState(recs)?.find((s) => s[0].endsWith("kokuji-52.pdf"))?.[4]).toBe("1,120KB");
    expect(latestState([{ success: false, note: newer, started_at: "2026-12-10T21:30:00Z" }])).toBeNull();
  });

  it("같은 변경을 다시 찾아도(실행 기록 저장 실패 등) 열쇠가 같아 다시 넣지 않음", () => {
    const changed = rows([K01, K07.replace("1,063KB", "1,120KB")], [T02]);
    const first = plan(changed);
    expect(first.docs).toHaveLength(1);
    const again = planMaff({ rows: changed, prev, items: ITEMS, egovRecent: [], now: "2026-12-11T21:30:00.000Z", known: new Set(first.docs.map((d) => d.doc_key)) });
    expect(again.docs).toEqual([]);
    expect(planMaff({ rows: changed, prev, items: ITEMS, egovRecent: [], now: "2026-12-11T21:30:00.000Z" }).docs[0].doc_key).toBe(first.docs[0].doc_key);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: MAFF_RUN_SOURCE, startedAt: NOW, success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 일본 농림수산성 비료 고시(maff.go.jp)", key: "" }]);
  });
});
