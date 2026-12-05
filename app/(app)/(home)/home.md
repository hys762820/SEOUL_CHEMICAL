# 홈

담당 브랜치: `minji`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/` | 홈. 왼쪽 위 로고를 누르면 열린다. 각 분야가 내놓은 값을 모아 보여 준다 | `page.tsx` |

폴더 이름에 괄호가 있어서 주소에는 `(home)`이 나타나지 않는다.

디자인(2026-12-05 담당자 요청): 스크롤 거의 없이 한 화면(1600×900 기준)에 모든 정보가 보이게. 카드는 다른 화면과 같은 흰 카드·얇은 테두리.

```
[관세환율: USD · CNY · INR · VND 한 줄 — 홈 최상단]
[날씨: 테두리 없이 화면 꽉 채움(시안의 안개·산 배경) — 날짜·강설 시작 예상 · 예상 적설량 · 시간대 줄]
[알아둘 소식] [규제] [나라장터 입찰]      ← 날씨 아래쪽에 살짝 겹쳐 올라온다
[오늘 배차 — 전체                                ]   ← 화면 아래 끝까지 늘어난다
```

- 넓으면(1100px 이상) 3열, 같은 줄 카드는 높이를 맞춘다. 2줄(오늘 배차)은 화면 아래 끝까지 늘어나 아래 빈 곳을 채운다(최소 높이 = 화면 높이 − 328px). 좁으면 1열.
- 카드 위 줄: 선 아이콘 · 이름 · 작은 글씨(기준) · 오른쪽 위 ↗(그 분야 화면).
- 카드마다 따로 불러온다(`Suspense`). 불러오는 동안 회색 칸, 실패하면 그 카드(또는 그 부분)만 "…을 불러오지 못했습니다"(빨간 상자), 나머지는 그대로 보인다.
- 홈 폴더 밖(위쪽 메뉴 `app-shell.tsx`, `globals.css`, `public/`, 다른 분야 폴더)은 고치지 않는다.

| 카드 | 보이는 것 |
| --- | --- |
| 날씨(`weather.tsx`) | 테두리 없이 본문 너비를 넘어 화면 양끝까지(넓은 화면은 위치 기준 없는 `absolute` 배경 층, 좁은 화면은 section 바탕). 배경은 시안 이미지에서 글자만 지운 `_assets/hero-bg.png`. 아래 끝은 바탕색으로 이어진다. 높이 232px. **기상알림 `public.ts` 가 아직 없어 빈 틀**(`--:--`, "강설 예보 준비 중", "—"). 함수가 들어오면 `HeroForecast` 모양을 맞춰 `page.tsx` 에서 넘긴다 |
| 알아둘 소식(`news.tsx`) | 주요 소식(뉴스 함수가 주는 최대 3건)을 카드 높이에 고르게 나눠: 왼쪽 중요도 막대(긴급 빨강 · 주의 주황 · 일반 회색), 중요도 · 국내/해외 · 정부 표시, 제목 두 줄까지, 언론사 · 오늘/어제/N일 전. 원문은 새 창. 아래 "뉴스 화면에서 더 보기". `failed` 면 "뉴스를 불러오지 못했습니다" |
| 규제(`regulation.tsx`) | 숫자 칩 3개(규제 변경·법령 변경·새 해외 문서, 최근 7일, 누르면 그 탭), 자동 확인 3일 연속 실패면 노란 경고, '가장 가까운 기한' 강조 상자(D-N), 다음 기한 2건 |
| 나라장터 입찰(`bid.tsx`) | **원형 차트**(얇게): 오늘·어제 신규 공고를 **품목별로 색을 나눠**(색 = 품목), 가운데 이틀 합계. 옆에 오늘 신규·어제 신규(`count`)와 "품목별 공고 수" 범례(품목·건수). 아래 신규 공고 2건(마감 가까운 순, D-N: 7일 이내 빨강). "마지막 수집 MM.DD HH:mm" |
| 오늘 배차(`delivery-today.tsx`) | 2줄 전체(3칸), 화면 아래까지 늘어나고 내용은 세로 가운데. 위: 진행 원(끝난 비율) + 배송 끝난 곳 N/전체, 숫자 4칸(오늘 배송 노선 · 배송할 곳 · 못 한 곳(빨강) · 기사님께 안 보낸 노선(주황)). 아래: **배송 시간대 줄**(맨 위 날씨 시간대 줄과 같은 모양, 기본 08:00~18:00·2시간 눈금): 곳마다 시각 자리에 점(끝남 하늘 · 못 함 빨강 · 남음 흰 점, 다음 배송은 크게), "지금" 표시, "다음 배송 HH:mm · 곳". 지금 배차 함수에 곳별 시각이 없어 실제 화면은 눈금과 "지금"만 보인다(배차 담당에 요청). 배차 전이면 "오늘은 아직 배차하지 않았습니다" + 배차하러 가기 |

- 차트 색(`chart.tsx` `SERIES`): 파랑 `#1c96cc`(회사 하늘색) → 보라 `#6a4ce2` → 청록 `#00b894` → 주황 `#f47230`, 5번째부터·10건 목록 밖은 '그 밖' 회색. 색약·일반 시각 구분 검증 통과(흰 바탕 대비가 낮은 색이 있어 범례에 이름·건수를 글자로 함께 쓴다). 색 = 품목(품목 이름 가나다순으로 색을 붙인다). 공고가 한 품목뿐이면 한 색으로 꽉 찬 원.
- 겹침 순서: 위쪽 메뉴(sticky, z-10) > 카드(`relative`) > 날씨 배경. 스크롤해도 카드·배경이 메뉴를 덮지 않는다.
- 시안의 '발송 예정'·'팩스 미리보기'(기상), '시장 동향' 수입 단가(동향)는 그 분야 `public.ts` 가 들어오면 더한다.
- 관세환율(`fx-strip.tsx`): **홈 최상단**(날씨 영역 맨 위 반투명 띠). 나라마다 흰 칸 하나 — 국기(`flags.tsx`, 그림) · 나라 이름 · 통화, 환율(1 통화당 원), 지난주 대비 배지(▲ 빨간 바탕 / ▼ 파란 바탕). 넓으면 네 칸 한 줄, 좁으면 두 칸씩. 수입 관세환율(관세청, 한 주(일~토)에 한 번 바뀜). "관세환율 수입 · MM.DD부터"를 누르면 관세청 주간환율(새 창). 인증키가 없으면 샘플 값 + "샘플". 2026-12-05 실제 호출로 값 확인(USD 1,342.82 · CNY 201.42 · INR 14.49 · VND 0.052, 11.29 시작 주).
- 예시 화면(`?preview=1`, `_lib/preview.ts`, `preview-notice.tsx`): 입찰·배차를 가짜 값(가명 A-1 아파트, A시청 등)으로 보여 준다. 데이터가 없을 때 모양 확인용. 맨 위에 "예시 화면입니다" 띠, 카드 제목 옆 "예시". 실제 값과 섞지 않는다.
- 환경설정 톱니바퀴(`settings-gear.tsx`): 홈은 왼쪽 메뉴가 없어 공용 화면 틀의 톱니바퀴가 나오지 않으므로, 같은 버튼을 홈에서 그린다. 왼쪽 메뉴가 있는 화면과 같은 자리(왼쪽·아래 20px, 좁은 화면도 같음).

