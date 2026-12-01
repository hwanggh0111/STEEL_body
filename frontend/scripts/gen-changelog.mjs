// 최근 바뀐 것 목록을 git 커밋에서 뽑아 src/data/changelog.json 으로 쓴다.
//
// 손으로 적으면 두 가지가 어긋난다 — 적는 걸 잊거나, 적어놓고 실제와 달라지거나.
// 커밋은 어차피 남기므로 그걸 읽으면 둘 다 안 생긴다.
//
// 실행: npm run changelog  (dev / build 앞에서 자동으로 돈다)
//
// 이 스크립트는 절대 실패로 끝나지 않는다. git 이 없거나 저장소가 아니어도
// 있던 json 을 그대로 두고 조용히 빠진다 — 빌드를 막을 이유가 없다.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../src/data/changelog.json');
// ── **판 번호만 담은 작은 산출물** ── (2026-11-27 · 정석)
//
// 화면이 「지금 무슨 판인가」를 보여야 하는데, 그 수를 `changelog.json` 에서 꺼내면
// **75KB 가 첫 화면 묶음에 따라온다** — 이 집이 10/16 에 `feedData.js` 에서 일부러
// 떼어낸 그 무게다(「고객센터 한 번 여는 데 91KB」). 그래서 **맨 윗 커밋만** 담은
// 작은 파일을 따로 뽑는다. 이것도 **커밋해야 라이브에 간다**(Render 는 얕은 클론).
const BUILD_OUT = resolve(HERE, '../src/data/build.json');
// json 에 담을 개수. 화면에서 몇 개를 보여줄지는 화면이 정한다 (홈페이지는 6줄).
// 8 이었는데, 하루에 커밋 일곱 개를 올리니 어제 것이 통째로 밀려났다.
// 공지함은 "전부 보기" 라고 해놓고 최근 8건만 들고 있었다.
//
// ── **40 → 80** ── (2026-11-13)
//
// 묶는 손을 걷어내니(아래) 하루 줄이 늘었다 — 11/12 가 12줄에서 **15줄**, 11/11 이
// **16줄**이다. 그러자 40 막이가 **11/09 의 ★★ 둘**을 밀어냈다(루틴 열 개인 사람에게
// 「만든 루틴이 없어요」 · 못 받았는데 「불러오는 중…」이 영영 도는 것). 한 구멍을
// 막고 다른 구멍을 연 셈이다 — 밀려나는 것도 **사라지는 것**이다.
//
// **이 파일은 앱에 안 실린다.** `gen-feed.mjs` 가 빌드 때 읽어 제목만 뽑고
// (`feedIndex.json`, 항목당 ~120B), 본문은 `public/feed-detail.json` 으로 갈라
// **펼칠 때만** 받는다(10/06 에 그렇게 갈랐다). 그러니 80 으로 늘려도 첫 짐에
// 더해지는 것은 제목 40줄, 약 4.8KB(br 로 1.5KB쯤)다. 그 값이면 지난 보름을 들고 있는
// 쪽이 맞다.
const KEEP = 80;
// 훑을 커밋 수.
//
// ── **120 → 300** ── (2026-11-13)
//
// `KEEP` 을 40 → 80 으로 올리면서 **이 수를 안 올렸다.** 그래서 오늘처럼 하루에
// 커밋이 쏟아지면 120 안에서 뽑히는 것이 **깃에 든 65건보다 적어지고**,
// 아래 보호장치(「뽑은 것이 더 적으면 안 건드린다」)가 **매번 걸려 공지가 영영
// 다시 안 뽑힌다.** 실제로 그렇게 됐다 — `62건만 나왔습니다 — 있던 65건을 그대로
// 둡니다`. 보호장치는 제 일을 한 것이고 **틀린 것은 이 수**다.
//
// 훑는 것이 `KEEP` 보다 넉넉해야 한다. 절반쯤이 `docs` · `chore` · `검사` 라
// **KEEP 의 서너 배**로 잡는다 (11/13 실측: 300 을 훑으면 169건이 뽑힌다).
// 비용은 `git log` 한 번이고, 얕게 받은 저장소에서는 어차피 보호장치로 간다.
const SCAN = 300;

