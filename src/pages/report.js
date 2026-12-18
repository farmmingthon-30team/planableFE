// B7 이용계획서 초안 — POST /report JSON을 HTML로, 인쇄 CSS
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, planInput } from '../store.js';
import { esc, krw } from '../format.js';
import { withLoad, fact, badge } from '../components/ui.js';
import { selectedOption } from './_plan.js';

const field = (f) => `
  ${f.label ? `<p class="small muted">${esc(f.label)}${f.draft ? ' (초안)' : ''}</p>` : ''}
  ${f.write_by_hand ? '<p class="write-line">인쇄 후 직접 작성해 주세요.</p>' : `<p class="pre">${esc(f.value ?? '')}</p>`}`;

export default {
  title: '이용계획서 초안',
  guard: () => (!selectedOption() ? '/result/options' : null),
  async render(root) {
    const o = selectedOption();
    const v = screen(root, {
      header: '이용계획서 초안',
      headerRight: '<a class="link-btn no-print" href="#/result/decide">← 결과로 돌아가기</a>',
      back: false,
      bubble: '이용계획서 초안입니다.\n지원인과 함께 검토해 주세요.', mascot: 'CELEBRATE',
      body: '',
      footer: `<button class="btn" data-act="print">인쇄하기</button>
        <a class="btn secondary" href="#/result/decide">결과로 돌아가기</a>
        <p class="small muted center" style="margin:0">이름과 등록번호는 이 화면에서 수집하지 않습니다.</p>`,
    });
    v.footer.querySelector('[data-act=print]').addEventListener('click', () => window.print());

    const d = await withLoad(v.sheet, '계획서를 만들고 있어요', async () => (await api.report(planInput(), o)).data);
    if (d.status === 'no_budget') {
      v.sheet.innerHTML = `<h2 class="title">개인예산 이용계획서</h2>
        <div class="callout base"><p><strong>기존 급여를 그대로 쓰는 쪽을 골랐어요</strong></p><p>${esc(d.notice ?? '')}</p></div>`;
      v.footer.querySelector('[data-act=print]').hidden = true;
      return v.cleanup;
    }
    const t = d.budget_table;
    const basis = d.budget_basis && d.budget_basis !== 'confirmed' ? ` ${badge(d.budget_basis)}` : '';
    v.sheet.innerHTML = `
      <h2 class="title">${esc(d.title)} ${d.is_draft ? '<span class="draft-tag">초안</span>' : ''}</h2>
      ${d.notice ? `<p class="sub pre">${esc(d.notice)}</p>` : ''}
      ${get().ui.pilot === false ? '<p class="hint">시범지역이 아니어서 신청용으로 쓸 수 없는 모의 계산입니다.</p>' : ''}
      ${d.sections.map((sec) => `<section class="doc-sec"><h3>${sec.no}. ${esc(sec.title)}</h3>${sec.fields.map(field).join('')}</section>`).join('')}
      <section class="doc-sec">
        <h3>${d.sections.length + 1}. 서비스별 편성 예산 (${t.period_months}개월)</h3>
        <div class="facts">
          ${t.rows.map((r) => fact(r.label ?? r.service, krw(r.amount_krw))).join('')}
          ${fact('예상 지출', `<span class="green">${krw(t.total_krw)}</span>`, 'total')}
          ${fact(`${t.period_months}개월 전환액`, krw(t.budget_total_krw) + basis)}
          ${d.summary?.balance_end_krw != null ? fact(`${t.period_months}개월 누적 예상 잔액`, krw(d.summary.balance_end_krw)) : ''}
        </div>
        <p class="hint">매월 남은 예산을 이월해 계산했습니다. 마지막 달의 잔액은 환급 예정액이 아닙니다.</p>
      </section>
      ${d.sources?.length ? `<p class="src">근거: ${d.sources.map((s) => esc(s.title ?? s)).join(' · ')}</p>` : ''}
      <p class="small muted">입력: ${d.entered_by === 'supporter' ? '가족 또는 지원자' : '본인'}</p>`;
    return v.cleanup;
  },
};
