-- 배차(quote/delivery): 도착지 사진 (피드백 6-4).
-- 기사님 화면 [📷 도착]을 누르면 카메라가 뜨고, 사진을 올려야 도착으로 기록된다. 못 찍으면 이유를 고른다 (no_photo_reason).
-- 사진은 기사 링크와 따로 둔다 (링크는 배송일 2일 뒤 지워지지만 사진은 배송 완료 기록처럼 보관 기한까지).
-- 파일은 비공개 보관함 delivery-photos 에, 서버가 secret 키로만 올리고 잠깐 쓰는 주소로 보여 준다.

create table if not exists public.quote_delivery_photos (
  id            bigint generated always as identity primary key,
  token         text        not null,             -- 기사 링크 토큰 (링크가 지워져도 남김)
  delivery_date date        not null,
  trip_id       text        not null,
  driver_name   text        not null,
  seq           integer     not null,             -- 그 링크의 배송지 번호
  quote_no      text,
  apt           text        not null,
  path          text        not null unique,      -- 보관함 안 경로
  kind          text        not null default 'arrive' check (kind in ('arrive', 'extra')),
  at            timestamptz not null default now()
);
comment on table public.quote_delivery_photos is '배차: 기사님이 도착지에서 찍은 사진 (보관함 delivery-photos). 배송 완료 기록 보관 기한이 지나면 지운다.';
create index if not exists quote_delivery_photos_date_idx on public.quote_delivery_photos (delivery_date);
create index if not exists quote_delivery_photos_token_idx on public.quote_delivery_photos (token, seq);

alter table public.quote_delivery_photos enable row level security;
revoke all on table public.quote_delivery_photos from anon, authenticated;
grant select, insert, update, delete on table public.quote_delivery_photos to service_role;

-- 사진을 못 찍은 이유 (버튼으로 고름: 카메라가 안 켜져요 등)
alter table public.quote_delivery_stop_status add column if not exists no_photo_reason text;

-- 사진 보관함 (비공개, 한 장 5MB까지 · 휴대폰에서 줄여 올림)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-photos', 'delivery-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
