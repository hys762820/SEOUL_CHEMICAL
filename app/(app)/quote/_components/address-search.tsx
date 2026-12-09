"use client";

// 접수 주소 검색(2026-12-09 팀원 제안): 주소 4칸을 직원이 나눠 치지 않고, 아파트 이름 · 동네 · 도로명을 대충 쳐서
// 공식 주소 후보를 고르면 도/광역시 · 시/군/구 · 구 · 상세주소가 정해진 꼴로 채워진다. 직원은 상세주소 뒤에 "101동 관리사무소" 같은 덧붙임만 쓴다.
// 검색을 못 쓰면 칸에 직접 쳐도 된다(칸은 그대로 남는다). 서버 액션 searchAddressAction(로그인 확인)이 카카오 주소 검색을 부른다.

import { useRef, useState, useTransition } from "react";
import type { AddressHit } from "../_adapters/address-search/types";
import { searchAddressAction } from "../_lib/actions";
import { buttonClass, Field, inputClass, primaryButtonClass } from "./fields";
import { Modal } from "./modal";

export function AddressSearchButton({ onPick }: { onPick: (hit: AddressHit) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AddressHit[] | null>(null);
  const [message, setMessage] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function search() {
    const q = query.trim();
    if (q.length < 2) {
      setMessage("두 글자 이상 입력하세요.");
      return;
    }
    setMessage("");
    startTransition(async () => {
      const result = await searchAddressAction(q);
      if (!result.ok) {
        setHits(null);
        setMessage(result.message);
        return;
      }
      setHits(result.hits);
      setIsSample(result.isSample);
      if (result.hits.length === 0) setMessage("맞는 주소가 없습니다. 동네 이름이나 도로명으로 다시 찾아 보세요.");
    });
  }

  function pick(hit: AddressHit) {
    onPick(hit);
    setOpen(false);
  }

  return (
    <>
      {/* 상세주소 칸 바로 오른쪽의 남색 주요 버튼(2026-12-09 담당자 요청: 잘 보이게, 큰 막대 모양은 별로라 흔한 '주소 검색' 버튼 배치로) */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
        className={`${primaryButtonClass} h-11 flex-none px-4`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        주소 검색
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title="주소 검색"
        description="아파트 이름 · 동네 · 도로명을 치고 맞는 주소를 고르면 주소 칸이 채워집니다. 동 · 호수나 '관리사무소' 같은 말은 고른 뒤 상세주소 뒤에 덧붙이세요."
        footer={
          <button type="button" className={buttonClass} onClick={() => setOpen(false)}>
            닫기
          </button>
        }
      >
        {/* 접수 화면의 큰 form 안에 그려지므로 여기서는 form 을 쓰지 않는다(겹친 form 이면 바깥 form 이 제출됨). Enter 로 찾기 */}
        <div className="flex gap-2">
          <input
            ref={inputRef}
            className={`${inputClass} flex-1`}
            placeholder="예: 시흥 정왕동 ○○아파트, 정왕대로 123"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                search();
              }
            }}
            aria-label="찾을 주소"
          />
          <button type="button" className={primaryButtonClass} disabled={pending} onClick={search}>
            {pending ? "찾는 중" : "찾기"}
          </button>
        </div>

        {isSample && hits && hits.length > 0 && (
          <p className="mt-3 rounded-lg bg-[#fff6e5] px-3 py-2 text-[12.5px] text-[#8a5300]">지도 키(KAKAO_REST_KEY)가 없어 예시 주소를 보여 줍니다.</p>
        )}
        {message && (
          <p role="status" className="mt-3 text-[13px] text-muted">
            {message}
          </p>
        )}

        {hits && hits.length > 0 && (
          <ul className="mt-3 max-h-[min(380px,50vh)] divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {hits.map((h) => (
              <li key={`${h.title}|${h.roadAddress}`}>
                <button type="button" onClick={() => pick(h)} className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-sky-pale focus-visible:bg-brand-sky-pale focus-visible:outline-none">
                  <span className="min-w-0 flex-1">
                    {h.title && <span className="block truncate text-[14px] font-bold text-ink">{h.title}</span>}
                    <span className={`block truncate ${h.title ? "text-[13px] text-ink" : "text-[14px] font-bold text-ink"}`}>
                      <span className="mr-1.5 rounded bg-[#eef3fa] px-1 text-[11px] font-bold text-brand-navy">도로명</span>
                      {h.roadAddress}
                    </span>
                    {h.jibunAddress && h.jibunAddress !== h.roadAddress && (
                      <span className="mt-0.5 block truncate text-[12px] text-faint">
                        <span className="mr-1.5 rounded bg-[#f1f3f7] px-1 text-[11px] font-bold text-muted">지번</span>
                        {h.jibunAddress}
                      </span>
                    )}
                  </span>
                  {h.zip && <span className="flex-none text-[12px] text-faint tabular-nums">{h.zip}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

/** 주소 + 상세주소를 저장 칸(상세주소 하나)으로 합친다 */
const joinAddress = (base: string, extra: string) => [base.trim(), extra.trim()].filter(Boolean).join(" ");

/**
 * 접수 주소 칸 묶음(2026-12-09 담당자 요청 배치):
 *   [주소 * (검색 결과: 도로명 + 번호, 건물 이름) | 🔍 주소 검색]
 *   [지역: 도/광역시 · 시/군/구 · 구 ← children(검색으로 채워짐)] [상세주소: 건물명 · 동 · 호수 등(2칸)]
 * 저장은 지금처럼 상세주소 칸 하나(value)에 '주소 + 상세주소'를 합쳐서 한다(배차 · 이력이 그대로 읽게).
 * 거래처 불러오기 · 임시저장 · 이전 접수 복사로 값이 바깥에서 바뀌면 나눌 수 없어 전부 주소 칸에 넣는다.
 */
export function AddressFields({
  value,
  onChange,
  onRegion,
  error,
  hl,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  /** 검색에서 고른 주소의 도/광역시 · 시/군/구 · 구 */
  onRegion: (hit: AddressHit) => void;
  error?: string;
  hl?: string;
  children: React.ReactNode;
}) {
  const [parts, setParts] = useState({ base: value, extra: "" });
  const [seen, setSeen] = useState(value);
  // 바깥에서 값이 바뀌었으면(내가 합친 값이 아니면) 주소 칸으로 다시 맞춘다
  if (value !== seen) {
    setSeen(value);
    if (joinAddress(parts.base, parts.extra) !== value.trim()) setParts({ base: value, extra: "" });
  }
  const update = (next: { base: string; extra: string }) => {
    setParts(next);
    const joined = joinAddress(next.base, next.extra);
    setSeen(joined);
    onChange(joined);
  };
  const wide = "min-[560px]:col-span-2 min-[720px]:col-span-3";

  return (
    <>
      <Field label="주소" required error={error} className={wide} hl={hl}>
        <div className="flex gap-2">
          <input
            className={`${inputClass} min-w-0 flex-1`}
            type="text"
            autoComplete="off"
            placeholder="주소를 검색해 주세요 (직접 입력도 됩니다)"
            aria-invalid={Boolean(error)}
            value={parts.base}
            onChange={(e) => update({ ...parts, base: e.target.value })}
          />
          <AddressSearchButton
            onPick={(hit) => {
              onRegion(hit);
              update({ base: hit.title ? `${hit.rest} (${hit.title})` : hit.rest, extra: parts.extra });
            }}
          />
        </div>
      </Field>
      {children}
      {/* 지역(1칸) 옆에 상세주소(2칸): 한 줄로 합쳐 접수 칸이 스크롤 없이 들어오게(2026-12-09 담당자 요청) */}
      <Field label="상세주소" className="min-[720px]:col-span-2" hl={hl}>
        <input
          className={inputClass}
          type="text"
          autoComplete="off"
          placeholder="건물명, 동 · 호수 등 입력"
          value={parts.extra}
          onChange={(e) => update({ ...parts, extra: e.target.value })}
        />
      </Field>
    </>
  );
}
