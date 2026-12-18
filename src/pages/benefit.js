// A5 1/6 정보 입력 · 질문 1/4 — 이용 자격이 있는 바우처 (복수 선택)
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { esc, krw } from '../format.js';
import { BENEFITS, PLAN_TYPES, INCOME_GRADES, benefitShort } from '../constants.js';
import { FALLBACK_ELIGIBILITY, isVisible, exclusiveWith } from '../rules.js';
import { chips, radioList, syncOn, footerBtns } from '../components/choice.js';
import { withLoad } from '../components/ui.js';

export const PROGRESS_INFO = (n) => ({ label: `1 / 6 정보 입력 · 질문 ${n}/4`, stage: 1, sub: n / 4 });

export default {
  title: '바우처 선택',
  guard: () => (!get().input.profile.sigungu ? '/about/region' : null),
  async render(root) {
    const v = screen(root, {
      progress: PROGRESS_INFO(1),
      bubble: '이용 자격이 있는 바우처를\n모두 선택해 주세요.', mascot: 'QUESTION',
      body: '', footer: footerBtns({ voice: false }),
    });
    const t = await withLoad(v.sheet, '바우처 정보를 불러오고 있어요', async () => (await api.benefitTiers()).data);
    const elig = t.eligibility ?? FALLBACK_ELIGIBILITY;
    const day = t.others?.find((o) => o.type === 'day_activity');
    const dev = t.others?.find((o) => o.type === 'dev_rehab');
    const next = v.footer.querySelector('[data-act=next]');

    // 화면 안 임시 값 (다음을 누를 때만 store에 씀)
    const saved = get().input.benefits;
    const d = {
      student: get().input.profile.is_student,
      types: saved.map((b) => b.type),
      choice: get().ui.benefitChoice, // 'none' | 'unsure' | null
      tier: saved.find((b) => b.type === 'activity_support')?.tier ?? '',
      tierUnknown: saved.some((b) => b.type === 'activity_support' && b.tier == null),
      plan: saved.find((b) => b.type === 'day_activity')?.plan_type ?? '',
      grade: saved.find((b) => b.type === 'dev_rehab')?.income_grade ?? '',
    };

    const profile = () => ({ ...get().input.profile, is_student: d.student });
    const askStudent = get().input.profile.age_group === 'young_adult';
    const visible = () => BENEFITS.filter((b) => isVisible(b.code, profile(), elig));

    const draw = () => {
      const vis = visible();
      d.types = d.types.filter((x) => vis.some((b) => b.code === x)); // 숨긴 칩은 고른 것에서도 뺌
      const blockedBy = (code) => exclusiveWith(code, elig).find((x) => d.types.includes(x));
      const items = vis.map((b) => ({ value: b.code, label: b.label, disabled: !!blockedBy(b.code) && !d.types.includes(b.code) }));
      const blockedOne = vis.find((b) => blockedBy(b.code) && !d.types.includes(b.code));
      const pair = vis.some((b) => exclusiveWith(b.code, elig).length);
      const has = (x) => d.types.includes(x);
      v.sheet.innerHTML = `
        ${askStudent ? `<h2 class="q">지금 학교에 다니나요?</h2>
          ${radioList('student', [{ value: 'yes', label: '예' }, { value: 'no', label: '아니요' }], d.student == null ? '' : d.student ? 'yes' : 'no')}
          <p class="hint">학교에 다니면 방과후활동과 발달재활을 더 받을 수 있어요.</p>` : ''}
        <h2 class="q" style="margin-top:${askStudent ? '20px' : '0'}">수급 자격이 있는 바우처</h2>
        <p class="sub">현재 이용하지 않아도 자격이 있으면 선택해 주세요.</p>
        ${vis.length ? chips('bn', items, d.types) : '<p class="hint">이 나이대·장애 유형으로 고를 수 있는 바우처가 없어요.</p>'}
        ${blockedOne ? `<p class="hint loss" role="status">${esc(benefitShort(blockedBy(blockedOne.code)))}을 골라서 ${esc(benefitShort(blockedOne.code))}은 고를 수 없습니다. ${esc(benefitShort(blockedOne.code))}으로 바꾸려면 ${esc(benefitShort(blockedBy(blockedOne.code)))} 선택을 먼저 풀어 주세요.</p>`
          : pair ? '<p class="hint">주간활동과 방과후활동은 둘 중 하나만 선택할 수 있습니다.</p>' : ''}
        <div style="margin-top:10px">${chips('bx', [{ value: 'none', label: '해당 없음' }, { value: 'unsure', label: '자격을 잘 모르겠어요' }], d.choice ? [d.choice] : [])}</div>
        ${d.choice === 'none' ? `<div class="callout loss" role="status"><p><strong>바우처가 없으면 개인예산을 계산할 수 없어요</strong></p>
          <p>개인예산은 받고 있는 바우처 급여의 일부를 옮긴 돈이에요. 주민센터에서 받을 수 있는 바우처를 먼저 알아봐 주세요.</p></div>` : ''}
        ${d.choice === 'unsure' ? `<div class="callout loss" role="status"><p><strong>결정 통지서를 확인해 주세요</strong></p>
          <p>받고 있는 바우처는 결정 통지서나 주민센터에서 확인할 수 있어요. 확인한 뒤 해당하는 바우처를 골라 주세요.</p></div>` : ''}

        ${has('activity_support') ? `
          <label class="field-label" for="tier">활동지원 급여 구간</label>
          <select id="tier" ${d.tierUnknown ? 'disabled' : ''}><option value="">고르세요</option>
            ${t.tiers.map((x) => `<option value="${x.tier}" ${String(d.tier) === String(x.tier) ? 'selected' : ''}>${x.tier}구간 · 월 ${krw(x.monthly_krw)}</option>`).join('')}
          </select>
          <p class="hint">${d.tierUnknown ? '구간을 모르면 평균 개인예산(20% 기준 월 42만 원)으로 예시 계산해요. 다음 화면에서 통지서 금액을 직접 넣을 수도 있어요.' : '급여 구간은 활동지원 결정 안내문에 적혀 있습니다.'}</p>` : ''}
        ${has('day_activity') ? `
          <label class="field-label" for="plan">주간활동 유형</label>
          <select id="plan"><option value="">고르세요</option>
            ${PLAN_TYPES.map((p) => { const x = day?.plans.find((y) => y.plan_type === p.code); return `<option value="${p.code}" ${d.plan === p.code ? 'selected' : ''}>${p.label}${x ? ` · 월 ${x.hours}시간` : ''}</option>`; }).join('')}
          </select>
          ${has('activity_support') ? `<p class="hint">확장형(월 ${day?.plans.find((y) => y.plan_type === 'extended')?.hours ?? 176}시간)을 고르면 활동지원이 ${day?.plans.find((y) => y.plan_type === 'extended')?.deduction_hours ?? 22}시간 줄어듭니다.</p>` : ''}` : ''}
        ${has('dev_rehab') ? `
          <label class="field-label" for="grade">발달재활 소득 구간</label>
          <select id="grade"><option value="">고르세요</option>
            ${INCOME_GRADES.map((g) => { const x = dev?.grades.find((y) => y.income_grade === g.code); return `<option value="${g.code}" ${d.grade === g.code ? 'selected' : ''}>${g.label}${x ? ` · 월 ${krw(x.voucher_krw)}` : ''}</option>`; }).join('')}
          </select>
          <p class="hint">소득 구간은 발달재활 바우처 결정 통지서에 적혀 있습니다.</p>` : ''}
        ${has('activity_support') ? `<button type="button" class="btn text" data-act="tierUnknown" aria-pressed="${d.tierUnknown}">${d.tierUnknown ? '급여 구간을 알아요' : '급여 구간을 모르겠어요'}</button>` : ''}`;

      const ready = !d.choice && d.types.length
        && (!askStudent || d.student != null)
        && (!has('activity_support') || d.tierUnknown || d.tier)
        && (!has('day_activity') || d.plan)
        && (!has('dev_rehab') || d.grade);
      next.disabled = !ready;
    };

    const keepFocus = (sel) => { draw(); v.sheet.querySelector(sel)?.focus(); };
    v.sheet.addEventListener('change', (e) => {
      const el = e.target;
      if (el.name === 'student') { d.student = el.value === 'yes'; return keepFocus(`input[name=student][value=${el.value}]`); }
      if (el.name === 'bn') {
        d.types = [...v.sheet.querySelectorAll('input[name=bn]:checked')].map((i) => i.value);
        if (d.types.length) d.choice = null;
        return keepFocus(`input[name=bn][value=${el.value}]`);
      }
      if (el.name === 'bx') { d.choice = el.checked ? el.value : null; if (d.choice) d.types = []; return keepFocus(`input[name=bx][value=${el.value}]`); }
      if (el.id === 'tier') d.tier = el.value;
      if (el.id === 'plan') d.plan = el.value;
      if (el.id === 'grade') d.grade = el.value;
      keepFocus(`#${el.id}`);
      syncOn(v.sheet);
    });
    v.sheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-act=tierUnknown]')) { d.tierUnknown = !d.tierUnknown; if (d.tierUnknown) d.tier = ''; keepFocus('[data-act=tierUnknown]'); }
    });
    draw();

    next.addEventListener('click', () => {
      update((s) => {
        const prev = s.input.benefits;
        s.input.profile.is_student = askStudent ? d.student : null;
        s.ui.benefitChoice = null;
        s.input.benefits = BENEFITS.filter((b) => d.types.includes(b.code)).map(({ code: type }) => {
          const old = prev.find((b) => b.type === type);
          const b = { type, ratio: old?.ratio ?? null };
          if (type === 'activity_support') b.tier = d.tierUnknown ? null : Number(d.tier);
          if (type === 'day_activity') b.plan_type = d.plan;
          if (type === 'dev_rehab') b.income_grade = d.grade;
          if (type === 'after_school') b.tier = 'default';
          // 기준이 그대로면 직접 입력값 유지
          const same = old && old.tier === b.tier && old.plan_type === b.plan_type && old.income_grade === b.income_grade;
          if (same && old.override) b.override = old.override;
          return b;
        });
        if (!d.types.includes('activity_support')) { s.input.constraints.min_care_minutes = null; s.input.constraints.last_month_used_minutes = null; }
      });
      go('/info/benefit/confirm');
    });
    return v.cleanup;
  },
};
