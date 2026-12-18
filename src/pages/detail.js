// B4 4/6 세부 계획 — 서비스별 이용계획 (+ 초과분 본인 부담 예시)
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update, planInput } from '../store.js';
import { go } from '../main.js';
import { esc, krw } from '../format.js';
import { ITEM_COLORS, serviceIcon } from '../constants.js';
import { navBtns } from '../components/choice.js';
import { withLoad, warningList, badge, fact, loading, errorBox } from '../components/ui.js';
import { resourceCard, programBox } from '../components/cards.js';
import { selectedOption, loadOptions, itemCheckForm, bindItemCheck } from './_plan.js';

const PROGRESS = { label: '4 / 6 세부 계획', stage: 4 };
const pct1 = (n, d) => `${d ? Math.round((n / d) * 1000) / 10 : 0}%`;

export default {
  title: '세부 계획',
  guard: () => (!selectedOption() ? '/result/options' : null),
  async render(root) {
    let v;
    let data;
    let warnings;
    const o = selectedOption();

    const copayView = () => {
      v?.cleanup();
      v = screen(root, {
        progress: PROGRESS,
        bubble: '먼저 내는 돈과 정산 후에\n부담할 돈을 비교해 보세요.', mascot: 'NEXT',
        body: `
          <h2 class="title">20만 원짜리 서비스 이용 예시</h2>
          <p class="sub">이용계획에 포함된 서비스의 비용이 모두 인정되고, 이월액을 합친 예산이 15만 원인 경우입니다.</p>
          <div class="facts big-num">
            ${fact('먼저 결제하는 금액', '20만 원')}
            ${fact('사용 가능한 예산', '<span class="green">15만 원</span>')}
            ${fact('예상 지원액 (공제 전)', '<span class="green">15만 원</span>')}
            ${fact('직접 부담하는 초과분', '5만 원')}
          </div>
          <div class="callout base"><p><strong>지난달에 5만 원이 남았다면?</strong></p>
            <p>이번 달 전환액 15만 원에 이월액 5만 원이 더해져 총 20만 원을 쓸 수 있습니다. 이 경우 예산을 초과하는 금액은 없습니다.</p></div>
          <h3>정산 절차</h3>
          <p class="muted">먼저 결제한 뒤 영수증과 필요한 증빙을 제출합니다. 심사 결과와 기존 본인부담금 공제에 따라 실제 입금액은 달라질 수 있습니다.</p>`,
        footer: '<button class="btn" data-act="back">세부 계획으로 돌아가기</button>',
      });
      v.footer.querySelector('[data-act=back]').addEventListener('click', () => { mainView(); root.querySelector('[data-act=copay]')?.focus(); });
    };

    const mainView = async () => {
      v?.cleanup();
      v = screen(root, {
        progress: PROGRESS,
        bubble: '서비스별 예상 비용과\n이용 기관을 확인해 주세요.', mascot: 'NEXT',
        body: '', footer: navBtns('다음: 시뮬레이션'),
      });
      v.footer.addEventListener('click', (e) => {
        if (e.target.dataset.act === 'prev') history.back();
        if (e.target.dataset.act === 'next') go('/result/simulate');
      });
      if (!data) {
        try {
          ({ data, warnings } = await withLoad(v.sheet, '주변 기관을 찾고 있어요', async () => {
            try { return await api.planDetail(planInput(), o.id); } catch (e) {
              if (e.code === 'NOT_FOUND') { await loadOptions(); go('/result/options'); }
              throw e;
            }
          }));
          update((s) => { s.result.detail = data; });
        } catch { return; }
      }

      const p = get().input.profile;
      const months = data.months ?? o.months ?? [];
      const m0 = months[0]; const m1 = months[1];
      const budget = data.budget_krw;
      const monthly = data.items.filter((it) => it.monthly_krw > 0);
      const color = (i) => ITEM_COLORS[i % ITEM_COLORS.length];
      const rest = Math.max(0, data.remaining_krw);
      const bar = monthly.map((it, i) => `<span style="flex:${it.monthly_krw};background:${color(i)}">${serviceIcon(it.service)}</span>`).join('')
        + (rest > 0 ? `<span class="rest" style="flex:${rest}"></span>` : '');
      const legend = monthly.map((it, i) => `<li><span class="dot" style="background:${color(i)}"></span>${serviceIcon(it.service)} ${esc(it.label)} <strong>${pct1(it.monthly_krw, budget)}</strong></li>`).join('')
        + (rest > 0 ? `<li><span class="dot rest"></span>${m0 ? `${m0.month}월 말 ` : ''}예상 잔액 <strong>${pct1(rest, budget)}</strong></li>` : '');
      const progs = data.other_programs_first ?? [];
      const ratioLabel = get().input.benefits.length === 1 && o.ratio != null ? ` (${o.ratio}%)` : '';
      const hearing = p.disability_types.includes('hearing');

      v.sheet.innerHTML = `
        <h2 class="title">서비스별 이용계획</h2>
        <p class="sub">${esc(p.sigungu)}에서 ${months.length ? `${months[0].month}월부터 ${months.at(-1).month}월까지` : '6개월 동안'} 이용한다고 가정한 예시입니다. 실제 이용료와 다를 수 있습니다.</p>
        ${warningList(warnings)}
        <div class="facts big-num">
          ${fact(`월 전환액${ratioLabel}`, krw(budget))}
          ${fact('월 예상 지출', `<span class="green">${krw(data.monthly_cost_krw)}</span>`)}
          ${fact(m0 ? `${m0.month}월 말 예상 잔액` : '매달 남는 돈', krw(m0?.balance_krw ?? data.remaining_krw))}
        </div>
        <div class="stack" aria-hidden="true" style="margin-top:14px">${bar}</div>
        <ul class="legend" aria-label="예산 중 서비스별 비율">${legend}</ul>

        ${m0 && m1 ? `<h3>${m1.month}월에 사용할 수 있는 예산</h3>
          <div class="facts big-num">
            ${fact(`${m0.month}월에서 넘어온 금액`, `<span class="green">${krw(m0.balance_krw)}</span>`)}
            ${fact(`${m1.month}월 전환액`, `<span class="green">${krw(m1.budget_krw)}</span>`)}
            ${fact(`${m1.month}월 이용 가능액`, krw(m0.balance_krw + m1.budget_krw))}
          </div>
          <p class="hint">사업 기간에 남은 예산은 다음 달로 자동 이월됩니다. 이후 달의 예산을 미리 쓸 수는 없습니다.</p>` : ''}

        <div class="callout base"><p><strong>결제와 정산은 어떻게 하나요?</strong></p>
          <p>이용계획에 합의한 뒤 비용을 먼저 결제하고 영수증을 제출합니다. 확인을 거쳐 인정된 금액만 정산됩니다. 사용 가능한 예산을 넘는 금액은 직접 부담합니다.</p></div>
        <button class="link-row" data-act="copay">20만 원 결제 시 본인 부담 예시 보기</button>

        ${data.items.map((it, i) => {
          const own = progs.filter((x) => !x.services || x.services.includes(it.service));
          const amount = it.one_time_krw ? `${it.month ? `${it.month}월 ` : ''}1회 ${krw(it.one_time_krw)}` : `월 ${krw(it.monthly_krw)}`;
          return `
          <section class="item">
            <h3><span class="ico" style="background:${color(monthly.indexOf(it) >= 0 ? monthly.indexOf(it) : i)}" aria-hidden="true">${serviceIcon(it.service)}</span>${esc(it.label)}</h3>
            <p class="price">${amount} ${badge(it.price_status)}</p>
            ${it.reason ? `<p>${esc(it.reason)}</p>` : ''}
            ${(it.why ?? []).filter((w) => w.text !== it.reason).map((w) => `<p class="small">${esc(w.text)}</p>`).join('')}
            ${it.assumption ? `<p class="hint">${esc(it.assumption)}</p>` : ''}
            ${(it.resources ?? []).map(resourceCard).join('')}
            ${it.not_found ? `<div class="callout loss"><p><strong>${esc(it.not_found_label ?? it.label)} 정보 확인 필요</strong></p><p>${esc(it.not_found_text ?? '이 지역 자료에서 찾지 못했습니다. 담당자와 함께 확인해 주세요.')}</p></div>` : ''}
            ${!it.not_found && !(it.resources ?? []).length ? '<p class="hint">가까운 곳을 아직 못 찾았어요.</p>' : ''}
            ${own.map(programBox).join('')}
          </section>`;
        }).join('')}

        <section class="item">
          <h3>🛒 사고 싶은 물건이 있나요?</h3>
          ${itemCheckForm('예: 태블릿, 수영장, 에어컨')}
        </section>
        ${hearing ? `<section class="item"><button class="link-row" data-act="glossary" aria-expanded="false">어려운 말 풀이 · 수어로 보기</button><div id="gloss" aria-live="polite"></div></section>` : ''}`;
      bindItemCheck(v.sheet);
      v.sheet.querySelector('[data-act=copay]').addEventListener('click', copayView);
      v.sheet.querySelector('[data-act=glossary]')?.addEventListener('click', async (e) => {
        const box = v.sheet.querySelector('#gloss');
        const btn = e.currentTarget;
        if (btn.getAttribute('aria-expanded') === 'true') { box.innerHTML = ''; btn.setAttribute('aria-expanded', 'false'); return; }
        btn.setAttribute('aria-expanded', 'true');
        box.innerHTML = loading();
        try {
          const { data: g } = await api.glossary(['개인예산', '정산', '이월']);
          box.innerHTML = g.terms.map((t) => `<div class="place"><p><strong>${esc(t.term)}</strong></p><p>${esc(t.plain)}</p>
            ${t.sign_video_url ? `<p><a href="${esc(t.sign_video_url)}" target="_blank" rel="noopener">수어 영상 보기</a></p>` : '<p class="small muted">수어 영상 준비 중</p>'}</div>`).join('');
        } catch (err) { box.innerHTML = errorBox(err); }
      });
    };

    await mainView();
    return () => v?.cleanup();
  },
};
