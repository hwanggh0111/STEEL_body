const crypto = require('crypto');
// 두 장을 **어디에 둘까**는 여기 한 곳에서 정한다 (2026-10-01).
// 내 컴퓨터에서는 파일, 배포하면 Postgres — 그 갈림이 이 파일 밖으로 안 샌다.
// Render 무료 판은 디스크를 못 붙여서, 파일로 두면 재시작마다 기록이 사라진다
const storage = require('./storage');
// 알림 기본값 — 판단하는 쪽이 들고 있는 그 값을 그대로 쓴다
const { DEFAULTS: REMINDER_DEFAULTS } = require('./utils/reminderSchedule');
// 하루 줄은 **서울 날짜**로 끊는다 — 적는 쪽(`aiGuard`)과 읽는 쪽이 같은 자를 써야
// 한다. UTC 로 끊으면 한국 자정~오전 아홉 시가 어제로 밀린다 (`utils/seoulDay`)
const { seoulDay } = require('./utils/seoulDay');
// 한 사람이 쥘 수 있는 줄 수 — **한 자리에서** 온다 (2026-11-26 · `utils/rowCaps.js`)
const { capOf } = require('./utils/rowCaps');
// 보안 기록을 몇 건까지 들고 있나 (화면은 100건을 보여준다)
const SECURITY_LOG_KEEP = 500;
// 자동 판정 일지를 며칠 둘까. 화면이 이레를 그리고, 「지난달과 견주기」까지 쓸 수
// 있게 서른이다. 한 줄이 수 몇 개라 서른 줄은 2KB 안쪽이다 —
// DB 는 바뀔 때마다 통째로 다시 쓰므로 길게 두면 그만큼 비싸다(`securityLogs` 와 같은 판단)
const AI_DAY_KEEP = 30;

// 검사에서는 진짜 DB 를 건드리면 안 된다. 그때만 다른 파일을 가리킬 수 있게 열어둔다
// (`DB_FILE=.tmp.json node ...`). 안 주면 늘 쓰던 자리다
const DB_PATH = storage.pathOf(storage.MAIN);

// ── 사진은 따로 담는다 ──
//
// 사진은 base64 로 들어온다 — 한 장에 최대 2MB, 사람마다 세 장(프로필 · 전 · 후).
// 그런데 이 앱은 **바뀔 때마다 파일을 통째로 다시 쓴다.** 사진이 본체에 같이 있으면
// 세트 하나를 저장할 때마다 사진 전부를 다시 문자열로 만들어 디스크에 붓는 셈이다.
//
// 재보면 이렇다 — 사람 10명이 세 장씩 채우면 파일이 **60MB** 다. 그걸 기록 하나마다
// 다시 쓴다. 게다가 그 60MB 는 캐시로 램에 늘 떠 있는데, 서버는
// `--max-old-space-size=256` 으로 돈다. 서른 명이면 문자열로 만드는 도중에 죽는다.
//
// 사진은 **드물게 바뀌고 크다.** 나머지는 자주 바뀌고 작다. 갈라 두면 서로를 안 건드린다.
const PHOTOS_PATH = storage.pathOf(storage.PHOTOS);

// 기본 데이터 구조
const DEFAULT_DATA = {
  users: [],
  workouts: [],
  inbody: [],
  measures: [],
  myRoutines: [],
  // 루틴을 짜기 전에 적어두는 메모. 루틴이 되기 전 단계라 따로 둔다 —
  // 반쯤 적다 만 것을 루틴 목록에 섞으면 「시작하기」를 누를 수 있는 것이 돼버린다
  notes: [],
  // 제보함. 공지사항 기능을 없애면서 notices 자리를 이쪽으로 돌렸다 —
  // "레코드 목록 + 본인 것만 조회 + 관리자 전체 조회" 라는 모양이 같다.
  reports: [],
  // 욕설·비하로 걸린 기록. 처벌 수위를 올리려면 누적이 서버 재시작을 넘어 남아야 한다
  abuseLogs: [],
  photos: [],
  // 점검 스케줄.
  //
  // 예전에는 관리자 브라우저의 localStorage 에만 있었다. 그래서 점검을 잡아도
  // **다른 사람에게는 아무 일도 일어나지 않았다** — 점검 화면도 안 뜨고 고객센터의
  // '점검 예정' 도 영영 비어 있었다. 관리자가 브라우저를 바꾸면 자기 설정도 사라졌다.
  maintenance: [],
  // 만족도 — 한 사람당 한 줄만 남는다 (다시 매기면 덮어쓴다).
  // 점수만 받는다. 이유는 제보함이 받는다 — 두 곳에서 같은 것을 물으면 둘 다 부실해진다
  ratings: [],
  // 고객센터 「무엇이 궁금하세요?」에서 쳤는데 **답이 하나도 안 나온 말**.
  // FAQ 를 무엇으로 늘릴지 감으로 정하지 않으려고 남긴다.
  // 친 말과 횟수·날짜만 남긴다 — 누가 쳤는지는 남기지 않는다
  faqGaps: [],
  // 운동 알림 설정. 한 사람당 한 줄.
  // **서버가 들고 있어야 한다** — 기기를 바꾸면 설정이 사라지면 안 되고,
  // 정해진 시각에 보내는 것도 서버가 한다
  reminders: [],
  // 웹 푸시 구독. 한 사람이 기기마다 하나씩 갖는다 (폰과 PC 는 다른 구독이다)
  pushSubs: [],
  // 진행 중인 루틴. 한 사람당 한 줄 — 한 번에 한 운동을 한다.
  // 서버에 두는 이유는 폰으로 시작해서 다른 기기로 이어갈 수 있어야 해서다
  routineSessions: [],
  // 앞으로 할 것. 달력에서 날짜를 골라 미리 정해둔다.
  //
  // **기록(`workouts`)과 섞지 않는다.** 한 것과 할 것은 다른 이야기다 — 섞어두면
  // 「이번 달에 몇 번 나왔나」에 아직 하지도 않은 날이 같이 세어진다.
  // 계획대로 하면 기록이 따로 쌓이고, 그날이 지나도 계획은 계획으로 남는다
  // (안 한 날을 지워버리면 왜 못 했는지가 아무 데도 안 남는다).
  plans: [],         // { id, user_id, date, kind: 'routine'|'exercise', name, routine_id, created_at }
  // 목표. 한 사람당 **한 줄**이다.
  //
  // 이 앱은 지나간 것만 보여줬다 — 1년 벽도 주간 요약도 몸 지도도 「무엇을 했나」다.
  // 「이번 주 3일」이 잘한 것인지 모자란 것인지는 아무 데서도 안 말해줬다.
  // 목표가 있어야 그 수에 뜻이 생긴다.
  //
  // **여러 줄로 두지 않는다.** 목표를 여럿 들고 있으면 홈에 무엇을 띄울지부터
  // 정해야 하고, 그러면 목표가 또 하나의 목록이 된다. 지금 쫓는 것 하나만 둔다.
  //
  // `weight_start` 는 목표를 세운 날의 체중이다. **그때 값을 박아둔다** — 진행률을
  // 「시작에서 얼마나 왔나」로 재는데, 시작점을 매번 기록에서 다시 찾으면
  // 옛 기록을 하나 고칠 때마다 진행률이 흔들린다
  // fat_* · muscle_* 는 2026-10-06 에 더했다. 옛 줄에는 없다 — 읽는 쪽이 `?? null` 로 받는다
  goals: [],         // { user_id, weekly_target, weight_target, weight_start, fat_target, fat_start, muscle_target, muscle_start, started_at, created_at, updated_at }
  // 기구 세팅. 「랫풀다운은 시트 4번, 발판 2번, 넓은 그립」.
  //
  // 기구 앞에서 **매번 다시 맞춘다.** 한두 번 틀리게 맞춘 뒤에야 몸이 기억해내고,
  // 그 사이에 세트 한두 개를 버린다. 운동 이름은 이미 알고 있으니 붙일 자리가 있었다.
  //
  // **헬스장마다 따로 둔다.** 기구가 다르면 시트 번호도 다르다 — 강남점 세팅을
  // 집 앞 헬스장에서 그대로 쓰면 틀린 값을 믿고 맞추는 셈이라, 아예 없느니만 못하다.
  // 그래서 열쇠는 (사람 · 헬스장 · 운동) 셋이다.
  //
  // 칸은 **비워둘 수 있다.** 기구마다 조절하는 것이 다르다 — 시트만 있는 것도 있고
  // 아무것도 없는 것도 있다. 안 적은 칸은 화면이 안 그린다.
  gymSettings: [],   // { id, user_id, gym, exercise, seat, foot, grip, note, created_at, updated_at }
  // 화면이 흰 화면이 됐을 때 브라우저가 보내온 것.
  //
  // **사람 것이 아니다** — 어느 계정 것인지 안 적는다. 무엇이 터졌는지와 어느 화면인지만
  // 남긴다. 백 건만 들고 있는다 (그 이상은 같은 것이 반복될 뿐이다)
  clientErrors: [],  // { at, message, stack, path, agent }
  // ── 방어막이 남기는 것 ──
  //
  // **막아놓은 것은 서버가 다시 떠도 남아야 한다.** 8/31 까지 차단은 전부 램에만
  // 있었다(`aiGuard` 의 Map 들). 서버가 한 번 재시작하면 「영구 정지」로 막아둔 IP 도
  // 그냥 풀렸다 — Render 무료 플랜은 15분만 놀아도 프로세스가 내려간다. 즉 공격자는
  // **기다리기만 하면 됐다.**
  blocks: [],        // { ip, until, level, reason, created_at } — until: ISO 또는 'forever'
  // 로그인 실패 누적. IP 별 · 계정별 둘 다 여기에 센다.
  // 계정별을 같이 세는 이유는 IP 를 바꿔가며 한 계정을 두들기는 것을 IP 별로는
  // 절대 못 잡기 때문이다 (한 IP 당 한두 번씩만 시도하면 된다)
  loginFails: [],    // { key, count, last, until } — key: 'ip:1.2.3.4' | 'user:12'
  // 비밀번호 재설정 인증번호. 램에 두면 서버가 다시 뜰 때마다 사라진다 —
  // Render 무료 판은 잠들었다 깨므로 재설정 도중에 번호가 없어졌다.
  // 번호 자체는 적지 않는다(디스크에 남는 값이다) — sha256 만 적는다
  verifyCodes: [],   // { email, hash, expires, attempts }
  suspensions: [],   // { id, user_id, level, reason, ai_reason, expires_at, created_at }
  blacklist: [],     // { id, type, value, reason, created_at } — type: 'email'|'ip'|'ip_range'|'ua'
  // ── 자동 판정이 **날마다 무슨 일을 했나** ── (2026-11-16)
  //
  // 「AI 관리자」 화면의 숫자가 **전부 램에 있었다**(`aiGuard` 의 `totalRequests` ·
  // `blockedRequests` · `threats` · `aiLogs`). 바로 위 `blocks` 주석에 적어둔 그 까닭이
  // 여기에도 그대로 선다 — **Render 무료 판은 15분만 놀아도 프로세스가 내려간다.**
  // 그래서 관리자가 화면을 열면 거의 언제나 **방금 뜬 뒤 몇 분치**를 본다.
  // 화면은 그것을 정직하게 적고 있었다(「언제부터 센 것인지」) — 그런데 **정직하게
  // 쓸모가 없었다.** 어제 자동 판정이 열두 번 돌았는지 한 번도 안 돌았는지 알 길이 없다.
  //
  // 그래서 **날마다 한 줄**만 남긴다. 사람이 보는 질문은 「지난 이레에 무슨 일이
  // 있었나」 하나고, 그 답에 요청 한 건 한 건은 필요 없다.
  aiDays: [],        // { day, requests, blocked, level2, level3, level4, reasons: { 까닭: 수 } }
  _nextId: { users: 1, workouts: 1, inbody: 1, measures: 1, myRoutines: 1, reports: 1, abuseLogs: 1, photos: 1, ratings: 1, faqGaps: 1, pushSubs: 1, suspensions: 1, blacklist: 1, plans: 1, gymSettings: 1 },
};

// In-memory cache + debounced writes + write lock
let _photoCache = null;
let _photoDirty = false;
let _photoTimer = null;
// 우리가 쓴 뒤의 사진 파일 시각. 0 이면 아직 안 썼거나 못 재는 자리(Postgres)다
let _photoWriteMs = 0;
// 요청마다 stat 하지 않는다 — 본체와 같이 1초에 한 번으로 묶는다
let _photoStatMs = 0;

/** 우리가 쓴 뒤로 누가 사진 파일을 고쳤나. 못 재면 `null` (본체의 짝) */
function _photoChangedOutside() {
  if (!_photoWriteMs) return null;
  const m = storage.statMs(storage.PHOTOS);
  if (m === null) return null;                 // Postgres — 그런 일이 없다
  return m === _photoWriteMs ? null : m;
}

// ── 사진도 **바깥에서 바뀐 것을 본다** ── (2026-10-24)
//
// 본체(`blackiron.json`)는 9/30 부터 이것을 한다 — 램이 늘 이기면 서버가 떠 있는
// 동안 바깥의 고침이 **다음 저장 한 번에 조용히 되돌아간다.** 그런데 **사진은 그
// 검사가 없었다.** 백업에서 사진 파일을 되돌려 놓고(서버를 안 내리고) 프로필 사진을
// 한 장 바꾸면, 되돌려 놓은 판이 램에 있던 옛 판으로 덮인다.
//
// 사진은 base64 덩어리라 **한 번 덮으면 되살릴 길이 없다** — 이 파일의 `loadPhotos`
// 가 「깨진 파일을 덮어쓰지 않는다」고 적어둔 것과 같은 까닭이다.
//
// 안 쓴 것이 없을 때만 읽는다(`!_photoDirty`) — 그때는 **잃을 것이 없다.**
function _syncPhotosIfChanged() {
  if (_photoDirty || !_photoCache) return;
  const now = Date.now();
  if (now - _photoStatMs < 1000) return;
  _photoStatMs = now;
  const m = _photoChangedOutside();
  if (m === null) return;
  try {
    const next = JSON.parse(storage.readSync(storage.PHOTOS));
    if (!Array.isArray(next.photos)) next.photos = [];
    _photoCache = next;
    _photoWriteMs = m;
    console.warn('[DB] photos.json 이 바깥에서 바뀌었습니다 — 파일 쪽을 읽어 맞췄습니다.');
  } catch (err) {
    // 깨진 파일을 읽어 램을 망치지 않는다. 그 판은 `loadPhotos` 가 옆으로 치운다
    _photoWriteMs = m;
    console.error('[DB] 바깥에서 바뀐 사진 파일을 못 읽어 램에 있는 것을 씁니다:', err.message);
  }
}

function loadPhotos() {
  // 만진 때를 적는다 — 「쉬면 놓는다」가 이 값을 본다 (아래 `_freePhotosIfIdle`)
  _touchPhotos();
  if (_photoCache) { _syncPhotosIfChanged(); return _photoCache; }
  try {
    if (storage.existsSync(storage.PHOTOS)) {
      const 날글 = storage.readSync(storage.PHOTOS);
      _photoBytes = 날글.length;              // 판이 큰지 — 놓을지 말지를 이 수로 정한다
      _photoCache = JSON.parse(날글);
      if (!Array.isArray(_photoCache.photos)) _photoCache.photos = [];
      _photoWriteMs = storage.statMs(storage.PHOTOS) || 0;
      // ── ★ **푼 것이 있으면 날글은 필요 없다** ── (2026-11-27 · 정석)
      //
      // Postgres 판은 뜰 때 사진을 **글자로** 들고 온다. 그 글자를 여기서 풀었으니
      // 같은 사진이 **램에 두 벌**이 된 셈이다 — 60명이면 80MB + 80MB 고 뚜껑은
      // 256MB 다. 푼 것을 들고 있는 동안 그 글자를 다시 읽을 일이 없으므로 놓는다.
      //
      // **푸는 데 성공한 뒤에만** 놓는다 — 실패하면 아래 `keepBroken` 이 그 글자로
      // 깨진 판을 옆에 떠둬야 한다. 파일 판에서는 아무 일도 안 한다(날글을 안 들고 있다)
      storage.releasePreloaded(storage.PHOTOS);
      return _photoCache;
    }
  } catch (err) {
    // **깨진 파일을 덮어쓰지 않는다** (2026-10-20에 여기도 붙였다).
    //
    // 본 DB 는 9/19 부터 옆으로 치워두는데(아래 `load`) **사진은 안 하고 있었다** —
    // 여기서 빈 목록으로 시작하면 다음 저장이 그 파일을 덮어쓴다. 사진은 base64
    // 덩어리라 한 번 덮으면 **되살릴 길이 없다.** 같은 대접을 한다.
    console.error('[DB] photos.json 파싱 실패, 초기화합니다:', err.message);
    try {
      const kept = storage.keepBroken(storage.PHOTOS);
      if (kept) console.error('[DB] 깨진 사진 파일을 옆에 치워뒀습니다:', kept);
    } catch (e2) {
      console.error('[DB] 깨진 사진 파일을 치우지도 못했습니다:', e2.message);
    }
  }
  _photoCache = { photos: [], _nextId: 1 };
  return _photoCache;
}

// 사진도 같은 대접을 한다 — 재보면 40MB 에 196ms 다 (2026-09-18).
// **여기는 들여쓰기를 안 넣는다** — 사람이 읽을 파일이 아니고 base64 덩어리다
function _flushPhotos() {
  if (!_photoDirty || !_photoCache) return;
  // ★ **걸린 타이머를 여기서 끈다** (2026-11-27 · 정석)
  //
  // 여태 `savePhotoStore` 가 건 타이머가 **쓴 뒤에도 남아 있었다.** 다시 깨어나도
  // 위 한 줄에서 바로 돌아오니 해롭지 않아 보였는데, 두 가지가 딸려 있다 —
  //   · 「지금 쓸 것이 걸려 있나」를 그 값으로 볼 수 없다(늘 걸린 것처럼 보인다).
  //     쉬면 사진 판을 놓는 손이 **그 값을 보고 영영 안 놓았다** — 자가 잡았다
  //   · 쉬는 타이머가 이벤트 루프를 붙잡아 검사가 안 끝나는 자리가 생긴다
  if (_photoTimer) { clearTimeout(_photoTimer); _photoTimer = null; }
  // 안 쓴 것이 있으면 합칠 수가 없다 — **말하고 덮는다** (본체와 같은 대접)
  const outside = _photoChangedOutside();
  if (outside !== null) {
    console.warn('[DB] photos.json 이 바깥에서 바뀌었습니다 — 아직 안 쓴 것이 있어 램에 있는 내용으로 덮어씁니다.');
    console.warn('[DB] 사진 파일을 직접 되돌릴 때는 서버를 내리고 하세요.');
    _photoWriteMs = outside;
  }
  let text;
  try {
    text = JSON.stringify(_photoCache);
  } catch (err) {
    console.error('[DB] 사진 저장 실패(문자열):', err.message);
    return;
  }
  _photoDirty = false;
  _photoBytes = text.length;            // 판이 큰지 (쉬면 놓을지를 이 수로 정한다)
  _photoWriting += 1;                   // 도는 동안은 판을 놓지 않는다 (위 까닭)
  storage.write(storage.PHOTOS, text).then(() => {
    // 우리가 쓴 시각을 기억한다 — 이 값이 「바깥에서 바뀌었나」의 기준이다
    _photoWriteMs = storage.statMs(storage.PHOTOS) || 0;
    // ★ 쓰는 손이 그 글자를 **램에 넣어둔다**(`storage.write`) — 그러면 다시 두 벌이
    //   된다. 푼 것이 그대로 있으니 놓는다 (위 `loadPhotos` 와 같은 까닭)
    if (_photoCache) storage.releasePreloaded(storage.PHOTOS);
  }).catch((err) => {
    console.error('[DB] 사진 저장 실패:', err.message);
    // **다시 써야 한다고 표시만 하고 끝냈다** (2026-10-22). 본체는 같은 자리에서
    // 다음 쓰기를 **걸어둔다**(`_flush` 의 finally). 사진은 표시만 하고 아무도
    // 부르지 않아, 다음 사진 저장이 있을 때까지 램에만 남았다 — 그 전에 프로세스가
    // 죽으면(Render 무료 판은 메모리를 넘기면 바로 죽인다) 그 판은 사라진다.
    _photoDirty = true;
    if (_photoTimer) clearTimeout(_photoTimer);
    _photoTimer = setTimeout(_flushPhotos, 1000);
  }).finally(() => { _photoWriting -= 1; });
}

/** 끝나는 자리용 — 동기로, 원자적으로 */
function _flushPhotosSync() {
  if (!_photoDirty || !_photoCache) return;
  if (_photoTimer) { clearTimeout(_photoTimer); _photoTimer = null; }   // 위와 같은 까닭

  try {
    const text = JSON.stringify(_photoCache);
    _photoBytes = text.length;
    storage.writeSync(storage.PHOTOS, text);
    _photoDirty = false;
    _photoWriteMs = storage.statMs(storage.PHOTOS) || 0;
  } catch (err) {
    console.error('[DB] 사진 저장 실패:', err.message);
  }
}

// 들여쓰기를 넣지 않는다. 사람이 읽을 파일이 아니고, base64 덩어리라 줄바꿈만 늘어난다
function savePhotoStore() {
  _photoDirty = true;
  if (_photoTimer) clearTimeout(_photoTimer);
  _photoTimer = setTimeout(_flushPhotos, 500);
}

