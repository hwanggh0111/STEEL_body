// **글자를 키우면 그릇도 자라는가** (2026-11-27 · 맵시)
//
//   npm run zoom     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 안드로이드 WebView 는 시스템 글자 크기를 `textZoom` 으로 먹인다 — **`px` 로 적은
// 글자에도** 먹는다. 그래서 폰 설정에서 글자를 150~200% 로 키우면 이 앱의 글자는
// 전부 1.5~2배가 되는데, `width: 16` · `height: 32` 처럼 **px 로 박은 그릇은 그대로**다.
// 글자만 자라고 그릇이 안 자라면 **칸을 넘거나 잘린다.**
//
// 11/18 에 제보함 체크칸의 ✓ 가 **아래로 밀려 칸을 벗어난** 것을 고쳤는데(`lineHeight`),
// 그때 고친 것은 밀림이고 **넘침은 남아 있었다** — 16px 네모에 11px ✓ 는 200% 면
// 22px 다. 11/27 에 전수로 재니 같은 꼴이 다섯이었다.
//
// ── 어떻게 고치나 ──
//
//     width: 'max(16px, 1.45em)'
//
// 작은 글자에서는 **px 가 이겨** 꼴과 닿는 자리를 지키고, 글자를 키우면 **em 이 이겨**
// 그릇이 같이 자란다. `em` 은 그 칸의 글자 크기를 따르므로 `textZoom` 에 같이 밀린다.
//
// ── 무엇을 보는가 ──
//
// `style={{ … fontSize: N … }}` 에 **px 로 박힌 `height`** 가 있고, 글자가 200% 로
// 자랄 때(줄상자 1.2 로 봐서) 그 높이를 넘으면 울린다.
//
// ── ★ **그물에 구멍 셋이 있었다** ── (2026-12-01 · 맵시)
//
// 12/1 에 라이브 UI 를 받아보려다 **배포본이 11/17 판**인 것을 보고(그날 것은 아직
// 안 나갔다), 눈 대신 **자부터** 다시 쟀다. 넷(정지 단추 · 유산소 안내 · 글자 200% ·
// 스플래시)이 **전부 0건 통과**였는데, **0건은 통과가 아니다** — 자가 안 보는 쪽이
// 0 을 내는 것과 없는 것은 다르다. 세 구멍이 나왔다:
//
//   ⑴ **CSS 파일을 아예 안 봤다.** `.jsx` 의 `style={{}}` 만 훑는다. `globals.css` 에
//      `height: 32px` + `font-size: 14px` 를 적으면 **그물 밖**이다 (2절)
//   ⑵ **폭을 안 봤다.** 위 글에 「`nowrap` + 박힌 폭은 0곳」이라 적혀 있었는데, 그 셈은
//      **앞뒤 몇 줄**을 같은 칸으로 본 것이었다. **같은 style 덩이**로 좁혀 다시 세니
//      **2곳**이다 — 둘 다 지금은 옳은 꼴이라 **고칠 것이 아니라 까닭 적어 비킬 것**이다.
//      그래야 다음에 **까닭 없는 세 번째**가 들어올 때 걸린다 (3절)
//   ⑶ **props 로 넘기는 키·글자를 못 봤다.** `<Avatar size={26} fontSize={13} />` 는
//      `style={{}}` 이 아니라 **props** 다. 그 안은 11월에 이미
//      `overflow: hidden` + `lineHeight: 1` 로 막아뒀는데 **그 고침을 지키는 자가
//      없었다** — 누가 지우면 머리글자가 동그라미 밖으로 다시 나간다 (4절)
//
// **폭은 키와 다르게 본다.** 글자는 가로로 접히므로(`nowrap` 이 아니면) 폭이 박혀도
// 넘치지 않는다. 그래서 보는 것은 **`nowrap` + 박힌 상한**(`width` · `maxWidth`)
// 하나다. `minWidth` 는 **하한이라 내용만큼 자란다** — 그 꼴은 옳다.
//
// ── 비키는 자리 ──
//
// **닿는 자리(터치 과녁)는 px 가 맞다.** 44 를 지키려고 깔아둔 칸을 `em` 으로 바꾸면
// 작은 글자에서 과녁이 줄어든다. 그 칸은 `tap-box` · `tap-round` 로 적혀 있고,
// 조용히 빼지 않고 **세어서 적는다** — 그래야 다음 사람이 「왜 이건 안 걸리나」를 안 묻는다.
//
// ★ **다른 자가 그 수를 읽고 있으면 px 로 둔다** (11/27 에 밟았다)
//
// 「맨 위로」 단추(`Layout.jsx`)를 `max(40px, 2.2em)` 으로 바꿨더니 `check-layer` 의
// 「본문이 떠 있는 것만큼 비키는가」가 **단추 키를 못 찾겠다**고 울었다. 그 자가 옳았다 —
// 본문 아래 여백은 **그 키를 읽어** 깔린다. 단추가 글자를 따라 88 까지 자라면 여백은
// 그대로여서 **맨 아래 글이 단추에 깔린다.** 그릇을 자라게 하는 것이 늘 맞는 게 아니다:
// **그 수를 베껴 쓰는 자리가 있으면** 키는 px 로 두고, 넘침은 다른 길로 막는다
// (거기서는 ↑ 한 글자라 flex 가 가운데 앉혀 잘리지 않는다). 자 둘이 서로를 잡아줬다.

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

