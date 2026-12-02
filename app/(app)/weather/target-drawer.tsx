"use client";

import { useEffect, useState } from "react";
import { regionInfo, warnName } from "@/lib/weather/engine";
import { fmt, lvText } from "@/lib/weather/forecast";
import { sigunguChoices } from "@/lib/weather/recipient-import";
import { defaultSigOn, hasContact, inBundle, issues, sigMatch } from "@/lib/weather/recipients";
import { TYPE_LABEL, type Recipient, type RecipientKind, type RecipientType } from "@/lib/weather/types";
import { useWeather, type DrawerFilter } from "./store";

const FILTERS: [DrawerFilter, string][] = [
  ["all", "전체"],
  ["check", "확인 필요"],
];
const TABS: RecipientType[] = ["apt", "gov", "etc"];

/** 발송 대상 상세 = 지역 필터: 묶음(유형·시·도) 안에서 시·군·구와 수신처를 켜고 끈다. 수신처 번호·분류·지역도 여기서 고친다 */
export function TargetDrawer() {
  const W = useWeather();
  const dw = W.drawer;
  const r = W.byKey[dw.k];
  const tab = dw.kind;
  // 기타는 아파트 묶음에 함께 든다: 아파트 탭에는 기타도 보이고, 기타 탭은 같은 아파트 묶음 안의 기타만 모아 본다
  const bundle: RecipientKind = tab === "etc" ? "apt" : tab;
  const isEtc = tab === "etc";
  const on = W.sigOnOf(r.k, bundle),
    def = defaultSigOn(r.agg, W.rules, W.win),
    unitOff = W.unitOffOf(r.k, bundle),
    t = W.target(r.k, bundle);
  const [edit, setEdit] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // 서랍이 열려 있는 동안 뒤 화면이 스크롤되지 않게 한다.
  useEffect(() => {
    if (!dw.open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [dw.open]);

  // 이 시·도 · 이 유형 수신처 (기타 포함) + 시·도를 모르는 '지역 미정' 수신처
  const inTab = (x: Recipient) => (isEtc ? x.kind === "etc" : inBundle(x, bundle));
  const inRegion = W.recipients.filter((x) => x.regionKey === r.k && inTab(x));
  const noRegion = W.recipients.filter((x) => !x.regionKey && inTab(x));
  const sigNames = new Set(r.agg.sigs.map((s) => s.name));
  const citySigs = [...new Set(inRegion.filter((x) => x.sigungu && !sigNames.has(x.sigungu)).map((x) => x.sigungu))];
  const unplaced = inRegion.filter((x) => !x.sigungu);

  const q = dw.q.trim().toLowerCase();
  const matchU = (u: Recipient) => {
    if (dw.f === "check" && !issues(u).some((i) => i !== "팩스 없음")) return false;
    if (q && !u.sigungu.toLowerCase().includes(q) && !u.id.toLowerCase().includes(q) && !u.name.toLowerCase().includes(q)) return false;
    return true;
  };
  const all = [...inRegion, ...noRegion];
  const cnt: Record<DrawerFilter, number> = {
    all: r.agg.sigs.length,
    check: all.filter((x) => issues(x).some((i) => i !== "팩스 없음")).length,
  };
  const included = (u: Recipient) => sigMatch(u.sigungu, on) && !u.optout && !unitOff.has(u.id) && hasContact(u);

  const unitRow = (u: Recipient, canToggle: boolean) => {
    const inc = included(u);
    const bad = issues(u);
    return (
      <div key={u.id}>
        <div className={`unit ${inc ? "" : "off"}`}>
          <button
            className={`chk ${inc ? "on" : ""}`}
            disabled={!canToggle || u.optout || !hasContact(u) || W.readOnly}
            aria-label={`${u.id} 포함`}
            onClick={() => W.toggleUnit(r.k, bundle, u.id)}
          />
          <div className="uc">
            <b>{u.name}</b>
            <small>
              {[u.fax && "팩스", u.mobile && "휴대폰", u.email && "메일"].filter(Boolean).join(" · ") || "연락처 없음"}
              {u.lastOrderDate && ` · 최근 거래 ${u.lastOrderDate}`}
            </small>
            <span className="ubadges">
              {bad.map((b) => (
                <em key={b} className={`ub ${b === "팩스 없음" ? "ub-soft" : ""}`}>
                  {b}
                </em>
              ))}
              {!isEtc && u.kind === "etc" && <em className="ub ub-soft">기타</em>}
              {u.typeSource === "manual" && <em className="ub ub-man">분류 수동</em>}
            </span>
          </div>
          <span className="ufax">{u.fax ?? u.mobile ?? u.email ?? "—"}</span>
          <span className={`ulast ${u.optout ? "u-fail" : "u-ok"}`}>{u.optout ? "수신거부" : "수신 동의"}</span>
          <button className="mini" onClick={() => setEdit(edit === u.id ? null : u.id)} title="번호·분류·지역 보기와 고치기">
            {edit === u.id ? "닫기" : "정보"}
          </button>
        </div>
        {edit === u.id && <UnitEdit u={u} />}
      </div>
    );
  };

  let shown = 0;
  const group = (key: string, title: React.ReactNode, sub: React.ReactNode, us: Recipient[], right: React.ReactNode, canToggle: boolean) => {
    const list = us.filter(matchU);
    if (!list.length && (dw.f === "check" || q)) return null;
    shown++;
    const open = dw.exp.has(key) || !!q || dw.f === "check";
    const lim = dw.more[key] || 25;
    return (
      <div key={key} className={`dist ${open ? "open" : ""}`}>
        <div
          className="dist-h"
          onClick={() => {
            const exp = new Set(dw.exp);
            if (exp.has(key)) exp.delete(key);
            else exp.add(key);
            W.setDrawer({ ...dw, exp });
          }}
        >
          <span className="chev">›</span>
          <div className="dn">
            <b>{title}</b>
            <small>{sub}</small>
          </div>
          {right}
        </div>
        {open && (
          <>
            {list.slice(0, lim).map((u) => unitRow(u, canToggle))}
            {list.length > lim && (
              <button className="more" onClick={() => W.setDrawer({ ...dw, more: { ...dw.more, [key]: lim + 100 } })}>
                {fmt(list.length - lim)}곳 더 보기
              </button>
            )}
            {!list.length && (
              <div className="unit">
                <span />
                <span className="empty">조건에 맞는 곳이 없습니다</span>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const sigGroups = r.agg.sigs.map((s) => {
    const isOn = on.has(s.name);
    const us = inRegion.filter((x) => x.sigungu === s.name);
    if (isEtc && !us.length) return null;
    const inf = regionInfo(s.cells, W.win, W.rules, s.warn);
    const sendN = us.filter(included).length;
    return group(
      s.name,
      s.name,
      <>
        {TYPE_LABEL[tab]} {fmt(us.length)}곳 · 격자 {s.area.nx},{s.area.ny}
        {def.has(s.name) ? "" : " · 예보 해당 없음"}
      </>,
      us,
      isEtc ? (
        <span className="dcnt">
          발송 <b>{fmt(sendN)}</b>/{fmt(us.length)}
        </span>
      ) : (
        <>
          <span className={`badge b${inf.max}`}>
            {s.warn?.status === "on" ? warnName(s.warn) : lvText(inf.max, W.rules)}
            {inf.max < 3 && inf.maxP ? ` ${inf.maxP}%` : ""}
            {s.warnEstimated && <span className="sig-est">추정</span>}
          </span>
          <span className="dcnt">
            발송 <b>{fmt(sendN)}</b>/{fmt(us.length)}
          </span>
          <button
            className={`switch ${isOn ? "on" : ""}`}
            aria-label={`${s.name} 포함`}
            disabled={W.readOnly}
            onClick={(e) => {
              e.stopPropagation();
              W.toggleSig(r.k, bundle, s.name, !isOn);
              W.toast(`${s.name} ${isOn ? "제외" : "포함"} — 이 묶음 대상에 반영했습니다`);
            }}
          />
        </>
      ),
      true,
    );
  });
  // 구가 있는 시를 시 단위로만 적은 수신처 ('수원시'): 그 시의 구가 하나라도 켜져 있으면 포함
  const cityGroups = citySigs.map((c) => {
    const us = inRegion.filter((x) => x.sigungu === c);
    return group(
      `city:${c}`,
      `${c} (구 미정)`,
      <>
        시 단위로만 정한 곳 {fmt(us.length)}곳 · {c}의 구가 하나라도 켜져 있으면 포함
      </>,
      us,
      <span className="dcnt">
        발송 <b>{fmt(us.filter(included).length)}</b>/{fmt(us.length)}
      </span>,
      true,
    );
  });
  const extraGroups = [
    unplaced.length
      ? group(
          "unplaced",
          "지역 확인 필요",
          <>
            {r.n}인 것만 알고 시·군·구를 모르는 곳 {fmt(unplaced.length)}곳 · ‘정보’에서 시·군·구를 고르면 발송 대상이 됩니다
          </>,
          unplaced,
          <span className="dcnt">발송 0</span>,
          false,
        )
      : null,
    noRegion.length
      ? group("noregion", "지역 미정 (모든 시·도)", <>시·도를 모르는 곳 {fmt(noRegion.length)}곳 · 화면에서 직접 고르세요</>, noRegion, <span className="dcnt">발송 0</span>, false)
      : null,
  ];

  return (
    <>
      <div className={`dw-scrim ${dw.open ? "open" : ""}`} onClick={W.closeDrawer} />
      <aside className={`drawer ${dw.open ? "open" : ""}`} id="drawer" aria-label="발송 대상 상세" inert={!dw.open} onKeyDown={(e) => e.key === "Escape" && W.closeDrawer()}>
        <div className="dw-h">
          <div className="dw-top">
            <div>
              <div className="crumb">
                발송 대상 · 시·군·구 {r.agg.sigs.length}곳 · {r.info.ev ? W.cal.periodText(r.info.ev) + " 강설" : "발송 준비 예보 없음"}
              </div>
              <h3>
                <select
                  value={r.k}
                  onChange={(e) => {
                    W.setDrawer({
                      ...dw,
                      k: e.target.value,
                      exp: new Set(),
                      more: {},
                    });
                    W.select(e.target.value);
                  }}
                >
                  {W.regions.map((x) => (
                    <option key={x.k} value={x.k}>
                      {x.n}
                    </option>
                  ))}
                </select>
                <span className={`badge b${r.info.max}`}>{lvText(r.info.max, W.rules)}</span>
              </h3>
            </div>
            <button className="x" aria-label="닫기" onClick={W.closeDrawer}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="seg" style={{ alignSelf: "flex-start" }}>
            {TABS.map((k) => (
              <button key={k} className={tab === k ? "on" : ""} onClick={() => W.setDrawer({ ...dw, kind: k, exp: new Set(), more: {} })}>
                {k === "gov" ? "관공서" : k === "apt" ? "아파트(+기타)" : TYPE_LABEL[k]} ·{" "}
                {fmt(W.recipients.filter((x) => x.regionKey === r.k && (k === "etc" ? x.kind === "etc" : inBundle(x, k))).length)}
              </button>
            ))}
          </div>
          <label className="search">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#97A3B3" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input value={dw.q} onChange={(e) => W.setDrawer({ ...dw, q: e.target.value })} placeholder="시·군·구, 수신처 이름 또는 번호(A-0123) 검색" />
          </label>
          <div className="chips">
            {FILTERS.map(([k, l]) => (
              <button key={k} className={`chip ${dw.f === k ? "on" : ""}`} onClick={() => W.setDrawer({ ...dw, f: k })}>
                {l}
                <em>{fmt(cnt[k])}</em>
              </button>
            ))}
          </div>
        </div>
        <div className="dw-body">
          {isEtc ? (
            <div className="info">
              <b>기타</b>(회사·상점 등)는 <b>아파트 묶음에 함께</b> 들어 아파트와 같은 승인·같은 안내문으로 받습니다. 시·군·구가 정해진 곳만 보내고, 시·군·구 켜고 끄기는 ‘아파트’
              탭에서 합니다. 여기서는 기타만 모아 보고 개별로 빼거나 넣을 수 있습니다.
            </div>
          ) : (
            <>
              <div className="dsum">
                <div>
                  <small>발송 대상</small>
                  <b style={{ color: "var(--blue)" }}>{fmt(t.list.length)}</b>
                </div>
                <div>
                  <small>포함 시·군·구</small>
                  <b>
                    {fmt(on.size)}/{fmt(r.agg.sigs.length)}
                  </b>
                </div>
                <div>
                  <small>수신거부 제외</small>
                  <b>{fmt(t.optout)}</b>
                </div>
                <div>
                  <small>개별 제외 · 연락처 없음</small>
                  <b>
                    {fmt(t.excluded)} · {fmt(t.noContact)}
                  </b>
                </div>
              </div>
              <div className="info">
                처음에는 <b>예보·특보에 해당하는 시·군·구만</b> 켜져 있습니다. 켜고 끈 내용은 이번 발표({W.F.issuedLabel}) 동안 모든 직원에게 같게 보이고, 승인 창과 발송 이력에
                포함한 시·군·구 목록이 남습니다. 팩스가 없는 곳은 목록에는 있지만 발송 대상 수에서 빠집니다. ‘추정’은 특보구역 이름만으로 시·군·구를 확정하지 못해 시·도 단위 특보를
                붙인 곳입니다.
              </div>
            </>
          )}
          {adding ? <AddForm k={r.k} onDone={() => setAdding(false)} /> : null}
          {extraGroups}
          {sigGroups}
          {cityGroups}
          {!shown && (
            <div className="info" style={{ textAlign: "center", padding: 24 }}>
              조건에 맞는 {isEtc ? "수신처" : "시·군·구"}가 없습니다
            </div>
          )}
        </div>
        <div className="dw-f">
          <span>
            {W.data.recipientSource === "sample"
              ? "수신처는 가명 샘플입니다 (아파트 A-0001 · 관공서 G-001 · 기타 E-001 · 가짜 번호)."
              : "견적 접수 자료에서 가져온 수신처입니다. 번호·분류·지역을 고치면 모든 직원 화면에 같게 보입니다."}
          </span>
          <span style={{ display: "flex", gap: 6 }}>
            <button className="btn btn-ghost" style={{ height: 32, fontSize: 12.5 }} disabled={W.readOnly} onClick={() => setAdding((a) => !a)}>
              {adding ? "추가 닫기" : "수신처 추가"}
            </button>
            {!isEtc && (
              <button
                className="btn btn-ghost"
                style={{ height: 32, fontSize: 12.5 }}
                disabled={W.readOnly}
                onClick={() => {
                  W.resetFilter(r.k, bundle);
                  W.toast(`${TYPE_LABEL[bundle]} · ${r.n} 대상 조정을 처음 상태로 되돌렸습니다`);
                }}
              >
                처음 상태로
              </button>
            )}
          </span>
        </div>
      </aside>
    </>
  );
}

/** 수신처 정보: 번호 후보 고르기 · 분류 바꾸기 · 지역 정하기 · 수신거부 */
function UnitEdit({ u }: { u: Recipient }) {
  const W = useWeather();
  const [regionKey, setRegionKey] = useState(u.regionKey || W.drawer.k);
  const [sig, setSig] = useState("");
  const ro = W.readOnly;
  const pick = (label: string, cands: string[], selected: string | null, field: "faxSelected" | "officeSelected") =>
    cands.length > 1 ? (
      <label className="ue-f">
        <span>{label}</span>
        <select value={selected ?? ""} disabled={ro} onChange={(e) => W.editRecipient(u.id, { [field]: e.target.value || null })}>
          <option value="">고르지 않음 (최근 번호 {cands[0]} 사용)</option>
          {cands.map((c, i) => (
            <option key={c} value={c}>
              {c}
              {i === 0 ? " · 최근" : ""}
            </option>
          ))}
        </select>
      </label>
    ) : (
      <label className="ue-f">
        <span>{label}</span>
        <b className="ufax">{cands[0] ?? "없음"}</b>
      </label>
    );
  return (
    <div className="uedit">
      {pick("팩스", u.faxCandidates, u.faxSelected, "faxSelected")}
      {pick("사무실번호", u.officeCandidates, u.officeSelected, "officeSelected")}
      <label className="ue-f">
        <span>분류</span>
        <select value={u.kind} disabled={ro} onChange={(e) => W.editRecipient(u.id, { kind: e.target.value as RecipientType })}>
          {(Object.keys(TYPE_LABEL) as RecipientType[]).map((k) => (
            <option key={k} value={k}>
              {TYPE_LABEL[k]}
            </option>
          ))}
        </select>
        <small>
          {u.typeSource === "manual" ? "수동 · " : "자동 · "}
          {u.typeReason ?? "근거 없음"}
        </small>
      </label>
      <div className="ue-f">
        <span>지역</span>
        <span className="ue-row">
          <select value={regionKey} disabled={ro} onChange={(e) => (setRegionKey(e.target.value), setSig(""))}>
            {W.regions.map((x) => (
              <option key={x.k} value={x.k}>
                {x.n}
              </option>
            ))}
          </select>
          <select value={sig} disabled={ro} onChange={(e) => setSig(e.target.value)}>
            <option value="">{u.regionKey === regionKey && u.sigungu ? `${u.sigungu} (지금)` : "시·군·구 고르기"}</option>
            {sigunguChoices(regionKey).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button
            className="mini"
            disabled={ro || !sig}
            onClick={() =>
              W.editRecipient(u.id, {
                region: { regionKey, sigungu: sig },
              }).then((ok) => ok && setSig(""))
            }
          >
            지역 저장
          </button>
        </span>
        {u.regionNote && <small>{u.regionNote}</small>}
      </div>
      <div className="ue-f">
        <span>주소</span>
        <small>
          {u.detailAddress ?? "상세주소 없음"}
          {u.prevAddresses.length > 0 && ` · 이전 주소: ${u.prevAddresses.join(" / ")}`}
        </small>
      </div>
      {u.note && (
        <div className="ue-f">
          <span>메모</span>
          <small>{u.note}</small>
        </div>
      )}
      <div className="ue-f">
        <span>수신</span>
        <button className="mini" disabled={ro} onClick={() => W.setOptout(u.id, !u.optout)} title="수신거부 처리·해제 (기록이 남습니다)">
          {u.optout ? "수신거부 해제" : "수신거부 처리"}
        </button>
      </div>
    </div>
  );
}

/** 새 수신처 추가: 저장할 때 서버가 같은 분류 함수(classifyRecipient)로 자동 분류한다 */
function AddForm({ k, onDone }: { k: string; onDone: () => void }) {
  const W = useWeather();
  const [f, setF] = useState({
    name: "",
    regionKey: k,
    sigungu: "",
    fax: "",
    office: "",
    detail: "",
  });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <div className="uedit uadd">
      <b>수신처 추가</b>
      <label className="ue-f">
        <span>이름</span>
        <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="예) 가나마을 3단지 관리사무소" />
      </label>
      <div className="ue-f">
        <span>지역</span>
        <span className="ue-row">
          <select value={f.regionKey} onChange={(e) => set({ regionKey: e.target.value, sigungu: "" })}>
            {W.regions.map((x) => (
              <option key={x.k} value={x.k}>
                {x.n}
              </option>
            ))}
          </select>
          <select value={f.sigungu} onChange={(e) => set({ sigungu: e.target.value })}>
            <option value="">시·군·구 고르기</option>
            {sigunguChoices(f.regionKey).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </span>
      </div>
      <label className="ue-f">
        <span>팩스</span>
        <input value={f.fax} onChange={(e) => set({ fax: e.target.value })} placeholder="숫자만 적어도 됩니다" />
      </label>
      <label className="ue-f">
        <span>사무실번호</span>
        <input value={f.office} onChange={(e) => set({ office: e.target.value })} />
      </label>
      <label className="ue-f">
        <span>상세주소</span>
        <input value={f.detail} onChange={(e) => set({ detail: e.target.value })} />
      </label>
      <div className="ue-row" style={{ justifyContent: "flex-end" }}>
        <button className="mini" onClick={onDone}>
          취소
        </button>
        <button
          className="mini go"
          disabled={busy || !f.name.trim() || !f.sigungu}
          onClick={async () => {
            setBusy(true);
            const ok = await W.addRecipient(f);
            setBusy(false);
            if (ok) onDone();
          }}
        >
          추가 (자동 분류)
        </button>
      </div>
    </div>
  );
}
