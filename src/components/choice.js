import { esc } from '../format.js';

// 라디오 카드 목록 (A3, A5, A6 같은 세로 선택지)
export function radioList(name, items, cur) {
  return `<div class="radio-list" role="radiogroup">${items.map((it) => `
    <label class="radio-card ${String(it.value) === String(cur) ? 'on' : ''} ${it.dim ? 'dim' : ''}">
      <input type="radio" name="${name}" value="${esc(it.value)}" ${String(it.value) === String(cur) ? 'checked' : ''}>
      <span class="mark" aria-hidden="true"></span>
      <span class="txt"><strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
    </label>`).join('')}</div>`;
}

// 2열 카드 (A1 나이대)
export function gridRadio(name, items, cur) {
  return `<div class="grid2" role="radiogroup">${items.map((it) => `
    <label class="radio-card ${it.value === cur ? 'on' : ''}">
      <input type="radio" name="${name}" value="${esc(it.value)}" ${it.value === cur ? 'checked' : ''}>
      <span class="mark" aria-hidden="true"></span>
      <span class="txt"><strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
    </label>`).join('')}</div>`;
}

// 칩 (A2 장애 유형 다중선택, A0 입력 방식)
export function chips(name, items, selected, { multi = true } = {}) {
  const type = multi ? 'checkbox' : 'radio';
  return `<div class="chips">${items.map((it) => {
    const on = multi ? selected.includes(it.value) : selected === it.value;
    return `<label class="chip ${on ? 'on' : ''} ${it.disabled ? 'dim' : ''}">
      <input type="${type}" name="${name}" value="${esc(it.value)}" ${on ? 'checked' : ''} ${it.disabled ? 'disabled' : ''}>
      ${on ? '<span aria-hidden="true">✓</span>' : ''}${it.icon ? `<span aria-hidden="true">${it.icon}</span>` : ''}${esc(it.label)}
    </label>`;
  }).join('')}</div>`;
}

// 선택 표시(on 클래스)를 입력 상태와 맞춤 — change 이벤트마다 호출
export function syncOn(root) {
  root.querySelectorAll('label.radio-card, label.chip').forEach((l) => {
    const i = l.querySelector('input');
    l.classList.toggle('on', i.checked);
  });
}

// B단계 하단: [이전] [다음]
export const navBtns = (next, { nextDisabled = false } = {}) => `<div class="row">
  <button class="btn secondary" data-act="prev">이전</button>
  <button class="btn" data-act="next" ${nextDisabled ? 'disabled' : ''}>${esc(next)}</button></div>`;

// 하단 버튼 줄: [말로 답하기] [다음]
export const footerBtns = ({ voice = true, prev = false, next = '다음', nextDisabled = false } = {}) => `
  ${voice ? '<button class="btn soft" data-act="voice">🎙 말로 답하기</button>' : ''}
  <div class="row">
    ${prev ? '<button class="btn ghost" data-act="prev">이전</button>' : ''}
    <button class="btn" data-act="next" ${nextDisabled ? 'disabled' : ''}>${esc(next)}</button>
  </div>`;