## 다른 분야에서 받는 것

각 분야 담당이 자기 폴더의 `_lib/public.ts`에 홈에 보여 줄 값을 돌려주는 함수를 만든다. 홈은 그 함수만 불러 쓰고, 배치와 디자인은 홈이 정한다. 함수가 develop에 들어오면 아래 표에 한 줄씩 적는다.

| 분야 | 함수 | 위치 | 돌려주는 값 |
| --- | --- | --- | --- |
| 뉴스 | `getNewsHomeSummary()` | `app/(app)/news/_lib/public.ts` | `{ items, lastCollectedAt, failed }`. items 최대 3건(`title, url, press, publishedAt, importance, region, isGov`). 오류를 던지지 않고 `failed: true` 로 알린다 |
| 규제 | `getRegulationSummary()` | `app/(app)/regulation/_lib/public.ts` | `{ cards, checkFailing, failingSources }`. cards: `key, title, count, basis, href` |
| 규제 | `getRegulationDeadlines(days = 30)` | `app/(app)/regulation/_lib/public.ts` | 가까운 날짜순 목록: `kind, name, items, date, dDay, href`. 없으면 빈 목록 |
| 입찰 | `getBidNewNotices()` | `app/(app)/bid/_lib/public.ts` | `{ today, yesterday, lastCollectedAt, isSample }`. today·yesterday: `{ date, count, notices(10건까지) }`. 건수는 `count` 를 쓴다 |
| 배차 | `getDeliveryToday()` | `app/(app)/quote/delivery/_lib/public.ts` | `{ date, href, planned, routes, stops, done, failed, unsent }` |

- 아직 없는 분야: 기상알림, 견적(접수). 관세환율은 다른 분야가 아니라 홈이 관세청에서 직접 읽는다(`_adapters/customs-fx/`).

### 다른 분야에 요청한 것(2026-12-05)

