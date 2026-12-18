// 명세(프론트개발명세 5절) 응답 모양 그대로 만든 가짜 응답. 키는 "METHOD /경로".
// 금액은 고시 표·계산 규칙으로 직접 계산해서 Figma 숫자와 맞춤 (8구간 · 10% · 월 지출 24만 원).
// 명세에 없는 필드는 `// 명세 밖` 표시 → NOTES.md 「백엔드에 필요한 것」.
//
// 상태 확인용 주소 플래그 (?mock=1과 함께):
//   &ai=1        health.llm_available = true (B2 AI 비교 알림)
//   &fail=<경로>  그 경로만 서버 오류 (예: &fail=simulate)
import { REGIONS, PILOT, SPEND_CASES } from './data.js';

const flags = new URLSearchParams(location.search);
const meta = { engine_version: '2.1.0', data_version: '2026-12-16', input_hash: 'sha256:mock', llm_used: false, elapsed_ms: 0 };
const dedupe = (ws) => ws.filter((w, i) => ws.findIndex((x) => x.code === w.code) === i);
const ok = (data, warnings = []) => ({ success: true, data, error: null, warnings: dedupe(warnings), meta });
const fail = (code, message, field = null) => ({ success: false, data: null, error: { code, message, field }, warnings: [], meta });

// ── 제도 값 (고시 제2025-226호, 2026) ──
const RATE = 17270;
const TIER_KRW = [8293000, 7774000, 7257000, 6739000, 6221000, 5703000, 5181000, 4665000, 4148000, 3629000, 3112000, 2593000, 2076000, 1558000, 1040000];
const TIERS = TIER_KRW.map((krw, i) => ({ tier: i + 1, hours: 480 - i * 30, monthly_krw: krw, monthly_krw_day_extended: krw - 379000 }));
const DAY_PLANS = { basic: { hours: 132, monthly_krw: 2279640 }, extended: { hours: 176, monthly_krw: 3039520, deduction_hours: 22 } };
const AFTER_SCHOOL = { hours: 66, monthly_krw: 1139820 };
const DEV_TOTAL = 260000;
const DEV_GRADES = { da: 260000, ga: 240000, na: 220000, ra: 200000, ma: 180000 };
const EXAMPLE = { budget_krw: 420000, at_ratio: 20 };
const ELIGIBILITY = {
  activity_support: { min_age: 6, max_age: 64, disability_types: null, exclusive_with: [] },
  after_school: { min_age: 6, max_age: 17, student_extension_max_age: 19, disability_types: ['intellectual', 'autism'], exclusive_with: ['day_activity'] },
  day_activity: { min_age: 18, max_age: null, disability_types: ['intellectual', 'autism'], exclusive_with: ['after_school'] },
  dev_rehab: { min_age: 0, max_age: 17, student_extension_max_age: 19, disability_types: ['brain_lesion', 'intellectual', 'autism', 'hearing', 'speech', 'visual'], exclusive_with: [] },
};
const DIS_LABEL = { physical: '지체장애', brain_lesion: '뇌병변장애', visual: '시각장애', hearing: '청각장애', speech: '언어장애', intellectual: '지적장애', autism: '자폐성장애', mental: '정신장애', kidney: '신장장애', heart: '심장장애', respiratory: '호흡기장애', liver: '간장애', face: '안면장애', stoma: '장루·요루장애', epilepsy: '뇌전증장애' };
const SEV_LABEL = { severe: '심한 장애', mild: '심하지 않은 장애' };
const NAMES = { activity_support: '활동지원', day_activity: '주간활동', after_school: '방과후활동', dev_rehab: '발달재활' };

const floor10 = (n) => Math.floor(n / 10) * 10;
const lostMin = (krw) => Math.round((krw / RATE) * 60);
const disp30 = (m) => (m == null ? null : Math.round(m / 30) * 30);

