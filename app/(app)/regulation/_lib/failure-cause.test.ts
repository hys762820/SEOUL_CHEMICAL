// 수집 장애 알림: 원인 나누기·문구·베트남 다른 출처 확인(2026-12-13). 오류 글은 어댑터가 남기는 모양 그대로.
import { describe, expect, it } from "vitest";
import { buildRegulationAlert } from "./alert";
import { causeOf, causeOfLine, failureNotice, groupNotices, safeItem } from "./failure-cause";
import { alertingStreaks, failureStreaks, type RunRecord } from "./failure-streak";

const run = (site: string, day: string, error: string | null = null): RunRecord => ({
  source: `regulation-overseas-${site}`,
  startedAt: `${day}T06:38:00+09:00`,
  success: error == null,
  error,
});
const VBPL_403 = "사이트맵: HTTP 403: vbpl.vn 이 요청을 막음, 오늘은 멈춤";
const DAYS = ["2026-12-11", "2026-12-12", "2026-12-13"];
const vbpl = DAYS.map((d) => run("vn-vbpl", d, VBPL_403));
const ok = (site: string) => DAYS.map((d) => run(site, d));

describe("오류 글 → 원인", () => {
  it.each([
    [VBPL_403, "blocked"],
    ["캐나다 법령 사이트가 요청을 막음(HTTP 403: 사이트가 요청을 막음, 이 사이트는 오늘 멈춤)", "blocked"],
    ["HTTP 412: NITE-CHRIP 이 요청을 막음, 오늘은 멈춤", "blocked"],
    ["사람 확인 화면: 이 사이트는 오늘 멈춤", "blocked"],
    ["관보 API HTTP 403: Forbidden", "access"],
    ["HTTP 412", "access"],
    ["HTTP 429: 사이트가 요청을 막음, 이 사이트는 오늘 멈춤", "rate"],
    ["세관장확인 오류 (HTTP 200, https://x): SERVICE ERROR / LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR (코드 22)", "rate"],
    ["HTTP 503: 사이트가 요청을 막음, 이 사이트는 오늘 멈춤", "refused"],
    ["3번 시도 모두 실패: HTTP 502", "server"],
    ["시간 초과(출처 상한 60초), 다음 날 다시", "timeout"],
    ["The operation was aborted due to timeout", "timeout"],
    ["세관장확인 오류 (HTTP 200, https://x?serviceKey=***): SERVICE ERROR / SERVICE_KEY_IS_NOT_REGISTERED_ERROR (코드 30)", "auth"],
    ["등록된 IP 가 아님(신청할 때 등록한 IP 에서만 받을 수 있음)", "auth"],
    ["새 소식 목록을 찾지 못함(화면 모양이 바뀌었을 수 있음)", "format"],
    ["인도 목록 표가 없는 화면(사람 확인 화면일 수 있음): 이 사이트만 멈춤", "format"],
    ["KOTRA API 오류 -: 응답 모양이 다름", "format"],
    ["관보 API 오류 10: NO_CONTENTS", "other"],
    ["HTTP 404", "other"],
  ])("%s → %s", (line, cause) => expect(causeOfLine(line)).toBe(cause));

  it("품목마다 원인이 다르면 그 품목 줄로, 주소의 serviceKey 글자는 인증 오류로 보지 않는다", () => {
    const e = "2827200000: 세관장확인 오류 (HTTP 500, https://x?serviceKey=***): -\n2835240000: 시간 초과";
    expect(causeOf(e, "2827200000")).toBe("server");
    expect(causeOf(e, "2835240000")).toBe("timeout");
    expect(causeOf(null)).toBe("other");
  });
});

