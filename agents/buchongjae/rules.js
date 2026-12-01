/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  부총재의 **지식** — 오류 한 줄을 보고 무엇인지 · 어디를 볼지 · 얼마나 급한지
 *  (2026-11-26 · 주인 지시 「오류 관리자를 파일로 만들어라」)
 *
 *  ── 왜 자료로 두나 ──
 *
 *  판단을 코드 안에 흩어두면 **고칠 때마다 프로그램을 고쳐야 한다.** 이 앱이 여러 번
 *  겪은 꼴이다(열 이름이 두 벌 · 자가 두 벌). 그래서 **아는 것은 여기 한 벌로** 두고,
 *  `triage.cjs` 는 그것을 적용하는 손만 맡는다. 새 오류 꼴을 만나면 **여기 한 줄을
 *  더하면 된다** — 그것이 이 자리가 똑똑해지는 방식이다.
 *
 *  ── 한 줄의 모양 ──
 *
 *    꼴      오류 한 줄에서 찾을 것 (정규식)
 *    갈래    사람 말로 한 마디
 *    급함    1 가장 급함(사람 기록이 걸린다) · 2 사람이 막힌다 · 3 보기 흉하다 · 4 곁일
 *    까닭    뿌리 후보 — **증상이 아니라 까닭**을 적는다
 *    볼곳    먼저 열 파일 · 자리
 *    다음    그 자리에서 할 첫 걸음
 *    사람    쓰는 사람에게는 무엇으로 보이나 (주인께 올릴 말)
 *
 *  급함은 **빈도와 곱해서** 순서를 정한다(`triage.cjs` 의 `무게`) — 한 번 난 1급이
 *  백 번 난 4급보다 먼저다. 그래도 **백 번 난 2급이 한 번 난 1급보다 먼저**인 경우가
 *  있어서, 사람이 읽을 수 있게 둘을 같이 적는다.
 * ─────────────────────────────────────────────────────────────────────────────
 */
'use strict';

