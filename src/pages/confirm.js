// A5-2 1/6 정보 입력 · 질문 1/4 — 받는 바우처가 이렇게 맞나요? (+ 직접 입력 아래 시트)
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { esc, krw, minutes, num, parseNum } from '../format.js';
import { benefitLabel, planTypeLabel, gradeLabel } from '../constants.js';
import { footerBtns } from '../components/choice.js';
import { loading, errorBox, fact, voucherBadge, badge, findWarning, openSheet } from '../components/ui.js';
import { PROGRESS_INFO } from './benefit.js';

const BACK_TO_A5 = ['BENEFIT_NOT_ELIGIBLE', 'UNSUPPORTED_VALUE'];

export default {
  title: '바우처 확인',
  guard: () => (!get().input.benefits.length ? '/info/benefit' : null),
  async render(root) {
    const v = screen(root, {
      progress: { ...PROGRESS_INFO(1), label: '1 / 6 정보 입력 · 바우처 확인' },
      bubble: '받는 바우처가\n이렇게 맞나요?', mascot: 'QUESTION',
      body: '', footer: footerBtns({ voice: false }),
    });
    const next = v.footer.querySelector('[data-act=next]');
    const hint = (await api.benefitTiers().catch(() => ({ data: {} }))).data.input_hint;
    let res;

    async function load() {
      next.disabled = true;
      v.sheet.innerHTML = loading('바우처 금액을 계산하고 있어요');
      try {
        res = await api.budgetPreview(get().input.benefits);
        update((s) => { s.result.preview = res.data; });
        draw();
      } catch (e) {
        v.sheet.innerHTML = errorBox(e, { retry: !BACK_TO_A5.includes(e.code) })
          + (BACK_TO_A5.includes(e.code) ? '<button class="btn ghost" data-act="toA5">바우처 다시 고르기</button>' : '');
      }
    }

    function card(bb, i) {
      const b = get().input.benefits[i];
      const ext = (bb.deduction_krw > 0 || bb.deduction_hours > 0) && !b.override?.monthly_krw;
      const capped = (res.warnings ?? []).find((w) => w.code === 'OVERRIDE_CAPPED_TO_NATIONAL' && (!w.field || w.field.startsWith(`benefits[${i}]`)));
      const stat = b.override ? 'user_entered' : bb.tier_status;
      let rows = '';
      if (bb.type === 'activity_support') {
        rows = fact('급여 구간', b.tier ? `${b.tier}구간` : '모름');
        rows += bb.base_monthly_krw != null
          ? fact('월 급여', `${krw(b.override?.monthly_krw && !ext ? bb.adjusted_monthly_krw : bb.base_monthly_krw)} ${badge(stat)}`)
          : fact('월 급여', `평균 개인예산으로 계산 ${badge('example')}`);
        if (b.override?.monthly_hours) rows += fact('월 시간', `${b.override.monthly_hours}시간 ${badge('user_entered')}`);
        if (ext) {
          rows += fact('주간활동 확장형 차감', `<span class="loss">−${bb.deduction_hours ?? 22}시간</span>`);
          rows += fact('차감 후 월 한도', krw(bb.adjusted_monthly_krw));
        }
      } else if (bb.type === 'day_activity' || bb.type === 'after_school') {
        if (bb.type === 'day_activity') rows += fact('유형', esc(planTypeLabel(b.plan_type)));
        rows += fact('월 시간', `${minutes(bb.monthly_minutes)}${b.override?.monthly_hours ? ` ${badge('user_entered')}` : ''}`);
        rows += fact('월 급여', `${krw(bb.adjusted_monthly_krw)} ${voucherBadge(stat)}`);
      } else {
        rows += fact('소득 구간', esc(gradeLabel(b.income_grade)));
        rows += fact('월 지원액', `${krw(bb.adjusted_monthly_krw)} ${badge(stat)}`);
        if (bb.copay_krw != null) rows += fact('본인부담금', bb.copay_krw ? krw(bb.copay_krw) : '없음');
      }
      const note = bb.type === 'dev_rehab' ? '시간이 아니라 금액으로 받는 바우처입니다.'
        : ext ? '주간활동 확장형을 함께 받을 때의 활동지원 월 한도액입니다. 시·도 추가 지원은 줄지 않으므로 통지서 금액이 다르면 직접 넣어 주세요.' : '';
      const copay = bb.type === 'activity_support' ? findWarning(res.warnings, 'COPAY_FLAT_20000_EXEMPT_IF_DAY') : null;
      return `
        <section class="vcard" aria-labelledby="vc${i}">
          <h3 id="vc${i}">${esc(benefitLabel(bb.type))}</h3>
          <div class="facts">${rows}</div>
          ${note ? `<p class="hint">${note}</p>` : ''}
          ${copay ? `<p class="hint">${esc(copay.message)}</p>` : ''}
          ${capped ? `<p class="field-err">${esc(capped.message)}</p>` : ''}
          <button class="link-btn" data-edit="${i}">통지서와 다르면 직접 입력 ›</button>
        </section>`;
    }

    function draw() {
      const by = res.data.by_benefit;
      const w = res.warnings;
      const both = findWarning(w, 'DAY_AND_DEV_REHAB_CHECK');
      const student = findWarning(w, 'STUDENT_EXTENSION_CHECK');
      const same = findWarning(w, 'SAME_TIME_NOT_ALLOWED') ?? (by.length >= 2 ? { message: '같은 시간대에는 서비스를 함께 쓸 수 없습니다.' } : null);
      v.sheet.innerHTML = `
        <h2 class="title">내 바우처 ${by.length}개</h2>
        <p class="sub">결정 통지서와 다르면 직접 고칠 수 있어요.</p>
        ${by.map(card).join('')}
        ${both ? `<div class="callout loss"><p><strong>함께 받는지 확인해 주세요</strong></p><p>${esc(both.message)}</p></div>` : ''}
        ${student ? `<div class="callout loss"><p><strong>재학 여부를 확인해 주세요</strong></p><p>${esc(student.message)}</p></div>` : ''}
        ${same ? `<div class="callout soft"><p>${esc(same.message)}</p></div>` : ''}`;
      next.disabled = false;
    }

    function editSheet(i) {
      const b = get().input.benefits[i];
      const bb = res.data.by_benefit[i];
      const ext = bb.deduction_krw > 0 || bb.deduction_hours > 0;
      const hourly = b.type !== 'dev_rehab';
      const s = openSheet(`
        <h2>통지서 금액 직접 입력</h2>
        <p class="muted">${esc(benefitLabel(b.type))}${ext ? ' · 주간활동 확장형 차감 후' : ''}</p>
        ${hourly ? `<label class="field-label" for="ovH">월 시간</label>
          <div class="input-unit"><input id="ovH" inputmode="numeric" placeholder="통지서의 시간" value="${num(b.override?.monthly_hours)}"><span>시간</span></div>` : ''}
        <label class="field-label" for="ovK">${hourly ? '월 급여' : '월 지원액'}</label>
        <div class="input-unit"><input id="ovK" inputmode="numeric" placeholder="통지서의 금액" value="${num(b.override?.monthly_krw)}"><span>원</span></div>
        <p id="ovErr" class="field-err" hidden></p>
        ${b.type === 'activity_support' && hint ? `<p class="hint">${esc(hint)}</p>` : ''}
        <p class="hint">결정 통지서에 적힌 값을 그대로 넣어 주세요. 비워 두면 계산한 값으로 진행합니다.</p>
        <div class="row"><button class="btn secondary" data-act="close">취소</button><button class="btn" data-act="save">저장</button></div>`,
      { label: '통지서 금액 직접 입력' });
      s.el.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
        const n = parseNum(inp.value); inp.value = n == null ? '' : num(n);
      }));
      s.el.querySelector('[data-act=save]').addEventListener('click', () => {
        const h = hourly ? parseNum(s.el.querySelector('#ovH').value) : null;
        const k = parseNum(s.el.querySelector('#ovK').value);
        const err = s.el.querySelector('#ovErr');
        if (k === 0 || h === 0) { err.textContent = '0보다 큰 값을 넣어 주세요.'; err.hidden = false; return; }
        if (h != null && h > 744) { err.textContent = '한 달은 744시간을 넘을 수 없어요.'; err.hidden = false; return; }
        update((st) => {
          const t = st.input.benefits[i];
          if (h == null && k == null) delete t.override;
          else t.override = { ...(k != null && { monthly_krw: k }), ...(h != null && { monthly_hours: h }), source: 'notice' };
        });
        s.close();
        load().then(() => v.sheet.querySelector(`[data-edit="${i}"]`)?.focus());
      });
    }

    v.sheet.addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]');
      if (ed) editSheet(Number(ed.dataset.edit));
      if (e.target.closest('[data-act=retry]')) load();
      if (e.target.closest('[data-act=toA5]')) go('/info/benefit');
    });
    next.addEventListener('click', () => go(get().input.benefits.some((b) => b.type === 'activity_support') ? '/info/care' : '/info/ratio'));
    await load();
    return v.cleanup;
  },
};
