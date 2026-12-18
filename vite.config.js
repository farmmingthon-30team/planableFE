// 개발 중 /api 요청을 백엔드(8080)로 넘겨서 CORS 문제를 피함
export default {
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
};
