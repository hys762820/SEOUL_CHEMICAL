import { tmLabel, warnName, type SnowWarn } from "./engine";
import { STAGE_NAMES } from "./forecast";
import { esc, fillT, plain, type Settings } from "./settings";
import { KIND_NAME, type RecipientKind, type StageId } from "./types";

// 안내문 만들기 — 설정의 템플릿(제목·본문·마무리)을 유지하고 아래 줄만 자동으로 넣거나 뺀다.
//  - 대설 특보(발령): 본문 첫 줄 앞에 "기상청 대설주의보(경보)가 발령되었습니다 (MM.DD HH:MM 발표)."
//  - 정정(④) + 대설 특보 해제: "대설 특보가 해제되었습니다 (MM.DD HH:MM 발표)."로 시작
//  - 출처 줄: 모든 채널 끝에 "자료: 기상청 단기예보 MM.DD HH:MM 발표" (+ 특보 발표 시각)
//  - 예상 신적설: 팩스·메일 표에만 기상청 값 그대로 (문자·알림톡은 넣지 않음)
// 안내문 속 지역 이름은 시·도 이름("서울 지역")을 쓴다.

export type Message = {
  title: string;
  lines: string[];
  subject: string;
  regionName: string;
  kind: RecipientKind;
  stage: StageId;
  set: Settings;
  /** 강설 기간 문구 */
  period: string;
  /** 표의 예보 기간 (예: '수 오후 ~ 목 오전') */
  range: string | null;
  peak: number | null;
  /** 기상청 예상 신적설 글자 그대로 */
  sno: string | null;
  /** 출처 줄 */
  source: string;
  /** 'MM.DD HH:MM' 단기예보 발표 */
  issued: string;
  warn: SnowWarn | null;
};

export function message(o: {
  regionName: string;
  kind: RecipientKind;
  stage: StageId;
  set: Settings;
  period: string;
  startWord: string;
  range: string | null;
  peak: number | null;
  sno: string | null;
  issuedAt: string;
  /** 발령 중이거나(on) 해제된(off) 대설 특보 */
  warn: SnowWarn | null;
}): Message {
  const { set, stage } = o;
  const T = set.tpl[stage];
  const ctx: Record<string, string> = {
    지역: o.regionName,
    기간: o.period,
    시작: o.startWord,
    확률: o.peak !== null ? o.peak + "%" : "—",
    적설: o.sno ?? "기상청 값 없음",
  };
  ctx.제목 = fillT(T.t, ctx);
  const lines = fillT(T.b, ctx)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const w = o.warn;
  if (w?.status === "on" && stage !== 4) {
    lines.unshift(`기상청 ${warnName(w)}가 발령되었습니다 (${tmLabel(w.issuedAt)} 발표).`);
  }
  if (w?.status === "off" && stage === 4) lines.unshift(`대설 특보가 해제되었습니다 (${tmLabel(w.issuedAt)} 발표).`);
  const issued = tmLabel(o.issuedAt);
  const source = `자료: 기상청 단기예보 ${issued} 발표${w ? ` · ${w.status === "on" ? warnName(w) : "대설 특보 해제"} ${tmLabel(w.issuedAt)} 발표` : ""}`;
  return {
    title: ctx.제목,
    lines,
    subject: fillT(set.mailSubject, ctx),
    regionName: o.regionName,
    kind: o.kind,
    stage,
    set,
    period: o.period,
    range: o.range,
    peak: o.peak,
    sno: o.sno,
    source,
    issued,
    warn: w,
  };
}

export const bytes = (s: string) => [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);

export const smsText = (m: Message) =>
  `[Web발신]\n[서울케미칼] ${plain(m.title)}\n${m.lines.map(plain).join("\n")}\n\n재고·주문 문의 ${m.set.phone}\n${m.source}\n무료수신거부 ${m.set.optout}`;

export const mailPlain = (m: Message) =>
  `${plain(m.title)}\n\n${m.lines.map(plain).join("\n")}\n\n- 지역: ${m.regionName}\n- 예보 기간: ${m.range ?? "—"}\n- 강수확률: ${m.peak !== null ? "최대 " + m.peak + "%" : "—"}\n- 기상청 예상 신적설: ${m.sno ?? "—"}\n\n${plain(m.set.closing)}\n재고·주문 문의 ${m.set.phone}\n${m.set.company}\n${m.source}`;

/**
 * 메일 본문 — 메일 프로그램에서도 깨지지 않도록 표(table) + 인라인 스타일.
 * logo: 화면 미리보기는 이미지 주소, .eml 파일은 'cid:sclogo'(메일 안에 첨부한 로고).
 */
export function mailHTML(m: Message, logo: string) {
  const { set } = m;
  const em = (s: string) => esc(s).replace(/\*(.+?)\*/g, '<b style="color:#0E1A2B;border-bottom:2px solid #80AEE8">$1</b>');
  const row = (k: string, v: string) =>
    `<tr><td style="padding:9px 14px;color:#6B7A8D;width:110px;border-bottom:1px solid #E9EDF2">${k}</td><td style="padding:9px 14px;color:#0E1A2B;font-weight:600;border-bottom:1px solid #E9EDF2">${v}</td></tr>`;
  return `<div style="font-family:'Malgun Gothic','Apple SD Gothic Neo',Pretendard,sans-serif;background:#F3F5F8;padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #E1E6ED;border-radius:12px;border-collapse:separate;overflow:hidden">
<tr><td style="background:#ffffff;padding:16px 24px;border-bottom:3px solid #0A2342"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${logo ? `<td style="padding-right:10px;vertical-align:middle"><img src="${esc(logo)}" alt="서울케미칼" width="30" style="display:block;width:30px;height:auto;border:0"></td>` : ""}<td style="vertical-align:middle;font-size:16px;font-weight:800;color:#0E1A2B">서울케미칼 <span style="font-weight:500;font-size:12px;color:#6B7A8D;margin-left:4px">강설 알림</span></td></tr></table></td></tr>
<tr><td style="padding:26px 24px 6px">
<span style="display:inline-block;font-size:12px;font-weight:700;color:#2463C8;background:#EAF1FC;padding:3px 10px;border-radius:999px">${esc(m.regionName)} 지역 · ${esc(KIND_NAME[m.kind])} · ${esc(STAGE_NAMES[m.stage])}</span>
<h1 style="font-size:21px;line-height:1.4;margin:12px 0 14px;color:#0E1A2B">${esc(m.title)}</h1>
${m.lines.map((l) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.75;color:#34445A">${em(l)}</p>`).join("")}
</td></tr>
<tr><td style="padding:10px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;background:#F6F8FA;border-radius:10px">
${row("지역", esc(m.regionName))}${row("예보 기간", esc(m.range ?? "—"))}${row("강수확률", m.peak !== null ? `최대 ${m.peak}%` : "—")}${row("기상청 예상 신적설", esc(m.sno ?? "—"))}
</table></td></tr>
<tr><td style="padding:14px 24px 26px">${set.closing ? `<p style="margin:0 0 14px;font-size:14px;color:#34445A">${em(set.closing)}</p>` : ""}
<span style="display:inline-block;background:#2463C8;color:#ffffff;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px">재고·주문 문의 ${esc(set.phone)}</span></td></tr>
<tr><td style="padding:14px 24px;background:#F6F8FA;font-size:11.5px;line-height:1.6;color:#6B7A8D">${esc(set.company)} · ${esc(set.sender)}<br>${esc(m.source)}<br>본 메일은 기상청 강설 예보에 따라 발송되었습니다. 수신을 원치 않으시면 회신으로 알려 주세요.</td></tr>
</table></div>`;
}