const RULES = [
  {
    꼴: /is not iterable|is not a function|\.map is not|\.filter is not/i,
    갈래: '줄의 모양이 다르다',
    급함: 1,
    까닭: '옛 줄에는 그 칸이 없다 — 칸을 늘릴 때 「없으면 칸을 안 만든다」로 담은 것을 '
      + '읽는 쪽이 늘 있다고 보았다 (`db.js` createWorkout 머리글의 그 선)',
    볼곳: '터진 줄 바로 위의 `data.` · `rows.` 읽기 · 그 칸을 담는 자리(`create*`)',
    다음: '그 칸이 없는 줄로 한 번 불러 본다 — 자(`check-*`)에 **옛 줄 한 벌**을 넣는다',
    사람: '그 화면이 통째로 「불러오지 못했어요」가 된다',
  },
  {
    꼴: /Cannot read propert(y|ies) of (undefined|null)/i,
    갈래: '없는 칸을 읽었다',
    급함: 2,
    까닭: '답이 비어 올 수 있는 길(처음 쓰는 사람 · 지운 뒤 · 404)을 있다고 보고 읽었다',
    볼곳: '`읽는 것?.칸` 이 아닌 자리 · 빈 배열/`null` 이 오는 길',
    다음: '**빈 자료로 한 번 불러 본다**(이 앱 자들이 「아예 없어도 안 터진다」로 두는 그것)',
    사람: '단추를 눌렀는데 아무 일도 안 난다 (또는 흰 화면)',
  },
  // ── 메일·푸시는 **DB 줄보다 먼저** 맞댄다 ── (2026-12-01 · 벼림)
  //
  // SMTP 로 못 닿은 것도 `connect ECONNREFUSED …` 로 적힌다. 아래 「DB 에 못 닿았다」가
  // 먼저 서면 **Neon 을 보러 가게 만든다** — 멀쩡한 DB 를 두 시간 들여다보는 꼴이다.
  // 그래서 **어디(`MAIL …` · `PUSH …`)** 를 보는 줄을 위에 둔다(`mailer.js` 머리글).
  {
    꼴: /(^|· )MAIL \/|Invalid login|Missing credentials|EENVELOPE|Mail command failed|Data command failed|greeting never received|SMTP/i,
    갈래: '메일이 안 나갔다',
    급함: 1,
    까닭: 'SMTP 열쇠가 막혔다(앱 비밀번호 만료 · 네이버/구글이 잠근 계정) · 보내는 '
      + '한도를 넘겼다 · 받는 주소가 거절됐다. 열쇠 쪽이면 **모든 사람에게** 막힌다',
    볼곳: '`utils/mailer.js` 의 `getTransporter` · Render 의 `SMTP_USER`·`SMTP_PASS`·`SMTP_HOST`',
    다음: '같은 꼴이 **여러 사람**에게 났나 본다 — 그러면 주소가 아니라 **열쇠**다. '
      + '`node scripts/check-mail.cjs` 가 있으면 그것, 없으면 가입 화면에서 한 번 받아 본다',
    사람: '★ **가입 인증번호와 비밀번호 찾기가 둘 다 멎는다** — 앱에 못 들어온다',
  },
  {
    꼴: /(^|· )PUSH \/|WebPushError|Received unexpected response code|vapid|InvalidAccessError/i,
    갈래: '알림이 안 갔다',
    급함: 3,
    까닭: 'VAPID 열쇠를 바꿨다(바꾸면 있는 구독이 전부 끊긴다 · `render.yaml` 의 그 줄) · '
      + '제공자(FCM/Mozilla)가 아프다 · 보내는 몸통이 너무 크다',
    볼곳: '`utils/push.js` 의 `sendToUser` · Render 의 `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY`',
    다음: '죽은 구독(404 · 410)은 **여기 안 적힌다** — 적혔다면 그 밖의 꼴이다. '
      + '한 사람만이면 그 기기, 여럿이면 **열쇠나 제공자**다',
    사람: '운동 알림이 안 온다 — 제보로도 거의 안 올라오는 꼴이다',
  },
  {
    꼴: /invalid_grant|redirect_uri_mismatch|invalid_client|unauthorized_client|access_denied|invalid_scope/i,
    갈래: '소셜 로그인이 거절됐다',
    급함: 1,
    까닭: '콘솔에 적어둔 **돌아올 주소**와 보낸 주소가 다르다(`redirect_uri_mismatch` — '
      + '10/1 에 `blackiron`↔`steel-body` 로 갈려 겪은 그것) · 열쇠가 바뀌었거나 만료됐다',
    볼곳: '`routes/oauth.js:588` 의 `redirect_uri` · `render.yaml` 의 `BACKEND_URL` · '
      + '구글/네이버 콘솔의 등록 주소',
    다음: '`npm run oauth` 로 길을 끝까지 돌려 본다. **주소 갈림이면 콘솔이 아니라 '
      + '우리 쪽을 맞춘다**(10/9 에 그렇게 정했다 — `render.yaml` 주석)',
    사람: '구글·네이버로 들어오려는 사람 **전부**가 막힌다 (비밀번호 쪽은 멀쩡해서 늦게 안다)',
  },
  {
    꼴: /relation "[^"]+" does not exist|column "[^"]+" does not exist|does not exist.*(relation|column)|syntax error at or near/i,
    갈래: 'DB 에 그 표·칸이 없다',
    급함: 1,
    까닭: '새 표/칸을 쓰는 코드가 **먼저 배포됐다** — 세우는 손(`storage.js` 의 '
      + '`CREATE TABLE`/`ALTER`)이 안 돌았거나 이름이 갈렸다(열 이름이 두 벌이던 그 꼴)',
    볼곳: '`src/storage.js` 의 `CREATE TABLE`·`ALTER TABLE` · 그 이름을 쓰는 질의',
    다음: '**빈 DB 로 한 번 띄워 본다**(`npm run boot`) — 세우는 손이 안 돌면 거기서 '
      + '바로 나온다. 라이브는 옛 판이 뜬 채일 수 있으니 판 번호를 먼저 본다',
    사람: '그 화면이 통째로 「서버에 문제가 생겼어요」가 된다',
  },
  {
    꼴: /Cannot find module|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND/i,
    갈래: '배포에 그 꾸러미가 없다',
    급함: 1,
    까닭: '`devDependencies` 에만 있는 것을 운영 코드가 불렀다 · 빌드가 지은 파일을 '
      + '안 담았다 · 대소문자가 갈렸다(윈도우에서는 되고 Render 의 리눅스에서는 안 된다)',
    볼곳: '그 줄의 `require` · `backend/package.json` 의 `dependencies` · `render.yaml` 의 `buildCommand`',
    다음: '**이름을 글자 그대로** `dependencies` 에서 찾는다. 없으면 옮기고, 있으면 '
      + '대소문자를 본다 — 내 컴퓨터에서만 되는 꼴의 거의 전부가 이것이다',
    사람: '그 길이 늘 500 이다 (뜨는 중에 났으면 **서버가 아예 안 뜬다**)',
  },
  {
    꼴: /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection terminated|too many clients/i,
    갈래: 'DB 에 못 닿았다',
    급함: 1,
    까닭: 'Neon 이 잠들었거나 연결 수가 찼다 · `DATABASE_URL` 이 바뀌었다',
    볼곳: '`src/storage.js` · Render 의 `DATABASE_URL` · Neon 콘솔의 연결 수',
    다음: '같은 시각에 몰려 났나 본다 — 몰렸으면 사람 잘못이 아니라 **잠듦/연결 수**다',
    사람: '적은 것이 저장되지 않는다 (지하 줄로 세워지지도 않는다)',
  },
  {
    꼴: /duplicate key value|violates (unique|not-null|foreign key)|invalid input syntax/i,
    갈래: 'DB 가 거절했다',
    급함: 1,
    까닭: '넣는 쪽이 **거르지 않은 값**을 그대로 보냈다 — 손으로 적는 길은 400 으로 '
      + '막는데 파일로 넣는 길 · 가져오기만 안 막는 자리가 이 앱에 여러 번 있었다',
    볼곳: '그 길의 `normalize*` · `utils/csvRows.js` 의 거르기',
    다음: '**손으로 적는 길과 같은 자**를 부르게 한다 (두 벌로 두면 또 갈린다)',
    사람: '「서버에 문제가 생겼어요」 — 제 파일이 왜 거절됐는지 알 수 없다',
  },
  {
    꼴: /JSON at position|Unexpected (token|end of JSON)|JSON\.parse/i,
    갈래: '판이 깨졌다',
    급함: 1,
    까닭: '저장 중에 끊겼다(쓰기 묶기) · 손으로 고쳤다 · 두 손이 같이 썼다',
    볼곳: '`src/storage.js` 의 `keepBroken` · 치워둔 `*.broken-<시각>` 파일',
    다음: '**치워둔 파일을 먼저 챙긴다**(되살릴 길이 그것뿐이다). 그 다음 쓰기 묶기를 본다',
    사람: '기록이 통째로 안 보인다 — 가장 무서운 자리다',
  },
  {
    꼴: /heap out of memory|Allocation failed|ENOMEM/i,
    갈래: '메모리가 넘쳤다',
    급함: 1,
    까닭: '한 장짜리 DB 라 저장마다 통째로 문자열이 된다 — 근호 실측으로 **운동 30만 줄 '
      + '또는 사진 다 채운 40~50명**에서 넘친다 (`--max-old-space-size=256` · 무료 512MB)',
    볼곳: '`npm run bench` · `render.yaml:8` · `utils/photoLimit.js`',
    다음: '사람 수와 줄 수를 먼저 센다. 코드로 막을 자리가 아니면 **주인께 올린다**',
    사람: '서버가 조용히 재시작된다 — 그때 적던 사람은 저장을 잃는다',
  },
  {
    꼴: /EACCES|EROFS|ENOSPC|read-only file system/i,
    갈래: '디스크에 못 썼다',
    급함: 2,
    까닭: 'Render 무료 판은 디스크가 날아간다 — 파일에 적는 자리가 아직 남아 있다',
    볼곳: '`routes/security.js` 의 로그 파일 · 사진 저장',
    다음: '그 자리가 **DB 쪽으로 가야 하는 자리인지** 본다 (10/22 에 보안 기록이 그 길로 갔다)',
    사람: '당장 안 보인다 — 나중에 기록이 비어 있는 것으로 드러난다',
  },
  {
    꼴: /jwt (expired|malformed)|invalid signature|invalid token|secretOrPrivateKey/i,
    갈래: '토큰이 안 맞는다',
    급함: 2,
    까닭: '열쇠가 바뀌었다(배포 때) · 갱신 회전이 어긋났다 · 길이가 모자란 열쇠',
    볼곳: '`utils/tokens.js` · `middleware/auth.js` · Render 의 `JWT_SECRET`',
    다음: '**한 사람만 그런가 모두 그런가**를 센다. 모두면 열쇠, 한 사람이면 그 기기다',
    사람: '자꾸 로그아웃된다',
  },
  {
    꼴: /request entity too large|entity\.too\.large/i,
    갈래: '보낸 것이 너무 크다',
    급함: 3,
    까닭: '413 으로 답해야 하는데 **500 으로 샜다** — 오류 손 위쪽의 갈래가 안 잡았다',
    볼곳: '`src/index.js` 의 오류 손 · `BODY_LIMIT`',
    다음: '그 갈래를 500 앞에서 잡는다 (9/15 에 한 번 고친 자리다 — 또 샜다면 길이 다른 것이다)',
    사람: '사진을 올리면 「서버에 문제가 생겼어요」',
  },
  {
    꼴: /Converting circular structure|Maximum call stack/i,
    갈래: '스스로를 물었다',
    급함: 2,
    까닭: '서로를 가리키는 자료를 그대로 `JSON` 으로 만들었다 · 끝없는 되부름',
    볼곳: '그 줄의 `JSON.stringify` · 되부르는 손',
    다음: '그 자리에서 **무엇을 싣는지** 줄여 본다 (답에 다 실을 까닭이 거의 없다)',
    사람: '한 화면만 영영 「불러오는 중…」',
  },
  {
    꼴: /headers already sent|ERR_HTTP_HEADERS_SENT/i,
    갈래: '답을 두 번 보냈다',
    급함: 3,
    까닭: '`return` 없이 `res.json` 을 부르고 아래로 흘렀다 — 이 앱의 흔한 꼴이다',
    볼곳: '그 손의 `res.` 가 두 번 나오는 자리',
    다음: '`return res.json(...)` 으로 바꾼다. 같은 손의 다른 갈래도 같이 본다',
    사람: '대개 안 보인다 (기록만 더러워진다)',
  },
  {
    꼴: /aborted|ECONNRESET|socket hang up|write EPIPE/i,
    갈래: '사람이 먼저 끊었다',
    급함: 4,
    까닭: '내려받다 창을 닫았다 · LTE 가 끊겼다 — **우리 잘못이 아닌 쪽**이 많다',
    볼곳: '같은 길이 자주 끊기면 그 길이 느린 것이다(`npm run http` 로 잰다)',
    다음: '한 번씩 나는 것은 **그냥 둔다**. 한 길에 몰리면 그 길의 크기를 줄인다',
    사람: '안 보인다',
  },

  // ───────────────────────────────────────────────────────────────────────────
  //  **화면에서 난 것** (2026-11-26 · 맵시)
  //
  //  위 열둘은 다 **서버**가 터진 꼴이다. 그런데 사람이 실제로 겪는 고장의 큰 쪽은
  //  화면에서 난다 — **흰 화면**이 그것이고, 서버 기록에는 한 줄도 안 남는다.
  //  그 길은 따로 있다: `ErrorBoundary` → `POST /api/client-error` →
  //  `db.addClientError`. 11/26 에 그 기록을 이 관리자가 **읽게** 이었다
  //  (`triage.cjs` 의 `화면기록` · 그 전에는 서버 기록만 봤다).
  //
  //  아래 줄들은 `출처: '화면'` 이라 **화면 기록에만** 맞댄다. 서버에서 난 것에
  //  「새로고침하면 낫는다」를 적으면 거짓이 된다. 반대로 화면 기록이 위의 일반
  //  꼴(없는 칸을 읽었다 등)에 맞으면 그것을 쓰되 **담당은 맵시**로 간다.
  // ───────────────────────────────────────────────────────────────────────────
  {
    출처: '화면',
    꼴: /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i,
    갈래: '옛 판이 새 조각을 못 받았다',
    급함: 3,
    담당: '맵시',
    까닭: '배포 직후다 — 화면은 **옛 판**을 들고 있는데 서버에는 새 파일만 있다. '
      + '안 열어본 탭을 누르는 순간 그 조각을 못 받는다. 잘못된 것이 아니라 오래된 것이다',
    볼곳: '`components/ErrorBoundary.jsx` 의 `isStaleChunk` · `sb_reloaded_for_error`',
    다음: '**한 번 새로고침으로 낫는 꼴이다.** 같은 사람에게서 두 번 이상 났으면 '
      + '고리에 갇힌 것이다 — 그때는 조각 이름이 정말 사라졌는지(옛 해시) 본다',
    사람: '「앱이 새 판으로 바뀌었어요」 안내 (저절로 고쳐진다)',
  },
  {
    출처: '화면',
    꼴: /QuotaExceededError|exceeded the quota|QUOTA_EXCEEDED_ERR/i,
    갈래: '기기에 더 담을 자리가 없다',
    급함: 1,
    담당: '맵시',
    까닭: '브라우저 저장소가 찼다 — **지하에서 적은 줄이 담기지 못한다.** 사진 미리보기 · '
      + '오프라인 줄 · 루틴 진행 칸이 다 그 자리를 쓴다',
    볼곳: '`data/offline.js` 의 담는 자리 · 사진 미리보기 · `store/*Store.js` 의 `localStorage`',
    다음: '**담기 실패를 사람에게 말하는지** 먼저 본다(조용히 버리면 적은 것이 사라진다). '
      + '그 다음 담는 양을 줄인다 — 사진은 원본을 안 들고 있어야 한다',
    사람: '적었는데 저장이 안 된다 — 오프라인에서 특히 (가장 무서운 자리)',
  },
  {
    출처: '화면',
    꼴: /ResizeObserver loop|undelivered notifications/i,
    갈래: '높이를 재다 되물렸다',
    급함: 4,
    담당: '맵시',
    까닭: '제 높이를 재서 그 값으로 꼴을 바꾸면 다시 재게 된다 — 탭바 · 쉬는 띠가 '
      + '서로 높이를 알려주는 자리다(11/19)',
    볼곳: '`components/TabBar.jsx` · 쉬는 띠의 `ResizeObserver` · `--tabbar-h` · `--restbar-h`',
    다음: '대개 **무해하다**(브라우저가 한 틱 뒤에 다시 그린다). 같은 사람에게 몰려 나면 '
      + '그 되물림이 **보이는 떨림**으로 나타나는지 폰에서 본다',
    사람: '대개 안 보인다 — 몰리면 화면이 미세하게 떤다',
  },
  {
    출처: '화면',
    꼴: /NotAllowedError|Permission denied|permission dismissed|getUserMedia/i,
    갈래: '사람이 권한을 안 줬다',
    급함: 3,
    담당: '맵시',
    까닭: '카메라 · 마이크 · 알림을 **거절했거나 묻는 사이 화면을 닫았다**. 우리 잘못이 '
      + '아닌 쪽이 많지만, **거절한 뒤의 화면**이 그 사실을 말하지 않으면 고장으로 읽힌다',
    볼곳: '`components/OverlayCamera.jsx` · `RepCounter.jsx` · 알림 켜는 자리',
    다음: '거절했을 때 **무엇으로 돌아가는지** 본다 — 빈 네모를 두지 말고 「권한을 '
      + '껐어요 · 켜는 길」을 적는다. 터지는 꼴이면 그것은 우리 잘못이다',
    사람: '카메라 화면이 검게 멈춘다 (까닭을 모른다)',
  },
  {
    출처: '화면',
    꼴: /The node to be removed is not a child|removeChild|insertBefore|Failed to execute 'removeChild'/i,
    갈래: '화면 밖에서 DOM 을 건드렸다',
    급함: 2,
    담당: '맵시',
    까닭: '번역 확장 · 브라우저 글꼴 바꾸기가 우리 글자를 갈아끼운 뒤 React 가 그 자리를 '
      + '찾지 못한다. 우리 쪽 까닭이면 **그리는 중에 밖에서 노드를 지운 자리**다',
    볼곳: '그 줄의 조각 · 직접 `document.` 를 만지는 자리',
    다음: '같은 기기·브라우저에 몰렸나 본다(번역 확장이면 한 갈래에 몰린다). 우리 쪽이면 '
      + '`document.` 를 쓰는 자리를 React 가 쥐게 바꾼다',
    사람: '**흰 화면** — 새로고침하면 돌아온다',
  },
  {
    출처: '화면',
    꼴: /NotSupportedError|InvalidStateError|publicKey|webauthn|credentials\.(get|create)/i,
    갈래: '지문 잠금이 안 선다',
    급함: 2,
    담당: '맵시',
    까닭: '그 기기에 플랫폼 인증기가 없다 · 이미 등록된 상태에서 또 만들었다 · '
      + 'https 가 아니다. **켠 사람에게만 터지는 자리라 검사·빌드가 다 통과한다**(11/19)',
    볼곳: '`components/AppLock.jsx` · 지문 켜는 자리 · 훅이 이른 반환 뒤에 있나',
    다음: '**켠 사람으로 한 번 열어 본다.** 터지면 잠금이 열리지 않아 앱에 못 들어간다 — '
      + '되돌릴 길(비번으로 열기)이 그 화면에 있는지부터 본다',
    사람: '앱이 잠긴 채 열리지 않는다 (들어갈 길이 없다)',
  },
  {
    출처: '화면',
    꼴: /tainted|SecurityError.*canvas|toDataURL|toBlob/i,
    갈래: '사진을 그려 내보내지 못했다',
    급함: 3,
    담당: '맵시',
    까닭: '다른 곳에서 온 그림을 캔버스에 얹어 내보내려 했다 · 사진이 너무 크다',
    볼곳: '`data/mergeShots.js` · `data/overlayShot.js` · 사진 비교 내보내기',
    다음: '우리 쪽 그림만 얹는지 본다. 크기면 **긴 변을 먼저 줄인다**(폰에서 그려 폰에 저장)',
    사람: '사진 비교를 저장하면 아무 일도 안 난다',
  },
  {
    출처: '화면',
    꼴: /Failed to fetch|NetworkError|Load failed|network request failed/i,
    갈래: '화면이 서버에 못 닿았다',
    급함: 4,
    담당: '맵시',
    까닭: '지하 · LTE 끊김 · 서버 재시작. **우리 잘못이 아닌 쪽이 많다** — 다만 그때 '
      + '화면이 **지하 줄로 세우는지**가 우리 몫이다',
    볼곳: '`api/client.js` · `data/offline.js` 의 담는 자리',
    다음: '같은 시각에 몰렸으면 서버 쪽이다(부총재에게). 흩어져 있으면 **그때 적은 것이 '
      + '지하 줄에 담겼나**를 본다 — 안 담겼으면 그것이 진짜 버그다',
    사람: '「인터넷이 불안정해요」 · 적은 것이 안 올라간다',
  },
];

