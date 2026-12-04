// 같은 무게 최다 횟수 (2026-11-12, 시안 1112 B) — `src/data/sameWeight.js`
//
//   node scripts/check-sameweight.cjs
//
// 「80kg 으로 가장 많이 했어요 · 10회」가 **떠야 할 때만** 뜨는가.
// 첫 기록 · 드롭 · 맨몸 · 앞날 · 같은 횟수에서는 안 떠야 한다
const esbuild = require('esbuild');
const fs = require('fs');

// ── ★ **되돌려: 지키는 선을 하나씩 걷어 본다** ── (2026-12-04 · 벼림 · 근호 155 순서)
// 이 자는 `sameWeight` 를 **진짜로 돌려** 「같은 무게에서 최다 횟수」를 재는데
// **되돌려가 없었다.**
// 
// 지키는 선 — **드롭세트 줄은 안 센다 · 앞날은 안 센다 · 지난 기록보다 적거나
// 같으면 말하지 않는다.** 무너지면 **안 깬 기록을 「깼다」고 말한다** —
// 그 말로 사람이 다음 무게를 올린다.
//
// ★ 칸을 베껴 두 벌로 만들지 않는다 — `--되돌려` 는 **이 파일 자신을** 대조군 +
// 독만큼 돌린다. 독은 **번들한 임시 사본의 글자**만 바꾼다(소스는 안 만진다).
// 과녁과 보는 손이 **다른 파일**이라 순환이 아니고, 과녁 글자가 없으면 **터진다** —
// 식이 바뀌는 날 되돌려가 조용히 통과하지 않는다.
const 독들 = {
  '1': { 이름: "지난 기록보다 적어도 「깼다」고 말한다", 과녁: "if (!prevDate || reps <= prevReps) return null;", 바꿈: "if (!prevDate) return null;" },
  '2': { 이름: "앞날 기록도 지난 기록으로 센다", 과녁: "if (today && date > today) continue;", 바꿈: "if (false) continue;" },
  '3': { 이름: "드롭세트 줄도 센다", 과녁: "if (!name || row?.link === \"drop\") return null;", 바꿈: "if (!name) return null;" },
};
const 독번호 = process.env.SAMEWEIGHT_REVERT || null;
const bundle = (entry, out) => {
  esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'cjs', outfile: out, platform: 'node' });
  // ★ 독은 **이 사본에만** 넣는다
  if (독번호 && 독들[독번호] && /sameWeight/.test(entry)) {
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
const { sameWeightBest } = bundle('src/data/sameWeight.js', '.sw1.cjs');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad++;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got) + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const TODAY = '2026-11-12';
const W = {
  '2026-10-14': [{ exercise: '벤치프레스', weight: '80', sets: 3, reps: 8 }],
  '2026-10-21': [
    { exercise: '벤치프레스', weight: '80', sets: 3, reps: 9 },
    { exercise: '벤치프레스', weight: '60', sets: 1, reps: 15, link: 'drop' },
  ],
  '2026-11-01': [{ exercise: '벤치프레스', weight: '100', sets: 1, reps: 3 }],
  '2026-11-20': [{ exercise: '벤치프레스', weight: '80', sets: 1, reps: 20 }],   // 앞날
  '2026-11-05': [{ exercise: '푸시업', weight: '맨몸', sets: 3, reps: 20 }],
};
const at = (row) => sameWeightBest(W, row, TODAY);

ok('전보다 많으면 뜬다', at({ exercise: '벤치프레스', weight: 80, reps: 10 }),
  { exercise: '벤치프레스', kg: 80, reps: 10, prevReps: 9, prevDate: '2026-10-21' });
ok('  앞날 20회는 안 센다', at({ exercise: '벤치프레스', weight: 80, reps: 10 })?.prevReps, 9);
ok('같은 횟수면 안 뜬다', at({ exercise: '벤치프레스', weight: 80, reps: 9 }), null);
ok('적으면 안 뜬다', at({ exercise: '벤치프레스', weight: 80, reps: 5 }), null);
ok('**그 무게로 처음이면 안 뜬다**', at({ exercise: '벤치프레스', weight: 82.5, reps: 10 }), null);
ok('kg 은 숫자로 견준다 (「80.0」)', at({ exercise: '벤치프레스', weight: '80.0', reps: 10 })?.prevReps, 9);
ok('이름 앞뒤 공백은 같은 운동', at({ exercise: ' 벤치프레스 ', weight: 80, reps: 10 })?.prevReps, 9);
ok('드롭 줄은 안 띄운다', at({ exercise: '벤치프레스', weight: 80, reps: 10, link: 'drop' }), null);
ok('  견줄 때도 드롭 줄은 뺀다 (60kg 15회는 드롭)', at({ exercise: '벤치프레스', weight: 60, reps: 16 }), null);
ok('맨몸은 안 띄운다 (최고 기록 띠가 횟수로 센다)', at({ exercise: '푸시업', weight: '맨몸', reps: 25 }), null);
ok('무게 0 은 안 띄운다', at({ exercise: '벤치프레스', weight: 0, reps: 30 }), null);
ok('기록이 없으면 안 띄운다', sameWeightBest({}, { exercise: '벤치프레스', weight: 80, reps: 10 }, TODAY), null);
ok('같은 횟수가 둘이면 가까운 날', sameWeightBest({
  '2026-10-01': [{ exercise: '스쿼트', weight: '100', reps: 5 }],
  '2026-11-01': [{ exercise: '스쿼트', weight: '100', reps: 5 }],
}, { exercise: '스쿼트', weight: 100, reps: 6 }, TODAY)?.prevDate, '2026-11-01');

// 화면이 이어 붙인 자리 — 최고 기록 띠가 안 뜰 때만 · 오늘만 · 알림을 켠 사람만
{
  const page = fs.readFileSync('src/pages/TrainPage.jsx', 'utf-8');
  ok('운동 화면이 최고 기록이 없을 때만 부른다', /prBanner && !pr\?\.prev && isToday && !asCardio/.test(page), true);
  ok('  고치기 · 고르기에서 지운다', (page.match(/setSameBest\(null\)/g) || []).length >= 2, true);
  ok('  두 띠를 낭독기가 읽는 자리에 둔다', /role="status" aria-live="polite">\s*<PersonalRecordBanner[\s\S]{0,200}?<SameWeightBanner/.test(page), true);
  const banner = fs.readFileSync('src/components/SameWeightBanner.jsx', 'utf-8');
  ok('말이 정한 대로다 (「이 무게로는 처음」이 아니다)', /kg 으로 가장 많이 했어요 · \{best\.reps\}회/.test(banner) && !/처음이에요/.test(banner), true);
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
      { encoding: 'utf-8', env: { ...process.env, SAMEWEIGHT_REVERT: 번호 || '' } });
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
