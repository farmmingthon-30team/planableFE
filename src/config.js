// true면 mock/ 폴더의 가짜 응답을 씀. 백엔드가 되면 false로.
// 주소창에 ?mock=0 / ?mock=1 을 붙여도 바뀜
const q = new URLSearchParams(location.search).get('mock');
export const USE_MOCK = q === null ? true : q === '1';
export const API_BASE = '/api';
export const MOCK_DELAY_MS = 600; // 로딩 화면 확인용 지연
