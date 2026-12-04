"use client";

// [품목 추가]: 한글 품명, CAS, HS 10자리(1개 이상, 설명 선택), 용도, 메모 → [확인](미리보기, 저장 안 함) → [저장].
// 미리보기·저장은 서버 동작(item-actions.ts)이 한다. 입력을 고치면 다시 [확인]해야 저장할 수 있다.

import { useState, useTransition } from "react";
import { previewNewItemAction, saveNewItemAction, searchHs6Action, searchItemCandidatesAction } from "../_lib/item-actions";
import type { HsCandidates, ItemCandidates, NewItemInput, NewItemPreview, SaveNewItemResult } from "../_lib/custom-items";
import { SOURCE_INFO } from "../_lib/change-words";
import { AppliesBadge } from "./applies-badge";
import { OverseasNamePreview } from "./overseas-name-line";

type Use = NewItemInput["use"];

const box = "rounded-md border border-line bg-white px-2 py-1 text-[13px] text-ink";

export function AddItemForm({ uses, compact = false }: { uses: Use[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [nameKo, setNameKo] = useState("");
  const [cas, setCas] = useState("");
  const [codes, setCodes] = useState<{ code: string; label: string }[]>([{ code: "", label: "" }]);
  const [use, setUse] = useState<Use>(uses[0]);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<NewItemPreview | null>(null);
  const [saved, setSaved] = useState<SaveNewItemResult | null>(null);
  const [failed, setFailed] = useState("");
  const [pending, start] = useTransition();
  // 이름으로 찾기(DB 쓰기 없음)
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<ItemCandidates | null>(null);
  const [hs6, setHs6] = useState("");
  const [hs6Found, setHs6Found] = useState<HsCandidates | null>(null);
  const [searching, startSearch] = useTransition();

  const input: NewItemInput = { nameKo, cas, codes, use, note };
  const changed = () => {
    setPreview(null);
    setSaved(null);
    setFailed("");
  };
  /** 고른 HS 번호를 비어 있는 칸에 넣는다(없으면 칸을 더한다). 이미 있으면 그대로. */
  const pickHs = (code: string, label: string) => {
    if (codes.some((c) => c.code === code)) return;
    const empty = codes.findIndex((c) => !c.code.trim());
    setCodes(empty >= 0 ? codes.map((c, i) => (i === empty ? { code, label } : c)) : [...codes, { code, label }].slice(0, 10));
    changed();
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-brand-navy bg-brand-navy px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-brand-navy-hover"
        >
          + 품목 추가
        </button>
        {!compact && <span className="text-[12px] text-ink">관리 품목을 더할 수 있습니다. 더한 품목은 매일 확인에 함께 들어갑니다.</span>}
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border border-line bg-canvas p-3 text-[12.5px]" role="region" aria-label="품목 추가">
      <div className="mb-2 flex items-center justify-between">
        <b className="text-[13.5px] text-ink">품목 추가</b>
        <button type="button" onClick={() => setOpen(false)} className="text-ink">
          닫기
        </button>
      </div>
      {/* 물질 이름으로 찾기 → 고르면 CAS·HS 칸에 채운다(고른 값도 [확인]에서 같은 검사를 거친다) */}
      <form
        className="mb-3 rounded-md border border-line-soft bg-white p-2.5"
        role="search"
        aria-label="물질 이름으로 찾기"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => {
            try {
              setFound(await searchItemCandidatesAction(query));
            } catch {
              setFound({ query, cas: { searched: false, source: "", note: "찾지 못했습니다. 잠시 뒤 다시 찾아 주세요.", items: [] }, hs: { searched: false, note: "", items: [] } });
            }
          });
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="font-semibold text-ink" htmlFor="new-query">물질 이름으로 찾기</label>
          <input id="new-query" className={`${box} w-[220px]`} value={query} maxLength={50} placeholder="예: 황산, Sulfuric acid" onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" disabled={searching} className="rounded-md border border-brand-navy bg-white px-2.5 py-1 font-semibold text-brand-navy hover:bg-brand-sky-pale disabled:text-faint">
            {searching && !hs6Found ? "찾는 중…" : "찾기"}
          </button>
        </div>
        {found && (
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            <CandidateList
              title={`CAS 후보${found.cas.source ? ` (${found.cas.source})` : ""}`}
              note={found.cas.note}
              empty={found.cas.searched && found.cas.items.length === 0}
              items={found.cas.items.map((c) => ({
                key: c.cas,
                text: `${[c.nameKo, c.nameEn].filter(Boolean).join(" · ")} | ${c.cas}`,
                selected: cas === c.cas,
                onPick: () => {
                  setCas(c.cas);
                  if (!nameKo.trim() && c.nameKo) setNameKo(c.nameKo.split(" / ")[0]);
                  changed();
                },
              }))}
            />
            <CandidateList
              title="HS 후보 (관세청 HS부호 물품명)"
              note={found.hs.note}
              empty={found.hs.searched && found.hs.items.length === 0}
              items={found.hs.items.map((h) => ({
                key: h.code,
                text: `${h.code} | ${h.nameKo}`,
                selected: codes.some((c) => c.code === h.code),
                onPick: () => pickHs(h.code, h.nameKo),
              }))}
            />
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line-soft pt-2">
          <label className="text-ink" htmlFor="new-hs6">찾는 번호가 없으면 HS 6자리로 찾기</label>
          <input
            id="new-hs6"
            className={`${box} w-[110px] tabular-nums`}
            value={hs6}
            maxLength={7}
            placeholder="예: 280700"
            onChange={(e) => setHs6(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.currentTarget.nextElementSibling as HTMLButtonElement | null)?.click();
              }
            }}
          />
          <button
            type="button"
            disabled={searching}
            onClick={() =>
              startSearch(async () => {
                setHs6Found(null);
                try {
                  setHs6Found(await searchHs6Action(hs6));
                } catch {
                  setHs6Found({ hs6, note: "찾지 못했습니다. 잠시 뒤 다시 찾아 주세요.", items: [] });
                }
              })
            }
            className="rounded-md border border-line bg-white px-2.5 py-1 font-semibold text-ink hover:border-brand-navy hover:text-brand-navy disabled:text-faint"
          >
            {searching && hs6Found === null && hs6 ? "확인하는 중…" : "6자리로 찾기"}
          </button>
        </div>
        {hs6Found && (
          <div className="mt-2">
            <CandidateList
              title={`HS ${hs6Found.hs6} 아래 10자리`}
              note={hs6Found.note}
              empty={hs6Found.items.length === 0 && !hs6Found.note}
              items={hs6Found.items.map((h) => ({
                key: h.code,
                text: `${h.code} | ${h.parent ? `${h.parent} › ` : ""}${h.nameKo}${h.checkedBy === "파일" ? " (파일로 확인함)" : ""}`,
                selected: codes.some((c) => c.code === h.code),
                onPick: () => pickHs(h.code, h.parent ? `${h.parent} ${h.nameKo}` : h.nameKo),
              }))}
            />
          </div>
        )}
      </form>

      <div className="grid gap-2 md:grid-cols-[110px_1fr]">
        <label className="pt-1 font-semibold text-ink" htmlFor="new-name">한글 품명</label>
        <input id="new-name" className={box} value={nameKo} maxLength={100} onChange={(e) => (setNameKo(e.target.value), changed())} />
        <label className="pt-1 font-semibold text-ink" htmlFor="new-cas">CAS 번호</label>
        <input id="new-cas" className={`${box} w-[200px] tabular-nums`} value={cas} placeholder="예: 7664-93-9" onChange={(e) => (setCas(e.target.value), changed())} />
        <span className="pt-1 font-semibold text-ink">HS 10자리</span>
        <div className="space-y-1">
          {codes.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <input
                aria-label={`HS 10자리 ${i + 1}`}
                className={`${box} w-[140px] tabular-nums`}
                value={c.code}
                placeholder="10자리 숫자"
                onChange={(e) => (setCodes(codes.map((x, j) => (j === i ? { ...x, code: e.target.value } : x))), changed())}
              />
              <input
                aria-label={`HS 10자리 ${i + 1} 설명`}
                className={`${box} w-[220px]`}
                value={c.label}
                placeholder="설명(선택)"
                onChange={(e) => (setCodes(codes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x))), changed())}
              />
              {codes.length > 1 && (
                <button type="button" className="text-ink" onClick={() => (setCodes(codes.filter((_, j) => j !== i)), changed())}>
                  빼기
                </button>
              )}
            </div>
          ))}
          {codes.length < 10 && (
            <button type="button" className="text-brand-sky hover:underline" onClick={() => (setCodes([...codes, { code: "", label: "" }]), changed())}>
              + 코드 더하기
            </button>
          )}
        </div>
        <label className="pt-1 font-semibold text-ink" htmlFor="new-use">용도</label>
        <select id="new-use" className={`${box} w-[140px]`} value={use} onChange={(e) => (setUse(e.target.value as Use), changed())}>
          {uses.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
        <label className="pt-1 font-semibold text-ink" htmlFor="new-note">메모</label>
        <input id="new-note" className={box} value={note} maxLength={300} onChange={(e) => (setNote(e.target.value), changed())} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setSaved(null);
              setFailed("");
              try {
                setPreview(await previewNewItemAction(input));
              } catch {
                setFailed("확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
              }
            })
          }
          className="rounded-md border border-brand-navy bg-white px-3 py-1 font-semibold text-brand-navy hover:bg-brand-sky-pale disabled:text-faint"
        >
          {pending && !preview ? "확인하는 중…" : "확인"}
        </button>
        <button
          type="button"
          disabled={pending || !preview?.canSave}
          onClick={() =>
            start(async () => {
              try {
                const r = await saveNewItemAction(input);
                setSaved(r);
                if (r.ok) setPreview(null);
              } catch {
                setFailed("저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
              }
            })
          }
          className="rounded-md border border-brand-navy bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover disabled:border-line disabled:bg-line disabled:text-faint"
        >
          {pending && preview ? "저장하는 중…" : "저장"}
        </button>
        <span className="text-ink">[확인]으로 미리 본 뒤 저장할 수 있습니다. 저장하면 그 품목의 지금 기준을 바로 만듭니다.</span>
      </div>

      {failed && <p className="mt-2 font-semibold text-ink">{failed}</p>}
      {saved && (
        <div className="mt-2" role="status">
          {saved.ok ? (
            <>
              <p className="font-semibold text-brand-navy">{saved.message}</p>
              {saved.unwatchedLaws.length > 0 && <p className="mt-1 text-ink">감시 목록에 없는 법령: {saved.unwatchedLaws.join(", ")}</p>}
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">{saved.error}</p>
              {saved.failedSources?.length ? <p className="text-ink">실패한 출처: {saved.failedSources.join(", ")}</p> : null}
            </>
          )}
        </div>
      )}
      {preview && <PreviewView p={preview} />}
    </div>
  );
}

