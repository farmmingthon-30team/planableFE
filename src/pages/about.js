// A1~A4 나에 대해 · 질문 1~4
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { esc } from '../format.js';
import { gridRadio, radioList, chips, syncOn, footerBtns } from '../components/choice.js';
import { listen, canListen } from '../speech.js';
import { loading, errorBox } from '../components/ui.js';

const prog = (n) => ({ label: `나에 대해 · 질문 ${n}/4`, stage: 0, sub: n / 4 });

// 말로 답하기: 들은 말에 선택지 이름이 들어 있으면 그걸 고름
function voicePick(v, items, name, multi) {
  const btn = v.footer.querySelector('[data-act=voice]');
  btn.textContent = '듣고 있어요… (다시 누르면 멈춤)';
  const h = listen({
    onEnd: (text) => {
      btn.textContent = '🎙 말로 답하기';
      btn.onclick = null;
      const hits = items.filter((it) => text.replace(/\s/g, '').includes(it.label.replace(/\s|\([^)]*\)|장애$/g, '')));
      hits.slice(0, multi ? 9 : 1).forEach((it) => {
        const i = v.sheet.querySelector(`input[name=${name}][value="${it.value}"]`);
        if (i) i.checked = true;
      });
      syncOn(v.sheet);
      v.sheet.dispatchEvent(new Event('change'));
    },
    onError: (msg) => { btn.textContent = '🎙 말로 답하기'; alert(msg); },
  });
  if (h) btn.onclick = (e) => { e.stopPropagation(); h.stop(); };
}

// 질문 화면 하나를 만드는 공통 함수
function question({ n, bubble, mascot, draw, read, valid, next, voice }) {
  return {
    title: `질문 ${n}`,
    async render(root) {
      const v = screen(root, { progress: prog(n), bubble, mascot, body: loading(), footer: footerBtns({ voice: !!voice && canListen }) });
      let ctx;
      try { ctx = await draw(); } catch (e) { v.sheet.innerHTML = errorBox(e); return v.cleanup; }
      v.sheet.innerHTML = ctx.html;
      const nextBtn = v.footer.querySelector('[data-act=next]');
      const refresh = () => { syncOn(v.sheet); nextBtn.disabled = !valid(v.sheet); };
      v.sheet.addEventListener('change', refresh);
      ctx.bind?.(v.sheet, refresh, v);
      refresh();
      v.footer.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'voice' && voice) voicePick(v, ctx.items, voice.name, voice.multi);
        if (act === 'next') { update((s) => read(v.sheet, s)); go(next); }
      });
      return v.cleanup;
    },
  };
}

export const age = question({
  n: 1, bubble: '먼저 나이대를 골라 주세요.', mascot: 'QUESTION', next: '/about/type',
  voice: { name: 'age', multi: false },
  async draw() {
    const { data } = await api.options();
    const items = data.age_groups.map((a) => ({ value: a.code, label: a.label, sub: a.desc ?? a.range }));
    return { items, html: gridRadio('age', items, get().input.profile.age_group) };
  },
  valid: (el) => !!el.querySelector('input[name=age]:checked'),
  read: (el, s) => {
    const a = el.querySelector('input[name=age]:checked').value;
    if (a !== s.input.profile.age_group) s.input.profile.is_student = null; // 재학 여부는 young_adult일 때만
    s.input.profile.age_group = a;
  },
});

export const dtype = question({
  n: 2, bubble: '어떤 장애가 있으세요?\n여러 개 모두 골라도 돼요.', mascot: 'SELECT', next: '/about/severity',
  voice: { name: 'dis', multi: true },
  async draw() {
    const { data } = await api.options();
    const items = data.disability_types.map((d) => ({ value: d.code, label: d.label }));
    return { items, html: chips('dis', items, get().input.profile.disability_types) };
  },
  valid: (el) => !!el.querySelector('input[name=dis]:checked'),
  read: (el, s) => { s.input.profile.disability_types = [...el.querySelectorAll('input[name=dis]:checked')].map((i) => i.value); },
});

