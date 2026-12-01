// ── **남의 줄에 손이 닿는 길이 있는가** ── (2026-11-30 · 벼림 · 주인 「마저 봐봐」)
//
//   npm run ownrow   (backend/ · `npm run check` 에도 들어 있다)
//
// 11/30 에 「여러 길 중 한 길만 가림이 빠진」 꼴을 둘 잡았다 — 막힌 계정이 소셜로
// 들어오던 것(`5914ade`)과 그 전 로그인 길(`0c9b94a`, 정석). **그 꼴이 더 있나**를
// 전수로 깔면서 세운 자다. 깐 축은 셋이고, **셋 다 이번에는 깨끗했다** —
// 그래서 이 자는 **그 깨끗함을 지키는 자**다(길이 늘 때 운다).
//
//   ① 관리자 전용 길에 `adminAuth` 가 붙었는가 (가림 없는 길은 **읽기 · 제보**뿐이어야)
//   ② `:id` 를 받는 길이 **그 줄이 내 것인지** 보는가 (`req.userId` 를 넘기는가)
//   ③ `userId` 를 받는 `update*` · `delete*` 손이 **그것으로 거르는가**
//
// ── 거짓으로 울지 않으려고 둔 선 ──
//
// 처음 손으로 깔 때 **거짓 양성이 일곱**이었다. 두 가지를 몰랐다 —
//
//   · 길의 손이 **마흔 줄보다 길다.** `inbody.js` 의 `PUT /:id` 는 유효성 검사가
//     길어서 `db.updateInbody(id, req.userId, …)` 가 **42줄 뒤**에 있었다.
//     그래서 **다음 `router.` 까지**를 그 길의 몸통으로 본다
//   · 거르는 꼴이 **둘**이다. `user_id === userId` 로 견주는 쪽과, **색인**
//     (`rowsOf('workouts', userId)`)에서 꺼내는 쪽. 뒤쪽이 더 빠르고 더 많이 쓰인다
//     (2026-09-18 에 10.5ms → 0.2ms 로 바꾼 그 길) — 그것을 모르면 `getWorkouts` ·
//     `getInbody` 가 **구멍으로 보인다**
//
// **비킴에는 까닭을 적는다** — 아래 `공개길` · `더하는손` 이 그것이다. 까닭이 있으면
// 다음 사람이 왜 비켰는지 묻지 않는다(11/30 맵시가 `check-aria` 2절에 쓴 그 결).
//
// 되돌려-FAIL: `--되돌려` 를 주면 **거르는 꼴 둘 중 색인 쪽을 모르는 판**으로 돌린다
// → ③ 이 FAIL 로 울어야 한다(거짓 양성을 일부러 되살려, 이 자가 **그 둘을 다 알아야**
// 선다는 것을 보인다).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const ROUTES = path.join(ROOT, 'backend', 'src', 'routes');
const DBJS = path.join(ROOT, 'backend', 'src', 'db.js');
const 색인모름 = process.argv.includes('--되돌려');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};
if (색인모름) console.log('── 되돌려: 거르는 꼴 중 **색인 쪽**을 모르는 판으로 돈다 — 아래에 FAIL 이 있어야 한다 ──');

