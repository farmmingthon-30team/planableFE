// 마스코트 Lottie. public/mascot/<STATE>.json 을 불러오고, 없으면 ASK로 대신함.
// 상태 이름은 Lottie 패키지 파일명에 맞춰 바꾸면 됨.
// 같은 애니메이션은 한 번만 만들어 화면이 바뀌어도 옮겨 붙임 → 처음부터 다시 시작하지 않고 이어서 재생
import lottie from 'lottie-web/build/player/lottie_light';

const FALLBACK = 'ASK';
// public/mascot/에 실제로 있는 파일. 새 상태 파일을 넣으면 여기에 추가 (없는 파일을 요청해 콘솔 404가 나지 않게)
const AVAILABLE = new Set(['ASK', 'WELCOME', 'SELECT', 'CONFIRM', 'GUIDE', 'MIC_READY', 'LISTENING', 'UNCERTAIN', 'CALCULATING', 'COMPARING', 'SUCCESS']);
// 화면에서 쓰는 표정 이름 → 파일 이름
const NAMES = { GREETING: 'WELCOME', QUESTION: 'ASK', CHECK: 'CONFIRM', NEXT: 'GUIDE', EXCITED: 'MIC_READY', WORRIED: 'UNCERTAIN', CELEBRATE: 'SUCCESS' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cache = new Map();
const live = new Map(); // 불러온 JSON → 재생 중인 div

async function load(state) {
  if (!cache.has(state)) {
    cache.set(state, fetch(`/mascot/${state}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return (await cache.get(state)) ?? (state === FALLBACK ? null : load(FALLBACK));
}

export async function mountMascot(el, state = FALLBACK) {
  state = NAMES[state] ?? state;
  if (!AVAILABLE.has(state)) state = FALLBACK;
  el.setAttribute('aria-hidden', 'true'); // 장식. 안내는 말풍선 글로 전달
  const data = await load(state);
  if (!data || !el.isConnected) return;
  let box = live.get(data);
  if (!box) {
    box = document.createElement('div');
    const anim = lottie.loadAnimation({
      container: box, renderer: 'svg', loop: true, autoplay: !reduceMotion,
      animationData: structuredClone(data),
    });
    if (reduceMotion) anim.goToAndStop(0, true);
    live.set(data, box);
  }
  el.appendChild(box);
}