// ── ★ **안 쓸 때는 사진 판을 램에서 놓는다** ── (2026-11-27 · 정석, 주인 「서버 최적화」)
//
// ── 잰 수 ──
//
// 사진을 다 채운 **사람 60명**이면 사진 판이 이렇다(장당 480KB · 줄인 선 안쪽) —
//
//   날글(파일/Postgres 에 든 꼴)   80MB
//   푼 것(이 캐시가 드는 꼴)       80MB      ← 여기서 놓는 몫
//   저장할 때 만드는 문자열        +80MB     ← 그 순간 **세 벌**이 된다
//
// 서버는 **`--max-old-space-size=256`** 으로 돈다. 즉 사진만으로 뚜껑의 2/3 를
// 쓰고, 저장이 겹치는 순간 **넘는다.** Render 무료 판은 메모리를 넘기면 **바로
// 죽인다** — 그때 램에만 있던 것이 사라진다(이 파일 곳곳에 적힌 그 꼴이다).
//
// ── 왜 놓아도 되나 ──
//
// `loadPhotos()` 는 캐시가 없으면 **다시 읽어 푼다** — 즉 놓는 것은 「사진 쪽만
// 갓 뜬 상태」와 같다. 사진은 **드물게 보고 드물게 바꾼다**(운동 기록과 다르다).
// 다시 푸는 값(60명이면 ~300ms · 0.1 코어면 그 몇 배)을 **쉰 뒤 처음 보는 사람
// 한 번**이 치르고, 그 대신 **늘 80MB 가 비어 있다.**
//
// ── 놓지 않는 자리 (여기가 중요하다) ──
//
//   · **안 쓴 것이 있으면**(`_photoDirty`) 절대 안 놓는다 — 놓으면 그 사진이 사라진다
//   · **쓰기가 걸려 있으면**(`_photoTimer`) 안 놓는다 — 그 손이 `_photoCache` 를 본다
//   · **작은 판은 안 놓는다** — 다시 푸는 값만 치르고 얻는 것이 없다
const PHOTO_FREE_MS = 120000;         // 2분 동안 아무도 안 보면
const PHOTO_FREE_MIN = 8 * 1048576;   // 그런데 8MB 는 넘을 때만 (작은 판은 그대로 둔다)
let _photoTouchedMs = 0;              // 마지막으로 사진 판을 만진 때
let _photoBytes = 0;                  // 마지막에 쓴 날글 길이 (판이 큰지 보는 자)
let _photoFreeTimer = null;
let _photoFreedCount = 0;             // 몇 번 놓았나 (자가 본다)
let _photoWriting = 0;                // 지금 도는 쓰기 수 (아래 까닭)

function _touchPhotos() {
  _photoTouchedMs = Date.now();
  if (_photoFreeTimer) return;
  // **아주 조금씩만 깨운다** — 요청마다 타이머를 다시 걸면 그것이 값이 된다
  _photoFreeTimer = setInterval(_freePhotosIfIdle, 30000);
  // 이 타이머 때문에 프로세스가 안 끝나면 안 된다 (검사 · 끝내기 길)
  if (typeof _photoFreeTimer.unref === 'function') _photoFreeTimer.unref();
}

function _freePhotosIfIdle() {
  if (!_photoCache) return;
  // ── ★ **도는 쓰기 중에는 안 놓는다** ── (2026-11-27 · 정석, 내 손의 구멍)
  //
  // `_flushPhotos` 는 문자열을 만든 **뒤 곧바로** `_photoDirty` 를 끄고, 그 다음에
  // 비동기로 쓴다. 즉 **쓰는 동안은 `_photoDirty` 가 꺼져 있고 타이머도 없다** —
  // 위 두 값만 보면 그 틈에 판을 놓게 된다. 그 쓰기가 실패하면 되쓰기 손이
  // `_photoDirty = true` 로 되돌려 `_flushPhotos` 를 다시 부르는데, 그때
  // **`_photoCache` 가 없어 첫 줄에서 돌아간다** — 그 사진이 사라진다.
  //
  // 틈이 짧다고 두면 안 된다: Postgres 쓰기는 망을 건너가고(수백 ms),
  // 그 사이가 바로 「2분 쉬었다」와 겹칠 수 있는 자리다
  if (_photoDirty || _photoTimer || _photoWriting) return;   // 잃을 것이 있으면 안 놓는다
  if (Date.now() - _photoTouchedMs < PHOTO_FREE_MS) return;
  if (_photoBytes && _photoBytes < PHOTO_FREE_MIN) return;  // 작은 판
  // ── ★ **Postgres 판에서는 푼 것을 안 놓는다** ── (2026-11-27 · 정석)
  //
  // 파일 판은 다시 읽는 것이 **동기**라 놓아도 공짜다. Postgres 는 아니다 —
  // 거기서 놓으면 `loadPhotos` 가 `readSync` 를 부르고, 그 글자는 이미 놓았으니
  // **터진다**(그리고 그 자리는 사람이 사진을 보는 길이다).
  //
  // 그쪽에서는 **날글을 놓는 것으로** 같은 80MB 를 번다(`loadPhotos` 안의
  // `releasePreloaded`) — 두 벌 중 한 벌만 들고 있으면 되고, 어느 쪽을 놓느냐가
  // 사는 곳에 따라 다르다. 들고 있을 수 있는 쪽을 들고 있는다
  if (storage.isPostgres) return;
  _photoCache = null;
  _photoWriteMs = 0;                                      // 다시 읽을 때 새로 잰다
  _photoFreedCount += 1;
  if (_photoFreeTimer) { clearInterval(_photoFreeTimer); _photoFreeTimer = null; }
}

// 계정을 지울 때 사진도 같이 지운다
function deleteUserPhotos(userId) {
  const store = loadPhotos();
  const before = store.photos.length;
  store.photos = store.photos.filter(p => p.user_id !== userId);
  if (store.photos.length !== before) { bumpVer('photos', userId); savePhotoStore(); }
  return { changes: before - store.photos.length };
}

let _cache = null;
let _dirty = false;
let _saveTimer = null;
let _writeLock = false;
let _writeQueue = [];

// ── 바깥에서 파일을 고치면 조용히 되돌아간다 (2026-09-30) ──
//
// DB 는 **램에 있고**(`_cache`) 파일은 그것을 흘려둔 자취다. 서버가 떠 있는 동안
// 누가 `blackiron.json` 을 직접 고쳐도 램은 안 바뀌므로, **다음 저장 한 번에 그
// 고친 것이 통째로 되돌아간다.** 아무 소리도 안 나서 고친 사람은 됐다고 믿는다.
//
// 실제로 물렸다 — `npm run smoke` 가 끝나며 파일에서 검사 계정을 지우고 「지웠습니다」
// 라고 말했는데, 관계없는 요청 한 번에 되살아났다. 그렇게 나흘에 걸쳐 검사 계정 29개와
// **가짜 「손볼 제보」 28건**이 운영 화면에 쌓였다.
//
// 램을 파일로 맞추지는 않는다 — 그 사이 들어온 저장을 버리게 된다(그쪽이 더 크다).
// 대신 **덮어쓰기 전에 말한다.** 조용한 footgun 을 소리나는 것으로 바꾼다.
let _lastWriteMs = 0;

/** 우리가 쓴 뒤의 파일 시각을 기억한다. 못 재면 0 — 그때는 검사를 건너뛴다. */
function _markWritten() {
  _lastWriteMs = storage.statMs(storage.MAIN) || 0;
}

/** 우리가 쓴 뒤로 누가 파일을 고쳤나. 못 재면 `null`. */
function _changedOutsideMs() {
  if (!_lastWriteMs) return null;
  // Postgres 에서는 **그런 일이 없다** — 사는 곳이 한 대이고 손으로 고칠 파일이 없다.
  // 그때 `statMs` 가 null 을 주고, 이 검사는 통째로 꺼진다
  const m = storage.statMs(storage.MAIN);
  if (m === null) return null;
  return m === _lastWriteMs ? null : m;
}

/** 쓰려는 참에 보는 것. 안 쓴 것이 있으면 합칠 수가 없으므로 **말하고 덮는다.** */
function _warnIfChangedOutside() {
  const m = _changedOutsideMs();
  if (m === null) return;
  console.warn('[DB] blackiron.json 이 바깥에서 바뀌었습니다 — 아직 안 쓴 것이 있어 램에 있는 내용으로 덮어씁니다.');
  console.warn('[DB] 파일을 직접 고칠 때는 서버를 내리고 하세요 (seed:clear · smoke:clean 이 그렇습니다).');
  _lastWriteMs = m;         // 같은 말을 되풀이하지 않는다. 곧 덮어쓰고 다시 찍는다
}

// ── 안 쓴 것이 없으면 **파일 쪽을 읽어 맞춘다** ──
//
// `_dirty` 가 아니라면 램은 「우리가 마지막으로 쓴 것」과 같다 — 그 상태에서 파일이
// 달라졌다면 **잃을 것이 없다.** 그래서 이때만 다시 읽는다. 이것이 없으면 서버는
// 바깥의 고침을 **영원히 안 받아들인다**(램이 늘 이기므로).
//
// 값이 나가는 자리: `npm run smoke` · `seed:clear` · `smoke:clean` 이 서버를 안
// 내리고도 제대로 듣는다. 여태는 파일에서만 지워지고 다음 저장에 되살아났다.
//
// 사는 곳이 하나면(Render 도 한 대다) 파일이 바뀌는 것은 우리가 썼을 때뿐이고 그 시각은
// 기억해두므로, **이 길은 사람이 손으로 고쳤을 때만 열린다.**
let _lastStatMs = 0;
const STAT_EVERY_MS = 1000;      // 요청마다 stat 하지 않는다 — 1초에 한 번으로 묶는다

// ── **판을 갈아끼운 횟수** ── (2026-11-25 · 근호 · TODO 11/26 ⑭)
//
// 아래 `dataTag` 는 `표 · 사람 · 뜬 때 · 그 사람 번호` 로 딱지를 짓는다. 그런데 파일을
// 밖에서 고쳐 판을 다시 읽어도 그 넷이 **하나도 안 바뀌어서**, 옛 `If-None-Match` 를 든
// 화면은 **304 로 옛 목록**을 계속 받았다(그 사람이 다음에 적을 때까지). 갈아끼울 때마다
// 이 수를 올리고 딱지에 싣는다. 여기(위쪽)에 두는 까닭 — `_dropDerived` 가 쓰는 값이라
// 아래 `_dataVer` 처럼 늦게 선언하면 순서에 기대게 된다
let _reloadEpoch = 0;

/** 판을 갈아끼웠으면 그 판에서 뽑아둔 것은 전부 버린다 (아래에 선언된 것들이다). */
function _dropDerived() {
  _reloadEpoch += 1;
  _queryCache.clear();
  _index.userById = null;                       // `rebuildIndex` 가 셋을 같이 다시 짠다
  Object.keys(_rowIndex).forEach((k) => { _rowIndex[k] = null; });
}

function _syncFromDiskIfChanged() {
  if (_dirty || _writeLock) return;          // 우리 것이 더 새것이다
  const now = Date.now();
  if (now - _lastStatMs < STAT_EVERY_MS) return;
  _lastStatMs = now;
  const m = _changedOutsideMs();
  if (m === null) return;
  try {
    // 바깥에서 고친 파일은 **표가 빠져 있기 쉽다** (손으로 고치는 자리다)
    const next = fillMissing(JSON.parse(storage.readSync(storage.MAIN)));
    _cache = next;
    _lastWriteMs = m;
    // **파생 색인도 같이 버린다.** 이것을 안 버리면 판만 갈리고 찾는 자리는 옛것을
    // 가리켜서, 지운 계정으로 로그인이 **되는** 일이 난다 (9/30 에 실제로 그랬다)
    _dropDerived();
    console.warn('[DB] blackiron.json 이 바깥에서 바뀌었습니다 — 파일 쪽을 읽어 맞췄습니다.');
  } catch (err) {
    // 깨진 파일을 읽어 램을 망치지 않는다. 여기서는 램을 그대로 쓴다
    _lastWriteMs = m;
    console.error('[DB] 바깥에서 바뀐 파일을 못 읽어 램에 있는 것을 씁니다:', err.message);
  }
}

// ── 읽은 판에 **빠진 표를 채운다** ── (2026-10-22)
//
// 여태 읽고 나서 채우는 칸이 **하나뿐이었다** —
//
//     _cache = JSON.parse(storage.readSync(storage.MAIN));
//     if (!_cache.refreshTokens) _cache.refreshTokens = [];
//
// 그 한 줄이 이 문제를 이미 한 번 맞은 흔적이다. 나머지 표는 그대로 비어 있는 채
// 쓰이고, **담는 자리 대부분은 없는 표를 확인하지 않는다** —
//
//     data.workouts.push(workout);   // ← `workouts` 가 없으면 여기서 터진다
//
// 돌려봤다. 표가 빠진 파일을 들고 운동 하나를 적으면 **500** 이다:
//
//     POST /api/workouts  →  500 「서버에 문제가 생겼어요」
//     (로그: Cannot read properties of undefined (reading 'push'))
//
// 표가 빠진 파일은 **실제로 쓰는 모양**이다 — 검사 여럿이 `{ users: [], _nextId: {} }`
// 로 씨를 심고(`check-id` · `check-join` · `check-oauth` · `check-logfile`), 사람이
// 손으로 고칠 수도 있고(그 자리는 `_syncFromDiskIfChanged` 가 다시 읽는다), 옛 판에서
// 올라온 Postgres 한 줄에는 뒤에 생긴 표가 아예 없다.
//
// 담는 자리마다 `if (!data.X) data.X = []` 를 적는 길도 있다. 그러면 **빠뜨리는 자리가
// 반드시 생긴다**(지금이 그 꼴이다 — 몇 곳은 적혀 있고 몇 곳은 없다).
// **읽는 자리 한 곳**에서 채운다.
function fillMissing(parsed) {
  const out = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  for (const [key, val] of Object.entries(DEFAULT_DATA)) {
    // **있는 것은 건드리지 않는다.** 빈 배열도 「있는 것」이다
    if (out[key] !== undefined && out[key] !== null) continue;
    out[key] = Array.isArray(val) ? [] : (typeof val === 'object' ? { ...val } : val);
  }
  if (!out.refreshTokens) out.refreshTokens = [];
  // `_nextId` 는 표가 아니라 셈이다 — 빠진 칸만 채운다
  if (!out._nextId || typeof out._nextId !== 'object') out._nextId = {};
  for (const [k, v] of Object.entries(DEFAULT_DATA._nextId || {})) {
    if (!Number.isInteger(out._nextId[k])) out._nextId[k] = v;
  }
  return out;
}

function load() {
  // 바깥에서 파일이 바뀌었고 안 쓴 것이 없으면 그쪽을 읽어 맞춘다 (2026-09-30)
  if (_cache) { _syncFromDiskIfChanged(); return _cache; }
  try {
    if (storage.existsSync(storage.MAIN)) {
      // **빠진 표를 채워서 쓴다** — 담는 자리마다 확인하지 않아도 되게 (위 머리글)
      _cache = fillMissing(JSON.parse(storage.readSync(storage.MAIN)));
      _markWritten();          // 읽은 판이 곧 「우리가 아는 파일」이다
      return _cache;
    }
  } catch (err) {
    // **깨진 파일을 덮어쓰지 않는다** (2026-09-19). 아래 `_flushSync` 가 곧 이 자리에
    // 빈 DB 를 쓴다 — 그 전에 옆으로 치워두지 않으면 **되살릴 파일이 남지 않는다.**
    // 원자적 쓰기를 붙인 뒤로는 여기까지 올 일이 거의 없지만, 그 「거의」에 걸리는 날은
    // 기록 전부가 걸린 날이다. 사람이 손으로 꺼낼 수 있게 남긴다
    console.error('[DB] blackiron.json 파싱 실패, 초기화합니다:', err.message);
    try {
      const kept = storage.keepBroken(storage.MAIN);
      if (kept) console.error('[DB] 깨진 파일을 옆에 치워뒀습니다:', kept);
    } catch (e2) {
      console.error('[DB] 깨진 파일을 치우지도 못했습니다:', e2.message);
    }
  }
  _cache = fillMissing({});
  _flushSync(_cache);
  return _cache;
}

// ── ★ **쓰기가 끊이지 않으면 파일에 한 번도 안 썼다** ── (2026-11-25 · 근호)
//
// 여태 `save` 가 부를 때마다 타이머를 **지우고 다시** 500ms 를 걸었다(뒤로 미는 묶음 ·
// 최대 대기 없음). 0.5초 안에 쓰기가 계속 오면 타이머가 영영 안 터져서, 붐비는 동안
// 바뀐 것이 **RAM 에만** 있었다 — 그때 죽으면 전부 잃는다. 걸린 타이머는 **그대로 둔다**
// (처음 바뀐 뒤 늦어도 그만큼 뒤에는 쓴다).
//
// ── **판이 클수록 덜 자주 쓴다** ──
//
// 이 DB 는 한 장을 통째로 문자열로 만든다(그동안 이벤트 루프가 선다). `npm run bench -- 20`
// (5년치 20명)에서 한 번에 **575ms** 다 — 500ms 마다 쓰면 서버가 거의 답을 못 한다.
// 쉬는 간격을 **지난번 만드는 데 걸린 시간의 10배**(0.5~10초)로 둬서, 쓰기가 CPU 의 10% 를
// 넘지 않게 한다. 작은 판은 지금처럼 0.5초다. 끝날 때는 `_flushImmediate` 가 기다리지 않고 쓴다
//
// ── **그 575ms 는 라이브 수가 아니었다** ── (2026-11-30 · 벼림 · 「최적화해」)
//
// 위 수는 `bench` 가 **들여쓰기 2칸을 넣은 판**(개발 조건)으로 잰 것이다 — 아래
// `INDENT()` 가 라이브에서는 들여쓰기를 안 넣는다. `bench` 가 라이브를 베끼게 고치고
// (`scripts/bench.cjs` · 자는 `check-benchenv`) 다시 쟀다. **라이브 조건 · 뚜껑 256MB**:
//
//     사람  줄 수      파일      멈추는 시간   그래서 간격      쓰기가 먹는 CPU
//      1    2.9만    4.0MB     19.8ms      500ms(하한)       4%
//     10   29.2만   40.7MB    246.7ms     2,467ms          10%
//     13   38.0만   53.1MB    291.4ms     2,914ms          10%
//     17   49.6만   69.5MB    412.3ms     4,123ms          10%
//     20   58.4만   81.8MB      —         **힙이 터진다**
//
// **그래서 이 수(×10 · 0.5~10초)는 그대로 둔다.** 실측이 설계와 맞다 —
// 하한 0.5초는 작은 판에서 CPU 4%, 그 위로는 쭉 10% 다. **상한 10초는 닿지 않는다**:
// 거기 닿으려면 한 번에 1,000ms 가 걸려야 하고(사람 50명 5년치 · 146만 줄), 그 판은
// **힙 256MB 에 애초에 안 들어온다**(20명 · 58만 줄에서 벌써 터진다).
//
// ★ **서버가 버티는 천장도 그 자리에서 나왔다** — 라이브 조건 · 뚜껑 256MB 에서
// **50만 줄(파일 70MB)까지 돌고 58만 줄(82MB)에서 죽는다.** 하루 16줄이면
// **85명 × 1년** 쯤이다(11/27 에 적어둔 「50명 × 1년」보다 여유가 있다 — 그 수가
// 개발 조건으로 잰 것이었다). 줄 단위 Postgres 표로 옮기는 일은 그대로 출시 뒤 과제다
let _lastStringifyMs = 0;
const SAVE_MIN_MS = 500;
const SAVE_MAX_MS = 10000;
const saveDelay = () => Math.min(SAVE_MAX_MS, Math.max(SAVE_MIN_MS, Math.round(_lastStringifyMs * 10)));
function _scheduleFlush() {
  if (_saveTimer) return;                  // 이미 걸려 있다 — 뒤로 밀지 않는다
  _saveTimer = setTimeout(() => { _saveTimer = null; _flush(); }, saveDelay());
}

function save(data) {
  _cache = data;
  _dirty = true;
  _scheduleFlush();
}

// ── 저절로 지어지는 소셜 아이디의 **모양은 한 곳에만 적는다** ── (2026-11-24)
//
// 소셜 로그인은 아이디를 `google_1a2b3c4d` 꼴로 지어준다(`routes/oauth.js`).
// `isSocialAccount` 가 **그 모양을 증거로** 보고, 11/23 에 가입·이름 바꾸기도 그 모양을
// 거절하게 됐다 — 비밀번호 계정이 그 모양으로 바꿔 「소셜」이 되면 **비밀번호를 안 묻고
// 계정 지우기**가 통했기 때문이다. 그런데 그 정규식이 **세 곳에 따로 적혔다**
// (여기 · `routes/auth.js` · 자). 제공자를 하나 더 받는 날 한 곳이 빠지고, 빠진 곳이
// 거절하는 쪽이면 **구멍이 다시 열린다.** 이름 목록에서 **짓는다**.
//
// `kakao` · `facebook` 은 **길을 내린 뒤에도 남긴다** (2026-10-07) — 그 길로 이미
// 만들어진 계정의 아이디가 `kakao_1a2b3c4d` 꼴이다. 여기서 빼면 그 사람에게
// 「저절로 지어진 아이디예요」를 안 해준다
const SOCIAL_USERNAME_PROVIDERS = ['google', 'naver', 'instagram', 'twitter', 'kakao', 'facebook'];
const SOCIAL_USERNAME_SHAPE = new RegExp('^(' + SOCIAL_USERNAME_PROVIDERS.join('|') + ')_[0-9a-f]{8}$');

const INDENT = () => (process.env.NODE_ENV === 'production' ? undefined : 2);

/**
 * 파일 한 장을 **원자적으로** 쓴다 (2026-09-18).
 *
 * 여태 `writeFileSync(DB_PATH, …)` 로 제자리에 덮어썼다. 그 사이에 프로세스가 죽거나
 * (Render 는 메모리를 넘기면 바로 죽인다) 전원이 끊기면 **파일이 잘린 채로 남는다.**
 * 그러면 다음에 뜰 때 `JSON.parse` 가 터지고, `load()` 는 그것을 기본값으로 되돌린다 —
 * **기록 전부가 사라진다는 뜻이다.** 딴 이름으로 다 쓴 뒤 `rename` 으로 갈아끼우면
 * 그 순간이 없다 (같은 볼륨에서 rename 은 원자적이다. 재보면 6ms).
 */
// 원자적으로 쓰는 일은 `storage` 가 한다 — 파일이면 딴 이름으로 쓴 뒤 갈아끼우고,
// Postgres 면 한 줄을 바꿔 넣는다. 여기서는 **쓴 뒤에 시각을 다시 재는 것**만 맡는다
function _writeAtomicSync(file, text) {
  const name = file === PHOTOS_PATH ? storage.PHOTOS : storage.MAIN;
  storage.writeSync(name, text);
  if (name === storage.MAIN) _markWritten();
}

