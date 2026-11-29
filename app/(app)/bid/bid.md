# 입찰

담당 브랜치: `sanghyeop`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/bid` | 입찰 공고 목록. 알림(모의 발송), 검토 상태 탭, 품목 탭, 공고명 찾기, '지금 수집' | `page.tsx` |
| `/bid/detail?id=<번호>` | 공고 상세. 금액·수량·톤당 단가(부가세 제외), 첨부파일, 예상 낙찰 단가와 이익(원가 입력), 참가자격 요약, 검토 상태와 메모 | `detail/page.tsx` |
| `/bid/result` | 개찰 결과 목록 | `result/page.tsx` |
| `/bid/result/detail?id=<번호>` | 개찰 순위표, 실제 공급 업체(계약 업체) | `result/detail/page.tsx` |
| `/bid/trend` | 단가 추세. 품목·기간별 톤당 단가 그래프, 과거 자료 받기 | `trend/page.tsx` |
| `/bid/items` | 품목 관리. 세부품명번호로 추가, '사용 안 함' | `items/page.tsx` |

- 상세 화면 주소는 `[id]` 폴더가 아니라 `?id=`를 쓴다. `[id]` 폴더로 만들면 공용 화면 틀의 `usePathname()` 때문에 개발 서버에 'Blocking Route' 오류가 뜬다.

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 화면 조각. 수집 버튼(`collect-panel`), 검토 상태(`review-controls`), 딱지(`badges`), 알림(`alert-panel`), 요약(`summary-panel`), 예상 낙찰 단가와 이익(`estimate-panel`), 원가 입력(`cost-form`), 그래프(`trend-chart`), 과거 자료 받기(`backfill-panel`), 품목 추가(`item-form`), 버튼(`action-button`) |
| `_lib/collect.ts` | 수집. 공고와 개찰 결과를 받아 저장하고 알림을 만든다. `collection_runs`에 기록한다 |
| `_lib/backfill.ts` | 과거 자료 받기. 주 단위로 최근부터 거꾸로 받고, 받은 주는 `bid_backfill_weeks`에 적어 이어서 받는다 |
| `_lib/trend.ts` | 단가 추세 계산(공고별 톤당 단가, 월별 중앙값) |
| `_lib/summary.ts` | 참가자격 요약. PDF에서 글자를 뽑아 AI에 보내고 저장한다 |
| `_lib/alerts.ts`, `_lib/items.ts`, `_lib/queries.ts` | 화면에서 읽는 자료 |
| `_lib/actions.ts`, `_lib/*-actions.ts` | Server Action |
| `_lib/estimate.ts` | 예상 낙찰 단가(중앙값, 가운데 절반 범위)와 예상 이익 계산. DB를 부르지 않는 함수만 둔다. 공고 상세와 단가 추세가 함께 쓴다 |
| `_lib/costs.ts`, `cost-actions.ts` | 원가와 검토 단가 조회·저장 |
| `_lib/usage.ts` | 조달청 API 호출 수와 요약 횟수를 세고 하루 상한에서 멈춘다 |
| `_lib/price.ts` | 톤당 단가와 부가세 계산 |
| `_lib/format.ts` | 금액·날짜 표시, 검토 상태 이름 |
| `_adapters/g2b/` | 나라장터(공공데이터포털 조달청 API). `types.ts` 인터페이스, `sample.ts` 샘플 구현, `real.ts` 실제 구현 |
| `_adapters/claude/` | 참가자격 요약에 쓰는 Claude API. 구성은 위와 같다 |
| `GLOSSARY.md` | 용어집. git에 올라가지 않는다 |

## 외부 서비스

| 서비스 | 환경 변수 | 없을 때 |
| --- | --- | --- |
| 공공데이터포털 조달청 API(입찰공고정보, 낙찰정보, 계약정보) | `DATA_GO_KR_SERVICE_KEY` | 샘플 구현이 동작하고 화면에 '샘플 자료'라고 표시한다 |
| Claude API(참가자격 요약) | `ANTHROPIC_API_KEY`, `BID_SUMMARY_MODEL`(기본 모델, 없으면 Haiku), `BID_SUMMARY_DAILY_LIMIT`(하루 요약 횟수, 없으면 50) | 샘플 요약이 나오고 '샘플 요약'이라고 표시한다 |

- 조달청 API는 한 번에 7일(서울 날짜 기준)까지만 조회되고, 하루 호출 한도가 있다. 지금 수집, 과거 자료 받기, 전체 순위 받기, 계약 찾기의 호출을 모두 합쳐 세고 하루 900회에서 멈춘다. 과거 자료는 화면에서 그보다 낮은 상한을 정해 나눠 받는다. 받는 동안 단가 추세 화면을 열어 두어야 한다.
- 계약정보는 품목 번호로 찾을 수 없어 계약명으로 찾는다. 공고명과 계약명이 다르면 찾지 못한다.
- 인증키가 있으면 실제 자료(`source = 'g2b'`)만, 없으면 샘플 자료(`source = 'sample'`)만 화면에 나온다.
- 참가자격 요약은 '요약 만들기'를 누를 때만 AI를 부른다. PDF만 읽고 hwp·hwpx는 읽지 않는다. 글자가 안 뽑히는 PDF(스캔본)만 파일째로 보낸다(합쳐서 20MB, 100쪽까지). 첨부는 나라장터 주소에서만 받는다. AI는 참가 가능 여부를 판정하지 않는다.
- AI가 읽은 톤수는 담당자가 확인한 뒤에만 톤당 단가 계산에 쓴다.
- 예상 낙찰 단가는 같은 품목의 최근 기준 단가를 통계로 요약한 참고값이다. AI를 쓰지 않고, 투찰 금액을 추천하지 않는다. 근거가 5건 미만이면 '자료 부족'으로 표시한다.
- 원가와 검토 단가는 톤당, 부가세 제외 값이다. 공고 번호로 묶어 저장해 정정 공고에도 이어진다.
- 알림은 모의 발송이다. 밖으로 보내지 않고 화면에만 보여 준다.

## 표

| 표 | 내용 |
| --- | --- |
| `bid_items` | 수집할 품목(이름, 세부품명번호, 사용 여부, 바꾼 사람과 시각) |
| `bid_notices` | 공고. 차수마다 한 줄. 검토 상태와 메모도 여기에 있다 |
| `bid_results` | 개찰 결과(기초금액, 예정가격, 낙찰자, 참여 업체 수) |
| `bid_result_ranks` | 개찰 순위(업체, 투찰금액, 투찰률) |
| `bid_contracts` | 계약(계약 업체, 계약금액, 연결된 공고 번호) |
| `bid_backfill_weeks` | 과거 자료를 받은 주 |
| `bid_notice_summaries` | 참가자격 요약, 읽은 톤수와 확인 기록 |
| `bid_alerts` | 알림(새 공고, 투찰대기 공고의 정정·취소) |
| `bid_api_usage` | 조달청 API 호출 수, 요약 횟수 |
| `bid_notice_costs` | 공고별 원가, 검토 단가, 메모. 회사 내부 자료라 샘플 파일을 두지 않는다 |

## 폴더 밖

- 표는 `supabase/migrations/`에 추가한다. 표 이름은 `bid_`로 시작한다.
- `supabase/seeds/bid.sql`에는 수집할 품목만 둔다. 샘플 공고는 넣지 않는다. 인증키가 없는 환경에서는 '지금 수집'을 누르면 샘플 구현이 샘플 공고를 넣는다.
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.
- 아직 예약 실행이 없다. 수집은 화면의 '지금 수집'과 '과거 자료 받기'로만 한다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
