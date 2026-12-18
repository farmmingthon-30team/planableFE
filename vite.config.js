// 개발 중 /api 요청을 백엔드 서버로 넘겨서 CORS 문제를 피함
// 로컬 백엔드를 쓰려면 API_TARGET=http://127.0.0.1:8080 npm run dev
const target = process.env.API_TARGET || 'https://211.233.196.118.sslip.io';

export default {
  server: {
    proxy: { '/api': { target, changeOrigin: true } },
  },
};