// 바우처 하나의 기준액·시간 (BudgetCalculator)
function base(b, all) {
  const dayExt = all.some((x) => x.type === 'day_activity' && x.plan_type === 'extended');
  const o = b.override;
  if (b.type === 'activity_support') {
    const t = TIERS.find((x) => x.tier === b.tier);
    if (!t && !o?.monthly_krw) return { type: b.type, base_monthly_krw: null, adjusted_monthly_krw: null, deduction_krw: 0, monthly_minutes: o?.monthly_hours ? o.monthly_hours * 60 : null, tier_status: 'example', example: true };
    const baseKrw = t?.monthly_krw ?? o.monthly_krw;
    const adj = o?.monthly_krw ?? (dayExt ? t.monthly_krw_day_extended : t.monthly_krw);
    const hours = o?.monthly_hours ?? (t ? t.hours - (dayExt ? 22 : 0) : null);
    return { type: b.type, base_monthly_krw: baseKrw, adjusted_monthly_krw: adj, deduction_krw: dayExt && t && !o?.monthly_krw ? 379000 : 0,
      deduction_hours: dayExt ? 22 : 0, monthly_minutes: hours == null ? null : hours * 60, tier_status: o ? 'user_entered' : 'confirmed', tier: b.tier };
  }
  if (b.type === 'day_activity') {
    const p = DAY_PLANS[b.plan_type] ?? DAY_PLANS.basic;
    const krw = o?.monthly_krw ?? p.monthly_krw;
    return { type: b.type, plan_type: b.plan_type, base_monthly_krw: p.monthly_krw, adjusted_monthly_krw: krw, deduction_krw: 0, monthly_minutes: (o?.monthly_hours ?? p.hours) * 60, tier_status: o ? 'user_entered' : 'estimated' };
  }
  if (b.type === 'after_school') {
    const krw = o?.monthly_krw ?? AFTER_SCHOOL.monthly_krw;
    return { type: b.type, base_monthly_krw: AFTER_SCHOOL.monthly_krw, adjusted_monthly_krw: krw, deduction_krw: 0, monthly_minutes: (o?.monthly_hours ?? AFTER_SCHOOL.hours) * 60, tier_status: o ? 'user_entered' : 'estimated' };
  }
  const v = o?.monthly_krw ?? DEV_GRADES[b.income_grade] ?? DEV_GRADES.da;
  return { type: b.type, income_grade: b.income_grade, base_monthly_krw: v, adjusted_monthly_krw: v, deduction_krw: 0, monthly_minutes: null,
    copay_krw: DEV_TOTAL - (DEV_GRADES[b.income_grade] ?? DEV_TOTAL), // 명세 밖
    tier_status: o ? 'user_entered' : 'confirmed' };
}

function row(bb, ratio) {
  const budget = bb.example ? (EXAMPLE.budget_krw * ratio) / EXAMPLE.at_ratio : floor10((bb.adjusted_monthly_krw * ratio) / 100);
  if (bb.type === 'dev_rehab') {
    return { ratio, budget_krw: budget, care_minutes_lost: null, care_minutes_lost_display: null, remaining_minutes: null,
      remaining_krw: bb.adjusted_monthly_krw - budget }; // 명세 밖: A7 「○○원 이용」
  }
  const lost = lostMin(budget);
  return { ratio, budget_krw: budget, care_minutes_lost: lost, care_minutes_lost_display: disp30(lost),
    remaining_minutes: bb.monthly_minutes == null ? null : bb.monthly_minutes - lost };
}

const resolveRatio = (b) => (b.ratio == null ? 10 : b.ratio); // D3 순서 대신 mock은 10%로 추천

function previewWarnings(benefits) {
  const has = (t) => benefits.some((b) => b.type === t);
  const dayExt = benefits.some((b) => b.type === 'day_activity' && b.plan_type === 'extended');
  const w = [];
  if (has('activity_support') && dayExt) {
    w.push({ code: 'ACTIVITY_REDUCED_BY_DAY_EXTENDED', message: '주간활동 확장형을 함께 받아 활동지원 월 한도액이 22시간만큼 줄었어요.' });
    w.push({ code: 'COPAY_FLAT_20000_EXEMPT_IF_DAY', message: '확장형을 함께 쓰면 활동지원 본인부담금이 면제될 수 있어요. 통지서를 확인해 주세요.' });
  }
  if (benefits.length >= 2) w.push({ code: 'SAME_TIME_NOT_ALLOWED', message: '같은 시간대에는 서비스를 함께 쓸 수 없습니다.' });
  if (has('day_activity') && has('dev_rehab')) w.push({ code: 'DAY_AND_DEV_REHAB_CHECK', message: '주간활동은 18세 이상, 발달재활은 재학 중이면 20세가 되는 달까지 받습니다. 두 결정 통지서를 확인하고 금액이 다르면 직접 넣어 주세요.' });
  benefits.forEach((b, i) => {
    if (b.type === 'activity_support' && b.tier == null && !b.override?.monthly_krw) w.push({ code: 'BUDGET_EXAMPLE_AVERAGE', message: '급여 구간을 몰라서 평균 개인예산(20% 기준 월 42만 원)으로 계산한 예시예요.' });
    if (b.override) w.push({ code: 'BUDGET_USER_ENTERED', message: '직접 넣은 금액으로 계산했어요.' });
    const t = TIERS.find((x) => x.tier === b.tier);
    if (b.type === 'activity_support' && t && b.override?.monthly_krw > t.monthly_krw) {
      w.push({ code: 'OVERRIDE_CAPPED_TO_NATIONAL', message: `고시 금액(${t.monthly_krw.toLocaleString()}원)보다 커서 고시 금액으로 계산해요. 시·도 추가지원은 빼고 넣어 주세요.`, field: `benefits[${i}].override.monthly_krw` });
    }
  });
  if (has('day_activity') || has('after_school')) w.push({ code: 'PRICE_ESTIMATED', message: '주간활동·방과후활동 금액은 예산편성단가로 계산한 예상 금액이에요.' });
  if (has('dev_rehab')) w.push({ code: 'PRICE_BASIS_UNCONFIRMED', message: '발달재활 전환 기준(지원액 또는 총 구매력)은 사무국 확인 중이에요. 지금은 지원액 기준이에요.' });
  return w;
}

