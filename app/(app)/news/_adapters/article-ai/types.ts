// 이 파일은 "AI 기사 판단" 연결의 약속(인터페이스) 역할을 한다.
// 수집한 기사 제목을 Claude 에게 보여 주고 세 가지를 받는다.
//   1) judge: 업무 관련 여부와 이유, 그리고 필요하면 한국어 번역 제목 (번역과 판단을 한 번의 요청으로 한다)
//   2) findSameStory: 새 기사 가운데 이미 있는 기사와 같은 사건을 다룬 것
//   3) rankHome: 홈 "알아둘 소식" 후보를 회사에 영향이 큰 순서로 (2026-12-07)
// 네이버 기사는 약관상 AI 처리를 하면 안 되므로 절대 넣지 않는다. (부르는 쪽에서 막고, DB 에도 check 가 있다)

/** 판단할 기사 하나 */
export type JudgeInput = {
  title: string; // 원문 제목
  /** 어떤 칸의 기사인지 (AI 가 판단할 때 참고). 예: "해외 뉴스 · 요소", "국내 정부 보도자료" */
  kind: string;
  /** true 면 한국어 번역 제목도 받는다 (영어·중국어 기사 중 아직 번역이 없는 것) */
  translate: boolean;
};

/** 판단 결과 하나. 실패한 자리는 null 이고 다음 수집 때 다시 판단한다 */
export type JudgeOutput = {
  relevant: boolean;
  reason: string; // 판단 이유 한 문장
  titleKo?: string; // translate 가 true 였을 때만
};

/** 같은 기사 찾기에 넣는 기사 하나 */
export type StoryItem = { id: number; title: string };

/** 같은 기사 한 쌍: id 기사는 sameAs 기사와 같은 사건이다 (sameAs 가 먼저 저장된 기사) */
export type SamePair = { id: number; sameAs: number };

/** 홈 순위 매기기에 넣는 기사 하나 */
export type RankInput = {
  id: number;
  /** 보여 줄 제목 (해외는 한국어 번역 제목 + 원문 제목) */
  title: string;
  /** 예: "해외 · Bne Intellinews · 12.06", "국내 정부 발표 · 산업통상부 · 12.01" */
  meta: string;
};

/** 홈 순위 하나 (1위부터 차례로) */
export type RankOutput = { id: number; reason: string };

/** AI 에 쓴 비용 (달러) */
export type AiCost = { usd: number };

export interface ArticleAi {
  /** "sample"이면 키가 없어 아무 판단도 하지 않는다, "real"이면 실제 Claude API */
  readonly mode: "sample" | "real";
  /** 기사마다 업무 관련 여부를 판단한다. products 는 회사 품목 이름(판단 기준). 받은 순서 그대로 돌려준다 */
  judge(items: JudgeInput[], products: string[]): Promise<{ results: (JudgeOutput | null)[] } & AiCost>;
  /** 새 기사(fresh) 가운데 기존 기사(known) 또는 먼저 나온 새 기사와 같은 사건을 다룬 것을 찾는다 */
  findSameStory(fresh: StoryItem[], known: StoryItem[]): Promise<{ pairs: SamePair[] } & AiCost>;
  /** 홈 후보 기사를 회사에 영향이 큰 순서로 돌려준다. 받은 id 만, 한 번씩. products 는 회사 품목 이름 */
  rankHome(items: RankInput[], products: string[]): Promise<{ ranking: RankOutput[] } & AiCost>;
}
