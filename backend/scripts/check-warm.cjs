// **서버가 잠들지 않게 두드리는 것**이 맞게 도는가 (2026-10-16)
//
//   npm run warm      (npm run check 에도 들어 있다)
//
// ── 왜 이 검사가 있나 ──
//
// 이것은 **틀려도 아무 일도 안 일어나는 자리**다. 주소를 잘못 짚거나 시간대를 잘못
// 읽으면 두드리지 않을 뿐이고, 화면에는 아무 표시가 없다 — 몇 주 뒤에 「왜 아직
// 22초나 기다려?」로 돌아온다. 반대로 **꺼야 할 때 안 꺼지면** 무료 한 달치
// 인스턴스 시간(750시간)을 다 쓴다.
//
// 그래서 값으로 본다 —
//   1. 내 컴퓨터에서는 **안 돈다** (localhost 를 두드릴 일이 없다)
//   2. `KEEP_WARM=0` 으로 **꺼진다**
//   3. 시간대(`KEEP_WARM_HOURS`)를 **서울 시각으로** 읽는다 — 서버는 UTC 로 돈다
//   4. 자정을 넘는 시간대(`22-6`)도 읽는다
//   5. 못 읽을 값이 와도 **조용히 멈추지 않는다** (늘 깨우는 쪽으로 넘어간다)
//   6. ★ **이 달에 750시간이 떨어지는가** — 아래 「이 꼴로 한 달을 가면」
//      (2026-12-01 · 정석 · 주인 「확실하게 전체적으로 수정해」)
//   7. ★ **조용히 안 도는 길이 막혀 있는가** — 아래 「안 도는데 아무 말도 없는가」
//      (2026-12-01 · 정석 · 주인 「확실하게 고쳐」)
let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const warm = require('../src/utils/keepWarm');

// 환경값을 만졌다 되돌린다 — 다른 검사가 뒤에 돌 수 있다
const KEEP = ['BACKEND_URL', 'FRONTEND_URL', 'KEEP_WARM', 'KEEP_WARM_HOURS'];
const saved = {};
KEEP.forEach((k) => { saved[k] = process.env[k]; });
const set = (obj) => {
  KEEP.forEach((k) => { delete process.env[k]; });
  Object.entries(obj).forEach(([k, v]) => { process.env[k] = v; });
};

console.log('── 1. 어디를 두드리나 ──');
set({ BACKEND_URL: 'https://steel-body.onrender.com' });
ok('배포 주소의 헬스체크', warm.target(), 'https://steel-body.onrender.com/api/health');
set({ BACKEND_URL: 'https://steel-body.onrender.com/' });
ok('  끝의 / 를 겹치지 않는다', warm.target(), 'https://steel-body.onrender.com/api/health');
set({ FRONTEND_URL: 'https://steel-body.onrender.com' });
ok('BACKEND_URL 이 없으면 FRONTEND_URL', warm.target(), 'https://steel-body.onrender.com/api/health');

console.log('');
console.log('── 2. 내 컴퓨터에서는 안 돈다 ──');
set({ BACKEND_URL: 'http://localhost:4000' });
ok('localhost 는 두드리지 않는다', warm.target(), null);
set({ BACKEND_URL: 'http://127.0.0.1:4000' });
ok('  127.0.0.1 도', warm.target(), null);
set({});
ok('주소가 아예 없으면', warm.target(), null);
set({ BACKEND_URL: 'steel-body.onrender.com' });
ok('  http(s) 가 아니면', warm.target(), null);

console.log('');
console.log('── 3. 시간대는 서울 시각으로 읽는다 ──');
// 2026-10-16 03:00 UTC = 서울 12:00
const noonSeoul = new Date('2026-10-16T03:00:00Z');
// 2026-10-16 20:00 UTC = 서울 다음날 05:00
const dawnSeoul = new Date('2026-10-16T20:00:00Z');
set({ BACKEND_URL: 'https://x.onrender.com', KEEP_WARM_HOURS: '6-24' });
ok('06~24시 — 서울 낮 12시는 깨운다', warm.withinHours(noonSeoul), true);
ok('  서울 새벽 5시는 잔다', warm.withinHours(dawnSeoul), false);
set({ BACKEND_URL: 'https://x.onrender.com', KEEP_WARM_HOURS: '22-6' });
ok('22~6시 (자정을 넘는다) — 새벽 5시는 깨운다', warm.withinHours(dawnSeoul), true);
ok('  낮 12시는 잔다', warm.withinHours(noonSeoul), false);
set({ BACKEND_URL: 'https://x.onrender.com' });
ok('안 적으면 하루 내내', warm.withinHours(noonSeoul) && warm.withinHours(dawnSeoul), true);
set({ BACKEND_URL: 'https://x.onrender.com', KEEP_WARM_HOURS: '아무거나' });
ok('못 읽을 값이면 늘 깨운다 (조용히 멈추지 않는다)', warm.withinHours(dawnSeoul), true);

