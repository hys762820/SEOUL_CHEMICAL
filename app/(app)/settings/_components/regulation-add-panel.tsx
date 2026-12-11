"use client";

// 환경설정 › 규제 › '+ 품목 추가'(2026-12-11, 규제 110단계 연동, minji 허락). 규제 탭 품목 추가와 같은 조회·미리보기·저장(규제 public.ts):
//   물질 이름으로 찾기 → CAS·HS 후보를 눌러 채움 / HS 6자리로 찾기 → 10자리 후보 / 품목 이름·CAS·HS 10자리(여러 개) → [확인](미리보기, 저장 안 함) → [저장].
//   입력을 고치면 다시 [확인]해야 저장할 수 있다. '용도'는 받지 않는다(판단에 쓰이지 않음). 빨간색은 쓰지 않는다.

import { useState, useTransition } from "react";
import { smallButtonClass, smallPrimaryButtonClass } from "../../quote/_components/fields";
import type { HsCandidates, ItemCandidates, NewItemPreview } from "../../regulation/_lib/public";
import { addRegulationItemAction, previewRegulationItemAction, searchRegulationCandidatesAction, searchRegulationHs6Action } from "../_lib/actions";

const smallInputClass =
  "h-8 min-w-0 rounded-lg border border-line bg-white px-2.5 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand-sky";
const LABEL = "w-[64px] flex-none text-[12.5px] font-bold text-ink";
/** 화학 정보 세 칸 이름(규제 탭 미리보기와 같은 이름) */
const CHEM_LABEL = { A: "화학물질 정보(한국환경공단)", B: "MSDS(안전보건공단)", C: "위험물(소방청)" } as const;

