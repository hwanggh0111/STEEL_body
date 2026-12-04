// 루틴 줄의 단위를 두 번 안 붙인다 (2026-11-12) — `src/data/setRange.js` 의 `unitOf` · `isPlainNum`
//
//   node scripts/check-routineunit.cjs
//
// 추천 루틴은 sets · reps 를 「4세트」 · 「8~10회」 · 「40초」처럼 **단위까지 적힌 글**로 든다.
// 그것을 내 루틴으로 담으면 카드가 「4세트세트 · 10회회」, 플랭크는 「40초회」를 찍었다(맵시가 잡았다).
// 그리고 고치는 폼의 숫자 칸은 그 글을 **빈 칸으로** 보여줬다
const esbuild = require('esbuild');
const fs = require('fs');

const out = process.cwd() + '/.ru1.cjs';
esbuild.buildSync({ entryPoints: ['src/data/setRange.js'], bundle: true, format: 'cjs', outfile: out, platform: 'node', logLevel: 'silent' });
// ── ★ **되돌려: 단위 붙이는 선을 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서 15번)
//
// 이 자가 막는 것이 **눈에 보이는 사고**다 — 「4세트세트」 · 「10회회」 · 플랭크의
// 「40초회」(맵시가 360 폭에서 잡았다). 그리고 고치는 폼이 그 글을 **빈 칸으로**
// 보여줘 사람이 제 루틴을 못 고쳤다. 그런데 **되돌려가 없었다.**
//
// ★★ **독은 「행동을 바꾸는 줄」만 삼는다** (12/4 · 벼림 · 하루에 세 번 밟았다)
//
// 처음에 「빈 값이면 빈 글을 돌려준다」 줄(`if (!t) return "";`)도 독으로 삼았는데
// **걷어도 답이 안 바뀐다** — 빈 글은 아래 `/^\d+$/` 를 통과하지 못해 그대로
// 돌아간다. **이중 방어**다.
//
// 같은 꼴을 오늘 셋 밟았다 — `check-share`(`canShare` 가드 ↔ 아래 `try/catch`) ·
// `check-savedid`(「적어둔 것이 없으면」 ↔ 다음 줄의 `!==`) · 여기. 이 집은 **선을
// 두 겹으로 치는 버릇**이 있어서, 한 겹을 걷어도 행동이 그대로다.
//
// ★ 그러면 **그 독은 거짓 FAIL 을 낸다** — 「자에 칸이 없다」로 읽히기 때문이다.
// 되돌려가 「운 칸 0」을 내면 먼저 **「그 줄이 행동을 바꾸는가」**를 보라. 안 바꾸면
// 독을 걷고 **「이중 방어라 걷었다」고 적는다**(그 글이 다음 사람의 시간을 아낀다).
//
// ★ 독은 **번들한 임시 사본의 글자**만 바꾼다(`src/data/setRange.js` 는 안 만진다 —
// 과녁과 보는 손이 다른 파일이라 순환이 아니다). 과녁 글자가 없으면 **터진다.**
const 독들 = {
  '1': { 이름: '맨 숫자가 아니어도 단위를 또 붙인다 (「4세트세트」가 돌아온다)',
    과녁: '/^\\d+$/.test(t) ? `${t}${unit}` : t', 바꿈: '`${t}${unit}`' },
  '2': { 이름: '글이 담긴 칸도 숫자 칸으로 본다 (사람이 제 루틴을 못 고친다)',
    과녁: '/^\\d*$/.test(String(v ?? "").trim())', 바꿈: 'true' },
};
const 독번호 = process.env.ROUTINEUNIT_REVERT || null;
if (독번호 && 독들[독번호]) {
  const 독 = 독들[독번호];
  const 글 = fs.readFileSync(out, 'utf-8');
  if (!글.includes(독.과녁)) {
    console.log('터졌다: 되돌림 과녁을 번들에서 못 찾았다 — ' + 독.이름);
    process.exit(1);
  }
  fs.writeFileSync(out, 글.replace(독.과녁, 독.바꿈), 'utf-8');
  console.log('※ 되돌림 ' + 독번호 + ' — ' + 독.이름 + ' (아래에 FAIL 이 있어야 한다)');
}
const { unitOf, isPlainNum } = require(out);
fs.unlinkSync(out);

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

ok('맨 숫자에는 단위를 붙인다', [unitOf(4, '세트'), unitOf('10', '회')], ['4세트', '10회']);
ok('**이미 적힌 단위는 또 안 붙인다**', [unitOf('4세트', '세트'), unitOf('8~10회', '회')], ['4세트', '8~10회']);
ok('  다른 단위도 그대로 (「40초회」가 아니다)', unitOf('40초', '회'), '40초');
ok('  범위 글도 그대로', unitOf('10~12', '회'), '10~12');
ok('비었으면 빈 글 (「· 세트」를 안 찍는다)', [unitOf('', '세트'), unitOf(null, '세트'), unitOf('  ', '회')], ['', '', '']);
ok('폼 칸: 맨 숫자 · 빈 칸만 숫자 칸', [isPlainNum('4'), isPlainNum(''), isPlainNum(12)], [true, true, true]);
ok('  글이 담기면 글 칸 (숫자 칸은 빈 칸으로 보여준다)', [isPlainNum('4세트'), isPlainNum('8~10회'), isPlainNum('40초')], [false, false, false]);

{
  const rp = fs.readFileSync('src/pages/RoutinePage.jsx', 'utf-8');
  ok('루틴 카드가 unitOf 로 그린다', /unitOf\(ex\.sets, '세트'\)/.test(rp) && /unitOf\(ex\.reps, '회'\)/.test(rp), true);
  ok('  옛 꼴(`${ex.sets}세트`)이 안 남았다', /\$\{ex\.sets\}세트|\$\{ex\.reps\}회/.test(rp), false);
  ok('고치는 폼: 글이 담기면 글 칸', /type=\{isPlainNum\(ex\.sets\) \? 'number' : 'text'\}/.test(rp) && /type=\{isPlainNum\(ex\.reps\) \? 'number' : 'text'\}/.test(rp), true);
}

// ── ★ 되돌려 FAIL — 저를 네 번 돌려 **독마다 어느 칸이 우는지** 적는다 ──
if (process.argv.includes('--되돌려') && !독번호) {
  console.log('');
  console.log('── 되돌려 FAIL — 단위 붙이는 선을 걷어 본다 ──');
  const 울어야한다 = (무엇, 참인가) => {
    if (!참인가) bad += 1;
    console.log((참인가 ? 'OK   ' : 'FAIL ') + 무엇);
  };
  const { spawnSync } = require('child_process');
  const 돌리기 = (번호) => {
    const r = spawnSync(process.execPath, [__filename],
      { encoding: 'utf-8', env: { ...process.env, ROUTINEUNIT_REVERT: 번호 || '' } });
    const 글 = (r.stdout || '') + (r.stderr || '');
    return {
      나간값: r.status,
      운칸: [...글.matchAll(/^FAIL (.+?) →/gm)].map((m) => m[1].trim()),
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
  }
}
console.log('\n' + (bad ? bad + '건 실패' : '전부 통과'));
process.exit(bad ? 1 : 0);