/** 그 자리를 감싼 가장 안쪽 중괄호 덩이 */
const 덩이 = (글, at) => {
  let 깊이 = 0;
  let 시작 = -1;
  for (let i = at; i >= 0; i--) {
    const c = 글[i];
    if (c === '}') 깊이 += 1;
    else if (c === '{') { if (깊이 === 0) { 시작 = i; break; } 깊이 -= 1; }
  }
  if (시작 < 0) return null;
  깊이 = 0;
  for (let i = 시작; i < 글.length; i++) {
    const c = 글[i];
    if (c === '{') 깊이 += 1;
    else if (c === '}') { 깊이 -= 1; if (깊이 === 0) return 글.slice(시작, i + 1); }
  }
  return null;
};

/** `이름: 숫자` 를 읽는다. `max(16px, 1.45em)` 처럼 **식으로 적힌 것은 안 읽는다** */
const 박힌수 = (덩, 이름) => {
  const m = new RegExp('(?<![a-zA-Z-])' + 이름 + "\\s*:\\s*(\\d+(?:\\.\\d+)?)\\s*[,}]").exec(덩);
  return m ? Number(m[1]) : null;
};

const 난것 = [];
const 비킨것 = [];

// ── ★ **셈 0 은 통과가 아니다 — 모집단을 센다** ── (2026-12-01 · 정석)
//
// 이 자의 네 절이 전부 `→ []` 만 찍고 **몇 자리를 봤는지**를 안 말했다. 식이 조용히
// 꺼지면(파일 꼴이 바뀌어 `style={{` 를 못 찾거나, 길이 바뀌어 훑기가 0개를 돌거나)
// **출력이 글자 하나 다르지 않다** — `[]` 이고 통과다.
//
// `--되돌려` 는 이 구멍을 막지 못한다. 그쪽은 **글을 직접 먹이므로** 훑기가 0개를
// 돌아도 멀쩡히 통과한다. 즉 식은 지켜지는데 **모집단은 안 지켜진다.**
//
// 그래서 본 것을 센다. 수는 **지금보다 크게 줄면 울리게** 잡는다 — 정확한 수를
// 박으면 화면이 하나 늘 때마다 자가 울어 사람이 수를 올리는 일만 하게 된다.
const 센것 = { 파일: 0, 칸: 0 };

const 훑기 = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { 훑기(full); continue; }
    if (!/[.]jsx$/.test(f.name)) continue;
    센것.파일 += 1;
    const 글 = fs.readFileSync(full, 'utf8');
    const 이름 = path.relative(ROOT, full).split(path.sep).join('/');
    for (const m of 글.matchAll(/style=\{\{/g)) {
      const 덩 = 덩이(글, m.index + 7);
      if (!덩) continue;
      센것.칸 += 1;
      const 글자 = 박힌수(덩, 'fontSize');
      if (!글자) continue;                 // 글자가 없는 칸은 넘칠 글자도 없다
      const 높이 = 박힌수(덩, 'height');
      if (높이 === null) continue;         // 안 박았으면 내용만큼 자란다 — 옳은 꼴이다
      // 200% 로 자란 글자가 줄상자(1.2)까지 쳐서 그릇을 넘는가
      const 자란것 = 글자 * 2 * 1.2;
      if (자란것 <= 높이) continue;
      const 줄 = 글.slice(0, m.index).split('\n').length;
      const 말 = 이름 + ':' + 줄 + ` (height ${높이} · fontSize ${글자} → 200% 면 ${Math.round(자란것)}px)`;
      // 그 수를 **다른 자가 읽고 있는** 칸 (위 머리글의 ★). 이 갈래를 **먼저** 본다 —
      // 뒤에 두면 둘레에 다른 `tap-box` 단추가 있을 때 까닭이 「닿는 자리」로 잘못 붙는다.
      // 범위를 넉넉히 본다 — 그 자리에 **까닭을 적은 주석**이 들어가면 그만큼 밀린다
      if (/aria-label="맨 위로"/.test(글.slice(m.index, m.index + 2000))) {
        비킨것.push(말 + ' ← 본문 여백이 이 키를 읽는다 (`check-layer`)');
        continue;
      }
      // **닿는 자리는 px 가 맞다** — 그 태그에 `tap-box` · `tap-round` 로 적혀 있다
      const 둘레 = 글.slice(Math.max(0, m.index - 500), m.index);
      if (/tap-box|tap-round/.test(둘레)) { 비킨것.push(말 + ' ← 닿는 자리'); continue; }
      난것.push(말);
    }
  }
};