function preview(benefits, ratios = [0, 10, 15, 20]) {
  const by = benefits.map((b) => {
    const bb = base(b, benefits);
    // OVERRIDE_CAPPED_TO_NATIONAL: 계산은 고시 금액으로
    const t = TIERS.find((x) => x.tier === b.tier);
    if (b.type === 'activity_support' && t && b.override?.monthly_krw > t.monthly_krw) bb.adjusted_monthly_krw = t.monthly_krw;
    const { example, ...shown } = bb;
    return { ...shown, rows: ratios.map((r) => row(bb, r)), _bb: bb };
  });
  const chosen = by.map((x, i) => (benefits[i].ratio == null ? null : row(x._bb, benefits[i].ratio)));
  const hourly = chosen.filter((c, i) => c && benefits[i].type !== 'dev_rehab');
  const total = {
    budget_krw: chosen.reduce((s, c) => s + (c?.budget_krw ?? 0), 0),
    care_minutes_lost: hourly.length ? hourly.reduce((s, c) => s + c.care_minutes_lost, 0) : null,
    is_example: by.some((x) => x._bb.example),
  };
  by.forEach((x) => delete x._bb);
  return { by_benefit: by, total };
}

// 비율을 정한 PlanInput 전체의 월 전환액·줄어드는 분
function planBudget(input) {
  const resolved = input.benefits.map((b) => ({ ...b, ratio: resolveRatio(b) }));
  const p = preview(resolved, []);
  return { budget: p.total.budget_krw, lost: p.total.care_minutes_lost ?? 0, resolved };
}

// ── 선택지 (Figma B3 두 계획) ──
const MONTHS = [5, 6, 7, 8, 9, 10];
function buildOption(def, input) {
  const { budget, lost } = planBudget(input);
  const confirmed = input.needs.filter((n) => n.confirmed !== false);
  const total = Math.max(confirmed.length, 1);
  let bal = 0;
  const months = MONTHS.map((m) => {
    const oneTime = def.one_time_items.filter((x) => x.month === m).reduce((s, x) => s + x.amount_krw, 0);
    const spend = def.monthly_cost_krw + oneTime;
    bal += budget - spend;
    return { month: m, budget_krw: budget, spend_krw: spend, prepay_krw: spend, balance_krw: bal };
  });
  const oneTimeTotal = def.one_time_items.reduce((s, x) => s + x.amount_krw, 0);
  const maxPrepay = Math.max(...months.map((m) => m.prepay_krw));
  const c = input.constraints;
  const blocked = [];
  if (months.some((m) => m.balance_krw < -(c.extra_pay_available_krw ?? 0) * (MONTHS.indexOf(m.month) + 1))) blocked.push('BUDGET_SHORT');
  if (c.cash_available_krw != null && maxPrepay > c.cash_available_krw + (c.extra_pay_available_krw ?? 0)) blocked.push('CASH_LIMIT');
  return {
    id: def.id, kind: def.kind, title: def.title, subtitle: def.subtitle ?? null, recommended: def.recommended, status: blocked.length ? 'hold' : 'ok',
    ratio: resolveRatio(input.benefits[0] ?? {}), budget_krw: budget, monthly_cost_krw: def.monthly_cost_krw, one_time_cost_krw: oneTimeTotal,
    remaining_krw: budget - def.monthly_cost_krw, care_minutes_lost: lost, care_minutes_lost_display: disp30(lost),
    coverage: { covered: total, total }, fill_rate: def.fill_rate,
    items: def.items, uncovered: [], why: def.why, hard_filter: { passed: !blocked.length, blocked },
    six_month_cost_krw: def.monthly_cost_krw * 6 + oneTimeTotal, one_time_items: def.one_time_items, months,
  };
}
const OPTION_DEFS = [
  {
    id: 'opt_need_only', kind: 'need_only', title: '요청하신 서비스 중심', recommended: true, monthly_cost_krw: 240000, fill_rate: 0.68,
    items: [
      { service: 'counseling', label: '마음 상담', monthly_krw: 120000, price_status: 'estimated' },
      { service: 'swimming', label: '수영', monthly_krw: 80000, price_status: 'estimated' },
      { service: 'mobility', label: '이동 지원(콜택시·택시)', monthly_krw: 40000, price_status: 'estimated' },
    ],
    one_time_items: [],
    why: [
      { code: 'SAID_NEED', need_id: 'n2', service: 'counseling', text: '말씀하신 ‘상담’ 때문에 넣었어요' },
      { code: 'SAID_NEED', need_id: 'n1', service: 'swimming', text: '말씀하신 ‘수영’ 때문에 넣었어요' },
      { code: 'MOBILITY', service: 'mobility', text: '혼자 이동하기 어렵다고 하셔서 넣었어요' },
    ],
  },
  {
    id: 'opt_broader', kind: 'broader', title: '재활 치료와 보조기기 추가', subtitle: '매달 10만 1,500원씩 남겨 10월에 보조기기를 구입하는 예시입니다.',
    recommended: false, monthly_cost_krw: 365000, fill_rate: 1.0,
    items: [
      { service: 'counseling', label: '마음 상담', monthly_krw: 120000, price_status: 'estimated' },
      { service: 'swimming', label: '수영', monthly_krw: 80000, price_status: 'estimated' },
      { service: 'mobility', label: '이동 지원(콜택시·택시)', monthly_krw: 40000, price_status: 'estimated' },
      { service: 'rehab', label: '재활 치료', monthly_krw: 125000, price_status: 'estimated' },
    ],
    one_time_items: [{ service: 'assistive_device', label: '보조기기', amount_krw: 600000, month: 10 }],
    why: [
      { code: 'SAID_NEED', service: 'counseling', text: '말씀하신 ‘상담’ 때문에 넣었어요' },
      { code: 'BROADER', service: 'rehab', text: '몸 건강을 더 채우려고 재활 치료를 넣었어요' },
      { code: 'SAVE_FOR_ONE_TIME', service: 'assistive_device', text: '남는 예산을 모아 10월에 보조기기를 사는 예시예요' },
    ],
  },
];
const OTHER_PROGRAMS = [
  { name: '장애인스포츠강좌이용권', level: 'central', target: '만 12~64세 등록장애인', how_to_apply: '주민센터 또는 온라인',
    why: '운동 비용을 다른 예산으로 먼저 지원받을 수 있습니다.', services: ['swimming', 'fitness'], source: { title: '복지로 복지서비스 목록', checked_at: '2026-12-13' } },
];

