// **고른 것을 색으로만 말하지 않는가** (2026-11-27 · 맵시)
//
//   npm run aria     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 이 앱의 고르기 묶음은 `btn-secondary active` 로 **금 테두리**를 켜서 고른 것을
// 말한다. 눈으로는 또렷한데 **화면 읽기로는 네 칸이 똑같이 들린다** — 어느 것이
// 골라져 있는지 알 길이 없다. 11/27 에 전수로 세니 **열여섯**이었다(기간 · 성별 ·
// 스톱워치/타이머 · 휴식 길이 · 인바디 갈래 · 간편/상세 · 요일 · 루틴 갈래 · 부위 ·
// 견줄 것 · 칩 · 날 수).
//
// `aria-pressed={골랐나}` 한 줄이면 「선택됨」으로 읽힌다.
//
// ── `role="tablist"` 로 올리지 않은 까닭 ──
//
// 갈래 둘을 고르는 묶음(스톱워치/타이머 · 기록/비교)은 탭처럼 보인다. 그런데 탭으로
// **선언**하면 `tabpanel` 짝과 **화살표 키 이동**이 따라와야 한다 — 선언만 바꾸고
// 키 이동을 안 넣으면 **선언은 맞고 쓰기는 더 나빠진다**(읽는 도구가 화살표로 옮길
// 수 있다고 알리는데 안 옮겨진다). 지금 필요한 것은 **고른 상태를 전하는 것**이고
// `aria-pressed` 가 그 일을 한다. 탭으로 올리는 것은 키 이동을 같이 넣을 때 한다.
//
// ── 무엇을 보는가 ──
//
// **삼항으로 `active` 를 붙이는** 눌리는 칸에 `aria-pressed`(또는 `aria-selected` ·
// `aria-checked` · `aria-current`)가 있는가. 과녁을 삼항으로 좁히는 것이 중요하다 —
//
//   `className="btn-secondary active"` (고정)   ← **상태가 아니다.** 「랩」 단추처럼
//      늘 켜 두는 **강조**다(`StopwatchSection` · `RoutinePage` 둘). 고를 것이 없으니
//      「선택됨」이라고 말하면 거짓말이 된다
//   `className={`…${고른가 ? ' active' : ''}`}`  ← **상태다.** 여기가 과녁이다
//
// 11/27 에 이 둘을 안 가렸더니 거짓이 셋 섞였다. 거짓으로 울리는 자는 다음 사람이 끈다.

const fs = require('fs');
const path = require('path');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');

/** 여는 태그 하나. `>` 를 글자로 찾으면 **`=>` 에서 끊긴다** — 중괄호·따옴표를 세며 읽는다 */
const 태그읽기 = (글, at) => {
  let q = null;
  let 깊이 = 0;
  for (let i = at; i < 글.length; i++) {
    const c = 글[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '{') { 깊이 += 1; continue; }
    if (c === '}') { 깊이 -= 1; continue; }
    if (깊이 === 0 && c === '>') return 글.slice(at, i + 1);
  }
  return null;
};

const 난것 = [];
const 센것 = { 과녁: 0, 고정: 0 };

const 훑기 = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { 훑기(full); continue; }
    if (!/[.]jsx$/.test(f.name)) continue;
    const 글 = fs.readFileSync(full, 'utf8');
    const 이름 = path.relative(ROOT, full).split(path.sep).join('/');
    for (const m of 글.matchAll(/<(button|div|span|a)\b/g)) {
      const 태그 = 태그읽기(글, m.index);
      if (!태그) continue;
      if (!/onClick=/.test(태그)) continue;
      // **고정 `active` 는 상태가 아니다** — 늘 켜 두는 강조다 (머리글 참고)
      if (/className="[^"]*\bactive\b[^"]*"/.test(태그)) { 센것.고정 += 1; continue; }
      // 삼항으로 `active` 를 붙이는가 — `? ' active' :` 꼴
      if (!/\?\s*'\s*active'|\?\s*"\s*active"|\?\s*'\s+active'/.test(태그)) continue;
      센것.과녁 += 1;
      if (/aria-pressed|aria-selected|aria-checked|aria-current/.test(태그)) continue;
      난것.push(이름 + ':' + 글.slice(0, m.index).split('\n').length);
    }
  }
};

console.log('── 고른 것을 색으로만 말하는 자리 ──');
훑기(SRC);
console.log('     삼항으로 `active` 를 켜는 칸 ' + 센것.과녁 + '곳 · 늘 켜 둔 강조 '
  + 센것.고정 + '곳(상태가 아니라 과녁에서 뺀다)');
// ★ **찍는 것으로는 안 지켜진다** (2026-12-01 · 정석) — 이 자는 셈을 찍기는 했는데
// 단언하지 않았다. 식이 조용히 꺼져 「0곳」이 되어도 **묶음은 통과한다**(아무도 그
// 줄을 읽지 않는다). 수를 단언으로 올린다 — 0 이면 아래 `[]` 는 눈먼 0 이다
ok('★ 모집단이 살아 있다 (삼항으로 `active` 를 켜는 칸)', 센것.과녁 > 5, true);
ok('고른 것을 말하지 않는 자리', 난것, []);
console.log('     ↑ 걸리면 `aria-pressed={골랐나}` 한 줄을 단다 — 금 테두리와 같은 조건을 쓴다');

