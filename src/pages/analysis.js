// B2 2/6 분석 — 입력 내용 확인
import { screen } from '../shell.js';
import { get, update, subscribe } from '../store.js';
import { go } from '../main.js';
import { esc } from '../format.js';
import { DOMAINS, domainLabel } from '../constants.js';
import { gridRadio, syncOn, navBtns } from '../components/choice.js';

// evidence: 서버는 문자열("수영"), mock은 {text,start,end}. store에는 받은 그대로 둠(BE NeedIn.evidence는 String)
const evText = (n) => (typeof n.evidence === 'string' ? n.evidence : n.evidence?.text) || '';

// 쓰신 말에서 evidence 부분에 밑줄
function highlight(text, needs) {
  const spans = needs.map((n) => {
    if (n.evidence?.end > n.evidence?.start) return [n.evidence.start, n.evidence.end];
    const t = evText(n), at = t ? text.indexOf(t) : -1;
    return at < 0 ? null : [at, at + t.length];
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  let out = ''; let i = 0;
  for (const [s, e] of spans) {
    if (s < i) continue;
    out += esc(text.slice(i, s)) + `<mark>${esc(text.slice(s, e))}</mark>`;
    i = e;
  }
  return out + esc(text.slice(i));
}

const activeOrder = (s) => s.input.priority.filter((d) => s.input.needs.some((n) => n.domain === d && n.confirmed));

export default {
  title: '분석',
  guard: () => (!get().input.needs.length ? '/info/needs' : null),
  render(root) {
    const draw = () => {
      const s = get();
      const used = new Set(s.input.needs.map((n) => n.domain));
      const order = activeOrder(s);
      const blocked = s.result.parse?.blocked_mentions ?? [];
      const llm = s.result.llmDiff;
      const mob = s.input.mobility_difficulty;
      return `
        <h2 class="title">입력 내용 확인</h2>
        <p class="ai-status">${s.ui.aiAvailable ? (llm ? 'AI가 다시 확인했습니다.' : 'AI가 한 번 더 확인하고 있어요.') : '필요한 지원을 정리했습니다.'}</p>
        ${llm?.length ? `<div class="callout soft" role="status"><p><strong>AI가 ${llm.map((n) => esc(n.label)).join(', ')}을 더 찾았어요</strong></p>
          <button class="link-btn" data-act="llmAdd">목록에 넣기</button></div>` : ''}

        ${s.ui.rawNeedText ? `<h3>입력하신 내용</h3>
          <div class="quote"><p>${highlight(s.ui.rawNeedText, s.input.needs)}</p></div>
          <p class="hint">밑줄은 지원 항목을 정할 때 참고한 부분입니다.</p>` : ''}
        ${blocked.length ? `<div class="callout loss"><p><strong>이건 개인예산으로 살 수 없어요</strong></p>
          ${blocked.map((b) => `<p>${esc(b.text)}${b.reason ? ` — ${esc(b.reason)}` : ''}</p>`).join('')}</div>` : ''}

        <h3>필요한 지원</h3>
        <p class="sub">필요하지 않은 항목은 선택을 해제해 주세요.</p>
        <ul class="need-list">${s.input.needs.map((n) => `
          <li><label class="check-card">
            <input type="checkbox" data-need="${esc(n.id)}" ${n.confirmed ? 'checked' : ''}>
            <span><strong>${esc(domainLabel(n.domain))} · ${esc(n.label)}</strong>
            ${evText(n) ? `<small>“${esc(evText(n))}”</small>` : ''}</span></label></li>`).join('')}
        </ul>
        ${DOMAINS.some((d) => !used.has(d.code)) ? `<p class="field-label"><strong>지원 항목 추가</strong></p>
          <div class="chips">${DOMAINS.filter((d) => !used.has(d.code)).map((d) =>
            `<button class="chip" data-add="${d.code}">+ ${esc(d.label)}</button>`).join('')}</div>` : ''}
        <p id="needErr" class="field-err" hidden></p>

        <h3>지원 우선순위</h3>
        <p class="sub">가장 중요한 항목을 맨 위로 옮겨 주세요.</p>
        <ol class="rank">${order.map((d, i) => `
          <li><span class="num">${i + 1}</span><span class="grow">${esc(domainLabel(d))}</span>
            <button class="sq" data-up="${i}" aria-label="${esc(domainLabel(d))} 위로" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="sq" data-down="${i}" aria-label="${esc(domainLabel(d))} 아래로" ${i === order.length - 1 ? 'disabled' : ''}>↓</button></li>`).join('')}
        </ol>

        <h3>이동 지원이 필요하신가요?</h3>
        ${gridRadio('mob', [{ value: 'yes', label: '예' }, { value: 'no', label: '아니요' }], mob == null ? '' : mob ? 'yes' : 'no')}`;
    };

    const v = screen(root, {
      progress: { label: '2 / 6 분석', stage: 2 },
      bubble: '입력하신 내용을 정리했습니다.\n맞는지 확인해 주세요.', mascot: 'CHECK',
      body: draw(),
      footer: navBtns('계획 비교하기'),
    });
    const redraw = (focusSel) => { v.sheet.innerHTML = draw(); if (focusSel) v.sheet.querySelector(focusSel)?.focus(); };
    const unsub = subscribe((s) => { if (s.result.llmDiff && !v.sheet.querySelector('[data-act=llmAdd]')) redraw(); });

    v.sheet.addEventListener('change', (e) => {
      const id = e.target.dataset.need;
      if (id) { update((s) => { s.input.needs.find((n) => n.id === id).confirmed = e.target.checked; }); return redraw(`[data-need="${id}"]`); }
      if (e.target.name === 'mob') update((s) => { s.input.mobility_difficulty = e.target.value === 'yes'; });
      syncOn(v.sheet);
    });
    v.sheet.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'llmAdd') {
        update((s) => {
          s.result.llmDiff.forEach((n) => { if (!s.input.needs.some((x) => x.id === n.id)) s.input.needs.push({ ...n, confirmed: true }); });
          s.input.priority = [...new Set([...s.input.priority, ...s.result.llmDiff.map((n) => n.domain)])];
          s.result.llmDiff = [];
        });
        return redraw('.need-list input');
      }
      if (b.dataset.add) {
        const d = b.dataset.add;
        update((s) => {
          s.input.needs.push({ id: `m_${d}`, domain: d, item: null, label: domainLabel(d), kind: 'want', evidence: null, confirmed: true });
          s.input.priority = [...new Set([...s.input.priority, d])];
        });
        return redraw(`[data-need="m_${d}"]`);
      }
      const swap = (i, j) => update((s) => {
        const order = activeOrder(s);
        [order[i], order[j]] = [order[j], order[i]];
        s.input.priority = [...order, ...s.input.priority.filter((d) => !order.includes(d))];
      });
      if (b.dataset.up) { swap(+b.dataset.up, +b.dataset.up - 1); redraw(`[data-up="${Math.max(1, +b.dataset.up - 1)}"]`); }
      if (b.dataset.down) { swap(+b.dataset.down, +b.dataset.down + 1); redraw(`[data-down="${+b.dataset.down + 1}"]`); }
    });
    v.footer.addEventListener('click', (e) => {
      const act = e.target.dataset.act;
      if (act === 'prev') history.back();
      if (act === 'next') {
        if (!get().input.needs.some((n) => n.confirmed)) {
          const err = v.sheet.querySelector('#needErr'); err.textContent = '필요한 지원을 하나 이상 남겨 주세요.'; err.hidden = false; err.scrollIntoView({ block: 'center' });
          return;
        }
        update((s) => { s.result.options = null; s.result.selectedOptionId = null; });
        go('/result/options');
      }
    });
    return () => { unsub(); v.cleanup(); };
  },
};