function noBudget(input) { return planBudget(input).budget === 0; }

// ── 세부 계획 자원 (type별 Resource 카드) ──
function resourcesFor(service, input) {
  const sgg = input.profile.sigungu ?? '이 지역';
  const pilot = PILOT.has(`${input.profile.sido} ${input.profile.sigungu}`);
  const src = (title, id) => ({ title, dataset_id: id, url: null, checked_at: '2026-12-16' });
  switch (service) {
    case 'counseling': return { resources: [
      { type: 'facility', label: '상담 문의 기관', title: `${input.profile.sido ?? ''}장애인종합복지관`, facility_kind: '장애인복지관', scope: 'same_sigungu',
        note: '상담 가능 여부와 이용료는 확인이 필요합니다.', source: src('사회복지시설정보 (공공데이터포털 15001848)', '15001848') }] };
    case 'swimming': return { resources: [], not_found: true, not_found_text: `${sgg} 자료에서 이용 가능한 수영장을 확인하지 못했습니다. 가까운 수영장은 담당자와 함께 확인해 주세요.`, not_found_label: '수영장' };
    case 'mobility': return { resources: [
      { type: 'mobility_center', label: '이동 지원 문의 기관', title: `${sgg} 교통약자 이동지원센터`, scope: 'same_sigungu',
        details: { fare: '기본요금 1,000원(3km 이내) · km당 300원 · 한 번에 최대 4,500원', hours: '24시간', target: '보행상 장애가 심한 장애인', vehicles_available: pilot ? 7 : null },
        fetched_at: pilot ? '2026-12-19 09:00' : null, source: src('교통약자 이동지원 현황 (공공데이터포털 15140825)', '15140825') }] };
    case 'rehab': return { resources: [
      { type: 'provider_count', label: '재활 치료 제공기관', count: 5, quality_grade: { grade_counts: { A: 3 } }, scope: 'same_sigungu', source: src('사회서비스 제공기관 정보', null) }] };
    case 'assistive_device': return { resources: [
      { type: 'assistive_device', label: '보조기기 예시', examples: ['전동 높이조절 책상', '확대독서기'], price: { status: 'inquire' }, scope: 'same_sido', distance_km: 12.4, source: src('보조기기 품목 정보', null) }] };
    default: return { resources: [] };
  }
}
const ASSUMPTION = { counseling: '월 2회, 회당 6만 원으로 계산했습니다.', swimming: '월 수강료는 8만 원으로 가정했습니다.', mobility: '월 교통비는 4만 원으로 가정했습니다.', rehab: '월 5회, 회당 2만 5,000원으로 가정했습니다.' };
const REASON = { counseling: '상담을 받고 싶다는 요청을 반영했습니다.', swimming: '수영을 배우고 싶다는 요청을 반영했습니다.', mobility: '혼자 이동하기 어렵다는 의견을 반영해 상담실과 수영장까지의 교통비를 포함했습니다.', rehab: '몸 건강을 더 채우려고 넣었습니다.' };

