// 상태는 여기 한 곳에만. 화면은 get()으로 읽고 update()로만 고침.
// sessionStorage에만 둠(명세): 탭을 닫으면 지워짐. localStorage·쿠키는 쓰지 않음.

const KEY = 'planable';

const initialInput = () => ({
  profile: { age_group: null, disability_types: [], severity: 'unknown', sido: null, sigungu: null, is_student: null },
  benefits: [],          // [{ type, tier, plan_type, income_grade, ratio, override }]
  needs: [],
  priority: [],
  mobility_difficulty: null,
  constraints: {
    min_care_minutes: null, last_month_used_minutes: null,
    cash_available_krw: null, extra_pay_available_krw: null, deadlines: [],
  },
  locks: { fixed: [], excluded: [] },
  entered_by: 'self',
});

const initialState = () => ({
  input: initialInput(),   // PlanInput: 계산 API에 통째로 보냄
  result: {                // 서버 응답 (PlanInput에는 안 들어감)
    parse: null,           // needs/parse rule 응답 (blocked_mentions 등)
    llmDiff: null,         // llm 결과의 diff (늦게 옴)
    options: null,
    warnings: [],
    selectedOptionId: null,
    detail: null,
  },
  ui: {
    aiAvailable: false,
    consentLog: false,
    inputMode: 'text',     // text | voice | pick (needs/parse input_mode)
    bigText: false,
    rawNeedText: '',
    pickedDomains: [],     // A8 칩·카드로 고른 생활영역
    benefitChoice: null,   // A5: null | 'none' | 'unsure'
    pilot: true,           // A4에서 고른 지역이 시범지역인지
  },
});

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved?.input) {
      const s = initialState();
      return { input: { ...s.input, ...saved.input }, result: { ...s.result, ...saved.result }, ui: { ...s.ui, ...saved.ui } };
    }
  } catch { /* 저장소를 못 쓰면 메모리로만 */ }
  return initialState();
}
function save() {
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 무시 */ }
}

let state = load();
const listeners = new Set();

export const get = () => state;

// 깊은 곳을 고칠 때: update(s => { s.input.profile.sido = '충북'; })
export function update(fn) {
  const next = structuredClone(state);
  fn(next);
  state = next;
  save();
  listeners.forEach((l) => l(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function reset() {
  const keep = { bigText: state.ui.bigText, aiAvailable: state.ui.aiAvailable };
  state = initialState();
  Object.assign(state.ui, keep);
  save();
  listeners.forEach((l) => l(state));
}

// 계산 API에 보낼 PlanInput (확인된 needs만)
export function planInput() {
  const input = structuredClone(state.input);
  input.needs = input.needs.filter((n) => n.confirmed);
  return input;
}

// 고른 바우처 하나
export const benefitOf = (type) => state.input.benefits.find((b) => b.type === type) ?? null;
