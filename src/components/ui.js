import { esc, krw } from '../format.js';

// 상태 배지: 색만으로 구분하지 않고 꼭 글자로
const STATUS = {
  confirmed: null,
  estimated: { text: '가정 금액', cls: 'b-est' },
  inquire: { text: '가격 문의', cls: 'b-inq' },
  unknown: { text: '확인 필요', cls: 'b-unk' },
  example: { text: '예시 금액', cls: 'b-ex' },
  user_entered: { text: '직접 입력', cls: 'b-user' },
};
export function badge(status, text) {
  const s = STATUS[status];
  return s ? `<span class="badge ${s.cls}">${esc(text ?? s.text)}</span>` : '';
}
// 바우처 금액(주간·방과후)은 「예상 금액」
export const voucherBadge = (status) => badge(status, status === 'estimated' ? '예상 금액' : undefined);

// 화면 위 노란 안내. 같은 코드는 한 번만. only/skip으로 이 화면에 맞는 코드만
export function warningList(warnings, { only, skip = [] } = {}) {
  const seen = new Set();
  const list = (warnings ?? []).filter((w) => {
    if (seen.has(w.code) || skip.includes(w.code) || (only && !only.includes(w.code))) return false;
    seen.add(w.code); return true;
  });
  if (!list.length) return '';
  return `<ul class="warn" aria-label="확인이 필요한 내용">${list.map((w) => `<li>${esc(w.message)}</li>`).join('')}</ul>`;
}
export const findWarning = (warnings, code) => (warnings ?? []).find((w) => w.code === code) ?? null;

export const loading = (text = '불러오는 중이에요') =>
  `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>${esc(text)}</div>`;

// 오류: 서버 message 그대로. retry가 있으면 「다시 시도」
export const errorBox = (err, { retry = false } = {}) =>
  `<div role="alert"><p class="error">${esc(err.message)}</p>${retry ? '<button class="btn ghost" data-act="retry">다시 시도</button>' : ''}</div>`;

export const emptyBox = (text) => `<div class="callout base" role="status"><p>${esc(text)}</p></div>`;

// 호출 화면 공통: 불러오는 중 → 성공(draw) / 오류(다시 시도)
export async function withLoad(el, text, fn) {
  el.innerHTML = loading(text);
  try { return await fn(); } catch (e) {
    el.innerHTML = errorBox(e, { retry: true });
    return new Promise((resolve) => {
      el.querySelector('[data-act=retry]').addEventListener('click', () => resolve(withLoad(el, text, fn)), { once: true });
    });
  }
}

export const fact = (label, value, cls = '') => `<div class="fact ${cls}"><span>${esc(label)}</span><span>${value}</span></div>`;

export function price(p) {
  if (!p) return '';
  if (p.status === 'inquire' || p.status === 'unknown') return badge(p.status);
  const amt = p.amount_krw != null ? krw(p.amount_krw)
    : p.range_krw ? `${krw(p.range_krw[0])} ~ ${krw(p.range_krw[1])}` : '';
  return `${amt}${p.unit ? ` / ${esc(p.unit)}` : ''} ${badge(p.status)}`;
}

// 아래 시트. html 안의 [data-act=close]가 닫기. 반환값: { el, close }
export function openSheet(html, { label }) {
  const prev = document.activeElement;
  const dim = document.createElement('div');
  dim.className = 'backdrop';
  dim.innerHTML = `<div class="bsheet" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`;
  document.body.appendChild(dim);
  const sheet = dim.firstElementChild;
  const close = () => { dim.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { // 시트 안에서만 포커스 돌기
      const f = [...sheet.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener('keydown', onKey);
  dim.addEventListener('click', (e) => { if (e.target === dim || e.target.closest('[data-act=close]')) close(); });
  (sheet.querySelector('input, button') ?? sheet).focus();
  return { el: sheet, close };
}
