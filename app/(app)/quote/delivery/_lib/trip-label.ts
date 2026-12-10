// 화면에 보이는 운행 이름. 내부 id 는 "기사 · 1노선" 그대로 두고 (저장된 링크·확정과 맞추려고) 보일 때만 "1번째 운행"으로 바꾼다
export const tripLabel = (id: string) => id.replace(/(\d+)노선/g, "$1번째 운행");
