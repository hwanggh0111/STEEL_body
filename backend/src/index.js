require('dotenv').config();

// 필수 환경변수 검증
const REQUIRED_ENV = ['JWT_SECRET'];
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`[FATAL] 환경변수 ${key}가 설정되지 않았습니다.`);
    process.exit(1);
  }
}
// ── ★ **개발 기능 전부가 `NODE_ENV` 한 글자에 기대고 있었다** ── (2026-11-26 · 근호 점검 안전 9)
//
// 배포에서 그 값이 빠지면(또는 오타가 나면) 서버는 **조용히 개발판이 된다** —
// 인증번호를 답에 싣고(`routes/auth.js`) · CORS 가 `192.168.*` 를 받고 ·
// 정적 파일 캐시가 꺼지고 · `health` 가 메모리를 말한다. **아무 경고도 없다.**
//
// Render 는 제 환경에 `RENDER` 를 심는다. 그러니 **`RENDER` 가 있는데 운영이 아니면
// 그것은 사고다** — 그 자리에서 안 뜨는 쪽이 낫다. 기록 없이 뜨면 안 되는 것과
// 같은 결이다(아래 `storage.init()` 머리글). 뜨기 전에 드러나면 고칠 수 있다.
if (process.env.RENDER && process.env.NODE_ENV !== 'production') {
  console.error('[FATAL] 배포 환경(RENDER)인데 NODE_ENV 가 production 이 아닙니다'
    + ` (지금: ${JSON.stringify(process.env.NODE_ENV)})`);
  console.error('[FATAL] 그대로 뜨면 인증번호를 답에 싣고 · CORS 가 사설망을 받습니다.'
    + ' render.yaml 의 NODE_ENV 를 확인하세요.');
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  console.error('[FATAL] JWT_SECRET은 최소 32자 이상이어야 합니다.');
  process.exit(1);
}

const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
// 무엇을 받아도 되는가 — 화면 문서와 나머지 응답이 **같은 것**을 쓴다
const csp = require('./csp');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
// 열쇠를 손으로 만들 때 IPv6 를 묶어주는 것 — 제한기가 같이 준다
const { ipKeyGenerator } = require('express-rate-limit');
const { RATE_LIMITS, BODY_LIMIT, PERMISSIONS_POLICY, HSTS_MAX_AGE } = require('./config/security');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const aiGuard = require('./middleware/aiGuard');
const db = require('./db');

// 터진 것을 적는 자 (2026-11-26) — **오류 손과 거절 손 둘이 같은 자를 부른다**
const { recordError } = require('./utils/errorLog');

const app = express();

// 프록시를 몇 홉이나 믿을지 — **함부로 믿으면 안 된다.**
// 까닭과 10/15 에 「홉 수」를 버린 사연은 config/trustProxy.js 에 적어뒀다.
// 검사에서도 같은 판정을 써야 해서 따로 뺐다 (`npm run proxy`).
const { parseTrustProxy } = require('./config/trustProxy');
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));

// 보안 헤더
app.use(helmet({
  // **무엇을 받아도 되는가는 `src/csp.js` 한 곳에 있다** (2026-10-20).
  // 여기와 아래 `spaCSP` 에 글자로 두 벌 적혀 있었고, 그래서 **체형 읽기와 횟수
  // 세기가 운영에서 막혀 있었다** — 미디어파이프의 wasm·모델을 받을 자리가 양쪽에
  // 다 없었다. 까닭은 그 파일 머리글에.
  contentSecurityPolicy: { directives: csp.helmetDirectives() },
  crossOriginEmbedderPolicy: false,
  // **DNS 를 미리 찾아두게 허락한다** (2026-10-20).
  //
  // helmet 은 이것을 기본으로 끈다(`X-DNS-Prefetch-Control: off`). 그런데
  // `index.html` 에는 **「DNS 프리페치 (외부 API)」라고 적어둔 줄 둘**이 있다
  // (wger.de · api.open-meteo.com). 서버가 끄고 있었으니 **그 두 줄은 아무 일도
  // 안 하고 있었다** — 적어둔 말과 실제가 다른 자리가 또 하나였다.
  //
  // 미리 찾아두는 것이 새는 정보는 **그 집 이름뿐**이고, 그 이름은 어차피 그 집에
  // 물을 때 나간다. 켜는 쪽이 맞다.
  dnsPrefetchControl: { allow: true },
  // 숫자는 설정 한 곳에서 온다 — 보안 보고서가 같은 값을 읽어 화면에 적는다
  hsts: { maxAge: HSTS_MAX_AGE, includeSubDomains: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// 카메라 · 마이크 · 위치를 막는다.
//
// 예전에는 이걸 helmet 설정 안에 `permissionsPolicy: { features: {...} }` 로 적어뒀다.
// **helmet 에는 그런 옵션이 없다** — 모르는 옵션이라 조용히 무시됐고, 헤더는 한 번도
// 나간 적이 없다. 그런데 관리자 보안 보고서는 「camera=none, microphone=none,
// geolocation=none」이라고 적고 있었다. 있지도 않은 방어를 있다고 읽는 쪽이 더 나쁘다.
//
// 이 앱은 셋 다 안 쓴다. 안 쓰는 것은 막아둔다 — 나중에 끼어드는 스크립트가 있어도
// 브라우저가 먼저 거절한다.
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
  next();
});

// ── gzip (1KB 미만은 압축 생략) ──
//
// **누르는 세기를 5 로 내렸다** (2026-10-24). 기본값은 6 이다. 이 앱이 보내는 제일 큰
// 몸통(운동 5년치 · 29,200줄 · 4.06MB JSON)으로 재봤다 —
//
//     level 1   247.3KB   8.9ms
//     level 3   224.2KB  12.4ms
//     level 5   199.2KB  20.1ms      ← 여기
//     level 6   190.0KB  27.0ms      (기본값)
//
// **둘 다 누군가 치르는 값이다** — CPU 는 서버가, 바이트는 폰 데이터가 치른다.
// 그래서 한쪽으로 몰지 않았다: 5 는 6 보다 **CPU 를 26% 덜 쓰고 바이트는 4.8% 늘어난다.**
// 3 은 CPU 를 더 아끼지만 **34KB 를 더 보낸다** — 헬스장에서 LTE 로 쓰는 앱이라 그쪽은
// 안 골랐다. **Render 무료 판은 CPU 0.1 코어**라 저 7ms 는 그쪽에서 70ms 쯤이고,
// 서버가 한 줄로 돌기 때문에 그 동안 **다른 사람의 요청도 멈춰 있다.**
//
// 화면 조각(js · css · html)은 **빌드할 때 미리 brotli 로 눌러 둔다**(`preCompressed`)
// — 여기 세기는 그쪽과 상관이 없다.
//
// ── ★ **세기를 5 에서 1 로 내렸다** ── (2026-11-27 · 정석, 주인 「서버 최적화」)
//
// 재 봤다(`npm run gzip`). 이 앱이 내보내는 두 가지 몸통 어디서도 **5 가 1 보다
// 더 줄이지 못한다** —
//
//   글(운동 1.1MB JSON)   세기 1 → 96.9% 줄고 1.5ms · 세기 5 → 97.0% 줄고 3.8ms
//                         **0.1% 더 줄이려고 2.5배를 쓴다**
//   사진(base64 640KB)    세기 1 → 24.7% · 세기 5 → 24.7% (**완전히 같다**) · 15ms
//
// Render 무료 판은 **CPU 0.1 코어**고 서버는 한 줄로 돈다 — 누르는 동안 **다른
// 사람의 요청도 멈춰 있다.** 그래서 ms 가 바이트보다 비싸다.
//
// 그리고 여기 적혀 있던 「사진은 이미 눌린 자료라 **누를 것이 없다**」는 **틀린
// 말이었다.** base64 는 8비트 칸에 6비트를 담아 **1/3 이 덧살**이라, gzip 이 그
// 덧살을 거의 다 걷어낸다(24.7%). 잰 수로 바꿔 적는다.
app.use(compression({
  threshold: 1024,
  level: 1,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  },
}));

// X-Powered-By 헤더 제거
app.disable('x-powered-by');

// CORS
//
// 예전에는 `*.onrender.com` 을 통째로 허용했다. Render 는 누구나 무료로 배포할 수 있는
// 곳이다 — 아무나 evil-xxx.onrender.com 을 띄우고 그 페이지에서 credentials 를 실어
// 이 API 를 부를 수 있었다는 뜻이다. 로그인해 있는 사람이 그 페이지를 열기만 하면
// 그 사람 자격으로 요청이 나가고 응답까지 읽힌다.
//
// 허용 목록은 이미 FRONTEND_URL 에 정확한 주소가 들어 있으므로 와일드카드는 필요 없다.
// Render 가 넣어주는 RENDER_EXTERNAL_URL 도 같이 받아, 배포 이름을 바꿔도 끊기지 않게 한다.
const allowedOrigins = [
  ...(process.env.FRONTEND_URL || 'http://localhost:5173').split(','),
  ...(process.env.BACKEND_URL || '').split(','),
  process.env.RENDER_EXTERNAL_URL || '',
]
  .map(o => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // 같은 서버 (프록시, SSR) 또는 허용 목록
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) return callback(null, true);
    // 개발 환경: 같은 네트워크 허용
    if (process.env.NODE_ENV !== 'production' && /^http:\/\/192\.168\.\d+\.\d+:\d+$/.test(origin)) {
      return callback(null, true);
    }
    callback(new Error('CORS not allowed'));
  },
  credentials: true,
}));