function PreviewView({ p }: { p: NewItemPreview }) {
  return (
    <div className="mt-3 space-y-2 rounded-md border border-line-soft bg-white p-3" role="status" aria-label="미리보기">
      {p.errors.length > 0 ? (
        <div className="rounded-md border-2 border-brand-navy px-2.5 py-1.5">
          <p className="font-bold text-brand-navy">저장할 수 없습니다</p>
          <ul className="mt-0.5 list-disc pl-5 text-ink">
            {p.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="font-semibold text-brand-navy">
          확인했습니다. {p.revive ? `예전에 뺀 ${p.revive.itemNo}. ${p.revive.nameKo} 를 되살립니다(번호 그대로). ` : ""}아래 내용을 보고 [저장]을 눌러 주세요.
        </p>
      )}

      {p.codes.length > 0 && (
        <div>
          <p className="font-semibold text-ink">HS 10자리</p>
          <ul className="mt-0.5 space-y-0.5">
            {p.codes.map((c) => (
              <li key={c.code} className="tabular-nums">
                <b>{c.code}</b> {c.label && <span className="text-ink">({c.label})</span>} —{" "}
                {c.exists === true ? `있는 번호 · ${c.hsName}` : c.exists === false ? "없는 번호" : "확인하지 못함"}
                <span className="ml-1 rounded-full bg-line-soft px-1.5 text-[11px] text-ink">
                  {c.checkedBy === "UNI-PASS" ? "관세청 HS부호 조회" : c.checkedBy === "파일" ? "파일로 확인함" : "확인 못 함"}
                </span>
                {c.note && c.checkedBy !== "파일" && <span className="ml-1 text-ink">{c.note}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-ink">
            같은 6자리({p.hs6}) 안 다른 10자리(HS부호 파일):{" "}
            {p.candidates.length ? p.candidates.map((c) => `${c.code} ${c.nameKo}`).join(" / ") : "파일에 이 6자리 아래 코드가 없습니다"}
          </p>
        </div>
      )}

      {p.codes.some((c) => c.exists) && (
        <div>
          <p className="font-semibold text-ink">세관장확인 수입요건</p>
          {p.codes
            .filter((c) => c.exists)
            .map((c) => (
              <div key={c.code} className="mt-1">
                <p className="text-[12px] text-ink tabular-nums">{c.code}</p>
                {c.requirementsError ? (
                  <p className="text-ink">{c.requirementsError}</p>
                ) : c.requirements.length === 0 ? (
                  <p className="text-ink">요건 없음</p>
                ) : (
                  <table className="w-full border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-line text-left text-ink">
                        <th className="py-0.5 pr-2 font-semibold">법령</th>
                        <th className="py-0.5 pr-2 font-semibold">기관</th>
                        <th className="py-0.5 pr-2 font-semibold">서류</th>
                        <th className="py-0.5 font-semibold">적용 여부</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.requirements.map((r, i) => (
                        <tr key={i} className="border-b border-line-soft">
                          <td className="py-0.5 pr-2">{r.lawName}</td>
                          <td className="py-0.5 pr-2">{r.agencyName}</td>
                          <td className="py-0.5 pr-2">{r.documentName}</td>
                          <td className="py-0.5">
                            <AppliesBadge applies={r.applies} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
        </div>
      )}

      {(p.chem.A || p.chem.B || p.chem.C || p.chem.failures.length > 0) && (
        <div>
          <p className="font-semibold text-ink">
            {SOURCE_INFO.A.short} · {SOURCE_INFO.B.short} · {SOURCE_INFO.C.short} (CAS {p.input.cas})
          </p>
          <ul className="mt-0.5 space-y-0.5">
            <li>
              <b className="mr-1">{SOURCE_INFO.A.label}</b>
              {p.chem.A || "-"}
            </li>
            <li>
              <b className="mr-1">{SOURCE_INFO.B.label}</b>
              {p.chem.B || "-"}
            </li>
            <li>
              <b className="mr-1">{SOURCE_INFO.C.label}</b>
              {p.chem.C || "-"}
            </li>
          </ul>
          {p.chem.failures.length > 0 && <p className="text-ink">조회 실패: {p.chem.failures.join(", ")}</p>}
        </div>
      )}

      {/* 해외 검색 이름(2026-12-04): 저장을 막지 않는다 */}
      {p.overseasNames && <OverseasNamePreview d={p.overseasNames} kept={p.overseasNames.kept} />}

      {p.unwatchedLaws.length > 0 && (
        <p className="rounded-md bg-brand-sky-pale px-2 py-1 text-brand-navy">
          감시 목록에 없는 법령: {p.unwatchedLaws.join(", ")} — 이 법령은 개정을 매일 확인하지 않습니다.
        </p>
      )}
    </div>
  );
}

/** 찾은 후보 목록. 줄마다 단추라서 키보드(Tab·Enter·Space)로 고를 수 있다. 고른 줄은 굵게. */
function CandidateList({
  title,
  note,
  empty,
  items,
}: {
  title: string;
  note: string;
  empty: boolean;
  items: { key: string; text: string; selected: boolean; onPick: () => void }[];
}) {
  return (
    <div>
      <p className="mb-0.5 font-semibold text-ink">{title}</p>
      {note && <p className="text-ink">{note}</p>}
      {empty && <p className="text-ink">찾은 것이 없습니다. 직접 입력하세요.</p>}
      {items.length > 0 && (
        <ul className="max-h-[220px] space-y-0.5 overflow-y-auto pr-1" aria-label={title}>
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                onClick={it.onPick}
                aria-pressed={it.selected}
                className={`w-full rounded px-1.5 py-0.5 text-left tabular-nums hover:bg-brand-sky-pale focus-visible:outline-2 focus-visible:outline-brand-sky ${
                  it.selected ? "font-bold text-brand-navy" : "text-ink"
                }`}
              >
                {it.selected ? "✓ " : ""}
                {it.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
