"use client";

// 환경설정 › 규제 "HS 목록 파일"(2026-12-12, 규제 탭에서 옮김, minji 허락). 규칙·저장·관리자 확인은 규제 쪽(public.ts)에 그대로 있다.
// 닫힘: 지금 목록 한 줄("HS부호 목록: 2026-09-29 파일(11,327개) · 2026-12-09 올림"). [새 파일 올리기]는 관리자에게만.
// 열림: 받는 곳 링크 → 파일 고르기(.xlsx·.csv, 20MB) → [확인](올리는 중… / 확인하는 중…) → 결과 → [저장](저장하는 중(3,000/11,327)).
// 파일은 비공개 보관함 regulation-hs-files 에 브라우저가 바로 올린다(서버는 올릴 자리만 만든다, 견적 발주서와 같은 방식).
// 올리거나 저장하는 동안은 onBusy 로 알려, 팝업(settings-button.tsx)이 닫거나 다른 탭으로 가기 전에 묻는다. 그래도 닫으면 저장을 멈추고 지금 목록은 그대로 둔다.

import { formatDate } from "@/lib/shared/date-format";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import type { RegulationHsCheck, RegulationHsInfo } from "../../regulation/_lib/public";
import {
  abortHsSaveAction,
  checkHsUploadAction,
  finishHsSaveAction,
  loadRegulationHsAction,
  saveHsChunkAction,
  startHsSaveAction,
  startHsUploadAction,
} from "../_lib/actions";

/** 팝업을 바로 닫으면 안 되는 일: 올리기·확인 / 저장 / 저장 마무리(멈출 수 없음) */
export type HsBusy = "upload" | "save" | "finish";

const BUCKET = "regulation-hs-files";
const MAX = 20 * 1024 * 1024;
const PORTAL = [
  ["HS부호(관세청_HS부호)", "https://www.data.go.kr/data/15049722/fileData.do"],
  ["표준품명(관세청_표준품명)", "https://www.data.go.kr/data/15049721/fileData.do"],
] as const;

type Step = "idle" | HsBusy;

