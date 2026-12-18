// 고르는 값의 코드는 명세서 코드 그대로. 화면 글자는 label에만.

// 생활영역 8개 (서버 meta/options.domains가 오면 그걸 씀)
export const DOMAINS = [
  { code: 'physical_health', label: '몸 건강', icon: '🏃' },
  { code: 'mental_health', label: '마음 건강', icon: '🌿' },
  { code: 'housing', label: '집', icon: '🏠' },
  { code: 'daily_living', label: '매일의 생활', icon: '☀️' },
  { code: 'work', label: '일하기', icon: '💼' },
  { code: 'learning', label: '배우기', icon: '📚' },
  { code: 'leisure', label: '취미와 여가', icon: '🎨' },
  { code: 'mobility', label: '밖에 다니기', icon: '🚌' },
];
export const domainLabel = (c) => DOMAINS.find((d) => d.code === c)?.label ?? c;

// 바우처 4종 (Figma A5 칩 순서)
export const BENEFITS = [
  { code: 'activity_support', label: '장애인 활동지원', short: '활동지원' },
  { code: 'dev_rehab', label: '발달재활서비스', short: '발달재활' },
  { code: 'day_activity', label: '발달장애인 주간활동', short: '주간활동' },
  { code: 'after_school', label: '청소년 발달장애인 방과후활동', short: '방과후활동' },
];
export const benefitLabel = (c) => BENEFITS.find((b) => b.code === c)?.label ?? c;
export const benefitShort = (c) => BENEFITS.find((b) => b.code === c)?.short ?? c;

export const PLAN_TYPES = [
  { code: 'basic', label: '기본형' },
  { code: 'extended', label: '확장형' },
];
export const planTypeLabel = (c) => PLAN_TYPES.find((p) => p.code === c)?.label ?? c;

export const INCOME_GRADES = [
  { code: 'da', label: '다형' },
  { code: 'ga', label: '가형' },
  { code: 'na', label: '나형' },
  { code: 'ra', label: '라형' },
  { code: 'ma', label: '마형' },
];
export const gradeLabel = (c) => INCOME_GRADES.find((g) => g.code === c)?.label ?? c;

// 옮길 비율. null = 추천받기
export const RATIOS = [0, 10, 15, 20];

// 시간 단위 바우처 (발달재활은 금액 바우처)
export const isHourly = (type) => type !== 'dev_rehab';

// 세부 계획 막대·점 색 (Figma: primary, lavender, pink 순)
export const ITEM_COLORS = ['var(--green)', 'var(--purple)', 'var(--pink)', '#e0a33a', '#4b8fc9'];

// 품목 모양(아이콘). 서버 service 코드 기준, 모르는 코드는 ●
const SERVICE_ICONS = {
  fitness: '🏋️', sports: '🏋️', swimming: '🏊', gym: '🏋️', counseling: '💬', mobility: '🚕', mobility_taxi: '🚕',
  music: '🎵', art: '🎨', learning: '📚', housekeeping: '🧹', meal: '🍱', device: '📱',
  assistive_device: '🦽', rehab: '🩺',
};
export const serviceIcon = (s) => SERVICE_ICONS[s] ?? '●';
