// ── **정적 조각이 API 상한을 먹지 않는가** ── (2026-12-01 · 정석 · 주인 「배포판 서버 최적화해」)
//
//   npm run ratestatic            (backend/ · 진짜 서버를 띄운다 — `npm run apis` 쪽이다)
//   npm run ratestatic -- --되돌려  (막은 손을 빼고 읽어 울려 본다)
//
// ── 왜 생겼나 ──
//
// 전역 상한은 **분당 100**(`config/security.js` 의 `RATE_LIMITS.global`)이고,
// `src/index.js` 에서 **아무 것도 가려내지 않고** 모든 요청에 걸려 있었다. 그래서
// **정적 조각이 API 와 같은 주머니를 쓴다.**
//
// 세어 봤다 — 라이브 `index.html` 이 첫 화면에 바로 받는 것이 **12건**이고(조각 셋 ·
// 글꼴 셋 · 아이콘 셋 · css · manifest · 그 HTML), 화면을 옮길 때마다 API 가 **열 건**
// 쯤 더 간다(`npm run http` 의 「화면을 옮길 때마다 다시 부르는 길」). 거기에 느리게
// 받는 조각이 화면마다 붙는다.
//
// **그 둘이 한 주머니를 쓰면, 조각을 받는 것이 운동을 적을 몫을 먹는다.** 상한에
// 닿은 사람이 보는 것은 「요청이 너무 잦아요」이고, 그 순간 **운동을 못 적는다** —
// 또는 조각을 못 받아 **화면이 아예 안 열린다**(둘 다 사람이 막히는 자리다).
//
// 로그인 안 한 사람은 **주소로 묶인다**(`keyGenerator`). 이 앱은 헬스장에서 쓰고
// 회원 여럿이 한 와이파이에 붙는다 — 10/22 에 그 까닭으로 로그인 상한을 올린 그
// 자리다. 가입·로그인 화면에서 **세 사람이 앱을 처음 열면 조각만으로 36건**이고,
// 다시 열기 몇 번이면 100 에 닿는다.
//
// ── 무엇으로 고쳤나 ──
//
// 정적 길을 **상한에서 가려낸다**(`skip`). 느슨해지는 것이 아니다 —
//   · 정적은 **미리 눌러 둔 파일을 그대로 보내는** 길이다(`preCompressed`). 값이 싸다
//   · 앞에 Cloudflare 가 서 있고(`Server: cloudflare`) 해시 붙은 주소는 `max-age` 가 길다
//   · 두들기는 것을 **실제로 막는 자리는 API 쪽**이다 — 그 주머니가 조각에 안 쓰이면
//     오히려 **더 촘촘히** 지킬 수 있다
//
// 이 자는 그 둘을 **진짜 HTTP 로** 본다 — ① 정적을 상한보다 많이 받아도 안 막히는가
// ② API 는 그대로 막히는가(가려내기가 API 까지 풀어버리지 않았는가).
//
// 되돌려-FAIL: `--되돌려` 는 `index.js` 에서 `skip` 줄을 **지운 판**으로 띄운다 →
// ① 이 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 4323;
const 되돌려 = process.argv.includes('--되돌려');
const TMP = path.join(ROOT, '.ratestatic.json');
const SRC = path.join(ROOT, 'src', 'index.js');
const 임시소스 = path.join(ROOT, 'src', 'index.ratestatic.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// ── **임시 DB 는 공용 손이 치운다** ── (`_tmpdb.cjs` · 자 `check-tidy` 가 지킨다)
//
// 이 자는 `src/db` 를 제가 들여오지 않는다 — **자식이 그 파일을 연다.** 그래도 공용
// 손을 건다: 자식이 나가는 길에 `db.js` 의 손이 안 쓴 것을 흘려 **지운 파일을
// 되살릴** 수 있고, 그 되살림과 내 지우기가 겯긴다. 차례로 푸는 그 손이 이 자리에도
// 맞는다 (10/28 에 넷이 남아서 세운 규칙이다).
require('./_tmpdb.cjs')(TMP);

const 치우기 = () => {
  for (const f of [TMP, TMP.replace(/\.json$/, '.photos.json'), 임시소스]) {
    try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* 없으면 그만 */ }
  }
};
치우기();