// 쿠키 파서
app.use(cookieParser());

// 요청 바디 크기 제한 + 프로토타입 오염 방지
app.use(express.json({
  limit: BODY_LIMIT,
  reviver: (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
    // **값으로 바꾸는 손잡이도 뺀다** (2026-11-12). `{"toString":1}` 이 칸에 오면
    // `Number(그것)` 이 **TypeError 로 터졌다** — 「숫자로 못 읽는다」(400)가 아니라 500.
    // 운동 · 인바디 · 목표 · 별점 · 루틴 진행표 일곱 자리가 다 그랬다(`npm run odd` 는
    // 칸 하나만 넣고 나머지를 비워서 앞의 「필수」 검사에서 돌아갔다). 이 이름을 칸으로
    // 쓰는 자리는 없다 — 빼면 빈 객체가 되고, 받는 자리가 제 말로 거절한다
    if (key === 'toString' || key === 'valueOf') return undefined;
    return value;
  },
}));

// AI 자동 관리자 (의심 활동 감지/차단).
//
// **`express.json()` 뒤에 있어야 한다.** 예전에는 앞에 있었다. 그러면 여기서 `req.body` 는
// 아직 `undefined` 라, 몸통을 훑는 코드가
//
//     const allInput = { ...req.body, ...req.query, ...req.params };
//
// 사실상 `req.query` 하나만 보고 있었다. **입력 스캔이 통째로 죽어 있었다** — 주소창으로
// 보낸 `<script>` 는 잡히는데 제보 · 운동명 · 닉네임으로 보낸 것은 아무것도 안 잡혔다.
// 가입 블랙리스트도 `req.body?.email` 을 읽는데 늘 `undefined` 라 같이 죽어 있었다.
// 관리자 화면의 보안 숫자는 그 죽은 스캔을 세고 있었다.
app.use(aiGuard);

// CSRF 보호 (쿠키 인증 사용 시에만 double-submit cookie 패턴 적용)
//
// **`/api/auth/` 를 통째로 건너뛰면 안 된다** (2026-09-15, 자체 침투 테스트에서 잡음).
// 예전에는 「인증 경로는 로그인 전이니까」로 `/api/auth/` 전체를 건너뛰었는데, 그 밑에는
// 로그인 전(login·register·refresh…)만 있는 게 아니라 **로그인 뒤 쿠키로 도는 상태변경**도
// 있다 — 닉네임·성별·비밀번호 변경·계정 삭제. 그래서 남의 페이지가 로그인된 사용자의
// 닉네임을 CSRF 토큰 없이 바꿀 수 있었다(비번·삭제는 옛 비번을 또 물어 못 뚫린다).
// 이제 **로그인 전 경로만 콕 집어** 건너뛰고, 나머지 `/api/auth/*` 는 CSRF 를 탄다.
// 프론트 axios 는 모든 요청에 X-CSRF-Token 을 실으므로 앱은 그대로 돈다.
const CSRF_SKIP_AUTH = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',   // refresh 쿠키 + 재사용 탐지로 따로 지킨다
  '/api/auth/logout',    // 못 나가게 막히는 게 더 나쁘다 (CSRF 로그아웃은 성가심뿐)
  '/api/auth/send-code',
  '/api/auth/verify-code',
  '/api/auth/reset-password',
  '/api/auth/check-email',
  '/api/auth/check-username',
]);

app.use((req, res, next) => {
  // GET, HEAD, OPTIONS는 CSRF 검사 생략
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // 로그인 전 인증 경로만 생략 (닉네임·성별·비번·삭제는 로그인 뒤라 CSRF 를 탄다)
  if (CSRF_SKIP_AUTH.has(req.path)) return next();
  // OAuth 는 전부 로그인 흐름이라 생략
  if (req.path.startsWith('/api/oauth/')) return next();
  // 공개 API는 생략
  if (req.path === '/api/health') return next();
  // 흰 화면 보고는 **로그인 전에도** 온다 (로그인 화면에서 터지면 토큰이 없다).
  // CSRF 를 걸면 정작 받아야 할 때 못 받는다. 남이 억지로 보내봐야 할 수 있는 일은
  // 우리 오류 목록에 줄을 더하는 것뿐이고, 그건 1분에 다섯 건으로 막아뒀다
  if (req.path === '/api/client-error') return next();
  // Bearer 토큰만 쓰는 요청은 CSRF 가 필요 없다 — 브라우저가 알아서 붙이지 않기 때문이다.
  //
  // 다만 "Bearer 헤더가 있으면 통과" 로 두면 안 된다. 인증 쿠키가 같이 붙어 있으면
  // auth 미들웨어가 쿠키를 먼저 쓰기 때문에, 아무 값이나 담은 Bearer 헤더 하나로
  // CSRF 검사만 건너뛰고 남의 자격으로 요청이 나간다. 쿠키가 없을 때만 건너뛴다.
  if (!req.cookies?.sb_access && req.headers.authorization?.startsWith('Bearer ')) return next();
  // 쿠키 인증일 때만 CSRF 검증: sb_csrf 쿠키와 X-CSRF-Token 헤더 비교
  const cookieToken = req.cookies?.sb_csrf;
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ error: 'CSRF token mismatch' });
  }
  next();
});

// 본체에 같이 들어 있던 사진을 photos.json 으로 옮긴다.
//
// 사진은 크고(한 장 최대 2MB) 드물게 바뀌는데, 본체는 기록 하나마다 통째로 다시 쓰인다.
// 같이 두면 세트 하나 저장할 때마다 사진 전부를 다시 쓰는 셈이었다 —
// 사람 열 명이 세 장씩 채우면 60MB 짜리 파일을 매번 다시 쓴다 (힙은 256MB 다)
try {
  const moved = db.migratePhotos();
  if (moved > 0) console.log(`[DB] 사진 ${moved}장을 photos.json 으로 옮겼습니다`);
} catch (e) { console.error('[DB] 사진 옮기기 실패:', e.message); }

// 있는 그대로 적혀 있던 옛 refresh token 을 걷어낸다.
//
// 이제 해시로 담는다. 옛 줄은 못 알아보므로 그냥 두면 만료될 때까지 파일에 남는데,
// 그 줄들이 바로 새면 안 되는 값이다. 몇 줄이었는지 적어둔다 — 그만큼의 사람이
// 한 번 다시 로그인해야 한다는 뜻이다
try {
  const dropped = db.dropLegacyRefreshTokens();
  if (dropped > 0) console.log(`[DB] 옛 방식으로 저장돼 있던 로그인 유지 ${dropped}건을 걷어냈습니다 (그만큼 다시 로그인해야 합니다)`);
} catch (e) { console.error('[DB] 옛 토큰 정리 실패:', e.message); }

