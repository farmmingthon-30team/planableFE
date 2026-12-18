// B6 6/6 최종 결정 — 선택한 계획 요약 (+ 월별 이월 내역)
import { screen } from '../shell.js';
import { get, reset } from '../store.js';
import { go } from '../main.js';
import { esc, krw, minutes } from '../format.js';
import { domainLabel, benefitShort } from '../constants.js';
import { fact, findWarning } from '../components/ui.js';
import { selectedOption, hasActivity } from './_plan.js';

const PROGRESS = { label: '6 / 6 최종 결정', stage: 6 };

export default {
  title: '최종 결정',
  guard: () => (!selectedOption() ? '/result/options' : null),
  async render(root) {
    let v;
    const o = selectedOption();
    const s = get();
    const idx = s.result.options.options.indexOf(o) + 1;
    const months = o.months ?? [];
    const last = months.at(-1);
    const done = s.input.needs.filter((n) => n.confirmed);
    const order = s.input.priority.filter((d) => done.some((n) => n.domain === d));
    const ratioText = s.input.benefits.map((b) => `${benefitShort(b.type)} ${b.ratio ?? '추천'}${b.ratio == null ? '' : '%'}`).join(' · ');
    const lost = o.care_minutes_lost_display ?? o.care_minutes_lost;
    const copayW = findWarning(s.result.warnings, 'COPAY_DEDUCTED_AT_SETTLEMENT');

    // 활동지원 남는 시간: A5-2·A7에서 받은 preview 행에서 고른 비율의 remaining_minutes
    const act = s.result.preview?.by_benefit?.find((b) => b.type === 'activity_support');
    const actRatio = s.input.benefits.find((b) => b.type === 'activity_support')?.ratio
      ?? s.result.options.recommended_ratios?.find((r) => r.type === 'activity_support')?.ratio;
    const remain = act?.rows?.find((r) => r.ratio === actRatio)?.remaining_minutes ?? null;
    const min = s.input.constraints.min_care_minutes;

    const monthsView = () => {
      v?.cleanup();
      const m0 = months[0]; const m1 = months[1];
      v = screen(root, {
        progress: PROGRESS,
        bubble: '지난달에 남은 예산을 더해\n월별 잔액을 계산했습니다.', mascot: 'CHECK',
        body: `
          <h2 class="title">계획 ${idx} · 월별 예상 잔액</h2>
          <p class="sub">${months.length ? `${months[0].month}월부터 ${last.month}월까지 매월 ${krw(o.budget_krw)}을 전환해 ${krw(o.monthly_cost_krw)}씩 지출하는 예시입니다.` : ''}</p>
          <div class="facts big-num">${months.map((m, i) => fact(`${m.month}월 말 잔액`, i === months.length - 1 ? `<span class="green">${krw(m.balance_krw)}</span>` : krw(m.balance_krw))).join('')}</div>
          ${months.some((m) => m.spend_krw > o.monthly_cost_krw) ? `<p class="hint">${months.filter((m) => m.spend_krw > o.monthly_cost_krw).map((m) => `${m.month}월에는 1회 구매를 더해 ${krw(m.spend_krw)}을 씁니다.`).join(' ')}</p>` : ''}
          ${m0 && m1 ? `<div class="callout base"><p><strong>${m1.month}월 잔액 계산 방법</strong></p>
            <p>${m0.month}월 잔액 ${krw(m0.balance_krw)}에 ${m1.month}월 전환액 ${krw(m1.budget_krw)}을 더합니다. 여기에서 ${krw(m1.spend_krw)}을 쓰면 ${krw(m1.balance_krw)}이 남습니다.</p></div>` : ''}
          <p class="muted">사업 종료 시 남는 금액은 환급액이나 복원되는 활동지원 시간에 포함하지 않았습니다.</p>`,
        footer: '<button class="btn" data-act="back">선택한 계획으로 돌아가기</button>',
      });
      v.footer.querySelector('[data-act=back]').addEventListener('click', () => { mainView(); root.querySelector('[data-act=months]')?.focus(); });
    };

    const mainView = () => {
      v?.cleanup();
      v = screen(root, {
        progress: PROGRESS,
        bubble: '선택하신 계획을 바탕으로\n담당자와 상담해 주세요.', mascot: 'CHECK',
        body: `
          <h2 class="title">선택한 계획 요약</h2>
          ${s.ui.pilot === false ? `<div class="callout gray"><p><strong>${esc(s.input.profile.sigungu)} 모의 계산 결과</strong></p>
            <p>${esc(s.input.profile.sigungu)}는 2026년 시범사업 대상 지역에 포함되지 않습니다. 이 계획은 신청용으로 사용할 수 없으며 상담 시 참고할 수 있습니다.</p></div>` : ''}
          <div class="facts big-num" style="margin-top:14px">
            ${fact('월 전환액', `<span class="green">${krw(o.budget_krw)}</span>`)}
            ${fact('월 예상 지출 (선결제)', `<span class="green">${krw(o.monthly_cost_krw)}</span>`)}
            ${fact('매월 새로 남는 금액', `<span class="green">${krw(o.remaining_krw)}</span>`)}
            ${hasActivity() ? fact('줄어드는 활동지원 시간', `<span class="loss">월 약 ${minutes(lost)}</span>`) : ''}
            ${fact('6개월 예상 지출', krw(o.six_month_cost_krw ?? o.monthly_cost_krw * 6))}
            ${last ? fact('6개월 누적 예상 잔액', krw(last.balance_krw)) : ''}
          </div>
          ${months.length ? '<button class="link-row top" data-act="months">월별 이월액과 잔액 보기</button>' : ''}
          <div class="callout base"><p><strong>정산 시 확인할 사항</strong></p>
            ${copayW ? `<p>${esc(copayW.message)}</p>` : ''}
            <p>인정된 지출액에서 기존 본인부담금이 먼저 공제될 수 있습니다. 사업 종료 후 돌려받는 공제액과 달리, 예산을 초과해 직접 낸 금액은 돌려받을 수 없습니다.</p></div>

          <h3>계획 상세 정보</h3>
          <dl class="detail">
            <dt>선택한 계획</dt><dd>계획 ${idx} · ${esc(o.title)} (${esc(ratioText)} 전환)</dd>
            ${remain != null ? `<dt>전환 후 활동지원 시간</dt><dd>월 약 ${minutes(remain)} 유지${min != null ? ` · 필요한 시간 ${minutes(min)}` : ''}</dd>` : ''}
            <dt>요청 항목 반영 내역</dt><dd>${o.coverage.covered === o.coverage.total ? `${o.coverage.total}개 모두 반영` : `${o.coverage.total}개 중 ${o.coverage.covered}개 반영`} (${done.map((n) => esc(n.label)).join(' · ')})</dd>
            <dt>지원 우선순위</dt><dd>${order.map((d) => esc(domainLabel(d))).join(' → ')}</dd>
            <dt>서비스별 월 예상 지출</dt><dd>${o.items.map((i) => `${esc(i.label)} ${krw(i.monthly_krw)}`).join('<br>')}${(o.one_time_items ?? []).map((x) => `<br>${esc(x.label)} ${krw(x.amount_krw)} (${x.month}월 1회)`).join('')}</dd>
          </dl>
          <details><summary>계산 근거와 가정 보기</summary>
            <ul class="why">${(o.why ?? []).map((w) => `<li>${esc(w.text)}</li>`).join('')}
              <li>줄어드는 시간은 전환액 ÷ 시간당 단가(일반 시간대)로 계산했습니다.</li>
              <li>주간활동·방과후 금액과 서비스 가격은 가정 금액입니다.</li></ul></details>`,
        footer: `
          <button class="btn" data-act="report">계획서 보기 · 인쇄</button>
          <button class="btn secondary" data-act="restart">처음부터 다시</button>
          <button class="btn text" data-act="prev">이전으로</button>`,
      });
      v.sheet.querySelector('[data-act=months]')?.addEventListener('click', monthsView);
      v.footer.addEventListener('click', (e) => {
        const act = e.target.dataset.act;
        if (act === 'report') go('/report');
        if (act === 'prev') history.back();
        if (act === 'restart' && confirm('입력한 내용이 모두 지워져요. 처음부터 할까요?')) { reset(); go('/'); }
      });
    };

    // 활동지원 월 시간이 없으면 한 번 받아 둠 (새로고침 뒤)
    mainView();
    return () => v?.cleanup();
  },
};