console.log('── 글자를 200% 로 키우면 그릇을 넘는 칸 ──');
훑기(SRC);
// ★ 모집단이 살아 있는가 — 이것이 먼저다. 0 이면 아래 `[]` 는 **눈먼 0** 이다
ok('★ 모집단이 살아 있다 (jsx 파일 · `style={{` 칸)', 센것.파일 > 40 && 센것.칸 > 300, true);
console.log(`       본 것: jsx ${센것.파일}개 · \`style={{\` 칸 ${센것.칸}곳`);
ok('px 로 박힌 그릇 안에서 글자가 넘치는 자리', 난것, []);
console.log('     ↑ 걸리면 `width: 16` 을 **`max(16px, 1.45em)`** 꼴로 바꾼다 —');
console.log('       작은 글자에서는 px 가 이기고(꼴·닿는 자리), 키우면 em 이 이겨 같이 자란다');
if (비킨것.length) {
  console.log('     까닭을 적어 비킨 칸 ' + 비킨것.length + '곳 (까닭은 줄 끝에 적었다):');
  for (const x of 비킨것) console.log('       · ' + x);
}

// ── 고친 자리가 **식으로 적혀 있는가** ──
// 위 검사는 「px 가 박혀 있다」만 본다. 그래서 `max()` 를 그냥 지워도 **px 가 아니라
// 사라진 꼴**(`width` 없음)이면 안 울린다 — 그 되돌림까지 잡으려면 자리를 못 박아야 한다.
console.log('');
console.log('── 11/27 에 그릇을 식으로 바꾼 자리 셋이 그대로인가 ──');
const 식자리 = [
  ['src/pages/support/ReportBox.jsx', '제보함 체크칸 ✓'],
  ['src/pages/LoginPage.jsx', '돌아온 사람 머리글자 동그라미'],
  ['src/pages/OauthEmailPage.jsx', '소셜 제공자 마크'],
  // 「맨 위로」는 **일부러 px 다** (머리글의 ★) — 여기 적으면 그 판단과 반대로 운다
];
const 식없는것 = [];
for (const [파일, 무엇] of 식자리) {
  const 글 = fs.readFileSync(path.join(ROOT, 파일), 'utf8');
  if (!/width:\s*'max\(\d+px,\s*[\d.]+em\)'/.test(글)) 식없는것.push(파일 + ' — ' + 무엇);
}
ok('세 자리가 `max(px, em)` 으로 적혀 있다', 식없는것, []);

// ── 2절. **CSS 에 박힌 그릇** ── (2026-12-01 · 맵시)
//
// 위 1절은 `.jsx` 만 훑는다. 같은 잘못을 `globals.css` 에 적으면 안 걸렸다.
// CSS 는 **규칙 덩이**(`선택자 { … }`)마다 본다 — 한 덩이 안에 박힌 키와 글자가
// 함께 있을 때만 셈이 선다. **주석을 먼저 걷는다** — 이 집의 CSS 는 머리글이 길고
// 거기에 `height: 32px` 같은 글이 들어 있다 (`check-type` 이 11/17·11/20 에 밟은 그 꼴).
const css주석걷기 = (글) => {
  let 밖 = '';
  let i = 0;
  for (;;) {
    const a = 글.indexOf('/*', i);
    if (a < 0) return 밖 + 글.slice(i);
    밖 += 글.slice(i, a);
    const b = 글.indexOf('*/', a + 2);
    if (b < 0) return 밖;
    i = b + 2;
  }
};