// 파일에 남아 있던 차단을 램으로 올린다.
//
// **막아놓은 것은 서버가 다시 떠도 막힌 채여야 한다.** 8/31 까지 차단은 램에만 있어서
// 재시작 한 번이면 영구 차단까지 통째로 풀렸다 — Render 무료 플랜은 15분만 놀아도
// 프로세스를 내리므로, 공격자가 할 일은 기다리는 것뿐이었다.
try {
  const restored = aiGuard.hydrateBlocks();
  if (restored > 0) console.log(`[GUARD] 막아둔 주소 ${restored}건을 그대로 이어받았습니다`);
} catch (e) { console.error('[GUARD] 차단 목록 읽기 실패:', e.message); }

// 만료된 refresh token 정리 + 유예가 끝난 계정 삭제 (30분마다)
//
// 계정 삭제는 30일 뒤에 **실제로** 지워야 한다. 예약만 해두고 지우지 않으면
// 「30일 뒤에 지웁니다」가 거짓말이 된다. 스케줄러를 따로 들이지 않고 이미 도는
// 청소에 얹는다 — 서버가 꺼져 있던 동안 지날 때가 지난 것도 켜지면 곧 걷힌다.
function sweepDeletedAccounts() {
  for (const user of db.dueDeletions()) {
    db.deleteUserCompletely(user.id);
    console.log(`[CLEANUP] 유예가 끝난 계정을 지웠습니다 (id=${user.id})`);
  }
}
function cleanupRound() {
  try { db.cleanExpiredRefreshTokens(); } catch (e) { console.error('[CLEANUP]', e.message); }
  // 지날 때가 지난 차단과 다 식은 로그인 실패 줄도 같이 걷는다 —
  // 안 걷으면 시도한 주소 수만큼 파일이 커진다
  try { db.cleanExpiredBlocks(); } catch (e) { console.error('[CLEANUP:block]', e.message); }
  try { db.cleanLoginFails(24 * 60 * 60 * 1000); } catch (e) { console.error('[CLEANUP:login]', e.message); }
  // 다 식은 인증번호도 (2026-10-01). 5분이면 못 쓰는 값인데, 걷는 자리가
  // **새 번호를 만들 때뿐**이라 조용한 서버에서는 파일에 남아 있었다
  try { db.cleanVerifyCodes(); } catch (e) { console.error('[CLEANUP:code]', e.message); }
  try { sweepDeletedAccounts(); } catch (e) { console.error('[CLEANUP:account]', e.message); }
}

setInterval(cleanupRound, 30 * 60 * 1000);

// ── 뜰 때도 한 바퀴 걷는다 ── (2026-10-13)
//
// 여태 뜰 때 도는 것은 **계정 삭제 하나뿐**이었다. 나머지 넷(만료 토큰 · 지난 차단 ·
// 식은 로그인 실패 · 다 쓴 인증번호)은 위의 30분 타이머에만 걸려 있었다.
//
// **그런데 이 앱이 사는 곳은 15분만 놀면 잠든다.** 30분 타이머가 울리려면 서버가
// 30분을 내리 깨어 있어야 하는데, 그러려면 15분 안에 계속 사람이 와야 한다.
// 배포하면 프로세스가 또 새로 뜬다 — 오늘만 열 번 넘게 떴다.
//
// 그러니까 **저 넷은 배포본에서 거의 한 번도 안 돌았다.** 10/1 에 「조용한 서버에서는
// 인증번호가 파일에 남아 있었다」고 적어뒀는데, 걷는 자리를 타이머에 얹은 것이
// 같은 함정이었다 — 조용한 서버에서는 **그 타이머가 안 울린다.**
//
// 뜨는 시간에 얹지 않으려고 **2.5초 뒤**에 한다. 깨우는 요청은 그 전에 답을 받고
// 가고(데우는 것과 같은 생각이다), 타이머는 프로세스를 붙잡지 않게 `unref` 한다.
setTimeout(cleanupRound, 2500).unref();

// 글로벌 Rate Limit — 숫자는 config/security.js 에 있다 (보안 대시보드가 같은 값을 읽는다)
//
// ── **주소로 세면 한 와이파이가 같이 걸린다** ── (2026-10-22)
//
// 기본 열쇠는 `req.ip` 다. 이 앱은 **헬스장에서 쓰는 앱**이고, 회원 여럿이 같은
// 와이파이에 붙어 있다. 통신사 데이터도 NAT 로 묶여 수백 명이 한 주소로 보인다.
// 그러면 분당 100 을 **그 사람들이 나눠 쓴다** — 네댓 명이 운동을 적는 시간에
// 모두가 「요청이 너무 잦아요」를 본다. 10/15 에 `req.ip` 를 진짜 접속자로 고친
// 뒤로는 더 그렇다(이제 그 값이 공유 주소다).
//
// 로그인했으면 **계정별로** 센다. 토큰은 앞에 선 aiGuard 가 이미 한 번 풀어
// `req.rateKey` 에 놓아두었다 — 여기서 또 풀지 않는다(두 곳에서 따로 셈하면
// 어긋난다). 로그인 안 한 요청만 주소별로 센다 — 가입·로그인·훑기가 그쪽이고,
// 사람 몫은 분당 몇 건이라 NAT 뒤에서도 100 을 넘기지 않는다.
//
// ── ★★ **조각을 받는 것이 운동을 적을 몫을 먹고 있었다** ── (2026-12-01 · 정석 ·
//    주인 「배포판 서버 최적화해」)
//
// 이 상한은 **아무 것도 가려내지 않고** 모든 요청에 걸려 있었다. 그래서 **정적
// 조각이 API 와 같은 주머니**를 썼다. 띄워서 쏴 봤다 — 상한을 10 으로 두고 정적
// 30건을 받으니 **21건이 429** 였다(`npm run ratestatic`).
//
// 라이브 수로 옮기면 이렇다. 라이브 `index.html` 이 첫 화면에 바로 받는 것이
// **12건**(조각 셋 · 글꼴 셋 · 아이콘 셋 · css · manifest · 그 HTML)이고, 화면을
// 옮길 때마다 API 가 **열 건**쯤 더 가고(`npm run http`), 거기에 느리게 받는 조각이
// 화면마다 붙는다. 분당 100 은 **한 사람이 앱을 쓰는 동안 닿을 수 있는 수**다.
//
// 그리고 닿았을 때 **무엇이 막히는지가 나쁘다** —
//   · API 가 막히면 「요청이 너무 잦아요」가 뜬다. 운동을 **못 적는다**
//   · **조각이 막히면 화면이 아예 안 열린다.** 조각이 안 와서 흰 화면이고,
//     사람은 까닭을 모른다. 앱 안에서 되돌릴 길도 없다
//
// 로그인 안 한 사람은 **주소로 묶인다**(아래 `keyGenerator`). 이 앱은 헬스장에서
// 쓰고 회원 여럿이 한 와이파이에 붙는다 — 10/22 에 로그인 상한을 올린 그 까닭이다.
// 가입·로그인 화면에서 **세 사람이 앱을 처음 열면 조각만으로 36건**이고, 다시 열기
// 몇 번이면 100 에 닿는다.
//
// **그래서 정적 길을 상한에서 가려낸다. 느슨해지는 것이 아니다** —
//   · 정적은 **미리 눌러 둔 파일을 그대로 보내는** 길이다(`preCompressed`). 값이 싸다
//   · 앞에 Cloudflare 가 서 있고, 해시 붙은 주소는 `max-age` 가 1년이다
//   · 두들기는 것을 **실제로 막는 자리는 API 쪽**이다. 그 주머니를 조각에 안 쓰면
//     오히려 **더 촘촘히** 지킬 수 있다
//
// **`GET`·`HEAD` 만 가려낸다.** 지금 고치는 길은 전부 `/api` 아래지만, 뒷날 `/api`
// 밖에 쓰는 길이 생기면 그것은 가려지지 않아야 한다.
//
// 자 `check-ratestatic` 이 **진짜 HTTP 로** 둘을 지킨다 — ① 정적이 안 막히는가
// ② **API 는 그대로 막히는가**(가려내기가 API 까지 풀어버리는 쪽이 더 나쁘다).
const 정적인가 = (req) => (req.method === 'GET' || req.method === 'HEAD')
  && !req.path.startsWith('/api');

