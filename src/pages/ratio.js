// A7 1/6 정보 입력 · 질문 3/4 — 바우처마다 얼마를 개인예산으로 전환할까요?
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { esc, krw, minutes } from '../format.js';
import { RATIOS, benefitShort, planTypeLabel, gradeLabel, isHourly } from '../constants.js';
import { radioList, chips, syncOn, footerBtns } from '../components/choice.js';
import { withLoad, warningList, badge, fact } from '../components/ui.js';
import { listen, canListen } from '../speech.js';
import { PROGRESS_INFO } from './benefit.js';

const ratioText = (r) => (r == null ? '추천' : `${r}%`);

export default {
  title: '옮길 비율',
  guard: () => (!get().input.benefits.length ? '/info/benefit' : null),
  async render(root) {
    const v = screen(root, {
      progress: PROGRESS_INFO(3),
      bubble: '바우처마다 얼마를\n개인예산으로 전환할까요?', mascot: 'CHECK',
      body: '', footer: footerBtns({ voice: canListen }),
    });
    const res = await withLoad(v.sheet, '비율별 금액을 계산하고 있어요', () => api.budgetPreview(get().input.benefits));
    const by = res.data.by_benefit;
    let total = res.data.total;
    let totalState = 'ok'; // ok | loading | error
    let tab = 0;
    const min = get().input.constraints.min_care_minutes;

    const label = (b) => `${benefitShort(b.type)}${b.type === 'day_activity' ? `(${planTypeLabel(b.plan_type)})` : ''}`;

    const options = (b, bb) => {
      const hourly = isHourly(b.type);
      const r0 = bb.rows.find((r) => r.ratio === 0);
      return [
        { value: 'rec', label: '전환 비율 추천받기', sub: hourly ? '필요한 시간을 기준으로 미전환도 비교합니다.' : '필요한 이용 금액을 기준으로 미전환도 비교합니다.' },
        ...RATIOS.map((ratio) => {
          const r = bb.rows.find((x) => x.ratio === ratio);
          if (!r) return null;
          if (ratio === 0) {
            return { value: 0, label: '0% · 기존 급여 유지',
              sub: hourly ? (r0?.remaining_minutes != null ? `사업에 참여하지 않고 약 ${minutes(r0.remaining_minutes)}을 유지합니다.` : '사업에 참여하지 않고 지금 시간을 유지합니다.') : `월 ${krw(bb.adjusted_monthly_krw)}을 그대로 이용합니다.` };
          }
          if (!hourly) return { value: ratio, label: `${ratio}% 전환`, sub: `월 ${krw(r.budget_krw)} 전환 · ${krw(r.remaining_krw ?? bb.adjusted_monthly_krw - r.budget_krw)} 이용` };
          const short = b.type === 'activity_support' && min != null && r.remaining_minutes != null && r.remaining_minutes < min;
          return { value: ratio, label: `${ratio}% 전환`, dim: short,
            sub: `월 ${krw(r.budget_krw)} · 약 ${minutes(r.care_minutes_lost_display ?? r.care_minutes_lost)} 감소${short ? `\n필요한 ${minutes(min)}보다 ${minutes(min - r.remaining_minutes)} 부족합니다.` : ''}` };
        }).filter(Boolean),
      ];
    };

    const summary = () => {
      const bs = get().input.benefits;
      const rows = bs.map((b, i) => {
        const r = by[i]?.rows.find((x) => x.ratio === b.ratio);
        return fact(b.ratio == null ? label(b) : `${label(b)} ${b.ratio}%`, b.ratio == null ? '추천 비율' : `월 ${krw(r?.budget_krw ?? 0)}`);
      }).join('');
      const pending = bs.some((b) => b.ratio == null);
      const tot = totalState === 'loading' ? '계산 중…' : totalState === 'error' ? '다시 계산해 주세요'
        : pending ? '<span class="green">추천 후 확정</span>' : `<span class="green">월 ${krw(total.budget_krw)}</span>${total.is_example ? ` ${badge('example')}` : ''}`;
      const est = [...new Set(bs.filter((b) => b.type === 'day_activity' || b.type === 'after_school').map((b) => benefitShort(b.type)))];
      const allZero = bs.every((b) => b.ratio === 0);
      return `
        <div class="summary-box" aria-live="polite">
          <h3>전환 합계</h3>
          <div class="facts">${rows}${fact('개인예산 합계', tot, 'total')}</div>
          ${allZero ? '<p class="hint">모두 0%면 개인예산 없이 기존 급여를 그대로 써요. 비교 결과만 볼 수 있어요.</p>' : ''}
          <p class="hint">바우처마다 0·10·15·20% 중에서 정합니다.${est.length ? ` ${est.join('·')} 금액은 예상 금액입니다.` : ''}</p>
          <p class="hint">비율은 1년에 한 번만 바꿀 수 있어요.</p>
        </div>`;
    };

    const draw = () => {
      const bs = get().input.benefits;
      const b = bs[tab];
      const bb = by[tab];
      const note = b.type === 'activity_support' ? '전환한 만큼 활동지원 시간이 줄어듭니다. 특별지원급여와 지자체 추가급여는 전환 대상에서 제외됩니다.'
        : b.type === 'dev_rehab' ? `발달재활은 금액 바우처라 시간이 아니라 이용 금액이 줄어듭니다. ${gradeLabel(b.income_grade)}(월 ${krw(bb.adjusted_monthly_krw)}) 기준입니다.`
          : `전환한 만큼 ${benefitShort(b.type)} 시간이 줄어듭니다. 금액은 예상 금액입니다.`;
      v.sheet.innerHTML = `
        ${bs.length > 1 ? `<h2 class="q">바우처를 하나씩 눌러 비율을 정해 주세요</h2>
          <div role="tablist" aria-label="바우처">${chips('tab', bs.map((x, i) => ({ value: String(i), label: `${benefitShort(x.type)} · ${ratioText(x.ratio)}` })), String(tab), { multi: false })}</div>`
          : `<h2 class="q">${esc(benefitShort(b.type))} 전환 비율</h2>`}
        <p class="sub" style="margin-top:10px">${esc(note)}</p>
        ${b.type === 'dev_rehab' ? warningList(res.warnings, { only: ['PRICE_BASIS_UNCONFIRMED'] }) : ''}
        <div id="opts">${radioList('ratio', options(b, bb), b.ratio == null ? 'rec' : b.ratio)}</div>
        <p id="ratioErr" class="field-err" hidden></p>
        <div id="sum">${summary()}</div>`;
    };

    let reqId = 0;
    async function refreshTotal() {
      const id = ++reqId;
      totalState = 'loading'; v.sheet.querySelector('#sum').innerHTML = summary();
      try {
        const { data } = await api.budgetPreview(get().input.benefits);
        if (id !== reqId) return;
        total = data.total; totalState = 'ok';
      } catch (e) {
        if (id !== reqId) return;
        totalState = 'error';
        const err = v.sheet.querySelector('#ratioErr'); err.textContent = e.message; err.hidden = false;
      }
      v.sheet.querySelector('#sum').innerHTML = summary();
    }

    const setRatio = (val) => {
      update((s) => { s.input.benefits[tab].ratio = val === 'rec' ? null : Number(val); });
      draw();
      v.sheet.querySelector(`input[name=ratio][value="${val}"]`)?.focus();
      refreshTotal();
    };

    v.sheet.addEventListener('change', (e) => {
      if (e.target.name === 'tab') { tab = Number(e.target.value); draw(); v.sheet.querySelector(`input[name=tab][value="${tab}"]`).focus(); return; }
      if (e.target.name === 'ratio') setRatio(e.target.value);
      syncOn(v.sheet);
    });
    draw();

    v.footer.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'next') go('/info/needs');
      if (act === 'voice') {
        const btn = e.target.closest('[data-act]');
        btn.textContent = '듣고 있어요… (다시 누르면 멈춤)';
        const h = listen({
          onEnd: (t) => {
            btn.textContent = '🎙 말로 답하기';
            btn.onclick = null;
            const m = t.match(/(20|15|10|0)\s*(%|퍼센트|프로)/) ?? t.match(/(영|공)\s*(%|퍼센트|프로)/);
            if (/추천/.test(t)) setRatio('rec');
            else if (m) setRatio(/[영공]/.test(m[1]) ? 0 : Number(m[1]));
          },
          onError: (msg) => { btn.textContent = '🎙 말로 답하기'; alert(msg); },
        });
        if (h) btn.onclick = (ev) => { ev.stopPropagation(); h.stop(); };
      }
    });
    return v.cleanup;
  },
};
