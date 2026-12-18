// A8 하고 싶은 일 / A9 말 입력 중 / A10 전체 항목 펼침 — 한 화면(/info/needs)의 세 상태
import { api } from '../api.js';
import { screen } from '../shell.js';
import { get, update } from '../store.js';
import { esc } from '../format.js';
import { DOMAINS } from '../constants.js';
import { chips } from '../components/choice.js';
import { errorBox, loading } from '../components/ui.js';
import { listen, canListen } from '../speech.js';
import { parseAndGo } from './_parse.js';
import { PROGRESS_INFO } from './benefit.js';

const MAX = 500;
const STARTERS = ['physical_health', 'mental_health', 'mobility']; // Figma A8 상위 3개

export default {
  title: '하고 싶은 일',
  guard: () => (!get().input.benefits.length ? '/info/benefit' : null),
  async render(root) {
    let handle = null;
    let v;
    let expanded = false;
    let usedVoice = false;
    const domains = (await api.options().catch(() => null))?.data.domains ?? DOMAINS;
    if (location.hash !== '#/info/needs') return;

    const textMode = (initial, fromVoice = false) => {
      handle?.stop(); handle = null;
      const text = initial ?? get().ui.rawNeedText;
      v = screen(root, {
        progress: PROGRESS_INFO(4),
        bubble: '하고 싶은 일이나 도움이\n필요한 일을 알려 주세요.', mascot: expanded ? 'WORRIED' : 'EXCITED',
        body: `
          <p class="field-label" style="margin-top:0">원하는 항목을 고르거나 직접 입력해 주세요.</p>
          <div id="picks"></div>
          <button type="button" class="btn text" data-act="expand" aria-expanded="${expanded}">${expanded ? '항목 접기 ▴' : '전체 항목 보기 ▾'}</button>
          <label class="sr-only" for="txt">하고 싶은 일, 도움이 필요한 일</label>
          <textarea id="txt" rows="5" maxlength="${MAX}" placeholder="예: 수영을 배우고 싶어요. 요즘 마음이 힘들어서 상담도 받고 싶어요.">${esc(text)}</textarea>
          <p class="counter small muted"><span id="cnt">0</span> / ${MAX}자</p>
          <p id="txtErr" class="field-err" hidden></p>
          <p class="muted small">이름·주민번호·연락처는 적지 마세요.</p>
          ${fromVoice && initial ? '<p class="hint" role="status">받아 적은 글이 맞나요? 틀린 곳은 고쳐 주세요.</p>' : ''}
          <div id="err"></div>`,
        footer: `<div class="row">
          ${canListen ? '<button class="btn soft" data-act="voice">🎙 말로 입력</button>' : ''}
          <button class="btn" data-act="next">분석하기</button></div>`,
      });
      const picks = v.sheet.querySelector('#picks');
      const drawPicks = () => {
        const sel = get().ui.pickedDomains;
        picks.innerHTML = expanded
          ? `<div class="domain-cards">${chips('dom', domains.map((d) => ({ value: d.code, label: d.label, icon: d.icon })), sel)}</div>`
          : chips('dom', domains.filter((d) => STARTERS.includes(d.code)).map((d) => ({ value: d.code, label: `+ ${d.label}` })), sel);
      };
      drawPicks();
      const ta = v.sheet.querySelector('#txt');
      const cnt = v.sheet.querySelector('#cnt');
      const next = v.footer.querySelector('[data-act=next]');
      const refresh = () => {
        cnt.textContent = ta.value.length;
        next.disabled = !ta.value.trim() && !get().ui.pickedDomains.length;
      };
      ta.addEventListener('input', () => { refresh(); update((s) => { s.ui.rawNeedText = ta.value; }); });
      refresh();
      picks.addEventListener('change', (e) => {
        update((s) => { s.ui.pickedDomains = [...picks.querySelectorAll('input[name=dom]:checked')].map((i) => i.value); });
        drawPicks(); picks.querySelector(`input[value="${e.target.value}"]`)?.focus(); refresh();
      });
      v.sheet.querySelector('[data-act=expand]').addEventListener('click', () => { expanded = !expanded; textMode(ta.value); v.sheet.querySelector('[data-act=expand]').focus(); });
      v.footer.addEventListener('click', async (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'voice') voiceMode(ta.value);
        if (act !== 'next') return;
        const err = v.sheet.querySelector('#err');
        const txtErr = v.sheet.querySelector('#txtErr');
        next.disabled = true; err.innerHTML = loading('말씀하신 내용을 정리하고 있어요'); txtErr.hidden = true;
        try {
          await parseAndGo({ text: ta.value.trim(), picked: get().ui.pickedDomains, mode: usedVoice ? 'voice' : 'text' });
        } catch (ex) {
          next.disabled = false; err.innerHTML = '';
          if (ex.field === 'text' || ex.code === 'TEXT_TOO_LONG') { txtErr.textContent = ex.message; txtErr.hidden = false; ta.focus(); }
          else err.innerHTML = errorBox(ex);
        }
      });
    };

    const voiceMode = (prefix = '') => {
      v?.cleanup();
      usedVoice = true;
      v = screen(root, {
        progress: PROGRESS_INFO(4),
        bubble: '듣고 있어요.\n천천히 말씀하셔도 괜찮아요.', mascot: 'LISTENING',
        body: `
          <div class="transcript" aria-live="polite"><p class="small purple">받아 적는 중…</p><p id="tx">${esc(prefix)}</p></div>
          <div class="wave" aria-hidden="true">${'<i></i>'.repeat(20)}</div>
          <p class="center"><button class="mic" data-act="stop" aria-label="정지"><span></span></button></p>
          <p class="center muted">말씀을 마치면 정지 버튼을 눌러 주세요.</p>`,
        footer: '<button class="btn ghost" data-act="edit">입력한 내용 수정하기</button>',
      });
      const tx = v.sheet.querySelector('#tx');
      let said = prefix;
      const done = () => { handle?.stop(); handle = null; textMode(said.slice(0, MAX), true); };
      handle = listen({
        onText: (t) => { said = `${prefix} ${t}`.trim(); tx.textContent = said; },
        onEnd: () => { handle = null; },
        onError: (msg) => { tx.textContent = msg; },
      });
      v.sheet.querySelector('[data-act=stop]').addEventListener('click', done);
      v.footer.querySelector('[data-act=edit]').addEventListener('click', done);
    };

    textMode();
    return () => { handle?.stop(); v?.cleanup(); };
  },
};