console.log('');
console.log('── 4. 꺼지는가 · 서버를 붙잡지 않는가 ──');
set({ BACKEND_URL: 'https://x.onrender.com', KEEP_WARM: '0' });
warm.start();
ok('KEEP_WARM=0 이면 안 뜬다', warm.isRunning(), false);
set({ BACKEND_URL: 'http://localhost:4000' });
warm.start();
ok('localhost 에서도 안 뜬다', warm.isRunning(), false);
set({ BACKEND_URL: 'https://x.onrender.com' });
warm.start();
ok('배포 주소면 뜬다', warm.isRunning(), true);
// **서버가 이것 때문에 안 꺼지면 안 된다** (운동 알림 스케줄러와 같은 규칙).
// unref 를 빠뜨리면 node 가 이 타이머를 붙잡아 **이 검사부터 안 끝난다**
ok('  타이머가 서버를 붙잡지 않는다 (unref)', process._getActiveHandles().some((h) => h && h.hasRef && h.hasRef() && h.constructor && h.constructor.name === 'Timeout'), false);
warm.start();
ok('  두 번 불러도 하나다', warm.isRunning(), true);
warm.stop();
ok('멈춘다', warm.isRunning(), false);

// 15분 안에 한 번은 닿아야 잠들지 않는다 — 1분 여유
ok('두드리는 간격이 15분 미만', warm.TICK_MS < 15 * 60 * 1000, true);

KEEP.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });

console.log('');
// ── **밖에서 볼 수 있는가** ── (2026-10-31)
//
// 이 자가 돌고 있는지 **아무 데도 안 보였다.** `BACKEND_URL` 이 빠지거나
// `KEEP_WARM=0` 이 되면 조용히 멈추고, 그 뒤 처음 여는 사람만 22초를 기다린다 —
// 아무도 모르는 채로. 오늘 하루 고친 것이 전부 그 모양이었다
// (**기능이 조용히 없는 것이 된다**).
//
// 그래서 **관리자가 보는 자리**(보안 현황)에 적는다. 서버가 보내고 화면이 그린다
console.log('');
console.log('── 밖에서 볼 수 있는가 ──');
{
  const fs2 = require('fs');
  const path2 = require('path');
  const route = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'routes', 'security.js'), 'utf8');
  ok('보안 현황이 깨워두기를 보낸다', /keepWarm: \{/.test(route), true);
  ok('  돌고 있나', /running: keepWarm\.isRunning\(\)/.test(route), true);
  ok('  어디를 두드리나', /target: keepWarm\.target\(\)/.test(route), true);
  // **꺼져 있으면 왜인지 적는다** — 「꺼짐」만 보면 고칠 데를 모른다
  ok('  꺼진 까닭도 보낸다', /KEEP_WARM=0 으로 꺼뒀습니다/.test(route) && /BACKEND_URL 이 없거나/.test(route), true);
  const panel = fs2.readFileSync(path2.join(__dirname, '..', '..', 'frontend', 'src', 'components', 'SecurityPanel.jsx'), 'utf8');
  ok('화면이 그것을 그린다', /keepWarm\.running/.test(panel), true);
  // **안 받아온 것과 꺼진 것은 다르다** — 옛 서버는 이 칸을 안 보낸다
  ok('  안 보내면 칸을 안 그린다', /\{keepWarm && \(/.test(panel), true);
}
// ── **좁혀두면 그 시간대 알림이 안 간다** ── (2026-11-03)
//
// 이 값은 월 750시간을 아끼려고 두는 손잡이인데, **운동 알림은 서버가 깨어 있어야
// 나간다** — 잠든 시간대에 알림을 켠 사람은 한 통도 못 받는다. 그 이어짐이
// **아무 데도 안 적혀 있었다.** 좁히는 사람은 「돈 아끼는 손잡이」로만 본다.
// 뜰 때 한 줄로 말하게 했고, 그 줄이 사라지지 않게 여기서 지킨다
{
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'src', 'utils', 'keepWarm.js'), 'utf8');
  ok('좁혀두면 알림이 안 간다고 말해준다', /운동 알림이 안 나간다/.test(src), true);
  ok('  그 말은 좁혀뒀을 때만 한다', /if \(process\.env\.KEEP_WARM_HOURS\) \{/.test(src), true);
  // 자기들끼리 말이 맞아야 한다 — 알림은 1분마다 보고, 깨우기는 14분마다 두드린다
  const warm = require('../src/utils/keepWarm');
  const runner = require('../src/utils/reminderRunner');
  ok('깨우기(14분)가 알림(1분)보다 드물다', warm.TICK_MS > runner.TICK_MS, true);
  ok('  그래서 알림에 창이 있어야 한다',
    require('../src/utils/reminderSchedule').SEND_WINDOW_MIN >= 15, true);
}

// ── ⑥ ★★ **이 달에 750시간이 떨어지는가** ── (2026-12-01 · 정석)
//
// 위 머리글이 「꺼야 할 때 안 꺼지면 무료 750시간을 다 쓴다」고 적어뒀다. 그런데
// **얼마나 아슬아슬한지는 아무 데도 없었다.** `utils/keepWarm.js` 에는 「하루
// 24시간이면 한 달에 **약 730시간** — 아슬아슬하게 들어간다」로 적혀 있었고,
// **730 은 어느 달도 아니다** —
//
//     28일 → 672 (남는 것 78)   ·   30일 → 720 (30)   ·   **31일 → 744 (6)**
//
// 「약 730」은 31일 달을 **14시간 적게** 말하고, 남는 것이 20시간처럼 보이게 한다.
// 실제로는 **6시간**이다. ★★ **출시가 12/24 이고 12월은 31일 달이다.**
//
// 11/17 에 실제로 떨어져 `suspend` 되었고 **12/1 까지 보름** 그대로 있었다 — 그 사이
// 올린 커밋 350개가 **한 건도 라이브에 안 닿았다.** 사람이 본 것은 앱이 아니라
// 「This service has been suspended」였다.
//
// **셈은 코드에 묻는다**(글을 믿지 않는다). 그리고 글이 어느 달도 아닌 수로
// 돌아가면 운다 — 되돌려: `--되돌려` 를 주면 글의 `744` 를 옛 꼴로 바꿔 읽는다.
console.log('\n── ⑥ 이 꼴로 한 달을 가면 몇 시간인가 ──');
{
  const fs = require('fs');
  const path = require('path');
  const 되돌려 = process.argv.includes('--되돌려');
  const SRC = path.join(__dirname, '..', 'src', 'utils', 'keepWarm.js');
  let 글 = fs.readFileSync(SRC, 'utf8');
  if (되돌려) 글 = 글.replace(/744/g, '약 730');

  // 환경값을 만졌다 되돌린다 — 이 파일 위쪽이 쓰는 그 규칙 그대로다
  const 전 = process.env.KEEP_WARM_HOURS;
  delete process.env.KEEP_WARM_HOURS;

  const 달 = (y, m) => warm.예산(new Date(y, m, 1));
  const 긴달 = 달(2026, 11);    // 2026-12 · 31일
  const 짧은달 = 달(2026, 10);  // 2026-11 · 30일
  const 이월 = 달(2027, 1);     // 2027-02 · 28일

  ok('★ 31일 달은 744시간이고 남는 것이 6시간이다', [긴달.쓸것, 긴달.남는것], [744, 6]);
  ok('  30일 달은 720 · 30', [짧은달.쓸것, 짧은달.남는것], [720, 30]);
  ok('  28일 달은 672 · 78', [이월.쓸것, 이월.남는것], [672, 78]);
  ok('★ 31일 달은 **빠듯하다**고 말한다 (하루치도 안 남는다)', 긴달.빠듯한가, true);
  ok('  30일 달은 빠듯하다고 하지 않는다', 짧은달.빠듯한가, false);
  console.log(`       12월: ${긴달.날수}일 · 하루 ${긴달.하루}시간 · ${긴달.쓸것}시간 · 남는 것 ${긴달.남는것}시간`);

  // 좁히는 손잡이는 **주인이 고를 것**이라 수가 맞아야 한다
  process.env.KEEP_WARM_HOURS = '6-24';
  const 좁힌것 = 달(2026, 11);
  ok('★ `6-24` 로 좁히면 31일 달이 558시간 (여유 192)', [좁힌것.쓸것, 좁힌것.남는것], [558, 192]);
  process.env.KEEP_WARM_HOURS = '22-6';
  ok('  자정을 넘는 꼴(`22-6`)도 센다 — 하루 8시간', 달(2026, 11).하루, 8);
  if (전 === undefined) delete process.env.KEEP_WARM_HOURS; else process.env.KEEP_WARM_HOURS = 전;

  // ── 글이 그 수를 말하는가 ──
  //
  // ★ **인용은 걷고 본다** — 「약 730」을 글자로 찾으면 **고친 까닭을 적은 줄**에
  // 걸린다(「여기 『약 730시간』이라 적혀 있었다」). 12/1 에 세 번 같은 데 걸렸다
  // (`boot.cjs` 의 까닭 주석 · 맵시의 `check-zoom` · 그리고 이 자). **까닭을 적은
  // 벌을 받는 자는 다음 사람이 까닭을 안 적게 만든다.**
  const 인용걷기 = (x) => x.replace(/「[^」]*」/g, ' ').replace(/『[^』]*』/g, ' ');
  ok('★ 글에 31일 달 수(744)가 적혀 있다', /744/.test(글), true);
  ok('★ 어느 달도 아닌 수(「약 730」)로 돌아가지 않았다', !/약\s*730/.test(인용걷기(글)), true);
  ok('  셋을 다 적어 견주게 했다 (28 · 30 · 31)', /672/.test(글) && /720/.test(글) && /744/.test(글), true);
  ok('  출시일이 31일 달에 든다는 것을 적었다', /12\/24/.test(글) && /31일/.test(글), true);

  // ── 뜰 때 **말하는가** ──
  //
  // 수가 맞아도 아무 데도 안 찍히면 그 벼랑은 여전히 안 보인다. 11/17 이 그랬다
  const 코드 = 글.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[ \t]*\/\/.*$/gm, ' ');
  ok('★ `start` 가 예산을 찍는다', /예산말하기\(\)/.test(코드), true);
  ok('★ 빠듯하면 ★ 를 붙여 눈에 걸리게 한다', /빠듯한가\s*\?\s*'\s*★/.test(코드), true);
  ok('  좁히는 손잡이를 그 줄에서 알려준다', /KEEP_WARM_HOURS=6-24/.test(코드), true);

  // 글만 보고 통과시키지 않는다 — **진짜로 찍어 본다**
  const 적힌것 = [];
  const 참 = console.log;
  console.log = (...a) => 적힌것.push(a.join(' '));
  warm.예산말하기(new Date(2026, 11, 1));
  console.log = 참;
  ok('★ 찍은 줄에 744 · 6 · ★ 가 다 있다',
    적힌것.length === 1 && /744시간/.test(적힌것[0]) && /6시간/.test(적힌것[0]) && /★/.test(적힌것[0]), true);
  console.log('       ' + (적힌것[0] || '(아무것도 안 찍었다)'));
}

// ── ⑦ ★★ **조용히 안 도는 길** ── (2026-12-01 · 정석 · 주인 「확실하게 고쳐」)
//
// 이 자리가 「틀려도 아무 일도 안 일어난다」는 것은 머리글이 10/16 에 이미 적어뒀다.
// 그런데 **안 도는 길이 셋**이었고 셋 다 조용했다 —
//
//   ⒜ `BACKEND_URL`·`FRONTEND_URL` 이 빠지면 뜰 때 한 줄 찍고 안 돈다. 그 둘은
//      **사람이 손으로 넣는 값**이다(`render.yaml` 에 적혀 있어도 대시보드에서
//      지울 수 있다). 그리고 그 한 줄은 아무도 다시 안 읽는다
//   ⒝ 그 줄이 **내 컴퓨터와 배포판에 똑같이** 찍혔다. 내 컴퓨터에서는 맞는 말이고,
//      배포판에서는 **사고**다 — 서버가 15분마다 잠들고 앱을 처음 여는 사람이
//      22초를 기다린다
//   ⒞ 두드려서 **못 닿아도** `.catch(() => {})` 로 통째로 삼켰다. 주소가 죽었으면
//      (배포 이름이 바뀌었거나 옛 이름이 박혀 있으면) 14분마다 헛손질을 하고
//      **서버는 그대로 잠드는데 아무 줄에도 안 남는다**
//
// 고친 꼴 — ⒜ 는 **Render 가 주는 주소를 받아** 사람 손을 안 거치게 했고,
// ⒝ 는 배포판에서 까닭과 고칠 자리까지 말하게 했고, ⒞ 는 **잇달아 못 닿은 횟수**를
// 세어 세 번(42분)에 말하게 했다(되살아난 것도 말한다).
//
// 되돌려: `--되돌려` 가 글의 `RENDER_EXTERNAL_URL` 을 지워 읽는다 → ⒜ 가 운다.
console.log('\n── ⑦ 안 도는데 아무 말도 없는가 ──');
{
  const fs2 = require('fs');
  const path2 = require('path');
  const 되돌려2 = process.argv.includes('--되돌려');
  const SRC2 = path2.join(__dirname, '..', 'src', 'utils', 'keepWarm.js');
  let 글2 = fs2.readFileSync(SRC2, 'utf8');
  if (되돌려2) 글2 = 글2.replace(/RENDER_EXTERNAL_URL/g, '옛_없는_이름');
  const 코드2 = 글2.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[ \t]*\/\/.*$/gm, ' ');

  // ⒜ 주소를 **값으로** 받아 본다 — 글만 보고 통과시키지 않는다
  const 켜기 = (환경) => {
    for (const k of ['BACKEND_URL', 'FRONTEND_URL', 'RENDER_EXTERNAL_URL', 'RENDER_EXTERNAL_HOSTNAME']) {
      delete process.env[k];
    }
    Object.assign(process.env, 환경);
    return warm.target();
  };
  const 되돌림 = {};
  for (const k of ['BACKEND_URL', 'FRONTEND_URL', 'RENDER_EXTERNAL_URL', 'RENDER_EXTERNAL_HOSTNAME']) {
    되돌림[k] = process.env[k];
  }

  // ★ **글로도 못을 박는다** (2026-12-01 · 정석) — 아래 다섯은 `warm.target()` 을
  // **값으로** 부른다. 그런데 `require` 가 이미 올라와 있어 `--되돌려` 가 글을 바꿔도
  // **함수는 그대로 돈다** — 즉 그 다섯은 되돌려로 안 울고 **거짓 안심**을 준다.
  // 그래서 글에도 한 줄 박는다. 이 줄이 되돌려에서 우는 그 줄이다
  ok('★ `target()` 이 `RENDER_EXTERNAL_URL` 을 읽는다 (글로도 못을 박는다)',
    /RENDER_EXTERNAL_URL/.test(코드2) && /RENDER_EXTERNAL_HOSTNAME/.test(코드2), true);

  ok('★ `BACKEND_URL` 이 빠져도 Render 가 준 주소로 돈다',
    켜기({ RENDER_EXTERNAL_URL: 'https://steel-body.onrender.com' }),
    'https://steel-body.onrender.com/api/health');
  ok('  이름만 줘도 받는다 (`RENDER_EXTERNAL_HOSTNAME`)',
    켜기({ RENDER_EXTERNAL_HOSTNAME: 'steel-body.onrender.com' }),
    'https://steel-body.onrender.com/api/health');
  ok('★ 사람이 적은 것이 Render 것을 **이긴다** (일부러 딴 데를 두드리는 자리를 안 빼앗는다)',
    켜기({ BACKEND_URL: 'https://other.example', RENDER_EXTERNAL_URL: 'https://steel-body.onrender.com' }),
    'https://other.example/api/health');
  ok('  셋 다 없으면 그대로 null (내 컴퓨터)', 켜기({}), null);
  ok('  localhost 는 여전히 안 두드린다', 켜기({ BACKEND_URL: 'http://localhost:4000' }), null);

  for (const [k, v] of Object.entries(되돌림)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }

  // ⒝ 배포판과 내 컴퓨터를 가르는가
  ok('★ 배포판에서 주소가 없으면 **따로** 말한다 (`RENDER` 를 본다)',
    /process\.env\.RENDER\b/.test(코드2) && /배포판인데 깨워둘 주소를 못 찾았다/.test(글2), true);
  ok('  그 줄이 `console.error` 로 나간다 (로그에서 눈에 걸리게)',
    /console\.error\([^)]*배포판인데/.test(글2), true);

  // ⒞ 못 닿는 것을 세어 말하는가
  ok('★ 못 닿는 것을 **삼키지 않는다** (`.catch(() => {})` 가 없다)',
    !/ping\(url\)\.catch\(\(\)\s*=>\s*\{\s*\}\)/.test(코드2), true);
  ok('★ 잇달아 못 닿은 횟수를 센다', /못닿음\s*\+=\s*1/.test(코드2), true);
  ok('  세 번에 말한다 (한두 번은 흔하다 — 말하지 않는다)', /못닿음 === 3/.test(코드2), true);
  ok('  되살아난 것도 말한다 (안 말하면 아직 끊긴 줄 안다)', /다시 닿는다/.test(글2), true);
}

console.log(bad === 0 ? '모두 통과' : bad + '곳 어긋남');
process.exit(bad === 0 ? 0 : 1);