/** 한 라우터 파일의 길들 — 몸통은 **다음 `router.` 까지**다 (위 머리글의 그 까닭) */
function 길들(글) {
  const 줄들 = 글.split(/\r?\n/);
  const 머리 = [];
  줄들.forEach((l, i) => {
    const m = l.match(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'(.*)$/);
    if (m) 머리.push({ 법: m[1].toUpperCase(), 길: m[2], 뒤: m[3], 줄: i });
  });
  return 머리.map((h, k) => {
    const 끝 = k + 1 < 머리.length ? 머리[k + 1].줄 : 줄들.length;
    return Object.assign({}, h, { 몸통: 줄들.slice(h.줄, 끝).join('\n') });
  });
}

// ── ⑴ 관리자 길 ────────────────────────────────────────────────────────────
//
//   `adminAuth` 를 쓰는 파일 안에서 **가림이 없는 길**은 공개된 길이다.
//   공개가 **맞는** 것만 여기 적는다 — 까닭과 함께. 새 길이 늘면 이 목록에 없어서 운다
const 공개길 = {
  'clientErrors.js POST /': '화면이 흰 화면이 됐을 때 **로그인 전에도** 보낼 수 있어야 한다 (분당 다섯 건 상한 · 글자 자름 · 개인정보 안 받음)',
  'maintenance.js GET /': '점검 중인지는 **누구나** 알아야 한다 (읽기)',
  'sitePhotos.js GET /': '소개 화면 사진은 **공개**다 (읽기)',
};

console.log('── ① 관리자 전용 길에 가림이 붙었는가 ──');
const 관리자파일 = fs.readdirSync(ROUTES).filter((f) => /\.js$/.test(f)
  && /adminAuth/.test(fs.readFileSync(path.join(ROUTES, f), 'utf8'))).sort();
const 가림없는길 = [];
for (const f of 관리자파일) {
  for (const z of 길들(fs.readFileSync(path.join(ROUTES, f), 'utf8'))) {
    const 머리줄 = z.뒤 + '\n' + z.몸통.split('\n').slice(0, 2).join('\n');
    if (/adminAuth/.test(머리줄)) continue;
    if (/\bauth\b/.test(머리줄)) continue;          // 로그인은 본다 — 관리자 길이 아니다
    가림없는길.push(`${f} ${z.법} ${z.길}`);
  }
}
ok('모집단 — 관리자 가림을 쓰는 파일을 찾았다', 관리자파일.length > 0, true);
ok('★ 가림 없는 길은 **까닭을 적어둔 것뿐**이다',
  가림없는길.filter((s) => !공개길[s]), []);
for (const s of 가림없는길) console.log('       공개  ' + s + '\n             ↳ ' + (공개길[s] || '★ 까닭이 안 적혀 있다'));

// ── ⑵ `:id` 를 받는 길 ─────────────────────────────────────────────────────
console.log('\n── ② `:id` 를 받는 길이 「내 것인지」 보는가 ──');
const 남의줄위험 = [];
let id길수 = 0;
for (const f of fs.readdirSync(ROUTES).filter((x) => /\.js$/.test(x)).sort()) {
  for (const z of 길들(fs.readFileSync(path.join(ROUTES, f), 'utf8'))) {
    if (!/:[A-Za-z]/.test(z.길)) continue;
    id길수 += 1;
    const 머리줄 = z.뒤 + '\n' + z.몸통.split('\n').slice(0, 2).join('\n');
    if (/adminAuth/.test(머리줄)) continue;                 // 관리자는 남의 줄을 본다
    if (/req\.userId/.test(z.몸통)) continue;               // 내 것인지 본다
    // `routines.js GET /:type` 처럼 **공개 자료**를 주는 길은 사람 줄이 아니다
    if (/^(get)$/i.test(z.법) && !/user_id|userId/.test(z.몸통)) {
      console.log('       공개자료  ' + f + ' ' + z.법 + ' ' + z.길 + '  (사람 줄이 아니다)');
      continue;
    }
    남의줄위험.push(`${f} ${z.법} ${z.길}`);
  }
}
ok('모집단 — `:id` 를 받는 길을 찾았다', id길수 > 0, true);
console.log('       ' + id길수 + '개를 깠다');
ok('★ 남의 줄에 닿을 수 있는 길이 없다', 남의줄위험, []);

// ── ⑶ db 손이 그 `userId` 로 **거르는가** ─────────────────────────────────
console.log('\n── ③ `userId` 를 받는 손이 그것으로 거르는가 ──');
//
//   더하는 손은 거를 것이 없다 — **그 줄을 짓는 자리**다. 까닭과 함께 비킨다
const 더하는손 = {
  addAbuseLog: '욕설 기록을 **새로 적는** 자리다 — 거를 남의 줄이 없다',
  addBlacklist: '막을 주소를 **새로 적는** 자리다 — 같은 까닭',
};
const 줄들 = fs.readFileSync(DBJS, 'utf8').split(/\r?\n/);
const 안거르는손 = [];
let 손수 = 0;
줄들.forEach((l, i) => {
  const m = l.match(/^  (update|delete|get|set|add)([A-Za-z]+)\(([^)]*)\)\s*\{/);
  if (!m || !/userId/.test(m[3])) return;
  손수 += 1;
  const 이름 = m[1] + m[2];
  let 깊이 = 0;
  const 몸통 = [];
  for (let j = i; j < 줄들.length; j += 1) {
    몸통.push(줄들[j]);
    깊이 += (줄들[j].match(/\{/g) || []).length - (줄들[j].match(/\}/g) || []).length;
    if (j > i && 깊이 <= 0) break;
  }
  const t = 몸통.join('\n');
  // **거르는 꼴이 둘이다** (위 머리글) — 견주는 쪽과 색인에서 꺼내는 쪽
  const 견준다 = /user_id\s*===?\s*userId|userId\s*===?\s*\w+\.user_id|\.user_id\s*!==\s*userId|userId\s*!==\s*\w+\.user_id/.test(t);
  const 색인 = !색인모름 && /rowsOf\(\s*'[^']+'\s*,\s*userId/.test(t);
  if (!견준다 && !색인 && !더하는손[이름]) 안거르는손.push(이름 + ' (db.js:' + (i + 1) + ')');
});
ok('모집단 — `userId` 를 받는 손을 찾았다', 손수 > 0, true);
console.log('       ' + 손수 + '개를 깠다');
ok('★ 그 `userId` 를 버리는 손이 없다', 안거르는손, []);
for (const [이름, 까닭] of Object.entries(더하는손)) console.log('       비킴  ' + 이름 + '  ↳ ' + 까닭);

console.log(bad === 0 ? '\n모두 통과' : `\n${bad}건 FAIL`);
process.exit(bad === 0 ? 0 : 1);