// 사용자가 볼 이유가 있는 것만. chore·docs·refactor·test·style 은 화면이 안 바뀐다
const SHOWN = {
  feat: { label: '새 기능', weight: 3 },
  fix:  { label: '고침',   weight: 2 },
  perf: { label: '빨라짐', weight: 1 },
};

// feat 을 그대로 '새 기능' 으로 쓰면 어긋난다 — '공지사항 기능 제거' 가 새 기능으로 떴다.
// 커밋 종류는 무엇을 한 코드인지를 말할 뿐이고, 읽는 사람이 알고 싶은 건 없어졌는지 달라졌는지다.
// 제목으로 판단한다. 애매하면 원래 라벨을 그대로 둔다 — 틀린 라벨보다 밋밋한 라벨이 낫다.
const REMOVED = /(제거|삭제|없앴|없앤|없앰|빼냈|들어냈|정리했)/;
const CHANGED = /(바꿨|바꾼|바꿈|바뀐|바뀜|옮겼|옮긴|옮김|이동|변경|교체|개편|합쳤|나눴)/;

function labelFor(type, text) {
  if (type !== 'feat') return SHOWN[type].label;
  if (REMOVED.test(text)) return '제거';
  if (CHANGED.test(text)) return '바뀜';
  return SHOWN.feat.label;
}

// 커밋 꼬리표는 사람에게 보여줄 말이 아니다.
//
// 본문을 그대로 실었더니 「자세히」를 펼친 사람에게 `Co-Authored-By: …` 같은
// 줄이 그대로 나갔다. git 트레일러(`말머리: 값` 꼴)와 서명 줄을 걷어낸다.
const TRAILER = /^(Co-authored-by|Signed-off-by|Reviewed-by|Acked-by|Tested-by|Refs|Closes|Fixes|Change-Id):/i;

// 본문이 길면 목록이 아니라 로그가 된다. 그리고 이 파일은 앱에 통째로 실린다 —
// 40건 × 긴 본문이면 화면 하나 값의 덩어리가 된다
const DETAIL_MAX = 420;

// **여기까지만 공개한다** — 본문에 `---` 만 있는 줄이 나오면 그 뒤는 공지에서 뺀다.
//
// 커밋 본문은 「왜 그렇게 했는지」를 남기는 자리라, 보안 구멍을 고친 커밋이면
// **그 구멍을 어떻게 지나는지**가 적힌다. 그게 그대로 앱 공지함에 실렸다
// (10/2 가입 인증 커밋에서 알아챘다 — 「먼저 가입하면 관리자가 된다」가 나갔다).
//
// 커밋에서 그 설명을 빼는 것은 답이 아니다. 다음에 이 자리를 보는 사람에게 가장
// 필요한 글이다. 읽는 사람이 다르니 **자리를 나눈다** — 구분선 위는 쓰는 사람에게,
// 아래는 고치는 사람에게. 구분선이 없으면 예전처럼 본문 전부가 공지로 간다.
const CUT = /^-{3,}$/;

// ── ★ **보안 갈래는 제목만 싣는다** ── (2026-11-13, 정석)
//
// 위의 `---` 는 **커밋을 적는 사람이 손으로 긋는 선**이다. 그어두지 않은 옛 커밋에는
// 소용이 없다 — 그리고 11/13 에 `KEEP` 을 80 으로, `SCAN` 을 300 으로 올리면서
// **지난 커밋 마흔이 새로 공개됐다.** 그 안에 `ea80aef`(11/05, `fix(관리자·보안)`)가
// 있었고, 그 본문은 **권한 상승 경로를 그대로 적고 있다** —
//
//     POST /security/make-admin/:id 가 아무 검사 없이 role 을 'admin' 으로 덮어썼다
//     … 정지된 사람을 관리자로 올리면 정지가 사라지고 관리자 화면까지 열린다
//
// 고친 뒤라 당장 지나갈 수 있는 길은 아니지만, **어디를 어떻게 밀면 되는지**를
// 공지함에 적어둔 셈이다. 10/2 에 「먼저 가입하면 관리자가 된다」가 나갔던 그 자리고,
// 그때 세운 선이 `---` 였다.
//
// 손으로 긋는 선 **하나에만 기대지 않는다.** 갈래에 「보안」이 들어간 커밋은
// **본문을 통째로 뺀다** — 제목만 싣는다. 사람이 알아야 하는 것은 「고쳤다」이고,
// **어떻게 뚫렸는지는 알 필요가 없다.** 커밋 본문은 그대로 둔다(다음에 그 자리를
// 보는 사람에게 가장 필요한 글이다).
const SECRET_SCOPE = /보안|security/i;

