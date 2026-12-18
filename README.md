# 플랜에이블 프론트 (HTML + JS + Vite)

Figma 「Plan-Able 대화형 온보딩 UI」의 화면 흐름과 스타일을 옮긴 버전.

## 실행
npm install
npm run dev        # http://localhost:5173
- 기본은 가짜 응답(mock) 모드. 백엔드 붙일 때: 주소 뒤에 ?mock=0 또는 src/config.js 의 USE_MOCK=false
- /api 요청은 vite.config.js 프록시로 127.0.0.1:8504 에 넘어감

## 화면 흐름 (Figma 순서)
| 주소 | Figma | 진행 표시 |
|---|---|---|
| #/ | A0 시작 (입력 방식 고르기) | - |
| #/about/age · type · severity · region | A1~A4 | 나에 대해 · 질문 1~4/4 |
| #/info/benefit | A5 활동지원 구간 | 1/6 정보 입력 · 질문 1/3 |
| #/info/ratio | A6 옮길 비율 (budget/preview) | 질문 2/3 |
| #/info/needs | A7 글로 쓰기 / A8 듣고 있어요 (needs/parse) | 질문 3/3 |
| #/info/pick | A9 직접 고르기 | 직접 고르기 |
| #/result/analysis | B1 이렇게 이해했어요 | 2/6 분석 |
| #/result/options | B2 어떤 계획을 고를까요? (plans/options) | 3/6 선택지 |
| #/result/detail | B3 무엇을, 어디서, 얼마에 (plans/detail) | 4/6 세부 계획 |
| #/result/simulate | B4 더 옮기면 뭐가 달라질까요? (simulate/ratios) | 5/6 시뮬레이션 |
| #/result/decide | B5 고른 계획 한눈에 보기 | 6/6 최종 결정 |
| #/report | B6 이용계획서 초안 | - |

## 구조
src/
  main.js        라우터 (위 표)
  shell.js       모든 화면 공통 틀: 헤더(← · 글씨 크게 · 화면 읽어 주기) → 진행 막대 → 말풍선(소리로 듣기) → 마스코트 → 흰 시트 → 하단 버튼
  store.js       상태 한 곳: input(PlanInput) / result(서버 응답) / ui
  api.js         모든 API 호출. 응답 봉투 풀기, 에러 → ApiError
  speech.js      소리로 듣기(TTS)·말로 답하기(STT). 브라우저 기본 기능
  mascot.js      public/mascot/<상태>.json Lottie 재생. 없으면 ASK로 대신
  constants.js   생활영역 8개, 품목 색
  components/    choice.js(라디오 카드·칩·하단 버튼), cards.js(선택지·비율·기관·제도 카드), ui.js(배지·경고·로딩)
  pages/         화면 파일 (위 표)
  style.css      Figma 색·모양 토큰이 맨 위 :root 에 있음

## 화면 하나 만드는 법
const v = screen(root, { progress, bubble, mascot, body, footer });
v.sheet / v.footer 에 이벤트 달고, return v.cleanup;

## 마스코트
public/mascot/ 에 Lottie 패키지의 상태별 JSON을 넣으면 됨. 화면별로 쓰는 이름:
GREETING, QUESTION, SELECT, GUIDE, CALC, LISTEN, LISTENING, THINK, COMPARE, SEARCH, CONFIRM, CELEBRATE
(지금은 ASK.json 하나만 있어서 전부 ASK로 나옴. 이름은 패키지 파일명에 맞춰 바꾸기)

## TODO (백엔드 확인 필요)
- 코드값 표: 나이대·장애 유형·정도·생활영역 코드 (mock은 Figma 문구 기준으로 지어 둠)
- needs/parse, plans/detail, simulate/ratios 요청·응답 모양
- why[]·other_programs가 어느 품목(service)에 걸리는지 알려 주는 필드
- 구간을 모를 때(A5 "잘 모르겠어요") 흐름
- 계획서 API·서식(report_forms) 연결
- plans/revise: Figma에 대화 수정 화면이 없어 지금 흐름에서 뺌
