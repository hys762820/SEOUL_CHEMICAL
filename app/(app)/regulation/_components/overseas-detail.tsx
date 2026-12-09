import type { OverseasRow } from "../_lib/overseas-screen";
import { BodyMatchInfo } from "./body-match-info";
import { RelatedList } from "./change-item";
import { EffectiveMultiInfo } from "./effective-multi-info";
import { InfoTip } from "./info-tip";
import { DateBoxes, DetailSection, DetailSource, DetailTags, DetailTitle } from "./master-detail";
import { OverseasLicense } from "./site-sources";
import { dotDate } from "./view";
import { bodyMentions, isHs6Only } from "../_lib/match-labels";
import type { OverseasSort, ViewState } from "./view";

// 해외 규제 고른 문서의 오른쪽 상세(2026-12-05 왼쪽 표 + 오른쪽 상세). 예전 한 줄에 있던 것을 모두 옮겼다:
// 태그 줄(나라 · 문서 종류 + 시행 예정 D-N · 새 문서) → 번역 제목 · 원문 제목 · 원문 링크(AI 번역 안내는 맨 아래 출처 줄에만) → 발행 기관(문서 번호·처음 제정)
// → 날짜 상자(공포(또는 개정·공개) / 시행 + 여러 시행일 (i) · 소급) → 관련 품목(확인 필요 (i), 본문에서 찾은 곳 (i), 인도 QCO (i)) → KOTRA 원문 요약 → 그 나라 출처·라이선스.
// 우리가 요약하지 않는다(번역 제목은 저장된 AI 번역, 요약은 KOTRA 원문 그대로).

/** 원문 제목의 언어(화면 읽기 프로그램용 lang) */
export const COUNTRY_LANG: Record<string, string> = { CN: "zh", VN: "vi", JP: "ja", AU: "en", US: "en", GB: "en", AT: "de", SE: "sv", IN: "en", EU: "en", CA: "en", TW: "zh-Hant" };

/** 인도 QCO 줄의 관련 품목 (i)(2026-12-04). 예외 조항은 PDF 를 봐야 해서 단정하지 않는다 */
const INDIA_QCO_NOTE =
  "인도에서 팔리는 제품에 인도 표준(BIS) 인증을 의무로 거는 명령입니다. 한국으로 수입하는 물건에 바로 적용되는 규제는 아닙니다.";

/** 문서 종류 짧은 이름: "공고 (Notice)" → "공고". KOTRA "KOTRA 동향(참고)"는 자르지 않는다. 종류가 없으면 null */
export function kindShort(r: Pick<OverseasRow, "kindLabel" | "isKotra">): string | null {
  // 끝의 "(원문 종류)"만 뗀다(영문이 든 괄호). "의견수렴(마감)" 같은 한국어 괄호는 둔다(2026-12-07)
  return r.kindLabel === "종류 없음" ? null : r.isKotra ? r.kindLabel : r.kindLabel.replace(/\s*\([^()]*[A-Za-z][^()]*\)\s*$/, "");
}

/** 시행 예정이면 D-N(관련 법령 탭과 같은 모양): 30일 안 채운 남색, 그 뒤 하늘색 테두리. 오늘이거나 지났으면 없음 */
const SOON_DAYS = 30;
export function EffectiveBadge({ day, today }: { day: string; today: string }) {
  const dDay = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (!(dDay > 0)) return null;
  const base = "inline-block w-fit rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";
  return dDay <= SOON_DAYS ? <span className={`${base} bg-brand-navy text-white`}>D-{dDay}</span> : <span className={`${base} border border-brand-sky text-brand-sky`}>D-{dDay}</span>;
}

/**
 * 목록 날짜 칸(2026-12-05: 날짜 칸 = 정렬 기준 날짜). 앞에 작은 글자로 어떤 날짜인지.
 * 공포일 정렬(pub·pub_old): 공포일(KOTRA 는 "공개", 캐나다·대만 법령 개정 줄은 "개정"). 시행일 정렬(eff·eff_old): 시행일. 없으면 "-".
 */
export function overseasDate(r: OverseasRow, sort: OverseasSort): { label: string; value: string } {
  if (sort === "eff" || sort === "eff_old") return { label: "시행", value: dotDate(r.effectiveOn) };
  return { label: r.isKotra ? "공개" : r.dateBasis === "개정일" ? "개정" : "공포", value: dotDate(r.publishedOn) };
}

