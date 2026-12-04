// **포트를 쓰는 자들을 하나씩 돌린다 — 앞이 터져도 뒤가 돈다** (2026-12-04 · 벼림)
//
//   npm run apis            (`backend/package.json` 의 `apis` 줄이 이 자를 부른다)
//
// ── 왜 세우나 ──
//
// `apis` 는 자 **열한 개**를 `&&` **열 개로 이어 붙인 한 줄**이었다. 그 꼴은
// **앞이 하나 터지면 뒤 열 개가 조용히 안 돈다.** 그리고 화면에는 **터진 자 하나의
// 글만** 남으니, 안 돈 열 개는 「통과도 FAIL 도 아닌 채」 사라진다.
//
// ★ 이 집은 이 사고를 **이미 한 번 치렀다.** `run-checks.cjs:145` 가 그 자리에
// 적어 뒀다 — 「옛 `&&` 줄에서는 이 자리에서 뒤가 조용히 사라졌다」. 그래서 묶음은
// `&&` 를 버리고 `spawnSync` 로 **하나씩** 돌리며 터진 자 이름을 찍는다.
// **그런데 「따로 도는 길」은 안 고쳤다** — 10/28 사고의 꼴이 `apis` 에 남아 있었다
// (근호가 12/4 에 짚었다).
//
// 그 자들이 지키는 것이 **사람 폰에서만 터지는 사고**다(`check-assets` 의 머리글 ·
// 11/11 서비스워커 사고). 안 도는 것이 가장 비싼 자리다.
//
// ── 어떻게 하나 ──
//
// ⑴ 돌릴 자 이름을 **인자로 받는다.** 이 파일 안에 목록을 **베끼지 않는다** —
//    베끼면 `package.json` 과 두 벌이 되고, 두 곳에 적힌 값은 반드시 어긋난다
//    (12/4 에 `check-cssvar`·`check-suitepair` 가 그 꼴로 걸렸다). 이름이 한 곳에
//    남아 있어야 `check-suitepair` 의 「SKIP ↔ apis」 짝도 그대로 선다
// ⑵ **하나씩** 돌린다(`spawnSync`). 포트를 쓰므로 나란히 돌리지 않는다
// ⑶ 하나가 FAIL 하거나 **터져도 멈추지 않는다.** 다 돌린 뒤 **무엇이 FAIL 하고
//    무엇이 터졌는지**를 한 상자에 적는다
// ⑷ 하나라도 FAIL·터짐이면 **exit 1**
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const 자리 = __dirname;
const 이름들 = process.argv.slice(2).filter((a) => /^check-[A-Za-z0-9_-]+\.cjs$/.test(a));

// ★ **모집단이 없으면 그것이 실패다.** 0개를 조용히 통과로 내면 「다 돌았다」가 되고,
// 그 말이 가장 비싸다 (`run-checks.cjs` 의 「자를 하나도 못 찾았으면 그것이 실패다」)
if (이름들.length === 0) {
  console.error('✗ 돌릴 자를 하나도 안 받았다 — `apis` 줄이 이름을 넘기는지 보라');
  console.error('   쓰는 꼴: node scripts/run-apis.cjs check-odd-api.cjs check-shield.cjs …');
  process.exit(1);
}

const 없는것 = 이름들.filter((f) => !fs.existsSync(path.join(자리, f)));
if (없는것.length) {
  console.error('✗ 파일로 없는 자가 있다 — ' + 없는것.join(' '));
  process.exit(1);
}

const 통과 = [];
const 실패 = [];
const 터진것 = [];

for (const f of 이름들) {
  console.log('\n'.padEnd(1) + '━'.repeat(62));
  console.log('▶ ' + f);
  console.log('━'.repeat(62));
  const r = spawnSync(process.execPath, [path.join(자리, f)], { stdio: 'inherit' });
  // `status === null` 이면 **신호로 죽거나 못 띄운** 것이다 — 「FAIL」과 갈라 적는다.
  // ★ **던져서 죽은 것(`TypeError` 따위)은 여기 안 온다** — node 가 나간 값 1 로
  // 끝내므로 아래 FAIL 로 센다. 어느 쪽이든 **뒤 자들은 계속 돈다**(그게 이 자의 뜻이고,
  // 옛 `&&` 줄에서는 바로 거기서 뒤가 조용히 사라졌다)
  if (r.error || r.status === null) 터진것.push(f + (r.error ? ' (' + r.error.message + ')' : ' (신호로 죽었다)'));
  else if (r.status === 0) 통과.push(f);
  else 실패.push(f + ' (나간 값 ' + r.status + ')');
}

const 줄 = '─'.repeat(62);
console.log('\n' + 줄);
console.log('★ 모집단 — 받은 자 ' + 이름들.length + '개를 **하나씩** 돌렸다 (`&&` 로 잇지 않는다)');
console.log('돌린 자 ' + 이름들.length + ' · 통과 ' + 통과.length
  + ' · FAIL ' + 실패.length + ' · **터진 것** ' + 터진것.length);
for (const f of 실패) console.log('  FAIL  ' + f);
for (const f of 터진것) console.log('  터짐  ' + f);
console.log(줄);
console.log(실패.length + 터진것.length === 0 ? '모두 통과' : '위의 것을 보라 — 뒤 자들도 다 돌았다');
// ★ **제 일을 했는지 수로 말한다** (12/4 · 근호 권고 ⑴).
// 돌린 수가 받은 수와 다르면 — 거르개나 `break` 가 끼어 조용히 덜 돈 것이다.
// (빈 몸통 꼴은 이 줄로 **안 닫힌다** — 빈 파일에는 이 수를 말할 코드가 없다.
//  그것은 `check-suitepair` 가 **이 자를 진짜로 돌려 봐서** 잡는다)
//
// ★ 이 두 줄을 `node -e` 로 적다가 **껍데기가 백틱 안을 명령으로 삼켰다**(12/4).
// 낱말이 조용히 사라진 채 커밋될 뻔했다 — `shell-eats-backslash` 의 백틱 꼴이다.
// 글은 **파일로 써서** 넣는다.
const 돈수 = 통과.length + 실패.length + 터진것.length;
if (돈수 !== 이름들.length) {
  console.log('✗ 받은 ' + 이름들.length + '개 중 ' + 돈수 + '개만 돌았다 — 조용히 덜 돈 것이다');
  process.exit(1);
}
process.exit(실패.length + 터진것.length === 0 ? 0 : 1);
