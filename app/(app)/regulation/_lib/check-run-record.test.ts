// 112단계: 국내 확인 묶음 기록·메일 누락 막기(check-run-record.ts). DB 는 가짜(메모리 표), 실제 DB·메일을 쓰지 않는다.
import { describe, expect, it } from "vitest";
import {
  ABORTED_ERROR,
  CHECK_RUN_SOURCE,
  RUNNING_ERROR,
  checkRunNote,
  closeStaleRuns,
  finishCheckRun,
  isMailableChangeRow,
  loadLastMail,
  loadMissedChanges,
  loadMissedNotices,
  mailedNoticesUpToOf,
  mailedUpToOf,
  startCheckRun,
  stepTimesText,
  supplyItemNosFromText,
} from "./check-run-record";
import { changeItemNos } from "./change-items";
import { GAZETTE_AD_FIELD } from "./gazette-view";
import { SUPPLY_NEW_FIELD } from "./supply-view";

type Row = Record<string, unknown>;
/** 아주 작은 가짜 supabase: select/insert/update + eq/in/lt/lte/gt/gte/like-or/order/limit/single */
function fakeDb(tables: Record<string, Row[]>) {
  let nextId = 1000;
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    let filters: ((r: Row) => boolean)[] = [];
    let op: { kind: "select" | "update" | "insert"; patch?: Row; insert?: Row } = { kind: "select" };
    let order: { col: string; asc: boolean } | null = null;
    let lim = Infinity;
    let single = false;
    const run = () => {
      if (op.kind === "insert") {
        const r = { id: nextId++, ...op.insert };
        rows.push(r);
        return { data: single ? { id: r.id } : [r], error: null };
      }
      let hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op.kind === "update") {
        hit.forEach((r) => Object.assign(r, op.patch));
        return { data: hit.map((r) => ({ id: r.id })), error: null };
      }
      if (order) {
        const { col, asc } = order;
        hit = [...hit].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
      }
      return { data: hit.slice(0, lim), error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q,
      insert: (r: Row) => ((op = { kind: "insert", insert: r }), q),
      update: (p: Row) => ((op = { kind: "update", patch: p }), q),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      lt: (c: string, v: string) => (filters.push((r) => String(r[c]) < v), q),
      lte: (c: string, v: number) => (filters.push((r) => Number(r[c]) <= v), q),
      gt: (c: string, v: number | string) => (filters.push((r) => (typeof v === "number" ? Number(r[c]) > v : String(r[c]) > v)), q),
      gte: (c: string, v: string) => (filters.push((r) => String(r[c]) >= v), q),
      or: (expr: string) => {
        const words = [...expr.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
        filters.push((r) => words.some((w) => String(r.note ?? "").includes(w)));
        return q;
      },
      order: (col: string, o: { ascending: boolean }) => ((order = { col, asc: o.ascending }), q),
      limit: (n: number) => ((lim = n), q),
      single: () => ((single = true), q),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    filters = [];
    return q;
  };
  return { db: { from } as never, tables };
}

const NOW = new Date("2026-12-12T22:38:00Z"); // 12/13 07:38 서울

describe("단계 시간·note", () => {
  it("단계 시간 글과 메일 줄 번호", () => {
    const note = checkRunNote({
      steps: [
        { name: "세관장확인", seconds: 30.2 },
        { name: "화학", seconds: 68, failed: true },
        { name: "기관 공지", seconds: null, skipped: true },
      ],
      totalSeconds: 241.5,
      mailNote: "알림 모의 발송 2건(받는 사람 1명)",
      mailedUpTo: 312,
    });
    expect(note).toBe("단계 시간: 세관장확인 30.2초 · 화학 68초(실패) · 기관 공지 건너뜀(시간 부족, 다음 날 이어서) / 전체 241.5초 / 알림 모의 발송 2건(받는 사람 1명) / 메일 줄 ~312");
    expect(mailedUpToOf(note)).toBe(312);
    expect(mailedUpToOf("알림 모의 발송 0건")).toBeNull();
    expect(stepTimesText([])).toBe("단계 시간: ");
  });
});

describe("묶음 기록(진행 중 → 끝 / 중단됨)", () => {
  it("시작 줄을 넣고 끝에 고친다", async () => {
    const { db, tables } = fakeDb({ collection_runs: [] });
    const id = await startCheckRun(db, NOW);
    expect(tables.collection_runs[0]).toMatchObject({ source: CHECK_RUN_SOURCE, success: false, error: RUNNING_ERROR, note: "진행 중(시작 07:38)" });
    await finishCheckRun(db, id!, { success: true, error: null, note: "단계 시간: …" });
    expect(tables.collection_runs[0]).toMatchObject({ success: true, error: null, note: "단계 시간: …" });
  });
  it("30분 넘은 '진행 중'만 '중단됨(시간 초과 추정)'으로", async () => {
    const { db, tables } = fakeDb({
      collection_runs: [
        { id: 1, source: CHECK_RUN_SOURCE, error: RUNNING_ERROR, started_at: "2026-12-11T22:38:00Z" }, // 하루 전
        { id: 2, source: CHECK_RUN_SOURCE, error: RUNNING_ERROR, started_at: "2026-12-12T22:30:00Z" }, // 8분 전(지금 도는 중일 수 있음)
        { id: 3, source: CHECK_RUN_SOURCE, error: null, started_at: "2026-12-10T22:38:00Z" },
      ],
    });
    expect(await closeStaleRuns(db, NOW)).toBe(1);
    expect(tables.collection_runs.map((r) => r.error)).toEqual([ABORTED_ERROR, RUNNING_ERROR, null]);
  });
});

describe("지난 메일", () => {
  it("묶음 기록이 있으면 그 줄(메일 줄 번호), 없으면 예전 regulation-customs", async () => {
    const { db } = fakeDb({
      collection_runs: [
        { source: "regulation-customs", started_at: "2026-12-11T22:38:58Z", finished_at: "2026-12-11T22:42:40Z", note: "추가 0 / 알림 모의 발송 0건(받는 사람 0명)" },
        { source: CHECK_RUN_SOURCE, started_at: "2026-12-11T22:38:58Z", finished_at: "2026-12-11T22:42:41Z", note: "단계 시간: … / 알림 모의 발송 1건(받는 사람 1명) / 메일 줄 ~300" },
      ],
    });
    expect(await loadLastMail(db, NOW)).toMatchObject({ upToId: 300, basis: "지난 메일 줄 번호 뒤" });
    const old = fakeDb({ collection_runs: [{ source: "regulation-customs", started_at: "2026-12-11T22:38:58Z", finished_at: "2026-12-11T22:42:40Z", note: "알림 모의 발송 0건(받는 사람 0명)" }] });
    expect(await loadLastMail(old.db, NOW)).toMatchObject({ upToId: null, finishedAt: "2026-12-11T22:42:40Z" });
  });
  it("받는 사람 없음·발송 실패·진행 중 줄은 지난 메일이 아니다", async () => {
    const { db } = fakeDb({
      collection_runs: [
        { source: CHECK_RUN_SOURCE, started_at: "2026-12-12T22:38:00Z", finished_at: "2026-12-12T22:42:00Z", note: "알림 보내지 않음(받는 사람 없음)" },
        { source: CHECK_RUN_SOURCE, started_at: "2026-12-11T22:38:00Z", finished_at: "2026-12-11T22:38:00Z", note: "진행 중(시작 07:38)" },
      ],
    });
    expect(await loadLastMail(db, new Date("2026-12-13T22:38:00Z"))).toBeNull();
  });
});

describe("메일에 안 들어간 변경 내역", () => {
  const change = (id: number, extra: Row = {}) => ({
    id, source: "law", change_type: "값 변경", item_no: 5, name_ko: `법령 ${id}`, key: `k${id}`, field: "개정",
    before_value: null, after_value: null, applies: "확인 필요", revised_on: null, effective_on: null, detected_at: "2026-12-12T22:39:00Z", ...extra,
  });
  it("지난 메일 줄 번호 뒤 ~ 이번 실행 시작 때 번호까지만(두 번 들어가지 않게), 메일에 넣는 줄만", async () => {
    const { db } = fakeDb({
      regulation_changes: [
        change(300), // 지난 메일에 이미 들어감
        change(301), // 잘린 날 저장, 메일 안 감 → 넣음
        change(302, { field: "[과거 이력] 개정" }), // 과거 이력 → 메일 X
        change(303, { field: "관보 정정 공고" }), // 관보 정정 공고 → 메일 X(변경 내역만)
        change(304), // 이번 실행이 넣은 줄(floor 뒤) → 이번 메일에 이미 있음
      ],
      regulation_gazette_notices: [],
    });
    const r = await loadMissedChanges(db, { now: NOW, floorId: 303, last: { startedAt: "", finishedAt: "", upToId: 300, basis: "" } });
    expect(r.rows.map((x) => x.dbId)).toEqual([301]);
    expect(r.basis).toBe("지난 메일 줄 번호 300 뒤");
  });
  it("지난 메일이 72시간 안에 없으면 72시간 안에 찾은 줄만", async () => {
    const { db } = fakeDb({ regulation_changes: [change(10, { detected_at: "2026-12-01T00:00:00Z" }), change(11)] });
    const r = await loadMissedChanges(db, { now: NOW, floorId: 99, last: null });
    expect(r.rows.map((x) => x.dbId)).toEqual([11]);
  });
  it("여러 품목 되찾기: 관보 공고는 공고 표 item_nos, 매점매석 고시는 글에서, 반덤핑은 첫 품목만", async () => {
    const { db } = fakeDb({
      regulation_changes: [
        change(401, { field: GAZETTE_AD_FIELD, key: "https://gwanbo.example.invalid/1", item_no: 2 }),
        change(402, { field: SUPPLY_NEW_FIELD, item_no: 2, after_value: "고시 제1호 · 2026-12-10 발령 · 원문 확인 · 제목에 우리 품목: 2. 요소, 7. 황산암모늄 · 적용대상에 우리 품목: 4. 인산" }),
        change(403, { field: "덤핑방지관세 개정", item_no: 3 }),
      ],
      regulation_gazette_notices: [{ pdf_path: "https://gwanbo.example.invalid/1", item_nos: [2, 24] }],
    });
    const r = await loadMissedChanges(db, { now: NOW, floorId: 999, last: { startedAt: "", finishedAt: "", upToId: 400, basis: "" } });
    expect(r.rows.map((x) => changeItemNos(x))).toEqual([[2, 24], [2, 7, 4], [3]]);
  });
  it("메일에 넣는 줄 규칙", () => {
    expect(isMailableChangeRow({ field: "개정" })).toBe(true);
    expect(isMailableChangeRow({ field: GAZETTE_AD_FIELD })).toBe(true);
    expect(isMailableChangeRow({ field: "[과거 이력] 개정" })).toBe(false);
    expect(supplyItemNosFromText("제목에 우리 품목: 2. 요소 · 별표 확인")).toEqual([2]);
    expect(supplyItemNosFromText(null)).toEqual([]);
  });
});

describe("메일에 안 들어간 입법·행정예고", () => {
  // NOW = 12/13 07:38 서울
  const notice = (id: number, extra: Row = {}) => ({
    id, kind: "입법", title: `예고 ${id}`, ends_on: null, url: `https://gwanbo.example.invalid/${id}`, law_name: "물류정책기본법", agency: null, status: "",
    first_seen_at: "2026-12-10T22:38:58Z", ...extra,
  });
  const last = { startedAt: "", finishedAt: "2026-12-09T22:42:41Z", upToId: 300, noticeUpToId: 50, basis: "" };
  it("놓친 예고는 들어가고, 마감이 지난 예고·취소된 예고는 빠지고, 이번 실행 예고(번호 > 시작 때 번호)와 겹치지 않는다", async () => {
    const { db } = fakeDb({
      regulation_law_notices: [
        notice(50, { ends_on: "2026-12-30" }), // 지난 메일에 이미 들어감
        notice(51), // 12/11 관보에서 처음 찾음(마감일 없음, 72시간 안) → 넣음
        notice(52, { ends_on: "2026-12-13" }), // 오늘 마감 → 넣음
        notice(53, { ends_on: "2026-12-12" }), // 마감 지남 → 뺌
        notice(54, { ends_on: "2026-12-30", status: "취소" }), // 취소 → 뺌
        notice(55, { ends_on: "2026-12-30" }), // 이번 실행이 넣은 줄 → 이번 메일 새 예고로 이미 들어감
      ],
    });
    const r = await loadMissedNotices(db, { now: NOW, floorId: 54, last });
    expect(r.notices.map((n) => n.id)).toEqual([51, 52]);
    expect(r.basis).toBe("지난 메일 예고 줄 번호 50 뒤");
    expect(r.notices[0]).toMatchObject({ kind: "입법", title: "예고 51", endsOn: null, lawName: "물류정책기본법", day: "2026-12-11" });
  });
  it("마감 전이면 72시간이 지나도 넣고, 마감일 없는 줄은 72시간까지만", async () => {
    const { db } = fakeDb({
      regulation_law_notices: [
        notice(61, { first_seen_at: "2026-12-05T22:38:00Z", ends_on: "2026-12-20" }), // 7일 전 찾음, 마감 전 → 넣음(배포가 늦어져도)
        notice(62, { first_seen_at: "2026-12-05T22:38:00Z" }), // 7일 전 찾음, 마감일 없음 → 뺌
      ],
    });
    const r = await loadMissedNotices(db, { now: NOW, floorId: 99, last: { ...last, noticeUpToId: 60 } });
    expect(r.notices.map((n) => n.id)).toEqual([61]);
  });
  it("예전 기록(예고 줄 번호 없음)은 그 실행이 끝난 시각 뒤 처음 찾은 예고", async () => {
    const { db } = fakeDb({
      regulation_law_notices: [notice(70, { first_seen_at: "2026-12-09T22:38:58Z" }), notice(71)], // 70 = 지난 메일 실행 중에 찾음(끝나기 전)
    });
    const r = await loadMissedNotices(db, { now: NOW, floorId: 99, last: { ...last, noticeUpToId: null } });
    expect(r.notices.map((n) => n.id)).toEqual([71]);
    expect(r.basis).toBe("지난 메일 실행이 끝난 뒤 처음 찾은 예고");
  });
  it("기관 공지 줄은 이번 실행 메일과 같은 모양(행정 + '제목 (기관)')", async () => {
    const { db } = fakeDb({ regulation_law_notices: [notice(80, { kind: "기관", agency: "식약처", title: "식품의 기준 및 규격 행정예고", ends_on: "2026-12-30" })] });
    const r = await loadMissedNotices(db, { now: NOW, floorId: 99, last: { ...last, noticeUpToId: 79 } });
    expect(r.notices[0]).toMatchObject({ kind: "행정", title: "식품의 기준 및 규격 행정예고 (식약처)", endsOn: "2026-12-30" });
  });
  it("묶음 기록 note 의 메일 예고 줄 번호", () => {
    const note = checkRunNote({ steps: [], totalSeconds: 1, mailNote: "알림 없음(변경 내역 없음)", mailedUpTo: 300, mailedNoticesUpTo: 55 });
    expect(note).toContain("메일 줄 ~300 / 메일 예고 줄 ~55");
    expect(mailedNoticesUpToOf(note)).toBe(55);
    expect(mailedUpToOf(note)).toBe(300);
  });
});

describe("113단계: 묶음 시간", () => {
  it("note 에 묶음 시간을 단계 시간 다음, 전체 앞에", () => {
    const note = checkRunNote({ steps: [{ name: "화학", seconds: 66 }], lanes: [{ name: "A 공공데이터포털", seconds: 90 }, { name: "B 국가법령정보", seconds: 40 }], totalSeconds: 91, mailNote: "", mailedUpTo: null });
    expect(note).toBe("단계 시간: 화학 66초 / 묶음 시간: A 공공데이터포털 90초 · B 국가법령정보 40초 / 전체 91초");
  });
});
