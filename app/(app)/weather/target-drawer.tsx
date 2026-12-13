"use client";

import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import { regionInfo, warnName } from "@/lib/weather/engine";
import { fmt, STAGE_NAMES } from "@/lib/weather/forecast";
import { sigunguChoices } from "@/lib/weather/recipient-import";
import { cityOfSig, hasContact, inBundle, issues, sigMatch } from "@/lib/weather/recipients";
import { KIND_NAME, TYPE_LABEL, type Channel, type Recipient, type RecipientKind, type RecipientType } from "@/lib/weather/types";
import { useWeather, type DrawerFilter } from "./store";
import { Pager } from "./pager";
import { formatDate, formatDateTime } from "@/lib/shared/date-format";

const FILTERS: [DrawerFilter, string][] = [
  ["all", "전체"],
  ["check", "확인 필요"],
];
const TABS: RecipientType[] = ["apt", "gov", "etc"];

/** 발송 대상 상세 = 지역 필터: 묶음(유형·시·도) 안에서 시·군·구와 수신처를 켜고 끈다. 수신처 번호·분류·지역도 여기서 고친다 */
const CH_NAME: Record<Channel, string> = { fax: "팩스", sms: "문자", talk: "알림톡", mail: "메일" };

export function TargetDrawer() {
  const W = useWeather();
  const dw = W.drawer;
  const r = W.byKey[dw.k];
  const tab = dw.kind;
  // 아파트·관공서·기타가 각자 묶음이다(2026-12-04): 탭 = 묶음. 기타 탭도 시·군·구 켜고 끄기·발송 대상 수를 따로 가진다.
  // (예전에는 기타가 아파트 묶음에 함께 들어 기타 탭만 따로 그렸다. 그 갈래는 isEtc=false로 쓰지 않는다)
  const bundle: RecipientKind = tab;
  const isEtc = false as boolean;
  const on = W.sigOnOf(r.k, bundle),
    // 직접 선택 지역(발송 준비가 아님)은 60% 이상인 시·군·구를 켤 수 있다 (2026-12-12 A안)
    def = W.defSigOf(r.k, bundle), // 직접 선택으로 시·도 전체로 넓힌 묶음은 모든 시·군·구를 켤 수 있다
    unitOff = W.unitOffOf(r.k, bundle),
    t = W.target(r.k, bundle);
  // 이 묶음이 지금 단계를 이미 승인했으면(2일 안) 묶음 발송에 다시 담기지 않는다. 스위치(포함할 시·군·구)만 보고 '아직 보낼 곳'으로 읽지 않게 알린다 (2026-12-12)
  const doneJob = W.stagesFor(r.k, bundle).find((s) => s.id === W.bstage && s.st === "done")?.job ?? null;
  // 채널별 승인 완료 (2026-12-12): 채널마다 따로 승인하므로 이 단계의 발송 건을 모아 '팩스·문자 보냄 · 메일 안 보냄'으로
  const doneJobs = doneJob ? W.stageJobs(r.k, bundle, W.bstage) : [];
  const doneAt = doneJobs.map((j) => j.approvedAt).sort().at(-1) ?? null;
  const chOf = (skip: boolean) => [...new Set(doneJobs.filter((j) => (j.status === "skipped") === skip).flatMap((j) => j.channels))].map((c) => CH_NAME[c]).join("·");
  const doneCh = [chOf(false) && `${chOf(false)} 보냄`, chOf(true) && `${chOf(true)} 안 보냄`].filter(Boolean).join(" · ");
  const [edit, setEdit] = useState<string | null>(null);
  // 줄 오른쪽 '⋯' 메뉴 (3안 · 2026-12-06): 정보 보기·고치기 / 수신거부 / 수신처 삭제. 삭제는 한 번 더 눌러야 실행
  const [menu, setMenu] = useState<string | null>(null);
  const [delAsk, setDelAsk] = useState<string | null>(null);
  // 메뉴가 목록(스크롤 칸) 아래로 넘치면 위로 펼친다 (맨 아래 줄에서 잘리지 않게)
  useLayoutEffect(() => {
    if (!menu) return;
    const m = document.querySelector<HTMLElement>("#drawer .umenu");
    if (!m) return;
    m.classList.remove("up");
    let box: HTMLElement | null = m.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const limit = box ? box.getBoundingClientRect().bottom : window.innerHeight;
    if (m.getBoundingClientRect().bottom > limit - 8) m.classList.add("up");
  }, [menu, delAsk]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.(".umenu-w")) {
        setMenu(null);
        setDelAsk(null);
      }
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (setMenu(null), setDelAsk(null));
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  const [adding, setAdding] = useState(false);
  // 시·군·구 줄은 한 페이지에 5개씩: 경기 기준으로 창 높이(1502×718 화면)를 빈 공간 없이 채우는 수. 모든 지역·탭이 같다.
  // 지역·탭·거르기·검색이 바뀌면 1페이지로
  const PER_PAGE = 5;
  const [page, setPage] = useState(1);
  const pageKey = `${dw.k}|${dw.kind}|${dw.f}|${dw.q}`;
  const [prevKey, setPrevKey] = useState(pageKey);
  if (prevKey !== pageKey) {
    setPrevKey(pageKey);
    setPage(1);
  }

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
  // 팩스·사무실·휴대폰 번호(·메일)가 모두 없는 곳은 보낼 수 없으니 목록에서 아예 뺀다 (모든 지역 같음)
  const inRegion = W.recipients.filter((x) => x.regionKey === r.k && inTab(x) && hasContact(x));
  const noRegion = W.recipients.filter((x) => !x.regionKey && inTab(x) && hasContact(x));
  const sigNames = new Set(r.agg.sigs.map((s) => s.name));
  const citySigs = [...new Set(inRegion.filter((x) => x.sigungu && !sigNames.has(x.sigungu)).map((x) => x.sigungu))];
  const unplaced = inRegion.filter((x) => !x.sigungu);

  const q = dw.q.trim().toLowerCase();
  // 검색 드롭다운 (2026-12-08): 검색칸을 누르면 수신처 목록이 펼쳐지고, 글자를 치면 걸러진다. 고르면 그 수신처만 남기고(번호로 검색) 줄을 강조한다
  const [ddOpen, setDdOpen] = useState(false);
  const [ddAct, setDdAct] = useState(0);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  // 고르면 검색칸에 그 이름이 들어간다. 검색칸 글자가 그대로인 동안만 그 줄을 강조
  const pickedNow = picked && q === picked.name.trim().toLowerCase() ? picked.id : null;
  useEffect(() => {
    if (!pickedNow) return;
    document.querySelector(`#drawer .unit[data-uid="${CSS.escape(pickedNow)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [pickedNow]);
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
        <div className={`unit ${inc ? "" : "off"} ${pickedNow === u.id ? "picked" : ""}`} data-uid={u.id}>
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
              {u.lastOrderDate && ` · 최근 거래 ${formatDate(u.lastOrderDate)}`}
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
          <span className="umenu-w">
            <button
              className={`mini umore ${menu === u.id ? "on" : ""}`}
              aria-label={`${u.name} 더보기`}
              aria-haspopup="menu"
              aria-expanded={menu === u.id}
              title="정보 · 수신거부 · 삭제"
              onClick={() => {
                setMenu(menu === u.id ? null : u.id);
                setDelAsk(null);
              }}
            >
              ⋯
            </button>
            {menu === u.id && (
              <div className="umenu" role="menu">
                <button
                  role="menuitem"
                  onClick={() => {
                    setEdit(edit === u.id ? null : u.id);
                    setMenu(null);
                  }}
                >
                  {edit === u.id ? "정보 닫기" : "정보 보기·고치기"}
                </button>
                <button
                  role="menuitem"
                  disabled={W.readOnly}
                  onClick={() => {
                    W.setOptout(u.id, !u.optout);
                    setMenu(null);
                  }}
                >
                  {u.optout ? "수신거부 해제" : "수신거부 처리"}
                </button>
                <i className="umenu-sep" />
                <button
                  role="menuitem"
                  className={`umenu-del ${delAsk === u.id ? "ask" : ""}`}
                  disabled={W.readOnly}
                  onClick={async () => {
                    if (delAsk !== u.id) return setDelAsk(u.id);
                    setMenu(null);
                    setDelAsk(null);
                    if (edit === u.id) setEdit(null);
                    await W.deleteRecipient(u.id);
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                  </svg>
                  {delAsk === u.id ? "한 번 더 누르면 삭제" : "수신처 삭제"}
                </button>
                {delAsk === u.id && <small className="umenu-note">목록과 발송 대상에서 빠져요. 지난 발송 이력은 남아요</small>}
              </div>
            )}
          </span>
        </div>
        {edit === u.id && <UnitEdit u={u} />}
      </div>
    );
  };

  let shown = 0;
  // 검색 드롭다운(2026-12-08)에 넣을 수신처: 목록에 보이는 시·군·구 줄의 수신처만 (고르면 그 줄로 바로 갈 수 있게)
  const ddSrc: { title: string; us: Recipient[] }[] = [];
  const group = (key: string, title: React.ReactNode, sub: React.ReactNode, us: Recipient[], right: React.ReactNode, canToggle: boolean) => {
    ddSrc.push({ title: String(title), us });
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
            {/* 줄 이름 아래 설명('아파트 0곳 · 격자 … · 보낼 수신처 없음', '구 4곳 묶음' 등)은 팀 요청으로 모든 지역·탭에서 뺐다 (2026-12-05) */}
            <b title={typeof sub === "string" ? sub : undefined}>{title}</b>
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

  // 경기도(2026-12-04): 구가 있는 시(수원시장안구 등)는 '수원시'처럼 시 한 줄로 묶고, 수신처가 없는 줄(발송 0/0)은 숨긴다
  // 충북 청주시(2026-12-04), 충남 천안시·경북 포항시·경남 창원시·전북 전주시(2026-12-05)도 시 한 줄로 묶는다 (0/0 줄 숨김은 경기만)
  const GG = r.k === "gyeonggi";
  // 시 한 줄로 묶는 규칙은 lib/weather/recipients.ts (CITY_GROUP_REGIONS) 한 곳에 둔다: 승인 창도 같은 규칙을 쓴다
  const cityOf = (name: string) => cityOfSig(r.k, name);
  const seenCity = new Set<string>();
  const cityRow = (c: string) => {
    const gus = r.agg.sigs.filter((x) => cityOf(x.name) === c);
    const us = inRegion.filter((x) => x.sigungu === c || cityOf(x.sigungu) === c);
    if (GG && !us.length) return null; // 수신처 0곳 줄 숨김은 경기만. 다른 곳은 보이되 스위치를 끈 채 잠근다
    const empty = !us.length;
    const infs = gus.map((x) => regionInfo(x.cells, W.win, W.rules, x.warn, W.fromSlot));
    // 보이는 눈 강수확률은 지도 시점 값(지역 창과 같음). 보일지·보낼지는 지금처럼 기간 전체로 정한다
    const pCity = Math.max(0, ...gus.map((x) => W.pNow(x.cells)));
    const lv = Math.max(0, ...infs.map((i) => i.max));
    // 눈 강수확률 60% 미만(대설 특보도 아님)인 곳은 보이지 않는다
    if (lv < 1) return null;
    const warn = gus.find((x) => x.warn?.status === "on")?.warn ?? null;
    // 발송은 70% 이상·대설 특보인 구만. 60~69%만 있는 시는 내부 알림만이라 스위치를 잠근다
    const sendable = gus.filter((x) => def.has(x.name)).map((x) => x.name);
    const isOn = sendable.some((n) => on.has(n));
    const sendN = us.filter(included).length;
    return group(
      `city:${c}`,
      c,
      <>
        {TYPE_LABEL[tab]} {fmt(us.length)}곳 · 구 {gus.length}곳 묶음
        {!sendable.length ? " · 내부 알림만 (발송 안 함)" : empty ? " · 보낼 수신처 없음" : ""}
      </>,
      us,
      <>
        <span className={`badge b${lv}`}>{warn ? warnName(warn) : pCity ? `눈 강수확률 ${pCity}%` : "눈 예보 없음"}</span>
        <span className="dcnt">
          발송 <b>{fmt(sendN)}</b>/{fmt(us.length)}
        </span>
        <button
          className={`switch ${isOn && !empty ? "on" : ""}`}
          aria-label={`${c} 포함`}
          disabled={W.readOnly || !sendable.length || empty}
          title={!sendable.length ? "눈 강수확률 60~69%는 내부 알림만 합니다 (70% 이상·대설 특보만 발송)" : empty ? "이 시에는 보낼 수신처가 없습니다" : undefined}
          onClick={(e) => {
            e.stopPropagation();
            W.toggleSigs(r.k, bundle, sendable, !isOn);
            W.toast(`${c} ${isOn ? "제외" : "포함"} — 이 묶음 대상에 반영했습니다`);
          }}
        />
      </>,
      true,
    );
  };
  // 눈 강수확률 높은 순(대설 특보가 맨 위, 같으면 원래 순서). 경기의 시 한 줄은 그 시에서 가장 높은 구 자리에 놓인다
  // 발송할 수신처가 있는 줄(발송 기준 70%·특보 + 보낼 수 있는 수신처 1곳 이상)을 맨 앞(첫 페이지)으로 (2026-12-08).
  // 스위치를 켜고 꺼도 순서가 바뀌지 않게, 켜짐 여부가 아니라 '보낼 수 있는지'로 정한다
  const canSend = (u: Recipient) => hasContact(u) && !u.optout;
  const sendFirst = (x: (typeof r.agg.sigs)[number]) => {
    const c = cityOf(x.name);
    const names = c ? r.agg.sigs.filter((y) => cityOf(y.name) === c).map((y) => y.name) : [x.name];
    if (!names.some((n) => def.has(n))) return false;
    return inRegion.some((u) => canSend(u) && (c ? u.sigungu === c || cityOf(u.sigungu) === c : u.sigungu === x.name));
  };
  const rankOf = (x: (typeof r.agg.sigs)[number]) => (sendFirst(x) ? 100000 : 0) + (x.warn?.status === "on" ? 1000 : 0) + regionInfo(x.cells, W.win, W.rules, x.warn, W.fromSlot).maxP;
  const sortedSigs = r.agg.sigs
    .map((x, i) => ({ x, i, v: rankOf(x) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((o) => o.x);
  const sigGroups = sortedSigs.map((s) => {
    const c = cityOf(s.name);
    if (c) {
      if (seenCity.has(c)) return null;
      seenCity.add(c);
      return cityRow(c);
    }
    const isOn = on.has(s.name);
    const us = inRegion.filter((x) => x.sigungu === s.name);
    if (isEtc && !us.length) return null;
    if (GG && !us.length) return null;
    const inf = regionInfo(s.cells, W.win, W.rules, s.warn, W.fromSlot);
    // 눈 강수확률 60% 미만(대설 특보도 아님)인 시·군·구는 보이지 않는다. 60~69%는 보이되 발송 스위치 잠금
    if (inf.max < 1) return null;
    const sendable = def.has(s.name);
    // 보낼 수신처가 0곳이면 70% 이상·특보여도 스위치를 끈 채 잠근다 (모든 시·도 같음)
    const empty = !us.length;
    const sendN = us.filter(included).length;
    return group(
      s.name,
      s.name,
      <>
        {TYPE_LABEL[tab]} {fmt(us.length)}곳 · 격자 {s.area.nx},{s.area.ny}
        {!sendable ? " · 내부 알림만 (발송 안 함)" : empty ? " · 보낼 수신처 없음" : ""}
      </>,
      us,
      isEtc ? (
        <span className="dcnt">
          발송 <b>{fmt(sendN)}</b>/{fmt(us.length)}
        </span>
      ) : (
        <>
          <span className={`badge b${inf.max}`}>
            {/* 단계 이름(발송 준비(70%) 등) 대신 눈 강수확률만. 대설 특보는 특보 이름 */}
            {s.warn?.status === "on" ? warnName(s.warn) : W.pNow(s.cells) ? `눈 강수확률 ${W.pNow(s.cells)}%` : "눈 예보 없음"}
            {s.warnEstimated && <span className="sig-est">추정</span>}
          </span>
          <span className="dcnt">
            발송 <b>{fmt(sendN)}</b>/{fmt(us.length)}
          </span>
          <button
            className={`switch ${isOn && !empty ? "on" : ""}`}
            aria-label={`${s.name} 포함`}
            disabled={W.readOnly || !sendable || empty}
            title={!sendable ? "눈 강수확률 60~69%는 내부 알림만 합니다 (70% 이상·대설 특보만 발송)" : empty ? "이 시·군·구에는 보낼 수신처가 없습니다" : undefined}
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
    if (seenCity.has(c)) return null; // 경기는 위에서 시 한 줄로 이미 그림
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

  // 지역 확인 필요·지역 미정은 맨 뒤로 (확률 순서 목록 뒤에)
  const allGroups = [...sigGroups, ...cityGroups, ...extraGroups].filter(Boolean);
  const pages = Math.max(1, Math.ceil(allGroups.length / PER_PAGE)),
    pg = Math.min(page, pages);
  const pageView = allGroups.slice((pg - 1) * PER_PAGE, pg * PER_PAGE);

  // 검색 드롭다운 목록: 보이는 시·군·구 줄 순서대로, 친 글자(시·군·구·이름·번호)로 거른다. 많으면 앞 80곳만
  const ddQ = pickedNow ? "" : q;
  const ddDigits = ddQ.replace(/\D/g, "");
  const ddHit = (u: Recipient) =>
    !ddQ || u.name.toLowerCase().includes(ddQ) || u.id.toLowerCase().includes(ddQ) || u.sigungu.toLowerCase().includes(ddQ) || (ddDigits.length >= 3 && [u.fax, u.mobile].some((n) => n?.replace(/\D/g, "").includes(ddDigits)));
  const ddAll = ddSrc.flatMap((g) => g.us.filter(ddHit).map((u) => ({ u, title: g.title })));
  const DD_MAX = 80;
  const ddItems = ddAll.slice(0, DD_MAX);
  const act = Math.min(ddAct, Math.max(0, ddItems.length - 1));
  const pick = (u: Recipient) => {
    setPicked({ id: u.id, name: u.name });
    setDdOpen(false);
    setPage(1);
    W.setDrawer({ ...dw, q: u.name });
  };
  const markQ = (s: string) => {
    const i = ddQ ? s.toLowerCase().indexOf(ddQ) : -1;
    if (i < 0) return s;
    return (
      <>
        {s.slice(0, i)}
        <mark>{s.slice(i, i + ddQ.length)}</mark>
        {s.slice(i + ddQ.length)}
      </>
    );
  };
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && ddOpen) {
      e.stopPropagation(); // 서랍은 닫지 않고 드롭다운만 닫는다
      setDdOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setDdOpen(true);
      setDdAct(Math.max(0, Math.min(ddItems.length - 1, act + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && ddOpen && ddItems[act]) {
      e.preventDefault();
      pick(ddItems[act].u);
    }
  };
  useLayoutEffect(() => {
    if (ddOpen) document.querySelector("#drawer .dd-list .dd-it.on")?.scrollIntoView({ block: "nearest" });
  }, [ddOpen, act]);

  return (
    <>
      <div className={`dw-scrim ${dw.open ? "open" : ""}`} onClick={W.closeDrawer} />
      <aside className={`drawer ${dw.open ? "open" : ""}`} id="drawer" aria-label="발송 대상 상세" inert={!dw.open} onKeyDown={(e) => e.key === "Escape" && W.closeDrawer()}>
        <div className="dw-h">
          {/* '대상 조정'으로 열었을 때만: 묶음 발송 창으로 바로 돌아가기 (2026-12-06) */}
          {W.backModal && (
            <button type="button" className="dw-back" onClick={W.backToModal}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
              묶음 발송으로 돌아가기
            </button>
          )}
          <div className="dw-top">
            <div>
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
                <span className={`badge b${r.info.max}`}>{r.warn?.status === "on" ? warnName(r.warn) : W.pNow(r.cells) ? `눈 강수확률 ${W.pNow(r.cells)}%` : "눈 예보 없음"}</span>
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
              <button key={k} className={`dw-tab ${tab === k ? "on" : ""}`} onClick={() => W.setDrawer({ ...dw, kind: k, exp: new Set(), more: {} })}>
                {/* 전체 수신처 수는 '알림 대상'과 헷갈려 뺐다 (팀 요청 2026-12-04) */}
                {KIND_NAME[k]}
                {/* 3안(2026-12-05): 보낼 알림 대상(지역 창 '알림 대상'의 유형별 수)이 있는 탭에만 오른쪽 위 빨간 숫자 점. 모든 지역 같음 */}
                {W.remainOf(r.k, k) > 0 && (
                  <i className="dw-tab-n" aria-label={`발송할 알림 대상 ${W.remainOf(r.k, k)}곳`}>
                    {fmt(W.remainOf(r.k, k))}
                  </i>
                )}
              </button>
            ))}
          </div>
          <div className="search-w">
            <label className={`search ${ddOpen ? "dd-on" : ""}`}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-faint)" strokeWidth="2.2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                value={dw.q}
                onChange={(e) => {
                  W.setDrawer({ ...dw, q: e.target.value });
                  setDdOpen(true);
                  setDdAct(0);
                }}
                onFocus={() => setDdOpen(true)}
                onClick={() => setDdOpen(true)}
                onBlur={() => setDdOpen(false)}
                onKeyDown={onSearchKey}
                role="combobox"
                aria-expanded={ddOpen}
                aria-controls="dwDd"
                placeholder="시·군·구, 수신처 이름 또는 번호(A-0123) 검색"
              />
              <span className="dd-caret" aria-hidden="true">
                ▾
              </span>
            </label>
            {ddOpen && (
              <div className="dd-list" id="dwDd" role="listbox" onMouseDown={(e) => e.preventDefault()}>
                <div className="dd-cap">
                  {ddQ ? `'${dw.q.trim()}' 들어간 수신처 ${fmt(ddAll.length)}곳` : `${r.n} · ${KIND_NAME[tab]} 수신처 ${fmt(ddAll.length)}곳 — 눌러서 고르기`}
                </div>
                {ddItems.map((it, i) => (
                  <Fragment key={it.u.id}>
                    {(i === 0 || ddItems[i - 1].title !== it.title) && (
                      <div className="dd-grp">
                        {it.title} <em>{fmt(ddAll.filter((x) => x.title === it.title).length)}곳</em>
                      </div>
                    )}
                    <div className={`dd-it ${i === act ? "on" : ""}`} role="option" aria-selected={i === act} onMouseEnter={() => setDdAct(i)} onClick={() => pick(it.u)}>
                      <span>{markQ(it.u.name)}</span>
                      <small>{it.u.fax ?? it.u.mobile ?? it.u.email ?? ""}</small>
                    </div>
                  </Fragment>
                ))}
                {ddAll.length > DD_MAX && <div className="dd-more">{fmt(ddAll.length - DD_MAX)}곳 더 있어요 — 글자를 더 쳐서 좁혀 주세요</div>}
                {!ddAll.length && <div className="dd-more">맞는 수신처가 없습니다</div>}
              </div>
            )}
          </div>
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
              {doneJob && (
                <div className="dw-done" role="status">
                  <b>{KIND_NAME[bundle]} · {r.n}</b>은 {formatDateTime(doneAt ?? doneJob.approvedAt)}에 ‘{STAGE_NAMES[W.bstage]}’ 승인을 마쳤습니다
                  ({doneCh}
                  {doneJob.isSample ? " · 샘플" : ""}). 그래서 묶음 발송에 다시 담기지 않습니다. 아래 ‘발송’ 스위치는 포함할 시·군·구 설정입니다.
                </div>
              )}
              <div className="dsum">
                <div>
                  <small>발송 대상</small>
                  <b style={{ color: "var(--blue)" }}>{fmt(t.list.length)}</b>
                </div>
                <div>
                  <small>수신거부 제외</small>
                  <b>{fmt(t.optout)}</b>
                </div>
                <div>
                  {/* 연락처 없는 곳은 목록에서 아예 빠지므로 '연락처 없음' 수는 보이지 않는다 */}
                  <small>개별 제외</small>
                  <b>{fmt(t.excluded)}</b>
                </div>
              </div>
            </>
          )}
          {adding ? <AddForm k={r.k} onDone={() => setAdding(false)} /> : null}
          {pageView}
          {pages > 1 && (
            <Pager page={pg} pages={pages} onPage={setPage} className="dw-pager" />
          )}
          {!shown && (
            <div className="info" style={{ textAlign: "center", padding: 24 }}>
              조건에 맞는 {isEtc ? "수신처" : "시·군·구"}가 없습니다
            </div>
          )}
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
    email: "",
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
      <label className="ue-f">
        <span>이메일</span>
        <input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} placeholder="예) name@example.com" />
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
