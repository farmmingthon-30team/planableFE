// 숫자 표시는 전부 여기서. 화면에서 직접 toLocaleString 하지 않기.

// 466500 → "46만 6,500원", 2000000 → "200만 원", 6500 → "6,500원"
export function krw(n) {
  if (n == null) return '-';
  const sign = n < 0 ? '-' : '';
  n = Math.abs(Math.round(n));
  const man = Math.floor(n / 10000);
  const rest = n % 10000;
  if (man && rest) return `${sign}${man.toLocaleString('ko-KR')}만 ${rest.toLocaleString('ko-KR')}원`;
  if (man) return `${sign}${man.toLocaleString('ko-KR')}만 원`;
  return `${sign}${rest.toLocaleString('ko-KR')}원`;
}

// 분 → 30분 단위로 반올림해 표시. 1620 → "27시간", 2430 → "40시간 30분"
// 줄어드는 시간은 서버 care_minutes_lost_display(이미 30분 단위)를 넣음
export function minutes(m) {
  if (m == null) return '-';
  m = Math.round(Math.abs(m) / 30) * 30;
  if (m === 0) return '0시간';
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}시간 ${r}분`;
  if (h) return `${h}시간`;
  return `${r}분`;
}

export const percent = (x) => `${Math.round(x * 100)}%`;

// 300000 → "300,000" (입력 칸용)
export const num = (n) => (n == null ? '' : Number(n).toLocaleString('ko-KR'));
// "300,000원" → 300000, 빈 칸 → null
export const parseNum = (s) => { const d = String(s ?? '').replace(/[^\d]/g, ''); return d ? Number(d) : null; };

// 사용자 글이나 서버 글을 HTML에 넣을 때는 꼭 이걸 거침
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
