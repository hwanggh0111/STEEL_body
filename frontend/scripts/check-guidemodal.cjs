// **덮개가 처음 한 번만 뜨는가 — 닫는 길 셋을 다 돌려본다** (2026-11-30 · 맵시)
//
//   npm run guidemodal     (npm run check 에도 들어 있다)
//
// ── 왜 이 자가 생겼나 ──
//
// 주인이 「로그아웃하고 새로 로그인해서 떠봐」 했다. 사람이 눌러 보는 것은 라이브
// 전수의 몫이고(헤드리스는 안 쓴다), **코드로 돌려 볼 수 있는 것은 여기서 돌린다.**
//
// 이 덮개가 틀어지는 꼴은 둘 다 조용하다 —
//
//   ⑴ **다시 안 뜬다** — 「봤다」를 너무 일찍/널리 적으면 처음 온 사람이 못 본다
//   ⑵ **매번 뜬다** — 닫는 길(확인 · `Esc` · 바깥 누르기) 중 하나가 「봤다」를 안
//      적으면 그 길로 닫은 사람에게 **다음 로그인마다** 뜬다. 알림이 아니라 방해다
//
// 그래서 **진짜 함수를 불러** 돌린다. `data/appGuide.js` 의 두 손(`안내봤나` ·
// `안내봤다적기`)을 가짜 기기 저장소에 얹어 부르고, 덮개 쪽은 **닫는 길 셋이 같은
// 손(`닫기`)을 쓰는지**를 글로 본다 — JSX 를 띄우지 않고도 그 셋이 갈라지면 잡힌다.

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

let bad = 0;
const ok = (name, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) bad += 1;
  console.log((pass ? 'OK   ' : 'FAIL ') + name + ' → ' + JSON.stringify(got)
    + (pass ? '' : ' (기대: ' + JSON.stringify(want) + ')'));
};

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const 읽기 = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');

// ── 가짜 기기 저장소에 **진짜 손**을 얹는다 ──
const 묶기 = (담기나) => {
  const out = path.join(ROOT, '.guideseen.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(SRC, 'data', 'appGuide.js')],
    bundle: true, format: 'cjs', outfile: out, platform: 'node', logLevel: 'silent',
  });
  const 저장 = new Map();
  global.localStorage = {
    getItem: (k) => (저장.has(k) ? 저장.get(k) : null),
    setItem: (k, v) => { if (!담기나) throw new Error('담을 수 없는 기기'); 저장.set(k, String(v)); },
    removeItem: (k) => { 저장.delete(k); },
  };
  delete require.cache[out];
  const m = require(out);
  fs.unlinkSync(out);
  return { ...m, 저장 };
};

console.log('── 처음 들어온 사람에게 뜨는가 ──');
{
  const g = 묶기(true);
  ok('아직 안 봤다 → 덮개가 뜬다', !g.안내봤나(), true);
  g.안내봤다적기();
  ok('  「확인」을 누른 뒤 → 안 뜬다', g.안내봤나(), true);
  // **로그아웃하면 지워진다** — 그 지우는 쪽은 `authStore` 가 `PER_USER_KEYS` 로 한다.
  // 여기서는 그 효과(열쇠가 지워지는 것)만 흉내 내어 **다음 사람에게 다시 뜨는지** 본다
  g.저장.clear();
  ok('  로그아웃 뒤(열쇠가 지워지면) → 다시 뜬다', !g.안내봤나(), true);
}

console.log('\n── 담을 수 없는 기기에서는 ──');
{
  const g = 묶기(false);
  // 사생활 창 · 저장을 막아둔 브라우저. 적을 수 없으니 「한 번」을 지킬 수가 없다 —
  // 그때는 **안 띄운다**(「한 번」이라 적어놓고 매번 띄우는 쪽이 더 나쁘다)
  ok('안 뜬다 (매번 뜨는 것보다 낫다)', g.안내봤나(), true);
  // 던지지 않는 것까지 본다 — 모듈 맨 위에서 던지면 **앱이 흰 화면**이 된다
  let 던졌나 = false;
  try { g.안내봤다적기(); } catch { 던졌나 = true; }
  ok('  적으려다 던지지 않는다 (흰 화면이 안 된다)', 던졌나, false);
}

console.log('\n── 닫는 길 셋이 다 「봤다」를 적는가 ──');
{
  const 덮개 = 읽기('components', 'GuideModal.jsx');
  // 닫는 손 한 벌 — 그 안에서 적는다
  ok('닫는 손이 「봤다」를 적는다',
    /const 닫기 = \(\) => \{\s*안내봤다적기\(\);\s*onClose\(\);/.test(덮개), true);
  // ⑴ 확인 단추 ⑵ Esc(`useModalFocus` 의 `onClose`) ⑶ 바깥 누르기 — **셋이 같은 손**
  ok('  「확인」 단추가 그 손을 쓴다', /ref=\{확인단추\}[\s\S]{0,160}onClick=\{닫기\}/.test(덮개), true);
  ok('  Esc 가 그 손을 쓴다 (`useModalFocus` 에 넘긴다)',
    /useModalFocus\([\s\S]{0,80}onClose: 닫기/.test(덮개), true);
  ok('  바깥 누르기가 그 손을 쓴다',
    /e\.target === e\.currentTarget\) 닫기\(\)/.test(덮개), true);
  // 줄을 눌러 나가는 것도 본 것이다 — 그 길로 나간 사람에게 또 띄우면 방해다
  ok('  줄을 눌러 나가도 적는다', /const 가기 = \([^)]*\) => \{ 안내봤다적기\(\);/.test(덮개), true);
  // 뜰지 말지를 **매 렌더에 읽으면 안 닫힌다** — 「확인」이 적은 값을 그 자리에서
  // 다시 읽어 `안내` 가 또 true 가 된다. 늦은 첫값으로 한 번만 읽는다
  const 홈 = 읽기('pages', 'HomePage.jsx');
  ok('홈이 처음 그릴 때 한 번만 읽는다',
    /useState\(\(\) => !안내봤나\(\)\)/.test(홈), true);
  ok('  홈이 그 덮개를 띄운다', /\{안내 && <GuideModal onClose=\{\(\) => set안내\(false\)\}/.test(홈), true);
  // 보내지 않는다 — 길은 「들고 온 자리 > 홈」 끝이다 (`afterAuth.js` 머리글)
  const 길 = 읽기('data', 'afterAuth.js');
  ok('가입 뒤 안내 화면으로 **보내지 않는다**', /appGuide/.test(길), false);
}

console.log('');
if (bad === 0) console.log('처음 한 번만 뜨고, 닫는 길 셋이 다 적습니다');
else console.log(bad + '건 FAIL');
process.exit(bad === 0 ? 0 : 1);