// ── needs/parse 규칙 ──
const PARSE_RULES = [
  ['수영', 'physical_health', 'swimming', '수영', 'want'],
  ['상담', 'mental_health', 'counseling', '상담', 'need'],
  ['이동', 'mobility', 'mobility', '이동 지원', 'need'],
  ['몸 건강', 'physical_health', 'fitness', '운동', 'want'],
  ['마음 건강', 'mental_health', 'counseling', '상담', 'need'],
  ['밖에 다니기', 'mobility', 'mobility', '이동 지원', 'need'],
  ['일하', 'work', null, '일자리', 'want'],
  ['배우', 'learning', null, '배우기', 'want'],
  ['취미', 'leisure', null, '취미 활동', 'want'],
  ['집', 'housing', null, '집 관련 도움', 'need'],
  ['매일의 생활', 'daily_living', null, '생활 도움', 'need'],
];
const BLOCKED = ['술', '담배', '복권', '도박'];
function parseRule(text) {
  const needs = [];
  PARSE_RULES.forEach(([kw, domain, item, label, kind]) => {
    const at = text.indexOf(kw);
    if (at < 0 || needs.some((n) => n.domain === domain)) return;
    const s0 = Math.max(text.lastIndexOf(',', at), text.lastIndexOf('.', at)) + 1;
    const ends = [text.indexOf(',', at), text.indexOf('.', at)].filter((x) => x >= 0);
    const e0 = ends.length ? Math.min(...ends) : text.length;
    const start = s0 + (text.slice(s0, e0).length - text.slice(s0, e0).trimStart().length);
    needs.push({ id: `n${needs.length + 1}`, domain, item, label, kind, evidence: { text: text.slice(start, e0).trim(), start, end: e0 }, confirmed: false });
  });
  if (!needs.length) needs.push({ id: 'n1', domain: 'daily_living', item: null, label: '생활 도움', kind: 'need', evidence: null, confirmed: false });
  return needs;
}

const routeFails = (name) => flags.get('fail') === name;
const SERVER_DOWN = () => fail('NETWORK', '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');

