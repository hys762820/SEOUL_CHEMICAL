"use client";

// 현재 적용 규제 탭 "HS 목록 파일" 접힌 칸(2026-12-09, 76-2b단계). 서버 동작은 _lib/hs-upload-actions.ts, 규칙은 _lib/hs-upload.ts.
// 닫힘: 지금 판 한 줄("HS부호 목록: 2026-09-29 파일(11,327개) · 12/9 올림 · 올린 사람 홍길동@…", 처음 넣기 판은 날짜까지만), 관리자에게만 [새 파일 올리기].
// 열림: 받는 곳 링크 → 파일 고르기(.xlsx·.csv, 20MB) → [확인](올리는 중… / 확인하는 중…) → 결과 → [저장](저장하는 중(3,000/11,327)).
// 파일은 비공개 보관함 regulation-hs-files 에 브라우저가 바로 올린다(서버는 올릴 자리만 만든다, 견적 발주서와 같은 방식).

import { createClient } from "@supabase/supabase-js";
import { useRef, useState } from "react";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import {
  abortHsSaveAction,
  checkHsUploadAction,
  finishHsSaveAction,
  saveHsChunkAction,
  startHsSaveAction,
  startHsUploadAction,
} from "../_lib/hs-upload-actions";
import type { HsCheck, HsListStatus } from "../_lib/hs-upload";

const BUCKET = "regulation-hs-files";
const MAX = 20 * 1024 * 1024;
const PORTAL = [
  ["HS부호(관세청_HS부호)", "https://www.data.go.kr/data/15049722/fileData.do"],
  ["표준품명(관세청_표준품명)", "https://www.data.go.kr/data/15049721/fileData.do"],
] as const;

const md = (iso: string) => {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
};

type Step = "idle" | "upload" | "check" | "save";

