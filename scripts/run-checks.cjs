// **검사를 다 돌리고, 무엇이 어떻게 끝났는지 적는다** (2026-10-28).
//
//   node ../scripts/run-checks.cjs      (`npm run check` 가 이것을 부른다)
//
// ── 왜 이것이 생겼나 ──
//
// `npm run check` 는 검사 예순한 개를 `&&` 로 이어 붙인 **한 줄**이었다. 그 모양의
// 값은 「틀리면 바로 멈춘다」인데, 대가가 크다 —
//
//   · **중간의 검사가 터지면 그 뒤가 아예 안 돈다.** 10/27 ⑨ 에서 열일곱이 그렇게
//     사라졌고, **10/28 에 내가 또 밟았다**(점검 사유에 이름을 주자 `check-maint` 가
//     `ReferenceError` 로 죽었다). 그때 `FAIL` 은 **0 이었다** — 나는 그것을 통과로
//     읽고 커밋했다. 줄 수가 3,477 → 3,376 으로 줄어 있었던 것이 유일한 흔적이다
//   · **새 검사를 그 줄에 적는 것을 잊으면** 그 검사는 영영 안 돈다
//
// ── 그래서 이렇게 한다 ──
//
//   1. `scripts/check-*.cjs` 를 **찾아서** 돈다 — 줄에 적는 것을 잊을 자리가 없다
//   2. **하나가 죽어도 멈추지 않는다.** 다 돌린 뒤 **무엇이 FAIL 하고 무엇이
//      터졌는지**를 한 상자에 적는다. 「FAIL 0」인데 터진 것이 있으면 그것이 보인다
//   3. 하나라도 FAIL 하거나 터지면 **exit 1**
//
// 차례는 **이름 차례**다. 검사들은 서로를 안 쓰므로(각자 제 자료를 읽는다) 차례에
// 뜻이 없다 — 예전 줄의 차례를 흉내 내려고 목록을 또 들고 있지 않는다.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DIR = path.join(process.cwd(), 'scripts');

// **일부러 안 도는 것은 까닭과 함께 적는다.** 여기 적힌 것만 건너뛴다
const SKIP = {
  // **`check-web.cjs` 는 건너뛰지 않는다** — 옛 `&&` 줄에 들어 있던 검사다.
  // 지은 것(dist)을 읽으므로 **`npm run build` 를 먼저** 해야 통과한다. 그것이
  // 10/27 에 세운 자고(「반드시 `npm run build`」), 건너뛰면 그 자가 사라진다.
  'check-odd-api.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run odd`)',
  'check-shield.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run shield`)',
  'check-cardio-api.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run cardioapi`)',
  'check-admin-api.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run adminapi`)',
  'check-assets.cjs': '**진짜 서버를 띄운다** · `frontend/dist` 를 본다 — 따로 돌린다 (`npm run assets`)',
  'check-routinerow.cjs': '**진짜 서버를 띄운다** · 포트를 쓴다 — 따로 돌린다 (`npm run routinerow`)',
  'check-loginblock.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run loginblock`)',
  'check-socialblock.cjs': '**진짜 서버를 띄운다** · 제공자를 가짜로 끼운다 — 따로 돌린다 (`npm run socialblock`)',
  'check-csrfhttp.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run csrfhttp`)',
  // 2026-12-03 · 정석 — 비밀번호 해시 이사가 **사람을 막지 않는가**. 진짜 HTTP 로
  // 깔아야 「옛 `$2…` 해시를 들고 있는 사람이 실제로 로그인되는가」를 볼 수 있다
  'check-pwmigrate.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run pwmigrate`)',
  // 2026-12-01 · 정석 — 이 자는 **포트 4323 에 배포판 꼴로 서버를 띄운다.** 넣기 전에는
  // `npm run check` 에서도 돌고 `npm run apis` 에서도 돌아 **두 번** 떴다.
  // 아래 `따로도는것` 에 걸리므로 묶음 끝에서 「안 돌았다」고 이름이 찍힌다 —
  // 조용히 빠지는 것이 아니다 (10/28 에 `check-admin-api` 가 그렇게 날마다 안 돌았다)
  'check-ratestatic.cjs': '**진짜 서버를 띄운다** — 포트를 쓰므로 따로 돌린다 (`npm run ratestatic`)',
};

