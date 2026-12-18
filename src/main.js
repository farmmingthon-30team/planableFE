import { applyBigText } from './shell.js';
import { USE_MOCK } from './config.js';
import start from './pages/start.js';
import { age, dtype, severity, region } from './pages/about.js';
import benefit from './pages/benefit.js';
import confirm from './pages/confirm.js';
import care from './pages/care.js';
import ratio from './pages/ratio.js';
import needs from './pages/needs.js';
import analysis from './pages/analysis.js';
import options from './pages/options.js';
import detail from './pages/detail.js';
import simulate from './pages/simulate.js';
import decide from './pages/decide.js';
import report from './pages/report.js';

// Figma 순서: A0 → 나에 대해(A1~A4) → 1 정보 입력(A5 → A5-2 → A6 → A7 → A8) → 2~6 결과(B2~B6) → 계획서(B7)
export const routes = {
  '/': start,
  '/about/age': age,
  '/about/type': dtype,
  '/about/severity': severity,
  '/about/region': region,
  '/info/benefit': benefit,
  '/info/benefit/confirm': confirm,
  '/info/care': care,
  '/info/min-care': care, // PROMPT.md 경로. 명세는 /info/care
  '/info/ratio': ratio,
  '/info/needs': needs,
  '/result/analysis': analysis,
  '/result/options': options,
  '/result/detail': detail,
  '/result/simulate': simulate,
  '/result/decide': decide,
  '/report': report,
};

export const go = (path) => { location.hash = '#' + path; };

const app = document.getElementById('app');
let cleanup = null;
let seq = 0;

async function render() {
  const n = ++seq;
  const path = location.hash.slice(1) || '/';
  const page = routes[path] ?? routes['/'];
  const redirect = page.guard?.();
  if (redirect) return go(redirect);

  cleanup?.();
  cleanup = null;
  app.innerHTML = '';
  const done = (await page.render(app)) ?? null;
  if (n !== seq) { done?.(); return; }
  cleanup = done;
  document.title = `${page.title ?? '플랜에이블'} - 플랜에이블`;

  const h1 = app.querySelector('h1');
  if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}

applyBigText();
window.addEventListener('hashchange', render);
render();

if (USE_MOCK) document.getElementById('banner').innerHTML = '<p class="mock">가짜 응답(mock) 모드</p>';
