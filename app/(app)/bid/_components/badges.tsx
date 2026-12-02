import { reviewLabel } from "../_lib/format";

const base = "inline-block rounded px-1.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap";

/** 공고 종류. 등록공고는 표시하지 않는다. */
export function KindBadge({ kind }: { kind: string | null }) {
  if (!kind || kind === "등록공고") return null;
  const color = kind === "취소공고" ? "bg-red-50 text-red-700" : kind === "변경공고" ? "bg-amber-50 text-amber-800" : "bg-brand-sky-pale text-brand-navy";
  return <span className={`${base} ${color}`}>{kind.replace("공고", "")}</span>;
}

/** 공고명에 '긴급'이 들어 있으면 표시한다. */
export function UrgentBadge({ name }: { name: string }) {
  if (!name.includes("긴급")) return null;
  return <span className={`${base} bg-red-600 text-white`}>긴급</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const color =
    status === "waiting" ? "bg-brand-sky-pale text-brand-navy" : status === "done" ? "bg-emerald-50 text-emerald-800" : status === "impossible" ? "bg-line-soft text-faint" : "bg-amber-50 text-amber-800";
  return <span className={`${base} ${color}`}>{reviewLabel(status)}</span>;
}

/** 샘플 자료일 때 화면 위에 띄우는 안내 */
export function SampleNotice() {
  return (
    <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
      지금 보이는 것은 <b>샘플 자료</b>입니다. 기관명, 업체명, 금액은 지어낸 값입니다. 공공데이터포털 인증키(DATA_GO_KR_SERVICE_KEY)를 넣으면 실제 공고를 받습니다.
    </p>
  );
}