async function _writeAtomic(file, text) {
  const name = file === PHOTOS_PATH ? storage.PHOTOS : storage.MAIN;
  await storage.write(name, text);
  if (name === storage.MAIN) _markWritten();
}

/**
 * 모아둔 것을 파일에 쓴다 — **기다리지 않고.** (2026-09-18)
 *
 * 여태 `writeFileSync` 였다. 재보면 사람 10명 · 5년치(29만 줄 · 61MB)에서 한 번에
 * **173ms** 이고, 그동안 **서버는 아무 요청도 못 받는다** (노드는 한 줄로 돈다).
 * 헬스장에서 여럿이 동시에 적는 시간대에 그 멈춤이 그대로 모두의 기다림이 된다.
 *
 * 쪼개 재보면 문자열로 바꾸는 데 196ms, 파일에 쓰는 데 215ms 다 (38MB 기준).
 * **쓰는 쪽 절반을 비동기로 넘긴다.** 문자열은 기다리기 전에 만들어 두므로,
 * 쓰는 동안 들어온 저장이 섞이지 않는다 (그 사이 것은 `_dirty` 로 남아 다음에 쓴다).
 */
function _flush() {
  if (!_dirty || !_cache) return;
  if (_writeLock) {
    // 쓰는 중에 또 바뀌었다 — 지금 것을 다 쓴 뒤 한 번 더
    _writeQueue.push(() => _flush());
    return;
  }
  _writeLock = true;
  // 바깥에서 고친 것을 덮어쓰려는 참이면 **말하고** 덮는다 (2026-09-30)
  _warnIfChangedOutside();
  // **기다리기 전에** 찍어둔다. 기다리는 동안 `_cache` 가 바뀌어도 이 판은 온전하다
  let text;
  try {
    const t0 = Date.now();
    text = JSON.stringify(_cache, null, INDENT());
    _lastStringifyMs = Date.now() - t0;   // 다음 쉬는 간격을 정한다 (위 `saveDelay`)
  } catch (err) {
    console.error('[DB] 저장 실패(문자열):', err.message);
    _writeLock = false;
    return;
  }
  _dirty = false;
  _writeAtomic(DB_PATH, text)
    .catch((err) => {
      console.error('[DB] 저장 실패:', err.message);
      // 못 썼으면 **다시 써야 한다고 표시해 둔다** — 안 그러면 그 판이 조용히 사라진다
      _dirty = true;
    })
    .finally(() => {
      _writeLock = false;
      if (_writeQueue.length > 0) {
        const next = _writeQueue.shift();
        next();
      } else if (_dirty) {
        // 쓰는 동안 또 바뀌었거나 실패했다
        _scheduleFlush();
      }
    });
}

function _flushSync(data) {
  _writeAtomicSync(DB_PATH, JSON.stringify(data, null, 2));
}

// Flush on process exit (즉시 동기 저장)
function _flushImmediate() {
  if (_dirty && _cache) {
    try {
      // 끝나는 자리에서는 기다릴 수 없다 — 동기로 쓴다. **그래도 원자적으로** 쓴다:
      // 종료 중에 죽는 것이 제일 흔하고, 그때 잘리면 기록 전부가 사라진다
      _writeAtomicSync(DB_PATH, JSON.stringify(_cache, null, INDENT()));
      _dirty = false;
    } catch (err) {
      console.error('[DB] 종료 시 저장 실패:', err.message);
    }
  }
}
/**
 * **지금 쓰되, 도는 비동기 쓰기에 끼어들지 않는다** (2026-11-24).
 *
 * 임시 파일을 밟는 길은 `storage.js` 에서 막았다(동기 쪽 임시 이름을 갈랐고, 나중에
 * 부른 쓰기가 이기게 했다). 그래도 **동기로 끼어들 까닭이 없는 자리는 비킨다** —
 * 38MB 를 동기로 쓰는 동안 서버는 아무 요청도 못 받고, 도는 쓰기가 끝나면 `_dirty` 가
 * 그대로 이어진다. 비킬 때는 **500ms 를 더 기다리지 않게 줄에 세운다** — 도는 쓰기가
 * 끝나는 그 자리에서 바로 쓴다.
 *
 * 11/23 에 이 판단을 `flushNow` **한 곳에만** 적었는데, 동기로 쓰는 손은 셋이었다
 * (차단 기록 · 메일 번호 · 소셜 쪽지). **부르는 쪽마다 적으면 한 곳이 빠진다** —
 * 그래서 손을 하나로 둔다. 지키는 자는 `check-write` 에 있다.
 *
 * 끝내는 자리(`exit` · `_bye` · `drain`)는 이 손을 **쓰지 않는다.** 그쪽은 비키면
 * 그대로 사라진다 — 뒤에 이어 쓸 사람이 없다.
 */
function _flushNowSafe() {
  if (_writeLock) {
    // 줄에는 하나만 세운다 — `_flush` 는 그때의 `_cache` 를 통째로 쓰므로 여럿 세워도 같다
    if (_writeQueue.length === 0) _writeQueue.push(() => _flush());
    return false;
  }
  _flushImmediate();
  return true;
}

process.on('exit', () => { _flushImmediate(); _flushPhotosSync(); });

// ── **서버의 끝내기를 앞질러 나가지 않는다** ── (2026-11-05)
//
// 이 파일과 `index.js` 가 **둘 다** SIGTERM 을 듣고 있었다. 노드는 들은 차례대로
// 다 부르는데, `index.js` 가 맨 위에서 이 파일을 들여오므로 **여기 것이 먼저**다.
// 그리고 여기 것이 `process.exit()` 를 부르면 **그 뒤 차례는 아예 안 돈다** —
// `index.js` 의 끝내기(`server.close` → `await db.drain()`)가 **통째로 건너뛰어졌다.**
//
// 그게 왜 나쁜가 —
//
//   · **Postgres 에서는 마지막 쓰기가 사라진다.** `_flushImmediate` 는 **파일**에
//     동기로 쓰는 손이다. 운영은 Postgres 이고(`storage.js`) 그쪽은 기다려야 하는데,
//     기다리는 자리가 바로 `db.drain()` 이다. 10/01 에 그 까닭을 `index.js` 에
//     적어뒀다 — 「**마지막 저장이 통째로 사라진다.** Render 는 배포할 때마다
//     SIGTERM 을 보내므로 그 자리가 매번 지나간다」. 그 고침이 **되살아난 버그**로
//     덮여 있었다
//   · **파일에서도 옛 판이 이길 수 있다.** 비동기 쓰기가 날아가 있는데 동기로 먼저
//     쓰면, 그쪽 `rename` 이 **나중에 닿아** 마지막 판을 옛 판으로 덮는다 —
//     10/22 에 `drain()` 에 적어둔 그 자리다(「기다리는 것이 먼저다」)
//
// 그래서 **듣는 사람이 나뿐일 때만** 내가 끝낸다. 서버가 제 끝내기를 들고 있으면
// 흘려만 쓰고 비킨다 — 그쪽이 기다려서 제대로 끝낸다.
// (`scripts/` 의 자들처럼 서버 없이 이 파일만 쓰는 자리에서는 여태처럼 동작한다 —
//  SIGTERM 을 듣는 사람이 생긴 뒤에는 **기본 종료가 사라지므로** 내가 나가야 한다)
const _bye = (sig) => () => {
  _flushImmediate();
  _flushPhotosSync();
  if (process.listenerCount(sig) <= 1) process.exit();
};
process.on('SIGINT', _bye('SIGINT'));
process.on('SIGTERM', _bye('SIGTERM'));

// 다음 ID 가져오기
function nextId(table) {
  const data = load();
  const id = data._nextId[table] || 1;
  data._nextId[table] = id + 1;
  save(data);
  return id;
}

// ── 쿼리 캐시 (5초 TTL) ──
const _queryCache = new Map();
function invalidateQueryCache() { _queryCache.clear(); }

// **한 사람이 저장했다고 모두의 것을 비우지 않는다** (2026-09-17).
//
// 예전에는 기록 하나를 저장할 때마다 `_queryCache.clear()` 로 **표를 통째로** 비웠다.
// 캐시 열쇠에는 이미 사람 번호가 들어 있는데도 그랬다 — 그래서 **남이 세트 하나를
// 적으면 내 목록이 캐시에서 떨어져 나가고**, 다음에 내가 홈을 열면 3만 건을 다시 훑는다.
//
// 재보면 이렇다 (사람 50명 · 기록 3만 건):
//   아무도 안 썼을 때 내 목록   0.000 ms   (캐시가 맞는다)
//   남이 하나 저장한 뒤 내 목록  1.162 ms   ← 남의 저장이 내 비용이 된다
//
// 헬스장에서 여럿이 동시에 적는 시간대가 바로 그 시간대다. 쓰는 사람이 늘수록
// **모두가 서로의 캐시를 계속 떨어뜨린다.** 자기 것만 비우면 그 일이 안 생긴다.
function invalidateUserQueries(userId) {
  _queryCache.delete('w_' + userId);
  _queryCache.delete('i_' + userId);
}

// ── **사람별 「바뀐 번호」** ── (2026-10-24, `npm run http` 로 재고 붙였다)
//
// ── 왜 ──
//
// 앱은 목록을 **통째로** 받아 들고 있고(`workoutStore`), 화면을 옮길 때마다 다시
// 받는다(30초 지나면). 5년치면 그 몸통이 **4MB**다 — 서버는 그때마다 줄을 모아
// 글자로 만들고(stringify) gzip 으로 누른다. 재보니 2년치 11,680줄에서
// **1.65MB · 31ms**(이 기계)였고, Render 무료 판은 **CPU 0.1 코어**다.
//
// 그런데 그 네 번 중 세 번은 **바뀐 것이 하나도 없다.** 그러면 「안 바뀌었다」는
// 한 줄만 보내면 된다(304). 그걸 말하려면 **지금 판이 몇 번째인지**를 값싸게 알아야
// 하고, 그것이 이 번호다.
//
// ── 두 가지를 지킨다 ──
//
// 1. **사람별로 센다.** 전역 번호 하나면 남이 세트를 적을 때마다 모두의 딱지가
//    틀려진다 — 9/17 에 `_queryCache` 에서 고친 바로 그 자리다(「남의 저장이 내
//    비용이 된다」). 열쇠는 `표:사람`이다
// 2. **서버가 다시 뜨면 딱지가 달라진다.** 번호는 램에 있으니 재시작하면 0 으로
//    돌아간다 — 그 사이에 바깥에서 자료가 바뀌었을 수 있고(백업 되돌리기 ·
//    다른 기기), 번호만 같으면 **옛 몸통을 그대로 쓰라고 말하는** 셈이 된다.
//    그래서 뜰 때 만든 무작위 글자를 딱지에 같이 넣는다.
const BOOT_TAG = require('crypto').randomBytes(4).toString('hex');
const _dataVer = new Map();        // `표:사람` → 번호

/** 그 사람의 그 표가 바뀌었다 */
function bumpVer(table, userId) {
  const key = table + ':' + userId;
  _dataVer.set(key, (_dataVer.get(key) || 0) + 1);
}

/**
 * 지금 판의 딱지. **몸통을 만들지 않고** 이것만으로 「바뀌었나」를 가른다.
 *
 * 꼴은 `W/"<표>-<뜬 때>-<번호>"` 다 — 약한 딱지(W/)로 두는 까닭은 gzip 으로 누른
 * 몸통과 안 누른 몸통이 **같은 자료**이기 때문이다(바이트는 다르다).
 */
function dataTag(table, userId, variant = '') {
  // ── **사람이 딱지에 들어 있어야 한다** ── (2026-10-24, 검사가 잡았다)
  //
  // 처음에는 `표-뜬때-번호` 로 만들었는데, 두 사람의 번호가 우연히 같으면 딱지가
  // 같아진다. 주소는 둘 다 `/api/workouts` 다 — **한 폰에서 사람이 바뀌면**
  // (로그아웃하고 다른 계정으로 들어오면) 브라우저가 들고 있던 **앞 사람 몸통**에
  // 304 가 떨어진다. 9/22 에 `PER_USER_KEYS` 로 고친 「다음 사람 화면에 앞 사람
  // 기록」과 **같은 자리**다.
  //
  // `variant` 는 **같은 표에서 몸통이 갈라지는 자리**에 쓴다 (`/photos?type=profile`).
  // 번호는 표 하나로 센다 — 번호 열쇠에 변종을 섞으면 **그 변종은 영영 안 올라간다**
  // (`bumpVer` 는 표 이름으로만 올린다). 딱지만 갈라 놓는다
  const n = _dataVer.get(table + ':' + userId) || 0;
  // 판을 갈아끼웠으면(`_reloadEpoch`) 딱지도 바뀐다 — 위 머리글
  // 갈아끼운 적이 없으면 딱지 꼴은 예전 그대로다(`check-fresh` 가 그 꼴을 본다)
  const boot = _reloadEpoch ? `${BOOT_TAG}r${_reloadEpoch}` : BOOT_TAG;
  return `W/"${table}-${userId}-${boot}-${n}${variant ? '-' + variant : ''}"`;
}

/**
 * 운동·인바디 줄이 바뀌었다 — 표와 **사람별 색인**을 같이 버린다 (2026-09-18).
 *
 * 둘을 따로 부르면 한쪽을 빠뜨리는 날이 온다. 그날의 증상은 「지운 것이 계속 보인다」다.
 */
function afterRowChange(table, userId, change) {
  invalidateUserQueries(userId);
  // 딱지도 같이 올린다 — **이 자리를 빠뜨리면 「내가 적은 것이 안 보인다」가 된다**
  bumpVer(table, userId);
  // **색인은 그 자리만 고친다** (위 참고). 못 알아들을 것이 오면 통째로 버린다 —
  // 틀린 색인을 들고 있는 것보다 다시 만드는 것이 낫다
  if (change?.added) rowAdded(table, change.added);
  else if (change?.removedId != null) rowRemoved(table, userId, change.removedId);
  // **날짜가 바뀌었으면 자리를 옮긴다** (2026-09-30 — 색인이 차례를 들기 시작했다).
  // 값만 바뀐 것은 손댈 것이 없다 — 색인이 들고 있는 것이 그 줄 자체(같은 객체)다
  else if (change?.moved) rowMoved(table, userId, change.moved);
  else if (change?.updated) { /* 같은 객체라 손댈 것이 없다 */ }
  else invalidateRows(table);
}

// ── 인덱스 캐시 (O(n) → O(1) 조회) ──
const _index = { userById: null, userByEmail: null, userByUsername: null };

// ── 사람별 줄 색인 ── (2026-09-18, `npm run bench` 로 잡았다)
//
// 목록을 받을 때마다 **모든 사람의 모든 줄**을 훑어 걸렀다. 재보면 사람 10명 ·
// 5년치(29만 줄)에서 한 번에 10.5ms 다 — 쓰는 사람이 늘면 그만큼 길어진다.
// 내 줄만 모아 들고 있으면 그 일이 없어진다.
//
// **표(`_queryCache`)와 다르다.** 표는 5초짜리 사본이고 이건 **어느 줄이 누구 것인지**를
// 들고 있는 것이다 — 줄이 생기거나 사라질 때만 버린다.
const _rowIndex = { workouts: null, inbody: null };

// ── 날짜 정렬은 **그냥 비교**로 한다 ── (2026-09-18, `npm run bench` 로 잡았다)
//
// `localeCompare` 는 나라별 규칙을 보는 함수다. 그런데 여기서 견주는 것은
// `2026-09-18` 같은 **ISO 날짜와 시각**이고, 그런 글자는 **사전 순서가 곧 시간 순서**다 —
// 나라 규칙을 볼 일이 없다. 재보면 29,200줄 정렬에 **29.1ms → 4.3ms** 이고,
// 결과는 한 줄도 다르지 않다 (같은지 값으로 맞춰봤다).
//
// 이 자리는 **목록을 받을 때마다** 지난다 — 화면이 뜰 때, 저장한 뒤, 새로고침 때.
const descStr = (a, b) => (a < b ? 1 : a > b ? -1 : 0);   // 최신이 앞

/**
 * 운동 이름을 눕힌다 — **앱의 `frontend/src/data/flatName.js` 와 같은 식이다**
 * (2026-11-27). 거기 머리글이 「이 앱에서 운동 이름을 견주는 식은 이것 하나다」라고
 * 적어둔 그 식이고, 다른 런타임이라 불러올 수 없어 글자를 옮겨 적었다.
 *
 * **자가 두 식을 맞춰 본다** (`backend/scripts/check-gymkey.cjs` 가 그 앱 파일을 읽어
 * 같은 보기들로 견준다) — 한쪽만 고치면 그 자가 운다. 쓰는 자리는 기구 세팅이다.
 */
const flatExercise = (s) => String(s || '')
  .toLowerCase()
  .replace(/[\s.,!?~·・\-_'"()]/g, '');
/** 같은 운동인가 (빈 이름은 아무것과도 같지 않다) */
const sameExercise = (a, b) => {
  const x = flatExercise(a);
  return !!x && x === flatExercise(b);
};
const ascStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);    // 적은 차례대로

// ── 색인을 **정렬된 채로** 들고 있는다 ── (2026-09-30, `npm run bench` 로 잡았다)
//
// 여태 색인은 「누구 것인가」만 들고, 차례는 **읽을 때마다** 매겼다. 그래서 저장한 뒤
// 첫 조회가 29,200줄을 다시 정렬했다 — 재보면 **6.5ms** 다(표에 있을 때는 0.14ms).
// 이 자리는 화면이 뜰 때 · 세트를 적은 뒤마다 지난다.
//
// 차례를 **색인이 들고 있으면** 읽는 쪽은 베끼기만 한다. 대신 줄이 생기거나 날짜가
// 바뀔 때 **제자리를 지켜야** 한다 — 아래 `rowAdded` · `rowMoved` 가 그 일을 한다.
// (틀린 차례를 들고 있으면 기록이 뒤섞여 보이므로, `npm run save` 가 값으로 지킨다)
//
// ── 견주는 자는 **끝까지 갈라야 한다** ── (2026-10-21)
//
// 2천 번 아무 차례로 흔들어 보고 찾았다(`npm run save` 에 그 판을 넣어뒀다).
// 여기까지 봐도 **같다(0)고 나오는 두 줄**이 있었다 — 루틴 한 판을 「운동 기록에
// 남기기」로 저장하면 네 줄이 **같은 밀리초**에 들어가서 `date` 도 `created_at` 도 같다.
//
// 같다고 나오면 차례는 **그때까지의 사연**으로 정해진다. 그래서 이런 일이 났다 —
//
//     적은 직후                   가슴 → 등 → 어깨
//     등의 날짜를 고쳤다 되돌린 뒤    가슴 → 어깨 → 등     ← 등이 저절로 내려갔다
//     서버가 다시 뜨면              가슴 → 등 → 어깨     ← 또 저절로 올라온다
//
// 색인은 옮긴 줄을 「같은 것들 뒤」에 꽂고(`_insertSorted`), 파일을 다시 정렬하면
// 그 줄이 적힌 차례(번호 순)로 돌아온다. **두 길이 서로 다른 답을 준다는 뜻이다** —
// 바로 위 주석이 「틀린 차례를 들고 있으면 기록이 뒤섞여 보인다」고 적어둔 그것.
//
// 번호까지 본다. **적은 차례(번호가 작은 것이 위)로 맞춘다** — 파일을 다시 정렬했을
// 때 나오던 차례가 그것이라, 이미 쓰고 있는 사람의 목록이 달라지지 않는다.
const ROW_CMP = {
  // 운동은 같은 날이 여럿이라 적은 때까지 본다 (`getWorkouts` 가 쓰던 자와 같은 것)
  workouts: (a, b) => descStr(a.date, b.date)
    || descStr(a.created_at || '', b.created_at || '')
    || (a.id - b.id),
  inbody: (a, b) => descStr(a.date, b.date) || (a.id - b.id),
};

/**
 * 정렬된 줄 목록에 하나를 **제자리에 꽂는다.**
 *
 * 같은 값(견줘서 0)들 **뒤에** 넣는다 — `Array.sort` 는 같은 것의 차례를 안 바꾸므로
 * (V8 은 안정 정렬) 여태와 같은 차례가 되게 하려면 뒤로 가야 한다.
 */
function _insertSorted(list, row, cmp) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(row, list[mid]) < 0) hi = mid; else lo = mid + 1;
  }
  list.splice(lo, 0, row);
}

function _buildRowIndex(table) {
  const data = load();
  const map = new Map();
  for (const row of data[table] || []) {
    if (!row || row.user_id == null) continue;
    const list = map.get(row.user_id);
    if (list) list.push(row); else map.set(row.user_id, [row]);
  }
  // **한 번만 정렬한다.** 읽을 때마다 하던 일을 여기로 옮긴 것이다
  const cmp = ROW_CMP[table];
  if (cmp) map.forEach((list) => list.sort(cmp));
  _rowIndex[table] = map;
  return map;
}

/** 그 사람의 줄만. **돌려주는 것을 고치지 말 것** — 색인이 들고 있는 그 배열이다 */
function rowsOf(table, userId) {
  const map = _rowIndex[table] || _buildRowIndex(table);
  return map.get(userId) || [];
}

/** 통째로 버린다. **계정을 지울 때만** 쓴다 — 그때는 어느 줄이 사라졌는지 세지 않는다 */
function invalidateRows(table) { _rowIndex[table] = null; }

