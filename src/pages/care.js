// A6 1/6 정보 입력 · 질문 2/4 — 한 달에 꼭 필요한 활동지원 시간 (활동지원을 고른 경우만)
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update, benefitOf } from '../store.js';
import { go } from '../main.js';
import { minutes, num, parseNum } from '../format.js';
import { footerBtns } from '../components/choice.js';
import { withLoad } from '../components/ui.js';
import { PROGRESS_INFO } from './benefit.js';

const MAX_H = 744; // 한 달 최대 시간

export default {
  title: '필수 시간',
  guard: () => (!benefitOf('activity_support') ? '/info/ratio' : null),
  async render(root) {
    const v = screen(root, {
      progress: PROGRESS_INFO(2),
      bubble: '한 달에 꼭 필요한 활동지원은\n몇 시간인가요?', mascot: 'QUESTION',
      body: '', footer: footerBtns({ voice: false }),
    });
    const preview = get().result.preview?.by_benefit
      ? get().result.preview
      : await withLoad(v.sheet, '이용 가능 시간을 계산하고 있어요', async () => {
        const { data } = await api.budgetPreview(get().input.benefits);
        update((s) => { s.result.preview = data; });
        return data;
      });
    const availMin = preview.by_benefit.find((b) => b.type === 'activity_support')?.monthly_minutes ?? null;
    const availH = availMin == null ? null : Math.round(availMin / 60);
    const c = get().input.constraints;
    let unknown = c.min_care_minutes == null && get().ui.careUnknown === true;
    const left20 = preview.by_benefit.find((b) => b.type === 'activity_support')?.rows?.find((r) => r.ratio === 20)?.remaining_minutes;
    let hours = c.min_care_minutes != null ? Math.round(c.min_care_minutes / 60) : left20 != null ? Math.floor(left20 / 60) : availH != null ? Math.floor(availH * 0.8) : 100;

    v.sheet.innerHTML = `
      <p class="sub">${availH != null ? `현재 이용 가능 시간은 월 약 ${minutes(availMin)}입니다.<br>` : '급여 구간을 몰라서 이용 가능 시간은 계산하지 않았어요.<br>'}식사·외출 등 꼭 필요한 도움을 합산해 주세요.</p>
      <div class="stepper" role="group" aria-label="한 달에 꼭 필요한 시간">
        <button type="button" data-step="-1" aria-label="1시간 줄이기">−</button>
        <output id="hrs" aria-live="polite"></output>
        <button type="button" data-step="1" aria-label="1시간 늘리기">+</button>
      </div>
      <button type="button" class="toggle-card" data-act="unknown">필요한 시간을 잘 모르겠어요</button>
      <label class="field-label" for="last">지난달 실제 이용 시간 (선택)</label>
      <div class="input-unit"><input id="last" inputmode="numeric" placeholder="모르면 비워 두세요" value="${c.last_month_used_minutes == null ? '' : num(Math.round(c.last_month_used_minutes / 60))}"><span>시간</span></div>
      <p class="hint">지난달에 이용하지 않았다면 0을 입력해 주세요.</p>`;

    const out = v.sheet.querySelector('#hrs');
    const stepper = v.sheet.querySelector('.stepper');
    const draw = () => {
      out.textContent = unknown ? '모름' : `${hours}시간`;
      stepper.classList.toggle('off', unknown);
      v.sheet.querySelector('[data-step="-1"]').disabled = unknown || hours <= 0;
      v.sheet.querySelector('[data-step="1"]').disabled = unknown || hours >= MAX_H;
      v.sheet.querySelector('[data-act=unknown]').setAttribute('aria-pressed', unknown);
    };
    draw();

    v.sheet.addEventListener('click', (e) => {
      const st = e.target.closest('[data-step]');
      if (st) { hours = Math.max(0, Math.min(MAX_H, hours + Number(st.dataset.step))); draw(); }
      if (e.target.closest('[data-act=unknown]')) { unknown = !unknown; draw(); }
    });
    const last = v.sheet.querySelector('#last');
    last.addEventListener('input', () => { const n = parseNum(last.value); last.value = n == null ? '' : String(Math.min(n, MAX_H)); });

    v.footer.querySelector('[data-act=next]').addEventListener('click', () => {
      const l = parseNum(last.value);
      update((s) => {
        s.input.constraints.min_care_minutes = unknown ? null : hours * 60;
        s.input.constraints.last_month_used_minutes = l == null ? null : l * 60;
        s.ui.careUnknown = unknown;
      });
      go('/info/ratio');
    });
    return v.cleanup;
  },
};
