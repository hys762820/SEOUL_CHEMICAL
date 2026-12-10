-- 12단계(2026-12-10): 베트남 국가 법률 DB(vbpl.vn) 보조 확인.
-- 1) regulation_overseas_docs.source 에 'vn-vbpl'(저장한 베트남 문서의 "효력 상태 바뀜"·"통합본 생김" 줄)을 더한다.
--    지금 값(22곳)은 20261209165405_regulation_overseas_vn_chinhphu_draft.sql 그대로, 'vn-vbpl' 하나만 더한다.
-- 2) 짝 표 regulation_vbpl_links: 우리 베트남 문서(vn-vanban·vn-congbao) ↔ vbpl 상세 주소, 마지막으로 본 효력 상태·시행일·lastmod,
--    알림 없이 남기는 기록(status_log), 통합본(VBHN). 본문은 저장하지 않는다. 새 표 → RLS 켬, 정책 없음, service_role 에만 권한.
-- 다시 실행해도 결과가 같다(제약을 지우고 다시 만들고, 표는 if not exists).

alter table public.regulation_overseas_docs drop constraint if exists regulation_overseas_docs_source_check;
alter table public.regulation_overseas_docs
  add constraint regulation_overseas_docs_source_check check (source in (
    'cn-gov',      -- 중국 국무원 최신 정책
    'cn-mem',      -- 중국 응급관리부 통지·공고
    'vn-vanban',   -- 베트남 정부 법령문서
    'jp-egov',     -- 일본 e-Gov 법령검색
    'au-frl',      -- 호주 연방법령등록부
    'us-fr',       -- 미국 연방관보
    'uk-leg',      -- 영국 legislation.gov.uk
    'at-ris',      -- 오스트리아 연방법령정보시스템(연방관보)
    'se-riksdag',  -- 스웨덴 의회 공개데이터(법령집)
    'in-dcpc',     -- 인도 화학석유화학부 QCO(품질관리명령) 공고 목록
    'eu-cellar',   -- EU 출판국 CELLAR(EU 관보 법령)
    'ca-justice',  -- 캐나다 법무부 법령(법령 묶음 개정 감시)
    'kr-kotra-cn', -- KOTRA 중국 글로벌 이슈 모니터링(참고 동향, 법령 원문 아님)
    'kr-kotra-jp', -- KOTRA 일본 글로벌 이슈 모니터링(참고 동향, 법령 원문 아님)
    'tw-moj',      -- 대만 法務部 全國法規資料庫(법령 묶음 개정 감시)
    'eu-a2m',      -- EU 수입 조치(Access2Markets, 44단계)
    'us-itc',      -- 미국 무역위원회 조사 현황(46단계)
    'uk-govuk',    -- 영국 GOV.UK 기관 안내·규정(46단계)
    'in-egazette', -- 인도 관보(The Gazette of India) 특별호 중 4개 부처의 품목·규제 고시(제목·관보 번호만, 48단계)
    'vn-congbao',  -- 베트남 전자관보(Công báo) 게재 문서(제목·번호·날짜·링크만, 63단계)
    'in-bis',      -- 인도 표준국 의무 인증 제품 표·시행 예정 QCO 표(제목·번호·날짜·링크만, 86단계)
    'vn-chinhphu-draft', -- 베트남 정부 포털 법령 초안 의견수렴(제목·날짜·부처·첨부 이름과 링크만, 11단계)
    'vn-vbpl'      -- 베트남 국가 법률 DB: 저장한 베트남 문서의 효력 상태 바뀜·통합본 생김(효력 상태·날짜·링크만, 12단계)
  ));

create table if not exists public.regulation_vbpl_links (
  id                bigint      generated always as identity primary key,
  doc_source        text        not null check (doc_source in ('vn-vanban', 'vn-congbao')), -- 우리 문서 출처
  doc_key           text        not null,                 -- regulation_overseas_docs.doc_key
  doc_no            text        not null,                 -- 문서 번호(예 28/2026/NĐ-CP)
  vbpl_url          text        null check (vbpl_url is null or vbpl_url like 'https://vbpl.vn/van-ban/chi-tiet/%'), -- 짝지은 상세 주소(없으면 못 짝지음)
  vbpl_id           text        null,                     -- 상세 주소 끝 번호
  eff_status        text        null,                     -- 효력 상태 원문(예 Còn hiệu lực). 비면 화면 "효력 상태 미표시(vbpl)"
  eff_status_code   text        null,                     -- 효력 상태 코드(예 CHL)
  eff_from          date        null,                     -- vbpl 시행일
  vbpl_updated_at   timestamptz null,                     -- vbpl 이 문서를 고친 시각(updatedDate, 베트남 시간)
  sitemap_lastmod   date        null,                     -- 상세를 읽을 때의 사이트맵 lastmod
  detail_checked_at timestamptz null,                     -- 상세를 마지막으로 읽은 시각
  status_log        jsonb       not null default '[]'::jsonb check (jsonb_typeof(status_log) = 'array'), -- [{at, field, from, to, alerted}]
  vbhn_url          text        null,                     -- 같은 제목의 통합본(VBHN) 상세 주소
  vbhn_no           text        null,                     -- 통합본 번호(예 33/VBHN-BCT)
  vbhn_seen_at      timestamptz null,                     -- 통합본을 처음 본 시각
  first_seen_at     timestamptz not null,
  last_seen_at      timestamptz not null,
  constraint regulation_vbpl_links_key unique (doc_source, doc_key)
);

comment on table public.regulation_vbpl_links is
  '베트남 국가 법률 DB(vbpl.vn) 짝: 저장한 베트남 문서마다 vbpl 상세 주소·효력 상태·시행일·통합본. 같은 줄 기준: doc_source + doc_key. 본문은 저장하지 않음';

alter table public.regulation_vbpl_links enable row level security;
revoke all on table public.regulation_vbpl_links from anon, authenticated;
grant select, insert, update, delete on table public.regulation_vbpl_links to service_role;

notify pgrst, 'reload schema';
