// 이력관리의 현재 검색 결과를 회사 접수내역 양식의 엑셀(.xlsx)로 내려보낸다. 구글 스프레드시트에서도 열린다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { filterReceipts, readFilters, receiptsSheet } from "../../_lib/history";
import { loadAllReceipts } from "../../_lib/history-db";
import { XLSX_TYPE, buildXlsx } from "../../_lib/xlsx";

/** 내려받을 파일 이름: 한글 '접수내역_<견적번호 또는 날짜>.xlsx'(영문 대체 이름 함께) */
function contentDisposition(suffix: string): string {
  const korean = encodeURIComponent(`접수내역_${suffix}.xlsx`);
  return `attachment; filename="receipts-${suffix}.xlsx"; filename*=UTF-8''${korean}`;
}

export async function GET(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const filters = readFilters(request.nextUrl.searchParams);
  // ids 가 있으면 고른 접수만 내보낸다(검색 조건은 보지 않는다).
  const ids = new Set(
    (request.nextUrl.searchParams.get("ids") ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0)
      .slice(0, 1000),
  );
  try {
    const all = await loadAllReceipts();
    const rows = ids.size ? all.filter((r) => ids.has(r.id)) : filterReceipts(all, filters);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    return new NextResponse(buildXlsx(receiptsSheet(rows)), {
      headers: {
        "content-type": XLSX_TYPE,
        // 접수 상세에서 한 건만 받으면 파일 이름에 견적번호를 붙인다(견적번호는 숫자와 '-'뿐).
        // filename* 은 한글 이름('접수내역_…'), filename 은 영문(옛 브라우저용)
        "content-disposition": contentDisposition(ids.size === 1 && rows.length === 1 ? rows[0].quote_no.replace(/[^0-9A-Za-z-]/g, "") : today),
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "내려받지 못했습니다." }, { status: 500 });
  }
}
