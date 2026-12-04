-- 배차(quote/delivery) 기사 목록에 연락처·차량 정보를 더한다.
-- 입력은 배차 운영 관리(/quote/delivery/ops)의 "기사 관리"에서 한다.
-- 휴대폰은 개인정보라 샘플·코드에 넣지 않는다. 회사가 화면에서 직접 입력한다.
-- 차 높이·길이·총중량을 비워 두면 차 톤수로 정한 기본값을 TMAP 화물차 경로에 쓴다.
--
-- 확인 (Supabase 대시보드 > SQL Editor):
--   select id, name, vehicle_no, height_cm, employment, location_consent_on from public.quote_delivery_drivers order by sort;

alter table public.quote_delivery_drivers
  add column if not exists phone               text,                        -- 노선 링크·안내 문자 받을 휴대폰
  add column if not exists vehicle_no          text,                        -- 차량번호 (출고지시서)
  add column if not exists vehicle_type        text,                        -- 차 종류: 카고·윙바디·탑차 등
  add column if not exists height_cm           integer check (height_cm is null or height_cm between 150 and 450),
  add column if not exists length_cm           integer check (length_cm is null or length_cm between 300 and 1300),
  add column if not exists total_kg            integer check (total_kg is null or total_kg between 1000 and 40000), -- 총중량 (차 + 짐)
  add column if not exists employment          text check (employment is null or employment in ('direct', 'contract')), -- 직영 / 용차
  add column if not exists location_consent_on date,                        -- 위치 수집 동의한 날. 비어 있으면 위치를 받지 않는다
  add column if not exists memo                text;

comment on column public.quote_delivery_drivers.phone is '기사 휴대폰 (개인정보). 서버에서 secret 키로만 읽는다.';
comment on column public.quote_delivery_drivers.location_consent_on is '위치정보 수집 동의한 날. 비어 있으면 기사 위치를 받지 않는다.';
