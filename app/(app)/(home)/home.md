# 홈

담당 브랜치: `minji`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/` | 홈. 왼쪽 위 로고를 누르면 열린다. 각 분야가 내놓은 값을 모아 보여 준다 | `page.tsx` |

폴더 이름에 괄호가 있어서 주소에는 `(home)`이 나타나지 않는다.

- 맨 위: 제목 '홈'과 오늘 날짜(서울).
- 분야 카드 4개를 위쪽 메뉴 순서로 놓는다: 알아둘 소식(뉴스) → 규제 → 나라장터 신규 공고(입찰) → 오늘 배차. 넓으면 2열(960px 이상), 좁으면 1열.
- 카드 위 줄: 분야 아이콘 · 이름 · 기준(수집 시각 등) · 오른쪽 '바로가기 →'(그 분야 화면).
- 카드마다 따로 불러온다(`Suspense`). 불러오는 동안 회색 줄, 실패하면 그 카드만 "…을 불러오지 못했습니다"(빨간 상자), 나머지 카드는 그대로 보인다.

| 카드 | 보이는 것 |
| --- | --- |
| 알아둘 소식 | 주요 소식 최대 3건(긴급만 빨간 점, 정부 발표는 '정부', 국내/해외, 언론사 · 날짜). 원문은 새 창. 제목 옆 "MM.DD HH:mm 기준". `failed` 면 "뉴스를 불러오지 못했습니다", 없으면 "최근 7일 주요 소식이 없습니다" |
| 규제 | 숫자 칸 3개(규제 변경·법령 변경·새 해외 문서, 최근 7일, 누르면 규제 화면 그 탭). 자동 확인 3일 연속 실패면 노란 경고(출처 이름). '다가오는 기한' 30일 안 최대 5건(D-N, 7일 이내는 빨강, 종류 · 품목 · 날짜) |
| 나라장터 신규 공고 | 오늘·어제 신규 공고 건수(`count`) + 오늘 공고 목록 최대 4건(오늘이 0건이면 어제 공고). 제목 옆 "마지막 수집 MM.DD HH:mm"(수집 전이면 "아직 수집 전"). 샘플 자료면 안내 줄 |
| 오늘 배차 | 배차 전이면 "오늘은 아직 배차하지 않았습니다". 확정 뒤에는 노선 · 곳 수, 배송 끝난 곳 막대(끝난 곳 / 전체), 배송 못 한 곳(1곳 이상 빨강), 기사님께 안 보낸 노선(1개 이상 주황) |

## 다른 분야에서 받는 것

각 분야 담당이 자기 폴더의 `_lib/public.ts`에 홈에 보여 줄 값을 돌려주는 함수를 만든다. 홈은 그 함수만 불러 쓰고, 배치와 디자인은 홈이 정한다. 함수가 develop에 들어오면 아래 표에 한 줄씩 적는다.

| 분야 | 함수 | 위치 | 돌려주는 값 |
| --- | --- | --- | --- |
| 뉴스 | `getNewsHomeSummary()` | `app/(app)/news/_lib/public.ts` | `{ items, lastCollectedAt, failed }`. items 최대 3건(`title, url, press, publishedAt, importance, region, isGov`). 오류를 던지지 않고 `failed: true` 로 알린다 |
| 규제 | `getRegulationSummary()` | `app/(app)/regulation/_lib/public.ts` | `{ cards, checkFailing, failingSources }`. cards: `key, title, count, basis, href` |
| 규제 | `getRegulationDeadlines(days = 30)` | `app/(app)/regulation/_lib/public.ts` | 가까운 날짜순 목록: `kind, name, items, date, dDay, href`. 없으면 빈 목록 |
| 입찰 | `getBidNewNotices()` | `app/(app)/bid/_lib/public.ts` | `{ today, yesterday, lastCollectedAt, isSample }`. today·yesterday: `{ date, count, notices(10건까지) }`. 건수는 `count` 를 쓴다 |
| 배차 | `getDeliveryToday()` | `app/(app)/quote/delivery/_lib/public.ts` | `{ date, href, planned, routes, stops, done, failed, unsent }` |

- 아직 없는 분야: 기상알림, 견적(접수).
- 다른 분야의 표와 `public.ts` 밖의 파일은 직접 읽지 않는다.
- 값이 더 필요하면 `public.ts`를 고치지 말고 그 분야 담당에게 알린다.
- 한 분야의 값을 못 불러와도 나머지는 보이게 한다(뉴스는 `failed`, 나머지는 오류를 잡아 그 카드만 "불러오지 못함").
- 값을 보여 주기 전에 `requireAllowedUser()`로 로그인과 허용 목록을 확인한다(`page.tsx`).
- 모든 함수는 서버에서만 부른다(secret 키로 DB 를 읽는다). `"use client"` 파일에서 부르지 않는다.
- 시각(ISO)은 서울 시간으로 바꿔 보여 준다(`_lib/format.ts`). `date`(YYYY-MM-DD)는 이미 서울 날짜라 그대로 쓴다.

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `page.tsx` | 로그인 확인 뒤 카드 4개를 `Suspense` 로 따로 불러온다 |
| `_components/home-card.tsx` | 카드 틀(`HomeCard`), 2열 배치(`HomeGrid`), 불러오는 중(`CardLoading`), 실패·없음 문구, 숫자 칸(`Stat`) |
| `_components/sections.tsx` | 분야 카드 4개(`NewsCard`, `RegulationCard`, `BidCard`, `DeliveryCard`). 각 분야 `public.ts` 를 부른다 |
| `_lib/format.ts` | 서울 시간 표시(`monthDayTime`, `monthDay`, `shortDate`, `todayLabel`), 숫자 쉼표 |

홈 전용 표는 만들지 않는다.

## 폴더 밖

- 메뉴 등록, 공용 코드 변경은 고치지 말고 PR에 적는다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 받는 함수가 바뀌면 이 파일을 고친다.