// ── 띄울 글 ──
//
// `--되돌려` 는 **막은 손을 뺀 판**을 띄운다. 파일은 안 건드린다 — 옆 창이 같은
// 트리를 쓰고 있다. 임시 파일로 짓고 끝나면 지운다.
let 띄울것 = 'src/index.js';
if (되돌려) {
  const 글 = fs.readFileSync(SRC, 'utf8');
  const 뺀것 = 글.replace(/^\s*skip:\s*정적인가,.*$/m, '');
  if (뺀것 === 글) {
    console.log('FAIL 되돌려: `skip: 정적인가,` 줄을 못 찾았다 — 자부터 고쳐라');
    process.exit(1);
  }
  fs.writeFileSync(임시소스, 뺀것);
  띄울것 = 'src/index.ratestatic.cjs';
}

// 깃발은 **베끼지 않는다** — `render.yaml` 에서 읽는다 (2026-12-01 의 그 교훈이다)
const 배포깃발 = (() => {
  const yaml = fs.readFileSync(path.join(ROOT, '..', 'render.yaml'), 'utf8');
  const 줄 = (/^\s*startCommand:\s*(.+)$/m.exec(yaml) || [])[1] || '';
  const 깃발 = 줄.match(/--[A-Za-z0-9-]+(?:=\S+)?/g) || [];
  if (!깃발.some((f) => f.startsWith('--max-old-space-size='))) {
    console.log('FAIL render.yaml 에서 깃발을 못 읽었다');
    process.exit(1);
  }
  return 깃발;
})();

const srv = spawn(process.execPath, [...배포깃발, 띄울것], {
  cwd: ROOT,
  env: {
    ...process.env,
    PORT: String(PORT),
    DB_FILE: TMP,
    DATABASE_URL: '',
    NODE_ENV: 'production',
    JWT_SECRET: 'ratestatic-' + 'x'.repeat(30),
    // **상한을 낮춰 잰다** — 분당 100 을 진짜로 넘기려면 100 번을 쏘아야 하고,
    // 그러면 자가 느려진다. 가려내기가 도는지 안 도는지는 **수와 무관**하다
    RATE_LIMIT_GLOBAL_MAX: '10',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let 선글 = '';
srv.stdout.on('data', (c) => { 선글 += String(c); });
srv.stderr.on('data', (c) => { 선글 += String(c); });

const 받기 = (p) => new Promise((done) => {
  const r = http.get({ host: 'localhost', port: PORT, path: p }, (res) => {
    res.resume();
    res.on('end', () => done(res.statusCode));
  });
  r.on('error', () => done(0));
});

const 기다리기 = async () => {
  for (let i = 0; i < 120; i++) {
    if (await 받기('/api/health') === 200) return true;
    await new Promise((d) => setTimeout(d, 250));
  }
  return false;
};

(async () => {
  try {
    if (!await 기다리기()) {
      console.log('FAIL 서버가 안 떴다 — 띄울 때 나온 글:\n' + 선글.slice(-800));
      bad = 1; return;
    }

    // ── ① 정적을 상한보다 많이 받아도 막히지 않는가 ──
    //
    // 첫 화면이 바로 받는 그 조각들로 쏜다. 상한(10)의 **세 배**를 쏜다
    console.log('── ① 정적 조각이 상한을 먹지 않는가 (상한 10 · 30건을 쏜다) ──');
    const 정적길 = ['/manifest.json', '/icons/icon-32.png', '/icons/icon-192.png'];
    const 정적답 = [];
    for (let i = 0; i < 30; i++) 정적답.push(await 받기(정적길[i % 정적길.length]));
    const 막힌정적 = 정적답.filter((s) => s === 429).length;
    ok('★ 정적 30건에 429 가 하나도 없다', 막힌정적, 0);
    console.log('       받은 꼴: ' + [...new Set(정적답)].sort().join(' · '));

    // ── ② API 는 그대로 막히는가 ──
    //
    // 가려내기가 **API 까지 풀어버리면** 두들기는 것을 막는 자리가 사라진다.
    // 그쪽이 더 나쁘다 — 그래서 **막히는 것까지** 자로 지킨다
    console.log('\n── ② API 는 그대로 막히는가 (가려내기가 API 를 풀지 않았는가) ──');
    const api답 = [];
    for (let i = 0; i < 30; i++) api답.push(await 받기('/api/health'));
    const 막힌api = api답.filter((s) => s === 429).length;
    ok('★ API 30건 중 429 가 있다 (상한이 살아 있다)', 막힌api > 0, true);
    console.log('       429 로 막힌 것 ' + 막힌api + '건 / 30건');
  } finally {
    srv.kill();
    await new Promise((d) => setTimeout(d, 300));
    치우기();
  }
  console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
  process.exit(bad === 0 ? 0 : 1);
})();
