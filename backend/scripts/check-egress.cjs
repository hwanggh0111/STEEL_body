// ── **전송 축을 지키는 자** ── (2026-12-03 · 벼림 · 근호 측정에서 왔다)
//
// 이 앱의 DB 는 Postgres 안의 **덩이 하나**라(`src/storage.js`) 한 줄을 적어도
// **전체가 다시 나간다.** Neon 무료판은 전송 **5GB/월**을 쓰면 「셋 다 제한되고
// **컴퓨트가 정지**」 — 연결이 막혀 **읽기조차 안 된다.** 요금이 아니라 앱이 멈춘다.
//
// ★ 그런데 **그 축을 보는 자가 하나도 없었다.** `check-dbceiling` 은 **램**만 본다.
// 그래서 12/3 에 `utils/dbCeiling.js` 에 `전송재기` 를 세우고, 이 자가 그것을 지킨다.
//
// 되돌려: `--되돌려` 를 주면 **「못 쟀을 때 0 으로 적는」 옛 꼴**로 돌린다 → FAIL 이 보여야 한다
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');

// 진짜 기록은 건드리지 않는다 — 제 임시 DB 로 돈다 (자리는 저장소 **밖**이다)
const TMP_DB = require('./_tmpdb.cjs').임시길('egress');
process.env.DB_FILE = TMP_DB;
process.env.DATABASE_URL = '';
fs.writeFileSync(TMP_DB, JSON.stringify({ users: [], _nextId: {} }), 'utf-8');
const db = require('../src/db');
// ★ 치우는 손은 `db.js` **뒤에** 건다 — 앞에 걸면 db 의 나가는 손이 지운 파일을 되살린다
require('./_tmpdb.cjs')(TMP_DB);

const 자 = require('../src/utils/dbCeiling');
const 되돌림 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

// 되돌림: 「못 쟀으면 못 쟀다고 말한다」를 **0 으로 적는 옛 꼴**로 바꿔 끼운다
const 전송재기 = 되돌림
  ? (들 = {}) => {
    const 바이트 = Number(들.덩이바이트) || 0;          // ← 못 쟀는데 0 으로 센다
    const r = 자.전송재기({ ...들, 덩이바이트: 바이트 || 1 });
    return { ...r, 등급: '안전', 덩이MB: 0, 달GB: 0, 쓴비율: 0, 모집단: r.모집단, 말: '전송 축 안전' };
  }
  : 자.전송재기;
if (되돌림) console.log('── 되돌려: 「못 쟀으면 0 으로 적는」 옛 꼴 — 아래에 FAIL 이 있어야 한다 ──');

console.log('── ★ 모집단이 살아 있다 ──');
// **0건은 통과가 아니다** — 자리와 선이 실제로 있는지부터 센다
ok('★ 모집단이 살아 있다 — 자가 보는 선 둘(전송GB · 컴퓨트CU시간)이 수로 있다',
  [typeof 자.전송선GB, typeof 자.컴퓨트선CU시간, 자.전송선GB, 자.컴퓨트선CU시간],
  ['number', 'number', 5, 100]);
ok('  손 둘이 있다 (덩이바이트 · 전송재기)',
  [typeof 자.덩이바이트, typeof 자.전송재기], ['function', 'function']);

console.log('');
console.log('── ★ 못 쟀을 때 0 으로 적지 않는다 (이 자의 본체) ──');
// 「0건」과 「못 봤다」는 다른 말이다 — 0 으로 적으면 **영영 조용하다**
for (const [이름, 값] of [['없음(undefined)', undefined], ['0', 0], ['글자', 'x'], ['null', null]]) {
  const r = 전송재기({ 덩이바이트: 값 });
  ok(`★ 덩이 ${이름} → 「못쟀다」로 떨어진다`, r.등급, '못쟀다');
  ok(`  그때 달GB 는 수가 아니라 null 이다 (${이름})`, r.달GB, null);
}