export function HsUploadPanel({ status, canUpload, reason }: { status: HsListStatus[]; canUpload: boolean; reason: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [check, setCheck] = useState<HsCheck | null>(null);
  const [ack, setAck] = useState(false);
  const busy = step !== "idle";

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
      if (error) return setMessage("파일을 올리지 못했습니다. 잠시 뒤 다시 해 주세요.");
      setStep("check");
      setProgress("확인하는 중…");
      const r = await checkHsUploadAction(start.path);
      if (!r.ok) return setMessage(r.message);
      setPath(start.path);
      setCheck(r.check);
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
        const c = await saveHsChunkAction(path, s.kind, s.versionId, done);
        if (!c.ok) {
          versionId = null; // 서버가 이미 failed 로 바꿈
          return setMessage(c.message);
        }
        if (c.next <= done) break;
        done = c.next;
        setProgress(`저장하는 중(${done.toLocaleString()}/${s.total.toLocaleString()})`);
      }
      const f = await finishHsSaveAction(path, s.kind, s.versionId);
      versionId = null;
      if (!f.ok) return setMessage(f.message);
      setMessage(`${check.kindLabel} 목록 ${f.rows.toLocaleString()}개를 저장했습니다.`);
      setCheck(null);
      setPath(null);
      setFile(null);
      if (input.current) input.current.value = "";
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
    <section className="mb-4 rounded-md border border-line bg-white px-4 py-3 text-[13.5px] text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0">
          <b className="mr-2 font-semibold text-brand-navy">HS 목록 파일</b>
          {status.length === 0 ? (
            <span className="text-muted">저장된 목록이 없어 기본 목록을 씁니다.</span>
          ) : (
            status.map((s, i) => (
              <span key={s.kind} className="whitespace-nowrap">
                {i > 0 && <span className="mx-1.5 text-muted">/</span>}
                {s.label} 목록: {s.sourceModified ?? "수정일 모름"} 파일({s.rowCount.toLocaleString()}개) · {md(s.uploadedAt)} 올림
                {/* 올린 사람: 이메일 앞부분만(hs-upload.ts loadHsListStatus), 처음 넣기 판(seed)은 null 이라 날짜만 */}
                {s.uploadedBy && ` · 올린 사람 ${s.uploadedBy}@…`}
              </span>
            ))
          )}
        </p>
        {canUpload ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="rounded-md border border-brand-navy px-2.5 py-1 text-[13px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
          >
            {open ? "닫기" : "새 파일 올리기"}
          </button>
        ) : (
          reason && <span className="text-[12.5px] text-muted">{reason}</span>
        )}
      </div>

      {canUpload && open && (
        <div className="mt-3 space-y-3 border-t border-line-soft pt-3">
          <p className="text-[13px]">
            받는 곳(공공데이터포털):{" "}
            {PORTAL.map(([label, url], i) => (
              <span key={url}>
                {i > 0 && " · "}
                <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-sky hover:underline">
                  {label} ↗
                </a>
              </span>
            ))}
            <span className="block text-[12.5px] text-muted">받은 xlsx 를 그대로 고르거나, 엑셀에서 &lsquo;CSV UTF-8&rsquo;로 저장한 파일을 고르세요(20MB까지).</span>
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
              className="max-w-full text-[13px] file:mr-2 file:rounded-md file:border file:border-line file:bg-white file:px-2.5 file:py-1 file:text-[13px] file:font-semibold"
            />
            <button
              type="button"
              onClick={doCheck}
              disabled={!file || busy}
              className="rounded-md border border-brand-navy px-3 py-1 text-[13px] font-semibold text-brand-navy hover:bg-canvas disabled:opacity-40"
            >
              확인
            </button>
            {progress && <span className="text-[13px] text-muted">{progress}</span>}
          </div>
          {message && <p className="rounded-md bg-brand-sky-pale px-3 py-2 text-[13px] text-brand-navy">{message}</p>}
          {check && <CheckResult check={check} ack={ack} setAck={setAck} />}
          {check?.ok && !check.blocked && !check.same && (
            <button
              type="button"
              onClick={doSave}
              disabled={!canSave || busy}
              className="rounded-md bg-brand-navy px-4 py-1.5 text-[13.5px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-40"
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
        {examples && examples.length > 0 && <span className="block text-[12.5px] text-muted">예: {examples.join(" · ")}</span>}
      </td>
    </tr>
  );
}

function CheckResult({ check, ack, setAck }: { check: HsCheck; ack: boolean; setAck: (v: boolean) => void }) {
  if (check.blocked)
    return <p className="rounded-md border border-brand-navy px-3 py-2 text-[13px] font-semibold text-brand-navy">저장할 수 없습니다: {check.blocked}</p>;
  if (check.same) return <p className="rounded-md bg-canvas px-3 py-2 text-[13px]">지금 판과 같습니다. 저장할 것이 없습니다.</p>;
  const pct = check.diffPct == null ? "" : ` (${check.diffPct >= 0 ? "+" : ""}${check.diffPct}%)`;
  return (
    <div className="space-y-2">
      <table className="w-full border-collapse text-[13px]">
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
        <div className="rounded-md border border-brand-navy px-3 py-2 text-[13px]">
          <p className="font-semibold text-brand-navy">우리 품목 번호 {check.ourRemoved.length}개가 새 파일에 없습니다.</p>
          <ul className="mt-1 list-disc pl-5">
            {check.ourRemoved.map((r) => (
              <li key={r.code} className="tabular-nums">
                {r.code} · {r.item}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[12.5px] text-muted">HS 개정으로 번호가 바뀐 경우입니다. 저장하면 그 품목에 &ldquo;HS 코드 확인 필요&rdquo;가 표시됩니다.</p>
        </div>
      )}
      {check.warnings.map((w) => (
        <p key={w} className="rounded-md border border-brand-navy px-3 py-2 text-[13px] font-semibold text-brand-navy">
          주의: {w}
        </p>
      ))}
      {(check.ourRemoved.length > 0 || check.warnings.length > 0) && (
        <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          확인했습니다
        </label>
      )}
    </div>
  );
}
