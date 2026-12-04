// 찾기에서 내 기록도 · 이름이 갈린 운동 (2026-11-12, 시안 1112 C · D) — `src/data/searchMine.js`
//
//   node scripts/check-searchmine.cjs
const esbuild = require('esbuild');
const fs = require('fs');

// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `searchMine` 을 **진짜로 돌려** 「찾기에 내 기록이 뜨는 자리」를 재는데
// **되돌려가 없었다.**
// 
// 지키는 선 — **몇 개까지만 보여준다 · 앞날 기록은 안 센다 · 이름이 없는 줄은 안 센다.**
// 상한이 무너지면 찾기 화면이 **내 기록으로 덮여** 찾으려던 운동이 안 보이고,
// 앞날을 세면 **아직 안 한 운동이 「최근에 한 것」**으로 뜬다.
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "보여주는 개수 상한을 없앤다 (2 → 9999)", 과녁: "var MINE_MAX = 2;", 바꿈: "var MINE_MAX = 9999;" },
  '2': { 이름: "앞날 기록도 센다", 과녁: "if (!date || today && date > today) continue;", 바꿈: "if (!date) continue;" },
  '3': { 이름: "이름이 없는 줄도 센다", 과녁: "if (!name) continue;", 바꿈: "if (false) continue;" },
};
const 독번호 = process.env.SEARCHMINE_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /searchMine/.test(entry)) {
    const 독 = 독들[독번호];
    const 글 = fs.readFileSync(out, 'utf-8');
    if (!글.includes(독.과녁)) {
      console.log('터졌다: 되돌림 과녁을 번들에서 못 찾았다 — ' + 독.이름);
      process.exit(1);
    }
    fs.writeFileSync(out, 글.replace(독.과녁, 독.바꿈), 'utf-8');
    console.log('※ 되돌림 ' + 독번호 + ' — ' + 독.이름 + ' (아래에 FAIL 이 있어야 한다)');
  }
  const m = require(process.cwd() + '/' + out);
  fs.unlinkSync(out);
  return m;
};
const { mineFor, MINE_MAX } = bundle('src/data/searchMine.js', '.sm1.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const TODAY = '2026-11-12';
const row = (exercise, weight, reps, extra = {}) => ({ exercise, weight, sets: 3, reps, ...extra });
const W = {
  '2026-10-01': [row('데드리프트', '120', 5), row('데드리프트', '120', 5), row('데드리프트', '120', 5)],
  '2026-10-14': [row('데드리프트', '140', 3)],
  '2026-11-03': [row('루마니안 데드리프트', '80', 10)],
  '2026-11-20': [row('데드리프트', '200', 1)],                       // 앞날
  '2026-11-08': [row('벤치프레스', '100', 3)],
  '2026-11-01': [row('벤치 프레스', '90', 5)],
  '2026-11-02': [row('벤치 프레스', '90', 5), row('벤치프레스', '95', 3)],
  '2026-11-05': [row('푸시업', '맨몸', 25)],
  '2026-11-06': [row('Push Up', '맨몸', 20)],
};
const m = (q) => mineFor(W, q, TODAY);

{
  const r = m('데드');
  ok('맞는 이름이 나온다', r.map((x) => x.name), ['데드리프트', '루마니안 데드리프트']);
  ok('  「일」은 날 수다 (한 날 세 줄은 하루)', r[0].days, 2);
  ok('  앞날 줄은 안 센다 — 마지막 날', r[0].lastDate, '2026-10-14');
  ok('  최고는 앞날 200kg 이 아니다', r[0].best, { kind: 'weighted', kg: 140, reps: 3 });
}
ok('맨몸은 횟수로', m('푸시업')[0].best, { kind: 'bodyweight', kg: null, reps: 25 });
ok('맞는 게 없으면 빈 칸 (칸을 안 그린다)', m('스쿼트'), []);
ok('빈 말이면 빈 칸', m('  '), []);
// ── ★ **이 칸이 순환이었다** ── (2026-12-04 · 벼림 · 되돌려가 찾았다)
//
// 「많아야 둘」을 **`MINE_MAX` 로** 견뎠다. 그런데 그 수는 **과녁 쪽에서 가져온 것**이라,
// 상한을 2 → 9999 로 걷어도 **견주는 수까지 같이 바뀌어 스스로 맞는다.** 되돌려를
// 붙이자 그 독에서 **아무 칸도 안 울어** 드러났다.
//
// `check-plate` 머리글이 같은 꼴을 10/28 에 적어 뒀다 — 「상한을 `PER_SIDE_MAX` 로
// 가져와 견줬더니 그 상한을 되돌려 보는 자리에서…」. 이 집에서 두 번째다.
//
// 그래서 **수를 글자로 박고**(2), 그 수가 과녁과 같은지는 **따로 한 칸**으로 본다.
ok('많아야 둘 (수를 글자로 박는다 — 과녁에서 가져오면 순환이다)', m('데').length <= 2, true);
ok('  ★ 과녁의 상한도 둘이다 (여기가 바뀌면 위 칸이 아니라 이 칸이 운다)', MINE_MAX, 2);

// ── ★ **이름이 없는 줄은 안 센다** ── (2026-12-04 · 벼림 · 되돌려가 빈 칸을 찾았다)
//
// 머리글에 적어둔 선 셋 중 하나인데 **보는 칸이 없었다.** 이름이 빈 줄은 사람이
// 운동명을 안 적고 저장한 줄이고(운동명은 자유 입력이다), 그것이 세어지면 찾기에
// **이름 없는 줄**이 떠서 눌러도 아무것도 안 나온다.
{
  const 빈이름 = {
    '2026-10-10': [{ exercise: '   ', weight: 60, sets: 4, reps: 10 }],
    '2026-10-11': [{ exercise: '', weight: 60, sets: 4, reps: 10 }],
    '2026-10-12': [{ exercise: '벤치프레스', weight: 60, sets: 4, reps: 10 }],
  };
  // ★ **미리 센 목록**으로 본다 — `mineFor` 는 찾는 말이 있어야 하고, 이름 없는
  // 줄은 **어떤 말로도 걸릴 수 없다.** 그 줄이 목록에 들었는지는 여기서만 보인다
  const mi = bundle('src/data/searchMine.js', '.sm3.cjs').mineIndex;
  const 목록 = mi(빈이름, TODAY);
  ok('★ 이름이 빈 줄은 미리 센 목록에 안 든다', 목록.length, 1);
  ok('  그 하나는 이름이 있는 줄이다', 목록[0] && 목록[0].name, '벤치프레스');
  ok('  ★ 모집단 — 이름 없는 줄 둘을 **읽고** 하는 말이다 (날 3개를 먹였다)',
    Object.keys(빈이름).length, 3);
}


{
  const r = m('벤치');
  ok('D · 띄어쓰기만 다른 이름은 한 줄로 묶는다', r.length, 1);
  ok('  대표는 날이 많은 쪽 (같으면 사전 이름)', r[0].name, '벤치프레스');
  ok('  딸린 줄 — 이름 · 날 수 · 마지막 날', r[0].split, { names: ['벤치 프레스'], days: 2, lastDate: '2026-11-02' });
  ok('  띄어 친 말로 찾아도 같다', m('벤치 프')[0]?.name, '벤치프레스');
}
ok('D · 대소문자 · 띄어쓰기만 다른 영어 이름', mineFor({
  '2026-11-01': [row('Push Up', '맨몸', 20)], '2026-11-02': [row('push up', '맨몸', 21)],
  '2026-11-03': [row('PushUp', '맨몸', 22)],
}, 'push', TODAY)[0]?.split?.names.length, 2);
// 사전에는 「덤벨컬」만 있다(「덤벨 컬」은 없다) — 사전에 없는 쪽이 사전 이름에 묶인다
ok('D · 사전에 없는 띄어쓴 이름은 사전 이름으로 묶인다', mineFor({
  '2026-11-01': [row('덤벨 컬', '10', 10)], '2026-11-02': [row('덤벨 컬', '10', 10)], '2026-11-03': [row('덤벨컬', '10', 10)],
}, '컬', TODAY).map((x) => [x.name, x.split?.names]), [['덤벨 컬', ['덤벨컬']]]);
// **사전에 둘 다 따로 있으면** 열쇠가 갈린다 — 지금 사전에는 그런 짝이 없다(221 개를 맞춰 봤다).
// 그래서 값 대신 짜임을 본다: 사전 이름은 제 이름을 열쇠에 붙여 따로 무리를 이룬다
{
  const src = fs.readFileSync('src/data/searchMine.js', 'utf-8');
  ok('D · **사전에 둘 다 따로 있으면 진짜 다른 운동** — 열쇠가 갈린다',
    /loose\(e\.name\) \+ \(hasExercise\(e\.name\) \? `::\$\{e\.name\}` : ''\)/.test(src), true);
}
ok('D · 묶인 이름은 따로 줄로 안 나온다', m('벤치 프레스').filter((x) => x.name === '벤치 프레스').length, 0);
ok('남의 앞날 · 빈 기록에도 터지지 않는다', mineFor(null, '벤치', TODAY), []);

// **이름으로 맞은 것만** — 사전의 갈래 · 설명으로 걸린 것은 「내 기록에서」가 아니다 (맵시가 잡았다)
ok('「벤치」로 「인클라인 덤벨프레스」(설명 · 갈래로만 걸린다)는 안 나온다', mineFor({
  '2026-11-01': [row('인클라인 덤벨프레스', '30', 10)], '2026-11-02': [row('벤치프레스', '80', 5)],
}, '벤치', TODAY).map((x) => x.name), ['벤치프레스']);
ok('  초성으로는 찾는다', mineFor({ '2026-11-02': [row('벤치프레스', '80', 5)] }, 'ㅂㅊㅍㄹㅅ', TODAY).map((x) => x.name), ['벤치프레스']);
ok('  영어 이름으로도', mineFor({ '2026-11-02': [row('벤치프레스', '80', 5)] }, 'bench press', TODAY).map((x) => x.name), ['벤치프레스']);
ok('  부위로도 (가슴)', mineFor({ '2026-11-01': [row('인클라인 덤벨프레스', '30', 10)] }, '가슴', TODAY).length, 1);

// 화면이 이은 자리
{
  const page = fs.readFileSync('src/pages/SearchPage.jsx', 'utf-8');
  const finder = fs.readFileSync('src/components/ExerciseFinder.jsx', 'utf-8');
  ok('로그인 안 했으면 안 그린다', /above=\{loggedIn \?/.test(page), true);
  ok('줄 = 기록하기 (/train)', /onRecord=\{\(name\) => navigate\('\/train'/.test(page), true);
  ok('그날 = 기록 화면 그 날', /onDay=\{\(date\) => navigate\('\/history', \{ state: \{ date \} \}\)\}/.test(page), true);
  ok('말: 「일」 · 「띄어쓰기만 달라요」 (「번」이 아니다)', /\$\{r\.days\}일/.test(page) && /띄어쓰기만 달라요 ›/.test(page) && !/번 적었어요/.test(page), true);
  ok('  「으로/로」를 이름에 맞춘다', /euroJosa\(r\.split\.names\[0\]\)\}도/.test(page), true);
  ok('찾기 부품: 끼울 자리는 입력 칸 아래 · 사전 결과 위', /\{above && above\(query\)\}\s*\{results\.length > 0/.test(finder), true);
  ok('  안 주면 아무것도 안 그린다 (다른 두 화면은 그대로)', /above = null/.test(finder), true);
  // **칠 때마다 세지 않는다** — 3만 줄에서 한 글자 33.8ms → 0.63ms (2026-11-12 재봤다)
  ok('셈은 기록이 바뀔 때만 (useMemo · mineIndex)', /useMemo\(\(\) => \(loggedIn \? mineIndex\(workouts, today\)/.test(page), true);
  ok('  칠 때는 거르기만 (mineQuery)', /rows=\{mineQuery\(mine, query\)\}/.test(page) && !/mineFor\(/.test(page), true);
  // 낭독기 (맵시) — 보이는 것보다 덜 들으면 안 된다
  ok('낭독기: 줄 이름에 최고 기록도 (kg · 회까지)', page.includes('했어요${bestText(r.best, true)}, 마지막'), true);
  ok('  보이는 글은 kg 를 뺀다 (폰 폭에서 잘렸다)', page.includes('{` · ${r.days}일${bestText(r.best)}`}'), true);
  ok('찾기 부품: 치는 중에는 부위 칩을 접는다 (칩으로 들어온 것은 남긴다)', finder.includes('{(!query.trim() || CATEGORIES.some((c) => c.q === query.trim())) && ('), true);
  ok('  입력 칸에 이름', /aria-label="운동 이름"/.test(finder), true);
  ok('  D 줄은 보이는 글 그대로 읽힌다 (aria-label 로 안 덮는다)', !/aria-label="그 이름 날 보기"/.test(page), true);
}
{

  const m2 = bundle('src/data/searchMine.js', '.sm2.cjs');
  const index = m2.mineIndex(W, TODAY);
  ok('미리 센 것과 한 번에 센 것이 같다', JSON.stringify(m2.mineQuery(index, '벤치')) === JSON.stringify(m2.mineFor(W, '벤치', TODAY)), true);
  ok('  미리 센 것은 친 말과 상관없이 다 든다', index.length >= 5, true);
}

// ── ★ 되돌려 FAIL — 저를 여러 번 돌려 **독마다 어느 칸이 우는지** 적는다 ──
if (process.argv.includes('--되돌려') && !독번호) {
  console.log('');
  console.log('── 되돌려 FAIL — 지키는 선을 하나씩 걷어 본다 ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + 무엇);
  };
  const { spawnSync } = require('child_process');
  const 돌리기 = (번호) => {
    const r = spawnSync(process.execPath, [__filename],
      { encoding: 'utf-8', env: { ...process.env, SEARCHMINE_REVERT: 번호 || '' } });
    const 글 = (r.stdout || '') + (r.stderr || '');
    return {
      나간값: r.status,
      운칸: [...글.matchAll(/^FAIL (.+?) →/gm)].map((m) => m[1].trim()),
      // ★ **「터졌다」와 「칸이 없다」를 가른다** — 둘 다 「운 칸 0」으로 보이면
      // 과녁이 바뀐 날(= 독이 안 들어간 날)을 「자에 칸이 없다」로 잘못 읽는다
      터졌나: /터졌다:/.test(글),
    };
  };
  const 대조 = 돌리기(null);
  울어야한다('★ 대조군 — 그대로 돌리면 조용하다 (나간 값 0 · FAIL 0)',
    대조.나간값 === 0 && 대조.운칸.length === 0 && !대조.터졌나);
  for (const 번호 of Object.keys(독들)) {
    const 결 = 돌리기(번호);
    울어야한다('★ 독 ' + 번호 + ' — ' + 독들[번호].이름
      + ' → 운다 (나간 값 ' + 결.나간값 + ' · 운 칸 ' + 결.운칸.length + '개'
      + (결.터졌나 ? ' · ★**독이 안 들어갔다 — 과녁을 못 찾아 터졌다**' : '') + ')',
      결.나간값 === 1 && 결.운칸.length > 0 && !결.터졌나);
    for (const n of 결.운칸.slice(0, 4)) console.log('         · ' + n);
    if (결.운칸.length > 4) console.log('         … 그리고 ' + (결.운칸.length - 4) + '개 더');
  }
}
console.log('\n' + (bad ? bad + '건 실패' : '전부 통과'));
process.exit(bad ? 1 : 0);