/** CSS 한 장에서 200% 에 넘치는 덩이를 센다 */
const css난것 = (글, 이름) => {
  const 난 = [];
  const 덩이들 = css주석걷기(글).split('}');
  for (const 덩 of 덩이들) {
    const 키 = /(?:^|[;{\s])(height|max-height)\s*:\s*(\d+(?:\.\d+)?)px/.exec(덩);
    const 글자 = /font-size\s*:\s*(\d+(?:\.\d+)?)px/.exec(덩);
    if (!키 || !글자) continue;
    const 자란것 = Number(글자[1]) * 2 * 1.2;
    if (자란것 <= Number(키[2])) continue;
    const 선택자 = (덩.split('{')[0] || '').trim().split('\n').pop().trim();
    난.push(이름 + '  ' + 선택자 + ' {' + 키[1] + ': ' + 키[2] + 'px · font-size: '
      + 글자[1] + 'px → 200% 면 ' + Math.round(자란것) + 'px}');
  }
  return 난;
};

console.log('');
console.log('── CSS 에 박힌 그릇도 글자를 따라오는가 ──');
const css난전부 = [];
const css훑기 = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { css훑기(full); continue; }
    if (!/[.]css$/.test(f.name)) continue;
    const 이름 = path.relative(ROOT, full).split(path.sep).join('/');
    css난전부.push(...css난것(fs.readFileSync(full, 'utf8'), 이름));
  }
};
css훑기(SRC);
ok('CSS 규칙 안에서 글자가 그릇을 넘는 자리', css난전부, []);

// ── 3절. **`nowrap` + 박힌 상한** ── (2026-12-01 · 맵시)
//
// 글자는 가로로 접히므로 폭이 박혀도 보통은 안 넘친다. **접지 말라고 적어둔 칸**
// (`nowrap`)만 다르다 — 거기서 폭이 박혀 있으면 글자가 자랄 때 **잘리거나 삐져나간다.**
//
// `minWidth` 는 보지 않는다 — **하한이라 내용만큼 자란다**(그 꼴이 옳다).
// 그리고 `textOverflow: 'ellipsis'` 가 적혀 있으면 **줄여 보여주는 것이 뜻**이라
// 비킨다 — 머리의 별명처럼 긴 것을 일부러 「…」로 끊는 자리다. 비킴은 **세어서 적는다.**
const 폭난것 = (글, 이름) => {
  const 난 = [];
  const 비킨 = [];
  for (const m of 글.matchAll(/style=\{\{/g)) {
    const 덩 = 덩이(글, m.index + 7);
    if (!덩 || !/nowrap/.test(덩)) continue;
    const 폭 = 박힌수(덩, 'width') ?? 박힌수(덩, 'maxWidth');
    if (폭 === null) continue;            // 안 박았거나 식으로 적었으면 자란다
    if (폭 <= 2) continue;                // `width: 1` 은 flex 요령이지 글자 그릇이 아니다
    const 줄 = 글.slice(0, m.index).split('\n').length;
    const 글자 = 박힌수(덩, 'fontSize');
    const 말 = 이름 + ':' + 줄 + ' (폭 ' + 폭 + ' · nowrap'
      + (글자 ? ' · fontSize ' + 글자 : '') + ')';
    if (/textOverflow:\s*'ellipsis'/.test(덩)) {
      비킨.push(말 + ' ← 줄여 보여주는 것이 뜻이다 (「…」로 끊는다)');
      continue;
    }
    난.push(말);
  }
  return { 난, 비킨 };
};

console.log('');
console.log('── 접지 말라고 적어둔 칸의 폭 ──');
const 폭난전부 = [];
const 폭비킨전부 = [];
const 폭훑기 = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { 폭훑기(full); continue; }
    if (!/[.]jsx$/.test(f.name)) continue;
    const 이름 = path.relative(ROOT, full).split(path.sep).join('/');
    const { 난, 비킨 } = 폭난것(fs.readFileSync(full, 'utf8'), 이름);
    폭난전부.push(...난);
    폭비킨전부.push(...비킨);
  }
};
폭훑기(SRC);
ok('`nowrap` 인데 폭이 박혀 글자가 잘리는 자리', 폭난전부, []);
if (폭비킨전부.length) {
  console.log('     까닭을 적어 비킨 칸 ' + 폭비킨전부.length + '곳:');
  for (const x of 폭비킨전부) console.log('       · ' + x);
}

