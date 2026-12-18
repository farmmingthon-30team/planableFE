// 모든 화면의 공통 틀 (Figma 구조 그대로)
// ┌ 헤더: ← · 글씨 크게 · 화면 읽어 주기
// ├ 진행: "나에 대해 · 질문 2/4" / "3 / 6 선택지" + 6칸 막대
// ├ 말풍선(+소리로 듣기) + 마스코트   ← 연한 민트 배경
// ├ 흰 시트: 화면 내용
// └ 하단 버튼 (고정)
import { esc } from './format.js';
import { get, update } from './store.js';
import { speak, stopSpeaking, stopListening } from './speech.js';
import { mountMascot } from './mascot.js';

export const STAGES = ['정보 입력', '분석', '선택지', '세부 계획', '시뮬레이션', '최종 결정'];

export function applyBigText() {
  document.documentElement.classList.toggle('big', get().ui.bigText);
}

/**
 * @param root  main 요소
 * @param o.progress  { label, stage(1~6) | null, sub(0~1 진행률, 단계 안에서) }
 * @param o.bubble    말풍선 글 (줄바꿈 \n)
 * @param o.mascot    마스코트 상태 이름
 * @param o.body      시트 안 HTML
 * @param o.footer    하단 HTML
 * @param o.back      false면 ← 숨김
 * @param o.header    헤더 왼쪽에 글(예: '이용계획서 초안') — 계획서 화면용
 */
export function screen(root, o) {
  const p = o.progress;
  const bar = p && p.stage === 0 ? `
    <div class="progress">
      <p class="progress-label">${esc(p.label)}</p>
      <div class="bar1" role="progressbar" aria-label="${esc(p.label)}"><span style="width:${Math.round((p.sub ?? 0) * 100)}%"></span></div>
    </div>` : p ? `
    <div class="progress">
      <p class="progress-label">${esc(p.label)}</p>
      <div class="segments" role="progressbar" aria-valuemin="0" aria-valuemax="6"
        aria-valuenow="${p.stage ?? 0}" aria-label="전체 6단계 중 ${p.stage ?? 0}단계">
        ${STAGES.map((_, i) => {
          const n = i + 1;
          const cls = p.stage && n < p.stage ? 'done' : p.stage === n ? 'now' : '';
          const w = p.stage === n && p.sub != null ? ` style="--sub:${Math.round(p.sub * 100)}%"` : '';
          return `<span class="${cls}"${w}></span>`;
        }).join('')}
      </div>
    </div>` : '';

  root.innerHTML = `
    <div class="hero">
      <div class="topbar">
        ${o.back === false ? '<span></span>' : '<button class="icon-btn" data-act="back" aria-label="이전 화면">‹</button>'}
        ${o.header ? `<span class="topbar-title">${esc(o.header)}</span>` : ''}
        <div class="topbar-actions">
          ${o.headerRight ?? `
          <button class="pill" data-act="big" aria-pressed="${get().ui.bigText}">가<small>가</small> 글씨 크게</button>
          <button class="pill" data-act="read">🔊 화면 읽어 주기</button>`}
        </div>
      </div>
      ${bar}
      ${o.bubble ? `
      <div class="bubble" aria-live="polite">
        <h1>${esc(o.bubble).replace(/\n/g, '<br>')}</h1>
        <button class="listen" data-act="listen">🔈 소리로 듣기</button>
      </div>` : ''}
      ${o.mascot !== null ? '<div class="mascot" data-mascot></div>' : ''}
    </div>
    <section class="sheet">${o.body ?? ''}</section>
    ${o.footer ? `<footer class="footer">${o.footer}</footer>` : ''}`;

  const m = root.querySelector('[data-mascot]');
  if (m) mountMascot(m, o.mascot ?? 'ASK');

  root.querySelector('.hero').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'back') history.back();
    if (act === 'listen') speak(o.bubble);
    if (act === 'read') speak(`${o.bubble ?? ''}. ${root.querySelector('.sheet').innerText}`);
    if (act === 'big') {
      update((s) => { s.ui.bigText = !s.ui.bigText; });
      applyBigText();
      e.target.closest('[data-act]').setAttribute('aria-pressed', get().ui.bigText);
    }
  });

  return {
    sheet: root.querySelector('.sheet'),
    footer: root.querySelector('.footer'),
    cleanup: () => { stopSpeaking(); stopListening(); },
  };
}