console.log('');
console.log('── 잰 값이 있으면 수를 말한다 ──');
// 지금 라이브 어림(덩이 0.17MB) · 핑 14분 · 창 24시간 → 바닥 비용
const 지금 = 전송재기({ 덩이바이트: 0.17 * 1048576, 핑간격분: 14, 창시간: 24 });
ok('덩이 0.17MB · 핑 14분 · 창 24시간 → 등급', 지금.등급, '안전');
ok('  하루 핑 횟수 (24*60/14 를 둥글린 값)', 지금.하루핑, 103);
ok('  달 깨어남 횟수', 지금.달읽기, 3090);
ok('  ★ 모집단 줄이 글자로 선다', /모집단/.test(지금.모집단) && /0.17/.test(지금.모집단), true);
ok('  창을 안 주면 24시간 상한으로 셌다고 적는다',
  /KEEP_WARM_HOURS/.test(전송재기({ 덩이바이트: 1048576 }).모집단), true);

console.log('');
console.log('── ★ 덩이가 커지면 벽에 닿는다 (근호가 깔아 본 수) ──');
// 운동 1만 줄이면 덩이 ≈2.67MB — **사람 0명으로** 선을 넘는다
const 만줄 = 전송재기({ 덩이바이트: 2.67 * 1048576, 핑간격분: 14, 창시간: 24 });
ok('★ 덩이 2.67MB(운동 1만 줄) → 등급이 「벽」이다', 만줄.등급, '벽');
ok('  그 수가 5GB 를 넘는다', 만줄.달GB > 5, true);
ok('  말에 「컴퓨트를 정지」가 적힌다 (요금이 아니라 멈춤이다)', /정지/.test(만줄.말), true);
const 삼천 = 전송재기({ 덩이바이트: 0.8 * 1048576, 핑간격분: 14, 창시간: 24 });
ok('덩이 0.80MB(3천 줄) → 등급이 「주의」 이상이다', ['주의', '위험', '벽'].includes(삼천.등급), true);

console.log('');
console.log('── 창을 좁히면 수가 비례해 줄어든다 ──');
const 좁은창 = 전송재기({ 덩이바이트: 2.67 * 1048576, 핑간격분: 14, 창시간: 12 });
ok('창 24→12 시간이면 달GB 가 절반쯤이다',
  Math.abs(좁은창.달GB - 만줄.달GB / 2) < 0.2, true);

console.log('');
console.log('── 덩이를 실제로 잰다 (빈 판) ──');
const 빈바이트 = 자.덩이바이트(db);
ok('빈 판의 덩이도 **수로** 온다 (0 보다 크다)', typeof 빈바이트 === 'number' && 빈바이트 > 0, true);
ok('  옛 판(손이 없는 db)은 null 로 말한다 — 0 이 아니다', 자.덩이바이트({}), null);

console.log('');
console.log('── 어림 손 (화면이 쓰는 쪽) ──');
// 화면은 **글자로 만들지 않는** 쪽을 쓴다 — 잰 값을 쓰면 그것이 걱정하던 그 비용이 된다
ok('줄 0 이어도 덩이는 0 이 아니다 (틀이 있다 — 재서 1,316B)', 자.덩이어림바이트(0), 1316);
ok('★ 줄 1000개면 어림이 잰 값(282,155B)과 1% 안쪽이다',
  Math.abs(자.덩이어림바이트(1000) - 282155) / 282155 < 0.01, true);
ok('  줄 수를 모르면 null 로 말한다 — 0 이 아니다',
  [자.덩이어림바이트(null), 자.덩이어림바이트(undefined), 자.덩이어림바이트('x'), 자.덩이어림바이트(-1)],
  [null, null, null, null]);
ok('  덩이 줄당 바이트는 램의 그것과 **다른 수**다 (195 가 아니다)',
  자.줄당덩이바이트 !== 자.줄당바이트, true);

console.log('');
console.log('── ★ 잰 값과 어림을 섞어 적지 않는다 ──');
// 섞어 적으면 다음 사람이 어림을 잰 값으로 읽는다
ok('잼을 안 주면 모집단에 「어림」이라 적는다',
  /어림/.test(전송재기({ 덩이바이트: 1048576 }).모집단), true);
ok("★ 잼: '잰값' 을 주면 「잰 값」이라 적는다",
  /잰 값/.test(전송재기({ 덩이바이트: 1048576, 잼: '잰값' }).모집단), true);

console.log('');
console.log(bad === 0 ? '전부 통과' : bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
