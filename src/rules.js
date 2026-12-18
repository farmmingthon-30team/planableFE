// 화면용 대상 판정. 서버 eligibility가 오면 그 값을 쓰고, 없으면 아래 임시값(명세 6절).
// 최종 판정은 항상 서버(BENEFIT_NOT_ELIGIBLE).

export const AGE_RANGES = {
  infant: [0, 5], child: [6, 11], teen: [12, 17], young_adult: [18, 19], youth: [20, 39], middle: [40, 64],
};

export const FALLBACK_ELIGIBILITY = {
  activity_support: { min_age: 6, max_age: 64, disability_types: null, exclusive_with: [] },
  after_school: { min_age: 6, max_age: 17, student_extension_max_age: 19, disability_types: ['intellectual', 'autism'], exclusive_with: ['day_activity'] },
  day_activity: { min_age: 18, max_age: null, disability_types: ['intellectual', 'autism'], exclusive_with: ['after_school'] },
  dev_rehab: { min_age: 0, max_age: 17, student_extension_max_age: 19, disability_types: ['brain_lesion', 'intellectual', 'autism', 'hearing', 'speech', 'visual'], exclusive_with: [] },
};

// 이 프로필에 칩을 보여 줄지. 나이대가 범위와 겹치면 보임(나이대 안의 정확한 나이를 모르므로).
export function isVisible(type, profile, elig = FALLBACK_ELIGIBILITY) {
  const e = elig[type];
  if (!e) return true;
  const [lo, hi] = AGE_RANGES[profile.age_group] ?? [0, 120];
  const student = profile.age_group === 'young_adult' && profile.is_student === true;
  const max = student && e.student_extension_max_age ? e.student_extension_max_age : e.max_age ?? 200;
  if (hi < (e.min_age ?? 0) || lo > max) return false;
  if (e.disability_types && profile.disability_types.length
    && !profile.disability_types.some((d) => e.disability_types.includes(d))) return false;
  return true;
}

export const exclusiveWith = (type, elig = FALLBACK_ELIGIBILITY) => elig[type]?.exclusive_with ?? [];