export function RegulationAddPanel({ onSaved }: { onSaved: () => void }) {
  const [nameKo, setNameKo] = useState("");
  const [cas, setCas] = useState("");
  const [codes, setCodes] = useState<{ code: string; label: string }[]>([]);
  const [hsInput, setHsInput] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<ItemCandidates | null>(null);
  const [hs6, setHs6] = useState("");
  const [hs6Found, setHs6Found] = useState<HsCandidates | null>(null);
  const [preview, setPreview] = useState<NewItemPreview | null>(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  const [busy, start] = useTransition();

  /** 입력이 바뀌면 미리보기를 지운다(다시 [확인]해야 저장) */
  const changed = () => {
    setPreview(null);
    setDone("");
    setNote("");
  };
  const addCode = (code: string, label = "") => {
    const c = code.replace(/\D/g, "");
    if (!c || codes.some((x) => x.code === c) || codes.length >= 10) return;
    setCodes([...codes, { code: c, label }]);
    changed();
  };
  const input = { nameKo: nameKo.trim(), cas: cas.trim(), codes };

  return (
    <div className="mt-2.5 grid gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-[13px]" role="region" aria-label="규제 품목 추가">
      {/* 물질 이름으로 찾기 → 후보를 누르면 CAS·HS 칸에 넣는다 */}
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          setNote("");
          start(async () => {
            const r = await searchRegulationCandidatesAction(query);
            if (r.ok) setFound(r.found);
            else setNote(r.message);
          });
        }}
      >
        <span className={LABEL}>이름 찾기</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={50} placeholder="예: 황산, Sulfuric acid" aria-label="물질 이름으로 찾기" className={`${smallInputClass} w-[220px] max-w-full`} />
        <button type="submit" disabled={busy || !query.trim()} className={smallButtonClass}>
          찾기
        </button>
        <span className="text-[12px] text-faint">HS 6자리</span>
        <input
          value={hs6}
          onChange={(e) => setHs6(e.target.value)}
          maxLength={7}
          inputMode="numeric"
          placeholder="예: 280700"
          aria-label="HS 6자리로 찾기"
          className={`${smallInputClass} w-[96px] tabular-nums`}
        />
        <button
          type="button"
          disabled={busy || hs6.replace(/\D/g, "").length !== 6}
          onClick={() => {
            setNote("");
            start(async () => {
              const r = await searchRegulationHs6Action(hs6);
              if (r.ok) setHs6Found(r.found);
              else setNote(r.message);
            });
          }}
          className={smallButtonClass}
        >
          10자리 찾기
        </button>
      </form>

      {(found || hs6Found) && (
        <div className="grid gap-2 md:grid-cols-2">
          {found && (
            <Candidates
              title="CAS 후보"
              note={found.cas.note}
              empty={found.cas.searched && found.cas.items.length === 0}
              items={found.cas.items.map((c) => ({
                key: c.cas,
                text: `${[c.nameKo, c.nameEn].filter(Boolean).join(" · ")} · ${c.cas}`,
                picked: cas === c.cas,
                onPick: () => {
                  setCas(c.cas);
                  if (!nameKo.trim() && c.nameKo) setNameKo(c.nameKo.split(" / ")[0]);
                  changed();
                },
              }))}
            />
          )}
          <Candidates
            title="HS 후보(관세청 HS부호 파일)"
            note={[found?.hs.note, hs6Found?.note].filter(Boolean).join(" ")}
            empty={(found?.hs.searched ?? true) && (found?.hs.items.length ?? 0) === 0 && (hs6Found?.items.length ?? 0) === 0}
            items={[...(found?.hs.items ?? []), ...(hs6Found?.items ?? [])]
              .filter((h, i, all) => all.findIndex((x) => x.code === h.code) === i)
              .map((h) => ({ key: h.code, text: `${h.code} · ${h.nameKo}`, picked: codes.some((c) => c.code === h.code), onPick: () => addCode(h.code, h.nameKo) }))}
          />
        </div>
      )}

      {/* 직접 입력: 품목 이름 · CAS · HS 10자리(여러 개) */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line-soft pt-2">
        <span className={LABEL}>직접 입력</span>
        <input
          value={nameKo}
          onChange={(e) => {
            setNameKo(e.target.value);
            changed();
          }}
          maxLength={50}
          placeholder="품목 이름"
          aria-label="품목 이름"
          className={`${smallInputClass} w-[160px] max-w-full`}
        />
        <input
          value={cas}
          onChange={(e) => {
            setCas(e.target.value);
            changed();
          }}
          maxLength={20}
          placeholder="CAS 번호"
          aria-label="CAS 번호"
          className={`${smallInputClass} w-[130px] max-w-full tabular-nums`}
        />
        <input
          value={hsInput}
          onChange={(e) => setHsInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCode(hsInput);
              setHsInput("");
            }
          }}
          maxLength={13}
          inputMode="numeric"
          placeholder="HS코드 10자리"
          aria-label="HS코드 10자리"
          className={`${smallInputClass} w-[140px] max-w-full tabular-nums`}
        />
        <button
          type="button"
          disabled={hsInput.replace(/\D/g, "").length !== 10}
          onClick={() => {
            addCode(hsInput);
            setHsInput("");
          }}
          className={smallButtonClass}
        >
          HS 더하기
        </button>
      </div>
      {codes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pl-[70px] max-[480px]:pl-0">
          {codes.map((c) => (
            <span key={c.code} className="inline-flex h-6 items-center rounded-md border border-[#dcd2f7] bg-[#f3effd] text-[12px] text-[#5a3fc0]" title={c.label || undefined}>
              <span className="px-2 tabular-nums">{c.code}</span>
              <button
                type="button"
                aria-label={`${c.code} 빼기`}
                title="빼기"
                onClick={() => {
                  setCodes(codes.filter((x) => x.code !== c.code));
                  changed();
                }}
                className="-ml-1 cursor-pointer px-1.5 opacity-60 hover:opacity-100"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy || !input.nameKo || !input.cas || codes.length === 0}
          onClick={() => {
            setNote("");
            setDone("");
            start(async () => {
              const r = await previewRegulationItemAction(input);
              if (r.ok) setPreview(r.preview);
              else setNote(r.message);
            });
          }}
          className={smallButtonClass}
        >
          확인
        </button>
        <button
          type="button"
          disabled={busy || !preview?.canSave}
          onClick={() =>
            start(async () => {
              const r = await addRegulationItemAction(input);
              if (!r.ok) {
                setNote(r.message);
                return;
              }
              setDone(r.message);
              setPreview(null);
              setNameKo("");
              setCas("");
              setCodes([]);
              onSaved();
            })
          }
          className={smallPrimaryButtonClass}
        >
          저장
        </button>
        <span className="text-[12px] text-faint">{busy ? "확인하는 중…" : preview ? "" : "[확인]으로 미리 본 뒤 저장할 수 있어요."}</span>
      </div>
      {note && <p className="text-[12.5px] font-semibold text-brand-navy">{note}</p>}
      {done && <p className="text-[12.5px] font-semibold text-[#2c6b3f]">{done}</p>}
      {preview && <Preview p={preview} />}
    </div>
  );
}

/** 미리보기: 막는 이유(있으면) · 되살리기 · HS 확인 · 세관장확인 요건 · 화학 정보 · 감시 안 하는 법령 */
function Preview({ p }: { p: NewItemPreview }) {
  return (
    <div className="grid gap-1.5 rounded-lg border border-line-soft bg-[#f6f8fc] px-3 py-2 text-[12.5px] text-ink" role="status" aria-label="미리보기">
      {p.errors.length > 0 ? (
        <div>
          <p className="font-bold text-brand-navy">저장할 수 없습니다</p>
          <ul className="mt-0.5 list-disc pl-5">
            {p.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="font-semibold text-brand-navy">
          확인했습니다. {p.revive ? `예전에 뺀 ${p.revive.nameKo}를 되살립니다(번호 그대로). ` : ""}아래 내용을 보고 [저장]을 눌러 주세요.
        </p>
      )}
      {p.codes.length > 0 && (
        <div>
          <p className="font-semibold">HS 10자리</p>
          <ul className="mt-0.5 space-y-0.5 tabular-nums">
            {p.codes.map((c) => (
              <li key={c.code}>
                <b>{c.code}</b> — {c.exists === true ? `있는 번호 · ${c.hsName}` : c.exists === false ? "없는 번호" : "확인하지 못함"}
                {c.exists &&
                  (c.requirementsError ? (
                    <span className="ml-1 text-muted">· 세관장확인 조회 실패</span>
                  ) : (
                    <span className="ml-1 text-muted">
                      · 세관장확인 {c.requirements.length ? c.requirements.map((r) => `${r.lawName}(${r.applies})`).join(", ") : "요건 없음"}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(p.chem.A || p.chem.B || p.chem.C || p.chem.failures.length > 0) && (
        <div>
          <p className="font-semibold">화학 정보 (CAS {p.input.cas})</p>
          <ul className="mt-0.5 space-y-0.5">
            {(["A", "B", "C"] as const).map((k) => (
              <li key={k}>
                <span className="mr-1 text-muted">{CHEM_LABEL[k]}</span>
                {p.chem[k] || "-"}
              </li>
            ))}
          </ul>
          {p.chem.failures.length > 0 && <p className="text-muted">조회하지 못한 곳: {p.chem.failures.join(", ")}</p>}
        </div>
      )}
      {p.unwatchedLaws.length > 0 && <p className="text-brand-navy">감시 목록에 없는 법령: {p.unwatchedLaws.join(", ")} — 개정을 매일 확인하지 않습니다.</p>}
    </div>
  );
}

/** 찾은 후보 목록. 줄마다 단추(키보드로도 고름), 고른 줄은 굵게 + ✓ */
function Candidates({ title, note, empty, items }: { title: string; note?: string; empty: boolean; items: { key: string; text: string; picked: boolean; onPick: () => void }[] }) {
  return (
    <div className="min-w-0 rounded-md border border-line-soft px-2 py-1.5 text-[12.5px]">
      <p className="font-semibold text-ink">{title}</p>
      {note && <p className="text-muted">{note}</p>}
      {empty && items.length === 0 && <p className="text-faint">찾은 것이 없습니다. 직접 입력하세요.</p>}
      {items.length > 0 && (
        <ul className="mt-0.5 max-h-[160px] space-y-0.5 overflow-y-auto" aria-label={title}>
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                onClick={it.onPick}
                aria-pressed={it.picked}
                className={`w-full cursor-pointer truncate rounded px-1.5 py-0.5 text-left tabular-nums hover:bg-[#eaeef5] focus-visible:outline-2 focus-visible:outline-brand-sky ${it.picked ? "font-bold text-brand-navy" : "text-ink"}`}
              >
                {it.picked ? "✓ " : ""}
                {it.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