// ── 색인은 **버리지 않고 그 자리만 고친다** ── (2026-09-18)
//
// 처음에는 줄이 바뀔 때마다 색인을 버렸다. 그런데 그러면 **저장한 뒤 첫 조회가 29만
// 줄을 다시 훑는다** — 고치려던 것과 같은 일을 하는 셈이다(재보니 13ms).
// 한 줄 늘었으면 그 사람 자리에 한 줄만 밀어 넣으면 된다.
//
// **고치기(update)는 아무것도 안 한다** — 줄은 제자리에서 값만 바뀌고, 색인이 들고
// 있는 것은 그 줄 자체(같은 객체)라 이미 바뀐 값을 들고 있다.
function rowAdded(table, row) {
  const map = _rowIndex[table];
  if (!map || !row || row.user_id == null) return;
  const list = map.get(row.user_id);
  if (!list) { map.set(row.user_id, [row]); return; }
  const cmp = ROW_CMP[table];
  // **차례를 지켜 꽂는다** (2026-09-30). 그냥 뒤에 붙이면 어제 것을 오늘 적은 사람의
  // 목록이 뒤섞인다 — 읽는 쪽이 더는 정렬하지 않기 때문이다
  if (cmp) _insertSorted(list, row, cmp); else list.push(row);
}

/**
 * 줄의 **차례가 달라졌다** — 빼서 다시 꽂는다 (2026-09-30).
 *
 * 날짜를 고치면 그 줄은 다른 자리로 가야 한다. 여태는 고치기(update)에 아무것도
 * 안 했는데, 그때는 읽는 쪽이 매번 정렬했으니 괜찮았다. 이제는 색인이 차례를 들고
 * 있으므로 **여기서 옮기지 않으면 목록이 뒤섞인 채로 보인다.**
 */
function rowMoved(table, userId, row) {
  const map = _rowIndex[table];
  if (!map || !row) return;
  const list = map.get(userId);
  if (!list) return;
  const i = list.indexOf(row);
  if (i >= 0) list.splice(i, 1);
  const cmp = ROW_CMP[table];
  if (cmp) _insertSorted(list, row, cmp); else list.push(row);
}

function rowRemoved(table, userId, id) {
  const map = _rowIndex[table];
  if (!map) return;
  const list = map.get(userId);
  if (!list) return;
  const i = list.findIndex((r) => r.id === id);
  if (i >= 0) list.splice(i, 1);
}

// 이메일은 대소문자를 가리지 않는다.
//
// 예전에는 그대로 비교했다. 그래서 `Kevin@Gmail.com` 으로 가입한 사람이
// `kevin@gmail.com` 으로 로그인하면 "없는 계정" 이 되고, 게다가 그 주소로 **또 가입이 됐다.**
// 같은 사람의 계정이 둘로 갈리고 기록도 갈린다. 저장은 적은 그대로 두고, 찾고 비교할 때만 낮춘다.
const emailKey = (email) => String(email || '').trim().toLowerCase();

// 아이디도 이메일과 **같은 규칙**으로 맞춘다.
//
// 회원가입 화면은 친 것을 소문자로 낮춰 보낸다(`val.toLowerCase()`). 그런데 서버의
// 조회는 대소문자를 그대로 가리고 있었다 — `Kevin12` 로 가입한 줄 아는 사람이
// 로그인 화면에 `Kevin12` 를 치면 **없는 계정**이 된다. 화면은 「아이디 또는 비밀번호가
// 틀렸어요」라고만 하니 사람은 비밀번호를 의심한다.
//
// 이메일은 emailKey 로 이미 맞추고 있었다. 아이디만 빠져 있었다.
const usernameKey = (username) => String(username || '').trim().toLowerCase();

// refresh token 은 해시로만 담는다. `this.` 로 부르지 않는다 —
// 이 파일의 다른 도우미(load · save · emailKey)처럼 모듈 함수로 둬야, 나중에
// `const { saveRefreshToken } = db` 처럼 떼어 쓰는 사람이 생겨도 안 깨진다
const refreshHash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

function rebuildIndex() {
  const data = load();
  _index.userById = new Map();
  _index.userByEmail = new Map();
  _index.userByUsername = new Map();
  for (const u of data.users) {
    _index.userById.set(u.id, u);
    _index.userByEmail.set(emailKey(u.email), u);
    if (u.username) _index.userByUsername.set(usernameKey(u.username), u);
  }
}

function invalidateUserIndex() { _index.userById = null; }

