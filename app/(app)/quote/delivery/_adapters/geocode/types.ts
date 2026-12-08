import type { LatLng } from "../../_lib/types";

// 주소 → 좌표 서비스의 공통 모양. 서비스를 바꿔도 배차 코드는 그대로다.

export type GeoResult = {
  coord: LatLng;
  /** 시·도 (예: 경기, 서울특별시) */
  sido: string;
  /** 시·군·구 (예: 수원시 영통구) */
  sgg: string;
  /** 서비스가 찾은 주소 */
  matched: string;
};

export interface Geocoder {
  /** 화면에 보일 이름 */
  name: string;
  /** 좌표를 저장해서 다시 써도 되는지 (카카오: 안 됨, 도로명주소·브이월드: 됨) */
  storable: boolean;
  geocode(address: string): Promise<GeoResult | null>;
}
