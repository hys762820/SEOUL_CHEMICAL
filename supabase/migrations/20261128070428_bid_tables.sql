-- 입찰(나라장터) 표
-- bid_items        : 수집할 품목(품목명, 세부품명번호)
-- bid_notices      : 입찰 공고와 담당자의 검토 상태
-- bid_results      : 개찰 결과 요약(기초금액, 예정가격, 낙찰자)
-- bid_result_ranks : 개찰 순위(업체별 투찰금액, 투찰률)
-- 앱은 서버에서 secret 키로만 이 표들을 읽고 쓴다.
--
-- 최근 공고 보기 (Supabase 대시보드 > SQL Editor):
--   select notice_no, notice_name, review_status from public.bid_notices order by notice_at desc limit 20;

create table if not exists public.bid_items (
  id             bigint generated always as identity primary key,
  name           text        not null unique,      -- 품목명. 예: '염화칼슘'
  detail_item_no text,                             -- 나라장터 세부품명번호 10자리. 없으면 품목명으로 공고명을 검색한다
  is_active      boolean     not null default true, -- false면 수집하지 않는다
  created_at     timestamptz not null default now()
);

comment on table public.bid_items is '입찰 공고를 수집할 품목 목록.';

create table if not exists public.bid_notices (
  id               bigint generated always as identity primary key,
  source           text        not null default 'g2b' check (source in ('g2b', 'sample')), -- 출처. sample은 가짜 자료
  notice_no        text        not null,            -- 입찰공고번호
  notice_ord       text        not null default '000', -- 공고 차수. 정정되면 올라간다
  is_latest        boolean     not null default true,  -- 같은 공고번호 중 가장 높은 차수
  notice_name      text        not null,            -- 공고명
  notice_kind      text,                            -- 등록공고 / 변경공고 / 취소공고 / 재공고
  change_reason    text,                            -- 변경 사유
  notice_inst_name text,                            -- 공고기관
  demand_inst_name text,                            -- 수요기관
  bid_method       text,                            -- 입찰방식. 예: 전자입찰
  contract_method  text,                            -- 계약방법. 예: 제한경쟁
  award_method     text,                            -- 낙찰방법
  notice_at        timestamptz,                     -- 공고 일시
  bid_begin_at     timestamptz,                     -- 입찰 시작
  bid_close_at     timestamptz,                     -- 입찰 마감
  open_at          timestamptz,                     -- 개찰 일시
  budget_amount    numeric,                         -- 배정예산(부가세 포함)
  estimated_price  numeric,                         -- 추정가격(부가세 제외)
  vat_amount       numeric,                         -- 부가세
  item_no          text,                            -- 세부품명번호(첫 품목)
  item_name        text,                            -- 세부품명(첫 품목)
  item_count       integer     not null default 1,  -- 구매 대상 품목 수
  quantity         numeric,                         -- 수량(첫 품목)
  unit             text,                            -- 단위(첫 품목). 예: 톤, kg, 식
  unit_price       numeric,                         -- 추정단가(첫 품목, 부가세 포함)
  detail_url       text,                            -- 나라장터 공고 상세 주소
  files            jsonb       not null default '[]'::jsonb, -- 첨부파일 [{name, url}]
  matched_item_id  bigint references public.bid_items (id) on delete set null, -- 어느 품목으로 수집됐는지
  review_status    text        not null default 'unreviewed'
                   check (review_status in ('unreviewed', 'waiting', 'done', 'impossible')), -- 미검토 / 투찰대기 / 투찰완료 / 투찰 불가
  review_memo      text,                            -- 담당자 메모
  reviewed_at      timestamptz,                     -- 검토 상태를 바꾼 시각
  collected_at     timestamptz not null default now(), -- 처음 수집한 시각
  updated_at       timestamptz not null default now(), -- 마지막으로 다시 수집한 시각
  unique (source, notice_no, notice_ord)
);

comment on table public.bid_notices is '나라장터 입찰 공고와 담당자의 검토 상태.';

create index if not exists bid_notices_latest_notice_at_idx
  on public.bid_notices (is_latest, notice_at desc);
create index if not exists bid_notices_notice_no_idx
  on public.bid_notices (notice_no);

create table if not exists public.bid_results (
  id               bigint generated always as identity primary key,
  source           text        not null default 'g2b' check (source in ('g2b', 'sample')),
  notice_no        text        not null,            -- 입찰공고번호
  notice_ord       text        not null default '000', -- 공고 차수
  bid_class_no     text        not null default '1',   -- 입찰분류번호
  rebid_no         text        not null default '000', -- 재입찰번호
  basis_amount     numeric,                         -- 기초금액(부가세 포함)
  planned_price    numeric,                         -- 예정가격. 투찰률의 기준
  winner_name      text,                            -- 최종 낙찰자
  winner_amount    numeric,                         -- 낙찰금액
  winner_rate      numeric,                         -- 낙찰률(%)
  bidder_count     integer,                         -- 참여 업체 수
  opened_at        timestamptz,                     -- 실제 개찰 일시
  final_award_date date,                            -- 최종 낙찰일
  collected_at     timestamptz not null default now(),
  unique (source, notice_no, notice_ord, bid_class_no, rebid_no)
);

comment on table public.bid_results is '개찰 결과 요약. 공고 1건(분류·재입찰별)에 한 줄.';

create index if not exists bid_results_opened_at_idx
  on public.bid_results (opened_at desc);

create table if not exists public.bid_result_ranks (
  id          bigint generated always as identity primary key,
  result_id   bigint  not null references public.bid_results (id) on delete cascade,
  seq         integer not null,                    -- 응답에 나온 순서
  rank        integer,                             -- 개찰 순위
  bidder_name text,                                -- 투찰 업체명
  bid_amount  numeric,                             -- 투찰금액
  bid_rate    numeric,                             -- 투찰률(%)
  remark      text,                                -- 비고. 예: 정상, 낙찰하한선 미달
  unique (result_id, seq)
);

comment on table public.bid_result_ranks is '개찰 순위. 업체별 투찰금액과 투찰률.';

-- RLS를 켜고 정책은 만들지 않는다. anon / authenticated 는 읽을 수 없다.
alter table public.bid_items enable row level security;
alter table public.bid_notices enable row level security;
alter table public.bid_results enable row level security;
alter table public.bid_result_ranks enable row level security;
revoke all on table public.bid_items from anon, authenticated;
revoke all on table public.bid_notices from anon, authenticated;
revoke all on table public.bid_results from anon, authenticated;
revoke all on table public.bid_result_ranks from anon, authenticated;

-- 서버 키(service_role)에게만 권한을 준다.
grant select, insert, update, delete on table public.bid_items to service_role;
grant select, insert, update, delete on table public.bid_notices to service_role;
grant select, insert, update, delete on table public.bid_results to service_role;
grant select, insert, update, delete on table public.bid_result_ranks to service_role;