| 분야 | 요청 | 쓰는 곳 |
| --- | --- | --- |
| 배차 | `getDeliveryToday()` 에 곳별 배송 시각·상태 목록 추가(예: `stops: { time: "HH:mm", place: string, status: "done" \| "failed" \| "pending" }[]`, 시각 순) | 오늘 배차 카드의 배송 시간대 줄. 받으면 `delivery-today.tsx` 에서 `stops_` 대신 쓴다 |
| 뉴스 | `getNewsHomeSummary()` 가 3건보다 많이 줄 수 있게(예: `getNewsHomeSummary({ limit: 5 })`) | 알아둘 소식 카드(지금은 최대 3건이라 카드 높이에 고르게 나눠 보여 줌) |
- 다른 분야의 표와 `public.ts` 밖의 파일은 직접 읽지 않는다.
- 값이 더 필요하면 `public.ts`를 고치지 말고 그 분야 담당에게 알린다.
- 한 분야의 값을 못 불러와도 나머지는 보이게 한다(뉴스는 `failed`, 나머지는 오류를 잡아 그 카드만 "불러오지 못함").
- 값을 보여 주기 전에 `requireAllowedUser()`로 로그인과 허용 목록을 확인한다(`page.tsx`).
- 모든 함수는 서버에서만 부른다(secret 키로 DB 를 읽는다). `"use client"` 파일에서 부르지 않는다.
- 시각(ISO)은 서울 시간으로 바꿔 보여 준다(`_lib/format.ts`). `date`(YYYY-MM-DD)는 이미 서울 날짜라 그대로 쓴다.

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `page.tsx` | 로그인 확인 뒤 날씨와 카드 4개(`Suspense` 로 따로)를 그린다 |
| `_components/weather.tsx` | 맨 위 날씨(`Weather`, 받을 값 모양 `HeroForecast`). 지금은 빈 틀 |
| `_components/news.tsx` | 알아둘 소식 카드(`getNewsHomeSummary`) |
| `_components/regulation.tsx` | 규제 카드(`getRegulationSummary`·`getRegulationDeadlines`) |
| `_components/bid.tsx` | 나라장터 입찰 카드(`getBidNewNotices`, 품목별 원형 차트) |
| `_components/delivery-today.tsx` | 오늘 배차 카드(`getDeliveryToday`, 큰 진행 원·숫자 4칸·진행 막대) |
| `_components/fx-strip.tsx` | 관세환율 한 줄(`FxStrip`, 불러오는 중 `FxStripLoading`). 날씨 영역 맨 위, 나라마다 칸 하나 |
| `_components/flags.tsx` | 관세환율 칸의 작은 국기 그림(미국·중국·인도·베트남) |
| `_components/preview-notice.tsx` | 예시 화면(`?preview=1`) 안내 띠 |
| `_lib/preview.ts` | 예시 화면의 가짜 값(입찰 공고·배차 곳, 가명). 배송 시간대 한 곳의 모양(`DeliveryStop`) |
| `_components/grid.tsx` | 카드 배치(`Grid`: 3열, 2줄 배차는 화면 아래까지 늘어남), `SPAN_ALL` |
| `_components/settings-gear.tsx` | 환경설정 톱니바퀴(`settings` 의 `SettingsButton`, 왼쪽 아래 고정) |
| `_adapters/customs-fx/` | 관세청 관세환율 연결: `types.ts`(인터페이스), `sample.ts`(샘플), `real.ts`(실제: 공공데이터포털 `apis.data.go.kr/1220000/retrieveTrifFxrtInfo/getRetrieveTrifFxrtInfo`, `serviceKey`·`aplyBgnDt`·`weekFxrtTpcd=2`, `use cache` 몇 시간), `index.ts`(키 있으면 실제) |
| `_components/chart.tsx` | 원형 차트(`Donut`, `Legend`), 진행 원(`Ring`), 차트 색 순서(`SERIES`) |
| `_components/card.tsx` | 카드 틀(`Card`, 바깥 링크는 `external`), 불러오는 중(`CardSkeleton`), 실패·없음·D-N 표시, 아이콘 |
| `_assets/hero-bg.png` | 날씨 배경(담당자 시안에서 잘라 글자를 지운 그림) |
| `_lib/attempt.ts` | 다른 분야 함수 오류를 잡아 그 카드만 "불러오지 못함"으로(`attempt`) |
| `_lib/format.ts` | 서울 시간 표시(`monthDayTime`, `shortDate`, `todayFullLabel`, `daysLeft`, `relativeDay`), 숫자 쉼표 |

홈 전용 표는 만들지 않는다.

## 폴더 밖

- 메뉴 등록, 공용 코드 변경은 고치지 말고 PR에 적는다.
- 환경 변수: `HOME_UNIPASS_FXRT_KEY` = 공공데이터포털 **관세청_관세환율정보(GW)**(data.go.kr/data/15101230) 활용신청 일반 인증키(Decoding). 팀 `.env.local` 과 Vercel 에 추가가 필요하다(PR 에 적는다). 없으면 샘플 값. (UNI-PASS 직접 주소는 UNI-PASS 전용 키가 따로 필요해 쓰지 않는다)

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 받는 함수가 바뀌면 이 파일을 고친다.
