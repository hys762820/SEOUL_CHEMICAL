# 서울케미칼 업무 자동화

(주)서울케미칼의 반복 업무를 웹 앱 하나로 묶은 프로젝트입니다. 강설 예보 안내, 나라장터 입찰, 접수와 견적, 배차, 뉴스와 규제 동향을 다룹니다.

> **상태: 개발 마무리 (2026-12-15, `main` `136772b` 기준)**
> 이 시점 이후로는 기능을 고치지 않습니다. 아래 [알려진 한계](#알려진-한계)는 알고도 그대로 둔 것입니다.

## 어디부터 읽을까

| 읽는 사람 | 먼저 볼 곳 |
| --- | --- |
| 회사 직원 (화면 사용법) | 사용설명서 사이트 <https://seoul-chemical-guide.vercel.app> |
| 이관을 맡은 담당자 | [이관 때 할 일](#이관-때-할-일) → [자동 실행](#자동-실행) → [환경 변수](#환경-변수) |
| 이어서 고칠 개발자 | [처음 띄우기](#처음-띄우기) → 고칠 분야의 `<분야>.md` → [AGENTS.md](AGENTS.md) |
| 처음 들른 사람 | [무엇을 하나](#무엇을-하나), [구조도](system_architecture_diagram.pdf) |

## 무엇을 하나

| 메뉴 | 주소 | 하는 일 | 분야 문서 |
| --- | --- | --- | --- |
| 홈 (로고) | `/` | 관세 환율, 업계 뉴스, 규제 동향, 입찰 신규 공고, 오늘 배차를 한 화면에 모음 | [home.md](<app/(app)/(home)/home.md>) |
| 기상알림 | `/weather` | 기상청 예보·특보로 강설 지역을 판단하고, 담당자가 승인한 안내만 거래처에 보냄 | [weather.md](<app/(app)/weather/weather.md>) |
| 시장동향 › 뉴스 | `/news` | 국내외 뉴스를 모아 AI로 업무 관련 기사만 고르고 번역 | [news.md](<app/(app)/news/news.md>) |
| 시장동향 › 규제 | `/regulation` | 국내 법령·고시와 해외 34곳의 규제 변경을 매일 비교해 알림 | [regulation.md](<app/(app)/regulation/regulation.md>) |
| 나라장터 입찰 | `/bid` | 공고·개찰 결과 수집, AI 조건 요약, 낙찰 단가 추세, 업체 분석 | [bid.md](<app/(app)/bid/bid.md>) |
| 견적 | `/quote` | 접수 입력, 견적서, 접수 이력, 거래처 공공자료(아파트·기업) | [quote.md](<app/(app)/quote/quote.md>) |
| 배차 | `/quote/delivery` | 노선 짜기, 기사님 휴대폰 화면, 배송 진행, 고객 문자 | [quote.md](<app/(app)/quote/quote.md>) |
| (메뉴 없음) | `/trends` | 수입 동향 자리. 빈 화면이며 기능은 없음 | [trends.md](<app/(app)/trends/trends.md>) |
| 톱니바퀴 | 화면 왼쪽 아래 (좁은 화면은 메뉴 줄 끝) | 뉴스·규제·입찰 품목과 키워드 켜고 끄기 | [settings.md](<app/(app)/settings/settings.md>) |

기사님 화면(`/quote/delivery/d/<링크>`)은 로그인 없이, 문자로 받은 링크로 엽니다.

## 지금 상태

- **배포**: Vercel에 올라가 있습니다. 배포본과 개발이 **같은 Supabase 프로젝트 하나**를 씁니다(배포의 자동 실행 기록이 개발 DB에 쌓입니다). 정식 운영 DB는 따로 만들지 않았습니다.
- **발송**: 메일·문자·팩스는 모두 **모의 발송**입니다. 실제로 보내지 않고 "모의 발송"으로 기록만 남깁니다. `REAL_SEND_ENABLED=true`일 때만 실제로 보내는데, 이 값은 켜지 않았습니다.
  - 실제 발송까지 연결된 것은 메일(SMTP)과 배차 고객 문자(솔라피 또는 문자 중계 프로그램)입니다.
  - 기상 안내 문자는 문자 중계 프로그램을 거쳐 시험 번호 한 곳(`WEATHER_SMS_TEST_TO`)에만 보낼 수 있습니다.
  - 팩스와 알림톡은 연동한 업체가 없습니다(`lib/adapters/sender/real.ts`).
- **로그인**: 구글 로그인 + 허용 목록(`allowed_emails` 표)입니다. 표에 없는 이메일은 들어오지 못합니다. 단, 배포에 `AUTH_BYPASS_DEPLOY=true`가 있으면 누구나 로그인 없이 들어옵니다([이관 때 할 일](#이관-때-할-일) 4).
- **외부 서비스 키가 없을 때**: 외부 연결은 분야별 `_adapters/<서비스>/`나 공용 `lib/adapters/`에 있고, 대부분 샘플 구현이 있습니다. 키가 없을 때 하는 일은 분야마다 다릅니다.
  - 기상·입찰·뉴스·홈: 화면에 '샘플'을 표시하고 샘플 자료로 돕니다.
  - 견적·배차: 키가 없다는 안내를 띄우거나(가짜 단지·회사 2곳, 직선 거리) 그 기능을 끕니다(지도, 도로명주소 검색).
  - 규제: 키가 없는 단계는 건너뛰고 실행 기록에 실패로 남깁니다.
  - 입찰 수집은 예외입니다. 조달청 키가 없으면 **배포에서는 수집이 멈추고**, 샘플 공고는 내 컴퓨터 개발 서버의 빈 DB에서만 넣습니다.
  - 이름별로 무엇이 바뀌는지는 [환경 변수](#환경-변수) 표에 있습니다.

## 자동 실행

[vercel.json](vercel.json)의 Vercel Schedules로 돌고, 시각은 모두 서울 시간입니다. 모든 경로는 `CRON_SECRET`이 맞는 요청만 받습니다. 그래서 **`CRON_SECRET`이 없으면 자동 실행이 모두 거절됩니다.**

| 이름 | 언제 | 하는 일 | 기록 이름 (`collection_runs.source`) |
| --- | --- | --- | --- |
| `weather-collect` | 15분마다 | 기상청 단기·중기예보·대설 특보 받기, 승인된 발송 건 보내기 | `weather-collect`, `kma-vilage`, `kma-mid`, `kma-wrn` |
| `bid-collect` | 매시 정각 | 나라장터 공고·개찰·낙찰 수집, AI 조건 요약 | `g2b-bids` |
| `bid-backfill` | 매시 30분 | 지난 공고·낙찰과 계약 업체 채우기(조달청 호출 하루 1만 회 안) | `g2b-bids-backfill`, `g2b-bids-suppliers` |
| `quote-apartments` | 15분마다(5·20·35·50분) | 30일 지난 아파트 공공자료 다시 받기 | `quote-apartments` |
| `quote-companies` | 15분마다(10·25·40·55분) | 30일 지난 기업 공시(DART) 다시 받기 | `quote-companies` |
| `collect-news` | 07:00, 13:00 | 뉴스 받기 → AI 판단·번역 → 같은 기사 묶기 | `news-start`, `news-<출처>`, `news-ai` |
| `regulation-overseas` | 06:30 | 해외 규제 출처 확인 | `regulation-overseas-<출처>` |
| `regulation-check` | 07:30 | 국내 법령·고시·관보 등 확인, 변경 알림 메일 | `regulation-check`, `regulation-<단계>` |

실행마다 성공·실패와 오류 내용이 `collection_runs` 표에 남습니다. 실패해도 남습니다. Supabase의 SQL Editor에서 최근 기록을 볼 수 있습니다.

```sql
select source, started_at, success, error
from collection_runs
order by started_at desc
limit 50;
```

## 알려진 한계

2026-12-15까지의 실행 기록(`collection_runs`, 최근 7일)과 각 분야 PR에 적힌 내용입니다. 고치지 않고 둡니다.

- **규제 국내 확인(07:30)이 실패로 자주 남습니다.** 최근 4번(12-12~12-15) 가운데 3번입니다.
  - 12-14와 12-15는 배포에 `REGULATION_ASSEMBLY_KEY`, `REGULATION_LAWMAKING_OC`가 없어 국회 법률안·입법예고 단계를 건너뛰었습니다(기록: "미설정").
  - 12-13은 관보 API가 '내용 없음'을 돌려준 날입니다.
- **국민참여입법센터 입법예고**는 등록한 고정 IP에서만 받을 수 있습니다. 키를 넣어도 배포 서버에서는 실패합니다.
- **실행 시간 상한**: 자동 실행 경로의 실행 상한은 300초입니다(`maxDuration`, Vercel 무료 요금제의 최대. 기상만 60초). 규제 확인은 그 안에 끝나도록 스스로 멈춥니다.
  - 국내 확인은 240초가 지나면 새 단계를 시작하지 않습니다.
  - 해외 확인은 270초에서 스스로 멈추고, 남은 출처는 다음 날 이어서 합니다.
  - 늘리려면 유료 요금제로 바꾸고 `app/api/cron/regulation-*/route.ts`의 `maxDuration`과 코드의 상한 값(`DOMESTIC_STEP_LIMIT_MS`, `DOMESTIC_MAIL_LIMIT_MS`, `OVERSEAS_TIME_LIMIT_MS`)을 함께 늘려야 합니다.
- **해외 규제 일부 출처는 상대 사이트가 막는 날이 있습니다.** 베트남 법령(`vn-vbpl`, `vn-vanban`), 미국 무역위원회(`us-itc`), 캐나다 법령(`ca-justice`)이 403·503으로 막습니다. 최근 7일 `vn-vbpl`은 6번 가운데 5번 실패했습니다.
- **출처가 사흘 연속 실패할 때 띄우는 알림**(규제 화면·홈·메일)은 꺼 두었습니다(`app/(app)/regulation/_lib/failure-notice.ts`의 `FAILURE_NOTICE_ON`). 실패는 `collection_runs`에만 남으니 위 SQL로 확인합니다.
- **뉴스**
  - 네이버 뉴스 검색은 약관(검색 결과의 저장·AI 처리 제한) 때문에 2026-12-02부터 코드에서 꺼 두었습니다(`app/(app)/news/_lib/keywords.ts`의 `NAVER_ENABLED`). 국내 기사는 NewsData로 받습니다.
  - NewsData는 무료 요금제 한도에 걸리면 그 회차가 실패로 남습니다(최근 7일 17번 가운데 3번).
- **확인 없이 바로 지우는 단추**: 환경설정에서 직접 더한 품목의 [품목 지우기]는 묻지 않고 지웁니다.
- **기상 화면**은 팀 UI 통일(버튼, 팝업, 검색칸)에서 빠져 있어 모양이 조금 다릅니다.
- **메뉴에 없는 화면**: `/trends`(빈 화면)와 `/news/settings`(뉴스 공통 제외어, 수집 규칙·비용)는 주소로만 열립니다.
- **테스트**: 2026-12-15에 `npm test`(테스트 1,427개)를 돌리면 2~3개가 실패합니다.
  - `app/(app)/news/_tests/newsdata-budget.test.ts`는 Vitest가 `@/` 경로를 읽지 못해 파일째 실패합니다.
  - 배차 동선 테스트(`optimize.test.ts`)는 5초 시간 제한을 넘습니다.
  - 뉴스 대화창 테스트 하나는 처음에는 실패하고, 다시 돌리면 통과했습니다.
  - `npm run test:weather`, `npm run lint`(경고 1개), `npx tsc --noEmit`은 통과합니다.
- [docs/tech-stack.md](docs/tech-stack.md)는 2026-11-23의 초기 계획입니다. 실제로 쓰는 라이브러리는 [package.json](package.json)이 기준입니다.

## 이관 때 할 일

1. **계정 넘기기**: GitHub 저장소, Vercel 프로젝트, Supabase 프로젝트의 소유자나 관리자를 회사 계정으로 옮깁니다. 사용설명서 사이트도 팀원 개인 계정의 Vercel 프로젝트와 비공개 저장소에 있으니 함께 옮깁니다.
2. **키 다시 받기**: 개발 중에 받은 키 가운데 팀원 개인 계정으로 받은 것이 있습니다(PR에 적힌 것: 공공데이터포털, 국가법령정보, 열린국회정보). 키마다 누구 계정인지 확인해 회사 계정으로 다시 받고 Vercel 값을 바꿉니다. 이름과 용도는 [환경 변수](#환경-변수)에 있습니다.
3. **배포에 빠진 값 넣기**: 실행 기록과 화면으로 보면 배포에는 `BID_OWN_BIZ_NO`(개찰 결과의 '우리가 참여한 공고'), `REGULATION_ASSEMBLY_KEY`(국회 법률안)가 없습니다.
4. **로그인 없이 열기 끄기**: Vercel에 `AUTH_BYPASS_DEPLOY=true`가 있으면 누구나 로그인 없이 들어옵니다. 이관 전에 지우고 다시 배포합니다. 규제 HS부호 목록 파일 올리기도 로그인을 켠 뒤에만 됩니다.
5. **로그인 허용 목록 정리**: `allowed_emails`에서 팀원 이메일을 지우고 회사 직원 이메일을 넣습니다. 이메일은 소문자로 넣습니다.
   ```sql
   insert into public.allowed_emails (email, note) values ('staff@company.example', '담당자');
   delete from public.allowed_emails where email = 'old@example.com';
   ```
6. **운영 DB 정하기**: 지금은 개발 DB 하나를 같이 씁니다. 그대로 쓸지, 새 Supabase 프로젝트를 만들지 정합니다. 새로 만들면 아래 [처음 띄우기](#처음-띄우기)의 DB 단계를 따릅니다.
7. **실제 발송 켜기 전에**: 문자·메일 문구와 횟수, 수신거부 처리를 회사가 확인한 뒤에 `REAL_SEND_ENABLED=true`를 넣습니다.
   - 솔라피 문자는 미리 등록한 고정 IP에서만 보낼 수 있고, Vercel은 보낼 때마다 IP가 바뀝니다. 그래서 시연 때는 팀원 컴퓨터에서 중계 프로그램(`app/(app)/quote/delivery/_adapters/sms/sms-relay.mjs`)을 켜서 보냈습니다.
   - 이관 뒤에는 이 중계를 쓰지 않습니다. Vercel의 `SMS_RELAY_URL`, `SMS_RELAY_SECRET`을 지우고, 회사 명의의 문자·알림톡 업체를 정합니다.
8. **회사 주소(도메인)를 붙이면**:
   - `REGULATION_SITE_URL`, `NEXT_PUBLIC_DRIVER_LINK_BASE`를 새 주소로 바꿉니다.
   - Supabase › Authentication › URL Configuration에서 Site URL을 새 주소로 바꾸고, Redirect URLs에 `<새 주소>/**`를 더합니다.
9. **규제 쪽 남은 신청**: 한국환경공단 유독물 GHS 자료의 운영 활용 승인, 국민참여입법센터 고정 IP입니다.

## 처음 띄우기

필요한 것은 Node.js(개발은 24에서 했고 `package.json`에 버전 지정은 없음), npm, Supabase 프로젝트 하나, 구글 로그인 설정입니다.

1. 내려받고 설치합니다.
   ```bash
   git clone https://github.com/hys762820/SEOUL_CHEMICAL.git
   cd SEOUL_CHEMICAL
   npm ci
   ```
2. 환경 변수를 만듭니다. [.env.example](.env.example)을 `.env.local`로 복사하고 값을 채웁니다.
   - Supabase 값 네 개만 있으면 뜹니다. 나머지가 비어 있으면 그 기능이 샘플로 돌거나 꺼집니다.
   - 값에 `$`가 들어 있으면 `\$`로 씁니다. Next.js가 `.env*` 파일 안의 `$이름`을 다른 변수로 바꿔 넣기 때문입니다.
3. 빈 DB에 표를 만듭니다. `supabase/migrations/`의 표 파일과 `supabase/seeds/`의 기본 자료를 차례로 넣습니다. 다시 실행해도 이미 넣은 것은 건너뜁니다.
   ```bash
   npm run db:apply
   ```
   - seeds의 `bid.sql`은 입찰에서 수집할 품목 목록입니다. 운영에도 필요하니 남깁니다.
   - `quote.sql`(거래처 3곳, 접수 2건)과 `weather.sql`(수신처 1,175곳)은 가명·가짜 번호로 만든 샘플입니다. 실제 운영 DB라면 넣은 뒤 지워야 합니다.
4. 구글 로그인을 켭니다.
   - Google Cloud에서 OAuth 클라이언트(웹 애플리케이션)를 만들고, 승인된 리디렉션 URI에 `https://<Supabase 프로젝트 주소>/auth/v1/callback`을 넣습니다.
   - Supabase › Authentication › Providers › Google에 클라이언트 ID와 비밀번호를 넣고 켭니다.
   - Supabase › Authentication › URL Configuration의 Redirect URLs에 `http://localhost:3000/**`를 더합니다. 배포 주소도 `https://<배포 주소>/**`로 더합니다.
   - 내 이메일을 `allowed_emails`에 넣습니다(위 SQL).
   - 구글 설정 전에 화면만 보려면 `.env.local`에 `AUTH_BYPASS_DEV=true`를 넣습니다. 내 컴퓨터 개발 서버에서만 로그인을 건너뜁니다.
5. 개발 서버를 켜고 <http://localhost:3000>을 엽니다.
   ```bash
   npm run dev
   ```

### 명령

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm start` | 배포용 빌드와 실행 |
| `npm test` | 테스트(Vitest) |
| `npm run test:weather` | 기상 판단 테스트(Node 내장 테스트) |
| `npm run lint` | 코드 검사 |
| `npm run db:apply` | 아직 넣지 않은 표 파일과 기본 자료를 DB에 반영 |
| `npm run db:reset -- --yes` | **DB를 비우고** 다시 만듭니다. 데이터가 모두 지워집니다 |

## 환경 변수

코드가 읽는 이름 전부입니다. 값은 저장소에 없습니다. 내 컴퓨터는 `.env.local`, 배포는 Vercel › Settings › Environment Variables에 넣습니다. `VERCEL`, `VERCEL_PROJECT_PRODUCTION_URL`, `NODE_ENV`는 Vercel과 Next.js가 스스로 넣으니 따로 넣지 않습니다.

### 꼭 필요

| 이름 | 쓰는 곳 | 없으면 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | 전체 | 모든 화면이 오류 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 전체(로그인) | 모든 화면이 오류 |
| `SUPABASE_SECRET_KEY` | 전체(서버에서 DB 읽기·쓰기, 허용 목록 확인) | 로그인이 안 되고 화면이 자료를 못 읽음 |
| `SUPABASE_DB_URL` | `npm run db:apply`만 | 표를 만들 수 없음. 앱은 쓰지 않으니 Vercel에는 넣지 않음 |
| `CRON_SECRET` | 자동 실행 | 자동 실행이 모두 거절됨. 배포에만 넣는 임의의 긴 글자 |

### 외부 서비스 키

| 이름 | 분야 | 서비스 | 없으면 |
| --- | --- | --- | --- |
| `KMA_VILAGE_FCST_KEY`, `KMA_VILAGE_FCST_URL` | 기상 | 기상청 단기예보 | 기상 전체가 샘플 예보. 자동 실행 기록에는 실패로 남음 |
| `KMA_MID_FCST_KEY`, `KMA_MID_FCST_URL` | 기상 | 기상청 중기예보 | 중기예보 칸이 빔 |
| `KMA_WTHR_WRN_KEY`, `KMA_WTHR_WRN_URL` | 기상 | 기상청 특보 | 특보를 못 받아 화면에 오류, 실행마다 실패로 남음 |
| `DATA_GO_KR_SERVICE_KEY` | 입찰 | 공공데이터포털 조달청 나라장터 | 배포에서는 수집이 멈춤. 내 컴퓨터 개발 서버의 빈 DB에서만 샘플 공고 |
| `ANTHROPIC_API_KEY` | 입찰·뉴스·규제·견적 | Claude(입찰 조건 요약, 기사 판단·번역·대화창, 해외 규제 번역, 전화번호 찾기) | 입찰 요약이 멈추고, 해외 규제 제목은 원문만, 뉴스·견적은 샘플 |
| `NEWSDATA_API_KEY` | 뉴스 | NewsData.io | 그 출처만 샘플 |
| `FINLIGHT_API_KEY` | 뉴스 | finlight | 그 출처만 샘플 |
| `DATA_GO_KR_KEY` | 뉴스 | 공공데이터포털 KOTRA 해외시장뉴스 | 그 출처만 샘플 |
| `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 뉴스 | 네이버 뉴스 검색 | 지금은 코드에서 꺼 두어 넣어도 쓰지 않음 |
| `REGULATION_DATA_GO_KR_KEY` | 규제 | 공공데이터포털(관세청 수출입 요건 등) | 국내 확인 전체가 샘플로 돌고 DB에 쓰지 않음 |
| `REGULATION_LAW_OC` | 규제 | 국가법령정보 | 그 단계를 건너뛰고 실패로 남음 |
| `REGULATION_LAWMAKING_OC` | 규제 | 국민참여입법센터(고정 IP 필요) | 같음 |
| `REGULATION_ASSEMBLY_KEY` | 규제 | 열린국회정보 법률안 | 같음 |
| `REGULATION_UNIPASS_HS_KEY` | 규제 | 관세청 UNI-PASS HS 부호 | 같음 |
| `REGULATION_FOODSAFETY_KEY` | 규제 | 식품안전나라 식품첨가물 | 같음 |
| `QUOTE_APT_KEY` | 견적 | 공공데이터포털 공동주택(K-apt) | 가짜 단지 2곳으로 돎 |
| `QUOTE_DART_KEY` | 견적 | OpenDART 기업 공시 | 가짜 회사 2곳으로 돎 |
| `QUOTE_GOOGLE_PLACES_KEY` | 견적 | 구글 지도 장소 전화번호 | 전화번호 찾기가 '미연결' |
| `KAKAO_REST_KEY` | 견적·배차 | 카카오 장소·주소 검색 | 주소 검색이 예시 주소로 나오고, 장소 주소를 못 찾음 |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 배차 | 카카오 지도(브라우저에 보이는 키) | 지도 자리에 안내 글만 나옴 |
| `JUSO_POPUP_KEY` | 배차 | 행정안전부 도로명주소 팝업 | 주소 검색 창에 '승인키가 없습니다'만 나옴 |
| `TMAP_APP_KEY` | 배차 | TMAP 화물차 경로·이동 시간 | 직선 거리로 어림 |
| `HOME_UNIPASS_FXRT_KEY` | 홈 | 공공데이터포털 관세청 관세환율 | 환율 칸이 샘플 |

### 주소와 회사 정보

| 이름 | 분야 | 없으면 |
| --- | --- | --- |
| `BID_OWN_BIZ_NO` | 입찰 | 우리 회사 사업자등록번호. 없으면 개찰 결과의 '우리가 참여한 공고'·'우리 투찰'과 업체 상세·개찰 상세의 우리 회사 비교가 안 보임 |
| `REGULATION_SITE_URL` | 규제 | 알림 메일의 [자세히 보기] 링크가 배포에서는 Vercel 운영 주소, 내 컴퓨터에서는 `http://localhost:3000`으로 감 |
| `NEXT_PUBLIC_DRIVER_LINK_BASE` | 배차 | 기사님 링크는 링크를 만든 화면의 주소로, 고객 문자의 수신거부 링크는 Vercel 운영 주소(내 컴퓨터는 `http://localhost:3000`)로 감 |
| `COMPANY_NAME` | 배차 | 고객 문자 머리에 '서울케미칼' |
| `COMPANY_TEL` | 배차 | 고객 문자에서 '문의 …' 줄을 뺌 |
| `REGULATION_ADMIN_EMAILS` | 규제 | 환경설정의 HS부호 목록 [새 파일 올리기]를 쓸 수 있는 이메일(쉼표로 여러 명). 없으면 아무도 못 올림 |

### 발송 (실제로 보낼 때만)

| 이름 | 분야 | 내용 |
| --- | --- | --- |
| `REAL_SEND_ENABLED` | 전체 | 정확히 `true`일 때만 실제 발송. 없으면 모두 모의 발송 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | 공용 메일 | 메일 발송 서버와 보내는 이름. 포트 기본 465, 보내는 이름 기본 '(주)서울케미칼' |
| `REGULATION_ALERT_TO` | 규제 | 환경설정의 받는 사람에 더해 알림 메일을 받을 주소(쉼표로 여러 명) |
| `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER` | 배차 | 솔라피 문자 |
| `SMS_RELAY_URL`, `SMS_RELAY_SECRET` | 배차·기상 | 문자 중계 프로그램 주소와 암호(24자 이상). 배차는 있으면 솔라피보다 먼저 쓰고, 기상 문자는 이것만 씀. 시연용 |
| `SMS_RELAY_PORT` | 중계 프로그램 | 중계 프로그램(`sms-relay.mjs`)이 내 컴퓨터에서 열 포트(기본 3999). 앱은 쓰지 않음 |
| `WEATHER_SMS_TEST_TO` | 기상 | 기상 문자를 받을 시험 번호 하나(01로 시작). `REAL_SEND_ENABLED`와 문자 중계가 함께 있어야 보냄 |

### 조정 (없으면 기본값)

`BID_SUMMARY_MODEL`, `BID_SUMMARY_DAILY_LIMIT`(기본 50), `QUOTE_LOOKUP_MODEL`, `REGULATION_TRANSLATE_MODEL`, `REGULATION_TRANSLATE_DAILY_LIMIT`(기본 200), `REGULATION_WIKIDATA_OFF`, `REGULATION_EGAZETTE_MAX`, `REGULATION_EGAZETTE_DUMP`(시험용)

이 값들은 바꿀 때만 넣습니다. **빈 값으로 넣으면 안 됩니다.** 예를 들어 `REGULATION_TRANSLATE_DAILY_LIMIT=`처럼 비워 두면 0으로 읽혀 번역이 멈춥니다.

### 배포에 넣지 말 것

| 이름 | 이유 |
| --- | --- |
| `AUTH_BYPASS_DEV` | 내 컴퓨터 개발 서버에서만 로그인을 건너뜀. 배포에서는 동작하지 않음 |
| `AUTH_BYPASS_DEPLOY` | 배포 사이트를 로그인 없이 엶(개발 기간 PM 결정). 이관 전에 지움. `REAL_SEND_ENABLED`와 함께 켜지 않음(코드가 막지 않으니 직접 확인) |

## 폴더

```text
app/
  (app)/<분야>/          분야 하나가 한 폴더 (weather, bid, quote, news, trends, regulation, (home), settings)
    page.tsx             화면
    _components/         이 분야만 쓰는 화면 조각
    _lib/                로직. 다른 분야에 내놓는 값은 _lib/public.ts
    _adapters/<서비스>/   외부 서비스 연결(인터페이스 · 샘플 구현 · 실제 구현)
    <분야>.md            그 분야의 화면, 결정, 남은 일
  (driver)/              기사님 휴대폰 화면(로그인 없음)
  api/cron/              자동 실행 경로
lib/
  adapters/              여러 분야가 함께 쓰는 외부 연결(발송, 기상청)
  auth/, supabase/       로그인, Supabase 연결
  weather/               기상 판단과 수신처 로직
  shared/                자동 실행 확인, 실행 기록, 공용 화면 조각
supabase/migrations/     표 구조 파일(시간 순서)
supabase/seeds/          기본 자료(가짜 샘플 포함)
scripts/db-apply.mjs     npm run db:apply
docs/                    기상청 API 안내서와 참고 자료
```

이름이 `_`로 시작하는 폴더는 주소가 되지 않습니다. 개발 기간의 팀 규칙은 [AGENTS.md](AGENTS.md)와 [CONTRIBUTING.md](CONTRIBUTING.md)에 있습니다.

## 만든 사람

브랜치마다 분야 하나를 맡았습니다.

| 분야 | 폴더 | 브랜치 |
| --- | --- | --- |
| 기상 | `app/(app)/weather/` | `yoonsu` |
| 입찰 (병합 담당) | `app/(app)/bid/` | `sanghyeop` |
| 접수및견적, 홈, 환경설정 | `app/(app)/quote/`, `app/(app)/(home)/`, `app/(app)/settings/` | `minji` |
| 배차, 동향 | `app/(app)/quote/delivery/`, `app/(driver)/`, `app/(app)/trends/` | `kimdohun` |
| 뉴스 | `app/(app)/news/` | `gaeun` |
| 규제 | `app/(app)/regulation/` | `minjeong` |

## 공개 저장소

이 저장소는 공개입니다. 실제 고객명, 전화·팩스번호, 견적 금액, 회사 내부 자료는 넣지 않았습니다. 샘플은 모두 가명과 가짜 번호입니다. 회사가 준 원본 파일은 각 분야의 `_data/`에 두며 git에 올라가지 않습니다. `.env*` 파일도 올라가지 않고, 이름만 적은 `.env.example`만 저장소에 있습니다.