export const mockHandlers = {
  'GET /health': () => ok({ status: 'ok', llm_available: flags.get('ai') === '1', llm_model: null, engine_version: '2.1.0', data_version: '2026-12-16', pilot_regions: [...PILOT] }),

  'GET /meta/options': () => ok({
    age_groups: [
      { code: 'infant', label: '영유아', desc: '0–5세' },
      { code: 'child', label: '어린이', desc: '6–11세' },
      { code: 'teen', label: '청소년', desc: '12–17세' },
      { code: 'young_adult', label: '청년(18–19세)', desc: '18–19세', asks_student: true },
      { code: 'youth', label: '청년', desc: '20–39세' },
      { code: 'middle', label: '중장년', desc: '40–64세' },
    ],
    disability_types: ['지체', '뇌병변', '시각', '청각', '언어', '지적', '자폐성', '정신', '신장', '심장', '호흡기', '간', '안면', '장루·요루', '뇌전증']
      .map((l, i) => ({ code: ['physical', 'brain_lesion', 'visual', 'hearing', 'speech', 'intellectual', 'autism', 'mental', 'kidney', 'heart', 'respiratory', 'liver', 'face', 'stoma', 'epilepsy'][i], label: `${l}장애` })),
    severities: [
      { code: 'severe', label: '심한 장애' },
      { code: 'mild', label: '심하지 않은 장애' },
      { code: 'unknown', label: '잘 모르겠어요', desc: '괜찮아요. 나중에 확인해도 돼요' },
    ],
    domains: [
      { code: 'physical_health', label: '몸 건강', icon: '🏃' }, { code: 'mental_health', label: '마음 건강', icon: '🌿' },
      { code: 'housing', label: '집', icon: '🏠' }, { code: 'daily_living', label: '매일의 생활', icon: '☀️' },
      { code: 'work', label: '일하기', icon: '💼' }, { code: 'learning', label: '배우기', icon: '📚' },
      { code: 'leisure', label: '취미와 여가', icon: '🎨' }, { code: 'mobility', label: '밖에 다니기', icon: '🚌' },
    ],
  }),

  // sido 없이 부르면 시·도 이름 목록 (명세 밖: 목록 응답 모양은 명세에 없음)
  'GET /meta/regions': (_b, path) => {
    const sido = new URLSearchParams(path.split('?')[1] ?? '').get('sido');
    if (!sido) return ok({ sido: Object.keys(REGIONS) });
    if (!REGIONS[sido]) return fail('NOT_FOUND', '없는 지역이에요. 다시 골라 주세요.', 'profile.sido');
    return ok({ sido, sigungu: REGIONS[sido].map((s, i) => ({ code: `${sido}-${i}`, name: s, pilot: PILOT.has(`${sido} ${s}`), program_level: PILOT.has(`${sido} ${s}`) })) });
  },

  'GET /meta/services': () => ok({ services: [
    { code: 'counseling', label: '마음 상담', domain: 'mental_health', kind: 'service', scope: 'local' },
    { code: 'fitness', label: '운동', domain: 'physical_health', kind: 'service', scope: 'local' },
    { code: 'mobility', label: '이동 지원', domain: 'mobility', kind: 'service', scope: 'local' },
    { code: 'assistive_device', label: '보조기기', domain: 'daily_living', kind: 'purchase', scope: 'national' },
  ] }),

  'GET /meta/benefit-tiers': () => ok({
    benefit_type: 'activity_support', hourly_rate_krw: RATE, max_ratio: 20, tiers: TIERS,
    example: { ...EXAMPLE, source: '복지부 보도참고자료 2026.1.15. 1쪽' },
    amount_choices_krw: [],
    input_hint: '국비 활동지원급여 금액만 넣어 주세요 (시·도 추가지원 제외)',
    eligibility: ELIGIBILITY,
    others: [
      { type: 'day_activity', plans: [{ plan_type: 'basic', ...DAY_PLANS.basic }, { plan_type: 'extended', ...DAY_PLANS.extended }], hourly_rate_krw: RATE, status: 'estimated' },
      { type: 'after_school', ...AFTER_SCHOOL, hourly_rate_krw: RATE, status: 'estimated' },
      { type: 'dev_rehab', total_purchase_krw: DEV_TOTAL, grades: Object.entries(DEV_GRADES).map(([income_grade, voucher_krw]) => ({ income_grade, voucher_krw })), status: 'confirmed' },
    ],
  }),

  'GET /meta/glossary': () => ok({ terms: [
    { term: '개인예산', plain: '받는 바우처 급여의 일부를 내가 고른 서비스에 쓸 수 있게 옮긴 돈', sign_video_url: null, source: { title: '보건복지부' } },
    { term: '정산', plain: '먼저 낸 돈의 영수증을 내고, 인정된 만큼 돌려받는 일', sign_video_url: null, source: { title: '보건복지부' } },
  ] }),

  'POST /budget/preview': (body) => {
    if (routeFails('preview')) return SERVER_DOWN();
    const benefits = body?.benefits ?? [];
    if (!benefits.length) return fail('INVALID_INPUT', '바우처를 하나 이상 골라 주세요.', 'benefits');
    if (benefits.some((b) => b.type === 'day_activity') && benefits.some((b) => b.type === 'after_school')) {
      return fail('BENEFIT_NOT_ELIGIBLE', '주간활동과 방과후활동은 함께 받을 수 없어요.', 'benefits');
    }
    return ok(preview(benefits, body.ratios), previewWarnings(benefits));
  },

  'POST /needs/parse': (body) => {
    const text = (body?.text ?? '').trim();
    if (!text) return fail('INVALID_INPUT', '하고 싶은 일을 적거나 골라 주세요.', 'text');
    if (text.length > 500) return fail('TEXT_TOO_LONG', `500자까지 쓸 수 있어요. 지금 ${text.length}자예요.`, 'text');
    if (body.engine === 'llm') {
      const baseNeeds = body.base ?? parseRule(text);
      const extra = !baseNeeds.some((n) => n.domain === 'leisure') && /친구|여행|영화/.test(text)
        ? [{ id: `n${baseNeeds.length + 1}`, domain: 'leisure', item: null, label: '여가 활동', kind: 'want', evidence: null, confirmed: false }] : [];
      return ok({ engine: 'llm', masked_text: text, masked_fields: [], needs: [...baseNeeds, ...extra],
        priority: [...new Set([...baseNeeds, ...extra].map((n) => n.domain))], mobility_difficulty: /이동|혼자 다니/.test(text) || null,
        blocked_mentions: [], diff: extra.map((n) => ({ op: 'add', need_id: n.id, field: null, before: null, after: n })), llm_status: 'ok' });
    }
    const needs = parseRule(text);
    return ok({ engine: 'rule', masked_text: text, masked_fields: [], needs, priority: [...new Set(needs.map((n) => n.domain))],
      mobility_difficulty: /이동|혼자 다니/.test(text) ? true : null,
      blocked_mentions: BLOCKED.filter((b) => text.includes(b)).map((b) => ({ text: b, reason: '개인예산으로 살 수 없는 물건이에요' })),
      diff: [], llm_status: 'not_called' });
  },

  'POST /plans/options': (body) => {
    if (routeFails('options')) return SERVER_DOWN();
    const input = body.input;
    if (!input.needs?.length) return fail('INVALID_INPUT', '필요한 지원을 하나 이상 골라 주세요.', 'needs');
    const recommended_ratios = input.benefits.map((b) => ({ type: b.type, ratio: resolveRatio(b) }));
    if (noBudget(input)) return ok({ status: 'no_budget', recommended_ratio: 0, recommended_ratios, options: [], uncovered_reasons: [], other_programs_first: OTHER_PROGRAMS });
    const options = OPTION_DEFS.map((d) => buildOption(d, input)).filter((o) => o.status === 'ok' && !input.locks.excluded.some((x) => o.items.every((i) => i.service === x)));
    const w = [{ code: 'PRICE_ESTIMATED', message: '수영·상담 가격은 가정 금액이에요' }];
    if (input.benefits.some((b) => b.type === 'activity_support' && b.ratio !== 0)) w.push({ code: 'COPAY_DEDUCTED_AT_SETTLEMENT', message: '정산할 때 기존 활동지원 본인부담금이 먼저 공제될 수 있어요.' });
    return ok({
      status: options.length ? 'ok' : 'hold', recommended_ratio: recommended_ratios[0]?.ratio ?? null, recommended_ratios, options,
      uncovered_reasons: options.length ? [] : [{ need_id: null, reason: 'budget_short', text: '옮기는 금액이나 먼저 낼 수 있는 금액이 계획에 드는 돈보다 적어요.', ask_where: '장애인복지관 상담' }],
      other_programs_first: OTHER_PROGRAMS,
    }, w);
  },

  'POST /plans/detail': (body) => {
    if (routeFails('detail')) return SERVER_DOWN();
    const def = OPTION_DEFS.find((d) => d.id === body.option_id);
    if (!def) return fail('NOT_FOUND', '고른 계획을 찾지 못했어요. 선택지를 다시 계산할게요.', 'option_id');
    const o = buildOption(def, body.input);
    const items = [...def.items.map((it) => ({ ...it, one_time_krw: 0 })), ...def.one_time_items.map((x) => ({ service: x.service, label: x.label, monthly_krw: 0, one_time_krw: x.amount_krw, month: x.month, price_status: 'inquire' }))]
      .map((it) => ({ ...it, reason: REASON[it.service] ?? null, assumption: ASSUMPTION[it.service] ?? null, why: def.why.filter((w) => w.service === it.service),
        ...resourcesFor(it.service, body.input), more_resources: false }));
    return ok({ budget_krw: o.budget_krw, monthly_cost_krw: o.monthly_cost_krw, one_time_cost_krw: o.one_time_cost_krw, remaining_krw: o.remaining_krw,
      months: o.months, items, other_programs_first: OTHER_PROGRAMS, local_support: [] }, [{ code: 'PRICE_ESTIMATED', message: '수영·상담 가격은 가정 금액이에요' }]);
  },

  'POST /simulate/ratios': (body) => {
    if (routeFails('simulate')) return SERVER_DOWN();
    const { input, target_benefit: target } = body;
    const idx = input.benefits.findIndex((b) => b.type === target);
    if (idx < 0) return fail('INVALID_INPUT', '비교할 바우처를 찾지 못했어요.', 'target_benefit');
    const p = preview(input.benefits, body.ratios);
    const bb = p.by_benefit[idx];
    const min = input.constraints.min_care_minutes;
    const cur = resolveRatio(input.benefits[idx]);
    const rows = bb.rows.map((r) => ({ ...r,
      meets_min_care: target === 'activity_support' ? (min == null || r.remaining_minutes == null || r.remaining_minutes >= min) : null,
      fill_rate: r.ratio === 0 ? 0 : 0.68 }));
    const okRows = rows.filter((r) => r.ratio > 0 && r.meets_min_care !== false);
    const rec = okRows[0]?.ratio ?? 0;
    rows.forEach((r) => { r.recommended = r.ratio === rec; r.current = r.ratio === cur; });
    const name = NAMES[target];
    const insight = target === 'dev_rehab'
      ? { code: 'SAME_FILL_MORE_LOSS', text: `더 옮겨도 채워지는 정도는 같고, ${name} 이용 금액만 더 줄어요.` }
      : { code: 'SAME_FILL_MORE_LOSS', text: `더 옮겨도 채워지는 정도는 같고, ${name} 시간만 더 줄어요.` };
    const recRow = rows.find((r) => r.recommended);
    if (recRow?.remaining_minutes != null) insight.title = `${rec}% 전환 시 월 약 ${Math.round(recRow.remaining_minutes / 60)}시간 유지`; // 명세 밖
    return ok({ rows, insight });
  },

  'POST /plans/revise': (body) => {
    const input = structuredClone(body.input);
    const parsed = body.commands ?? [];
    parsed.forEach((c) => {
      if (c.op === 'set_ratio') { const b = input.benefits.find((x) => x.type === (c.target ?? x.type)); if (b) b.ratio = c.value; }
      if (c.op === 'exclude') input.locks.excluded = [...new Set([...input.locks.excluded, c.target])];
      if (c.op === 'fix') input.locks.fixed = [...new Set([...input.locks.fixed, c.target])];
      if (c.op === 'set_priority') input.priority = c.value;
    });
    return ok({ parsed_commands: parsed, source: 'buttons', updated_input: input, before: null, after: null, diff: [] },
      parsed.length ? [] : [{ code: 'REVISE_NOT_UNDERSTOOD', message: '단추로 골라 주세요.' }]);
  },

  'POST /eligibility/check': (body) => {
    const q = String(body?.item_text ?? '').replace(/\s/g, '');
    if (!q) return fail('INVALID_INPUT', '물건 이름을 적어 주세요.', 'item_text');
    const m = SPEND_CASES.filter(([item, , purpose]) => { const n = item.replace(/\s/g, ''); return n.includes(q) || q.includes(n.split(':')[0]) || purpose.replace(/\s/g, '').includes(q); })
      .sort((a, b) => a[3] - b[3])[0];
    const verdict = !m ? 'conditional' : m[4] === 'ok' ? 'allowed' : m[4] === 'no' ? 'forbidden' : 'conditional';
    const message = !m ? `‘${body.item_text}’와 비슷한 사례가 아직 없어요. 왜 필요한지 담당자와 이야기해 보세요.`
      : verdict === 'allowed' ? `시범사업에서 ‘${m[2]}’ 목적으로 산 사례가 있어요.`
        : verdict === 'forbidden' ? `‘${m[2]}’ 사례는 대부분 인정되지 않았어요.`
          : `‘${m[2]}’ 사례는 이유에 따라 판단이 달랐어요. 담당자 확인이 필요해요.`;
    return ok({ item: body.item_text, verdict, category: m ? m[1] : 'unknown', message,
      rule: { rule_id: 'R-CASE-2025', status: 'confirmed', source: { title: '개인예산제 시범사업 지출 쟁점 사례 (2025)' } } });
  },

  'POST /report': (body) => {
    const { input, option_id } = body;
    if (noBudget(input)) return ok({ status: 'no_budget', notice: '모든 바우처를 0%로 골라 기존 급여를 그대로 쓰는 쪽을 골랐어요. 계획서를 만들지 않아요.' });
    const def = OPTION_DEFS.find((d) => d.id === option_id);
    if (!def) return fail('NOT_FOUND', '고른 계획을 찾지 못했어요.', 'option_id');
    const o = buildOption(def, input);
    const pilot = PILOT.has(`${input.profile.sido} ${input.profile.sigungu}`);
    const act = input.benefits.find((b) => b.type === 'activity_support');
    const actBase = act ? base(act, input.benefits) : null;
    const budgetBasis = input.benefits.some((b) => b.override) ? 'user_entered' : act && act.tier == null ? 'example' : 'confirmed';
    const services = input.benefits.map((b) => {
      if (b.type === 'activity_support') return `활동지원 ${b.tier ? `${b.tier}구간` : '구간 모름'} · 월 ${resolveRatio(b)}% 전환 가정`
        + (actBase?.monthly_minutes && input.constraints.min_care_minutes ? `\n전환 후 약 ${Math.round((actBase.monthly_minutes - o.care_minutes_lost) / 60)}시간 유지 (필수 ${input.constraints.min_care_minutes / 60}시간)` : '');
      return `${NAMES[b.type]} · 월 ${resolveRatio(b)}% 전환 가정`;
    }).join('\n');
    const prio = input.priority.map((d, i) => { const n = input.needs.filter((x) => x.domain === d); return n.length ? `${i + 1}순위 ${n.map((x) => x.label).join(', ')}` : null; }).filter(Boolean).join('\n');
    return ok({
      title: '개인예산 이용계획서', is_draft: true,
      notice: `${input.profile.sigungu} ${pilot ? '' : '모의 계산을 '}바탕으로 한 상담용 초안입니다.\n인쇄 후 빈칸을 작성해 주세요.`,
      sections: [
        { no: 1, title: '기본 정보', fields: [{ label: '이름', value: null, write_by_hand: true }, { label: '장애 유형 및 정도', value: `${input.profile.disability_types.map((c) => DIS_LABEL[c] ?? c).join(', ')} / ${SEV_LABEL[input.profile.severity] ?? '정도 확인 필요'}`, draft: true }] },
        { no: 2, title: '지원인 및 가족', fields: [{ label: '지원인 · 가족', value: null, write_by_hand: true }] },
        { no: 3, title: '현재 이용 중인 서비스', fields: [{ label: null, value: services }] },
        { no: 4, title: '필요한 도움', fields: [{ label: null, value: prio }] },
        { no: 5, title: '개인예산으로 이용할 서비스', fields: [{ label: null, value: def.items.map((i) => i.label).join(', ') }] },
      ],
      budget_table: { period_months: 6, rows: [...def.items.map((i) => ({ service: i.service, label: i.label, amount_krw: i.monthly_krw * 6, plan: null, goal_link: null })),
        ...def.one_time_items.map((x) => ({ service: x.service, label: `${x.label} (${x.month}월 1회)`, amount_krw: x.amount_krw, plan: null, goal_link: null }))],
      total_krw: o.six_month_cost_krw, budget_total_krw: o.budget_krw * 6 },
      summary: { monthly_cost_krw: o.monthly_cost_krw, care_minutes_lost: o.care_minutes_lost, care_minutes_lost_display: o.care_minutes_lost_display,
        six_month_total_krw: o.six_month_cost_krw, balance_end_krw: o.months.at(-1).balance_krw, priority: input.priority },
      entered_by: input.entered_by, sources: ['장애인활동지원 급여비용 등에 관한 고시 제2025-226호'], budget_basis: budgetBasis,
    });
  },

  'POST /explain': () => ok({ text: null, source: 'template', verified: true, tts_text: null }),
  'POST /easy-text': (body) => ok({ easy_text: body.text, source: 'original', numbers_kept: true }),
};
