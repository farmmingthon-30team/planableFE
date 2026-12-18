// 소리로 듣기(TTS)와 말로 답하기(STT). 브라우저 기본 기능만 사용 (서버로 음성 안 보냄)

export const canSpeak = 'speechSynthesis' in window;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;

export function speak(text) {
  if (!canSpeak || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = 0.95;
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => canSpeak && speechSynthesis.cancel();

let cur = null; // 지금 듣고 있는 인식기 (한 번에 하나만)

// 화면을 떠날 때: 들은 말은 버리고 바로 끝냄 (stop()은 들은 말을 마저 넘기므로 쓰지 않음)
export function stopListening() {
  if (!cur) return;
  const r = cur;
  cur = null;
  r.dead = true;
  try { r.abort(); } catch { /* 이미 끝남 */ }
}

// onText(전체 문장, 확정 여부) / onEnd(최종 문장) / onError(메시지). 시작 못 하면 null
export function listen({ onText, onEnd, onError }) {
  if (!canListen) { onError?.('이 브라우저에서는 말로 답하기를 쓸 수 없어요. 글로 써 주세요.'); return null; }
  stopListening();
  const r = new SR();
  r.lang = 'ko-KR';
  r.interimResults = true;
  r.continuous = true;
  let finalText = '';
  r.onresult = (e) => {
    if (r.dead) return;
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t; else interim += t;
    }
    onText?.((finalText + interim).trim(), !interim);
  };
  r.onerror = (e) => {
    if (r.dead) return;
    onError?.(e.error === 'not-allowed' ? '마이크 권한을 허용해 주세요.' : '잘 듣지 못했어요. 다시 해 주세요.');
  };
  r.onend = () => {
    if (cur === r) cur = null;
    if (r.dead) return;
    onEnd?.(finalText.trim());
  };
  cur = r;
  try { r.start(); } catch {
    cur = null; r.dead = true;
    onError?.('마이크를 켜지 못했어요. 잠시 뒤 다시 해 주세요.');
    return null;
  }
  return { stop: () => r.stop() };
}