app.use(rateLimit({
  ...RATE_LIMITS.global,
  message: { error: '요청이 너무 잦아요. 잠시 뒤에 다시 해주세요' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: 정적인가,
  // IPv6 는 한 사람이 주소를 많이 받는다 — 묶어주는 것을 쓴다(제한기가 들고 있다)
  // `ipKeyGenerator` 는 **주소 문자열**을 받는다 (req 가 아니다 — 객체를 주면 그것을
  // 그대로 돌려주고, 요청마다 새 객체라 열쇠가 다 달라져 **제한이 통째로 꺼진다.**
  // 돌려보고 잡았다: `RateLimit-Remaining` 이 몇 번을 불러도 99 였다)
  keyGenerator: (req) => req.rateKey || ipKeyGenerator(req.ip || 'unknown'),
}));

// 인증 관련 엄격한 Rate Limit
const authLimiter = rateLimit({
  ...RATE_LIMITS.login,
  message: { error: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/send-code', rateLimit({
  ...RATE_LIMITS.authCode,
  message: { error: '요청이 너무 잦아요. 잠깐만 기다려주세요' },
}));
app.use('/api/auth/verify-code', rateLimit({
  ...RATE_LIMITS.verifyCode,
  message: { error: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
}));
// 비밀번호를 바꾸는 두 자리도 같은 값으로 묶는다.
//
// 여기만 전용 제한이 없었다 — 전역 제한(분당 100)에만 걸렸다. 안쪽에서 인증번호를
// 다섯 번 틀리면 번호를 버리게 돼 있지만, 그건 한 이메일에 대한 이야기다.
// 이메일을 바꿔가며 두드리는 것은 전역 제한만으로는 느슨하다
app.use('/api/auth/reset-password', rateLimit({
  ...RATE_LIMITS.verifyCode,
  message: { error: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
}));
app.use('/api/auth/password', rateLimit({
  ...RATE_LIMITS.verifyCode,
  message: { error: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
}));

// 계정 삭제도 비밀번호를 받는 자리다 — 같은 값으로 묶는다
app.use('/api/auth/delete', rateLimit({
  ...RATE_LIMITS.verifyCode,
  message: { error: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
}));

app.use('/api/auth/check-username', rateLimit({
  ...RATE_LIMITS.checkName,
  message: { error: '요청이 너무 잦아요. 잠시 뒤에 다시 해주세요' },
}));
app.use('/api/auth/check-email', rateLimit({
  ...RATE_LIMITS.checkEmail,
  message: { error: '요청이 너무 잦아요. 잠시 뒤에 다시 해주세요' },
}));

// ── 소셜 로그인 횟수 제한 ──
//
// **「어느 길이 켜져 있나」를 여기서 빼낸다** (2026-10-07).
//
// `GET /providers` 는 **로그인 · 가입 화면이 열릴 때마다** 부른다. 그런데 그것까지
// 시간당 10 에 같이 세고 있었다 — 화면을 열두 번 열면 열한 번째부터 429 가 되고,
// 그때 화면은 「못 물어봤다」로 받아 **구글만 그린다.** 즉 **소셜 단추가 통째로
// 사라진다.** 눌러본 적도 없는데 로그인 길이 닫히는 것이다.
//
// 이 길은 **열쇠 값을 안 돌려주고**(켜졌는지 여부뿐) 아무것도 바꾸지 않는다.
// 막아서 얻는 것이 없다. 통째로 여는 것은 아니고 **앱 전체 제한**은 그대로 받는다.
//
// 남은 길의 몫도 올린다. 한 번 로그인에 **요청이 둘**이고(보내기 · 돌아오기),
// 메일을 묻는 길로 가면 **셋 이상**이다(쪽지 · 번호 받기 · 번호 넣기). 10 이면
// **세 번 눌러보면 끝난다** — 잘못 누르거나 뒤로 가기를 밟은 사람이 그 자리에서
// 막힌다. 30 이면 열 번은 눌러볼 수 있고, 무차별로 두들기기엔 여전히 좁다.
const oauthLimiter = rateLimit({
  ...RATE_LIMITS.oauth,
  message: { error: '로그인을 너무 여러 번 시도했어요. 잠시 뒤에 다시 해주세요' },
});
app.use('/api/oauth', (req, res, next) => {
  if (req.method === 'GET' && req.path === '/providers') return next();
  return oauthLimiter(req, res, next);
});

// 가져오기(복원) — 파일 한 장에 수만 줄이 들어온다. 사람이 제 기록을 되돌리는 일은
// 하루 스무 번이면 넉넉하고, 그보다 잦으면 되돌리는 일이 아니다 (2026-09-18)
app.use('/api/import', rateLimit({
  ...RATE_LIMITS.importCsv,
  message: { error: '가져오기를 너무 여러 번 했어요. 잠시 뒤에 다시 해주세요' },
}));

// ── 바깥에서 DB 파일을 고쳤으면 그쪽을 읽어 맞춘다 (2026-09-30) ──
//
// DB 는 램에 있고(`db.js` 의 `_cache`) 파일은 그 자취다. 여태 서버가 떠 있는 동안
// 파일을 직접 고치면 **다음 저장 한 번에 조용히 되돌아갔다** — `npm run smoke` 가
// 「검사 계정을 지웠습니다」라고 말하고도 되살아나, 나흘에 걸쳐 가짜 「손볼 제보」
// 28건이 관리자 화면에 쌓였다.
//
// 안 쓴 것이 없을 때만 읽어 맞추므로 잃는 것이 없고, 1초에 한 번으로 묶여 있다.
// 사는 곳이 한 대뿐이라(Render 도 그렇다) 이 길은 **사람이 손으로 고쳤을 때만** 열린다.
app.use('/api', (req, res, next) => {
  db.syncIfChangedOutside();
  next();
});

// API 보안 헤더 (JSON 응답에 추가 보호)
app.use('/api', (req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'no-store');
  next();
});

// API 응답 캐싱 (변경이 드문 공개 엔드포인트)
app.use('/api/routines', (req, res, next) => {
  res.set('Cache-Control', 'public, max-age=3600'); // 1시간
  next();
});

// 라우터 연결
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/workouts',    require('./routes/workouts'));
app.use('/api/inbody',      require('./routes/inbody'));
app.use('/api/routines',    require('./routes/routines'));
app.use('/api/oauth',       require('./routes/oauth'));
app.use('/api/security',    require('./routes/security'));
app.use('/api/measures',    require('./routes/measures'));
app.use('/api/my-routines', require('./routes/myRoutines'));
app.use('/api/reports',     require('./routes/reports'));
app.use('/api/ratings',     require('./routes/ratings'));
app.use('/api/maintenance', require('./routes/maintenance'));
app.use('/api/photos',      require('./routes/photos'));
// 홈페이지 사진 — **관리자가 올리고 누구나 본다** (2026-09-16).
// 보는 쪽은 로그인이 없다: 홈페이지(`/site`)가 로그인 없이 열리는 자리다
app.use('/api/site-photos', require('./routes/sitePhotos'));
app.use('/api/faq-gaps',    require('./routes/faqGaps'));
// 「테스트 알림」만 따로 묶는다 (2026-11-26 · 정석) — 누르면 서버가 알림 서비스로
// **직접 POST** 한다(기기 수만큼). 설정을 읽고 쓰는 길은 그대로 전역 셈만 탄다
app.use('/api/reminders/test', rateLimit({
  ...RATE_LIMITS.pushTest,
  message: { error: '방금 보냈어요. 잠시 뒤에 다시 눌러주세요' },
}));
app.use('/api/reminders',   require('./routes/reminders'));
app.use('/api/routine-session', require('./routes/routineSession'));
app.use('/api/plans',       require('./routes/plans'));
app.use('/api/goals',       require('./routes/goals'));
app.use('/api/gym-settings', require('./routes/gymSettings'));
app.use('/api/notes',       require('./routes/notes'));
app.use('/api/client-error', require('./routes/clientErrors'));
app.use('/api/export',      require('./routes/export'));
// 내 기록을 통째로 한 장으로 (2026-11-19 · 시안 1119 ⑥). **같은 앞자리에 둔다** —
// 길은 `/all` 하나라 위의 CSV 셋과 안 부딪힌다
app.use('/api/export',      require('./routes/exportAll'));
// 내보내기의 짝. 여기만 따로 제한을 둔다 — 파일 한 장에 수만 줄이라 한 번이 비싸다
app.use('/api/import',      require('./routes/importData'));

// 프론트엔드 정적 파일 서빙 (SPA용 완화된 CSP 적용)
const path = require('path');
const fs = require('fs');
const frontendDist = path.join(__dirname, '../../frontend/dist');
const spaCSP = (req, res, next) => {
  // 위 helmet 과 **같은 한 곳**에서 받는다 (`src/csp.js`) — 두 벌로 적어두면
  // 한쪽만 고쳐지고, 그러면 화면 문서와 나머지 응답이 다른 말을 한다
  res.set('Content-Security-Policy', csp.headerValue());
  next();
};
// ── 얼마나 담아둘지는 **파일마다 다르다** ── (2026-10-05)
//
// 여태 전부 `7d` 였다. 해시가 박힌 덩어리에는 짧고, **`index.html` 에는 너무 길다.**
//
// `index.html` 은 「지금 쓸 덩어리가 무엇인가」를 적은 종이다. 그것이 7일 동안
// 묵으면 **고쳐서 배포해도 일주일 동안 옛 화면이 뜬다.** 그 안에 적힌 옛 덩어리
// 이름을 계속 부르기 때문이다. 서비스워커가 화면을 네트워크 먼저 받게 해뒀지만,
// 그 요청도 **브라우저 HTTP 캐시를 지난다** — 거기서 7일 묵은 것이 나온다.
//
// 반대로 `/assets/…-DkeTsJR5.js` 는 **내용으로 이름을 짓는다.** 내용이 바뀌면 이름이
// 바뀌므로 그 이름의 파일은 영영 안 변한다. 7일마다 다시 물어볼 이유가 없다.
//
//   index.html · sw.js · manifest.json  →  매번 물어본다 (no-cache)
//   /assets/<해시>.…                     →  1년, 다시 안 물어본다 (immutable)
//   나머지 (아이콘 · 그림)                 →  7일
//
// `no-cache` 는 「담지 마라」가 아니라 **「쓰기 전에 물어봐라」**다. 안 바뀌었으면
// 304 한 줄로 끝나니 느려지지 않는다.
const ALWAYS_FRESH = new Set(['/index.html', '/sw.js', '/manifest.json']);
const HASHED = /\/assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;

const staticHeaders = (res, filePath) => {
  const rel = '/' + path.relative(frontendDist, filePath).split(path.sep).join('/');
  if (ALWAYS_FRESH.has(rel)) {
    res.set('Cache-Control', 'no-cache');
  } else if (HASHED.test(rel)) {
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
  }
  // 나머지는 아래 maxAge 가 맡는다
};

// ── 미리 압축해 둔 것을 집어 준다 ── (2026-10-13)
//
// 여태 `compression` 이 **요청마다** 압축했다. Render 무료 판은 CPU 가 0.1 코어라
// 품질을 낮게 쓸 수밖에 없었고, 그래서 **브로틀리가 gzip 보다 오히려 컸다**
// (배포본에서 재봤다 — vendor 가 br 52.60KB · gzip 51.75KB).
//
// 빌드할 때 품질을 제일 높여 한 번만 압축해 둔다(`frontend/scripts/precompress.mjs`).
// 내용으로 이름을 지은 파일은 영영 안 변하니 그 압축본도 영영 그대로다.
// 여기서는 **파일을 집어 주기만** 한다 — 압축에 드는 CPU 가 0 이 된다.
//
// 개발에서는 안 쓴다 — 화면은 vite 가 준다. 그래서 운영일 때만 켠다.
// 미리 압축해 둔 것을 집어 줄 확장자. 빌드 쪽(precompress.mjs)의 목록과 맞춰둔다 —
// 한쪽에만 적으면 **만들어 놓고 안 쓰거나, 쓰려는데 없다**
const PRECOMPRESS_EXT = new Set(['.js', '.css', '.svg', '.json', '.map', '.html', '.webmanifest', '.txt', '.xml']);
const ENCODINGS = [
  { name: 'br', suffix: '.br' },
  { name: 'gzip', suffix: '.gz' },
];

// 어떤 압축본이 있는지는 **뜰 때 한 번** 훑어 적어둔다. 요청마다 디스크를 물으면
// 그 값이 요청 수만큼 든다 — 배포 뒤로 파일이 바뀌지 않으므로 한 번이면 맞다
let _compressed = null;
function compressedSet() {
  if (_compressed) return _compressed;
  _compressed = new Set();
  const walk = (dir, base) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      const rel = base + '/' + e.name;
      if (e.isDirectory()) walk(full, rel);
      else if (rel.endsWith('.br') || rel.endsWith('.gz')) _compressed.add(rel);
    }
  };
  walk(frontendDist, '');
  return _compressed;
}

function preCompressed(req, res, next) {
  if (process.env.NODE_ENV !== 'production') return next();
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const ext = path.extname(req.path);
  if (!PRECOMPRESS_EXT.has(ext)) return next();

  const accept = String(req.headers['accept-encoding'] || '');
  const have = compressedSet();
  for (const { name, suffix } of ENCODINGS) {
    if (!accept.includes(name)) continue;
    if (!have.has(req.path + suffix)) continue;
    const file = path.join(frontendDist, req.path + suffix);
    // `..` 로 디렉터리를 벗어나는 길은 여기서 끊는다 (express.static 과 같은 선이다).
    // 경계에 구분자를 붙인다 — 안 붙이면 `dist` 옆의 `dist-something` 도 통과한다
    // (지금은 압축본 목록에 없는 길이라 닿지 않지만, 선을 그을 때 제대로 긋는다)
    if (!file.startsWith(frontendDist + path.sep)) return next();

    // **압축본을 주지만 알맹이의 종류를 적어야 한다** — `.br` 로 종류를 정하게 두면
    // `application/octet-stream` 이 되어 브라우저가 스크립트로 안 읽는다.
    // `send` 는 Content-Type 이 이미 있으면 안 건드린다
    res.type(ext);
    res.set('Content-Encoding', name);
    // 같은 주소라도 **받겠다고 한 압축에 따라 다른 몸통**이 나간다. 중간 캐시가
    // 그걸 모르면 br 만 받는 쪽의 것을 gzip 만 받는 쪽에 줄 수 있다
    res.vary('Accept-Encoding');
    staticHeaders(res, path.join(frontendDist, req.path));
    // ── 미리 압축한 것이 **캐시를 잃고 있었다** ── (2026-10-15)
    //
    // `staticHeaders` 는 두 경우만 적는다 — 늘 새로 받을 것(`no-cache`)과 이름에
    // 해시가 박힌 것(1년 immutable). 나머지는 「아래 `maxAge` 가 맡는다」고 적어뒀는데,
    // **그 maxAge 는 `express.static` 의 것**이다. 이 길은 `res.sendFile` 로 직접
    // 보내고, 그 기본값은 **0** 이다.
    //
    // 그래서 10/13 에 미리 압축을 켠 뒤로 **해시가 없는 압축본이 전부 `max-age=0`**
    // 으로 나갔다 — 앱 아이콘(`/icons/icon.svg`)이 열 때마다 다시 물어봤다.
    // 재보고 알았다: 아이콘은 `max-age=0`, vendor 는 1년이었다.
    if (!res.getHeader('Cache-Control')) {
      res.set('Cache-Control', process.env.NODE_ENV === 'production' ? 'public, max-age=604800' : 'no-cache');
    }
    return res.sendFile(file, (err) => {
      if (!err) return;
      // **받다가 끊기면 여기로 온다** — 창을 닫거나 지하철에서 신호가 끊긴 경우다.
      // 이미 몸통이 나가는 중이라 새 답을 쓸 수 없다. 5번 끊어보고 기록을 봤을
      // 때는 아무것도 안 남았지만, 그건 우연이지 약속이 아니다 — 아래 전역
      // 핸들러가 500 을 쓰려 들면 「헤더를 이미 보냈다」가 기록에 쌓인다
      if (res.headersSent || err.code === 'ECONNABORTED') return;
      next(err);
    });
  }
  return next();
}

app.use(spaCSP, preCompressed);

app.use(spaCSP, express.static(frontendDist, {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  etag: true,
  lastModified: true,
  setHeaders: staticHeaders,
  // ── `/` 는 여기서 내주지 않는다 ── (2026-10-15)
  //
  // 기본값은 `/` 에 `index.html` 을 바로 집어 주는 것이다. 그런데 그 길에서는
  // **미리 압축해 둔 것을 못 쓴다**(위 `preCompressed` 는 확장자를 보고 고르는데
  // `/` 에는 확장자가 없다) — `compression` 이 **요청마다** 다시 압축했다.
  // 재보니 `/` 가 3,059바이트, 아래 폴백으로 내려보낸 같은 문서가 2,568바이트였다.
  //
  // 그래서 `/` 도 아래 SPA 폴백으로 흘려보낸다. 거기서 미리 압축한 것을 집어 주고
  // `no-cache` 도 같은 규칙으로 붙는다.
  index: false,
}));

// 헬스체크 (프로덕션에서는 최소 정보만)
app.get('/api/health', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.json({ status: 'OK' });
  }
  const mem = process.memoryUsage();
  res.json({
    status: 'OK',
    uptime: Math.floor(process.uptime()),
    memory: { rss: Math.round(mem.rss / 1024 / 1024), heap: Math.round(mem.heapUsed / 1024 / 1024) },
  });
});

