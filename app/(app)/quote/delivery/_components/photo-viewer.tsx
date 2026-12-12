"use client";

// 도착지 사진 보기 (관리자 모드 · 배송 완료). '📷 2장' 버튼을 누르면 크게 띄운다. 사진 주소는 1시간만 쓰는 주소.

import { useEffect, useState } from "react";
import { loadStopPhotos } from "../link-actions";
import { hhmm } from "../_lib/driver-core";

/** 사진 작은 그림 (2장까지, 더 있으면 세 번째 자리에 '더보기 +n'). 누르면 크게. 0장이면 '사진 없음' (이유가 있으면 같이) */
export function PhotoButton({
  token,
  seq,
  apt,
  count,
  noPhotoReason,
  quiet,
}: {
  token: string;
  seq: number;
  apt: string;
  count: number;
  noPhotoReason?: string | null;
  /** 사진이 없을 때 빨강 대신 회색 '없음' (배차 이력처럼 줄이 많은 표) */
  quiet?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  // 사진 수가 바뀌면 다시 읽는다. 주소는 1시간만 쓰므로 45분마다 새로
  useEffect(() => {
    if (!count) return;
    let alive = true;
    const load = () =>
      loadStopPhotos(token, seq)
        .then((r) => alive && r.ok && setUrls(r.photos.map((p) => p.url)))
        .catch(() => {});
    void load();
    const id = setInterval(load, 45 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [token, seq, count]);
  if (!count)
    return quiet ? (
      <span className="text-body text-faint" title={noPhotoReason ?? "사진 없음"}>
        없음
      </span>
    ) : (
      // 한 줄로 (칸이 좁으면 … 로 줄이고 마우스를 올리면 다 보임)
      <span className="block max-w-full truncate text-body font-semibold whitespace-nowrap text-red-700" title={noPhotoReason ? `사진 없음 · ${noPhotoReason}` : undefined}>
        사진 없음{noPhotoReason ? ` · ${noPhotoReason}` : ""}
      </span>
    );
  return (
    <>
      <span className="flex items-center gap-1">
        {urls.length === 0 ? (
          <button type="button" onClick={() => setOpen(0)} className="cursor-pointer rounded-md border border-[#9fd8b4] bg-[#f3fbf6] px-2.5 py-1 text-body font-bold text-[#1e7a3c]">
            사진 {count}장
          </button>
        ) : (
          urls.slice(0, 2).map((u, i) => (
            <button key={u} type="button" onClick={() => setOpen(i)} className="cursor-pointer overflow-hidden rounded-md border border-line hover:ring-2 hover:ring-brand-sky" title={`${apt} 사진 ${i + 1} · 누르면 크게`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 1시간만 쓰는 비공개 사진 주소 */}
              <img src={u} alt={`${apt} 사진 ${i + 1}`} className="block size-12 object-cover" />
            </button>
          ))
        )}
        {urls.length > 2 && (
          <button
            type="button"
            onClick={() => setOpen(2)}
            className="flex size-12 cursor-pointer flex-col items-center justify-center rounded-md border border-line bg-canvas text-sub leading-tight font-bold text-muted hover:ring-2 hover:ring-brand-sky"
            title="나머지 사진 보기"
          >
            더보기
            <span className="text-body text-ink">+{urls.length - 2}</span>
          </button>
        )}
      </span>
      {open != null && <PhotoViewer token={token} seq={seq} apt={apt} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function PhotoViewer({ token, seq, apt, start = 0, onClose }: { token: string; seq: number; apt: string; start?: number; onClose: () => void }) {
  const [photos, setPhotos] = useState<{ url: string; at: number; kind: string; lines: string[] }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(start);
  useEffect(() => {
    let alive = true;
    loadStopPhotos(token, seq)
      .then((r) => alive && (r.ok ? setPhotos(r.photos) : setError(r.error)))
      .catch(() => alive && setError("사진을 읽지 못했습니다"));
    return () => {
      alive = false;
    };
  }, [token, seq]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => x + 1);
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const n = photos?.length ?? 0;
  const k = n ? Math.min(i, n - 1) : 0;
  const p = photos?.[k];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`${apt} 사진`}>
      <div className="flex max-h-full w-full max-w-[900px] flex-col gap-2" onClick={(e) => e.stopPropagation()}>
        {/* 제목은 사진 바로 위 가운데, 닫기는 오른쪽 */}
        <div className="relative flex min-h-[32px] items-center justify-center px-20 text-center text-white">
          <p className="m-0">
            <b className="text-card">{apt}</b>
            {p && (
              <span className="ml-2 text-body opacity-80">
                {k + 1} / {n} · {hhmm(p.at)} {p.kind === "arrive" ? "도착 사진" : p.kind === "weigh" ? "계근표 사진" : "추가 사진"}
              </span>
            )}
          </p>
          <button type="button" onClick={onClose} className="absolute right-0 cursor-pointer rounded-md bg-white/15 px-3 py-1 text-body font-semibold hover:bg-white/25">
            닫기
          </button>
        </div>
        {error ? (
          <p className="text-white">{error}</p>
        ) : !photos ? (
          <p className="text-white">불러오는 중…</p>
        ) : (
          <div className="relative flex min-h-0 items-center justify-center">
            {/* 어디 · 언제 글자는 사진 위에 띄우기만 한다 (사진 파일에는 없음 → 내려받으면 사진만) */}
            <div className="relative max-w-full">
              {/* eslint-disable-next-line @next/next/no-img-element -- 1시간만 쓰는 비공개 사진 주소라 이미지 최적화를 거치지 않는다 */}
              <img src={p!.url} alt={`${apt} 사진 ${k + 1}`} className="block max-h-[80vh] max-w-full rounded-lg object-contain" />
              {p!.lines.length > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/55 px-3 py-2 text-white select-none">
                  {p!.lines.map((t, j) => (
                    <p key={j} className={`m-0 truncate ${j === 0 ? "text-card font-bold" : "text-body"}`}>
                      {t}
                    </p>
                  ))}
                </div>
              )}
            </div>
            {n > 1 && (
              <>
                <button type="button" disabled={k === 0} onClick={() => setI(k - 1)} className="absolute left-2 cursor-pointer rounded-full bg-black/50 px-4 py-3 text-[22px] text-white disabled:opacity-30" aria-label="앞 사진">
                  ‹
                </button>
                <button type="button" disabled={k === n - 1} onClick={() => setI(k + 1)} className="absolute right-2 cursor-pointer rounded-full bg-black/50 px-4 py-3 text-[22px] text-white disabled:opacity-30" aria-label="다음 사진">
                  ›
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
