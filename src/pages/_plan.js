// 선택지 계산 (B3, B5에서 같이 씀)
import { api } from '../api.js';
import { get, update, planInput } from '../store.js';
import { esc } from '../format.js';
import { loading, errorBox } from '../components/ui.js';

export async function loadOptions() {
  const res = await api.planOptions(planInput());
  update((s) => {
    s.result.options = res.data;
    s.result.warnings = res.warnings;
    const ids = res.data.options?.map((o) => o.id) ?? [];
    if (!ids.includes(s.result.selectedOptionId)) s.result.selectedOptionId = res.data.options?.find((o) => o.recommended)?.id ?? ids[0] ?? null;
  });
  return res;
}

export const selectedOption = () => {
  const r = get().result;
  return r.options?.options?.find((o) => o.id === r.selectedOptionId) ?? null;
};

export const hasActivity = () => get().input.benefits.some((b) => b.type === 'activity_support');

// 「개인예산으로 구입할 수 있는 품목 확인」 (B3·B4 공통)
const VERDICT = { allowed: '살 수 있어요', conditional: '담당자 확인 필요', review_required: '담당자 확인 필요', forbidden: '살 수 없어요' };
export const itemCheckForm = (placeholder) => `
  <form class="row" data-check>
    <label class="sr-only" for="chkItem">물건 이름</label>
    <input id="chkItem" placeholder="${esc(placeholder)}" autocomplete="off" maxlength="50">
    <button class="btn" style="flex:0 0 auto">확인</button>
  </form>
  <div id="chkOut" aria-live="polite"></div>`;

export function bindItemCheck(root) {
  const form = root.querySelector('[data-check]');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = form.querySelector('input').value.trim();
    const out = root.querySelector('#chkOut');
    if (!q) return;
    out.innerHTML = loading('비슷한 사례를 찾고 있어요');
    try {
      const { data } = await api.checkItem(q, get().input);
      out.innerHTML = `<div class="verdict ${esc(data.verdict)}"><p><strong>${esc(q)} · ${VERDICT[data.verdict] ?? ''}</strong></p>
        <p>${esc(data.message)}</p>${data.sources?.[0]?.title ? `<p class="src">근거: ${esc(data.sources[0].title)}</p>` : ''}
        <p class="small muted">마지막 결정은 지원위원회가 해요.</p></div>`;
    } catch (err) { out.innerHTML = errorBox(err); }
  });
}