// ── 주소에 맞는 문서가 있나 ── (2026-10-15)
//
// 빌드가 `dist/route-html/` 에 주소별 HTML 을 만들어 두고, 어느 주소에 있는지를
// `dist/route-chunks.json` 에 적어둔다. **뜰 때 한 번** 읽는다 — 요청마다 디스크를
// 물으면 그 값이 요청 수만큼 들고, 배포 뒤로 파일이 바뀌지 않으므로 한 번이면 맞다.
//
// 없으면 조용히 `index.html` 로 간다 — 이건 **빨라지는 장치**이고, 없을 때
// 화면이 안 뜨면 안 된다.
let _routeDocs = null;
function routeDoc(urlPath) {
  if (_routeDocs === null) {
    _routeDocs = new Map();
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(frontendDist, 'route-chunks.json'), 'utf8'));
      for (const route of meta.routes || []) {
        // 빌드 쪽과 **같은 규칙**으로 이름을 만든다 (`/support/notices` → `support__notices.html`)
        const file = '/route-html/' + route.replace(/^\//, '').replace(/\//g, '__') + '.html';
        if (fs.existsSync(path.join(frontendDist, file))) _routeDocs.set(route, file);
      }
      if (_routeDocs.size > 0) console.log(`[WEB] 주소 ${_routeDocs.size}개는 받을 조각을 미리 적어 보냅니다`);
    } catch { /* 없으면 index.html 로 간다 */ }
  }
  // 끝의 `/` 는 같은 자리로 본다 (`/site/` 로 들어오는 사람이 있다)
  const clean = urlPath.length > 1 ? urlPath.replace(/\/+$/, '') : urlPath;
  return _routeDocs.get(clean) || null;
}

