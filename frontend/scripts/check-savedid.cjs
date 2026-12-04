// 아이디를 바꾼 뒤 로그인 화면에 적어둔 값 (2026-10-02).
//
//   npm run savedid     (npm run check 에도 들어 있다)
//
// **눈으로 보려면** 아이디로 로그인하고 → 설정함에서 아이디를 바꾸고 → 로그아웃하고 →
// 로그인 화면의 칸을 봐야 한다. 네 걸음이라 값으로 본다.
//
// 지키려는 것 둘:
//   1. 아이디로 들어오던 사람의 적어둔 값은 **같이 고친다** — 안 고치면 로그아웃한 뒤
//      자동으로 채워진 옛 아이디로 로그인이 안 된다
//   2. **메일로 들어오던 사람은 건드리지 않는다** — 메일은 아이디를 바꿔도 그대로 통한다
const esbuild = require('esbuild');
const fs = require('fs');

// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `savedId` 를 **진짜로 돌려** 「아이디를 바꾼 뒤 적어둔 값」을 재는데
// **되돌려가 없었다.**
// 
// 지키는 선 — **적어둔 것이 옛 아이디와 같을 때만 새 것으로 바꾼다.**
// 그 선이 무너지면 **남의(혹은 안 적어둔) 아이디가 로그인 칸에 적힌다** —
// 적어두기를 끈 사람에게 아이디가 생기고, 다른 아이디를 적어둔 사람 것이 덮인다.
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "적어둔 것이 옛 아이디와 달라도 덮어쓴다", 과녁: "if (key(saved) !== w) return null;", 바꿈: "if (false) return null;" },
  '2': { 이름: "적어둔 값을 다듬지 않고 그대로 견준다 (대문자·공백)", 과녁: "String(v ?? \"\").trim().toLowerCase()", 바꿈: "String(v ?? \"\")" },
  '3': { 이름: "옛·새 아이디가 비어도 바꾼다", 과녁: "if (!w || !n) return null;", 바꿈: "if (false) return null;" },
};
const 독번호 = process.env.SAVEDID_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /savedId/.test(entry)) {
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

const { nextSavedId } = bundle('src/data/savedId.js', '.s1.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

console.log('── 아이디로 들어오던 사람 ──');
ok('적어둔 것이 옛 아이디면 새 아이디로', nextSavedId('oldname01', 'oldname01', 'newname01'), 'newname01');
ok('  대문자로 적혀 있어도 알아본다', nextSavedId('OldName01', 'oldname01', 'newname01'), 'newname01');
ok('  앞뒤 빈칸이 있어도 알아본다', nextSavedId('  oldname01 ', 'oldname01', 'newname01'), 'newname01');
ok('  새 아이디는 **친 그대로** 적는다', nextSavedId('oldname01', 'oldname01', 'NewName01'), 'NewName01');

console.log('');
console.log('── 메일로 들어오던 사람은 건드리지 않는다 ──');
//
// 여기서 덮으면 고쳐준 게 아니라 바꿔버린 것이다 — 메일로 들어오던 사람이
// 갑자기 아이디로 들어가게 된다
ok('메일이 적혀 있으면 그대로', nextSavedId('me@test.local', 'oldname01', 'newname01'), null);
ok('  남의 아이디가 적혀 있어도 그대로', nextSavedId('someoneelse', 'oldname01', 'newname01'), null);

console.log('');
console.log('── 없는 것은 만들지 않는다 ──');
ok('적어둔 것이 없으면 안 만든다', nextSavedId(null, 'oldname01', 'newname01'), null);
ok('  빈 글자도 같다', nextSavedId('', 'oldname01', 'newname01'), null);
ok('  빈칸만 있어도 같다', nextSavedId('   ', 'oldname01', 'newname01'), null);

console.log('');
console.log('── 모르는 것으로는 아무것도 안 한다 ──');
ok('옛 아이디를 모르면 가만둔다', nextSavedId('oldname01', '', 'newname01'), null);
ok('새 아이디가 없으면 가만둔다', nextSavedId('oldname01', 'oldname01', ''), null);
ok('  undefined 도 같다', nextSavedId('oldname01', undefined, undefined), null);

console.log('');
console.log('── 이름을 바꾸면 인사할 이름도 같이 고치나 ──');
// ── 왜 (2026-10-28) ──
//
// 위의 아이디 자리를 10/02 에 고치면서 「바꾼 사람이 제일 먼저 하는 일이 로그아웃이라,
// 이 자리를 빠뜨리면 바로 걸린다」고 적어뒀다. **그런데 이름은 안 왔다** —
// 로그인 화면은 `SAVED_NICKNAME_KEY` 로 「다시 오셨군요 ○○」를 그리고 아바타 첫
// 글자까지 거기서 가져오는데, 이름을 바꾸는 **두 화면이 그 값을 안 고쳤다.**
//
// 그 둘이 **같은 일을 두 벌로** 적고 있었던 것이 까닭이다(머리의 계정 시트 · 설정함).
// 담는 일을 `authStore.rename` 한 자리로 모았으니, **두 화면이 그것을 부르는지**와
// **그 자리가 열쇠 둘을 다 담는지**를 본다.
{
  const store = fs.readFileSync('src/store/authStore.js', 'utf8');
  const code = store.replace(/(^|[\s\{])\/\*[\s\S]*?\*\//g, '$1').replace(/^\s*\/\/.*$/gm, '');
  const body = (code.match(/rename: async \(name\) => \{([\s\S]*?)\n  \},/) || ['', ''])[1];
  ok('이름 바꾸는 자리가 스토어에 있다', !!body, true);
  ok('  서버로 가는 길은 하나다', /client\.put\('\/auth\/nickname'/.test(body), true);
  ok('  담는 이름', /saveLS\(NICKNAME_KEY/.test(body), true);
  ok('  **인사할 이름도** 담는다', /saveLS\(SAVED_NICKNAME_KEY/.test(body), true);
  ok('  서버가 다듬은 것을 쓴다', /data\?\.nickname/.test(body), true);

  // 두 화면이 손으로 적지 않는가 — 두 벌이면 하나 늘 때 한쪽만 고쳐진다
  for (const [name, f] of [['머리의 계정 시트', 'src/components/Layout.jsx'], ['설정함', 'src/pages/SettingsPage.jsx']]) {
    const src = fs.readFileSync(f, 'utf8').replace(/(^|[\s\{])\/\*[\s\S]*?\*\//g, '$1').replace(/^\s*\/\/.*$/gm, '');
    ok('  ' + name + '이 그 자리를 부른다', /\.rename\(/.test(src), true);
    ok('    직접 치지 않는다', /client\.put\('\/auth\/nickname'/.test(src), false);
  }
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
      { encoding: 'utf-8', env: { ...process.env, SAVEDID_REVERT: 번호 || '' } });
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
console.log('');
console.log(bad ? bad + '건 실패' : '전부 통과');
process.exit(bad ? 1 : 0);
