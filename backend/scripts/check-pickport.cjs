// ── **빈 포트를 「안 답하면 빈 것」으로 고르지 않는가** ── (2026-11-30 · 벼림 · 정석 넘김)
//
//   npm run pickport   (backend/ · `npm run check` 에도 들어 있다)
//
// ── 왜 생겼나 ──
//
// 서버를 띄우는 자들이 빈 포트를 이렇게 골랐다 —
//
//     try { await fetch(`http://127.0.0.1:${p}/api/health`, …); } catch { return p; }
//
// 즉 **「`/api/health` 가 안 답하면 빈 포트」**다. 그런데 **우리 앱이 아닌 것이 쓰는
// 포트**는 그 물음에 안 답한다 — 그래서 **빈 줄 알고 집는다.** 11/30 에 정석이 그 꼴로
// 5040 에서 `EADDRINUSE` 를 받아 **「서버가 안 떴다」는 거짓 FAIL** 을 봤고, 재다가
// 제 버릇을 잡아 넘겨줬다. 그 손은 **다섯 자에 복붙**돼 있었다.
//
// 거짓 FAIL 은 **그 자를 아무도 안 보게 만든다**(11/11 에 창 셋이 셋 다 밟았다).
// 특히 내일(12/1) 라이브 전수에서 `npm run apis` 가 그렇게 울면 시간을 잃는다.
//
// **묶어 보는 것이 답이다** — 그 포트에 실제로 `listen` 해보고, 되면 놓고 그 수를
// 준다. 그리고 **한 자리에 둔다**(`scripts/_pickport.cjs`) — 다섯 곳에 복붙하면
// 반드시 어긋난다. 이 자는 그 둘을 지킨다.
//
// 되돌려-FAIL: `--되돌려` 를 주면 한 자가 **옛 꼴을 다시 들고 있는** 판으로 읽는다
// (글자를 바꿔 먹인다 — 파일은 안 건드린다) → ①② 가 FAIL 로 울어야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const 되돌려 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
if (되돌려) console.log('── 되돌려: 한 자가 **옛 꼴**(안 답하면 빈 것)을 다시 들고 있는 판으로 읽는다 — 아래에 FAIL 이 있어야 한다 ──');

// ── 서버를 띄우는 자를 **찾아서** 본다 ── (줄에 적어두면 잊을 자리가 생긴다)
const 띄우는자 = fs.readdirSync(DIR)
  .filter((f) => /^check-.*\.cjs$/.test(f))
  // **나 자신은 세지 않는다** — 아래 `--되돌려` 미끼가 옛 꼴 글자를 들고 있어서,
  // 처음 돌릴 때 **나를 집어 FAIL** 했다(거짓이다). 과녁은 **진짜로 띄우는 자**다
  .filter((f) => f !== path.basename(__filename))
  .filter((f) => {
    const 글 = fs.readFileSync(path.join(DIR, f), 'utf8');
    // 포트를 골라 서버를 띄우는 자리 — 포트를 **고르는** 손이 있는 것만
    return /pickPort|묶어고르기/.test(글);
  })
  .sort();

console.log('── 포트를 고르는 자 ──');
ok('모집단 — 포트를 고르는 자를 찾았다', 띄우는자.length > 0, true);
console.log('       ' + 띄우는자.join(' '));

// ── ① 옛 꼴(안 답하면 빈 것)이 남아 있지 않은가 ───────────────────────────
console.log('\n── ① 「안 답하면 빈 것」으로 고르지 않는가 ──');
const 옛꼴 = [];
for (const f of 띄우는자) {
  let 글 = fs.readFileSync(path.join(DIR, f), 'utf8');
  if (되돌려 && f === 띄우는자[0]) {
    글 += '\nasync function pickPort() {\n  for (let p = 4780; p <= 4800; p += 1) {\n'
      + '    try { await fetch(`http://127.0.0.1:${p}/api/health`, { signal: AbortSignal.timeout(400) }); } catch { return p; }\n'
      + '  }\n  return 0;\n}\n';
  }
  // 포트를 **고르는 고리 안에서** `/api/health` 를 묻는 꼴
  if (/for \(let p =[\s\S]{0,200}?fetch\(`http:\/\/127\.0\.0\.1:\$\{p\}\/api\/health`/.test(글)) 옛꼴.push(f);
}
ok('★ 「안 답하면 빈 것」으로 고르는 자가 없다', 옛꼴, []);
if (옛꼴.length) {
  console.log('       → 우리 앱이 아닌 것이 쓰는 포트를 **빈 줄 알고 집는다.**');
  console.log('         `scripts/_pickport.cjs` 의 `묶어고르기` 를 쓰세요');
}

// ── ② 공용 손을 쓰는가 (복붙이 다시 생기지 않게) ──────────────────────────
console.log('\n── ② 한 자리에서 오는가 ──');
const 공용 = path.join(DIR, '_pickport.cjs');
ok('공용 손이 있다', fs.existsSync(공용), true);
const 안쓰는자 = [];
for (const f of 띄우는자) {
  let 글 = fs.readFileSync(path.join(DIR, f), 'utf8');
  if (되돌려 && f === 띄우는자[0]) 글 = 글.replace(/_pickport/g, '옛꼴');
  if (!/_pickport/.test(글)) 안쓰는자.push(f);
}
ok('★ 포트를 고르는 자가 **전부** 그 손을 쓴다', 안쓰는자, []);

// ── ③ 그 손이 진짜로 묶어 보는가 ──────────────────────────────────────────
//
//   글자만 보면 「공용 손을 쓴다」로 통과하면서 그 손이 **옛 꼴**일 수 있다.
//   진짜로 불러 **쓰고 있는 포트를 비켜 가는지** 받는다
console.log('\n── ③ 그 손이 진짜로 묶어 보는가 ──');
const { 묶어고르기 } = require('./_pickport.cjs');
const net = require('net');
(async () => {
  const 가짜 = net.createServer();
  // **`/api/health` 에 답하지 않는 것**을 하나 띄운다 — 옛 꼴이 빈 줄 알고 집던 그것이다
  const 잡은포트 = await new Promise((r) => {
    const 다음 = (p) => {
      가짜.once('error', () => 다음(p + 1));
      가짜.once('listening', () => r(p));
      가짜.listen(p, '0.0.0.0');
    };
    다음(4890);
  });
  const 고른것 = await 묶어고르기(잡은포트, 잡은포트 + 10);
  ok('★ 쓰고 있는 포트를 **비켜 간다**', 고른것 !== 잡은포트 && 고른것 > 0, true);
  console.log('       남이 쓰는 포트 ' + 잡은포트 + ' → 고른 것 ' + 고른것);
  // 놓은 뒤에는 그 포트를 **다시 고를 수 있어야** 한다
  await new Promise((r) => 가짜.close(r));
  const 다시 = await 묶어고르기(잡은포트, 잡은포트 + 10);
  ok('  놓은 뒤에는 그 포트를 고른다 (쓸 수 있는 것을 피하지 않는다)', 다시, 잡은포트);

  console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
  process.exit(bad === 0 ? 0 : 1);
})();
