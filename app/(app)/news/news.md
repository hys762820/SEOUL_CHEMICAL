# 뉴스

담당 브랜치: `gaeun`

## 화면

| 주소 | 화면 | 파일 |
| --- | --- | --- |
| `/news` | 뉴스 | `page.tsx` |
| `/news/settings` | 품목·키워드 | `settings/page.tsx` |

## 폴더 안

| 위치 | 내용 |
| --- | --- |
| `_components/` | 이 분야만 쓰는 화면 조각 |
| `_lib/` | 로직 |
| `_adapters/<서비스>/` | 외부 서비스 연결(인터페이스, 샘플 구현, 실제 구현) |

필요한 폴더는 처음 파일을 만들 때 함께 만든다.

### 지금 있는 파일

| 파일 | 하는 일 |
| --- | --- |
| `page.tsx` | 뉴스 화면. 로그인 확인 뒤 DB에 저장된 기사를 읽어 게시판에 넘긴다 |
| `_components/news-board.tsx` | 게시판: 탭(품목 뉴스 / 국내 무역 이슈 / 해외 무역 이슈 / KOTRA 소식 / 뉴스에게 묻기), 제목 검색, 품목·분류·나라 버튼, "지금 수집" 버튼 |
| `_components/news-chat.tsx` | "뉴스에게 묻기" 탭의 대화창. 답 아래에 근거 기사·인터넷 출처 링크 |
| `_lib/chat.ts` | 대화창 규칙: 답변 규칙, 인터넷 검색 허용 사이트 목록, 하루 질문 수(30), 기사 목록 만들기 |
| `_lib/chat-actions.ts` | 대화창 서버 동작: 로그인 확인 → 하루 질문 수 확인 → 저장된 해외·KOTRA 기사로 Claude 에 묻기 → 기록 |
| `_lib/chat-store.ts` | `news_chat_logs` 표 읽고 쓰기 (직원별 오늘 질문 수, 질문 기록과 AI 사용량·비용, 이번 달 비용 합계) |
| `_lib/actions.ts` | "지금 수집" 버튼의 서버 동작. 로그인 확인, 최근 10분 안에 수집했으면 막음 |
| `_lib/keywords.ts` | 회사 품목 28종(사용 여부 enabled, 국내·해외 검색어), 제외어, 국내 무역 이슈 4분류, KOTRA 나라. 지금 꺼 둔 품목: 포도당, 고체연료 |
| `_lib/importance.ts` | 긴급·주의·일반 판단. 긴급 = 회사 품목 + 긴급 단어, 주의 = 긴급 단어만 또는 품목 + 주의 단어 |
| `_lib/collect.ts` | 세 출처에서 기사를 받아 모양을 맞추고 거르고 같은 제목을 합친다 (받아 오기만). 국내는 무역 이슈 + 품목별 |
| `_lib/store.ts` | `news_articles` 표 읽기·쓰기, 21일 지난 네이버 기사 지우기 |
| `_lib/run-collection.ts` | 수집 한 번: 받아 오기 → 저장 → 해외 제목 번역 → `collection_runs` 기록 (출처마다 한 줄) |
| `_lib/cron.ts` | 예약 실행 요청 처리: `CRON_SECRET` 확인(틀리면 401) 뒤 수집 실행 |
| `_lib/screen-data.ts` | 화면용 기사 준비: DB에 저장된 기사, 숨긴 기사 빼기, 중요도 다시 매기기, 출처별 수집 상태. 실제 키로 수집한 적이 없는 출처만 샘플 |
| `_lib/rules.ts` | 기본 규칙(keywords.ts) + 화면에서 바꾼 설정 = 실제로 쓰는 규칙 |
| `_lib/settings-store.ts` | 설정 표 읽고 쓰기 (품목 설정, 공통 제외어, 숨긴 기사) |
| `_lib/settings-actions.ts` | 품목·키워드 화면과 "숨기기" 버튼의 서버 동작 (로그인 확인) |
| `_lib/messages.ts` | 오류를 알기 쉬운 말로 바꾸기 |
| `_lib/briefing.ts` | 꼭 볼 소식(화면 맨 위)의 긴급·주의 기사 고르기, 없으면 최신 관련 기사로 채우기 |
| `_tests/` | 자동 테스트 (거르기 규칙, 중요도, 브리핑, 비슷한 기사 합치기, 설정 합치기, 해외 무역 이슈). `npm test` 로 실행 |
| `_components/news-overview.tsx` | 뉴스 화면 맨 위: 수집 상태, 꼭 볼 소식 |
| `_components/breaking-badge.tsx` | KOTRA 단신속보 기사에 붙이는 빨간 "속보" 표시 (목록·브리핑이 함께 씀) |
| `_components/settings-editor.tsx` | 품목·키워드 화면의 편집 조각 (품목 켜고 끄기, 검색어·제외어, 숨긴 기사) |
| `_lib/text.ts` | 태그·HTML 기호 지우기, 서울 시간 날짜 표시 |
| `_adapters/naver-news/` | NAVER API HUB 뉴스 검색 |
| `_adapters/newsdata/` | NewsData.io 최신 뉴스 (영어, 무료는 최근 48시간). 제목·본문 검색 뒤 관련 기사만 남김 |
| `_adapters/kotra/` | KOTRA 단신속보뉴스 (공공데이터포털). 나라마다 제목의 "[중국]" 표시로 검색해 최신 100건을 받고 최근 30일만 남김 (전체 목록은 나라별로 묶여 와서 앞쪽만 읽으면 중국·인도가 빠짐) |
| `_adapters/kotra-market/` | KOTRA 해외시장뉴스 (공공데이터포털 15034831). 나라·기간으로 검색 |
| `_adapters/data-go-kr/fetch.ts` | 공공데이터포털 요청. 일시 오류면 최대 3번 다시 시도 |
| `_adapters/translator/` | 해외 기사 제목 한국어 번역 (Claude API, `@anthropic-ai/sdk`) |
| `_adapters/news-chat/` | 뉴스 대화창 (Claude API + 인터넷 검색). "중국 원문 뉴스 전용"을 고르거나 "중국 원문 뉴스 전용으로 다시 찾기"를 누르면 중국어 사이트(`CHAT_ZH_DOMAINS`)에서만 찾고 저장된 기사는 넣지 않는다. 중국어 원문 출처에 "중국어 원문" 표시와 한국어 제목을 붙인다. AI 가 출처 표시를 빠뜨리면 받아 본 검색 결과를 대신 보여 준다. 질문마다 쓴 양(토큰·검색 횟수)과 정가 비용을 `usage.ts` 에서 계산해 기록한다 (요금이 바뀌면 `usage.ts` 의 `PRICES` 만 고침). 키가 없으면 모의 답변 |