// ── **메일 주소는 공지에 안 싣는다** ── (2026-11-18 · 정석)
//
// bb0ed7a 의 본문이 예시로 **주인의 실제 메일 앞부분**을 적었고, 그것이 그대로 공지함
// (`changelog.json` → `feed-detail.json`)에 실려 앱을 쓰는 누구나 볼 수 있게 됐다.
// 커밋 기록은 다시 쓰지 않기로 했다(주인 결정) — 그래서 **싣는 자리에서** 막는다.
//
//   1. 본문 속 메일 꼴(`누구@어디.com` · `누구@…`)은 「(메일 주소)」로 바꾼다
//   2. 앞부분만 떨어져 적힌 것은 꼴로 못 알아본다 — 그런 커밋은 **본문을 통째로 뺀다**.
//      표에는 해시만 둔다. 가릴 글자를 여기 적으면 이 파일이 그 글자를 퍼뜨린다
const MAIL = /[A-Za-z0-9._%+-]+@(?:(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}|…|\.\.\.)/g;
const BODY_WITHHELD = ['bb0ed7a'];
const withheld = (hash) => BODY_WITHHELD.some((h) => String(hash).startsWith(h));

function cleanBody(body) {
  const all = String(body || '').split('\n');
  const cutAt = all.findIndex(l => CUT.test(l.trim()));
  const lines = (cutAt === -1 ? all : all.slice(0, cutAt))
    .filter(l => !TRAILER.test(l.trim()));
  // 꼬리표를 걷어내면 끝에 빈 줄이 남는다
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const out = lines.join('\n').replace(MAIL, '(메일 주소)').trim();
  if (out.length <= DETAIL_MAX) return out || null;
  // 자를 때는 문단 경계에서 자른다. 문장 가운데서 끊으면 읽다 만 것처럼 보인다
  const cut = out.slice(0, DETAIL_MAX);
  const at = Math.max(cut.lastIndexOf('\n\n'), cut.lastIndexOf('. '), cut.lastIndexOf('다.'));
  return (at > DETAIL_MAX * 0.5 ? cut.slice(0, at + 1) : cut).trim() + ' …';
}

