# 규제

담당 브랜치: `minjeong`

## 화면

- **2026-12-09(84단계) 공급망안정화법 + 매점매석·긴급수급조정 고시 감시**(migration 없음)
  - 감시 추가(`law-watch.ts`): 「경제안보를 위한 공급망 안정화 지원 기본법」(ID 014551)·시행령(014674), 공통 적용 "공급망 위기 때 정부가 수급조정·매점매석 금지 조치를 내리는 근거 법".
    고시 3개는 같은 이름 다른 ID 가 있어 행정규칙ID(lawKey)로 고른다: 석유화학 규정(98059, 공통 줄·관련 품목 없음, 별표에 우리 품목 없음),
    요소수·요소 고시(96549, 관련 품목 2. 요소, allowEnded: 적용시한이 지나 현행에 없으면 연혁 검색으로 마지막 판 — 실패 아님),
    관세청 통관·유통 고시(98921, 공통 줄 "매점매석 고시 대상 물품을 수입할 때 통관 단계에서 적용"). 세 고시는 검색어 "매점매석" 1번을 같이 쓴다.
    `AppliesNote.none` = 공통 적용이지만 품목을 정하지 않음("모든 품목"으로 펼치지 않음). `law-history.ts`도 lawKey 로 거른다.
  - 새 고시(`supply-watch.ts`): 매일 현행 검색 "매점매석"·"긴급수급조정"(요청 2번) → 처음 보는 ID = 변경 내역 "새 고시(매점매석·긴급수급조정)"(제목에 우리 품목 이름이 있으면 그 품목, 메일 1번 칸).
    첫날은 현행·연혁 ID 를 모두 기준으로만 저장(2026-12-09 기준 20개). 새 고시는 부칙(적용시한)·제2조·별표 hwpx 를 한 번 읽어 우리 품목을 적는다.
  - 적용시한: 판이 바뀐 감시 고시·새 고시만 부칙("적용시한 … 까지" / "시행된 날부터 N개월")으로 끝날(석유화학 2027-01-27, 요소 2026-10-31). 상태는 실행 기록 `regulation-supply` note.
    품목 상세 "수입할 때 필요한 것" 아래 "매점매석 금지 고시 「…」: 적용 끝남(2026-10-31)"(회색) / "… 까지 적용 중". 관련 법령 아래 한 줄도 "적용 끝남(…)" / "…까지 적용".
  - 석유화학 별표(hwpx, 명칭·MTI·HS 품목명·HS 10자리): 판이 바뀐 날만 앞 판·새 판 비교(우리 품목 추가·해제, field "매점매석·긴급수급조정 대상(별표)"). 못 열면 "고시 개정" 줄 + 원문 확인 안내.
  - 관보(`gazette.ts`): 제목에 매점매석·긴급수급조정·석유화학제품 원료등이 든 **공고**(편집구분 "고시"는 법령·키워드 감시와 겹쳐 뺌)를 메일 1번 칸에(추가 요청 0).
    2026년: 고시 18건(뺌), 공고 0건.
  - 주의: 품목 근거 글에 "…: 이름(" 모양을 쓰면 `ruleItemNames` 가 그 이름을 품목의 다른 이름으로 뽑는다("촉매제"가 요소 이름이 될 뻔함).
  - 올해 이력: 넣을 줄 9(법률 1 · 시행령 2 · 석유화학 1 · 요소 4 · 관세청 1) — 2026-12-09 담당자 승인으로 개발 DB 에 `--add-law` 저장.
  - 판 상태 배지: 적용시한이 지난 한시 고시는 "적용 끝남(날짜)"(회색, `law-groups.ts` LawStatus "ended", `screen-data.ts` LawRowView.endsOn). 시행일만 보고 "시행 중"이 되지 않게.
  - 요청: "매점매석" 현행 검색은 법령 확인 결과(`law-check.ts` searched)를 키워드 감시가 같이 써 하루 1번. 매일 늘어난 요청 = 공급망안정화법 1 · "매점매석" 1 ·
    "긴급수급조정" 1 · 요소 고시 연혁 1(효력이 끝난 동안) = 4번.

- **2026-12-09(83단계) 입법·행정예고를 전자관보에서도 받기**(IP 제한 없는 길, migration 없음, 추가 요청 0)
  - 까닭: 법제처 국민참여입법센터 API(`REGULATION_LAWMAKING_OC`)는 신청한 IP 에서만 응답해 운영 서버(Vercel)에서 못 받는다. 입법예고(행정절차법 제42조)·
    행정예고(제46조)는 관보에 "공고"로 실리고, 매일 받는 관보 목록(15109157, IP 제한 없음)에 이미 들어 있다.
  - 고르기(`gazette-notices.ts`): 제목 "○○부공고제YYYY-N호(…입법예고/행정예고)" → 괄호 안 예고명으로 감시 법령·고시(`matchNoticeLaw`), 덤핑방지관세는 품목 이름
    (`adNoticeMatcher`). 반각 꺾쇠 ｢｣ 도 지우게 `law-notices.ts norm` 을 고침(2026 감시 법령 예고 6건이 이것 때문에 안 걸렸음).
  - 저장: `regulation_law_notices` 에 notice_seq "관보:<관보 번호>", announce_type "관보", 마감일 빈칸(관보 목록 rvsnRsnMainCn 은 2026년 모두 빈칸), url = 관보 화면.
    같은 예고 = 부처 + 공고번호(법제처 줄 ministry + notice_no)가 같으면 넣지 않음. 정정 공고는 제목의 원래 공고번호 → 없으면 같은 법령 30일 안 가장 최근 예고에 붙임(새 줄 없음).
  - 법제처 API 가 응답하면 같은 부처·공고번호의 관보 줄을 법제처 값(마감일·상태·내용·일련번호·원문 주소)으로 채운다(`planNotices` fillGazette, "고침" — 새 예고가 아니라 메일 없음).
  - 매일 관보 범위: 마지막으로 성공한 관보 확인의 날 ~ 오늘(적어도 전날부터, `gazette.ts gazetteDailyRange`). 앞 날짜를 버리지 않고 1000건씩 쪽을 나눠(요청 사이 1.1초)
    다 받되 최대 60일. 60일을 넘게 쉬었으면 최근 60일만 받고 note 에 "빠진 기간 A~B" → 화면 안내 띠 "관보를 ○월 ○일부터 받지 못했습니다"(그 뒤 2주, `loadGazetteGap`).
    같은 관보·예고는 번호로 걸러 두 번 넣지 않음.
  - 개발 DB(2026-12-09, 담당자 승인): `--add-gazette-notices` 로 관보에만 있던 예고 6줄 저장.
  - 화면: 관보로만 받은 예고는 의견 마감 "원문 확인", 상태 "마감 원문 확인", 링크 "관보 원문", 출처 "전자관보(행정안전부)". 출처 펼침에 "입법예고·행정예고: 전자관보(행정안전부), 법제처 국민참여입법센터".
    "입법·행정예고는 아직 받지 못했습니다"는 법제처 예고 단계와 관보 단계 중 하나라도 성공했으면 띄우지 않음(`notice-screen.ts loadNoticeCheck`).
  - 메일: 새 예고는 같은 묶음("입법예고: …"), 마감일을 모르면 "(의견 마감 원문 확인)". 같은 예고가 법제처·관보 둘 다에 오면 한 줄.
  - 감시 고시(식품의 기준 및 규격·식품첨가물·세관장확인 고시 등)의 행정예고는 관보에 실리지 않음(2026년 0건) → 31단계 기관 누리집 게시판으로 계속 받는다.
  - 올해 이력 `load-history.mjs --list-gazette-notices`(dry-run) / `--add-gazette-notices`(저장, 승인 뒤). 2026-12-09 dry-run: 관보 "예고" 3,700건(요청 4번) → 걸림 47
    (입법 46 · 덤핑 행정 1) → 새로 6(대외무역법 시행령 2026-712·2026-422, 물류정책기본법 시행령 2026-681·시행규칙 2026-682·2026-19, 할당관세 규정 2026-106) ·
    이미 있음 39 · 정정 2(2026-447 → 2026-434, 2026-386 → 2026-372).

- **2026-12-09(82단계) 전략물자수출입고시 별표 비교(판이 바뀐 날만)**(migration 없음, 73단계 지정 고시와 같은 방식)
  - 읽는 별표(국가법령정보 행정규칙 본문 조회만, 무역안보관리원 자료는 쓰지 않음): 별표 1 색인 · 2 이중용도 · 2의2 상황허가 · 3 군용물자. 원본 hwpx(hwpx-lite)
    → 아니면 같은 별표 pdf(unpdf) → 아니면 못 읽음. 파일 받기 UA regulation-monitor/1.0, 2.2초 간격(`strategic-goods.ts`). 제37차(2025-12-31)는 원본이 hwpx 가 아니라 pdf 로 읽힘.
  - 표 모양: 별표 2·3 은 통제번호·품목명·CAS 칸이 따로 없는 문단. 별표 2 통제번호는 왼쪽 칸에만 있고 본문과 줄이 맞지 않아 **별표 1 색인**
    ("1C450.a.5 시아노겐 클로라이드(Cyanogen chloride)")에서 CAS·이름으로 찾는다. 색인을 못 읽으면 줄은 남기고 번호 자리 "번호 확인 못 함 · 원문 확인".
    별표 3 은 "ML8" 같은 머리 줄, 별표 2의2 는 7칸 표(HS code 칸 = HS 6자리 보조 근거).
  - 구분: 해당(CAS 또는 열거 줄 맨 앞 이름, 주석 밖, 해당 여부 "용도에 따라") / 조건부(주석 "주 N·Note·기술해설" 안, 특히 "적용되지 않는다·does not apply" 열거 → "확인 필요") /
    비해당(문장 속 낱말: 시험 조건 "3% sodium chloride", "Solidified with Urea", 일반 낱말 "요소" → 기록 안 함). 두 글자 국문 이름은 CAS·영문 같이 또는 열거 줄 맨 앞만.
    "주의: … 참조"는 주석 아님, "1A004.c는 …"처럼 번호 뒤에 글자가 붙은 문장은 통제번호 머리 아님, 줄바꿈으로 나뉜 주석 문장은 첫 줄까지 올라가 판단.
  - 매일(`run-check.ts` 법령 단계): 전략물자수출입고시 판이 바뀐 날만 새 판·앞 판 별표를 읽어 추가·해제·조건 변경 줄(field "전략물자 해당(전략물자수출입고시 별표)",
    key "별표 3 ML8", 값에 통제번호·해당/조건부). 별표 2·2의2·3 중 못 읽으면 "고시 개정" 줄 둘째 줄 "별표를 자동으로 확인하지 못했어요. 원문에서 우리 품목을 확인해 주세요."
    마지막으로 읽은 결과는 실행 기록 `regulation-strategic` note(JSON)에 — 판이 바뀐 날과 배포 뒤 처음 한 번(기준)만 읽음.
  - 품목 상세 "수입할 때 필요한 것" 아래 전략물자 한 줄(`strategic-view.ts strategicItemLine`): 마지막 결과(통제번호·해당/조건부·판 번호),
    결과가 없거나 못 읽은 판이면 11/26 수동 값(`STRATEGIC_MANUAL`, 못 읽은 판은 원문 확인 안내 + 원문 링크). 관련 품목(law-items.ts)도 같은 결과.
  - 따로 돌리기 `run-strategic-check.mjs`(기본 지금 판, `--history`, `--fake` 가짜 값 시험, `--write` 승인 뒤). 2026-12-09: 제37차 ↔ 제38차 우리 품목 둘 다
    "18. 질산칼륨 — 별표 3 ML8 · 조건부(주석)", 변경 0줄(11/26 수동 확인과 같음). 가짜(시아노겐 클로라이드 CAS 506-77-4): 별표 2 1C450.a.5 해당 · 1A004 조건부 · 별표 3 ML7 조건부.

- **2026-12-09(81단계) 감시 법령 추가: 물류정책기본법·시행령·시행규칙**(74단계와 같은 방식, migration 없음)
  - 국가법령정보: 법률 ID 000092(현행 2025-10-01 제21065호, 2026-09-22 공포 시행 예정 판 2개: 2027-03-23·2027-09-23), 시행령 ID 005666(2026-09-15 제36684호),
    시행규칙 ID 008739(2026-04-02 제01575호). 소관 국토교통부·해양수산부.
  - 시행규칙 제2조의2: 위험물질운송안전관리센터 감시 대상 = 위험물(10,000L 이상), 지정폐기물(10,000kg), 화학물질관리법 허가·제한·금지물질·유해화학물질(5,000kg),
    가연성가스(6,000kg)·독성가스(2,000kg) 운송차량. 2026-04-02 개정: 화학물질관리법 개정으로 유해화학물질에서 빠진 허가·제한·금지물질을 명시(범위 그대로 유지).
  - 해당 여부 "용도에 따라"(applicability.ts), 설명 "위험물·유해화학물질 품목을 일정량 이상 도로 운송할 때 적용"(law-watch.ts NOTES, 법률도 NOTES 를 쓰게 함).
  - 관련 품목: 새 목록 roadHazard(`law-items.ts loadChemLists`) = 위험물(C 제N류) 또는 유해화학물질(A 유독·사고대비·인체등유해성·제한·금지·허가물질 "해당",
    품목 상세와 같은 판정). DB 값을 매번 읽으므로 품목이 위험물·유해화학물질에 들고 나면 따라 바뀐다. 목록이 붙은 설명은 공통 적용이 아니어도 그 품목을 관련 품목으로 쓴다.
    2026-12-09: 4. 인산·5. 가성소다(인체등유해성물질), 12. 과탄산소다·16. 과망간산소다·20. 질산칼슘(위험물 제1류), 15. 과망간산칼륨(제1류 + 사고대비·인체등유해성),
    18. 질산칼륨(제1류 + 사고대비물질), 19. 글리세린(제4류) — 8개.
  - 올해 이력(`load-history.mjs --list-law --since=2026-01-01 --law=…`, dry-run): 넣을 줄 5(법률 2 · 시행령 2 · 시행규칙 1). 저장은 `--add-law`(담당자 승인 뒤).

- **2026-12-09(80단계) 사료검사기준 고시 감시 + [별표 5] 수입신고대상 사료의 품목 비교**(migration 없음, 새 source 값 없음, 79단계 조사 결과)
  - 감시 목록(`law-watch.ts` ADMIN_RULES)에 「사료검사기준」(농림축산식품부고시, 행정규칙ID 34757, 지금 판 제2026-98호 2026-10-26 발령·시행). 해당 여부 "용도에 따라"(applicability.ts).
  - 별표 5 읽기(`feed-inspection.ts`): 행정규칙 본문 조회의 별표 pdf(원본은 옛 hwp 라 못 읽음) → unpdf(저장소에 이미 있는 패키지) → HS 4자리 머리 + 칸 2·2·2(짧은 줄은 오른쪽 칸부터 바꿈)
    → 10자리. 우리 품목 hs6 = 표 HS 앞 6자리. 지금 판 85줄 중 10. 염화마그네슘(2827.31-0000 마그네슘 염화물)·11. 중아황산소다(2832.10-9000 기타 아황산염과 티오황산염).
  - 개정되면(run-check.ts 법령 단계, 할당관세 규정과 같은 자리) 앞 판·새 판 별표 5 비교: "고시 개정" 줄은 그대로 + 비교 줄(field "사료 수입신고 대상(사료검사기준 별표 5)",
    추가/삭제, item_no·key = HS 10자리, 용도에 따라). 별표를 못 열면 "고시 개정" 줄 둘째 줄에 원문 확인 안내(`feed-view.ts FEED_OPEN_FAIL_NOTE`, law-note.ts 가 둘째 줄로 봄).
  - 품목 상세 "수입할 때 필요한 것" 아래 한 줄(`law-items.ts feedImportNote`, 관련 품목 표 RULE_ITEMS 사료검사기준과 같은 값): "사료로 수입하면 사료 수입신고 대상(사료검사기준 별표 5: …)".
  - 따로 돌리기 `run-feed-check.mjs`(기본 지금 판, `--history --since=` 판마다 앞 판과 비교, `--write` 승인 뒤). 2026-12-09 dry-run: 올해 판 1개(2026-10-26)
    ↔ 앞 판 2023-11-20: 두 판 모두 우리 품목 2줄, 변경 0줄. 2019년 이전 판은 별표 pdf 링크가 없어 "열지 못함".

- **2026-12-09(78단계) 수입식품정보마루 3개 목록**(migration 없음, 새 source 값 없음 — 77단계와 같이 변경 내역 'law' 줄, field "통관단계 검사지시"·"수입식품 부적합"·"수입금지제품")
  - 목록(`_adapters/impfood/`): 검사지시 `/CFCII02F01/getCntntsList`, 수입금지 `/CFCII03F01/getCntntsList`(page·limit·cntntsView=list·searchCondition·searchInpText),
    부적합 `/CFCEE01F01`(srchClassCd=5 식품첨가물). 상세 `/CFCII02F02|CFCII03F02/getCntntsDetail?cntntsSn=`. 부적합은 상세 없이 카드 칸(제품명·품목명·제조국가·제조/수출회사·위반내역·부적합일자).
    robots.txt 없음(404), 공식 API 없음. 2026-12-09: 검사지시 1,429건(올해 181), 수입금지 56건(가장 최근 2022-01-10), 부적합 식품첨가물 4건.
  - 보는 칸만: 검사지시·수입금지 = 제목 + 상세의 "품목·대상제품·대상품목·검사대상·대상" 줄(본문 전체는 안 봄: 시험 방법 속 "황산" 등이 가짜로 걸림),
    부적합 = 제품명·품목명. 맞추기·추가한 날·겹침(77단계 공지·공고 포함)은 77단계 함수(`mfds-posts.ts itemHitsIn·loadKnown`).
  - 상세는 새 글만: 지난 성공 실행 기록(`regulation-impfood`) note 의 "마지막 번호 order=… ban=…"보다 큰 번호. 기록이 없으면 최근 7일 글. 부적합은 최근 60일.
  - 저장 한 줄(after_value): "통관단계 검사지시 · 등록 2024-03-19 · 제조국 프랑스 · 제조회사 NOVACARB"(부적합은 " · 위반 …"). 화면 무엇 칸·메일 1번 칸에 제조국·회사가 보인다.
    출처 표시 "식품의약품안전처 수입식품정보마루", 날짜 "등록".
  - 매일: 국내 확인(07:30, `run-check.ts runImpfoodStep`) 목록 4번 + 새 글 상세. 3일 연속 실패 알림.
  - 검증(`run-impfood-check.mjs --verify`, 2026-12-09): 품목 이름 41개로 검사지시 전체 기간 제목 검색 → 7건 중 2건 걸림(2024-03-19 프랑스산 탄산나트륨 → 8. 소다회,
    2021-03-25 중국산 염화칼슘 → 1. 염화칼슘), 스페인산 4건 빠짐. "독일산 제일인산칼슘"은 품목 목록에 제일인산칼슘이 없어 빠짐(4. 인산은 다른 물질 이름 속이라 안 걸림).
  - dry-run(2026-12-09): 매일 범위 요청 5번, 걸림 0. 올해 이력(`--year --details`, 요청 187번 520초): 검사지시 181건(상세 모두) · 수입금지 0 · 부적합 4, 걸림 0.

- **2026-12-09(77단계) 식약처 공지·공고·국외법령 RSS**(migration 없음, 새 source 값 없음 — 관보 공고와 같이 변경 내역 'law' 줄)
  - RSS: 공지 ntc0003 · 공고 ntc0004 · 국외법령 food0001(`_adapters/mfds-board/`). ntc0056·ntc0063 은 서비스 중단 화면이라 뺌. robots.txt 전체 허용(2026-12-09 확인).
    2026-12-09: 공지·공고 각 29건(약 2달 반·1달 반 치), 칸 title·link·content:encoded(본문 앞부분 39~876자)·pubDate·guid, description 칸 없음. 국외법령은 2020-05-18 베트남 법령집 글 2건뿐.
  - 고르기(`mfds-posts.ts`): 지금 품목 목록의 한글 이름(다른 이름 포함)·CAS·HS 6자리가 제목 또는 요약(content:encoded)에 든 글만(`item-mention.ts koItemMentions`, 70단계 규칙).
    규제 단어만 걸린 글은 안 가져옴. 추가 품목은 추가한 날 이후 글만. 법령 감시·입법/행정예고·식품첨가물공전과 제목(띄어쓰기 없이)이 같고 날짜 3일 안이면 넣지 않음.
  - 저장: 변경 내역 줄(글 하나·품목 하나마다, `mfds-view.ts`): field "식약처 공지"/"식약처 공고", name_ko 제목, key 원문 주소, revised_on 게시일, applies "확인 필요". 본문은 저장하지 않음.
    화면: 국내 변경 목록, 세부 "식품의약품안전처", 날짜 "게시", 원문 링크. 메일: 1번 칸(국내 변경). 국외법령은 탭을 정하기 전이라 고르기만(저장 안 함).
  - 매일: 국내 확인(07:30, `run-check.ts runMfdsStep`) RSS 3번, 게시일 최근 7일 글만. 실행 기록 `regulation-mfds`(3일 연속 실패 알림).
  - 따로 돌리기: `run-mfds-check.mjs`(기본 보기만, `--test-name=에탄올` 메모리 시험, `--history --since=2026-01-01` 공고 게시판 목록, `--write` 저장은 담당자 승인 뒤).
  - dry-run(2026-12-09): 공지 29 · 공고 29 · 국외법령 2, 품목 걸림 0, 겹침 0. 올해 공고 236건(요청 25번) 중 걸림 0.

- **2026-12-09(76-2b단계) HS 목록 파일 올리기 화면**(현재 적용 규제 탭 "HS 목록 파일" 접힌 칸, `_components/hs-upload-panel.tsx`)
  - 닫힘: 지금 판 한 줄(파일 수정일·줄 수·올린 날·올린 사람 이메일 앞부분 "홍길동@…", 처음 넣기 판은 올린 사람 없이). 관리자(`REGULATION_ADMIN_EMAILS`, 쉼표로 여러 주소)에게만 [새 파일 올리기]. 규칙은 `_lib/hs-admin.ts`
    (배포에서 로그인을 끈 동안 `AUTH_BYPASS_DEPLOY`은 누구도 못 올림, 로컬 `AUTH_BYPASS_DEV`는 시험용으로 허용).
  - 흐름: 공공데이터포털 받는 곳 링크 → 파일(.xlsx·.csv, 20MB) → 브라우저가 비공개 보관함 `regulation-hs-files`에 바로 올림 → [확인] 읽고 지금 판과 비교만
    (늘어난·없어진·이름 바뀐 번호, 우리 품목 번호 중 없어지는 것) → [저장] 1,000줄씩 넣으며 진행 표시 → 지금 판으로 옮김. 서버 동작 `_lib/hs-upload-actions.ts`, 규칙 `_lib/hs-upload.ts`.
  - 저장 막음: 종류 모름, 필요한 열 없음, 글자 깨짐, 줄 수가 지금보다 20% 넘게 적음, 지금 판과 같음. 우리 품목 번호가 없어지거나 주의가 있으면 "확인했습니다"를 눌러야 저장.
  - 실패하면 그 판은 failed + 넣던 줄 삭제(지금 판 그대로). 종류마다 지금 판 + 지난 판 2개만 남기고 오래된 판·보관함 파일은 지움.
  - CSV 읽기: UTF-8 은 엄격하게, 아니면 EUC-KR 로 읽되 못 읽은 글자가 1,000글자에 1개 미만일 때만 받음(`hs-file-read.ts`).
  - 새 파일 안내(띠·메일 "확인할 것")는 포털 받는 곳 링크와 "현재 적용 규제 탭 → HS 목록 파일에서 올려 주세요"로 바뀜(`banner-rules.ts HS_UPLOAD_HINT`).
    새 판을 올려 지금 판 원본 수정일이 포털 수정일과 같거나 더 새로우면 다음 매일 확인을 기다리지 않고 띠를 내림(`page.tsx stillNewer`).
  - `seed-hs-list.mjs`도 화면과 같은 넣기 함수(`hs-upload.ts`)를 씀.

- **2026-12-09(76-2a단계) HS부호·표준품명 목록을 DB 로**(migration `20261209023427_regulation_hs_list.sql`, 올리기 화면은 76-2b)
  - 표: `regulation_hs_list_versions`(판, 종류마다 지금 판 하나) · `regulation_hs_codes`(10자리) · `regulation_hs_std_names`. 판을 통째로 넣고 `regulation_hs_set_current`로
    지금 판만 옮긴다(넣다 실패하면 지난 판 그대로). 이름 찾기는 DB 함수 `regulation_hs_find_by_name`. 보관함 `regulation-hs-files`(76-2b 원본 파일).
  - 적용종료일·만료일로 거르지 않는다(지금 10자리는 모두 2026-12-31 종료, 새 파일은 2027-01-31 예정이라 1월은 지난 판을 그대로 씀).
  - 읽기: `hs-codes.ts loadHsList(db, items)`(우리 품목 앞 6자리 아래만), `hs-files.ts`(번호 하나·앞자리·있는지·이름 찾기만 묻고 전체를 읽지 않음).
    지금 판이 없거나 조회가 실패하면 저장소 JSON(비상용, 서버 기록 한 줄). JSON 3개는 운영에서 DB 로 잘 도는 것을 본 뒤 지운다.
  - 처음 넣기: `seed-hs-list.mjs`(기본 dry-run, `--write`). 원본 CSV(../regulation-output/hs/)가 있으면 그것으로(영문명·날짜 포함), 없으면 JSON. 다시 돌려도 같음.
    개발 DB(2026-12-09): HS부호 11,327줄(1.7초)·표준품명 3,750줄(0.6초, JSON 3,744줄 + 만료 6줄). 원본 파일 읽기 `hs-file-read.ts`(xlsx·CSV UTF-8·EUC-KR)는 76-2b 화면도 쓴다.
  - `update-hs-list.mjs`는 비상용 JSON 을 다시 만들 때만(오늘 날짜로 거르므로 2027-01-01 이후에는 쓰지 말 것).

- **2026-12-09(75단계) 알림 메일을 카드 4개 틀로, 줄마다 [자세히 보기]**(`_lib/alert.ts`, AI 를 쓰지 않고 DB 칸 값을 틀에 끼움)
  - 제목 "[규제 알림] 12월 9일 · <가장 중요한 한 줄> 외 N건"(지정 → 품목 직접 관련 법령 → HS → 국내 → 해외 → 예고 순으로 첫 줄).
  - 본문: 1. 국내 변경(+ 새 입법·행정예고) · 2. 위험물·유해화학물질 지정 · 3. HS 코드 변경 · 4. 새 해외 문서. 0건 칸도 "변경 0건". 한 줄은 한 칸에만,
    칸마다 앞 10줄 + "외 N건은 규제 화면에서 보기". 맨 위에 기준(오늘 아침 확인에서 새로 생긴 줄, 화면 카드는 최근 7일), 맨 아래 "공식 원문 기준이며 참고용입니다" + [규제 화면 열기].
  - [자세히 보기] = 그 줄의 구분·그날 하루로 좁힌 규제 화면 + ?sel=줄 번호(`viewHref`). 줄 번호는 저장 뒤 `run-check.ts`가 이번 실행에서 넣은 줄(시작할 때 가장 큰 번호보다 큰 줄)·
    예고(원문 주소)·해외 문서에서 읽는다. dry-run 은 번호가 없어 그 구분 목록으로.
  - 링크 앞부분: REGULATION_SITE_URL → VERCEL_PROJECT_PRODUCTION_URL(https://) → http://localhost:3000(터미널 경고). 로그인 전이면 로그인 뒤 그 링크로 돌아온다(proxy.ts ?next=).

- **2026-12-09(74단계) 감시 법령에 비료관리법·대외무역법 더함**(`law-watch.ts` LAWS, migration 없음)
  - 비료관리법(법·시행령·시행규칙): 해당 여부 "용도에 따라"(`applicability.ts`), 관련 품목은 「비료 공정규격 설정」 표를 같이 씀(`law-items.ts` RULE_ITEMS_SAME_AS).
  - 대외무역법(법·시행령, 시행규칙은 없음): 공통 적용 "모든 수출입에 적용(수출입 제한·승인 품목, 원산지 표시 등)".
  - 매일 요청 +4번쯤(법령 검색 +2, 국회 법률안 +2). 처음 실행은 새 법령 5개를 기준으로만 저장(개정으로 잡지 않음).
  - 고침(`law-bills.ts`): 표에 없던 법률안이 이미 본회의 가결이면 가결일이 최근 7일 안일 때만 새 가결로 본다. 감시 법령을 더할 때 지난 가결안(대외무역법 2026-03-31)이 오늘 변경으로 잡히지 않게.
  - 참고(넣지 않음): 행정규칙 「수출입공고」(산업통상부고시 제2026-100호, 2026-08-19, 첨부 hwpx 일부개정고시: HS·품목·수출입 요령 표, 우리 HS 6자리 0),
    「통합공고」(산업통상부고시 제2026-126호, 2026-10-30, 첨부 zip 개정고시안뿐).

- **2026-12-09(73단계) 유해화학물질 지정 고시 "기준(농도) 변경"**(`chem-designation.ts`·`designation-view.ts`, migration 없음)
  - 앞 판·새 판에 둘 다 있는데 비교용 기준 글자(`parseListing` basis)가 다르면 변경 내역 한 줄: change_type "값 변경", field "유해화학물질 기준 변경"
    (이력은 "[과거 이력] …"), before = "N. 품목 — 앞 기준"(판 없음), after = "N. 품목 — 새 기준 · 제…호, … 발령, … 시행", applies "항상".
  - basis: 인체등유해성물질 = 인체급성·인체만성·생태 함량 + 구분(고유번호 빼고). 제한물질·금지물질 = 명칭 칸(함량 조건 포함) + 제한내용/금지내용 칸
    (첨부 hwpx 머리줄 "고유번호 | 화학물질의 명칭 | 제한내용/금지내용"). 사고대비물질 = 명칭 칸(머리줄 "번호 | 사고대비물질[영문명 및 CAS]", 함량은 명칭 안 "…1% 이상 함유한 혼합물").
    전각·띄어쓰기는 한 모양으로 맞춰 비교. 고유번호만 바뀌면 아님.
  - 카드(위험물·유해화학물질 지정)·구분 거르기·시행 예정·품목 상세(가장 최근 판의 기준)·홈 다가오는 기한·메일("기준 변경: 인체급성유해성 25% → 10%")이 같이 따른다.
  - 고침: 지정 고시 줄 DB 거르기의 화학 전반 field("…(화학 전반)")가 괄호 때문에 PostgREST or 에서 오류였다(이력 불러오기는 같은 줄 검사가 비어 다시 넣을 뻔함). 큰따옴표로 감쌈(`fieldLike`).
  - 2026 이력 dry-run: 인체등유해성물질 판 2개 비교, 우리 품목 기준 변경 0(다른 물질 2종), 사고대비물질 판 1개 비교 0, 제한물질·금지물질 2026 판 없음 → 올해 우리 품목 기준 변경 없음.

- **2026-12-09(72단계) 알림 메일 실제 발송 연결**(`_adapters/email/real.ts`, 공용 `lib/adapters/sender/mail.ts`의 `mailEnv`·`sendMails`를 가져다 씀, migration 없음)
  - 실제 발송은 REAL_SEND_ENABLED=true와 SMTP_HOST·SMTP_PORT·SMTP_USER·SMTP_PASS·MAIL_FROM(공용 값, 기상·견적과 같음)이 있을 때만.
    둘 중 하나라도 없으면 모의 발송(REAL_SEND_ENABLED=true인데 SMTP 값이 없으면 "메일 설정(SMTP)이 없어 모의 발송" 경고).
  - 받는 사람마다 한 통씩(다른 주소가 서로 보이지 않음). 실패는 "메일 N통 실패"만 경고·기록에 남기고, 실패 원문은 터미널에만.
  - 기록 note: "알림 실제 발송 N건(받는 사람 M명, 실패 K통)"(실패 0이면 "실패" 없음). 모두 실패하면 보낸 것으로 치지 않지만 수집 기록은 성공 그대로.
  - dry-run(`--dry-run`)은 설정과 상관없이 늘 모의 발송(`run-check.ts` `getEmailAdapter(log, { forceMock: dryRun })`).
  - 실제 발송이 켜지면 품목 상세 알림 단추의 "현재 모의 발송" 글자가 저절로 사라진다(`isRealSendOn`).

- **2026-12-08(71단계) "현재 적용 규제" 탭 품목 상세 다시 그림**(화면만, DB 무변경. `_components/item-detail.tsx`·`item-glance.ts`)
  - 이름 줄(다른 이름 · CAS · HS 10자리) + 오른쪽 "최근 7일 변경 N건 ›" · 관련 법령 N개 보기 · 전체 변경 내역. 예전 정보 4칸 없앰(마지막 확인은 맨 아래 출처 줄, 용도 칸 뺌).
  - 지금 진행 중 띠(덤핑방지관세 · 관보 공고 · 해외 수입 조치·법령 줄, 있을 때만) → 한눈에 칸 5개(수입할 때 꼭 · 용도에 따라 · 유해화학물질 · 해상 운송 · 소방 위험물, 누르면 아래 묶음으로)
    → 수입할 때 필요한 것(언제 | 법령 | 할 일 | 기관 | 적용 시작, "식품용이면" 등) → 위험·유해성 | 안전보건 규제 → 식품첨가물로 쓸 때 기준 → 해외 문서 N건(최근 90일, page.tsx 읽기 1번).
  - 용도 질문·등록된 용도 줄은 이 탭에서 뺌(변경 내역 상세에는 그대로). 왼쪽 목록 줄 오른쪽 점 3개(수입요건 · 위험 · 반덤핑) + 범례.
  - 색: 남색 해당, 하늘 #367fa1 용도에 따라(공용 색 표에 없어 화면 파일에 값으로), 회색 해당 없음.

- **2026-12-08(70단계) 다른 물질 이름 속 품목 이름 빼기**(69단계 실제 데이터 검토에서 나온 것, migration 없음)
  - 일본 법령(`jp-egov/real.ts onlyPartialMatch`): 검색어 바로 앞이 가타카나이거나 한자 酸·化이면 다른 물질 이름의 일부("硝酸尿素" 질산요소, "塩化…").
    그 밖의 한자 꾸밈말(充塡·精製·粗·工業用·食品添加物 등)이 앞에 붙은 것은 우리 품목으로 건다("充塡グリセリン").
    바로 뒤가 脂肪酸·エステル·樹脂이면 다른 물질("グリセリン脂肪酸エステル"). "尿素水溶液"처럼 품목 자체를 뜻하는 말은 남긴다.
    69단계 조각 14건으로 확인: 화약류단속법시행규칙[尿素] 1건만 빠짐. 관세정률법 시행령[グリセリン]은 "充塡グリセリン"으로 남음(결과 `../regulation-output/70/`).
  - 한글 이름(`kotra-match.ts kotraNameHit`, KOTRA·관보·화학 전반 다시 맞추기가 함께 씀): 세 글자 이상 이름도 바로 앞에 한글이 붙으면 아님("니트로글리세린").
    단 꾸밈말 고체·액체·액상·정제·공업용·식품용·농업용이 앞에 붙으면 건다("고체수산화나트륨", 두 글자 이름도 "공업용요소").
    이름 안 띄어쓰기는 예전처럼 무시("과망간산 칼륨"). 저장된 해외 476줄·관보 12줄로 옛·새 규칙 비교(한글 이름 33개): 차이 0건.
  - 이미 저장된 줄은 매일 실행으로는 꺼지지 않는다(올해 이력 불러오기 때만 끔). 화약류단속법시행규칙 줄(id 8)은 2026-12-08 담당자 승인으로 끔.
  - 다른 이름(`law-items.ts KO_EXTRA_NAMES`, `overseas-names.ts` 2번 enAlt): 요소 "요소수"·"urea solution", 가성소다 "수산화나트륨액"(식품첨가물공전 밖 출처에도).
    "urea solution"처럼 같은 품목의 다른 이름을 단어로 품은 이름은 검색 요청에 쓰지 않는다(`searchTermsOf`, 요청 그대로). 제설용소금 소금 종류·초산칼륨 같은 이름은 넣지 않음.
- **2026-12-08(70단계) 본문 읽기·표시**(69단계 추천, migration 없음 — 걸린 말 칸과 기존 숨김(화학 전반)만, 규칙 `_lib/body-read.ts`·`match-labels.ts`)
  - EU(eu-cellar, 매일만): 품목 없이 규제 단어로만 걸린 **새** 문서만 CELLAR 본문 HTML 1번(하루 10건까지, `readEuBodies`). 품목(영어 이름 단어 전체·CAS)이 있으면
    품목 줄 + 걸린 말 "본문에 urea 언급"(상세 관련 품목 아래 "제목에는 없고 본문에서 찾음"), 없으면 숨김 + "본문 확인: 품목 없음". 못 읽으면(404 등) 그대로.
    CLP 부속서 VI(68단계)로 이미 품목·숨김이 정해진 문서는 대상 아님(겹치면 CLP 하나). 본문 하나 실패는 사이트 실패로 세지 않는다.
  - 베트남 전자관보: 부속표(상세 + DOCX)를 수출 단어 **또는** 제목 hóa chất·tiền chất 새 문서에서 연다. 부속표에서 CAS 도 찾는다. 품목이 없으면 숨김 + "본문 확인: 품목 없음".
    같은 번호의 vn-vanban 줄(단어로만 걸린 줄)은 그 결과로 품목 줄·숨김으로 고친다(`vanbanPatchFromAnnex`). 같은 번호가 전자관보에 없으면 그대로 "확인 필요".
  - HS 6자리만: 인도 관보·베트남 전자관보·(부속표로 고친) 베트남 법령문서에서 이름·CAS 없이 HS 로만 걸린 줄은 걸린 말 "HS 6자리만 일치",
    목록 관련 품목 칸 "확인 필요", 상세 "확인 필요 (i)" + HS 가 같은 우리 품목.
  - 국내 법령 감시: 개정이 나온 날 새 판의 제·개정 이유 1번(`run-check.ts` 법령 단계, 개정 1건당 +1) → "품목 직접 관련: ○○" / "법령 전체 개정".
    국내 표에는 걸린 말 칸이 없어 변경 내역 줄 after_value 둘째 줄에 적는다(`law-note.ts`, 화면은 떼어서 상세 위 작은 표시. 메일에는 둘째 줄 그대로).
    못 받으면 표시 없이 개정 기록만. 지난 개정 줄은 고치지 않는다.
  - 입법·행정예고: 저장된 예고 내용으로 화면에서 "품목 언급: ○○" / "품목 언급 없음"(`notice-screen.ts`, 요청 없음, 내용 없는 줄은 표시 없음).
  - 이름 바뀜 재매칭: 설정 화면에는 이름·별칭 저장 기능이 없어, 이름이 실제로 바뀌는 곳인 매일 해외 확인의 추가 품목 외국어 이름 다시 찾기
    (`refreshPendingNames`)에서 이름을 찾은 품목마다 broad-rematch(품목 추가 때와 같은 재매칭, 요청 없음)를 부른다.
  - 지난 2026 줄 dry-run(`../regulation-output/70/dry.mjs`, 요청 7번): EU 15건 중 품목 줄로 4 · 숨김으로 10 · 못 읽음 1(정정문 404),
    베트남 법령문서 12건 중 품목 줄로 3(24/2026/NĐ-CP 9품목, 28/2026/NĐ-CP 과망간산칼륨·개미산나트륨 HS 만 → 확인 필요, 36/2026/TT-BCT 질산칼륨) · 숨김으로 7 · 같은 번호 없음 2.
    KOTRA·관보·HS 6자리만 표시 변화 0. 카드 새 해외 문서 4 → 4, 2026 화면 줄 182 → 165. 저장은 `save.mjs --write`(담당자 승인 뒤).

- **2026-12-08(68단계) EU CLP 부속서 VI 개정 감시**(eu-cellar 안, migration 없음, 담당자 승인)
  - 까닭: EU 조화 분류는 CLP(Regulation (EC) No 1272/2008) 부속서 VI 표에 있고, 바꾸는 위임규정(ATP) 제목에는 물질 이름이 없어 제목 거르기로는 놓친다.
  - 매일(해외 확인 06:30): CLP 를 고치는 법령 목록 SPARQL 1번(관계 amends 32008R1272, 2020-01-01 이후, `eu-cellar/real.ts clpAmendments`).
    지난 성공 실행 기록 note "CLP 본 …"(`_lib/eu-clp.ts`)에 없는 CELEX 만 새 개정 → 그날만 본문 HTML 1번(`fetchActLines`, publications.europa.eu/resource/celex/…).
    첫날(기록 없음)은 지금 목록을 모두 "이미 본 것"으로 채우고 본문은 열지 않는다(2026-12-08 dry-run: 17건). 본문 받기가 실패한 CELEX 는 "본 것"에 넣지 않아 다음 날 다시 연다.
  - 맞추기(`clpAnnexHits`): 표 행만. CAS 그대로, 또는 칸을 ";"·"," 로 나눈 조각이 품목 영어 이름과 통째로 같을 때(foramsulfuron 이름 속 "…urea" 는 아님).
    걸리면 해외 규제 목록 EU 줄(걸린 말 "부속서 VI 과망간산칼륨(7722-64-7) 분류 변경"), 안 걸리면 화학 전반(DB 에만, 제목 "CLP" 단어로 잡힌 줄이어도 숨김).
  - "품목 분류 변경" 카드에는 넣지 않는다. 메일은 새 해외 문서 묶음으로. 통합본(약 28MB)은 받지 않는다. 올해 이력(--load-history)에서는 하지 않는다(2026 개정은 32026R2382 하나, 우리 품목 없음).
  - 표 밖 문장(삭제·정정 문장 등)에 우리 CAS 만 나오면 EU 줄에 "부속서 VI ○○(CAS) 언급 — 본문 확인 필요"(문장 뜻은 읽지 않으므로 사람이 확인). 표 행에서 걸린 품목은 겹쳐 넣지 않는다.
    표 밖 문장은 CAS 만 본다(이름은 보지 않음).
  - 2026-12-08 시험(../regulation-output/68-clp/): 2020~ CLP 개정 17건, 부속서 VI 를 고치는 11건 본문에 우리 품목 0건. 통합본 02008R1272-20270101 기준 우리 품목 7종 등재
    (염화칼슘 Eye Irrit. 2, 인산 Skin Corr. 1B, 가성소다 Skin Corr. 1A, 염화암모늄 Acute Tox. 4*·Eye Irrit. 2, 소다회 Eye Irrit. 2, 중아황산소다 Acute Tox. 4*, 과망간산칼륨 Ox. Sol. 2·Repr. 2·Acute Tox. 4*·Aquatic 1).

- **2026-12-08(65단계) 베트남 전자관보 수출 문서 부속표**(담당자 승인: 수출 쪽만, migration 없음)
  - 매일: 그날 RSS 새 문서 중 제목(성조 무시)에 xuất khẩu·thuế xuất khẩu·biểu thuế xuất khẩu·hạn ngạch xuất khẩu·cấm xuất khẩu·tạm ngừng xuất khẩu 가 있고
    제목에 품목이 없는 문서만 상세 1번 + 첨부 DOCX 1번(10MB 이하, `vn-congbao/real.ts fetchAnnexLines`). "nhập khẩu"(수입)만 있는 문서는 열지 않는다(회사는 베트남에서 사 오는 쪽).
    "새 문서" = 지난 성공 실행 기록(note)의 "전자관보 마지막 id N" 보다 큰 문서 번호(부속표 받기가 실패하면 그 값을 올리지 않아 다음 날 다시 연다). 올해 이력은 모두 연다.
  - DOCX 는 새 패키지 없이 메모리에서 zip → word/document.xml(경로가 역슬래시 "word\document.xml" 인 파일도 있음) → 표는 행마다 칸을 " | " 로(`parse.ts docxLines`). 저장·임시 파일 없음.
  - 맞추기(`_lib/vn-congbao.ts congbaoAnnexHits`): HS 8·6자리(점 있는/없는), 4자리는 칸이 4자리 숫자뿐일 때만. 베트남어 이름은 그 행 HS 칸 앞 4자리가 품목 HS 와 같거나 HS 칸이 없을 때만
    (다른 품목 설명 속 이름은 뺌). 걸리면 지금 베트남 줄로 저장, 걸린 말 "부속표 HS 2834.21.00"·"부속표 kali nitrat"(품목마다 3개까지), 품목이 많아도 문서 한 줄.
  - 2026-12-08 올해 이력 dry-run: 2026 문서 1,607건 중 수출 제목 14건 부속표 모두 읽음(요청 29번, 62초) · 우리 품목 걸림 0건 · 저장할 새 줄 0
    (65단계 시험에서 걸린 4건 31/2026/QĐ-TTg·28/2026/TT-BCT·143/2026/NĐ-CP·03/2026/TT-BCT 는 모두 수입 쪽이라 이번 규칙에서는 열지 않음). 결과 `../regulation-output/65b/`.

- **2026-12-08 해외 규제 탭 "EU 수입 조치(참고)"·"미국 무역위원회 조사(참고)" 접힌 묶음 뺌**(회사: 이미 적용 중인 내역은 보지 않아도 됨)
  - `overseas-tab.tsx`·`page.tsx` 에서 묶음과 그 읽기만 뺐다. 수집(eu-a2m, us-itc)·기준 표(regulation_overseas_measures·regulation_overseas_cases)는 그대로.
    `eu-measures-box.tsx`·`itc-cases-box.tsx` 는 쓰이지 않는 채로 남겨 둠.
  - 바뀐 것만 해외 규제 목록에 한 줄: EU 는 `eu-measures.ts compareEuMeasures`(우리 품목 HS6 조치의 신설·종료·세율·회사별 세율·시작일·끝일 변경 → "EU 수입 조치 신설/종료/변경"),
    미국은 `us-itc.ts compareItc`(우리 품목 조사의 새 조사·상태·단계 바뀜 → "새 조사/상태 변경", 결정일·표결일 바뀜 → "일정 변경"). 처음은 기준만.
    2026-12-08 바뀜 줄 0(기준: EU 조치 1줄, 미국 조사 339줄). 그 줄은 "새 해외 문서" 카드·메일에도 들어간다.
  - 남은 곳: 품목 상세 해외 법령 칸(`overseas-screen.ts loadOverseasLawLines`)이 "EU: …", "미국: …" 줄을 계속 보여 준다(빼지 않음, 담당자 확인 대기).

- **2026-12-08(63단계) 베트남 정부 전자관보(vn-congbao)**(vn-vanban 이 12/7부터 403이라 대체 출처, 담당자 승인. KOTRA 단신속보뉴스는 2026 베트남 글 0건이라 만들지 않음)
  - 사이트 congbao.chinhphu.vn(robots "Allow: /"). 저장은 제목·번호·종류·기관·발행일·링크만(본문·PDF 받지 않음). 출처 줄 "베트남 정부 전자관보(congbao.chinhphu.vn)"(`site-sources.tsx`).
  - 매일(해외 확인 06:30): RSS `/cac-van-ban-moi-ban-hanh.rss` 1번(최근 게재 문서 50건, 약 3주). 번호·종류·기관은 링크 주소 이름에서 읽는다(`_adapters/overseas/vn-congbao/parse.ts`).
  - 올해 이력: `run-overseas-check.mjs --load-history --since=2026-01-01 --source=vn-congbao` — 게재 문서 목록 `/van-ban-dang-cong-bao/trang-{N}.htm`(10건씩, 2초 간격).
    목록은 발행일(Ban hành) 최신 순이라 두 쪽 연달아 그 쪽 가장 늦은 발행일이 since 보다 앞이면 멈춘다(2026-12-08: 224쪽). 발행일 칸이 없는 줄은 게재 관보 날짜로 채운다.
  - 품목(`_lib/vn-congbao.ts congbaoItemHits`): 제목(+번호)에 품목 베트남어 이름·다른 표기(VI_ALT), 영어 이름·다른 이름, HS 6·8자리(점 있는/없는), 4자리는 앞에 HS·mã·nhóm 이 있을 때만.
  - 화학 전반(`chem-broad.ts BROAD_VI_WORDS·broadJudgeVi`): hóa chất·tiền chất·phân bón·chất độc·axit·natri·kali·amoni·phốt phát·urê(의약 dược phẩm 등은 뺌).
    품목이 없을 때만, 58단계와 같이 DB 에만(화면 숨김), 품목 추가 때 재매칭(`broad-rematch.ts`). vn-vanban 은 hóa chất·tiền chất 줄을 "확인 필요"로 보여 주는 점이 다르다.
  - 통합 문서(Văn bản hợp nhất, 번호에 VBHN: 이미 나온 개정을 합친 정리본)는 저장하지 않는다(어댑터가 돌려주지 않음, vn-vanban 과 같은 `isConsolidated`).
    품목이 걸려도 화면·카드·메일·DB 어디에도 없다(2026-12-08 담당자 결정, DB 에만 두는 것보다 간단한 쪽).
  - vn-vanban 이 다시 열리면: 매일 확인은 품목 이름·규제 단어 검색의 첫 쪽에서 발행일이 30일 전(DAILY_LOOKBACK_DAYS) 이후인 문서만 본다("마지막 성공 이후"가 아님).
    막힌 기간이 30일을 넘으면 그보다 오래된 문서는 매일 확인으로는 잡히지 않아 `--load-history --since=… --source=vn-vanban` 이 필요하다.
  - vn-vanban 과 겹침: 같은 문서 번호(대소문자·Đ/D·기호 무시)가 vn-vanban 켜진 줄에 있으면 저장하지 않고(`overseas-check.ts`), 화면에서도 숨긴다(`overseas-screen.ts`). vn-vanban 은 그대로.
  - 화면: 해외 규제 탭 베트남 줄과 같은 모양, 사이트 "베트남 전자관보", 종류 "의정 (Nghị định)"·"시행규칙 (Thông tư)" 등(`overseas-doc-kinds.ts`, 의정·시행규칙 밖 이름은 63단계 제안), 발행 기관 "산업무역부(BCT)". 시행일은 "-". 번역은 지금 방식(title_ko).
  - 표: source 제약에 vn-congbao(`supabase/migrations/20261208060515_regulation_overseas_vn_congbao.sql`, 2026-12-08 반영. 머리 주석의 "18곳"은 실제 19곳, 반영된 파일이라 고치지 않음).
  - 2026-12-08 dry-run(저장 안 함): 매일 RSS 1번 50줄·찾은 문서 0. 올해 이력 목록 224쪽(첫 시험 255쪽, 막힘 없음, 약 8.6분) · 2026 발행 2,218건
    (통합 문서 611건 빼면 1,607건) · 품목 1건(가성소다 natri hydroxit 38/2026/TT-BCT 2026-06-30, vn-vanban 에 있어 저장 안 함) · 화학 전반 10건 · vn-vanban 과 같은 번호 11건.
    결과 `../regulation-output/63/`.
  - **올해 이력 저장(2026-12-08, 메일 없음)**: 목록 224번(448초, 막힘 없음) · 2026 발행 1,607건(통합 문서 뺌) · 찾은 11건(품목 1 + 화학 전반 10)이 모두 vn-vanban 에
    같은 번호로 있어(vn-vanban 이 hóa chất·tiền chất 검색으로 이미 잡음) 저장 0줄. collection_runs `regulation-overseas-vn-congbao` 1줄. 카드 숫자 그대로.
  - **시행일 채우기(2026-12-10, 9단계)**: 위 "시행일은 "-"" 대신 목록에서 읽는다(상세·PDF 요청 없음).
    - 출처: 게재 문서 목록 줄 아래 `<span class="days">[Ban hành: 30/11/2026] <span>[Hiệu lực: 10/12/2026]</span></span>` 의 **Hiệu lực**(시행일, dd/mm/yyyy).
      Ban hành(발행일 = 공포일, RSS pubDate 와 같음)·"Công báo số … ngày"(게재 관보 날짜)와 다른 칸. RSS 에는 시행일 칸이 없다. 통합 문서(VBHN)는 칸이 없다.
      올바른 dd/mm/yyyy 날짜만 시행일로(빈 값·날짜 아닌 문구·없는 날짜 31/02 → 비움, `parse.ts congbaoEffectiveOf`).
    - 맞추기: 문서 ID(목록 data-id = 상세 주소 끝 숫자 = RSS 링크 숫자 = doc_key)로만. 제목·문서 번호로는 붙이지 않는다(2026-12-10 RSS 50·1쪽 10건에서 같은 번호 다른 ID 0건).
    - 매일(06:30): RSS 1번 다음 목록 1쪽 **1번 더**(10건, 발행일 최신 순). 2026-12-10: RSS 대상 44건 중 1쪽과 연결 6건(목록은 발행일 순·RSS 는 게재 순이라 1쪽은 최근 발행 10건뿐).
      1쪽 밖·값 없음은 시행일 없이 그대로 수집(추정하지 않음). 1쪽 요청·읽기 실패도 RSS 수집은 그대로, 원인은 실행 기록 note("시행일 목록 1쪽 실패 …", 오류로 세지 않음). 막힘(403 등)이면 이 사이트는 그날 멈춘다(기존 규칙).
      이미 저장된 켜진 줄이 다시 걸리고 시행일이 비었으면 시행일 칸만 채운다(처음 본 날·기존 시행일 그대로 → 카드·메일에 다시 오르지 않음, `overseas-check.ts congbaoEffectiveFill·congbaoEffectivePatch`).
      dry-run(2026-12-10): 호출 4번(12/8 은 3번: RSS 1 + 부속표 상세 1 + DOCX 1 → +1), 6.7초.
    - 올해 이력: 이미 받는 목록 쪽에서 함께 읽는다(추가 요청 0). 같은 ID 가 다른 쪽에 다른 시행일이면 비운다. 기존 줄 고침도 시행일이 빈 줄만(덮지 않음). vn-vanban 중복 규칙은 그대로(vn-vanban 줄의 시행일은 건드리지 않음).
    - 기존 줄 보완: `run-overseas-check.mjs --backfill-effective --source=vn-congbao [--dry-run | --preview]`. 대상 = 켜진 vn-congbao 줄 중 시행일이 빈 줄, 0줄이면 요청 0번.
      목록을 1쪽부터(2초 간격) 읽어 ID 로만 맞추고, 대상을 다 찾거나 쪽의 가장 늦은 발행일이 대상 중 가장 이른 발행일보다 앞인 쪽이 두 쪽 연달아면 멈춘다(상한 255쪽).
      공포일과 목록 발행일이 다르거나 같은 ID 시행일이 서로 다르면 건너뛰고 알린다. 쓰기는 시행일이 여전히 빈 줄에만. 다시 돌리면 대상에서 빠져 변경 0.
      예상 요청: 가장 이른 발행일까지 하루 약 0.66쪽(2026-01-01 까지 224쪽 ≈ 450초, PC 에서 돌리는 명령이라 300초 제한과 무관). 2026-12-10 개발 DB 대상 0줄 → dry-run·preview 요청 0번.

- **2026-12-11(105단계) 베트남 정부 포털 법령 초안(vn-chinhphu-draft)을 06:30 해외 확인에 연결** — 코드만(migration 없음, 공용·예약 경로·vercel.json 변경 없음).
  - 왜 지금까지 안 붙였나: 기록상 이유는 "정기 수집은 별도 승인 뒤"(11단계) 하나뿐. 기술 이유는 없었다(요청 수는 11단계에도 "06:30 에 붙여도 300초 영향 없음").
  - 연결(담당자 결정): `overseas-check.ts` 에 98~102단계처럼 별도 작업으로(SITES 에 넣지 않음, 사이트들과 동시). `.catch` 로 감싸 실패해도 다른 출처는 그대로.
    손 실행(`run-vn-drafts.mjs`)과 06:30 이 같은 함수 `vn-drafts.ts runDraftCheck`(저장된 줄 읽기 → 목록 첫 화면 → 관련 초안 새 번호 상세 → 계획 → 저장 + 실행 기록)를 부른다.
  - **60초 상한(담당자 결정, `DRAFT_TIME_LIMIT_MS`)**: 06:30 에서만. 목록·상세가 60초 안에 끝나지 않으면 남은 상세는 묻지 않고 그날 저장하지 않음, 실행 기록에 실패 "60초 상한을 넘어 오늘은 건너뜀(다음 날 다시)". 손 실행은 상한 없음.
  - 실행 기록: `regulation-overseas-vn-chinhphu-draft`(예전 손 실행 이름 `regulation-vn-drafts` 1건은 그대로 두고 새 이름으로). 3일 연속 실패 알림 "해외 규제 · 베트남 정부 포털 법령 초안"(`failure-streak.ts`).
  - 첫 실행: 개발 DB 에 이미 기준 줄 7개(id 490~496, 12-10 이력 저장)가 있어 첫 06:30 부터 새 관련 초안·마감일 변경을 알린다(줄이 하나도 없을 때만 기준 등록, 기존 규칙). 운영 1회 명령 없음.
  - 06:30 해외 확인 시간(실행 기록): 12/09 06:38 전체 160초, 12/10 06:38 전체 309초(예약 경로 maxDuration 300초를 넘음 → 아래 (다) 조사).
  - dry-run(2026-12-11 00:23 서울, `run-overseas-check.mjs --dry-run`, 해외 전체): 초안 요청 1번·2.9초·목록 15줄·새 줄 0·고칠 줄 0·알림 후보 0. 해외 전체 호출 353번·147초(KOTRA 일본 응답 모양 오류 1).
    같은 실행에서 호주 연방법령등록부 목록(`/v1/titles`)은 이 PC 에서도 200(호주 01:23) → 103단계 403 은 시간대에 따라 다를 수 있음(확인 안 함).
  - 시험 `_lib/vn-drafts-run.test.ts`(5개): 매일 새 관련 초안 저장·알림 후보·실행 기록 1줄, 줄 없으면 기준 등록, 시간 상한이면 저장 없이 실패 기록, 막혀도 던지지 않음, 알림 이름.

- **2026-12-10(104단계) 캐나다 감시 법령 4개 추가**(source 그대로 `ca-justice`, migration 없음) — 코드만, 저장은 허락 뒤.
  - 기존 방식 그대로: 법령마다 `/eng/XML/<ID>.xml` 1번(1초 간격, 상한 15번), 루트 `lims:lastAmendedDate` 를 `regulation_overseas_laws` 와 비교, 바뀌면 "법령 개정" 줄(열쇠 `<ID>@<개정일>`).
    관련 품목 = 본문에 우리 품목 영어 이름이 나오면(처음 나온 곳 원문 조각 → 품목 상세 "해외" 칸 한 줄).
  - 추가(담당자 결정, `ca-justice/real.ts CA_WATCH`, 화면 이름은 한국어 `titleKo` → 개정 줄 title_ko, 원문 이름은 상세에):
    | ID | 원문 이름 | 화면 이름 | 마지막 개정일(2026-12-10) | 2026 개정 |
    | --- | --- | --- | --- | --- |
    | C-15.31 (S.C. 1999, c. 33) | Canadian Environmental Protection Act, 1999 | 캐나다 환경보호법(1999) | 2026-10-23 | SOR/2026-47(03-13)·2026 c. 3(03-26)·SOR/2026-28(06-30)·SOR/2026-222(10-23) |
    | SOR-2025-270 | Prohibition of Certain Toxic Substances Regulations, 2025 | 특정 유독물질 금지 규정(2025) | 2026-06-30 | 2026-06-30 시행(2012년 판 SOR/2012-285 를 15조로 폐지, 2005년 판 SOR/2005-41 은 2012년 판이 폐지) |
    | SOR-89-202 | Export Control List | 수출통제 목록 | 2026-06-22 | SOR/2026-151(06-22) |
    | C.R.C., c. 604 | Import Control List | 수입통제 목록 | 2026-09-01 | SOR/2026-32(03-01)·SOR/2026-151(06-22)·SOR/2026-120(06-28)·SOR/2026-156(09-01) |
    수출통제 목록은 수출입허가법 목록. 환경보호법의 수출통제 목록(법 별표 3, 수출 규정 SOR-2013-88)은 C-15.31 개정으로 같이 잡힌다. 기존 감시 3개와 겹침 없음.
  - 관련 품목 근거: 4개 모두 본문에 우리 품목 28종의 영어 이름·CAS 0건(환경보호법의 "ammonium" 등은 DNOC-ammonium 같은 다른 물질 이름 속). 범위상 화학물질 전반(수입통제 목록은 철강·농산물·무기 위주라 추측).
    → 걸린 품목 없이 개정 줄만(담당자 결정, 고정 문구 없음). 해외 규제 탭 품목 칸 "화학물질 전반"(`overseas-tab.tsx`, 58단계 숨김 글자 "화학 전반"이 아니라 보임). 품목 상세 "해외" 칸에는 나오지 않는다(걸린 품목이 없어서).
  - **관세율법(C-54.011, Customs Tariff)은 넣지 않음**: 1단계에서 503(Service Unavailable). 담당자 지시로 1번만 다시 받음 → 200, 910KB, 239초. 마지막 개정일 2026-09-01, 2026 개정 1건(2026, c. 7, 09-01),
    이름 걸리는 품목 0(이 XML 에는 관세율표 품목명이 없음: "Chapter 28"·"permanganate" 글자 없음). 감시 목록에 넣지 않음(담당자 결정).
  - 프랑스어 정식 이름은 프랑스어 색인 요청이 더 필요해 확인하지 않음.
  - dry-run(2026-12-10): 매일(`run-overseas-check.mjs --source=ca-justice --dry-run`) 호출 7번, 24.7초, 기준 저장 4(새 법령 4개 감시 줄)·개정일 바뀜 0·새 문서 0.
    올해 이력(`--load-history --since=2026-01-01 --source=ca-justice --dry-run`) 호출 7번, 34.4초, 올해 개정 줄 4(새 법령마다 마지막 개정일 한 줄: C-15.31@2026-10-23, SOR-2025-270@2026-06-30, SOR-89-202@2026-06-22, C.R.C.,_c._604@2026-09-01), 기존 3개는 이미 저장.
  - 1단계 요청: 캐나다 법령 사이트 색인 1번(Legis.xml 5.3MB) + XML 7번(마지막 관세율법 503) + 관세율법 다시 1번. 2단계 dry-run 14번.
  - 시험 `_lib/ca-justice-watch.test.ts`(2개): 기존 3개 그대로·새 4개·관세율법 없음, 법령마다 마지막 개정일·한국어 이름.
  - **운영 1회 명령**(허락 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --load-history --since=2026-01-01 --source=ca-justice`
    (새 법령 4개 감시 줄 + 올해 개정 줄 4, 처음 본 날 = 개정일 09:00). 올해 이력 없이 기준만이면 `--source=ca-justice`(줄 없음, 감시 줄 4).

- **2026-12-10(103단계) 호주 감시 법령 묶음(au-frl) — 보류**: PC에서 403(12/10 2회), 배포 서버 매일 실행은 정상, 103단계 보류.
  - 처음 멈춤: 호주 현지 08~20시(UTC+10)를 피하려고 서울 19:00 까지 기다리다 담당자 지시로 멈춤(호주 요청 0번). 나중에 다시 시작.
  코드만 확인: `regulation_overseas_laws` 제약은 ca-justice·tw-moj 만 → 호주는 STATE 방식(migration 없음) 제안. 그 표는 품목 상세 "해외" 칸(`loadOverseasLawLines`)에만 쓰이고,
  변경 내역 탭 "감시 중인 법령 묶음 · 지금 판"은 국내 감시 법령(`law-groups.ts`·`regulation_law_versions`)이라 캐나다·대만도 나오지 않는다.
  - 다시 시작(2026-12-10 UTC 10:04 = 호주 20:04): API 명세 `https://api.prod.legislation.gov.au/swagger/v1/swagger.json` 1요청(UA regulation-monitor/1.0) → **403**
    (CloudFront "ERROR: The request could not be satisfied … Request blocked.") → 지킬 것대로 멈춤, 더 요청하지 않음. 같은 API 의 매일 06:30 목록(`/v1/titles`, 배포 서버에서 실행)은 12-09 까지 성공.
  - 2회(UTC 10:05 = 호주 20:05): 매일 실행과 같은 목록 주소 `/v1/titles?$top=500&$skip=0&$orderby=makingDate desc&$select=id,name,makingDate,collection` 1요청(같은 UA) → 같은 CloudFront 403. 더 요청하지 않음. 코드·DB 변경 없음.

- **2026-12-10(102단계) 호주·뉴질랜드 식품기준청 FSANZ(foodstandards.gov.au) 신청·제안·회람·관보 개정**(source `au-fsanz`) — 코드·화면·06:30 연결. migration 개발 DB 반영, 저장 줄 없음.
  - 왜: FSANZ 는 Food Standards Code(식품첨가물 포함)를 바꾼다. au-frl 은 법령 제목에 품목 이름이 있을 때만 잡아 신청·제안 진행(의견 수렴·승인)은 들어오지 않는다.
  - 이용조건(`/legal-policies/copyright`, Page last updated 29 October 2026 원문): "Unless expressly noted otherwise, material presented on this website is provided under a Creative Commons Attribution 4.0 Australia (CC BY 4.0) licence,
    except for: the Food Standards Australia New Zealand logo; and third party material." "You may copy, distribute, transmit and adapt the material covered by the CC BY 4.0 licence for commercial and non-commercial purposes;
    but you must attribute the work in the following manner: © Food Standards Australia New Zealand." "The attribution must not, in any way, suggest that FSANZ endorses you or your use of the work."
    → 출처 줄(`au-fsanz-view.ts FSANZ_SOURCE_LINE`): "© Food Standards Australia New Zealand." + 한 일 + CC BY 4.0·Copyright 링크. 로고·보증처럼 보이는 문구는 쓰지 않는다.
  - robots.txt(Drupal 기본): /admin/·/search/·/user/·/core/·/profiles/·/directors/·/mta-sts/ 등 관리 경로만 금지. RSS 4개만 부른다(상세·의견 수렴 화면은 부르지 않음).
  - 자료: RSS 4개 — 신청 `/applications-rss.xml`(654건, 3.4MB), 제안 `/proposals-rss.xml`(171건, 1.0MB), 회람 `/notification-rss.xml`(426건, 3.4MB), 관보 개정 `/gazetter-rss.xml`(192건, 0.8MB).
    RSS 마다 전체 목록 + 상세 화면 본문이 들어 있어 상세는 열지 않는다. 화면 목록은 서버 HTML(?page=N, 3~20건). RSS 에 분류(Additive 등) 칸은 없다.
    **조건부 요청(담당자 결정)**: 서버가 ETag·Last-Modified 를 준다(Cache-Control no-cache, 캐시를 다시 만들 때 바뀌는 값). If-None-Match·If-Modified-Since 로 안 바뀐 날은 304(0바이트, 0.1초, 2026-12-10 확인).
  - **맞춤(담당자 결정, `au-fsanz.ts fsanzItemHits·fsanzMatchItem`)**: 제목이 기본. 제목에 "food additive(s)"가 있는 신청·제안만 본문까지(RSS 에 분류가 없어 제목 글자로 판단).
    "glucose oxidase"·"glucose syrup(s)"는 빼고 맞춘다(전체 연도 잡음 33건의 대부분). 이름 = 우리 영어 이름 + EU 첨가물 이름 규칙(`eu-food-additives.ts euNamesFor`: 영국식 철자·복수형·묶음 이름) + CAS. 품목 번호에 고정하지 않음.
    예전 제목 "Application A1016 - …"·"Proposal P… - …"도 번호를 읽는다. 같은 번호 글이 여럿(첨부 화면 등)이면 합친다. 2026-12-10: 걸린 번호는 A1016(염화암모늄, 2013) 하나.
  - **줄(우리 품목에 걸린 번호만, 담당자 결정)**: 새 신청·제안 공개 / 회람 "Call for submissions"·"Consultation paper"(의견 수렴, 마감일) / 회람 "Approval"(승인) / 관보 개정·회람 "Gazette - Amendment"(관보 게재).
    회람·관보에 나온 번호는 신청·제안 RSS 에서 걸린 번호(상태 hits)이거나 그 줄 제목이 걸리면 줄. 열쇠 `fsanz:<번호>@<단계>`(번호+단계마다 한 번). 회람 칸 제목은 <h3>~<h6>(회람마다 다름).
    줄 제목은 원문 제목, 종류 "호주·뉴질랜드 식품기준 신청 공개·제안 공개·의견 수렴·승인·관보 게재". 상세 "호주·뉴질랜드 식품기준 진행": 번호(신청·제안), 단계, 날짜(회람·관보 이름), 의견 마감, 걸린 품목.
  - **의견 마감(기한)**: 회람 본문 "… by 11:59pm (Canberra time) [요일] 23 December 2026." 에서 읽어 상세 "의견 마감: YYYY-MM-DD"(91단계 후생성과 같은 방식, 지나면 화면에서 "(마감 지남)", `fsanzSummaryText`). 2026 회람 중 29개 번호에 마감일.
  - 개인 정보: RSS 작성자(FSANZ 직원 계정, `field--name-uid`·`dc:creator`)와 작성 시각은 읽는 단계에서 뺀다. 본문(신청 업체 이름이 있을 수 있음)은 맞춤에만 쓰고 저장하지 않는다.
  - 카드·메일: 기준 등록 줄만 참고(`fsanzIsReference`). 나머지 줄은 메일에 한 줄씩. 제목은 영어라 번역 대상.
  - 상태: 실행 기록 `regulation-overseas-au-fsanz` note "STATE:" = {cond(RSS 마다 ETag·Last-Modified), seen(본 글 짧은 열쇠: 번호·NC424-26·AM253), hits(걸린 번호 → 품목·말·제목·주소)} 약 27KB.
    STATE 있는 최신 기록(성공·실패 상관없이). 304 인 RSS 는 지난 값 그대로. 막힘(403·412·429·503·사람 확인·응답 없음 60초)이면 그날 남은 RSS 는 부르지 않는다. 3일 연속 실패 알림 "해외 규제 · 호주·뉴질랜드 식품기준청(FSANZ)".
  - 요청 수: 매일 4번(2.5초 간격). 바뀐 날 약 8.6MB·10초, 안 바뀐 RSS 는 304(0바이트). 해외 전체 300초 영향 없음. 1단계 시험 FSANZ 11번(약 35초), 2단계 HEAD 4번·조건부 확인 1번·dry-run 4번.
  - 1단계 숫자(2026-12-10): 2026 게시 신청 24·제안 2·회람 51·관보 개정 7. 2026 걸린 글 1건(A1350 효소 신청 본문의 "glucose syrups", 잡음 → 규칙으로 뺌). 전체 연도 실제 관련 1건(A1016). au-frl 저장 줄(1개)과 겹침 0.
  - 올해 이력 dry-run(`run-au-fsanz.mjs --baseline --since=2026-01-01`): 요청 4번, 8.9초, 새 글 신청 24·제안 2·회람 51·관보 7, 걸린 번호 1(A1016), **새 줄 0** → 줄 저장 없음.
  - 코드: `_adapters/overseas/au-fsanz/`(parse·real·sample), `_lib/au-fsanz.ts`, `_lib/au-fsanz-view.ts`, `_lib/run-au-fsanz.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--write`), 시험 `_lib/au-fsanz.test.ts`(11개).
    화면: `overseas-detail.tsx`, `site-sources.tsx`, `overseas-screen.ts`(참고 규칙·사이트 이름), `overseas-doc-kinds.ts`, `failure-streak.ts`, `overseas-check.ts`(06:30).
  - migration `supabase/migrations/20261210085543_regulation_overseas_au_fsanz.sql`(docs source 34곳 = 20261210071945 의 33곳 + au-fsanz). 2026-12-10 17:59(서울) 개발 DB 반영:
    반영 전 제약 33곳이 초안과 같음(초안에만 au-fsanz)·미반영 파일이 이 파일 하나뿐임을 확인한 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기).
    (`npx supabase migration new` 가 파일만 만들고 끝나지 않아 멈추고, 만든 빈 파일에 내용을 채웠다.)
  - **운영 1회 명령**(선택, migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-au-fsanz.mjs" --baseline --write`(지금 상태만 기억, 줄 0).
    돌리지 않아도 06:30 첫 실행이 같은 상태를 남긴다(줄 없음).

- **2026-12-10(101단계) 호주 AICIS(industrialchemicals.gov.au) 뉴스·공지 — 보류**: AICIS: 자동 요청에 응답 없음(2회, 12/10), 브라우저로는 열림, 우회 안 함, 보류.
  - 1회: robots.txt 1요청(UA regulation-monitor/1.0) → 600초 동안 응답 없음(상태 코드 없음, 0바이트). 2회: 같은 UA, 응답 대기 60초 → 응답 없음(시간 초과).
  - 거절 응답(403 등)·사람 확인 화면이 아니라 연결만 되고 아무것도 오지 않음. 주소는 Akamai 전송망(e35598.dscksd.akamaiedge.net). 같은 PC 에서 HSE·연방관보는 정상.
  - 뉴스 목록·저작권 화면은 요청하지 않음. 코드·DB·migration 변경 없음. 호주는 지금처럼 au-frl 만.

- **2026-12-10(100단계) 미국 연방관보(us-fr) 검색 기관에 DEA(마약단속국) 추가** — 코드만, migration 없음(source 그대로 us-fr), 저장할 줄 없음.
  - 넣은 이유: DEA 는 마약 원료로 쓰일 수 있는 화학물질(List I·II 전구물질)을 지정·변경하는 규칙을 연방관보에 낸다. 과망간산류는 이 목록과 관계가 있다
    ("permanganate" DEA 문서 2000년 이후 7건: 2005-03-01 규칙안, 2006-10-17 규칙 등, 2026 은 0건). OFAC·APHIS 는 넣지 않음(담당자 결정).
  - 기관 이름(slug): `drug-enforcement-administration`(/api/v1/agencies.json, 상위 기관 Justice Department). `_adapters/overseas/us-fr/real.ts US_AGENCIES` 11곳.
    기관은 검색식 하나에 같이 들어가 **하루 요청 수는 그대로**. 검색식(이름·CAS·HS 를 "|" 로, 본문 전체)·다른 기관 처리·품목 예외(요소·제설용 소금, CMC·포도당)는 바꾸지 않음.
  - **버리는 글(담당자 결정, `us-fr/dea.ts isDeaPersonalNotice`)**: DEA 문서이고, 종류가 공지(Notice)이며, 제목이 처분 모양
    (Decision and Order·Order to Show Cause·Immediate Suspension·Revocation·Rescission·Denial of·Suspension of·의사·약사 칭호 M.D. 등·Pharmacy)
    또는 업체 등록 신청 모양((Bulk) Manufacturer·Importer·Exporter·Distributor of Controlled Substances·Listed Chemicals, Controlled Substances … Application·Registration)이면
    읽는 단계(검색 결과)에서 버린다. 개인·업체 글은 저장하지 않고 보고서에도 제목을 옮기지 않는다. 다른 기관 문서에는 쓰지 않는다. 규칙·규칙안은 이런 말이 있어도 버리지 않는다.
    2026 DEA 전체 275건(공지 220·규칙 37·규칙안 18)에 대어 보면 버림 212(처분 67·업체 등록 145, 모두 공지), 남김 63(규칙 37·규칙안 18·일반 공지 8).
  - 남기는 글: 지금처럼 우리 품목(이름·CAS·HS)에 걸린 DEA 글만. 품목 이름이 없는 List I·II 지정 규칙(2026: 프로피오닐 클로라이드, P2P 메틸 글리시드산, 펜에틸 할라이드, PMK 글리시드산 에스터)과
    할당량·면제 제제 공지는 "화학물질 전반"으로 남기지 않는다(담당자 결정).
  - 화면 기관 이름: 다른 기관은 연방관보 이름 그대로(" · " 로 이음), DEA 만 "미국 마약단속국(DEA)"(`dea.ts usAgencyName`) → "Justice Department · 미국 마약단속국(DEA)".
  - 1단계 시험(2026-12-10): 연방관보 API 36번(기관 목록 1·DEA 2026 전체 3·품목 검색 30·확인 2), 약 45초. 2026 DEA 문서 중 우리 품목에 걸린 것 0건(잡음 0), us-fr 10곳과 공동·이미 저장된 줄과 겹침 0.
  - 올해 이력 dry-run(`run-overseas-check.mjs --load-history --since=2026-01-01 --source=us-fr --dry-run`): 호출 30번, 29.3초, 찾은 문서 65건, 새 문서 0건(DEA 0), 기존 줄 고침 65건(공포일 0·품목 0), 끔 0.
    저장할 줄이 없어 저장 단계·운영 1회 명령 없음. 다음 06:30 부터 DEA 글도 같이 찾는다.
  - 시험 `_lib/us-fr-dea.test.ts`(6개): 처분·업체 등록 공지는 버림, "Designation of … as a List I Chemical" 등 규칙·규칙안과 일반 공지는 남김, 다른 기관 문서에는 쓰지 않음, 기존 10곳 그대로, 기관 이름.

- **2026-12-10(99단계) 영국 HSE(hse.gov.uk) 화학물질 목록 4개 갱신 감시**(source `uk-hse`) — 코드·화면·06:30 연결. migration·올해 기준 줄 2개는 개발 DB 반영(아래).
  - 왜: uk-leg 는 GB CLP 개정 **규정**만, uk-govuk 는 gov.uk 문서만 받아 목록 자체의 갱신이 들어오지 않는다. 대상: GB MCL List(`/chemical-classification/classification/mcl-list.htm`),
    UK REACH Candidate List(`/reach/candidate-list.htm`), Authorisation List(`/reach/authorisation-list.htm`), Restrictions(`/reach/restrictions.htm`).
  - 이용조건(2026-12-10 원문): HSE `/help/copyright.htm` "You may re-use the Crown material featured on this website free of charge in any format or medium, under the terms of the Open Government Licence.
    The preferred acknowledgement is 'Contains public sector information published by the Health and Safety Executive and licensed under the Open Government Licence'."
    "The HSE logo cannot be reproduced without the prior written permission of the Health and Safety Executive." 꼬리말 "All content is available under the Open Government Licence v3.0, except where otherwise stated".
    OGL v3: 상업 이용 가능, "acknowledge the source … attribution statement specified by the Information Provider(s) and, where possible, provide a link to this licence", 로고·문장(crest)은 적용 제외, Non-endorsement.
    → 출처 줄(`uk-hse-view.ts UK_HSE_SOURCE_LINE`): HSE 권장 문구 그대로 + OGL v3 링크 + HSE Copyright 링크. 로고는 쓰지 않는다.
  - robots.txt(Last modified 03/11/2022): `/data`·`/search`·`/PRESS`·`/RESEARCH` 등, `/*.xls`·`/*.doc`·`/*.ppt`·그림 금지. 목록 화면(.htm) 4개는 허용.
    **엑셀을 받지 않는 이유**: `/*.xls` 가 `.xlsx` 에도 걸린다(접두어 일치). HEAD 도 하지 않는다(`real.ts hseBlockedReason` 이 엑셀·`/data`·`/search`·HSE 밖·.htm 아닌 주소를 막음).
  - **바뀜 판단(담당자 결정)**: 꼬리말 `<section id="lastUpdated">` "Updated(:) YYYY-MM-DD"(4개 화면 모두 있음, Dreamweaver 날짜) 또는 본문 `#page-contents` 글자 지문.
    지문은 본문 글자의 공백·줄바꿈을 하나로 정리한 뒤(`parse.ts hseText`) 만든다. 머리말·꼬리말·옆 칸(aside)·쿠키 안내는 본문 밖이라 빠진다. 파일 링크 이름·크기 글자(".xlsx, 902KB")는 본문 안이라 들어간다.
    응답 머리 last-modified(MCL 2026-10-29)는 꼬리말(2026-05-14)과 맞지 않아 쓰지 않는다. sitemap lastmod 는 일괄 날짜라 쓰지 않는다.
    MCL 본문 "Last updated: 22 September 2025" 는 그대로인데 2026-05-14 에 "From 21 May 2026 …" 문단이 생겼다 → 본문 날짜만으로는 놓친다.
  - **줄(담당자 결정)**: 바뀐 날만 목록마다 "영국 화학물질 목록 갱신: <목록 이름>"(종류 "영국 화학물질 목록 갱신"). 상세: 목록 이름, 화면 수정일(지난번), 본문 날짜, 바뀐 것
    (날짜만 바뀌고 지문이 그대로면 "화면 수정일만 바뀜, 바뀐 내용은 원문에서 확인" / 본문이 바뀌면 새로 생긴 글 3개·빠진 글 2개, 글 덩이 = 문단·목록 줄·제목 단위 `hseBlocks`), 본문에 새로 나온 우리 품목, 목록 파일 이름(원문에서 받기).
    품목: 본문 글자에 우리 품목 영어 이름·CAS(단어 단위, 품목 번호에 고정하지 않음)가 새로 나오면 그 품목, 없으면 품목 칸 "화학물질 전반"(58단계 숨김 글자 "화학 전반"이 아니라 목록·카드·메일에 보임).
    2026-12-10: 4개 화면 본문에 물질 이름·CAS 목록 없음(품목 0건).
  - 카드·메일(담당자 결정): 기준 등록 줄만 참고(`uk-hse-view.ts ukHseIsReference`, 목록에는 보임). 목록 갱신 줄은 메일에 "영국 화학물질 목록 갱신: <목록 이름>" 한 줄. uk-leg·uk-govuk 와 비교해 빼는 처리는 넣지 않음.
    2026 uk-leg·uk-govuk 저장 줄 22개 중 이 4개 목록 변경을 알린 줄 0개(2026-12-10 확인). 제목은 이미 한국어라 title_ko 에 같은 글을 넣어 번역하지 않는다.
  - 상태: 실행 기록 `regulation-overseas-uk-hse` note "STATE:" = 목록마다 {date, fp, blocks, items}. STATE 있는 최신 기록(성공·실패 상관없이, 못 받은 목록은 지난 값을 이어 씀). 열쇠 `uk-hse:<목록>@<날짜>:<지문>`.
    막힘(403·412·429·503·사람 확인)이면 그날 남은 목록은 부르지 않는다. 3일 연속 실패 알림 "해외 규제 · 영국 HSE 화학물질 목록(hse.gov.uk)". migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·기록 없이 건너뜀.
  - 요청 수: 매일 4번(요청 사이 2.5초, 실측 요청당 0.3~1.8초) ≈ 10초. 사이트들과 동시에 돌아 해외 전체 300초 영향 없음. 1단계 시험(2026-12-10)은 HSE 6번·nationalarchives 1번.
  - 첫 실행·올해 이력(담당자 결정): 06:30 첫 실행은 날짜·지문만 기억(줄 없음). 운영 1회 `--baseline` 은 꼬리말 날짜가 올해인 목록만 "기준 등록" 줄(알림 없음) + 지금 상태 기억.
    2026-12-10 dry-run(`--baseline`, 요청 4번, 10.2초): MCL 2026-05-14·Candidate 2026-03-09 → 기준 줄 2개, Authorisation 2025-09-12·Restrictions 2025-09-02 → 기억만.
  - 코드: `_adapters/overseas/uk-hse/`(parse·real·sample), `_lib/uk-hse.ts`, `_lib/uk-hse-view.ts`, `_lib/run-uk-hse.mjs`(기본 dry-run, `--baseline`, `--save-dir`, `--write`), 시험 `_lib/uk-hse.test.ts`(13개).
    화면: 해외 규제 탭 영국 칸(`overseas-tab.tsx` 품목 칸, `overseas-detail.tsx` "영국 HSE 목록 갱신", `site-sources.tsx` 출처 줄), `overseas-screen.ts`(참고 규칙·사이트 이름), `overseas-doc-kinds.ts`, `failure-streak.ts`, `overseas-check.ts`(06:30).
  - migration `supabase/migrations/20261210071945_regulation_overseas_uk_hse.sql`(docs source 33곳 = 20261210063712 의 32곳 + uk-hse, measures 는 그대로).
    2026-12-10 16:20(서울) 개발 DB 반영: 반영 전 제약 값 32곳이 초안과 같음(초안에만 uk-hse) 확인, 미반영 파일이 이 파일 하나뿐임을 확인한 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기).
  - **첫 기준(2026-12-10 16:33 서울, 허락 뒤)**: `run-uk-hse.mjs --baseline --write`(요청 4번, 9.8초) → uk-hse 줄 2개(id 517 MCL 2026-05-14, 518 Candidate 2026-03-09, 기준 등록·알림 없음), 실행 기록 24393(성공, 4개 목록 상태).
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-uk-hse.mjs" --baseline --write`(올해 기준 줄 2개, 알림 없음).

- **2026-12-10(98단계) EU 식품·사료 포털 식품첨가물 DB: 우리 E번호·그 그룹 사용 조건 변경**(source `eu-food-additives`) — 코드·화면·06:30 연결. 개발 DB 에는 2026-12-10 15:49(서울) migration·첫 기준(기억 34줄·실행 기록 1, 줄 0)이 이미 들어가 있음(아래).
  - 막힘 확인(우리 UA, 2026-12-10): ec.europa.eu robots.txt 의 food 쪽 금지는 `/food/archive/` 뿐. 검색 화면 200(Angular 앱).
  - 이용조건(commission.europa.eu/legal-notice_en "Copyright notice"): "© European Union, 1995-2026 The Commission's reuse policy is implemented by the Commission Decision of 12 December 2011 on the reuse of Commission documents.
    Unless otherwise indicated …, content owned by the EU on this website is licensed under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence. This means that reuse is allowed, provided appropriate credit is given and changes are indicated."
    DB 화면에 따로 적힌 조건 없음. 출처 줄(`eu-food-additives-view.ts`): "© European Union, 1995-2026. EU 식품·사료 정보 포털 식품첨가물 데이터베이스(…). CC BY 4.0. E번호·사용 조건을 옮기고 한국어로 정리했습니다(변경함)."
  - **데이터 주소(공식 문서가 있는 API 가 아니라 화면이 부르는 데이터, 43단계 Access2Markets 와 같은 성격 — 화면에는 쓰지 않음)**: 기본 주소는 화면 설정 `assets/env-json-config.json` → `https://ec.europa.eu/food/food-feed-portal/backend/api`.
    전체 목록 `/policy-items?foodDomain=fin&authorisationType=fad_auth`(GET, 특별한 헤더 없음, 413개 = 첨가물 377·그룹 36, 12.6MB, 처음 30초·뒤에는 5초). 상세 `/policy-items/{policyItemCode}`(33KB, 이 단계는 쓰지 않음).
    모양: "값 이름(valueIdentifier)·값·하위 값" 나무. eNumber·displayName·identifyingName·synonyms·memberOfFADGroup·conditionsOfUse(foodCategoryId·restriction(type FAD_RT_QS/FAD_RT_ML·value·unit·comment)·각주·restrictionsSourceLegislationID)·legislation(번호·제목).
    **DB 에 CAS 칸이 없고 예전 값도 남지 않는다**(지금 값과 칸별 lastModificationDate 만). 전체 수정일은 상태 칸 정리로도 바뀌어 쓰지 않는다.
  - **E번호 찾는 방법(담당자 결정)**: 우리 영어 이름(itemOverseasTerms "en") → `eu-food-additives.ts normEn`(영국식 철자 sulphite·sulphate, d-/l- 빼기, carboxymethyl → carboxy methyl) + 복수형("+s") + 이름 규칙 `EN_ADDITIVE_RULES`
    (sodium bicarbonate·sodium hydrogen carbonate → sodium carbonates, sodium tripolyphosphate → triphosphates, monobasic potassium phosphate 등 → potassium phosphates)을 DB 첨가물(그룹 아님)의 displayName·identifyingName·synonyms 와 비교. 품목 번호에 고정하지 않음(추가 품목도 같은 규칙).
    2026-12-10 결과 15품목 → 13 E번호: E509(1)·E338(4)·E524(5)·E511(10)·E252(18)·E422(19)·E464(28)·E500 Sodium carbonates(8·21)·E222(11)·E517(7)·E451(13)·E466(26)·E576(14)·E261(9)·E340(25).
    못 찾음: 요소·염화나트륨·과탄산소다·과망간산류·티오황산나트륨·질산칼슘·개미산나트륨·포도당(첨가물 아님), 염화암모늄(E510)·MAP·DAP(E342) — eNumber 값으로도 fad_auth 413개에 없음, 사료 첨가물(fed_auth)은 이 식품 영역에서 빈 응답(담당자 확인 요청).
    E 500 (ii)는 DB 이름이 "Sodium hydrogenate carbonate"이고 그룹이 없어, 탄산수소나트륨은 조건이 붙은 E 500 Sodium carbonates 로 연결.
  - **받는 날(담당자 결정)**: 월요일(서울) 06:30 전체 목록 1요청 + 식품 분류 이름 목록 1요청(2.5초 뒤), 다른 요일 요청 0(로그 한 줄, 실행 기록 없음). 받기 상한 120초. 실패하면 지난 지문은 그대로 두고 상태에 retry → 다음 날 다시. 지난번 받은 지 7일이 넘어도 받음. 첫 실행은 월요일까지 기다림.
  - **기억(담당자 결정)**: 우리 E번호와 그 E번호가 속한 그룹(memberOfFADGroup)의 사용 조건 → `regulation_overseas_measures`(source eu-food-additives, measure_type "식품첨가물 허용"/"그룹 조건", regulation_id = policyItemCode)
    → 품목 상세 '현재 적용 규제' "EU 식품첨가물 E 524 허용(식품 분류 7개)" / "EU 식품첨가물 그룹 조건(Group I)(식품 분류 68개)". 2026-12-10 그룹 6개: Group I·E 220-228 아황산·E 251-252 질산염·E 338-452 인산염·E 500-504 탄산염·E 524-528 수산화물.
  - **바뀐 날만 줄(담당자 결정)**: 사용 조건 칸(식품 분류·제한값·단위·각주·근거 규정)만으로 만든 줄 글의 지문(전체 수정일은 안 씀)이 바뀐 E번호·그룹 → "EU 식품첨가물 사용 조건 변경"(상세 빠진 조건·새 조건·근거 규정, 원문 = DB 상세 화면).
    예전 조건 줄은 상태 note 에 기억(약 62KB, 주 1번). 처음 기억하는 E번호(새 품목 등)는 줄 없음. 식품 분류 이름(담당자 결정): 받는 날 `/food_categories?domain_code=fad`(화면 코드 getRefDataFoodCategories 가 쓰는 주소) 1요청 → 우리 조건에 나오는 분류만 상태 note `cats`(id → "분류 번호 영어 이름")에 기억.
    상세·'현재 적용 규제'·변경 줄에 "식품 분류 1.4 Flavoured …"로 보임(`parse.ts displayLine`). 이름을 못 찾은 번호만 "식품 분류(이름 확인 안 됨)". 이름 목록 받기가 실패하면 지난번 이름으로(감시는 계속).
    영어 이름은 `refDataFoodCategoryEN`(없으면 `refDataFoodCategoryKey`), 밑줄은 띄어쓰기로(영어 이름 칸에도 "Flavoured_drinks" 같은 것이 있음). 지문·기억 줄(lines)은 분류 id 그대로라 분류 이름만 바뀐 것은 변경 줄이 되지 않는다.
  - '현재 적용 규제' 요약 줄(담당자 결정, `eu-food-additives-view.ts eufaCategorySummary`): "식품 분류 N개: 이름1, 이름2 외 N-2개" — 분류 번호 순 앞 2개만, 이름 하나는 40자에서 자르고 "…",
    이름을 중간에서 자른 채 다음 이름을 붙이지 않음. 이름 확인 안 된 번호는 뒤로. 전체 분류 이름은 품목 상세 해외 칸의 그 줄 아래 펼침 "식품 분류 전체 N개 보기"에만
    (`overseas-screen.ts loadOverseasLawLines` 가 최신 상태 note 의 lines·cats 에서 만듦, `eufaFullCategoriesFromNote`, 새로 저장하지 않음, 화면 열 때 실행 기록 1줄 읽기 더함).
  - 빈 자리 조건: E 222·E 252·E 517 은 DB 에 분류·제한값·각주·근거가 모두 빈 조건 하나만 있다(실제 조건은 그룹 쪽, 2026-12-10 상세 원문 확인). 이런 조건은 버리고 '현재 적용 규제'에 "개별 조건 없음, 그룹 조건 적용".
    첫 기준(15:49)은 이 빈 줄("식품 분류 ")을 기억한 채라, 비교할 때 예전 빈 줄은 빼고 줄 글이 그대로면(지문만 바뀜) 변경 줄 없이 새 지문만 기억한다.
  - 탄산수소나트륨 안내(담당자 결정): E 500 으로 연결한 품목의 '현재 적용 규제'·변경 줄에 "EU DB에서 E 500(ii) 개별 조건이 없어 E 500 탄산나트륨류 조건으로 보여 줌"(`eu-food-additives.ts EN_ADDITIVE_NOTES`, 그 품목 줄에만).
  - eu-cellar 연결(담당자 결정): 바뀐 E번호·그룹 조건의 근거 규정 제목 → 규정 번호 → CELEX(`parse.ts regulationOfTitle`, "(EU) 2026/2298"·"No 1129/2011"·"438/2013")가 eu-cellar 저장 줄 doc_key 에 있으면
    상세에 "같은 개정(EU 관보)" 링크 + 라벨 → 참고(메일 한 번). eu-cellar 줄 쪽에서 이 줄로 가는 링크는 만들지 않음.
  - 상태: 실행 기록 `regulation-overseas-eu-food-additives` note "STATE:" = {fetchedOn, retry, fps(code → 지문), lines(code → 조건 줄)}, STATE 있는 최신 기록(성공·실패 상관없이, loadLatestStateNote).
    열쇠 eufa:<policyItemCode>@<지문>. 3일 연속 실패 알림 "해외 규제 · EU 식품첨가물 DB". migration 전에는 저장·실행 기록 없이 건너뜀.
  - 요청 수: 월요일만 2번(목록 5~30초·12.6MB + 분류 이름 약 275KB), 다른 날 0. 사이트들과 동시에 돌아 해외 전체 300초 영향 없음.
  - 올해 이력(담당자 결정): DB 에 예전 값이 없어 기준 등록(지금 조건 기억)만. dry-run(2026-12-10, `--baseline`): 요청 1번, 5초, E번호 15·그룹 6, 기억 34줄(품목×E번호·그룹), 새 줄 0.
  - 코드: `_adapters/overseas/eu-food-additives/`(parse·real·sample), `_lib/eu-food-additives.ts`, `_lib/eu-food-additives-view.ts`, `_lib/run-eu-food-additives.mjs`(기본 dry-run, `--baseline`, `--save-dir`, `--write`), 시험 `_lib/eu-food-additives.test.ts`(14개).
  - migration 초안 `supabase/migrations/20261210063712_regulation_overseas_eu_food_additives.sql`(docs source 32곳, measures source eu-a2m·jp-customs·tw-customs·tw-cha·eu-food-additives). 개발 DB 에 반영돼 있음(첫 기준 저장이 출처 제약을 통과함, 2026-12-10 15:49). 반영 기록 `db_apply.migrations` 20261210063712(15:49:24, 같은 시각 다른 파일 없음). 16:01 `--baseline --write` 다시: 요청 2번, 기억 +0·고침 34, 새 줄 0(실행 기록 24383) → 34줄 글이 분류 영어 이름·"개별 조건 없음, 그룹 조건 적용"으로 바뀜. 16:05 다시(요약 줄 앞 2개·40자): 요청 2번, 기억 +0·고침 34, 새 줄 0(실행 기록 24385), 가장 긴 요약 줄 153자.
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-eu-food-additives.mjs" --baseline --write`(지금 조건 기억, 줄·알림 없음).

- **2026-12-10(97단계) 일본 消費者庁(caa.go.jp) 식품첨가물: 「第2 添加物」 개정 고시·기존첨가물 명부·통지**(source `jp-caa`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA, 2026-12-10): robots.txt 200 `Disallow: /service-by-publication/assets/` 만(그 아래는 부르지 않음). 식품위생기준심사 화면 200. 부르는 주소는 /policies/policy/standards_evaluation/food_additives 아래뿐.
  - 이용규약(/terms_of_use/, 令和7年8月26日更新): "…著作権は、特記されていない限り消費者庁に帰属し、権利表記の記載がない限り「公共データ利用規約(第1.0版)」…(PDL1.0)に準拠した利用条件の下で、利用することができます。"
    "【1】コンテンツを利用する際は出典を記載してください。…出典:消費者庁ウェブサイト (当該ページのURL)" "【2】コンテンツを編集・加工等して利用する場合は、上記出典とは別に、編集・加工等を行ったこと及びその主体を記載してください。"
    상업 이용은 화면에 따로 없고 PDL1.0 원문 "商用利用も可能". 출처 줄(`jp-caa-view.ts`, 담당자 결정): "出典: 消費者庁ウェブサイト(URL). 제목·번호·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공: 이 사이트(규제 알림) 운영자)."
  - 화면(서버 HTML): 식품첨가물 첫 화면 `food_additives` 통지 줄 "[令和8年8月28日付け消食基第355号]제목[PDF]"(38줄, 2026 4줄),
    「第2 添加物」 고시문 `food_additives/second_additive_01` 고시마다 "제목(令和8年8月28日内閣府告示第104号)[PDF]" + "新旧対照表[PDF]"(2026 2건). 첨부는 food_additives/…/assets/ 아래(robots 허용).
    法令・通知 화면은 후생성 시절(令和2年까지) 보관이라 쓰지 않음. 첫 화면 新着의 규격기준 고시는 잔류농약 쪽. /news.rss 최근 20줄에 첨가물 0.
  - **남기는 규칙(담당자 결정)**: 「第2 添加物」 규격기준 개정 고시는 처음 보는 고시(고시 번호)마다 신구대조표 PDF 1번(unpdf) → **각조 제목**(일본어 이름 바로 뒤 영어 이름 줄, `parse.ts tableHeadings`)의
    본 이름·별명이 우리 품목 이름과 통째로 같을 때만 "일본 식품첨가물 기준 개정"(상세 "바뀐 각조", "바뀐 내용은 원문(신구대조표)에서 확인", 같은 날 통지 링크).
    본문 글자로는 맞추지 않음 → 시약·시험법만 바뀐 고시(2026-08-28 内閣府告示第104号, 본문에 水酸化ナトリウム試液 등)는 저장하지 않고 상태에만.
    기존첨가물 명부 개정 고시는 신구대조표 글자에 우리 품목 이름이 있으면 "일본 기존첨가물 삭제". 통지는 제목에 우리 품목 이름이 있을 때만(新規指定 → "일본 식품첨가물 지정", 公定書 → "일본 식품첨가물 공정서", 規格基準 → 기준 개정).
    일반 글 맞추기는 긴 이름부터·맞은 자리 가리기·앞 글자가 가타카나·한자이거나 뒤 글자가 가타카나·一~十이면 아님(ポリリン酸カリウム 속 リン酸, リン酸三ナトリウム 은 인산 아님).
  - **이름 표기(담당자 결정)**: `jp-caa.ts JA_ADDITIVE_ALIAS`(품목 번호가 아니라 우리 ja 이름 → 첨가물 표기, 추가 품목에도): トリポリリン酸ナトリウム → ポリリン酸ナトリウム(STPP, 맞으면 상세
    "일본 첨가물 이름은 ポリリン酸ナトリウム(트리폴리인산나트륨 포함 여부는 원문 확인)"), ヒプロメロース → ヒドロキシプロピルメチルセルロース(HPMC), リン酸二アンモニウム → リン酸水素二アンモニウム(DAP),
    亜硫酸水素ナトリウム → ピロ亜硫酸ナトリウム(중아황산소다, 지정 목록 별명). jp-egov 검색어(JA_ALT)에는 넣지 않음(요청 수 그대로).
    2026-12-10 지정첨가물 목록(ffcr.or.jp 日本食品化学研究振興財団 「指定添加物リスト」, 令和6年3月1日改正まで 476품목)에서 우리 ja 이름이 그대로 걸린 품목 16개(1·4·5·6·7·8·10·11·14·18·19·21·23·24·25·26).
    **ffcr.or.jp 는 이용조건을 확인하지 않아 코드에서 부르지 않는다. 이름 확인에만 썼다(담당자 결정).**
  - 겹침: jp-egov 에 食品衛生法施行規則(지정첨가물 = 별표1) 줄이 있음 → 최근 7일 안 e-Gov 食品衛生法·添加物 줄이 있으면 상세에 링크 + 라벨 "같은 개정(e-Gov)" → 참고(메일 한 번). jp-mhlw 는 노동안전 쪽이라 겹침 없음.
  - 상태·중복: 실행 기록 `regulation-overseas-jp-caa` note "STATE:" = {kokuji(본 고시 번호), notices(본 통지 주소)}, STATE 있는 최신 기록(loadLatestStateNote). 신구대조표 받기·읽기 실패면 상태를 넘기지 않아 다음 날 다시.
    열쇠 jp-caa:kokuji:<고시 번호>·jp-caa:notice:<PDF 주소>. 첫 실행은 상태만. 3일 연속 실패 알림 "해외 규제 · 일본 소비자청 식품첨가물". migration 전에는 저장·실행 기록 없이 건너뜀.
  - 요청 수(06:30): 2번(첫 화면·고시문 화면) + 새 고시마다 신구대조표 PDF 1번(1년에 2~3건) ≈ 6초. 해외 전체 300초 영향 없음.
  - 올해 이력 dry-run(2026-12-10, `--baseline`): 요청 4번(화면 2 + 신구대조표 2), 8.5초. 고시 2(제104호 시약·시액 = 각조 グルタミナーゼ 등, 제33호 각조 ポリリン酸カリウム) 우리 품목 0, 통지 4 우리 품목 0 → 새 줄 0.
  - 코드: `_adapters/overseas/jp-caa/`(parse·real·sample), `_lib/jp-caa.ts`, `_lib/jp-caa-view.ts`, `_lib/run-jp-caa.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--write`), 시험 `_lib/jp-caa.test.ts`(9개).
  - migration 초안 `supabase/migrations/20261210061706_regulation_overseas_jp_caa.sql`(docs source 31곳, measures 는 그대로).
    2026-12-10 개발 DB 반영: 반영 전 지금 제약(30곳) + jp-caa 가 초안과 같음, 미반영 파일이 이것 하나뿐, jp-caa 파일이 하나뿐(만들다 멈춰 내용을 다시 써 넣은 파일)인지 확인 뒤 이 파일 하나만.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-jp-caa.mjs --baseline --write`(요청 4번, 8.6초) → 저장 줄 0·알림 0, 실행 기록 1줄(성공, 상태: 고시 9·통지 38).
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-caa.mjs" --baseline --write`(지금은 줄 0, 실행 기록·상태만).

- **2026-12-10(96단계) 대만 環境部化學物質管理署(cha.gov.tw)·環境部 法規(oaout.moenv.gov.tw) 지정 공고·초안·57종 식품안전 우려 물질**(source `tw-cha`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA, 2026-12-10): cha·oaout·data.moenv 모두 robots.txt 파일 없음(302 로 첫 화면). 막힘·사람 확인 화면 없음. cha 목록 주소는 `lp-91.html` 이 아니라 `lp-91-1.html`(앞 것은 첫 화면으로 넘어감).
    부르는 주소: cha lp-91-1·lp-492-1·lp-338-1·cp-…(상세), oaout /law/index.aspx·LawQuery.aspx·LawResult.aspx. 다른 사이트(enews.moenv·관보·join.gov.tw)는 링크로만.
  - 이용조건 「網站資料開放宣告」(cha /cp-75-61-609f2-1.html, 환경부 공통): "為利各界廣為利用網站資料，環境部網站上刊載之所有資料與素材，其得受著作權保護之範圍，採CC授權條款 姓名標示4.0 (CC BY 4.0) 發布，
    以無償、非專屬，不得再授權、僅得以原提供機關名義提供公眾使用，使用者得不限時間及地域，重製、改作、編輯、公開傳輸或為其他方式之利用，開發各種產品或服務（簡稱加值衍生物）…然使用時應註明出處。"
    → 출처 줄(`tw-cha-view.ts`)에 기관 이름(環境部化學物質管理署·環境部主管法規共用系統)과 CC BY 4.0 을 적는다.
  - 개방데이터 data.moenv.gov.tw API 는 키 없이 부르면 "api_key 不存在。" → 쓰지 않음(새 키 없음). 데이터 화면은 스크립트로 그려져 칸·형식을 읽을 수 없음.
  - 데이터 주소: oaout 실질 법규·행정규칙 /law/index.aspx?LawType=08(최근 6개월, 줄 링크 = 관보 metaid), 초안 예고 LawType=12(최근 6개월, 환경부 전체, &page=2),
    법규 검색 LawQuery.aspx(화면 GET → 양식 POST(분류 hfldLawCategory=2202 毒性及關注化學物質管理, 날짜 민국 7자리) → 결과 LawResult.aspx 를 같은 쿠키로 GET, 결과 주소를 바로 부르면 오류 LR004).
    cha 소식 lp-91-1(독성, 10줄, 목록 날짜는 사이트 갱신일이라 안 씀)·lp-492-1(관심, 4줄), 57종 lp-338-1(물질마다 표, 65개, 칸 標題·英文名稱·分子式·CAS No.·管理現況·主要用途·誤用情形, 갱신일 없음).
  - 남기는 규칙(담당자 결정): 주 출처 oaout LawType=08 1쪽 처음 보는 줄. 제목이 「列管毒性/關注化學物質及其運作管理事項」 개정이거나 독성·관심화학물질 지정이면 관련 품목 "화학물질 전반"
    + 상세 "대상 물질은 원문 첨부에서 확인"("대만 독성화학물질 지정"·"대만 관심화학물질 지정"). 「…支援毒性及關注化學物質…作業規定」 같은 운영 규정은 지정이 아님(시험).
    그 밖 화학 공고는 제목에 우리 품목 CAS·번체 이름이 있을 때만 "대만 화학물질 공고". 초안(LawType=12)도 같은 기준으로 "대만 화학물질 규칙 초안"(의견 기간).
    소식(lp-91 「公告毒性化學物質」·lp-492 「公告關注化學物質」)은 보조: 지정 소식만 모은 목록이라 처음 보는 줄은 목록에 있다는 것만으로 지정 소식(독성/관심, "화학물질 전반", 2026-12-10 담당자 확인).
    발표일: lp-492 는 목록 날짜(실제 날짜, 담당자 결정), lp-91 은 cha 상세(cp-)의 資料發布日期(목록 날짜는 사이트 갱신일, 다른 사이트 소식은 열지 않고 찾은 날). 30일 안 같은 지정 환경부 공고가 있으면 "같은 건(환경부 공고)" → 참고·서로 링크.
  - 품목 맞추기(`tw-cha.ts chaMatch`): CAS 우선(57종 표처럼 줄에 CAS 가 있으면 CAS 로만), CAS 가 없을 때만 번체 이름(zh-hant.ts). 이름 바로 앞이 亞·次·過·高·偏·焦·重이면 다른 물질("亞硝酸鉀" ≠ 18 질산칼륨).
  - **57종 목록·'현재 적용 규제'(담당자 결정)**: 우리 품목 줄을 `regulation_overseas_measures`(source tw-cha, measure_type "식품안전 우려 물질", regulation_id = CAS, goods_desc = 主要用途)에 기억 →
    품목 상세 '현재 적용 규제' "대만: 식품안전 우려 물질(식품첨가물 관리)". 변경 줄은 우리 품목 줄의 추가·삭제·지문 바뀜만(지문 = 標題·CAS·管理現況·主要用途·誤用情形, 상태 note) "대만 식품안전 우려 물질 목록 변경".
    2026-12-10 우리 품목 3개: 5 가성소다(氫氧化鈉)·10 염화마그네슘(氯化鎂)·21 탄산수소나트륨(碳酸氫鈉).
  - **독성·관심화학물질 전체 목록(찾은 결과, 자동 읽기 안 함)**: cha 목록 화면(lp-93-1·lp-493-1)에 물질명·CAS 표가 없다. 「列管毒性化學物質及其運作管理事項」(cp-93-314, 資料更新日期 115-05-07)은
    첨부 PDF(附表一 公告毒性化學物質及其管制濃度與分級運作量一覽表 4MB 등), 「列管關注化學物質及其運作管理事項」(cp-493-5375, 115-03-06)도 첨부 PDF(附表一~三)뿐. 「列管…查詢」은 외부 조회 시스템.
    그래서 질산칼슘(20, 112-01-12 관심화학물질 폭발물 전구물질 공고 본문에 硝酸鈣)은 '현재 적용 규제'에 손으로 넣지 않았다.
  - 상태·중복: 실행 기록 `regulation-overseas-tw-cha` note "STATE:" = {rules, drafts, news(본 id), food(품목 → 지문), foodCount}, STATE 있는 최신 기록(loadLatestStateNote). 실패한 날은 상태를 넘기지 않음.
    열쇠 tw-cha:rule:<관보 metaid>·tw-cha:rule:law-<LawContent id>·tw-cha:draft:<metaId>·tw-cha:news:<주소>·tw-cha:food:<품목>@<지문>. 첫 실행은 57종 기억·상태만.
    3일 연속 실패 알림 "해외 규제 · 대만 화학물질관리서". migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀.
  - 요청 수(06:30): 5번(실질 법규·초안·소식 2·57종) + 남길 새 cha 소식 상세(드묾) ≈ 15초. 사이트들과 동시에 돌아 해외 전체 300초 영향 없음.
  - 올해 이력 dry-run(2026-12-10, `--baseline`): 요청 15번, 41.2초. 법규 검색 2026 5건 + 실질 법규 목록 10줄 → 지정 1줄(2026-04-27 「列管毒性化學物質及其運作管理事項」 "화학물질 전반"),
    초안 15줄 중 0, 57종 기억 3. 1차 dry-run 은 소식 중 2026 지정 0(115-09-29 관심 PFAS 소식은 상세가 다른 사이트·제목이 지정 말 규칙에 안 걸림) →
    lp-492 목록 날짜·목록 줄 = 지정 소식으로 고친 2차 dry-run(요청 16번, 44초): 04-27 독성 지정 + 09-29 관심 지정(PFAS·노닐페놀·사이부트린) 2줄 + 57종 기억 3.
  - 코드: `_adapters/overseas/tw-cha/`(parse·real·sample), `_lib/tw-cha.ts`, `_lib/tw-cha-view.ts`, `_lib/run-tw-cha.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--write`), 시험 `_lib/tw-cha.test.ts`(8개).
  - migration 초안 `supabase/migrations/20261210055411_regulation_overseas_tw_cha.sql`(docs source 30곳, measures source eu-a2m·jp-customs·tw-customs·tw-cha).
    2026-12-10 개발 DB 반영: 반영 전 지금 제약 값이 초안과 같음 확인(docs 29곳 + tw-cha, measures eu-a2m·jp-customs·tw-customs + tw-cha), 미반영 파일이 이것 하나뿐인지 확인 뒤 이 파일 하나만, 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-tw-cha.mjs --baseline --write`(요청 16번, 43.5초) → tw-cha 2줄(2026-04-27 대만 독성화학물질 지정 「列管毒性化學物質及其運作管理事項」, 2026-09-29 대만 관심화학물질 지정 PFAS 등),
    모두 "화학물질 전반·기준 등록" = 알림 0. 57종 기억 3줄(5·10·21). 실행 기록 1줄(성공, 상태: 공고 10·초안 10·소식 14·57종 지문 3·목록 65).
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-tw-cha.mjs" --baseline --write`.

- **2026-12-10(95단계) 변경 내역 상세: 국회 법률안 줄 "법률안 진행"과 공포 판 연결** — 화면만, DB 안 바꿈.
  - 국회 본회의 가결 줄은 "변경 전 → 변경 후" 대신 "법률안 진행": 의안명 / 제안자 / 진행(직전 단계가 있으면 "직전 → 지금") / 공포(regulation_law_bills 공포일, 없으면 "아직")
    + 안내 "법 내용은 공포되면 아래 '이 법률의 지금 판'에 새 판으로 나오고, 변경 내역에도 따로 한 줄 생겨요." 저장값 나누기는 `bill-view.ts billProgressParts`(시험 `bill-view.test.ts`).
  - 법률안 줄 아래 묶음 칸 제목은 "이 법률의 지금 판"(다른 법령 줄은 "감시 중인 법령 묶음 · 지금 판" 그대로).
  - 연결(`detail-actions.ts billPromulgation·billsOfVersion`, 상세를 열 때 읽기만): 법률안 공포일·법률 이름이 공포 판(regulation_law_versions 공포일, 또는 변경 내역 "개정"·"[과거 이력] 개정" 줄의 개정일)과 같으면
    가결 줄에 "공포됨: YYYY.MM.DD (변경 내역의 공포 줄 보기)", 공포 판 줄에 "이 개정의 국회 법률안: 의안명"(가결 줄 바로 열기). 같은 날 판이 여럿이면 타법개정이 아닌 판, 타법개정 판에는 법률안을 붙이지 않는다.
    줄 바로 열기는 거르기를 풀고(기간 전체) 그 줄이 있는 쪽으로. 메일은 지금처럼 따로.
  - 2026-12-10 개발 DB: 가결 줄 19개 중 18개가 공포 줄과 이어짐(예: 화장품법 10/1 가결 id 238 ↔ 10/20 공포 id 165 제22113호).

- **2026-12-10(94단계) 대만 財政部關務署(web.customs.gov.tw) 반덤핑·상계관세, 업무 공고, 규칙 개정 회신**(source `tw-customs`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA, 2026-12-10): robots.txt 200 text/plain `User-agent: *` / `Disallow: /download/` 만. 반덤핑 화면 200. 첨부·공고 PDF 는 모두 /download/ 라 부르지 않는다.
    부르는 주소는 /multiplehtml/717·/singlehtml/717(반덤핑 목차·표)·/multiplehtml/698(업무 공고 GET·form POST)·/multiplehtml/2827(회신 목록) 4가지뿐. 403·412·429·503·사람 확인 화면이면 그날 멈춤(우회 안 함).
  - 이용조건 「財政部關務署」政府網站資料開放宣告(/singlehtml/694, 2016-08-24): "為利各界廣為利用網站資料，本署網站上刊載之所有資料與素材，其得受著作權保護之範圍，以無償、非專屬，得再授權之方式提供公眾使用，
    使用者得不限時間及地域，重製、改作、編輯、公開傳輸或為其他方式之利用，開發各種產品或服務（簡稱加值衍生物）…使用者亦無須取得本機關之書面或其他方式授權；然使用時，應註明出處。"
    ("政府資料開放授權條款 第1版" 이름은 이 화면에 직접 없음.) 출처 줄(`tw-customs-view.ts`): "出處: 財政部關務署(web.customs.gov.tw). 물품 이름·대상국·공고 날짜·공고 번호·세율·기간을 옮기고 한국어 번역을 붙였습니다(가공). 첨부 공고(PDF)는 받지 않습니다."
  - 데이터 주소(서버 HTML, 자바스크립트 데이터 주소 없음): 반덤핑 목차 /multiplehtml/717(8줄: 現行課徵項目·調查中案件－反傾銷稅案·近年調查案件-反傾銷稅案·近年調查案件-平衡稅案 등, 줄마다 發布日期)
    → 표 /singlehtml/717?cntId=cus1_93060_717(현행 13줄)·cus1_179457_717(조사 중 5건)·cus1_79267_717(근년 반덤핑 22건)·cus1_181536_717(근년 상계관세 4건).
    업무 공고 /multiplehtml/698: 1쪽 GET(10줄 고정), 2쪽부터·제목 검색은 form1 POST(csrfToken·page·title·onlineTimeStartString/EndString, 쿠키 없음, 한 쪽 크기 지정은 무시). 2026년 1,409건(대부분 지방 세관).
    초안 예고 /htmlList/43 은 메뉴: 외부 재정부 사이트(law-out.mof.gov.tw, 이번에 넣지 않음, 담당자 결정)·회신 목록 /multiplehtml/2827(103건)·/multiplehtml/2828(0건).
  - **반덤핑·상계관세(담당자 결정)**: 표에 HS 번호가 없어(원문 PDF 는 /download/) 사건 물품 이름(반덤핑 표는 표 바로 앞 <p>, 상계관세 표는 <caption>)을 우리 품목 번체 이름으로만 맞춘다.
    표의 summary 속성은 여러 표에 「卜特蘭水泥及其熟料」가 복사돼 있어 쓰지 않는다. 상세에 "HS 번호는 원문 공고에서 확인".
    매일 목차 1번 → 표 4개의 發布日期가 지난 상태와 다르면(또는 첫 실행·--baseline) 표 4개 다. 상태: 조사 중 표 = 조사 중, 현행 표 = 부과 중(세율·기간), 근년 표 = 마지막 공고로(落日·停止課徵 등 → 종료, 課徵·繼續課徵 → 부과 중, 그 밖 → 조사 중).
    우리 품목 사건만 `regulation_overseas_measures`(source tw-customs, measure_type "조사 중:反傾銷稅", hs6 = 맞은 품목, origin = 대상국, regulation_id = 최근 공고 번호)에 기억(88단계 방식).
    변경 줄은 새 사건·상태 바뀜·새 공고·세율·기간 바뀜만("대만 반덤핑 조사/부과/연장·종료", 상계관세도 같은 꼴). 이미 끝난 옛 사건은 기억하지 않음. 첫 실행·--baseline 은 기억만(줄 없음).
    부과 중·조사 중 조치는 품목 상세 '현재 적용 규제'에 "대만 세관: 반덤핑 부과 중 세율 (중국산, 기간)".
    회사 이름·처분이 든 사건 단계 글(회사별 세율 등)은 "회사별 내용(원문에서 확인)"으로 바꿔 글자를 남기지 않는다.
  - 업무 공고: 매일 1쪽부터. 쪽 넘김(2026-12-10 고침, 담당자 결정): 처분 줄을 버리기 전 그 쪽 10줄 전체의 發布日期 중 가장 이른 날짜만 읽어 두고(제목·번호는 남기지 않음, `parseList oldestDate`),
    그 날짜가 지난 성공 실행 날짜(타이베이)와 같거나 늦으면 다음 쪽도 본다. 최대 5쪽(`NOTICE_MAX_PAGES`), 5쪽에서 멈추면 실행 기록에 "공고 5쪽까지만 봄". 마지막 쪽이면 멈춤. 첫 실행은 1쪽만.
    (예전 "처음 보는 줄이 10줄이면 2쪽"은 처분 줄을 먼저 버려 남는 줄이 10줄이 안 돼 2쪽을 보는 일이 사실상 없었다: 첫 기준 때 1쪽 10줄 중 처분 8줄.)
    제목에 우리 품목 번체 이름이나 HS(예 2836.20)가 있을 때만 "대만 세관 공고". 상세 화면·첨부는 열지 않는다.
    올해 이력은 품목 번체 이름마다 제목 검색(2026-01-01~, 이름 26개, 단어마다 최대 3쪽).
  - 규칙 회신(2827) 1쪽: 처음 보는 줄 중 우리 품목 또는 수입 규제 말((進口|輸入)…管制·限制·禁止·檢驗·檢疫·許可, 關稅配額, 反傾銷, 平衡稅, 特別防衛, 稅則)이 있을 때만 "대만 세관 규칙 초안".
  - **개인·회사 처분 거르기(담당자 결정)**: `tw-customs/parse.ts PERSONAL_DISPOSITION`(公示送達·送達·處分·裁處·罰鍰·註銷·撤銷·證照·有限公司·股份有限公司·商行·企業社·行號·催繳·欠稅·移送執行·強制執行·義務人·受處分人·沒入·拍賣·標售·變賣·招領·查扣·停業·廢止…登記/資格).
    목록·검색 결과를 읽는 parse 단계에서 버려 어댑터 밖으로 나오지 않고, 저장 전에 한 번 더 거른다. 로그·실행 기록에는 개수만, --save-dir 에는 거른 뒤의 JSON 만(원문 HTML 저장 안 함).
    시험: 가짜 회사 이름·공시송달 제목이 parse 결과·저장 줄·로그·실행 기록·실제 어댑터 임시 파일 어디에도 없음.
    1단계 시험 때 거르기 목록에 註銷…證照가 빠져 회사 이름이 든 공고 제목 1줄이 작업 세션 출력에 찍혔다(보고·파일에는 남기지 않고 임시 파일은 지움).
  - 서로 연결·메일 한 번: 세관 반덤핑 줄은 최근 30일 국제무역서(tw-trade) "대만 반덤핑·세이프가드" 줄 제목에 같은 물품 이름이 있으면 상세에 그 줄 링크 + 라벨 "같은 사건(국제무역서)" → 참고(카드·메일 없음).
    반대로 tw-trade 반덤핑 줄은 최근 30일 세관 줄(summary "사건 물품: …")과 같은 물품이면 "같은 사건(대만 세관)" → 참고. 먼저 들어온 줄만 알림.
    화면은 대만 세 출처(tw-moj·tw-trade·tw-customs) 줄마다 다른 대만 줄 상세에 이 줄 주소가 "(주소)"로 적혀 있으면 "같은 건(대만 다른 출처)"에 보인다(`overseas-screen.ts twLinked`).
    공고·회신 제목에 tw-moj 법령 이름 + 修正·訂定·廢止가 있으면 그 법령 링크(93단계 twMojLinks).
  - 상태·중복: 실행 기록 `regulation-overseas-tw-customs` note "STATE:" = {notices(본 공고 id), drafts(본 회신 id), adDates(표 4개 發布日期)}.
    지난 상태는 STATE 가 있는 기록만 골라 최신 1개(`tw-trade.ts loadLatestStateNote`, tw-trade 와 같은 방식). 실패한 날은 상태를 넘기지 않음. 열쇠 twc-ad:…@공고번호@변경·twc-notice:<cntId>·twc-draft:<cntId> 로 한 번만.
    3일 연속 실패 알림 "해외 규제 · 대만 關務署(세관)". migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀(tw-trade 와 같음).
  - 요청 수(06:30, 실측 요청당 약 4.7초: 서버 응답이 느림, 요청 사이 2.5초 포함): 보통 날 3번(목차·공고 1쪽·회신) ≈ 14초.
    최악의 날 = 반덤핑 표가 바뀜(+4) + 공고 5쪽(+4) → 목차 1 + 표 4 + 공고 5 + 회신 1 = 11번 ≈ 52초. 사이트들과 동시에 돌아 해외 전체 300초 영향 없음.
  - 올해 이력 dry-run(2026-12-10, `--baseline`): 요청 34번(목차 1 + 표 4 + 이름 검색 26 + 공고 1쪽 + 회신 1 + csrf 1), 159.6초. 반덤핑 사건 44(현행 13·조사 중 5·근년 반덤핑 22·근년 상계관세 4) 중 우리 품목 0,
    업무 공고 이름 검색 결과 저장 대상 0(걸린 1건은 처분이라 버림), 회신 2026년 10줄 중 수입 규제·우리 품목 0 → 새 줄 0, 기억 0.
  - 코드: `_adapters/overseas/tw-customs/`(parse·real·sample), `_lib/tw-customs.ts`, `_lib/tw-customs-view.ts`, `_lib/run-tw-customs.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--write`), 시험 `_lib/tw-customs.test.ts`(13개).
  - migration 초안 `supabase/migrations/20261210050047_regulation_overseas_tw_customs.sql`(docs source 29곳, measures source eu-a2m·jp-customs·tw-customs).
    2026-12-10 개발 DB 반영: 반영 전 지금 제약 값을 읽어 초안과 같음 확인(docs 28곳 + tw-customs, measures eu-a2m·jp-customs + tw-customs), 미반영 파일이 이것 하나뿐인지 확인 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법, 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-tw-customs.mjs --baseline --write`(요청 34번, 189.3초) → 저장 줄 0·기억 0·알림 0, 실행 기록 1줄(성공, 상태: 공고 id 2·회신 id 10·반덤핑 표 날짜 4, 처분·회사 글자 0).
    (첫 시도는 사용자 중단으로 멈춤, DB 에 쓴 것 없음 확인 뒤 다시 실행.)
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-tw-customs.mjs" --baseline --write`.

- **2026-12-10(93단계) 대만 經濟部國際貿易署(trade.gov.tw) 공고**(source `tw-trade`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA, 2026-12-10): robots.txt 는 파일이 아니라 사이트 HTML 화면(200 text/html, 76,457자, `<html lang="zh-Hant-TW">`, 12/9 처럼 robots 파일이 아님) → 규칙 없음.
    RSS /RSS/List.aspx?nodeID=39 200 text/xml. 403·412·429·503·사람 확인 화면이면 그날 멈춤(우회 안 함). 부르는 주소는 RSS·목록 데이터·상세·첨부(File.ashx) 4가지만.
  - 이용조건 「政府網站資料開放宣告」(/pages/detail.aspx?nodeid=4247&pid=723446, 2023-09-25): "…其得受著作權保護之範圍，採 政府資料開放授權條款-第1版 發布，以無償、非專屬，得再授權之方式提供公眾使用，
    使用者得不限時間及地域，重製、改作、編輯、公開傳輸或為其他方式之利用，開發各種產品或服務（簡稱加值衍生物）…使用者亦無須取得本機關之書面或其他方式授權；然使用時，應註明出處。"
    같은 화면 (二) "當事人自行公開或依法令公開之個人資料是否得被蒐集、處理及利用，使用者須自行依照個人資料保護法之相關規定…" → 公示送達을 버리는 근거.
    출처 줄(`tw-trade-view.ts`): "出處: 經濟部國際貿易署 經貿資訊網(trade.gov.tw), 政府資料開放授權條款-第1版. 공고 날짜·제목·CCC 코드·규정 코드를 옮기고 한국어 번역을 붙였습니다(가공)."
  - **公示送達 버리기(담당자 결정)**: 개인·회사 이름과 주소가 나오는 개인 정보. 제목이나 본문에 公示送達이 있으면 어댑터 parse 단계(`tw-trade/parse.ts isServiceByPublication`)에서 읽자마자 버린다.
    DB·로그·실행 기록·저장 폴더(--save-dir 는 버린 뒤의 줄만) 어디에도 제목·링크·pid·개수를 남기지 않고 상세도 열지 않는다(시험 "끝-끝: 公示送達…"). RSS 20줄 중 10줄, 목록 한 쪽 10줄 중 3줄이 公示送達(2026-12-10).
  - 감시: 매일 RSS 1번(약 20줄 ≈ 3~4주라 하루이틀 빠져도 놓치지 않음) → 처음 보는 pid 중 분류가 수출입 규정 변경·수출 통제·반덤핑·세이프가드인 공고만 상세 1번(발문 날짜·번호·본문·첨부).
    "等N項"(첫 품목만 글자로 나옴) 공고만 첨부 PDF 를 공고당 최대 3개(`parse.ts tablePdfs`, 담당자 결정): 明細表 → 附件 → 그 밖(번호 이름 115D2000499-01.pdf 등) 순서.
    이름에 明細表나 附件이 있으면 公告가 같이 있어도 연다("公告附件-…變更明細表.pdf"·"…公告及附件.pdf"), 그렇지 않고 公告·函·說明이 있으면 건너뜀. 明細表에서 CCC 를 찾으면 거기서 멈춘다.
    unpdf(이미 있는 패키지)로 CCC 번호만 꺼낸다(PDF 글자는 저장 안 함). 그 밖 분류·公示送達은 열지 않는다.
    받기·읽기 실패(시간 초과·HTTP 오류·PDF 아님·글자 추출 오류)는 "CCC 없음"이 아니라 실패 → 그 공고는 다음 날 다시(아래 pending). PDF 를 다 읽었는데 CCC 가 없을 때만 "첫 품목만 확인".
  - 남기는 규칙(담당자 결정): CCC 앞 6자리가 우리 품목(지금 목록 전체, 꺼진 품목 제외) HS6 과 맞거나, 제목·본문에 우리 품목 번체 이름이 있을 때만. 화학 류(28·29·31·38)만으로는 남기지 않는다.
    이름은 긴 것부터 맞추고 맞은 자리는 가린다("磷酸二氫銨"에 "磷酸"이 다시 걸리지 않음). 문서 종류: "대만 수출입 규정 변경"·"대만 수출 통제"·"대만 반덤핑·세이프가드". 날짜 = 發文日期(없으면 pubDate·목록 날짜).
  - 번체 이름(담당자 결정): `_lib/zh-hant.ts` 간체→번체 글자 표(품목 이름에 나오는 글자만, 바뀌는 글자 12개 + 같은 글자). 표에 없는 글자가 기본 품목 이름에 있으면 시험 실패,
    화면에서 더한 품목에 있으면 그 글자는 그대로 두고 실행 기록 note 에 "번체 표에 없는 글자"로 알림 → 사람이 표에 더한다.
  - **"等N項" 한계**: 첨부 PDF 에서 CCC 가 하나도 안 나오면 상세에 "대상 N개 품목 중 첫 품목만 확인(나머지는 원문 첨부에서 확인)". 2026년 "等N項" 14건은 모두 CCC 를 찾음(3차 dry-run).
  - **12/1 明細表 0개 원인(고침)**: 1차 dry-run 3개, 2차 0개. 다시 받으니 200·51,043바이트·%PDF-1.7·CCC 3개로 정상. 2차에서 번호 저장 파일이 없었던 것은 예전 `tableCodes` 가
    "PDF 아님"·"글자 추출 오류"를 null(= CCC 없음)로 돌려줄 때뿐 → 받기·읽기 실패를 "CCC 없음"으로 처리한 버그. 일시 실패의 정확한 종류는 기록이 없어 모름. 이제 실패는 던지고 그 공고는 pending.
  - tw-moj 연결: 공고 제목에 tw-moj 법령 이름(= tw-moj 줄 제목) + 修正·訂定·廢止가 있으면(조문 인용 "…法第" 은 뺌) 상세에 그 법령 줄 링크, tw-moj 줄 상세에는 "같은 법령 개정 공고(국제무역서)"(`overseas-screen.ts twTrade`).
  - 상태·중복: 실행 기록 `regulation-overseas-tw-trade` note "STATE:" = {seen: 본 RSS pid(公示送達 제외), pending: 못 끝낸 공고 pid·제목·날짜}. 열쇠 `tw-trade:<pid>` 로 한 번만.
    pending = 하루 요청 상한에 걸렸거나 상세·첨부 받기·읽기가 실패한 공고 → 다음 날 먼저(RSS 에서 밀려나도). 실패한 날도 상태를 남기므로 STATE 가 있는 가장 최근 기록을 성공 여부와 상관없이 쓴다
    (90~92단계는 성공 기록만. 줄 저장 실패면 상태를 남기지 않음). 실패가 있으면 실행은 실패로 기록 → 3일 연속이면 알림.
    94단계 고침: 지난 상태는 STATE 가 있는 기록만 골라 최신 1개(`loadLatestStateNote`, note like '% | STATE:%' limit 1). 예전에는 최근 60개 기록만 읽어 STATE 없는 기록이 60번 넘게 이어지면 첫 실행처럼 됐다.
  - **하루 요청 상한 30번**(RSS 포함, `TW_DAILY_MAX_CALLS`, 담당자 결정): 공고마다 시작 전에 남은 요청으로 끝낼 수 있는지(상세 1 + 等N項이면 PDF 3) 보고, 모자라면 pending → 다음 날 이어서.
    note 에 "다음에 이어서 N건(상한·실패)". --baseline 은 상한 없음.
    첫 실행(상태 없음)은 상태만(RSS 1번). 3일 연속 실패 알림 "해외 규제 · 대만 국제무역서 공고". migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀(jp-nite 와 같음).
  - 요청 수(06:30): 하루 RSS 1번 + 남길 수 있는 분류의 새 공고마다 상세 1 + ("等N項"이면) PDF 최대 3 = 공고당 최대 4. 요청 사이 2.5초, 실측 평균 요청당 3.2초(PDF 받기·읽기 포함).
    보통 날 RSS 1번(약 1초). 2026년 가장 많은 날(3/19·10/29, 규정 공고 3건) 최대 1 + 3×4 = 13번 ≈ 41초. 최악의 날은 상한 30번 ≈ 95초(남은 공고는 다음 날).
    사이트들과 동시에 돌아 해외 전체 300초에 영향 없음.
  - 올해 이력 dry-run(2026-12-10, `--baseline`): 1차(明細表 이름만) 요청 65번 204.5초 → 2차(첨부 PDF 최대 3개) 목록 22쪽 + RSS 1 + 상세 40 + PDF 18 = 요청 81번, 255.8초
    (손으로 1번 돌리는 명령이라 300초 제한과 무관). PDF 에서 CCC 를 찾은 공고 11건 모두 우리 품목 HS 와 맞지 않아(85·29·24·76·70·90·03류) 새 줄은 늘지 않음.
    3차(公告+明細表·附件도 열기, 실패는 pending): 요청 83번, 265.8초, PDF 20, CCC 찾은 공고 14/14, 실패 0, 새 줄 1(그대로).
    公示送達을 뺀 공고 82줄: 그 밖 42·수출입 규정 변경 26·반덤핑 12·수출 통제 2 → 새 줄 1(2026-09-10 대만 수출입 규정 변경, CCC 3102.21.90.00-7「其他硫酸銨」 수출 규정 코드 441, 품목 7 황산암모늄).
  - 코드: `_adapters/overseas/tw-trade/`(parse·real·sample), `_lib/tw-trade.ts`, `_lib/tw-trade-view.ts`, `_lib/zh-hant.ts`, `_lib/run-tw-trade.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--write`), 시험 `_lib/tw-trade.test.ts`(16개).
  - migration `supabase/migrations/20261210031001_regulation_overseas_tw_trade.sql`(source 28곳). 2026-12-10 개발 DB 반영: 미반영 확인(이 파일 하나뿐) 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법, 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-tw-trade.mjs --baseline --write`(요청 83번, 270.4초) → tw-trade 1줄(대만 수출입 규정 변경 | CCC 3102.21.90.00-7「其他硫酸銨」 수출 규정 코드 441,
    2026-09-10, 품목 7), "기준 등록" = 알림 0, 실행 기록 1줄(성공, seen 10·pending 0, 公示送達 글자 0 확인).
  - **운영 1회 명령**(migration 반영 뒤): `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-tw-trade.mjs" --baseline --write`.
    이미 저장한 열쇠는 건너뛰므로 06:30 이 먼저 돌았어도 다시 들어가지 않는다.

- **2026-12-10(92단계) 일본 NITE-CHRIP 업데이트 이력(chem-info.nite.go.jp)**(source `jp-nite`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA): robots.txt 는 503 "Access denied."(2026-12-09·10, 읽지 못함), 업데이트 이력 /chem/chrip/chrip_search/html/update.html 200.
    403·412·429·503 이거나 사람 확인 화면이면 그날은 멈춘다(우회하지 않음). 업데이트 이력 화면과 별지 폴더 밖 주소는 부르지 않는다(물질 검색 화면 안 씀).
  - 이용조건 condUse.html: 상업 이용 가능, 출처·가공 표시, 대량 통신이면 막을 수 있음, "CAS 登録番号を再配布することは禁じられています".
    → CAS 는 맞추는 데만 쓰고 저장 글·열쇠·화면·메일·실행 기록 어디에도 넣지 않는다. 한 번에 하나, 요청 사이 3.5초.
    출처 줄(`jp-nite-view.ts`): "出典: NITE化学物質総合情報提供システム(NITE-CHRIP). 회차 날짜·법 이름·추가/삭제를 옮기고 한국어로 정리했습니다(가공). CAS 번호는 표시하지 않습니다."
  - 감시: 업데이트 이력 1번 → 처음 보는 회차 날짜가 있으면 그 회차 별지(CHRIPver<날짜>sub.xlsx)만 받는다. 시트 이름 = 정보원 ID.
    남김 정보원(담당자 결정, `jp-nite.ts KEEP_SOURCE_IDS` 58개: 化審法·化管法·毒劇法·安衛法·消防法·食品衛生法 등 일본 법 + 국제 조약·REACH·TSCA·중국·한국·대만 규제)에서 우리 품목 CAS 가 있는 줄만
    "일본 화학물질 목록 추가·삭제·수정"으로 남긴다. 제외(`EXCLUDE_SOURCE_IDS`, 앞이 GI_·CI_·TD_): 一般情報·GHS 분류·産業衛生学会·IARC 등 제3자 권리 자료, 인벤토리·이름 공표 같은 목록 정비.
    지정 취소 목록(정보원 이름에 （取消）, 지금은 RJ_01_021 化審法：（取消）優先評価化学物質, 담당자 결정): 문서 종류 "일본 화학물질 지정 취소", 追加 → "지정 취소", 削除 → "지정 취소 철회",
    상세 맨 위에 쉬운 말 한 줄("우선평가화학물질 지정에서 빠짐"). （取消）가 붙은 정보원이면 모두 같은 규칙(`jp-nite.ts niteChangeView`, 지정 이름 한국어가 없으면 일본어 그대로). 열쇠는 원문 변경 그대로.
    처음 보는 정보원 ID 시트는 저장하지 않고 실행 기록 note 에 "새 정보원" 이름만. 상태(본 회차 날짜)는 실행 기록 `regulation-overseas-jp-nite` note "STATE:", 같은 줄은 열쇠로 한 번만.
  - 첫 실행(상태 없음)은 상태만(별지 받지 않음, 요청 1번). 올해 이력은 `--baseline`(기본 `--since=2026-01-01`) → "기준 등록"(카드·메일·"새 문서"에 넣지 않음).
  - 요청 수: 하루 1번 + 새 회차 날만 별지 1번(회차는 한두 달에 한 번). 사이트들과 동시에 돌아 해외 전체 300초 영향 없음.
    migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀(상태가 그대로라 다음에 다시).
  - dry-run(2026-12-10): 기본 = 요청 1번 0.6초, 회차 159(상태만). `--baseline` = 요청 8번 25.5초, 2026년 별지 7개, 남김 시트 58·제외 61,
    새 줄 1(2026-06-17 일본 화학물질 지정 취소 | 化審法：（取消）優先評価化学物質（지정 취소）, 품목 12).
  - 코드: `_adapters/overseas/jp-nite/`(parse·real·sample), `_lib/jp-nite.ts`, `_lib/jp-nite-view.ts`, `_lib/run-jp-nite.mjs`(기본 dry-run, `--baseline [--since=]`, `--save-dir`, `--sample-dir`, `--write`), 시험 `_lib/jp-nite.test.ts`(8개).
  - migration `supabase/migrations/20261210024508_regulation_overseas_jp_nite.sql`(source 27곳). 2026-12-10 개발 DB 반영: 미반영 확인(이 파일 하나뿐) 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법, 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-jp-nite.mjs --baseline --write`(요청 8번, 26.7초) → jp-nite 1줄(일본 화학물질 지정 취소 | 化審法：（取消）優先評価化学物質（지정 취소）, 2026-06-17, 품목 12),
    "기준 등록" = 알림 0, 실행 기록 1줄(성공, 상태 159회차). 저장 줄·실행 기록에 CAS 모양 글자 0 확인.
  - **운영 1회 명령**: migration 반영 뒤 `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-nite.mjs" --baseline --write`.
    이미 저장한 열쇠는 건너뛰므로 06:30 이 먼저 돌았어도 다시 들어가지 않는다.

- **2026-12-10(91단계) 일본 후생노동성(mhlw.go.jp) "職場における化学物質対策" 新着**(source `jp-mhlw`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA): robots.txt 200(/cgi-bin/·/images/·회수 안내 화면 1개만 Disallow), 화면 /stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/anzeneisei03.html 200.
  - 이용조건 /chosakuken/index.html: "当ホームページで公開している情報…は、特記されていない限り厚生労働省に帰属し、権利表記の記載がない限り「公共データ利用規約（第1.0版）」（PDL1.0）に準拠した利用条件の下で、利用することができます。"
    출처 "出典：厚生労働省ホームページ（当該ページのURL）", 가공 "編集・加工等を行ったことを記載してください。また編集・加工した情報を、あたかも国（又は府省等）が作成したかのような態様で公表・利用してはいけません。"
    상업 이용은 후생성 화면에 따로 없고 PDL1.0 원문 "商用利用も可能です". 출처 줄(`jp-mhlw-view.ts`): "出典: 厚生労働省ホームページ(mhlw.go.jp). 제목·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공)."
  - 화면: 서버 HTML, <h3>新着情報</h3> 아래 11줄(2026-12-10), 줄마다 날짜 없음(맨 위 "NEW"만), 더 보기·과거 목록 없음, 연결 화면에도 게시일 칸 없음(본문 문장 속 전각 날짜뿐).
    링크: 후생성 HTML 10·PDF 1. RSS /stf/news.rdf(134줄, 11-26~12-10)는 분류에 걸리는 줄 0 → 쓰지 않음.
  - 남기는 줄(제목, 담당자 결정): 代替化学名 → "대체화학명 지침"(PDF 줄도 제목으로, 열지 않음) / 特化則·有機則·安衛令·安衛則 등 → "작업장 화학물질 규칙 개정" /
    ラベル·ＳＤＳ·通知対象物·リスクアセスメント対象物 + 対象物質·通知対象物·見直し·追加·削除 → "라벨·SDS 대상물질"(意見聴取·募集·パブコメ면 "… 의견 모집") / 제목에 우리 품목 일본어 이름 → 그 분류("작업장 화학물질 안내").
    세미나·설명회·보조금·설문·상담 안내·의견교환회는 저장 안 함. 관련 품목은 이름이 걸렸을 때만, 없으면 "화학물질 전반"(+ (i) 대상 물질은 원문 첨부에서 확인).
  - 감시(90단계 방식): 처음 보는 링크 주소의 줄만 새 줄(찾은 날). 상태(주소·제목 지문)는 실행 기록 `regulation-overseas-jp-mhlw` note "STATE:", 지난 상태 = STATE 가 있는 가장 최근 성공 기록,
    열쇠 `mhlw:<주소>` 로 한 번만. 남길 새 HTML 줄만 연결 화면 1번(의견 시작일·마감일 「…まで（必着）」). 상세 "의견 마감: 날짜"에 지난 날이면 보일 때 "(마감 지남)".
  - 첫 실행(담당자 결정): 11줄 상태 + 날짜를 읽은 남길 줄만 "기준 등록"(알림 없음, 처음 본 날 = 그 날짜 09:00): 라벨·SDS 의견청취(의견 시작일 없음 → 마감일 2026-10-19),
    대체화학명 지침 공시(본문 첫 날짜 2026-02-20). 代替化学名等作成マニュアル(PDF)은 날짜를 몰라 상태만. 나머지 8줄은 남기지 않는 분류라 상태만.
  - e-Gov 와 나눈 기준: jp-egov 는 감시 법령 목록이 아니라 우리 품목 이름으로 검색 → 労働安全衛生規則(2026-07-29)·労働安全衛生法施行令(2026-06-17)은 이미 있음, 特化則은 없음.
    후생성 新着(의견청취·지침·안내)은 성령·정령 본문이 아니라 같은 문서 0. 규칙·라벨·SDS 줄은 최근 7일 안에 새로 잡힌 e-Gov 노동안전위생 줄이 있으면 상세에 "같은 무렵 e-Gov 개정" 링크만.
  - 요청 수: 하루 화면 1번 + 남길 새 줄 상세(드묾). 사이트들과 동시에 돌아 해외 전체 300초 영향 없음. 첫 실행 dry-run 요청 3번(화면 1 + 상세 2, 5.6초).
    migration 전에는 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀(상태가 그대로라 다음에 다시).
  - 코드: `_adapters/overseas/jp-mhlw/`(parse·real·sample), `_lib/jp-mhlw.ts`, `_lib/jp-mhlw-view.ts`, `_lib/run-jp-mhlw.mjs`(기본 dry-run, `--baseline`, `--save-dir`, `--sample-dir`, `--write`), 시험 `_lib/jp-mhlw.test.ts`(9개).
  - migration `supabase/migrations/20261210022937_regulation_overseas_jp_mhlw.sql`(source 26곳). 2026-12-10 개발 DB 반영: 미반영 확인(이 파일 하나뿐) 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법, 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-jp-mhlw.mjs --write`(요청 3번) → jp-mhlw 2줄(라벨·SDS 대상물질 의견 모집 2026-10-19, 대체화학명 지침 2026-02-20), 모두 "기준 등록" = 알림 0, 실행 기록 1줄(성공, 상태 11줄).
  - **운영 1회 명령**: migration 반영 뒤 `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-mhlw.mjs" --baseline --write`.
    `--baseline` = 지난 상태가 있어도 첫 실행처럼 남길 줄을 기준 등록으로(이미 저장한 열쇠는 건너뜀). 06:30 이 먼저 돌아 상태만 남은 뒤에 돌려도 2줄이 기준 등록(알림 없음)으로 들어가고,
    06:30 이 이미 2줄을 넣었으면 0줄(시험 `jp-mhlw.test.ts` "운영 --baseline", 개발 DB 에서 `--baseline` 다시 돌려 새 줄 0 확인).
- **2026-12-10(90단계) 일본 농림수산성(maff.go.jp) 비료 고시·통지 목록**(source `jp-maff`) — 코드·화면·06:30 연결. migration·첫 기준은 2026-12-10 개발 DB 반영(아래).
  - 막힘 확인(우리 UA): robots.txt 200(공사 입찰 파일 폴더 9개만 Disallow), 목록 /j/syouan/nouan/kome/k_hiryo/kokuji.html 200. 경산성(89단계)과 달리 막히지 않음.
  - 이용조건 /j/use/link.html: "…権利表記の記載がない限り「公共データ利用規約（第1.0版）」…（PDL1.0）に準拠した利用条件の下で、利用することができます。"
    출처 "出典:農林水産省ウェブサイト(当該ページのURL)", 가공 "編集・加工等を行ったことを記載してください。なお、編集・加工した情報を、あたかも国(又は府省等)が作成したかのような態様で公表・利用してはいけません。"
    상업 이용은 농수성 화면에 따로 없고 PDL1.0 원문 "商用利用も可能です". 출처 줄(`jp-maff-view.ts`): "出典: 農林水産省ウェブサイト(maff.go.jp). 제목·번호·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공)."
  - 목록(UTF-8, 서버 HTML, 쪽 넘김 없음): 告示 23줄·通知 22줄, 줄 = 번호·짧은 제목·원문 PDF 링크("(PDF : 1,063KB)")·처음 고시 날짜·번호. 개정 날짜·최종 갱신일 표시 없음(응답 헤더 Last-Modified 는 있음, 2026-11-18).
    2026년 날짜 줄 0. 공정규격(07번, 1986 제284호)은 바뀐 비료 종류가 PDF 안에만 → "바뀐 내용은 원문에서 확인".
  - 감시(담당자 결정): 목록 글자만 본다 — 새 줄, 번호·날짜·제목 바뀜, PDF 크기 글자 바뀜(같은 이름 PDF 를 바꿔 넣음), 줄 없어짐, 주소만 바뀐 같은 줄(제목 같음)은 개정. PDF·HEAD 요청 없음, RSS 안 씀(최근 40건에 비료 0).
    지금 상태(줄마다 열쇠·번호·제목 지문·날짜·PDF 크기)는 실행 기록 `regulation-overseas-jp-maff` note 의 "STATE:" 뒤 JSON(성공한 날만). 첫 실행은 기준만(줄 없음).
    문서 종류: 告示 "비료 고시"/"비료 고시 개정"/"비료 고시 삭제"(공정규격이면 "비료 규격 고시…"), 通知 "비료 통지"/"비료 통지 개정"/"비료 통지 삭제".
  - 관련 품목(담당자 결정): 한국 「비료 공정규격 설정」 표(law-items.ts 74단계, 표는 그대로, 읽기 함수 `ruleTableItemNos`만 더함) 5개(요소·염화암모늄·황산암모늄·소다회·질산칼슘)
    + 일본 비료 관련 4개(`jp-maff.ts JP_FERT_EXTRA`: 질산칼륨·MAP·DAP·MKP, 근거 "원문 확인 필요"). 품목 번호가 아니라 CAS 로 지금 품목 목록과 연결.
  - e-Gov 와 나눈 기준: 고시·통지는 e-Gov 법령 API 에 없어 jp-egov 와 같은 문서가 없다(jp-egov 의 肥料 줄은 「肥料の品質の確保等に関する法律施行規則」 1줄, 성령).
    최근 7일 안에 e-Gov 비료 법령 줄이 새로 잡혔으면 상세에 "같은 무렵 e-Gov 개정" 링크만 적고, 다른 문서라 메일은 따로 둔다.
  - 요청 수: 하루 목록 1번(0.3초). 사이트들과 동시에 돌아 해외 전체 300초 영향 없음. migration 전에는 바뀐 줄 저장에서 출처 제약에 걸리면 저장·실행 기록 없이 건너뜀(상태가 그대로라 다음에 다시 잡힘).
    첫 실행(기준)은 저장할 줄이 없어 migration 이 없어도 상태가 남는다.
  - dry-run(2026-12-10, 요청 1번): 기준 등록, 목록 45줄(告示 23·通知 22), 바뀐 줄 0, 관련 품목 9개. 올해 이력은 목록에 2026년 줄이 없어 0줄(이력으로 넣을 것 없음).
  - 코드: `_adapters/overseas/jp-maff/`(parse·real·sample), `_lib/jp-maff.ts`, `_lib/jp-maff-view.ts`, `_lib/run-jp-maff.mjs`(기본 dry-run, `--save-dir`, `--sample-dir`, `--write`), 시험 `_lib/jp-maff.test.ts`(9개).
  - 지난 상태 읽기(`latestState`): 최근 실행 기록 60줄 중 "STATE 가 있는 가장 최근 성공 기록". 실패한 날·STATE 없는 기록은 건너뛴다(첫 실행처럼 다시 기준만 남기지 않음).
    바뀐 줄 열쇠는 날짜가 아니라 "줄 + 바뀐 뒤 상태 지문"이고 이미 저장한 열쇠는 다시 넣지 않는다(줄 저장 뒤 실행 기록 저장만 실패해 다음 날 같은 변경을 다시 찾아도 알림 한 번).
  - migration `supabase/migrations/20261210021137_regulation_overseas_jp_maff.sql`(source 25곳). 2026-12-10 개발 DB 반영: 미반영 확인(이 파일 하나뿐) 뒤 이 파일 하나만
    `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기), 샘플 데이터 없이.
  - **첫 기준(2026-12-10, 허락 뒤)**: `run-jp-maff.mjs --write`(요청 1번) → 문서 줄 0, 알림 0, 실행 기록 1줄(성공, 상태 45줄 = 告示 23·通知 22, note 5,889자). 다음 실행은 "매일"·바뀐 줄 0.
- **2026-12-10(89단계) 일본 경제산업성(meti.go.jp) 화심법·물질 지정 공시·안보무역관리 — 1단계 시험에서 멈춤**(코드·DB 변경 없음)
  - robots.txt: 우리 UA(regulation-monitor/1.0)로 403 + 본문은 경산성 "페이지 없음" 화면(「指定されたページまたはファイルは存在しません」 / "Page Not Found", 5,045바이트).
    → "robots 없음(페이지 없음 화면, 12/9 브라우저 확인과 같음)"으로 기록(담당자 결정 A안).
  - 이어서 보낸 첫 요청 화심법 첫 화면(/policy/chemical_management/kasinhou/index.html, 12/9 브라우저에서는 열림)도 403 + robots.txt 응답과 글자까지 같은 "페이지 없음" 화면.
    접근 거부 문구·사람 확인 화면은 아님. 있는 화면이 우리 요청에만 "없음"으로 오므로 자동 요청을 막는 것으로 보고 멈춤(다른 UA·우회 시도 없음). 요청 2번.
  - 다음: 경산성 연결은 보류. 다시 하려면 담당자가 경산성에 자동 수집 허용 여부를 묻거나, 다른 공식 경로(e-Gov 등)로 같은 내용을 받을 수 있는지 먼저 본다.
- **2026-12-10(88단계) 일본 세관(customs.go.jp) 새 소식·특수관세 표·사전교시 회답**(source `jp-customs`) — 코드·화면·06:30 연결. migration·기준 저장은 2026-12-10 개발 DB 반영(아래).
  - 이용조건(2026-12-10 우리 UA 로 읽음): 이용규약 /kiyaku.htm "当ホームページで公開している情報は、別の利用ルールが適用されるコンテンツを除き、どなたでも利用ルールに従って、複製、公衆送信、
    翻訳・変形等の翻案等、自由に利用できます。商用利用も可能です。" 세부 /kyotsu/rules.htm: 별도 표기가 없으면 PDL1.0(디지털청). 세관 고유 출처 기재 예 없음 →
    PDL1.0 "本コンテンツを利用する際は出典を記載してください" + 가공하면 "編集・加工等を行ったこと及びその主体を記載". 별도 규칙은 세관 로고·캐릭터뿐.
    출처 줄(`jp-customs-view.ts CUSTOMS_SOURCE_LINE`): "일본: 출처 税関ホームページ(customs.go.jp), PDL1.0. 제목·번호·날짜·세율·링크를 옮기고 제목은 AI 번역(가공)했습니다."
  - robots.txt: "User-agent:* / Disallow:"(전부 허용), sitemap 있음, RSS 없음. UA regulation-monitor/1.0, 2.5초 간격, 403·412·429·503·사람 확인이면 멈춤. PDF 는 받지 않음.
  - 코드: `_adapters/overseas/jp-customs/`(parse·real·sample), `_lib/jp-customs.ts`(맞추기·계획·저장·실행), `_lib/jp-customs-view.ts`(화면 글자), `_lib/run-jp-customs.mjs`(기본 dry-run, `--history`, `--save-dir`, `--sample-dir`), 시험 `_lib/jp-customs.test.ts`(10개).
  - 새 소식 /news/index.htm(Shift_JIS, 쪽 넘김 없음, 그해 1월부터 한 화면, 날짜에 연도 없음 → 위에서부터 월이 커지면 전 해): 저장은 제목에 우리 품목 일본어 이름(일본 이름 규칙 그대로)·HS 가 있는 줄 = "세관 공지",
    品目表·분류 개정(統計品目表·関税率表解説·分類例規) = "품목 분류 개정"(관련 품목 "확인 필요"). 특수관세 공지도 우리 품목일 때만(2026: 화학 전반 11·비화학 23줄은 저장 안 함, 담당자 결정). 키 = 날짜 + 제목.
  - 특수관세 /tokusyu/kazeikamotsu_index.htm(부과 중, 2026-12-10 반덤핑 9건)·chosakamotsu_index.htm(조사 중 3건, 링크 목록): 우리 품목(対象品目 HS 6자리·이름) 줄만
    `regulation_overseas_measures`(source jp-customs, measure_type "부과 중:不当廉売関税", hs6 = 우리 품목 HS)에 기억. 지금 걸린 조치는 목록에 없고 품목 상세 '현재 적용 규제'에 "일본 세관: 반덤핑 부과 중 …" 한 줄.
    새로 생김(부과·조사 시작)·세율 바뀜·기간 연장/바뀜·근거 정령 바뀜·끝남(조사 끝남) 날만 변경 줄. 2026-12-10 우리 품목 0건(화학류 5건은 수산화칼륨·탄산칼륨·비스페놀A 등).
  - 사전교시 회답: POST /searchsv/Result, 처리일 이후(以降)·처리일 내림차순 100건씩(StartRange·EndRange). 매일 최근 45일(약 3쪽) → 세번 앞 6자리 = 우리 HS 또는 一般的品名에 우리 일본어 이름 →
    걸린 새 회답만 상세 1번(税関·関税率·分類理由·法令). 키 = 등록번호 + 세번(같은 등록번호에 품목 줄 여럿, 2026: 41건). 2026: 1,812건(19쪽 47초) 중 우리 품목 1건(27. 포도당 1702.30 "含水結晶ぶどう糖", 법령 食品衛生).
  - e-Gov 연결: 특수관세 변경 줄의 근거 정령 이름이 최근 7일 안에 새로 잡힌 jp-egov 줄 제목과 같으면 "e-Gov 정령과 같음"(카드·메일에 다시 넣지 않음, 상세 "같은 정령(e-Gov)" 링크).
    2026-12-10 jp-egov 55줄에 반덤핑·상계·긴급관세 정령 0줄.
  - 처음(성공한 실행 기록 없음 또는 `--history`)은 "기준 등록"(알림 없음, 처음 본 날 = 날짜 09:00). 실행 기록 `regulation-overseas-jp-customs`, 3일 연속 실패면 "해외 규제 · 일본 세관(customs.go.jp)".
    migration 전에는 저장 단계에서 출처 제약에 걸려 저장·실행 기록 없이 건너뜀(요청은 함, vbpl 처럼 요청 전에 알 방법이 없음 — 새 표가 아니라 기존 표 제약이라).
  - 요청 수: 매일 = 새 소식 1 + 부과 중 1 + 조사 중 1 + 사전교시 검색 화면 1 + 결과 약 3쪽 + 걸린 새 회답 상세(드묾) ≈ 7번, 약 17초. 사이트들과 동시에 돌아 해외 전체(가장 긴 영국) 영향 없음.
    2026 이력(`run-jp-customs.mjs --history --since=2026-01-01`) = 24번 59초(PC 명령).
  - 이력 dry-run(2026-12-10, 요청 24번 / 받아 둔 화면 0번 같은 결과): 기준 11줄 = 품목 분류 개정 10(統計品目表 6·分類例規 2·関税率表解説+分類例規 2) + 품목 분류 회답 1(포도당), 특수관세 기억 0, 알림 0.
  - 일본어 이름(담당자 결정): 13 STPP トリポリリン酸ナトリウム(+ トリポリりん酸ナトリウム·三りん酸ナトリウム), 26 CMC カルボキシメチルセルロースナトリウム(+ カルボキシメチルセルロース),
    27 포도당 ぶどう糖(+ グルコース·ブドウ糖). 다른 표기는 `overseas-names.ts JA_ALT`(일본 출처 jp-egov·jp-customs 공통).
    e-Gov 2026 이력 dry-run(세 품목만, 요청 8번): 새 줄 5(모두 27 포도당: 農林水産省組織令·組織規則, 沖縄総合事務局組織規則, 臨床検査技師法施行規則, 労災保険法施行規則) +
    기존 줄 품목 더함 5(関税定率法 13·26·27, 食品表示基準·商標法施行規則·関税定率法施行令·関税暫定措置法 27).
    → 담당자 결정: 26 CMC·27 포도당은 e-Gov 에서도 "제목에 이름이 있을 때만"(`TITLE_NAME_OR_CAS` jp-egov, 미국·영국과 같게, CAS 검색이 없어 이름 1번 + 제목 확인).
      다시 dry-run(요청 8번): 새 줄 0, 기존 줄 품목 더함 1(関税定率法에 13 STPP, 본문의 三りん酸ナトリウム 등 — 이력 실행 때만 고쳐지고 매일 실행은 기존 줄 품목을 바꾸지 않음). 저장한 것 없음.
  - migration `supabase/migrations/20261210014645_regulation_overseas_jp_customs.sql`: regulation_overseas_docs.source(24곳) 와 regulation_overseas_measures.source('eu-a2m','jp-customs').
    2026-12-10 개발 DB 반영: 미반영 확인(이 파일 하나뿐, 제약 이름 regulation_overseas_measures_source_check 확인) 뒤 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기), 샘플 데이터 없이.
  - **기준 저장(2026-12-10, 허락 뒤)**: `run-jp-customs.mjs --history --since=2026-01-01 --write`(요청 24번 60초) → jp-customs 11줄(품목 분류 개정 10·품목 분류 회답 1), 모두 "기준 등록"·처음 본 날 = 날짜 09:00,
    알림 대상 0, 특수관세 기억 0, collection_runs `regulation-overseas-jp-customs` 1줄(성공). 같은 화면으로 다시 돌리면 새 줄 0·알림 0.
- **2026-12-10(12단계) 베트남 국가 법률 DB(vbpl.vn) 보조 확인: 저장한 베트남 문서의 효력 상태·시행일** — 코드·화면·06:30 연결·dry-run 까지. migration 은 2026-12-10 개발 DB 반영, 첫 기준 저장은 허락 뒤.
  - 이용 근거: 시행령 52/2015/NĐ-CP(국가 법률 데이터베이스, 2023 개정, 유효) 제18조 2항 "기관·조직·개인은 이 DB 의 문서를 무료로 활용·사용할 권리가 있다". 상업 이용 금지 문구 없음.
    사이트 안 약관 화면은 없다. 2026년 법무부가 대체 시행령을 만드는 중 → 나오면 다시 확인. 앞선 시험 구현은 이용조건 확인 전이라 지웠고, 12/10 근거 확인 뒤 다시 넣음.
  - robots.txt(2026-12-10, UA regulation-monitor/1.0): `Allow: /` · `Disallow: /api/` · `Disallow: /Pages/` · Sitemap https://vbpl.vn/sitemap.xml.
    **/api/·/Pages/ 는 어떤 이유로도 부르지 않는다**(어댑터 isBlockedVbplPath 가 막고, 다른 주소로 보내도 따라가지 않음). 사이트맵과 상세 화면(/van-ban/chi-tiet/…) HTML 만.
  - 코드: `_adapters/overseas/vn-vbpl/`(parse·real·sample), `_lib/vn-vbpl.ts`(고르기·계획·저장·실행), `_lib/vn-vbpl-view.ts`(화면 글자), 실행 `_lib/run-vn-vbpl.mjs`(기본 dry-run),
    시험 `_lib/vn-vbpl.test.ts`(14개). 06:30 해외 확인(`overseas-check.ts runOverseasCheck`)이 사이트들과 동시에 부른다(매일 실제 실행만, 시험·이력 실행은 안 부름).
  - 범위: 새 문서의 기준은 그대로 전자관보(vn-congbao). vbpl 은 이미 저장한 켜진 vn-vanban·vn-congbao 줄만(같은 번호면 vn-vanban). 지방 사이트맵(3·4)은 안 씀.
  - 사이트맵: 색인의 "Trung ương"(1·2)만. 파일마다 5,000줄·약 4MB, lastmod 가 최근인 순서 = 최근에 고친 중앙 문서 1만 건(2026-12-10 lastmod 04-16 ~ 12-09).
    lastmod = 상세 updatedDate(베트남 시간)의 UTC 날짜(9건 모두 같음). 시행되며 효력 상태가 자동으로 바뀔 때 lastmod 도 바뀐 예(14/2026 시행일 00:00:02).
  - 짝짓기: 우리 번호 ↔ slug 가 "<종류>-(so-)<번호>-" 로 시작하는 주소(번호가 slug 안에만 있으면 아님: 428·128/2026, 통합본 제목 속 번호). 상세 docNum 이 같아야 짝.
    짝지은 주소는 기억(regulation_vbpl_links) → 사이트맵에서 빠져도 주 1회 연다. 못 짝지은 문서는 매일 사이트맵과 다시 맞추고, 나타나면 그때 짝.
  - 상세에서 읽는 값(initialDoc): docNum·effFrom·effStatus{name,code}·updatedDate. 효력 종료일 칸 없음, documentRelatedList 는 부록 파일(APPENDIX)뿐,
    개정·대체·효력 이력·통합본 관계는 /api/ 로만 → "효력 끝남 예정"·"고치는 문서 생김"은 만들지 않음(PM 12-10).
  - 알림(해외 문서 줄, source vn-vbpl, 종류 "효력 상태 바뀜"·"통합본 생김", 제목 "<번호> <우리 제목>", 품목은 우리 줄 그대로):
    효력 상태가 Hết hiệu lực toàn bộ/một phần·Ngưng hiệu lực(một phần)·Không còn phù hợp 로 바뀔 때만. 빈칸→Còn hiệu lực, Chưa có hiệu lực→Còn hiệu lực 등은 짝 표 status_log 에 기록만.
    우리 제목과 같은 통합본(VBHN, slug: 종류 같고 제목 부분이 같음)이 새로 나타나면 "통합본 생김(개정됐을 수 있음, 원문 확인)" 한 번.
    시행일: 우리 시행일이 비고 vbpl 에 있으면 조용히 채움(기존 값 덮어쓰지 않음). vbpl 시행일이 바뀌면 기록만.
    첫 실행(짝 표 비어 있음)·처음 보는 문서·처음 상세 읽는 날은 기준만(알림 없음).
  - 화면: 베트남 문서 상세 "효력 상태(베트남 국가 법률 DB 기준)" = 상태(한국어 + 원문, 비면 "효력 상태 미표시(vbpl)")·시행일·확인 날·vbpl 링크·통합본 링크 + 출처 줄
    "베트남 국가 법률 데이터베이스 vbpl.vn(법무부), 시행령 52/2015/NĐ-CP 제18조에 따라 무료 이용. 효력 상태·날짜·링크만 표시." 짝 표가 없으면(migration 전) 이 칸 없음.
  - 실행 기록: collection_runs source `regulation-overseas-vn-vbpl`, 3일 연속 실패면 "해외 규제 · 베트남 국가 법률 DB(vbpl.vn)" 팝업·메일(failure-streak.ts).
    짝 표가 없으면(migration 전) 06:30 은 요청 없이 건너뛰고 기록도 남기지 않음.
  - 요청 수: 매일 = 색인 1 + 중앙 2 + 상세(새 짝·lastmod 바뀜·처음 확인, 보통 0~1) ≈ 3~4번, 약 10~15초. 주 1회(서울 일요일) = 사이트맵 3 + 짝지은 문서 전체(지금 9) ≈ 12번, 약 31초
    (2026-12-10 실제 dry-run 12번 31.3초, 24/2026 상세 5.4MB). 사이트들과 동시에 돌아 해외 전체(가장 긴 영국 약 140~170초) 300초 안.
    일요일 이유: 해외 출처는 모두 매일 돌지만 서울 일요일 06:30 앞 24시간은 베트남·인도·EU 토요일, 미국 금요일 밤~토요일이라 관보·법령 게시가 가장 적어
    새 문서 상세·부속표·제목 번역 요청이 가장 적다(실행 기록은 12/2~12/9 손 실행뿐이라 요일별 숫자로는 정하지 못함).
  - dry-run(2026-12-10, 받아 둔 화면 요청 0번 / 실제 사이트 요청 12번 같은 결과): 우리 문서 13 → 짝 표 기준 13줄(짝 9·못 짝지음 4: 01·02/2026/TT-BCT, 09/2026/TT-BQP, 60/2026/TT-BYT),
    효력 상태 Còn hiệu lực 8·미표시 1(275/2026), 시행일 9건 모두 우리 값과 같음 → 처음 채울 시행일 0, 통합본 기준 2(01/2026 ↔ 32/VBHN-BCT, 02/2026 ↔ 33/VBHN-BCT), 알림 0.
  - 저장 구조: `supabase/migrations/20261209180340_regulation_overseas_vbpl_links.sql` = regulation_overseas_docs.source 에 'vn-vbpl' + 새 표 regulation_vbpl_links(doc_source+doc_key 하나에 한 줄).
  - **2026-12-10 개발 DB 반영**: 미반영이던 내 migration 3개를 시간 순서대로 이 파일 하나씩 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기), 샘플 데이터 없이:
    20261209145912(in-bis) → 20261209165405(베트남 초안 칸) → 20261209180340(vbpl). 반영 뒤 source 제약에 in-bis·vn-chinhphu-draft·vn-vbpl, 초안 칸 4개, 짝 표 있음. 폴더의 미반영 파일 0.
    저장(BIS 기준 13줄·in-dcpc id 305 요소 재분류·초안 기준 2줄·vbpl 짝 표 13줄)은 dry-run 만, 허락 대기.
  - **2026-12-10 저장(허락 뒤)**: ① in-bis 기준 13줄(`run-overseas-check.mjs --source=in-bis`, 요청 2번, 처음 본 날 = 관보 날짜, 끝의 제목 번역 13건 API 1번 — 다른 번역 대기 0건이었음),
    ② in-dcpc id 305 한 줄만 품목 없음·"화학 전반" → 2 요소·"AUS 32"(조건부 고침, 공포일·처음 본 날 2024-02-29 그대로, 나머지 137줄 안 건드림),
    ④ vbpl 짝 표 13줄(`run-vn-vbpl.mjs --write`, 요청 12번 34초, 알림 0·시행일 채움 0·통합본 기준 2). 같은 값으로 다시 돌리면 요청 3번(사이트맵)·상세 0·변경 0.
  - 정부 포털 초안 이력 dry-run(2026-01-01~, 저장 안 함): 목록 25쪽 + 관련 초안 상세 11 = 36번(2.5초 간격). 255줄 → 저장 후보 11, 제외(종합본) 14, 빠짐 230.
    후보 중 7717(의견수렴 2025-12-18 시작)은 마지막 쪽에 섞인 since 앞 줄 → 이력 실행은 시작일(없으면 마감일)이 since 앞인 마감 줄을 빼게 고침(`collectDraftList`). 범위 안 후보 10.
  - **2026-12-10 PM: "xuất khẩu"·"nhập khẩu" 는 혼자 걸지 않음** — 같이 나오는 말(thuế·biểu thuế·danh mục hàng hóa·cấm·hạn chế·hạn ngạch·tạm ngừng·giấy phép·kiểm tra chuyên ngành)이
    제목에 있을 때만(DRAFT_TRADE_PAIRED·DRAFT_TRADE_COMPANIONS, 걸린 이유 "nhập khẩu + thuế"). 같이 나오는 말은 성조까지 그대로 비교(viExactHas: 성조를 지우면 "cấm"→"cam kết", "thuế"→"thuê" 에도 걸림).
    품목 이름·HS·화학 단어·기존 관세 단어(thuế xuất/nhập khẩu, biểu thuế …)는 그대로.
    이력 dry-run 다시(받은 화면 저장 `--save-dir`, 실제 요청 32번 = 목록 25 + 관련 상세 7, 같은 화면으로 다시 돌리면 요청 0번·같은 결과): 248줄(2026-01-01 앞 7줄 빠짐) → 저장 후보 7
    (7971 약전, 7958 AHTN 2028, 7949 농약 목록, 7849 수출입 물품 세무 관리, 7804 농약 목록 통지 개정, 7792 수입 우대세율 시행령 기한 연장, 7730 수출세율 개정), 제외 12, 빠짐 229.
    새로 빠진 줄: 7924(수입 식물 흙 동반·재배지역 코드 시행령 38/2026 개정), 7812(중국 국경 스마트 관문 세관 감독), 7762(세관 창고·집하장 시행령).
  - **2026-12-10 저장(허락 뒤)**: `run-vn-drafts.mjs --history --since=2026-01-01 --write`(요청 32번) → 개발 DB vn-chinhphu-draft 7줄, 모두 "기준 등록"(처음 본 날 = 게시일),
    알림 대상(카드·메일·새 문서) 0, collection_runs regulation-vn-drafts 1줄. 같은 화면으로 다시 돌리면 새 줄 0·고칠 줄 0.
    정부 포털 초안은 아직 06:30 에 붙이지 않음(실행은 run-vn-drafts.mjs, 정기 수집 연결은 별도 승인).
- **2026-12-10(11단계) 베트남 정부 포털 법령 초안 의견수렴(www.chinhphu.vn)** — 코드·화면·dry-run 까지. DB 반영(migration)·정기 수집(06:30·예약 경로)은 별도 승인 뒤.
  - 코드: `_adapters/overseas/vn-chinhphu/`(parse·real·sample, 06:30 SITES 와 별개), `_lib/vn-drafts.ts`(판단·저장 계획), 실행 `_lib/run-vn-drafts.mjs`(기본 dry-run), 시험 `_lib/vn-drafts.test.ts`(8개, 요청 없음).
  - 사이트(2026-12-10, 요청 10번): 목록 `https://chinhphu.vn/du-thao-vbqppl`(ASP.NET, robots "Allow: /"). 한 화면에 의견수렴 중 표(쪽 넘김 없음)·마감 표(10건씩, postback Page$N, 708쪽·2011년까지).
    부처 필터 없음 → 공통 목록 한 번에 여러 부처. 포털에 게시된 초안만(각 부처 자체 사이트에만 올린 초안은 포함 여부 미확인, 화면 출처 줄에도 적음).
    재사용 조건: 화면 아래 "Ghi rõ nguồn 'Cục Thông tin và Truyền thông Chính phủ' hoặc 'www.chinhphu.vn' khi phát hành lại thông tin từ các nguồn này." → 출처 표기 www.chinhphu.vn.
  - 읽는 값: 목록 = 제목·시작일(Ngày bắt đầu)·마감일(Ngày kết thúc, dd/mm/yyyy, 시각·시간대 없음)·첨부 이름·링크 전부(datafiles.chinhphu.vn, 받지 않음)·상세 링크.
    상세(새 문서 ID 만) = 게시일 "(dd-mm-yyyy)"·담당 부처(정해진 칸 없음, 소개 문장 맨 앞 "Bộ Tài chính đang dự thảo …"/"… đang xin ý kiến …", 기관 이름 모양이 아니면 "부처 미확인").
    상세 화면 소개 문장에 &agrave; 같은 라틴 이름 문자가 섞여 어댑터에서 푼다(decodeVi). 시작일이 비면(2011년 무렵 옛 줄) 비운 채, 게시일로 채우지 않음.
  - 저장 줄(source vn-chinhphu-draft, 종류 "의견수렴 초안"): 중복 제거 = 상세 주소 끝 번호. 같은 번호는 마감일·시작일·구분·첨부만 고침. 제목이 같아도 번호가 다르면 별도 줄(재게시라고 정하지 않음).
    게시일 = published_on(date_basis "게시일", 화면 "게시"), 의견수렴 기간·포털 구분·첨부 = 새 칸(migration 초안). 시행일(effective_on) 은 비움.
    초안 아님: 제목 "Bản tổng hợp …" 등 의견 종합본만 제외(첨부에 du-thao… 파일이 있으면 제외하지 않고 "확인 대상", 예: 7969). "Dự thảo" 로 시작하지 않는 나머지는 저장 + "초안 여부 확인".
    이상한 날짜(시작일보다 앞이거나 180일 넘는 기간, 예: 7970 마감 2027-12-11)는 원문 값 그대로 저장하고 dry-run "날짜 확인".
  - 알림: 우리 품목(베트남어·영어 이름·HS, congbaoItemHits) 또는 화학 규제 단어(broadJudgeVi) 가 걸린 새 초안 + 그 초안의 마감일 변경만(처음 본 날 = 찾은 시각, 한 번).
    관련 없는 초안은 걸린 말 "알림 대상 아님" → 목록에는 보이고 카드·"새 문서"·메일에는 안 넣음(isReferenceDoc). 첨부만 바뀜·기간이 지나 마감(구분만)은 값만 고침.
    처음 기준 등록(이력 수집, 또는 이 출처 줄이 하나도 없는 첫 실행)은 "기준 등록" → 알림 없음. 같은 값으로 다시 돌리면 고칠 것 0.
    상세 요청 실패는 목록 값으로 저장 + "상세 미확인" → 다음 실행에서 다시(한 번에 5줄까지).
  - 화면: 해외 규제 탭 베트남 줄, 사이트 "베트남 정부 포털 법령 초안(www.chinhphu.vn)", 날짜 상자 "게시"·"의견수렴 a ~ b"(+ "의견수렴 중 D-N"/"마감", 포털 구분 우선), 시행일 상자 없음,
    발행 기관(비면 "부처 미확인"), 첨부 파일 목록(이름·링크), 관련 품목 "화학 전반"/"-" + (i). 새 칸을 못 읽으면(migration 전) 기간 "-"·첨부 없음으로 그린다(화면 오류 없음).
  - 요청 수: 매일 = 목록 첫 화면 1번(약 0.2MB) + 새 번호 상세 1번씩(7958→7973 약 5주 15건 → 하루 평균 0~1번) → 수 초. 06:30 에 붙여도 300초 영향 없음(아직 안 붙임).
    2026 이력 = 마감 표 약 16~17쪽(쪽마다 10건, 약 3주) + 상세 약 120~160번(종합본 제외) → 약 180번 × 2.5초 ≈ 7~8분(PC 명령). 이번에는 전수 상세를 돌리지 않음.
  - dry-run 표본(2026-12-10, 받아 둔 목록 1·2쪽 + 상세 5건, 사이트 요청 0번): 25줄 → 새 줄 22(부처: 재무부 2·보건부·법무부·내무부 각 1, 상세 미확인 17), 제외 3(종합본),
    확인 대상 3(7970 날짜, 7969 종합본+초안 파일, 7954 비초안 제목), 관련 초안 0 → 알림 후보 0(기준 등록이라 어차피 0).
  - 저장 구조: `supabase/migrations/20261209165405_regulation_overseas_vn_chinhphu_draft.sql`(2026-12-10 생성, 같은 날 개발 DB 반영 — 아래 12단계 "개발 DB 반영").
    source 제약에 vn-chinhphu-draft(기존 21곳 + 1) + regulation_overseas_docs 에 comment_from date, comment_to date, comment_status text(null|open|closed), attachments jsonb(기본 [], 배열만).
    날짜는 원문 그대로 저장하므로 시작일 ≤ 마감일 제약은 두지 않음(7970 같은 줄).
  - 7958(AHTN 2028 품목분류표 초안, 재무부, 의견수렴 2026-11-03 ~ 11-13 마감) "알림 대상 아님" 사유(받아 둔 화면 + 판정 코드로 확인, 요청 0번):
    판정은 제목만 본다(draftRelevance = congbaoItemHits + broadJudgeVi). 제목·상세 소개 문장 어디에도 우리 품목 이름·HS·화학 규제 단어가 없어 품목 0·broad "품목 판단 불가".
    전 품목 대상 관세 품목표라 우리 품목 HS 가 바뀌는지는 첨부 부록 I(xlsx)을 읽어야 알 수 있고, 첨부는 받지 않으므로 관련성은 "미확인". 알림 범위는 넓히지 않음.
    (어차피 이미 마감됐고, 첫 실행은 기준 등록이라 알림 0.) → 아래 12-10 PM 변경으로 "danh mục hàng hóa" 단어에 걸려 저장·관련 품목 "확인 필요".
  - **2026-12-10 PM 변경: 관련 초안만 저장**(원칙 "출처는 넓게, 저장은 우리 품목 관련만". 위 "저장 줄"·"알림"의 '모두 저장, 알림만 거름'보다 우선)
    - 저장·표시 = 제목에 a) 우리 품목 이름(itemOverseasTerms vi·en, congbaoItemHits) b) 우리 품목 HS 4·6자리 c) 규제 단어 중 하나라도. 제목만 보고, 첨부는 받지 않음.
      c) = 전자관보 화학 단어(BROAD_VI_WORDS, 의약 제목 제외) + "phụ gia thực phẩm" → "화학 규제 관련", "xuất khẩu"·"nhập khẩu"·"thuế"·"biểu thuế"·"danh mục hàng hóa"·
      "phòng vệ thương mại"·"chống bán phá giá" → "수출입·관세 관련"(초안에만, 전자관보 판단은 그대로). "danh mục hàng hóa"·"biểu thuế" 는 "품목 확인 필요"(HS 분류표 전체).
    - 관련 없는 새 초안은 저장하지 않고 상세 요청도 하지 않음(dry-run "빠짐" 목록). 의견 종합본 제외 규칙 그대로. 알림은 저장한 줄(새 초안·마감일 변경)만, 기준 등록은 알림 없음.
    - 화면 관련 품목(품목 없음): "확인 필요"(분류표) > "화학 전반" > "수출입·관세"(draftItemWord) + (i) 설명. 옛 표식 "알림 대상 아님"은 새로 쓰지 않지만 읽으면 여전히 참고 줄.
    - 표본(같은 25줄, 받아 둔 화면 + 이번에 받은 상세 17건): 저장 3(7958 단어 xuất khẩu·nhập khẩu·danh mục hàng hóa → 확인 필요, 7970 "thuế"(법인세·소득세 개정), 7954 "thuế"(납세자 정책)),
      빠짐 19, 제외 3(종합본). 7970·7954 는 "thuế" 한 단어로 걸린 세금 일반 초안이고, 7949 "Danh mục thuốc bảo vệ thực vật"(농약 목록)은 단어에 없어 빠짐 → PM 확인 대기.
  - **2026-12-10 PM 답(위 단어보다 우선)**: "thuế" 하나는 뺌 → "thuế xuất khẩu"·"thuế nhập khẩu"·"biểu thuế"·"thuế chống bán phá giá"·"thuế tự vệ"·"thuế chống trợ cấp".
    "thuốc bảo vệ thực vật"(농약) → c) 화학 단어, 관련 품목 "화학 전반". "Dược điển"(약전) → c) 단어(의약 제외 규칙과 별개), 관련 품목 "확인 필요"(DRAFT_ITEM_CHECK_WORDS).
    같은 표본 다시: 저장 3 = 7971(Dược điển → 확인 필요, Bộ Y tế), 7958(xuất khẩu·nhập khẩu·danh mục hàng hóa → 확인 필요, Bộ Tài chính),
    7949(thuốc bảo vệ thực vật → 화학 전반, Bộ Nông nghiệp và Môi trường). 빠짐 19(7970·7954 세금 일반 포함), 제외 3(종합본). 사이트 요청 0번(받아 둔 화면). 시험 14개.
  - **2026-12-10 PM 변경: 담당 부처 찾기**
    - "부처 미확인 17/22" 원인: 상세 요청 실패도 문장 모양 문제도 아니고, 그때 표본이 상세 화면을 5건만 받아 둔 것(나머지 17건은 요청하지 않음 → "상세 미확인").
      이번에 17건 상세를 받음(요청 18번: 첫 1번은 시험 명령의 사람 확인 검사가 넓어 멈춤 → 앱과 같은 검사로 다시, 전부 200, 2.5초 간격, UA regulation-monitor/1.0).
      그때 규칙으로 16/17 읽음, 못 읽은 1건 = 7969 "Bộ Y tế đã có Bản tổng hợp …"(정해진 동사 아님).
    - 고침(agencyOfIntro·agencyOfListItem): 소개 문장 "<부처> đang|đã …" 일반형 추가. 상세가 없거나 못 읽으면 제목 "của (Bộ trưởng) Bộ X"(지금 부처 이름) →
      제목 "…/TT-BYT" 통지 약칭 → 첨부 이름 "tt-btc" 약칭(지금 14개 부·NHNN 약칭만. 옛 부처 BTNMT·BKHĐT 등은 지금 담당을 원문으로 알 수 없어 쓰지 않음).
    - 결과: 표본 초안 22건 중 부처 확인 22(상세 있을 때). 상세 없이 목록 값만으로는 2건(7969 제목 "Bộ trưởng Bộ Y tế", 7961 "TT-BNV").
  - 시험 `_lib/vn-drafts.test.ts` 13개.

- **2026-12-08(62단계) 목록 기본 기간 90일**(12/7 회사 미팅 요청, 아래 설명의 "기본 7일·30일"보다 우선)
  - 변경 내역(규제·법령)·입법·행정예고·해외 규제 모두 주소에 ?period= 가 없으면 최근 90일(`view.ts LIST_DEFAULT_PERIOD`, 해외 `OVERSEAS_DEFAULT_PERIOD` 도 같은 값).
  - 기간 버튼: [최근 7일][최근 30일][최근 90일][기간 설정], 모든 탭 같은 자리·모양(`list-toolbar.tsx`), 고른 버튼은 남색.
    [기간 설정] 상자(`period-range.tsx`): 맨 위 "전체 기간" 글자 버튼(누르면 바로 ?period=all·상자 닫힘), 그 아래 시작일·종료일·안내·[적용].
    전체 기간이나 직접 지정이 골라져 있으면 [기간 설정]이 남색이고 글자가 "전체 기간" / "26.01.01~26.12.08"(`view.ts rangeButtonText`), 옆 ✕ 는 기본 90일로 되돌림.
  - 기간은 기본(90)이 아니면 어느 탭 주소에나 남아 쪽 넘김·탭 이동·검색(?q=)과 함께 유지(`viewHref`). 해외 규제 탭을 오갈 때 기간을 그 탭 기본으로 되돌리던 것은 없앰(`tabs.tsx`).
  - 그대로: 요약 카드 숫자(최근 7일)와 카드 링크(?period=7 로 열림), 품목 상세 "최근 7일 변경 내역" 칸과 링크, 메일, 홈 값(`public.ts`, 카드 링크 주소에 ?period=7 이 붙을 뿐 값 모양 같음), 매일 확인.
  - 2026-12-08 개발 DB 건수(기본 90일): 변경 내역 33(7일 4·30일 12·전체 107), 예고 15(2·9·45), 해외 60(4·23·211). 카드: 국내 변경 4 / 품목 분류 변경 0(시행 예정 1) / 새 해외 문서 4.
  - 홈 "규제 동향" 카드(홈 폴더, 담당 minji)는 meta "최근 7일"·href "/regulation" 이라 누르면 목록은 90일로 열린다(홈은 고치지 않음, 알림 필요).

- **2026-12-08(61단계) 검색창**(12/7 회사 미팅 요청, 아래 설명보다 우선)
  - 자리: 목록이 있는 탭마다 표 위 줄(구분·기간 버튼) 바로 위 왼쪽, 같은 모양(`_components/search-row.tsx SearchRow`, 칸은 `search-box.tsx`). 안내 글자 "품목, 법령, 나라, 단어로 찾기".
    변경 내역(규제·법령 / 입법·행정예고 / 감시 중인 법령 보기), 현재 적용 규제(예전 "품명, CAS, HS 코드로 찾기" 칸 + [찾기] 를 이 검색창으로 바꿈), 해외 규제. 알림 받는 사람 탭에는 없다.
  - 규칙(`_lib/list-search.ts`): 띄어쓰기로 나눈 단어가 모두 든 줄만(AND), 대소문자 무시, 공백·가운뎃점·괄호·점·하이픈·쉼표 등은 빼고 비교
    (그래서 3102.10 = 310210, 7722-64-7 = 7722647). 찾는 글자는 그 줄이 가진 글자(`_components/search-text.ts`):
    변경 내역 = 이름·구분·세부·무엇이 바뀌었나·field·전후 값·열쇠(HS·CAS·법령 번호)·출처 이름 + 품목(이름·고시의 다른 한글 이름·해외 이름·CAS·HS, 법령 줄은 관련 품목, "모든 품목" 법령은 그 말만),
    예고 = 제목·법령 이름·입법/행정예고·기관·부서·관련 품목, 감시 중인 법령 = 묶음·안의 법령 이름·최근 판·관련 품목(덤핑방지관세 묶음은 규칙 이름·물품·HS),
    해외 = 제목(원문·번역)·나라(한국어)·사이트·문서 종류·발행 기관·걸린 말·품목, 현재 적용 규제 = 품목 이름·다른 이름·CAS·HS(기본 후보 + 지금 코드).
  - 주소 ?q=(50자까지): 쪽 넘김·탭 이동·새로고침 뒤에도 남는다(`view.ts viewHref`, 탭 버튼도 넘김). 요약 카드 링크는 검색을 푼다(카드 숫자와 목록이 맞게).
    품목▼·기간·구분 등 거르기와 같이 걸리고, 쪽 넘김은 검색 결과 기준. 검색어를 바꾸면 1쪽·첫 줄로.
  - 같은 뜻 말(`list-search.ts` SYNONYM_GROUPS): 반덤핑 = 덤핑방지 = anti-dumping, 상계관세 = countervailing, 세이프가드 = 긴급수입제한 = safeguard.
    검색 단어 하나가 묶음 안 말이면 묶음 안 아무 말이 있어도 걸림(AND 그대로, 굵게도 같이). 품목 이름(가성소다 = 수산화나트륨, 소다회 = 탄산나트륨)은 품목 다른 이름으로 이미 걸려 넣지 않음.
  - 입력: 엔터 또는 입력을 멈추고 0.3초 뒤에 주소를 바꾼다. 한글 조합 중에는 적용하지 않는다. 칸 오른쪽 ×·Esc 로 지움.
  - 결과: 표 상자 맨 위 "‘단어’ 검색 결과 N건 ×", 기간 때문에 빠진 줄이 있으면 "기간 밖에 N건 더 있어요 · 전체 기간에서 찾기"(기간이 있는 목록만).
    0건이면 표 안에 "찾는 내용이 없어요. 다른 단어로 찾아보세요."(+ 기간 밖 링크). 목록의 걸린 글자는 가장 굵게(font-black, 색은 그대로, `marked.tsx`).
    목록 줄에 안 보이는 글자(품목 CAS·다른 이름, 전후 값 등)로 걸린 줄은 굵은 글자 없이 나온다.
  - 거르기는 서버에서(`loadChangesPage`·`loadNoticesPage`·`loadOverseasPage` 의 match, `loadItemDetails`, `laws-tab.tsx`). 검색이 있으면 기간 없이 읽어 기간 밖 수를 센다.
    58단계 화학 전반 줄은 DB 거르기에서 이미 빠져 검색에도 나오지 않는다. DB·표 변경 없음(인덱스 필요 없음: 목록이 원래 기간·거르기에 맞는 줄을 모두 읽어 메모리에서 정렬·쪽 나눔).
  - 함께 고침: 예고 목록의 기간 비교를 글자 비교에서 시각 비교로(DB "+00:00" 글자와 기간 "Z" 글자가 달라서. `screen-data.ts inPeriod`).

- **2026-12-07(51단계 뒤 고침) 카드 3개 · 탭 이름**(바로 아래 51단계 설명보다 우선)
  - 카드: **국내 변경 / 품목 분류 변경 / 새 해외 문서**. "위험물·유해화학물질 지정"과 "HS 코드 변경" 카드를 "품목 분류 변경"(정의 `view.ts SCREEN_CARD_LINKS` key class) 하나로 합쳤다.
    숫자 = 지정 줄 + HS 줄(최근 7일), 숫자 아래 작게 "지정 N · HS N", "시행 예정 N"(지정 줄 중 시행일이 오늘 이후, 누르면 지정 줄 전체 기간)은 그대로. 누르면 변경 내역 ?kind=class(지정 + HS 줄 함께, 구분 메뉴에는 없고 메뉴 글자 "구분: 품목 분류 변경(지정·HS 코드)").
    구분 메뉴의 "위험물·유해화학물질 지정", "HS 코드" 항목은 그대로. 0건 문구 "지정·해제와 HS 번호 변경이 없습니다". 세는 기준 (i) 는 두 가지 설명 + 국내 변경에도 같이 세어짐.
  - 탭 이름 "품목별 현재 규제" → **"현재 적용 규제"**(주소 ?tab=items·품목 추가·빼기·알림 켜기 그대로). 화면에 보이는 곳은 탭 줄 하나였고 메일·홈 문구에는 없었다.
- **2026-12-07(51단계) 카드 4개 · 변경 내역 + 관련 법령 합치기**(아래 예전 설명보다 우선)
  - 위 카드(`summary-cards.tsx`, 정의 `view.ts SCREEN_CARD_LINKS`, 숫자 `screen-data.ts loadSummary`): 모두 최근 7일, 감지일(detected_at) 기준.
    - **국내 변경** = 규제(세관장확인·A~E) + 법령(source law) 줄 전체(알림 꺼진 품목의 규제 줄은 뺌). 해당 품목 태그는 두 쪽 태그를 품목마다 더함. 누르면 변경 내역(구분 전체).
    - **위험물·유해화학물질 지정** = field 가 "위험물 여부(국내 위험물안전관리법)"·"위험물 여부(해상 운송 IMDG)"(49단계)이거나 "유해화학물질 지정…"(50단계 3, 이력 앞머리 포함)인 줄. "시행 예정 N" = 그런 줄 중 시행일이 오늘 이후(감지일 상관없음), 누르면 전체 기간 목록.
    - **HS 코드 변경** = source law 이고 name_ko 가 「관세ㆍ통계통합품목분류표」인 줄(40단계 고시 개정). 새 HS부호 파일은 변경 내역 줄이 아니라 화면 위 안내 띠로만 알린다.
    - **새 해외 문서**: 그대로.
    - 위험물·지정, HS 코드 줄은 국내 변경에도 같이 세어진다(카드 아래 "세는 기준 (i)"). 0건 문구: "변경 사항이 없습니다" / "지정·해제가 없습니다" / "HS 번호 변경이 없습니다".
    - 2026-12-07 숫자(최근 7일): 국내 변경 4(규제 0 + 법령 4), 위험물·유해화학물질 지정 0(시행 예정 1 = 인산 2026-12-19), HS 코드 변경 0, 새 해외 문서 5. 올해: 지정 1줄, HS 0줄.
    - 홈 화면 값(`public.ts getRegulationSummary`)은 예전 카드 3개(key regulation·law·overseas) 그대로(함수·칸 모양 바뀌지 않음).
  - 변경 내역 탭에 관련 법령 탭을 합쳤다(탭 줄에서 "관련 법령" 없앰, 탭 4개).
    - 표 위 왼쪽 "구분 ▾"(?kind=): 전체 / 규제 / 법령 / 입법·행정예고(notice, 예고 표) / 국회 법률안(bill = 법령 줄 field "국회 본회의 가결") / 위험물·유해화학물질 지정(hazmat) / HS 코드(hs). 구분 칩은 메뉴가 보여 줘서 뺐다.
    - 법령 줄 상세 아래 "감시 중인 법령 묶음 · 지금 판"(`law-group-row.tsx LawGroupDetail`: 법률·시행령·시행규칙 지금 판·시행일·개정 이유 링크·예고·국회 법률안). 덤핑방지관세 규칙·무역위원회 공고 줄은 덤핑방지관세 묶음(`AntidumpingDetail`).
    - 표 위 "감시 중인 법령 N건 · 덤핑방지관세 N건 보기" → 같은 탭의 "감시 중인 법령" 보기(?watch=1): 예전 관련 법령 목록 그대로(곧 시행 거르기·이름/시행일 정렬·품목 거르기·묶음 상세) + "← 변경 내역". 옛 주소 ?tab=laws(홈 다가오는 기한·품목 상세 링크 포함)는 이 보기로.
    - 기간 버튼·날짜 정렬·품목 거르기·쪽 넘김은 그대로.
  - 현재 적용 규제 탭: 검토만(바꾸지 않음). 설정 탭으로 옮길 때 버리면 안 되는 것은 51단계 보고 표(regulation-output/51/items-review.md).

- **2026-12-05 왼쪽 목록 + 오른쪽 상세**(아래 예전 줄 설명보다 우선): 변경 내역·관련 법령·해외 규제·알림 받는 사람이 같은 틀(`_components/master-detail.tsx`)을 쓴다.
  - 넓은 화면: 왼쪽 표 약 40% | 16px | 오른쪽 상세 약 60%, 흰 바탕·1px 테두리 #dfe4ee·모서리 6px. 목록을 감싸던 큰 카드(Panel)는 없앴다.
    두 상자 높이는 고정(`fit-frame.tsx`): 상자 맨 위부터 창 아래 끝까지(아래 여백 24px), 최소 640px(2026-12-05 480 → 640, 창이 작으면 화면 전체가 조금 스크롤됨). 오른쪽 상세가 길면 오른쪽 상자 안에서만 스크롤(다른 줄을 고르면 맨 위).
    왼쪽 표: 머리줄(#f3f5f9, 13px 굵게) + 줄(위아래 11px·좌우 16px, 고른 줄 #e8f4fb) + 맨 아래 쪽 넘김(안쪽 스크롤 없음). 칸은 품목 | 이름(굵게, 한 줄 "…") + 작은 회색 줄 | 날짜 하나.
    한 쪽 줄 수(?size=, 5~50, 없으면 10) = (상자 높이 − 머리줄 − 쪽 넘김 줄 − 칩 줄) ÷ 가장 높은 줄 높이, 버림. 화면이 재서 주소를 바꾸고 서버가 그 수만큼 읽는다.
    처음 그릴 때와 창 크기를 바꿀 때만 다시 잰다(주소로 고른 줄, 없으면 보던 첫 줄이 든 쪽으로). 줄 수를 바꾼 뒤 쪽 넘김이 상자 밖이면(쪽 번호가 늘어 두 줄로 접힘) 한 줄 줄인다.
    2026-12-05 측정(최소 640px): 창 1440×800 → 상자 640px·9줄(품목 탭 8줄), 1920×1080 → 상자 663px·9줄(품목 탭 9줄). 좁은 화면은 높이 고정 없이 10줄(?size= 를 지운다). 품목 줄은 표시(추가 품목 등)를 CAS 줄에 넣어 높이를 같게.
  - 고른 줄은 `?sel=`(변경 내역·예고·해외 규제·받는 사람은 줄 번호, 관련 법령은 묶음 열쇠). 없거나 목록에 없으면 첫 줄. 거르기·쪽·탭을 바꾸면 지워진다. ↑·↓ 키로 다음 줄(`row-keys.tsx`).
    고른 줄 상세는 page.tsx(서버)가 그려 보낸다. 변경 내역 원문 글은 고른 줄만 서버에서 읽는다(`changes-tab.tsx`, 읽는 동안 "원문을 불러오는 중…").
  - 휴대폰 폭: 오른쪽 상자 없이 줄을 쌓고, 줄을 누르면(`?sel=`) 그 줄 바로 아래에 상세.
  - 표 위 한 줄(`list-toolbar.tsx`): 왼쪽 글자(변경 내역 탭 "변경 내역 | 입법·행정예고"(?kind=notice), 관련 법령 탭 "감시 37건 · 덤핑방지관세 41건"), 오른쪽 붙은 버튼 묶음.
    기간 [최근 7일][최근 30일][전체 기간][기간 설정](`period-range.tsx` 를 그 자리에서). 기본값: 변경 내역 7일, 해외 규제 30일(?period=, ?from=&to=). 관련 법령은 [전체][곧 시행·시행 예정](?soon=1). 휴대폰 폭은 줄바꿈.
  - 머리줄: 품목 ▼(거르기, 글자 + ▼, 걸리면 하늘색 #1c6f99 + 고른 값) · 날짜 칸 ▼ = 정렬(고른 값을 글자로, 기본이 아니면 하늘색). 바꾸면 ?sel= 과 쪽은 처음으로.
    **날짜 칸에 보이는 날짜 = 정렬 기준 날짜**(2026-12-05). 날짜가 없는 줄은 방향과 상관없이 맨 뒤. 정렬은 서버에서 걸러진 줄 전체에 하고 쪽을 자른다(쪽을 넘겨도 차례가 이어짐).
    변경 내역: 최신 순(기본) / 오래된 순(?sort=new|old). 기준 = 법령 시행일(관련 법령 표와 맞춘 값)·국회 법률안 의결일·관보 발행일·규제 적용일(`screen-data.ts listDateOf`·`compareByListDate`).
      같으면 예전 순서(감지일 최신 → 해당 여부 → id). 기간 버튼이 거르는 기준(감지일)은 그대로.
    예고: 날짜 칸이 의견 마감이라 마감 가까운 순(기본) / 마감 먼 순(예전 ?sort=old). 진행 중이 먼저, 마감이 지났거나 취소된 예고는 그 뒤, 마감일 없음은 맨 뒤(`notice-screen.ts compareByDeadline`).
    해외 규제: 공포일 최신(기본) / 공포일 오래된 순 / 시행일 최신 / 시행일 오래된 순(?sort=pub|pub_old|eff|eff_old). 날짜 칸도 따라간다(앞에 작은 글자 "공포"·"시행", KOTRA "공개", 법령 개정 "개정", 없으면 "-").
    관련 법령: 이름 순(기본, 가나다순) / 시행일 최신 / 시행일 오래된 순(?lsort=eff|eff_old, 시행일 없는 묶음은 늘 맨 뒤). 해외 규제 이름 칸은 "제목 · 나라 ▼"(?country=).
    구분·변경 내용·적용 여부·문서 종류 ▾ 와 위쪽 나라 버튼 줄은 없앴다. 예전 주소(?kind=law|regulation&type=&applies=&dtype=)는 그대로 걸리고 표 위 조건 칩 + [조건 지우기]로 보인다.
  - 오른쪽 상세 순서: 태그 줄(구분 · 세부 · 기한 배지) → 제목(20.5px 남색) + 원문 ↗ → 날짜 상자(공포·시행·의결 등, "감지"는 쓰지 않음) → (변경 전·후) → 적용 여부 → 관련 품목 → 공식 개정 이유·고시·안내 → 출처.
    예전 펼친 곳을 떼어 다시 쓴다: `change-item.tsx ChangeDetailBody`, `notice-parts.tsx NoticeDetailBody`, `law-group-row.tsx LawGroupDetail`, `antidumping-row.tsx AntidumpingDetail`, `overseas-detail.tsx OverseasDetail`.
    해외 상세 맨 아래 출처는 그 나라 문구(`site-sources.tsx OverseasLicense`, 맨 아래 출처 펼침과 같은 문구 하나). AI 번역 안내는 상세에 쓰지 않고 화면 맨 아래 출처 줄에만.
  - 현재 적용 규제: 목록+상세 그대로, 상자 모양·머리줄·고른 색·같은 높이만 맞추고 왼쪽 목록은 10개씩 쪽 넘김(고른 품목 ?item= 이 있는 쪽을 연다).
  - 요약 카드: 카드 위 한 줄(check-line.tsx)을 없애고 카드 제목 줄 오른쪽 12px 회색 "최근 7일 · 국내 14:16 확인"(오늘이 아니면 "(2일 전)" 하늘색).
    입법·행정예고 단계만 못 받았으면(기록 없음이거나 국내 확인보다 이전) 법령 변경 카드 아래 "입법·행정예고는 아직 받지 못했습니다".

- 2026-12-05: 접힌 국내 법령·변경 내역·행정예고·덤핑 목록의 상태 배지(예고 중·시행 중·부과 중 및 남은 일수)를 모두 펼친 상세 안으로 이동했다. 접힌 줄에는 시행·공포·의견 마감 날짜만 표시한다. 해외 목록의 시행 D-N 표시는 유지한다.

- 2026-12-05: 접힌 법령 목록의 국회 계류 배지는 제거했다. 법령을 펼친 뒤 기존 '국회 법률안' 영역에서 계류 건수와 법률안 목록을 확인한다. 시행 D-DAY와 시행일은 같은 줄에서 D-DAY가 왼쪽에 오도록 유지한다(의견 마감 D-DAY는 시행일과 의미가 달라 별도 예고 줄 유지).

- 2026-12-05 강조 조정: 변경 내역의 법령·규제 구분은 배경·테두리 없는 작은 보조 글자로 표시한다. 국내·해외 목록 품목 칸은 15px·굵은 남색으로 강조하고 제목·날짜·출처의 가벼운 굵기는 유지한다.

- 2026-12-05 가독성 조정: 국내·해외 시행 예정 딱지는 `D-N`만 표시한다(30일 이내 채운 남색 / 이후 테두리 구분 유지). 품목·국가·날짜·원문 링크는 보통 굵기, 제목·섹션명·주요 값은 중간 굵기로 낮춘다. 짧아진 딱지에 맞춰 날짜 칸을 240px로 줄여 제목 폭을 확보한다.

- 2026-12-05: 국내·해외 목록 날짜 칸의 상태 딱지를 시행일 왼쪽에 배치한다. 공포일은 그 아래 오른쪽 정렬로 유지한다. 날짜 칸은 300px, 칸 간격은 16px로 조정하고 품목 칸은 128px, 해외 발행국은 64px로 줄여 제목 공간을 확보한다. 좁은 폭이나 긴 상태 문구는 날짜 첫 줄 안에서 줄바꿈한다.

- 2026-12-05: 해외 규제 목록의 제목 옆 AI 번역 딱지를 제거하고, 하단 출처·라이선스 버튼 오른쪽에 "제목은 AI를 사용한 번역입니다."를 항상 표시한다. 상세 출처·가공 안내는 펼친 내용에 유지한다.

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/regulation` | 규제 | `page.tsx` |

한 화면 안에서 탭과 거르기를 주소 뒤 값으로 나눈다(하위 주소 없음).

- **확인 시각 한 줄**(2026-12-03 바꿈, `_components/check-line.tsx`): 요약 카드 바로 위 "최근 7일 기준 · 국내 12/01 10:49 확인 · 해외 12/03 15:07 확인". collection_runs 의 마지막 **성공** 실행(국내 regulation-customs·chem·law·hs, 해외 regulation-overseas-*, `screen-data.ts` `loadLastSuccessAt`). 오늘이 아니면 시각 뒤 "(2일 전)"을 주의 색(하늘색 바탕, 빨간색 아님). "최근 7일" 기준은 이 줄에만 쓴다. 전에 있던 제목 줄 오른쪽 "국내 마지막 확인"과 해외 탭 "마지막 확인"은 없앴다(관련 법령 탭의 법령 확인 시각은 그대로).
  (regulation-customs·chem·law·hs)이 가장 최근에 끝난 시각(`finished_at`) 하나(`screen-data.ts` `loadLastFinishedAt`). 성공·실패를 따지지 않고 실패라는 말·개수·색은 쓰지 않는다.
  기록이 없으면 그리지 않는다. 공용 `PageHead`는 작은 글씨 색을 바꿀 수 없어 같은 모양의 제목 줄을 이 화면에서 그린다(공용 파일은 고치지 않음).
  변경 내역이 0건이면 빈 목록 문구 끝에도 "(마지막 확인 12/01 07:30)". 관련 법령 탭 위 마지막 확인(법령 확인 실행이 끝난 시각)이 같은 시각이면 법령 탭은 "감시 33건"만.
- **세 목록 모양**(2026-12-03 팀원 피드백: 품목을 먼저, 국가법령정보센터 최신법령 목록처럼): 변경 내역·관련 법령·해외 규제를 "칸 나눈 표"에서 "한 건 = 두세 줄 목록"으로.
  - 한 건마다 흰 바탕, 건과 건 사이 얇은 선 하나(`ul divide-y divide-line`). 상자·그림자·카드 테두리 없음. 휴대폰 폭도 같은 모양(줄바꿈만).
  - (2026-12-03 품목 칸 나누기) 한 건의 칸(`view.ts` `LIST_ROW`, 조각은 `_components/list-parts.tsx`): › | **품목 칸**(150px) | 제목·정보 | 적용 여부(136px 고정) | 날짜 칸(168px). 칸 사이는 공백(선 없음).
    휴대폰 폭은 › 오른쪽에 품목(작은 글자 한 줄) → 제목·정보 → 적용 여부 → 날짜 칸(세 줄 묶음 그대로)이 쌓인다.
    (칸 정의 글자는 `view.ts` 에 둔다. "use client" 파일에서 내보낸 글자는 서버 화면(해외 규제 탭)에서 글자로 읽히지 않는다.)
  - 품목 칸(`ItemCell`·`ItemLead`): **번호 없이** 제목과 같은 크기로 굵게(줄에서 가장 먼저 눈에 들어오게), 바탕색 없음. "글리세린", 여러 개면 "글루콘산소다 외 4",
    "모든 품목", 중국 "확인 필요 (i)", 없으면 "-". 품목 목록·품목 상세의 번호는 그대로.
    품목 이름은 품목 상세 링크(밑줄은 마우스를 올렸을 때만). 펼치기 › 는 품목 칸 앞(키보드로 여는 단추).
    "외 N"(2026-12-03, `list-parts.tsx` `ItemMoreTip`): 마우스를 올리거나 키보드 초점이 가면 품목 전체 이름 작은 설명 창("인산, 가성소다", 첫 품목 포함, 번호 없이).
    휴대폰은 누르면 열리고 한 번 더 누르면 닫힌다. Esc·바깥을 누르면 닫힌다. 창은 (i) 창처럼 옆에 띄운다(`pop-side.ts`: 넓은 화면은 "외 N" 오른쪽 옆, 자리가 모자라면 왼쪽 옆, 휴대폰 폭은 아래).
    누름은 줄 펼치기로 이어지지 않는다. 화면 읽기 프로그램은 "외 4, 품목 전체: …"로 읽는다.
  - 제목 줄: 앞에 구분(변경 내역은 처음 표의 색 배지 `KindBadge`: "법령" 진한 남색 바탕 흰 글씨, "규제" 옅은 하늘색 바탕 남색 글씨 / 해외 규제는 발행국 글자 `KindWord`)
    + 이름 굵게 + **오른쪽에 원문 링크**(`SourceLink`, 예: "시행령 원문 ↗", "개정 시행규칙 원문 ↗", "미국 연방관보 원문 ↗"). 관련 법령은 구분 없음(모든 줄이 법령).
  - 날짜 칸(`DateCell`, 넓은 화면 오른쪽 정렬): "시행 2026.12.31"(굵게) / 상태("곧 시행 · D-28", "일부 시행 중" 등) / "공포 2026.12.01"(작게). 해외 규제도 같음(시행일이 없으면 "시행 -").
    정보 줄에는 날짜·D-N 을 쓰지 않는다. 정보 줄은 작은 글씨 " · " 잇기, 값이 없는 칸은 건너뛴다.
  - 날짜는 세 목록 모두 2026.12.03 모양(`view.ts` `dotDate`·`dotDates`).
  - **메뉴 줄**(머리줄 자리, `view.ts` `LIST_MENU_ROW`): 넓은 화면은 각 칸 바로 위에 칸 폭에 맞춰 거르기 메뉴, 아래 얇은 선 하나. 휴대폰 폭은 한 줄로 모아 줄바꿈.
    | 목록 | 품목 칸 위 | 제목 칸 위 | 적용 여부 칸 위 | 날짜 칸 위(오른쪽 정렬) |
    | --- | --- | --- | --- | --- |
    | 변경 내역 | 품목 ▾ | "규제·법령"(글자) · 구분 칸 위 "구분 ▾" | 적용 여부 ▾ (i) | 정렬: 최신 순 ▾ |
    | 관련 법령 | 품목 ▾ | "법령"(글자) | 적용 여부 (i) | (비움, 정렬은 가나다순 하나) |
    | 해외 규제 | 품목 ▾ | 발행국 칸 위 "발행국 ▾", 제목 칸 위 "제목"(글자) 옆 "문서 종류 ▾" | — | 정렬: 공포일 최신 ▾ |
    (2026-12-03 셋째) 품목 거르기는 세 목록 모두 머리줄 품목 칸 위 **"품목 ▾"**(`item-multi-select.tsx`). 모양은 "구분 ▾"·"발행국 ▾"와 같다(테두리 상자 없음).
    고르면 글자가 "품목: 글리세린 ▾"(여러 개면 "품목: 글리세린 외 2 ▾", 굵은 남색)로 바뀐다. 위쪽 거르기 줄의 "전체 품목 ▾" 상자는 없앴다.
    메뉴 안(맨 위 "전체 품목", 찾기 칸, 품목 체크 목록, [전체 해제] [적용])과 주소 값(`?item=19,2`)은 그대로. 고르면 1쪽으로(`viewHref`).
    기간 버튼(최근 7일·30일·기간 설정), 변경 내역 "변경 내용 ▾", 해외 발행국 버튼 줄, "곧 시행·시행 예정" 버튼은 위쪽 그 자리 그대로이고 품목 ▾와 같이 쓴다.
    휴대폰 폭은 품목 ▾가 다른 거르기 메뉴와 같이 목록 위 한 줄에 모인다. 상자는 품목 칸 아래 왼쪽에 열린다.
    관련 법령 품목 거르기(`?tab=laws&item=19`): 고른 품목이 관련 품목에 들어 있는 묶음만, "모든 품목" 묶음은 늘 보인다. 1쪽으로 돌아가고 "전체 N건"·쪽 수·[곧 시행·시행 예정 N]도 거른 기준.
    곧 시행 거르기와 같이 쓴다(2026-12-03 글리세린: 12 → 8건, 곧 시행까지 5건).
  | 목록 | 품목 칸 | 제목 줄 | 정보 줄 | 적용 여부 | 날짜 칸 |
  | --- | --- | --- | --- | --- | --- |
  | 변경 내역(`change-item.tsx`) | 글리세린 | **화장품법 시행령** 시행령 원문 ↗ + 구분 칸 [법령](아래 "변경 내역 칸") | (없음, 한 줄 목록. 출처는 펼친 상세에만) | 배지 | 시행 / 곧 시행 · D-N / 공포(규제는 "적용 날짜"만) |
  | 관련 법령(`law-group-row.tsx`) | 글리세린 | **화장품법** 개정 시행령 원문 ↗ | 시행령 · 일부개정 | 배지 + 설명 (i) | 시행 / 상태 / 최근 공포 |
  | 해외 규제(`overseas-tab.tsx`) | 인산 | 발행국 칸 "미국" · **(번역 제목…)** 공고 [AI 번역] [새 문서] 미국 연방관보 원문 ↗ | (없음, 한 줄. 번역 제목 전체·원문 제목·기관은 마우스를 올리면) | — | 시행(외 (i)) / D-N / 공포 |
  - **변경 내역 칸**(2026-12-03 다시, `view.ts` `LIST_ROW_CHANGES`·`LIST_MENU_ROW_CHANGES`): › 14px | 품목 150px | 이름(규제·법령 이름 굵게 + 원문 링크) | **구분 56px**("법령"/"규제" 색 배지) | 적용 여부 136px | 날짜 168px.
    "변경 내용"(일부개정 등)은 목록에 없고 펼친 상세 맨 위 감지 시각 옆("감지 … · 일부개정 공포")에만. 휴대폰 폭은 이름·구분을 한 줄에 이어 쓰고 넘치면 줄바꿈(`md:contents`).
  - **법령 변경 내역 줄의 시행일**(2026-12-03): 관련 법령 표(`regulation_law_versions`)와 **같은 판**이면 시행일과 상태를 관련 법령 탭과 같은 규칙으로 보여 준다.
    - 같은 판 = 법령 번호(`key` = `law_key`), 공포일(`revised_on` = `promulgated_on`), 제○호(`after_value`의 "제N호" = `promulgation_no`)가 모두 같음(`screen-data.ts` `withLawVersionDates`).
    - 같은 판이면 날짜 칸 "시행"은 그 표의 법 전체 시행일(`effective_on`), 상태는 그 판의 시행일 전부(`effective_dates`)로 관련 법령 탭 펼친 줄과 같은 함수(`law-groups.ts` `versionStatus`)가 정한다:
      곧 시행 · D-N / 시행 예정 · D-N / 일부 시행 중(법 전체는 미래, 일부 조항은 이미 시행) / 시행 중 · 일부 조항 시행 예정(법 전체는 시행, 일부 조항은 아직). 시행 중이면 상태 표시 없음(전과 같음).
    - 같은 판이 없는 지난 판, 관련 법령 표를 못 읽은 때는 지금처럼 `regulation_changes.effective_on`(감지할 때 적은 값).
    - 펼친 상세의 감지 당시 글(변경 전·변경 후 `before_value`·`after_value`, 예: "… / 시행 2026-11-27")은 고치지 않는다. DB 값도 고치지 않는다(화면에서만 맞춤).
    - 관련 법령 탭에는 "외" 표시가 없어 변경 내역에도 없다("외" + (i)는 해외 규제 탭의 여러 시행일 표시).
    - 까닭: 감지할 때 적은 시행일이 뒤에 관련 법령 표만 고쳐지면(12/03 `fill-law-effective-dates.mjs`로 법 전체 시행일을 채움, 또는 감지한 날 원문 기본정보를 못 받고 다음 날 받음) 두 탭이 어긋났다.
      2026-12-03 확인: 같은 판 26줄 중 4줄이 달랐고 이제 같다. 화장품법 시행규칙 제02176호 11.27 → 11.26(시행 중 · 일부 조항 시행 예정), 마약류 관리에 관한 법률 시행령 제36827호 11.12 → 11.10(같음),
      산업안전보건법 제22122호 2026.10.27 → 2027.04.28(일부 시행 중), 관세법 시행령 제36140호 07.01 → 02.27(시행 중, 표시 없음).
    - 첫 화면 카드(`loadSummary`)는 건수·품목만 읽어 시행일을 쓰지 않는다. 알림 메일(`alert.ts`)은 같은 실행에서 관련 법령 표에 쓴 값과 같은 `version.effectiveOn`을 쓰므로 보내는 때에는 같다.
  - **해외 규제 칸**(2026-12-03 다시, `view.ts` `LIST_ROW_OVERSEAS`·`LIST_MENU_ROW_OVERSEAS`): (› 자리) | 품목 150px | 발행국 80px | 제목(남는 폭 전부) | 날짜 168px. 한 건 = 한 줄.
    문서 종류 칸은 없앴다(2026-12-03). 제목 칸은 번역 제목(굵게, 원문 링크) + 문서 종류(작은 글자 12px, 보통 굵기, 제목보다 옅은 회청색 `text-muted` #5f6783(흰 바탕 대비 5.6:1), 바탕·테두리 없음, 한국어 이름만 "공고"·"성령",
    원래 이름 "공고 (Notice)"는 마우스를 올리면, 종류 없음이면 붙이지 않음) + [AI 번역] + [새 문서] + "<사이트> 원문 ↗".
    제목은 한 줄: 넓은 화면은 칸보다 길면 제목 끝만 "…"로 자르고(`md:truncate`), 문서 종류·[AI 번역]·[새 문서]·원문 링크는 `shrink-0`이라 늘 보인다.
    제목에 마우스를 올리면(title) 번역 제목 전체 → 원문 제목 → 기관(·문서 번호·처음 제정). 화면 읽기 프로그램용 글에는 번역 제목 전체 + 원문 제목(sr-only).
    휴대폰 폭은 품목·발행국이 제목 위 한 줄(`md:contents`), 제목은 자르지 않고 줄바꿈.
  - **간격**(2026-12-03, 세 목록): 칸 사이 24px(`gap-x-6`), 메뉴 줄 메뉴끼리 24px, 배지와 이름 10px, 이름과 원문 링크 16px, 한 건 위아래 16px(`py-4`)·건 사이 얇은 선 하나,
    날짜 칸 세 줄 사이 4px.
  - 번호 없이 품목 이름만: 세 목록 품목 칸, 요약 카드 "해당 품목" 태그("글리세린 · 1건"), "품목 ▾" 메뉴(글자와 목록). 품목 목록·품목 상세의 번호는 그대로. 품목 찾기 칸에 번호를 넣어도 찾는다.
  - 변경 내역의 "무엇이 바뀌었나"(예: "일부개정 공포")는 목록에서 빼고, 펼친 상세 맨 위 감지 시각 옆("감지 2026-12-01 10:48 · 일부개정 공포")에 둔다.
  - 관련 법령 펼친 줄(법률·시행령·시행규칙)은 품목 칸 없이(`LIST_ROW_PLAIN`): 왼쪽 "법률 제22113호" / "일부 조항 2026.10.27 시행 · 2027.01.28 시행 예정 D-56 · … · 일부개정 · 법률 원문 ↗"("일부 조항"은 한 번만),
    오른쪽 날짜 칸 시행 / 상태 / 공포.
  - 메뉴 줄: 변경 내역 "구분 ▾ · 변경 내용 ▾ · 적용 여부 ▾ (i) … 정렬: 최신 순 ▾", 해외 규제 "발행국 ▾ · 제목 문서 종류 ▾ … 정렬: 공포일 최신 ▾"(공포일 최신/오래된 순, 시행일 최신/오래된 순),
    관련 법령은 정렬이 가나다순 하나라 "적용 여부 뜻 (i)"만.
  - 펼치기(›)는 그대로. 펼친 안쪽은 옅은 바탕(테두리 없음): 변경 내역은 자세히 보기, 관련 법령은 관련 품목(+ 감시 고시 안내 한 줄) → 법률·시행령·시행규칙(같은 두 줄 모양: 어느 것 제N호 + 상태 / 공포 · 시행 · 일부 조항 · 원문 ↗) → 2026년 개정 이력(2026-12-04 관련 품목을 맨 아래에서 맨 위로).
    감시 까닭은 펼친 곳에 쓰지 않고 접힌 줄의 법 이름 옆 (i)에 "감시 까닭: …"(누름이 줄 펼치기로 이어지지 않음).
  - (i) 설명, D-N, 쪽 넘김, "전체 N건"은 그대로.
  - (2026-12-03 이어서) 관련 법령 상태 "일부 시행 중"(날짜 칸에서 "시행 2027.04.28" 아래, 시행일을 다시 쓰지 않음): 법 전체 시행일은 미래인데 일부 조항이 이미 시행 중인 판·묶음(`law-groups.ts` 상태 `startedPartly`, 예: 산업안전보건법).
    "곧 시행·시행 예정" 거르기에 들어간다. 펼친 줄은 1줄 오른쪽에 상태와 "○○ 원문 ↗"를 줄바꿈 없이 한 묶음으로 둔다(상태가 길어도 링크가 다음 줄로 떨어지지 않게).
  - 변경 내역 3줄 "출처"는 기관 이름만: 국가법령정보센터, 관세청, 한국환경공단, 한국산업안전보건공단, 소방청(구분 "법령"과 같은 말이 두 번 나오지 않게).
  - 해외 규제 3줄은 값이 없는 칸을 글자 없이 건너뛴다("종류 없음"은 보이지 않음). 시행일 "-"은 그대로.
- **(i) 설명 창 위치**(2026-12-03, `_components/pop-side.ts`): 적용 여부·카드 이름·시행일 "외"·중국 "확인 필요"의 (i) 창은 넓은 화면에서 (i) 오른쪽 옆(창 위쪽을 (i)와 같은 높이),
  오른쪽 자리가 모자라면 왼쪽 옆에 뜬다(여는 순간 자리를 잰다). 목록 내용을 아래로 덮지 않게. 휴대폰 폭은 (i) 아래. 바깥을 누르거나 Esc 로 닫힌다.
- **"용도에 따라" 뜻**(2026-12-03): "쓰는 용도에 따라 필요(법령마다 다름)"(`applicability.ts` `APPLIES_MEANING`, 범례·(i)·배지 마우스 글·메일). 품목 상세 "용도별 요건" 카드 (i)도 같은 문구.
- **"바뀐 내역" → "변경 내역"**(2026-12-03): 탭 이름, "이 품목 변경 내역", 카드 태그 안내, 메일 알림 글 등 화면 전체. 변경 내역 탭 제목 "규제·법령 변경 내역". 주소 값(`?tab=changes` 등)은 그대로.
- **2026-12-03 팀원 피드백 반영(22단계)**:
  - 품목 이름 태그("19. 글리세린")는 어느 탭에서든 누르면 품목 상세(`?tab=items&item=19`). 변경 내역을 품목으로 거르는 것은 머리줄 "품목 ▾"로.
  - "용도에 따라" 줄: 공통 설명("식품·의약품·사료 등으로 쓸 때만") 대신 법령마다 질문 한 줄(`applicability.ts` `usageQuestion`, `_components/use-question.tsx`).
    수입식품안전관리 특별법 "이번에 수입하는 {품목}을 식품·식품첨가물(또는 식품 포장재)로 쓰나요?", 약사법 "…의약품 원료로 쓰나요?", 사료관리법 "…사료로 쓰나요?",
    화장품법 "…이 화장품 원료용인가요?", 폐기물국가간이동법 "…이 폐기물(재활용 원료 포함)로 들어오나요?", 그 밖 "…을 <법 이름>이 정한 용도로 쓰나요?". 조사(을/를, 이/가)는 받침에 맞춘다.
    아래 "등록된 용도 · 미확인"(품목 use 값)과 "{품목} 수입요건 보기"(품목 상세). 변경 내역 자세히 보기(규제 줄은 그 품목, 법령 줄은 관련 품목마다)와 품목 상세 세관장확인 표(링크 없이)에 보인다.
  - 품목 상세 알림 단추: "메일 알림 · 켜짐 · 현재 모의 발송"(실제 발송 설정 `REAL_SEND_ENABLED`가 켜지고 실제 메일 구현이 있으면 "모의 발송" 없음, `_adapters/email` `isRealSendOn`).
  - 해외 규제 "나라" → "발행국"(머리줄 메뉴, 위쪽 버튼 줄 이름, 휴대폰 칸 이름, 요약 카드 태그 이름).
- **날짜 모양**: 화면에 보이는 8자리 날짜(20200406)는 2020-04-06으로 보여 준다(`view.ts` `prettyDates` — 품목 상세 적용 시작, 한눈에 보기 title,
  변경 내역의 변경 내용·자세히 보기 전·후 값 글 안의 날짜). DB 값과 메일 글은 그대로. 10자리 HS 코드 등 다른 숫자는 바꾸지 않는다.
- **출처 이름**: 화면·메일에는 코드 안 이름 A·B·C 대신 이름을 쓴다(`change-words.ts` `SOURCE_INFO` 한 곳).
  | 코드 안 이름 | 보통(`label`) | 좁은 곳(`short`: 변경 내역 구분 아래, 칩, 품목 추가 미리보기) |
  | --- | --- | --- |
  | A | 화학물질 정보(한국환경공단) | 화학물질 정보 |
  | B | MSDS(안전보건공단) | MSDS |
  | C | 위험물(소방청) | 위험물 |
  | D | 유독물 GHS(한국환경공단) | GHS 분류 |
  | E | 해상 위험물(해양수산부) | 해상 위험물 |
  화학물질 출처를 한꺼번에 부를 때는 "화학물질 정보·MSDS·위험물·GHS 분류·해상 위험물"(`CHEM_SOURCES_SHORT`, D·E 는 2026-12-05 42단계). 바꾼 곳: 변경 내역 줄·자세히 보기, 품목 탭 상자 제목, 연속 실패 팝업,
  품목 추가 미리보기·저장 결과, 알림 메일, 관련 법령 탭 "감시하는 까닭"(`law-watch.ts` why), 화면에 뜰 수 있는 읽기 오류 글.
  코드 안 이름(source 값 'A'·'B'·'C', 변수 이름)과 DB 값, 터미널 출력(`run-check.ts` 진행·기록 글)은 그대로 둔다. 2026-12-02 화면·메일 글에서 출처 뜻의 A·B·C 0곳 확인.
- 맨 위 안내 띠: HS 코드 점검: 없는 번호(매일 HS 점검(UNI-PASS)), 감시 목록에 없는 법령, HS 코드 확인 필요 N건(누르면 `?tab=items&hs=issues`), 새 HS부호 파일이 올라왔어요, 매년 1월 HS부호 개정 확인, 2028년 1월 HS 2028 개정
- **조회 실패는 평소에 화면에 보이지 않는다.** "확인 상태" 한 줄(마지막 확인 · 모든 출처 정상 / N곳을 불러오지 못했습니다)은 없앴다.
  같은 출처(+같은 품목)가 매일 확인에서 **3번 연속** 실패했을 때만 화면을 열면 오른쪽 아래 작은 팝업(`_components/failure-popup.tsx`):
  "○○ · 품목 출처를 3일째 불러오지 못했습니다. 키가 만료됐거나 사이트 주소가 바뀌었을 수 있습니다. [자세히] [닫기]"
  - [자세히]: 출처 이름·품목·처음 실패한 날만. 오류 원문·주소·키는 화면으로 넘기지 않는다. 빨간색 없음(가장 진한 남색).
  - [닫기]: 그 브라우저에서는 그날(서울 날짜) 다시 띄우지 않는다(localStorage `regulation:failure-popup-closed`, 읽기·쓰기 모두 try/catch, 안 되면 매번 띄운다).
  - 연속 횟수(`_lib/failure-streak.ts`, 기준 `FAILURE_STREAK_ALERT = 3` 상수 하나): 새 표 없이 실행 기록(`collection_runs`의 regulation-customs·chem·law·hs + 해외 9곳 regulation-overseas-*, 최근 600줄)을
    출처별로 거꾸로 센다. 실패 열쇠 = 출처 + 품목 열쇠(세관장확인·HS 점검은 HS 10자리, A·B·C는 CAS, 법령은 법령 이름. 오류 줄 앞부분만 읽음).
    하루에 여러 번 돌았으면 그날 마지막 기록만 보고, 가장 최근 날부터 그 열쇠가 실패한 날이 이어지는 만큼 센다. 성공한 날이나 다른 품목만 실패한 날을 만나면 멈춘다.
    그 출처가 돌지 않은 날은 건너뛴다(셈에도 넣지 않고 끊지도 않는다). 품목 열쇠는 지금 품목 목록에서 "번호. 품명"으로 바꾼다(`page.tsx` `popupFailures`).
    2026-12-01 메모리 시험: 1일·2일·중간 성공·3일 뒤 성공·품목이 날마다 다름 → 아님, 3일·4일 연속 → 대상.
  - 알림 메일: "오래 불러오지 못한 출처" 부분에 3일 이상 연속인 것만 넣는다(하루 이틀 실패는 넣지 않음). 문구는 팝업과 같다
    ("○○ · 품목 출처를 3일째 불러오지 못했습니다. (처음 실패 YYYY-MM-DD)" + 같은 안내 문장). 매일 실행이 지난 기록(읽기만) + 이번 실행(메모리 안)으로 센다(`run-check.ts`).
    실행 출력에도 "== 연속 실패 / 3일 이상 연속 실패: N곳"을 적는다. 메일은 지금처럼 변경 내역이 있을 때만 나간다.
  - 매일 실행의 실패 기록(`collection_runs`), 다시 시도, "못 가져온 출처는 기준을 그대로 둔다" 규칙은 그대로다.
  - 화면 시험용: 개발 서버(`next dev`)에서만 `?demo=failures`를 붙이면 오늘까지 3일 연속 실패 2곳(세관장확인 1번 품목, MSDS 3번 품목)을 실행 기록에 메모리 안에서만 더한다
    (DB 쓰기 없음, 운영에서는 무시). 예전 주소 `?filter=failed`는 무시한다.
- **요약 카드 3개**(규제 변경, 법령 변경, 새 해외 문서, `_components/summary-cards.tsx`, 2026-12-04 "바뀐 규제·바뀐 법령"에서 바꿈). 모두 최근 7일(오늘 포함, 서울 날짜), 목록의 기간 버튼과 상관없다.
  넓은 화면은 한 줄에 3개, 휴대폰 폭(390px)은 세로로 쌓인다. 빨간색·흐린 회색 글씨 없음(2026-12-02 보기 쉽게 고침).
  - (2026-12-03) 카드마다 있던 설명 "최근 7일 동안 바뀐 것"은 없앴다(카드 위 한 줄에만). 0건이면 "변경 사항이 없습니다"/"새로 찾은 것이 없습니다". 해외 카드 태그 이름 "발행국".
  - 모양: 제목 16px 굵게(진한 색), 설명("최근 7일 동안 바뀐 것" / 해외는 "최근 7일 동안 새로 찾은 것") 12.5px 진한 색, 숫자 28px + "건" 18px 굵게.
    0건이면 숫자 아래 진한 색으로 "변경 사항이 없습니다"(해외는 "…새로 찾은 것이 없습니다"). 위쪽 띠는 세 카드 모두 남색(건수가 있으면 진한 남색, 0건이면 옅은 남색).
  - **누르면 그 화면**(카드 왼쪽 제목·설명·숫자): 규제 변경 → 변경 내역을 규제로 거른 화면(`?kind=regulation`, 최근 7일), 법령 변경 → 변경 내역을 법령으로 거른 화면(`?kind=law`, 최근 7일),
    새 해외 문서 → 해외 규제(`?tab=overseas&period=7`). 지금 그 화면이면(그 구분이 걸린 변경 내역, 해외 규제 탭) 카드 테두리가 남색. 예전의 "다시 누르면 거르기 풀기"는 없앴다. 예전 주소 `?filter=regulation|law`는 그대로 구분 거르기로 읽는다.
  - **해당 품목 태그**(규제 변경·법령 변경, 숫자 아래, 이름표 "해당 품목" 12px 굵게 진한 색, `screen-data.ts` `loadSummary`): 규제 변경은 그 줄의 품목(알림 꺼진 품목은 숫자처럼 뺀다),
    법령 변경은 그 줄의 관련 품목(`law-items.ts`, 목록과 같은 규칙). 글자는 "19. 글리세린 · 2건"(품목마다 줄 수), "모든 품목" 법령이 있으면 "모든 품목 · N건" 태그 하나(누를 수 없음).
    건수 많은 순 → 번호 순, 6개까지, 넘으면 "+N"(누르면 그 자리에서 나머지를 펼치고 "접기"로 접는다, `more-toggle.tsx`). 0건이면 태그 자리를 비운다.
    품목 태그를 누르면 변경 내역이 그 카드 구분 + 그 품목(`?kind=…&item=번호`, 최근 7일)으로 걸러진다.
  - **새 해외 문서**: `regulation_overseas_docs`에서 처음 본 날(first_seen_at)이 최근 7일인 켜진 줄 수(해외 규제 탭 [최근 7일] 전체 건수·"새 문서" 배지와 같은 조건, `overseas-screen.ts` `loadOverseasSummary`. 2026-12-03 기준 저장 예외 삭제).
    이름표 "나라" + 나라 태그 "미국 · 2건"(건수 많은 순 → 나라 버튼 순), 누르면 해외 규제 탭 그 나라(`?tab=overseas&country=US&period=7`). 2026-12-02 기준 0건(117줄 모두 기준 저장).
  - 규제 변경·법령 변경 = 날짜(detected_at)가 오늘 포함 최근 7일(서울 날짜)인 줄 수. reviewed와 상관없이, 불러온 개정 이력 줄도 똑같이 센다
    (그 줄의 detected_at은 공포·발령일 09:00이라 "그 기간에 바뀐 것"과 같은 뜻). 알림 꺼진 품목은 규제 변경 숫자에서 뺀다. DB에서 셈만 한다.
- **[확인했음] 버튼과 "확인한 것도 보기"는 화면에서 뺐다.** DB의 `reviewed` 칸과 서버 동작 `markChangeReviewed`(`_lib/actions.ts`)는 지우지 않고 화면에서만 안 쓴다.
- `?tab=changes`(기본) 변경 내역
  - (2026-12-03 없앰) 표 머리줄은 없고 목록 위 메뉴 줄로 옮겼다(아래 "세 목록 모양"). 아래 머리줄·칸 설명은 그 전 기록이다. 표 머리줄: 구분 | 대상 | 관련 품목 | 변경 내용 | 적용 여부 (i) | 일자. 머리줄과 줄이 같은 칸 정의(`_components/view.ts` `LIST_COLS_MD` 한 곳)를 써서
    칸 위치가 맞는다. 칸 너비: 구분 64px | 대상 1.1 | 관련 품목 1.1 | 변경 내용 1.3 | 적용 여부 120px | 일자 170px,
    칸 사이 10px(`LIST_GAP`). 표 전체 최대 너비 1280px(`LIST_MAX_W`, 넓은 화면에서 가운데 정렬). 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다.
  - (i)(`_components/applies-info.tsx`): 마우스를 올리거나 누르면(키보드 Enter·Space, `aria-label="적용 여부 설명"`) 제목 "적용 여부"와 5가지 뜻
    (`applicability.ts` `APPLIES_MEANING`, 화면에서 쓰던 문장 그대로)이 작은 상자로 뜬다. Esc 또는 바깥을 누르면 닫힌다. 관련 법령 탭 "적용 여부" 칸에도 같은 (i).
  - 머리줄 칸 이름을 누르면 거르기·정렬 선택 상자(`_components/header-menu.tsx`, 키보드로 열고 Esc·바깥 누르면 닫힘). 걸린 칸은 굵게(고른 값은 칩에 보임).
    머리줄 품목 칸 위 **"품목 ▾" 체크 목록**(`_components/item-multi-select.tsx`, 지금 품목 목록으로 만든다, 2026-12-03 위쪽에서 옮김). **품목은 여기에만 보인다**(칩 없음).
    누르면 작은 상자: 맨 위 품목 찾기 칸, 품목마다 체크 칸(번호 순), 아래 [전체 해제] [적용]. [적용]을 눌러야 걸린다(누를 때마다 다시 불러오지 않음).
    Esc·바깥을 누르면 바꾼 것 없이 닫힌다. 키보드: 단추 Enter/Space로 열고(찾기 칸에 바로 커서), Tab으로 체크 칸·단추를 오간다.
    단추 글자: 없으면 "품목 ▾", 1개면 "품목: 글리세린 ▾", 여러 개면 "품목: 글리세린 외 2 ▾". [전체 해제] 후 [적용]하면 풀린다.
    관련 품목 태그·카드의 해당 품목 태그·[이 품목 변경 내역]은 그 품목 하나로 바꾼다.
  - **걸린 조건 칩**(`_components/condition-chips.tsx`): 제목 줄 아래, 표 머리줄 바로 위. **머리줄 메뉴로 거는 조건에만** 칩이 있다
    (옅은 남색 바탕 + 남색 글씨, 테두리, 빨간색 없음): "구분: 법령 ✕", "변경 내용: 신설 ✕", "적용 여부: 항상 ✕", "일자: 오래된 순 ✕".
    기간 칩·품목 칩은 없다(기간은 기간 버튼, 품목은 "품목 ▾" 글자에만 보인다).
    ✕는 button(`aria-label="구분 조건 지우기"` 등, 키보드로 누름)이고 누르면 그 조건만 주소에서 빠지고 1쪽으로.
    머리줄 조건이 하나도 없으면 칩 줄을 통째로 숨긴다(빈 줄 없음). [모두 풀기]는 없다. 휴대폰 폭에서는 줄바꿈되어 여러 줄.
    주소 조건(`view.ts`, 바꾸면 1쪽으로, 기간·페이지와 함께 동작):
    | 주소 | 칸 | 값 |
    | --- | --- | --- |
    | `kind` | 구분 | `law` 법령 / `regulation` 규제(세관장확인·A·B·C) |
    | `type` | 변경 내용 | `added` 신설 / `removed` 삭제 / `modified` 변경(규제 값 변경) / `revised` 개정(법령) |
    | `applies` | 적용 여부 | `always` 항상 / `check` 확인 필요 / `common` 공통 적용 / `use` 용도에 따라 / `none` 해당 없음 |
    | `sort` | 일자 | 없음 최신 순 / `old` 오래된 순(같은 날 안의 적용 여부 순서는 그대로) |
    | `item` | 품목 | 품목 번호들, 쉼표로(`?item=19,15,4`, 예전 `?item=19`도 그대로). 고른 품목 중 하나라도 해당하면 보인다: 그 품목들의 규제 줄(item_no) + 관련 품목에 그중 하나라도 있는 법령 줄(모든 품목 법령 포함). 숫자가 아니거나 지금 품목 목록에 없는 번호는 무시 |
    거르기는 서버에서 DB 질의로 한다(`screen-data.ts` `loadChangesPage`). "전체 N건"도 거른 결과 기준.
  - 기간 버튼 [최근 7일](기본) [최근 30일] [기간 설정]. [전체] 버튼은 없앴다. 기준은 모든 줄 detected_at(서울 날짜) 하나.
    | 주소 | 기간 |
    | --- | --- |
    | (기간 값 없음) | 최근 7일(처음 들어올 때) |
    | `?period=7` / `?period=30` | 최근 7일 / 30일(오늘 포함) |
    | `?period=all` | 기간 없음 = 전체 기간. 어느 버튼도 눌린 표시가 없고, 버튼 줄 앞에 작은 글씨 "전체 기간" |
    | `?from=YYYY-MM-DD&to=YYYY-MM-DD` | 기간 설정. 하나만 있어도 된다(to 없으면 오늘까지, from 없으면 처음부터). 거꾸로 들어오면 바꿔 읽는다 |
    - 기간은 이 버튼 줄에만 보인다(기간 칩 없음). [최근 7일]·[최근 30일]은 눌린 버튼으로 보이고, 눌린 버튼을 한 번 더 누르면 `?period=all`
      (버튼 title "한 번 더 누르면 전체 기간"). 요약 카드 숫자는 기간과 상관없이 늘 최근 7일.
    - [기간 설정]으로 날짜를 정하면 그 버튼이 눌린 상태가 되고 글자가 "11/01~11/30"으로 바뀐다(시작 없으면 "처음~11/30", 끝 없으면 "11/01~오늘").
      버튼 옆 작은 ✕(`aria-label="기간 풀기(전체 기간)"`)를 누르면 `?period=all`.
    - [기간 설정](`_components/period-range.tsx`): 작은 상자에 시작일·종료일(`input type=date`, 새 패키지 없음) + [적용]. 시작일이 종료일보다 늦으면 [적용]을 막고
      "시작일이 종료일보다 늦습니다." 한 줄. Esc·바깥 누르면 닫힘. 다시 누르면 지금 기간이 채워진 채로 열린다.
      날짜 칸은 `min="2000-01-01"` `max="2099-12-31"`(2026-12-03): 연도 4자리를 치면 바로 월로 넘어간다. 범위 밖이면 [적용]을 막고 "2000년부터 2099년 사이 날짜를 넣어 주세요."(남색 글씨).
      규제 화면의 날짜 칸은 이 상자의 2개뿐이다(변경 내역·해외 규제가 같이 씀).
    - DB 질의: 시작일 서울 00:00 이상, 종료일 다음 날 서울 00:00 미만(`screen-data.ts` `periodRange`). 2026-07-01~07-31이면 세관장확인 7줄 + 법령 6줄(2026-12-01 확인).
    - 비어 있으면 "최근 7일 동안(또는 2026-11-01 ~ 2026-11-30 동안, 지금까지) 변경된 규제·법령이 없습니다. 매일 오전 7시 30분에 확인합니다."
  - 페이지 나누기(2026-12-03 정리, 변경 내역·해외 규제·관련 법령 공통 `_components/pager.tsx`). 한 쪽 10줄 고정(줄 수 선택·`?size=` 없음, 예전 주소의 `?size=`는 무시).
    - 한 줄: 왼쪽 "전체 123건", 가운데 `‹ 1 2 3 4 5 … 13 ›`. 세로 가운데 맞춤. 목록 표와 사이에 선 없이 여백만.
    - 화살표와 숫자는 같은 크기·굵기·너비(정사각 32px), 같은 간격. 지금 쪽만 남색 바탕 흰 글씨(둥근 모서리), 나머지는 글자만(마우스를 올리면 옅은 바탕). « »·"1 / 13"·"중 1~10" 글자는 없앴다.
    - 쪽이 5개보다 많으면 앞 "1 2 3 4 5 … 13", 가운데 "1 … 5 6 7 … 13", 끝 "1 … 9 10 11 12 13". 5개 이하면 전부.
    - 첫 쪽의 ‹, 마지막 쪽의 ›는 자리를 두고 누를 수 없음(aria-disabled, 글자색 그대로). aria-label "이전 쪽", "3쪽", "다음 쪽".
    - 쪽 링크는 `#list`(각 탭 목록 표 맨 위의 id, `scroll-mt-4`)로 가서 화면 맨 위로 튀지 않고 목록 표 맨 위가 보인다.
    - 1쪽뿐이면 "전체 N건"만. 목록이 비면 쪽 넘김 없음. 거르기·정렬·기간을 바꾸면 1쪽으로(`view.ts` `viewHref`).
    - 휴대폰 폭: 윗줄 쪽 번호, 아랫줄 "전체 N건"(둘 다 가운데).
    - `?page=2`. 자료는 `screen-data.ts` `loadChangesPage`·`overseas-screen.ts` `loadOverseasPage`(한 쪽 `PAGE_SIZE` 10). 관련 법령은 화면에서 10줄씩 나눈다.
    기간·거르기·탭을 바꾸면 1페이지로. DB 읽기: 정렬에 해당 여부 순서가 들어가 DB 정렬만으로는 안 돼서, 기간·거르기에 맞는 줄의
    id·감지 시각·해당 여부만 읽어 정렬하고 그 페이지 id의 줄만 전부(전·후 값 포함) 읽는다(`loadChangesPage`).
  - 정렬: 날짜(detected_at, 서울 날짜) 최신 순 → 같은 날이면 해당 여부 순서(항상 → 확인 필요 → 공통 적용 → 용도에 따라 → 해당 없음) → 시각 → id.
    불러온 개정 이력 줄도 따로 두지 않고 같은 규칙으로 섞인다.
  - 한 줄(왼쪽부터, 두 줄 넘지 않게, 좁은 화면에서는 세로로 쌓임): ① 구분 "규제"/"법령"(출처는 대상 칸에 있어 구분 아래에는 쓰지 않는다)
    ② 대상 굵게: 법령 줄은 법령 이름, 규제 줄은 출처와 바뀐 칸("세관장확인 · 수입요건", "MSDS · 유해성·위험성 분류" — 세관장확인은 늘 수입요건,
    화학물질 출처는 field의 첫 부분인 분류 이름) ③ 관련 품목(아래) ④ 무엇이 바뀌었나 쉬운 말
    (법령 "일부개정 공포"(2026-12-03: 시행일은 날짜 칸에만, 미래면 관련 법령 탭과 같은 "곧 시행 · D-N"/"시행 예정 · D-N"),, 규제 "<칸 이름> 신설/삭제/변경", `_lib/change-words.ts` 한 곳. DB에 저장된 값은 그대로, 보여주는 말만)
    **관련 품목 칸**: 법령 줄은 품목마다 태그(옅은 하늘색 바탕 + 진한 남색 글씨, 덜 둥근 네모, 12px, ✕ 없음 — 조건 칩과 모양이 다르다), 3개까지, 넘으면 "+N",
    "모든 품목"도 태그 하나(누를 수 없음). 규제 줄은 그 품목 태그 하나("19. 글리세린", 알림 꺼진 품목은 태그 옆 "알림 꺼짐"). 이름 아래 "관련 품목" 줄은 없앴다.
    휴대폰 폭에서는 세로로 쌓이고 태그 앞에 "관련 품목" 작은 글자가 붙는다(넓은 화면은 머리줄이 있어 숨김).
    태그를 누르면 그 품목 하나로 거르기(`?item=번호`, 다른 조건 유지), 지금 걸린 품목 태그는 테두리. "+N"을 누르면 숨은 품목 태그가 그 자리에서 모두 펼쳐지고 끝의 "접기"로 다시 3개로 접힌다(줄의 자세히 보기는 펼치거나 접지 않는다, 2026-12-02. 관련 품목 전부와 이유는 자세히 보기에도 있다).
    같은 태그(`change-item.tsx` `RelatedTags`)를 관련 법령·해외 규제 탭도 쓴다.
    태그가 링크라서 줄 전체를 button으로 감싸지 않는다: 줄 아무 곳이나 누르면(마우스) 펼치고, 키보드는 이름 단추(`aria-expanded`)로 펼친다.
    ⑤ 해당 여부(색과 모양: 항상 채운 남색 / 확인 필요 두꺼운 남색 테두리+굵은 글씨 / 공통 적용 회색 바탕+진한 글씨 / 용도에 따라 하늘색 테두리 / 해당 없음 회색 점선+진한 글씨)
    ⑤ 일자 — 날짜는 하나만 크게: 법령은 "시행 YYYY-MM-DD"(14px 굵게) + 시행 전이면 옆에 "시행 예정" 배지, 그 아래 작게(12.5px) "공포 YYYY-MM-DD"(행정규칙은 "발령").
      규제는 "적용 YYYY-MM-DD" 하나만 크게(개정일), 없으면 "-". 감지 시각은 목록에 없고 자세히 보기 맨 위에만. 정렬(detected_at)·기간 거르기·메일 글은 그대로.
  - 불러온 개정 이력 줄(field가 `[과거 이력] `로 시작)은 안에서만 구분하고 화면에는 따로 표시하지 않는다(칸 이름에서도 그 앞글자를 떼고 보여 준다).
  - 줄을 누르면 아래로 자세히 보기(새 주소 없음, `_components/change-item.tsx`). 우리가 요약하지 않고 공식 자료의 글과 원문 링크만:
    맨 위 "감지 YYYY-MM-DD HH:mm"(불러온 개정 이력 줄은 "공식 개정 이력에서 불러온 줄"),
    변경 전 → 변경 후(2026-12-04 "바뀌기 전 → 바뀐 뒤"에서 바꿈, 긴 값은 "변경 부분: 빠짐 N줄 / 추가 N줄" + 빠짐/추가 줄 + [전체 보기], `line-diff.ts`), 해당 여부와 뜻 한 줄(공통 적용 법령은 appliesNote 한 줄), 출처 이름, 링크,
    (2026-12-03 없앰) 펼친 칸 맨 아래 "참고용이며 법적 효력이 없습니다. …" 안내는 화면 맨 아래 공통 안내와 겹쳐 없앴다. "출처" 칸(어느 자료에서 찾았는지)은 그대로.
    - 법령: 펼칠 때 서버 동작(`_lib/detail-actions.ts` `loadChangeDetail`, 로그인·허용 목록 먼저)이 그 판의 제개정 이유 원문 앞부분(최대 5줄)을 가져온다
      (아래 "법령 개정 확인"의 본문 조회). 없으면 보여주지 않고, 실패하면 "원문을 불러오지 못했습니다" + 링크만. OC는 브라우저로 가지 않는다.
      링크: 그 판 원문, 신구법 비교(법령만).
    - 세관장확인: 고시 이름·번호(`regulation_law_versions`의 지금 판)와 그 판 국가법령정보센터 주소.
    - A·B·C: B `https://msds.kosha.or.kr/MSDSInfo/kcic/msdssearchMsds.do`, C `https://hazmat.nfa.go.kr/`(2026-12-01 HTTP 200 확인).
      A(화학물질정보시스템 ncis.nier.go.kr)는 접속을 확인하지 못해 링크 없이 출처 이름만.
- **글자 색(2026-12-02)**: 규제 화면 전체에서 흐린 회색 글자(`text-muted`, `text-faint`)를 쓰지 않는다. 모든 글자는 진한 색(`text-ink`)이고,
  강조는 굵기·크기·남색·배지로 한다. 일부러 남긴 흐린 글자는 "지금 누를 수 없음"을 뜻하는 5곳뿐이다:
  품목 추가 칸의 단추 4개가 비활성일 때(`add-item-form.tsx` `disabled:text-faint`), 페이지 단추의 누를 수 없는 [이전]/[다음](`changes-tab.tsx` `PageLink`, 해외 규제 탭도 같이 씀).
  바꾼 곳 132곳(19개 파일, 목록은 저장소 밖 `../regulation-output/gray-text-list_20261202.txt`). 화면 탭 6개(변경 내역·품목·한눈에 보기·관련 법령·해외 규제·알림 받는 사람)에서
  글자 색을 읽어 회색 글자는 해외 규제 1쪽의 누를 수 없는 [이전] 하나뿐임을 확인했다. 새 화면 조각도 `text-muted`·`text-faint`를 쓰지 않는다.
- **공통 모양(품목·관련 법령 탭)**: 본문 14px, 이름 15px 이상 굵게. 보조 설명은 작은 글씨(진한 색).
  구역은 흰 상자 + 옅은 테두리 + 둥근 모서리, 상자 제목 줄은 옅은 바탕 + 남색 굵은 글씨. 휴대폰 폭에서 가로로 넘치지 않게(넓은 표만 상자 안 가로 스크롤).
- `?tab=items` 현재 적용 규제(`_components/items-tab.tsx`, 화면만 — 자료는 `loadItemDetails` 그대로).
  - 상세의 "세관장확인 (수입요건)": 넓은 화면(md 이상)은 표, 휴대폰 폭은 줄마다 세로로 쌓은 목록(법령 + 적용 여부 배지, 아래 HS 코드·기관·서류·적용 시작, 용도 질문).
    표가 560px 이상이라 390 폭에서 카드 끝에서 잘려 보였다(2026-12-04, 31단계 캡처: 5. 가성소다·19. 글리세린).
  - 위 줄: 검색 칸(품명·CAS·HS 코드, `&q=`) + [찾기], 보기 전환 [목록] [한눈에 보기](눌린 쪽 채운 남색), 오른쪽 끝 [+ 품목 추가](동작 그대로).
  - **목록 보기**(기본): 왼쪽(330px) 품목 목록 — 번호(작게) · 품명(15px 굵게) · 아래 CAS. 요건 배지와 맨 위 설명 줄은 없앴다(2026-12-02, 요건 수는 오른쪽 상세 카드에).
    "추가 품목"·"알림 꺼짐"·"HS 코드 확인 필요"는 작게. 고른 품목은 옅은 하늘색 바탕 + 왼쪽 남색 막대. 줄마다 링크라 키보드로 고른다.
    목록 상자의 아래 끝은 오른쪽 상세(맨 아래 "조회 설정·기록" 상자 포함, 접힌 상태 기준)의 아래 끝과 같다(같은 grid 줄로 늘어나는 겉 상자 + 안쪽 absolute).
    상세가 짧아도 최소 480px. 목록은 그 높이 안에서만 스크롤(2026-12-02 캡처: 28. HPMC·19. 글리세린 모두 아래 끝 같음).
  - 고른 품목은 주소 `?tab=items&item=번호`(없거나 검색 결과에 없으면 첫 품목, 검색 결과가 1개면 그 품목). 변경 내역 탭의 `?item=`과 같은 값이다.
    여러 개(`?item=19,15`)가 들어와도 품목 탭은 첫 번호 하나를 고른 것으로 본다.
    `viewHref`는 어느 탭 주소에나 `item`을 남긴다(예전에는 변경 내역 탭 주소에만 써서 품목 탭으로 가면 품목이 사라졌다). 그래서 변경 내역 → 품목 탭은 그 품목이 골라진다.
    **단, 탭 버튼으로 변경 내역 탭에 갈 때는 `item`을 넘기지 않는다(전체 목록, `tabs.tsx`).** 변경 내역 탭에 품목 거르기가 걸리는 것은
    [이 품목 변경 내역], 관련 품목 태그(변경 내역 목록·관련 법령 탭), 카드의 해당 품목 태그, 품목 체크 목록으로 갈 때뿐이다([전체 해제]로 푼다).
  - 오른쪽 상세: 제목 줄 "19. 글리세린"(26px 굵게) + 추가 품목 표시, 오른쪽 [이 품목 변경 내역](`?item=번호&period=all`), 알림 받기 켜기/끄기, 추가 품목이면 [빼기].
    정보 4칸(옅은 바탕): CAS / HS 10자리(여러 개면 줄바꿈) / 용도 / 마지막 확인(그 품목 기준 줄 — 세관장확인·화학물질 출처 — 의 `last_seen_at` 가장 늦은 것, 서울 시간.
    매일 확인이 그대로인 줄도 이 값을 바꾸므로 읽을 수 있다. 아직 없으면 "아직 확인 전").
    관련 법령 한 줄(2026-12-04, 정보 4칸과 숫자 타일 사이): "관련 법령 N개 보기 ↗" → 관련 법령 탭을 그 품목으로 거른 화면(`?tab=laws&item=번호`, 같은 창).
    N = 그 화면의 묶음 수(`law-items.ts` `lawGroupCountForItem`, 관련 법령 탭과 같은 규칙: 관련 품목에 그 품목이 있거나 "모든 품목"인 묶음). 0개면 "관련 법령 없음"(옅은 글씨).
    관세법·세관장확인 고시·산업안전보건법이 "모든 품목"이라 지금은 모든 품목이 3개 이상이다(2026-12-04: 13. STPP 5, 2. 요소 4, 5. 가성소다 7).
    숫자 타일 4칸(2026-12-02 바꿈, 넓은 화면 한 줄 · 중간 폭 2×2 · 휴대폰 세로로, 이름·설명 모두 진한 색):
    **수입 시 필수 요건** N건(2026-12-03 "필수 요건"에서 바꿈, 팀원 피드백. 세관장확인 '항상' 줄 수) / **용도별 요건** N건('용도에 따라' 줄 수).
    카드 본문에는 건수나 "없음"만. 설명 "용도와 상관없이 수입할 때 필요" / "식품·의약품 등으로 쓸 때만 필요"는 카드 이름 옆 (i)(`_components/info-tip.tsx`,
    마우스를 올리거나 누르면·키보드로도 열림, "적용 여부" (i)와 같은 모양)에 있다(2026-12-03: "없음" 밑에 붙어 "없음인데 필요"로 읽혀 옮김). 위험물·최근 7일 카드에는 설명이 없다.
    (0건이면 "없음", 위험물 "해당 없음"과 같은 크기) / 위험물(위험물(소방청) '위험물안전관리법 품명'이 '제N류'로 시작하면 그 값, 아니면 "해당 없음") /
    최근 7일 변경 내역 N건(요약 카드와 같은 7일, 변경 내역 탭에서 그 품목을 고르면 보이는 줄과 같은 셈: 그 품목 규제 줄 + 관련 품목인 법령 줄, `loadRecentItemChangeCounts`. 누르면 그 목록).
    상자 "세관장확인 (수입요건)": HS 코드·법령(굵게)·기관·서류·적용 시작·적용 여부(조회 HS 코드가 하나뿐이면 HS 칸은 뺀다). 적용 시작은 2020-04-06 모양.
    줄은 묶음 순서 **수입 시 필수 요건('항상') → 용도별 요건('용도에 따라') → 그 밖의 요건(확인 필요·해당 없음 등)**, 묶음마다 작은 제목 줄 "수입 시 필수 요건 N건"(옅은 바탕 + 남색 굵게, 카드와 같은 이름).
    ("필수 요건"이라는 말은 이 화면에만 있었다. 한눈에 보기·범례·(i)·메일 알림 글에는 없다.)
    0건인 묶음은 제목째 빼고, 묶음 안은 원래 순서. 머리줄 글자도 진한 색.
    2026-12-02 캡처 `147-item-1-detail`(필수 없음·용도별 1), `148-item-5-detail`(필수 1·용도별 1, 두 묶음), `149-item-15-detail`(필수 2·용도별 없음), `150-item-5-mobile`(카드 세로).
    상자 2개 나란히 "화학물질 정보(한국환경공단)", "위험물(소방청)": 왼쪽 항목 이름(보통 굵기) / 오른쪽 값(굵게).
    그 아래 줄(42단계): 화학물질 정보 상자에 유독물 GHS 2줄(분류 있는 품목만), 위험물 상자에 해상 운송(IMDG) 1줄(UN 번호 있는 품목만). 아래 "유독물 GHS·해상 위험물 붙임".
    상자 "MSDS 법적 규제 (안전보건공단)": 해당하는 것만 두 칸, "해당 없음 N개 항목"은 누르면 펼침.
    맨 아래 "조회 설정·기록"(기본 접힘, `item-settings-panel.tsx`): 조회하는 HS 10자리(보기만), 바꾼 기록 5줄.
  - 휴대폰 폭: 목록 대신 맨 위 품목 선택 상자 하나, 그 아래 상세.
  - **HS 10자리 바꾸기·켜기/끄기·원래대로는 없앴다(2026-12-01 팀 결정).** 예전에 바꾼 설정(`code_slots`)이 있으면 그대로 읽어 "예전에 …에서 바꿈"·"예전에 꺼 둠"으로 보여 주고, 지난 기록("코드 변경" 등)도 그대로 보인다.
  - **한눈에 보기**(`?tab=items&view=grid`, `_components/items-grid.tsx`): 품목 × 법령 표 하나. 새 규칙을 짓지 않는다(동그라미는 지금 기준 줄의 applies 그대로).
    - (2026-12-03 팀원 피드백) 제목 "품목별 세관장확인 요건 비교". 표 위에 "모든 품목에 공통 적용: 관세법, …"(감시 목록의 공통 적용 법, 표 칸에서는 뺌)과 범례 한 줄.
      칸이 비면 뜻을 나눈다: 그 법령 줄이 없으면 "–"(범례 "요건 없음"), 다른 물질 대상 줄뿐이면 "해당 없음" 글자. 위험물 칸도 없으면 "–".
    - 줄 = 지금 품목 목록(번호 순, 검색어가 있으면 거른 품목만). 첫 칸 "번호 품명"(굵게) + 아래 HS 10자리, 최근 7일 변경 내역이 있으면 "● 변경"(하늘색, 2026-12-04 "● 바뀜"에서 바꿈).
      줄을 누르면 `?tab=items&item=번호`(목록 보기로 그 품목 상세, 키보드는 첫 칸 이름 링크). 첫 칸은 가로 스크롤 때 고정, 머리줄 옅은 바탕 + 남색 굵게, 줄마다 옅은 줄무늬.
    - 칸 = 세관장확인 지금 기준에 나오는 법령('해당 없음(다른 물질)' 줄은 뺌), 감시 목록 순서(목록에 없는 법령은 뒤에 이름 순). 맨 오른쪽 "위험물"(품명이 '제N류'로 시작하면 "제N류" 남색 작은 상자).
      칸 이름표(화면에만): 마약류 관리에 관한 법률 → 마약류관리법, 수입식품안전관리 특별법 → 수입식품법, 폐기물의 국가 간 이동 및 그 처리에 관한 법률 → 폐기물국가간이동법,
      화학물질의 등록 및 평가 등에 관한 법률 → 화학물질등록평가법, 위험물안전관리법 → 위험물안전법. 나머지는 원래 이름(칸 이름에 마우스를 올리면 원래 이름).
    - 칸 안: 항상 = 채운 남색 동그라미, 확인 필요 = 두꺼운 남색 테두리, 용도에 따라 = 하늘색 테두리, 그 밖(공통 적용 등)은 비움. 같은 칸에 줄이 여러 개면 가장 센 것
      (항상 > 확인 필요 > 용도에 따라). 동그라미 title "법령 · 서류 · 적용 여부 · 적용 2020-04-06". 표 위 범례 한 줄.
    - 2026-12-02 맞춰 봄: 기준 44줄(용도에 따라 37 / 항상 3 / 해당 없음 4) → 칸 7개(화학물질관리법, 마약류관리법, 수입식품법, 약사법, 사료관리법, 화장품법, 폐기물국가간이동법),
      동그라미 항상 3 · 확인 필요 0 · 용도에 따라 25(같은 칸에 겹친 12줄은 하나로). 화면 표와 같음.
- `?tab=laws` 관련 법령(`_components/laws-tab.tsx`, `law-group-row.tsx`, 묶음은 `_lib/law-groups.ts`, 화면만 — 자료는 `loadLawView` 그대로).
  - 감시 36건을 "법률 + 시행령 + 시행규칙" 묶음 한 줄씩(고시는 하나씩 혼자 한 줄) → 15줄(2026-12-04 고시 3개 더해 12 → 15).
  - 순서(2026-12-03 바꿈, 팀원 피드백): 묶음 이름(법률·고시 이름) **가나다순**(`localeCompare("ko")`). 머리줄 정렬은 없다. 펼친 안쪽은 법률 → 시행령 → 시행규칙 그대로.
  - 쪽 넘김(2026-12-03): 공통 쪽 넘김(위 "페이지 나누기"), 한 쪽 10줄 → 12줄이면 2쪽(1쪽 관세법 … 화장품법, 2쪽 화학물질관리법·화학물질의 등록 및 평가 등에 관한 법률).
    [전체]/[곧 시행·시행 예정]을 바꾸면 1쪽으로(`?soon` 도 1쪽으로 돌리는 조건). 쪽을 넘기면 다른 줄이 그려져 펼침은 닫힌다.
  - 관련 품목 칸 안의 작은 "관련 품목" 글자는 휴대폰 폭(머리줄이 숨는 때)에만 보인다(2026-12-03, 변경 내역·해외 규제와 같게).
  - 위 줄: [전체] [곧 시행·시행 예정 N](묶음 중 시행일이 오늘 뒤인 판이 있는 것, `?tab=laws&soon=1`), 오른쪽 "마지막 확인 … · 감시 33건".
  - (2026-12-03 없앰, 두 줄 목록으로 — 아래 "세 목록 모양") 머리줄: 법령 (법률·시행령·시행규칙 묶음) | 최근 공포 | 시행 | 적용 여부 (i) | 관련 품목 | 원문. 머리줄과 줄이 같은 칸 정의(`view.ts` `LAWS_COLS_MD`).
    - 법령: 펼침 표시(›/⌄) + 이름 굵게 15px, 아래 감시하는 까닭 한 줄.
    - 최근 공포: 묶음 안에서 가장 최근 공포(발령)일 굵게 + 아래 "시행령 · 일부개정"처럼 어느 것·제개정구분.
    - 시행(상태 규칙): 묶음 안에 시행일이 오늘 뒤인 판이 있으면 그중 가장 이른 시행일 기준 — 30일 안이면 "곧 시행 · D-N"(채운 남색), 그 뒤면 "시행 예정"(하늘색 테두리).
      없으면 "시행 중"(옅은 바탕 + 진한 글씨) + 가장 늦은 시행일. 아래에 그 날짜.
    - (2026-12-03) 시행일이 여러 개인 판: 펼친 줄에 법 전체 시행일(원문 기본정보)을 굵게 + 상태, 그 아래 작게 "일부 조항 2027-10-21 시행 예정 · D-322 / 일부 조항 2026-11-27 시행".
      묶음 줄: 법 전체 시행일이 미래인 판이 있으면 그것("곧 시행 · D-N"/"시행 예정 · D-N"), 법 전체는 시행 중인데 일부 조항만 미래면 "시행 중 · 일부 조항 시행 예정" + "일부 조항 YYYY-MM-DD · D-N".
      [곧 시행·시행 예정 N] 거르기에는 일부 조항만 미래인 묶음도 넣는다(`law-groups.ts` `hasUpcoming`, 상태 `partial`).
    - 적용 여부: 배지 + 공통 적용 법령은 아래 설명 한 줄. 관련 품목: 변경 내역 목록과 같은 태그(3개 + "+N", 모든 품목은 태그 하나), 누르면 변경 내역 탭 `?item=번호`, "+N"은 그 자리에서 숨은 품목을 펼치고 "접기"로 접는다(줄은 펼치지 않음).
    - 원문(2026-12-03 바꿈): 묶음에서 가장 최근 개정된 판으로, 글자 "개정 시행령 원문 ↗"처럼(개정 정보가 없으면 "법률 원문"). 펼친 줄은 "법률 원문", "시행령 원문", "시행규칙 원문". 원문 칸 120px.
  - 줄을 누르면(키보드는 이름 단추) 아래로 펼친다: 왼쪽 "법률 · 시행령 · 시행규칙"(각각 공포일·번호, 시행일, 상태 배지, 원문 ↗),
    오른쪽 "2026년 개정 이력"(묶음 전체 개정 이력을 최신 순으로 합쳐 앞에 법률/시행령/시행규칙. 없으면 "불러온 개정 없음"),
    아래 넓게 "관련 품목 N"(그 법령에 걸린 품목 전부, 잘리지 않게 "번호. 이름" + 아래 이유 작게. 이름을 누르면 현재 적용 규제 탭 `?tab=items&item=번호`.
    모든 품목 법령은 "모든 품목"과 이유, 없으면 "관련 품목 없음").
  - 홀수 줄 옅은 줄무늬, 펼친 줄은 옅은 하늘색 바탕. 휴대폰 폭에서는 칸이 세로로 쌓이고(칸 이름이 앞에 작게) 머리줄은 숨긴다.
- `?tab=overseas` 해외 규제(관련 법령 탭 다음). 아래 "해외 규제" 절 참고.
- `?tab=recipients` 알림 받는 사람: 맨 위 "메일 보내기는 준비 중입니다. 변경 내역은 화면에서 볼 수 있습니다.", 추가(형식·중복 검사, 소문자로 저장), 받기 켜기/끄기, 삭제
- 맨 아래(모든 탭 같은 것, 2026-12-03 국내·해외 출처를 하나로 합침, `_components/site-sources.tsx` + `source-toggle.tsx`):
  - 2026-12-05 사용자 요청 반영: 기관별 원자료 링크·열린국회정보 인용문·AI 번역과 가공 안내·상세 라이선스를 모두 [출처·라이선스 보기] 안에 둔다. 조사 근거와 미확인 항목은 `source-terms-audit.md`에 기록한다.
  - 공통 참고용 안내 문구는 삭제했다. 자료별 필수 안내는 펼친 내용에 유지한다.
  - [출처·라이선스 보기](button, aria-expanded, 키보드로도 열림)를 누르면 두 묶음을 펼치고 다시 누르면 접는다. 문구는 바꾸지 않고 위치만 옮겼다.
    1) 국내: "출처: 관세청(세관장확인대상물품, HS부호), 한국환경공단, 한국산업안전보건공단, 소방청, 법제처 국가법령정보센터"(전에 page.tsx 맨 아래 줄)
    2) 해외: 나라별 출처·라이선스 문구(전에 해외 규제 탭 맨 아래, 아래 "해외 규제" 화면 설명). 호주 받은 날짜는 모든 탭에서 `loadOverseasSummary`의 auAccessedOn.
  - 해외 묶음 첫 줄은 "시행일은 그 나라 사이트나 문서 본문에 적힌 날짜이고, 찾지 못하면 -로 표시합니다."(2026-12-03 해외 탭 위쪽 설명에서 옮김).
    둘째 줄 "중국은 문서 본문에서 품목 이름과 화학물질 규제 단어를 찾습니다. 첨부 파일 안은 보지 않습니다."(2026-12-03, 20-2단계).
  - 해외 규제 탭 안에는 출처 줄도 위쪽 설명 글도 없다(번역 안내는 제목 옆 "AI 번역" 표시에).

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 이 분야만 쓰는 화면 조각 |
| `_lib/` | 로직 |
| `_adapters/<서비스>/` | 외부 서비스 연결(인터페이스, 샘플 구현, 실제 구현) |

필요한 폴더는 처음 파일을 만들 때 함께 만든다.

### 지금 있는 것

`_adapters/` (공공데이터포털 키 `REGULATION_DATA_GO_KR_KEY`가 없으면 샘플 구현으로 돈다)

| 서비스 | 내용 |
| --- | --- |
| `customs-requirements/` | 관세청 세관장확인대상 물품 (HSK 10자리 → 수입요건) |
| `keco-chemicals/` | A. 한국환경공단 화학물질 정보 (CAS → 물질 분류·함량·고시, 품목 추가 찾기용 영문명 → CAS) |
| `kosha-msds/` | B. 안전보건공단 MSDS (CAS → 법적 규제현황, 유해성 분류, 품목 추가 찾기용 국문명 → CAS) |
| `nfa-hazmat/` | C. 소방청 국가 위험물 정보 (CAS → 위험물 품명, UN 번호) |
| `keco-ghs/` | D. 한국환경공단 유독물 GHS (공공데이터포털 15149423, CAS → 신호어·그림문자·M계수·GHS 분류). 42단계 |
| `mof-imdg/` | E. 해양수산부 위험물정보 (공공데이터포털 15029605, UN 번호 → 해상 운송 IMDG 등급·포장등급·비상조치·적재방법). 42단계 |
| `data-go-kr/` | 위 API들이 같이 쓰는 도구 (키 가리기, 일시 오류 다시 시도) |
| `email/` | 메일 보내기: 팀에서 방식을 통일한 뒤 붙임. 지금은 모의 발송. 이전 Gmail 작업 보관본: 저장소 밖 `regulation-output/saved-mail-gmail/` |
| `data-go-kr-catalog/` | 공공데이터포털 데이터셋 수정일 (키 없음). 관세청_HS부호(15049722)에 새 파일이 올라왔는지 본다 |
| `wikidata/` | Wikidata (키 없음). 추가 품목의 해외 검색 이름(외국어 이름)을 CAS 로 찾는다(2026-12-04). `REGULATION_WIKIDATA_OFF=true` 거나 `--sample` 이면 요청하지 않는 샘플(모두 "못 찾음") |
| `gazette/` | 행정안전부 전자관보 "관보 목록 정보"(공공데이터포털 15109157, 키 `REGULATION_DATA_GO_KR_KEY`, 없으면 샘플). 발행일 범위·제목 검색, 1000건씩(37단계). 아래 "전자관보 공고" |
| `law-go-kr/` | 법제처 국가법령정보 OPEN API (키 `REGULATION_LAW_OC`, 없으면 샘플). 시행예정+현행 법령·행정규칙 목록, 지난 판(연혁) |
| `lawmaking/` | 법제처 국민참여입법센터 정보공개 API (키 `REGULATION_LAWMAKING_OC`, 없으면 샘플, 신청한 IP 에서만). 입법예고·행정예고 목록·상세(2026-12-04) |
| `agency-notices/` | 식약처·농진청·관세청 누리집 행정예고 게시판 (키 없음, 2026-12-04 31단계). 목록 한 쪽 + 식약처 상세(게시일·의견 마감). 403·429·503·사람 확인 화면이면 그 기관만 멈춤(`AgencyStopError`). 작성자(사람 이름)는 읽지 않음 |
| `impfood/` | 식약처 수입식품정보마루 통관단계 검사지시·수입금지제품·수입식품 부적합 목록·상세 화면(키·공식 API 없음, 2026-12-09 78단계). 요청 사이 2.2초, 403·412·429·503·사람 확인 화면이면 멈춤(`ImpfoodStopError`) |
| `mfds-board/` | 식약처 누리집 공지·공고·국외법령 RSS + 게시판 목록 화면(키 없음, 2026-12-09 77단계). 403·412·429·503·사람 확인 화면이면 멈춤(`MfdsStopError`) |
| `unipass-hs/` | 관세청 UNI-PASS HS부호 조회 API018 (키 `REGULATION_UNIPASS_HS_KEY`, 없으면 샘플). 시험 중이라 `try-unipass-hs.mjs`만 쓴다 |
| `overseas/` | 해외 9곳(키 없음). `common.ts`(사이트 목록·간격·요청 상한·다시 시도, 문서 모양), 사이트마다 `<사이트>/`(types·sample·real·index), `index.ts`(고르기). 아래 "해외 규제" |
| `overseas/tw-moj/` | 대만 法務部 全國法規資料庫 법령 화면(`LawAll.aspx`, 키 없음, 36단계). 법령 10개의 修正日期만 비교(법령 묶음 감시, 캐나다와 같음). 아래 "대만 법령 묶음 감시" |
| `overseas/kotra/` | KOTRA 글로벌 이슈 모니터링 — 중국(15146888, source `kr-kotra-cn`, 32단계)·일본(15178608, `kr-kotra-jp`, 33단계). 한 어댑터를 나라 값으로 나눠 쓴다(`types.ts KOTRA_SITES`). 키 `REGULATION_DATA_GO_KR_KEY`, 없으면 샘플. 해외 규제 탭의 참고 동향. 아래 "KOTRA 중국 동향(참고)"·"KOTRA 일본 동향(참고)" |
| `translator/` | 해외 문서 제목 한국어 번역(Claude API, 키 `ANTHROPIC_API_KEY` — 입찰·뉴스와 같은 팀 키, 없으면 번역하지 않음). types·real·sample(키 없음 = 번역 안 함)·index. 아래 "제목 번역" |

`_components/` (화면 조각)

| 파일 | 내용 |
| --- | --- |
| `summary-cards.tsx`, `tabs.tsx` | 요약 카드 3개(규제 변경·법령 변경·새 해외 문서, 해당 품목·나라 태그), 탭 |
| `more-toggle.tsx` | 요약 카드 해당 품목 "+N" 펼치기·접기 단추 (클라이언트) |
| `failure-popup.tsx` | 3일 연속 조회 실패 팝업(오른쪽 아래, [자세히] [닫기], 클라이언트) |
| `changes-tab.tsx`, `items-tab.tsx`, `recipients-tab.tsx` | 탭 내용 (변경 내역: 기간 버튼, 조건 칩, 목록, 페이지 나누기 / 품목: 목록+상세) |
| `pager.tsx` | 쪽 넘김(변경 내역·해외 규제·관련 법령 공통, "전체 N건" + ‹ 쪽 번호 ›, 한 쪽 10줄) |
| `site-sources.tsx`, `source-toggle.tsx` | 화면 맨 아래 출처(모든 탭 공통): 한 줄 + 참고용 안내 + [출처·라이선스 보기]로 국내·해외 문구 펼치기 |
| `effective-multi-info.tsx` | 해외 규제 시행일이 여러 개일 때 "외" + (i) 설명 상자 |
| `body-match-info.tsx` | 해외 규제(중국) 관련 품목 "확인 필요"·"본문에서 찾음" (i) 설명 상자 |
| `info-tip.tsx` | 이름 옆 (i) 설명 상자(품목 상세 요약 카드 "수입 시 필수 요건"·"용도별 요건") |
| `check-line.tsx` | 요약 카드 위 한 줄 "최근 7일 기준 · 국내 … 확인 · 해외 … 확인"(오늘이 아니면 "(N일 전)") |
| `use-question.tsx` | "용도에 따라" 줄의 법령별 질문·등록된 용도·품목 수입요건 보기 |
| `items-grid.tsx`, `grid-row.tsx` | 품목 탭 한눈에 보기(품목 × 법령 표), 표 한 줄 누르기 (클라이언트) |
| `condition-chips.tsx`, `period-range.tsx` | 머리줄 조건 칩 줄(✕로 하나씩 풀기), [기간 설정] 버튼·상자·✕ (클라이언트) |
| `change-item.tsx` | 변경 내역 한 줄(관련 품목 태그 포함)과 자세히 보기 (클라이언트, 펼칠 때 `loadChangeDetail`) |
| `applies-info.tsx` | "적용 여부" 칸 이름 옆 (i) 설명 상자 (클라이언트) |
| `header-menu.tsx`, `item-select.tsx`, `item-multi-select.tsx` | 변경 내역·해외 규제 목록 위 메뉴 줄(전에는 머리줄) 거르기·정렬 선택 상자(해외 나라·품목은 여러 개 고르기 `multi`), 품목 탭 휴대폰 폭 품목 선택 상자, 변경 내역 품목 체크 목록 (클라이언트) |
| `add-item-form.tsx`, `remove-item-button.tsx` | 품목 추가 칸(입력 → [확인] 미리보기 → [저장]), 추가 품목 [빼기](한 번 더 묻기) (클라이언트) |
| `add-recipient-form.tsx` | 받는 사람 추가 칸 (클라이언트, `useActionState`) |
| `applies-badge.tsx`, `view.ts` | 해당 여부 표시(색+모양), 주소(`?tab=`, `?item=`, `?view=`, `?soon=`, `?period=`, `?from=`, `?to=`, `?page=`)·날짜 도구(`shortDateTime` 등), 목록 칸 정의 |
| `item-settings-panel.tsx` | 품목 상세의 알림 받기 스위치(`AlertSwitch`)와 접힌 "조회 설정·기록" 상자 (클라이언트) |
| `notice-banners.tsx`, `banner-rules.ts` | 맨 위 안내 띠와 띄우는 규칙 |
| `laws-tab.tsx`, `law-group-row.tsx` | 관련 법령 탭, 법령 묶음 한 줄과 펼침 (클라이언트) |
| `notice-parts.tsx` | 입법예고·행정예고 조각: 상태 배지, 접힌 줄 "예고 중 · 의견 마감 D-N", 펼친 곳 예고 칸, 변경 내역 "예고" 줄, [자세히 보기] (클라이언트) |
| `antidumping-row.tsx` | 관련 법령 탭 "덤핑방지관세 부과 규칙" 묶음 한 줄과 펼침, 부과 기간 배지 (클라이언트) |
| `overseas-tab.tsx` | 해외 규제 탭(나라 버튼, 품목 체크 목록, 기간, 표, 페이지, 출처·라이선스 문구) |
| `search-box.tsx`, `search-row.tsx`, `search-text.ts`, `marked.tsx` | 검색창(61단계): 칸(클라이언트, 엔터·0.3초·한글 조합 중 안 함), 탭 위 자리·결과 줄·0건 글, 목록마다 찾는 글자 모으기, 걸린 글자 굵게 |

색은 `globals.css`의 색 이름만 쓴다(조건 칩의 옅은 남색은 `brand-navy`에 투명도를 준 것). 빨간색이 없어서 '확인 필요'와 조회 실패 팝업은 가장 진한 `brand-navy`를 쓴다.
코드 미리 보기의 "요건 없음" 노란 경고만 공용 `layout.tsx`의 "로그인 생략 중" 표시와 같은 노란색(`#e0a100`, `#fff7e0`, `#7a5200`)을 쓴다.

`_lib/`

| 파일 | 내용 |
| --- | --- |
| `items.ts` | 기본 관리 품목 28종 설정(고치지 않는다). 실행 코드는 이 파일을 직접 읽지 않고 `item-list.ts`를 쓴다(28종 자체 검사 `check-items.mjs`만 직접 읽음) |
| `item-list.ts` | **지금 품목 목록** `loadItemList(db)` = 기본 28종 + 추가 품목(`regulation_custom_items`, 켜진 것). 표가 없으면 28종 |
| `custom-items.ts` | 품목 추가 미리보기·저장, 빼기 (아래 "관리 품목 추가·빼기") |
| `hs-check.ts` | 매일 HS 점검(UNI-PASS): 켜진 HS 10자리를 관세청 HS부호 조회로 확인 |
| `applicability.ts` | 우리 물질 해당 여부 표 |
| `customs-baseline.ts`, `chem-baseline.ts` | 세관장확인 / A·B·C 조회해 기준표 만들기 |
| `regulation-check.ts` | DB 현재 상태와 비교, 변경 내역 만들기·저장 |
| `alert.ts` | 알림 메일 내용 만들기 (조회 실패는 3일 이상 연속인 것만) |
| `failure-streak.ts` | 조회 실패 연속 횟수 세기(실행 기록만 읽음, `FAILURE_STREAK_ALERT = 3`). 화면 팝업·메일이 같이 씀. 해외 9곳은 사이트 하나가 출처("해외 규제 · <사이트>") |
| `overseas-names.ts` | 해외 검색용 품목 외국어 이름(en·zh·ja·vi·de·sv, 근거 Q번호, 영어 보조 이름 enAlt). 기본 28종만. `itemOverseasTerms`는 추가 품목이면 DB 이름을 쓴다 |
| `overseas-name-lookup.ts` | 추가 품목 외국어 이름 자동 찾기 규칙(Wikidata 이름표, 한 글자 중국어·일본어 빼기, 영어 다른 이름, 베트남어 다른 표기) |
| `custom-item-names.ts` | 추가 품목 외국어 이름 저장·하루 5품목 다시 찾기·첫 검색 표시 |
| `try-overseas-names.mjs` | 시험(DB 쓰기 없음): CAS 몇 개·기본 28종을 자동 찾기로 돌려 `overseas-names.ts`와 비교 |
| `overseas-check.ts` | 해외 9곳 찾기 → `regulation_overseas_docs`와 비교·저장 → 사이트마다 `collection_runs` 기록 |
| `overseas-screen.ts` | 해외 규제 탭 자료 읽기(나라·품목·기간 거르기, 나라별 건수, 새 문서 판단), 요약 카드 "새 해외 문서"(`loadOverseasSummary`) |
| `overseas-translate.ts` | 해외 문서 제목 번역: 번역이 빈 줄만, 하루 상한, 20건씩, 저장·실행 기록(`regulation-translate-overseas`) |
| `overseas-doc-kinds.ts` | 해외 문서 종류 화면 이름 "한국어 이름 (원문)"(사이트 + 원문으로 정함, 표에 없으면 원문만), 이름 없는 종류 목록 |
| `recipients.ts` | 알림 받는 사람 읽기·추가·삭제, 보낼 주소 합치기(표 + `REGULATION_ALERT_TO`) |
| `run-check.ts` | 조회 → 비교·저장 → 알림 → `collection_runs` 기록 (실행 파일과 예약 경로가 같이 쓴다) |
| `screen-data.ts` | 화면 자료 읽기 (서버에서만): 요약 숫자, 변경 내역 한 페이지, 공통 적용 품목 목록 |
| `list-search.ts` | 검색창 규칙(61단계): 단어 나누기·비교용 글자(공백·점·하이픈 등 무시)·AND 맞춤·굵게 표시 조각, 품목 검색 글자(이름·다른 이름·CAS·HS) |
| `actions.ts` | 화면의 서버 동작 (받는 사람 추가·켜기/끄기·삭제, 확인했음은 화면에서 안 씀). 모두 `requireAllowedUser()` 먼저 |
| `detail-actions.ts` | 변경 내역 자세히 보기의 서버 동작(읽기만): 제개정 이유 원문 앞부분, 공개 링크. `requireAllowedUser()` 먼저 |
| `law-groups.ts` | 관련 법령 탭 묶음(법률+시행령+시행규칙)과 시행 상태 규칙(화면용 모양 바꾸기) |
| `change-words.ts` | 바뀐 종류 말(신설/삭제/변경, 법령 "개정"), 관련 품목 표시 글자, 출처 이름(화면·메일 이름 한 곳)·공개 주소, 법령 판 글자 읽기. 화면·메일이 같이 씀 |
| `law-items.ts` | 법령 → 관련 품목(번호, 이름, 이유). 아래 "관련 품목" 참고 |
| `item-settings.ts` | 품목 설정: 지금 조회할 코드, 알림 꺼진 품목, HS 코드 점검, 코드 바꿀 때 "기준 다시 저장" |
| `item-actions.ts` | 품목 탭의 서버 동작 (알림 받기, 품목 추가: 이름으로 찾기·HS 6자리로 찾기·미리보기·저장, 빼기). 모두 `requireAllowedUser()` 먼저 |
| `hs-codes.json`, `hs-codes.ts` | HS 10자리 목록(관세청_HS부호 공개 자료에서 우리 6자리 아래만)과 읽는 도구 |
| `hs-codes-all.json` | HS 10자리 전체 목록 `[번호, 한글품목명, 8자리 상위 이름]`(같은 공개 자료, 적용 끝난 번호 뺌). 품목 추가의 "HS 6자리로 찾기"가 쓴다 |
| `law-watch.ts` | 감시 법령 목록(설정): 법률 11 + 시행령 11 + 시행규칙 10 + 고시 4(세관장확인물품·전략물자수출입·비료 공정규격·식품첨가물 기준 규격, 2026-12-04) = 36건, 해당 여부와 설명(appliesNote) |
| `law-check.ts` | 법령 개정 확인: 지금 판(가장 최근 공포, 시행 예정 포함) 조회 → `regulation_law_versions`와 비교 → 바뀌면 `regulation_changes`(source = 'law') |
| `law-history.ts` | 감시 법령의 실제 개정 이력 만들기(`load-history.mjs --add-law`가 씀) |
| `law-notices.ts`, `notice-screen.ts`, `notice-view.ts`, `notice-actions.ts` | 입법예고·행정예고: 받기·법령 맞추기·저장(매일 확인, `load-history.mjs --add-notices`), 화면 읽기, 상태 계산, [자세히 보기] 서버 동작 |
| `antidumping.ts`, `antidumping-screen.ts`, `antidumping-view.ts` | 덤핑방지관세: 목록·본문 읽기·우리 품목 맞추기·저장(매일 확인, `load-history.mjs --add-antidumping`), 화면 읽기, 기간·관세율 글자 |
| `agency-notices.ts` | 기관 누리집 행정예고: 감시 고시에 맞추기·저장(`regulation_law_notices` kind '기관', 매일 확인, `load-history.mjs --add-agency-notices`) |
| `impfood.ts` · `run-impfood-check.mjs` | 수입식품정보마루(78단계): 새 글 판정·상세 대상 줄·품목 맞추기·저장 / 따로 돌리기(dry-run·검증용 과거 시험·올해 이력) |
| `mfds-posts.ts` · `mfds-view.ts` · `run-mfds-check.mjs` | 식약처 공지·공고(77단계): 품목 맞추기·겹침·변경 내역 저장 / 화면·메일 이름 / 따로 돌리기(dry-run·시험 이름·올해 이력) |
| `gazette.ts`, `gazette-view.ts` | 전자관보 공고 고르기·저장(매일 확인, `load-history.mjs --add-gazette`), 화면·메일 이름과 글자(37단계) |
| `public.ts` | 홈 화면에 내보내는 값(`getRegulationSummary`, `getRegulationDeadlines`, 38단계). 아래 "홈 화면에 내보내는 값(public.ts)" |
| `kotra-match.ts` | KOTRA 동향(중국·일본) 고르기 규칙(규제 단어 + 나라별 단어·미국 관세 빼기·품목 한글 이름, 32·33단계) |
| `hwpx-lite.ts` | 한글 HWPX 첨부의 표 읽기(새 패키지 없이 `xlsx-lite.ts` `unzip`). 잠정 덤핑방지관세 고시의 공급국·공급자·관세율 |
| `customs-history.ts`, `xlsx-lite.ts` | 세관장확인 고시 별표 지난 판 비교(`load-history.mjs --add-customs`가 씀), 패키지 없는 xlsx 읽기 |
| `line-diff.ts` | 긴 값 보여주기: 줄 단위 비교(빠짐/추가 줄), 120자 자르기. 화면과 알림 메일이 같이 쓴다 |
| `*.mjs` | 터미널 실행 파일. `ts-hooks.mjs`는 실행 파일이 TS 파일을 읽게 하는 설정 |

실행 명령어 (저장소 폴더에서, 결과 파일은 저장소 밖 `../regulation-output/`에 저장)

```
node "app/(app)/regulation/_lib/check-items.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-customs-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-chem-baseline.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" --dry-run --simulate --notify
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/hs_2026.csv"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run
```

- `check-items.mjs`: 품목 설정 검사
- `run-customs-baseline.mjs`, `run-chem-baseline.mjs`: 기준표 파일 저장
- `run-regulation-check.mjs`: DB와 비교. `--dry-run`은 DB에 쓰지 않음, `--simulate`는 바뀐 척 시험, `--notify`는 알림 메일(모의 발송). 옵션 없이 실행하면 DB에 저장한다.
- `load-history.mjs`: 실제 개정 이력(법령·세관장확인 고시)을 공식 API에서 불러와 변경 내역에 넣기. 아래 "개정 이력 불러오기" 참고
- `demo-changes.mjs`: 화면 시험용 가상 변경 내역(`field = '시험용'`)만. `--add`는 3줄 넣기, `--add-law-history`는 실제 개정(바로 전 판 → 지금 판) 3건을
  시험용 줄로 넣기, `--remove`는 `field = '시험용'`인 줄만 지우기. 옛 이름(`--add-law-past` 등)으로 부르면 "load-history.mjs 를 쓰세요" 한 줄 안내
- `run-regulation-check.mjs`는 법령 개정 확인도 함께 한다(collection_runs `regulation-law`). 법령 조회가 실패해도 세관장확인·A·B·C 비교는 계속한다.
  `--simulate`는 메모리 안에서 화학물질관리법의 지난번 판을 바꿔 "■ 법령 변경"이 잡히는지도 본다.
- `run-regulation-check.mjs`의 시험 옵션(`--dry-run`과 같이만): `--test-hs-missing=<10자리>`는 HS 목록에서 그 코드를 메모리 안에서만 뺀 것처럼,
  `--test-source-modified=YYYY-MM-DD`는 목록을 만든 파일의 수정일을 메모리 안에서만 바꿔 점검한다. 파일은 바꾸지 않는다.
  `--test-today=YYYY-MM-DD`는 법령 비교의 오늘을 메모리 안에서만 바꾼다.
- `run-overseas-check.mjs`: 해외 규제 확인(아래 "해외 규제"). `run-regulation-check.mjs`와 따로 돈다.
- `update-hs-list.mjs`: HS 10자리 목록(`_lib/hs-codes.json`)과 전체 목록(`_lib/hs-codes-all.json`) 갱신. `--all-only`면 전체 목록만. 아래 "HS부호 목록 갱신 방법" 참고

## 홈 화면에 내보내는 값(public.ts) (2026-12-05, 38단계)

AGENTS.md "분야 사이 연결": 홈은 `_lib/public.ts` 함수만 불러 쓴다. 값만 돌려주고 화면 조각은 없다. 로그인·허용 목록 확인은 부르는 화면(홈)이 한다.
**함수 이름이나 돌려주는 칸을 바꾸면 홈 담당(minji)에게 먼저 알린다.** 숫자·D-N 은 규제 화면과 같은 함수를 불러 쓴다(계산을 복사하지 않음).

- **`getRegulationSummary(): Promise<RegulationSummary>`** — 규제 화면 맨 위 요약 카드 3개와 같은 값.
  - `cards[]`: `key`("regulation"·"law"·"overseas") · `title`("규제 변경"·"법령 변경"·"새 해외 문서") · `count` · `basis`("최근 7일") · `href`(카드를 눌렀을 때와 같은 주소).
    숫자 = `screen-data.ts loadSummary`(알림 꺼진 품목은 규제 변경에서 뺌) · `overseas-screen.ts loadOverseasSummary`(KOTRA 참고 동향 뺌). 카드 이름·주소는 `view.ts SUMMARY_CARD_LINKS`(규제 화면 카드와 같이 씀).
  - `checkFailing`: 자동 확인이 3일 이상 이어서 실패한 출처가 있는지(규제 화면 오른쪽 아래 알림과 같은 기준, `failure-streak.ts alertingStreaks`). `failingSources[]`: 그 출처 이름.
- **`getRegulationDeadlines(days = 30): Promise<RegulationDeadline[]>`** — 오늘(서울)부터 `days`일 안에 오는 기한, 가까운 날짜 순. 없으면 빈 목록.
  - 줄: `kind`("의견 마감"·"시행 예정"·"일부 조항 시행"·"반덤핑 부과 종료") · `name`(예고 제목·법령 이름·규칙 이름 원문) · `items`("가성소다"·"가성소다 외 2"·"모든 품목") · `date`(YYYY-MM-DD) · `dDay` · `href`.
  - 시행 예정·일부 조항 시행 = 관련 법령 탭 묶음 상태(`law-groups.ts groupLaws`, "곧 시행 · D-N"과 같은 날·숫자, 묶음마다 가장 가까운 하나).
    의견 마감 = 묶음에 걸린 예고 중 "예고 중 · D-N"(`notice-view.ts noticeState`). 반덤핑 부과 종료 = 걸린 규칙의 부과 끝 날("부과 중 · D-N", `antidumping-view.ts adPeriod·adDaysLeft`).
  - **넣는 기준(우리 품목에 걸린 것만)**: 법령 묶음은 관련 품목이 있고(모든 품목 포함) 해당 여부가 "항상"·"공통 적용"·"용도에 따라"인 것. "확인 필요"·"해당 없음"인 묶음은 뺀다(2026-12-05: 전략물자수출입고시 하나, 30일 안 기한 없음).
    덤핑방지관세는 묶음 표시와 상관없이 품목 연결이 "걸림"인 규칙만("확인 필요"만인 규칙은 뺌), 그 묶음 예고도 걸린 품목으로.
  - `href`: 관련 법령 탭을 그 품목으로 거른 주소(`?tab=laws&item=…`, 모든 품목이면 품목 거르기 없음). 시행 예정은 "곧 시행·시행 예정" 거르기(`soon=1`)도. 묶음 하나로 바로 가는 주소는 없다.
  - 넣지 않은 D-N: 해외 규제 탭 문서의 "곧 시행·시행 예정 · D-N"(해외 시행일), 묶음 안 두 번째 이후 시행일.
- **2026-12-05 개발 DB 결과**: 카드 0 · 3 · 2(규제 화면과 같음), 실패 없음. 30일 안 기한 5줄(의견 마감 4: 관세법 시행규칙 12-21 D-16, 산업안전보건법 시행규칙·시행령 12-22 D-17, 약사법 시행령 12-22 D-17 / 시행 예정 1: 화장품법 12-31 D-26).
  30일 밖 가장 가까운 3개: 수입식품안전관리 특별법 시행규칙 의견 마감 2027-01-06 D-32, 고체 수산화나트륨 반덤핑 부과 종료 2027-03-05 D-90, 수입식품안전관리 특별법 시행 2027-03-16 D-101.

## 품목 설정 (HS 10자리, 알림 받기)

기본 28종(번호, 품명, CAS, HS 6자리, 기본 후보 10자리)은 `_lib/items.ts`, 화면에서 더한 품목은 `regulation_custom_items`에 있고 `_lib/item-list.ts`가 합친다.
화면에서는 HS 10자리를 바꾸지 않는다(2026-12-01 팀 결정). 번호가 없어지면 추가 품목은 빼고 새 번호로 다시 추가하고, 기본 28종은 관리자가 `items.ts`를 고친다.

| 표 | 뜻 |
| --- | --- |
| `regulation_item_settings` | 품목마다 한 줄. `alerts_enabled`(알림 받기), `code_slots`(items.ts 후보마다 `{default 원래 코드, code 지금 코드, enabled 켜짐}`), `updated_at`, `updated_by`. 줄이 없거나 `code_slots`가 null이면 items.ts 기본값이다. 기본값으로 돌아가면 줄을 지운다 |
| `regulation_item_setting_log` | 바꾼 기록: 언제, 누가, 품목, `코드 변경`·`코드 켜기`·`코드 끄기`·`알림 끄기`·`알림 켜기`·`원래대로`·`품목 추가`·`품목 빼기`, 전 → 후 |
| `regulation_custom_items` | 추가 품목: `item_no`(29부터), `name_ko`, `cas`(unique), `hs6`, `hsk10`(items.ts의 HskCandidate 모양 jsonb), `use`, `note`, `is_active`(빼기 = false), `created_at`, `created_by`, `updated_at` |

- **지금 조회할 코드** = 설정(`code_slots`)의 켜진 코드, 없으면 품목의 후보 전부. 표와 읽는 코드는 그대로라 예전 설정이 있어도 지금처럼 동작한다(지금 바뀐 설정은 0개).
- (없앤 기능) 코드를 바꾸면 새 코드를 바로 조회해 기준을 다시 저장했다("기준 다시 저장"). 같은 upsert 규칙은 품목 추가 저장이 쓴다.
- **알림 꺼진 품목**: 매일 조회·비교·`regulation_changes` 기록은 그대로 하고, 알림 메일과 위쪽 카드 숫자에서만 뺀다. 변경 내역 목록에는 "알림 꺼짐"으로 보인다.
- **매일 점검**: 지금 조회할 코드가 `hs-codes.json`에 없으면(파일에 그 앞 6자리가 하나도 없으면 — 파일을 만든 뒤 더한 품목 — 파일로는 판단하지 않고 아래 UNI-PASS 점검에 맡긴다) "HS 코드 확인 필요: 품목 번호·코드"를 collection_runs note와 알림 메일 맨 아래에 적는다(알림 꺼진 품목 포함). 공공데이터포털 메타데이터(`https://www.data.go.kr/catalog/15049722/fileData.json`, 키 없음)의 수정일이 목록을 만든 파일(`sourceModified`)보다 새로우면 "새 HS부호 파일이 올라왔어요"를 note·메일·화면 안내 띠에 적는다. 이 확인이 실패해도 비교는 계속하고 note에만 적는다.

- **매일 HS 점검(UNI-PASS, `_lib/hs-check.ts`)**: 매일 비교 실행 때 지금 품목 목록의 켜진 HS 10자리를 관세청 UNI-PASS HS부호 조회(API018, `koenTp=1`)로 확인한다.
  `tCnt` 0이면 "HS 코드 점검: 없는 번호 품목·코드"를 note·알림 메일 맨 아래·화면 안내 띠에 적는다(위 HS 코드 확인 필요와 같은 곳).
  안내 문구(`hs-check.ts` `hsGoneAdvice`): 추가 품목 "이 번호가 HS 목록에서 없어졌습니다. 관세사·회사 담당자와 새 번호를 확인한 뒤, 품목을 빼고 새 번호로 다시 추가하세요.",
  기본 28종 "이 번호가 HS 목록에서 없어졌습니다. 관리자에게 알려 주세요." (HS부호 파일 점검의 "HS 코드 확인 필요"도 같은 문구)
  조회 실패는 실행 기록 `regulation-hs`(collection_runs)에 실패로 남겨 3일 연속이면 팝업·메일에 "HS 점검(관세청 UNI-PASS)"로 보인다(failure-streak.ts). 호출 수·시간은 note에.
  `--dry-run`에서도 조회하지만 DB에는 쓰지 않는다. 키(`REGULATION_UNIPASS_HS_KEY`)가 없으면 하지 않고 HS부호 파일 점검만 한다. 키는 어디에도 남기지 않는다.
  2026-12-01: 35개 모두 있음, 호출 35번, 12.2초.

## 관리 품목 추가·빼기

화면 "현재 적용 규제" 탭 맨 위 [품목 추가]. 기본 28종(`items.ts`)은 그대로 두고 추가 품목만 `regulation_custom_items`에 저장한다.
품목이 필요한 실행 코드(매일 비교, 화면, 관련 품목, 품목 거르기, 알림, 품목 설정)는 모두 `item-list.ts` `loadItemList`를 쓴다.

0. **물질 이름으로 찾기**(입력 칸 맨 위, DB 쓰기 없음). 고르면 CAS·HS 칸에 채운다(고른 값도 [확인]에서 같은 검사).
   - CAS 후보: 이름에 **한글이 있으면** 안전보건공단 MSDS API 국문명 검색(`kosha-msds` `searchByKoreanName`, `getChemList001` `searchCnd=0`).
     공식 명세 "검색구분(국문명 : 0, CAS No :1, UN No : 2, KE No : 3, EN No : 4)", 2026-12-01 실제 응답 확인(황산 226건, 구연산 8건).
     이름이 들어간 것을 모두 주므로 앞 300건까지 받아 CAS로 겹친 것을 빼고, 이름(띄어쓰기 무시)이 정확히 같은 것 → 그 말로 시작하는 것 → 짧은 이름 순(최대 20개, "물질명 | CAS").
     MSDS 목록은 정식 이름만 있어 관용명은 안 나온다(예: "가성소다" 0건, "수산화나트륨"은 1건) → "찾은 것이 없습니다. 직접 입력하세요."
     **영문이면** 한국환경공단 화학물질 정보 API(`keco-chemicals` `searchByEnglishName`, 검색 구분 1 영문명·2 CAS·3 고유번호뿐이라 한글은 안 됨). 대소문자에 따라 결과가 달라("sulfuric acid" 39건, "Sulfuric acid" 96건)
     입력 그대로와 첫 글자 대문자로 두 번 찾아 합치고, 영문명이 같은 것을 앞에 둔다(최대 20개, "한글명 · 영문명 | CAS").
   - HS 후보: UNI-PASS HS부호 물품명 검색(`prnm`, `koenTp=1`)을 HS 10자리별로 묶어 "HS 10자리 | 한글품명"(최대 30개).
   - 찾는 번호가 없으면 **HS 6자리로 찾기**: UNI-PASS는 6자리로 찾지 못해서(`tCnt` 0) `hs-codes-all.json`에서 그 6자리 아래 번호를 꺼내 하나씩 UNI-PASS로 확인한다
     (최대 30개, 상위 이름 함께: 예 "2807001010 | 황산 › 반도체 제조용"). UNI-PASS를 쓸 수 없으면 "파일로 확인함".
   - 목록은 단추라 키보드로 고를 수 있다. 결과 0개면 "찾은 것이 없습니다. 직접 입력하세요."
1. 입력: 한글 품명, CAS 번호, HS 10자리(1개 이상, 앞 6자리가 같아야 함, 설명 선택), 용도(미확인·공업·식품·의약·사료), 메모.
2. [확인] = 미리보기(DB 쓰기 없음, `custom-items.ts` `previewNewItem`):
   - CAS 형식·체크숫자. 지금 품목 목록(기본 + 추가)에 같은 CAS가 있으면 그 품목 이름을 보여 주고 막는다. 뺀 추가 품목과 같으면 "되살림".
   - HS 10자리: UNI-PASS HS부호 조회(`koenTp=1`)로 있는 번호인지와 한글품명. 키가 없거나 조회 실패면 HS부호 파일로 확인("파일로 확인함").
     없는 번호이거나 확인하지 못하면 막는다. 같은 6자리 안 다른 10자리 후보(파일 기준, 8개까지).
   - 세관장확인: 세관장확인 API를 바로 조회해 법령·기관·서류·적용 여부(`applicability.ts` 규칙 그대로).
   - A·B·C: CAS로 지금 기준 만들기와 같은 방법(`chem-baseline.ts`)으로 조회한 요약.
   - 감시 목록에 없는 법령(아래).
3. [저장]: 같은 확인을 다시 하고, 조회가 하나라도 실패하면 아무것도 저장하지 않는다(일부만 넣으면 다음 매일 확인에서 빠진 줄이 "신설"로 잡힘).
   품목 저장(같은 CAS의 뺀 품목이면 번호 그대로 되살림) → 그 품목의 세관장확인(같은 줄 기준 upsert, 예전 "기준 다시 저장"과 같은 규칙)·A·B·C(매일 비교와 같은 줄 모양) 지금 기준을
   바로 넣는다(`regulation_changes`에는 넣지 않음) → 기록 "품목 추가". 화면에 넣은 요건 줄 수와 감시 목록에 없는 법령을 보여 준다.
4. [빼기](추가 품목만, 한 번 더 묻기): `is_active = false`, 그 품목의 지금 기준 줄도 `is_active = false`(다른 품목이 쓰는 HS 코드·CAS 줄은 그대로).
   변경 내역은 지우지 않는다. 기록 "품목 빼기". 뺀 품목은 목록·거르기·매일 비교에서 빠진다. 기본 28종에는 [빼기]가 없다(알림 끄기는 있음).

- 2026-12-01 시험: 29. 황산(CAS 7664-93-9, HS 2807001090·2807001010) 추가(세관장확인 2줄, A·B·C 26줄) → 빼기. 표에 `is_active = false` 줄로 남아 있어
  같은 CAS로 다시 추가하면 29번으로 되살아난다.
- **적용 여부**: 세관장확인 줄은 지금 규칙 그대로(항상·해당 없음 목록에 없으면 용도에 따라 또는 확인 필요), A·B·C는 항상.
- **관련 품목**(`law-items.ts`): 세관장확인 지금 기준 + 지금 품목 목록에서 읽으므로 추가 품목도 저장하면 바로 들어간다.
- **감시 목록에 없는 법령**: 세관장확인 지금 기준에 나오지만 법령 감시 목록(`law-watch.ts`)에 없는 법령을 품목 추가 미리보기·저장 결과와 화면 안내 띠에 보여 준다.
  자동으로 감시 목록에 넣지는 않는다. 감시 목록은 설정 파일이고 법령마다 정식 이름(국가법령정보와 정확히 같은 이름), 시행령·시행규칙이 있는지, 적용 여부 분류를
  사람이 확인해 적는 구조다. 세관장확인 API의 법령 이름이 정식 이름과 다를 수 있고, DB에서 읽게 하려면 감시 목록 표가 더 필요하다.
  안내가 뜨면 개발자가 `law-watch.ts`의 `LAWS`(또는 `ADMIN_RULES`)에 그 법령을 더하고 `--dry-run`으로 찾아지는지 확인한다(처음 보는 법령은 기준 저장만 한다).

### HS부호 목록 갱신 방법 (1년에 한 번, 1월)

1. 공공데이터포털에서 **관세청_HS부호**(https://www.data.go.kr/data/15049722/fileData.do) 파일을 받는다.
2. 엑셀에서 열어 **다른 이름으로 저장 → CSV UTF-8(쉼표로 분리)** 로 저장한다. 저장소 밖 `../regulation-output/hs/`에 둔다(예: `hs_2027.csv`).
   열 이름 `HS부호`, `한글품목명`, `적용시작일자`, `적용종료일자`를 찾아 쓴다.
3. 저장소 폴더에서 실행한다.
   ```
   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/hs_2027.csv"
   ```
   items.ts 후보 코드 자신의 앞 6자리 아래 10자리만 뽑아 `_lib/hs-codes.json`에 저장하고, 이전 목록과 비교해
   "없어진 코드, 새 코드, 지금 쓰는 코드 중 없어진 것"을 보여 준다. 원본 수정일은 포털 수정일로 적힌다(다르면 `--source-modified=YYYY-MM-DD`).
4. "지금 쓰는 코드 중 없어진 것"이 있으면: 추가 품목은 관세사·회사 담당자와 새 번호를 확인한 뒤 화면에서 그 품목을 [빼기] → 새 번호로 [품목 추가].
   기본 28종은 개발자가 `items.ts`의 후보 코드를 고치고 `check-items.mjs`로 검사한다.
5. **표준품명**(2026-12-05 40단계): 공공데이터포털에서 **관세청_표준품명**(https://www.data.go.kr/data/15049721/fileData.do) 파일을 받아
   같은 방법으로 **CSV UTF-8** 로 저장해 `../regulation-output/hs/`에 둔다(예: `std_names_2027.csv`, 차기 등록 예정 2027-01-31). 그다음 실행한다.
   ```
   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/std_names_2027.csv" --std-names --dry-run
   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/std_names_2027.csv" --std-names
   ```
   `--dry-run`은 열 이름·줄 수·만들 JSON 크기만 보여 준다(2MB 를 넘으면 쓰지 않음). 열 `HS부호`, `표준품명_한글`, `표준품명_영문`, `만료일자`를 쓰고,
   HS 는 숫자만 남겨 10자리가 되게 앞에 0을 채운다(포털 안내: CSV 변환 때 앞 0이 빠질 수 있음). 만료된 줄은 빼고 같은 HS·같은 이름은 한 줄. `_lib/hs-std-names.json`에 저장.
6. `hs-codes.json`·`hs-codes-all.json`·`hs-std-names.json`을 커밋해 PR로 올린다.

### HS 코드 확인 (2026-12-05 40단계)

- **왜 UNI-PASS 를 뺐나**: 통관포털 이용약관 제15조②③·제16조②가 사전 승낙 없는 영리 이용, 얻은 정보의 복사·제공, 상업적 이용을 금지한다. 회사 업무에 쓰면 걸린다.
  `REGULATION_UNIPASS_HS_KEY`·API018 을 어디서도 부르지 않는다(시험 호출도 하지 않음).
- **변경 감지**: 국가법령정보로 행정규칙 「관세ㆍ통계통합품목분류표」(가운데 점 U+318D, 검색어 "통합품목분류표") 개정을 감시한다(`law-watch.ts` ADMIN_RULES, 공통 적용 "모든 품목의 HS 번호·품명에 적용").
  별표가 HS 10자리 번호와 품명이다. 지금 판 재정경제부고시 제2026-42호(발령·시행 2026-01-02). 이용조건: law.go.kr "영리 목적의 이용을 포함하여 자유로운 활용"(참고자료라 법적 효력 없음).
  이 고시가 바뀌면 메일 "■ 확인할 것"과 변경 내역 [자세히 보기] "안내"에 "HS부호가 바뀌었을 수 있습니다. 공공데이터포털에 새 HS부호·표준품명 파일이 올라오면 목록을 갱신하세요."
- **번호 확인·이름 찾기**: 공공데이터포털 파일만(공공누리 제1유형, 영리 이용 가능, 출처 표시). `_lib/hs-files.ts`.
  - HS부호(15049722): `hs-codes.json`(우리 6자리 아래), `hs-codes-all.json`(지금 유효한 10자리 전부, 품목 추가 번호 확인·6자리 아래 펼치기)
  - 표준품명(15049721): `hs-std-names.json`(2026-12-05: 26,873줄 → 남긴 3,744줄, HS 1,133개, 약 225KB, 앞 0 채운 줄 0, 10자리 아닌 줄 0, 만료 6줄 뺌)
  - 품목 추가 "이름으로 찾기"의 HS 후보: 표준품명(한글·영문)과 HS부호 한글품목명(8자리 상위 이름 포함)에서. 이름이 같은 것 → 앞이 같은 것 → 들어 있는 것, 같은 HS 는 한 번, 최대 30. 표시 "파일로 확인함".
  - 품목 추가 미리보기 HS 10자리: `hs-codes-all.json`에 없으면 "없는 번호(관세청 HS부호 파일에 없음)".
- **매일 HS 점검**: 파일 점검만. `hs-codes.json`에 없는 6자리의 코드(나중에 더한 품목)는 `hs-codes-all.json`으로 본다(`item-settings.ts hsCodeIssues` allCodes).
  포털 새 파일 감시에 표준품명(15049721)도 더함: "새 표준품명 파일이 올라왔어요 (수정일 …). 목록을 갱신해 주세요."(메일 "■ 확인할 것", 화면 안내 띠).
  실행 기록 `regulation-hs`는 남기지 않고 3일 연속 실패 알림 목록에서도 뺐다(지난 실패 기록으로 알림이 남지 않게).
- **화면·메일에서 사라진 것**: 안내 띠 "HS 코드 점검: 없는 번호 …"(UNI-PASS 가 찾던 것), 품목 추가 "관세청 HS부호 조회" 표시와 "관세청 HS부호 조회 설정이 없어 찾지 않았습니다" 안내,
  실패 알림 "HS 점검(관세청 UNI-PASS)", 메일 "관세청 HS부호 조회에 없는 번호입니다" 안내.
- **이름 찾기 한계(2026-12-05 확인)**: 파일 이름은 공식 이름이라 관용명으로는 잘 안 찾아진다 — 가성소다·글리세린·구연산·개미산나트륨 0개, 요소 8·과망간산칼륨 1·포도당 4.
  공식 이름으로는 글리세롤 3·시트르산 3·포름산 4. "수산화나트륨"은 0개(파일에 6자리 위쪽 이름이 없음) → 그때는 HS 6자리(281511)로 찾는다.

### 6자리가 바뀐 경우 (예: 2028년 국제 HS 개정)

화면에서는 앞 6자리를 바꿀 수 없다.

1. (예전에 화면에서 바꾼 코드가 남아 있으면 그 품목의 설정 줄(`regulation_item_settings`)을 개발자가 지운 뒤 고친다. 2026-12-01 기준 바뀐 설정은 0개.)
2. `_lib/items.ts`의 그 품목 `hs6`와 `hsk10` 후보 코드를 직접 고친다.
3. `node "app/(app)/regulation/_lib/check-items.mjs"`로 검사한다.
4. 위 "HS부호 목록 갱신 방법" 3번을 다시 실행한다(새 6자리 아래 코드가 목록에 들어간다).

## 법령 개정 확인 (국가법령정보)

### 감시 고시 (2026-12-04, 26단계에서 3개 더함 → 고시 4개, 감시 목록 36건, 관련 법령 탭 15묶음)

| 고시 | 소관 | 기준 저장한 판(2026-12-04) | 해당 여부 | 관련 품목(근거 = 고시 별표 제목) |
|---|---|---|---|---|
| 관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시 | 관세청 | 제2026-46호, 발령·시행 2026-07-16 | 공통 적용 | 모든 품목 |
| 전략물자수출입고시 | 산업통상부 | 제2026-101호, 발령 2026-08-31, 시행 2026-09-01 | 확인 필요 | 18. 질산칼륨: 별표 '군용물자목록' "Potassium nitrate (CAS 7757-79-1)" |
| 비료 공정규격 설정 | 농촌진흥청 | 제2026-13호, 발령 2026-06-08, 시행 2026-07-07 | 용도에 따라 | 2. 요소: '비료의 구분 및 종류'(질소질 비료)·'보통비료의 공정규격설정' / 6. 염화암모늄·7. 황산암모늄(유안): '비료의 구분 및 종류' / 8. 소다회: '보통비료의 공정규격설정' / 20. 질산칼슘: '비료의 구분 및 종류'·'보통비료의 공정규격설정'("질산석회"). 인산은 확인 필요 |
| 식품첨가물의 기준 및 규격 | 식품의약품안전처 | 제2026-50호, 발령 2026-07-13, **시행 2028-01-01(시행 예정 판)** | 용도에 따라 | 확인 필요(본문이 첨부 파일뿐) |

- **고르는 방법**: 행정규칙 검색(`target=admrul`, 고시마다 1번) → 이름이 정확히 같은 줄 → 지금 판(시행 예정 포함). "전략물자수출입고시" 검색에는 관세청
  「전략물자 등 수출통관에 관한 고시」(수출 통관용, 넣지 않음)도 오지만 이름이 달라 고르지 않는다. 식품첨가물은 검색에 시행 예정 판(2028-01-01)만 와서 그 판이
  지금 판이다(관련 법령 탭 "시행 예정 · D-N", [곧 시행·시행 예정] 수에 들어감). 판(발령번호·발령일·시행일)이 바뀌면 "개정"으로 잡는다. 본문은 비교하지 않는다.
- **해당 여부**: 비료·식품첨가물 = 용도에 따라(`applicability.ts` `USE_DEPENDENT_RULES`, 세관장확인 줄 판단에는 쓰지 않음).
  질문 "이번에 수입하는 ○○을(를) 비료(원료 포함)로 쓰나요?" / "…식품·식품첨가물(또는 식품 포장재)로 쓰나요?"(`usageQuestion`).
  전략물자 = 확인 필요, (i) "수출입 통제 품목 목록입니다. 2026-11-26 확인 당시 우리 28종은 해당 없음, 질산칼륨만 조건(농도·용도)에 따라 해당될 수 있음."(`law-watch.ts` `NOTES`).
- **관련 품목**(`law-items.ts` `RULE_ITEMS`, 2026-12-04 담당자 결정 "확인한 표"): 고시 본문 조회(API)로 받은 조문·별표 글자에서 품목 한글 이름·CAS 를 찾고 문맥을 확인한 것만.
  - 전략물자: 별표 글자 8.2MB(별표 116개). "요소" 25곳은 모두 '구성 요소', "MAP"은 'MAPO'라 뺐다.
  - 비료: 비료 종류·공정규격으로 나온 품목만. 다른 비료의 "원료"로만 나온 염화칼슘·염화마그네슘(광물융합체 원료)·수산화나트륨(몰리브덴산나트륨 원료)은 붙이지 않았다.
    MAP(인산일암모늄·제일인산암모늄·인산암모늄)·DAP(인산이암모늄·제이인산암모늄)·MKP(인산이수소칼륨·제일인산칼륨·인산일칼륨)·질산칼륨(질산칼리·초석)과 네 품목 CAS 는 본문에 없었다
    ("칠레초석"은 질산나트륨). "인산" 45곳은 대부분 비료 성분 이름이라 품목인지 구별되지 않아 "확인 필요"(화면 관련 품목 아래 한 줄).
  - 식품첨가물: 본문 조회에 조문·별표 글자가 없고 개정 이유와 첨부 파일(hwpx·pdf)뿐이다. **2026-12-04 첨부 PDF(고시 전문, 제2026-50호, 17.8MB·2,594쪽)를 사람이 한 번 받아**
    품목 이름 옆에 영어 이름과 INS/CAS 번호가 함께 나온 사용기준·성분규격 표제만 관련 품목으로 넣었다(19종): 1 염화칼슘, 4 인산, 5 가성소다(수산화나트륨), 6 염화암모늄,
    7 황산암모늄, 8 소다회(탄산나트륨), 9 초산칼륨, 10 염화마그네슘, 11 중아황산소다(산성아황산나트륨), 13 STPP(트리폴리인산나트륨, 2028-01-01부터 시행되는 부분에 새로 올라감),
    14 글루콘산소다, 18 질산칼륨, 19 글리세린, 21 탄산수소나트륨, 23 MAP(제일인산암모늄), 24 DAP(제이인산암모늄), 25 MKP(제일인산칼륨), 26 CMC, 28 HPMC.
    시험법 시약으로만 나온 요소·염화나트륨·과망간산칼륨·질산칼슘·포도당과 나오지 않은 과탄산소다·과망간산소다·티오황산나트륨·개미산나트륨은 넣지 않았다.
    화면 안내 "고시 첨부 PDF 확인(2026-12-04, 제2026-50호). 고시가 개정되면 다시 확인합니다." hwpx 는 읽지 않았다.
    **매일 확인은 이 PDF 를 받지 않는다. 매일 확인이 이 고시의 "개정"을 잡으면(변경 내역 법령 줄·메일) 사람이 새 판의 첨부 PDF 로 `RULE_ITEMS`를 다시 확인한다.**
  - 고시가 개정되면 사람이 본문을 다시 확인해 `RULE_ITEMS`를 고친다(자동 찾기는 아래 "남은 일").
  - **올해 이력 불러옴(2026-12-04, 4줄, `--law` 옵션)**: `load-history.mjs --add-law --since=2026-01-01 --law=고시 3개`. 전략물자 1줄(제2025-37호 → 제2026-101호),
    비료 2줄(제2025-17호 → 제2026-11호, 제2026-11호 → 제2026-13호), 식품첨가물 1줄(제2025-76호 전부개정 → 제2026-50호, 시행 2028-01-01 시행 예정).
    다른 감시 법령 33건은 새로 넣을 줄 0(이미 있는 61줄). 넣은 줄의 날짜는 발령일 09:00(5~8월)이라 카드 "규제 변경 0 · 법령 변경 2"와 변경 내역 [최근 7일] 2건은 그대로.
    변경 내역 68 → 72줄. 같은 명령 `--list-law`를 다시 돌리면 넣을 줄 0.
  - 관련 법령 탭 접힌 줄 품목 칸: 관련 품목이 0개이고 확인 필요 안내(note)가 있으면 "-" 대신 "확인 필요"(보통 굵기, 옅은 글씨. 식품첨가물은 2026-12-04 품목을 넣어 "염화칼슘 외 18").
    펼친 곳에서는 "관련 품목 없음" 대신 안내 한 줄만. 품목이 채워지면 저절로 품목 이름으로 바뀐다(`law-group-row.tsx`).
- **요청**: 매일 국내 확인에서 검색 +3번(고시는 시행일 따로 묻기 없음). 법령 시행일 읽기로 늘어난 약 44번에 더해.
- **기준 저장**(2026-12-04): 고시 4개만 찾아 계획(`planLaws`) → 새 3줄만 넣음(`applyLawPlan`, 변경 내역 0, 국내 전체 확인은 돌리지 않음).
  법령 판 33 → 36줄, 변경 내역 68 → 68줄, 카드 "규제 변경 0 / 법령 변경 2" 그대로. 관련 법령 탭 15묶음(가나다순, 10줄씩 2쪽).

- 키: 환경 변수 `REGULATION_LAW_OC`(국가법령정보 OPEN API OC 값). 없으면 샘플로 돌고 법령 표에 쓰지 않는다. OC 값은 로그·오류·DB·화면에 나오지 않게 가린다.
- 요청(open.law.go.kr OPEN API 활용가이드): `https://www.law.go.kr/DRF/lawSearch.do`
  - 매일 비교: 법령은 현행법령(시행일) 목록 `target=eflaw&nw=2,3`(시행예정+현행, `sort=ddes`, 100줄 넘으면 다음 페이지 최대 5),
    행정규칙은 `target=admrul`(현행, 기본 nw=1) — `OC`, `type=JSON`, `query`, `display`(최대 100). 검색 12번(법률 검색어 11 + 고시 1, 2026-12-01 모두 1페이지)
  - `target=law`(현행법령 공포일 목록)는 쓰지 않는다: 현행 판만 와서 공포됐지만 아직 시행 전인 판이 빠진다(2026-12-01 확인:
    화장품법 시행령 제36901호(공포 2026-12-01, 시행 2026-12-31)가 `eflaw nw=2`에만 있음). 행정규칙은 시행예정 구분이 없고 시행 전인 판도 현행 목록에 온다(현행연혁구분은 "연혁")
  - 지난 판: 현행법령(시행일) 목록 `target=eflaw&nw=1,2,3`(연혁+시행예정+현행), 행정규칙 `nw=2`(연혁)
- 감시 목록: `_lib/law-watch.ts`. 해당 여부: 공통 적용 법령 → **공통 적용**, 그 밖에는 applicability.ts 기준(항상 목록 법령 → 항상, 용도에 따라 법령 → 용도에 따라, 나머지 → 확인 필요). 시행령·시행규칙은 상위 법률과 같다.
- **공통 적용**(세관장확인 결과에 안 나오는, 품목과 상관없이 수입·화학물질 전반에 적용되는 법)과 설명 한 줄(appliesNote):
  관세법·세관장확인 고시 "모든 수입에 적용", 위험물안전관리법 "위험물로 분류된 품목에 적용: <품목>", 산업안전보건법 "화학물질 취급 전반(MSDS 근거 법)에 적용",
  화평법 "등록 대상 화학물질에 적용: <품목>". <품목>은 화면을 그릴 때 `regulation_chem_facts`(is_active)에서 뽑는다(코드에 품목 이름 없음, `screen-data.ts` `loadCommonAppliesItems`):
  위험물 = source 'C', category '위험물안전관리법 품명', 값이 '제N류'로 시작 / 화평법 = source 'A', category '등록대상기존화학물질', 값이 '해당'으로 시작.
  세관장확인·A·B·C의 '확인 필요' 규칙(applicability.ts)은 그대로다. 이미 있는 줄의 applies는 바꾸지 않았다.
- 순서(화면 정렬·메일 묶음): 항상 → 확인 필요 → 공통 적용 → 용도에 따라 → 해당 없음 (`alert.ts` `APPLIES_ORDER`).
- 본문 조회(자세히 보기의 제개정 이유): 법령 `lawService.do?target=law&MST=<법령일련번호>&type=JSON`의 `제개정이유.제개정이유내용`(시행 예정 판도 열림),
  행정규칙 `lawService.do?target=admrul&ID=<일련번호>`의 같은 칸. `target=eflaw` 본문은 이 OC로 "공동활용 미신청" 안내가 와서 쓰지 않는다.
  판 일련번호는 `regulation_law_versions`(지금 판)에서, 없으면 그 공포일의 지난 판 목록에서 찾는다.
- 공개 주소(OC 없음, `_adapters/law-go-kr/index.ts` `lawVersionUrls`): 그 판 `https://www.law.go.kr/법령/<이름>/(<공포번호>,<YYYYMMDD>)`,
  신구법 비교 `…/법령/신구법비교/<이름>/(…)`, 행정규칙 `…/행정규칙/<이름>/(<발령번호>,<YYYYMMDD>)`. 번호가 틀려도 HTTP 200("한글주소" 안내)이라 API·DB가 준 번호만 쓴다.
- 표: `regulation_law_versions`(감시 법령의 지금 판, 같은 줄 기준 `kind + law_key`).
- **지금 판** = 가장 최근에 공포(발령)된 판(시행 예정 포함). 이름이 같은 줄을 일련번호로 한 판씩 묶고(시행일만 다른 여러 줄이면
  오늘까지 시행된 날 중 가장 늦은 날, 모두 앞으로면 가장 이른 날 — 개정 이력 불러오기와 같은 `law-history.ts` `uniqueVersions`),
  공포일·일련번호가 가장 늦은 판(`law-check.ts` `latestVersion`). 그래서 공포되는 날 바로 잡고, 시행일이 되어 현행이 되어도 같은 판이라 다시 알리지 않는다(시행일만 고침).
- 비교: 법령일련번호 또는 공포일자·공포번호가 바뀌면 `regulation_changes`에 source = 'law', 값 변경, item_no 없음, field '개정',
  before/after "공포 YYYY-MM-DD 제N호 (일부개정) / 시행 YYYY-MM-DD"(행정규칙은 "발령"), 시행일이 오늘보다 뒤면 "(시행 예정)",
  개정일·시행일(revised_on·effective_on) = 새 판의 공포일·시행일. 처음(표가 비어 있을 때)은 기준 저장만.
  조회 실패·못 찾은 법령은 판단하지 않는다. 감시 목록에서 빠진 법령은 `is_active = false`만.
- **기준 보정**: 새 판의 공포(발령)일이 그 법령을 처음 본 날(`first_seen_at`의 서울 날짜)보다 앞이면 감시 시작 전에 나온 판이다.
  변경 내역·알림 없이 표의 기준만 고치고, 실행 출력과 collection_runs note에 "기준 보정 N건"으로 적는다.
  (2026-12-01 시행 예정 판까지 보게 바꿀 때 9~10월 공포 판 5건이 이렇게 처리됨. 모두 그때 불러온 개정 이력에 이미 있었음.)
- 시험: `run-regulation-check.mjs --dry-run --test-today=YYYY-MM-DD`는 법령 비교의 오늘만 메모리 안에서 바꾼다(시행 예정 판이 시행된 뒤를 흉내).
- 알림 메일: "■ 법령 변경" 묶음(HTML 은 `<h3>법령 변경 (N건)</h3>`, 2026-12-04 "■ 바뀐 법령"에서 바꿈. 메일 제목은 원래 "[규제 알림] 날짜 변경 N건")(안은 해당 여부 묶음 "■ 공통 적용" 등), 줄마다 "개정"과 원문 링크(그 판 공개 주소). 알림 끈 품목 규칙과는 상관없다.
  규제 줄의 바뀐 종류도 같은 말(신설/삭제/변경). 법령 줄 아래 "관련 품목: …" 한 줄(3개까지 + 외 N개). 메일 맨 끝은 "자세한 내용은 규제 화면(/regulation)에서 볼 수 있습니다."
  (예전의 reviewed를 true로 바꾸라는 안내는 뺐다). 그 밖의 메일 규칙은 그대로다.

### 시행일이 여러 개인 판 (2026-12-03, 22단계 2번)

- 한 판(같은 공포번호·법령일련번호)에 조항별 시행일이 여럿일 수 있다. 예: 화장품법 제22113호 부칙 "이 법은 공포한 날부터 시행한다(2026-10-20).
  다만, … 제33조의3 … 은 공포 후 1년이 경과한 날부터 시행한다(2027-10-21)". 시행일 기준 목록(eflaw)에는 시행일마다 한 줄씩 온다.
- 표 칸 `regulation_law_versions.effective_dates`(date[], `20261203084022_regulation_law_versions_effective_dates.sql`): 그 판의 시행일 전부(오름차순).
  `effective_on` = **법 전체 시행일 = 원문 기본정보 시행일자**(본문 조회 lawService.do?target=law&MST=<일련번호> 의 기본정보). 가장 이른 날이 아닐 수 있다
  (예: 산업안전보건법 제22122호 기본정보 2027-04-28, 일부 조항 2026-10-27·2027-01-28·2027-10-28). 원문을 못 받으면 effective_on 은 표의 지금 값 그대로.
- 매일 확인(`law-check.ts` `withEffectiveDates`): 매일 목록(nw=2,3)에는 이미 지난 "연혁" 줄이 없어서, 고른 판의 공포일 하루로 연혁까지(nw=1,2,3) 한 번 더 묻고(감시 법령마다 1번),
  시행일이 여럿이면 원문 기본정보를 1번 더 받는다(어댑터 `getBaseEffective`). 시행일만 바뀌는 것은 변경 내역을 남기지 않는다(판이 바뀔 때만 "개정").
- 2026-12-03 채우기: 감시 법령 32건 중 시행일 여럿 12건, effective_on 을 원문 기본정보로 바꾼 줄 5건
  (관세법 시행령 2026-07-01 → 2026-02-27, 마약류 관리에 관한 법률 시행령 2026-11-12 → 2026-11-10, 산업안전보건법 2026-10-27 → 2027-04-28,
  화장품법 2027-10-21 → 2026-10-20, 화장품법 시행규칙 2026-11-27 → 2026-11-26). effective_dates 31줄을 썼다(산업안전보건법 시행규칙은 새 판이 나와 매일 확인이 처리). 변경 내역은 남기지 않음.
  "곧 시행·시행 예정" 5 → 6(산업안전보건법이 법 전체 시행일 2027-04-28 로 시행 예정이 됨).
- **운영 DB 에서 한 번 채우기**(개발 DB 에는 2026-12-03 했음):
  1. 운영 DB 에 migration 반영: 운영 `SUPABASE_DB_URL` 로 `npm run db:apply`(이미 반영된 파일은 건너뛴다).
  2. 운영 설정(운영 `NEXT_PUBLIC_SUPABASE_URL`·`SUPABASE_SECRET_KEY`, `REGULATION_LAW_OC`)이 든 env 파일로 계획을 먼저 본다:
     `node --env-file=<운영 env 파일> --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/fill-law-effective-dates.mjs"`
  3. 계획(채울 줄, 시행일 여럿, effective_on 바뀜)이 맞으면 같은 명령에 `--write` 를 붙여 쓴다. 다시 돌려도 결과가 같다(두 번째는 바뀜 0).
  - 따로 돌리지 않아도 새 코드가 배포된 뒤 첫 매일 확인이 같은 값을 채운다(변경 내역 없이). 그 전에는 화면이 시행일 하나만 보여 준다.

### 관련 품목 (`_lib/law-items.ts`)

법령 줄마다 "어떤 품목 때문에 보여주는지". 품목 이름·번호·법령-품목 짝은 코드에 적지 않고 지금 품목 목록과 DB에서 읽어 만든다(품목 추가에 대비).

- 시행령·시행규칙은 상위 법률 이름으로 본다(`law-watch.ts`: 법령의 query = 상위 법률 이름).
- 세관장확인 지금 기준(`regulation_customs_requirements`, is_active)에서 그 법령(law_name)이 나오는 HS 10자리 → 그 코드를 지금 조회하는 품목(items.ts + 품목 설정).
  그 줄의 적용 여부(`applicability.ts` `customsApplies`)가 "해당 없음(다른 물질)"이면 뺀다. 이유 예: "세관장확인 2905450000 · 용도에 따라".
- 공통 적용 법령: `law-watch.ts`의 list가 hazmat/kreach면 `regulation_chem_facts`에서 뽑은 품목(`loadChemLists`, 공통 적용 설명과 같은 규칙),
  list가 없으면(관세법·세관장확인 고시·산업안전보건법) "모든 품목".
- 아무 품목도 없으면 "관련 품목 없음".
- 쓰는 곳: 변경 내역 법령 줄·자세히 보기, 품목 거르기(`?item=`), 관련 법령 탭 "관련 품목" 칸, 알림 메일 법령 줄(`run-check.ts`가 읽어 `alert.ts`에 넘김).

### 처음 설치할 때 할 일

변경 내역에 올해 바뀐 법령·규제가 보이도록, 처음 한 번 공식 API에서 실제 개정 기록을 불러온다(배포한 실제 DB에서도 같은 명령 한 번).

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-customs --since=2026-01-01
```

두 번 돌려도 같은 줄은 다시 넣지 않는다. 2026-12-01 개발 DB에 실행함(법령 59줄 + 세관장확인 7줄, 화장품법 시행령 제36901호는 매일 비교 줄과 겹쳐 뺌).

운영 배포 전: **유독물 GHS(15149423)는 운영 심의승인 필요 — 병합 담당자 키로 15149423 운영 신청**(42단계). 해양수산부 위험물정보(15029605)는 자동승인.

### 개정 이력 불러오기 (`load-history.mjs`)

감시 법령 33건과 세관장확인 고시의 `--since` 이후 실제 개정(공식 API 기록)을 변경 내역에 넣는다. 업무에 쓰는 실제 기록이다.
줄의 field 앞에 `[과거 이력] `을 붙여 매일 비교 줄과 안에서만 구분한다(지우기 명령이 이것으로 동작한다). 화면에는 이 표시가 보이지 않는다.
알림 메일은 보내지 않고 지금 기준표(`regulation_law_versions`, `regulation_customs_requirements`)는 건드리지 않는다.

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-law --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --remove-law
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --list-customs --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-customs --since=2026-01-01
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --remove-customs
```

- `--since=YYYY-MM-DD`: 공포(발령)일이 이 날 이후인 판만(기본 2025-01-01). `--list-*`, `--add-*`에 쓴다.
- `--list-law`: 법령별 건수·전체·최근 5건과, 이미 있는 같은 줄을 뺀 "넣을 줄"(법령마다 수와 줄 전부)을 보여 준다(DB 읽기만). `--list-customs`: 고시 판 목록과 판 사이 비교 결과 전부(DB에 쓰지 않음).
- `--law=이름,이름`(2026-12-04): `--list-law`·`--add-law`를 감시 목록 중 그 정식 이름만으로(쉼표로 여럿). 감시 목록에 없는 이름이면 멈춘다.
  예: `--add-law --since=2026-01-01 "--law=전략물자수출입고시,비료 공정규격 설정,식품첨가물의 기준 및 규격"`.
- `--add-law`: 넣는다. 같은 key + 같은 after_value 줄이 source = 'law'에 이미 있으면(불러온 이력이든 매일 비교 '개정' 줄이든) 넣지 않아서
  두 번 돌려도 같고, 매일 비교가 먼저 잡은 판과 겹치지 않는다. after_value는 판 부분("공포 … 제N호 (구분)")만 비교한다
  (뒤의 "/ 시행 … (시행 예정)"은 만든 날에 따라 달라짐). 150건이 넘으면 넣지 않고 멈춘다(기간을 줄인다).
- `--add-customs`: 넣는다. 같은 줄(같은 key + field + 전·후 값)이 있으면 넣지 않는다.
- `--remove-law` / `--remove-customs`: source가 'law' / 'customs'이고 field가 `[과거 이력] `로 시작하는 줄만 지운다.
- 한 번짜리 정리(2026-12-01 실행함, 다시 돌려도 바꿀 줄이 없으면 0줄): `--migrate-law-past-field`(예전 field '과거 이력' → '[과거 이력] 개정'),
  `--backfill-past-dates`(개정일·시행일 채우기, detected_at은 그대로).

법령:
- 지난 판: 법령 `target=eflaw&nw=1,2,3&ancYd=<since>~오늘`, 행정규칙 `target=admrul&nw=1·2&prmlYd=…` (여러 페이지면 끝까지).
  공포(발령)일자 오름차순으로 놓고 "바로 앞 판 → 그 판"을 한 건으로 본다. 맨 앞 판의 바로 앞 판은 since 전날 이전 판 중 가장 늦은 것.
  같은 판(일련번호)이 시행일만 다르게 여러 줄이면 한 번만, 시행일은 오늘까지 시행된 날 중 가장 늦은 날(현행법령 목록과 같게).
- 넣는 줄: source = 'law', 값 변경, item_no 없음, key = 법령ID, field '[과거 이력] 개정', before/after는 "법령 개정 확인" 형식, applies는 law-watch.ts,
  reviewed = false, 개정일·시행일(revised_on·effective_on) = 그 판의 공포(발령)일·시행일, detected_at = 그 판 공포(발령)일자 09:00(서울).

세관장확인 고시 별표(HSK 10자리별 수입요건 표):
- --since 이후 판과 그 바로 앞 판을 차례로 비교해 우리 코드(items.ts 후보 + 품목 설정의 지금 코드)의 실제 수입요건 변경을 넣는다
  (2026-12-01 기준 --since=2026-01-01이면 7건: 2025-11-24 → 2026-07-16).
- 판 목록: 행정규칙 목록(`target=admrul`, nw=1 현행 + nw=2 연혁)에서 고시 이름이 정확히 같은 판.
- 표 고르기: 행정규칙 본문 조회(`lawService.do?target=admrul&ID=<일련번호>&type=JSON`)의 첨부파일 중
  이름에 "개정전문"과 "HSK 10단위로 연계되는 물품의 수입요건"이 있는 .xlsx. 표 자리는 이름에서 읽는다(2026-07 판 "별표 2의2", 그 전 "별표 2 나. (2)/(3)").
  API가 준 링크만 받고(OC 없음), 받은 파일은 저장소 밖 `../regulation-output/raw/admrul_history/`에 둔다(있으면 다시 받지 않는다).
- 읽기: `_lib/xlsx-lite.ts`(node 내장 zlib, 패키지 없음). 칸은 머리줄의 품목번호·품명·수입요건·관계법령.
- 비교(`_lib/customs-history.ts`): 같은 줄 기준은 HS 10자리 + 관계법령. 비교 칸은 수입요건(셀 원문 전부)과 품명. 해당 여부는 applicability.ts.
- 넣는 줄: source = 'customs', item_no·name_ko는 items.ts, key = HS 10자리, reviewed = false, detected_at = 그 판 발령일 09:00(서울),
  field는 `[과거 이력] ` + 매일 비교 형식의 칸 이름(추가·삭제는 "<법령>", 값 변경은 "<법령> > 수입요건"),
  before/after: 추가·삭제는 "<법령> / 수입요건: <원문>", 값 변경은 원문 그대로. 개정일·시행일 = 그 고시 판의 발령일·시행일.

### 입법예고·행정예고 (2026-12-04, 27단계)

- **출처**: 법제처 국민참여입법센터 정보공개 API(`_adapters/lawmaking/`). 키 `REGULATION_LAWMAKING_OC`(정보공개 신청 계정 ID 의 @ 앞부분). 없으면 샘플.
  **신청할 때 등록한 IP 에서만** 응답한다(아니면 403, 401 = 승인 전). 요청은 한 번에 하나씩 1초 간격.
- **받기**: 하루 목록 4번 + 바뀐 것만 상세(`_lib/law-notices.ts` `fetchDailyNotices`).
  입법예고 진행 중 + 최근 30일 안에 **수정된** 종료 예고(수정일 기준 목록의 `stYdFmt`는 수정일로 거른다), 행정예고 진행 중 + 최근 30일 안에 **시작한** 종료 예고.
  쪽 나눔은 `pageIndex`·`pageSize`(최대 500). 2026-12-04 하루 받는 양 486건 → 걸린 것 8건.
- **맞추기**(`matchNoticeLaw`): 「」·따옴표·띄어쓰기를 지우고 비교. 입법예고는 예고명 앞에서 감시 법령 이름을 가장 긴 것부터 찾고, 이름 바로 뒤가
  "일부·전부·제정·폐지·개정·안"일 때만 건다(「관세법 제71조에 따른 할당관세의 적용에 관한 규정」 같은 다른 규정은 안 걸림). 행정예고는 예고명 안에 감시 고시 이름이 있으면 건다.
  품목 이름만 들어 있는 예고는 넣지 않는다(2026-12-04 결정. 2026년에 1건, "기상요소"가 "요소"로 걸린 잘못 잡힌 경우였다).
- **표** `regulation_law_notices`(`20261204064047_regulation_law_notices.sql`, 2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법, 샘플 데이터 없음).
  같은 줄 기준 kind + notice_seq. 사이트 상태 "수정"이면 같은 줄을 고치고, "취소"면 줄을 남기고 status = '취소'(화면 "예고 취소", 알림 없음).
  처음 본 날(first_seen_at) = 공고일 09:00(서울). 담당자 전화·팩스·메일은 저장하지 않는다. 원문 링크 `https://opinion.lawmaking.go.kr/gcom/ogLmPp/<번호>`(입법), `/gcom/admpp/<번호>`(행정).
- **올해 이력**: `load-history.mjs --list-notices --since=2026-01-01`(보기만) → `--add-notices`(상세까지 받아 넣음). 2026-12-04 개발 DB에 37건 넣음
  (모두 입법예고: 진행 중 5 · 종료 30 · 수정 2 · 취소 0, 예고 내용·담당 부서 37건 모두 있음). 다시 `--list-notices` 하면 새 줄 0.
- **매일 국내 확인(07:30, `run-check.ts` `runNoticeStep`)**: 법령 단계 다음. 목록 4번 + 바뀐 것만 상세(2026-12-04 dry-run: 요청 4번, 486건 → 걸림 8건).
  실행 기록 `collection_runs` source `regulation-lawmaking`(쓰는 실행만, 실패도). 401·403(본문 `<retMsg>401</retMsg>`처럼 HTTP 200 으로도 온다)이면
  이 단계만 건너뛰고 "등록된 IP 가 아님" / "정보공개 신청이 아직 승인되지 않음"으로 남긴다.
  **3일 연속 실패 팝업·메일에는 넣지 않는다**(`failure-streak.ts` 출처 목록에 없음. 이유가 정해진 실패라 매일 경고가 뜨면 안 됨).
- **화면**
  - 카드 위 한 줄(`check-line.tsx`): 예고 단계 마지막 기록이 성공이면 "입법·행정예고 12/04 07:31 확인", 아니면(기록 없음·건너뜀) "입법·행정예고: 준비 중".
  - 관련 법령 탭(`law-group-row.tsx`, `notice-parts.tsx`): 진행 중 예고가 있는 묶음은 접힌 줄 날짜 칸 위에 "예고 중 · 의견 마감 D-N"(여러 건이면 "외 N").
    펼친 곳 "2026년 개정 이력" 위에 "입법예고·행정예고" 칸: 어느 것 + 예고명 + 예고 원문 ↗ / 예고 기간 · 소관부처 담당 부서 · 공고일 / 상태 / [자세히 보기](예고 내용 원문, 펼칠 때 서버에서 읽음 `notice-actions.ts`).
  - 변경 내역 탭 구분 "예고"(`?kind=notice`, `notice-screen.ts`): 예고 표를 따로 읽어 같은 줄 모양. 품목 = 그 법령 관련 품목, 구분 배지 "예고" + 입법·행정,
    해당 여부 = 그 법령 것(시행령·시행규칙은 상위 법률과 같음), 날짜 칸 "의견 마감 YYYY.MM.DD" / 상태(예고 중 · D-N, 종료, 예고 취소) / "공고 YYYY.MM.DD".
    기간은 처음 본 날(공고일 09:00)로 거른다. "전체"에는 넣지 않는다. 예고에는 변경 내용 거르기가 없어 "예고"를 고르면 변경 내용 조건이 풀리고 그 메뉴가 숨는다.
  - 상태 색: 예고 중은 "시행 예정"과 같은 하늘색 테두리, 종료는 "시행 중"과 같은 옅은 모양, 예고 취소는 회색. 빨간색 없음.
  - 출처 펼침 "국내"에 "입법예고·행정예고: 법제처 국민참여입법센터".
- **첫 화면 카드·최근 7일**: 예고는 따로 된 표라 카드·변경 내역 숫자를 바꾸지 않는다(카드는 `regulation_changes`만 센다). 2026-12-04 저장 뒤에도 "법령 변경" 2건 그대로.
- **메일**: 새 예고(감시 법령, 예고 취소 뺌)는 "■ 법령 변경" 묶음 아래 "입법예고: <예고명> (의견 마감 YYYY-MM-DD)" + 원문 한 줄(`alert.ts` `lawNotices`).
  예고만 있는 날도 메일을 만든다(제목 "[규제 알림] 날짜 입법·행정예고 N건"). 수정·취소는 메일에 넣지 않는다.

#### 기관 행정예고 (2026-12-04, 31단계)

- **저장**: `regulation_law_notices` 에 kind '기관', `agency`(식약처·농진청·관세청) 칸으로 넣는다(마이그레이션 `regulation_agency_notices_and_ad_rates`). 담당 부서만 저장, 담당자 이름은 저장하지 않는다.
- **매일 확인**(`run-check.ts` 5-1-3): 식약처·관세청 첫 쪽, 농진청 "행정예고" 검색 첫 쪽(요청 3번) 중 최근 30일 게시 글(`AGENCY_DAILY_DAYS`, 식약처는 목록에 게시일이 없어 상세의 게시일 또는 표에 저장된 게시일로 같은 30일 거르기) + 새로 걸린 식약처 글만 상세 1번. 기관 하나가 막혀도 나머지는 계속.
  날짜 거르기는 농진청 검색 첫 쪽에 2009-05-25 「비료 공정규격설정 및 지정」 전부 개정(안)이 나와, 옛 예고가 새 예고 메일로 나가는 것을 막으려고 넣었다.
  실행마다 `collection_runs` 에 출처 `regulation-agency-notices` 1줄(실패도). 새 예고는 메일 "■ 법령 변경" 묶음에 "(기관)"을 붙여 들어간다.
- **지난 예고 채우기**: `load-history.mjs --list-agency-notices [--since=YYYY-MM-DD]`(보기만, 기본 2026-01-01) → `--add-agency-notices`(저장).
  2026-12-04 보기: 받은 글 4건(요청 5번) → 걸림 3건(식약처 제2026-083·084호, 관세청 세관장확인물품 지정고시 개정안). 처음 매일 확인 전에 채워 두면 지난 예고가 "새 예고" 메일로 나가지 않는다.
- **잠정 고시 관세율**: `load-history.mjs --antidumping-rates`(보기만) → `--write` 로 `rate_rows`·`rate_values` 저장. 매일 확인은 판이 바뀐 잠정 고시만 첨부 HWPX 를 1번 읽는다.

시험 기록:

| 기관 | 받는 길 | robots | 이용조건(읽은 곳 · 요지) | 칸 | 2026년 | 우리 고시에 걸림 |
|---|---|---|---|---|---|---|
| 식약처 | 누리집 "입법/행정예고" `/brd/m_209/list.do`(서버 화면, 한 쪽 10건, `page`, 제목 검색 `srchTp=0&srchWord=`, 기간 `srchFr`·`srchTo`) | `Allow: /` | 저작권정책 `/wpge/m_34/de010803l001.do`: 공공누리 부착 자료는 허락 없이 이용, 출처 명시(저작권법 제37조), 공공누리 없는 자료는 담당자와 사전 협의 | 목록: 제목(공고번호 포함)·담당부서·첨부 이름·상세 `view.do?seq=`. 상세: 등록일·의견 제출 기한(본문 "…까지") | 137건 | 2건: 「식품첨가물의 기준 및 규격」 일부개정고시(안) 공고 제2026-083·084호(2026-02-13, 084 의견 기한 2026-04-14) |
| 농진청 | "행정예고" 게시판 없음. 공지사항(`/board/board.do?mode=list&prgId=nei_ancmttEntry`) 제목 검색 `searchKey=subject&searchVal=행정예고`(서버 화면) | `/search`·`/fileDownLoad*.do` 만 막음 | 저작권정책 `/datacprprot.do`: 공공누리 0~4유형 안내, 유형 범위 안에서 자유 이용, 출처 표시 | 번호·제목·담당부서·작성자(사람 이름)·작성일·조회수 | 1건(전체 11건, 2009년~) | 0건(우리 고시 「비료 공정규격 설정」 예고는 2009-05-25 전부개정이 마지막) |
| 관세청 | 누리집 "행정예고" `/kcs/na/ntt/selectNttList.do?mi=2897&bbsId=1366`(서버 화면, `listCo` 10~50, `currPage`, 제목 검색 `searchType=sj&searchValue=`) | robots.txt 비어 있음(제한 없음) | 저작권보호정책 `cntntsView.do?mi=7421&cntntsId=2610`: 공공누리 부착 자료는 별도 허락 없이 이용(유형별 범위) | 번호·제목(줄의 title 속성에 전체 제목과 "제출기한:YYYY.MM.DD."), 작성자(사람 이름), 등록일, 조회수, 상세 `selectNttInfo.do?…&nttSn=&nttSnUrl=` | 81건 | 1건: 「관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시」 일부 개정(안)(2026-05-04, 제출기한 2026-06-05) |

- 공공데이터포털: 검색 화면이 사람 확인 화면으로 판정돼 멈춤(요청 2번). 세 기관의 행정예고 API·파일은 찾지 못함.
- 품목 이름만 제목에 든 예고: 관세청 2026 81건 중 0건, 농진청 0건. 식약처는 2026 137건 전체 제목을 보려면 14쪽이 필요해 이번에 세지 않음.
- 담당자 이름(작성자 칸)은 저장하지 않는다.

#### 잠정 덤핑방지관세 고시 관세율 시험 (2026-12-04, 31단계)

- 첨부는 국가법령정보 행정규칙 본문 조회의 첨부파일 링크(`law-go-kr` `getAdmrulDetail` → `downloadFile`). 잠정 고시 7건 중 4건은 HWPX + PDF, 2017~2018년 3건은 HWP(옛 형식)만.
- **HWPX 는 새 패키지 없이 읽힌다**: zip(`xlsx-lite.ts` `unzip`) → `Contents/section0.xml` → `<hp:tbl>`/`<hp:tr>`/`<hp:tc>`/`<hp:t>`. 4건 모두 "공급국 | 공급자 | 잠정덤핑방지관세율(%)" 표가 읽힘
  (첫 HWPX 가 "조문별 제개정이유서"인 고시가 있어, 머리줄에 "덤핑방지관세율"이 있는 HWPX 를 고른다). HWP 3건은 읽지 않고 "원문 확인".
- 걸린 고시(재정경제부고시 제2026-113호, 고체 수산화나트륨): 중국 3.66 · 22.21 · 19.93 · 그 밖 17.58 / 대만 38.89 · 그 밖 38.89(%).

#### 남은 일 (입법예고·행정예고)

- **감시 고시 3개의 행정예고**: 식약처(식품첨가물의 기준 및 규격), 농촌진흥청(비료 공정규격 설정), 관세청(세관장확인물품 및 확인방법 지정고시)은
  국민참여입법센터에 행정예고를 올리지 않는다(2026-12-04 확인: 2026년 행정예고 851건 중 세 기관 0건). 전략물자수출입고시(산업통상부)는 이 출처에 오지만 올해 예고가 없었다.
  → 각 기관 누리집 게시판에서 받는다(31단계, 위 "기관 행정예고"). 남은 일: 지난 예고 3건 저장(`--add-agency-notices`), 잠정 고시 관세율 1건 저장(`--antidumping-rates --write`).
- **운영 서버에서 받기**: 운영 서버(Vercel)는 IP 가 고정되지 않아 등록한 IP 와 달라 403 이 난다. 고정 IP(Vercel 고정 IP 또는 다른 방법)가 필요하다. 병합 담당자와 정할 일.
  그동안 운영 화면은 "입법·행정예고: 준비 중"이고, 예고 표는 등록한 PC 에서 `load-history.mjs --add-notices --since=<날짜>` 로 채울 수 있다.
- **의견 제출 30/14/7/1일 전 알림**(요청서, 이번에 만들지 않음): 할 수 있다. 표의 `ends_on`(의견 마감일)으로 매일 확인에서 "오늘 = 마감 30·14·7·1일 전"인
  진행 중 예고를 골라 메일 "■ 의견 마감 다가옴" 묶음에 넣으면 된다(새 표 필요 없음, 같은 날 두 번 보내지 않게 그날 메일에만 넣음).
  운영 서버에서 예고를 받지 못하는 동안에도 표에 있는 마감일로 계산은 된다(마지막으로 받은 값 기준이라 정정·취소가 늦게 반영될 수 있음).
- **법령안 파일 링크**: 상세의 법령안·첨부 파일(www.lawmaking.go.kr/file/download/…)은 어댑터가 읽지만 표에 칸이 없어 저장하지 않는다. 원문 링크 화면에서 받을 수 있다.

### 국회 법률안 (2026-12-04, 30단계)

- **출처**: 국회사무처 열린국회정보 Open API(open.assembly.go.kr). 키 `REGULATION_ASSEMBLY_KEY`(발급받은 본인만 사용, 코드·로그·화면·문서에 값 금지). 없으면 샘플.
  robots.txt 는 `/admin/`만 막는다. 서비스 안내 화면은 스크립트로 명세를 불러와, 명세는 `/portal/data/openapi/selectOpenApiMeta.do`(infId, infSeq=2)에서 읽었다.
- **쓰는 서비스**: "법률안 심사 및 처리(의안검색)" `TVBPMBILL11`(정부·위원장·의원 안 모두, AGE 필수, BILL_NAME 글자 포함 검색, pIndex·pSize 최대 1000, 날짜 YYYY-MM-DD).
  받는 칸: 의안ID·의안번호·의안명·제안자(원문 "○○○의원 등 10인")·제안자구분·제안일·소관위·소관위 회부/상정/처리일·결과·법사위 회부/상정/처리일·결과·의결일·본회의 심의결과·상세 링크(의안정보시스템).
  정부 이송일·공포일은 "의안정보 통합 API" `ALLBILL`(BILL_NO 필수, 의안 하나씩)에만 있다. "국회의원 발의법률안"(nzmimeepazxkubdpn)은 의원 안만이라 쓰지 않는다.
  "계류의안"(nwbqublzajtcqpdae)은 계류 중만이라 처리된 안으로 바뀌는 것을 못 본다.
- **이용안내 요지**: Open API 이용약관 — 인증키 양도·증여 금지, 연결방식 위·변조 금지, 출처표시 의무(예 "출처 : 열린국회정보, 서비스 메뉴명, 날짜"),
  상업적 이용 결과에 국회는 책임지지 않음. 저작권 정책 — 공공누리 제1유형(출처표시) 자료는 자유 이용, 그 밖 유형은 사전 협의.
- **맞추는 규칙**: 의안명에서 「」·띄어쓰기를 지우고 감시 법률 11개 이름(가장 긴 것부터)으로 시작하고 바로 뒤가 일부개정·전부개정·폐지·제정·개정·"(" 이면 걸림.
  이름 뒤가 "등"이거나 의안명 가운데에 우리 법률 이름과 "등 N개 법률"이 있으면 "확인 필요"(여러 법을 함께 고치는 안).
  「자유무역협정의 이행을 위한 관세법의 특례에 관한 법률」처럼 이름 속에만 든 다른 법률은 넣지 않는다.
- **2026-12-04 dry-run(22대 전체 22,955건, 요청 23번)**: 걸림 388건 + 확인 필요 2건. 계류 중 212 · 본회의 가결 36 · 대안반영폐기 138 · 철회 2.
  2026-01-01 이후 발의됐거나 단계가 바뀐 것 249건(발의 143, 본회의 가결 19). 품목 이름만 의안명에 있는 안 0건.
- **공공누리**: 데이터셋 화면 "이용허락조건"에 "공공누리 - 공공저작물 자유이용허락 : 출처표시"(제1유형) 그림(2026-12-04 확인).
- **표** `regulation_law_bills`(`20261204093710_regulation_law_bills.sql`, 2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법).
  같은 줄 기준 의안ID. 처음 본 날 = 제안일 09:00. 단계가 바뀌면 같은 줄을 고치고 `stage_history`에 더한다.
- **로직** `_adapters/assembly/`(키 `REGULATION_ASSEMBLY_KEY`, 주소는 KEY=*** 로 가림), `_lib/law-bills.ts`(맞추기·단계·계획·저장).
  단계: 본회의 심의결과 → 위원회 폐기·철회·대안반영폐기 → 법사위 처리·상정·회부 → 소관위 처리·상정·회부 → 접수(값은 원문).
  상태: 계류 중 / 본회의 가결(원안가결·수정가결) / 대안반영폐기 / 폐기 / 철회 / 부결.
- **매일 국내 확인(07:30, `run-check.ts` `runBillsStep`)**: 이름 11번 + 가결 안 중 공포일을 모르는 것 `ALLBILL` 많아야 3번. 실행 기록 `regulation-assembly`
  (3일 연속 실패 팝업·메일에 들어감. 키가 없어 샘플로 돈 날은 기록하지 않음).
- **변경 내역·메일**: 처음 저장은 기준만. 그 뒤 "본회의 가결"로 바뀐 안만 변경 내역 "법령" 줄(field "국회 본회의 가결", 이름 = 법률, 날짜 칸 "의결 YYYY.MM.DD",
  원문 링크 = 의안 상세)과 메일 "■ 법령 변경". 새 발의·위원회·법사위 단계는 관련 법령 탭에만.
  올해 이력: `load-history.mjs --list-bills`(보기만) → `--add-bills`(기준 + 가결 안 이송·공포일 전부 + 2026 본회의 가결을 변경 내역, 처음 본 날 = 의결일 09:00).
- **화면**: 관련 법령 탭 법률 묶음 접힌 줄 "국회 계류 N건"(하늘색 테두리). 펼친 곳 "입법예고·행정예고" 아래 "국회 법률안" 칸
  (`_components/bill-parts.tsx`, 자료 `_lib/bill-screen.ts`): 계류 중 단계 날짜 최신 순 5건 + "계류 중 N건 모두 보기", 끝난 안은 "끝난 안 N건"으로 접음.
  각 줄: 의안명(의안 상세 ↗) · 지금 단계(날짜) / 제안자 원문 · 제안일 · 소관위 · 정부 이송·공포일. 고시 묶음에는 없음.
  "2026년 개정 이력"에는 법률안 줄을 넣지 않는다.
- **출처 줄**(Open API 이용약관 제7조 모양): "국회 법률안: 출처 : 열린국회정보, 법률안 심사 및 처리(의안검색), <마지막 확인 날짜>".

### 반덤핑(덤핑방지관세) (2026-12-04, 28단계)

- **쓰지 않는 자료**: 공공데이터포털 "산업통상부_무역구제조치 통계"(15054385)는 연도별 건수 6칸(연도·반덤핑 국가 수·품목 수·세이프가드·불공정무역·FTA 피해지원)뿐이라
  우리 품목을 알 수 없어 쓰지 않는다(2026-12-04 확인).
- **출처**: 국가법령정보 API(지금 키 `REGULATION_LAW_OC`, `law-go-kr` 어댑터).
  - 확정 관세: 「○○산 △△에 대한 덤핑방지관세 부과에 관한 규칙」(재정경제부령, 예전 기획재정부령). 현행법령(시행일) 목록 `query=덤핑방지관세` 34건(2026-12-04).
  - 잠정 관세: 「○○산 △△에 대한 잠정덤핑방지관세 부과」는 법령이 아니라 **행정규칙(고시)** 으로 나온다. 행정규칙 `query=잠정덤핑방지관세` 11건
    (2017~2018년 것처럼 부과 기간이 끝났어도 "현행"으로 남아 있는 것이 있다).
- **본문에서 읽는 곳**: 부령은 제2조(부과대상 물품, 관세율표 번호)·별표(공급국·공급자·덤핑방지관세율 표). 부과 기간은 34건 중 18건에
  "…부터 N년간" 문장이 조문·부칙에 있고, 최근 규칙 다수는 부칙이 "공포한 날부터 시행한다"뿐이라 본문에 기간이 없다("원문 확인").
  고시는 조문내용에 물품·HSK·부과기간이 글자로 있고 관세율 표는 그림이라 읽지 못한다("원문 확인").
- **2026-12-04 dry-run**: 45건(부령 34 + 고시 11) 중 우리 품목에 걸린 것 1건 — 재정경제부고시 제2026-113호
  「중국 및 대만산 고체 수산화나트륨에 대한 잠정덤핑방지관세 부과」(HSK 2815.11.0000, 부과기간 2026.11.6.~2027.3.5.) ↔ 5. 가성소다(2815110000 고체, 이름 수산화나트륨). 확인 필요 0, 없음 44.
- **미리 알 수 있는 곳**(확인만): 국민참여입법센터(27단계)에 잠정 고시는 행정예고, 규칙은 입법예고로 2~3주 먼저 나온다(2026년 행정예고 9건·입법예고 11건, 수산화나트륨은 10-19 행정예고 → 11-06 고시).
  무역위원회 누리집(robots.txt 전체 허용) `/proInvestList.do`(무역구제조사 진행: 조사건명·조사품명·조사개시일·진행단계)가 가장 이른 단계(조사 개시)다.
- **감시 대상**: 부령 중 이름에 "덤핑방지관세"와 "부과에 관한 규칙"이 든 것 + 고시 중 이름에 "잠정덤핑방지관세 부과"가 든 것(미부과 결정·공고 "부과 결정"은 뺀다).
  2026-12-04 기준 41건(부령 34 + 잠정 고시 7). 위 dry-run 의 45건에서 미부과 결정 1건·공고 3건이 빠졌다.
- **표** `regulation_antidumping_rules`(`20261204074430_regulation_antidumping_rules.sql`, 2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법).
  `regulation_law_versions`를 쓰지 않는 까닭: 법령 감시(`law-check.ts`)가 감시 목록(36건)에 없는 이름의 줄을 매일 끈다.
  같은 줄 기준 종류 + 법령ID. 2026-12-04 기준 41줄을 기준만으로 넣음(변경 내역·메일 없음, `load-history.mjs --add-antidumping`).
- **매일 국내 확인(07:30, `run-check.ts` `runAntidumpingStep`, 로직 `_lib/antidumping.ts`)**: 목록 2번(법령 1 + 고시 1) + 새로 보이거나 판(일련번호)이 바뀐 규칙만 본문 1번씩.
  우리 품목에 걸린 규칙의 신설·개정·현행 목록에서 빠짐(종료)만 변경 내역 "법령" 줄(`regulation_changes` source 'law', item_no = 걸린 품목, 해당 여부 "확인 필요")과 메일 "■ 법령 변경"에 넣는다.
  걸리지 않은 규칙은 표에만. 실행 기록 `regulation-antidumping`(3일 연속 실패 팝업·메일에는 넣지 않음).
  잠정 고시 뒤에 같은 물품의 정식 부령이 나오면 새 규칙(종류 부령, 다른 법령ID)으로 잡혀 "덤핑방지관세 신설" 변경 내역이 생긴다(2026-12-04 메모리 안 시험으로 확인).
- **부과 기간**: 고시는 원문 끝 날짜. 끝 날짜가 지난 고시는 "현행"으로 남아 있어도 "끝남"이고 걸림 목록·묶음 관련 품목에 넣지 않는다.
  부령의 "이 규칙은 공포한 날부터 N년간 효력을 가진다"는 **처음 제정한 규칙의 부칙**에 있어서, 그 문장이 든 부칙 머리 "부칙 <제N호,YYYY.M.D>"의 날짜 + N년으로 계산한다
  (개정된 규칙의 지금 시행일로 세면 늦게 나온다: 일부개정·타법개정 3건, 2026-12-04 확인). 기간이 없는 부령은 D-N 없이 "원문 확인".
- **화면**: 관련 법령 탭 "덤핑방지관세 부과 규칙" 묶음 하나(`_components/antidumping-row.tsx`, 자료 `_lib/antidumping-screen.ts`). 다른 묶음과 가나다순, 품목 거르기는 걸린 품목으로, "곧 시행·시행 예정"에는 넣지 않음.
  접힌 줄: 걸린 품목(없으면 "해당 품목 없음") · "규칙 34 · 잠정 고시 7" · 확인 필요 · (예고 중 · 의견 마감 D-N) 최근 공포 / 부과 중 · D-N.
  펼친 곳: 우리 품목에 걸린 규칙(물품 이름 원문 예 "고체 수산화나트륨(…solid)" · 원문 ↗ / 공급국 · 관세율(못 읽으면 "원문 확인") · 부과 기간 · 공포, 걸린 품목과 까닭) → 입법예고·행정예고 → "그 밖 N건(우리 품목 아님)".
  품목 상세: 걸린 규칙이 있으면 이름 아래 "반덤핑 관세: 중국·대만산, 부과 기간 ~2027-03-05" 한 줄(누르면 관련 법령 탭).
- **덤핑방지관세 예고**: 국민참여입법센터 예고 중 이름에 "덤핑방지관세"가 있고 품목 이름이 단어로 나오는 것을 `regulation_law_notices`(law_name "덤핑방지관세 부과 규칙")에 넣는다
  (같은 이름 규칙: 품목 이름 + HS 품명 5글자 이상 조각 + 감시 고시 PDF 이름, 요청은 늘지 않음). 2026년 이력 1건(10-19 고체 수산화나트륨 잠정덤핑방지관세 부과 행정예고) 넣음.

#### 남은 일 (국회 법률안)

- **회사 이관 때**: 회사 담당자 계정으로 열린국회정보 인증키를 새로 발급받아 `REGULATION_ASSEMBLY_KEY`를 바꾼다(키는 발급받은 본인만 사용).

#### 남은 일 (반덤핑)

- **무역위원회 조사 개시 받기**: 저작권정책 확인 후 `/proInvestList.do`(무역구제조사 진행) 조사 개시 받기 검토. 2026-12-04 진행 중 덤핑 조사 5건 중 우리 품목 없음.
- **잠정 고시 관세율**: 고시의 관세율 표는 그림이라 "원문 확인"이다. 첨부(hwpx·pdf)를 읽으면 채울 수 있다(지금은 받지 않음).

### UNI-PASS HS부호 조회(시험) — 쓰지 않음(2026-12-05, 40단계)

**쓰지 않음.** 통관포털 이용약관 제15조②③·제16조②가 사전 승낙 없는 영리 이용, 얻은 정보의 복사·제공, 상업적 이용을 금지해 회사 업무에 쓸 수 없다.
매일 HS 점검·품목 추가 어디서도 부르지 않는다(아래 "HS 코드 확인(2026-12-05 40단계)"). `_adapters/unipass-hs/`·`try-unipass-hs.mjs`는 지우지 않고 맨 위에 "쓰지 않음"을 적어 두었다.
운영(Vercel)에 `REGULATION_UNIPASS_HS_KEY`를 넣지 않아도 된다. 아래는 예전 시험 기록이다.

지금 HS 코드 점검(`hs-codes.json`, 공공데이터포털 관세청_HS부호 15049722 파일)을 API로 바꿀 수 있는지 보려는 시험이었다(2026-12-05 까지 매일 HS 점검·품목 추가 미리보기에서 썼다).

- API: 관세청 UNI-PASS OpenAPI **HS부호 조회(API018)** — MYC_OpenAPI 연계가이드 v4.2
- 주소: `https://unipass.customs.go.kr:38010/ext/rest/hsSgnQry/searchHsSgn` (IP 말고 도메인, TLS 1.2 이상)
  요청 `crkyCn`(인증키), `hsSgn`(HS 10자리, 완전히 같아야 조회) 또는 `prnm`(물품명), `koenTp`(1 한글 / 2 영문).
  **`koenTp`는 `hsSgn`으로 조회할 때도 필수다**(없으면 `ntceInfo` "한영구분(koenTp)은 필수입력입니다.", `tCnt` -1).
  응답 XML: `ntceInfo`(안내, 비어 있으면 정상), `tCnt`(건수), `hsSgnSrchRsltVo`(hsSgn, korePrnm, englPrnm, txrt, txtpSgn, qtyUt, wghtUt). 같은 HS에 세종부호별로 여러 줄.
  없는 코드는 HTTP 200, `tCnt` 0, `ntceInfo` 비어 있음, 결과 줄 없음.
- 환경 변수: `REGULATION_UNIPASS_HS_KEY` (없으면 샘플). 출력·파일에는 `crkyCn=***`로 가린다(공통 도구 `callDataGoKr`).
- 어댑터 `_adapters/unipass-hs/`, 시험 실행 `_lib/try-unipass-hs.mjs`(DB는 품목 설정 읽기만). 결과는 저장소 밖 `../regulation-output/unipass_hs_test_YYYYMMDD.csv`.
- 상업 이용 조건: 통관포털 이용약관 제15·16조 — 사전 승낙 없이 영리·상업 이용 불가(2026-12-05 확인) → 쓰지 않음.

```
# (쓰지 않음, 기록용)
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/try-unipass-hs.mjs"
```

- 2026-12-01 결과: 우리 HS 10자리 35개 모두 API와 파일 양쪽에 있고 한글품명이 같음(35/35). 호출 37번, 13.0초, 실패 0.

### 조사 메모 (2026-11-30, 코드·DB 작업 없음)

- 세관장확인 고시 별표: 행정규칙 본문 조회(`lawService.do?target=admrul&ID=<일련번호>&type=JSON`)의 `별표`·`첨부파일`에 판별 파일 링크가 온다(링크에 OC 없음).
  "HSK 10단위로 연계되는 물품의 수입요건" 표는 판마다 **xlsx 첨부**(개정전문)가 있어 패키지 없이 읽을 수 있다(zip + node:zlib).
  2026-07-16(제2026-46호)부터 별표 2의2로 나뉘었고, 그 전 판은 별표 2 나.(2)/(3) 안에 있다. 별표 파일 자체는 hwpx·pdf.
- HS부호 CSV(hs_2026.csv): 지금 유효한 코드만 들어 있다(적용종료일자가 모두 2026-12-31). 과거 판으로 바뀐 코드를 찾을 수 없다.

### 출처 4곳 시험 (2026-12-04, 35단계, 시험만 — 코드·DB 쓰기 없음)

User-Agent `regulation-monitor/1.0`, 한 번에 하나, 1.1초 간격. 시험 스크립트·응답은 저장소 밖 임시 폴더.

| 출처 | 받는 길 | 키·신청 | robots | 이용조건(읽은 곳 · 요지) | 걸린 것 | 하루 요청 | 막힌 곳 |
|---|---|---|---|---|---|---|---|
| A. 전자관보 | 공공데이터포털 "행정안전부_관보 목록 정보"(15109157) `apis.data.go.kr/1741000/ApiTotalService/getApiTotalList`. 변수 pageNo·pageSize·reqFrom·reqTo(발행일 필수)·search(제목)·pblcnSearch(발행기관)·lawNmSearch(근거법령)·type(1=json). 칸 관보번호·제목·관보구분·발행일자·편집구분·테마구분·발행기관·근거법령·정정여부·개정이유·PDF 링크 | 활용 신청 필요(개발 자동승인, 하루 10,000) | `robots.txt` 없음(404) | `gwanbo.go.kr/user/info/copyright.do`: 전자관보는 저작권법 제7조(보호받지 못하는 저작물)라 허락 없이 자유 이용. 그 밖 게시물은 공공누리 제1유형 부착분만, 출처 표시. 운영 행정안전부 | 신청 전이라 dry-run 못 함 | 1~2 | 누리집 목록(일자별·기간별)은 화면 스크립트가 따로 불러와 서버 화면에 목록 없음. 요청 8번 |
| B. 캐나다 관보 Part II | RSS `gazette.gc.ca/rss/p2-eng.xml`(238줄, 2019-12 ~ 2026-12-02, 한 줄 = 호 하나, 격주) + 호마다 목차 `…/html/index-eng.html`(규정 제목·SOR/SI 번호·링크) | 없음 | `robots.txt` 없음(404) | `canada.ca/en/transparency/terms.html`: 비상업적 복제는 허락 없이 무료(정확성·제목·출처 표시), 상업적 재배포는 사전 서면 허락. RSS 안내 `gazette.gc.ca/rss/sc-rb-eng.html`: "feeds are free of charge" 외 재사용 문구 없음 | 2026-06-17 ~ 12-02 13호 207줄 중 우리 법령 1줄(2026-10-21 Explosives Regulations, 2013 개정 SOR/2026-206), 품목 영어 이름 0줄 | 1(RSS) + 새 호가 있을 때 목차 1 | 요청 17번 |
| C. 무역위원회 | 무역구제조사 진행 `ktc.go.kr/proInvestList.do`(종류별 5건씩) + 쪽 넘김 POST `/investArticle.do`(pageIndex, process_step_code=11000005, invstg_type_code=10100001 반덤핑) + 상세 POST `/viewInvest.do`(masterId) | 없음 | `User-agent: * Allow: /`(anthill 만 막음) | `pageLink.do?link=/contents/KF50000`: 공공누리 제1유형 부착 자료는 허락 없이 자유 이용, 출처를 구체적으로 표시(저작권법 제24조의2). 상업 이용·수집 금지 문구 없음 | 반덤핑 진행 15건(2026년 개시 11) 중 우리 품목 1건(고체 수산화나트륨 → 5. 가성소다), 비슷한 이름 1건(초산에틸 ↔ 9. 초산칼륨, 확인 필요) | 3(목록 3쪽) + 단계가 바뀐 건 상세 | 상세에 HS 코드 칸 없음, 질의서 작성자(사람 이름)·의견 제출자 회사 이름이 있어 저장하지 않음. 요청 7번 |
| D. KOTRA 글로벌 공급망 인사이트 | 공공데이터포털 15122648 `apis.data.go.kr/B410001/globalSupplyInsights/globalSupplyInsights`(명세의 operationId). 변수 numOfRows·pageNo(필수)·type·search1(제목)·search2(작성일). 칸 nttSn·nttSj·smmarCn·regn·nat(국가)·kbc·othbcDt·kotraNewsUrl·realAtfileUrl·realAtfileName | 활용 신청 필요(403 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`) | (API) | 상세 화면: 이용허락범위 제한 없음, 개발 자동승인 | 신청 전이라 못 함 | 1 | 요청 2번 |

- **C 상세 칸**(고체 수산화나트륨, 구제23-2026-2호): 조사번호·조사건명·조사품목·대상국(대만, 중국)·조사유형(반덤핑조사)·재심종류(원심)·진행일정(조사개시 2026-04-07, 예비조사 2026-08-20, 공청회 2026-11-26, 최종판정 빈칸).
  28단계 잠정 고시(2026-11-06 부과)보다 앞 단계와 남은 단계(최종판정)를 알 수 있다.
- **무역위원회(35단계 결정, 2026-12-04)**: 조사 화면(진행 목록 `proInvestList.do`, 상세 `viewInvest.do`)에 공공누리 표시 없음
  (저작권정책: 표시 붙은 자료만 자유 이용) → **링크만**. 자동 수집·저장·migration 없음.
  관련 법령 탭 덤핑방지관세 묶음 펼친 곳 맨 아래와 품목 상세 반덤핑 한 줄 옆에 "무역위원회 조사 진행 현황 ↗"(`https://www.ktc.go.kr/proInvestList.do?menuId=11`, 새 창, `antidumping-view.ts KTC_INVEST_URL`).
  조사 내용·날짜는 적지 않는다. 044-203-5847 문의 중, 허락 오면 35단계 C 지시 2~8번 진행(맞추기는 조사품목이 품목 이름·다른 이름과 정확히 같을 때만, 비슷한 이름은 걸림 없음).
- **B(캐나다 관보)는 넣지 않는다**(2026-12-04 결정). A(전자관보 15109157)·D(KOTRA 공급망 인사이트 15122648)는 활용 신청 뒤 다음 단계.
- **B 와 캐나다 법령 묶음(29단계)**: 걸린 1줄은 29단계가 이미 잡은 Explosives Regulations, 2013 개정(10-21)과 같은 개정. 관보는 SOR 번호와 개정 원문·규제영향분석 링크를 더 준다.

### 전자관보 공고 (2026-12-05, 37단계)

- **만든 것**: 어댑터 `_adapters/gazette/`(관보 목록 정보 15109157, 키 `REGULATION_DATA_GO_KR_KEY`, 없으면 샘플), 고르기·저장 `_lib/gazette.ts`, 화면·메일 글자 `_lib/gazette-view.ts`.
  표 `regulation_gazette_notices`(`20261205030633_regulation_gazette_notices.sql`, 2026-12-05 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법). PDF 는 받지 않고 관보 화면 주소(`pdf_path`)만.
- **남기는 것 두 가지만**(`gazette.ts decideGazette`):
  가. 제목에 "덤핑"·"무역위원회"가 있고 편집구분 "공고"(입법·행정예고 아님)이며 우리 품목 이름(고시에서 확인한 "수산화나트륨" 등 다른 이름 포함, `kotraNameHit` 규칙)이 정확히 든 것
      → 변경 내역 "법령" 줄(field "관보 무역위원회·덤핑 공고", 품목 번호) + 메일 "■ 법령 변경".
  나. 감시 법령 이름이 든 "정정" 공고(관보 정정 표시 또는 제목 "정정") → 변경 내역 "법령" 줄(field "관보 정정 공고")만, 메일 없음.
  뺌: 처분 공고(과태료·위반·처분), 부과 규칙·고시(공포)와 입법·행정예고(덤핑방지관세 표·예고 표로 이미 받음), 법령 이름 바로 뒤가 "제N조"인 다른 규정(「관세법 제69조에 따른 …」).
- **처음 저장**(2026-12-05, `load-history.mjs --add-gazette`, 제목 검색 "덤핑"·"무역위원회"·"정정" 3번, 536건에서 고름): 6줄 + 변경 내역 6줄(처음 본 날·변경 내역 날 = 발행일 09:00, 메일 없음).
  가 2: 무역위원회공고 제2026-7호 조사개시결정(2026-04-07)·제2026-17호 공청회 개최(2026-10-15), 모두 고체 수산화나트륨 → 5. 가성소다.
  나 4: 마약류 관리에 관한 법률 시행규칙 정정(11-20) · 약사법 시행규칙 정정(06-25) · 화학물질의 등록 및 평가 등에 관한 법률 시행규칙 입법예고 정정(05-04 재입법예고, 04-13).
  요약 카드(규제 변경 0 · 법령 변경 3 · 새 해외 문서 2) 저장 전후 그대로.
- **매일(07:30 국내 확인 `run-check.ts runGazetteStep`)**: 전날~오늘 발행분 1번(하루 약 65~100건). 새 줄만 표·변경 내역, 가만 메일. 실행 기록 `regulation-gazette`(3일 연속 실패 팝업·메일 "관보(행정안전부 전자관보)").
- **화면**: 관련 법령 탭 덤핑방지관세 묶음 펼친 곳 "무역위원회 공고" 칸(발행일 · 제목 원문 · 관보 ↗, 35단계 링크 바로 위).
  품목 상세 반덤핑 줄 아래 가장 최근 공고 한 줄("공청회 개최 2026-10-15 · 관보 ↗", 짧은 이름은 제목에 든 말 그대로 `gazetteShortLabel`).
  변경 내역: 이름 = 공고 제목 원문, "관보 원문 ↗", 날짜 칸 "발행 YYYY.MM.DD / 관보", 품목 칸 = 가는 걸린 품목·나는 제목에 든 감시 법령의 관련 품목. [자세히 보기] 출처 전자관보 + 관보 원문.
  출처 줄 "관보: 행정안전부 전자관보(관보 목록 정보, 공공데이터포털)".
- **KOTRA 글로벌 공급망 인사이트(15122648)는 넣지 않는다**(2026-12-05 결정): 격주 소식지라 제목이 호수뿐이고 나라 칸이 거의 "전세계"·빈 값이라 나라별로 붙일 수 없으며, 2026년 글 19건 중 걸린 글 0.

#### 시험 기록 (2026-12-05, 37단계 처음, 코드 없이)

2026-12-05 11:37 두 API 활용 신청(키 `REGULATION_DATA_GO_KR_KEY`) 뒤 바로 정상 응답. 요청: A 6번, D 2번(1.1초 간격, 오류 0). 시험 스크립트·응답은 저장소 밖 임시 폴더.

- **A. 관보 목록 정보(15109157)** `apis.data.go.kr/1741000/ApiTotalService/getApiTotalList`(reqFrom·reqTo 발행일 필수, `type=1` json, `pageSize` 1000 까지 됨, search 제목 포함 검색).
  칸: cntntSeqNo(관보번호)·cntntSj(제목)·ofcttBookNm(정호·별권)·hopePblictDt("2026.12.04")·cmplatSeNm(편집구분: 공고·고시·대통령령·부령·총리령·법률·훈령 등)·themaSe·pblcnInstNm(발행기관)·basisLawNm(근거법령)·crtnYn(정정)·rvsnRsnMainCn(개정이유)·pdfFilePath(`/ezpdf/customLayout.jsp?contentId=…` 상대 주소, 받지 않음).
  - 2026-11-01 ~ 12-05: **2,161건**(하루 약 65건, 1000건씩 3번). 감시 법령 이름·덤핑 단어로 걸린 줄 38 → 이미 다른 출처로 잡음 17(국가법령정보 공포 7·입법예고 표 6·덤핑방지관세 표 4, 같은 날 발행) ·
    잡음 13(지방식약청 "위반업체 과태료 처분" 공고 등 법 이름만 든 처분 공고, "판정" 단어만 든 국적·건강검진 글) · **관보로만 8**.
  - 관보로만 8: 무역위원회공고(조사개시결정 2026-11-05 아크릴산 2-에틸헥실, 공청회 2026-12-02 석도강판) · 재정경제부 관세 관련 규정 입법예고 3(조정관세·할당관세·특별긴급관세, 감시 법령은 아님) ·
    우리 품목 아닌 덤핑 예고 2(봉강·H형강) · 마약류 관리에 관한 법률 시행규칙 "중 정정" 1.
  - **무역위원회 공고가 관보에 실린다**(35단계 C 대안): 2026년 제목 검색 "무역위원회" 16건(조사개시결정 7·공청회 9), "덤핑" 60건(부과 규칙·고시 25·예고 23·조사개시 7·재심·종료 5). 판정 공고는 제목에 안 보였다.
    우리 품목: 고체 수산화나트륨(5. 가성소다) 조사개시결정 2026-04-07(무역위원회공고 제2026-7호)·공청회 2026-10-15(제2026-17호) — 둘은 지금 어느 출처에도 없다. 행정예고 10-19·잠정 고시 11-06 은 이미 잡음.
  - 품목 한글 이름이 제목에 든 줄(11월~): 1(수산화나트륨). 매일 요청: 1번(그날 발행분, 1000건 안).
  - 이용조건: 전자관보는 저작권법 제7조(보호받지 못하는 저작물)라 허락 없이 자유 이용(35단계 확인, `gwanbo.go.kr/user/info/copyright.do`). 공공데이터포털 이용허락범위 제한 없음.
- **D. KOTRA 글로벌 공급망 인사이트(15122648)** `…/B410001/globalSupplyInsights/globalSupplyInsights`: 전체 **170건**(2022-06 ~ 2026-12-03, 격주 소식지).
  칸 nttSn·nttSj·smmarCn·nat·regn·kbc·othbcDt·kotraNewsUrl(dream.kotra.or.kr 게시물 화면)·realAtfileInfoList(PDF). 제목은 거의 모두 "[26.12.03] 글로벌 공급망 인사이트 185호"(호수만), 요약이 제목과 같은 글 73.
  nat: 전세계 92 · 빈 값 78 · 벨기에 1 → **나라별로 나눌 수 없다**. 32·33단계 규칙 dry-run: 넣는 글 36(2022 15 · 2023 16 · 2025 5, 품목 이름 1 = 2022 요소), **2026년 글 19건 중 0**. 빼는 글 135(모두 걸린 단어 없음).

### 한국 공공 API 3개 시험 (2026-12-05, 41단계, 시험·dry-run 만 — 코드·DB 쓰기 없음)

한 번에 하나, 1초 간격. 요청: A 30번, B 10번, C 10번(시험 1~2번 + 28종 + 증분 확인). 오류 0. 시험 스크립트·응답·결과 JSON·migration 초안은 저장소 밖 `../regulation-output/41/`.
품목은 DB 의 지금 목록(기본 28종, 추가 품목 0). UN 번호는 DB `regulation_chem_facts` 소방청(C) "UN 번호" 줄.

| 출처 | 받는 길 | 받는 칸 | 28종 걸린 수 | 지금 화면과 겹침 | 새로 아는 것 | 하루 요청(07:30 국내 확인) |
|---|---|---|---|---|---|---|
| A. 유독물 GHS(한국환경공단 15149423) | `apis.data.go.kr/B552584/kecoapi/ncisghs/ghsList` 변수 pageNo·numOfRows·searchGubun(1 영문명, 2 CAS, 3 고유번호)·searchNm·returnType(JSON). 키 `REGULATION_DATA_GO_KR_KEY` | sbstnId·casNo·sbstnNmKor·sbstnNmEng·sbstnTypeUnqno(물질 유형:고유번호, ^로 이음)·sfsgwd(신호어)·mfctrCn(M계수)·unnm(UN, ^)·pctgrmCd(그림문자 GHS01~09, ^)·hrmflnList[유해성분류항목·유해위험코드 H·분류등급·예방코드 P]. 한 CAS 에 물질 여러 개 올 수 있음(염화수소 2개). 없는 CAS 도 물질 1줄(분류 빈 값) | 28/28 찾음. **GHS 분류 있는 것 4**: 4 인산(위험, 그림 GHS05·07, 4개 분류), 5 가성소다(위험, 3개), 15 과망간산칼륨(위험, M계수 10, 그림 GHS03·05·07·09, 5개), 18 질산칼륨(경고, 2개). 나머지 24 분류 없음 | 물질 유형 = 지금 A(화학물질 정보 15149420)의 기존·인체등유해성·사고대비·등록대상 칸과 **모두 같음**. UN = 소방청과 겹침(A 가 후보를 더 줌: 인산 1805·3453, 가성소다 1823·1824). 분류 항목은 MSDS "유해성·위험성 분류"와 비슷하나 **값이 다름**(인산 MSDS 흡입3·피부1·눈1 ↔ GHS 경피4·경구4·피부1B·금속부식1. 염화칼슘은 MSDS 에만 분류 있음) | 환경부 고시 공식 분류(신호어·그림문자·H 코드·등급·M계수). 화관법 유해화학물질 표시(라벨)의 근거 | 28번, 약 29초(1초 간격). 매일 비교 값: 물질 유형·신호어·그림문자·M계수·UN·분류(항목·등급·H). 바뀌면 "공식 분류가 바뀜"(고시 개정) |
| B. 해양수산부 위험물정보(15029605) | `apis.data.go.kr/1192000/DgstInqire3/Info` 변수 pageNo·numOfRows(최대 50)·unno. XML, 같은 키 | sn·unno·imdgNm·imdgEngNm·kndCd·kndNm(종류)·kndPrdlstNm·imdgGradCd(등급)·subImdgGradDc(부위험성, P = 해양오염물질)·packngGrad(포장등급)·speclRule·fwamoDgst(소량)·mcamoDgst(극소량)·packngGdline·packngSpeclRule·mdltpPackngGdline(IBC)·tankPackng·tankPackngGdline·tankSpeclRule·emergManagtCd(EmS)·ldadngMth(적재방법)·catinMatter(격리). 한 UN 에 포장등급별로 여러 줄(과탄산 소듐 2줄). 없는 UN 은 `<items/>` totalCount 0 | UN 있는 8 모두 찾음: 4 인산 8류 III · 5 가성소다 8류 II · 6 염화암모늄 9류(UN 3077 환경유해성 물질, 해양오염물질 P) III · 12 과탄산소다 5.1류 II·III · 15 과망간산칼륨 5.1류 II · 16 과망간산소다 5.1류 II · 18 질산칼륨 5.1류 III · 20 질산칼슘 5.1류 III. **UN 없음 20**(소방청 "해당 없음" 13, 소방청 결과 없음 7: 9 초산칼륨·11 중아황산소다·13 STPP·17 티오황산나트륨·23 MAP·24 DAP·28 HPMC) | 소방청과 겹치는 것은 UN 번호·이름뿐. 소방청은 위험물안전관리법 품명(육상 저장)이라 다른 법 | 해상 운송(IMDG) 등급·부위험성·포장등급·EmS·적재방법·해양오염물질 여부 | 8번, 약 10초. 매일 비교 값: 등급·부위험성·포장등급·EmS·적재방법·특별규정. IMDG 는 2년마다 개정이라 바뀜은 드묾 |
| C. 식품첨가물공전(식약처 식품안전나라 I0950) | `openapi.foodsafetykorea.go.kr/api/{키}/I0950/json/{시작}/{끝}` (키 `REGULATION_FOODSAFETY_KEY`, 주소에 키가 들어가 출력·파일은 *** 로 가림). 한 번에 1,000건 | PC_KOR_NM·PRDLST_CD·TESTITM_CD·T_KOR_NM(시험항목)·FNPRT_ITM_NM·SPEC_VAL·SPEC_VAL_SUMUP·MXMM_VAL·MIMM_VAL·UNIT_NM·INJRY_YN·VALD_BEGN_DT·VALD_END_DT·SORC. **전체 6,895줄 = 1,000건씩 7번**(약 34초), 품목 753개. 같은 이름이 품목코드 두 개로 똑같이 나옴(D08…·D10… 등). VALD_END_DT 모두 99991231, SORC 빈 값 5,867줄 | 이름으로 **19/28**(품목 이름 그대로 9, 공전 이름으로 바꿔 10: 가성소다→수산화나트륨, 소다회→탄산나트륨, 중아황산소다→산성아황산나트륨, STPP→폴리인산나트륨, 글루콘산소다→글루콘산나트륨, MAP→제일인산암모늄, DAP→제이인산암모늄, MKP→제일인산칼륨, CMC→카복시메틸셀룰로스나트륨, HPMC→히드록시프로필메틸셀룰로스). 품목마다 기준 5~13줄(납·비소·함량 등). **없음 9**: 요소·제설용소금·과탄산소다·과망간산칼륨·과망간산소다·티오황산나트륨·질산칼슘·개미산나트륨·포도당 | 없음(지금 화면에 식품 기준 없음) | 식품첨가물로 쓸 때 기준규격(순도·납·비소 등) | 증분 1번(약 3초): 주소 끝 `/LAST_UPDT_DTM=YYYYMMDD`. **호출일 기준 7일 안만 됨**(20260101 → ERROR-303 "최대 7일까지 증분 데이터만", 20261201 → INFO-200 "해당하는 데이터가 없습니다"). 바뀐 줄이 실제로 오는 모양은 아직 못 봄 |

- **이용조건**: A·B 공공데이터포털 "이용허락범위 제한 없음", 무료. A 개발 자동승인·**운영 심의승인**(병합 담당자 키로 신청), B 개발·운영 자동승인. C 공공데이터포털 "이용허락범위 제한 없음" + 식약처 저작권정책(저작권법 제24조의2, 출처 표시).
- **눈여겨볼 것**: A 의 11. 중아황산소다(CAS 7631-90-5) 국문명이 "황산수소 나트륨"으로 온다(영문 이름은 맞는지 확인 필요, 화면에 이름은 쓰지 않을 것). A 는 분류 없는 물질도 1줄을 주므로 "검색 결과 없음"과 "분류 없음"을 나눌 수 있다.
- **추천**: B 만들기(요청 적고 자동승인, 새 정보 분명). A 만들기(운영 심의승인 뒤, 화면은 분류 있는 4종만 짧게). C 는 회사가 이 품목을 식품첨가물로 파는지 확인된 뒤(지금 용도 모두 "미확인").
- **제안 화면(만들지 않음)**: 품목 상세 "화학물질 정보(한국환경공단)" 칸 아래 A 2줄("신호어 위험 · 그림문자 부식성·경고", "공식 분류 3개 ›" 누르면 항목·등급), 분류 없으면 "공식 GHS 분류 없음" 1줄.
  "위험물(소방청)" 칸 아래 B 1줄("해상 운송(IMDG): 8류 부식성 물질 · 포장등급 II · 비상조치 F-A, S-B"), UN 없으면 "UN 번호 없음".
  C 는 MSDS 칸 아래 새 칸 "식품첨가물 기준 (식약처)" 1줄("식품첨가물공전에 실림: 수산화나트륨 · 기준 9개 ›" 펼치면 시험항목 | 기준), 없으면 "식품첨가물공전에 없음".
  출처 줄: "유독물 GHS: 한국환경공단(공공데이터포털, 이용허락범위 제한 없음)", "해상 위험물(IMDG): 해양수산부(공공데이터포털, 이용허락범위 제한 없음)", "식품의약품안전처 식품안전나라(식품첨가물공전)".
- **표**: 새 표 없이 `regulation_chem_facts`·`regulation_changes` 의 source 에 D(GHS)·E(IMDG)·F(식품첨가물)만 더하는 초안(`../regulation-output/41/migration_draft.sql`). C 는 품목 이름 대신 공전 이름이 필요해 기본 28종은 `items.ts`에 공전 이름 칸을 더하는 쪽을 제안.
- 해수부 수출입위험물 파일(15129256)은 2023년 1회성 파일이라 쓰지 않는다.

### 유독물 GHS·해상 위험물 붙임 (2026-12-05, 42단계)

41단계 추천대로 A(유독물 GHS)·B(해수부 IMDG)를 만들었다. C(식품첨가물공전)는 회사 용도 확인 뒤(보류). 코드 안 이름은 화학물질 출처 다음 글자로 **D = 유독물 GHS, E = 해상 위험물**.

- **운영 메모**: **D(유독물 GHS)는 운영 심의승인 필요 — 병합 담당자 키로 15149423 운영 신청.** E(15029605)는 운영도 자동승인. 둘 다 키 `REGULATION_DATA_GO_KR_KEY`(없으면 샘플).
- **표**: 새 표 없음. `20261205050036_regulation_chem_sources_ghs_imdg.sql`이 `regulation_chem_facts`·`regulation_changes`의 source check 에 D·E 를 더한다(F 는 넣지 않음).
  2026-12-05 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기). 반영 뒤 제약: `regulation_chem_facts_source_check` A·B·C·D·E, `regulation_changes_source_check` customs·A·B·C·D·E·law (applies·change_type 제약은 그대로).
- **처음 기준 저장(2026-12-05 14:13, 국내 확인 실제 1번, 메일 없이)**: D 47줄 · E 45줄 저장, 화학물질 추가 0 / 삭제 0 / 값 변경 0, 변경 내역 97 → 97(D·E 0줄).
  실행 기록 `regulation-chem` note "추가 0 / 삭제 0 / 값 변경 0 / D 처음 기준 저장 47줄 / E 처음 기준 저장 45줄 / 다시 시도 0회 / 알림 안 함". 카드 규제 변경 0 · 법령 변경 3 · 새 해외 문서 2(전후 같음).
  같은 실행에서 다른 출처: 법령 "새로 감시 1건"(40단계에 더한 「관세ㆍ통계통합품목분류표」 기준 저장, 개정 기록 0), 국회 법률안 새로 2(평소 매일 일).
  화면 확인(개발 서버 품목 상세): 4 인산·5 가성소다·15 과망간산칼륨 GHS 2줄 + 해상 운송 1줄, 6 염화암모늄 해상 운송 1줄만(GHS 분류 없음), 맨 아래 출처 2줄.
- **어댑터**: `_adapters/keco-ghs/`(ghsList, searchGubun=2 CAS, JSON), `_adapters/mof-imdg/`(DgstInqire3/Info, unno, XML). types·sample·real·index, 주소의 키는 `data-go-kr/common.ts`가 *** 로 가린다.
- **매일(07:30 국내 확인)**: `chem-baseline.ts buildChemBaseline`이 품목마다 A → B → C → D → E. D 는 CAS 로 28번, E 는 **같은 실행의 소방청(C) UN 번호**(= DB 에 저장되는 값)로 UN 이 있는 품목만 8번. 간격은 지금 국내 확인과 같은 300ms(부른 요청 사이만).
  화학물질 요청 하루 84 → 120번, 약 68초. 실행 기록은 지금 `regulation-chem` 한 줄에 같이(실패 줄 "D <CAS>: …", "E <CAS>: …" → 3일 연속 실패 팝업·메일 "유독물 GHS(한국환경공단)", "해상 위험물(해양수산부)").
  소방청 조회가 실패한 품목은 E 도 실패로 둔다(지난 E 줄을 지우지 않게). UN 번호가 없는 품목은 E 를 부르지 않고 줄도 없다(나중에 UN 이 생기면 "신설"로 잡힌다).
- **저장 줄**(cas + source + category):
  D: `신호어`, `그림문자`(GHS 코드, ", "), `M계수`(있을 때), `GHS 분류 > <항목>`("구분 1B (H314)"). 분류·신호어·그림문자가 모두 없으면 `GHS 분류` = "해당 없음" 한 줄. API 물질 이름·물질 유형(지금 A 와 같음)·UN(소방청과 겹침)·예방코드(P)는 남기지 않는다.
  E: `IMDG 등급`(imdgGradCd, 예 5.1), `종류`(kndNm. 5.1 도 "5 - 산화성 물질 및 유기과산화물"로 온다), `부위험성`(P = 해양오염물질), `포장등급`, `비상조치(EmS)`, `적재방법`, `특별규정`, `격리`(값 있을 때만). 모든 줄 notice_info = "UN 번호". 포장등급별 여러 줄은 칸마다 다른 값만 잇는다.
- **처음은 기준 저장만**: `regulation-check.ts planTable`이 이제 **출처별로** 처음을 본다(표에 그 출처 줄이 하나도 없으면 그 출처는 기준 저장만, 변경 내역·알림 없음, `baselineOnlySources`). 로그 "D: 처음 붙인 출처 → 기준 저장 N줄".
- **화면(품목 상세)**: "화학물질 정보(한국환경공단)" 칸 아래 유독물 GHS 2줄 — "유독물 GHS(한국환경공단) 신호어 위험 · 그림문자 부식성, 유해·자극 · M계수 10" / "› 공식 분류 N개"(펼치면 항목 | 구분·H 코드). 분류 없는 품목은 줄 없음.
  "위험물(소방청)" 칸 아래 1줄 — "해상 운송(IMDG): 등급 8(부식성 물질) · 포장등급 II · 비상조치 F-A, S-B"(부위험성 P 면 "· 해양오염물질"). UN 번호 없는 품목은 줄 없음. 글자는 `_lib/chem-extra-view.ts`.
  그림문자 이름: GHS01 폭발성 · 02 인화성 · 03 산화성 · 04 고압가스 · 05 부식성 · 06 급성 독성 · 07 유해·자극 · 08 건강 유해성 · 09 수생 환경 유해성.
  변경 내역·메일 출처 이름: "GHS 분류" / "유독물 GHS(한국환경공단)", "해상 위험물" / "해상 위험물(해양수산부)"(`change-words.ts SOURCE_INFO`). 품목 이름은 늘 우리 품목 이름.
  맨 아래 출처(국내): "유독물 GHS: 한국환경공단(공공데이터포털, 이용허락범위 제한 없음)", "해상 위험물(IMDG): 해양수산부(공공데이터포털, 이용허락범위 제한 없음)".
- **품목 추가**: 저장 때 D·E 기준도 같이 넣는다(`custom-items.ts`). 조회가 실패하면 지금 A·B·C 처럼 저장하지 않는다.
- **dry-run(2026-12-05, 저장소 밖 `../regulation-output/42/dryrun-chem.mjs`, 매일 확인과 같은 함수, DB 쓰기 없음)**: 요청 120번, 약 68초, 실패 0, 다시 시도 0.
  처음 붙인 출처 D·E → 기준 저장 D 47줄 · E 45줄, A·B·C 새 줄 0, 변경 내역 0.
  D 분류 있음 4: 4 인산(위험, 4개) · 5 가성소다(위험, 3개) · 15 과망간산칼륨(위험, M계수 10, 5개) · 18 질산칼륨(경고, 2개). 나머지 24 "해당 없음".
  E 8: 4 인산 8 III · 5 가성소다 8 II · 6 염화암모늄 9 III 해양오염물질 · 12 과탄산소다 5.1 II·III · 15 과망간산칼륨 5.1 II · 16 과망간산소다 5.1 II · 18 질산칼륨 5.1 III · 20 질산칼슘 5.1 III.
- **API 이름이 우리 품목 이름과 다른 것**(화면에는 API 이름을 쓰지 않는다. 41단계 응답 기준):
  - **11. 중아황산소다**(CAS 7631-90-5, 아황산수소나트륨): 유독물 GHS 국문명 "황산수소 나트륨"(다른 물질 이름). 분류는 없음.
  - **6. 염화암모늄**: 해수부 UN 3077 품명 "환경유해성 물질, 고체, 달리 명시된 품명이 없는 것"(염화암모늄 고유 품명이 아니라 묶음 품명).
  - 유독물 GHS 국문명이 다른 표기: 5 가성소다 "수산화 나트륨", 8 소다회 "탄산 나트륨", 12 과탄산소다 "과탄산 나트륨", 13 STPP "소디움 트라이폴리포스페이트", 14 글루콘산소다 "D-글루콘산 나트륨", 17 티오황산나트륨 "싸이오황산 나트륨", 19 글리세린 "글리세롤", 21 탄산수소나트륨 "이탄산 나트륨", 26 CMC "셀룰로스, 카복시메틸 에터, 소듐 염".
  - 유독물 GHS 국문명 없음(영문만): 3 제설용소금, 9 초산칼륨, 10 염화마그네슘, 15 과망간산칼륨, 16 과망간산소다, 18 질산칼륨, 20 질산칼슘, 22 개미산나트륨, 23 MAP, 24 DAP, 25 MKP, 27 포도당, 28 HPMC.
  - 해수부 품명이 다른 표기: 4 인산 "인산, 고체", 5 가성소다 "수산화 소듐, 고체 [가성소다]", 12 과탄산소다 "과탄산 소듐", 15 과망간산칼륨 "과망가니즈산 포타슘", 16 과망간산소다 "과망가니즈산 소듐", 18 질산칼륨 "질산 포타슘", 20 질산칼슘 "질산 칼슘".

### 위험물 지정·해제 (2026-12-07, 49단계)

담당자 피드백: "위험물이었던 것이 위험물이 아니게, 위험물이 아니었던 것이 위험물이 되는 경우를 볼 수 있어야 한다."

**A. 위험물 지정·해제 표시**(`_lib/hazmat-view.ts`, 비교 `regulation-check.ts hazmatChanges`, 매일 국내 확인)
- 품목(CAS)마다 두 가지를 판단한다.
  - 국내(위험물안전관리법): 소방청(C) "위험물안전관리법 품명"이 "해당 없음"이 아니면 위험물. 소방청에 그 CAS 가 없으면 MSDS 15번(B) "위험물안전관리법에 의한 규제"로.
  - 해상 운송(IMDG): 해양수산부(E) "IMDG 등급" 줄이 있으면 위험물. UN 번호가 없거나 IMDG 목록에 없으면 위험물 아님.
  - 조회 실패·자료 없음은 판단하지 않는다(모름 → 비교하지 않음).
- 지난번과 위험물 여부가 달라지면 변경 내역에 "값 변경" 한 줄을 더 남긴다: field "위험물 여부(국내 위험물안전관리법)" / "위험물 여부(해상 운송 IMDG)", 값 "위험물 아님" ↔ "위험물: 제1류 산화성고체 질산염류". 새 표·새 종류 없음(변경 종류 제약 그대로).
  품명·등급만 바뀌고 위험물 여부가 같으면 원래 줄(값 변경)로만 보인다.
- 화면: 변경 내역 목록 이름 "위험물 지정(국내)"·"위험물 해제(해상 운송)", 상세 태그 줄에 "위험물 지정"(남색 바탕)·"위험물 해제"(남색 테두리), 빨강 없음.
- 메일: 제목 앞 "위험물 지정 N건 · 위험물 해제 N건", 본문 맨 위 "■ 위험물 지정·해제" 묶음(아래 품목 묶음에는 다시 넣지 않음).
- 시험: `run-regulation-check.mjs --dry-run --simulate` 가 과탄산소다 품명을 "해당 없음"으로(해제), 염화칼슘을 "제1류 산화성고체 (시험용)"로(지정) 메모리 안에서만 바꿔 두 줄이 잡히는지 보여 준다(2026-12-07 확인).

**B. 소방청 자료에 없는 7개 품목 채우기**(초산칼륨·중아황산소다·MAP·STPP·티오황산나트륨·DAP·HPMC)
- 시험(2026-12-07, 안전보건공단 MSDS 목록 + 14번 운송 정보 상세 `getChemDetail141`, 요청 16번): 6개는 "UN 운송위험물질 분류정보가 없음", 중아황산소다는 UN 2693·운송 등급 8·용기등급 III. 비교로 본 질산칼륨은 UN 1486·5.1 로 소방청과 같음(다만 MSDS 적정선적명이 "질산 칼슘(POTASSIUM NITRATE)"로 잘못 적힌 것도 있어 등급·UN 번호만 쓴다).
- 국내: 이미 매일 받는 MSDS 15번 "위험물안전관리법에 의한 규제"로 판단(7개 모두 "해당 없음", 새 요청 없음).
- 해상(`chem-baseline.ts`): 소방청에 그 CAS 가 없으면 같은 실행의 MSDS 목록 UN 번호(`unNo`)로 E 를 찾는다(notice_info "UN 2693 (MSDS)"). MSDS 에도 UN 이 없으면 E "UN 번호 = 해당 없음"(notice_info "MSDS") 한 줄. 14번 상세는 부르지 않는다(목록 UN 번호로 충분, 요청 늘지 않음).
- MSDS 근거 E 줄은 표에 하나도 없던 첫날 기준 저장만(변경 내역 없음). 2026-12-07 dry-run: 12줄(중아황산소다 IMDG 8등급 6줄 + 6개 품목 "UN 번호 해당 없음"), 변경 내역 0건. 해상 위험물 줄이 더 생겨 E 조회는 8 → 9품목(+1번).
- 품목 상세 해상 줄: MSDS UN 으로 찾은 것은 끝에 "UN 번호는 MSDS 기준".

**C. 해상 위험물 법령 감시**(`law-watch.ts`, 감시 37 → 39건)
- 「위험물 선박운송 및 저장규칙」(해양수산부령, 현행 2022-02-17 공포·2022-05-18 시행), 「위험물 선박운송 기준」(해양수산부고시 제2026-67호, 2026-06-21). 국가법령정보 검색으로 이름 확인(2026-12-07).
- 해당 여부 "공통 적용", 관련 품목 = 해상 운송 위험물(E "IMDG 등급" 있는 품목, `law-items.ts` 목록 imdg).
- 처음은 "새로 감시" 기준만. 2026-12-07 dry-run 에서 입법예고 「위험물 선박운송 및 저장규칙 일부개정령안」(의견 마감 2027-01-20)이 새로 걸림.

### 할당관세 감시 (2026-12-07, 50단계 1)

- 감시 목록에 「관세법 제71조에 따른 할당관세의 적용에 관한 규정」(대통령령, 현행 2026-06-30 공포·2026-07-01 시행)을 더했다(감시 39 → 40건). 「…조정관세의 적용에 관한 규정」은 우리 품목이 없어 넣지 않았다.
- 별표는 국가법령정보 법령 본문 조회의 별표 글자(줄 그림 표: 4자리 호 │ 소호 │ 품명 │ 규격 등 │ 세율 │ 한계수량). `_lib/tariff-quota.ts`가 세율이 찬 항목만 골라 품목 HS 6자리와 앞자리로 맞춘다.
  2026-07-01 판: 항목 381, 세율 있는 항목 192, 우리 품목 2개 — **2. 요소**(3102.10, 세율 0%, 수입 전량), **24. DAP**(3105.30 인산이암모늄, 비료 제조용, 세율 0%, 수입 전량).
- 관련 품목(관련 법령 탭·품목 상세): `law-items.ts RULE_ITEMS`에 요소·DAP(별표 근거). 규정이 개정되면 사람이 고친다.
- 개정되면: 메일 "■ 확인할 것"에 새 판 별표의 우리 품목 한 줄(본문 1~2번 요청), 변경 내역 상세 "안내"에도 그 판의 우리 품목(`detail-actions.ts`).
- 2026-12-07 dry-run: 법령 "새로 감시 1건"(기준). 입법예고 「…할당관세의 적용에 관한 규정 일부개정령안」(의견 마감 2026-12-11)이 바로 걸림.

## 해외 규제 (해외 9곳, 2026-12-02 · 인도 더해 10곳, 2026-12-04)

해외 9곳 공식 사이트에서 우리 품목과 관련된 규제·법령 문서를 매일 찾아 새로 나온 것을 "해외 규제" 탭에 보여 준다.
**우리가 요약·번역하지 않는다**: 화면에는 원문 제목 그대로 + 원문 링크. `regulation_changes`(변경 내역)와 알림 메일에는 넣지 않는다.
한국 쪽 매일 비교(`run-regulation-check.mjs`)와 따로 돈다. 해외가 실패해도 한국 비교는 멈추지 않는다.

### EU 수입 조치(TARIC) 시험 — Access2Markets (2026-12-05, 43단계, 시험·dry-run 만 — 코드·DB 쓰기 없음)

TARIC 조회 화면(`ec.europa.eu/taxation_customs/dds2/taric/`)은 ec.europa.eu robots.txt Disallow 라 쓰지 않고, 같은 자료를 보여 주는 집행위 Access2Markets 화면이 스스로 부르는 JSON 주소만 불렀다(화면 HTML·`/search?` 주소는 부르지 않음).
**공식 문서가 있는 API 가 아니다** — 예고 없이 바뀔 수 있다(화면에는 적지 않는다). User-Agent `regulation-monitor/1.0`, 한 번에 하나, 1.1초 간격. 스크립트·응답·결과는 저장소 밖 `../regulation-output/43/`.

- **요청 36번**(상한 60): robots 1 · 가성소다 시험 4(tariffs CN→DE·FR·NL, lastupdate 1) · 28종 × CN 28 · 글루콘산소다 × IN·VN·KR 3. 403·429·503·사람 확인 0, 응답 0.3초 안팎.
- **robots.txt**(`trade.ec.europa.eu/robots.txt`): `User-agent: *` 는 `/wp-login.php`, `/access-to-markets/*/search?` 만 막음 → `/access-to-markets/api/…` 허용.
- **주소**: `…/access-to-markets/api/tariffs/get/{HS}/{원산지}/{도착국}?lang=EN`, `…/api/lastupdate/tariffs/{원산지}/{도착국}/{HS}?lang=EN`(→ `{"timestamp":…,"dateFormatted":"04 December 2026"}`).
- **응답 모양**: 배열 = 세분 품목 묶음 [{code(늘 null), description(세분 설명 원문), measures[]}]. HS6 하나에 묶음 1~13개(HPMC 13), measures 3~32줄.
  measure 칸: type·measureType(번호)·origin(“ERGA OMNES”, “China”)·geographicalArea(1011, CN)·tariffFormula(“5.50%”, “3.00 EUR”, 회사별 반덤핑은 null)·regulationId(R2307520)·startDate·endDate(dd/mm/yyyy, 끝 없음은 01/01/3000 또는 null)·additionalCodeId·Text(회사)·footnotes[{code,type,text(HTML)}]·conditions[{description, certificateDescription, tariffFormula}].
  회사별 반덤핑 세율은 **conditions 의 tariffFormula**에 있다(서류를 내면 회사 세율, 아니면 기본 세율).
- **도착국**: 281512 CN→DE·FR·NL 응답이 글자 하나까지 같음 → EU 공통 조치라 DE 하나만 본다.
- **나온 조치 종류(28종 × CN)**: 103 Third country duty 59 · 107 Low-value consignment customs duty 58 · 117 Suspension(선박용) 26 · 122 Non preferential tariff quota 7 · 109 Supplementary unit 6 · 112 Autonomous tariff suspension 5 · 695 Additional duties 5 · 552 Definitive anti-dumping duty 3 · 105 Non preferential duty under end-use 2 · 123 1.
  수입 금지·감시·수량 제한 종류는 0(이 주소는 관세 조치만 주는 것으로 보인다. 다른 주소는 시험하지 않음).
- **dry-run 표(일반 관세가 아닌 조치, 원산지 CN)**:

  | 품목 | HS6 | 조치 종류 | 원산지 | 세율·내용 | 근거 규정 | 시작·끝 | 추가 코드 |
  |---|---|---|---|---|---|---|---|
  | 14. 글루콘산소다 | 291816 (건조 글루콘산나트륨) | 552 확정 반덤핑관세 | 중국 | 53.20%(그 밖의 회사) | R2307520 → 32023R0752 | 2023-04-14 ~ | A999 Other |
  | 14. 글루콘산소다 | 291816 | 552 확정 반덤핑관세 | 중국 | 5.60%(서명 송장 제출 시), 아니면 53.20% | R2307520 | 2023-04-14 ~ | A972 Shandong Kaison Biochemical |
  | 14. 글루콘산소다 | 291816 | 552 확정 반덤핑관세 | 중국 | 27.10%(서명 송장 제출 시), 아니면 53.20% | R2307520 | 2023-04-14 ~ | A973 Qingdao Kehai Biochemistry |
  | 27. 포도당 | 170230 (세분 3종, 5줄) | 695 추가 관세 | ERGA OMNES(각주: 러시아·벨라루스에서 직간접 수출된 것만) | 세율 칸 없음 | R2512270 → 32025R1227 | 2025-07-20 ~ | - |

  뺀 것: 3. 제설용소금 105(용도별 세율 0%·1.70 EUR/t)는 일반 관세 감면. 나머지 25종은 일반 관세 말고 0건.
  원산지 IN·VN·KR(글루콘산소다만): 0건 → EU 반덤핑은 중국산에만.
- **regulationId → CELEX 규칙(찾음, 추정)**: `R` + 연도 2자리 + 번호 4자리 + 끝자리 1(판 구분) → `3` + 연도 4자리 + `R` + 번호. 예 R0317890 → 32003R1789, R2307520 → 32023R0752, R8726581·R8726583 → 31987R2658(EU 관세품목분류 규정 2658/87과 맞음), R2603820 → 32026R0382.
  EUR-Lex 대조는 이번에 하지 않았다(요청 대상 아님).
- **eu-cellar 와 겹침**: 위 근거 규정 7개 모두 eu-cellar 저장 문서(17건, 2026년분)에 없음 → **0 겹침**. eu-cellar 는 새로 공포된 규정만 잡아, 2023년부터 걸려 있는 글루콘산소다 반덤핑은 A2M 으로만 보인다.
  eu-cellar 의 반덤핑 문서 2건(2026/65 요소·질산암모늄 혼합물 러시아 등, 2026/2579 러시아 요소 조사 종료)은 우리 HS6 × 중국 조회에는 나오지 않는다(원산지가 다름).
- **이용조건**: 사이트 하단 Legal notice = 집행위 공통(`ec.europa.eu/info/legal-notice_en`, CC BY 4.0, 출처 표시·바꾼 점 표시, 2026-12-04 확인).
- **제안(만들지 않음)**:
  - 해외 규제 탭 EU 칸 "EU 수입 조치(참고)" 묶음: 품목 | 조치 | 원산지 | 세율 | 시작 | 근거 규정(EUR-Lex 원문 ↗). 품목 상세 1줄 "EU: 반덤핑 53.2% (중국산, 2023-04-14~, 회사별 5.6~27.1%)".
  - 고르는 조치: 반덤핑·상계(55x)·세이프가드·수입 금지·감시·수량 제한. 695 추가 관세는 각주가 다른 나라(러시아·벨라루스)만 가리키면 뺀다. 105·109·112·117·122·123 은 일반 관세라 뺀다.
  - 매일 비교: 줄 열쇠(HS6·원산지·조치 번호·근거 규정·추가 코드·세분 설명) → 생김(신설)·없어짐(종료)·세율·시작·끝 바뀜. 처음은 기준 저장만.
  - 하루 요청(06:30 해외 확인): lastupdate 1번 → 날짜가 지난번과 같으면 끝(1번, 약 1초). 바뀌었으면 28 HS6 × CN 28번(약 35초). 원산지를 늘리면 원산지마다 28번.
  - 출처 줄: "EU 수입 조치: European Commission, Access2Markets (CC BY 4.0)".
  - 표 초안 `../regulation-output/43/migration_draft.sql`: 새 표 `regulation_overseas_measures`(source `eu-a2m`), RLS 켜고 service_role 만.

### EU 수입 조치(참고) 만듦 (2026-12-05, 44단계)

- **공식 문서가 있는 API 가 아니다**: Access2Markets 화면이 스스로 부르는 JSON 주소를 쓴다. 예고 없이 바뀌면 조회가 실패하고, 실행 기록 `regulation-overseas-eu-a2m` 에 실패가 쌓여
  **"3일 연속 실패" 알림("해외 규제 · EU 수입 조치(Access2Markets)")으로 안다**(SITES 에 넣어 자동). 화면에는 이 말을 적지 않는다.
- **먼저 확인(2026-12-05)**: lastupdate 를 IN/DE/291816 · VN/DE/170230 · CN/DE/391239 로 3번 → 모두 `1796373081000`("04 December 2026", 43단계 CN/DE/281512 와 같음) → 자료 전체의 갱신 시각.
- **표** `regulation_overseas_measures`(`20261205053231_regulation_overseas_measures.sql`): 같은 줄 = source + hs6 + origin + measure_type + regulation_id + goods_desc.
  칸 rate(기본 세율)·company_rates(회사별 세율 범위)·company_count·start_on·end_on·celex·celex_ok·is_active. RLS 켜고 service_role 만(다른 regulation_overseas_* 와 같음).
  같은 파일이 `regulation_overseas_docs.source` 에 `eu-a2m` 을 더한다(바뀐 조치를 해외 문서 한 줄로 남기려고).
- **어댑터** `_adapters/overseas/eu-a2m/`(types·sample·real·index, 키 없음 → 기본 실제, `--sample` 이면 샘플). SITES `eu-a2m`: 간격 1.1초, 동시 1, 상한 100번.
  403·429·503·JSON 아닌 응답이면 그 사이트만 멈춤(SiteStopError, 우회 없음). 화면(HTML)·`/search?` 는 부르지 않는다.
- **매일(06:30 해외 확인, `overseas-check.ts` → `_lib/eu-measures.ts`)**: lastupdate 1번 → 지난 성공 실행 기록 note 의 "A2M 갱신 …"·"HS목록 …"과 같으면 끝(요청 1번, 약 1초).
  다르면 품목 HS6(28개) × 원산지 CN·IN·VN = 84번 + 아직 확인 안 된 CELEX 를 EU 출판국 CELLAR 에 1번(약 2분). 올해 이력(--load-history)에서는 건너뛴다(지금 걸린 조치만 봄).
- **고르기**(`eu-a2m/real.ts pickMeasures`): 1xx(일반 관세·특혜·할당·관세 중지·보충 단위·소액 화물 관세)는 뺀다. 695 추가 관세는 각주가 다른 나라만 가리키면 뺀다(포도당: 러시아·벨라루스산만 → 뺌).
  회사별 줄(추가 코드, A999 "Other" 빼고)은 한 줄로 묶어 회사 세율 범위(서류를 내는 조건의 세율)로.
- **비교**: 생김(신설)·끝남(종료)·세율·회사별 세율·시작일·끝일 바뀜(변경). 처음(표가 빌 때)은 기준 저장만. 그 뒤 바뀐 것은 `regulation_overseas_docs` 한 줄
  (문서 종류 "EU 수입 조치 신설/종료/변경", 제목 한국어, 번역 안 함 → 해외 규제 목록·"새 해외 문서" 카드). 조회가 실패한 HS6 × 원산지의 줄은 끝남으로 보지 않고, 품목을 줄인 시험 실행(--item)은 끝남을 보지 않는다.
- **원문 링크**: 근거 규정 번호 → CELEX(43단계 규칙, `eu-measures-view.ts regulationCelex`). CELLAR 에서 그 번호가 확인된 것(celex_ok)만 EUR-Lex 원문 ↗, 아니면 번호만.
  **확인 방법(2026-12-05 바꿈)**: EU 출판국 CELLAR 자원 주소 `https://publications.europa.eu/resource/celex/<번호>` 에 HEAD 1번씩(리다이렉트 따라가지 않음, `eu-a2m/real.ts checkCelex`).
  2xx·3xx = 있음(있는 번호는 303 으로 CELLAR 문서에 연결), 404 = 없음, 그 밖(5xx·시간 초과) = 확인 못 함. 없음·확인 못 함은 celex_ok=false 로 남아 **다음 날 다시** 본다(갱신이 없는 날에도, 번호마다 1번).
  User-Agent `regulation-monitor/1.0`, 간격 1.1초(eu-a2m 사이트 규칙 그대로). robots.txt(User-agent *)는 /resource 를 막지 않는다(2026-12-05 확인).
  403·429 면 그날 CELEX 확인만 멈춘다. CELEX 확인 실패는 조회 실패로 세지 않는다(링크만 늦게 붙음). 실행 기록 note: "CELEX 있음 N개", "CELEX 없음 …", "CELEX 확인 못 함: …".
  바꾼 까닭: 처음 쓴 SPARQL 창구가 2026-12-05 가장 가벼운 질의에도 504(6가지 질의 모두, 같은 창구를 쓰는 EU 관보 매일 확인은 12-04 까지 성공). 자원 주소는 같은 날 32023R0752 → 303, 없는 번호 32099R9999 → 404 로 바로 답했다.
- **2026-12-05 CELEX 확인 저장**: 바꾼 코드로(`../regulation-output/44/celex-save.mjs`, 해외 확인 전체는 돌리지 않음, 요청 2번: lastupdate 1 + HEAD 1) 32023R0752 있음 → 글루콘산소다 1줄 celex_ok=true.
  해외 탭 EU 묶음 "32023R0752 원문 ↗", 품목 상세 "EU: 반덤핑 53.2% (…) 원문 ↗" 링크 확인. 해외 문서 eu-a2m 줄 0 그대로.
- **고친 것(같은 날)**: 지난 실행 기록 note 에서 갱신 시각·HS 목록을 읽을 때 뒤 쉼표까지 읽어(`\S+`) 늘 "바뀜"으로 보고 매일 84번을 다 부르던 것을 쉼표 앞까지만 읽게 고침(`loadMeasureState`). 고친 뒤 갱신 없는 날 요청 2번.
- **화면**: 해외 규제 탭 나라 "전체"·"EU" 에서 목록 위 접힌 묶음 "EU 수입 조치(참고) · 조치 N건"(`_components/eu-measures-box.tsx`): 품목 | 조치 | 원산지 | 세율(회사별 범위) | 기간 | 근거 규정.
  품목 상세 해외 줄 "EU: 반덤핑 53.2% (중국산, 2023-04-14~, 회사별 5.6~27.1%)"(`overseas-screen.ts loadOverseasLawLines`, 링크는 CELEX 확인된 것만).
  출처 줄(해외): "EU 수입 조치: European Commission, Access2Markets (CC BY 4.0)".
- **dry-run(2026-12-05, `run-overseas-check.mjs --dry-run --source=eu-a2m`, 표 적용 전이라 빈 표로 봄)**: 호출 88번(lastupdate 1 + 84 + CELLAR 3(504 다시 시도 2)), 132초, HS6×원산지 실패 0.
  기준 저장 1줄: 14. 글루콘산소다 · HS 291816 · 중국 · 552 확정 반덤핑 53.20% · 회사별 5.60%~27.10%(2곳) · 2023-04-14~ · R2307520 → 32023R0752(확인 못 함). 인도·베트남산 0. 카드 0 · 3 · 2 그대로.

### 9곳 (2026-12-01 약관, 2026-12-02 robots.txt·실제 응답 확인. 모두 인증키 없음)

| 열쇠(source) | 나라·출처 | 요청 주소(근거) | 방식 | 간격·상한 | 지킬 것 |
| --- | --- | --- | --- | --- | --- |
| `cn-gov` | 중국 국무원 | `https://www.gov.cn/zhengce/zuixin/ZUIXINZHENGCE.json` (목록 화면이 읽는 파일) | 최신 정책 목록(1,118건) 중 since 이후 줄의 제목에 중국어 이름 + **본문 검색**(아래 "중국 2곳 본문 검색") | 1초, 100번 | 출처 표기. **공산당 내부 문서 빼기**: 주소가 `/zhengce/content/`(국무원·국무원판공청 발문, "发文机关" 칸)인 것만. `/zhengce/<연월>/`·`/xinwen/`(中共中央·中办 문서, 당·국무원 공동 포함)은 뺀다 |
| `cn-mem` | 중국 응급관리부 | `https://www.mem.gov.cn/gk/tzgg/index.shtml`, `index_1.shtml`, `index_2.shtml` | 통지·공고 목록을 since 전 날짜가 나올 때까지(2026년 6쪽) 제목에 중국어 이름 + **본문 검색** | 1초, 120번 | 출처 표기. robots.txt 없음 |
| `vn-vanban` | 베트남 정부 법령문서 | `https://vanban.chinhphu.vn/` 검색창 폼 제출(POST, 숨은 칸·쿠키는 첫 화면에서) | 베트남어 이름 검색(옛 표기·국제 표기 함께, 2026-12-04), 첫 쪽에서 since 이후 전부(다음 쪽은 넘기지 않음). 제목에 검색어가 단어 단위로 있는 줄만 남긴다(사이트는 글자 일부도 맞춤). 제목 규제 단어 "tiền chất"·"hóa chất"도 묻는다. 결과 표가 없는 응답이면 폼을 다시 받아 2번까지 다시 묻는다 | 1초, 150번 | 출처 표기. robots `Allow: /` |
| `jp-egov` | 일본 e-Gov 법령검색 | `https://laws.e-gov.go.jp/api/2/keyword` (명세 `api/2/swagger-ui/lawapi-v2.yaml`) | 일본어 이름으로 법령 본문 검색, 개정 공포일 최신 순 100건씩(next_offset) since 전 날짜까지. 부분 일치뿐인 품목은 뺀다(아래). 0건이면 HTTP 404 `404001` | 1초, 100번 | 출처 표기. 가공(번역)하면 "원자료를 가공했음" 표기. 일본 정부가 만든 것처럼 보이게 하지 않음 |
| `au-frl` | 호주 연방법령등록부 | `https://api.prod.legislation.gov.au/v1/titles?$top=500&$skip=…&$orderby=makingDate desc` (명세 `swagger/v1/swagger.json`) | 제정일 최신 순 500건씩 since 전까지, 제목에 영어 이름(단어 단위). `$skip`은 아직 실제 확인 전(다음 쪽이 같으면 오류로 멈춤) | **10초**(robots Crawl-delay 10), 80번. 현지 08:00~20:00(UTC+10) 피함 | CC BY 4.0: 정해진 문구 + 받은 날짜 + 라이선스 링크. 원문 `https://www.legislation.gov.au/<id>/latest/text` |
| `us-fr` | 미국 연방관보 | `https://www.federalregister.gov/api/v1/documents.json` | 영어 이름 + "CAS" + "HS 6자리(2905.45)"를 `\|`(또는)로, 기관 10곳, 발행일 since 이후 전부(100건씩 쪽). 2·3번은 이름 없이 CAS·HS만 | 1초, 100번 | 출처 표기. robots는 화면 검색(`/documents/search`)만 막음 |
| `uk-leg` | 영국 legislation.gov.uk | `https://www.legislation.gov.uk/secondary/data.feed?text=…&results-count=50&sort=published&page=…` (Atom) | 영어 이름 + "CAS"를 `OR`로, 하위법령 본문 검색. 발행일 최신 순으로 since 전 날짜가 나올 때까지, 제목이 "Correction Slip"(정정표)으로 시작하면 뺌 | **5초**(robots Crawl-delay 5), 100번(사이트 규칙 5분 1,500번, 5초 간격이라 5분 60번) | "영국 공공정보 라이선스(Open Government Licence)에 따른 공공부문 정보를 포함함". `data.pdf`·`data.docx`(robots 막음) 쓰지 않음 |
| `at-ris` | 오스트리아 연방법령정보시스템 | `https://data.bka.gv.at/ris/api/v2.6/Bundesrecht?Applikation=BgblAuth&Suchworte=…&DokumenteProSeite=OneHundred&Seitennummer=…&Kundmachung.Von=<since>` (예제 `Content/Examples.zip`) | 독일어 이름으로 연방관보 본문 검색, 발행일 since 이후 전부(Hits 만큼 쪽) | **2초·동시 1개**(OGD 안내 "초당 0.5회"), 100번. 대량 요청은 현지 밤 20:00~05:00만 | CC BY 4.0, "출처: 오스트리아 연방법령정보시스템". `www.ris.bka.gv.at`는 프로그램 요청에 사람 확인 화면(503)이라 쓰지 않는다(화면 링크만 ELI 주소) |
| `se-riksdag` | 스웨덴 의회 공개데이터 | `https://data.riksdagen.se/dokumentlista/?sok=…&doktyp=sfs&utformat=json&sort=datum&sortorder=desc&sz=200&p=…` | 스웨덴어 이름으로 법령집(SFS) 본문 검색 전부 받아 부제 "t.o.m. SFS 2026:…"(올해 개정) 또는 제정일 since 이후만 | 1초, 100번 | "출처: 스웨덴 의회"(Källa: Sveriges riksdag). 의회 이름·로고를 우리 서비스 이름처럼 쓰지 않음. 시행일은 정부 법령 등록부(rkrattsbaser.gov.se/sfsr, 1초, 문서마다 1번) |
| `in-dcpc` | 인도 화학석유화학부 QCO 공고 목록 (2026-12-04) | `https://chemicals.gov.in/petrochemicals-bis-standard` 한 장(서버가 그린 표, 쪽 나눔 없음, 153줄) | 목록 전부의 제목에서 영어 이름(단어 단위) + 인도용 다른 이름 `IN_ALT`. 연도 상관없이(`allYears`) | 1초, 10번(하루 1번) | 정확히 옮기고 출처를 밝히면 무료로 다시 실을 수 있음(사이트 Website Policies). robots.txt 403(읽을 수 없음) |

- User-Agent는 `regulation-monitor/1.0`(우리 이름·메일 없음). 요청이 실패하면(네트워크·429·5xx) 2번까지 다시 시도(간격 2배·4배, Retry-After가 있으면 그만큼). 다시 시도도 상한에 센다.
- 미국 기관 11곳(`us-fr/real.ts` `US_AGENCIES`, 2026-12-02 기관 목록에서 확인): EPA, FDA, ITA, USITC, CBP, OSHA, PHMSA, USTR, BIS, AMS, DEA(2026-12-10 100단계, 처분·업체 등록 공지는 버림, `us-fr/dea.ts`).
- 문서 번호(doc_key): 중국 2곳 원문 주소, 베트남 docid, 일본 law_id(개정돼도 같은 문서), 호주 id, 미국 document_number, 영국 id 주소, 오스트리아 ID, 스웨덴 dok_id.
- 제목 맞추기(목록형 3곳): 중국어는 글자 포함, 영어는 단어 단위(앞뒤가 글자·숫자가 아님, 대소문자 무시. "glycerol"이 "Triacylglycerol"에 걸리지 않게).
  검색형 6곳은 사이트 검색 결과 그대로(본문 일치).
- **일본 부분 일치 빼기(2026-12-03 결정)**: "グリセリン"이 "ニトログリセリン"에, "リン酸"이 "ステアリン酸"에도 걸린다. 응답 문장 조각(3개·40자)에서 검색어가 나온 자리마다
  바로 앞 글자가 가타카나(・ 제외)이면 그 품목은 부분 일치뿐이라 그 품목 결과에서 뺀다(`jp-egov/real.ts` `onlyPartialMatch`). 걸린 품목이 모두 부분 일치인 문서만 빠지고,
  진짜 일치가 하나라도 있으면 그 품목으로 남는다. 2026-12-03: 46건 → 40건, 기존 줄 11건은 부분 일치 품목만 관련 품목에서 빠짐.

### 중국 2곳 본문 검색 (2026-12-03, 20-2단계, `_lib/cn-body.ts`)

중국 규제 문서는 제목에 물질 이름이 거의 없어(예: "将3-氯丙炔等5种化学品纳入《危险化学品目录》") 제목 규칙만으로는 2026년 0건이었다.
그래서 올해 문서의 본문 페이지 HTML 을 문서마다 한 번 열어 (1) 품목 중국어 이름, (2) 화학물질 규제 단어, (3) 시행일을 찾는다. **첨부 파일(PDF·WPS)은 받지 않는다.**

- 본문 영역: 국무원 `#UCAP-CONTENT`, 응급관리부 `#content`(없으면 `.Section0`). style·script 를 먼저 지운다. 둘 다 없으면 그 문서만 "본문 못 찾음"(12/3: 0건).
- robots: 국무원 `/zhengce/zuixin/`·`/zhengce/content/` 허용, 검색 `sousuo.www.gov.cn` 은 robots 가 모두 막아 쓰지 않는다. 응급관리부 robots.txt 없음(404). 국가법령DB flk.npc.gov.cn 은 쓰지 않는다(robots 금지).
- 남기는 규칙:
  - 제목에 품목 이름이 있으면 그대로 남김(전과 같음). 본문에 품목 이름이 있으면 그 품목을 관련 품목으로.
  - 품목 이름은 없고 규제 단어만 있으면 남기되 관련 품목은 비우고(화면 "확인 필요"), 걸린 단어를 matched_terms 에.
  - 둘 다 없으면 남기지 않는다.
- **규제 단어**(12/3 담당자 결정, 1단계 시험으로 고름):
  | 단어 | 한국어 뜻 | 쓰는 방법 | 고른 이유 |
  | --- | --- | --- | --- |
  | 易制毒 | 마약 원료로 쓰일 수 있는 화학품 | 제목·본문 | 易制毒 수출 목록 조정 공고 2건이 걸려야 한다(목록은 첨부에만) |
  | 易制爆 | 폭발물 원료로 쓰일 수 있는 화학품 | 제목·본문 | 국무원 불꽃놀이 안전감독 의견 |
  | 化学品目录 | 화학품 목록 | 제목·본문 | 위험화학품 목록에 물질을 넣는 공고·후속 통지 |
  | 监控化学品 | 감시 대상 화학품 | 제목·본문 | 12/3 0건이지만 뜻이 맞아 남김 |
  | 危险化学品 | 위험화학품 | 제목에 있을 때, 또는 본문에 "危险化学品安全管理条例"·"危险化学品目录"가 있을 때만 | 본문에만 나오는 경우는 안전생산의 달·보험·경진대회 같은 일반 행정 문서가 많았다(응급관리부 18건 중 절반 넘게). "危险化学品安全法"은 법률 퀴즈·법치정부 보고에 걸려 뺐다 |
  | (进出口) | 수출입 | 쓰지 않음 | 국무원 11건 중 거의 다 일반 무역·투자·입출국 문서 |
  - 제목에 "竞赛"(경진대회) 또는 "委员人选"(위원 모집)이 있으면 규제 단어가 걸려도 남기지 않는다. "征求意见"(의견 수렴)은 남긴다.
- **기억 표** `regulation_overseas_body_checks`(`20261203080029_regulation_overseas_body_checks.sql`): source + doc_key 유일, checked_at, found_body,
  name_hits("번호:중국어 이름"), rule_hits, snippets(걸린 말 → 앞뒤 30자), effective_on·effective_on_multi·effective_source. 본문 전체 글자는 저장하지 않는다.
  걸리지 않은 문서도 남긴다. 본문을 받다 실패한 문서는 넣지 않고(다음 실행에서 다시) 실패로 기록한다. RLS 켜고 정책 없음, `service_role`만.
  - 매일 실행은 목록(최근 30일)에서 이 표에 없는 문서만 본문을 받고, 있는 문서는 표의 결과를 다시 써서 걸린 문서가 꺼지지 않게 한다.
  - `--recheck-body`: 기억을 무시하고 본문을 다시 받는다(이름·단어를 바꿨을 때. `--source=`, `--dry-run`, `--load-history`와 같이).
- **2026-12-03 올해 이력**(`--load-history --since=2026-01-01 --source=cn-gov,cn-mem`): 본문 187건(국무원 87, 응급관리부 100), 요청 194번, 약 105초, 실패 0, 본문 못 찾음 0.
  남긴 문서 9건(국무원 3, 응급관리부 6), 모두 규제 단어로(품목 이름으로 0), 시행일 3건(국무원 11-05 결정 → 2026-11-05, 약품관리법 실시조례 → 2026-05-15, 응급관리부 2026년 제3호 공고 → 2026-04-16).
  | 사이트 | 날짜 | 문서 | 걸린 단어 |
  | --- | --- | --- | --- |
  | 국무원 | 11-05 | 国务院关于修改和废止部分行政法规的决定 | 危险化学品(본문 "危险化学品安全管理条例") |
  | 국무원 | 09-17 | 国务院办公厅关于进一步加强烟花爆竹全链条安全监管的意见 | 易制爆 |
  | 국무원 | 01-27 | 中华人民共和国药品管理法实施条例 | 易制毒 |
  | 응급관리부 | 10-12 | 《危险化学品事故应急救援规程（征求意见稿）》意见 수렴 통지 | 危险化学品(제목) |
  | 응급관리부 | 09-22 | 商务部等5部门关于调整《向特定国家（地区）出口易制毒化学品管理目录》的公告 | 易制毒 |
  | 응급관리부 | 09-21 | 《危险化学品经营许可证管理办法(修订征求意见稿)》의견 수렴 통지 | 危险化学品(제목) |
  | 응급관리부 | 06-01 | 商务部等5部门公布调整《…出口易制毒化学品管理目录》的公告 | 易制毒 |
  | 응급관리부 | 04-30 | 关于认真做好3-氯丙炔等5种危险化学品安全监管工作的通知 | 化学品目录, 危险化学品 |
  | 응급관리부 | 04-16 | 公告（2026年第3号）：将3-氯丙炔等5种化学品纳入《危险化学品目录（2015版）》 | 化学品目录, 危险化学品 |
  제목 번역 9건(`--translate-titles --limit=20`, 실패 0). 매일 실행 `--dry-run`: 중국 2곳 목록 1번씩, 본문 0건(최근 30일 13건 모두 기억), 1.4초.
- **화면**: 규제 단어로만 걸린 문서는 관련 품목 칸에 "확인 필요"(남색) + (i)(`_components/body-match-info.tsx`):
  "제목·본문에 우리 품목 이름은 없고 '危险化学品(위험화학품)' 같은 규제 단어가 있어 보여 줍니다. 관련 품목은 원문에서 확인해 주세요." + 걸린 단어(한국어 뜻) + 앞뒤 문장.
  본문에서 품목 이름을 찾은 문서는 태그 옆 (i)에 "본문에서 찾음" + 이름 + 앞뒤 문장. 맨 아래 [출처·라이선스 보기] "해외" 묶음 둘째 줄:
  "중국은 문서 본문에서 품목 이름과 화학물질 규제 단어를 찾습니다. 첨부 파일 안은 보지 않습니다."

### 품목 외국어 이름 (`_lib/overseas-names.ts`)

- items.ts는 고치지 않는다. 품목 번호 → `{ en, zh, ja, vi, de, sv, source(근거), enCheck, enAlt?, enAltSource? }`.
- 근거: **Wikidata(CC0)**에서 CAS(속성 P231)로 찾은 항목 하나의 이름표. 2026-12-02 한 번만 조회했다(실행 때 자동으로 찾지 않는다).
  Wikimedia 규칙: User-Agent `regulation-monitor/1.0 (팀 저장소 주소)`(Wikidata 요청에만), 모든 요청에 `maxlag=5`, 한 번에 하나씩 1초 간격,
  maxlag·429면 Retry-After만큼 기다림, `wbgetentities`는 Q번호를 `|`로 묶어 한 번에. 29번 호출(검색 28 + wbgetentities 1), 44.1초.
  (robots.txt는 `/w/`를 막는다. 2026-12-02에는 기본 28종 조회 한 번만 API를 썼고, **2026-12-04 담당자 결정: 추가 품목 이름 찾기에 한해 API 규칙(User-Agent, maxlag=5, 1초 간격)을 지켜 계속 사용**한다(품목 추가 때 + 해외 매일 확인 때 다시 찾기 하루 최대 5품목, 아래 "추가 품목 해외 검색 이름").)
- 같은 CAS에 항목이 여러 개면 모두 비움(26. CMC, 27. 포도당). 이름표가 없는 칸도 비움: 13 ja, 14 vi·sv, 23 vi·sv, 24 sv, 28 vi. 빈 칸 19개 → 그 언어 사이트에서 그 품목은 건너뛴다.
- 중국어는 간체(zh-hans) → zh-cn → zh. **2. 요소 중국어는 Wikidata 별칭 "尿素"**(이름표 "脲"은 한 글자라 다른 물질 제목에도 걸려 쓰지 않음, 2026-12-02 결정, 별칭 1번 조회).
- 영어는 한국환경공단 화학물질 정보 API 영문명과 맞춰 봤다(`enCheck`). 다른 6종(4·11·23·24·25·28)은 **환경공단 영문명도 함께 검색**한다(`enAlt`, `;`로 나뉜 것은 하나씩, 근거 "한국환경공단 화학물질 정보 API, 2026-12-02").
- 미국·영국은 이름이 없어도 CAS(미국은 HS 6자리도)로 찾는다(26·27도 여기서는 찾음).
- **추가 품목**(`regulation_custom_items`)은 이 파일이 아니라 아래 "추가 품목 해외 검색 이름"(자동 찾기)을 쓴다.

### 추가 품목 해외 검색 이름 (2026-12-04, 23단계)

**품목을 추가하면 외국어 이름을 자동으로 찾는다. 못 찾으면 미국·영국만 번호(CAS, 미국은 HS 6자리도)로 찾는다.**
회사에 코드를 고칠 사람이 없어서, 화면에서 품목을 더하면 이름까지 저절로 정해지게 했다. 기본 28종은 위 `overseas-names.ts` 그대로다.

- **어디서 찾나**: Wikidata 에서 그 품목의 CAS 번호를 가진 항목을 찾아 이름표를 쓴다(`_adapters/wikidata/`, `_lib/overseas-name-lookup.ts`). 이름은 지어내지 않는다.
  - 요청: 검색 1번(`haswbstatement:P231=<CAS>`) + 항목이 1개면 이름표 1번. 위 기본 28종 때와 같은 Wikimedia 규칙(User-Agent, `maxlag=5`, 하나씩 1초 간격, maxlag·429 면 Retry-After 만큼 기다렸다가 최대 2번 다시).
  - 같은 CAS 에 항목이 0개면 "못 찾음", 2개 이상이면 "항목 여러 개"로 모든 언어를 비운다(26. CMC·27. 포도당과 같은 규칙).
  - 중국어는 zh-hans → zh-cn → zh. **중국어·일본어 이름이 한 글자면 쓰지 않는다**(다른 물질 제목에도 걸림. 기본 28종 2. 요소는 사람이 별칭 "尿素"를 골랐지만 자동 찾기는 별칭을 고르지 않는다).
  - 영어: Wikidata 이름 + 한국환경공단 영문명(품목 추가 때 A. 물질 분류 조회에서 받은 값, `;`로 나뉜 것은 하나씩)이 다르면 둘 다 검색어로.
  - 베트남어: Wikidata 이름표 + 같은 이름의 다른 표기. 위 "베트남 보강"의 `VI_ALT` 규칙 중 **어미 규칙만** 기계적으로 적용한다
    (clorua ↔ clorid, sunfat ↔ sulfat, sunfit ↔ sulfit, photphat ↔ phosphat, hiđroxit ↔ hydroxid, 그 단어 안의 "hiđr" → "hydr").
    어미 규칙에 걸리지 않는 단어는 바꾸지 않는다(예: 과산화수소 "Hiđrô perôxít"은 이름표만). canxi ↔ calci 같은 다른 관습은 자동으로 넣지 않는다.
- **표 칸**(`20261204023729_regulation_custom_items_overseas_names.sql`, 2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기), 샘플 데이터 없이): `name_en`·`name_zh`·`name_ja`·`name_vi`·`name_de`·`name_sv`, `name_en_alt`, `name_vi_alt`,
  `names_source`(근거: 항목 번호·CAS·조회일), `names_status`(조회 전 / 찾음 / 항목 여러 개 / 못 찾음 / 조회 실패), `names_checked_at`, `names_searched_at`(이 이름으로 해외 검색을 처음 마친 시각).
  이 칸이 아직 없는 DB 에서는 품목 목록·저장이 이름 없이 그대로 돈다(`item-list.ts`·`custom-items.ts`가 칸 없음 오류면 옛 칸만 읽고 쓴다).
- **품목 추가 미리보기**: "해외 검색에 쓸 이름"을 언어마다 보여 준다(없으면 "없음 → 그 나라는 이름 검색에서 빠짐"). 출처는 (i) 안에만 "외국어 이름 출처: Wikidata, 2026-12-04 자동 조회"처럼.
  **찾기가 실패해도 저장은 막지 않는다**(국내 감시가 더 중요). 상태 "조회 실패"로 저장하고 해외 매일 확인 때 다시 찾는다.
  같은 CAS 로 되살리는 품목은 예전에 찾은 이름(찾음·항목 여러 개·못 찾음)이 있으면 그대로 쓰고, 없으면(조회 전·조회 실패) 다시 찾는다.
- **해외 매일 확인**(`overseas-check.ts`): 기본 28종은 `overseas-names.ts`, 추가 품목은 DB 이름(`itemOverseasTerms`). 미국·영국은 지금처럼 CAS 로도 찾는다.
  - 시작 때 상태가 "조회 실패"·"조회 전"인 켜진 추가 품목만 **하루 5품목까지** 다시 찾아 저장한다(`custom-item-names.ts` `refreshPendingNames`, dry-run 이면 저장하지 않음).
  - **이름이 새로 생긴 품목의 첫 검색**: 그 품목으로만 찾은 새 문서는 처음 본 날을 공포일 09:00(서울)으로 저장한다(올해 이력 불러오기와 같은 규칙).
    그래서 사이트의 지난 문서가 카드 "새 해외 문서"·[최근 7일]에 한꺼번에 몰리지 않는다(공포일이 최근 7일 안인 문서만 새 문서로 보인다).
    해외 문서는 메일·변경 내역에 넣지 않으므로 알림은 따로 막을 것이 없다. 검색을 마치면 `names_searched_at`을 적고, 다음부터는 새 문서 = 찾은 시각.
  - 화면 "현재 적용 규제" 추가 품목 상세 제목 아래 "해외 검색 이름: 영어 … · 중국어 …"(+ (i) 출처). 이름이 없으면 "해외 이름을 찾지 못해 미국·영국만 번호로 검색합니다",
    조회 실패·조회 전이면 "해외 이름을 다시 찾는 중입니다(매일 확인 때 자동)". 이름을 손으로 고치는 칸은 없다.
- **추가 품목 하나의 올해 이력**: `--load-history --since=2026-01-01 --item=<번호>`(먼저 `--dry-run`). 그 품목 이름으로만 2026-01-01 이후 문서를 불러온다.
  다른 품목의 줄은 끄지 않고, 이미 있는 줄에 걸리면 관련 품목·걸린 말을 합친다. 사이트별 시간 조건(오스트리아 서울 04~13시, 호주 서울 19시~07시)·요청 간격은 같다.
- **2026-12-04 시험**(`try-overseas-names.mjs`, DB 쓰기 없음):
  - 7664-38-2 인산: 기본 28종 파일과 6개 언어 모두 같음, 영어 다른 이름 "Orthophosphoric acid"(파일 enAlt 와 같음).
  - 1310-73-2 가성소다: 베트남어 "Natri hiđroxit" + 자동 표기 "natri hydroxit", "natri hydroxid"(파일 `VI_ALT`와 같음).
  - 9004-32-4 CMC: 항목 2개 → 모두 비움(파일과 같음).
  - 7722-84-1 과산화수소(새 품목 예): hydrogen peroxide / 过氧化氢 / 過酸化水素 / Hiđrô perôxít / Wasserstoffperoxid / väteperoxid.
  - 64-19-7 아세트산(새 품목 예): acetic acid(+ Glacial acetic acid) / 乙酸 / 酢酸 / axit axetic / Essigsäure / ättiksyra.
  - 기본 28종 전부 같은 함수로(검색 28번 + 이름표 묶음 1번): 168칸 중 다른 칸 1개(2. 요소 중국어: 파일은 별칭 "尿素", 자동은 한 글자 이름표 "脲"이라 비움).
    베트남어 다른 표기는 자동 규칙이 만든 11개가 모두 `VI_ALT`와 같았고, `VI_ALT`에만 있는 20개는 어미 규칙이 아닌 관습(canxi ↔ calci 등)이다.
  - 같은 날 다른 시각에는 Wikidata 지연(maxlag)으로 검색이 잇달아 실패한 적이 있다. 그래서 품목 추가는 실패해도 저장하고 매일 다시 찾게 했다.

### 표 `regulation_overseas_docs` (`20261202022826_regulation_overseas_docs.sql`)

id, source(9곳 열쇠, check), country(CN·VN·JP·AU·US·GB·AT·SE), doc_key(source와 함께 unique), title(원문), doc_type, issuer, published_on(화면 "공포일"), effective_on(시행일), url,
item_nos(int[]), matched_terms(text[]), first_seen_at, last_seen_at, is_active,
(2026-12-03 `20261203064233_regulation_overseas_effective_detail.sql`) effective_on_multi(시행일 여러 개), effective_source(읽은 원문 문장, 200자 이내), enacted_on(처음 제정일, 스웨덴), version_label(스웨덴 부제). RLS 켜고 정책 없음, `service_role`에게만 권한.

- **수집 기준(2026-12-03, 국내 load-history 와 같은 방식)**: 사이트마다 since(서울 날짜) 이후 문서 전부. 품목당 5건 제한(`PER_ITEM_LIMIT`)은 없앴고 사이트별 요청 상한(maxRequests)만 있다.
  - 올해 이력: PC에서 한 번 `--load-history --since=2026-01-01`(아래 "실행").
  - 매일(예약 06:30): since = 오늘부터 30일 전(서울)만 다시 본다. 300초 안 예상: 품목마다 요청 1번이라 영국 28번×5초 ≈ 140초가 가장 길고(사이트는 동시에), 번역까지 약 150~170초.
- **처음 본 날(first_seen_at) 하나로** 카드 "새 해외 문서"·기간 버튼·"새 문서" 배지를 센다. **기준 저장 예외는 없앴다**(2026-12-03, 전에는 카드가 기준 117건을 빼고 세는데 목록 "최근 7일"은 다 보여 줘 숫자가 달랐다).
  - 매일 실행: 같은 source + doc_key가 처음이면 새 줄(처음 본 날 = 찾은 시각), 이미 있으면 `last_seen_at`만 고친다. 꺼진 줄이 다시 걸리면 켜고 찾은 시각을 처음 본 날로(공포일·시행일·품목도 새 값).
  - 올해 이력: 새 줄의 처음 본 날 = 공포일 09:00(서울), 공포일이 없으면 불러온 시각. 스웨덴은 공포일이 처음 제정일이라 불러온 시각(날짜를 추측하지 않음).
    이미 있던 줄 중 걸린 줄은 같은 규칙으로 처음 본 날·공포일·시행일·관련 품목을 고치고 켠다(스웨덴은 처음 본 날 그대로). 걸리지 않은 줄은 끈다(`is_active=false`, 지우지 않음).
    그 사이트에 실패가 있으면 끄지 않는다.
- 실행 기록 note: "매일/올해 이력 <since> 이후, 호출…, 찾은 문서, 새 문서, 다시 켠 줄, 기존 줄 고침, 끔…".
- **2026-12-02 기준 저장 실행**(그때 규칙): 117줄(베트남 1, 일본 39, 미국 36, 영국 17, 오스트리아 4, 스웨덴 20, 중국 2곳·호주 0), 호출 159번, 137.2초.
- **2026-12-03 올해 이력 불러오기**(호주·오스트리아 빼고, 오스트리아는 현지 낮이라 건너뜀): 호출 147번, 223초, 실패 0(베트남 다시 시도 6).
  | 사이트 | 올해 문서(켜짐) | 새 줄 | 기존 줄 고침 | 끔 |
  | --- | --: | --: | --: | --: |
  | 미국 | 65 | 32 | 33 | 3(2026년 이전) |
  | 일본 | 40 | 16 | 24(품목 바뀜 11) | 15(2026년 이전) |
  | 영국 | 5 | 0 | 5 | 12(2026년 이전) |
  | 스웨덴 | 5 | 0 | 5(처음 본 날 그대로) | 15(올해 개정 아님) |
  | 베트남 | 0 | 0 | 0 | 1(2026년 이전) |
  | 중국 2곳 | 0 | 0 | 0 | 0 |
  | 오스트리아(2026-12-04) | 2 | 0 | 2(공포일·품목 그대로) | 2(2026년 이전) |
  | 호주(2026-12-04) | 1 | 1 | 0 | 0 |
  표 165줄 중 켜진 줄 119(오스트리아 4 포함). 베트남 0건은 이름 표기 문제(아래 "남은 일")로 이번에 고치지 않았다.
  **완료(2026-12-04)**: 오스트리아 `--load-history --since=2026-01-01 --source=at-ris` 서울 10:03(현지 02:03), 호출 26번, 올해 2건 유지·2026년 이전 2건 끔(dry-run 예상과 같음).
  호주 `--source=au-frl` 서울 19:05, 호출 7번, 목록 2549줄 → 새 줄 1(F2026L00772, 처음 본 날 = 공포일 2026-06-05). 둘 다 실패 0(collection_runs "올해 이력 2026-01-01 이후").
- **시행일 `effective_on`**(2026-12-02, `20261202073344_regulation_overseas_effective_on.sql`, date null. 2026-12-03 본문·등록부 읽기 더함): 사이트·본문·공식 등록부에 적힌 날짜만 채우고, 추측하지 않는다. 못 찾으면 null(화면 "-").
  | 나라 | 어디서 | 추가 요청 |
  | --- | --- | --- |
  | 일본 | e-Gov 검색 응답 `revision_info.amendment_enforcement_date` | 없음(기존 줄 채우기는 `/api/2/laws?law_id=` 1번) |
  | 미국 | 연방관보 검색에 받는 칸 `effective_on`(최종 규칙만, 공고·규칙안은 없음) | 없음(기존 줄 채우기는 `/api/v1/documents/<번호>.json` 1번) |
  | 영국 | 문서 XML `/…/made/data.xml`의 `<ukm:ComingIntoForce>` 날짜(여러 개면 가장 이른 날) | 새 문서마다 1번(5초 간격) |
  | 호주 | `/v1/versions/find(titleid=…,asat=오늘)`의 `start` | 새 문서마다 1번(10초 간격) |
  | 오스트리아 | 관보 본문 HTML `https://ogd.ris.bka.gv.at/Dokumente/BgblAuth/<ID>/<ID>.html`의 "… tritt mit 1. Jänner 2027 in Kraft." 문장 | 새 문서마다 1번(2초 간격). 여러 건은 현지 밤 20:00~05:00(서울 04:00~13:00, 겨울)에만. 403·503·사람 확인 화면이면 바로 멈춘다. 이 주소의 robots.txt 는 ris.bka.gv.at 로 넘어가 503이라 확인하지 못했다(2026-12-03 담당자 결정으로 진행) |
  | 스웨덴 | **정부 법령 등록부**(Regeringskansliets rättsdatabaser, `https://rkrattsbaser.gov.se/sfsr?bet=<SFS 번호>`, robots.txt 없음)에서 가장 최근 올해 개정(부제의 번호)의 "Ikraft". 등록부에 그 개정이 아직 없으면 null | 새 문서·새 개정마다 1번(1초). 기존 줄 채우기는 riksdagen 문서 상태 1번 + 등록부 1번 |
  | 중국 국무원 | 본문(`#UCAP-CONTENT`) 첫 "自…起施行" 문장. "自公布之日/自发布之日" 은 쪽 머리 "发布日期" | 본문 받을 때 같이(따로 요청 없음) |
  | 중국 응급관리부 | 본문(`#content`, 없으면 `.Section0`) 첫 "自…起施行" 문장, 없으면 표준 승인 공고 표의 "实施日期"(여러 개면 "외") | 본문 받을 때 같이 |
  | 베트남 | 상세 화면(`/?pageid=27160&docid=…`) 정보 표의 "Ngày có hiệu lực" 칸(dd-mm-yyyy, 2026-12-04). 칸이 없거나 비면 null | 새 문서·다시 걸린 줄·공포일이 바뀐 켜진 줄만 1번(`fetchEffective`) |
- **날짜 읽는 규칙**(`_lib/effective-text.ts`, 2026-12-03 담당자 결정. 요청 없이 받은 글자만 다룬다):
  - 시행일은 본문(또는 공식 등록부)에서 찾은 문장으로만 정한다. 상대 표현은 아래만 날짜로 바꾸고, 그 밖("3개월 뒤", "별도로 정하는 날" 등)은 null.
    | 표현 | 날짜 |
    | --- | --- |
    | "自公布之日起施行", "自发布之日起施行" | 발표일(쪽 머리 "发布日期") |
    | "mit Ablauf des Tages der Kundmachung", "mit dem der Kundmachung folgenden Tag" | 공포일 다음 날 |
    | "từ ngày ký" | 발행일 |
  - 한 문서에 시행일이 여러 개(응급관리부 표준 목록, 오스트리아 조항별 시행 등)면 effective_on = 오늘 이후 가장 빠른 날, 오늘 이후가 없으면 가장 늦은 날. `effective_on_multi=true`.
  - 읽은 원문 문장은 `effective_source`(200자 이내). 스웨덴은 "SFS 2026:1447 Ikraft: 2027-01-01 överg.best." 모양.
  - 중국(국무원): 첫 "自…起施行" 문장만 본다(개정 결정 뒤에 붙은 옛 조례 전문의 "自发布之日起施行"을 읽지 않게). 통지·의견·비준(批复)은 시행 문장이 없어 null.
  - 중국(응급관리부): 표의 "实施日期" 칸 날짜들. 숫자 사이 공백을 지운다("202 7 年 1 月 1日" → 2027-01-01). 첨부 파일(PDF·WPS)은 읽지 않는다.
  - 오스트리아: "tritt/treten … in Kraft" 구절 안의 날짜("1. Jänner 2027", 독일어·오스트리아 달 이름). "außer Kraft"(효력 상실)는 보지 않는다.
  - 2026-12-03 실제 문장 16개로 시험(국무원 4, 응급관리부 2, 오스트리아 4, 베트남 3, 스웨덴 등록부 3) 모두 맞음.
  추가 요청은 새 문서·다시 켜진 줄·새 개정과 기존 줄 채우기 때만 한다. 실행 기록 note에 "시행일 조회 N번".
  2026-12-02 기존 117줄 채우기(`--backfill-effective`): 시행일 67줄(일본 39/39, 미국 12/36, 영국 16/17), 사이트에 시행일 없음 25줄, 실패 0, 호출 92번, 154초.
  나머지 50줄(오스트리아 4, 스웨덴 20, 베트남 1, 미국 공고 24, 영국 1)은 null.
  2026-12-03 올해 이력 뒤 `--backfill-effective`: 빈 줄 49건(미국 48, 영국 1) 모두 사이트에 시행일 없음(공고·규칙안), 실패 0, 호출 49번, 48초.
  새 일본 16줄은 검색 응답에서 바로 채움.
  2026-12-03 스웨덴 `--backfill-effective --source=se-riksdag`: 5줄 중 시행일 4줄(2014:1434·2020:614 → 2027-01-01, 1998:899 → 2026-08-25, 2020:1180 → 2026-07-01),
  2008:245 는 최근 개정 2026:2012 가 등록부에 아직 없어 null. 실패 0, 호출 10번, 52초. (`--backfill-effective`는 2026-12-03부터 켜진 줄만 본다. 미국 공고·규칙안 47줄은 다시 물어도 없으니 `--source=`로 빼고 돌린다.)
- **스웨덴 날짜 칸**(2026-12-03 담당자 결정):
  - 공포일(`published_on`)은 null(화면 "-"). 올해 개정의 공식 공포일은 법령 공보 svenskforfattningssamling.se "Publicerad"에 있지만, 그 사이트가 Cloudflare 로 우리 User-Agent 요청에 403을 주어 받지 않는다(브라우저 흉내는 하지 않는다).
  - 처음 제정일(riksdagen `datum`)은 `enacted_on`. 화면 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD".
  - 처음 본 날(`first_seen_at`) = riksdagen `publicerad`(의회 사이트에 통합본을 반영한 시각, 스톡홀름 현지 시각으로 읽음). 화면에서 공포일이라고 부르지 않는다. 매일 실행·올해 이력 모두 같은 규칙.
  - `version_label` = 부제(`undertitel`, 예: "t.o.m. SFS 2026:2012"). 매일 실행에서 같은 문서의 값이 바뀌면 새 개정으로 보고 처음 본 날(새 publicerad)·시행일(등록부)·부제를 고친다(화면에서는 "새 문서"로 보인다).
  - 2026-12-03 반영 뒤 처음 본 날(서울): 2008:245 12-02 12:40, 2014:1434 07-09, 2020:614 07-23, 1998:899 08-26, 2020:1180 07-01. 카드 "새 해외 문서" 9 → 5(오스트리아 4, 스웨덴 1) = [최근 7일] 5건.

### 실행 (`_lib/run-overseas-check.mjs`, 로직 `_lib/overseas-check.ts`)

```
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --dry-run --source=us-fr,jp-egov --item=19,2
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --sample
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs"
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --backfill-effective --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --backfill-effective --source=se-riksdag --preview
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --translate-titles --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --load-history --since=2026-01-01 --dry-run
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --load-history --since=2026-01-01 --source=au-frl
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" --translate-titles --limit=60
```

- 옵션 없음 = 매일 실행: 오늘부터 30일 전(서울) 이후 문서를 찾아 비교·저장하고, 끝에 번역이 빈 줄을 번역한다.
- `--load-history --since=YYYY-MM-DD`: 올해 이력 불러오기(둘은 같이 쓴다). since 이후 문서 전부를 넣고, 처음 본 날 = 공포일 09:00(서울), 걸리지 않은 기존 줄은 끈다(위 "수집 기준").
  오스트리아는 현지 20:00~05:00(서울 04:00~13:00, 겨울), 호주는 현지(UTC+10) 08:00~20:00 밖(서울 19:00~07:00)에서만 묻고, 아니면 그 사이트만 건너뛰고 "건너뜀"을 출력한다.
  끝에 번역은 하지 않는다(`--translate-titles --limit=N`으로 따로). `--dry-run`과 같이 쓰면 건수(새 줄·고칠 줄·끌 줄)만 보여 준다.
- `--translate-titles --limit=N`: 이번에 많아야 N건 번역(하루 상한 200건이 더 작으면 그만큼).
- `--dry-run`: 찾고 표와 비교만(표는 읽기만, `collection_runs`도 쓰지 않음). `--source=`: 그 사이트만. `--item=`: 그 품목만(`--dry-run`과 같이만).
  `--sample`: 샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음). 옵션 없으면 표에 저장하고 사이트마다 `collection_runs` 한 줄.
  `--backfill-effective`: 이미 저장한 켜진 줄 중 시행일이 빈 줄만 시행일 채우기(일본·미국·영국·호주·오스트리아·스웨덴, 사이트 하나씩 차례로, 사이트 간격 지킴). 새 문서 찾기는 하지 않는다.
  스웨덴은 켜진 줄 전부를 보고 공포일 비우기·처음 제정일·처음 본 날(riksdagen publicerad)·부제(version_label)도 함께 고친다. 오스트리아는 여러 건이면 현지 밤에만(아니면 건너뜀).
  `--dry-run`과 같이 쓰면 사이트에 묻지 않고 대상 수·예상 요청 수·시간만, `--preview`면 묻고 바뀔 값을 전·후로 보여 주되 쓰지 않는다. `--source=`로 사이트를 줄인다.
  다시 돌리면 아직 빈 줄(사이트에 시행일 없는 줄 포함)을 다시 묻는다.
- 9곳을 동시에, 한 사이트 안에서는 위 간격대로 하나씩(동시 요청 없음). 출력: 사이트마다 호출 수(상한, 다시 시도)·시간·품목 수·찾은 문서·새 문서(올해 이력은 기존 줄 고침·끔), 품목마다 사이트별 건수, 합계 시간.
- 실행 기록: `collection_runs` source `regulation-overseas-<열쇠>`(사이트마다), 실패해도 남김, note에 호출 수·시간. 3일 연속 실패면 팝업·메일에 "해외 규제 · <사이트 이름>"(`failure-streak.ts`).
- 결과 문서 목록 파일: 저장소 밖 `../regulation-output/overseas_YYYYMMDD[_history-<since>][_dryrun][_source-…][_item-…].json`.
- (아래 2026-12-02 기록은 품목당 5건·영국 최근 5년 때 결과다.) 2026-12-02 `--dry-run`(28종): 처음 154건(호출 159번, 136초). 잡음 줄이기 결정 뒤(영국 A·B') **124건**(호출 159번, 137초):
  중국 2곳·호주 0건(제목에 품목 이름이 든 문서 없음), 베트남 1, 일본 39, 미국 43, 영국 17(47 → 17), 오스트리아 4, 스웨덴 20.
- **잡음 줄이기 결정(2026-12-02)**: 영국만 A(제목 "Correction Slip"으로 시작하면 뺌, 12건)와 B'(발행일 최근 5년, 2021-12-02 이전 28건).
  쓰지 않은 것: 모든 사이트 날짜 거르기(스웨덴 날짜는 법령이 처음 나온 날이라), 한 문서에 품목 5개 이상이면 빼기(관세정률법·화학제품 시행령 같은 큰 법령은 남김),
  제목에 품목 이름이 있을 때만(154건 중 3건만 남음). 일본 짧은 말(リン酸·尿素)은 그대로.
- 미국 시험(2026-12-02, 요청 3번): 2·3번을 이름 없이 CAS·HS만으로 찾으면 둘 다 0건(지금 걸리는 문서는 모두 영어 이름으로 걸림),
  4번에서 HS를 빼도 결과가 같음(PTMEG 반덤핑 문서는 본문의 "phosphoric acid"로 걸림, HS는 그대로 쓴다).
  **미국 2. 요소·3. 제설용소금은 이름 없이 CAS·HS만으로 찾는다**(2026-12-02 결정, `overseas-names.ts` `NAME_SEARCH_OFF`).
  요소수 배기가스·주사제 문서 7건이 빠지고 두 품목은 미국에서 0건.
- **예약 실행은 따로 PR에 요청**(분야 폴더 밖): `app/api/cron/regulation-overseas/route.ts`(CRON_SECRET 확인 후 `runOverseasCheck`)와 `vercel.json` `schedules`(서울 시간, 한국 7시 30분 실행과 겹치지 않게).

### 제목 번역 (2026-12-02, `_adapters/translator/`, `_lib/overseas-translate.ts`)

해외 문서 제목을 한국어로 옮겨 화면에 같이 보여 준다. 번역은 문서마다 한 번만 하고 표에 저장하며, 화면은 저장한 값만 읽는다(화면을 열 때 API를 부르지 않는다).

- 표 칸(`20261202083040_regulation_overseas_title_ko.sql`): `title_ko`(번역 제목), `title_ko_model`(쓴 모델), `title_ko_at`(번역 시각). 원문 `title`은 그대로.
- 설정(환경 변수):
  | 이름 | 뜻 |
  | --- | --- |
  | `ANTHROPIC_API_KEY` | 팀이 같이 쓰는 키(입찰·뉴스와 같은 이름). **없으면 번역하지 않고 원문만 보여 준다**(지어낸 번역을 저장하지 않음) |
  | `REGULATION_TRANSLATE_MODEL` | (선택) 모델. 없으면 `claude-haiku-5-5` |
  | `REGULATION_TRANSLATE_DAILY_LIMIT` | (선택) 하루 번역 상한(건). 없으면 200. 오늘(서울 날짜) 이미 번역한 수를 빼고 남은 만큼만 |
- 방식: 번역이 빈 줄만 오래된 줄부터 20건씩 한 번에 보낸다(요청 1번 = 20건). 응답 형식을 JSON 스키마(`output_config.format`)로 정해 `{items:[{i, ko}]}`를 받고,
  개수·순서(i)가 하나라도 안 맞거나 응답이 끝까지 오지 않으면(`stop_reason`이 `end_turn`이 아님) 그 묶음은 저장하지 않는다. effort는 `low`(단순한 일).
- 항목 검사: 번역이 원문 제목을 통째로 되풀이하거나(15자 이상), 한글이 없거나, 한자가 남아 있으면 그 항목만 저장하지 않는다(다음 실행에서 다시).
- 번역 지시 요점: 뜻을 더하거나 줄이지 않는다, 한국어로만 쓰고 원문 제목을 되풀이하지 않는다, 일본어·중국어도 한국어로(한자로 두지 않음),
  번호·연도·약어·CAS 같은 짧은 표기만 그대로, 고유명사를 지어내지 않는다(자신 없는 이름은 원래 철자), 한국어 제목은 그대로, 번역문만.
- 실패(키 오류·한도 초과·연결·API 오류·형식·품질)한 줄은 비워 두고 다음 실행에서 다시 한다. 키 오류면 남은 묶음은 보내지 않는다.
- 실행 기록: `collection_runs` source `regulation-translate-overseas`, note에 모델·대상·요청 수·번역·실패 건수와 실패 종류(dry-run·키 없음은 남기지 않음).
  해외 확인(`regulation-overseas-*`)과 이름을 나눠 연속 실패 팝업·해외 "마지막 확인"에 섞이지 않는다.
- 언제: 매일 해외 확인(`run-overseas-check.mjs`, 예약 06:30)이 끝날 때 번역이 빈 문서만(`--dry-run`·`--item`·`--sample` 실행에서는 하지 않음, 번역이 실패해도 해외 확인 결과에는 영향 없음).
  따로: `run-overseas-check.mjs --translate-titles`(`--dry-run`이면 API를 부르지 않고 대상 수·예상 요청 수만).
- 2026-12-02 기존 117건: 처음 지시로 번역했더니 57건이 원문을 되풀이하거나(영국·오스트리아·스웨덴·베트남 38건 "번역 (원문 전체)") 원문이 앞에 와서(일본 19건 "原文 (번역)")
  지시를 고치고 항목 검사를 더한 뒤 **117건 모두 다시 번역**(승인): 번역 114건, 품질 검사에 걸려 비워 둔 3건(일본 1, 미국 2 — 다음 실행에서 다시), 요청 6번, 34초.
- 라이선스 표시(번역은 원자료 가공): 탭 맨 아래에 "문서 제목의 한국어 번역은 원자료를 가공(AI 번역)한 것입니다" 한 줄, 일본 출처 뒤에 "제목 번역은 원자료를 가공(AI 번역)했음",
  호주는 바꾼 내용 문구 "Based on content from the Federal Register of Legislation at <날짜>. For the latest information on Australian Government legislation please go to https://www.legislation.gov.au."(아래 "번역 (나중)" 참고).

### 화면 `?tab=overseas` (`_components/overseas-tab.tsx`, 자료 `_lib/overseas-screen.ts`)

- 위: 나라 버튼 [전체 N] [중국] [베트남] [일본] [호주] [미국] [영국] [오스트리아] [스웨덴](건수 = 지금 종류·품목·기간 조건, 나라 거르기는 뺌). 버튼은 그 나라 하나만 고르고([전체]는 풀기),
  머리줄 "나라 ▾"와 같은 `?country=` 값을 써서 어디서 바꿔도 같이 바뀐다(고른 나라는 모두 눌린 모양).
  품목 체크 목록(변경 내역과 같은 `item-multi-select.tsx`, `?item=19,2`, 2026-12-03부터 목록 머리줄 "품목 ▾"), 기간 [최근 7일] [최근 30일] [기간 설정](처음 본 날 first_seen_at, 서울 날짜. **기본 최근 30일**.
  눌린 버튼 한 번 더 = 전체 기간). 오른쪽 "마지막 확인"(해외 실행이 마지막으로 끝난 시각).
- 표: 나라 | 문서(원문 제목 굵게, 아래 작게 사이트 · 발행 기관 · 문서 번호 · 종류 "성령 (MinisterialOrdinance)") | 관련 품목 | **시행일** | **공포일**(2026-12-02 바꿈). 원문 칸은 따로 없다.
  - **문서 칸**(2026-12-02 번역 추가): 첫 줄 한국어 번역 제목(굵게, 누르면 원문 새 탭) + 작은 "AI 번역" 표시(남색 테두리, 2026-12-03 "자동 번역"에서 바꿈. 마우스를 올리거나 키보드(tab)로 가면 title·aria-label
    "AI가 번역한 제목이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요."), 둘째 줄 원문 제목(보통 굵기, 진한 글씨, 원문 언어 `lang`),
    그다음 작은 줄(사이트 · 기관 · 번호 · 종류). 번역이 없으면 원문 제목만 굵게(표시 없음).
    해외 규제 탭에는 글자 검색 칸이 없어(나라·문서 종류·품목 거르기만) 번역 제목 검색은 따로 없다. 캡처 `155-overseas-title-ko`, `156-overseas-title-no-translation`, `157-overseas-title-ko-mobile`.
  - 위쪽 설명 글(2026-12-03 없앰): "2026년 1월 1일 이후…", "시행일은 그 나라 사이트나…", "제목 번역은 AI 자동 번역이라…" 세 줄을 모두 없앴다. 오른쪽 "마지막 확인"만 남는다.
  - 시행일이 여러 개(`effective_on_multi`)면 날짜 옆 작은 남색 "외" + (i)(`_components/effective-multi-info.tsx`, 마우스를 올리거나 누르면 상자, Esc·바깥 누르면 닫힘):
    "이 문서에는 시행일이 여러 개 있습니다. 가장 빠른 날을 보여 줍니다." + 읽은 원문 문장(`effective_source`). (2026-12-03 지금 표에는 여러 개인 줄이 없다.)
  - 시행일 안내 "시행일은 그 나라 사이트나 문서 본문에 적힌 날짜이고, 찾지 못하면 -로 표시합니다."는 맨 아래 출처 펼침 "해외" 첫 줄에 있다. 스웨덴은 공포일 "-", 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD".
  - 시행일·공포일은 YYYY-MM-DD, 값이 없으면 "-". (전에는) 제목 줄 아래 한 줄 "시행일은 그 나라 사이트가 시행일을 줄 때만 나오고, 없으면 -로 표시합니다."
  - 시행일이 오늘 뒤면 날짜 아래 관련 법령 탭과 같은 모양: 30일 안 "곧 시행 · D-N"(채운 남색), 그 뒤 "시행 예정 · D-N"(하늘색 테두리). 오늘이거나 지났으면 없음.
  - "처음 본 날" 칸은 없앴다. 처음 본 날은 "새 문서" 배지와 기간 거르기에만 쓴다.
  - **제목을 누르면 원문(새 탭)**: 제목 자체가 원문 링크(`target="_blank"`, `rel="noopener noreferrer"`), 끝에 작은 남색 ↗, 마우스를 올리면 밑줄(글자는 진한 색 그대로).
  - 관련 품목: 변경 내역과 같은 태그(`RelatedTags`, 3개 + "+N"). 태그를 누르면 그 품목으로 거르기, "+N"을 누르면 그 자리에서 숨은 품목을 펼치고 "접기"로 접는다.
  - (2026-12-03 머리줄을 없애고 목록 위 메뉴 줄 "발행국 ▾ · 문서 종류 ▾ · 관련 품목 ▾ … 정렬: 공포일 최신 ▾"로 옮김, 아래는 그 전 기록) **머리줄 거르기·정렬**(진한 글씨, 변경 내역 탭과 같은 `header-menu.tsx` ▾ 상자, 2026-12-02):
    | 칸 | 동작 | 주소 |
    | --- | --- | --- |
    | 발행국 ▾ | 여러 개 고르기(✓, 눌러도 상자가 닫히지 않음), "미국 · 36"처럼 건수 | `?country=JP,US` |
    | 문서 ▾ | 문서 종류 하나. 한국어 이름으로 묶고 건수("시행령 (Verordnung, Förordning) · 14"), 이름 없는 종류는 원문, 종류 없음 | `?dtype=성령`(이름 없는 종류는 원문, 종류 없음은 `-`) |
    | 관련 품목 ▾ | 여러 개 고르기, 위쪽 품목 선택과 같은 값(어디서 바꿔도 같이 바뀜), 건수 | `?item=19,2` |
    | 시행일 ▾ | 최신순 / 오래된순 | `?sort=eff` / `eff_old` |
    | 공포일 ▾ | 최신순(기본) / 오래된순 | (없음) / `?sort=pub_old` |
    **문서 종류 이름**(`_lib/overseas-doc-kinds.ts`, 2026-12-02): 화면 글자는 "한국어 이름 (원문)", DB의 doc_type은 그대로다. 같은 원문도 나라마다 뜻이 달라 사이트와 원문을 같이 본다.
    | 사이트 | 원문 → 한국어 이름 |
    | --- | --- |
    | 일본 jp-egov | Act → 법률, CabinetOrder → 정령, MinisterialOrdinance → 성령, Rule → 규칙 |
    | 미국 us-fr | Rule → 최종 규칙, Proposed Rule → 규칙안, Notice → 공고, Presidential Document → 대통령 문서 |
    | 영국 uk-leg | UnitedKingdomStatutoryInstrument → 행정입법, UnitedKingdomPublicGeneralAct → 법률, NorthernIrelandStatutoryRule → 북아일랜드 행정입법, ScottishStatutoryInstrument → 스코틀랜드 행정입법, WelshStatutoryInstrument → 웨일스 행정입법 |
    | 오스트리아 at-ris | Verordnung → 시행령, Gesetz → 법률, Kundmachung → 공고 (doc_type "BGBl. … · Typ"의 Typ, 앞의 관보 번호는 문서 번호로 따로 보임) |
    | 스웨덴 se-riksdag | 제목 첫 단어의 끝(대소문자 무시)을 앞에서부터: förordning → 시행령 (Förordning), lag → 법률 (Lag), balk → 법전 (Balk, 예: Miljöbalk), kungörelse → 고시 (Kungörelse), 그 밖 → 법령집 (SFS). 예: Avfallsförordning·Klimatrapporteringsförordning → 시행령, Drivmedelslag → 법률 (doc_type "SFS 번호"는 문서 번호로 보임) |
    표에 없는 종류는 원문만 보여 주고 이름을 지어내지 않는다. 실행 결과에 "이름 없는 종류: 사이트 · 원문" 한 줄(`run-overseas-check.mjs`). 베트남(문서 번호만)·중국 2곳은 "종류 없음".
    2026-12-02 표 117줄(영국 3개·스웨덴 끝말 규칙을 더한 뒤): 성령 26, 공고 24, 시행령 21(Verordnung 4 + Förordning 17), 행정입법 15, 정령 10, 최종 규칙 10, 법률 6(Act 3 + Lag 3),
    규칙안 2, 북아일랜드 행정입법 1, 스코틀랜드 행정입법 1, 종류 없음 1(베트남). 이름 없는 종류 0, 법령집(SFS)으로 남은 스웨덴 문서 0. 메뉴 캡처 `144-overseas-doc-kind-menu.png`(이름을 더하기 전).
    메뉴 건수는 그 칸의 거르기만 빼고 나머지 조건을 건 줄 수. 걸린 칸 이름은 굵은 남색. 휴대폰 폭은 머리줄이 숨어 위쪽 나라 버튼·품목 선택만.
  - 기본 정렬: 공포일 최신 순 → id. 시행일로 정렬하면 시행일 → 공포일 최신 → id. 값이 없는 줄("-")은 정렬 방향과 상관없이 늘 맨 뒤(2026-12-02 바꿈, 처음 본 날 정렬은 없앰).
    기간만 DB로 거르고 그 안의 줄의 id·나라·종류·품목·날짜만 읽어 거르기·건수·정렬을 한 뒤 그 페이지 줄만 전부 읽는다.
  처음 본 날이 최근 7일이면 "새 문서"(남색 배지, 카드 "새 해외 문서"·[최근 7일]과 같은 조건). 한 페이지 10줄(2026-12-03). 한 번 실행에서 넣는 줄의 처음 본 시각은 사이트와 상관없이 같다.
  2026-12-02 캡처(저장소 밖 `../regulation-output/screens/127~131-overseas-*`): 처음, 나라 거름(일본 39건), 품목 거름(4. 인산 22건), 맨 아래 출처 문구, 휴대폰 폭 390px.
  시행일 칸 캡처 `152-overseas-effective-default`(공포일 최신), `153-overseas-effective-sort-eff`(시행일 최신: 2027-01-04 시행 예정 · D-33, 2026-12-14 곧 시행 · D-12), `154-overseas-effective-mobile`.
- 조건은 주소에 남아 새로 고침해도 그대로다. 탭 버튼으로 들어오면 해외 탭 기본값(기간 30일, 나라·문서 종류·품목·정렬 없음)으로 돌아간다(`tabs.tsx`). 다른 탭 사이를 오갈 때 기간은 그 탭 기본(변경 내역 7일, 해외 30일).
- 비어 있으면 "최근 30일 동안 새로 찾은 해외 문서가 없습니다."(기간에 따라 말이 바뀜). 나라·문서 종류·품목 조건을 걸어 0건이면 "조건에 맞는 문서가 없습니다." + [조건 지우기](그 세 조건만 풂).
  휴대폰 폭은 칸이 세로로 쌓이고 칸 이름이 앞에 작게. 빨간색 없음.
  2026-12-02 캡처 `140~143-overseas-header-*`: 나라 ▾ 일본+미국(75건), 문서 ▾ Rule(미국 10건, 지금은 "최종 규칙 (Rule)"), 발행일 ▾ 오래된순(1967년 스웨덴 법령부터), Rule+스웨덴 0건 안내.
- 출처·라이선스(2026-12-03 바꿈): 해외 탭 안에는 없고, 화면 맨 아래 공통 출처 줄(위 "맨 아래(모든 탭)")의 [출처·라이선스 보기]를 펼치면 "해외" 묶음에 나온다(`_components/site-sources.tsx`).
  번역 안내는 제목 옆 "AI 번역" 표시(title·aria-label)에 있다(위쪽 설명 글은 2026-12-03 없앰).
  20-1단계에서 새로 쓴 출처는 스웨덴 정부 법령 등록부(rkrattsbaser.gov.se)뿐이라 스웨덴 줄에 있다(svenskforfattningssamling.se·vbpl.vn 은 쓰지 않아 넣지 않음).
  펼친 내용(사이트마다): "각 나라 공식 사이트의 공개 자료를 찾아 연결한 것이며, 참고용입니다." + "문서 제목의 한국어 번역은 원자료를 가공(AI 번역)한 것입니다. …" +
  중국 2곳·베트남·미국 출처, 일본 출처 + "제목 번역은 원자료를 가공(AI 번역)했음", 호주 "Based on content from the Federal Register of Legislation at <받은 날짜>. For the latest information on
  Australian Government legislation please go to https://www.legislation.gov.au."(제목을 번역해 보여 주므로 terms-of-use 의 바꾼 내용 문구, 2026-12-02 바꿈) + CC BY 4.0 링크, 영국 OGL 문구 + 링크, 오스트리아 "출처: 오스트리아 연방법령정보시스템" + CC BY 4.0, 스웨덴 "출처: 스웨덴 의회. 시행일 출처: 스웨덴 정부 법령 등록부(rkrattsbaser.gov.se)"(2026-12-03 더함).
  호주 받은 날짜 = 호주 실행이 마지막으로 성공한 날.

### 인도 (2026-12-04, 25단계)

해외 규제 10번째 출처. 인도 화학석유화학부(Department of Chemicals and Petrochemicals) 누리집의 QCO(품질관리명령) 공고 목록 하나다(`_adapters/overseas/in-dcpc/`).
인도에서 팔리는 제품에 인도 표준(BIS) 인증을 의무로 거는 명령이라 한국으로 수입하는 물건에 바로 적용되는 규제는 아니다(화면 관련 품목 칸 (i)).

- **출처**: `https://chemicals.gov.in/petrochemicals-bis-standard`(화학 + 석유화학, 2026-12-04 153줄, 쪽 나눔 없음). 화학만 있는 `/chemicals-bis-standard`(65줄)는 이 목록에 다 들어 있어 부르지 않는다.
  한 줄: 번호 · 제목 · 게시일(dd-mm-yyyy) · PDF 링크(`/sites/default/files/notification/….pdf`). 문서 구분 값(doc_key) = PDF 경로, 원문 링크 = PDF.
- **이용 조건**(2026-12-04 담당자가 사이트 "Website Policies" 저작권 항목 확인): 정확히 옮기고 출처를 눈에 띄게 밝히면 허락 없이 무료로 다시 실을 수 있다.
  제목·날짜·링크만 쓰고, 화면 맨 아래 [출처·라이선스 보기]에 "인도: Department of Chemicals and Petrochemicals, Government of India (chemicals.gov.in) 공고 목록. 제목·날짜·링크만 옮김."
  인도 DGFT(대외무역총국)·CBIC(관세청)는 상업 이용 전 메일 허락이 필요해 넣지 않았다.
- **robots.txt**: 2026-12-04 우리 User-Agent(`regulation-monitor/1.0`)로 요청 → **403(읽을 수 없음)**. 목록 페이지는 같은 User-Agent 로 200(225KB, 1초). 브라우저 흉내 User-Agent 는 쓰지 않는다.
  목록이 403·503 이거나 표가 없는 화면(사람 확인 화면 등)이면 그 사이트만 멈추고 실행 기록에 남긴다(`SiteStopError`).
- **요청**: 하루 1번(목록 한 장), 1초 간격, 상한 10번. 시간 조건 없음. dry-run 0.9초.
- **공포일**: 제목에 관보 게재일("published in (the) Gazette (of India) on 11.03.2025")이 있으면 그 날, 없으면 게시일. 날짜 칸 "공포" 옆 (i)에 "관보 게재일"/"인도 화학부 게시일".
  2026-12-04 관보 날짜가 든 제목 2줄(STPP 2025-03-11, 인산 2021-06-15. 인산은 게시일 2021-06-17).
- **시행일**: 목록에 없어 비운다("시행 -"). PDF 본문 읽기 시험(아래)은 했지만 매일 확인에는 넣지 않았다.
- **문서 종류**(`overseas-doc-kinds.ts` `indiaKind`, 제목 말과 PDF 파일 이름으로, 2026-12-04 담당자 결정. 앞에서부터 처음 맞는 것):
  withdrawal·rescind → 철회 / 제목에 extension("extension of QCOs"처럼 enforcement date 가 없는 제목도) 또는 **PDF 파일 이름에 Extension** → 시행일 연기 /
  Temporary Suspension → 일시 중지 / Amendment → 개정 / "Quality Control Order"·QCO·**"(… ) Order"·"Order, 20xx"** → 품질관리명령 / 그 밖 → 공고.
  예: "Bureau of Indian Standard (Caustic Soda) Order, 2018" → 품질관리명령, 2021-12-02 인산(제목에는 없고 PDF 이름 "Extension_of_Methylene_Chloride_and_Ortho_Phosphoric_Acid") → 시행일 연기,
  "Sodium Tripolyphosphate 2nd Revision" → 공고. PDF 파일 이름은 어댑터가 `doc_type` 칸에 둔다(화면에 보이지 않음, `in-dcpc/real.ts` `fileNameOf`).
- **품목 맞추기**: 목록 전부(153줄)의 제목에서 영어 이름을 단어 단위로(`titleHas`, 대소문자 무시). 이름은 기본 28종 `overseasTerms(번호, "en")`(Wikidata + 환경공단 영문명),
  추가 품목은 23단계 DB 이름, 그리고 **인도에서만** `IN_ALT`(`overseas-names.ts`). 미국·영국·호주 검색에는 `IN_ALT`를 쓰지 않는다.
  - `IN_ALT` 5. 가성소다 "Caustic Soda"(근거: "This Order may be called the Bureau of Indian Standard (Caustic Soda) Order, 2018.", 게시 19-03-2021). Wikidata "sodium hydroxide"로는 0건.
  - 넣지 않음: 13. STPP(Wikidata "sodium tripolyphosphate"로 이미 걸림), 4. 인산 "Ortho Phosphoric Acid"("phosphoric acid"로 이미 걸림).
  - "Polyphosphoric Acid"(폴리인산, 다른 물질)는 단어가 붙어 있어 4. 인산으로 걸리지 않는다(2021-12-28 폴리인산 QCO 제외 확인).
- **연도와 기준**(`SiteInfo.allYears`): 다른 사이트는 since(매일 30일, 올해 이력 2026-01-01) 이후 문서만 넣고, 올해 이력에서 공포일이 since 전인 켜진 줄은 끈다(스웨덴은 올해 개정이 아닌 줄).
  인도는 2026년 게시 9줄이 모두 우리 품목이 아니라 그 규칙이면 0건이 된다. 그래서 인도는 **연도와 상관없이 목록 전부를 기준**으로 둔다:
  어댑터가 since 를 쓰지 않고, 새 줄의 처음 본 날은 늘 공포일 09:00(서울, 카드·[최근 7일]에 몰리지 않음), 올해 이력에서도 공포일이 since 전인 줄을 끄지 않는다(목록에서 사라진 줄만 끔).
  화면 기본 기간(처음 본 날 30일)에는 옛 줄이 보이지 않고 기간 "전체"·기간 설정에서 보인다. 새로 올라온 공고는 게시일이 최근이라 그대로 새 문서로 보인다.
- **2026-12-04 dry-run**(`--dry-run --source=in-dcpc`): 목록 153줄, 걸린 15건(호출 1번, 0.9초).
  - 4. 인산 4건: 2021-06-15 QCO(관보 게재일), 2021-12-02 QCO, 2022-05-20 시행일 연기, 2024-07-26 2차 개정. 폴리인산(2021-12-28) 제외.
  - 5. 가성소다 2건: 2021-03-19 같은 명령 두 파일("Caustic Soda", 공고).
  - 13. STPP 9건: 2021-03-19 ~ 2025-11-21(마지막 철회). 나머지 25종 0건.
- **PDF 시행일 읽기 시험**(2026-12-04, 15건, 문서당 1번, 29초, zlib 만): 시행일 문장("shall come into force on …")을 찾은 것 11건, 문장 못 찾음 2건, 스캔 1건, 읽기 오류 1건.
  그러나 찾은 문장의 날짜 숫자 대부분이 글꼴 변환 문제로 깨져(예: "13 th March-313", "1 st August, 3134") 믿을 수 있는 날짜는 "on the date of its publication"(2건)과 "13 th June, 2021"(1건)뿐.
  그래서 매일 확인에는 넣지 않는다(2026-12-04 담당자 결정). 시행일 칸은 "-".
- **표**: `regulation_overseas_docs.source` 허용 값에 `'in-dcpc'`를 더하는 표 파일 `20261204031823_regulation_overseas_docs_india.sql`(source 허용 값 제한만 지우고 다시 만듦, effective_source 길이 제한은 그대로).
  2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법(트랜잭션 + `db_apply.migrations` 기록 + 스키마 다시 읽기), 샘플 데이터 없이.
- **2026-12-04 기준 저장**(`--load-history --since=2026-01-01 --source=in-dcpc`): 15줄(인산 4, 가성소다 2, STPP 9), 호출 1번, 0.7초, 처음 본 날 = 공포일 09:00(서울).
  카드 "새 해외 문서" 2 → 2, [최근 7일] 2 → 2(인도 때문에 늘지 않음), 기간 "전체" 139 → 154(인도 15). 제목 번역 15건(`--translate-titles`, 실패 0, 요청 1번).
  종류: 품질관리명령 6(STPP 2025-03-11·2022-03-14·2021-03-19, 인산 2021-06-15, 가성소다 2) · 시행일 연기 6(STPP 4, 인산 2) · 철회 1 · 개정 1 · 공고 1(STPP 2nd Revision).
- **화면**: 발행국 버튼·메뉴 "인도". 관련 품목 칸 (i) "인도에서 팔리는 제품에 인도 표준(BIS) 인증을 의무로 거는 명령입니다. 한국으로 수입하는 물건에 바로 적용되는 규제는 아닙니다."
  날짜 칸 "공포" 옆 (i)(관보 게재일 / 인도 화학부 게시일). 시행일은 "-"(PDF 시행일은 매일 확인에 넣지 않기로 2026-12-04 결정).
  **발행국 "인도"만 고르고 기간이 기본(30일)일 때 0건이면** 목록 자리에 "인도 자료는 오래된 공고라 기간을 '전체'로 바꾸면 보입니다." 한 줄(다른 나라는 지금처럼, `overseas-tab.tsx`).
  긴 번역 제목에서 화면 읽기용 숨은 글(원문 제목)이 오른쪽 끝 밖으로 나가 가로 스크롤이 생기던 것을 제목 링크에 `relative`를 줘 고쳤다(2026-12-04).

### 베트남 보강 (2026-12-04)

- **시행일**(`vn-vanban/real.ts` `fetchEffective`·`parseEffective`): vanban.chinhphu.vn 상세 화면 정보 표의 "Ngày có hiệu lực" 칸(줄 id `…_tr_ngaycohieuluc`).
  - 새 문서·꺼졌다 다시 걸린 줄·공포일이 바뀐 켜진 줄만 상세를 받는다(`overseas-check.ts` `REFETCH_ON_DATE_CHANGE`). 칸이 없거나 비면 null(화면 "-").
  - 공포일이 바뀐 켜진 줄은 매일 실행에서 공포일·시행일만 고친다(처음 본 날은 그대로).
  - `--backfill-effective`가 베트남도 채운다(`EFFECTIVE_SOURCES`에 `vn-vanban`, 켜진 줄 중 시행일이 빈 줄, 1줄에 1번).
  - 2026-12-04 시험(시행령 5건 428~432/2026/NĐ-CP): 칸 5건 모두 날짜가 있었다. vbpl.vn 본문 문장과 대조한 2건(428 → 2027-01-15, 432 → 2026-12-01)은 같았다.
    첨부 PDF 는 5건 중 4건이 스캔 이미지, 1건은 글자가 깨져 쓰지 않는다. vbpl.vn 은 sitemap 에 최근 며칠 문서가 없고(5건 중 3건) 첫 화면은 `/api/`(robots 막음)로 채워 매일 실행에 쓰지 않는다.
- **통합본 제외**(2026-12-04 담당자 결정, `vn-vanban/real.ts` `isConsolidated`): 문서 번호에 "VBHN"(văn bản hợp nhất, 여러 개정을 합친 글)이 있는 줄은 남기지 않는다.
  원문 시행령·시행규칙과 내용이 겹치고 시행일 칸이 비어 있다. 품목 이름·규제 단어 검색 모두에 적용한다. 국방부(BQP) 문서는 그대로 남긴다.
- **품목 이름**(`overseas-names.ts` `VI_ALT`): Wikidata 이름표에 더해 옛 표기(clorua·sunfat·photphat·hiđroxit)와 국제 표기(clorid·sulfat·phosphat·hydroxid)를 함께 검색한다.
  - 근거: 정부 문서 제목이 둘을 섞어 쓴다(38/2026/TT-BCT "Natri hydroxit", Wikidata 이름표 "Natri hiđroxit"로는 0건).
  - 표시(성조)만 다른 표기는 사이트 검색 결과가 같아 한 번만 묻는다(`foldVi`). 검색어 23개 → 52개.
  - 사이트 검색은 표시를 무시하고 글자 일부도 맞춘다("urê" 검색에 "Sinosure"). 받은 줄은 제목에 검색어가 단어 단위로 있을 때만 남긴다(`viTitleHas`, 표시 무시·đ→d).
  - 2026-12-04 검색 시험(후보 45개): 2026년 문서가 새로 걸린 것은 가성소다 "natri hydroxit" 2건뿐. "sô đa"(소다회 관용명)는 "số"(번호)에 걸려 잡음이라 넣지 않았다.
- **제목 규제 단어**(`overseas-check.ts` `TITLE_RULE_WORDS`): 제목에 "tiền chất"(전구물질)·"hóa chất"(화학물질)이 있는 2026-01-01 이후 문서를 남긴다.
  - 단어마다 사이트 검색 1번(첫 쪽 50줄, 최신 순). 2026년 문서는 첫 쪽 안에 다 들어온다(2026-12-04: hóa chất 10건, tiền chất 7건).
  - 품목 이름으로도 잡힌 문서는 그 품목으로 남긴다. 아니면 관련 품목은 비워 두고 `matched_terms`에 단어를 적는다. 본문은 받지 않는다.
  - 화면: 관련 품목 칸 "확인 필요 (i)", (i)는 "제목에 우리 품목 이름은 없고 'hóa chất(화학물질)' 같은 규제 단어가 있어…" + 원문 제목(`overseas-screen.ts` `titleRuleMatch`).
- **미리 보기**(2026-12-04 `--load-history --since=2026-01-01 --source=vn-vanban --dry-run`): 호출 75번(다시 시도 1, 시행일 조회 19번), 188초, 새 문서 19건.
  - 품목 이름 2건(가성소다): 38/2026/TT-BCT(시행 2026-07-01), 60/VBHN-TT-BCT(통합본, 시행 -).
  - 규제 단어 17건: hóa chất 10건(24·25·26/2026/NĐ-CP 화학물질법 시행령, 275/2026/NĐ-CP 화학물질 행정처벌, 01·02/2026/TT-BCT, 05/2026/TT-BYT, 14/2026/TT-BVHTTDL, 통합본 2),
    tiền chất 7건(28/2026/NĐ-CP 마약·전구물질 목록, 60/2026/TT-BYT 의료기기 전구물질, 36/2026/TT-BCT·09/2026/TT-BQP 폭약 전구물질, 통합본 3).
  - 잡음으로 볼 만한 것: 통합본(VBHN) 6건은 원문과 내용이 겹친다 → 빼기로 함(위 "통합본 제외"). 09/2026/TT-BQP(국방부 관할 폭약 전구물질)는 회사 업무와 거리가 있지만 둔다.
- **매일 실행(06:30) 늘어나는 것**: 검색 24번(검색어 23 + 첫 화면 1) → 55번 안팎(검색어 52 + 규제 단어 2 + 첫 화면 1), +31번.
  2026-12-04 이력 미리 보기 기준 요청 1번 약 2.5초(간격 1초 + 응답)라 약 +80초, 베트남 전체 약 2분 20초. 새 문서가 있는 날은 1건에 +2.5초(상세 1번).
  해외 9곳은 동시에 돌므로 가장 긴 사이트(영국 약 140초)와 비슷해진다. 300초 안.

### 출처 더하기: EU·캐나다·대만·미국 eCFR (2026-12-04, 29단계 — 시험 결과 표, 아래 "EU·캐나다 만듦")

User-Agent `regulation-monitor/1.0`, 동시 요청 없음, 간격 1초 이상, robots.txt 먼저. 시험 스크립트는 저장소 밖 임시 폴더.

| 출처 | 받는 길 | 키 | robots | 이용조건(읽은 곳 · 요지) | 우리 품목 결과 | 쓴 요청 |
|---|---|---|---|---|---|---|
| EU EUR-Lex (eur-lex.europa.eu) | RSS·화면 | - | **robots.txt 부터 HTTP 202 빈 본문**(자동 요청 확인 화면으로 보임) → 멈춤 | (이 사이트에서는 못 읽음) | - | 2 (멈춤) |
| EU 출판국 CELLAR SPARQL (publications.europa.eu/webapi/rdf/sparql) | SPARQL GET, JSON | 없음 | 허용(`/webapi/` 막힘 없음) | Commission Decision 2011/833/EU 제4·6·9조: 상업·비상업 재사용 허용, 신청 없이, 원칙적으로 무료, 조건은 출처 표시·원뜻 왜곡 금지·위원회 책임 없음. Regulation (EU) No 216/2013 제1조: 전자판 관보만 정본·법적 효력 | 2026-01-01~ 규칙·결정·지침 2,094건, 제목에 품목 이름: 요소 2건(러시아산 요소 반덤핑 조사 종료 2026/2579, 러시아·트리니다드토바고·미국산 요소·질산암모늄 혼합물 반덤핑 확정 2026/65), 잘못 걸린 1건(긴 화합물 이름 속 "ammonium chloride") | 10 |
| 캐나다 법령 (laws-lois.justice.gc.ca) | 색인 `eng/XML/Legis.xml`(5.3MB, 법률 1,946·규정 9,800, 칸: 번호·제목·현행 기준일만) + 법령마다 XML(`lims:lastAmendedDate` 있음) | 없음 | robots.txt 없음(404) | Reproduction of Federal Law Order(SI/97-5): 누구나 무료·허락 없이 연방 법령 복제 가능, 정확성 주의, 공식판처럼 보이게 하지 말 것 | 마약류 법(CDSA) 별표 VI·Precursor Control Regulations: 과망간산칼륨(기준 50 kg) / Explosives Regulations, 2013: 질산칼륨(CAS 7757-79-1, 90% 이상) | 7 |
| 캐나다 관보 Part II (gazette.gc.ca) | RSS `rss/p2-eng.xml`(호 단위) + 호 목차 화면(규정 제목) | 없음 | robots.txt 없음(404) | (못 읽음) | 2026-12-02 호 목차 규정 21건 예: "Domestic Substances List — Order … Amending the Canadian Environmental Protection Act, 1999" | 3 |
| 대만 법규자료고 (law.moj.gov.tw) | **robots 가 `/` 전체를 막고** `/LawClass/LawAll.aspx`(법령 하나 전문)·`/News/NewsDetail.aspx`·`/SearchEngineSitemap.aspx`만 허용 → API·공개데이터 파일 경로는 쓰지 않음. 사이트맵은 pcode 주소 11,818개뿐(이름·날짜 없음) | 없음 | 위와 같음 | 법령 화면 자체의 안내는 robots 로 막혀 못 읽음. 정부 공개데이터 이용약관(data.gov.tw/license, 政府資料開放授權條款 제1판): 목적·시간·지역 제한 없이 무료 이용, 顯名聲明(출처 표시) 필요, CC BY 4.0 호환 | 이름으로 법령을 찾을 허용된 길이 없어 품목 시험 못 함. pcode 를 사람이 알려 주면 법령 하나씩(이름·공포/수정일·전문) 받을 수 있음 | 3 (+data.gov.tw 2) |
| 미국 eCFR (ecfr.gov) | 검색 API `api/search/v1/results`(키 없음, robots 허용. 화면 `/search`·`api/versioner/v1/full/`은 막힘) | 없음 | 위와 같음 | 개발자 문서 화면이 사람 확인 화면으로 판정돼 멈춤 → 못 읽음 | 현행 조항(이름 검색): 과망간산칼륨 104(21 CFR 1310 DEA 목록, 40 CFR 302.4 등), CAS 7722-64-7 3, 질산칼륨 81, 가성소다 412, 요소 596 — 이름이 흔한 품목은 너무 많이 걸림 | 7 (멈춤) |

- 지금 `regulation_overseas_docs.source` 는 check 제약(10곳)이 있어 새 출처는 그 제약을 바꾸는 migration 이 필요하다(인도 25단계와 같은 방법).
- 대만 번체 이름: `overseas-names.ts` 에 번체 칸이 없다. 이미 적힌 Wikidata Q 번호 26개로 wbgetentities 1번이면 zh-hant·zh-tw 이름표를 받을 수 있다(이번에는 부르지 않음).

### EU·캐나다 만듦 (2026-12-04, 29단계)

- **표**: `20261204084427_regulation_overseas_eu_canada.sql`(2026-12-04 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법).
  `regulation_overseas_docs.source` 허용 값에 `eu-cellar`·`ca-justice`, 같은 표에 `date_basis`(공포일 칸이 무엇인지) 칸.
  새 표 `regulation_overseas_laws`(출처·법령 ID·제목·원문 주소·마지막 개정일·걸린 품목과 원문 조각 `item_hits`·처음/마지막 확인).
- **EU(`eu-cellar`, 해외 규제 탭 발행국 "EU")**: `_adapters/overseas/eu-cellar/`. 출판국 CELLAR SPARQL 1번(매일 최근 30일, 약 5초).
  공포일 = 관보 게재일(`cdm:official-journal-act_date_publication`), 없으면 문서일(`date_basis`에 어느 쪽인지, 화면 공포일 (i)).
  시행일 = 시행일(entry into force), 여러 개면 공포일 이후 가장 이른 날. 문서 종류 = 영어 제목 앞부분(`overseas-doc-kinds.ts` EU 표).
  원문 링크 `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:<번호>`(우리 프로그램은 eur-lex 를 부르지 않는다: 자동 요청에 202 빈 응답).
  품목 찾기(제목만, 본문 검색 없음, `overseas-check.ts`): 품목 영어 이름(`euTitleMatch`: 앞 글자가 글자·숫자·`)`·`]`·`-`·`,` 이면 아님 → 긴 화합물 이름 속 일치 뺌).
  "mixtures of …" 구절 안의 이름 → 관련 품목 없이 "확인 필요"(matched_terms `urea (혼합물)`).
  제목 규제 단어(좁은 단어만, `TITLE_RULE_PATTERNS`): REACH · CLP · dual-use · drug precursors · explosives precursors · food additives → "확인 필요".
  CLP 는 제목에 "CLP" 글자 또는 "Regulation (EC) No 1272/2008"이 있을 때만("harmonised classification"은 넣지 않음, 아래 R0250).
  올해 이력(2026-01-01~) 17건 넣음(이름 1: 요소, 혼합물 1: 요소, 규제 단어 15: REACH 7·food additives 5·dual-use 2·CLP 1), 처음 본 날 = 공포일 09:00.
  그중 32026R0250(비스페놀 A 정정)은 제목에 "CLP" 글자가 없고 "harmonised classification"으로만 걸려 담당자가 잘못 걸린 것으로 정해 껐다(is_active=false, 지우지 않음) → 켜진 줄 16.
  정정문("Corrigendum to …")은 문서 종류 "정정문"(종류 칸이 빈 채 저장된 줄도 제목으로). 시행일이 모두 공포일보다 앞선 문서(소급 적용, 예 32026D1377)는
  날짜 칸 "시행 2024.05.08 (소급)", 시행 상태 표시는 붙이지 않는다.
- **캐나다(`ca-justice`, 법령 묶음 감시)**: `_adapters/overseas/ca-justice/`. 법령 XML 3개(`CA_WATCH`: C-38.8 Controlled Drugs and Substances Act,
  SOR-2002-359 Precursor Control Regulations, SOR-2013-211 Explosives Regulations, 2013)의 루트 `lims:lastAmendedDate`만 비교(매일 3번, 약 7~10초).
  처음 저장은 기준만(2026-12-04, 3개: 마지막 개정 10-01 · 10-01 · 10-21). 올해 이력 3줄 넣음(2026-12-04 담당자 승인, 처음 본 날 = 개정일 09:00, 카드 숫자 그대로). 개정일이 바뀌면 해외 규제 탭에 한 줄(발행국 캐나다, 제목 = 법령 원문 제목,
  문서 종류 "법령 개정", 날짜 칸 "개정 YYYY.MM.DD", 원문 ↗) → "새 해외 문서" 카드. 품목 상세(15·18번)에 "캐나다: <법령> (<원문 조각>)"과 원문 ↗.
  원문 조각(`lawSnippet`): 이름이 처음 나온 곳부터 다음 번호 항목 전까지(예 "Potassium permanganate 50 kg").
- **실패 알림**: 두 출처 모두 실행 기록 `regulation-overseas-eu-cellar`·`regulation-overseas-ca-justice`로 3일 연속 실패 팝업·메일에 들어간다(SITES 에서 자동).
- **출처 줄**: EU "출처 유럽연합 출판국(EU 관보 데이터), 재사용 근거 Commission Decision 2011/833/EU. 법적 효력은 EU 관보 전자판에만 있습니다." /
  캐나다 "Reproduction of Federal Law Order(SI/97-5)에 따라 옮김. 공식판이 아닙니다."

### KOTRA 중국 동향(참고) (2026-12-04, 32단계)

- **만든 것**: 해외 사이트 `kr-kotra-cn`(발행국 중국, `_adapters/overseas/kotra/` — 33단계에서 일본과 같이 쓰게 `kr-kotra-cn/`에서 옮김, 키 `REGULATION_DATA_GO_KR_KEY`, 없으면 샘플).
  마이그레이션 `20261204120548_regulation_overseas_kotra_cn`(source 제약에 `kr-kotra-cn`, 요약 칸 `summary` — 그 파일 하나만 적용).
- **고르기**(`_lib/kotra-match.ts`): HTML 글자를 풀고 제목+요약(요약이 비면 제목만)에서 공백을 지운 뒤 단어를 맞춘다.
  단어: 수출통제·수출관리·이중용도·관세법·통상법규·통상정책·제재·금수·수출허가·수출금지·관세부과·관세인상·상호관세·반덤핑·화학품·위험화학품·전구물질·易制毒·两用物项·出口管制·통관·수입규제·수출입관리("관세" 단독은 쓰지 않음).
  관세부과·관세인상·상호관세·제재로만 걸렸고 제목에 미국·對美·대미·美·미중·트럼프가 있으면 뺀다. 품목 한글 이름(nameKo + 고시에서 확인한 이름)이 나오면 그 품목을 붙인다
  (두 글자 이하 이름은 앞에 다른 한글이 붙으면 아님 — "불안요소"). 품목이 없으면 관련 품목 "-"(참고).
  33단계에서 더함(두 나라 같이): 두 글자 이하 이름은 뒤에 한글이 바로 붙어도 아님("기술 요소로"), 단 요소수·요소비료는 남김 /
  공백을 지운 글자에서 "경제재정"의 일부로만 나온 "제재"는 아님. 바꾼 뒤 중국 dry-run 12건 그대로(빠진 74건 까닭도 같음).
- **화면**: 해외 규제 탭 중국 줄. 문서 종류 "KOTRA 동향(참고)"(메뉴에서 따로 고를 수 있음), 제목 아래 "발행 KOTRA 베이징무역관"(빈 값이면 "KOTRA")과 요약 앞 3줄(원문 그대로),
  링크 "첨부 보고서 ↗"(API 의 fileLink), 날짜 "공개 YYYY.MM.DD"(시행일 없음). 품목 칸 "-" 옆 (i)에 "참고 동향"과 걸린 단어. 제목 번역은 하지 않는다(한국어).
  출처 줄 "중국 동향: 대한무역투자진흥공사(KOTRA) 중국 글로벌 이슈 모니터링, 공공데이터포털".
- **카드·메일**: 품목 이름이 걸린 글만 "새 해외 문서" 카드·"새 문서" 표시에 센다(`overseas-screen.ts isReferenceDoc`). 참고 동향은 목록에만. 메일에는 해외 문서가 들어가지 않는다(지금 구조).
- **매일**(해외 확인 06:30 안에서): 무역관 지정 없이 `numOfRows=20` 1번(약 1초), 공개일이 30일 안인 글만 비교. 실행 기록 `regulation-overseas-kr-kotra-cn`(3일 연속 실패 알림 대상).
- **지난 글**: `run-overseas-check.mjs --load-history --since=2021-01-01 --source=kr-kotra-cn`. 2026-12-04 담당자 승인으로 86건 중 12건 저장(처음 본 날 = 공개일 09:00, 품목 걸림 0건 → 모두 참고 동향, 카드 2건 그대로).
  빠진 74건: 걸린 단어 없음 70, 미국 관련 관세·제재만 4(2025-11-12 대미 제재 완화, 2025-03-05 미국 기업제재·대미 관세 부과, 2025-02-05 미국산 수입품 관세).
- 문서 종류 메뉴: 원문과 한국어 이름이 같은 종류는 괄호를 붙이지 않는다(캐나다 "법령 개정 (법령 개정)" → "법령 개정").

#### 시험 기록 (32단계 처음, 코드 없이)

- **출처**: 공공데이터포털 "대한무역투자진흥공사_중국 글로벌 이슈 모니터링 정보"(15146888), `apis.data.go.kr/B410001/chinaGlobalIssueMonitoring/getChinaGlobalIssueMonitoring`.
  키 `REGULATION_DATA_GO_KR_KEY`(활용 신청 더함, 바로 됨). 이용허락범위 제한 없음. 법령 원문이 아니라 KOTRA 무역관의 이슈 글이다(참고).
  KOTRA 누리집(dream.kotra.or.kr)은 robots.txt 전체 금지라 열지 않는다. 같은 기관 "해외시장뉴스"(15034831)는 공공누리 제4유형이라 쓰지 않는다.
- **요청 9번**(1초 간격, 오류 0). `search3`(무역관)는 명세에 필수지만 없어도 정상 응답(전체). 전체 **86건**(2021-01-11 ~ 2026-11-06, 공개일 내림차순), `numOfRows=100` 한 번에 다 온다.

| 무역관(`kbc`, 응답에 온 값만) | 건수 | 날짜 | 카테고리 |
|---|---|---|---|
| 베이징무역관 | 64 | 2021-01-11 ~ 2026-11-06 | 경제통상 리포트 31 · Global Issue Monitoring 33 |
| 상하이무역관 | 3 | 2021-05-11 ~ 2023-12-28 | Global Issue Monitoring 3 |
| (빈 값) | 19 | 2021-03-10 ~ 2025-11-12 | Global Issue Monitoring |

- 연도별: 2021 24 · 2022 12 · 2023 16 · 2024 10 · 2025 15 · 2026 9(한 달에 1건 안팎). 나라 `nat` 모두 중국, 지역 `regn` 모두 아시아.
- `smmarCn`: 본문이 아니라 짧은 요약(중간값 94자, 최대 391자, 빈 값 5건). "◈" 글머리, 11건은 "세부 사항은 유첨 보고서 참고"로 끝남. 31건에 `&nbsp;`·`&#39;` 같은 HTML 글자 표시가 섞여 있어 풀어서 보여야 한다.
- `fileLink`: 86건 모두 `dream.kotra.or.kr/ajaxa/fileCpnt/fileDown.do?gbn=n01&nttSn=…&atFileSn=…`(첨부 보고서 내려받기). 열지 않아 파일 형식은 모른다. 원문 화면 링크 칸은 없다.
- `search1`(게시일): **공개일(`othbcDt`) 그 하루만**(20260804 → 2건, 20260101 → 0건, 등록일만 20260325 인 글 → 0건). 그 날 이후 조건은 안 된다. `search2`(제목) 글자 포함 검색은 된다("통상" → 40건).
- **우리 품목 맞추기(2026-01-01 이후 9건)**: 품목 이름 걸림 0건, 규제 단어 걸림 0건. 전체 86건에서도 품목 이름은 1건(2023-11-16 "요소" — "불안요소"의 일부라 잡음)뿐.
  규제 단어(전체 86): 관세 9 · 수출통제 7 · 수출 통제 3 · 수출 허가 2 · 이중용도 2 · 수출 금지 1 · 반덤핑 1 · 덤핑 1, 위험화학품·화학품·전구물질·易制毒·수출입 금지 0.
  "관세" 혼자는 해상물류 운임·경제 전망 글에도 걸려 잡음이 많다.

### KOTRA 일본 동향(참고) (2026-12-04, 33단계)

- **출처**: 공공데이터포털 "대한무역투자진흥공사_일본 글로벌 이슈 모니터링"(15178608, 2026-11-16 등록), `…/B410001/japanGlobalIssueMonitoring/getJapanGlobalIssueMonitoring`.
  이용허락범위 제한 없음(상세 화면 확인). 키는 중국과 같은 `REGULATION_DATA_GO_KR_KEY`(첫 요청은 활용 신청 반영 전이라 403 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`, 1시간 뒤 정상).
  **미국(15134045, usaGlobalIssueMonitoring)은 상세 화면 글·메타데이터가 공공누리 제4유형(상업적 이용 금지, 변경 금지)이라 쓰지 않는다(부르지 않음).**
- **만든 것**: source `kr-kotra-jp`(발행국 일본), 중국과 같은 어댑터(`_adapters/overseas/kotra/`)·고르기(`kotra-match.ts`)·화면을 나라 값으로 같이 쓴다(복사 없음).
  마이그레이션 `20261204121938_regulation_overseas_kotra_jp`(source 제약에 `kr-kotra-jp` — 그 파일 하나만 적용).
  출처 줄 "일본 동향: 대한무역투자진흥공사(KOTRA) 일본 글로벌 이슈 모니터링, 공공데이터포털".
- **시험(요청 2번)**: 응답 칸은 중국과 같다(nat·regn·kbc·nttSj·nttCtgryNm·smmarCn·regDt·othbcDt·nttSn·fileLink). 전체 **66건**(2021-01-27 ~ 2026-10-02, 공개일 내림차순).
  무역관: 도쿄 61(GIM 36 · 경제통상 리포트 25) · 빈 값 4 · 오사카 1. 연도별 2021 7 · 2022 9 · 2023 12 · 2024 15 · 2025 11 · 2026 12.
  `smmarCn` 짧은 요약(중간값 104자, 최대 335자, 빈 값 2), `fileLink` 66건 모두 dream.kotra.or.kr 첨부 내려받기(원문 화면 링크 칸 없음).
- **일본에만 더한 단어**(`KOTRA_EXTRA_WORDS`): 외환법·수출무역관리령·안전보장무역·화심법·독물및극물·노동안전위생법·식품위생법(2026-12-04 66건에서 모두 0건).
  "독물"·"극물" 단독, "외국환", "비료"는 넣지 않는다.
- **저장**(2026-12-04 담당자 승인, 처음 본 날 = 공개일 09:00, 품목 걸림 0 → 모두 참고 동향, 카드 2건 그대로):
  2026-09-15 [일본 경제통상 리포트 26-07] 2026년 일본 통상백서 분석(관세인상) / 2025-12-10 중일 갈등에 따른 중국의 제재 조치가 일본 경제에 미치는 영향(제재) /
  2025-06-13 [경제통상리포트 25-04] 일본 수출관리제도 개정과 보완적 수출규제 시행(수출관리). 빠진 63건은 모두 걸린 단어 없음.
  잡음 막기 전에는 2023-06-19 반도체 전략("핵심기술 요소로")과 2022-06-08 새로운 자본주의("경제재정")도 걸렸다.
- **매일(06:30 해외 확인 안)**: 요청 1번(최신 20건, 약 0.1~3초). 해외 사이트는 동시에 돌아 해외 전체 시간은 그대로 약 150~170초(가장 긴 곳은 영국).

### 대만 법령 묶음 감시 (2026-12-05, 36단계)

- **만든 것**: 해외 사이트 `tw-moj`(발행국 TW "대만", `_adapters/overseas/tw-moj/`, 키 없음). 캐나다(`ca-justice`)와 같은 법령 묶음 감시(`watchLaws` → `overseas-check.ts compareLaws`).
  법령 화면 `LawAll.aspx?pcode=` 만 연다(robots 허용). **`/api/`·`LawGetFile.ashx`(附檔)는 robots 허용 밖이라 부르지 않고, 시험 때 받은 법률 파일도 코드에서 쓰지 않는다.** 명령 파일(25.8MB)은 받지 않았다.
- **감시 법령 10개**(`TW_WATCH`, 담당자 선택): O0060012 毒性及關注化學物質管理法 · O0060013 毒性及關注化學物質管理法施行細則 · J0030042 先驅化學品工業原料之種類及申報檢查辦法 ·
  L0040084 食品添加物使用範圍及限量暨規格標準 · L0030010 管制藥品管理條例 · C0000008 毒品危害防制條例 · J0090004 貿易法 · M0030039 肥料管理法 · N0060001 職業安全衛生法 ·
  N0060054 危害性化學品標示及通識規則(12/5 화면 확인: 修正日期 民國115年08月26日 = 2026-08-26, 일부 조문 2029-01-01 시행, 附檔 7개).
- **표**: `20261205023358_regulation_overseas_taiwan.sql`(2026-12-05 개발 DB 반영: 이 파일 하나만 `db-apply.mjs`와 같은 방법). `regulation_overseas_laws.source` ('ca-justice','tw-moj'), `regulation_overseas_docs.source`에 `tw-moj`.
- **처음 저장**(2026-12-05): 기준 10줄(`regulation_overseas_laws`, 변경 내역 없음) + 올해 이력 1줄(N0060054 2026-08-26, 해외 탭 "법령 개정", 처음 본 날 = 修正日期 09:00).
  번역 1건("유해화학물질 표시 및 일반 규칙", AI 번역). "새 해외 문서" 카드 2건 그대로(처음 본 날이 8월이라).
- **매일(06:30 해외 확인 안)**: 법령 화면 10번(1.1초 간격, 약 11초). 修正日期가 바뀐 법령만 해외 탭 "법령 개정" 한 줄(처음 본 날 = 찾은 시각 → "새 해외 문서" 카드).
  실행 기록 `regulation-overseas-tw-moj`(3일 연속 실패 팝업·메일에 들어감, SITES 에서 자동). 403·429·503·법령 화면이 아닌 응답이면 이 사이트만 멈춤.
- **화면**: 해외 규제 탭 나라 "대만"(`view.ts OVERSEAS_COUNTRIES` TW). 제목 = 법령 원문 이름 + [AI 번역], 문서 종류 "법령 개정", 날짜 칸 "개정 YYYY.MM.DD (i)"(修正日期, 민국 연도를 서기로).
  관련 품목은 "확인 필요 (i)"(附表 PDF 를 사람이 봐야 앎). 출처 줄 "대만 법령: 法務部 全國法規資料庫(政府資料開放授權條款 第1版)".

#### 시험 기록 (2026-12-04~05, 36단계 처음, 코드 없이)

- **경과**: 29단계 보류(robots 전체 금지) → 12/4 담당자 재확인: `LawAll.aspx`는 허용, 공식 Open API(`/api/swagger`), 이용조건.
  이용조건(담당자가 읽음): `law.moj.gov.tw/Service/Copyright.aspx` "政府網站資料開放宣告" — 政府資料開放授權條款 第1版, 무상·비독점, 상업 서비스 포함 이용 가능, 별도 허락 불필요, 출처 표시, 악의적 변경 금지.
- **robots.txt**(12/5 다시 받음): `Disallow: /` + `Allow: /News/NewsDetail.aspx`, `/LawClass/LawAll.aspx`, `/SearchEngineSitemap.aspx`. **`/api/`·`LawGetFile.ashx`(附檔 PDF)는 허용 목록에 없다.**
- **법령 화면 `LawAll.aspx?pcode=`**(요청 4번, 각 50~110KB): 칸이 id 로 붙어 안정적으로 읽힌다 — 이름 `a#hlLawName`, 修正日期 `tr#trLNNDate td`("民國 114 年 05 月 07 日" → 민국+1911 → 2025-05-07),
  生效狀態 `tr#VaildState td`(있을 때만, "最後生效日期：民國 116 年 07 月 01 日" → 2027-07-01), 附檔 `a#hlkFile` → `LawGetFile.ashx?FileId=…&lan=C`(받지 않음).

| pcode | 法規名稱 | 修正日期 | 生效狀態 | 附檔 |
|---|---|---|---|---|
| O0060012 | 毒性及關注化學物質管理法 | 2019-01-16 | - | 0 |
| O0060013 | 毒性及關注化學物質管理法施行細則 | 2019-09-03 | - | 0 |
| J0030042 | 先驅化學品工業原料之種類及申報檢查辦法 | 2025-09-03 | - | 2(附表一 甲類, 附表二 乙類 PDF) |
| L0040084 | 食品添加物使用範圍及限量暨規格標準 | 2025-05-07 | 일부 조문 2027-07-01 시행 | 36 |

- **Open API**(swagger `/api/swagger/docs/v1`, 자료 갱신 2026/11/27): `https://law.moj.gov.tw/api/ch/law/json`(법률, `ChLaw.json.zip` 6.1MB → 풀면 26MB, 1,351건),
  `…/api/ch/order/json`(명령, `ChOrder.json.zip` 25.8MB — 받지 않음, 담당자 답 대기). 칸: LawLevel·LawName·LawURL(pcode)·LawCategory·LawModifiedDate(異動日期, YYYYMMDD)·LawEffectiveDate·LawEffectiveNote·LawAbandonNote(廢止)·EngLawName·LawAttachements·LawHistories·LawArticles.
  법률 파일의 毒性及關注化學物質管理法 날짜(2019-01-16)는 화면 修正日期와 같다.
- **법률 파일에서 찾은 후보**(이름은 파일 그대로): O0060012 毒性及關注化學物質管理法(2019-01-16) · L0030010 管制藥品管理條例(2017-06-14) · C0000008 毒品危害防制條例(2022-05-04) ·
  J0090004 貿易法(2019-12-25) · M0030039 肥料管理法(2002-06-19) · N0060001 職業安全衛生法(2025-12-19, 시행 2026-07-01) · D0120005 爆竹煙火管理條例(2010-06-02) ·
  J0020042 事業用爆炸物管理條例(2019-12-11) · G0350001 關稅法(2022-05-11) · L0040001 食品安全衛生管理法(2019-06-12). 법률 중 2026년 개정 후보 0.
  先驅化學品·戰略性高科技貨品·危害性化學品·公共危險物品·食品添加物 이름은 법률 파일에 없다(명령이라 명령 파일에 있을 것).
- 요청 10번(robots 1, 법령 화면 4, swagger 2, 파일 머리 2, 법률 파일 1). 시험 스크립트·파일은 저장소 밖 임시 폴더.

### 대만 기관 공고 시험 (2026-12-05, 39단계, 시험만 — 코드·DB 쓰기 없음)

User-Agent `regulation-monitor/1.0`, 한 번에 하나, 1.1초 간격. 시험 스크립트·응답은 저장소 밖 임시 폴더. 요청: 화학물질관리서 8번, 무역국 1번.

| 기관 | 목록 주소 | robots | 이용조건(읽은 곳 · 요지) | 2026 건수 | 걸린 수 | 하루 요청 | 막힌 곳 |
|---|---|---|---|---|---|---|---|
| 화학물질관리서(環境部化學物質管理署, cha.gov.tw) | `lp-91-1.html` 公告毒性化學物質(6줄) · `lp-492-1.html` 公告關注化學物質(3줄) · `lp-21-1.html` 最新消息(한 쪽 16줄, `lp-21-1-<쪽>-20.html`) · 환경부 草案預告 `oaout.moenv.gov.tw/law/index.aspx?LawType=12`(표 序·資料日期·主旨·法規類別, 한 쪽 10줄, 전체 16줄, 상세는 join.gov.tw). 모두 서버 화면. RSS·공고 전용 공개데이터 메뉴 없음 | `/robots.txt` 없음(첫 화면으로 넘어감), oaout 도 없음 | `cp-75-61-609f2-1.html` 網站資料開放宣告: 著作權 범위 자료는 CC BY 4.0, 무상·비독점, 상품·서비스 개발 포함 이용, 별도 허락 불필요, 출처(註明出處) 표시 | 17(公告毒性 6은 날짜가 모두 115-12-03 = 화면 갱신일로 보이는 옛 보도 공고 · 最新消息 1 행사 · 草案預告 10) | 품목 0(번체 이름 없음, CAS 0) · 좁은 단어 2026 실제 0(公告毒性 4줄은 날짜만 2026) | (만들면) 1~2 | 公告毒性化學物質 목록 날짜가 게시일이 아님 |
| 국제무역서(經濟部國際貿易署, trade.gov.tw) | 못 찾음 | **`/robots.txt` 403 "FORBIDDEN"** → 규칙대로 멈춤(우회 안 함) | 못 찾음(읽지 않음) | - | - | - | robots.txt 403 |

- 품목 번체 이름: `overseas-names.ts` 에 번체 칸이 없어 "번체 이름 없음". 제목에 CAS 가 든 줄 0.
- 단어별(모은 제목 35줄 / 그중 2026): 毒性化學物質 3/2 · 關注化學物質 4/0 · 毒化物 2/2 · 列管 4/2 · 公告 17/13 · 預告 10/10 · 輸入 3/3 · 管制 1/1 · 化學物質 9/3 · 戰略性高科技貨品·輸出入·先驅化學品 0.
  "公告"·"預告"는 草案預告 전부(폐기물·대기·교육 등)에 들어 있어 잡음. 2026 "毒性化學物質"·"毒化物"·"列管" 줄은 모두 날짜가 화면 갱신일인 옛 공고.
- tw-moj(법령 10개)와: 겹침 없음. 毒性及關注化學物質管理法·시행세칙 개정은 tw-moj 가 修正日期로 잡는다. 草案預告는 법령 개정 전 예고라 새로 알 수 있지만, 지금 16줄 중 화학물질 관련 0.

### 미국 USITC 조사·영국 gov.uk 안내·EU EFSA 시험 (2026-12-06, 45단계, 시험·dry-run 만 — 코드·DB 쓰기 없음)

User-Agent `regulation-monitor/1.0`, 한 번에 하나(USITC 10초 · gov.uk 1초 · EFSA 1초 간격). 스크립트·응답·자세한 표는 저장소 밖 `regulation-output/45/`(결과_45.md). 요청: USITC 2번(HEAD 1 + 파일 1), gov.uk 36번, EFSA 4번.

| 출처 | 주소 | robots · 이용조건 | 응답 | 걸린 것 | 하루 요청 | 추천 |
|---|---|---|---|---|---|---|
| 미국 국제무역위원회 조사(USITC IDS) | `ids.usitc.gov/investigations.json` | robots 없음(오류 화면) · 미국 공공 영역 | HEAD: Last-Modified 있음, ETag 없음. 파일 37MB·4,456건, 35초, 읽기 2초 | Import Injury 만, 사건별 최신 단계: 11사건 · 진행 중 3(과망간산칼륨 중국 Review 6 2026-11-02 시작, MKP 중국 Review 3 표결 2026-12-08, 인산비료 모로코·러시아 재검토 결정 2027-05-26 → MAP·DAP) | HEAD 1, 바뀐 날만 파일 1 | 만든다(새 표 + 바뀐 줄은 해외 문서 `us-itc`) |
| 영국 gov.uk 검색 API | `www.gov.uk/api/search.json?q="<이름>"&filter_public_timestamp=from:…` | /search/all*·/*/print 만 막음 · OGL v3.0 | 모두 200 | 307줄(문서 203) → 거르기 뒤 44줄(문서 17): Home Office 전구물질·독극물 안내, HMRC CBAM, FSA 첨가물 목록, UKHSA 가성소다 등 | 28~36 | 만든다(거르기 조건부, 해외 문서 `uk-govuk`) |
| EU 식품안전청(OpenEFSA) | `open.efsa.europa.eu/api/question/…`, `/api/substance/…` | /swagger/ 등만 막음 · legal notice 못 읽음 | 화면이 모든 `/api/` 요청에 계산한 `x-security` 머리를 붙임 → 흉내 내지 않음. 머리 없는 1번은 작업 환경 권한 판단에서 거부되어 부르지 않음 | 없음 | - | 보류(담당자 결정) |

- USITC 이름: overseas-names 영어 이름만으론 부족해 미국 제목용 이름을 따로 둔다(14 `sodium gluconate`, 25 `potassium phosphate salts`, 23·24 `phosphate fertilizers`, 26 `carboxymethylcellulose`). 빼는 규칙: Investigation Type `Import Injury` 만(337 특허 사건 4건 빠짐), urea 는 "Urea Ammonium Nitrate"(Solid Urea 아님) 뺌, glucose·salt 는 쓰지 않음.
- USITC 파일에는 담당자 이름·이메일·전화, 참가자 이름이 있다. 저장·화면에 쓰지 않는다. Commerce Orders 의 계속·취소 날짜는 줄마다 다르게 채워져 "부과 중" 판단에 쓰지 않는다(참고만).
- USITC 매일 비교: 조사 ID 기준 새 조사, 상태(Investigation Status), 표결일·결정일. Last-Modified 가 같으면 파일을 받지 않는다.
- gov.uk 거르기: format(regulation · statutory_guidance · detailed_guide · guidance · notice · 의견수렴 3종 · ukhsa_chemical_hazard · policy_paper · document_collection · impact_assessment)만, 그리고 제목·요약에 품목 이름 또는 제목 주제어(precursor · poison · explosive · CBAM · E numbers/Food additives · tariff suspension/quota). 따옴표 검색이 본문까지 찾아서 2단계가 필요하다. `public_timestamp`는 마지막 갱신일.
- uk-leg(개발 DB 17줄)와 겹치는 문서 없음. 같은 주제(북아일랜드 폭발물 전구물질, 기후변화부담금)는 법령 ↔ 기관 안내로 보완.
- 표 초안: `regulation-output/45/migration-draft.sql`(새 표 `regulation_overseas_cases`, `regulation_overseas_docs.source`에 `us-itc`·`uk-govuk`). 반영하지 않음.
- **EFSA 보류(2026-12-06 담당자 결정)**: 화면이 부르는 JSON 이 계산한 화면 보안 값(`x-security`)을 요구한다 → 자동 수집을 허용하지 않는 것으로 본다. 우리 품목의 식품첨가물 용도(E 번호)도 확인하지 않았다. 만들지 않는다.

### 미국 무역위원회 조사·영국 정부 안내 만듦 (2026-12-06, 46단계)

45단계 시험 결과대로 두 출처를 매일 06:30 해외 확인에 붙였다(사이트 목록 `SITES`에 넣어 실행 기록·3일 연속 실패 알림은 자동).

**A. 미국 무역위원회 조사(`us-itc`, `_adapters/overseas/us-itc/`, `_lib/us-itc.ts`, `_lib/us-itc-view.ts`)**
- 매일: HEAD 1번으로 파일(`ids.usitc.gov/investigations.json`)의 Last-Modified 를 지난 성공 실행 기록(note "ITC 갱신 …", "품목목록 …")과 비교 → 같으면 끝. 다르면 파일 1번(약 37MB, 10초 간격, 요청 하나 최대 150초).
- 수입 피해 조사(Import Injury)만. 담당자(Staff, Case Manager)·참가자(Participants)·증인 칸은 JSON 을 읽을 때 바로 버린다(저장·화면에 없음).
- 품목: 영어 이름(overseas-names) + 미국 제목용 이름(`ITC_TITLE_NAMES`: 14 sodium gluconate, 23·24 phosphate fertilizers, 25 potassium phosphate salts, 26 carboxymethylcellulose, 근거 제목 주석). 요소는 "Urea Ammonium Nitrate"(Solid Urea 아님) 제목 제외, 3 제설용소금·27 포도당은 쓰지 않음.
- 새 표 `regulation_overseas_cases`(조사 하나 = 한 줄, `supabase/migrations/20261206122851_regulation_overseas_us_itc_govuk.sql`). 비교: 새 조사 / 상태·단계 바뀜 / 표결일·결정일 바뀜 → 해외 문서 한 줄(source `us-itc`, 종류 "미국 무역위원회 새 조사·상태 변경·일정 변경", 제목은 한국어로 만듦, 번역 안 함, 원문 링크 = IDS 조사 화면 `ids.usitc.gov/case/<Case ID>/investigation/<Investigation ID>`). 처음은 기준 저장만. 파일에서 사라지거나 품목이 빠진 조사는 끈다(문서 줄 없음).
- 상무부 명령(Commerce Orders)은 번호·나라·발령일·취소일 글자만(`orders_summary`, 참고). "부과 중" 판단에 쓰지 않는다.
- 화면: 해외 규제 탭 나라 "전체"·"미국"일 때 목록 위 "미국 무역위원회 조사(참고) · 사건 N건 (진행 중 N)" 묶음(`_components/itc-cases-box.tsx`). 사건(Case ID)마다 최신 조사 한 줄, 진행 중 먼저.
  품목 상세: 진행 중이거나 최근 5년 안 사건만 "미국: 과망간산칼륨 중국산 반덤핑 6차 재검토 진행 중(2026-11-02~)" 한 줄(`overseas-screen.ts loadOverseasLawLines`).
- 2026-12-06 dry-run: 호출 2번, 16.9초. 파일 4,456건 중 수입 피해 1,949건, 걸린 조사 35건(11사건) → 기준 저장 35. 진행 중 사건 3: 과망간산칼륨 중국 6차 재검토(2026-11-02~), MKP 중국 3차 재검토(표결 2026-12-08), MAP·DAP 모로코·러시아 재검토(결정 2027-05-26, 같은 사건의 2차 환송 재조사도 진행 중).

**B. 영국 정부 안내(`uk-govuk`, `_adapters/overseas/uk-govuk/`)**
- GOV.UK search API, 품목마다 기본 영어 이름 첫 번째 하나 + 영국식 이름(`overseas-names.ts UK_GOVUK_ALT`: caustic soda, ammonium sulphate, soda ash, sodium gluconate, monoammonium/diammonium phosphate)으로 따옴표 검색 1번씩(하루 32번, 1초 간격). 매일은 최근 30일.
- 45단계 두 단계 거르기 그대로(`uk-govuk/real.ts`): 문서 종류(regulation · statutory_guidance · detailed_guide · guidance · notice · 의견 수렴 3종 · ukhsa_chemical_hazard · policy_paper · document_collection · impact_assessment) + (제목·요약에 품목 이름 또는 제목 주제어 precursor·poison·explosive·CBAM·E numbers/food additives·tariff suspension/quota).
- 해외 문서 표에 source `uk-govuk` 만 더함. 문서 번호 = 주소 경로, 종류 = format(한국어 이름 `overseas-doc-kinds.ts`), 기관 = 약자, 공포일 칸 = public_timestamp(마지막 갱신일), 시행일 없음. 제목은 다른 해외 문서처럼 번역.
- 올해 이력(2026-01-01~): dry-run 17건(45단계와 같음). 처음 본 날 = 게시일 09:00.
- 출처 줄: "영국 정부 안내: GOV.UK, Open Government Licence v3.0", "미국 조사 현황: U.S. International Trade Commission, Investigations Database System (공공 영역)"(`site-sources.tsx`).

### 인도 관보 시험 (2026-12-06, 47단계, 시험·dry-run 만 — 코드·DB 쓰기 없음)

User-Agent `regulation-monitor/1.0`, 한 번에 하나, 2.5초 간격. 스크립트·받은 화면·자세한 표는 저장소 밖 `regulation-output/47/`(결과_47.md). egazette 요청 22번(상한 40, GET 9·POST 12·HEAD 1), 막힘(403·412·429·503·사람 확인) 없음, PDF 받지 않음.

| 항목 | 결과 |
|---|---|
| 연결 | 서버가 Let's Encrypt 중간 인증서(YR1)를 보내지 않아 Node 기본으로는 인증서 오류. 공식 주소(AIA)에서 YR1·Root YR(ISRG Root X1 교차 서명)을 받아 사슬을 채워 연결(확인은 켠 채). 만들면 어댑터가 `node:https`에 이 두 인증서를 `ca`로 넘겨야 함 |
| 이용조건 | 인도 저작권법 제52조(1)(q) 원문 **못 찾음**(India Code robots.txt 403, 저작권청 인증서 오류). Disclaimer 에 재사용 조건 없음 |
| 최근 특별호 | 첫 화면 → postback `lnk_Extra_All` → `RecentUploads.aspx?Category=6`(Referer 없으면 error.aspx) → `Page$2~5`. 100건 = Publish Date 2026-12-02~05 약 3.5일 치(하루 최대 43건). 매일 7번 약 20초 |
| 이력 | `SearchMinistry.aspx`: 부처 + 월/연도(또는 날짜), 보안 문자 없음, 쪽마다 15줄. 2026-11 상공 23·재무 51·화학비료 7·환경 8. 올해 이력 약 90번·4분 |
| 원문 링크 | Download 는 postback → 세션 화면 `ViewPDF.aspx`. 관보마다 고정 주소 없음(`WriteReadData/2026/<번호>.pdf` HEAD 404). 첫 화면 + 관보 번호 표시 안 |
| 거르기 | 151건 중 4개 부처 69건 → 품목 이름·규제 단어 12건(DGFT 제29장 MIP·수입 정책 조건, DGTR 소다회 세이프가드 최종 판정, 반덤핑 5건, QCO 2건). 품목 이름으로 걸린 줄 0건("Soda Ash"는 이름 목록에 없음 → IN_ALT 추가 제안). 반덤핑을 품목 이름이 걸린 것만 남기면 7건 |
| 추천 | 만든다(조건부): 이용조건 판단, 인증서 대비, 반덤핑은 품목 이름만. source `in-egazette` 만 더함(새 표 없음), 초안 `regulation-output/47/migration-draft.sql` |

### 인도 관보 고시 감시 만듦 (2026-12-06, 48단계, `_adapters/overseas/in-egazette/`)

**이용조건**
- egazette Disclaimer 에는 재사용 조건이 없다.
- 인도 저작권법(Copyright Act, 1957) 제52조(1)(q)(i): "the reproduction or publication of— (i) any matter which has been published in any Official Gazette except an Act of a Legislature" → 관보에 실린 것은 다시 싣는 것이 저작권 침해가 아님(국회 법률 본문은 예외).
- 이 문장은 Indian Kanoon(민간 판례·법령 DB, indiankanoon.org/doc/648494)에서 읽었다(담당자 확인). 정부 India Code 는 robots 403 으로 열지 않았다.
- 우리는 제목·부처·날짜·관보 번호(Gazette ID)만 저장하고, 원문 PDF 는 받지도 저장하지도 않는다(Download·ViewPDF.aspx 를 부르지 않음, PDF 응답이 오면 본문을 버림).

**인증서**: 서버가 Let's Encrypt 중간 인증서를 보내지 않는다. 인증서의 공식 발급자 주소로 받은 공개 중간 인증서 2개를 `in-egazette/certs.ts`에 넣고, 이 연결(`node:https`)의 `ca`에만 `[...tls.rootCertificates, ...중간 인증서]`로 넘긴다. 검증은 켠 채, 전역 설정은 바꾸지 않는다.
- YR1(Let's Encrypt) **만료 2028-09-02**, Root YR(ISRG Root X1 교차 서명) **만료 2032-09-02**. 만료되거나 서버가 다른 중간 인증서로 바꾸면 연결이 인증서 오류로 실패해 실행 기록에 남고 3일 연속이면 알림. 그때 `certs.ts`를 새 인증서로 바꾼다.

**흐름(매일 06:30 해외 확인, source `in-egazette`, 2.5초 간격, 상한 150)**
- 첫 화면 GET → postback `lnk_Extra_All`(302) → `RecentUploads.aspx?Category=6` GET(Referer) → 쪽 넘김 `Page$2~5`. 지난 성공 실행 날 하루 전보다 이른 Publish Date 가 나오면 멈춘다(평소 1~2쪽). 지난 성공 실행이 없으면 최근 목록만.
- 최근 목록이 그날까지 닿지 않으면(며칠 실패 등) 부처 검색으로 채운다: `SearchMenu.aspx` → `btnMinistry` → `SearchMinistry.aspx?id=…` → 부처 × 달 검색(쪽마다 15줄).
- 고르기: 상공부 전체(DGFT·DGTR·DPIIT 포함), 화학비료부, 재무부 세입국(Department of Revenue, CBIC), 환경부. 주간 관보(Weekly)·인사 고시(임명·발령 등) 뺌. 제목 끝 "( New Gazette, Impacted Rule … )"·"( , , , )" 꼬리말은 뗀다.
- **거르기(2026-12-06 담당자 수정)**: 4개 부처 안에서 제목에 **품목 이름 또는 품목 HS 코드**가 든 줄만 남긴다(`overseas-check.ts egazetteItemHits`).
  - 품목은 고정이 아니라 매일 DB 의 지금 목록(`loadItemList`, 추가 품목 포함)을 읽는다. 이름 = `itemOverseasTerms(item, "en")` + 고정 품목의 IN_ALT(8. "Soda Ash" 추가).
  - HS 코드 = 제목의 6자리 이상 숫자("31021010") 또는 띄어 쓴 코드("0713 60 00")가 품목 HS 6자리로 시작하면. 걸린 말 "HS 31021010".
  - 규제 단어(import/export policy, ITC(HS), prohibited, restricted, safeguard, Quality Control Order, hazardous chemical, precursor, minimum import price, Chapter 28/29/31)는 걸린 이유 표시용만. 규제 단어만 걸리고 품목이 없는 줄은 남기지 않는다(반덤핑·세이프가드·QCO·수출입 정책 모두). 매일·올해 이력이 같은 규칙.
- 화면: 해외 규제 탭 인도 칸, 문서 종류 "관보 고시", 발행 기관 = 부처 · 부서 · Office, "관보 번호 CG-DL-E-…", 원문 링크 = 관보 첫 화면 + "Search by Gazette ID 에 관보 번호를 넣어 찾을 수 있습니다" 한 줄. 품목 이름이 걸린 줄은 품목 상세에 "인도 관보: …" 한 줄. 출처 줄 "인도 관보: The Gazette of India, Department of Publication, Government of India (제목·관보 번호만 표시, 원문은 관보 화면)".
- 표: `regulation_overseas_docs.source`에 `in-egazette`(`supabase/migrations/20261206131952_regulation_overseas_india_gazette.sql`). 새 표 없음. `collection_runs`에는 source 제약이 없다.

**dry-run(2026-12-06)**
- 매일(지난 성공 없음 → 최근 목록만): 호출 7번, 17.2초, 4개 부처 16줄 → 3건(QCO 2, 원당 수입 정책 1).
- 올해 이력(2026-01-01~): 호출 106번, 269초, 4개 부처 924줄 → 76건(DGFT 46, DPIIT 17, 화학석유화학부 9, DGTR 4). 품목 이름으로 걸린 줄 4건(8. 소다회 세이프가드 개시·최종 판정, 2. 요소 수입 정책 조건 2건). 규제 단어별: import policy 30, ITC(HS) 30, QCO 27, export policy 12, Chapter 28/29/31 5, MIP 5(예전 규칙 기준). 매일 3건은 모두 이력 76건 안.
- **거르기 수정 뒤(2026-12-06)**: 남은 76건만으로는 924줄 전체를 다시 거를 수 없어(76건 → 4건) 올해 이력 dry-run 을 새 규칙으로 다시 돌렸다(담당자 승인).
  호출 106번, 264초, 막힘 없음. 받은 줄 중 4개 부처 964줄(대상 924, 인사 고시로 뺀 40)을 `regulation-output/48/history-rows-all.json`에 남겼다.
  결과 **4건** = 앞서 본 4건과 같음, HS 코드로만 더 걸린 줄 없음(HS 같은 숫자가 든 대상 줄 41줄 중 우리 품목 HS 로 시작하는 것은 요소 2건, 이름으로도 걸림).
  → 올해 이력 저장(다시 106번, 267초): 8. 소다회 세이프가드 개시(2026-03-18, CG-DL-E-18032026-271033)·최종 판정(2026-11-07, CG-DL-E-07112026-277795),
  2. 요소 수입 정책 조건(2026-04-04, CG-DL-E-04042026-271564 / 2026-04-08, CG-DL-E-08042026-271625, 이름 + HS 31021010). 처음 본 날 = 게시일 09:00 → "새 해외 문서" 카드 5 그대로.
  매일 기준 3건(QCO 2, 원당)은 품목이 없어 새 규칙이면 0건. 제목 번역은 다음 매일 확인 끝에(올해 이력 불러오기는 번역하지 않음).
- PC 시험용 환경 변수(예약 실행에서는 쓰지 않음): `REGULATION_EGAZETTE_DUMP=<파일>` 받은 4개 부처 줄 전부(뺀 까닭 포함)를 JSON 으로, `REGULATION_EGAZETTE_MAX=<수>` 이 사이트 요청 상한.
- 해외 전체 시간: 사이트들은 동시에 돌고 가장 긴 곳은 영국 법령(약 140초). EU 수입 조치가 갱신된 날 약 100초, 미국 무역위원회 파일 받는 날 약 50초, 인도 관보 평소 약 10~20초(빠진 날 검색으로 채우는 날도 달마다 약 8번 = +20초). 번역까지 약 150~170초로 300초 안.

### 인도 표준국(BIS) QCO 표 만듦 (2026-12-09, 86단계, `_adapters/overseas/in-bis/`, 화면 규칙 `_lib/india-bis.ts`)

**이용조건·robots(2026-12-09 우리 UA로 확인)**
- Copyright Policy(`/copyright-policy/?lang=en`) 원문: "Material featured on the BIS website may be reproduced free of cost. However, the material has to be reproduced accurately and should not be used in a derogatory manner or in a misleading context. Wherever the material is being published or issued to others, the source must be prominently acknowledged. However, the permission to reproduce this material shall not extend to any material which is identified as being copyright of a third party. Authorization to reproduce such material must be obtained from the departments/copyright holders concerned."
- Terms & Conditions: "should not be construed as a statement of law or used for any legal purposes" → 출처 줄에 "법 해석 자료가 아님(BIS 약관)".
- robots.txt: `Disallow: /wp-admin/` 만. 두 표 주소는 허용. `?lang=en` 을 붙인다(없으면 `?lang=hi` 로 302). S.O. 원문 PDF 는 받지 않는다.
- 출처 줄: "인도: Bureau of Indian Standards (bis.gov.in) 의무 인증 제품 표·시행 예정 QCO 표. 제목·번호·날짜·링크만 정확히 옮겼습니다. 법 해석 자료가 아닙니다(BIS 약관). Copyright Policy".

**흐름(매일 06:30 해외 확인, source `in-bis`, 2.5초 간격, 상한 6, 하루 2번)**
- Scheme-I 의무 인증 제품 표(약 1.7MB) + Upcoming QCOs 표(약 0.46MB). 쪽 넘김 없음. 잰 시간: 2번 24.9초·7.3초(2026-12-09 dry-run 두 번).
- Scheme-I 은 화면에 표가 3개(PC 2·휴대폰 1)이고 내용이 조금 달라(2026-12-09: 둘째 표에만 2026-10 사료 QCO 5줄) 모두 읽어 합친다. 알림 칸은 rowspan 으로 여러 제품 줄을 묶고, 안에 "명령 이름" 문단과 "S.O. 번호·날짜" 문단이 번갈아 나온다(개정·철회·시행일 칸은 따로 없음). 묶음 제목 줄은 제품과 맞게 이어지지 않아 쓰지 않는다.
- Upcoming 표: 번호 칸 `<th>`, 제품 칸 `colspan="2"`, IS 번호에 "IS " 가 없는 줄 9개(예: "4003 (Part 1):1978") → 끝의 4칸을 읽고 숫자로 시작하면 "IS " 를 붙인다.
- 문서 하나 = 명령 하나: docKey `scheme1|IS6100|SO5309E`(S.O. 번호, 없으면 날짜, 없으면 이름) / `upcoming|IS920|<제품>`. doc_type "S.O. 5309(E) · Withdrawal"(번호 · 종류), summary "IS 6100:1984 · 제품 이름"(상세 칸·품목 맞추기), url = 그 표 화면. 시행 예정 줄 제목은 "제품 (IS 번호)"(날짜를 넣지 않음).
- 종류(`in-bis/parse.ts bisOrderKind`, 25단계 이름 그대로): rescind·withdraw → 철회 / extension → 시행일 연기 / amend·corrigendum → 개정 / 같은 제품 줄에 같은 명령 이름이 앞에 이미 있으면 개정(추정, 예: STPP S.O. 534(E) 2023-02-02 는 원문에 Amendment 말이 없음) / 처음 나온 명령 → 품질관리명령. Upcoming 줄 → 시행 예정.
- 공포일 = S.O. 날짜. Upcoming 줄은 같은 IS 번호의 가장 늦은 품질관리명령 날짜. 시행일: Upcoming 줄 = Enforcement date(그 IS 번호의 가장 늦은 품질관리명령에도 저장할 때 같은 값).
- 새 QCO·개정·철회·시행 예정 = 처음 보는 docKey(명령 단위). 우리 품목에 안 걸리는 줄은 저장하지 않는다. 연도와 상관없이 표 전부를 기준으로(SiteInfo.allYears, 화학부 목록과 같음): 처음 본 날 = 공포일 09:00 → 기준 등록은 카드·메일에 들어가지 않는다.
- **시행일 변경(2026-12-09)**: Upcoming 줄 version_label "시행 YYYY-MM-DD" 가 바뀌면(매일 "새 개정") 늦춰졌으면 종류 "시행일 연기", 앞당겨졌거나 비교할 날짜가 없으면 "시행일 변경"(연기라고 하지 않음), effective_source "이전 시행일 YYYY-MM-DD", 처음 본 날 = 바뀐 것을 찾은 시각(`overseas-check.ts compareAndSave`, `in-bis/real.ts markEnforcementChange`). 같은 날짜로 다시 돌면 바뀐 것이 아니라 그대로.
- 품목 맞추기: 명령 이름 + 제품 이름에서 `itemOverseasTerms(번호,"en")` + `IN_ALT`(단어 단위, 대소문자 무시). 품목 목록은 매일 DB 의 지금 목록(추가 품목 포함). 품목을 새로 더하면 다음 매일 확인이 이미 받는 표 2개로 다시 맞춘다(따로 부르지 않음, 처음 본 날 = 공포일이라 새 문서로 몰리지 않음).

**화면 규칙(`_lib/india-bis.ts`, 읽을 때 계산, 새 칸 없음)**
- 화학부 목록(in-dcpc)과 같은 명령이면 한 줄: ① 같은 종류 + 관련 품목 하나 이상 같음 + 화학부 공포일이 BIS 관보 날짜보다 0~21일 뒤, 날짜 차이가 작은 것부터 1:1. ② ①에서 남은 품질관리명령끼리 BIS 명령 이름(연도 있는 것)이 화학부 제목 안에 그대로 있으면 1:1(그 화학부 줄 날짜가 같은 품목의 다른 BIS 명령과 0~21일 안이면 묶지 않음). 시행 예정 줄은 짝 없음. 짝이 된 BIS 줄은 숨기고 화학부 줄 상세에 "인도 표준국(BIS) 표에도 있음".
  - 2026-12-09 확인 짝 3쌍: STPP 철회(BIS 2025-11-20 ↔ 화학부 2025-11-21), 가성소다 Order 2018(BIS 2018-04-03 ↔ 화학부 2021-03-19, 이름), AUS 32(BIS 2024-02-26 ↔ 화학부 2024-02-29, id 305 가 요소 줄이 된 뒤).
  - 같은 명령인지 확인되지 않아 따로 두는 STPP 6쌍(담당자 결정): BIS 개정 ↔ 화학부 시행일 연기 2022-08-11↔08-30, 2023-02-02↔02-03, 2023-07-21↔07-21, 2024-03-05↔03-07 / BIS 개정 ↔ 화학부 품질관리명령 2022-03-11↔03-14, 2025-03-11↔03-11(화학부 제목에 관보 날짜 11.03.2025, S.O. 번호는 미확인). 화학부 제목·PDF 파일 이름에 S.O. 번호 없음.
- 철회: 같은 IS 번호 + 같은 명령 이름 바탕(orderBase, 종류 말 뺌·연도 포함)의 철회 줄이 있으면 그 앞 날짜의 줄에 회색 "철회됨 (YYYY-MM-DD)"(목록 이름 아래 줄·상세 태그). IS 번호만으로는 정하지 않는다. 화학부 대표 줄은 짝 BIS 명령의 철회 날을 따른다. 철회 문단이 없는 명령(가성소다 Order 2018)은 아무것도 붙이지 않는다(효력 미확인, "시행 중"이라고 하지 않음).
- 같은 QCO 의 Scheme-I 명령 줄과 시행 예정 줄(같은 IS 번호 + 명령 줄이 품질관리명령 + 공포일 같음)은 한 줄: 처음 본 날이 늦은 줄이 보인다(같으면 명령 줄). 시행일이 바뀌면 시행 예정 줄이 보이는 줄이 되어 카드·메일에 한 번. 숨긴 줄도 DB 에 두고 매일 비교한다. 상세 "같은 품질관리명령의 두 표"(명령 이름·S.O.·공포일·표 링크 / 지금 시행일·이전 시행일·표 링크). 명령 줄이 보일 때 시행일은 시행 예정 줄의 지금 값.
- 숨긴 줄은 해외 규제 목록·"새 해외 문서" 카드·품목 상세 해외 건수·메일에서 모두 뺀다. 메일은 짝 중 한 줄이 이미 지난 메일 기간 앞에 보였으면 다른 줄을 넣지 않는다.

**IN_ALT 추가(2026-12-09 담당자 결정, `overseas-names.ts`, 인도 3곳 in-dcpc·in-egazette·in-bis 공통)**
- 2. 요소 "AUS 32": Scheme-I IS 17042 (Part-1):2018 "Diesel Engines – NOx Reduction Agent AUS 32", "114. Diesel Engines – NOx Reduction Agent AUS 32 (Quality Control) Order, 2024" S.O. 922(E) 2024-02-26. 관련 품목 (i) "요소수(요소 32.5% 수용액)".
- 3. 제설용소금 "Common salt": Scheme-I·Upcoming IS 920 "Common salt and cattle licks for animal consumption", Animal Feeds and Feed Ingredients (Quality Control) Order, 2026, S.O. 5576(E) 2026-10-12, 시행 2027-04-01. 관련 품목 칸 "확인 필요" + (i) "사료용 소금 품질관리명령, 제설용과 용도가 다름"(`IN_ALT_NOTES`).
- 황산암모늄·중아황산소다·티오황산나트륨: 인도식 철자(sulphate·sulphite)로도 BIS 표에 제품 줄 없음 → 넣지 않음.

**CMC·포도당 영어 이름과 미국·영국 맞추기(2026-12-09 담당자 결정)**
- 26 "sodium carboxymethyl cellulose"·"carboxymethyl cellulose", 27 "glucose"·"dextrose"(영어만, 다른 언어는 비움).
- 미국 연방관보·영국 법령(본문까지 찾는 곳)은 두 품목만 `TITLE_NAME_OR_CAS`: CAS(items.ts 9004-32-4·50-99-7)로 1번 → 본문에 있으면 남김, 이름으로 1번 → 제목에 이름이 있을 때만 남김. HS 검색(미국 "1702.30")은 쓰지 않음. 품목 하나 요청 1 → 2번(두 사이트 합 +4번, 영국 5초 간격이라 약 +10초).
- 까닭: 2026 올해 이력 22건(미국 19·영국 3)이 모두 원료·제외 문구·생리 설명 등 단순 언급(영유아 조제식 1건은 확인 필요). 새 규칙으로 2026 올해 이력 0건(22건 모두 빠짐). 2015년부터로 넓히면 미국 31건(제목 29: 혈당 측정기·포도당 주사제 FDA 공고 등, CAS 2: CMC 1·포도당 1), 영국 0건.
- 다른 출처는 원래 제목으로만 맞추거나(인도 3곳·EU 관보·호주 목록) 26·27 이름이 없는 언어라 그대로. 이 22건은 저장하지 않음.

**dry-run(2026-12-09, 저장 안 함)**
- in-bis 기준(연도 상관없음, 품목 28): 저장 후보 13줄 = 5 가성소다 QCO 1, 13 STPP QCO 1·개정 7·철회 1, 2 요소 AUS 32 QCO 1, 3 제설용소금 Common salt QCO 1·시행 예정 1. 올해(2026-01-01~) 공포 2줄(Common salt). 화면 표시 9줄(화학부 줄과 합쳐 숨김 3, 같은 QCO 시행 예정 줄 숨김 1). STPP 8줄 "철회됨 (2025-11-20)".
- 카드·메일 후보(시뮬레이션, 발송 없음): 기준 등록 0·0 / 시행일 늦춤 다음 날 1·1(시행일 연기) / 앞당김 다음 날 1·1(시행일 변경) / 같은 날짜로 다시 0·0(카드는 7일 동안 그 한 줄이 남음).
- 화학부(in-dcpc) 전체 다시 맞추기: 138줄 중 id 305(2024-02-29) 1줄만 품목 없음 → 요소(걸린 말 "화학 전반" → "AUS 32"), 137줄·공포일·처음 본 날 그대로, 꺼질 줄 0.
- 해외 전체 시간: 사이트들은 동시에 돌고 가장 긴 곳은 영국 법령(약 140초, 2026-12-03 예상) + 26·27 검색 약 +10초, 번역까지 약 160~180초로 300초 안(예상, 전체 실행은 재지 않음).

### 인도 MSIHC 규칙 대조와 규칙 이름 감시 (2026-12-10, 87단계, `_lib/india-rules.ts`)

**공식 자료(2026-12-10 확인, UA regulation-monitor/1.0)**
- 원래 규칙: S.O. 966(E) 1989-11-27 관보 스캔(환경부 서버 https://moef.gov.in/uploads/pdf-uploads/pdf_68400de7d331b2.34904030.pdf, PDF 51쪽, 같은 파일이 PARIVESH 에도 있음). 스캔 그림은 JBIG2 라 패키지 없이 볼 수 없어 스캔에 든 글자 층(OCR)으로 읽었다.
- 개정: S.O. 115(E) 1990-02-05, GSR 584 1990-06-09, S.O. 2882 1994-10-03(본문 미확보), **S.O. 57(E) 2000-01-19** = Manufacture, Storage and Import of Hazardous Chemical (Amendment) Rules, 2000.
  2000 개정 본문은 FAOLEX 사본(PDF https://faolex.fao.org/docs/pdf/ind72611.pdf, Word https://faolex.fao.org/docs/texts/ind72611.doc, 환경부 고시 글자판)으로 읽었다. 인도 정부 사본(ppcb.punjab.gov.in·clip.cpcb.gov.in 연결 시간 초과, hspcb.org.in·environmentclearance.nic.in 인증서 사슬 오류(검증은 끄지 않음), India Code 는 robots 403 이라 열지 않음)은 받지 못함.
- 2000 뒤 개정: 웹 검색, 환경부 서버, 2026 인도 관보(환경부 95줄, 48단계에 받은 목록)에서 못 찾음. 환경부 2016-08-08 공문(F.No. L-4/6/2016-HSMD)은 개정 의견 요청일 뿐. 2001~2025 관보 전수는 보지 않았다 → **"2000 개정 기준"으로만 적고 최신본이라고 하지 않는다.**

**적용 조문(원문 대조)**
- 1989 원문(관보 PDF 23쪽) rule 2(e) "hazardous chemical" = (i) Part I 기준을 충족하고 Part II 에 등재 / (ii) Schedule 2 등재 / (iii) Schedule 3 등재. 24쪽 rule 4(1)(a) 같은 문구, 26쪽 rule 17(1)(정보 수집·배포)·rule 18(1)(수입) 도 "satisfies … Part I … and is listed in … Part II".
- **2000 개정 2항(i)·3항(i)·7항·8항이 "and is listed" 를 "or listed" 로 바꿨다** → 2000 개정 기준: Part I 기준(급성독성·인화성·폭발성)을 충족하거나 Part II 에 등재된 물질이 hazardous chemical. 수입 정보 제출(rule 18: 수입 때 또는 30일 안에 받는 사람·입항지·운송 수단·수량 등을 Schedule 5 기관에)도 같은 조건.
  (87단계 첫 보고의 "둘 다 충족해야 함"은 1989 원문 문구였고 틀림, 2026-12-10 고침.)
- 수량 기준: rule 2(n) threshold quantity = Schedule 2 의 양(분리 저장), Schedule 3 Part I 의 양(이름이 적힌 물질), Schedule 3 Part II 분류의 합계(인화성).
  rule 4(1)(b)(2000 개정) Schedule 2 물질의 분리 저장이 기준량 이상이면 일반 의무. rule 6 → rule 7~15(사업장 신고·안전 보고서·비상계획 등)는 Schedule 3·2 의 양 이상일 때. rule 2(ja)(2000 신설) MAH 시설 = Schedule 2·3 기준량 이상.
- 결론: 인산·가성소다는 "2000 개정 Part II 목록에 등재"가 확인됐고, 2000 개정 문구로는 hazardous chemical·rule 18 수입 정보 제출 대상이다. 수량 의무(rule 5, 7~15)는 Schedule 2·3 등재·기준량 문제로, 두 품목은 Schedule 2·3 에 없다. 2000 뒤 개정을 확인하지 못해 지금 실제로 적용되는지는 단정하지 않는다.

**28종 대조(CAS 우선: Schedule 3 은 CAS 로, Schedule 1 Part II·Schedule 2 는 CAS 칸이 없어 이름·동의어로. 염·수화물·혼합물은 같은 물질로 보지 않음)**
- 직접 등재(2000 개정 목록): 4 인산 = Part II 497 "Phosphoric acid"(1989 원문은 "Phosphoric Acid and Esters"), 5 가성소다 = Part II 571 "Sodium hydroxide". `MSIHC_LISTED`(참고 근거).
- 직접 등재 미확인: 나머지 26종(Schedule 1 Part II·Schedule 2·Schedule 3 이름·CAS 모두 없음). 비슷한 이름이지만 다른 물질: Calcium arsenate·carbide·cyanide, Thiourea 계열, Ammonium nitrate·sulfamate, Magnesium powder, Hydrogen peroxide(과탄산소다와 다름), Nitroglycerine, Methyl·Isopropyl formate, Cellulose nitrate·Nitrocellulose, Zinc phosphate 등.
  2000 개정 기준으로는 목록에 없어도 Part I 기준을 충족하면 hazardous chemical 이 될 수 있다 → 품목별 SDS 수치가 필요해 판단하지 않음.
- Schedule 2·3 은 1989 원문 기준(Schedule 3 Part I 에 CAS 147개). 1990·1994 개정 본문은 보지 못했다.
- 684종 번호: FAOLEX PDF 글자 추출은 679개. Word 판과 맞추니 189 Dieldrin·345 Leptophos·603 Tetra methyl lead 는 앞 항목과 한 줄로 붙어 있었고(있음),
  282~285(292~295 로 적힘)·288(289 중복)·332(331 중복)·680(780 으로 적힘)은 번호 오타. **두 사본 모두에 글자가 없는 번호 256·297 은 미확인**
  (앞뒤 255 Ethyl mercaptan·257 Ethyl methacrylate, 296 Heptachlor·298 Hexachlorobenzene. 목록이 알파벳 순이라 우리 28종 이름이 올 자리가 아님 → 대조 영향 없음).
- 기존 MSIHC 판정 데이터: 저장소·DB 에 없음 → 바뀌는 품목 없음, DB 저장할 변경 없음.

**인도 관보 규칙 이름 감시(06:30 해외 확인의 인도 관보 목록 재사용, 요청 수 그대로)**
- 인도 관보(in-egazette)는 이미 환경부 포함 4개 부처 특별호를 매일 받는다. 제목에서 규칙 이름만 더 찾는다(`overseas-check.ts egazetteDocMatch`, `india-rules.ts INDIA_RULES`).
  - MSIHC: "Manufacture, Storage and/& Import of Hazardous Chemical(s)" 또는 "MSIHC". 규칙 이름만으로는 품목을 정하지 않는다(2026-12-10 담당자 결정).
    제목에 품목 이름·HS 가 없으면 관련 품목 없이 **보이는 줄**(숨김 딱지 없음, 목록·상세 관련 품목 "화학 전반", 카드·메일에 들어감, 메일 문장은 "우리 품목 없이 규제 단어로 걸린 문서").
    제목에 품목 이름이 있으면 그 품목 줄 + 걸린 말 "MSIHC 규칙". 상세 (i) `MSIHC_NOTE` 에 2000 개정 목록 등재(인산·가성소다)를 참고로.
  - 화학사고 규칙: "Chemical Accident(s) (Emergency Planning, Preparedness and/& Response)" 또는 "CAEPPR" → MSIHC 와 같이 관련 품목 없이 **보이는 줄**(관련 품목 "화학 전반", 목록·카드·메일, 상세 (i) `CAEPPR_NOTE`, 2026-12-10 담당자 결정. 처음에는 기존 화학 전반 숨김이었음).
  - 규칙 이름이 아닌 일반 "화학 전반"(반덤핑·위험물·chemical 단어 등, BROAD_LABEL)은 그대로 해외 규제 목록·카드·품목 건수·메일·제목 번역에서 빠지고 DB 에만(품목을 더하면 재매칭).
  - 근거: 환경부 HSM Division 공문 2016-08-08(https://moef.gov.in/uploads/2017/06/Amendment-of-Chemical-Accident-Rules.pdf). 폐기물·오존층·PCB 규칙은 넣지 않음.
- 같은 관보는 docKey(관보 번호) 하나라 여러 말로 걸려도 문서 한 줄·알림 한 건. 제목에 Draft 가 있으면 종류 "개정안(의견수렴)"(doc_type 칸은 그대로, 화면에서만).
- 시험(2026-12-10, 시험용 제목): 규칙 이름만 있는 개정 → 보이는 줄·화학 전반 / 품목 이름 명시 개정 → 그 품목 줄 + MSIHC 규칙 / 개정안 → 종류 개정안(의견수렴) / 같은 관보 번호 2번 → 1건 / CAEPPR 개정·개정안 → 보이는 줄·화학 전반 / 관련 없는 환경부 공고 → 버림 / 일반 화학 전반(폐기물 규칙 등) → 숨김 그대로.
  실제 관보: 2026 4개 부처 924줄(인사 고시 뺌)에서 규칙 이름으로 걸린 줄 0, 판단이 바뀐 줄 0. DB 인도 관보 97줄도 바뀌는 줄 0. 실제 환경부 사례: Hazardous and Other Wastes Amendment Rules 2026(CG-DL-E-20072026-274613)은 지금처럼 화학 전반(숨김), Solid·Plastic·Bio Medical Waste 규칙은 버림.

### 중국 수출 통제·수출 제한 공고 시험 (2026-12-07, 50단계 2, 시험만 — 코드·DB 쓰기 없음)

User-Agent `regulation-monitor/1.0`, 2.5초 간격, 요청 6번(상한 30). 받은 화면은 저장소 밖 `regulation-output/50-2/`.

| 곳 | 결과 | 판단 |
|---|---|---|
| 상무부(商务部, mofcom.gov.cn) | robots.txt 끝에 `User-Agent: *` `Disallow: /`(지정 검색엔진만 허용) | 쓰지 않음(목록 화면을 부르지 않았다) |
| 해관총서(海关总署, customs.gov.cn) | robots 는 전체 허용(쪽 넘김·검색만 막음). 공고 목록 첫 쪽 → **412**(자바스크립트 확인 화면) | 규칙대로 멈춤 |
| 국가발전개혁위원회(ndrc.gov.cn) | robots.txt 부터 **403**(WAF) | 규칙대로 멈춤 |
| 중국 정부 포털 부처 문서(gov.cn/zhengce/zhengceku/bmwj/) | robots 허용, 200. 정적 목록이 2026-01~02 문서에서 멈춤. 최신 목록은 포털 검색(sousuo.www.gov.cn)으로만 나온다 | 검색 화면은 부르지 않음 → 쓰지 않음 |

- 지금 받는 KOTRA 중국 동향(kr-kotra-cn)이 수출통제 글을 이미 잡는다(저장 12줄 중 6줄: 이중용도 수출통제 조례, 핵심광물 수출 통제 등. 단어 KOTRA_WORDS 의 수출통제·수출관리·수출허가·수출금지).
- **만듦(2026-12-07, 담당자 결정)**: KOTRA 중국 단어에 "수출제한", "수출중단", "수출검사", "수출쿼터"를 더했다(`kotra-match.ts` KOTRA_EXTRA_WORDS·KOTRA_ITEM_ONLY_WORDS).
  새 단어 4개는 **우리 품목 이름(지금 품목 목록 전체)이 같은 글에 있을 때만** 남긴다. 기존 수출통제 계열(수출통제·수출관리·이중용도·수출허가·수출금지·两用物项·出口管制)은 예전처럼 단독으로도 남긴다.
  법령 원문이 아니라 무역관 동향(참고)이다.
  dry-run(KOTRA 중국 86건 전체, 2021-01-01~, 요청 1번): 남는 글 12건 = 지금 저장된 12줄 그대로(새 줄 0, 끌 줄 0). 새 단어로만 걸리고 품목이 없어 빠진 글 1건(2024-07-25 중국 희토류 관리제도와 공급 동향, 수출쿼터).
  다시 저장할 것이 없어 DB 는 건드리지 않았다.

### 유해화학물질 지정 고시 시험 (2026-12-07, 50단계 3, 시험·dry-run 표만 — 코드·DB 쓰기 없음)

국가법령정보 OPEN API 요청 28번(판 목록·본문 조회 16번 + 판 상세·목록 파일 받기 12번, 0.8초 간격). 받은 파일·표는 저장소 밖 `regulation-output/50-3/`.

| 고시(환경부·화학물질안전원) | 비교한 두 판 | 목록 위치 | 우리 품목 | 지정·해제 |
|---|---|---|---|---|
| 인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시 | 제2026-5호(2026-03-27 공포, 07-01 시행) → **제2026-16호(2026-09-18 공포, 2026-12-19 시행)** | 첨부 xlsx "인체등유해성물질 목록(전체)"(1,455 → 1,496줄) | 5. 가성소다(인체급성 5%), 15. 과망간산칼륨(인체급성 5%·생태 2.5%) → 그대로 | **4. 인산 지정: 인체급성유해성물질, 함량 25%, 고유번호 2026-1-1355, 2026-12-19 시행** |
| 제한물질·금지물질의 지정 | 제2024-253호 → 제2025-28호(2026-01-01 시행) | 전문 hwpx 표(241줄) | 없음 | 없음(앞 판은 첨부가 개정고시안 3줄뿐이라 지금 판만 확인) |
| 사고대비물질의 지정 | 제2025-26호(2025-09-26) → 제2026-2호(2026-03-10) | 전문 hwpx 표(101 → 103줄) | 15. 과망간산칼륨(98% 이상), 18. 질산칼륨(98% 이상) → 그대로 | 없음 |
| 허가물질 지정 등에 관한 규정 | - | 절차 규정(물질 목록 없음) | - | 넣지 않음 |

- 인산 지정은 한국환경공단 화학물질 정보(A) "인체등유해성물질"에 이미 있다(시행 2026-12-19). 다만 그 줄을 처음 저장한 날(2026-11-30) 기준 저장이라 변경 내역·알림은 없었다. 고시 공포(2026-09-18)가 감시 시작 전이었다.
- 제안(만들지 않음): 세 고시를 매일 판만 확인(검색 3번)하고, 판이 바뀐 날만 새 판과 앞 판의 목록 파일을 받아(판마다 상세 1번 + 파일 1번) 우리 품목 CAS 의 지정·해제만 변경 내역·메일에 남긴다. 고시 개정이라도 우리 품목이 바뀌지 않으면 남기지 않는다. 마지막으로 본 판은 실행 기록 note 에 두면 새 표·migration 은 필요 없다.

**만듦(2026-12-07, 담당자 승인)** `_lib/chem-designation.ts`(목록 읽기·비교·매일·올해 이력), `_lib/designation-view.ts`(화면·메일용 작은 함수)
- 매일 국내 확인 단계 "유해화학물질 지정 고시": 고시마다 행정규칙 검색 1번(현행·시행 전 판 중 공포일이 가장 늦은 판). 지난 성공 실행 기록(`regulation-designation` note "판 <짧은 이름>=<일련번호>")과 같으면 끝.
  바뀐 날만 새 판·앞 판의 상세 + 목록 파일(판마다 2번)을 받아 **지금 품목 목록(추가 품목 포함) CAS** 의 지정·해제만 변경 내역·메일에 남긴다. 처음(지난 판 모름)은 기준만. 새 표·migration 없음.
- 목록 읽기: 인체등유해성물질 = 첨부 xlsx(국문명│영문명│CAS│인체급성·인체만성·생태 함량), 제한·금지물질 = 전문 hwpx 표(머리줄 "제한내용"·"금지내용"), 사고대비물질 = 전문 hwpx 표. 고시안·개정안·신구 첨부는 고르지 않는다.
  물질 줄이 기준(인체등 500, 나머지 50) 미만인 판은 불완전 → 비교하지 않고 기준으로만.
- 변경 내역 줄: source "law", name_ko = 고시 이름, key = CAS, field "유해화학물질 지정"/"유해화학물질 지정 해제"(이력은 앞에 "[과거 이력] "), 추가·삭제,
  값 "4. 인산 — 인체급성유해성 25% (고유번호 2026-1-1355) · 제2026-16호, 2026-09-18 발령, 2026-12-19 시행", 개정일 = 발령일, 시행일 = 시행일, 해당 "항상".
  법령 감시 목록(관련 법령 탭)에는 넣지 않는다(고시 개정 전체가 아니라 우리 품목 지정·해제만 남기려고).
- 화면: 변경 내역 이름 "유해화학물질 지정(인체등유해성물질)", 세부 "고시", 품목 칸·관련 품목 = 그 품목, 시행 전이면 시행 예정 배지. 상세 링크 = 그 판 행정규칙 화면.
  품목 상세 줄 "국내 지정 고시(인체등유해성물질): 인체급성유해성 25% … · 제2026-16호 …"(해제되지 않은 마지막 지정, `overseas-screen.ts loadOverseasLawLines`).
  홈 다가오는 기한(`public.ts`): 시행일이 오늘 이후인 지정·해제 줄을 기존 종류 "시행 예정"으로(값 모양은 그대로).
- 메일: "■ 법령 변경" 안 "고시 이름 [시행 예정] | 우리 품목 지정 | 4. 인산 — …", 원문 = 그 판 행정규칙 화면. 3일 연속 실패 이름 "유해화학물질 지정 고시(국가법령정보)".
- 올해 이력: `load-history.mjs --list-designation`(보기만) / `--add-designation`(넣기, 감지일 = 발령일 09:00, 메일 없음, 같은 줄은 넣지 않음, 실행 기록에 지금 판).
  2026-12-07 --list-designation(요청 약 16번): 인체등 제2026-5호(목록 1,267→1,335줄) 변화 없음, **제2026-16호 4. 인산 지정(인체급성 25%, 2026-12-19 시행) 넣을 줄**, 사고대비 제2026-2호(100→100줄) 변화 없음, 제한·금지 2026 공포 판 없음 → 1줄.
- 국내 확인 dry-run(2026-12-07): 세 고시 "처음 → 기준", 요청 3번, 지정·해제 0건.
- **올해 이력 저장(2026-12-07, 담당자 승인)**: `--add-designation` → 변경 내역 1줄(4. 인산 지정, 인체급성유해성 25%, 제2026-16호, 감지일 2026-09-18 09:00, 시행 2026-12-19), 메일 없음.
  실행 기록 regulation-designation 에 지금 판(인체등유해성물질=2100000285142, 제한물질·금지물질=2100000268296, 사고대비물질=2100000275070) → 다음 매일 확인은 "그대로"부터.
  화면 자료 함수로 확인: 변경 내역(전체·품목 4 거르기) "유해화학물질 지정(인체등유해성물질)", 시행 2026.12.19, 시행 예정 배지(D-12) / 품목 상세 4. 인산 "국내 지정 고시(인체등유해성물질): …" / 홈 다가오는 기한 2026-12-19 D-12 "시행 예정 · 인산".


### 실제 데이터 검증과 고침 (2026-12-07, 52·53단계)

- **52단계(검증만, 코드·DB 쓰기 없음)**: 올해 실제 개정의 앞 판을 기준으로 놓고 감지 코드를 메모리에서 돌린 되감기 시험 + 하루 실행 dry-run.
  틀린 감지는 없었고, 고칠 곳 9개가 나왔다. 결과·스크립트는 저장소 밖 `../regulation-output/52/report.md`.
- **53단계 고침**
  - **막히면 멈춤(해외 전체)**: `_adapters/overseas/common.ts` `PoliteClient` 가 403·412·429·503 이나 사람 확인 화면(HTML 앞부분의 봇 확인 표식)을 받으면
    다시 시도하지 않고 `SiteStopError` 를 던지며 `client.stopped` 에 까닭을 남긴다. 그 실행 동안 그 사이트의 요청은 더 나가지 않는다
    (어댑터가 `acceptStatus` 로 직접 받겠다고 한 번호는 어댑터가 판단). `overseas-check.ts` 검색 반복문은 멈춘 사이트의 남은 품목·규제 단어·본문을 묻지 않고 "멈춤" 한 줄만 남긴다.
    전에 이 규칙이 없던 출처: vn-vanban, jp-egov, us-fr, uk-leg, se-riksdag, au-frl, cn-gov, cn-mem, kr-kotra-cn, kr-kotra-jp, uk-govuk(있던 곳: at-ris, ca-justice, eu-a2m, eu-cellar, in-dcpc, in-egazette, tw-moj, us-itc).
    500·502·504·네트워크 오류는 전처럼 2번까지 다시 시도한다. 베트남은 2026-12-07 첫 화면 1번 요청도 HTTP 403(server openresty, `filterid: ft`) → 멈춤.
  - **위험물 종류·등급 변경**: `hazmat-view.ts` `hazmatKind` — 앞뒤 모두 위험물인데 국내 소방청 품명(C끼리)이 바뀌면 "위험물 종류 변경(국내)",
    해상 IMDG 등급·용기등급(포장등급)이 바뀌면 "해상 위험물 등급 변경". 같은 칸(field = 위험물 여부 …)에 한 줄 더라서 "품목 분류 변경" 카드·구분 "위험물·유해화학물질 지정"에 그대로 들어간다(표 구조 그대로).
    MSDS(B)로 판단한 국내 줄과 UN 번호만 바뀐 해상 줄은 종류·등급 변경으로 보지 않는다. 해상 글자 "IMDG 8등급 부식성 물질 · 용기등급 II (UN 1823)"(숫자 두 번 나오던 것 고침).
    지정수량: 소방청 국가 위험물 정보 응답(약 60칸)에 지정수량 칸이 없다(품명 `hazardmaterialclass`·`imdgcode`·`unno`) → 저장·비교하지 않는다.
  - **HS 코드 변경 줄**: 우리 품목의 지금 조회할 HS 코드가 HS부호 파일(`hs-codes.json`·`hs-codes-all.json`)에서 없어지거나 나뉘면 매일 확인이
    `regulation_changes` 에 source `customs`, field `HS 코드 변경`, 값 "2841610000 → 나뉨 → 2841610010, 2841610020 (HS부호 파일 2026-09-29)" 한 줄(`hs-check.ts`).
    같은 코드·같은 값 줄이 있으면 다시 넣지 않는다. 구분 "HS 코드"·"품목 분류 변경" 카드에 들어간다(`screen-data.ts` HS_OR). 표 제약 안의 값이라 migration 없음. 안내 띠는 그대로.
  - **메일**(`alert.ts`): 지정 줄 "관련 품목: 4. 인산" / 예고 줄 "(의견 마감 2026-12-11 · D-4)" + 관련 품목 /
    "■ 새 해외 문서 N건"(나라 · 품목 · 종류 · 번역 제목 + 원문) — 해외 확인(06:30)은 메일을 보내지 않고 국내 확인(07:30) 메일이 그 전 24시간 동안 처음 본 해외 문서를 넣는다(하루 한 통, 카드와 같은 규칙: KOTRA 참고 글 제외, 많으면 앞 30건) /
    "■ 위험물 지정·해제·변경" 묶음 / HS 코드 변경 줄.
  - **타법개정 이유**: 다른 법의 제정·개정 이유를 붙이지 않고 "다른 법 개정에 따라 바뀜(노동감독관 직무집행법 시행령 제정)" + 그 법 원문(화면 상세·메일).
    같은 날 같은 공포번호로 공포된 법령 중 타법… 이 아닌 판을 찾는다(`law-check.ts` findRevisionCause, 국가법령정보 eflaw `ancNo`, 목록 1번).
  - **할당관세 기준 줄**: 법령 표에 줄이 없었다(50단계 감시 추가 뒤 저장 실행 없음). 저장소 밖 `../regulation-output/53/quota-baseline.mjs`(기본 dry-run, `--write` 로 그 한 줄만 저장)로
    기준 1줄(공포 2026-06-30 제36450호, 시행 2026-07-01). 올해 이력 4줄은 `load-history.mjs --add-law --law="관세법 제71조에 따른 할당관세의 적용에 관한 규정" --since=2026-01-01`.
    **2026-12-07 담당자 승인으로 기준 1줄 저장**(다시 dry-run: 표 1줄, 변경 0). 올해 이력은 판마다 별표의 우리 품목(지금 28종)을 비교해
    우리 품목이 바뀐 판만 넣기로 함 → 제35944호·36085호·36237호·36361호·36450호 모두 2. 요소 3102.10 세율 0%, 24. DAP 3105.30 비료 제조용 세율 0%(한계수량 수입 전량) 그대로 → **0줄**.
    (`load-history.mjs --add-law` 는 이 규칙 없이 개정마다 넣으므로 할당관세에는 쓰지 않는다.)
  - **할당관세 매일 규칙**(53단계 담당자 결정, `run-check.ts` runLawStep, `tariff-quota.ts` quotaDiff): 할당관세 규정이 개정돼도 앞 판·새 판 별표의
    우리 품목 대상(관세율표 번호·규격)·세율이 같으면 변경 내역·메일에 남기지 않는다(법령 표의 판만 새로, 본문 2번 요청). 달라지면 개정 줄 +
    메일 "■ 확인할 것"에 "… — 앞 판과 달라짐(새로·바뀜: … · 빠짐·바뀌기 전: …)". 한계수량은 비교하지 않는다. 별표를 읽지 못하면 줄을 남기고 원문 확인 안내.
    전에는 판이 바뀌면 늘 줄과 안내를 남겼다. 시험: 제36361호 → 제36450호 되감기 = 줄 빠짐, 두 판 사이 실제로 바뀐 항목(HS 350510)을 가짜 품목으로 넣으면 줄 남음.
- **54단계(2026-12-07, 3번 검토 뒤 고침)**
  - **지정 고시 줄 중복 막기(두 겹)**: 매일 확인이 저장 전에 같은 고시·CAS·지정/해제·발령일 줄(이력 줄 포함)을 뺀다(`chem-designation.ts` newDesignationChanges, 이력 불러오기와 같은 기준).
    판 상태(loadDesignationState)는 실패한 실행의 note 도 읽는다(판이 적힌 가장 최근 실행부터 고시마다). 판은 두 목록을 다 읽고 비교한 뒤에만 새로 적는다(목록 받기가 실패하면 다음 실행이 다시 비교).
  - **위험물 국내 판단**: 소방청(C) 조회가 실패한 품목은 그날 국내·해상 위험물 판단을 건너뛴다(`regulation-check.ts` hazmatChanges). 전에는 MSDS(B) 판단으로 넘어가 거짓 해제가 생길 수 있었다.
  - **할당관세 별표 확인 실패**: 두 판 모두 우리 품목 0건이거나 본문 조회 실패면 변경 줄 없이, 법령 실행 기록 오류 줄 "할당관세 규정 별표: …"(실패 출처 목록 "법령(국가법령정보) · 할당관세 규정 별표")
    + 그날 메일 "■ 확인할 것". 판은 넘기지 않아 다음 실행이 다시 비교하고, 3일 이어지면 연속 실패 알림(`tariff-quota.ts` quotaRevisionDecision).
  - **이력 불러오기**: `load-history.mjs --list-law·--add-law` 는 할당관세 규정을 안내 글자와 함께 건너뛴다(코드로 막음).
  - **KOTRA `--item`**: 이름 목록은 늘 품목 전체로(`overseas-check.ts` collectSite allItems).
  - **화면**: 카드 "시행 예정 N건" 링크 = `?kind=hazmat&soon=1&period=all` → 시행일이 오늘 이후인 지정·해제만(표 위 "시행 예정만 · 모두 보기"). 품목 상세 링크 "감시 중인 법령 N건 보기".
  - **새 해외 문서 메일 기간**: 지난 메일 실행(collection_runs regulation-customs note 에 "알림 없음"·"알림 모의 발송"·"알림 실제 발송") 이후, 최대 72시간(`overseas-screen.ts` overseasMailSince, migration 없음).
    국내 확인이 하루 실패해도 다음 메일이 이어 넣는다. 알림 꺼진 품목만 걸린 해외 문서는 메일에서 뺀다(관련 품목 없는 문서는 넣음).

### "화학 전반" 넓히기 (2026-12-08, 57·58단계)

- **57단계(재검토만)**: 담당자 기준 변경 — 품목은 화면에서 늘릴 수 있으므로 "지금 품목에 결과가 적다/0건"은 빼는 까닭이 될 수 없고,
  화학제품 전반(지정·분류, 수출입 통제, 무역구제, 안전·위험물)을 담는 출처는 가져온다. 이용 조건·허락·차단·기술 까닭은 그대로.
  출처 단위로 품목 수가 주 까닭이던 곳은 대만 화학물질관리서 공고(다시 시험 후보). 나머지는 이용 조건·차단·자료 모양.
  이미 쓰는 출처 안에서 품목 조건으로 버리던 화학 줄이 많았다(인도 관보·미국 무역위원회·전자관보·지정 고시·인도 화학부). 보고는 저장소 밖 `../regulation-output/57/review.md`.
  이름 정정: 공공데이터 15129256 은 관세청이 아니라 **해양수산부 수출입위험물 파일**(2023년 1회성, 위 1076줄).
- **58단계(넓히기)**: `_lib/chem-broad.ts` 한 파일에 판단 규칙. 우리 품목이 없어도 화학 전반이면 관련 품목 없이(item_nos 빈 값) 남긴다. migration 없음.
  - 규칙: 무역구제·통제·위험물 단어(반덤핑·상계관세·세이프가드·일몰 재심·QCO·이중용도·전구물질·위험물·화학물질·농약·비료) + 품목이 화학.
    HS 가 있으면 28~38류(31 포함), 39류는 원료(레진·폴리머)만, 필름·시트·테이프·상자 같은 플라스틱 제품은 뺌. HS 가 없으면 제목 단어(화학명 끝말·약어 / 광물·연료 / 비화학 제품).
    의약품은 뺀다. 출처별 기존 규제 단어(EU·중국·KOTRA·인도 관보 규제 단어)는 그대로.
  - **인도 관보**(`overseas-check.ts` in-egazette): 우리 품목 줄 + 화학 전반 줄(2026년 924줄 중 93줄, 예 "Anti dumping Monoisopropylamine", "Explosives Second Amendment Rules").
    "품목 판단 불가" 15줄(품목 이름 없는 "ADD extension" 등)은 넣지 않는다(목록은 `../regulation-output/58/dryrun.md`).
  - **인도 화학석유화학부 QCO 목록**(in-dcpc): 목록이 화학이라 우리 품목이 아닌 줄도 남긴다(153줄 중 123줄, PP 포대·폴리에스테르 실·섬유는 뺌).
  - **미국 무역위원회**(`us-itc.ts` matchCases): 품목군 CH(화학·의약) 조사 중 의약·비화학·플라스틱 제품을 뺀 것(304건, 96사건). 표에 관련 품목 없는 조사가 하나도 없으면 처음은 기준만(해외 문서 줄 없음),
    그 뒤 새 조사·상태·일정 변경만 해외 문서 줄. 어댑터가 품목군(`productGroup`)을 남긴다. 규칙이 바뀌어 파일을 한 번 다시 받도록 품목 목록 열쇠에 "broad1".
  - **전자관보**(`gazette.ts` decideGazette): 무역위원회·덤핑 공고 중 우리 품목이 아닌 화학 원료 공고(2026년 6건: 아크릴산 2-에틸헥실, 초산에틸, 부틸 아크릴레이트, PVC 서스펜션·페이스트 수지, PET 수지).
    강관·강판·형강·동관·섬유·PET 필름·사진플레이트는 뺀다. 변경 내역 field "관보 무역위원회·덤핑 공고(화학 전반)", 해당 "해당 없음(다른 물질)".
  - **유해화학물질 지정 고시**(`chem-designation.ts`): 판이 바뀌면 우리 품목 줄과 따로 "다른 물질 새로 지정 N종 · 해제 N종 · 판" 한 줄(field "지정 고시 새 판(화학 전반)").
    2026년: 인체등 제2026-5호 70종·2종, 제2026-16호 39종·0종(인산은 우리 품목 줄). 매일 확인과 `--add-designation` 이 같이 만든다(같은 줄은 다시 넣지 않음).
  - **화면·카드·메일에는 보이지 않는다(2026-12-08 담당자가 방향을 바꿈)**: 화학 전반 줄은 DB 에만 둔다. 품목을 더해 재매칭되면 그 품목 줄이 되어 그때부터 보인다.
    구분(migration 없음): 해외 문서·미국 조사·관보 표는 걸린 말(matched_terms)에 "화학 전반"이 든 줄(`chem-broad.ts` BROAD_TERMS_CS, 기존 EU·중국·KOTRA·대만 규제 단어 줄에는 없음),
    변경 내역은 field "관보 무역위원회·덤핑 공고(화학 전반)"·"지정 고시 새 판(화학 전반)". 목록·카드·홈(`public.ts`)·메일·미국 무역위원회 묶음·제목 번역이 이 줄을 뺀다
    (`screen-data.ts` applyListFilter·loadSummary, `overseas-screen.ts` loadOverseasPage·loadOverseasSummary·loadOverseasAlertDocs·loadItcCaseGroups, `alert.ts`, `overseas-translate.ts`).
    관련 품목 없는 기존 규제 단어 줄(EU·중국·KOTRA)은 예전처럼 보인다.
  - **품목을 더하면**(`item-actions.ts` → `_lib/broad-rematch.ts`): 관련 품목 없이 남겨 둔 해외 문서·미국 조사·관보 화학 원료 공고를 새 품목 이름·HS 로 다시 맞춰 관련 품목을 채운다(요청 없음, 변경 내역·메일은 새로 만들지 않음).
    다시 맞으면 item_nos 를 채우고 걸린 말에서 "화학 전반"을 빼서 그때부터 화면에 보인다. 저장하지 않은 "판단 불가" 줄은 PC 의 `--load-history --item=<번호>` 로 다시 맞춘다.
  - **개발 DB 저장(2026-12-08, 담당자 승인)**: 지정 고시 새 판 2줄(`--add-designation`), 관보 화학 원료 공고 6줄 + 변경 내역 6줄(`--add-gazette`),
    미국 무역위원회 화학 전반 기준 304건(해외 문서 줄 0, `run-overseas-check.mjs --source=us-itc`), 인도 화학부 123줄(`--load-history --since=2019-01-01 --source=in-dcpc`, 처음 본 날 = 공포일 09:00).
    저장 뒤 카드·홈·목록·메일 숫자는 저장 전과 같음(국내 변경 3 / 품목 분류 변경 0 / 새 해외 문서 4). 인도 관보 93줄은 아직(이력 불러오기 약 106번 요청).
    재매칭 시험(DB 쓰기 없음): "Titanium Dioxide" 를 더하면 인도 관보 "ADD on Titanium Dioxide" 1줄, "Melamine" 이면 미국 조사 6건이 그 품목 줄이 된다.
  - 54단계 버그 고침: 카드 "시행 예정 N건" 링크의 `soon=1` 이 감시 중인 법령 보기에서만 주소에 남던 것(`view.ts` viewHref).
  - 시험(저장 없이, 외부 요청 6번: 관보 2026 이력 3·인도 화학부 목록 1·지정 고시 제2025-19호 2): `../regulation-output/58/`.

### 식품 용도 규제 넓게 (2026-12-08, 59·60단계)

- **59단계(시험만)**: 식약처 RSS(공지·공고·입법/행정예고·고시전문·최근 개정 법령 등)에서 우리 품목이 걸린 글 0건(공고 2026년 234건도 0건). 새 출처로 만들지 않는다. 결과 `../regulation-output/59/`.
- **회사 답(2026-12-08)**: 품목을 여러 용도로 팔아 품목별 용도 표를 채울 수 없다 → "모든 용도의 규제를 넓게 보여 준다". 보류했던 식품 쪽 두 가지를 만든다.
- **A. 식품 기준 고시 2개 감시(국가법령정보 행정규칙, `law-watch.ts` ADMIN_RULES)**: 「식품의 기준 및 규격」(식품의약품안전처고시 제2026-77호, 2026-11-20),
  「기구 및 용기·포장의 기준 및 규격」(제2026-72호, 2026-10-30). 이름이 정확히 같은 것만 고른다(검색에 건강기능식품의 기준 및 규격 등이 같이 옴).
  해당 여부 "용도에 따라"(`applicability.ts` USE_DEPENDENT_RULES, 질문 "식품이나 식품 원료로 쓰나요?" 등). 관련 품목은 특정 품목으로 정하지 않고
  "모든 품목(용도에 따라)"(`law-items.ts` ALL_ITEMS_BY_USE) — 식품첨가물 고시는 사람이 확인한 품목 표를 쓰는 점이 다르다.
  매일 요청 +2(검색 2번). 올해 개정: 식품의 기준 및 규격 5건(2026-01-13·03-16·05-19·07-31·11-20), 기구 및 용기·포장 2건(03-27·10-30). 첫 매일 확인은 "새로 감시" 기준만.
  올해 이력 7줄은 `load-history.mjs --add-law --since=2026-01-01 "--law=식품의 기준 및 규격,기구 및 용기·포장의 기준 및 규격"`(메일 없음, `--list-law` 로 7줄 확인 2026-12-08).
- **B. 식품첨가물공전(식약처 식품안전나라 I0950, 키 `REGULATION_FOODSAFETY_KEY`, 출처 F)**: `_adapters/food-additive/`, `_lib/food-additive.ts`.
  - 맞추기: 품목 한국어 이름 + 식품첨가물 고시에서 사람이 확인한 공전 이름(law-items.ts)과 공전 이름이 정확히 같을 때만. 18종
    (41단계 19종과 차이: STPP 를 "폴리인산나트륨"에 걸었던 것을 뺌 — 트리폴리인산나트륨 INS 451 과 폴리인산나트륨 INS 452 는 다른 물질, 공전에는 아직 트리폴리인산나트륨 없음).
    담당자 결정으로 더 건 이름(`food-additive.ts` EXTRA_FOOD_NAMES): 5. 가성소다에 "수산화나트륨액"(액상 가성소다도 같은 품목, 2026-12-08).
    그 밖에 이름이 비슷한 다른 물질은 걸지 않는다(세스퀴탄산나트륨, 가교카복시메틸셀룰로스나트륨, 조제해수염화마그네슘 등은 "확인 필요"로만 기록).
  - 저장: `regulation_chem_facts` source F(우리 품목만), category "식품첨가물 기준 > 시험 항목", value 기준값(최대·최소가 있으면 "2.0 ppm 이하", 없으면 원문), notice_info 공전 이름.
    같은 이름이 품목코드 두 개로 똑같이 와서 같은 줄은 하나. 한 품목에 공전 이름이 둘이면 더 건 이름 줄은 category 에 공전 이름을 넣어 따로 둔다
    ("식품첨가물 기준 > 수산화나트륨액 > 함량", 합치면 어느 공전 기준인지 모름. 화면은 첫 이름 줄 뒤에, 공전 이름마다 "함량" 줄을 맨 위에 두고 나머지는 가나다순). 2026-12-08 173줄(가성소다 8 + 수산화나트륨액 8 = 16). 해당 여부 "용도에 따라". 최종수정일(LAST_UPDT_DTM)은 전체 목록에서 모두 빈 값이라 저장하지 않는다.
  - 키 없음(2026-12-08 고침): `REGULATION_FOODSAFETY_KEY` 가 없어 샘플 구현이면 `runFoodStep` 이 받지 않고 건너뛴다(ran false, F "오늘 보지 않음").
    F 줄을 저장·삭제하지 않고 실행 기록·실패 알림도 없다. 받지 않는 날·건너뛴 날은 실패 출처(failedSources, 실행 파일 종료 코드)에 넣지 않는다(받다가 실패한 날만).
  - 받기: 일주일에 한 번 전체(1,000건씩 7번, 약 31초). 지난 성공한 받기(collection_runs `regulation-food-additive`)가 7일 지났으면 국내 확인 때 받는다.
    받지 않는 날은 F 를 "오늘 보지 않음"으로 두어 지난 기준을 지우지 않는다. 처음은 기준만(변경 내역·메일 없음). 바뀌면 변경 내역 "식품첨가물공전(식품안전나라)" 줄(값 변경·신설·삭제).
    LAST_UPDT_DTM 증분은 7일 안만 받아 주고 바뀐 줄 모양을 본 적이 없어(2026-12-08 최근 6일 0줄) 쓰지 않는다. `run-regulation-check.mjs --food-now` 로 바로 받기.
  - 화면: 품목 상세 "식품첨가물 기준" 칸(처음 6줄 + 더 보기, 출처 줄). 변경은 국내 변경 카드·변경 내역 "규제" 줄(screen-data.ts REGULATION_SOURCES 에 F).
    실패 알림 이름 "식품첨가물공전(식품안전나라)"(`failure-streak.ts`).
  - **표**: source 제약에 F 를 더함(`supabase/migrations/20261208031649_regulation_chem_source_food_additive.sql`, 2026-12-08 반영). 새 표·칸 없음.
- **개발 DB 저장(2026-12-08, 메일 없음)**: `run-regulation-check.mjs`(옵션 없음) → F 기준 173줄(변경 내역 0), 식품 고시 2개 "새로 감시" 기준. 이어서 `load-history.mjs --add-law`(식품 고시 2개) → 올해 이력 7줄.

### 남은 일

- **대만**: 36단계에서 법령 화면 방식으로 만듦(위 "대만 법령 묶음 감시"). 관련 품목은 附表 PDF 를 사람이 확인해 정할 일(지금 "확인 필요").
  기관 공고(39단계 시험): 화학물질관리서는 2026 화학물질 공고 0건이라 보류, 국제무역서는 robots.txt 403 으로 시험 못 함.
- **미국 eCFR 넣지 않음(2026-12-04)**: 이름 검색에 걸리는 현행 조항이 너무 많고(요소 596·가성소다 412), 새 규칙은 이미 연방관보(us-fr)로 받으며,
  이용 안내 화면이 사람 확인 화면으로 판정돼 이용조건을 읽지 못했다.
- **캐나다 관보 Part II**: 이번에 만들지 않음. RSS(`gazette.gc.ca/rss/p2-eng.xml`, 호 단위) + 호 목차(규정 제목)로 새 규정을 먼저 볼 수 있다(robots.txt 없음).
- **감시 고시 관련 품목 자동 찾기**(26단계에서 만들지 않음. 2026-12-04 식품첨가물 첨부 PDF 를 한 번 읽어 볼 때 Type3 글꼴의 1바이트 코드까지 글자를 꺼낼 수 있음을 확인했다.
  글자 꺼내기 시험 코드는 저장소 밖 임시 폴더에만 있다): 고시 판이 바뀌는 날·품목을 추가할 때 고시 본문을 받아 품목 이름·CAS 를 찾아 관련 품목 후보로 저장(CAS 는 바로, 이름은 지정한 별표 안에서만. 표 칸이 필요해 migration 필요). 지금은 `law-items.ts` `RULE_ITEMS`를 사람이 고친다.

- **베트남 이름 표기**(2026-12-04 위 "베트남 보강"): 옛 표기·국제 표기를 더했지만 품목 이름이 제목에 직접 나오는 문서는 드물다(올해 가성소다 2건).
  관용명은 잡음이 많아(예: "sô đa") 넣지 않았다. 새 표기를 더할 때는 실제 제목 근거를 적는다.
- **스웨덴 개정 감지**: 2026-12-03 `version_label`로 만들었다(위 "스웨덴 날짜 칸"). 화면에 따로 "개정됨" 배지는 없고 "새 문서"로 보인다.
- **스웨덴 공식 공포일**: svenskforfattningssamling.se 가 우리 요청을 막는 동안은 받을 수 없다. 사이트가 공개 API·피드를 열면 다시 본다.
- **베트남 시행일**: 2026-12-04 vanban.chinhphu.vn 상세 화면 "Ngày có hiệu lực" 칸으로 넣었다(위 "베트남 보강"). 칸 값이 본문과 다른 경우가 있는지는 시험한 2건 밖에서는 보지 못했다.
  vbpl.vn(sitemap + 상세)은 최근 문서가 늦게 들어오고 sitemap 이 커서 쓰지 않는다. 문서 번호에 키릴 "Р"가 섞여 있다(예: "432/2026/NĐ-CР"). 본문 문장 읽기 함수 `readVnEffective`(`_lib/effective-text.ts`)는 지금 쓰지 않는다.
- **중국 규칙 다시 보기**: 품목 중국어 이름이나 규제 단어(`_lib/cn-body.ts`)를 바꾸면 `--recheck-body --source=cn-gov,cn-mem`(먼저 `--dry-run`)으로 본문을 다시 본다.
- **중국 첨부 파일**: 易制毒 목록 조정 공고처럼 물질 이름·시행일이 첨부(PDF·WPS)에만 있는 문서는 규제 단어로만 걸리고 시행일은 "-". 첨부는 받지 않는다.
- **오스트리아·호주 올해 이력: 완료(2026-12-04)**. 오스트리아 켜진 2줄(2026-05-11·06-24 공포)·호주 1줄(2026-06-05) 저장, 가장 이른 처음 본 날 = 공포일 09:00(서울).
  오스트리아 시행일도 본문 문장으로 채워짐(BGBLA_2026_II_115 → 2026-05-12, BGBLA_2026_II_155 → 2026-07-01). 2026-12-05 DB 읽기로 확인.
- **베트남 쪽 넘기기**: 첫 쪽(50줄)만 본다. 이름·규제 단어 결과의 2026년 문서가 첫 쪽을 넘으면 폼 postback으로 다음 쪽을 더해야 한다(2026-12-04 hóa chất 첫 쪽 50줄 중 2026년 10줄).

### 번역 (규칙)

- **제목 번역은 한다**(2026-12-02, 위 "제목 번역"). 번역문은 원문과 따로 보이게 하고("AI 번역" 표시, 원문 제목 줄 따로), 원문 링크는 그대로.
- 원자료 가공 표시: 일본(e-Gov 공공데이터 이용규약) "원자료를 가공(AI 번역)했음", 호주(CC BY 4.0, terms-of-use) 바꾼 내용 문구 "Based on content from the Federal Register of Legislation at <날짜>",
  나머지도 번역이 원문과 같은 것처럼 보이지 않게 탭 맨 아래 한 줄 "문서 제목의 한국어 번역은 원자료를 가공(AI 번역)한 것입니다".
- 본문 번역·요약은 하지 않는다. 나중에 붙이면 같은 가공 표시를 따른다.

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/regulation.sql`에 추가한다. 표 이름은 `regulation_`로 시작한다.
  지금 표: `regulation_customs_requirements`, `regulation_chem_facts`, `regulation_changes` (`20261130031448_regulation_tables.sql`),
  `regulation_alert_recipients` (`20261130064515_regulation_alert_recipients.sql`),
  `regulation_item_settings`, `regulation_item_setting_log` (`20261130084658_regulation_item_settings.sql`),
  `regulation_law_versions` (`20261130093306_regulation_law_versions.sql`),
  `regulation_changes`에 개정일·시행일 칸 `revised_on`, `effective_on` 추가 (`20261201010823_regulation_changes_dates.sql`),
  `regulation_changes.applies` check 제약에 '공통 적용' 추가 (`20261201023506_regulation_applies_common.sql`),
  `regulation_custom_items` 추가 품목 + 품목 설정·기록 표의 item_no 1~28 제한을 1 이상으로, 기록 action에 '품목 추가'·'품목 빼기' (`20261201083900_regulation_custom_items.sql`),
  `regulation_overseas_docs` 해외 규제 문서 (`20261202022826_regulation_overseas_docs.sql`), 시행일 칸 `effective_on` 추가 (`20261202073344_regulation_overseas_effective_on.sql`), 번역 칸 `title_ko`·`title_ko_model`·`title_ko_at` 추가 (`20261202083040_regulation_overseas_title_ko.sql`)
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다(해외 규제 예약 실행 경로·`vercel.json` 일정도 PR 요청).

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