describe("베트남 국가 법률 DB 알림", () => {
  const notice = (records: RunRecord[]) => failureNotice(alertingStreaks(records)[0]);

  it("접근 제한 제목과 효력·시행일 영향, 두 공식 출처가 정상이면 신규 법령 문장까지", () => {
    expect(notice([...vbpl, ...ok("vn-congbao"), ...ok("vn-vanban")])).toEqual({
      title: "해외 규제 · 베트남 국가 법률 DB 접근 제한",
      lines: [
        "사이트에서 자동 수집 요청을 제한하고 있습니다.",
        "기존 법령의 효력 및 시행일 변경 확인이 지연될 수 있습니다.",
        "신규 법령은 다른 공식 출처에서 정상 수집하고 있습니다.",
      ],
    });
  });

  it("다른 출처가 실패했거나, 기록이 없거나, 오래됐으면 그 문장을 붙이지 않는다(초안 출처는 근거가 아님)", () => {
    const has = (r: RunRecord[]) => notice(r).lines.some((l) => l.startsWith("신규 법령"));
    expect(has(vbpl)).toBe(false);
    expect(has([...vbpl, ...ok("vn-congbao"), ...ok("vn-chinhphu-draft")])).toBe(false);
    expect(has([...vbpl, ...ok("vn-congbao"), ...ok("vn-vanban").slice(0, 2)])).toBe(false);
    expect(has([...vbpl, ...ok("vn-congbao"), ...ok("vn-vanban").slice(0, 2), run("vn-vanban", DAYS[2], "HTTP 403: 사이트가 요청을 막음")])).toBe(false);
  });

  it("다른 출처가 정상이어도 vbpl 실패는 그대로 세고, 3일 기준도 그대로", () => {
    const others = [...ok("vn-congbao"), ...ok("vn-vanban")];
    expect(failureStreaks([...vbpl, ...others])).toMatchObject([{ source: "regulation-overseas-vn-vbpl", days: 3, firstDay: DAYS[0], lastDay: DAYS[2] }]);
    expect(alertingStreaks([...vbpl.slice(1), ...others])).toEqual([]);
  });
});

describe("민감정보", () => {
  it("오류 글에 주소·키·원문이 있어도 화면·메일로 가는 값에는 없다", () => {
    const secret = "KEY-1234-SECRET";
    const runs = DAYS.flatMap((d) => [
      run("jp-customs", d, `HTTP 403: https://example.invalid/api?serviceKey=${secret} Forbidden <html>`),
      { source: "regulation-law", startedAt: `${d}T07:38:00+09:00`, success: false, error: `법령 API 오류 (OC=${secret}) HTTP 500: 응답 본문` },
    ]);
    const out = alertingStreaks(runs).map((st) => ({ label: st.label, item: safeItem(st.key), cause: st.cause, ...failureNotice(st, safeItem(st.key)) }));
    expect(out).toHaveLength(2);
    expect(JSON.stringify(out)).not.toMatch(/SECRET|serviceKey|https?:|OC=|HTTP|html|Forbidden|본문/i);
  });

  it("품목·법령 이름은 그대로 쓴다", () => {
    for (const k of ["2827200000", "7722-64-7", "약사법 시행규칙", "할당관세 규정 별표", "식약처"]) expect(safeItem(k)).toBe(k);
  });
});

describe("알림 문구", () => {
  it("인증 오류가 아니면 키 이야기를 하지 않는다", () => {
    for (const cause of ["blocked", "rate", "refused", "server", "timeout", "format", "other"] as const) {
      const n = failureNotice({ source: "x", label: "출처", cause, backupOk: false });
      expect([n.title, ...n.lines].join(" ")).not.toMatch(/키|주소가 바뀌/);
    }
  });

  it("같은 까닭은 묶어 설명을 한 번만", () => {
    const f = (item: string, cause: "timeout" | "auth") => failureNotice({ source: "regulation-customs", label: "세관장확인(관세청)", cause, backupOk: false }, item);
    const g = groupNotices([f("1. 가", "timeout"), f("2. 나", "timeout"), f("3. 다", "auth")]);
    expect(g.map((x) => x.items.length)).toEqual([2, 1]);
    expect(g[0].items[0].title).toBe("세관장확인(관세청) · 1. 가 응답 지연");
  });

  it("알림 메일도 같은 문구(글자·HTML), 날 수와 처음 실패한 날은 그대로", () => {
    const st = alertingStreaks([...vbpl, ...ok("vn-congbao"), ...ok("vn-vanban")])[0];
    const mail = buildRegulationAlert({
      changes: [{ item_no: 2, name_ko: "염화칼슘", source: "A", key: "10043-52-4", field: "위험물 종류", before_value: "가", after_value: "나", change_type: "값 변경", detected_at: "2026-12-13T07:30:00+09:00" } as never],
      failures: [{ ...failureNotice(st), days: st.days, firstDay: st.firstDay }],
      date: DAYS[2],
      to: ["test@example.invalid"],
    });
    for (const body of [mail!.text, mail!.html]) {
      expect(body).toContain("해외 규제 · 베트남 국가 법률 DB 접근 제한 (3일째, 처음 실패 2026-12-11)");
      expect(body).toContain("신규 법령은 다른 공식 출처에서 정상 수집하고 있습니다.");
      expect(body).not.toContain("키가 만료");
    }
  });
});
