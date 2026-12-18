import { USE_MOCK, API_BASE, MOCK_DELAY_MS } from './config.js';
import { mockHandlers } from './mock/handlers.js';

// 서버 에러를 화면에서 쓰기 쉽게 감싼 것
export class ApiError extends Error {
  constructor({ code, message, field }) {
    super(message);
    this.code = code;
    this.field = field ?? null; // 예: "benefits[0].ratio" → 해당 입력 칸 아래에 표시
  }
}

async function request(method, path, body) {
  let json;
  if (USE_MOCK) {
    const key = `${method} ${path.split('?')[0]}`;
    const handler = mockHandlers[key];
    if (!handler) throw new ApiError({ code: 'NO_MOCK', message: `가짜 응답이 없어요: ${key}` });
    await new Promise((r) => setTimeout(r, MOCK_DELAY_MS));
    json = structuredClone(handler(body, path));
  } else {
    let res;
    try {
      res = await fetch(API_BASE + path, {
        method,
        headers: body ? { 'Content-Type': 'application/json; charset=utf-8' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      json = await res.json();
    } catch {
      throw new ApiError({ code: 'NETWORK', message: '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' });
    }
  }

  if (!json.success) throw new ApiError(json.error ?? { code: 'UNKNOWN', message: '알 수 없는 오류예요.' });
  // hold, llm_used=false 는 오류가 아님 → 그대로 data로 돌려줌
  return { data: json.data, warnings: json.warnings ?? [], meta: json.meta ?? {} };
}

const post = (path, body) => request('POST', path, body);
const getReq = (path) => request('GET', path);
const map = (p, fn) => (USE_MOCK ? p : p.then((r) => ({ ...r, data: fn(r.data) })));

// ── 엔드포인트 (프론트개발명세 5절 · Notion 12-19 기준) ──
const RATIOS = [0, 10, 15, 20];
const profileOf = (input) => ({ age_group: input.profile.age_group, disability_types: input.profile.disability_types });

export const api = {
  health: () => getReq('/health'),

  // meta: 참조 데이터 → 한 번 받으면 캐시 (staleTime: Infinity)
  options: cached(() => getReq('/meta/options')),
  benefitTiers: cached(() => map(getReq('/meta/benefit-tiers'), (d) => {
    const tiers = (type) => d.benefits.find((b) => b.type === type)?.tiers ?? [];
    return {
      tiers: tiers('activity_support').map((t) => ({ tier: Number(t.tier_key), hours: t.hours, monthly_krw: t.monthly_krw })),
      others: [
        { type: 'day_activity', plans: tiers('day_activity').map((t) => ({ plan_type: t.tier_key, hours: t.hours, monthly_krw: t.monthly_krw })) },
        { type: 'dev_rehab', grades: tiers('dev_rehab').map((t) => ({ income_grade: t.tier_key, voucher_krw: t.monthly_krw })) },
      ],
    };
  })),
  services: cached(() => getReq('/meta/services')),
  glossary: (terms) => getReq(`/meta/glossary?terms=${encodeURIComponent(terms.join(','))}`),
  regions: (sido) => map(getReq(`/meta/regions${sido ? `?sido=${encodeURIComponent(sido)}` : ''}`), (d) => (sido
    ? { sido, sigungu: d.regions.map((r) => ({ code: r.sigungu_code, name: r.sigungu, pilot: r.is_pilot, program_level: r.program_level })) }
    : { sido: d.sido_list })),

  // 계산
  budgetPreview: (benefits) => (USE_MOCK
    ? post('/budget/preview', { benefits, ratios: RATIOS })
    : map(post('/budget/preview', {
      benefits: benefits.map((b) => ({ type: b.type, tier: b.tier ?? b.plan_type ?? b.income_grade })),
      ratios: RATIOS.filter((r) => r > 0),
    }), (d) => byBenefit(d, benefits))),
  parseNeeds: ({ engine, text, input, inputMode, base = null }) =>
    post('/needs/parse', { engine, text, profile: profileOf(input), input_mode: inputMode, base }),
  planOptions: (input) => map(post('/plans/options', { input }), (d) => ({
    ...d, recommended_ratios: input.benefits.map((b) => ({ type: b.type, ratio: b.ratio ?? d.recommended_ratio })),
  })),
  planDetail: (input, option) => map(post('/plans/detail', { input, option_id: option.id, option_kind: option.kind }), (d) => ({
    ...d, items: d.items.map((it) => ({ ...it, resources: it.resources.map((r) => ({ ...r, type: r.resource_type })) })),
  })),
  simulateRatios: (input, optionKind, targetBenefit) =>
    map(post('/simulate/ratios', { input, option_kind: optionKind, target_benefit: targetBenefit, ratios: RATIOS }), (d) => ({
      ...d, rows: d.rows.map((r) => ({ ...r, meets_min_care: r.feasible })),
    })),
  revise: (input, optionId, { message = null, commands = null }) =>
    post('/plans/revise', { input, option_id: optionId, message, commands }),
  checkItem: (itemText, input, purposeText = '') =>
    post('/eligibility/check', { item_text: itemText, purpose_text: purposeText, profile: profileOf(input) }),
  // BE는 option_kind·ratio로 받고 sections를 객체로 준다 → 화면이 쓰는 모양(명세 B7)으로 바꿈
  report: async (input, option) => {
    const res = await post('/report', { input, option_id: option.id, option_kind: option.kind, ratio: option.ratio ?? null });
    return USE_MOCK ? res : { ...res, data: toReport(res.data, (await api.options()).data) };
  },
  explain: (scope, options) => post('/explain', { scope, option_ids: options.map((o) => o.id), options }),
};

function byBenefit(d, benefits) {
  const by = d.benefits.map((b, i) => {
    const mins = b.hourly_rate_krw ? Math.round((b.monthly_benefit_krw / b.hourly_rate_krw) * 60) : null;
    const rows = [{ ratio: 0, budget_krw: 0, care_minutes_lost: 0 }, ...d.rows.map((r) => r.by_benefit[i])].map((r) => ({
      ...r, remaining_minutes: mins == null ? null : mins - r.care_minutes_lost, remaining_krw: b.monthly_benefit_krw - r.budget_krw,
    }));
    return { type: b.type, tier_status: b.tier_status, base_monthly_krw: b.base_monthly_krw, adjusted_monthly_krw: b.monthly_benefit_krw,
      deduction_krw: b.base_monthly_krw - b.monthly_benefit_krw, monthly_minutes: mins, rows };
  });
  const total = { budget_krw: by.reduce((s, x, i) => s + (x.rows.find((r) => r.ratio === benefits[i].ratio)?.budget_krw ?? 0), 0) };
  return { by_benefit: by, total };
}

function toReport(d, meta) {
  const s = d.sections, t = s.transfer, b = d.budget_table;
  const label = (list, c) => list?.find((x) => x.code === c)?.label ?? c;
  const notice = [s.checks?.pilot_notice, '인쇄 후 빈칸을 작성해 주세요.'].filter(Boolean).join('\n');
  if (!(t?.ratio > 0)) return { status: 'no_budget', notice };
  const p = s.profile;
  const services = s.benefits.map((x) => `${x.type_label} ${x.tier ? `${x.tier}구간` : '구간 모름'} · 월 ${t.ratio}% 전환 가정`
    + (x.type === 'activity_support' && t.care_hours_lost_text ? `\n활동지원 약 ${t.care_hours_lost_text} 감소` : '')).join('\n');
  const checks = [...(s.checks?.assumptions ?? []), ...(s.checks?.unconfirmed_prices?.length ? [`가격 확인 필요: ${s.checks.unconfirmed_prices.join(', ')}`] : [])];
  return {
    title: '개인예산 이용계획서', is_draft: true, notice,
    sections: [
      { no: 1, title: '기본 정보', fields: [{ label: '이름', value: null, write_by_hand: true },
        { label: '장애 유형 및 정도', value: `${p.disability_types.map((c) => label(meta.disability_types, c)).join(', ')} / ${label(meta.severities, p.severity)}`, draft: true }] },
      { no: 2, title: '지원인 및 가족', fields: [{ label: '지원인 · 가족', value: null, write_by_hand: true }] },
      { no: 3, title: '현재 이용 중인 서비스', fields: [{ label: null, value: services }] },
      { no: 4, title: '필요한 도움', fields: [{ label: null, value: s.needs.map((n, i) => `${i + 1}순위 ${n.label}${n.covered ? '' : ' (이번 계획에 못 담음)'}`).join('\n') }] },
      { no: 5, title: '개인예산으로 이용할 서비스', fields: [{ label: null, value: b.items.map((i) => i.label).join(', ') },
        ...(checks.length ? [{ label: '확인할 점', value: checks.join('\n') }] : [])] },
    ],
    budget_table: { period_months: t.months?.length || 6, rows: b.items.map((i) => ({ service: i.service, label: i.label, amount_krw: i.six_month_krw })),
      total_krw: b.six_month_total_krw, budget_total_krw: t.transfer_total_krw },
    summary: { balance_end_krw: t.carryover_end_krw },
    entered_by: p.entered_by, sources: s.checks?.sources ?? [],
  };
}

function cached(fn) {
  let p = null;
  return () => (p ??= fn().catch((e) => { p = null; throw e; }));
}