// ── ★ **여기 적힌 것을 아무도 안 돌리면 자가 아니다** ── (2026-11-30 · 정석)
//
// 11/30 에 「막힌 계정이 로그인으로 들어온다」를 잡고 보니, 그 자리를 보던
// `check-admin-api` 는 **이 표에 있어서 날마다 안 돌았다.** 자가 있는데도 결함이
// 살아남은 까닭이 그것이다 — 건너뛴 자는 **누군가 기억해서 손으로 돌려야** 한다.
// 그래서 **한 줄로 다 돌리는 길**을 둔다: `npm run apis` (backend/package.json).
// 포트를 쓰므로 묶음에 넣지는 않는다 — 창 셋이 한 트리를 쓴다.
// ★ **이 식에 안 걸리면 그 자는 조용히 빠진다** (2026-12-01 · 정석).
// `check-ratestatic` 을 SKIP 에 넣자마자 이 식에 안 걸렸다 — 10/28 에
// `check-admin-api` 가 날마다 안 돌던 그 꼴이 **그 자리에서 다시 났다.**
// 이름을 하나 더 적는 길은 또 잊는다. 그래서 **SKIP 에 든 것은 전부 「따로 돈다」**로
// 본다 — SKIP 에 넣는 까닭이 애초에 「따로 돌린다」다. 늘어나도 이 줄은 안 고친다.
const 따로도는것 = Object.keys(SKIP);

const files = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((f) => /^check-.*\.cjs$/.test(f)).sort()
  : [];

// ── ★ **자를 하나도 못 찾았으면 그것이 실패다** ── (2026-11-17 · 정석)
//
// `DIR` 은 `cwd/scripts` 다. 자는 `backend/scripts`(57) · `frontend/scripts`(121)
// 에 있고, `npm run check` 는 그 두 곳에서 `../scripts/run-checks.cjs` 를 부른다.
// 그런데 **저장소 뿌리에서 `node scripts/run-checks.cjs` 를 그냥 돌리면**
// `C:/hgh/scripts` 에는 `check-*.cjs` 가 없다 — 돌린 검사 0개, FAIL 0, 터진 것 0,
// 그리고 **「모두 통과」 · exit 0** 이다. 11/17 에 내가 그렇게 한 바퀴 돌았다.
//
// 이 파일이 10/28 에 생긴 까닭이 **바로 그 꼴**이다(「FAIL 은 0 이었다 — 나는
// 그것을 통과로 읽고 커밋했다」). 돌 것이 없는 것과 돌려서 다 통과한 것은
// 다른 일이고, **말이 같으면 안 된다.**
if (files.length === 0) {
  console.log('');
  console.log('─'.repeat(58));
  console.log('**자를 하나도 못 찾았다** — ' + DIR);
  console.log('  이것은 통과가 아니다. 자는 `backend/scripts` · `frontend/scripts` 에 있다 —');
  console.log('  그 두 곳에서 `npm run check` 로 돌리세요(뿌리에서 돌리면 돌 것이 없다).');
  console.log('─'.repeat(58));
  process.exit(1);
}

const ran = [];
const failed = [];
const crashed = [];
const skipped = [];
// ★ 자가 FAIL 을 찍고도 0 으로 끝난 것 — **통과로 세지 않는다** (12/02 · 맵시)
const 거짓통과 = [];

