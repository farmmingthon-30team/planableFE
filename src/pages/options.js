// B3 3/6 선택지 — 개인예산 이용계획 비교 (+ 결제 조건 설정 화면)
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { esc, krw, minutes, num, parseNum } from '../format.js';
import { benefitShort } from '../constants.js';
import { chips, syncOn, navBtns } from '../components/choice.js';
import { warningList, withLoad, emptyBox } from '../components/ui.js';
import { planCard, programBox } from '../components/cards.js';
import { loadOptions, hasActivity, itemCheckForm, bindItemCheck } from './_plan.js';

const PROGRESS = { label: '3 / 6 선택지', stage: 3 };

export default {
  title: '선택지',
  guard: () => (!get().input.needs.some((n) => n.confirmed) ? '/result/analysis' : null),
  async render(root) {
    let v;

    // ── 결제 조건 설정 (선택) ──
    const payView = () => {
      const c = get().input.constraints;
      let extra = c.extra_pay_available_krw != null && c.extra_pay_available_krw > 0;
      v = screen(root, {
        progress: PROGRESS,
        bubble: '먼저 결제할 수 있는 금액을\n알려 주세요.', mascot: 'QUESTION',
        body: `
          <h2 class="title">결제 조건 설정 (선택)</h2>
          <p class="sub">설정한 금액 안에서 이용할 수 있는 계획을 비교합니다. 입력하지 않아도 됩니다.</p>
          <label class="field-label" for="cash">한 달에 먼저 결제할 수 있는 금액</label>
          <div class="input-unit"><input id="cash" inputmode="numeric" placeholder="300,000" value="${num(c.cash_available_krw)}"><span>원</span></div>
          <h3>예산을 넘어도 직접 부담할 수 있나요?</h3>
          <div id="extraYN"></div>
          <div id="extraWrap">
            <label class="field-label" for="extra">한 달에 추가로 부담할 수 있는 금액</label>
            <div class="input-unit"><input id="extra" inputmode="numeric" placeholder="50,000" value="${num(c.extra_pay_available_krw)}"><span>원</span></div>
          </div>
          <div class="callout base"><p><strong>두 금액은 어떻게 다른가요?</strong></p>
            <p>20만 원을 먼저 내고 15만 원을 지원받으면, 최종적으로 직접 부담하는 금액은 5만 원입니다.</p></div>`,
        footer: '<button class="btn" data-act="apply">조건 적용하기</button><button class="btn text" data-act="skip">설정 없이 비교하기</button>',
      });
      const yn = v.sheet.querySelector('#extraYN');
      const drawYN = () => {
        yn.innerHTML = chips('ex', [{ value: 'yes', label: '예' }, { value: 'no', label: '아니요' }], extra ? 'yes' : 'no', { multi: false });
        v.sheet.querySelector('#extraWrap').hidden = !extra;
      };
      drawYN();
      yn.addEventListener('change', (e) => { extra = e.target.value === 'yes'; drawYN(); yn.querySelector(`input[value=${e.target.value}]`).focus(); });
      v.sheet.querySelectorAll('.input-unit input').forEach((i) => i.addEventListener('input', () => { const n = parseNum(i.value); i.value = n == null ? '' : num(n); }));
      v.footer.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        update((s) => {
          s.input.constraints.cash_available_krw = act === 'apply' ? parseNum(v.sheet.querySelector('#cash').value) : null;
          s.input.constraints.extra_pay_available_krw = act === 'apply' && extra ? parseNum(v.sheet.querySelector('#extra').value) : null;
          s.result.options = null;
        });
        listView();
      });
    };

    // ── 계획 비교 ──
    const listView = async () => {
      v?.cleanup();
      v = screen(root, {
        progress: PROGRESS,
        bubble: '계획을 비교하고 있어요.', mascot: 'COMPARING',
        body: '', footer: navBtns('선택한 계획 보기', { nextDisabled: true }),
      });
      v.footer.addEventListener('click', (e) => {
        if (e.target.dataset.act === 'prev') history.back();
        if (e.target.dataset.act === 'next') go('/result/detail');
      });
      const h1 = root.querySelector('.bubble h1');
      const data = get().result.options ?? await withLoad(v.sheet, '계획을 계산하고 있어요', async () => (await loadOptions()).data);
      const payLink = '<button class="link-row top" data-act="pay">선결제 한도와 추가 부담 설정 (선택)</button>';
      const c = get().input.constraints;
      const payNote = c.cash_available_krw != null ? `<p class="hint">먼저 결제할 수 있는 금액 ${krw(c.cash_available_krw)}${c.extra_pay_available_krw ? ` · 추가 부담 ${krw(c.extra_pay_available_krw)}` : ''} 조건으로 비교했어요.</p>` : '';
      const others = data.other_programs_first ?? [];

      if (data.status === 'no_budget') {
        h1.textContent = '모든 바우처를 0%로 골랐어요.';
        v.sheet.innerHTML = `<h2 class="title">개인예산 이용계획 비교</h2>
          <div class="callout base"><p><strong>기존 급여를 그대로 쓰는 쪽을 골랐어요</strong></p><p>옮기는 금액이 없어서 개인예산 계획은 만들지 않아요. 비율을 바꾸면 다시 비교할 수 있어요.</p></div>
          ${others.map(programBox).join('')}
          <a class="btn ghost" href="#/info/ratio">비율 바꾸기</a>`;
        return;
      }
      if (data.status === 'hold' || !data.options?.length) {
        h1.innerHTML = '지금 조건으로는<br>맞는 계획을 못 찾았어요.';
        v.sheet.innerHTML = `<h2 class="title">개인예산 이용계획 비교</h2>
          ${payLink}${payNote}
          <div class="callout loss"><p><strong>지금 돌봄을 유지하는 것을 권해요</strong></p>
            ${(data.uncovered_reasons ?? []).map((u) => `<p>${esc(u.text)}${u.ask_where ? ` 확인할 곳: ${esc(u.ask_where)}` : ''}</p>`).join('') || '<p>조건에 맞는 계획이 없어요. 하고 싶은 일이나 비율, 결제 조건을 바꾸면 다시 계산해요.</p>'}</div>
          ${others.map(programBox).join('')}
          <div class="row"><a class="btn ghost" href="#/result/analysis">하고 싶은 일 고치기</a><a class="btn ghost" href="#/info/ratio">비율 바꾸기</a></div>`;
        v.sheet.querySelector('[data-act=pay]').addEventListener('click', payView);
        return;
      }

      const opts = data.options;
      h1.innerHTML = opts.length === 1 ? '맞는 계획을 하나 찾았어요.<br>내용을 확인해 주세요.' : `${opts.length === 2 ? '두' : opts.length}${opts.length === 2 ? '' : '개'} 계획을 비교한 뒤<br>하나를 선택해 주세요.`;
      const recs = data.recommended_ratios ?? [];
      const ratiosText = recs.filter((r) => r.ratio > 0).map((r) => `${benefitShort(r.type)} 급여의 ${r.ratio}%`).join(', ');
      const pendingRec = get().input.benefits.some((b) => b.ratio == null);
      const sameBudget = opts.every((o) => o.budget_krw === opts[0].budget_krw);
      const showLost = hasActivity();
      const maxLost = Math.max(1, ...opts.map((o) => o.care_minutes_lost_display ?? o.care_minutes_lost ?? 0));

      const table = `<table class="cmp"><caption class="sr-only">계획 비교 표</caption>
        <thead><tr><th scope="col">항목</th>${opts.map((o, i) => `<th scope="col">계획 ${i + 1}</th>`).join('')}</tr></thead>
        <tbody>
          <tr><th scope="row">월 예상 지출</th>${opts.map((o) => `<td>${krw(o.monthly_cost_krw)}</td>`).join('')}</tr>
          <tr><th scope="row">1회 구매</th>${opts.map((o) => `<td>${o.one_time_cost_krw ? krw(o.one_time_cost_krw) : '없음'}</td>`).join('')}</tr>
          <tr><th scope="row">6개월 예상 지출</th>${opts.map((o) => `<td>${krw(o.six_month_cost_krw)}</td>`).join('')}</tr>
          <tr><th scope="row">매달 남는 금액</th>${opts.map((o) => `<td>${krw(o.remaining_krw)}</td>`).join('')}</tr>
          ${showLost ? `<tr><th scope="row">줄어드는 활동지원</th>${opts.map((o) => `<td>월 ${minutes(o.care_minutes_lost_display ?? o.care_minutes_lost)}</td>`).join('')}</tr>` : ''}
          <tr><th scope="row">요청 항목</th>${opts.map((o) => `<td>${o.coverage.covered}/${o.coverage.total}</td>`).join('')}</tr>
          <tr><th scope="row">이용 서비스</th>${opts.map((o) => `<td>${o.items.map((x) => esc(x.label)).join(', ')}</td>`).join('')}</tr>
        </tbody></table>`;

      const draw = () => {
        const sel = get().result.selectedOptionId;
        v.sheet.innerHTML = `
          <h2 class="title">개인예산 이용계획 비교</h2>
          <p class="sub">${sameBudget ? `${opts.length === 2 ? '두 ' : ''}계획의 월 전환액은 ${krw(opts[0].budget_krw)}입니다.` : ''}${ratiosText ? `<br>${esc(ratiosText)}에 해당합니다.` : ''}</p>
          ${pendingRec && recs.length ? `<div class="callout soft"><p><strong>추천 비율</strong></p><p>${recs.map((r) => `${esc(benefitShort(r.type))} ${r.ratio}%`).join(' · ')}로 계산했어요. 5단계 시뮬레이션에서 바꿀 수 있어요.</p></div>` : ''}
          ${warningList(get().result.warnings, { skip: ['COPAY_DEDUCTED_AT_SETTLEMENT'] })}
          ${payLink}${payNote}
          <div role="radiogroup" aria-label="계획 선택">${opts.map((o, i) => planCard(o, i, o.id === sel, maxLost, { showLost })).join('')}</div>
          <button class="link-row top" data-toggle="others" aria-expanded="false">다른 지원을 받을 수 있는 서비스 보기</button>
          <div id="others" hidden>${others.length ? others.map(programBox).join('') : emptyBox('먼저 알아볼 다른 제도를 찾지 못했어요.')}</div>
          ${opts.length > 1 ? `<button class="link-row" data-toggle="table" aria-expanded="false">${opts.length === 2 ? '두' : '모든'} 계획을 표로 비교하기</button>
          <div id="table" hidden>${table}</div>` : ''}
          <h3>개인예산으로 구입할 수 있는 품목 확인</h3>
          ${itemCheckForm('예: 노트북, 휠체어')}`;
        v.footer.querySelector('[data-act=next]').disabled = !sel;
        bindItemCheck(v.sheet);
      };
      draw();
      v.sheet.addEventListener('change', (e) => {
        if (e.target.name !== 'opt') return;
        update((s) => { s.result.selectedOptionId = e.target.value; });
        draw();
        v.sheet.querySelector(`input[name=opt][value="${e.target.value}"]`).focus();
      });
      v.sheet.addEventListener('click', (e) => {
        const t = e.target.closest('[data-toggle]');
        if (t) {
          const box = v.sheet.querySelector(`#${t.dataset.toggle}`);
          box.hidden = !box.hidden; t.setAttribute('aria-expanded', !box.hidden);
        }
        if (e.target.closest('[data-act=pay]')) payView();
      });
      syncOn(v.sheet);

      // 마스코트 설명 (P2): 늦거나 실패하면 기본 문구 그대로
      if (get().ui.aiAvailable) {
        api.explain(get().input, opts[0]?.kind).then(({ data: ex }) => { if (ex.summary && h1.isConnected) h1.textContent = ex.summary; }).catch(() => {});
      }
    };

    await listView();
    return () => v?.cleanup();
  },
};