// ── 2절. **class 가 아니라 꼴로** 고른 것을 켜는 자리 ── (2026-11-30 · 맵시)
//
// 1절은 `btn-secondary active` 를 본다. 그런데 이 집에는 **class 없이 style 로**
// 금색·금 테두리를 칠해 고른 것을 말하는 묶음이 또 있다(관리자 요일 · 기구 칸 ·
// 헬스장 칩 · 공지 갈래 · 주 횟수 · 관리자 탭 카드 …). 11/27 에 1절만 세웠더니
// **여덟 자리가 그물 밖에 있었다** — 11/30 에 세어 전부 달았다.
//
// 과녁: 눌리는 칸(`onClick`)이 **삼항으로 `var(--accent…)`** 를 칠하는데
// `aria-pressed`(또는 -selected · -checked · -current · -expanded)가 없는 것.
//
// ── 그물을 한 번 더 넓혔다 ── (2026-11-30 저녁 · 맵시)
//
// 처음 쓴 과녁은 `\?[^:]*var\(--accent` 였다 — **삼항 바로 뒤에** 금색이 올 때만
// 걸린다. 그런데 이 집에는 꼴을 **펼쳐 얹는** 손이 또 있다 —
//
//   style={{ …, ...(on ? { background: 'var(--accent)' } : null) }}
//
// 여기서는 `?` 와 `var(--accent)` 사이에 **`background:` 의 콜론**이 끼어 `[^:]*`
// 가 끊긴다. 그 구멍에 **해 고르기(`YearWall`) · 요일 프리셋(`RemindersPage`) ·
// 오늘/어제(`TrainPage`) 셋**이 들어 있었다. 「0건은 통과가 아니다」의 그 꼴이다 —
// **자가 0 을 냈는데 자리가 있었다.** 이제 `[\s\S]*` 로 태그 안 어디든 본다.
//
// 비킨 자리는 **까닭과 셈을 여기 적는다**(아래 `비킴`). 금색이 「고른 것」이 아닌
// 자리가 있다 — 도는 중(새로고침) · 위로 올리는 단추 · 끌어다 놓는 중 · 준비됐다
// (찍기) · 확인 단추의 제 색 · ★/☆ **글자로도** 다른 별점 · 글로도 말하는 줄.
//
// **셈을 같이 적는 까닭**: 비킴을 파일 이름으로만 두면 그 파일에 **새로** 생긴
// 자리까지 같이 눈을 감는다(`AdminPage` 는 비킬 것 하나 · 과녁 하나가 같이 있다).
// 센 것보다 많으면 FAIL 한다 — 비켜준 자리가 **늘면** 그것이 새 자리다.
const 비킴 = {
  'src/components/Layout.jsx': { 수: 2, 까닭: '도는 중(새로고침) · 위로 올리는 단추 — 고른 것이 아니다' },
  'src/components/ConfirmModal.jsx': { 수: 1, 까닭: '확인 단추가 제 색을 입은 것 — 고를 것이 없다' },
  'src/components/OverlayCamera.jsx': { 수: 1, 까닭: '찍을 준비가 됐나 — 고른 것이 아니다 (`disabled` 로 들린다)' },
  'src/pages/AdminPage.jsx': { 수: 1, 까닭: '손볼 것이 있나 — 수와 이름을 **글로도** 말한다' },
  'src/pages/ComparePage.jsx': { 수: 1, 까닭: '사진을 끌어다 놓는 중 — 고른 것이 아니다' },
  'src/pages/support/Satisfaction.jsx': { 수: 1, 까닭: '별점은 ★/☆ **글자로도** 다르다 · `aria-label` 이 있다' },
  'src/pages/support/SupportPage.jsx': { 수: 1, 까닭: '「새 답변이 왔습니다」를 **글로도** 말한다' },
};

const 꼴난것 = [];
const 꼴비킨것 = [];
const 비킨셈 = {};
const 꼴훑기 = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { 꼴훑기(full); continue; }
    if (!/[.]jsx$/.test(f.name)) continue;
    const 글 = fs.readFileSync(full, 'utf8');
    const 이름 = path.relative(ROOT, full).split(path.sep).join('/');
    for (const m of 글.matchAll(/<(button|div|span|a)\b/g)) {
      const 태그 = 태그읽기(글, m.index);
      if (!태그) continue;
      if (!/onClick=/.test(태그)) continue;
      // 삼항으로 금색을 칠하는가 — **태그 안 어디든** 본다 (머리글: 11/30 저녁)
      if (!/\?[\s\S]*var\(--accent/.test(태그)) continue;
      if (/aria-pressed|aria-selected|aria-checked|aria-current|aria-expanded/.test(태그)) continue;
      const 자리 = 이름 + ':' + 글.slice(0, m.index).split('\n').length;
      if (비킴[이름]) {
        비킨셈[이름] = (비킨셈[이름] || 0) + 1;
        // **적어둔 셈까지만** 비켜준다 — 그 파일에 새로 생긴 자리는 걸려야 한다
        if (비킨셈[이름] <= 비킴[이름].수) { 꼴비킨것.push(자리 + ' ← ' + 비킴[이름].까닭); continue; }
        꼴난것.push(자리 + ' (비킴에 적어둔 ' + 비킴[이름].수 + '곳보다 많다 — 새 자리다)');
        continue;
      }
      꼴난것.push(자리);
    }
  }
};

console.log('');
console.log('── 고른 것을 **꼴로만** 말하는 자리 (class 없이 style 로 켜는 것) ──');
꼴훑기(SRC);
ok('금색을 칠하면서 말로는 안 하는 자리', 꼴난것, []);
console.log('     ↑ 걸리면 `aria-pressed={on}` 한 줄 — 금색을 켜는 **그 조건**을 쓴다');
if (꼴비킨것.length) {
  console.log('     까닭을 적어 비킨 자리 ' + 꼴비킨것.length + '곳 (금색이 「고른 것」이 아니다):');
  for (const l of 꼴비킨것) console.log('       · ' + l);
}

console.log('');
if (bad === 0) console.log('고른 것이 색 말고도 들립니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