const db = {
  /**
   * 바깥에서 파일이 바뀌었으면 그쪽을 읽어 맞춘다 — **요청 문턱에서 부른다.**
   *
   * `load()` 안에도 같은 검사가 있지만 그것만으로는 모자랐다 (2026-09-30):
   * 색인이 이미 짜여 있으면 `findUserByEmail` 같은 읽기는 **`load()` 를 아예 안 부른다.**
   * 그래서 지운 계정을 「아직 있다」고 답하는 자리가 남았다. 요청마다 한 번 여기서 보면
   * 어느 길로 들어와도 같다 (`STAT_EVERY_MS` 로 1초에 한 번으로 묶여 있다).
   */
  syncIfChangedOutside() { _syncFromDiskIfChanged(); },

  // users (인덱스 기반 O(1) 조회)
  findUserByEmail(email) {
    if (!_index.userById) rebuildIndex();
    return _index.userByEmail.get(emailKey(email)) || null;
  },
  findUserById(id) {
    if (!_index.userById) rebuildIndex();
    return _index.userById.get(id) || null;
  },
  findUserByUsername(username) {
    if (!_index.userById) rebuildIndex();
    return _index.userByUsername.get(usernameKey(username)) || null;
  },
  // ── ★ **만드는 자리가 메일만 보고 관리자로 박았다** ── (2026-11-26 · 근호 안전 3 의 뿌리)
  //
  // 아래 `role` 한 줄이 `ADMIN_EMAIL` 과 메일이 같으면 **만들면서 바로 `admin`** 으로
  // 박는다. 메일 가입은 그 주소로 **번호를 받아 맞춘 사람**이라 그 판단이 선다.
  // 그런데 **소셜 가입은 그 확인이 없다** — 네이버는 메일 확인을 알려주지 않으므로
  // (`routes/oauth.js` 의 `MAIL_UNTRUSTED`), 주인이 아직 가입하지 않은 동안 그 주소를
  // 제 네이버 계정에 적어둔 사람이 **만들어지는 그 순간 관리자**가 됐다.
  //
  // `oauth.js` 쪽에 막음을 세웠지만 **이 줄이 그 앞에서 비껴갔다**(자가 그것을 잡았다).
  // 그래서 **부르는 쪽이 켜야** 승격한다 — `allowAdmin: true` 가 아니면 그냥 사람이다.
  //
  // ★ **기본값을 꺼짐으로 뒤집었다** (2026-11-26 밤 · 정석 감사 넘김). 처음에는
  // 「여태와 같게」 켜둔 채로 `oauth.js` 만 끄게 했는데 — 그러면 **새로 계정을 만드는
  // 길이 생기는 날 아무도 모르게 관리자를 준다**(이 집이 여러 번 겪은 꼴이다:
  // 「칸을 늘리는 사람은 그 줄도 같이 본다」가 세 번 적힌 자리가 있다).
  //
  // 뒤집어도 **아무도 안 막힌다** — 메일 가입은 그 주소로 **번호를 맞춘 사람**이고,
  // 그 길(`routes/auth.js` 의 가입)은 **계정을 만든 바로 뒤에 한 번 더 승격한다.**
  // 로그인 길도 같은 자리를 지난다. 즉 승격은 **확인을 거친 길에서만** 일어난다.
  // 「모를 때는 막는 쪽으로 틀린다」가 이 집의 선이고, 기본값이 그 선을 따라야 한다.
  createUser(email, password, nickname, username, opts = {}) {
    const data = load();
    if (data.users.some(u => emailKey(u.email) === emailKey(email))) {
      throw new Error('DUPLICATE_EMAIL');
    }
    if (username && data.users.some(u => usernameKey(u.username) === usernameKey(username))) {
      throw new Error('DUPLICATE_USERNAME');
    }
    const id = data._nextId.users || 1;
    data._nextId.users = id + 1;
    const role = (opts.allowAdmin === true
      && process.env.ADMIN_EMAIL && emailKey(email) === emailKey(process.env.ADMIN_EMAIL)) ? 'admin' : 'user';
    const user = { id, email, password, nickname, username: username || null, role, created_at: new Date().toISOString() };
    data.users.push(user);
    invalidateUserIndex();
    save(data);
    return { lastInsertRowid: id };
  },

  // workouts
  getWorkouts(userId) {
    const cacheKey = 'w_' + userId;
    // **표에 있는 것도 사본으로 준다** (2026-09-19, `npm run save` 로 잡았다).
    // 여태 표에 담아둔 그 배열을 그대로 돌려줬다 — 받은 쪽이 `sort`·`reverse`·`push` 를
    // 한 번만 해도 **표가 그대로 오염되고, 5초 동안 모두가 그것을 본다.**
    // 줄을 베끼는 것이 아니라 가리키는 것만 베낀다 (29만 줄에 0.1ms 였다)
    if (_queryCache.has(cacheKey) && Date.now() - _queryCache.get(cacheKey).t < 5000) return _queryCache.get(cacheKey).d.slice();
    // **내 줄만 모아둔 것에서 가져온다** (2026-09-18) — 여태 모든 사람의 모든 줄을
    // 훑었다. 사람 10명 · 5년치에서 10.5ms → 0.2ms.
    // 정렬은 여기서 한다: 색인은 「누구 것인가」만 들고, 차례는 화면이 정하는 것이다.
    // **사본에 정렬한다** — 색인이 들고 있는 배열을 제자리에서 뒤집으면 그 배열을
    // 쓰는 다음 사람이 뒤집힌 것을 본다
    // **정렬은 색인이 이미 해뒀다** (2026-09-30). 여기서 29,200줄을 다시 매기던 것을
    // 넣는 자리로 옮겼다 — 저장한 뒤 첫 조회가 6.5ms → 베끼는 값만 남는다
    const result = rowsOf('workouts', userId).slice();
    _queryCache.set(cacheKey, { d: result, t: Date.now() });
    return result.slice();   // 표에 담아둔 것과 **다른 배열**을 준다 (위 참고)
  },
  // 「그 날 한 것만」(`getWorkoutsByDate`) 은 2026-09-19 에 걷었다 —
  // 그것을 쓰던 길(`GET /api/workouts/:date`)을 앱이 한 번도 안 불렀다.
  // 하루치는 앱이 들고 있는 목록에서 걸러 쓴다 (`routes/workouts.js` 참고)

  // clientKey 는 오프라인에서 적어 **줄에 세워둔 것**을 올릴 때 그 줄의 로컬 id 다.
  //
  // 지하에서 적은 세트는 신호가 돌아오면 줄에서 하나씩 올린다. 그런데 서버가 받고
  // 나서 **답이 오는 길에 끊기면**, 화면은 「못 올렸다」로 알고 그 줄을 안 지운다 —
  // 다음에 또 올린다. 그러면 같은 세트가 서버에 둘로 남는다 (적어도-한-번 전송의 고질).
  // 그 줄의 id 를 같이 보내면, 두 번째부터는 이미 있는 것을 돌려주고 새로 만들지 않는다.
  // **온라인에서 바로 저장하는 것에는 이 키가 없다** — 그건 매번 새로 만드는 게 맞다.
  // `link` 는 **이 줄이 바로 앞 줄과 묶인다**는 표시다 (2026-10-05) —
  // 'super'(슈퍼세트: 쉬지 않고 다른 운동) · 'drop'(드롭세트: 무게만 내려 이어서).
  // 묶음 번호를 따로 두지 않는다. 「앞 줄과 묶인다」만 있으면 줄 셋도 이어진다
  createWorkout(userId, date, exercise, weight, sets, reps, clientKey = null, link = null, cardio = null, extra = null) {
    const data = load();
    if (clientKey) {
      // **내 줄만 본다** (2026-09-30). 여태 모든 사람의 모든 줄을 훑었다 — 지하에서
      // 적어 세워둔 것이 신호가 돌아와 쉰 줄씩 올라오면 그 훑기가 줄마다 한 번씩
      // 일어난다(5년치면 29,200줄 × 줄 수). 색인은 같은 답을 O(내 줄)로 준다.
      // 걸러내는 조건이 같으므로(`user_id` · `client_key`) 답은 한 줄도 다르지 않다
      const mine = rowsOf('workouts', userId);
      const existing = mine.find(w => w.client_key === clientKey);
      // **담은 줄을 같이 돌려준다** (2026-10-31) — 화면이 그것을 제자리에 꽂고
      // **목록 전체를 다시 받지 않는다**(5년치가 4.15MB 다. 아래 `createWorkout` 머리글)
      if (existing) return { lastInsertRowid: existing.id, deduped: true, record: existing };
    }
    const id = nextId('workouts');
    // ── **「적은 시각」이 실려 오면 그것을 쓴다** ── (2026-11-26 · 정석, TODO 11/26 ④)
    //
    // 여태 **들어온 순간**을 찍었다. 그런데 지하에서 적은 한 판은 신호가 돌아올 때
    // 몇 초 안에 다 올라간다 — 그 순간들이 찍혀 **한 판이 「몰아 적은 날」**이 됐고,
    // `data/pace.js` 가 그 날의 운동 시간 · 쉰 시간을 **못 재고 줄을 지웠다.**
    // 그날 줄 차례도 온라인 줄과 섞인다.
    //
    // 받는 자리는 **`utils/workoutFields.js` 의 `normalizeCreatedAt` 하나**다.
    // 안 실려 오면(온라인에서 바로 적는 길) 여태처럼 지금을 찍는다.
    //
    // **파일로 넣는 길은 이 칸을 안 쓴다** — 그쪽은 「순서」 칸으로 푼다(TODO ⑦ ·
    // `routes/export.js` · `routes/importData.js`). 남의 파일에 적힌 시각을 그대로
    // 믿고 찍는 것보다, **그날 몇째인가**만 받아 넣는 차례를 세우는 쪽이 좁다
    const stamped = extra && extra.createdAt ? extra.createdAt : null;
    const workout = { id, user_id: userId, date, exercise, weight, sets, reps,
      created_at: stamped || new Date().toISOString() };
    if (clientKey) workout.client_key = clientKey;
    // 없으면 칸을 안 만든다 — 옛 줄과 모양이 같아야 섞어 읽을 때 갈라지지 않는다
    if (link) workout.link = link;
    // 유산소 줄의 시간 · 거리 (2026-11-05) — **있을 때만 칸을 만든다**.
    // 없는 칸을 `null` 로 만들어두면 옛 줄과 모양이 갈려 섞어 읽을 때 걸린다
    if (cardio && cardio.minutes != null) workout.minutes = cardio.minutes;
    if (cardio && cardio.distanceKm != null) workout.distance_km = cardio.distanceKm;
    // 한 줄 메모 · 여유 횟수 (2026-11-18) — 있을 때만 칸을 만든다 (위와 같은 결)
    if (extra && extra.note) workout.note = extra.note;
    if (extra && extra.rir) workout.rir = extra.rir;
    // 오른쪽 무게 · 횟수 (2026-11-19) — **좌우가 다를 때만** 자가 값을 준다
    // (`utils/workoutFields.js` 의 `normalizeSideWeight` 머리글). 같으면 `null` 이라
    // 칸이 안 생기고, 그래서 안 적는 사람의 줄은 지금과 모양이 같다
    if (extra && extra.weightR != null) workout.weight_r = extra.weightR;
    if (extra && extra.repsR != null) workout.reps_r = extra.repsR;
    data.workouts.push(workout);
    afterRowChange('workouts', userId, { added: workout });
    save(data);
    // ── **담은 줄을 돌려준다** ── (2026-10-31)
    //
    // 여태 번호만 줬다. 그래서 화면은 적은 뒤 **목록을 통째로 다시 받았다** —
    // 5년치면 **4.15MB(gzip 210KB)** 고, 세트 하나를 적을 때마다 그 왕복이 일어난다
    // (`npm run http` 가 그 수를 적는다). 헬스장에서 LTE 로 쓰는 앱이다.
    //
    // 줄을 돌려주면 화면이 그것을 제자리에 꽂는다. **보낸 날글이 아니라 담은 줄**을
    // 쓰는 것이 또 중요하다 — 서버는 이름을 다듬어 담는다(10/28 ③ · 10/31 ㊷).
    return { lastInsertRowid: id, record: workout };
  },
  deleteWorkout(id, userId) {
    const data = load();
    const idx = data.workouts.findIndex(w => w.id === id && w.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.workouts.splice(idx, 1);
    afterRowChange('workouts', userId, { removedId: id });
    save(data);
    return { changes: 1 };
  },
  // ── **지하에서 적어 세운 줄의 로컬 id 로도 찾는다** ── (2026-11-26 · 정석)
  //
  // 지하에서 적은 줄은 화면에서 `local-...` id 를 달고 있다(`data/offline.js`).
  // 신호가 돌아와 올라가면 서버 줄이 되고 **번호가 바뀌는데**, 그 사이 수정 칸을
  // 열어둔 사람의 손에는 **옛 로컬 id** 가 남아 있다. 그 손으로 고치면 화면은
  // 「줄에서 고친다」로 가고 — 줄에는 이미 없으니 **아무것도 못 고치고 조용히
  // 「담았다」고 답했다**(TODO 11/26 높음 1). 서버는 옛 값 그대로다.
  //
  // 서버 줄에는 그 로컬 id 가 `client_key` 로 남아 있다(위 `createWorkout`) —
  // 두 번 넣지 않으려고 두는 표인데, **그 표가 곧 「그 줄이 무엇이 되었나」**다.
  // **색인으로 찾는다** — 모든 사람의 모든 줄을 훑지 않는다(`rowsOf` 머리글)
  findWorkoutByClientKey(userId, clientKey) {
    if (!clientKey) return null;
    return rowsOf('workouts', userId).find(w => w.client_key === clientKey) || null;
  },
  updateWorkout(id, userId, fields) {
    const data = load();
    const workout = data.workouts.find(w => w.id === id && w.user_id === userId);
    if (!workout) return { changes: 0 };
    // **날짜가 달라지면 색인에서 자리를 옮겨야 한다** (2026-09-30 — 색인이 차례를 든다).
    // 고치기 전에 견준다. 뒤에 견주면 이미 같은 값이라 달라진 것을 알 수 없다
    const moved = fields.date !== undefined && fields.date !== workout.date;
    if (fields.date !== undefined) workout.date = fields.date;
    if (fields.exercise !== undefined) workout.exercise = fields.exercise;
    if (fields.weight !== undefined) workout.weight = fields.weight;
    if (fields.sets !== undefined) workout.sets = fields.sets;
    if (fields.reps !== undefined) workout.reps = fields.reps;
    // 유산소 줄의 시간 · 거리 (2026-11-05). **`null` 이 오면 칸을 지운다** —
    // 유산소 줄로 고치면 세트·횟수가 빠지고 되돌리면 시간·거리가 빠진다.
    // 두 모양이 한 줄에 같이 남으면 읽는 쪽마다 다른 것을 보고 다른 말을 한다
    // 한 줄 메모 · 여유 횟수도 같은 결 (2026-11-18) — `undefined` 는 그대로, `null` 은 지운다
    for (const k of ['minutes', 'distance_km', 'note', 'rir', 'weight_r', 'reps_r']) {
      if (fields[k] === undefined) continue;
      if (fields[k] === null) delete workout[k];
      else workout[k] = fields[k];
    }
    if (fields.sets === null) delete workout.sets;
    if (fields.reps === null) delete workout.reps;
    workout.updated_at = new Date().toISOString();
    afterRowChange('workouts', userId, moved ? { moved: workout } : { updated: true });
    save(data);
    return { changes: 1, workout };
  },

  // inbody
  getInbody(userId) {
    const cacheKey = 'i_' + userId;
    // 운동 쪽과 같은 이유로 **사본을 준다** (위 `getWorkouts` 참고)
    if (_queryCache.has(cacheKey) && Date.now() - _queryCache.get(cacheKey).t < 5000) return _queryCache.get(cacheKey).d.slice();
    const result = rowsOf('inbody', userId).slice();   // 차례는 색인이 들고 있다 (위 참고)
    _queryCache.set(cacheKey, { d: result, t: Date.now() });
    return result.slice();
  },
  createInbody(userId, date, height, weight, fat_pct, muscle_kg, water_l, bmi) {
    const id = nextId('inbody');
    const data = load();
    const record = { id, user_id: userId, date, height, weight, fat_pct, muscle_kg, water_l, bmi, created_at: new Date().toISOString() };
    data.inbody.push(record);
    afterRowChange('inbody', userId, { added: record });
    save(data);
    return { lastInsertRowid: id };
  },
  deleteInbody(id, userId) {
    const data = load();
    const idx = data.inbody.findIndex(r => r.id === id && r.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.inbody.splice(idx, 1);
    afterRowChange('inbody', userId, { removedId: id });
    save(data);
    return { changes: 1 };
  },
  updateInbody(id, userId, fields) {
    const data = load();
    const record = data.inbody.find(r => r.id === id && r.user_id === userId);
    if (!record) return { changes: 0 };
    // 운동 쪽과 같다 — 날짜가 달라지면 색인에서 자리를 옮긴다 (2026-09-30)
    const moved = fields.date !== undefined && fields.date !== record.date;
    if (fields.date !== undefined) record.date = fields.date;
    if (fields.height !== undefined) record.height = fields.height;
    if (fields.weight !== undefined) record.weight = fields.weight;
    if (fields.fat_pct !== undefined) record.fat_pct = fields.fat_pct;
    if (fields.muscle_kg !== undefined) record.muscle_kg = fields.muscle_kg;
    if (fields.water_l !== undefined) record.water_l = fields.water_l;
    if (fields.bmi !== undefined) record.bmi = fields.bmi;
    record.updated_at = new Date().toISOString();
    afterRowChange('inbody', userId, moved ? { moved: record } : { updated: true });
    save(data);
    return { changes: 1, record };
  },

  // user updates
  // 성별. 참고 범위를 그리는 데만 쓴다.
  //
  // **안 고를 수 있다.** null 이면 화면이 범위를 안 그리고 숫자만 보여준다 —
  // 필수로 받으면, 알려주기 싫은 사람이 인바디 화면을 아예 못 쓰게 된다.
  updateUserSex(id, sex) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    if (sex === null) delete user.sex;
    else user.sex = sex;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  updateUserNickname(id, nickname) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    user.nickname = nickname;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  // 아이디를 바꾼다 (2026-10-02).
  //
  // **대소문자만 다른 것도 중복이다** — `usernameKey` 로 견준다. 가입(`createUser`)이
  // 쓰는 것과 같은 열쇠다. 따로 적으면 가입에서는 막히고 여기서는 통하는 자리가 생긴다.
  //
  // 바꾼 날을 같이 적는다. **옛 아이디는 안 남긴다** — 남겨두고 로그인까지 받으면
  // 아이디가 둘인 계정이 되고, 그러면 「누구의 아이디인가」가 흐려진다.
  updateUserUsername(id, username) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    if (data.users.some(u => u.id !== id && usernameKey(u.username) === usernameKey(username))) {
      throw new Error('DUPLICATE_USERNAME');
    }
    // **소셜이라는 표시를 아이디에서 떼어 적어 둔다.** `isSocialAccount` 는 아이디
    // 모양(`google_xxxxxxxx`)으로도 알아보는데, 이름을 바꾸면 그 증거가 사라진다 —
    // 그러면 비밀번호가 없는 사람에게 비밀번호를 묻고, 계정도 못 지우게 된다
    if (db.isSocialAccount(user)) user.is_social = true;
    // **소셜이 아니면 그 사실도 적어 둔다** (2026-11-24). 안 적으면 새 아이디의 **모양**이
    // 증거가 되어, 비밀번호로 가입한 사람이 `google_1a2b3c4d` 로 바꾸는 순간 「비밀번호를
    // 모르는 사람」이 된다(= 비밀번호 없이 계정 지우기). 11/23 에 그 모양을 거절해 막았지만,
    // **거절이 뚫리면 그 뒤에 아무것도 없다** — 이 줄은 모양이 아니라 사실을 본다
    else user.has_password = true;
    user.username = username;
    user.usernameChangedAt = new Date().toISOString();
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  // ── ★ **비밀번호를 바꿔도 15분은 옛 세션이 살았다** ── (2026-11-26 · 근호 점검 안전 7)
  //
  // 바꾸는 두 길(`/auth/password` · `/auth/reset-password`)은 **로그인 유지 열쇠를
  // 전부 걷었다**(`deleteUserRefreshTokens`). 그런데 그때 남의 손에 들려 있던
  // **접근 토큰(15분)** 은 그대로 살아 있었다 — 쫓아내려고 비밀번호를 바꾼 사람이
  // **15분을 더 기다려야** 했다. 훔쳐 간 쪽은 그 15분으로 할 일을 다 한다.
  //
  // 그래서 **바꾼 시각을 찍는다.** 검사는 `middleware/auth.js` 가 한다 —
  // 그 시각보다 **먼저 발급된 토큰은 안 받는다**.
  //
  // 찍는 자리를 여기 한 곳으로 둔다. 바꾸는 길이 둘(앞으로 더 생길 수 있다)인데
  // 둘 다 이 손을 지나므로, **그 길마다 적는 것보다 이 줄 하나**가 안 빠진다
  // (이 앱이 「한쪽만 고쳐지는 꼴」을 여러 번 겪었다)
  updateUserPassword(id, hashedPassword) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    user.password = hashedPassword;
    user.pw_changed_at = new Date().toISOString();
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  // measures
  // ── **같은 날 두 번 잰 것의 앞뒤를 가린다** ── (2026-11-26 · 정석, 근호 11/25 의심 목록)
  //
  // 여태 날짜만 보고 세웠다(`descStr(date)`). `Array.sort` 는 같은 것의 차례를 안
  // 바꾸므로(V8 은 안정 정렬) **같은 날 두 줄은 적은 차례(오래된 것이 앞)로 남았다** —
  // 그런데 이 목록을 받는 화면들은 **첫 줄을 「최근」으로 읽는다**
  // (`ShoulderSection:71` 의 `upto[0]`). 아침에 재고 저녁에 다시 잰 사람은
  // **아침 값을 「최근」으로** 보고, 「어깨가 +1.5cm 늘었어요」가 거짓이 된다.
  // (같은 날 두 번 재는 것은 둘레 · 스톱워치에서 실제로 있는 일이라 내보내기가
  //  그 때문에 「번호」 칸을 두고 있다 — `routes/export.js`)
  //
  // 운동 줄의 자(`ROW_CMP`)와 **같은 결로** 끝까지 가른다 — 적은 때 내림, 그래도
  // 같으면 번호. **번호는 오름**이다(적은 차례): 같은 밀리초에 들어간 두 줄은
  // 운동 쪽과 같은 뜻으로 서야 한다
  getMeasures(userId) {
    const data = load();
    return (data.measures || [])
      .filter(m => m.user_id === userId)
      .sort((a, b) => descStr(a.date, b.date)
        || descStr(a.created_at || '', b.created_at || '')
        || (a.id - b.id));
  },
  createMeasure(userId, type, date, measureData) {
    const id = nextId('measures');
    const data = load();
    if (!data.measures) data.measures = [];
    const record = { id, user_id: userId, type, date, data: measureData, created_at: new Date().toISOString() };
    data.measures.push(record);
    bumpVer('measures', userId);
    save(data);
    return { lastInsertRowid: id };
  },
  deleteMeasure(id, userId) {
    const data = load();
    if (!data.measures) return { changes: 0 };
    const idx = data.measures.findIndex(m => m.id === id && m.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.measures.splice(idx, 1);
    bumpVer('measures', userId);
    save(data);
    return { changes: 1 };
  },

  // clientErrors — 흰 화면이 났을 때 브라우저가 보내온 것
  addClientError(row) {
    const data = load();
    if (!data.clientErrors) data.clientErrors = [];
    data.clientErrors.push({ at: new Date().toISOString(), ...row });
    // 백 건만. 오래된 것부터 버린다
    if (data.clientErrors.length > 100) data.clientErrors = data.clientErrors.slice(-100);
    save(data);
  },
  getClientErrors() {
    return [...(load().clientErrors || [])].reverse();   // 최신이 위
  },
  clearClientErrors() {
    const data = load();
    data.clientErrors = [];
    save(data);
  },

  // plans — 앞으로 할 것
  //
  // 날짜 오름차순으로 준다. 달력은 날짜로 찾아 쓰고, 목록은 가까운 날부터 본다
  getPlans(userId) {
    const data = load();
    return (data.plans || [])
      .filter(p => p.user_id === userId)
      .sort((a, b) => ascStr(a.date, b.date) || a.id - b.id);
  },
  createPlan(userId, plan) {
    const id = nextId('plans');
    const data = load();
    if (!data.plans) data.plans = [];
    const row = { id, user_id: userId, created_at: new Date().toISOString(), ...plan };
    data.plans.push(row);
    save(data);
    return row;
  },
  deletePlan(id, userId) {
    const data = load();
    if (!data.plans) return { changes: 0 };
    const idx = data.plans.findIndex(p => p.id === id && p.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.plans.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // notes — 루틴 메모장
  getNotes(userId) {
    const data = load();
    return (data.notes || [])
      .filter(n => n.user_id === userId)
      // 최근에 고친 것이 위다. 메모장은 **지금 짜고 있는 것**을 보러 오는 자리다
      .sort((a, b) => descStr(String(a.updated_at), String(b.updated_at)));
  },
  // date 를 주면 **달력의 그날 메모**, 안 주면 루틴 메모다 (`routes/notes.js` 참고)
  createNote(userId, body, date = null) {
    const id = nextId('notes');
    const data = load();
    if (!data.notes) data.notes = [];
    const now = new Date().toISOString();
    const row = { id, user_id: userId, body, date, created_at: now, updated_at: now };
    data.notes.push(row);
    save(data);
    return row;
  },
  updateNote(id, userId, body) {
    const data = load();
    const note = (data.notes || []).find(n => n.id === id && n.user_id === userId);
    if (!note) return { changes: 0, note: null };
    note.body = body;
    note.updated_at = new Date().toISOString();
    save(data);
    return { changes: 1, note };
  },
  deleteNote(id, userId) {
    const data = load();
    if (!data.notes) return { changes: 0 };
    const idx = data.notes.findIndex(n => n.id === id && n.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.notes.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // myRoutines
  getMyRoutines(userId) {
    const data = load();
    return (data.myRoutines || []).filter(r => r.user_id === userId);
  },
  createMyRoutine(userId, name, exercises) {
    const id = nextId('myRoutines');
    const data = load();
    if (!data.myRoutines) data.myRoutines = [];
    const record = { id, user_id: userId, name, exercises, created_at: new Date().toISOString() };
    data.myRoutines.push(record);
    save(data);
    // **담은 것을 돌려준다** (2026-10-28). 여태 번호만 줬다 — 이름과 운동 이름은
    // 라우트가 `cleanName`·`sanitize` 로 **다듬어서** 담는데, 그 다듬은 글자를
    // 아무도 돌려받지 못해 화면은 자기가 보낸 날글을 목록에 얹었다
    // (「월요일   가슴」이 「월요일 가슴」으로 담기는데 화면엔 세 칸이 그대로)
    return { lastInsertRowid: id, record };
  },
  // 루틴에 운동을 더 넣을 때 쓴다. 이름을 바꾸는 데도 같은 자리를 쓴다.
  // 남의 루틴은 못 고친다 — user_id 까지 맞아야 찾는다
  updateMyRoutine(id, userId, fields) {
    const data = load();
    if (!data.myRoutines) return { changes: 0 };
    const record = data.myRoutines.find(r => r.id === id && r.user_id === userId);
    if (!record) return { changes: 0 };
    if (fields.name !== undefined) record.name = fields.name;
    if (fields.exercises !== undefined) record.exercises = fields.exercises;
    record.updated_at = new Date().toISOString();
    save(data);
    return { changes: 1, record };
  },
  deleteMyRoutine(id, userId) {
    const data = load();
    if (!data.myRoutines) return { changes: 0 };
    const idx = data.myRoutines.findIndex(r => r.id === id && r.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.myRoutines.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // maintenance — 점검 스케줄
  getMaintenance() {
    const data = load();
    return Array.isArray(data.maintenance) ? data.maintenance : [];
  },
  saveMaintenance(list) {
    const data = load();
    data.maintenance = list;
    save(data);
    return data.maintenance;
  },

  // ratings — 만족도
  //
  // 한 사람당 한 줄이다. 여러 줄을 쌓으면 자주 누른 사람이 평균을 끌고 간다.
  // 다시 매기면 덮어쓰고 시각만 갱신한다.
  getRating(userId) {
    const data = load();
    return (data.ratings || []).find(r => r.user_id === userId) || null;
  },

  saveRating(userId, score) {
    const data = load();
    if (!data.ratings) data.ratings = [];
    const now = new Date().toISOString();
    const found = data.ratings.find(r => r.user_id === userId);
    if (found) {
      found.score = score;
      found.updated_at = now;
      save(data);
      return found;
    }
    const record = { id: nextId('ratings'), user_id: userId, score, created_at: now, updated_at: now };
    data.ratings.push(record);
    save(data);
    return record;
  },

  // 관리자가 보는 것은 분포뿐이다. 누가 몇 점을 줬는지는 돌려주지 않는다 —
  // 점수를 보고 사람을 대하게 되면 솔직한 점수가 안 들어온다
  getRatingStats() {
    const data = load();
    const list = data.ratings || [];
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of list) {
      if (dist[r.score] === undefined) continue;
      dist[r.score] += 1;
      sum += r.score;
    }
    const count = list.length;
    return {
      count,
      avg: count ? Number((sum / count).toFixed(2)) : 0,
      dist,
      updatedAt: list.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), ''),
    };
  },

  // reports — 제보함 (버그 · 문의 · 건의)
  //
  // 최신이 위다. 목록을 그리는 쪽에서 매번 세우지 않게 여기서 한 번만 세운다.
  // id 로 세운다 — 같은 날 여러 건이 들어와도 순서가 흔들리지 않는다.
  getReports(userId) {
    const data = load();
    return (data.reports || []).filter(r => r.user_id === userId).sort((a, b) => b.id - a.id);
  },
  getAllReports() {
    const data = load();
    return (data.reports || []).sort((a, b) => b.id - a.id);
  },
  createReport(userId, fields) {
    const id = nextId('reports');
    const data = load();
    if (!data.reports) data.reports = [];
    const now = new Date().toISOString();
    const record = {
      id,
      user_id: userId,
      kind: fields.kind,
      title: fields.title,
      body: fields.body || '',
      meta: fields.meta || {},
      device: fields.device || null,
      // 짜증 섞인 말로 통과한 것 표시. 처벌 대상이 아니라 관리자 눈에 띄게만 한다
      flagged: fields.flagged || null,
      status: 'received',
      reply: null,
      reply_at: null,
      created_at: now,
      updated_at: now,
    };
    data.reports.push(record);
    save(data);
    return record;
  },
  deleteReport(id, userId) {
    const data = load();
    if (!data.reports) return { changes: 0 };
    // 본인 것만 지운다. 관리자라도 남의 제보를 목록에서 없애지는 않는다 —
    // 답을 달아야 할 대상이 조용히 사라지면 안 된다
    const idx = data.reports.findIndex(r => r.id === id && r.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.reports.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },
  // 관리자용 — 상태와 답변만 바꾼다. 사용자가 쓴 내용은 건드리지 않는다
  updateReport(id, fields) {
    const data = load();
    if (!data.reports) return { changes: 0 };
    const report = data.reports.find(r => r.id === id);
    if (!report) return { changes: 0 };
    if (fields.status !== undefined) report.status = fields.status;
    if (fields.reply !== undefined) {
      report.reply = fields.reply;
      report.reply_at = fields.reply ? new Date().toISOString() : null;
    }
    report.updated_at = new Date().toISOString();
    save(data);
    return { changes: 1, report };
  },

  // photos (profile + compare)
  getPhotos(userId) {
    return loadPhotos().photos.filter(p => p.user_id === userId);
  },
  savePhoto(userId, type, dataUrl) {
    // type: 'profile' | 'before' | 'after'
    const store = loadPhotos();
    // For profile/before/after: replace existing of same type
    const idx = store.photos.findIndex(p => p.user_id === userId && p.type === type);
    if (idx !== -1) {
      store.photos[idx].data = dataUrl;
      store.photos[idx].updated_at = new Date().toISOString();
    } else {
      const id = store._nextId || 1;
      store._nextId = id + 1;
      store.photos.push({ id, user_id: userId, type, data: dataUrl, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    }
    bumpVer('photos', userId);
    savePhotoStore();
    return { changes: 1 };
  },
  deletePhoto(userId, type) {
    const store = loadPhotos();
    const idx = store.photos.findIndex(p => p.user_id === userId && p.type === type);
    if (idx === -1) return { changes: 0 };
    store.photos.splice(idx, 1);
    bumpVer('photos', userId);
    savePhotoStore();
    return { changes: 1 };
  },

  // ── 홈페이지 사진 (2026-09-16) ──
  //
  // **관리자가 올리고 누구나 보는 사진이다.** 사람 사진(profile · before · after)과
  // 같은 파일에 살지만 **줄을 따로 둔다** — 사람 사진은 `user_id` 로 묶여 계정을 지울
  // 때 같이 지워진다. 홈페이지 사진이 거기 섞이면 **관리자가 계정을 지우는 날
  // 사이트의 사진이 같이 사라진다.**
  //
  // 순서를 `order` 로 들고 있다. 배열 차례를 그대로 쓰면 가운데 한 장을 지웠을 때
  // 뒤엣것이 전부 한 칸씩 당겨지는데, 그걸 파일에 다시 쓰는 것보다 번호가 싸다.
  getSitePhotos() {
    const store = loadPhotos();
    return (store.sitePhotos || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  },
  addSitePhoto(dataUrl, caption) {
    const store = loadPhotos();
    if (!Array.isArray(store.sitePhotos)) store.sitePhotos = [];
    const id = store._nextSiteId || 1;
    store._nextSiteId = id + 1;
    // 맨 뒤에 붙는다. 새로 올린 것이 위로 튀어 오르면 걸어둔 차례가 흐트러진다
    const last = store.sitePhotos.reduce((n, p2) => Math.max(n, p2.order || 0), 0);
    const row = { id, data: dataUrl, caption: caption || '', order: last + 1, created_at: new Date().toISOString() };
    store.sitePhotos.push(row);
    savePhotoStore();
    return row;
  },
  updateSitePhoto(id, caption) {
    const store = loadPhotos();
    const row = (store.sitePhotos || []).find(p2 => p2.id === id);
    if (!row) return null;
    row.caption = caption || '';
    savePhotoStore();
    return row;
  },
  deleteSitePhoto(id) {
    const store = loadPhotos();
    if (!Array.isArray(store.sitePhotos)) return false;
    const before = store.sitePhotos.length;
    store.sitePhotos = store.sitePhotos.filter(p2 => p2.id !== id);
    if (store.sitePhotos.length === before) return false;
    savePhotoStore();
    return true;
  },
  // 한 칸씩만 옮긴다. 옆엣것과 번호를 맞바꾼다
  moveSitePhoto(id, dir) {
    const store = loadPhotos();
    const list = (store.sitePhotos || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const i = list.findIndex(p2 => p2.id === id);
    if (i === -1) return false;
    const j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return true;   // 끝이면 그대로 둔다 (실패가 아니다)
    const tmp = list[i].order;
    list[i].order = list[j].order;
    list[j].order = tmp;
    savePhotoStore();
    return true;
  },

  // 계정을 지울 때 사진도 같이 지운다 (본체와 파일이 갈렸으니 따로 불러야 한다)
  deleteUserPhotos,

  // 본체에 남아 있던 사진을 새 파일로 옮긴다. 서버가 뜰 때 한 번 부른다
  migratePhotos() {
    const data = load();
    if (!Array.isArray(data.photos) || data.photos.length === 0) return 0;
    const store = loadPhotos();
    const known = new Set(store.photos.map(p => `${p.user_id}:${p.type}`));
    let moved = 0;
    for (const p of data.photos) {
      if (known.has(`${p.user_id}:${p.type}`)) continue;
      store.photos.push(p);
      store._nextId = Math.max(store._nextId || 1, (p.id || 0) + 1);
      moved += 1;
    }
    data.photos = [];
    save(data);
    savePhotoStore();
    _flushPhotos();
    return moved;
  },

  // suspensions
  getSuspension(userId) {
    const data = load();
    if (!data.suspensions) return null;
    const now = new Date().toISOString();
    return data.suspensions.find(s => s.user_id === userId && (s.expires_at === 'permanent' || s.expires_at > now)) || null;
  },
  createSuspension(userId, level, reason, aiReason, expiresAt) {
    const id = nextId('suspensions');
    const data = load();
    if (!data.suspensions) data.suspensions = [];
    const record = { id, user_id: userId, level, reason, ai_reason: aiReason, expires_at: expiresAt, created_at: new Date().toISOString() };
    data.suspensions.push(record);
    save(data);
    return { lastInsertRowid: id };
  },
  getSuspensions() {
    const data = load();
    return data.suspensions || [];
  },

  // abuseLogs — 욕설·비하로 걸린 기록
  //
  // 메모리에 두면 서버가 다시 뜰 때마다 초회로 돌아간다. Render 는 자주 다시 뜬다.
  // 처벌 수위를 올리려면 누적이 남아 있어야 한다.
  // 원문도 같이 남긴다 — 사전이 잘못 잡은 건지 사람이 판단할 수 있어야 한다.
  addAbuseLog(userId, fields) {
    const id = nextId('abuseLogs');
    const data = load();
    if (!data.abuseLogs) data.abuseLogs = [];
    const record = {
      id,
      user_id: userId,
      level: fields.level,
      hits: fields.hits || [],
      where: fields.where || '',
      text: String(fields.text || '').slice(0, 500),
      action: fields.action || '',
      days: fields.days || 0,
      reviewed: false,
      created_at: new Date().toISOString(),
    };
    data.abuseLogs.push(record);
    save(data);
    return record;
  },
  // 사다리에 쓰는 누적 횟수. 짜증 섞인 말(mild)은 세지 않는다 —
  // 그건 막지도 않았으니 벌점으로 쌓으면 안 된다.
  // 관리자가 '사전이 잘못 잡았다' 고 표시한 것도 빼준다.
  countAbuse(userId) {
    const data = load();
    return (data.abuseLogs || []).filter(
      a => a.user_id === userId && a.level !== 'mild' && !a.dismissed
    ).length;
  },
  getAbuseLogs() {
    const data = load();
    return (data.abuseLogs || []).sort((a, b) => b.id - a.id);
  },
  /**
   * **욕설로 걸린 정지만** 푼다 (2026-09-19).
   *
   * 여태 `clearSuspensions` 로 그 사람의 정지를 **통째로** 지웠다. 그래서 관리자가
   * 욕설 오탐 하나를 「사전이 틀렸음」 으로 처리하면 **AI 가드가 해킹 시도로 걸어둔
   * 영구 정지까지 같이 풀렸다** (`middleware/aiGuard.js` 의 level 3·4).
   * 관리자가 하려던 일은 사전을 고치는 것이고, 차단을 푸는 것이 아니다.
   *
   * 다시 걸어야 할지 계산하려고 **제일 먼저 걸린 때**도 같이 돌려준다 —
   * 지금부터 다시 세면 벌이 늘어난다.
   */
  clearAbuseSuspensions(userId) {
    const data = load();
    if (!data.suspensions) return { changes: 0, earliest: null };
    const mine = data.suspensions.filter(
      (s) => s.user_id === userId && (s.reason === 'abuse' || s.reason === 'abuse-hate'),
    );
    if (mine.length === 0) return { changes: 0, earliest: null };
    const earliest = mine.map((s) => s.created_at).sort()[0] || null;
    data.suspensions = data.suspensions.filter((s) => !mine.includes(s));
    save(data);
    return { changes: mine.length, earliest };
  },

  /** 그 사람의 욕설 기록만. 다시 계산할 때 쓴다 */
  abuseLogsOf(userId) {
    const data = load();
    return (data.abuseLogs || []).filter((a) => a.user_id === userId);
  },

  // 정지를 통째로 푼다. **해킹 차단까지 같이 풀리므로** 욕설 되돌리기에는 쓰지 않는다
  // (위의 `clearAbuseSuspensions` 를 쓴다)
  clearSuspensions(userId) {
    const data = load();
    if (!data.suspensions) return { changes: 0 };
    const before = data.suspensions.length;
    data.suspensions = data.suspensions.filter(s => s.user_id !== userId);
    save(data);
    return { changes: before - data.suspensions.length };
  },
  updateAbuseLog(id, fields) {
    const data = load();
    if (!data.abuseLogs) return { changes: 0 };
    const log = data.abuseLogs.find(a => a.id === id);
    if (!log) return { changes: 0 };
    if (fields.reviewed !== undefined) log.reviewed = !!fields.reviewed;
    if (fields.dismissed !== undefined) log.dismissed = !!fields.dismissed;
    save(data);
    return { changes: 1, log };
  },

  // blacklist
  isBlacklisted(email, ip, ua) {
    const data = load();
    if (!data.blacklist || data.blacklist.length === 0) return false;
    return data.blacklist.some(b => {
      // 메일은 **크기를 맞춰** 견준다 (2026-11-23) — `Banned@x.com` 으로 다시 가입하면 지나갔다
      if (b.type === 'email' && email && emailKey(b.value) === emailKey(email)) return true;
      if (b.type === 'ip' && ip && b.value === ip) return true;
      if (b.type === 'ip_range' && ip) {
        const range = b.value.replace('/24', '').replace(/\.\d+$/, '');
        const ipPrefix = ip.replace(/\.\d+$/, '');
        if (range === ipPrefix) return true;
      }
      if (b.type === 'ua' && ua && b.value === ua) return true;
      return false;
    });
  },
  // **누구 때문에 넣은 줄인지 적는다** (2026-10-22).
  //
  // 자동 판정(LEVEL 4)이 그 사람의 이메일과 **접속 주소**를 같이 넣는다. 그런데
  // 주소 줄에는 주인이 안 적혀 있어서, 나중에 그 사람을 풀어주려 해도 **어느 주소가
  // 그 사람 것인지 알 길이 없었다.** 사람 번호를 같이 적어두면 정확히 그 줄만 뺀다.
  addBlacklist(type, value, reason, userId = null) {
    const id = nextId('blacklist');
    const data = load();
    if (!data.blacklist) data.blacklist = [];
    const record = { id, type, value, reason, created_at: new Date().toISOString() };
    if (Number.isInteger(userId)) record.user_id = userId;
    data.blacklist.push(record);
    save(data);
    return { lastInsertRowid: id };
  },
  getBlacklist() {
    const data = load();
    return data.blacklist || [];
  },
  removeBlacklist(id) {
    const data = load();
    if (!data.blacklist) return { changes: 0 };
    const idx = data.blacklist.findIndex(b => b.id === id);
    if (idx === -1) return { changes: 0 };
    data.blacklist.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  /**
   * 그 사람 때문에 들어간 블랙리스트 줄을 뺀다.
   *
   * **주인이 적힌 줄**(2026-10-22 뒤에 들어간 것)과 **이메일이 같은 줄**(그 전에
   * 들어간 것)을 둘 다 본다. 뺀 주소는 같이 돌려준다 — 부르는 쪽이 그 주소의
   * 잠금까지 풀어야 한다.
   */
  removeBlacklistFor(userId, email) {
    const data = load();
    if (!data.blacklist || data.blacklist.length === 0) return { changes: 0, ips: [] };
    const mine = data.blacklist.filter((b) => (
      (Number.isInteger(userId) && b.user_id === userId)
      // **막는 쪽과 같은 크기로 견준다** (2026-11-24 · 정석). 11/23 에 `isBlacklisted`
      // 만 `emailKey` 로 바꿔서, `Banned@TEST.local` 줄이 `banned@test.local` 을
      // **막기는 하는데 풀리지는 않았다** — 관리자는 「풀었다」를 듣고(`changes: 0`)
      // 그 사람은 그대로 막혀 있다. 한쪽만 다듬으면 그 짝이 어긋난다
      || (email && b.type === 'email' && emailKey(b.value) === emailKey(email))
    ));
    if (mine.length === 0) return { changes: 0, ips: [] };
    const ips = mine.filter((b) => b.type === 'ip').map((b) => b.value);
    data.blacklist = data.blacklist.filter((b) => !mine.includes(b));
    save(data);
    return { changes: mine.length, ips };
  },

  /**
   * **영구 정지를 되돌린다** (2026-10-22).
   *
   * ── 왜 생겼나 ──
   *
   * 자동 판정(`aiGuard` 의 LEVEL 4)은 네 가지를 한다 — 영구 정지 기록 · 로그인 차단
   * (`is_banned`) · 블랙리스트(이메일 + 주소) · 주소 영구 잠금. 그 함수 머리글에는
   * **「데이터는 남긴다 — 오판이면 되돌려야 한다」**고 적혀 있다.
   *
   * 그런데 **되돌리는 길이 넷 중 하나뿐이었다.** 세어봤다 —
   *
   *     영구 정지 기록   거는 자리 5 · 푸는 자리 0 (`clearSuspensions` 는 아무도 안 부른다)
   *     is_banned       거는 자리 2 · 푸는 자리 0 (false 로 되돌리는 코드가 아예 없다)
   *     블랙리스트       거는 자리 2 · 푸는 자리 0 (`removeBlacklist` 도 아무도 안 부른다)
   *     주소 잠금        「AI 차단 해제」가 푼다  ← 이것만 있었다
   *
   * 그래서 오판으로 걸린 사람은 **기록은 남은 채 영원히 못 들어오고**, 관리자도
   * 풀 수가 없었다. 관리자 화면에서 그 사람에게 할 수 있는 일은 **지우기뿐**이었다
   * (`DELETE /security/user/:id` — 「이미 막혀 있는 사람만 지울 수 있다」). 방향이
   * 거꾸로다: 되돌릴 수 있어야 할 자리에 **삭제만** 있었다.
   *
   * 넷을 **한 번에** 되돌린다. 하나만 풀면 다른 셋이 남아 「풀었는데 여전히 못 들어온다」가 된다.
   */
  unbanUser(userId) {
    const data = load();
    const user = data.users.find((u) => u.id === userId);
    if (!user) return null;

    const was = {
      banned: !!user.is_banned,
      role: user.role === 'blocked',
    };
    delete user.is_banned;
    // 역할로 막아둔 것도 같이 되돌린다 (관리자 화면의 「차단」은 역할을 바꾼다)
    if (user.role === 'blocked') user.role = 'user';

    // 영구 정지 기록만 뺀다 — **욕설로 걸린 정지는 그대로 둔다**
    // (그쪽은 날이 정해져 있고 저절로 풀린다. 여기서 같이 풀면 욕설 벌이 사라진다)
    const before = (data.suspensions || []).length;
    data.suspensions = (data.suspensions || []).filter(
      (s) => !(s.user_id === userId && (s.level === 4 || s.expires_at === 'permanent')),
    );
    const lifted = before - data.suspensions.length;

    invalidateUserIndex();
    save(data);

    const bl = db.removeBlacklistFor(userId, user.email);
    return {
      wasBanned: was.banned || was.role,
      lifted,
      blacklist: bl.changes,
      ips: bl.ips,
      email: user.email,
    };
  },

  // user ban + delete
  banUser(userId) {
    const data = load();
    const user = data.users.find(u => u.id === userId);
    if (!user) return { changes: 0 };
    user.is_banned = true;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },
  // 한 사람에게 붙은 것을 **전부** 지운다.
  //
  // 예전에는 여섯 갈래만 지웠다. 제보 · 별점 · 알림설정 · 푸시구독 · 루틴진행 ·
  // 정지기록 · 욕설기록 일곱이 그대로 남았다. 제보에는 쓴 글과 기기 정보가 들어 있고,
  // 관리자 확인창은 그때도 「제보가 전부 사라집니다」라고 적고 있었다 —
  // **「지웠다」가 거짓말이었다.** 알림설정과 푸시구독이 남으면 없는 사람에게 계속
  // 알림을 보내려 든다.
  //
  // 그래서 목록을 여기 한 곳에 적어둔다. 새 컬렉션을 만들면서 여기에 안 적으면
  // 또 남는다 — `npm run check` 가 이 목록과 실제 컬렉션을 맞춰본다.
  USER_COLLECTIONS: ['workouts', 'inbody', 'measures', 'myRoutines', 'refreshTokens',
                     'reports', 'ratings', 'reminders', 'pushSubs', 'routineSessions',
                     'suspensions', 'abuseLogs', 'plans', 'notes', 'goals', 'gymSettings',
                     // **커뮤니티는 2026-09-16 에 걷어냈다.** 그런데 목록에서는 안 뺀다 —
                     // 기능이 없어져도 **옛 줄은 DB 에 그대로 남아 있다.** 빼면 계정을
                     // 지운 사람의 글·댓글만 영영 남는다. 지우는 쪽은 계속 지운다
                     'posts', 'postComments', 'postLikes', 'postReports'],
  // 지금 램에 들고 있는 그대로.
  //
  // 파일은 0.5초 뒤에 쓰이므로 **검사가 파일을 읽으면 옛 내용을 본다.**
  // (서버를 켜둔 채 DB 파일을 손으로 고치면 안 되는 것과 같은 이유다.)
  // 고치지 말고 읽기만 할 것 — 돌려주는 것은 사본이 아니라 그 자체다
  snapshot() { return load(); },
  /**
   * 조회 표에 이 열쇠가 들어 있나 — **검사가 보는 창이다** (`npm run cache`).
   *
   * 「남이 저장해도 내 목록은 표에 남아 있다」는 **값으로는 확인할 수 없다** —
   * 비우든 안 비우든 답은 똑같이 맞게 나오고, 다른 것은 빠르기뿐이다.
   * 그래서 표 안을 한 번 들여다볼 창을 낸다. 읽기만 한다.
   */
  cacheHas(key) { return _queryCache.has(key); },
  /**
   * 지금 당장 파일에 쓴다.
   *
   * 보통은 0.5초 뒤에 몰아 쓴다 — 기록 하나 저장할 때마다 파일을 통째로 다시 쓰지 않으려는
   * 것이다. 그런데 **막았다는 사실은 그 0.5초 안에 서버가 죽어도 남아야 한다** (공격받는
   * 중에 죽는 것이 바로 그 상황이다). 검사도 다른 프로세스에서 파일을 읽어보려면 이게 필요하다
   */
  /**
   * 지금 들고 있는 것을 **통째로** 돌려준다 (2026-10-01).
   *
   * 백업 말고는 쓸 데가 없다 — 화면에 뿌리는 값이 아니다.
   * **비밀번호 해시와 리프레시 토큰은 빼지 않는다.** 되돌릴 수 있어야 백업이고,
   * 비밀번호를 뺀 백업으로 되돌리면 **아무도 로그인 못 하는 앱**이 된다.
   * 그래서 이것을 받는 길은 관리자만이고, 받은 파일은 본인이 간수해야 한다.
   *
   * 사진은 안 담는다 — 다른 파일이고 수십 MB 다(`npm run backup` 이 가져간다).
   */
  rawSnapshot() {
    const data = load();
    const { photos, ...rest } = data;    // 사진은 여기 거의 안 들어 있지만 혹시 몰라 뺀다
    return rest;
  },

  /**
   * **한 사람의 줄만** 골라 돌려준다 (2026-11-19 · 시안 1119 ⑥ · 정석 지시서 ④).
   *
   * ── 거르는 자리를 **한 줄로** 둔다 ──
   *
   * 「내 기록 전부 받기」는 밖으로 나가는 장을 만든다. 갈래마다 거르는 식을 적으면
   * **열 곳 중 한 곳만 `!==` 로 적혀도 코드는 멀쩡해 보이고 남의 기록이 실린다.**
   * 그래서 거르는 식은 **아래 한 줄뿐**이고, 갈래는 `USER_COLLECTIONS` 를 돈다 —
   * 틀릴 자리가 하나다. (이 저장소가 거듭 없애온 「같은 규칙이 여러 벌」 그 모양이다.)
   *
   * **`rawSnapshot()` 에 `userId` 를 끼우는 꼴로 짜지 않는다** — 조건 하나가 빠지는 날
   * **전부가 나간다.** 별 함수로 두고 자(`check-takeall`)가 둘을 맞댄다: 관리자 묶음엔
   * `user_id` 가 여럿, 내 묶음엔 **하나**.
   *
   * @param userId 그 사람
   * @param keys   담을 갈래 이름들 — **부르는 쪽이 고른다**(무엇을 빼는지는 정책이고,
   *               정책은 `routes/exportAll.js` 가 들고 있다. 여기는 거르기만 한다)
   */
  userRows(userId, keys) {
    const data = load();
    const out = {};
    for (const key of keys) {
      const 통 = data[key];
      if (!Array.isArray(통)) { out[key] = []; continue; }
      // ★ **이 앱에서 한 사람의 줄을 고르는 식은 여기 하나다**
      out[key] = 통.filter((r) => r.user_id === userId);
    }
    return out;
  },

  /**
   * 못 쓴 것을 **다 쓸 때까지 기다린다** (2026-10-01).
   *
   * 파일일 때도 기다릴 것이 있다(안 끝난 쓰기 사슬). Postgres 는 더 그렇다 —
   * 끝내면서 안 기다리면 **마지막 저장이 통째로 사라진다.**
   * `index.js` 의 끝내기가 부른다.
   */
  async drain() {
    // **기다리는 것이 먼저다** (2026-10-22). 여태 동기로 쓴 뒤에 기다렸다 —
    // 아직 안 끝난 비동기 쓰기가 남아 있으면 그쪽 `rename` 이 **나중에** 닿아
    // 방금 동기로 쓴 마지막 판을 **옛 판으로 덮는다.** 비우고 나서 쓴다
    await storage.drain();
    _flushImmediate();
    _flushPhotosSync();
    // Postgres 에서는 `writeSync` 조차 비동기다 — 그 둘을 다시 기다린다
    await storage.drain();
  },

  /**
   * 지금 판의 딱지 (`ETag`). **몸통을 만들지 않고** 바뀌었나를 가르는 데 쓴다 —
   * 까닭은 위 `bumpVer` 머리글에 (2026-10-24).
   */
  dataTag,
  // **비동기 쓰기가 도는 중이면 동기로 덮지 않는다** (2026-11-23). 같은 임시 파일
  // (`.writing`)에 둘이 붓게 되어, 비동기 쪽이 이름 바뀐 파일에 옛 바이트를 마저 쓰면
  // `blackiron.json` 이 반쪽씩 섞인다. 부른 쪽은 이미 `save()` 했으므로 `_dirty` 가
  // 서 있고, 도는 쓰기가 끝나면 `_flush` 의 `finally` 가 그것을 이어서 쓴다
  flushNow() { _flushNowSafe(); },

  /**
   * **갈래 하나의 줄 수** (2026-11-30 · 정석).
   *
   * 판이 배포판이 들 수 있는 크기인지 보는 데 쓴다(`utils/dbCeiling`). 배열 길이라
   * **공짜다** — 판 크기를 바이트로 재려면 판 전체를 글자로 만들어야 하고,
   * **그것이 바로 우리가 걱정하는 그 비용**이다. 그래서 줄 수로 센다.
   *
   * 모르는 갈래에는 `null` 을 준다 — 0 을 주면 보는 쪽이 「비었다」로 읽는다.
   * 11/30 에 재서 나온 선: 30만 줄에서 RSS 370MB, **50만 줄에서는 뜨지도 못했다.**
   */
  rowCount(kind) {
    const data = load();
    const v = data[kind];
    return Array.isArray(v) ? v.length : null;
  },
  /**
   * 사진도 지금 쓴다.
   *
   * 사진은 딴 파일이고 딴 시계로 쓴다(500ms 모아 쓰기). 서버가 내려갈 때는
   * `process.on('exit')` 가 부르지만, **재보거나 확인하는 자리에서는 부를 길이
   * 없었다** — 그래서 재는 쪽이 0.00MB 를 보고 「사진은 가볍다」로 읽을 뻔했다 (2026-09-18)
   */
  flushPhotosNow() { _flushPhotosSync(); },

  /**
   * **사진 판을 지금 램에 들고 있나** (2026-11-27 · 정석).
   *
   * 「쉬면 놓는다」가 정말 도는지 보는 창이다 — 자가 이것으로 **값을** 본다
   * (`check-photofree`). 사람 길에서는 안 쓴다.
   */
  photoMem() {
    return { 들고있다: !!_photoCache, 놓은횟수: _photoFreedCount, 날글바이트: _photoBytes, 쓰는중: _photoWriting };
  },

  /** 자 전용 — 걸린 사진 쓰기를 **지금** 돌린다 (0.5초를 기다리지 않게) */
  photoFlushForTest() { _flushPhotos(); },

  /** 자 전용 — 쉰 것으로 보고 놓아 본다 (2분을 기다리지 않게) */
  freePhotosForTest() {
    _photoTouchedMs = 0;
    _freePhotosIfIdle();
    return !_photoCache;
  },

  // ── 계정 삭제 예약 (30일 유예) ──
  //
  // 누르는 순간 지우지 않는다. **30일 동안 잠가두고, 그 안에 다시 로그인하면 되살린다.**
  // 실수로 누른 사람과 홧김에 누른 사람을 구하려고 두는 시간이다.
  // 그동안 서버에 남아 있는 것은 사실이라, 화면에도 그렇게 적는다.
  //
  // 예약과 동시에 **로그인 열쇠를 전부 걷어낸다** — 지운다고 해놓고 그 기기에서
  // 계속 쓰이면 잠근 것이 아니다. 되살리려면 다시 로그인해야 한다.
  GRACE_DAYS: 30,
  requestUserDeletion(userId, now = new Date()) {
    const data = load();
    const user = data.users.find(u => u.id === userId);
    if (!user) return null;
    const due = new Date(now.getTime() + db.GRACE_DAYS * 24 * 60 * 60 * 1000);
    user.deleting_at = now.toISOString();
    user.delete_due_at = due.toISOString();
    data.refreshTokens = (data.refreshTokens || []).filter(t => t.user_id !== userId);
    invalidateUserIndex();
    save(data);
    return { deleting_at: user.deleting_at, delete_due_at: user.delete_due_at };
  },
  cancelUserDeletion(userId) {
    const data = load();
    const user = data.users.find(u => u.id === userId);
    if (!user || !user.deleting_at) return false;
    delete user.deleting_at;
    delete user.delete_due_at;
    invalidateUserIndex();
    save(data);
    return true;
  },
  // 유예가 끝난 계정. 시각을 넘겨받는 이유는 **검사에서 30일 뒤를 만들어 보기** 위해서다
  dueDeletions(now = new Date()) {
    const iso = now.toISOString();
    return load().users.filter(u => u.delete_due_at && u.delete_due_at <= iso);
  },

  // 소셜로만 들어온 계정은 **본인도 비밀번호를 모른다** (가입할 때 난수를 넣는다).
  // 그런 계정에 비밀번호를 물으면 영영 못 지운다.
  //
  // **아이디 모양은 두 번째 증거다** (2026-10-02). 원래는 이 모양 하나로 알아봤는데,
  // 아이디를 바꿀 수 있게 되자 `google_ff791abd` → `kevin12` 가 되는 순간 **소셜이라는
  // 표시가 사라진다.** 그러면 비밀번호가 없는 사람에게 비밀번호를 묻는 창이 다시 열리고,
  // 계정도 못 지우게 된다. 그래서 `is_social` 을 **적어 둔다**(소셜로 만들 때 ·
  // 아이디를 바꿀 때). 모양 검사는 그 전에 만들어진 계정을 위해 남긴다
  // ── 이 함수가 답하는 것은 「소셜로 들어왔나」가 아니다 ── (2026-10-02)
  //
  // 부르는 쪽이 알고 싶은 것은 하나다 — **「이 사람이 자기 비밀번호를 아는가」.**
  // 계정 삭제 화면은 비밀번호를 물을지 정하고, 설정함은 「바꾸기」와 「만들기」를
  // 가른다. 둘 다 그 질문이다.
  //
  // 소셜로 들어왔다는 것은 그 질문의 **증거**였을 뿐이다. 그런데 10/2 에 그 사람이
  // 비밀번호를 **만들 수 있게** 되자 증거와 사실이 갈라졌다 — 비밀번호를 정한 뒤에도
  // 「소셜이니 비밀번호를 모른다」고 답하면, 계정을 지울 때 **비밀번호를 안 묻는다.**
  // 덜 안전한 쪽으로 틀리는 것이다.
  //
  // 그래서 **아는 사실이 증거를 이긴다.** 비밀번호를 정했다고 적혀 있으면 거기서 끝낸다.
  isSocialAccount(user) {
    if (!user) return false;
    if (user.has_password) return false;
    if (user.is_social) return true;
    return SOCIAL_USERNAME_SHAPE.test(user.username || '');
  },
  // 쓰는 데가 셋이다 — 여기 · 가입/바꾸기의 거절(`routes/auth.js`) · 자. **내보낸다**
  SOCIAL_USERNAME_PROVIDERS,
  SOCIAL_USERNAME_SHAPE,

  /**
   * 이 사람은 **자기 비밀번호를 안다**고 적어 둔다.
   *
   * 비밀번호를 정하거나 바꾼 자리에서 부른다. 이메일로 가입한 사람은 처음부터
   * 알고 있지만 적지 않는다 — 그쪽은 아이디 모양으로도 소셜이 아니라서 어차피
   * 같은 답이 나온다. **없던 사람이 갖게 된 경우**만 적는다.
   */
  markHasPassword(id) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user || user.has_password) return { changes: 0 };
    user.has_password = true;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  // ── ★ **제공자가 준 고유 번호로 잇는다** ── (2026-11-26 · 정석, 전수검사 ②)
  //
  // 이 앱은 여태 **메일 하나로 계정을 이었다**(`findUserByEmail`). 구글은 그 메일이
  // 확인된 것인지 알려주는데(`verified_email`) **네이버는 안 알려준다.** 네이버가
  // 제 저장소(naver/naveridlogin-API #107)에서 그렇게 답했다 —
  //
  //   「인증 절차를 거친 값이 아닐 수 있습니다 · 소유가 확인되지 않은 주소가 제공될
  //    수 있습니다 · 과거 가입 회원은 이메일 인증 단계를 거치지 않은 사례가 있습니다」
  //   「검증 여부를 나타내는 필드는 제공되지 않습니다」
  //   「이메일을 계정 연결 기준값으로 쓰지 말고 **고유 식별자 `id`** 를 쓰십시오」
  //
  // 그 말대로 **제공자의 고유 번호를 적어두고 그것으로 찾는다.** 메일은 이름·표시에만 쓴다.
  // 적는 자리는 `provider_ids` 한 칸이다(`{ naver: '...', google: '...' }`) — 사람 하나가
  // 길 둘로 들어올 수 있고, 그때 **같은 계정**이어야 한다.
  findUserByProvider(provider, providerId) {
    if (!provider || !providerId) return null;
    const data = load();
    const want = String(providerId);
    return (data.users || []).find(u => u.provider_ids && u.provider_ids[provider] === want) || null;
  },

  /** 그 사람이 그 길의 이 번호라고 적어 둔다. **이미 다른 번호가 적혀 있으면 안 덮는다** */
  linkProvider(id, provider, providerId) {
    if (!provider || !providerId) return { changes: 0 };
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    const want = String(providerId);
    if (!user.provider_ids) user.provider_ids = {};
    // **덮지 않는다** — 한 계정에 그 길의 번호가 둘일 수는 없다. 다르면 그대로 두고
    // 아무 일도 안 한 것으로 답한다(부르는 쪽이 그것을 보고 판단한다)
    if (user.provider_ids[provider] && user.provider_ids[provider] !== want) return { changes: 0 };
    if (user.provider_ids[provider] === want) return { changes: 0 };
    user.provider_ids[provider] = want;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  /** 소셜로 만든 계정이라고 적어 둔다 (아이디를 바꿔도 남는다). */
  markSocialAccount(id) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user || user.is_social) return { changes: 0 };
    user.is_social = true;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },

  deleteUserCompletely(userId) {
    const data = load();
    data.users = data.users.filter(u => u.id !== userId);
    for (const key of db.USER_COLLECTIONS) {
      data[key] = (data[key] || []).filter(row => row.user_id !== userId);
    }
    invalidateUserIndex();
    // **표도 비운다** (2026-09-17 에 빠져 있던 것을 채웠다).
    //
    // 지운 사람의 기록이 조회 표(`_queryCache`)에 남아 있으면 최대 5초 동안
    // **없는 사람의 목록이 그대로 나온다.** 다른 자리는 저장할 때마다 비우니
    // 눈에 안 띄었지만, 계정 삭제는 그 뒤로 아무 저장도 안 일어나는 자리다.
    // 여기서는 통째로 비운다 — 지우는 일은 드물고, 남기는 것보다 싸다
    invalidateQueryCache();
    // **사람별 색인도 버린다** (2026-09-18). 색인은 「어느 줄이 누구 것인가」를 들고
    // 있으므로, 줄이 사라진 것을 모르면 지운 사람의 목록을 계속 돌려준다 —
    // 표(5초)와 달리 이건 저절로 낡지 않는다
    invalidateRows('workouts');
    invalidateRows('inbody');
    save(data);
    // 사진은 다른 파일에 있다. 여기서 안 부르면 지운 계정의 사진이 남는다
    deleteUserPhotos(userId);
    return { changes: 1 };
  },

  // ── refresh token ──
  //
  // **해시로 담는다.** 예전에는 있는 그대로 적어뒀다. 그 파일 한 줄만 읽으면 그 줄의
  // 주인으로 그대로 로그인할 수 있다 — 비밀번호를 몰라도, 바꿔도 그렇다.
  // 백업 파일 · 로그 · 실수로 올라간 덤프까지 전부 열쇠 꾸러미가 된다.
  //
  // 비밀번호처럼 bcrypt 를 쓰지는 않는다. 이건 사람이 지은 말이 아니라 48바이트 난수라
  // 사전 대입이 통하지 않고, 요청마다 확인해야 해서 느리면 안 된다. SHA-256 이면 된다.
  //
  // **바꾸는 값이라 옛 줄은 못 알아본다** — 지금 로그인해 있는 사람은 한 번 다시
  // 로그인해야 한다. 배포 전에 하는 이유가 그것이다. 나중에 하면 그 값이 쓰는 사람 수만큼
  // 커진다. 옛 줄은 시작할 때 걷어낸다 (`dropLegacyRefreshTokens`).
  refreshHash,
  saveRefreshToken(userId, token, expiresAt) {
    const data = load();
    if (!data.refreshTokens) data.refreshTokens = [];
    data.refreshTokens.push({
      user_id: userId,
      token_hash: refreshHash(token),
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    });
    save(data);
  },
  findRefreshToken(token) {
    const data = load();
    if (!data.refreshTokens) return null;
    const hash = refreshHash(token);
    // **쓴 것은 못 찾은 것으로 친다.** 여기서 걸러야 재사용이 「없는 토큰」이 아니라
    // 재사용으로 보인다 (그 판단은 `findUsedRefreshToken` 이 한다)
    return data.refreshTokens.find(
      t => t.token_hash === hash && !t.used_at && t.expires_at > new Date().toISOString()
    ) || null;
  },
  deleteRefreshToken(token) {
    const data = load();
    if (!data.refreshTokens) return;
    const hash = refreshHash(token);
    data.refreshTokens = data.refreshTokens.filter(t => t.token_hash !== hash);
    save(data);
  },

  // ── 한 번 쓴 refresh token 은 지우지 않고 「썼다」고 적는다 ──
  //
  // 갱신할 때마다 새 토큰으로 바꾼다(rotation). 그런데 예전에는 쓴 토큰을 **지웠다** —
  // 지우고 나면 그게 새어나가 남이 쓴 것인지, 그냥 만료된 것인지 **구별할 수가 없다.**
  // 둘 다 401 이다.
  //
  // 토큰이 새면 이렇게 된다. 공격자가 먼저 갱신하면 그 사람은 새 토큰을 받아 계속 쓰고,
  // 진짜 주인은 다음 갱신에서 401 을 받아 다시 로그인한다 — **쫓겨나는 쪽이 주인이다.**
  //
  // 그래서 쓴 표시만 하고 만료까지 들고 있는다. 쓴 토큰이 또 오면 **둘 중 하나는
  // 도둑**이므로 그 계정의 로그인 유지를 전부 끊는다. 둘 다 다시 로그인해야 하는데,
  // 비밀번호를 아는 쪽만 돌아온다.
  useRefreshToken(token) {
    const data = load();
    if (!data.refreshTokens) return;
    const hash = refreshHash(token);
    const row = data.refreshTokens.find(t => t.token_hash === hash);
    if (!row) return;
    row.used_at = new Date().toISOString();
    save(data);
  },
  /** 이미 쓴 토큰으로 또 갱신하려 든 것인가. 맞으면 그 줄을 준다 (누구 것인지 알아야 끊는다) */
  findUsedRefreshToken(token) {
    const data = load();
    if (!data.refreshTokens) return null;
    const hash = refreshHash(token);
    return data.refreshTokens.find(t => t.token_hash === hash && t.used_at) || null;
  },

  // ── 방어막: 막아둔 것 ──
  //
  // 램이 아니라 파일에 적는다. 서버가 다시 떠도 막힌 것은 막힌 채여야 한다.
  // `until` 이 'forever' 면 사람이 풀어줄 때까지 안 풀린다
  blockIp(ip, untilMs, level, reason) {
    if (!ip) return;
    const data = load();
    if (!data.blocks) data.blocks = [];
    const until = untilMs === Infinity ? 'forever' : new Date(untilMs).toISOString();
    const row = data.blocks.find(b => b.ip === ip);
    if (row) {
      // 더 센 것으로만 덮어쓴다 — 뒤에 온 가벼운 판정이 영구 차단을 지우면 안 된다
      if (row.until === 'forever') return;
      if (until === 'forever' || until > row.until) Object.assign(row, { until, level, reason, created_at: new Date().toISOString() });
    } else {
      data.blocks.push({ ip, until, level, reason, created_at: new Date().toISOString() });
    }
    save(data);
  },
  /** 지금 막혀 있으면 그 줄을, 아니면 null. 지날 때가 지난 줄은 그 자리에서 걷는다 */
  findBlock(ip) {
    const data = load();
    if (!data.blocks || !data.blocks.length) return null;
    const row = data.blocks.find(b => b.ip === ip);
    if (!row) return null;
    if (row.until !== 'forever' && row.until <= new Date().toISOString()) {
      data.blocks = data.blocks.filter(b => b.ip !== ip);
      save(data);
      return null;
    }
    return row;
  },
  unblockIp(ip) {
    const data = load();
    if (!data.blocks) return false;
    const before = data.blocks.length;
    data.blocks = data.blocks.filter(b => b.ip !== ip);
    if (data.blocks.length === before) return false;
    save(data);
    return true;
  },
  listBlocks() {
    const data = load();
    const now = new Date().toISOString();
    return (data.blocks || []).filter(b => b.until === 'forever' || b.until > now);
  },
  cleanExpiredBlocks() {
    const data = load();
    if (!data.blocks || !data.blocks.length) return 0;
    const now = new Date().toISOString();
    const before = data.blocks.length;
    data.blocks = data.blocks.filter(b => b.until === 'forever' || b.until > now);
    const dropped = before - data.blocks.length;
    if (dropped > 0) save(data);
    return dropped;
  },

  // ── 방어막: 로그인 실패 누적 ──
  //
  // `key` 는 'ip:1.2.3.4' 또는 'user:12' 다. **계정별을 같이 세는 것이 요점이다** —
  // IP 별로만 세면 IP 를 바꿔가며 한 계정을 두들기는 것을 못 잡는다. 한 IP 당
  // 두 번씩만 시도하면 IP 카운터는 영영 안 찬다.
  recordLoginFail(key, windowMs, max, lockMs) {
    const data = load();
    if (!data.loginFails) data.loginFails = [];
    const now = Date.now();
    let row = data.loginFails.find(r => r.key === key);
    if (!row) {
      row = { key, count: 0, last: 0, until: 0 };
      data.loginFails.push(row);
    }
    // 오래 조용했으면 처음부터 센다
    if (now - row.last > windowMs) row.count = 0;
    row.count += 1;
    row.last = now;
    if (row.count >= max) row.until = now + lockMs;
    save(data);
    return row;
  },
  /** 지금 잠겨 있으면 남은 밀리초, 아니면 0 */
  loginLockLeft(key) {
    const data = load();
    const row = (data.loginFails || []).find(r => r.key === key);
    if (!row || !row.until) return 0;
    return Math.max(0, row.until - Date.now());
  },
  clearLoginFail(key) {
    const data = load();
    if (!data.loginFails) return;
    const before = data.loginFails.length;
    data.loginFails = data.loginFails.filter(r => r.key !== key);
    if (data.loginFails.length !== before) save(data);
  },
  /** 지금 잠겨 있는 것만. 관리자 화면이 이걸 보고 풀어준다 */
  listLoginLocks() {
    const data = load();
    const now = Date.now();
    return (data.loginFails || []).filter(r => r.until > now);
  },
  /** 다 식은 줄은 걷는다. 안 걷으면 시도한 IP 수만큼 파일이 커진다 */
  // ── 비밀번호 재설정 인증번호 ──
  //
  // 램이 아니라 파일에 둔다. 서버가 다시 뜨는 것(배포 · 무료 판의 잠들었다 깨기)이
  // 쓰는 사람 눈에는 「인증번호를 먼저 발송해주세요」로 보였다.
  //
  // **번호를 그대로 적지 않는다.** 디스크에 남는 값이고 그 값 하나로 비밀번호를
  // 바꿀 수 있다 — 리프레시 토큰과 같은 이유로 sha256 만 적는다.
  // ── 「들어온 것은 확인됐지만 메일이 없는 사람」을 짧게 들고 있는다 ── (2026-10-07)
  //
  // 인스타그램 · 트위터(X)는 **메일 주소를 주지 않는다.** 이 앱은 이메일 하나로
  // 계정을 잇기 때문에(`emailKey`), 그 사람에게는 메일을 한 번 물어야 한다.
  //
  // **묻는 동안 계정을 만들지 않는다.** 그리고 「물어보는 중」을 화면에만 두면
  // 안 된다 — 그러면 아무나 `POST /api/oauth/email` 에 주소를 적어 보내서
  // **인스타로 들어온 척**할 수 있다. 서버가 「이 제공자로 이 사람이 방금
  // 확인됐다」를 들고 있고, 브라우저에는 그 줄을 가리키는 쪽지(httpOnly 쿠키)만 준다.
  //
  // **쪽지는 해시로 적는다** — 인증번호와 같은 까닭이다. DB 파일을 보게 된 사람이
  // 그 쪽지를 그대로 들고 가면 남의 가입을 가로챈다.
  putSocialPending(tokenHash, row, ttlMs) {
    const data = load();
    if (!data.socialPending) data.socialPending = [];
    const now = Date.now();
    data.socialPending = data.socialPending.filter(r => r && r.expires > now && r.token !== tokenHash);
    data.socialPending.push({ ...row, token: tokenHash, expires: now + ttlMs });
    save(data);
    // 인증번호와 같이 **바로 쓴다.** 이 사이에 서버가 죽으면(배포 · 잠들었다 깨기)
    // 메일을 적고 있던 사람이 「시간이 지났어요」로 떨어진다
    // (도는 쓰기가 있으면 비킨다 — `_flushNowSafe`)
    _flushNowSafe();
  },
  /** 살아 있는 줄만 돌려준다. 식은 줄은 그 자리에서 걷는다 */
  getSocialPending(tokenHash) {
    const data = load();
    const row = (data.socialPending || []).find(r => r.token === tokenHash);
    if (!row) return null;
    if (Date.now() > row.expires) {
      data.socialPending = data.socialPending.filter(r => r.token !== tokenHash);
      save(data);
      return null;
    }
    return row;
  },
  clearSocialPending(tokenHash) {
    const data = load();
    if (!data.socialPending || !data.socialPending.length) return;
    data.socialPending = data.socialPending.filter(r => r.token !== tokenHash);
    save(data);
  },
  // ── **메일 열쇠로 보관한다** ── (2026-11-05)
  //
  // 사람은 `emailKey`(앞뒤 떼고 소문자)로 맞추는데 **인증번호만 생글자로** 보관하고
  // 있었다. 그래서 둘이 어긋났다 —
  //
  //   · 폰 자판은 첫 글자를 **대문자로** 만든다 → 번호는 `Kevin@…` 으로 받는다
  //   · 가입 화면은 메일 칸을 **소문자로 다듬어** 보낸다(`cleanEmailField`)
  //   → 가입이 **「인증번호를 먼저 발송해주세요」**로 막힌다.
  //     **대문자가 하나라도 들어간 메일로는 가입이 안 됐다**
  //
  // 그리고 대소문자로 **두 줄이 공존**해서 「새로 보내면 앞의 것은 죽는다」가 깨졌다 —
  // 다시 받아도 **옛 번호가 10분 동안 살아 있었다.**
  putVerifyCode(email, hash, ttlMs) {
    const data = load();
    if (!data.verifyCodes) data.verifyCodes = [];
    const now = Date.now();
    const key = emailKey(email);
    // 새로 보내면 앞의 것은 죽는다. 같이 식은 줄도 이때 걷는다
    data.verifyCodes = data.verifyCodes.filter(r => r && r.expires > now && emailKey(r.email) !== key);
    const row = { email: key, hash, expires: now + ttlMs, attempts: 0 };
    data.verifyCodes.push(row);
    save(data);
    // **여기서는 기다리지 않고 바로 쓴다.** 보통 저장은 0.5초 모아 쓰는데,
    // 이 값은 그 사이에 서버가 죽으면 **사람이 메일로 받은 번호가 못 쓰는 번호가 된다**
    // (배포 · 잠들었다 깨기가 바로 그 순간이다). 번호를 받는 일은 드물어서 값이 싸다.
    // 도는 쓰기가 있으면 비킨다 — 까닭은 `_flushNowSafe` 머리글에 (2026-11-24)
    _flushNowSafe();
    return row;
  },
  /** 살아 있는 줄만 돌려준다. 만료된 줄은 그 자리에서 걷는다 */
  getVerifyCode(email) {
    const data = load();
    const key = emailKey(email);
    // **열쇠로 찾는다** (위 `putVerifyCode` 머리글). 10/05 이전에 담긴 생글자 줄도
    // 같이 찾히게 양쪽을 열쇠로 맞춘다 — 번호는 10분이면 식으니 곧 다 열쇠가 된다
    const row = (data.verifyCodes || []).find(r => emailKey(r.email) === key);
    if (!row) return null;
    if (Date.now() > row.expires) {
      data.verifyCodes = data.verifyCodes.filter(r => emailKey(r.email) !== key);
      save(data);
      return null;
    }
    return row;
  },
  /** 틀린 횟수를 하나 올리고 누적을 돌려준다 */
  bumpVerifyAttempt(email) {
    const data = load();
    const row = (data.verifyCodes || []).find(r => emailKey(r.email) === emailKey(email));
    if (!row) return 0;
    row.attempts = (row.attempts || 0) + 1;
    save(data);
    return row.attempts;
  },
  clearVerifyCode(email) {
    const data = load();
    if (!data.verifyCodes || !data.verifyCodes.length) return;
    const before = data.verifyCodes.length;
    const key = emailKey(email);
    data.verifyCodes = data.verifyCodes.filter(r => emailKey(r.email) !== key);
    if (data.verifyCodes.length !== before) save(data);
  },
  /** 식은 줄 걷기. 안 걷으면 번호를 받아간 메일 수만큼 파일이 커진다 */
  cleanVerifyCodes() {
    const data = load();
    if (!data.verifyCodes || !data.verifyCodes.length) return 0;
    const now = Date.now();
    const before = data.verifyCodes.length;
    data.verifyCodes = data.verifyCodes.filter(r => r && r.expires > now);
    const dropped = before - data.verifyCodes.length;
    if (dropped > 0) save(data);
    return dropped;
  },

  cleanLoginFails(windowMs) {
    const data = load();
    if (!data.loginFails || !data.loginFails.length) return 0;
    const now = Date.now();
    const before = data.loginFails.length;
    data.loginFails = data.loginFails.filter(r => now - r.last < windowMs || r.until > now);
    const dropped = before - data.loginFails.length;
    if (dropped > 0) save(data);
    return dropped;
  },

  // 있는 그대로 적혀 있던 옛 줄을 걷어낸다. 그대로 두면 못 알아보는 줄이 만료될 때까지
  // 파일에 남는데, 그 줄들이 바로 새면 안 되는 값이다. 몇 줄이었는지는 적어둔다 —
  // 그만큼의 사람이 다시 로그인해야 한다는 뜻이다
  dropLegacyRefreshTokens() {
    const data = load();
    if (!data.refreshTokens) return 0;
    const before = data.refreshTokens.length;
    data.refreshTokens = data.refreshTokens.filter(t => t && t.token_hash);
    const dropped = before - data.refreshTokens.length;
    if (dropped > 0) save(data);
    return dropped;
  },
  deleteUserRefreshTokens(userId) {
    const data = load();
    if (!data.refreshTokens) return 0;
    const before = data.refreshTokens.length;
    data.refreshTokens = data.refreshTokens.filter(t => t.user_id !== userId);
    const dropped = before - data.refreshTokens.length;
    // 걷은 것이 없으면 안 쓴다 — 한 장을 통째로 쓰는 DB 다 (위 머리글 참고)
    if (dropped > 0) save(data);
    return dropped;
  },
  /**
   * 지난 로그인 유지 열쇠를 걷는다.
   *
   * **걷은 것이 없으면 안 쓴다** (2026-10-24). 여태 거를 것이 없어도 `save` 를
   * 불렀다 — 이 DB 는 **한 장을 통째로** 쓰므로 그 한 줄이 「6MB 를 글자로 만들어
   * 다시 올리기」다. 부르는 자리는 **뜨고 2.5초 뒤**와 30분마다다(`index.js` 의
   * `cleanupRound`): 즉 **잠에서 깰 때마다, 걷을 것이 없어도** 한 번 썼다.
   * 그 2.5초는 깨운 사람의 첫 요청이 들어오는 때이고, Render 무료 판은 CPU 0.1 코어다.
   * 옆의 넷(`cleanExpiredBlocks` · `cleanLoginFails` · `cleanVerifyCodes` ·
   * `dropLegacyRefreshTokens`)은 처음부터 걷은 수를 보고 썼다 — 이 하나만 빠져 있었다.
   */
  cleanExpiredRefreshTokens() {
    const data = load();
    if (!data.refreshTokens) return 0;
    const now = new Date().toISOString();
    const before = data.refreshTokens.length;
    data.refreshTokens = data.refreshTokens.filter(t => t.expires_at > now);
    const dropped = before - data.refreshTokens.length;
    if (dropped > 0) save(data);
    return dropped;
  },

  // ── 답이 안 나온 말 ──
  //
  // 같은 말은 한 줄에 모으고 횟수만 올린다. 줄마다 쌓으면 목록이 금세 못 읽게 되고,
  // 무엇이 자주 묻는 것인지도 안 보인다.
  //
  // key 는 공백·기호를 지운 소문자다 ('비 번' 과 '비번' 은 같은 말이다).
  // 화면에 보여주는 것은 처음 친 그대로의 term 이다.
  recordFaqGap(term, key) {
    const data = load();
    if (!data.faqGaps) data.faqGaps = [];
    const now = new Date().toISOString();
    const found = data.faqGaps.find(g => g.key === key);
    if (found) {
      found.count += 1;
      found.last_at = now;
      save(data);
      return found;
    }
    const record = { id: nextId('faqGaps'), key, term, count: 1, first_at: now, last_at: now };
    data.faqGaps.push(record);
    save(data);
    return record;
  },

  getFaqGaps(sinceIso) {
    const data = load();
    const all = data.faqGaps || [];
    const rows = sinceIso ? all.filter(g => g.last_at >= sinceIso) : all;
    // 자주 물은 것이 위로. 같은 횟수면 최근에 물은 것이 위로
    return [...rows].sort((a, b) => (b.count - a.count) || (a.last_at < b.last_at ? 1 : -1));
  },

  deleteFaqGap(id) {
    const data = load();
    if (!data.faqGaps) return { changes: 0 };
    const idx = data.faqGaps.findIndex(g => g.id === id);
    if (idx === -1) return { changes: 0 };
    data.faqGaps.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // ── 목표 ──
  //
  // 한 사람당 한 줄. 알림 설정과 같은 모양이라 같은 방식으로 다룬다.
  getGoal(userId) {
    const data = load();
    return (data.goals || []).find(g => g.user_id === userId) || null;
  },

  saveGoal(userId, patch) {
    const data = load();
    if (!data.goals) data.goals = [];
    const now = new Date().toISOString();
    let row = data.goals.find(g => g.user_id === userId);
    if (!row) {
      row = { user_id: userId, created_at: now };
      data.goals.push(row);
    }
    Object.assign(row, patch, { updated_at: now });
    save(data);
    return row;
  },

  // 목표를 접는다. **줄을 통째로 지운다** — 값만 비워두면 「목표를 세웠다가
  // 비운 사람」과 「한 번도 안 세운 사람」이 DB 에서 같아 보이지 않는다
  clearGoal(userId) {
    const data = load();
    const before = (data.goals || []).length;
    data.goals = (data.goals || []).filter(g => g.user_id !== userId);
    if (data.goals.length === before) return { changes: 0 };
    save(data);
    return { changes: 1 };
  },

  // ── 기구 세팅 ──
  //
  // 열쇠는 (사람 · 헬스장 · 운동) 셋이다. 같은 운동이라도 헬스장이 다르면 다른 줄이다.
  //
  // ── ★ **운동 이름은 눕혀서 견준다** ── (2026-11-27)
  //
  // 아래 `saveGymSetting` 머리글이 **「같은 (헬스장 · 운동) 은 한 줄뿐이다」**라고
  // 적어뒀는데, 글자 그대로 견주던 동안 **그 선이 깨져 있었다** — 앱은 운동 이름을
  // 눕혀서 견준다(`frontend/src/data/flatName.js`: 공백 · 점 · 붙임표 따위를 걷는다).
  // 그래서 「벤치 프레스」와 「벤치프레스」가 **여기서는 두 줄, 앱에서는 한 운동**이었다.
  // 두 줄이 서면 화면이 어느 것을 띄울지 정해야 하고, 그러면 세팅이 목록이 된다 —
  // 그 머리글이 막으려던 바로 그 꼴이다.
  //
  // **식은 앱의 그것과 같아야 한다.** 다른 런타임이라 불러올 수는 없으니 글자를
  // 옮겨 적는다 — 대신 **자가 두 식을 맞춰 본다**(`check-gymkey.cjs` 가 앱 파일을
  // 읽어 같은 보기들로 견준다). 한쪽만 고치면 그 자가 운다.
  //
  // 담는 이름은 **사람이 친 그대로** 둔다(화면에 그 글자가 뜬다). 눕히는 것은
  // 견줄 때만이다.

  /** 내 세팅 전부. 헬스장을 주면 그 헬스장 것만. */
  getGymSettings(userId, gym) {
    const data = load();
    return (data.gymSettings || [])
      .filter((s) => s.user_id === userId && (gym == null || s.gym === gym))
      .sort((a, b) => descStr(a.updated_at || '', b.updated_at || ''));
  },

  /** 그 헬스장의 그 운동 하나. 없으면 null. */
  getGymSetting(userId, gym, exercise) {
    const data = load();
    return (data.gymSettings || [])
      .find((s) => s.user_id === userId && s.gym === gym && sameExercise(s.exercise, exercise)) || null;
  },

  /**
   * 세우거나 고친다. **같은 (헬스장 · 운동) 은 한 줄뿐이다** —
   * 여러 줄이 되면 화면이 어느 것을 띄울지 정해야 하고, 그러면 세팅이 목록이 된다.
   */
  saveGymSetting(userId, gym, exercise, patch) {
    const data = load();
    if (!data.gymSettings) data.gymSettings = [];
    const now = new Date().toISOString();
    let row = data.gymSettings.find((s) => s.user_id === userId && s.gym === gym
      && sameExercise(s.exercise, exercise));
    if (!row) {
      row = { id: nextId('gymSettings'), user_id: userId, gym, exercise, created_at: now };
      data.gymSettings.push(row);
    }
    // 이름은 **방금 친 글자로 맞춘다** — 「벤치 프레스」로 적어둔 줄을 「벤치프레스」로
    // 들어와 고쳤으면, 화면에 뜨는 이름도 지금 치는 그것이어야 한다(한 줄은 그대로다)
    Object.assign(row, patch, { exercise, updated_at: now });
    save(data);
    return row;
  },

  deleteGymSetting(userId, gym, exercise) {
    const data = load();
    const idx = (data.gymSettings || [])
      .findIndex((s) => s.user_id === userId && s.gym === gym && sameExercise(s.exercise, exercise));
    if (idx === -1) return { changes: 0 };
    data.gymSettings.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  /**
   * 한 헬스장의 세팅을 **통째로** 지운다 (2026-10-06).
   *
   * 이게 없어서 「옮긴 헬스장」을 치우려면 **세팅을 하나씩** 지워야 했다 —
   * 열두 개를 적어뒀으면 열두 번이다. 그리고 세팅을 하나라도 남기면 그 헬스장이
   * 칩 줄에 계속 뜬다(`getGyms` 가 세팅에서 뽑기 때문이다).
   *
   * 한 번에 지우는 까닭은 **그 일이 하나**라서다 — 「거기 안 다닌다」. 줄마다 지우게
   * 두면 사람은 중간에 그만두고, 반쯤 지워진 헬스장이 목록에 남는다.
   */
  deleteGymAll(userId, gym) {
    const data = load();
    const before = (data.gymSettings || []).length;
    data.gymSettings = (data.gymSettings || [])
      .filter((s) => !(s.user_id === userId && s.gym === gym));
    const changes = before - data.gymSettings.length;
    if (changes > 0) save(data);
    return { changes };
  },

  /**
   * 내가 다니는 곳 — **따로 적어두지 않는다.**
   *
   * 세팅에 이미 헬스장 이름이 붙어 있으므로 거기서 뽑는다. 목록을 따로 들고 있으면
   * 세팅을 다 지운 헬스장이 목록에만 남는 날이 온다.
   */
  getGyms(userId) {
    const data = load();
    const count = new Map();
    for (const s of data.gymSettings || []) {
      if (s.user_id !== userId || !s.gym) continue;
      count.set(s.gym, (count.get(s.gym) || 0) + 1);
    }
    return [...count.entries()]
      .map(([name, settings]) => ({ name, settings }))
      .sort((a, b) => b.settings - a.settings || a.name.localeCompare(b.name));
  },

  // ── 운동 알림 ──
  // ── 보안 기록 ── (2026-10-22)
  //
  // **배포본에는 디스크가 없다.** 이 기록은 여태 `security.log` 파일에만 남았는데,
  // Render 무료 판은 재시작할 때마다 · 잠들었다 깰 때마다 파일이 사라진다
  // (`storage.js` 머리글에 적어둔 그 까닭으로 10/14 에 DB 를 Postgres 로 옮겼다).
  //
  // 10/02 에 「램에 든 것만 보여주던」 것을 고치면서 **파일을 읽게** 했다. 그 고침의
  // 까닭이 「서버가 다시 뜨면 사라진다」였는데, **파일도 같이 사라진다** — 배포본에서는
  // 아직도 관리자가 들어갈 때마다 「기록이 없습니다」를 보게 된다.
  //
  // 그래서 **데이터가 사는 곳에** 둔다. 파일 모드에서는 blackiron.json, 배포본에서는
  // Postgres 다 — 쓰는 자리를 바꾸지 않고 사는 곳만 따라간다.
  //
  // 몇 건까지 둘까. 화면은 100건을 보여주고, 밀린 것까지 보려는 자리라 넉넉히 500 이다.
  // 파일처럼 2MB 를 굴리지 않는다 — DB 는 바뀔 때마다 통째로 다시 쓰므로 길면 비싸다.
  addSecurityLog(entry) {
    const data = load();
    if (!Array.isArray(data.securityLogs)) data.securityLogs = [];
    data.securityLogs.push({
      type: String(entry?.type || ''),
      detail: String(entry?.detail || ''),
      timestamp: String(entry?.timestamp || new Date().toISOString()),
    });
    if (data.securityLogs.length > SECURITY_LOG_KEEP) {
      data.securityLogs.splice(0, data.securityLogs.length - SECURITY_LOG_KEEP);
    }
    save(data);
  },

  // ── 자동 판정 일지 — **날마다 한 줄에 쌓는다** ── (2026-11-16)
  //
  // `day` 는 **서울 날짜**다(`utils/seoulDay`). 서버는 UTC 로 도는데 이 수를 보는
  // 사람은 한국에 있다 — UTC 로 끊으면 한국 자정부터 오전 아홉 시까지가 어제로 밀려
  // 「오늘 막은 것」이 어제 줄에 적힌다.
  //
  // **부르는 쪽이 모아서 한 번에 준다.** 요청 한 건마다 부르면 그때마다 파일(또는
  // Postgres)을 **통째로 다시 쓴다** — 이 DB 는 그런 모양이다. 그래서 `aiGuard` 가
  // 램에 모아 두고 **판정이 났을 때**와 **몇 분마다** 한 번씩만 넘긴다.
  bumpAiDay(day, deltas) {
    if (!day || !deltas) return null;
    const data = load();
    if (!Array.isArray(data.aiDays)) data.aiDays = [];
    let row = data.aiDays.find((r) => r.day === day);
    if (!row) {
      row = { day, requests: 0, blocked: 0, level2: 0, level3: 0, level4: 0, reasons: {} };
      data.aiDays.push(row);
      // 날짜순으로 둔다 — 화면이 다시 세우지 않아도 되고, 잘라낼 때 앞에서 자른다
      data.aiDays.sort((a, b) => (a.day < b.day ? -1 : 1));
    }
    for (const k of ['requests', 'blocked', 'level2', 'level3', 'level4']) {
      const n = Number(deltas[k]) || 0;
      if (n > 0) row[k] = (Number(row[k]) || 0) + n;
    }
    // 까닭별로도 센다 — 「막음 12건」만으로는 **무엇을 막았는지** 모른다.
    // 까닭 글자는 `aiGuard` 가 정하는 몇 가지뿐이라 칸이 불어나지 않는다
    if (deltas.reasons && typeof deltas.reasons === 'object') {
      if (!row.reasons || typeof row.reasons !== 'object') row.reasons = {};
      for (const [why, n] of Object.entries(deltas.reasons)) {
        const add = Number(n) || 0;
        if (!why || add <= 0) continue;
        row.reasons[why] = (Number(row.reasons[why]) || 0) + add;
      }
    }
    if (data.aiDays.length > AI_DAY_KEEP) {
      data.aiDays.splice(0, data.aiDays.length - AI_DAY_KEEP);
    }
    save(data);
    return row;
  },

  /**
   * 최근 며칠. 가까운 날이 앞이다 — 화면이 그 차례로 그린다.
   *
   * ── **줄 수로 자르지 않는다** ── (2026-11-16 고침 · 정석)
   *
   * 여기가 `rows.slice(-n)` 이었다. 그런데 줄은 **일이 있었던 날만** 생기고
   * 서른 날까지 남는다(`AI_DAY_KEEP`). 조용한 주가 지나면 이렇게 된다 —
   *
   *     저장된 줄  10/20 · 10/25 · 11/01 · 11/16
   *     slice(-7)  11/16 11/01 10/25 10/20
   *     화면 제목   「요 이레」            ★ 10/20 줄이 요 이레에 섞인다
   *
   * 관리자가 **한 달 전 사고를 이번 주 일로 읽는다.** 바로 위 칸에 「서른 날까지
   * 남습니다」가 적혀 있어 더 헷갈린다. 그래서 **날짜 창으로** 자른다 — 날 수를
   * 물었으니 날 수로 답한다. 일이 없던 날은 줄이 없으니 **줄 수는 n 보다 적을 수
   * 있다**(그것이 「조용했다」는 뜻이고, 화면이 그렇게 읽는다).
   */
  getAiDays(n = 7) {
    const data = load();
    const rows = Array.isArray(data.aiDays) ? data.aiDays : [];
    const days = Math.max(1, Number(n) || 1);
    // 오늘을 1일로 세어 n 일 창 — 서울 날짜로 끊는다(적을 때와 같은 자)
    const 창시작 = seoulDay(Date.now() - (days - 1) * 86400000);
    return rows.filter((r) => r && typeof r.day === 'string' && r.day >= 창시작)
      .slice(-days).reverse();
  },

  /** 적힌 순서대로 (오래된 것이 앞). 화면 쪽이 세운다 */
  getSecurityLogs() {
    const data = load();
    return Array.isArray(data.securityLogs) ? data.securityLogs : [];
  },
  getReminder(userId) {
    const data = load();
    return (data.reminders || []).find(r => r.user_id === userId) || null;
  },

  saveReminder(userId, patch) {
    const data = load();
    if (!data.reminders) data.reminders = [];
    const now = new Date().toISOString();
    let row = data.reminders.find(r => r.user_id === userId);
    if (!row) {
      // **처음 만드는 줄에 기본값을 깔아둔다** (2026-10-22).
      //
      // 화면은 바뀐 것만 보낸다 — 「켜기」만 누르면 `{ enabled, tzOffset }` 뿐이고,
      // 그러면 보내는 쪽이 읽을 `time` 과 `days` 가 없다. 읽는 자리에서도 기본값을
      // 입히지만(`withDefaults`), **파일에 적힌 줄 자체가 온전한 쪽이 낫다** —
      // 관리자 화면이나 내보낸 파일로 그 줄을 볼 때 빈 칸이 없어야 읽을 수 있다
      row = { user_id: userId, ...REMINDER_DEFAULTS, created_at: now };
      data.reminders.push(row);
    }
    Object.assign(row, patch, { updated_at: now });
    save(data);
    return row;
  },

  getEnabledReminders() {
    const data = load();
    return (data.reminders || []).filter(r => r.enabled);
  },

  // 같은 날 두 번 보내지 않으려고 보낸 날을 적어둔다.
  // **사용자 기준 날짜**다 — 서버가 UTC 로 돌아도 사람은 자기 시간대로 산다
  markReminderSent(userId, localDate) {
    const data = load();
    const row = (data.reminders || []).find(r => r.user_id === userId);
    if (!row) return;
    row.last_sent_date = localDate;
    save(data);
  },

  // ── **실제로 나간 날**은 따로 적는다 ── (2026-11-25 · 벼림, 시안 1125 ②)
  //
  // 위의 `last_sent_date` 는 「보내려 한 날」이다 — 두 번 안 가게 **보내기 전에** 적는다
  // (`reminderRunner.js`). 기기가 0대여도 · 푸시가 전부 실패해도 남는다. 그 날짜를
  // 화면에 「보냈다」로 보이면 **서버가 못 보낸 날도 폰 탓**으로 읽힌다(근호 검사).
  // 그래서 한 대 이상 나갔을 때만 이 칸을 적는다. 사람 단위다 — **어느 기기인지는 모른다**
  markReminderDelivered(userId, localDate) {
    const data = load();
    const row = (data.reminders || []).find(r => r.user_id === userId);
    if (!row) return;
    row.last_delivered_date = localDate;
    save(data);
  },

  // 「오래 쉬고 계세요」를 보낸 쉼을 적어둔다 — 그때의 마지막 운동 날짜다.
  // 같은 쉼에 두 번 보내지 않으려는 것이다. 다시 운동하면 날짜가 바뀌어 풀린다
  markStreakNudged(userId, lastWorkoutDate) {
    const data = load();
    const row = (data.reminders || []).find(r => r.user_id === userId);
    if (!row) return;
    row.last_streak_workout = lastWorkoutDate;
    save(data);
  },

  // ── 웹 푸시 구독 ──
  //
  // endpoint 가 곧 그 기기다. 같은 endpoint 가 다시 오면 새 줄을 만들지 않는다 —
  // 앱을 열 때마다 구독을 다시 보내므로, 안 그러면 기기 하나가 수십 줄이 된다
  // ── **기기 줄은 사람이 가만히 있어도 는다** ── (2026-11-26 · 정석, 전수검사 ① 의 같은 류)
  //
  // 브라우저를 다시 깔거나 저장소를 비우면 **같은 기기가 새 구독 주소**를 받는다.
  // 그런데 알림을 보낼 때 서버가 **줄마다 직접 POST** 한다(`utils/push.js` 의
  // `sendToUser`) — 줄이 천 개면 알림 한 통이 **천 번 바깥으로** 나간다.
  // 그래서 상한을 두고, 가득 차면 **가장 오래 안 보인 줄을 밀어낸다** — 막으면
  // 새로 깐 기기가 알림을 못 받는다(그쪽이 더 나쁘다).
  // 죽은 주소는 보낼 때 404 · 410 을 받아 그 자리에서 지워지지만, **보내기 전까지는
  // 남아 있다** — 그 사이를 이 상한이 막는다
  savePushSub(userId, sub) {
    const data = load();
    if (!data.pushSubs) data.pushSubs = [];
    const found = data.pushSubs.find(s => s.endpoint === sub.endpoint);
    if (found) {
      found.user_id = userId;
      found.keys = sub.keys;
      found.seen_at = new Date().toISOString();
      save(data);
      return found;
    }
    // 내 줄이 가득 찼으면 **가장 오래 안 보인 것부터** 밀어낸다 (위 머리글)
    const cap = capOf('pushSubs');
    const mine = data.pushSubs.filter(s => s.user_id === userId);
    if (mine.length >= cap) {
      const 밀어낼것 = new Set(mine
        .slice()
        .sort((a, b) => String(a.seen_at || a.created_at || '').localeCompare(String(b.seen_at || b.created_at || '')))
        .slice(0, mine.length - cap + 1)
        .map(s => s.id));
      data.pushSubs = data.pushSubs.filter(s => !밀어낼것.has(s.id));
    }
    const record = {
      id: nextId('pushSubs'), user_id: userId,
      endpoint: sub.endpoint, keys: sub.keys,
      created_at: new Date().toISOString(), seen_at: new Date().toISOString(),
    };
    data.pushSubs.push(record);
    save(data);
    return record;
  },

  getPushSubs(userId) {
    const data = load();
    return (data.pushSubs || []).filter(s => s.user_id === userId);
  },

  // 사람이 「이 기기 끄기」를 눌렀을 때. **주인을 확인하고 지운다.**
  //
  // 아래 `deletePushSubByEndpoint` 는 주인을 안 본다 — 죽은 구독을 걷는 쪽이라
  // 그래야 맞다(그때는 우리가 서버에서 스스로 부른다). 그런데 화면에서 오는 요청까지
  // 그것을 쓰고 있었다. 구독 주소만 알면 **남의 기기 알림을 끌 수 있었다.**
  deletePushSubOfUser(userId, endpoint) {
    const data = load();
    if (!data.pushSubs) return { changes: 0 };
    const idx = data.pushSubs.findIndex(s => s.endpoint === endpoint && s.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.pushSubs.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // 브라우저가 404/410 을 돌려주면 그 구독은 죽은 것이다. 그대로 두면 매번 실패한다.
  // **여기는 주인을 안 본다** — 서버가 스스로 걷는 자리다. 사람이 부르는 길에는
  // 위의 `deletePushSubOfUser` 를 쓴다
  deletePushSubByEndpoint(endpoint) {
    const data = load();
    if (!data.pushSubs) return { changes: 0 };
    const idx = data.pushSubs.findIndex(s => s.endpoint === endpoint);
    if (idx === -1) return { changes: 0 };
    data.pushSubs.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // ── 진행 중인 루틴 ──
  getRoutineSession(userId) {
    const data = load();
    return (data.routineSessions || []).find(s => s.user_id === userId) || null;
  },

  // 시작하면 루틴의 운동 목록을 **베껴 담는다.**
  // 진행 중에 루틴을 고쳐도 하던 것이 흔들리지 않게 하려는 것이다
  startRoutineSession(userId, routineId, name, items) {
    const data = load();
    if (!data.routineSessions) data.routineSessions = [];
    const now = new Date().toISOString();
    const row = {
      user_id: userId, routine_id: routineId, name, items,
      started_at: now, updated_at: now,
    };
    const idx = data.routineSessions.findIndex(s => s.user_id === userId);
    if (idx === -1) data.routineSessions.push(row);
    else data.routineSessions[idx] = row;
    save(data);
    return row;
  },

  setRoutineItemState(userId, index, state) {
    const data = load();
    const row = (data.routineSessions || []).find(s => s.user_id === userId);
    if (!row || !row.items[index]) return null;
    row.items[index].state = state;
    row.updated_at = new Date().toISOString();
    save(data);
    return row;
  },

  // 세트마다 누른 수. 9/14 전에 시작한 진행표에는 이 칸이 없다 — 없으면 0 으로 친다
  setRoutineItemSets(userId, index, setsDone) {
    const data = load();
    const row = (data.routineSessions || []).find(s => s.user_id === userId);
    if (!row || !row.items[index]) return null;
    row.items[index].setsDone = setsDone;
    row.updated_at = new Date().toISOString();
    save(data);
    return row;
  },

  endRoutineSession(userId) {
    const data = load();
    if (!data.routineSessions) return { changes: 0 };
    const idx = data.routineSessions.findIndex(s => s.user_id === userId);
    if (idx === -1) return { changes: 0 };
    data.routineSessions.splice(idx, 1);
    save(data);
    return { changes: 1 };
  },

  // security
  getAllUsers() {
    const data = load();
    return data.users;
  },
  updateUserRole(id, role) {
    const data = load();
    const user = data.users.find(u => u.id === id);
    if (!user) return { changes: 0 };
    user.role = role;
    invalidateUserIndex();
    save(data);
    return { changes: 1 };
  },
};

db.emailKey = emailKey;
// 아이디를 하나의 말로 맞추는 열쇠. 라우터도 **같은 것으로** 견줘야 한다 —
// 「대소문자만 다른 것은 같은 아이디」라는 판단이 여기와 저기서 달라지면 안 된다
db.usernameKey = usernameKey;

module.exports = db;
