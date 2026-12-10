-- 배차(quote/delivery): 출발지(창고) 목록. 출발지가 한 곳이 아니라 여러 곳이라 (2026-12-08).
-- 운영 관리 → 창고에서 이름 · 주소를 넣는다 (도로명 주소 검색 또는 직접 입력). 좌표는 저장하지 않는다 (카카오 약관, 쓸 때 주소로 찾음).
-- 배차 계획 설정 줄에서 날짜마다 1번째 · 2번째 출발지와 복귀 장소를 고른다 (날짜 작업 settings 에 id 로).
-- 하나도 없으면 예전처럼 코드의 기본 창고(regions.ts DEPOT)를 쓴다.
-- 앱은 서버에서 secret 키로만 읽고 쓴다.

create table if not exists public.quote_delivery_depots (
  id          text        primary key,
  name        text        not null check (char_length(name) between 1 and 40),
  address     text        not null check (char_length(address) between 1 and 200),
  is_default  boolean     not null default false,   -- 기본 출발지 (새 날짜의 1번째 출발지)
  sort        integer     not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  text
);
comment on table public.quote_delivery_depots is '배차: 출발지(창고) 목록. 이름 · 주소만 (좌표는 저장 안 함).';

alter table public.quote_delivery_depots enable row level security;
revoke all on table public.quote_delivery_depots from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_depots to service_role;