각 `_adapters/<서비스>/` 안: `types.ts`(인터페이스), `sample.ts`(가짜 기사 5건), `real.ts`(실제 요청), `index.ts`(키가 있으면 실제, 없으면 샘플).

## 외부 서비스

| 서비스 | 환경 변수 | 화면 표시 의무 |
| --- | --- | --- |
| NAVER API HUB 뉴스 검색 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 다른 출처와 섞지 않음, 네이버 순서 그대로, 번역·요약 금지, "출처: NAVER" |
| NewsData.io | `NEWSDATA_API_KEY` | "Powered by NewsData.io API" (https://newsdata.io 링크) |
| KOTRA 해외시장뉴스 · 단신속보뉴스 | `DATA_GO_KR_KEY` (두 서비스 모두 활용신청 필요) | "출처: KOTRA 해외시장뉴스 · KOTRA 단신속보뉴스" |
| Claude API (제목 번역) | `ANTHROPIC_API_KEY` | 해외 기사만 번역. 네이버 기사는 절대 넣지 않음 |
| Claude API (뉴스에게 묻기) | `ANTHROPIC_API_KEY` | 해외·KOTRA 기사만 넣음. 인터넷 검색은 `_lib/chat.ts` 의 허용 사이트에서만. 답에 "AI 답변이라 틀릴 수 있음" 안내와 출처 링크 표시. 직원 1명 하루 30번 (답을 받은 질문과, 답은 못 받았어도 인터넷 검색까지 해 비용이 든 질문을 셈) |

- 화면은 외부 API를 부르지 않고 DB(`news_articles`)에 저장된 기사만 읽는다. 실제 키로 수집한 적이 없는 출처는 샘플을 보여 주고 "샘플 데이터"를 표시한다.
- 해외 기사는 수집 때 제목을 한국어로 번역해 `translated_title` 에 저장한다. 화면은 번역 제목을 크게, 영어 원문을 아래에 작게 보인다. 번역이 실패한 제목은 다음 수집 때 다시 번역한다.
- 예약 실행 때 키가 없는 출처는 샘플로 동작하며, 가짜 기사는 저장하지 않는다.
- 네이버 기사는 저장 후 21일이 지나면 예약 실행이 지운다. 번역·요약 등 AI 처리를 하지 않는다 (표에도 막아 둠).

## 기사 고르는 규칙 (keywords.ts 에서 고친다)

- 국내 품목 뉴스: 제목에 품목 이름이 있으면 남긴다. 요약에만 있으면 제목에 가격·수급·관세·가동 중단 같은 업계 말이 있어야 남긴다. 품목마다 제외어(생활·의약·화장품 기사)가 있다.
- 해외 뉴스: 제목에 품목 영어 이름이 있으면 남긴다. 요약에만 있으면 제목에 price·export·subsidy 같은 업계 말이 있어야 남긴다. 청소·요리·미용 같은 생활 기사는 뺀다. 영어 낱말은 통째로만 비교한다 ("stain" 이 "sustainability" 에 걸리지 않게).
- 같은 보도자료를 여러 언론사가 실은 경우처럼 제목이 거의 같은 기사(두 글자씩 잘라 60% 이상 겹침)는 하나만 남긴다.
- 화학물질 규제 분류는 제목에 법·규제·개정·기준 같은 제도 말이 있어야 남긴다.
- 뉴스가 아닌 것(학술지 논문 "Vol. 18, Pages …", 주식 매매 자동 기사 "(NYSE:…)"·"$OXY"·"Buys … Shares", 쇼핑 할인 글)은 수집하지 않고, 이미 저장된 것도 화면에 보이지 않는다. (`NON_NEWS_SOURCES`, `NON_NEWS_TITLE_PATTERNS`)
- 품목 뉴스 탭의 품목 버튼은 기사가 있는 품목만 보인다. 기사가 들어오면 버튼이 생긴다.
- 직원은 "품목·키워드" 화면에서 품목 켜고 끄기, 품목별 검색어·제외어, 공통 제외어를 바꿀 수 있다. 기본값은 keywords.ts 에 있고, 화면에서 바꾼 것만 DB 설정 표에 저장된다. 다음 수집부터 적용된다.
- 기사마다 "숨기기" 버튼이 있다. 숨길 때 제목의 말을 적으면 공통 제외어(국내 기사는 국내, 해외 기사는 해외)에도 더해, 앞으로 그 말이 들어간 기사도 뺀다. 이미 저장된 기사도 화면에서 바로 빠진다. 숨긴 기사와 제외어는 품목·키워드 화면에서 되돌린다.
- 뉴스 화면 위쪽 기간 버튼(전체 기간 / 최근 7일 / 최근 3일)으로 모든 탭의 기사를 기사 날짜 기준으로 거른다.
- 오래된 기사 정리: 수집할 때마다 네이버는 저장 21일, 해외·KOTRA는 저장 90일이 지난 기사를 지운다. 네이버는 약관 때문에 뉴스 화면을 열 때도 한 번 더 지운다.
- 수집 경고: 실패하거나 일부만 받은 출처가 있거나, 마지막 수집이 30시간 넘게 지나면(자동 수집이 멈춘 경우) 뉴스 화면 위에 노란 경고를 띄운다. 평소에는 품목 버튼 옆 작은 한 줄로만 보인다.
- 인터넷이 끊기거나 서버가 응답하지 않으면 숨기기·품목·키워드 버튼은 그 자리에 안내 문구를 띄우고, 뉴스에게 묻기는 질문을 입력칸에 되돌린다.
- 화면에 보이는 기간: 네이버는 저장 21일 안, 해외·KOTRA는 기사 날짜 30일 안. 출처마다 최대 5000건까지 1000건씩 나눠 읽는다.
- 수집: 세 출처를 동시에 받는다. 한 출처가 4분 안에 끝나지 않으면 "시간 초과"로 기록한다. 요청 하나가 실패해도(시간 초과, 활용신청 전 등) 그 출처에서 받은 나머지 기사는 저장한다.
- 수집을 시작할 때 `collection_runs` 에 `news-start` 기록을 남긴다. "지금 수집"은 이 기록을 보고 10분 안(다른 수집이 도는 중 포함)이면 다시 돌리지 않는다. 기록을 못 읽으면 수집하지 않는다.
- 꼭 볼 소식의 네이버 칸은 네이버가 준 순서 그대로 고르기만 하고, 중요도·선정 이유를 붙이지 않는다.
- 제외어는 2글자 이상. 해외 제외어는 낱말 단위로 비교한다.
- 꼭 볼 소식 "꼭 볼 기사": 긴급·주의 기사 중 제목에 회사 품목이나 화학·원료·비료 관련 말(`BRIEFING_RELATED_WORDS`)이 있고, 기고·칼럼 같은 의견 글(`BRIEFING_OPINION_WORDS`)이 아닌 것. 긴급 먼저·최신순·칸마다 4건. 기사 옆에 선정 이유(걸린 단어)를 보여 준다.
- 국내 기사는 칼럼·기자수첩·주식 기사(`DOMESTIC_NOT_NEWS_WORDS`)와 빼기로 한 언론사(`DOMESTIC_EXCLUDE_PRESS`, 생활 상식 글이 대부분인 곳)를 뺀다. 수집할 때와 화면에 보일 때 모두 적용되어 예전에 저장된 기사도 보이지 않는다. 빼기만 하고 네이버 순서는 바꾸지 않는다.
- 해외 기사는 보도자료 사이트(EIN Presswire, press-release, PR Newswire 등, `NON_NEWS_SOURCES`)를 뺀다.
- KOTRA 해외시장뉴스는 4개 나라 기사에 더해, 모든 나라에서 제목에 회사 품목 이름(국내 제목 단어)이나 비료·화학물질이 든 기사를 찾는다(`searchTitle`, 공공데이터포털 search2). 4개 나라 밖 기사는 KOTRA 소식 탭의 "그 밖의 나라"에 보인다.
- 긴급·주의 기사가 없는 칸은 비우지 않고, 회사 품목·화학 관련 최신 기사(의견 글 제외)를 3건까지 "최신 관련 기사"로 대신 보여 준다 (`pickBrief`).
- KOTRA 소식 탭은 회사 품목·화학 관련 기사(제목에 관련 말이 있거나 산업 분류에 "화학")를 위로 올리고 "회사 관련" 표시를 붙인다. 관련이 적은 기사는 "회사와 관련이 적은 기사 N건 더 보기"로 접어 둔다 (검색하거나 "화학 관련만"을 켜면 접지 않음).
- 해외 무역 이슈의 해상 물류는 제목에 화학·비료 말이 있거나 세계 운임·주요 항로 소식(`SHIPPING_MARKET_WORDS`)만 남긴다 (`keepTradeArticle`, 수집할 때와 화면에 보일 때 모두).
- `_tests/sample-mode.test.ts`: API 키를 모두 지운 채 각 출처의 샘플 수집이 되는지 확인한다.
- 뉴스에게 묻기: 우리나라가 하는 조치(무역위원회 반덤핑 판정, 관세 등)는 한국어로 먼저 검색해 우리 정부·기관 자료(무역위원회 `ktc.go.kr` 등)를 먼저 근거로 쓴다.
- KOTRA 나라는 `KOTRA_COUNTRIES` (지금: 중국·인도·베트남·미국).
- 해외 무역 이슈 탭: 왼쪽은 KOTRA 해외시장뉴스 중 정보 분류가 "통상·규제", "경제·무역"인 기사(`KOTRA_TRADE_INFO_TYPES`). 오른쪽은 해외 뉴스 주제 검색 3개(`OVERSEAS_TRADE_TOPICS`: 수출 통제, 반덤핑·관세, 해상 물류). 수출 통제·반덤핑은 화학·비료 관련 말이 있어야 남긴다. 주제 검색은 수집 1번에 NewsData 3회를 더 쓴다.

## 표

| 표 | 파일 | 내용 |
| --- | --- | --- |
| `news_articles` | `supabase/migrations/20261130063543_news_tables.sql` | 수집한 기사 |
| `news_product_overrides`, `news_exclude_words`, `news_hidden_articles` | `supabase/migrations/20261130084426_news_settings.sql` | 화면에서 바꾼 품목 설정, 공통 제외어, 숨긴 기사 |
| `news_chat_logs` | `supabase/migrations/20261130111118_news_chat_logs.sql`, `20261201021328_news_chat_usage.sql` | 대화창 질문 기록 (답변은 저장 안 함). AI 사용량(토큰·검색 횟수)과 비용(`cost_usd`, 정가 기준 달러)도 남긴다. 이번 달 합계는 품목·키워드 화면 아래에 보인다. 표가 없으면 질문 수 제한 없이 동작, 사용량 칸이 없으면 사용량 없이 기록 |
| (변경) | `supabase/migrations/20261130083617_news_articles_topic.sql` | `topic` 칸 추가. KOTRA 정보 분류 또는 해외 뉴스 주제 |
| (변경) | `supabase/migrations/20261130070653_news_articles_link_category.sql` | 같은 기사 기준을 `link` → `link` + `category` 로 변경. 한 기사가 품목 뉴스와 무역 이슈에 함께 저장될 수 있다 |

수집 기록은 공용 표 `collection_runs` 에 `news-naver`, `news-newsdata`, `news-kotra` 로 남는다.

## 예약 실행 (병합 담당자에게 요청)

`app/api/cron/` 은 공용 위치라 이 분야에서 만들지 않는다. 병합 담당자가 아래 두 가지를 넣는다.

`app/api/cron/collect-news/route.ts`:

```ts
import { handleCollectNewsCron } from "@/app/(app)/news/_lib/cron";

// 세 출처를 차례로 부르므로 넉넉히 둔다 (초)
export const maxDuration = 300;

export function GET(request: Request) {
  return handleCollectNewsCron(request);
}
```

`vercel.json` 의 `schedules` 에 추가 (매일 아침 7시, 서울 시간):

```json
"collect-news": {
  "schedule": "0 7 * * *", "timezone": "Asia/Seoul",
  "path": "/api/cron/collect-news", "requestMethod": "GET"
}
```

## 폴더 밖

- 표와 샘플 데이터는 `supabase/migrations/`, `supabase/seeds/news.sql`에 추가한다. 표 이름은 `news_`로 시작한다.
- 메뉴 등록, 예약 실행, 공용 코드 변경은 고치지 말고 PR에 적는다.

규칙 전체는 저장소 최상위의 `AGENTS.md`에 있다. 화면이나 외부 서비스가 바뀌면 이 파일을 고친다.

## 자동 테스트

- `npm test` (VS Code 기본 터미널인 PowerShell 에서 실행)
- 거르기 규칙을 고친 뒤에는 꼭 돌린다. 실제로 문제가 됐던 기사 제목(바디워시, 반도체 수출 통제, 철강 관세, 학술지 논문 등)이 테스트에 들어 있다.
- Git Bash 에서 드라이브 글자가 소문자(`c:`)로 잡히면 Vitest 가 두 번 불려 "Cannot read properties of undefined (reading 'config')" 오류가 난다. PowerShell 에서 돌리면 된다.
