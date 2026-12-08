// 규제 변경 알림 메일 만들기.
// 이번 실행에서 새로 생긴 변경 내역(regulation_changes 줄)으로 메일 하나를 만든다. 바뀐 게 없으면 null.
// 메일에는 변경 내역과 오래 불러오지 못한 출처(출처·품목 이름·처음 실패한 날)만 넣는다. 요청 주소, 키, DB 주소, 오류 원문은 넣지 않는다.
// 조회 실패는 매일 확인에서 FAILURE_STREAK_ALERT(3)번 이상 이어진 것만 넣는다(failure-streak.ts). 하루 이틀 실패는 넣지 않는다.

import { DESIGNATION_BROAD_FIELD, GAZETTE_BROAD_FIELD, isBroadChangeField } from "./chem-broad";
import type { EmailMessage } from "../_adapters/email";
import { lawPageUrl, lawVersionUrls } from "../_adapters/law-go-kr";
import type { Applies } from "./applicability";
import { CHANGE_WORD, LAW_CHANGE_WORD, SOURCE_INFO, parseLawVersionText, relatedItemsText } from "./change-words";
import type { LawItems } from "./change-words";
import { LAW_WATCH } from "./law-watch";
import { AD_GROUP_NAME, adLawKind } from "./antidumping-view";
import { GAZETTE_AD_FIELD, isGazetteField } from "./gazette-view";
import { BILL_PASSED_FIELD } from "./law-bills";
import { billPageUrl } from "../_adapters/assembly";
import { STREAK_HINT, streakSentence } from "./failure-streak";
import { diffLines, isLong, shorten } from "./line-diff";
import { hazmatKind, hazmatTitle } from "./hazmat-view";
import { revisionCauseText, type RevisionCause } from "./law-check";
import { designationBasisPair, designationVersionOf, isDesignationBasisField, isDesignationField } from "./designation-view";
import { HS_CODE_FIELD } from "./hs-check";
import type { Change, ChangeSource } from "./regulation-check";

/** 과거 이력 줄의 field 앞 표시(customs-history.ts·screen-data.ts 와 같다) */
const PAST_PREFIX = "[과거 이력] ";

/** 본문에서 묶는 순서(화면 정렬도 같다). 공통 적용은 확인 필요 다음. */
export const APPLIES_ORDER: readonly Applies[] = ["항상", "확인 필요", "공통 적용", "용도에 따라", "해당 없음(다른 물질)"];

/**
 * 새로 본 입법예고·행정예고(감시 법령에 걸린 것, 2026-12-04). "■ 법령 변경" 묶음 아래 "입법예고: <예고명> (의견 마감 YYYY-MM-DD)" 한 줄 + 원문.
 * 예고 취소는 넣지 않는다(부르는 쪽에서 뺀다). 우리가 요약하지 않는다(예고명·마감일·원문 링크만).
 */
export type AlertLawNotice = { kind: "입법" | "행정"; title: string; endsOn: string | null; url: string; lawName?: string };

/**
 * 새 해외 문서(53단계): 국내 확인(07:30) 메일에 그 전 24시간 동안 처음 본 해외 문서를 함께 넣는다(해외 확인 06:30 은 메일을 보내지 않는다).
 * country = 나라 이름, items = "5. 가성소다" 같은 품목 글자(없으면 빈 배열), title = 번역 제목(없으면 원문 제목), url = 원문
 */
export type AlertOverseasDoc = { country: string; items: string[]; title: string; kind: string; url: string };

/** 의견 마감까지 남은 날: "D-4" / "D-day" / "마감". 마감일이 없으면 빈 글자 */
function dDayText(endsOn: string | null, today: string): string {
  if (!endsOn) return "";
  const days = Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days > 0 ? `D-${days}` : days === 0 ? "D-day" : "마감";
}

/** 매일 확인에서 FAILURE_STREAK_ALERT번 이상 이어진 조회 실패(화면 팝업과 같은 것) */
export type AlertFailure = { label: string; itemLabel: string; days: number; firstDay: string };

/** 메일에 쓰는 출처 이름(change-words.ts 한 곳에서). 코드 안 이름 A·B·C는 메일에 쓰지 않는다. */
const SOURCE_LABEL: Record<ChangeSource, string> = {
  customs: SOURCE_INFO.customs.short,
  A: SOURCE_INFO.A.label,
  B: SOURCE_INFO.B.label,
  C: SOURCE_INFO.C.label,
  D: SOURCE_INFO.D.label,
  E: SOURCE_INFO.E.label,
  F: SOURCE_INFO.F.label,
  law: SOURCE_INFO.law.short,
};

