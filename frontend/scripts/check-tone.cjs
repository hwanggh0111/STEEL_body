// 내가 만드는 알림 소리 (2026-09-22).
//
//   npm run tone     (npm run check 에도 들어 있다)
//
// **귀로만 확인되는 자리라 값으로 본다.** 소리가 맞게 나는지는 들어봐야 알지만,
// 「마지막 음이 올라가는가」 · 「없는 값을 골라도 안 터지는가」 · 「지운 소리를 고른 채로
// 두지 않는가」는 숫자로 볼 수 있다.
const esbuild = require('esbuild');
const fs = require('fs');

// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `customTones` 를 **진짜로 돌려** 내가 만든 알림 소리를 재는데 **되돌려가 없었다.**
// 
// 지키는 선 — **소리 개수 상한 · 이름 길이 상한 · 이름이 비면 기본 이름.**
// 상한이 무너지면 사람이 만든 목록이 화면·저장에서 **잘리거나 넘쳐** 터지고,
// 이름 상한이 무너지면 **칸 밖으로 글자가 나간다**(폰에서 줄이 깨진다).
// 
// ★ 과녁은 **번들된 꼴**로 적는다 — esbuild 가 `export const` 를 `var` 로 바꾸고
// 한글을 `\uXXXX` 로 적는다. 소스 글자 그대로 적으면 **못 찾아 터진다**(12/4 에 두 번 밟았다).
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "소리 개수 상한을 사실상 없앤다 (6 → 9999)", 과녁: "var MAX_TONES = 6;", 바꿈: "var MAX_TONES = 9999;" },
  '2': { 이름: "이름 길이 상한을 없앤다 (6 → 9999)", 과녁: "var NAME_MAX = 6;", 바꿈: "var NAME_MAX = 9999;" },
  '3': { 이름: "이름이 비어도 기본 이름을 안 준다", 과녁: ".slice(0, NAME_MAX) || \"\\uB0B4 \\uC18C\\uB9AC\"", 바꿈: ".slice(0, NAME_MAX) || \"\"" },
};
const 독번호 = process.env.TONE_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /customTones/.test(entry)) {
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

// localStorage 가 없으면 모듈을 읽다가 터진다
let store = {};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const C = bundle('src/data/customTones.js', '.t1.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

console.log('── 고른 것 → 울릴 음 ──');
const mid3 = C.notesOf({ pitch: 'mid', count: 3, speed: 'mid', shape: 'soft' });
ok('세 번 고르면 음이 셋', mid3.length, 3);
ok('보통 높이는 880', mid3[0].freq, 880);
// **마지막만 올라간다.** 같은 음을 세 번 치면 「끝났나?」 싶은데, 올라가면 끝이 들린다
ok('마지막은 5도 위 (880 × 1.5)', mid3[2].freq, 1320);
ok('가운데는 그대로', mid3[1].freq, 880);
ok('마지막이 조금 길다', mid3[2].dur > mid3[0].dur, true);
// 보통 빠르기는 0.18초 간격
ok('간격대로 놓인다', [mid3[0].start, mid3[1].start, mid3[2].start], [0, 0.18, 0.36]);

// **한 번이면 올릴 것이 없다.** 한 음짜리에서 5도를 올리면 고른 높이가 아닌 소리가 난다
const one = C.notesOf({ pitch: 'low', count: 1, speed: 'fast', shape: 'sharp' });
ok('한 번이면 고른 높이 그대로', one[0].freq, 440);
ok('  음도 하나', one.length, 1);

const fast = C.notesOf({ pitch: 'high', count: 4, speed: 'fast', shape: 'wood' });
ok('빠르게는 0.11초 간격', fast[1].start, 0.11);
ok('네 번도 된다', fast.length, 4);
ok('결이 실린다 (나무 = triangle)', fast[0].type, 'triangle');
ok('  나무는 잦아든다', fast[0].decay, true);
// 날카롭게(square)는 잦아들지 않는다 — 짧고 딱 끊겨야 시끄러운 곳에서 들린다
ok('날카롭게는 안 잦아든다', one[0].decay, undefined);

console.log('── 없는 값을 골라도 안 터진다 ──');
//
// 앱을 고치면서 재료 하나를 빼는 날이 올 수 있다. 그때 옛 값이 그대로 울리면
// 이상한 소리가 난다 — **기본으로 돌아간다**
ok('없는 높이는 보통으로', C.notesOf({ pitch: '없음', count: 3, speed: 'mid', shape: 'soft' })[0].freq, 880);
ok('없는 횟수는 3번으로', C.notesOf({ pitch: 'mid', count: 99, speed: 'mid', shape: 'soft' }).length, 3);
ok('빈 것을 줘도 안 터진다', C.notesOf({}).length, 3);
ok('아무것도 안 줘도 안 터진다', C.notesOf().length, 3);

console.log('── 한 벌 만들기 ──');
const t = C.buildTone({ pitch: 'high', count: 2, speed: 'slow', shape: 'sharp', name: '내알림' });
ok('이름이 붙는다', t.name, '내알림');
ok('무엇을 골랐는지 적힌다', t.desc, '높게 · 2번 · 느리게 · 날카롭게');
ok('내 것이라고 표시된다', t.mine, true);
ok('고친 것을 다시 열 수 있게 둔다', t.draft, { pitch: 'high', count: 2, speed: 'slow', shape: 'sharp' });
ok('이름이 없으면 「내 소리」', C.buildTone({}).name, '내 소리');
// 고르개에 들어가는 글자라 길면 줄이 무너진다
ok('이름은 여섯 자까지', C.buildTone({ name: '아주아주긴이름입니다' }).name.length, C.NAME_MAX);
ok('공백만 있으면 「내 소리」', C.buildTone({ name: '   ' }).name, '내 소리');

console.log('── 저장하고 읽기 ──');
store = {};
ok('처음에는 없다', C.loadTones(), []);

const saved = C.saveTones([t]);
ok('저장하면 한 벌', saved.length, 1);
ok('  울릴 음까지 만들어 준다', saved[0].notes.length, 2);
const back = C.loadTones();
ok('다시 읽어도 같다', [back.length, back[0].name, back[0].desc], [1, '내알림', '높게 · 2번 · 느리게 · 날카롭게']);

// **저장한 모양을 그대로 믿지 않는다** — 읽을 때마다 다시 만든다.
// 옛 판에서 저장한 값에 없는 재료가 들어 있어도 기본으로 돌아간다
store[Object.keys(store)[0]] = JSON.stringify([{ id: 'x', name: '옛것', draft: { pitch: '없앤것', count: 3, speed: 'mid', shape: 'soft' } }]);
const old = C.loadTones();
ok('없앤 재료는 기본으로 돌아간다', old[0].notes[0].freq, 880);
ok('  이름은 그대로 살린다', old[0].name, '옛것');

// 깨진 것이 들어 있어도 앱은 돈다
store[Object.keys(store)[0]] = '이건 JSON 이 아니다';
ok('깨진 저장은 빈 것으로', C.loadTones(), []);
store[Object.keys(store)[0]] = '{"a":1}';
ok('배열이 아니어도 빈 것으로', C.loadTones(), []);

console.log('── 몇 개까지 ──');
//
// 목록이 길어지면 고르는 일이 일이 된다. 고르개 한 줄에 기본 넷 + 만든 것이 함께 선다
const many = Array.from({ length: 20 }, (_, i) => C.buildTone({ name: 'n' + i, id: 'id' + i }));
ok('넘겨 저장해도 최대까지만', C.saveTones(many).length, C.MAX_TONES);
ok('최대는 여섯', C.MAX_TONES, 6);
ok('꽉 차면 더 못 만든다', C.canAdd(many), false);
ok('비었으면 만들 수 있다', C.canAdd([]), true);

console.log('── 붙는 자리 (2026-09-22 에 잡은 것들) ──');
//
// 아래 셋은 **귀로만 드러나는 버그**였다. 값으로는 다 맞는데 소리가 안 나거나
// 다른 소리가 난다 — 글자로 잡을 수밖에 없다.
const fsrc = (f) => fs.readFileSync(f, 'utf-8');

// ① 소리 기계는 **사람이 누른 그 순간**에만 깨울 수 있다. `playTone` 은 이미 깨어
//    있을 때만 울린다 — 설정 화면은 소리를 **처음** 내는 자리라 거기서 깨워야 한다
const maker = fsrc('src/components/ToneMaker.jsx');
ok('만들면서 들려주는 쪽은 previewTone 을 쓴다', /previewTone\(/.test(maker), true);
ok('  playTone 을 그냥 쓰지 않는다', /[^w]playTone\(/.test(maker), false);

// ② 만든 소리를 골라둬도 **앱이 켜질 때 얹지 않으면 안 울린다** —
//    재생하는 쪽은 얹어준 것만 알고, 없으면 기본 소리로 떨어진다(다른 소리가 난다)
const layout = fsrc('src/components/Layout.jsx');
ok('앱이 켜질 때 만든 소리를 얹는다',
  /setExtraTones\(loadTones\(\)\)/.test(layout), true);

// ③ 지운 소리를 고른 채로 두면 **아무 소리도 안 난다**
const setpage = fsrc('src/pages/SettingsPage.jsx');
ok('지운 소리를 고른 채로 두지 않는다',
  /some\(\(t\) => t\.id === toneId\)\) setTone\('ding'\)/.test(setpage), true);

// ④ 설정 화면은 휴식 타이머 스토어를 **통째로 구독하면 안 된다** —
//    그 스토어는 쉬는 동안 250ms 마다 남은 초를 바꾼다. 스위치 열일곱이 초당 네 번씩
//    다시 그려진다
// 주석에도 그 글자가 나오므로(왜 그러면 안 되는지 적어뒀다) **주석을 걷고** 본다
const noComment = setpage.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
ok('설정 화면이 타이머 스토어를 통째로 안 본다',
  /useRestTimerStore\(\)/.test(noComment), false);
ok('  값 하나씩 고른다', (noComment.match(/useRestTimerStore\(\(st\)/g) || []).length >= 6, true);

// ⑤ 「켜짐/꺼짐」은 **걸려 있나**를 봐야 한다. `canLock()` 은 「이 브라우저에서
//    쓸 수 있나」라, 그걸로 적으면 안 걸었는데 「켜짐」이라고 나온다
ok('앱 잠금은 걸렸는지로 적는다', /isLockSet/.test(setpage), true);

// ── 만든 소리를 고를 수 있나 (2026-09-29 에 찾은 버그) ──
//
// 9/22 에 소리 만들기를 붙였는데 **고를 수가 없었다.** 휴식 타이머 스토어가 고른
// 이름을 **기본 넷으로만** 걸렀다 — `my-1758…` 은 그 넷에 없으니 「종」으로 되돌았다.
// 미리듣기는 만든 소리가 나고 저장되는 것은 종이라, 아무도 어디가 틀렸는지 모른다.
console.log('');
console.log('── 만든 소리를 고를 수 있나 ──');

const A = bundle('src/data/alertSound.js', '.t2.cjs');
const my = C.buildTone({ id: 'my-1', name: '내 소리', pitch: 'high', count: 2, speed: 'fast', shape: 'sharp' });

ok('얹기 전에는 모르는 소리다', A.knownTone('my-1'), false);
A.setExtraTones([my]);
ok('얹으면 아는 소리가 된다', A.knownTone('my-1'), true);
ok('기본 넷도 그대로 안다', A.knownTone('ding'), true);
ok('없는 이름은 모른다', A.knownTone('없는것'), false);

// 읽을 때는 **아직 아무도 얹지 않았다**(스토어가 `Layout` 보다 먼저 만들어진다).
// 그래서 모양만 보고 들인다 — 버리면 다시 열 때마다 기본 소리로 돌아간다
ok('만든 소리 이름처럼 생겼다', A.looksLikeToneId('my-1758999'), true);
ok('빈 것은 아니다', A.looksLikeToneId(''), false);
ok('한글·따옴표가 섞이면 아니다', A.looksLikeToneId("ding'); drop"), false);

const rest = fsrc('src/store/restTimerStore.js');
const restCode = rest.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
ok('고른 소리를 기본 넷으로 거르지 않는다', /readPickOf\(id, TONES/.test(restCode), false);
ok('아는 소리인지로 본다', /knownTone\(id\)/.test(restCode), true);
ok('읽을 때는 모양만 본다', /looksLikeToneId/.test(restCode), true);

// ── 설정함이 있는 자리로 보내나 (2026-09-29 에 찾은 버그) ──
//
// 「내려받기 · 가져오기」가 고객센터로 보내면서 있지도 않은 갈래를 넘겼다.
// 내려받기는 기록 화면(`/history`)과 몸의 측정 갈래에 있다
console.log('');
console.log('── 설정함이 있는 자리로 보내나 ──');
ok('고객센터로 안 보낸다', /support['"], \{ state: \{ tab: 'data'/.test(setpage), false);
ok('기록 화면으로 보낸다', /navigate\('\/history'\)/.test(setpage), true);
ok('측정은 몸의 측정 갈래로', /navigate\('\/body', \{ state: \{ tab: 'measure' \} \}\)/.test(setpage), true);
ok('체형에서 잰 것을 지울 수 있다', /removeLS\(SHAPE_LOG_KEY\)/.test(setpage), true);
ok('  옛 한 칸도 같이 지운다', /removeLS\(SHAPE_RATIOS_KEY\)/.test(setpage), true);
ok('헬스장으로 가는 길이 있다', /navigate\('\/gym'\)/.test(setpage), true);

// ── 적힌 곳과 되는 곳이 같은가 ──
//
// 9/29 까지 설정함에는 「홈트에서만 / 운동할 때도」라고 적혀 있었는데 헬스장에는
// 숨이 **아예 없었다** — 고른 사람이 아무 일도 안 일어나는 것을 골랐다.
// 10/1 에 헬스장 **세트 사이 휴식**에 진짜로 붙이고 갈래를 하나 늘렸다.
//
// 그래서 이 검사도 뜻이 바뀐다 — 「없는 것을 있다고 적지 마라」에서
// **「적힌 곳과 되는 곳이 같아야 한다」**로. 둘 중 한쪽만 고치면 여기서 걸린다.
console.log('');
console.log('── 숨은 어디서 되나 ──');
const st = fsrc('src/store/settingsStore.js');
const stCode = st.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
ok('「운동할 때도」라고 안 적는다', /운동할 때도/.test(stCode), false);
ok('홈트 안에서 갈린다고 적는다', /홈트 전체에서/.test(stCode), true);
ok('헬스장 휴식 갈래가 있다', /헬스장 휴식까지/.test(stCode), true);
ok("  그 갈래의 id 는 'gym'", /id: 'gym'/.test(stCode), true);

// 적어뒀으면 **그 자리에 진짜로 있어야 한다** — 쉬는 화면이 숨 줄을 그린다
const restSrc = fsrc('src/components/RestTimer.jsx');
ok('쉬는 화면에 숨 줄이 있다', /<RestBreath/.test(restSrc), true);
// 그리고 그 줄은 **고른 사람에게만** 보인다 (안 고른 사람에게 마이크를 들이밀지 않는다)
const rb = fsrc('src/components/RestBreath.jsx');
ok("  고른 사람에게만 보인다", /where !== 'gym'/.test(rb), true);
ok('  마이크는 눌러야 돈다 (스스로 안 켠다)', /breath\.start\(\)/.test(rb), true);
ok('  휴식이 끝나면 끈다', /deadline == null && breath\.on/.test(rb), true);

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
      { encoding: 'utf-8', env: { ...process.env, TONE_REVERT: 번호 || '' } });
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
console.log(bad ? bad + '건 어긋남' : '모두 통과');
process.exitCode = bad ? 1 : 0;