// ★ **확장자가 붙은 주소는 폴백에 태우지 않는다** (2026-11-11)
//
// 여태 `/api` 만 비키고 **그 외 전부** `index.html` 을 200 으로 받았다. 그래서
// 사라진 조각(`/assets/index-5lFYZiws.js`)을 조르는 옛 탭이 **스크립트 자리에 HTML**
// 을 받았고, 서비스워커는 해시 박힌 이름을 「절대 낡지 않는다」고 보아 **그것을
// 그 주소로 담았다**(`public/sw.js` 의 4번 갈래 · 캐시 우선). 그 사람은 그 뒤로
// 새로고침을 해도 계속 HTML 을 스크립트로 받는다 — **스스로 회복할 길이 없다.**
// 조각 이름이 하루에 두 번 바뀌는 날(11/09·11/10)이 가장 잘 걸린다.
//
// 선은 **확장자**다. 이 앱의 화면 주소에는 점이 없다(`/home` · `/support/notices` ·
// `/oauth/email` …). 그러니 점 뒤에 글자가 붙은 주소가 여기까지 왔다는 것은
// **있어야 할 파일이 없다**는 뜻이고, 그때 줄 답은 404 다. 몸통이 아니라
// **상태코드가 404 여야** 서비스워커도 브라우저도 담지 않는다.
//
// 실재하는 파일은 위(`express.static` · 미리 압축한 것 집어주는 길)에서 이미 나갔다.
//
// ── **길이로 재지 않는다** ── (2026-11-13, 정석)
//
// 여태 `{1,8}` 이었다. 그래서 **여덟 자를 넘는 확장자가 선을 넘었다** —
// `/manifest.webmanifest`(11자) · `/x.properties`(10자) 가 라이브에서 `index.html` 을
// **200 으로** 받았다(11/13 에 라이브에서 확인했다). 위에 적은 그 사고가 그대로
// 일어날 수 있는 자리다 — 서비스워커가 HTML 을 그 주소에 담으면 회복이 안 된다.
// `.webmanifest` 는 PWA 가 실제로 조르는 이름이라 가짜 자리도 아니다.
//
// 선은 **확장자의 길이가 아니라 「점이 있는가」** 다. 이 앱의 화면 주소에는 점이
// 하나도 없다 — `App.jsx` 의 길 스물여섯이 전부 글자뿐이고 `:param` 이 없다.
// 그러니 마지막 칸에 점이 있으면 그것은 **파일을 조른 것**이고, 없으면 404 다.
const FILE_LIKE = /\.[^/]+$/;