function git(args) {
  return execFileSync('git', args, {
    cwd: resolve(HERE, '../..'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function build() {
  // 본문(%b)까지 가져온다 — 화면에서 펼쳐 볼 '자세히' 가 된다.
  // 본문에 줄바꿈이 있으므로 레코드는  로, 항목은 탭으로 가른다
  //
  // **바뀐 파일 목록도 같이 받는다** (2026-11-16 · 맵시). 까닭은 아래
  // `사용자화면밖` 에 적었다. `--name-only` 가 붙이는 목록은 **본문 뒤에** 오므로,
  // 레코드 가름표를 **머리로** 옮기고 본문 끝에 `%x02` 를 세워 가른다 —
  // 가름표를 꼬리에 두면 파일 목록이 다음 레코드로 넘어가 전부 어긋난다
  const raw = git(['log', `-n${SCAN}`, '--date=short', '--name-only',
    '--pretty=format:%x1e%h%x09%ad%x09%s%x09%b%x02']);

  const entries = [];
  for (const rec of raw.split('')) {
    if (!rec.trim()) continue;
    const [head, tail = ''] = rec.split('\x02');
    const line = head.trim();
    if (!line) continue;
    const [hash, date, subject, ...rest] = line.split('	');
    if (!subject) continue;
    const body = rest.join('	').trim();
    const files = tail.split('\n').map((f) => f.trim()).filter(Boolean);

    // "type(scope): 제목" 또는 "type: 제목"
    const m = subject.match(/^(\w+)(?:\(([^)]+)\))?:\s*(.+)$/);
    if (!m) continue;
    const [, type, scope, text] = m;
    const kind = SHOWN[type];
    if (!kind) continue;

    // 개발 전용 변경은 사용자에게 알릴 것이 없다.
    //
    // **한글 꼬리표도 센다** (2026-10-05). `feat(개발): …/dev 미리보기` 가 사용자
    // 공지함에 「새 기능」으로 올라갔다 — 사용자는 열 수도 없는 자리다. 규칙이
    // 영어 `dev` 만 보고 있었는데, 이 저장소의 커밋 꼬리표는 한글이 기본이다
    //
    // **검사만 고친 것도 같다** (2026-10-27). `fix(검사): 소셜 단추 검사가 조사까지
    // 글자로 찾고 있었다` 가 사용자 공지함에 「고침」으로 올라갔다 — 검사는 사용자가
    // 열 수도, 돌릴 수도 없는 자리다. 위의 `개발` 과 똑같은 까닭이라 같이 건너뛴다.
    // (화면이 안 바뀌는 변경은 안 올린다 — 8/20 에 정한 선)
    const SKIP_SCOPE = ['dev', '개발', '검사', 'test', 'ci'];
    if (SKIP_SCOPE.includes(scope) || /^\(?dev\)?/.test(scope || '')) continue;

    // ── **꼬리표는 잊히고 파일은 안 잊힌다** ── (2026-11-16 · 맵시)
    //
    // 위 목록은 **같은 사고를 두 번 겪고 두 번 늘린 것**이다(10/05 `개발` ·
    // 10/27 `검사`). 셋째가 올 자리였다 — 11/16 에 내가 시안 셋을 `fix(꼴)` 로
    // 올렸는데, 그 시안은 `frontend/dev/` 안이라 **배포에 안 끼고 사용자 화면은
    // 한 자도 안 바뀐다.** 꼬리표가 `꼴` 이니 위 목록에 안 걸려서 **소식에
    // 올라갈 참이었다**(집안 결은 `chore(시안)` 이었는데 내가 틀리게 달았다).
    // 꼬리표를 하나 더 적어두는 것으로는 **넷째가 또 온다.**
    //
    // 그래서 **바뀐 파일을 본다.** 사람이 열 수 없는 자리만 건드린 커밋은
    // 알릴 것이 없다 — 꼬리표를 무엇으로 달았든 그렇다.
    //
    // 파일 목록이 비면(병합 커밋) **거르지 않는다.** 모를 때는 남기는 쪽으로
    // 틀린다 — 빠뜨린 공지는 아무도 못 보고, 잘못 올린 공지는 보인다.
    // **`scripts/` 를 넣었다가 뺐다** — 처음에 `frontend/scripts/` 까지 걸렀더니
    // 공지함 고침 셋이 조용히 사라졌다(`5b1f298` · `fd0bfe6` · `436e20c`).
    // 그 셋은 생성기(`gen-feed` · `gen-changelog`)를 고친 것이고, **생성기의 결과가
    // 바로 사람이 읽는 공지함**이다 — 자리가 `scripts/` 라서 안 보이는 것이 아니다.
    // 앞뒤 목록을 견주다가 잡았다. 거르는 자리는 **배포에 아예 못 끼는 것만** 둔다.
    //
    // ── **자(`check-*`)는 사람이 못 여는 자리다** ── (2026-11-30 · 벼림)
    //
    // 위의 「`scripts/` 를 넣었다가 뺐다」가 **너무 넓게 되돌려졌다.** 그 사고는
    // **생성기**(`gen-*.mjs`)를 걸러서 났다 — 생성기의 결과가 바로 사람이 읽는
    // 공지함이니 그것은 알릴 것이 맞다. 그런데 되돌리면서 `scripts/` 전부가
    // 남았고, 그래서 **자만 고친 커밋이 공지함에 올랐다.** 오늘 내 `a969031`
    // (「자가 진짜 오류 보고서를 가짜로 덮고 있었다」)이 그대로 떴다 — 앱을 쓰는
    // 사람에게 그 줄은 아무 뜻이 없다. 내일(12/1) 라이브면 그 사람들이 읽는다.
    //
    // 그래서 **자만** 좁혀 거른다. `scripts/check-*` 는 돌려 보는 자이고 배포에
    // 아예 안 낀다. **`gen-*` 는 그대로 남는다** — 위 사고를 다시 내지 않는다.
    const 자인가 = (f) => /(^|\/)scripts\/check-[^/]*$/.test(f);
    // ── **`backend/scripts/` 는 통째로 손으로만 돌리는 자리다** ── (2026-12-01 · 벼림)
    //
    // 위의 `자인가` 가 **`check-*` 만** 본다. 그래서 12/1 에 정석의 `7771ec2`
    // (`fix(자)`: 재는 자 셋이 라이브를 안 베꼈다 — `bench.cjs` · `bench-http.cjs` ·
    // `boot.cjs`)가 **공지함에 오를 자리였다.** 11/30 의 `a969031` 과 **같은 류**이고,
    // 그때 좁게 막은 것이 `check-*` 뿐이라 한 번 더 샌 것이다.
    //
    // `backend/scripts/` 안에는 **사람 화면으로 가는 것을 짓는 자가 하나도 없다** —
    // 자(`check-*`) · 재는 자(`bench*` · `boot`) · 손도구(`seed` · `smoke` · `backup` ·
    // `probe` · `errors` · `gen-vapid` · `shrink-photos`)뿐이고 **배포에 아예 안 낀다**
    // (`render.yaml` 의 `startCommand` 는 `src/index.js` 하나다). 그래서 자리로 거른다.
    //
    // ★ **`frontend/scripts/` 는 통째로 거르지 않는다** — 그쪽에는 `gen-*` 가 있고
    // **생성기의 결과가 바로 사람이 읽는 공지함**이다(위 11/17 사고). 그쪽은 `check-*`
    // 만 좁혀 거르는 지금 선을 그대로 둔다.
    // ★ 따로 이름 붙인 함수로 빼지 않는다 — 자(`check-changelog`)가 **이 줄 안의
    // `startsWith('…')` 를 그대로 읽어** 쓴다(밖으로 빼면 자가 못 보고 조용히 통과한다).
    const 사용자화면밖 = (f) => f.startsWith('frontend/dev/')
      || f.startsWith('agents/')
      || f.startsWith('docs/')
      || f === 'README.md'
      || f.startsWith('backend/scripts/')
      // ── ★ **저장소 뿌리의 `scripts/` — 내가 새 자리를 열어 또 샜다** ── (2026-12-01 · 맵시)
      //
      // 오늘 `scripts/lib/census.cjs`(자 둘이 함께 쓰는 **몸통**)를 내가 뿌리에 뒀다.
      // 그러자 위 `자인가` 가 **`scripts/check-*` 만** 보므로 그 자리가 그물 밖이 되고,
      // 자만 고친 커밋(`4c3a6b1`)이 **공지함에 올랐다** — `check-changelog` 가 잡았다.
      // 11/30 의 `a969031` · 12/1 의 `02e2130` · 같은 날 `backend/scripts/` 선까지
      // **세 번 막은 그 꼴을, 내가 새 자리를 만들어 네 번째로 열었다.**
      //
      // 뿌리 `scripts/` 에는 `run-checks.cjs`(자를 모아 도는 손) · `phone-test.ps1` ·
      // `lib/`(자들이 함께 쓰는 몸통)뿐이고 **배포에 아예 안 낀다** — `render.yaml` 의
      // `startCommand` 는 `backend/src/index.js` 하나고, 화면 빌드는 `frontend/` 안에서
      // 돈다. 그래서 **자리로 거른다**(`backend/scripts/` 와 같은 까닭).
      //
      // ★ 교훈: **새 자리를 만들 때 「이 자리가 공지 거르개에 보이나」를 같이 본다.**
      // 자리를 하나 열면 거르개에 구멍이 하나 열린다.
      || f.startsWith('scripts/')
      || 자인가(f);
    if (files.length > 0 && files.every(사용자화면밖)) continue;

    // ── ★ **빈 커밋은 본문이 가리키는 코드 커밋으로 적는다** ── (2026-11-17 · 정석)
    //
    // 11/16 의 `f11e22d`(`fix(UI)`: 적는 칸 94곳이 44px 자에서 빠져 있었다)는
    // **바꾼 파일이 하나도 없다.** 맵시가 **일부러** 올린 커밋이다 — 고침은
    // `31d84dc` 에 들어 있는데 그 커밋의 제목이 **다른 창의 `--amend` 에 덮여**
    // `fix(…)` 로 시작하지 않게 됐고(원래는 `b032fa0`), 그러면 위의 `subject.match`
    // 가 걸러 **94곳을 고쳐두고 소식에는 안 올라간다.** 이미 push 된 것을 다시 쓰지
    // 않으려고 **제목 한 줄을 세우는 빈 커밋**을 올린 것이고, 그 본문에 코드가 있는
    // 해시를 적어뒀다.
    //
    // 사람에게 가는 제목은 그렇게 살았지만 **공지의 해시가 코드를 안 가리켰다** —
    // 소식에서 커밋을 짚어도 아무것도 안 나오고, 되돌릴 때 그 해시를 되돌리면
    // **아무 일도 안 일어난다.** 그래서 **본문이 가리키는 해시**를 되물어, 파일을
    // 실제로 바꾼 것이 있으면 **그것을 적는다**(주인 결정, 11/17).
    //
    // 손으로 박는 표는 두지 않는다 — 까닭은 커밋 본문에 이미 있다. 가리키는 것이
    // 없거나 그것도 비었으면 **해시를 그대로 둔다**: 조용히 빼지 않고
    // `check-changelog` 가 울게 둔다(모를 때는 우는 쪽, 생성기는 남기는 쪽).
    let 적을해시 = hash;
    if (files.length === 0) {
      for (const h of (body.match(/\b[0-9a-f]{7,40}\b/g) || [])) {
        if (h === hash) continue;
        let 바뀐것 = '';
        try {
          바뀐것 = git(['diff-tree', '--no-commit-id', '--name-only', '-r', h]).trim();
        } catch { 바뀐것 = ''; }   // 사라진 해시(amend 로 덮인 것)는 넘긴다
        if (바뀐것) { 적을해시 = h; break; }
      }
    }

    entries.push({
      hash: 적을해시, date, type, label: labelFor(type, text),
      scope: scope || null, text: text.trim(),
      // 보안 갈래는 제목만 (위 `SECRET_SCOPE`)
      // 메일이 실린 커밋은 본문을 뺀다 (위 `BODY_WITHHELD`)
      detail: SECRET_SCOPE.test(scope || '') || withheld(hash) ? '' : cleanBody(body),
    });
  }

  // ── **묶지 않는다 — 같은 날 같은 범위라도 다 남긴다** ── (2026-11-13, 주인 결정)
  //
  // 여기에 「같은 날 같은 `scope` 는 하나만」이 있었다. 세 번 고쳐 세웠는데
  // (11/05 무게 · 11/11 같은 종류끼리는 안 묶기) **그 규칙 자체가 틀렸다.**
  //
  // 11/13 에 정석이 라이브와 산출물을 해시로 전수 대조해서 잡았다 — 11/12 의 `찾기`
  // 세 건 중 `feat`(db7d260) 하나가 `fix` 둘을 덮었다. 사라진 것이 이렇다 —
  //
  //     26b07cd  **자판이 오르면 찾기 결과가 하나도 안 보였다**
  //     da893b3  「벤치」를 치면 「벤치 딥스」가 첫째였다
  //
  // 앞의 것은 **사람이 막히던 고침**이다. 그것이 소식에 없었다.
  //
  // 그리고 **11/05 의 그 자리를 다시 읽어보니 거기서도 둘이 사라졌다.** 그날 무게를
  // 들인 까닭은 「큰 것을 붙이고 → 작은 뒷손질」이었는데, 커밋 본문을 열어보면
  // `996da1f`(매일 적는 사람 위젯에 「첫 기록을 적어보세요」) · `1270804`(「undefined ·
  // 세트 · 회」 다섯 자리) · `6acb9da`(같은 수를 두 손으로 셌다)는 **뒷손질이 아니라
  // 유산소만 하는 사람으로 앱을 한 바퀴 더 걸어 찾은 서로 다른 버그**다. 아무도
  // 그것을 「붙인 기능의 뒷손질」이라고 적지 않았다 — **우리가 그렇게 가정했을 뿐이다.**
  //
  // 주인이 11/11 에 세운 선이 답이다: **「공지에서 사라지는 것이 한 줄 늘어나는 것보다
  // 나쁘다.」** 하루에 열 줄이 뜨면 목록이 길어진다. 한 건이 사라지면 **고친 것을
  // 사람이 영영 모른다.** 길이는 `KEEP` 이 막고, 공지함은 애초에 「전부 보기」다.
  //
  // **자도 같이 풀었다** — `check-changelog.cjs` 가 「더 무거운 줄에 덮인 것은 빠질 수
  // 있다」는 예외를 들고 있었다. 자와 생성기가 **같은 틀린 규칙을 알고 있어서** 이
  // 구멍은 FAIL 로 영영 안 떴다(해시 전수 대조로만 보였다). 예외를 걷었다.
  //
  // `SHOWN` 의 `weight` 는 더 이상 고르는 데 안 쓴다 — 무엇이 더 큰 소식인지는
  // 화면이 정할 일이고, 여기서는 **버리는 데** 쓰이고 있었다.
  const picked = [];
  for (const e of entries) {
    picked.push(e);
    if (picked.length >= KEEP) break;
  }

  return {
    generated: entries.length ? entries[0].date : null,  // 훑은 시점이 아니라 최신 커밋 날짜
    items: picked,
  };
}

let data;
try {
  data = build();
} catch {
  // git 이 없거나 저장소가 아니다. 있던 파일을 그대로 둔다
  if (existsSync(OUT)) process.exit(0);
  data = { generated: null, items: [] };
}

// ── 얕게 받은 저장소에서는 **있던 것을 그대로 둔다** ── (2026-10-13)
//
// `git log` 가 터지는 것만 막아뒀는데, **성공하고 몇 건만 주는 자리**가 있었다.
// Render 는 저장소를 얕게(`--depth`) 받아서 커밋이 한 개뿐이다 — 그 한 개로 뽑으면
// 1건이 되고, 깃에 든 40건짜리 파일을 **그 1건으로 덮었다.** 배포된 앱의 공지함과
// 홈페이지 소식이 통째로 비어 있었다 (10/13 에 배포 기록에서 알았다).
//
// 처음에는 「0건이면 두기」로 막았는데 **그걸로는 안 잡혔다** — 그 한 개의 커밋이
// 마침 `fix:` 라 1건이 나왔다. 셈이 아니라 **까닭**을 봐야 한다.
//
// 깃에 들어 있는 파일은 온전한 저장소에서 뽑은 것이다. 지금 뽑은 것이 **그보다
// 적다면** 「바뀐 것이 없다」가 아니라 **「뽑을 수 없었다」**는 뜻이라 안 건드린다.
function keptCount() {
  if (!existsSync(OUT)) return 0;
  try {
    const kept = JSON.parse(readFileSync(OUT, 'utf8'));
    return Array.isArray(kept.items) ? kept.items.length : 0;
  } catch { return 0; }
}

let shallow = false;
try { shallow = git(['rev-parse', '--is-shallow-repository']).trim() === 'true'; } catch { /* 모르면 아래 셈으로 본다 */ }

const kept = keptCount();
if (kept > data.items.length) {
  const why = shallow ? '얕게 받은 저장소입니다' : '뽑은 것이 더 적습니다';
  console.log(`[changelog] ${data.items.length}건만 나왔습니다 — 있던 ${kept}건을 그대로 둡니다 (${why})`);
  process.exit(0);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log(`[changelog] ${data.items.length}건 → src/data/changelog.json`);

// 판 번호 — **위 목록의 맨 윗 커밋과 늘 같다**(`check-version` 이 그것을 본다).
// 얕은 클론에서 위에서 `exit(0)` 으로 비켰으면 여기도 안 온다 — 커밋된 값이 맞다
const top = data.items[0] || {};
writeFileSync(BUILD_OUT, JSON.stringify({
  hash: top.hash || '', date: top.date || '',
}, null, 2) + '\n', 'utf8');
console.log(`[changelog] 판 ${top.hash || '모름'} → src/data/build.json`);
