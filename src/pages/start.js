// A0 시작
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { chips, syncOn } from '../components/choice.js';

export default {
  title: '시작',
  render(root) {
    const s = get();
    const v = screen(root, {
      back: false,
      progress: null,
      bubble: '안녕하세요, 귀담이예요.\n필요한 지원을 알려 주시면\n개인예산 계획을 함께 세워요.',
      mascot: 'GREETING',
      body: `
        <h2 class="title">누가 입력하시나요?</h2>
        ${chips('by', [{ value: 'self', label: '본인' }, { value: 'supporter', label: '가족 또는 지원자' }], s.input.entered_by, { multi: false })}
        <label class="check small muted"><input type="checkbox" id="consent" ${s.ui.consentLog ? 'checked' : ''}>
          서비스 개선을 위한 익명 사용 기록 동의 (선택)</label>
        <p class="muted small">입력한 내용은 저장되지 않습니다.</p>`,
      footer: '<button class="btn" data-act="next">시작하기</button>',
    });
    // 앱 시작 시 1회: AI 사용 가능 여부. 실패해도 AI 없이 진행
    api.health().then(({ data }) => update((st) => { st.ui.aiAvailable = !!data.llm_available; })).catch(() => {});

    v.sheet.addEventListener('change', () => syncOn(v.sheet));
    v.footer.addEventListener('click', (e) => {
      if (e.target.dataset.act !== 'next') return;
      update((st) => {
        st.input.entered_by = v.sheet.querySelector('input[name=by]:checked').value;
        st.ui.consentLog = v.sheet.querySelector('#consent').checked;
      });
      go('/about/age');
    });
    return v.cleanup;
  },
};