export function RegulationHsPanel({ onBusy }: { onBusy: (busy: HsBusy | null) => void }) {
  const [info, setInfo] = useState<RegulationHsInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [check, setCheck] = useState<RegulationHsCheck | null>(null);
  const [ack, setAck] = useState(false);
  const busy = step !== "idle";
  /** 팝업이 닫혔거나 다른 탭으로 감: 하던 일을 멈춘다 */
  const stopped = useRef(false);

  async function loadInfo() {
    const r = await loadRegulationHsAction();
    if (stopped.current) return;
    if (r.ok) setInfo(r.info);
    else setLoadError(r.message);
  }

  useEffect(() => {
    stopped.current = false;
    void loadRegulationHsAction().then((r) => {
      if (stopped.current) return;
      if (r.ok) setInfo(r.info);
      else setLoadError(r.message);
    });
    return () => {
      stopped.current = true;
    };
  }, []);

  // 하는 중에 브라우저 탭을 닫으면 브라우저가 한 번 묻는다
  useEffect(() => {
    onBusy(step === "idle" ? null : step);
    if (step === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [step, onBusy]);

  function reset() {
    setCheck(null);
    setPath(null);
    setAck(false);
    setMessage("");
  }

  async function doCheck() {
    if (!file) return;
    reset();
    if (!/\.(xlsx|csv)$/i.test(file.name)) return setMessage("xlsx 또는 csv 파일을 골라 주세요.");
    if (file.size > MAX) return setMessage("파일은 20MB까지 올릴 수 있습니다.");
    setStep("upload");
    setProgress("올리는 중…");
    try {
      const start = await startHsUploadAction(file.name, file.size);
      if (!start.ok) return setMessage(start.message);
      const storage = createClient(getSupabaseUrl(), getSupabasePublishableKey(), { auth: { persistSession: false } }).storage;
      const { error } = await storage.from(BUCKET).uploadToSignedUrl(start.path, start.token, file, { contentType: file.type || "application/octet-stream" });
      if (stopped.current) return;
      if (error) return setMessage("파일을 올리지 못했습니다. 잠시 뒤 다시 해 주세요.");
      setProgress("확인하는 중…");
      const r = await checkHsUploadAction(start.path);
      if (!r.ok) return setMessage(r.message);
      setPath(start.path);
      setCheck(r.check);
    } catch {
      setMessage("파일을 올리지 못했습니다. 잠시 뒤 다시 해 주세요.");
    } finally {
      setStep("idle");
      setProgress("");
    }
  }

  async function doSave() {
    if (!file || !path || !check) return;
    setStep("save");
    setMessage("");
    let versionId: number | null = null;
    let kind: "hs_codes" | "std_names" | null = null;
    try {
      const s = await startHsSaveAction(path, file.name, ack);
      if (!s.ok) return setMessage(s.message);
      versionId = s.versionId;
      kind = s.kind;
      let done = 0;
      setProgress(`저장하는 중(0/${s.total.toLocaleString()})`);
      while (done < s.total) {
        if (stopped.current) return; // 아래 finally 가 넣던 판을 지운다
        const c = await saveHsChunkAction(path, s.kind, s.versionId, done);
        if (!c.ok) {
          versionId = null; // 서버가 이미 failed 로 바꿈
          return setMessage(c.message);
        }
        if (c.next <= done) break;
        done = c.next;
        setProgress(`저장하는 중(${done.toLocaleString()}/${s.total.toLocaleString()})`);
      }
      if (stopped.current) return;
      setStep("finish");
      setProgress("저장을 마무리하는 중…");
      const f = await finishHsSaveAction(path, s.kind, s.versionId);
      versionId = null;
      if (!f.ok) return setMessage(f.message);
      setMessage(`${check.kindLabel} 목록 ${f.rows.toLocaleString()}개를 저장했습니다.`);
      setCheck(null);
      setPath(null);
      setFile(null);
      if (input.current) input.current.value = "";
      await loadInfo();
    } catch {
      setMessage("저장하다 멈췄습니다. 지금 목록은 그대로입니다. 다시 해 주세요.");
    } finally {
      if (versionId != null && kind) await abortHsSaveAction(kind, versionId).catch(() => undefined);
      setStep("idle");
      setProgress("");
    }
  }

  const needAck = Boolean(check && (check.ourRemoved.length > 0 || check.warnings.length > 0));
  const canSave = check?.ok && !check.blocked && !check.same && (!needAck || ack);

  return (
    <section aria-label="HS 목록 파일" className="mt-2.5 rounded-lg border border-line bg-white px-4 py-2 text-body text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0">
          <b className="mr-2 font-semibold text-brand-navy">HS 목록 파일</b>
          {!info ? (
            <span className="text-muted">{loadError || "불러오는 중"}</span>
          ) : info.status.length === 0 ? (
            <span className="text-muted">저장된 목록이 없어 기본 목록을 씁니다.</span>
          ) : (
            info.status.map((s, i) => (
              <span key={s.kind} className="inline-block">
                {i > 0 && <span className="mx-1.5 text-muted">/</span>}
                {s.label} 목록: {s.sourceModified ?? "수정일 모름"} 파일({s.rowCount.toLocaleString()}개) · {formatDate(s.uploadedAt)} 올림
                {/* 올린 사람: 이메일 앞부분만(규제 hs-upload.ts loadHsListStatus), 처음 넣기 판(seed)은 null 이라 날짜만 */}
                {s.uploadedBy && ` · 올린 사람 ${s.uploadedBy}@…`}
              </span>
            ))
          )}
        </p>
        {info?.canUpload ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="rounded-md border border-brand-navy px-2.5 py-0.5 text-body font-semibold text-brand-navy hover:bg-brand-navy hover:text-white disabled:opacity-40"
          >
            {open ? "닫기" : "새 파일 올리기"}
          </button>
        ) : (
          info?.reason && <span className="text-sub text-muted">{info.reason}</span>
        )}
      </div>

      {info?.canUpload && open && (
        <div className="mt-3 space-y-3 border-t border-line-soft pt-3">
          <p className="text-body">
            받는 곳(공공데이터포털):{" "}
            {PORTAL.map(([label, url], i) => (
              <span key={url}>
                {i > 0 && " · "}
                <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-sky hover:underline">
                  {label} ↗
                </a>
              </span>
            ))}
            <span className="block text-sub text-muted">받은 xlsx 를 그대로 고르거나, 엑셀에서 &lsquo;CSV UTF-8&rsquo;로 저장한 파일을 고르세요(20MB까지).</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                reset();
              }}
              className="max-w-full text-body file:mr-2 file:rounded-md file:border file:border-line file:bg-white file:px-2.5 file:py-1 file:text-body file:font-semibold"
            />
            <button
              type="button"
              onClick={doCheck}
              disabled={!file || busy}
              className="rounded-md border border-brand-navy px-3 py-1 text-body font-semibold text-brand-navy hover:bg-canvas disabled:opacity-40"
            >
              확인
            </button>
            {progress && <span className="text-body text-muted">{progress}</span>}
          </div>
          {message && <p className="rounded-md bg-brand-sky-pale px-3 py-2 text-body text-brand-navy">{message}</p>}
          {check && <CheckResult check={check} ack={ack} setAck={setAck} />}
          {check?.ok && !check.blocked && !check.same && (
            <button
              type="button"
              onClick={doSave}
              disabled={!canSave || busy}
              className="rounded-md bg-brand-navy px-4 py-1.5 text-body font-bold text-white hover:bg-brand-navy-hover disabled:opacity-40"
            >
              저장
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** 확인 결과 표 한 줄: 왼쪽 항목(회색), 오른쪽 값(굵게) + 예시 */
function Row({ label, value, examples }: { label: string; value: string; examples?: string[] }) {
  return (
    <tr className="border-b border-line-soft align-top last:border-0">
      <th scope="row" className="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-muted">
        {label}
      </th>
      <td className="py-1.5">
        <b className="font-semibold">{value}</b>
        {examples && examples.length > 0 && <span className="block text-sub text-muted">예: {examples.join(" · ")}</span>}
      </td>
    </tr>
  );
}

function CheckResult({ check, ack, setAck }: { check: RegulationHsCheck; ack: boolean; setAck: (v: boolean) => void }) {
  if (check.blocked)
    return <p className="rounded-md border border-brand-navy px-3 py-2 text-body font-semibold text-brand-navy">저장할 수 없습니다: {check.blocked}</p>;
  if (check.same) return <p className="rounded-md bg-canvas px-3 py-2 text-body">지금 판과 같습니다. 저장할 것이 없습니다.</p>;
  const pct = check.diffPct == null ? "" : ` (${check.diffPct >= 0 ? "+" : ""}${check.diffPct}%)`;
  return (
    <div className="space-y-2">
      <table className="w-full border-collapse text-body">
        <tbody>
          <Row label="종류" value={`${check.kindLabel} 파일 · 필요한 열 있음`} />
          <Row label="줄 수" value={`지금 ${check.currentRows.toLocaleString()} → 새 파일 ${check.rows.toLocaleString()}${pct}`} />
          <Row label="새로 생김" value={`${check.added.toLocaleString()}개`} examples={check.examples.added} />
          <Row label="없어짐" value={`${check.removed.toLocaleString()}개`} examples={check.examples.removed} />
          <Row label="이름 바뀜" value={`${check.renamed.toLocaleString()}개`} examples={check.examples.renamed} />
          <Row label="원본 수정일" value={check.sourceModified ?? "포털에서 읽지 못함(비워 둠)"} />
        </tbody>
      </table>
      {check.ourRemoved.length > 0 && (
        <div className="rounded-md border border-brand-navy px-3 py-2 text-body">
          <p className="font-semibold text-brand-navy">우리 품목 번호 {check.ourRemoved.length}개가 새 파일에 없습니다.</p>
          <ul className="mt-1 list-disc pl-5">
            {check.ourRemoved.map((r) => (
              <li key={r.code} className="tabular-nums">
                {r.code} · {r.item}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sub text-muted">HS 개정으로 번호가 바뀐 경우입니다. 저장하면 그 품목에 &ldquo;HS 코드 확인 필요&rdquo;가 표시됩니다.</p>
        </div>
      )}
      {check.warnings.map((w) => (
        <p key={w} className="rounded-md border border-brand-navy px-3 py-2 text-body font-semibold text-brand-navy">
          주의: {w}
        </p>
      ))}
      {(check.ourRemoved.length > 0 || check.warnings.length > 0) && (
        <label className="inline-flex items-center gap-1.5 text-body font-semibold">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          확인했습니다
        </label>
      )}
    </div>
  );
}