/** REGULATION_ALERT_TO(쉼표로 여러 명)를 받는 사람 목록으로. 없으면 빈 목록. */
export function getAlertRecipients(): string[] {
  return (process.env.REGULATION_ALERT_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 서울 날짜 YYYY-MM-DD */
export function seoulDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function buildRegulationAlert(opts: {
  changes: Change[];
  failures: AlertFailure[];
  date: string; // YYYY-MM-DD
  to: string[];
  notices?: string[]; // 맨 아래에 붙일 안내 (HS 코드 확인 필요, 새 HS부호 파일 등)
  lawItems?: Map<string, LawItems>; // 법령 이름 → 관련 품목(law-items.ts). 있으면 법령 줄 아래 "관련 품목: …" 한 줄
  lawNotices?: AlertLawNotice[]; // 새 입법예고·행정예고(2026-12-04)
  overseasDocs?: AlertOverseasDoc[]; // 새 해외 문서(53단계, 그 전 24시간)
  /** 타법개정 판을 바뀌게 한 법령(53단계). 열쇠 = lawCauseKey(c). 없으면 "다른 법 개정에 따라 바뀜"만 */
  revisionCauses?: Map<string, RevisionCause | null>;
}): EmailMessage | null {
  const { failures, date, to } = opts;
  // 58단계: 화학 전반 줄(관보 화학 원료 공고·지정 고시 새 판 요약)은 DB 에만 두고 메일에 넣지 않는다
  const changes = opts.changes.filter((c) => !isBroadChangeField(c.field));
  const related = (c: Change) => {
    if (!opts.lawItems) return null;
    // 관보 무역위원회·덤핑 공고(37단계): 이름이 공고 제목이라 걸린 품목 번호로(덤핑방지관세 묶음의 품목 이름)
    if (c.field === GAZETTE_AD_FIELD && c.item_no != null) {
      const it = opts.lawItems.get(AD_GROUP_NAME)?.items.find((i) => i.no === c.item_no);
      return `관련 품목: ${it ? `${it.no}. ${it.nameKo}` : `${c.item_no}번`}`;
    }
    // 유해화학물질 지정 고시 줄(53단계): 그 줄의 품목(값 앞 "4. 인산 —")
    if (isDesignationField(c.field) && c.item_no != null) {
      const m = (c.after_value ?? c.before_value ?? "").match(/^(\d+\.\s*[^—]+?)\s*—/);
      return `관련 품목: ${m ? m[1] : `${c.item_no}번`}`;
    }
    return relatedItemsText(opts.lawItems.get(c.name_ko ?? ""));
  };
  const notices = opts.notices ?? [];
  const lawNotices = opts.lawNotices ?? [];
  const overseas = opts.overseasDocs ?? [];
  if (changes.length === 0 && lawNotices.length === 0 && overseas.length === 0) return null;
  // 예고 한 줄(53단계: 화면처럼 의견 마감 D-N, 아래 줄에 관련 품목)
  const noticeLine = (n: AlertLawNotice) => {
    const d = dDayText(n.endsOn, date);
    return `${n.kind}예고: ${n.title} (의견 마감 ${n.endsOn ?? "-"}${d ? ` · ${d}` : ""})`;
  };
  const noticeItems = (n: AlertLawNotice) => (n.lawName && opts.lawItems ? relatedItemsText(opts.lawItems.get(n.lawName)) : "");
  // 타법개정 판(53단계): 이유 원문 대신 "다른 법 개정에 따라 바뀜(○○법 제정)" + 그 법 원문
  const causeOf = (c: Change): { text: string; url: string | null } | null => {
    if (c.source !== "law" || !/^타법/.test(parseLawVersionText(c.after_value)?.revisionType ?? "")) return null;
    const cause = opts.revisionCauses?.get(lawCauseKey(c)) ?? null;
    return { text: revisionCauseText(cause), url: cause?.url ?? null };
  };
  const overseasLine = (d: AlertOverseasDoc) => `${d.country} · ${d.items.length ? d.items.join(", ") : "관련 품목 없음"} · ${d.kind ? `${d.kind} · ` : ""}${d.title}`;
  const lawCount = changes.filter((c) => c.source === "law").length;
  // "■ 법령 변경 (2건)", 예고가 있으면 "(2건 · 예고 1건)", 예고만이면 "(예고 1건)"
  const lawHead = `법령 변경 (${[lawCount ? `${lawCount}건` : "", lawNotices.length ? `예고 ${lawNotices.length}건` : ""].filter(Boolean).join(" · ")})`;

  const count = (a: Applies) => changes.filter((c) => c.applies === a).length;
  const needCheck = count("확인 필요");
  const referenceOnly = changes.length > 0 && lawNotices.length === 0 && changes.every((c) => c.applies === "해당 없음(다른 물질)");
  // 위험물 지정·해제(49단계): 제목 앞과 본문 맨 위 "■ 위험물 지정·해제" 묶음. 아래 품목 묶음에는 다시 넣지 않는다
  // 53단계: 위험물 종류 변경(국내)·해상 위험물 등급 변경도 같은 묶음
  const hazmat = changes.filter((c) => c.source !== "law" && hazmatKind(c.field, c.before_value, c.after_value));
  const hzCount = (d: string) => hazmat.filter((c) => hazmatKind(c.field, c.before_value, c.after_value) === d).length;
  const hzWords = [
    hzCount("지정") ? `위험물 지정 ${hzCount("지정")}건` : "",
    hzCount("해제") ? `위험물 해제 ${hzCount("해제")}건` : "",
    hzCount("종류 변경") ? `위험물 종류 변경 ${hzCount("종류 변경")}건` : "",
    hzCount("등급 변경") ? `해상 위험물 등급 변경 ${hzCount("등급 변경")}건` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const hzHead = `위험물 지정·해제·변경 (${hazmat.length}건)`;
  const hzLine = (c: Change) =>
    `${c.item_no != null ? `${c.item_no}. ${c.name_ko ?? ""}` : c.key} | ${hazmatTitle(c.field, c.before_value, c.after_value)} | ${c.before_value ?? ""} → ${c.after_value ?? ""}`;
  const subject =
    `[규제 알림] ${date} ` +
    (hzWords ? `${hzWords} · ` : "") +
    [
      changes.length ? `변경 ${changes.length}건` : "",
      lawNotices.length ? `입법·행정예고 ${lawNotices.length}건` : "",
      overseas.length ? `새 해외 문서 ${overseas.length}건` : "",
    ]
      .filter(Boolean)
      .join(" · ") +
    (needCheck > 0 ? ` (확인 필요 ${needCheck})` : "") +
    (referenceOnly ? " (참고)" : "");

  // 법령 개정은 품목이 아니라 따로 "■ 법령 변경" 묶음으로 보여 준다. 그 안은 해당 여부 묶음(■ 공통 적용 등) 순서.
  const lawChanges = changes.filter((c) => c.source === "law");
  const lawGroups = APPLIES_ORDER.map((a) => ({ applies: a, list: lawChanges.filter((c) => c.applies === a) })).filter(
    (g) => g.list.length > 0,
  );
  const itemChanges = changes.filter((c) => c.source !== "law" && !hazmat.includes(c));
  const groups = APPLIES_ORDER.map((a) => ({ applies: a, list: itemChanges.filter((c) => c.applies === a) })).filter(
    (g) => g.list.length > 0,
  );
  const failureLines = failures.map((f) => `${streakSentence(f.label, f.itemLabel, f.days)} (처음 실패 ${f.firstDay})`);

  // ---- 글자 본문 ----
  const text: string[] = [];
  text.push(`규제 변경 알림 (${date})`);
  if (changes.length > 0) {
    text.push(
      `변경 ${changes.length}건: ${APPLIES_ORDER.map((a) => `${a} ${count(a)}`).join(" / ")}` +
        (lawChanges.length ? ` (그중 법령 ${lawChanges.length}건)` : ""),
    );
  }
  if (lawNotices.length > 0) text.push(`새 입법·행정예고 ${lawNotices.length}건(아직 확정되지 않은 개정안, 의견 제출 기간 안내)`);
  if (overseas.length > 0) text.push(`새 해외 문서 ${overseas.length}건(지난 24시간 해외 확인에서 처음 본 문서)`);
  if (referenceOnly) text.push("우리 물질과 다른 물질에 대한 변경만 있어 참고로 보냅니다.");
  if (hazmat.length > 0) {
    text.push("");
    text.push(`■ ${hzHead}`);
    for (const c of hazmat) text.push(`- ${hzLine(c)}`);
  }
  for (const g of groups) {
    text.push("");
    text.push(`■ ${g.applies} (${g.list.length}건)`);
    for (const c of g.list) text.push(`- ${lineText(c)}`);
  }
  if (lawChanges.length > 0 || lawNotices.length > 0) {
    text.push("");
    text.push(`■ ${lawHead}`);
    for (const g of lawGroups) {
      text.push(`  ■ ${g.applies} (${g.list.length}건)`);
      for (const c of g.list) {
        text.push(`  - ${lawLineText(c)}`);
        const r = related(c);
        if (r) text.push(`    ${r}`);
        const why = causeOf(c);
        if (why) text.push(`    ${why.text}${why.url ? ` — 원문: ${why.url}` : ""}`);
        text.push(`    원문: ${lawLink(c)}`);
      }
    }
    for (const n of lawNotices) {
      text.push(`  - ${noticeLine(n)}`);
      const it = noticeItems(n);
      if (it) text.push(`    ${it}`);
      text.push(`    원문: ${n.url}`);
    }
  }
  if (overseas.length > 0) {
    text.push("");
    text.push(`■ 새 해외 문서 ${overseas.length}건`);
    for (const d of overseas) {
      text.push(`- ${overseasLine(d)}`);
      text.push(`    원문: ${d.url}`);
    }
  }
  if (failureLines.length > 0) {
    text.push("");
    text.push("■ 오래 불러오지 못한 출처");
    for (const f of failureLines) text.push(`- ${f}`);
    text.push(`  ${STREAK_HINT} 불러오지 못한 동안 이 출처의 기준은 그대로 둡니다.`);
  }
  if (notices.length > 0) {
    text.push("");
    text.push("■ 확인할 것");
    for (const n of notices) text.push(`- ${n}`);
  }
  text.push("");
  text.push("자세한 내용은 규제 화면(/regulation)에서 볼 수 있습니다.");

  // ---- HTML 본문 ----
  const html: string[] = [];
  html.push(`<h2>규제 변경 알림 (${esc(date)})</h2>`);
  if (changes.length > 0) {
    html.push(
      `<p>변경 ${changes.length}건: ${esc(APPLIES_ORDER.map((a) => `${a} ${count(a)}`).join(" / "))}` +
        (lawChanges.length ? ` (그중 법령 ${lawChanges.length}건)` : "") +
        "</p>",
    );
  }
  if (lawNotices.length > 0) html.push(`<p>새 입법·행정예고 ${lawNotices.length}건(아직 확정되지 않은 개정안, 의견 제출 기간 안내)</p>`);
  if (overseas.length > 0) html.push(`<p>새 해외 문서 ${overseas.length}건(지난 24시간 해외 확인에서 처음 본 문서)</p>`);
  if (referenceOnly) html.push("<p>우리 물질과 다른 물질에 대한 변경만 있어 참고로 보냅니다.</p>");
  if (hazmat.length > 0) {
    html.push(`<h3>${esc(hzHead)}</h3>`);
    html.push("<ul>");
    for (const c of hazmat) html.push(`<li><strong>${esc(hzLine(c))}</strong></li>`);
    html.push("</ul>");
  }
  for (const g of groups) {
    html.push(`<h3>${esc(g.applies)} (${g.list.length}건)</h3>`);
    html.push("<ul>");
    for (const c of g.list) html.push(`<li>${esc(lineText(c)).replace(/\n/g, "<br>")}</li>`);
    html.push("</ul>");
  }
  if (lawChanges.length > 0 || lawNotices.length > 0) {
    html.push(`<h3>${esc(lawHead)}</h3>`);
    for (const g of lawGroups) {
      html.push(`<h4>■ ${esc(g.applies)} (${g.list.length}건)</h4>`);
      html.push("<ul>");
      for (const c of g.list) {
        const url = lawLink(c);
        const r = related(c);
        const why = causeOf(c);
        const whyHtml = why ? `<br>${esc(why.text)}${why.url ? ` <a href="${esc(why.url)}">바뀌게 한 법령 원문</a>` : ""}` : "";
        html.push(`<li>${esc(lawLineText(c))}${r ? `<br>${esc(r)}` : ""}${whyHtml} <a href="${esc(url)}">원문 보기</a></li>`);
      }
      html.push("</ul>");
    }
    if (lawNotices.length > 0) {
      html.push("<ul>");
      for (const n of lawNotices) {
        const it = noticeItems(n);
        html.push(`<li>${esc(noticeLine(n))}${it ? `<br>${esc(it)}` : ""} <a href="${esc(n.url)}">원문 보기</a></li>`);
      }
      html.push("</ul>");
    }
  }
  if (overseas.length > 0) {
    html.push(`<h3>새 해외 문서 ${overseas.length}건</h3>`);
    html.push("<ul>");
    for (const d of overseas) html.push(`<li>${esc(overseasLine(d))} <a href="${esc(d.url)}">원문 보기</a></li>`);
    html.push("</ul>");
  }
  if (failureLines.length > 0) {
    html.push("<h3>오래 불러오지 못한 출처</h3>");
    html.push("<ul>");
    for (const f of failureLines) html.push(`<li>${esc(f)}</li>`);
    html.push("</ul>");
    html.push(`<p>${esc(STREAK_HINT)} 불러오지 못한 동안 이 출처의 기준은 그대로 둡니다.</p>`);
  }
  if (notices.length > 0) {
    html.push("<h3>확인할 것</h3>");
    html.push("<ul>");
    for (const n of notices) html.push(`<li>${esc(n)}</li>`);
    html.push("</ul>");
  }
  html.push("<p>자세한 내용은 규제 화면(/regulation)에서 볼 수 있습니다.</p>");

  return { to, subject, text: text.join("\n"), html: html.join("\n") };
}

/** 타법개정 원인 지도(revisionCauses)의 열쇠: 법령 이름 | 바뀐 뒤 판 글자 */
export function lawCauseKey(c: Pick<Change, "name_ko" | "after_value">): string {
  return `${c.name_ko ?? ""}|${c.after_value ?? ""}`;
}

/** " | 개정 YYYY-MM-DD / 시행 YYYY-MM-DD" (있는 것만) */
function datesText(c: Change): string {
  const parts = [c.revised_on ? `개정 ${c.revised_on}` : "", c.effective_on ? `시행 ${c.effective_on}` : ""].filter(Boolean);
  return parts.length ? ` | ${parts.join(" / ")}` : "";
}

/**
 * 한 줄: 품목 번호·품명 | 출처 | 종류 | 무엇이 무엇으로 | 개정·시행
 * 긴 값(120자 넘음): 값 변경은 줄 단위로 비교해 빠진 줄·추가된 줄만, 추가·삭제는 앞 120자 + "…" (line-diff.ts, 화면과 같은 함수)
 */
function lineText(c: Change): string {
  const who = c.item_no != null ? `${c.item_no}. ${c.name_ko ?? ""}` : c.key;
  const field = c.field.startsWith(PAST_PREFIX) ? c.field.slice(PAST_PREFIX.length) : c.field;
  // HS 코드 변경 줄(53단계): 품목 | HS 코드 변경 | 지난 코드 → 없어짐·나뉨
  if (c.field === HS_CODE_FIELD) return `${who} | HS 코드 변경 | ${c.before_value ?? ""} → ${c.after_value ?? ""}`;
  const head = `${who} | ${SOURCE_LABEL[c.source]} | ${CHANGE_WORD[c.change_type]}`;
  if (c.change_type === "값 변경") {
    if (isLong(c.before_value, c.after_value)) {
      const d = diffLines(c.before_value ?? "", c.after_value ?? "");
      const body = [...d.removed.map((l) => `    (빠짐) ${l}`), ...d.added.map((l) => `    (추가) ${l}`)];
      return [`${head} | ${field}: 빠짐 ${d.removed.length}줄 / 추가 ${d.added.length}줄${datesText(c)}`, ...body].join("\n");
    }
    return `${head} | ${field}: ${c.before_value ?? ""} → ${c.after_value ?? ""}${datesText(c)}`;
  }
  const raw = (c.change_type === "추가" ? c.after_value : c.before_value) ?? "";
  const value = isLong(raw) ? shorten(raw) : raw;
  // 세관장확인은 값 안에 줄 이름(법령/기관/서류)이 이미 들어 있다.
  const what = c.source === "customs" ? value : `${field}: ${value}`;
  return `${head} | ${what}${datesText(c)}`;
}

/** 법령 한 줄: 법령 이름 | 개정 | 해당 여부 | 전 판 → 지금 판 | 개정·시행 (시행 예정이면 표시) */
function lawLineText(c: Change): string {
  // 유해화학물질 지정 고시(50단계 3): 고시 이름 | 지정·해제 | 품목 — 내용 · 판
  if (isDesignationField(c.field)) {
    const upcoming = c.effective_on && c.effective_on > seoulDate(new Date()) ? " [시행 예정]" : "";
    // 73단계 기준(농도) 변경: 같은 묶음에 "품목 — 기준 변경: 인체급성유해성 25% → 10% · 판"
    if (isDesignationBasisField(c.field)) {
      const item = (c.after_value ?? "").match(/^(\d+\.\s*[^—]+?)\s*—/)?.[1] ?? "";
      const ver = (c.after_value ?? "").match(/· (제[\d-]+호, .*)$/)?.[1] ?? "";
      return `${c.name_ko ?? ""}${upcoming} | 우리 품목 기준 변경 | ${item} — 기준 변경: ${designationBasisPair(c.before_value, c.after_value)}${ver ? ` · ${ver}` : ""}`;
    }
    return `${c.name_ko ?? ""}${upcoming} | 우리 품목 ${c.change_type === "추가" ? "지정" : "지정 해제"} | ${c.after_value ?? c.before_value ?? ""}`;
  }
  // 관보 공고(37단계): 제목 원문 | 무역위원회·덤핑 공고(관보) | 발행기관 · 편집구분 · 발행일
  // 지정 고시 새 판 요약(58단계 화학 전반): 고시 이름 | 다른 물질 지정·해제 | "다른 물질 새로 지정 N종 · 해제 N종 · 판"
  if (c.field.endsWith(DESIGNATION_BROAD_FIELD)) return `${c.name_ko ?? ""} | 다른 물질 지정·해제 | ${c.after_value ?? ""}`;
  if (isGazetteField(c.field)) return `${c.name_ko ?? ""} | ${c.field === GAZETTE_AD_FIELD || c.field === GAZETTE_BROAD_FIELD ? "무역위원회·덤핑 공고(관보)" : "정정 공고(관보)"} | ${c.after_value ?? ""}`;
  const upcoming = (c.after_value ?? "").includes("(시행 예정)") ? " [시행 예정]" : "";
  // 덤핑방지관세(28단계): 신설은 "신설", 현행 목록에서 빠진 규칙은 "부과 종료"
  const word =
    c.field === "덤핑방지관세 신설"
      ? "덤핑방지관세 신설"
      : c.field === BILL_PASSED_FIELD
        ? "국회 본회의 가결" // 30단계: 이전 단계 → 의안명 | 제안자 | 본회의 결과 의결일(원문)
        : c.change_type === "삭제"
          ? "부과 종료(현행 목록에서 빠짐)"
          : LAW_CHANGE_WORD;
  return `${c.name_ko ?? c.key}${upcoming} | ${word} | 해당: ${c.applies} | ${c.before_value ?? ""} → ${c.after_value ?? ""}${datesText(c)}`;
}

/** 법령 줄의 원문 링크(국가법령정보센터 공개 주소, OC 없음). 판 번호를 읽지 못하면 지금 판 주소. */
function lawLink(c: Change): string {
  if (c.field === BILL_PASSED_FIELD) return billPageUrl(c.key); // 국회 법률안: 의안 상세
  if (isGazetteField(c.field)) return c.key; // 관보 공고(37단계): 관보 PDF 화면
  if (isDesignationField(c.field) || c.field.endsWith(DESIGNATION_BROAD_FIELD)) {
    // 지정 고시(50단계 3, 58단계 화학 전반 요약 줄 포함): 그 판의 행정규칙 화면
    const v = designationVersionOf(c.after_value ?? c.before_value);
    return v ? lawVersionUrls("admrul", c.name_ko ?? "", v.no, v.promulgatedOn).page : lawPageUrl("admrul", c.name_ko ?? "");
  }
  const name = c.name_ko ?? "";
  const kind = LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name); // 덤핑방지관세 규칙·고시(28단계)
  const p = parseLawVersionText(c.after_value);
  return p?.no && p.promulgatedOn ? lawVersionUrls(kind, name, p.no, p.promulgatedOn).page : lawPageUrl(kind, name);
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
