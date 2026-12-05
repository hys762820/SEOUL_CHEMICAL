# 홈

담당 브랜치: `minji`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/` | 홈. 왼쪽 위 로고를 누르면 열린다. 각 분야가 내놓은 값을 모아 보여 준다 | `page.tsx` |

폴더 이름에 괄호가 있어서 주소에는 `(home)`이 나타나지 않는다.

디자인(2026-12-05): 다른 화면과 같은 흰 카드·얇은 테두리(`border-line`), 밝은 하늘색·흰색 계열. 글자보다 숫자·차트로 먼저 보이게 한다.

```
[날씨 줄: 날짜·강설 시작 예상 | 시간대 줄 | 예상 적설량]
[시장동향(규제 + 뉴스)      ] [나라장터 입찰(원형 차트)   ]
[오늘 배차(진행 원 + 숫자 칸 + 진행 막대) — 2열 전체        ]
```

- 넓으면(1000px 이상) 2열, 같은 줄 카드는 높이를 맞춘다. 좁으면 1열.
- 카드 위 줄: 선 아이콘 · 이름 · 작은 글씨(기준) · 오른쪽 위 ↗(그 분야 화면).
- 카드마다 따로 불러온다(`Suspense`). 불러오는 동안 회색 칸, 실패하면 그 카드(또는 그 부분)만 "…을 불러오지 못했습니다"(빨간 상자), 나머지는 그대로 보인다.
- 홈 폴더 밖(위쪽 메뉴 `app-shell.tsx`, `globals.css`, 다른 분야 폴더)은 고치지 않는다.

| 카드 | 보이는 것 |
| --- | --- |
| 날씨 줄(`hero.tsx`) | 낮은 한 줄: 왼쪽 날짜·지역과 강설 시작 예상 시각, 가운데 시간대 줄(강설 시작 점 강조), 오른쪽 예상 적설량. **기상알림 `public.ts` 가 아직 없어 빈 틀**(`--:--`, "강설 예보 준비 중", "—"). 함수가 들어오면 `HeroForecast` 모양을 맞춰 `page.tsx` 에서 넘긴다 |
| 시장동향(`market-card.tsx`) | 위 **규제**: 숫자 칩 3개(규제 변경·법령 변경·새 해외 문서, 최근 7일, 누르면 그 탭), 자동 확인 3일 연속 실패면 노란 경고, '가장 가까운 기한' 강조 상자(D-N), 다음 기한 2건. 구분선. 아래 **알아둘 소식**: 주요 소식 3건(긴급만 빨간 점, 정부 표시, 국내/해외 · 언론사 · 오늘/어제/N일 전), 원문은 새 창. 뉴스 `failed` 면 "뉴스를 불러오지 못했습니다" |
| 나라장터 입찰(`bid-card.tsx`) | **원형 차트**: 오늘·어제 신규 공고를 품목별로(가운데 이틀 합계, 범례에 품목·건수). 옆에 오늘 신규·어제 신규 건수(`count`). 아래 신규 공고 최대 5건(마감 가까운 순, D-N: 7일 이내 빨강). "마지막 수집 MM.DD HH:mm"(수집 전이면 "아직 수집 전"). 샘플 자료면 안내 줄 |
| 오늘 배차(`delivery-card.tsx`) | 2열 전체. **진행 원**(배송 끝난 곳 / 배송할 곳), 숫자 칸 4개(노선 · 배송할 곳 · 못 한 곳(빨강) · 기사님께 안 보낸 노선(주황)), 진행 막대(끝난 곳 하늘 · 못 한 곳 빨강 · 남은 곳 회색). 배차 전이면 "오늘은 아직 배차하지 않았습니다" + 배차하러 가기 |

- 차트 색(`donut.tsx` `SERIES`): `#1c96cc` `#f47230` `#00b894` `#6a4ce2`, 5번째부터·10건 목록 밖은 '그 밖' 회색. 색약 구분 검증 통과(흰 바탕 대비가 낮은 색이 있어 범례에 이름·건수를 글자로 함께 쓴다). 품목 이름 가나다순으로 색을 붙인다.
- 시안의 '발송 예정'·'팩스 미리보기'(기상), '시장 동향' 수입 단가(동향)는 그 분야 `public.ts` 가 들어오면 더한다.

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
| `page.tsx` | 로그인 확인 뒤 날씨 줄과 카드 3개(`Suspense` 로 따로)를 그린다 |
| `_components/hero.tsx` | 맨 위 날씨 줄(`Hero`, 받을 값 모양 `HeroForecast`). 지금은 빈 틀 |
| `_components/market-card.tsx` | 시장동향 카드(규제 `getRegulationSummary`·`getRegulationDeadlines` + 뉴스 `getNewsHomeSummary`) |
| `_components/bid-card.tsx` | 나라장터 입찰 카드(`getBidNewNotices`, 품목별 원형 차트) |
| `_components/delivery-card.tsx` | 오늘 배차 카드(`getDeliveryToday`, 진행 원·막대) |
| `_components/donut.tsx` | 원형 차트(`Donut`, `Legend`), 진행 원(`Ring`), 차트 색 순서(`SERIES`) |
| `_components/ui.tsx` | 카드 틀(`Card`), 배치(`Grid`), 불러오는 중(`CardSkeleton`), 소제목·실패·없음·D-N 표시, 아이콘 |
| `_lib/attempt.ts` | 다른 분야 함수 오류를 잡아 그 카드만 "불러오지 못함"으로(`attempt`) |
| `_lib/format.ts` | 서울 시간 표시(`monthDayTime`, `shortDate`, `todayFullLabel`, `daysLeft`, `relativeDay`), 숫자 쉼표 |

홈 전용 표는 만들지 않는다.

## 폴더 밖

- 메뉴 등록, 공용 코드 변경은 고치지 말고 PR에 적는다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 받는 함수가 바뀌면 이 파일을 고친다.