export const severity = question({
  n: 3, bubble: '장애 정도는 어떻게 되세요?', mascot: 'QUESTION', next: '/about/region',
  voice: { name: 'sev', multi: false },
  async draw() {
    const { data } = await api.options();
    const items = data.severities.map((d) => ({ value: d.code, label: d.label, sub: d.desc ?? d.sub }));
    return { items, html: radioList('sev', items, get().input.profile.severity) };
  },
  valid: (el) => !!el.querySelector('input[name=sev]:checked'),
  read: (el, s) => { s.input.profile.severity = el.querySelector('input[name=sev]:checked').value; },
});

export const region = question({
  n: 4, bubble: '어디에 사세요?\n그 지역의 기관과 제도를\n찾아 드려요.', mascot: 'QUESTION', next: '/info/benefit',
  async draw() {
    const [{ data }, health] = await Promise.all([api.regions(), api.health().catch(() => null)]);
    const [pSido, pSgg] = (health?.data.pilot_regions?.[0] ?? '').split(' ');
    const p = get().input.profile;
    return {
      items: [],
      html: `
        <div class="grid2">
          <label>시·도<select id="sido"><option value="">고르세요</option>
            ${data.sido.map((s) => `<option ${s === p.sido ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          <label>시·군·구<select id="sigungu" disabled><option value="">시·도 먼저</option></select></label>
        </div>
        <p id="regionErr" class="field-err" hidden></p>
        <p id="pilotMsg" class="hint" aria-live="polite"></p>
        ${pSgg ? `<div class="row" style="align-items:center;flex-wrap:wrap">
          <button type="button" class="chip" data-pilot style="flex:0 0 auto">${esc(pSido)} ${esc(pSgg)}로 고르기</button>
          <span class="tag purple" style="flex:0 0 auto">2026년 시범지역</span></div>` : ''}`,
      bind(el, refresh, v) {
        const sido = el.querySelector('#sido');
        const sgg = el.querySelector('#sigungu');
        const msg = el.querySelector('#pilotMsg');
        const err = el.querySelector('#regionErr');
        const next = v.footer.querySelector('[data-act=next]');
        let list = [];
        const showPilot = () => {
          const hit = list.find((x) => x.name === sgg.value);
          msg.textContent = !hit ? '' : hit.pilot ? `${hit.name}는 2026년 시범지역이에요.`
            : `${hit.name}는 2026년 시범지역이 아니에요. 여기서는 신청 없이 예시로만 계산해 볼 수 있어요.`;
          next.textContent = hit && !hit.pilot ? '모의 계산 계속하기' : '다음';
          update((s) => { s.ui.pilot = hit ? !!hit.pilot : true; });
        };
        let requestId = 0;
        async function load(saved = '') {
          const id = ++requestId;
          err.hidden = true;
          sgg.disabled = true; sgg.innerHTML = '<option value="">불러오는 중</option>';
          list = []; showPilot(); refresh();
          if (sido.value) {
            try {
              const { data } = await api.regions(sido.value);
              if (id !== requestId) return;
              list = data.sigungu;
              sgg.innerHTML = '<option value="">고르세요</option>' + list.map((x) =>
                `<option ${x.name === saved ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
              sgg.disabled = false;
            } catch (e) {
              if (id !== requestId) return;
              sgg.innerHTML = '<option value="">시·도 먼저</option>';
              err.textContent = e.message; err.hidden = false;
            }
          } else sgg.innerHTML = '<option value="">시·도 먼저</option>';
          showPilot(); refresh();
        }
        sido.addEventListener('change', () => load());
        sgg.addEventListener('change', showPilot);
        el.querySelector('[data-pilot]')?.addEventListener('click', () => { sido.value = pSido; load(pSgg); });
        if (p.sido) load(p.sigungu);
      },
    };
  },
  valid: (el) => !!el.querySelector('#sigungu')?.value,
  read: (el, s) => { s.input.profile.sido = el.querySelector('#sido').value; s.input.profile.sigungu = el.querySelector('#sigungu').value; },
});
