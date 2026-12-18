// B5 5/6 시뮬레이션 — 전환 비율에 따라 달라지는 시간(금액) 비교
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update, planInput } from '../store.js';
import { go } from '../main.js';
import { esc, krw, minutes } from '../format.js';
import { benefitShort, isHourly } from '../constants.js';
import { chips, navBtns } from '../components/choice.js';
import { withLoad } from '../components/ui.js';
import { ratioRow } from '../components/cards.js';
import { selectedOption, loadOptions } from './_plan.js';

export default {
  title: '시뮬레이션',
  guard: () => (!selectedOption() ? '/result/options' : null),
  async render(root) {
    const o = selectedOption();
    const bs = get().input.benefits;
    const v = screen(root, {
      progress: { label: '5 / 6 시뮬레이션', stage: 5 },
      bubble: bs.some((b) => b.type === 'activity_support') ? '전환 비율에 따라 달라지는\n활동지원 시간을 비교해 주세요.' : '전환 비율에 따라 달라지는\n이용 시간과 금액을 비교해 주세요.',
      mascot: 'QUESTION',
      body: '', footer: navBtns('다음: 최종 결정'),
    });
    const before = bs.map((b) => b.ratio);
    const recRatios = get().result.options?.recommended_ratios ?? [];
    // 탭마다 고른 비율 (null = 추천)
    const chosen = bs.map((b) => b.ratio ?? recRatios.find((r) => r.type === b.type)?.ratio ?? null);
    let tab = Math.max(0, bs.findIndex((b) => b.type === 'activity_support'));
    const cache = {};

    const body = v.sheet;
    const draw = async () => {
      const b = bs[tab];
      const name = benefitShort(b.type);
      const hourly = isHourly(b.type);
      const tabs = bs.length > 1 ? `<div role="tablist" aria-label="바우처">${chips('tab', bs.map((x, i) => ({ value: String(i), label: `${benefitShort(x.type)} · ${chosen[i] == null ? '추천' : `${chosen[i]}%`}` })), String(tab), { multi: false })}</div>` : '';
      body.innerHTML = tabs + '<div id="sim"></div>';
      const sim = body.querySelector('#sim');
      cache[tab] ??= await withLoad(sim, '비율별로 다시 계산하고 있어요', async () => (await api.simulateRatios(planInput(), o.kind, b.type)).data);
      if (!sim.isConnected) return;
      const { rows, insight } = cache[tab];
      if (!rows?.length) { sim.innerHTML = '<p class="hint">비교할 결과가 없어요.</p>'; return; }
      const baseMin = get().result.preview?.by_benefit?.find((x) => x.type === b.type)?.monthly_minutes;
      rows.forEach((r) => { r.remaining_minutes ??= baseMin == null ? null : baseMin - r.care_minutes_lost; });
      if (chosen[tab] == null) chosen[tab] = rows.find((r) => r.current)?.ratio ?? rows.find((r) => r.recommended)?.ratio ?? null;
      const r0 = rows.find((r) => r.ratio === 0);
      const min = b.type === 'activity_support' ? get().input.constraints.min_care_minutes : null;
      const maxLost = Math.max(1, ...rows.map((r) => r.care_minutes_lost_display ?? r.care_minutes_lost ?? 0));
      const sel = rows.find((r) => r.ratio === chosen[tab]);
      const head = !hourly ? `월 ${krw(r0?.remaining_krw ?? r0?.budget_krw)} 기준으로 비교했습니다. 발달재활은 시간이 아니라 이용 금액이 줄어듭니다.`
        : r0?.remaining_minutes == null ? '급여 구간을 몰라서 지금 이용 시간은 계산하지 않았어요. 일반 시간대 기준으로 비교했습니다.'
        : `현재 월 약 ${minutes(r0?.remaining_minutes)}${min != null ? ` 중 ${minutes(min)}이 필요합니다` : '입니다'}. 일반 시간대 기준으로 비교했습니다.`;
      sim.innerHTML = `
        <h2 class="title" style="margin-top:${tabs ? '16px' : 0}">전환 후 ${esc(name)} ${hourly ? '시간' : '이용 금액'}</h2>
        <p class="sub">${head}</p>
        <div role="radiogroup" aria-label="옮길 비율">${rows.map((r) => ratioRow(r, { selected: r.ratio === chosen[tab], maxLost, hourly, needMin: min, baseMinutes: r0?.remaining_minutes, name })).join('')}</div>
        ${insight ? `<div class="callout soft">
          ${sel?.ratio > 0 && (hourly ? sel.remaining_minutes : sel.remaining_krw) != null ? `<p><strong class="green">${sel.ratio}% 전환 시 월 약 ${hourly ? minutes(sel.remaining_minutes) : krw(sel.remaining_krw)} 유지</strong></p>` : ''}
          <p>${esc(insight.text)}</p>
          ${hourly ? `<p>실제 지출이 월 ${krw(o.monthly_cost_krw)}이어도 줄어드는 시간은 전환액을 기준으로 계산합니다.</p>` : ''}</div>` : ''}`;
      // 필수 시간 미달은 고를 수 없음
      rows.filter((r) => r.meets_min_care === false).forEach((r) => { const i = sim.querySelector(`input[name=ratio][value="${r.ratio}"]`); if (i) i.disabled = true; });
    };

    body.addEventListener('change', async (e) => {
      if (e.target.name === 'tab') { tab = Number(e.target.value); await draw(); body.querySelector(`input[name=tab][value="${tab}"]`)?.focus(); return; }
      if (e.target.name === 'ratio') { chosen[tab] = Number(e.target.value); await draw(); body.querySelector(`input[name=ratio][value="${chosen[tab]}"]`)?.focus(); }
    });
    v.footer.addEventListener('click', async (e) => {
      const act = e.target.dataset.act;
      if (act === 'prev') history.back();
      if (act !== 'next') return;
      const changed = bs.some((b, i) => chosen[i] != null && chosen[i] !== before[i]);
      if (changed) {
        update((s) => { s.input.benefits.forEach((b, i) => { if (chosen[i] != null) b.ratio = chosen[i]; }); });
        e.target.disabled = true; e.target.textContent = '다시 계산하는 중…';
        try { await loadOptions(); } catch (err) { alert(err.message); e.target.disabled = false; e.target.textContent = '다음: 최종 결정'; return; }
        if (!selectedOption()) return go('/result/options'); // 새 비율로는 고른 계획이 없음
      }
      go('/result/decide');
    });
    await draw();
    return v.cleanup;
  },
};
