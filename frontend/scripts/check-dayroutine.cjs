// 이 날을 루틴으로 (2026-11-12, 시안 1112 A) — `src/data/dayRoutine.js`
//
//   node scripts/check-dayroutine.cjs
const esbuild = require('esbuild');
const fs = require('fs');

// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `dayRoutine` 을 **진짜로 돌려** 「이 날 한 대로 루틴 만들기」를 재는데
// **되돌려가 없었다.**
// 
// 지키는 선 — **드롭세트 줄은 세트로 안 센다 · 유산소는 루틴에 안 담는다 ·
// 세트 수가 수가 아니면 안 센다.** 무너지면 사람이 **만든 루틴이 어제와 달라지고**
// (세트가 부풀거나 유산소가 끼어든다) 그 루틴으로 다음 주를 돈다.
// 
// ★ 과녁은 **번들된 꼴**로 적는다 — esbuild 가 `export` 를 걷고, 한 줄 `if` 블록을
// **여러 줄로 펴고**, 한글을 escape 로 적는다. 그래서 여기서는 `if (…) {` **머리 줄만**
// 집는다(12/4 에 한 줄 통째로 집어 두 독이 「못 찾았다」로 터졌다).
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "드롭세트 줄도 세트로 센다", 과녁: "if (w.link === \"drop\") {", 바꿈: "if (false) {" },
  '2': { 이름: "유산소도 루틴에 담는다", 과녁: "if (isCardioRow(w)) {", 바꿈: "if (false) {" },
  '3': { 이름: "세트 수가 수가 아니어도 센다", 과녁: "if (!Number.isInteger(sets) || sets <= 0) continue;", 바꿈: "if (false) continue;" },
};
const 독번호 = process.env.DAYROUTINE_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /dayRoutine/.test(entry)) {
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
const { routineFromDay, fillNote } = bundle('src/data/dayRoutine.js', '.dr1.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const t = (m) => `2026-11-08T10:${String(m).padStart(2, '0')}:00.000Z`;
// 기록 목록은 **최신이 위**다 — 그대로 넣어 본다
const DAY = [
  { id: 9, exercise: '러닝머신', minutes: 20, distance_km: 3, sets: null, reps: null, created_at: t(50) },
  { id: 8, exercise: '딥스', weight: '맨몸', sets: 3, reps: 12, created_at: t(40) },
  { id: 7, exercise: '케이블 플라이', weight: '15', sets: 3, reps: 15, link: 'super', created_at: t(35) },
  { id: 6, exercise: '벤치프레스', weight: '60', sets: 1, reps: 15, link: 'drop', created_at: t(20) },
  { id: 5, exercise: '벤치프레스', weight: '80', sets: 1, reps: 6, created_at: t(15) },
  { id: 4, exercise: '벤치프레스', weight: '80', sets: 3, reps: 8, created_at: t(10) },
  { id: 3, exercise: ' 벤치프레스 ', weight: '70', sets: 1, reps: 10, created_at: null },
];
const f = routineFromDay(DAY);
ok('적은 차례로 · 같은 운동은 한 줄', f.exercises.map((e) => e.name), ['벤치프레스', '케이블 플라이', '딥스']);
ok('  세트는 더한다 (드롭 줄은 빼고 · 시각 없는 줄도 센다)', f.exercises[0].sets, 5);
ok('  횟수는 **드롭 아닌 첫 줄** (평균이 아니다)', f.exercises[0].reps, 8);
ok('  슈퍼세트 줄은 그대로 담는다 (다른 운동이다)', f.exercises[1], { name: '케이블 플라이', sets: 3, reps: 15 });
ok('  맨몸도 담는다', f.exercises[2], { name: '딥스', sets: 3, reps: 12 });
ok('  무게 칸은 없다', f.exercises.every((e) => !('weight' in e)), true);
ok('뺀 것: 드롭 1줄 · 유산소(러닝머신)', f.dropped, { drop: 1, cardio: ['러닝머신'] });
ok('빈 날은 빈 것', routineFromDay([]), { exercises: [], dropped: { drop: 0, cardio: [] } });
ok('유산소뿐인 날은 담을 것이 없다 (단추를 안 그린다)', routineFromDay([DAY[0]]).exercises.length, 0);

// ── ★ **세트 수가 수가 아니면 안 센다** ── (2026-12-04 · 벼림 · 되돌려가 빈 칸을 찾았다)
//
// 머리글에 적힌 선인데 **보는 칸이 없었다.** 세트 칸은 사람이 치는 자유 입력이라
// 빈 값·글자·소수가 들어온다. 그것을 세면 루틴에 **세트 0줄**이나 **NaN** 이 담기고,
// 그 루틴을 불러온 날 운동 줄이 **셀 수 없는 상태**로 뜬다.
{
  const 이상한세트 = [
    { exercise: '벤치프레스', sets: 0, reps: 10 },
    { exercise: '벤치프레스', sets: '세', reps: 10 },
    { exercise: '벤치프레스', sets: 2.5, reps: 10 },
    { exercise: '벤치프레스', sets: null, reps: 10 },
  ];
  ok('★ 세트 수가 수가 아닌 줄은 안 담는다', routineFromDay(이상한세트).exercises, []);
  ok('  ★ 모집단 — 그 묶음에 **수인 줄**을 하나 보태면 담긴다 (위 칸이 빈 칸이 아니다)',
    routineFromDay(이상한세트.concat([{ exercise: '벤치프레스', sets: 3, reps: 10 }]))
      .exercises.map((e) => [e.name, e.sets]), [['벤치프레스', 3]]);
}

ok('알림 — 머리', fillNote('2026-11-08', f).head, '11월 8일에 한 대로 채웠어요 · 운동 3개');
ok('  둘 다 뺐으면', fillNote('2026-11-08', f).tail, '무게는 루틴에 안 들어가요. 드롭세트 1줄과 유산소 1개(러닝머신)는 뺐어요.');
ok('  드롭만 뺐으면 「줄은」', fillNote('2026-11-08', { exercises: [1], dropped: { drop: 2, cardio: [] } }).tail, '무게는 루틴에 안 들어가요. 드롭세트 2줄은 뺐어요.');
ok('  안 뺐으면 무게 말만', fillNote('2026-11-08', { exercises: [1], dropped: { drop: 0, cardio: [] } }).tail, '무게는 루틴에 안 들어가요.');
ok('  이름', fillNote('2026-11-08', f).name, '11월 8일 루틴');

// 화면이 이은 자리
{
  const hist = fs.readFileSync('src/pages/HistoryPage.jsx', 'utf-8');
  const rp = fs.readFileSync('src/pages/RoutinePage.jsx', 'utf-8');
  ok('기록: 고른 날 · 거르지 않을 때 · **앞날 아님**', hist.includes('date === selectedDate && !filterExercise && date <= today'), true);
  ok('  담을 게 없으면 안 그린다', /if \(!fill\.exercises\.length\) return null;/.test(hist), true);
  ok('  그날 목록 맨 아래 (머리줄 「이 달 전체」 옆이 아니다)', hist.indexOf('이 날을 루틴으로</button>') > hist.indexOf('<WorkoutCard key={w.id}'), true);
  ok('루틴: 한 번만 편다 · 주소의 state 를 비운다', /openedFillRef\.current = true;/.test(rp) && /navigate\('\/routine', \{ replace: true, state: null \}\)/.test(rp), true);
  ok('  루틴이 없는 사람도 추천 탭으로 안 옮겨진다', /openedFillRef\.current = true;\s*movedRef\.current = true;/.test(rp), true);
  ok('  고치기가 아니라 새 루틴이다', /setEditingId\(null\);\s*setNewRoutine\(\{\s*name: note\.name/.test(rp), true);
  ok('  운동 수 한도를 넘으면 앞에서부터 · 그렇다고 말한다', /slice\(0, MAX_EXERCISES\)/.test(rp) && /개만 담았어요/.test(rp), true);
  ok('  닫힐 때만 알림을 거둔다 (첫 그림에 지우지 않는다)', rp.includes('if (wasOpenRef.current && !showCreate) setFill(null);') && !rp.includes('if (!showCreate) setFill(null)'), true);
  ok('  알림을 낭독기가 읽는다', /\{fill && \(\s*<div role="status"/.test(rp), true);
  ok('  **저장은 사람이 누른다** (여기서 서버로 안 보낸다)', !/fromDay[\s\S]{0,1500}?client\.post/.test(rp.slice(rp.indexOf('const fromDay'), rp.indexOf('const fromDay') + 1600)), true);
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
      { encoding: 'utf-8', env: { ...process.env, DAYROUTINE_REVERT: 번호 || '' } });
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