// ── 4절. **props 로 넘기는 키와 글자** ── (2026-12-01 · 맵시)
//
// `<Avatar size={26} fontSize={13} />` 는 `style={{}}` 이 아니라 **props** 라 1절의
// 그물에 안 걸린다. 26px 동그라미에 13px 글자는 **200% 면 26px** 이라 꽉 찬다 —
// 그래서 그 안에 `overflow: hidden` 과 `lineHeight: 1` 이 **일부러** 적혀 있다
// (11월에 머리글자가 동그라미 밖으로 나간 것을 그렇게 막았다).
// 지키는 자가 없으면 **누가 그 두 줄을 지울 때 조용히 되돌아간다.**
console.log('');
console.log('── 동그라미 안의 머리글자가 밖으로 안 나가는가 ──');
const 아바타난것 = (글) => {
  const 난 = [];
  const at = 글.indexOf('const Avatar =');
  if (at < 0) return ['`Avatar` 를 못 찾겠다 — 이름이 바뀌었으면 이 자도 고친다'];
  const 몸 = 글.slice(at, at + 1600);
  if (!/overflow:\s*'hidden'/.test(몸)) 난.push('`overflow: hidden` 이 없다 — 머리글자가 동그라미 밖으로 나간다');
  if (!/lineHeight:\s*1\b/.test(몸)) 난.push('`lineHeight: 1` 이 없다 — 줄상자가 글자를 아래로 밀어낸다');
  const 부름 = /<Avatar\s+size=\{(\d+)\}\s+fontSize=\{(\d+)\}/.exec(글);
  if (!부름) 난.push('`<Avatar size fontSize />` 를 못 찾겠다 — 부르는 꼴이 바뀌었다');
  else if (Number(부름[2]) * 2 > Number(부름[1]) * 2) 난.push('글자가 동그라미보다 크다');
  return 난;
};
ok('동그라미가 글자를 가둔다 (`overflow` · `lineHeight`)',
  아바타난것(fs.readFileSync(path.join(SRC, 'components/Layout.jsx'), 'utf8')), []);

// ── `--되돌려` ── 일부러 어긋낸 꼴을 먹여 **빨개지는지** 본다.
// 0 건은 통과가 아니다 — 자가 **볼 줄 아는지**를 따로 증명한다 (12/1 · 맵시)
if (process.argv.includes('--되돌려')) {
  console.log('');
  console.log('── 되돌려-FAIL (일부러 어긋낸 꼴을 먹인다) ──');
  const 울어야한다 = (무엇, got) => {
    const pass = got.length > 0;
    if (!pass) bad += 1;
    console.log((pass ? 'OK   ' : 'FAIL ') + '울어야 한다 — ' + 무엇
      + ' → ' + (pass ? got.length + '건' : '**조용하다**'));
    for (const x of got) console.log('       · ' + x);
  };
  울어야한다('CSS 에 height 20px + font-size 14px',
    css난것('.고친것 { height: 20px; font-size: 14px; }', '(먹인 것)'));
  울어야한다('CSS 머리글이 아니라 알맹이에 적힌 것만 센다',
    css난것('/* height: 20px; font-size: 14px; 라고 적어둔 글 */\n.참 { height: 20px; font-size: 14px; }', '(먹인 것)'));
  울어야한다('nowrap + maxWidth 90 인데 「…」가 없다',
    폭난것("<span style={{ fontSize: 13, maxWidth: 90, whiteSpace: 'nowrap' }}>x</span>", '(먹인 것)').난);
  울어야한다('동그라미에서 overflow 를 지우면',
    아바타난것("const Avatar = ({ size, fontSize }) => (<div style={{ width: size, height: size, lineHeight: 1, fontSize }}>{initial}</div>);\n<Avatar size={26} fontSize={13} />"));
  울어야한다('동그라미에서 lineHeight 를 지우면',
    아바타난것("const Avatar = ({ size, fontSize }) => (<div style={{ width: size, height: size, overflow: 'hidden', fontSize }}>{initial}</div>);\n<Avatar size={26} fontSize={13} />"));
  // 조용해야 하는 쪽도 함께 본다 — **울기만 하는 자는 거짓을 못 가린다**
  const 조용해야한다 = (무엇, got) => {
    const pass = got.length === 0;
    if (!pass) bad += 1;
    console.log((pass ? 'OK   ' : 'FAIL ') + '조용해야 한다 — ' + 무엇
      + ' → ' + (pass ? '조용하다' : JSON.stringify(got)));
  };
  조용해야한다('CSS 에 height 를 식으로 적으면',
    css난것('.참 { height: max(20px, 2.4em); font-size: 14px; }', '(먹인 것)'));
  조용해야한다('nowrap + minWidth (하한이라 자란다)',
    폭난것("<button style={{ fontSize: 12, minWidth: 44, whiteSpace: 'nowrap' }}>남</button>", '(먹인 것)').난);
  조용해야한다('nowrap + 폭 + 「…」 (줄여 보여주는 것이 뜻이다)',
    폭난것("<span style={{ fontSize: 13, maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>별명</span>", '(먹인 것)').난);
}

console.log('');
if (bad === 0) console.log('글자를 키워도 그릇이 따라옵니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
