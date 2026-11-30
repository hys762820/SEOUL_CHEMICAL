// 견적서 문구를 만든다. 화면이 보낸 내용이 아니라 DB 의 접수를 다시 읽어 쓴다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { getQuoteWriter } from "../../_adapters/quote-writer";
import { specLabel } from "../../_lib/history";
import { loadReceipts, readIds } from "../../_lib/history-db";
import { UNLOAD_METHODS } from "../../_lib/receipt";

export async function POST(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  try {
    const receipts = await loadReceipts(readIds(String(body?.ids ?? "")));
    if (receipts.length === 0) return NextResponse.json({ error: "접수를 찾지 못했습니다." }, { status: 404 });

    const latest = receipts[receipts.length - 1];
    const writer = getQuoteWriter();
    const text = await writer.write({
      items: receipts.flatMap((r) =>
        r.items.map((item) => ({ product: item.product_name, spec: specLabel(item), qty: item.qty ?? 0 })),
      ),
      unloadMethod: latest.unload_method ? UNLOAD_METHODS[latest.unload_method] : "",
      floor: latest.floor_info ?? "",
      hasDeliveryFee: receipts.some((r) => (r.delivery_fee ?? 0) > 0),
      hasTruckFee: receipts.some((r) => (r.underground_truck_fee ?? 0) > 0),
    });
    return NextResponse.json({ ...text, isSample: writer.isSample });
  } catch (error) {
    console.error("[quote] 견적 문구 작성 실패:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "문구를 만들지 못했습니다. 직접 적어 주세요." }, { status: 502 });
  }
}