// SPA 폴백 — API가 아닌 모든 요청은 index.html로
app.get('*', (req, res, next) => {
  // ── **대소문자가 다르면 API 가 HTML 을 200 으로 받았다** ── (2026-11-24 · 정석)
  //
  // `/API/notices` · `/Api/zzz` 는 이 줄에 안 걸려 SPA 폴백으로 떨어졌다 —
  // **404 대신 `index.html` 이 200 으로** 나갔다(11/24 에 띄워서 확인). 바로 위
  // 머리글이 적어둔 그 사고다: 서비스워커가 HTML 을 그 주소에 담으면 회복이 안 된다.
  // 익스프레스 길찾기가 대소문자를 안 가리므로 `/API/workouts` 는 **진짜 손에 닿고**,
  // 그 길은 `aiGuard` 의 문(`startsWith('/api/')`)도 지나지 않았다 — 같은 뿌리다
  if (req.path.toLowerCase().startsWith('/api')) return next();
  if (FILE_LIKE.test(req.path)) {
    // 담지 말라고 분명히 말한다 — 404 를 담는 캐시도 있다
    res.set('Cache-Control', 'no-store');
    return res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
  }
  spaCSP(req, res, () => {
    // 폴백으로 나가는 index.html 도 **매번 물어보게 한다** — 위의 정적 서빙과
    // 같은 규칙이다. 여기만 빼먹으면 `/home` 처럼 **주소로 바로 들어온 사람**만
    // 옛 화면을 보게 된다 (앱·PWA 로 쓰는 사람이 대부분 그 길이다)
    res.set('Cache-Control', 'no-cache');

    // ── 이 문서도 미리 압축해 둔 것을 집어 준다 ── (2026-10-15)
    //
    // **앱에서 들어오는 사람은 전부 이 길을 지난다**(`/home` · `/train` …
    // 주소에 해당하는 파일이 없으니 전부 여기로 떨어진다). 그래서 이 앱에서
    // 제일 자주 나가는 문서인데, 여태 `compression` 이 **요청마다** 압축했다 —
    // Render 무료 판은 CPU 가 0.1 코어다.
    //
    // 6.4KB → br 2.4KB. 빌드할 때 한 번 만들어 둔 것을 그냥 보낸다.
    //
    // ── 그리고 **주소에 맞는 문서**가 있으면 그것을 준다 ── (2026-10-15)
    //
    // 화면은 주소마다 따로 받는다. 여태 순서가 이랬다 —
    // `index.html` → `index.js` 받아 **실행한 뒤에야** 「/site 면 SiteHome 이
    // 필요하네」를 알고 요청한다. 그 마지막이 **왕복 한 번**이고, 배포본에서 재보니
    // 깨어 있을 때 한 왕복이 **180~200ms** 다(서울 → 오레곤).
    //
    // 빌드가 주소마다 그 조각을 미리 적어둔 HTML 을 만들어 둔다
    // (`frontend/scripts/route-chunks.mjs`). 그것을 주면 브라우저가 HTML 을 읽는
    // 자리에서 받기 시작해 그 왕복이 겹친다. 없는 주소는 `index.html` 로 간다.
    const docRel = routeDoc(req.path) || '/index.html';

    if (process.env.NODE_ENV === 'production') {
      const accept = String(req.headers['accept-encoding'] || '');
      const have = compressedSet();
      for (const { name, suffix } of ENCODINGS) {
        if (!accept.includes(name)) continue;
        if (!have.has(docRel + suffix)) continue;
        res.type('.html');
        res.set('Content-Encoding', name);
        res.vary('Accept-Encoding');
        return res.sendFile(path.join(frontendDist, docRel + suffix), (err) => {
          if (!err) return;
          if (res.headersSent || err.code === 'ECONNABORTED') return;
          res.status(500).send('화면을 불러오지 못했어요. 잠시 뒤에 다시 열어주세요.');
        });
      }
    }

    res.sendFile(path.join(frontendDist, docRel), (err) => {
      if (!err) return;
      // **받다가 끊긴 것은 고장이 아니다** (2026-10-15). 위 `preCompressed` 에서
      // 10/13 에 고친 것과 같은 자리인데 여기만 남아 있었다 — 그리고 이쪽이 훨씬
      // 자주 지난다. 앱·PWA 로 들어오는 사람은 **매번 이 길로 index.html 을 받는다.**
      // 지하철에서 신호가 끊기거나 창을 닫으면 몸통이 나가는 중에 콜백이 불리고,
      // 거기서 `res.status(500)` 을 부르면 「헤더를 이미 보냈다」가 터진다 —
      // 사람에게 가지도 않으면서 기록만 더럽힌다
      if (res.headersSent || err.code === 'ECONNABORTED') return;
      res.status(500).send('화면을 불러오지 못했어요. 잠시 뒤에 다시 열어주세요.');
    });
  });
});

// ★ **없는 API 길은 JSON 으로 404 한다** (2026-11-11)
//
// 여기까지 온 `/api/…` 는 어느 길에도 안 맞은 것이다. 여태 express 의 기본 404 가
// 받아 **HTML 한 줄**(`Cannot GET …`)을 보냈다 — 받는 쪽은 전부 JSON 을 기다리는
// 자리라, 「무엇이 왔는지」를 안 보는 코드가 있으면 `r.json()` 에서 터진다.
// 같은 날 고친 폴백·서비스워커와 **같은 류**다: 주소의 종류와 몸통의 종류를 맞춘다.
// ── ★ **async 손이 던져도 서버가 안 죽는다** ── (2026-11-25 · 근호)
//
// Express 4 는 손이 돌려준 Promise 를 안 본다 — async 손에서 try 밖으로 던지면 잡는 곳이
// 없어 **프로세스가 내려갔다**(`d9b2f55` · 로그인 없이 소셜 콜백 한 번). 라우터를 **다 꽂은
// 뒤** 길 전체를 훑어 async 손을 감싼다 — 거절은 `next(err)` 로 아래 오류 손에 간다.
// 새 라우터를 더해도 이 줄이 이미 본다. 까닭과 손은 `utils/asyncRoute.js`
{
  const guarded = require('./utils/asyncRoute').guardAsyncRoutes(app);
  if (process.env.NODE_ENV !== 'test') console.log(`[route] async 손 ${guarded}곳을 감쌌습니다`);
}

app.use('/api', (req, res) => {
  res.status(404).json({ error: '그런 길이 없습니다' });
});

// 전역 에러 핸들러 (내부 정보 노출 방지)
app.use((err, req, res, next) => {
  // ── 몸통이 이미 나갔으면 새 답을 쓸 수 없다 ── (2026-10-13)
  //
  // 파일을 내려주다가 끊긴 경우가 그렇다. 여기서 `res.status(500)` 을 부르면
  // 「헤더를 이미 보냈다」가 터지고, 그건 사람에게 가지도 않으면서 기록만 더럽힌다.
  // express 의 기본 핸들러에게 넘기면 연결을 닫아준다
  if (res.headersSent) return next(err);
  // CORS 에러는 403으로
  if (err.message === 'CORS not allowed') {
    return res.status(403).json({ error: '허용되지 않은 곳에서 온 요청이에요' });
  }
  // 본문이 한도(BODY_LIMIT)를 넘으면 express.json 이 여기로 던진다. 예전에는 500(서버 잘못)
  // 으로 새서, 한도가 도는지도 안 보이고 사용자에게도 우리가 터진 것처럼 보였다 → 413 으로 (2026-09-15)
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({ error: '보낸 내용이 너무 커요. 사진을 줄이거나 나눠서 보내주세요' });
  }
  // 깨진 JSON 본문도 서버 잘못이 아니라 요청 잘못이다 → 400
  if (err.type === 'entity.parse.failed' || (err.status === 400 && 'body' in err)) {
    return res.status(400).json({ error: '요청 형식이 올바르지 않아요' });
  }
  // ── ★ **라이브에서 난 500 이 아무 데도 남지 않았다** ── (2026-11-26 · 주인 지시)
  //
  // 여태 운영에서는 **한 줄도 안 적었다**(위 if 가 개발에서만 찍었다). 사람은
  // 「문제가 생겼어요」를 보고 그만두고, 고치는 사람은 **그런 일이 있었다는 것조차**
  // 몰랐다. 11/25 에 async 손을 감싸 서버가 안 죽게 한 뒤로는 그 거절도 전부 이 길로
  // 와서 500 이 되는데, 역시 남지 않았다 — **오류율이 안 내려가던 까닭이 이것이다.**
  //
  // 이제 `utils/errorLog` 가 램 한 벌과 **DB 한 벌**(재시작 · 배포를 넘는다)을 적고,
  // 관리자 길(`GET /api/security/errors`)과 `npm run errors` 가 그것을 꺼낸다.
  // **본문 · 쿠키는 안 적는다**(그 머리글에 까닭을 적어뒀다)
  recordError('request', err, req);
  res.status(500).json({ error: '서버에 문제가 생겼어요. 잠시 뒤에 다시 해주세요' });
});

const PORT = process.env.PORT || 4000;

// ── 듣기 **전에** 저장소를 연다 ── (2026-10-01)
//
// 파일로 둘 때는 할 일이 없다. Postgres 로 둘 때는 **두 장을 미리 읽어와야** 한다 —
// `db.js` 의 읽기는 기다리지 않기(동기) 때문이다. 이 순서가 깨지면 요청을 받기
// 시작한 뒤에야 기록이 들어와서, 그 사이 들어온 사람에게는 **빈 DB 로 보인다.**
//
// 못 열면 **서버를 안 띄운다.** 기록 없이 뜨는 쪽이 더 나쁘다 — 사람들이 빈 앱을
// 보고 다시 적기 시작하면, 뒤늦게 DB 가 붙어도 그 둘을 합칠 길이 없다.
const storage = require('./storage');
let server;