for (const f of files) {
  if (SKIP[f]) { skipped.push(f); continue; }
  const r = spawnSync(process.execPath, [path.join('scripts', f)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out);
  ran.push(f);
  // ── ★ **0 으로 끝났다고 묻지 않으면, FAIL 을 찍고도 통과로 센다** ──
  //     (2026-12-02 · 맵시 · 정석이 `probe-live` 에서 찾은 꼴의 화면 쪽 대응)
  //
  // 정석이 **「429 로 두드려 보지도 못한 길」을 전수 통과로 세던 셈**을 찾았다
  // (`판.length - FAIL.length`). 여기 셈도 뺄셈이다 — `ran - failed - crashed`.
  // 뺄셈은 **셋 중 어디에도 안 들어간 것을 조용히 통과로 돌린다.**
  //
  // 그 자리가 실제로 하나 있다: **자가 `FAIL` 을 찍고도 `exit 0` 으로 끝나는 꼴.**
  // 자가 제 `bad` 를 세고 `process.exitCode` 를 안 걸면 그렇게 된다 — 이 집 자 230개가
  // 그 손을 **각자** 적는다. 그때 묶음은 **「통과」라고 적고 사람은 FAIL 글자를 지나친다**
  // (출력이 2천 줄이다). 지금은 그런 자가 0개인데, **없다는 것과 안 본다는 것은 다르다.**
  if (r.status === 0) {
    if (/^FAIL/m.test(out)) 거짓통과.push(f);
    continue;
  }
  // **FAIL 로 끝난 것과 터진 것을 가른다** — 터진 것은 그 검사가 아무것도 안 본 것이다
  if (/^FAIL/m.test(out)) failed.push(f);
  else crashed.push(f);
}

const line = '─'.repeat(58);
console.log('');
console.log(line);
console.log('돌린 검사 ' + ran.length + '개 · 통과 '
  + (ran.length - failed.length - crashed.length - 거짓통과.length)
  + ' · FAIL ' + failed.length + ' · **터진 것** ' + crashed.length
  + (거짓통과.length ? ' · **FAIL 을 찍고 0 으로 끝난 것** ' + 거짓통과.length : '')
  + ' · 건너뜀 ' + skipped.length);
if (거짓통과.length) {
  console.log('  거짓 통과: ' + 거짓통과.join(' '));
  console.log('          ↑ **그 자는 FAIL 을 찍고도 `exit 0` 으로 끝났다.** 자 안에서');
  console.log('            `process.exitCode = bad === 0 ? 0 : 1` 를 빠뜨린 것이다 —');
  console.log('            안 세면 묶음이 그 자를 **통과로 적는다**');
}
if (failed.length) console.log('  FAIL  : ' + failed.join(' '));
if (crashed.length) {
  console.log('  터졌다: ' + crashed.join(' '));
  console.log('          ↑ **그 검사는 아무것도 안 봤다.** 고침이 검사를 깨뜨린 것이다 —');
  console.log('            옛 `&&` 줄에서는 이 자리에서 뒤가 조용히 사라졌다');
}
for (const f of skipped) console.log('  건너뜀: ' + f + ' — ' + SKIP[f]);
// 건너뛴 것을 **잊지 않게 한 줄로 말해준다** (위 「아무도 안 돌리면 자가 아니다」)
const 안돈것 = skipped.filter((f) => 따로도는것.includes(f));
if (안돈것.length) {
  console.log('  ★ 서버를 띄우는 자 ' + 안돈것.length + '개는 **안 돌았다** — `npm run apis` 로 한 번에 돌린다');
}
// ── ★ **「`scripts` 에 이름이 없다」를 「안 돈다」로 읽은 날** ── (2026-12-04 · 정석)
//
// 머리글 ⑴ 이 「**찾아서** 돈다 — 줄에 적는 것을 잊을 자리가 없다」라고 적어 뒀는데,
// **같은 날 창 둘이 그 글을 안 읽고 같은 비약을 했다.** 근호가 두 `package.json` 의
// `scripts` 글만 읽어 「낱개 이름이 없는 자 23개」를 셌고 — 그 수는 **맞다** — 거기서
// 「998칸이 아무도 안 보는 자리에 서 있다」로 읽었다. 정석도 그 판정을 받아 「등록이
// 빠졌다」로 한 바퀴 돌았다.
//
// **사실은 23개 전부 날마다 돌고 있었다.** 재서 닫은 수 —
//
//     backend   자 95개 = 돌린 84 + 건너뜀 11   · 빠짐 0
//     frontend  자 140개 = 돌린 140 + 건너뜀 0  · 빠짐 0
//
// 머리글은 **그 자리를 지나는 사람이 안 읽는다.** 그래서 글을 더 쓰지 않고 **수를
// 판에 찍는다** — 둘 다 이 수를 못 봐서 비약했다. `scripts` 에 낱개 이름이 없는 자가
// 몇인지가 **매 바퀴 눈에 들어오면** 「그래도 돌았다」가 같이 보인다.
//
// ★ 0건이어도 찍는다. 수가 사라지면 다음 사람이 또 `package.json` 부터 센다.
{
  let 낱개없음 = null;
  try {
    const pj = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
    const 줄들 = Object.values(pj.scripts || {}).join(' \u0000 ');
    // ★ 제 이름은 안 센다 — `run-checks.cjs` 는 묶음 자신이다
    낱개없음 = ran.filter((f) => f !== 'run-checks.cjs' && !줄들.includes(f));
  } catch { /* 못 읽으면 수를 **지어내지 않는다** — 아래가 「못 셌다」로 적는다 */ }
  if (낱개없음 == null) {
    console.log('  ★ `package.json` 을 못 읽어 **낱개 이름 수를 못 셌다** (0 이 아니다)');
  } else {
    console.log('  ★ 돌린 ' + ran.length + '개 중 `package.json` 에 **낱개 이름이 없는 자 '
      + 낱개없음.length + '개** — 그래도 **돌았다**(이 자는 폴더를 찾아서 돈다)');
    console.log('        「`scripts` 에 이름이 없다」는 **「안 돈다」가 아니다.** 낱개 이름은'
      + ' 손으로 하나만 돌릴 때의 **편함**이고,');
    console.log('        돌림의 조건이 아니다 — 등록을 더해도 덮개는 **0** 늘어난다'
      + ' (12/4 에 창 둘이 여기서 틀렸다)');
  }
}
console.log(line);

// ★ 거짓 통과도 **실패로 센다** — 세지 않으면 묶음이 0 으로 끝나고, 위에 적은 줄은
// 2천 줄 출력 속 한 줄이 된다(사람은 맨 끝의 「모두 통과」만 읽는다)
const bad = failed.length + crashed.length + 거짓통과.length;
console.log(bad === 0 ? '모두 통과' : bad + '개 검사가 통과하지 못했다');
process.exit(bad === 0 ? 0 : 1);