export function OverseasDetail({
  r,
  today,
  view,
  nameOf,
  auAccessedOn,
}: {
  r: OverseasRow;
  today: string;
  view: ViewState;
  nameOf: Map<number, string>;
  auAccessedOn: string; // 호주 CC BY 표기 날짜
}) {
  // EU(2026-12-04): 시행일이 공포일보다 앞선 문서(소급 적용)는 "(소급)", 상태 배지 없음
  const retro = r.source === "eu-cellar" && Boolean(r.effectiveOn && r.publishedOn && r.effectiveOn < r.publishedOn);
  const lang = r.titleKo || r.isKotra || r.source === "eu-a2m" || r.source === "us-itc" ? "ko" : COUNTRY_LANG[r.country];
  const kind = kindShort(r);
  const boxes = r.isKotra
    ? [{ label: "공개", value: dotDate(r.publishedOn) }]
    : [
        {
          label: r.dateBasis === "개정일" ? "개정" : "공포",
          value: (
            <span className="inline-flex items-center">
              {dotDate(r.publishedOn)}
              {r.dateNote && <InfoTip label={r.dateBasis ?? "공포일"} text={r.dateNote} />}
            </span>
          ),
        },
        {
          label: "시행",
          value: (
            <span className="inline-flex items-center">
              {dotDate(r.effectiveOn)}
              {retro && <span className="ml-1">(소급)</span>}
              {r.effectiveOn && r.effectiveMulti && <EffectiveMultiInfo source={r.effectiveSource} lang={COUNTRY_LANG[r.country]} />}
            </span>
          ),
          badge: r.effectiveOn && !retro ? <EffectiveBadge day={r.effectiveOn} today={today} /> : undefined,
        },
      ];
  const related = r.itemNos.length > 0 ? { all: false, reason: "", items: r.itemNos.map((no) => ({ no, nameKo: nameOf.get(no) ?? "", reason: "" })) } : null;

  return (
    <article className="text-[13.5px] text-ink">
      <DetailTags
        kind={r.countryKo}
        detail={kind ? <span title={r.kindLabel}>{kind}</span> : undefined}
        badges={r.isNew ? <span className="rounded bg-brand-navy px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-white">새 문서</span> : null}
      />
      <DetailTitle
        title={r.titleKo ?? r.title}
        lang={lang}
        links={[{ label: r.isKotra ? "첨부 보고서" : `${r.siteKo} 원문`, url: r.url }]}
        note={
          r.titleKo ? (
            <div className="mt-1 space-y-0.5">
              {/* AI 번역 안내는 화면 맨 아래 출처 줄에 있어 상세에서는 쓰지 않는다(2026-12-05) */}
              <p lang={COUNTRY_LANG[r.country]} className="text-[13px] break-words text-ink">
                <span className="mr-1.5 text-[12px] font-semibold text-muted">원문 제목</span>
                {r.title}
              </p>
            </div>
          ) : null
        }
      />
      <DetailSection title="발행 기관">
        <p>
          {r.issuer || r.siteKo}
          {r.docNumber && <span className="ml-2 text-muted">{r.source === "in-egazette" ? `관보 번호 ${r.docNumber}` : r.docNumber}</span>}
          {r.enactedOn && <span className="ml-2 text-muted">처음 제정 {dotDate(r.enactedOn)}</span>}
        </p>
        {/* 인도 관보(48단계): 관보마다 고정 주소가 없어 원문 링크는 관보 첫 화면 */}
        {r.source === "in-egazette" && r.docNumber && (
          <p className="mt-1 text-[12.5px] text-muted">원문은 관보 화면의 Search Gazette → Search by Gazette ID 에 관보 번호를 넣어 찾을 수 있습니다.</p>
        )}
      </DetailSection>
      <DateBoxes boxes={boxes} />
      <DetailSection title="관련 품목">
        {isHs6Only(r.matchedTerms) ? (
          // 70단계: 이름·CAS 없이 HS 코드로만 걸린 줄
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center">
              확인 필요
              <InfoTip
                label="HS 코드로만 걸림"
                text="이름이나 CAS 번호는 없고 HS 코드 앞 6자리만 우리 품목과 같습니다. 같은 6자리에 다른 물질도 들어 있을 수 있어 원문에서 품목을 확인해야 합니다. 아래는 HS 코드가 같은 우리 품목입니다."
              />
            </span>
            <RelatedList related={related} view={view} />
          </div>
        ) : r.itemNos.length === 0 && r.bodyMatch?.kind === "rule" ? (
          <p className="inline-flex items-center">
            확인 필요
            <BodyMatchInfo kind="rule" hits={r.bodyMatch.hits} lang={r.bodyMatch.lang} titleOnly={r.bodyMatch.titleOnly} />
          </p>
        ) : r.source === "tw-moj" && r.itemNos.length === 0 ? (
          // 대만 법령 개정(2026-12-05): 관련 품목은 附表 PDF 를 사람이 봐야 알 수 있다
          <p className="inline-flex items-center">
            확인 필요
            <InfoTip label="대만 법령" text="관련 품목은 법령의 附表(첨부 PDF)를 직접 확인해야 알 수 있습니다." />
          </p>
        ) : r.isReference ? (
          <p className="inline-flex items-center">
            없음(참고 동향)
            <InfoTip label="참고 동향" text={`KOTRA 무역관의 동향 글입니다(법령 원문이 아닙니다).${r.matchedTerms.length ? ` 걸린 단어: ${r.matchedTerms.join(", ")}` : ""}`} />
          </p>
        ) : (
          <div className="flex flex-wrap items-start gap-1">
            <RelatedList related={related} view={view} />
            {r.bodyMatch?.kind === "name" && <BodyMatchInfo kind="name" hits={r.bodyMatch.hits} />}
            {r.source === "in-dcpc" && <InfoTip label="인도 품질관리명령" text={INDIA_QCO_NOTE} />}
            {/* 70단계: 제목에는 없고 본문에서 찾은 품목 이름(EU) */}
            {bodyMentions(r.matchedTerms).length > 0 && (
              <p className="basis-full text-[12.5px] text-muted">제목에는 없고 본문에서 찾음: {bodyMentions(r.matchedTerms).join(", ")}</p>
            )}
          </div>
        )}
      </DetailSection>
      {r.isKotra && r.summary && (
        <DetailSection title="원문 요약(KOTRA)">
          <p className="text-[13px] leading-relaxed whitespace-pre-line">{r.summary}</p>
        </DetailSection>
      )}
      <DetailSource>
        <OverseasLicense source={r.source} auAccessedOn={auAccessedOn} />
      </DetailSource>
    </article>
  );
}