storage.init()
  .then(start)
  .catch((err) => {
    console.error('[DB] 저장소를 열지 못해 서버를 띄우지 않습니다:', err.message);
    console.error('[DB] DATABASE_URL 을 확인하세요. 비워두면 파일로 돕니다.');
    process.exit(1);
  });

function start() {
  server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);

  // **무엇이 꺼져 있는지 뜰 때 말한다.**
  //
  // 알림(VAPID)은 이미 「열쇠가 없습니다」를 찍는데 소셜 로그인만 조용했다.
  // 열쇠가 없으면 로그인 화면에 그 단추가 **아예 안 나온다** — 눌러볼 수도 없으니
  // 「구글 로그인이 안 된다」의 원인이 열쇠인지 코드인지 알 길이 없었다.
  // 코드는 `npm run oauth` 가 구글 없이 한 바퀴 돌려서 본다. 남는 것은 열쇠뿐이다.
  const social = [
    ['구글', 'GOOGLE_CLIENT_ID'],
    ['네이버', 'NAVER_CLIENT_ID'],
  ];
  const off = social.filter(([, key]) => !process.env[key]).map(([name]) => name);
  if (off.length === social.length) {
    console.log('[oauth] 소셜 로그인 열쇠가 하나도 없습니다. 이메일 로그인만 됩니다 (버튼은 안 나옵니다)');
  } else if (off.length > 0) {
    console.log(`[oauth] 열쇠가 없어 꺼진 소셜 로그인: ${off.join(' · ')} (나머지는 켜집니다)`);
  }

  // ── ★ **판이 들 수 있는 크기인지 뜰 때 한 번 말한다** ── (2026-11-30 · 정석)
  //
  // 상한은 `utils/rowCaps.js` 에 있는데 그것은 **한 사람 몫**이고, **합은 아무도 안
  // 보고 있었다.** 11/30 에 배포판 깃발 그대로(`npm start` 의 그 둘) 재 보니 —
  // 30만 줄에서 RSS 370MB(512MB 그릇의 72%)이고 **50만 줄에서는 뜨지도 못했다**
  // (FATAL: heap out of memory). 느려지는 것이 아니라 **앱이 아무에게도 안 열리고**,
  // 열리지 않으니 **앱 안에서 지울 길도 없다.**
  //
  // **아무것도 막지 않는다** — 막는 선을 둘지는 주인 결정이다. 지금 고치는 것은
  // 「조용히 벽에 닿는다」 하나다. 위험 이상이면 **보안 기록에도 적는다** — 그쪽은
  // DB 한 벌이라 재시작 · 배포를 넘고, `npm run errors` · 관리자 화면이 꺼내 본다
  try {
    const 바닥 = require('./utils/dbCeiling');
    const 지금 = 바닥.재기(db);
    console.log(`[판] ${지금.말}`);
    if (지금.등급 !== '안전') {
      const { addLog } = require('./routes/security');
      if (typeof addLog === 'function') {
        addLog(지금.등급 === '주의' ? 'INFO' : 'WARN', `[판] ${지금.말}`);
      }
    }
    // 상한과 벽이 어긋난 것도 **뜰 때 한 번** 말한다 (수로 말한다 — 느낌이 아니다)
    if (지금.등급 === '안전') console.log(`[판] ${바닥.상한과벽().말}`);
  } catch (err) {
    // 재다가 터져도 **서버는 뜬다.** 이것은 눈금이고, 눈금이 앱을 멈추면 안 된다
    console.warn('[판] 크기를 재지 못했습니다 (서버는 그대로 돕니다):', err.message);
  }

  // 운동 알림 — VAPID 키가 없으면 스스로 안 뜬다 (설정이 없다고 서버가 못 뜨면 안 된다)
  require('./utils/reminderRunner').start();

  // 잠들지 않게 스스로 두드린다 — 무료 판은 15분 놀면 자고, 깨는 데 22.3초다.
  // 내 컴퓨터(localhost)에서는 스스로 안 뜬다 (`utils/keepWarm.js` 머리글)
  require('./utils/keepWarm').start();

  // ── 뜬 **뒤에** 데운다 ── (2026-10-09)
  //
  // 무거운 꾸러미 둘(`jsonwebtoken` 66ms · `web-push` 31ms)을 뜰 때 안 들게
  // 바꿨다. 그런데 그냥 미루기만 하면 **그 값을 첫 손님이 치른다** — 깨어난 서버에
  // 처음 닿는 사람이 제일 오래 기다리는 꼴이라, 옮긴 보람이 없다.
  //
  // 그런데 **바로 데우면 첫 요청과 부딪힌다.** Node 는 한 줄로 돌기 때문에,
  // 깨우는 요청이 들어온 순간에 꾸러미를 들고 있으면 그 사람이 기다린다
  // (재보니 「첫 응답」이 423 → 449ms 로 오히려 늦어졌다).
  //
  // 그래서 **1.5초 뒤**에 든다. 깨우는 요청은 그 전에 답을 받고 가고, 그 다음
  // 사람부터는 데워진 것을 쓴다. 터지면 **아무 일도 없던 것처럼 넘긴다** —
  // 어차피 쓸 때 다시 든다.
  setTimeout(() => {
    try { require('jsonwebtoken'); } catch { /* 쓸 때 다시 든다 */ }
    try { if (process.env.VAPID_PUBLIC_KEY) require('web-push'); } catch { /* 같음 */ }
  }, 1500).unref();
  });

  server.keepAliveTimeout = 65000; // ALB/프록시 뒤에서 소켓 유지
  server.headersTimeout = 66000;
  server.timeout = 25000; // 요청 처리 최대 25초 (Render 30초 제한 여유)
}

// ── **마지막 그물 — 잡히지 않은 거절은 적고 넘어간다** ── (2026-11-25 · 근호)
//
// 라우트 손은 위 `guardAsyncRoutes` 가 감싼다. 그래도 타이머 · 알림 보내기처럼 **요청 밖에서**
// 도는 async 일이 던지면 잡는 곳이 없다 — Node 15+ 는 그때 프로세스를 내리고, 묶어 둔 쓰기
// (500ms)를 잃는다. 사람 하나의 이상한 요청으로 모두의 서버가 내려가는 것보다, **적고 계속
// 도는 쪽**이 낫다. 동기 예외(uncaughtException)는 상태가 깨졌을 수 있어 그대로 둔다(내린다)
process.on('unhandledRejection', (reason) => {
  console.error('[process] 잡히지 않은 거절 — 서버는 계속 돕니다:',
    reason && reason.stack ? reason.stack.split('\n').slice(0, 3).join(' | ') : String(reason));
  // **적어 둔다** (2026-11-26) — 요청 밖에서 던진 것은 사람에게 가는 답이 없어서,
  // 적지 않으면 Render 로그가 밀려난 뒤 **아무 데도 안 남는다**(위 500 과 같은 까닭)
  recordError('rejection', reason, null);
});

// 서버 타임아웃 (Render 무료 = 30초 제한이므로 여유 있게)
// graceful shutdown (DB flush 보장)
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  if (!server) process.exit(0);
  server.close(async () => {
    // **못 쓴 것을 다 쓸 때까지 기다린다** (2026-10-01).
    //
    // 파일일 때는 `process.on('exit')` 이 동기로 써줬다. Postgres 는 기다려야
    // 하는데 `exit` 에서는 기다릴 수 없다 — **마지막 저장이 통째로 사라진다.**
    // Render 는 배포할 때마다 SIGTERM 을 보내므로 그 자리가 매번 지나간다.
    try { await db.drain(); } catch (e) { console.error('[DB] 끝내며 쓰지 못했습니다:', e.message); }
    try { await storage.close(); } catch { /* 닫다 터져도 끝내는 길은 막지 않는다 */ }
    console.log('Server closed, DB flushed');
    process.exit(0);
  });
  // 10초 안에 종료 안 되면 강제 종료
  setTimeout(() => { console.error('Forced shutdown'); process.exit(1); }, 10000);
});