/**
 * 아는 꼴인가 — 맞는 첫 줄을 돌려준다 (없으면 `null`)
 *
 * `출처` 는 `'서버'`(기본) 또는 `'화면'` 이다 (2026-11-26 · 맵시).
 *   · 화면 기록이면 **화면 줄을 먼저** 맞대고, 없으면 일반 줄로 내려간다
 *     (`Cannot read propert…` 처럼 양쪽에서 나는 꼴이 있다). 그때 **담당은 맵시**다
 *   · 서버 기록에는 화면 줄을 맞대지 않는다 — 「새로고침하면 낫는다」가 거짓이 된다
 */
function matchRule(detail, 출처) {
  const text = String(detail || '');
  const 화면 = 출처 === '화면';
  const 줄들 = 화면
    ? [...RULES.filter((r) => r.출처 === '화면'), ...RULES.filter((r) => !r.출처)]
    : RULES.filter((r) => !r.출처);
  for (const r of 줄들) {
    if (!r.꼴.test(text)) continue;
    // 화면에서 난 것은 담당이 맵시다 — 일반 줄로 맞았어도 **볼 곳은 화면 쪽**이다
    return 화면 && !r.담당 ? Object.assign({}, r, { 담당: '맵시' }) : r;
  }
  return null;
}

/**
 * 모르는 꼴에도 **말은 한다.** 아는 것이 없을 때 「모르겠다」로 끝내면 그 오류는
 * 영영 안 고쳐진다 — 오류 이름과 적힌 자리만으로 할 수 있는 말을 적는다
 */
function fallback(detail) {
  const name = (String(detail).match(/· ([A-Za-z]*Error): /) || [])[1] || 'Error';
  return {
    갈래: `아직 모르는 꼴 (${name})`,
    급함: 2,
    까닭: '이 표에 없는 오류다 — 적힌 `파일:줄` 이 유일한 실마리다',
    볼곳: '아래 「그 줄」에 찍힌 코드',
    다음: '그 자리를 읽고 **까닭을 알아낸 뒤 `agents/buchongjae/rules.js` 에 한 줄 더한다** '
      + '— 그래야 다음에 같은 꼴을 바로 안다',
    사람: '모른다 — 그 길을 눌러 봐야 안다',
    모름: true,
  };
}

module.exports = { RULES, matchRule, fallback };
