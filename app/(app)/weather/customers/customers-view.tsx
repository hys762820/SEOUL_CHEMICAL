"use client";

import { useState } from "react";
import { KIND_NAME, KINDS, type RecipientKind } from "@/lib/weather/types";
import { SampleToggle } from "../status-bar";
import { useWeather } from "../store";
import { Pager } from "../pager";
import { CustomerEdit } from "./customer-edit";

/** 한 페이지에 보이는 거래처 수 */
const PER = 10;

/** 거래처 목록: 거래처 이름 · 팩스 번호 · 사무실 번호 · 휴대전화 번호 · 지역 · 주소 · 이메일. '수정'을 누르고 거래처 줄을 누르면 정보를 고친다 */
export function CustomersView() {
  const W = useWeather();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<RecipientKind | "all">("all");
  const [page, setPage] = useState(1);
  const [editMode, setEditMode] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const editing = editId ? W.recipients.find((x) => x.id === editId) : undefined;

  const key = q.trim().replace(/\s/g, "").toLowerCase();
  const digits = q.replace(/\D/g, "");
  const list = W.recipients
    .filter((r) => kind === "all" || r.kind === kind)
    .filter((r) => {
      if (!key) return true;
      const text = [r.name, r.sido, r.sigungu, r.detailAddress ?? "", r.email ?? ""].join("").replace(/\s/g, "").toLowerCase();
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
            {/* '수정' 버튼과 작게 줄인 검색을 오른쪽에 붙여 둔다 */}
            <div className="cus-tools">
              <button
                type="button"
                className={`btn btn-ghost cus-edit ${editMode ? "on" : ""}`}
                disabled={W.readOnly}
                aria-pressed={editMode}
                title={editMode ? "수정 끝내기" : "누른 뒤 고칠 거래처 줄을 누르세요"}
                onClick={() => setEditMode((m) => !m)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                </svg>
                수정
              </button>
              <label className="search cus-search">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-faint)" strokeWidth="2.2" strokeLinecap="round">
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
          </div>
          <div className={`hist-wrap ${editMode ? "cus-editing" : ""}`}>
            <table className="hist">
              <thead>
                <tr>
                  <th>거래처 이름</th>
                  <th style={{ width: 150 }}>팩스 번호</th>
                  <th style={{ width: 150 }}>사무실 번호</th>
                  <th style={{ width: 150 }}>휴대전화 번호</th>
                  <th style={{ width: 160 }}>지역</th>
                  <th>주소</th>
                  <th style={{ width: 200 }}>이메일</th>
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.id} onClick={editMode ? () => setEditId(r.id) : undefined} title={editMode ? "눌러서 이 거래처 정보 수정" : undefined}>
                    <td>
                      <b>{r.name}</b>
                    </td>
                    <td>{r.fax ?? "—"}</td>
                    <td>{r.office ?? "—"}</td>
                    <td>{r.mobile ?? "—"}</td>
                    <td>{region(r.sido, r.sigungu)}</td>
                    <td>{r.detailAddress ?? "—"}</td>
                    <td>{r.email ?? "—"}</td>
                  </tr>
                ))}
                {!view.length && (
                  <tr>
                    <td colSpan={7} className="empty" style={{ textAlign: "center", padding: 28 }}>
                      {q ? "찾는 거래처가 없습니다." : "거래처가 없습니다."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager page={pg} pages={pages} onPage={setPage} />
          {editing && <CustomerEdit key={editing.id} r={editing} onClose={() => setEditId(null)} />}
        </div>
      </div>
    </section>
  );
}
