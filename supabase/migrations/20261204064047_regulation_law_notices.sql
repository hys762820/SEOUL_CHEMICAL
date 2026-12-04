-- 규제: 국내 입법예고·행정예고(법제처 국민참여입법센터) 중 감시 법령·고시에 걸린 예고(2026-12-04, 27단계).
-- 국내 매일 확인이 예고 목록을 받아 감시 법령 이름과 맞춘 줄만 저장한다. 우리가 요약하지 않는다(예고명·기간·원문 링크, 예고 내용은 원문 글자 그대로).
-- 같은 줄 기준: kind + notice_seq. 처음 본 날(first_seen_at) = 공고일 09:00(서울). 담당자 전화·메일은 저장하지 않는다.

create table if not exists public.regulation_law_notices (
  id             bigint      generated always as identity primary key,
  kind           text        not null check (kind in ('입법', '행정')),       -- 입법예고 / 행정예고
  notice_seq     text        not null,                                         -- 예고 일련번호(ogLmPpSeq / ogAdmPpSeq)
  mapping_id     text        not null default '',                              -- 상세 조회에 쓰는 번호(mappingLbicId / mappingAdmRulSeq)
  announce_type  text        not null default '',                              -- 상세 조회에 쓰는 공고 종류(announceType)
  title          text        not null,                                         -- 예고명(앞의 "[진행]" 같은 표시는 뺌)
  law_name       text        not null,                                         -- 걸린 감시 법령·고시 이름(law-watch.ts 이름 그대로)
  law_class      text        not null default '',                              -- 법령 종류(대통령령·부령·고시 등)
  ministry       text        not null default '',                              -- 소관부처
  department     text        null,                                             -- 담당 부서(상세에서)
  notice_no      text        not null default '',                              -- 공고번호
  noticed_on     date        null,                                             -- 공고일
  starts_on      date        null,                                             -- 예고(의견 제출) 시작일
  ends_on        date        null,                                             -- 예고(의견 제출) 마감일
  modified_on    date        null,                                             -- 수정일(입법예고)
  status         text        not null default '' check (status in ('', '수정', '취소')), -- 사이트 상태 값(빈 값 = 보통)
  url            text        not null,                                         -- 원문(국민참여입법센터 화면 주소)
  content_text   text        null,                                             -- 예고 내용 원문 글자(상세, 태그만 뺌). 상세를 아직 안 받았으면 null
  content_at     timestamptz null,                                             -- 상세를 받은 시각
  first_seen_at  timestamptz not null,
  last_seen_at   timestamptz not null,
  constraint regulation_law_notices_key unique (kind, notice_seq)
);

comment on table public.regulation_law_notices is
  '감시 법령·고시에 걸린 입법예고·행정예고(법제처 국민참여입법센터). 같은 줄 기준: kind + notice_seq';

create index if not exists regulation_law_notices_law_idx on public.regulation_law_notices (law_name, ends_on);

alter table public.regulation_law_notices enable row level security;
revoke all on table public.regulation_law_notices from anon, authenticated;
grant select, insert, update, delete on table public.regulation_law_notices to service_role;
