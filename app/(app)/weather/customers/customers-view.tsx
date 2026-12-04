"use client";

import { useState } from "react";
import { KIND_NAME, KINDS, type RecipientKind } from "@/lib/weather/types";
import { SampleToggle } from "../status-bar";
import { useWeather } from "../store";

/** 한 페이지에 보이는 거래처 수 */
const PER = 10;

/** 거래처 목록: 거래처 이름 · 팩스 번호 · 사무실 번호 · 휴대전화 번호 · 지역 · 주소 (읽기 전용. 고치기는 '수신처 보기'에서) */
export function CustomersView() {
  const W = useWeather();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<RecipientKind | "all">("all");
  const [page, setPage] = useState(1);

  const key = q.trim().replace(/\s/g, "").toLowerCase();
  const digits = q.replace(/\D/g, "");
  const list = W.recipients
    .filter((r) => kind === "all" || r.kind === kind)
    .filter((r) => {
      if (!key) return true;
      const text = [r.name, r.sido, r.sigungu, r.detailAddress ?? ""].join("").replace(/\s/g, "").toLowerCase();
      const nums = [r.fax, r.office, r.mobile].map((x) => (x ?? "").replace(/\D/g, "")).join(" ");
      return text.includes(key) || (digits.length >= 3 && nums.includes(digits));
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const pages = Math.max(1, Math.ceil(list.length / PER)),
    pg = Math.min(page, pages);
  const view = list.slice((pg - 1) * PER, pg * PER);
  const cnt = (k: RecipientKind | "all") => W.recipients.filter((r) => k === "all" || r.kind === k).length;
  const region = (sido: string, sigungu: string) => [sido, sigungu].filter(Boolean).join(" ") || "지역 미정";

  return (
    <section>
      <div className="pagehead">
        <div>
          <h1>거래처 목록</h1>
        </div>
        <div className="head-actions">
          <SampleToggle />
        </div>
      </div>
      <div className="card">
        <div className="card-b" style={{ paddingTop: 20 }}>
          <div className="htools">
            <div className="seg">
              {(["all", ...KINDS] as const).map((k) => (
                <button
                  key={k}
                  className={kind === k ? "on" : ""}
                  onClick={() => {
                    setKind(k);
                    setPage(1);
                  }}
                >
                  {k === "all" ? "전체" : KIND_NAME[k]} <span className="tc">{cnt(k)}</span>
                </button>
              ))}
            </div>
            <label className="search" style={{ flex: "0 1 360px" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#97A3B3" strokeWidth="2.2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="거래처 이름, 지역, 주소 또는 번호 검색"
              />
            </label>
          </div>
          <div className="hist-wrap">
            <table className="hist">
              <thead>
                <tr>
                  <th>거래처 이름</th>
                  <th style={{ width: 150 }}>팩스 번호</th>
                  <th style={{ width: 150 }}>사무실 번호</th>
                  <th style={{ width: 150 }}>휴대전화 번호</th>
                  <th style={{ width: 160 }}>지역</th>
                  <th>주소</th>
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.name}</b>
                    </td>
                    <td>{r.fax ?? "—"}</td>
                    <td>{r.office ?? "—"}</td>
                    <td>{r.mobile ?? "—"}</td>
                    <td>{region(r.sido, r.sigungu)}</td>
                    <td>{r.detailAddress ?? "—"}</td>
                  </tr>
                ))}
                {!view.length && (
                  <tr>
                    <td colSpan={6} className="empty" style={{ textAlign: "center", padding: 28 }}>
                      {q ? "찾는 거래처가 없습니다." : "거래처가 없습니다."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hpager">
            <span>
              거래처 {list.length}곳 중 {list.length ? (pg - 1) * PER + 1 : 0}–{Math.min(list.length, pg * PER)}
            </span>
            <div>
              <button className="pg" disabled={pg <= 1} onClick={() => setPage(pg - 1)}>
                ‹
              </button>
              {Array.from({ length: pages }, (_, i) => i + 1)
                .filter((i) => i === 1 || i === pages || Math.abs(i - pg) <= 2)
                .map((i, idx, arr) => (
                  <span key={i}>
                    {idx > 0 && i - arr[idx - 1] > 1 && <span className="mut2"> … </span>}
                    <button className={`pg ${i === pg ? "on" : ""}`} onClick={() => setPage(i)}>
                      {i}
                    </button>
                  </span>
                ))}
              <button className="pg" disabled={pg >= pages} onClick={() => setPage(pg + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
