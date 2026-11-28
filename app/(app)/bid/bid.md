# 입찰

담당 브랜치: `sanghyeop`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/bid` | 입찰 공고 목록. 검토 상태 탭, 품목·공고명 찾기, '지금 수집' | `page.tsx` |
| `/bid/detail?id=<번호>` | 공고 상세. 금액·수량·톤당 단가(부가세 제외), 첨부파일, 검토 상태와 메모 | `detail/page.tsx` |
| `/bid/result` | 개찰 결과 목록 | `result/page.tsx` |
| `/bid/result/detail?id=<번호>` | 개찰 순위표 | `result/detail/page.tsx` |

상세 화면 주소는 `[id]` 폴더가 아니라 `?id=`를 쓴다. `[id]` 폴더로 만들면 공용 화면 틀의 `usePathname()` 때문에 개발 서버에 'Blocking Route' 오류가 뜬다.

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 수집 버튼(`collect-panel`), 검토 상태 입력(`review-controls`), 표시 딱지(`badges`) |
| `_lib/collect.ts` | 수집. 공고와 개찰 결과를 받아 저장하고 `collection_runs`에 기록한다 |
| `_lib/queries.ts` | 화면에서 읽는 자료 |
| `_lib/actions.ts` | Server Action: 지금 수집, 검토 상태 저장 |
| `_lib/price.ts` | 톤당 단가와 부가세 계산 |
| `_lib/format.ts` | 금액·날짜 표시, 검토 상태 이름 |
| `_adapters/g2b/` | 나라장터(공공데이터포털 조달청 API). `types.ts` 인터페이스, `sample.ts` 샘플 구현, `real.ts` 실제 구현 |

## 외부 서비스

| 서비스 | 환경 변수 | 없을 때 |
| --- | --- | --- |
| 공공데이터포털 조달청 API(입찰공고정보, 낙찰정보) | `DATA_GO_KR_SERVICE_KEY` | 샘플 구현이 동작하고 화면에 '샘플 자료'라고 표시한다 |

- 공고 조회는 한 번에 7일(서울 날짜 기준)까지만 된다.
- 인증키가 있으면 실제 자료(`source = 'g2b'`)만, 없으면 샘플 자료(`source = 'sample'`)만 화면에 나온다.

## 표

| 표 | 내용 |
| --- | --- |
| `bid_items` | 수집할 품목(이름, 세부품명번호) |
| `bid_notices` | 공고. 차수마다 한 줄. 검토 상태와 메모도 여기에 있다 |
| `bid_results` | 개찰 결과(기초금액, 예정가격, 낙찰자, 참여 업체 수) |
| `bid_result_ranks` | 개찰 순위(업체, 투찰금액, 투찰률) |

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/bid.sql`에 추가한다. 표 이름은 `bid_`로 시작한다.
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.
- 아직 예약 실행이 없다. 수집은 화면의 '지금 수집'으로만 한다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.
