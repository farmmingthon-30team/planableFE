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

// onText(전체 문장, 확정 여부) / onEnd()
export function listen({ onText, onEnd, onError }) {
  if (!canListen) { onError?.('이 브라우저에서는 말로 답하기를 쓸 수 없어요. 글로 써 주세요.'); return null; }
  const r = new SR();
  r.lang = 'ko-KR';
  r.interimResults = true;
  r.continuous = true;
  let finalText = '';
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t; else interim += t;
    }
    onText?.((finalText + interim).trim(), !interim);
  };
  r.onerror = (e) => onError?.(e.error === 'not-allowed' ? '마이크 권한을 허용해 주세요.' : '잘 듣지 못했어요. 다시 해 주세요.');
  r.onend = () => onEnd?.(finalText.trim());
  r.start();
  return { stop: () => r.stop() };
}
