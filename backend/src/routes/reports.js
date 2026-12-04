const router = require('express').Router();
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const { spamCheck } = require('../middleware/aiGuard');
const db = require('../db');
// 상한 값은 `utils/rowCaps.js` 한 자리에서 온다 (2026-11-26)
const { capOf, fullWhy } = require('../utils/rowCaps');

const { seoulDay } = require('../utils/seoulDay');
const { recomputeDays } = require('../utils/abusePolicy');
const { sanitize, sanitizeMultiline } = require('../utils/sanitize');
const { inspect } = require('../utils/profanity');
const { punish } = require('../utils/abusePolicy');
const { notifyAdmin } = require('../utils/mailer');

// 제보 본문 · 답장의 글자 수.
//
// **이름을 준다** (2026-10-28). 생글자가 두 자리에 있었고, **관리자 답장 칸에는
// 아무 제한이 없어서 말없이 잘렸다** — 답장은 제보한 사람이 읽는 글이다.
// (제보 본문 쪽은 화면이 600자로 **세어 보여주며** 먼저 막는다 — 더 좁은 쪽이라 안전하다)
const BODY_MAX = 2000;


// ─────────────────────────────────────────────────────────────
// 제보함 — 버그 · 문의 · 건의
//
// 공지사항 기능을 없애면서 그 자리를 이쪽으로 돌렸다. 쓰기는 본인 것만,
// 읽기는 본인 것만. 관리자만 전체를 보고 답을 단다.
//
// 유형마다 묻는 게 다르므로 meta 에 담아 온다.
//   버그 — screen(어느 화면) · freq(매번/가끔/한 번만)
//   건의 — workaround(지금은 어떻게 하고 있는지)
//   문의 — 없음
// 막는 것은 유형과 제목뿐이다. 나머지가 부실해도 받아서 되묻는 편이 낫다.
// ─────────────────────────────────────────────────────────────

const KINDS = ['bug', 'ask', 'idea'];
const STATUSES = ['received', 'checking', 'done', 'held'];

// meta 로 받을 키와 각각의 최대 길이. 목록에 없는 키는 버린다 —
// 화면이 보내는 것만 저장한다
const META_FIELDS = { screen: 20, freq: 20, workaround: 20 };

// 기기 정보. 사용자가 체크했을 때만 온다. 재현에 쓰는 값이라 짧게만 받는다
// ── ★ **판 번호가 잘리면 제보를 짚을 수 없다** ── (2026-12-04 · 벼림)
//
// 제보에 붙는 글자는 `<버전>+<짧은 해시>` 다(`frontend/src/data/appVersion.js`).
// 선이 **20** 이었는데 그러면 **`99.99.99` + 12자 해시 = 21자**로 **잘린다** —
// 잘린 판 번호로는 어느 배포에서 난 일인지 못 짚는다.
//
// ★ git 의 짧은 해시는 **저장소가 커지면 자릿수를 늘린다.** 이 집은 오늘(12/4)
// **7자 → 8자**로 넘어갔고(그 때문에 `check-changelog` 가 터졌다) 큰 저장소는
// 10~12자를 쓴다. 그래서 `99.99.99`(8) + `+`(1) + **12자** = 21 을 담을 수 있게
// **28** 로 넓힌다(여유 7). `check-version` 이 이 수를 **여기서 읽어** 견준다 —
// 두 벌로 적지 않는다.
const DEVICE_FIELDS = { appVersion: 28, browser: 200 };

function pick(raw, spec) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, max] of Object.entries(spec)) {
    const v = raw[key];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const clean = sanitize(String(v)).slice(0, max).trim();
    if (clean) out[key] = clean;
  }
  return out;
}

/**
 * 남은 기록 중 **마지막으로 걸린 때**. 다시 걸 때 그때부터 센다.
 *
 * 짜증(`mild`)과 오탐(`dismissed`)은 안 센다 — `recomputeDays` 와 같은 규칙이다.
 * 셀 것이 없으면 `null` 이고, 그러면 다시 걸지 않는다.
 *
 * 2026-10-26 에는 「제일 먼저 걸린 때」였다. 정지는 걸릴 때마다 **그때부터** 다시 서므로
 * (`abusePolicy.punish`) 지금 정지의 시작은 마지막 위반이다 — 처음부터 세면 오탐 하나를
 * 걷는 것만으로 지금 정지가 이미 지난 것으로 셈해져 풀렸다 (2026-11-25 · 근호)
 */
function latestAbuseAt(logs) {
  const at = (logs || [])
    .filter((a) => a && a.level !== 'mild' && !a.dismissed && a.created_at)
    .map((a) => a.created_at)
    .sort();
  return at[at.length - 1] || null;
}

function badId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? null : id;
}

// 내 제보 목록
router.get('/', auth, (req, res) => {
  res.json(db.getReports(req.userId));
});

// 관리자 — 전체 목록.
// '/:id' 보다 위에 둔다. 아래에 두면 'all' 이 id 로 잡힌다
router.get('/all', adminAuth, (req, res) => {
  res.json(db.getAllReports());
});

// 관리자 — 손볼 게 몇 건인지만.
//
// 전체 목록(`/all`)은 무겁다. 화면 구석의 표시 하나 때문에 제보를 통째로 받아올 수는 없다.
// 관리자가 앱을 켜 두는 동안 주기적으로 부르는 자리라 가벼워야 한다.
router.get('/pending', adminAuth, (req, res) => {
  const reports = db.getAllReports();
  const open = reports.filter(r => r.status === 'received' || r.status === 'checking').length;
  // **짜증(mild)은 세지 않는다.** 막지 않고 기록만 한 것이라 확인할 일이 아니다.
  // 예전에는 여기서 셌는데 욕설 기록 카드는 안 세서, 머리에는 「확인 안 한 욕설 신고 3」이
  // 뜨고 카드를 열면 「확인 안 함」이 없었다 — 할 일이 없는데 할 일이 있다고 했다
  const abuse = db.getAbuseLogs().filter(a => !a.reviewed && !a.dismissed && a.level !== 'mild').length;
  // 커뮤니티 신고 중 아직 안 본 것 (2026-09-14).
  //
  res.json({ open, abuse });
});

// 관리자 — 욕설·비하로 걸린 기록.
//
// 사전은 완전할 수 없다. 잘못 잡은 것을 되돌릴 길이 없으면 자동 처벌을 걸면 안 된다.
// 그래서 두 가지를 둔다 — 확인함(reviewed) 과 사전이 틀렸음(dismissed).
// dismissed 는 누적에서 빼고, 그 때문에 걸린 정지도 같이 푼다.
router.get('/abuse', adminAuth, (req, res) => {
  const logs = db.getAbuseLogs();
  res.json(logs.map(a => ({
    ...a,
    nickname: db.findUserById(a.user_id)?.nickname || null,
    suspended: !!db.getSuspension(a.user_id),
  })));
});

router.patch('/abuse/:id', adminAuth, (req, res) => {
  if (badId(req) !== null) return res.status(400).json({ error: '잘못된 ID에요' });
  const { reviewed, dismissed } = req.body;
  if (reviewed === undefined && dismissed === undefined) {
    return res.status(400).json({ error: '바꿀 내용이 없어요' });
  }

  const result = db.updateAbuseLog(Number(req.params.id), { reviewed, dismissed });
  if (result.changes === 0) return res.status(404).json({ error: '기록을 찾을 수 없어요' });

  // ── 사전이 틀렸다고 표시하면 정지를 **다시 계산한다** ── (2026-09-19 에 고쳤다)
  //
  // 여태 `clearSuspensions` 로 그 사람의 정지를 **통째로** 지웠다. 둘이 틀렸다 —
  //
  //   1. **해킹 차단까지 같이 풀렸다.** AI 가드가 걸어둔 정지(영구 포함)가 같은 표에
  //      있다. 관리자가 하려던 일은 사전을 고치는 것이고 차단을 푸는 것이 아니다
  //   2. **진짜로 걸린 것까지 없던 일이 됐다.** 세 번 걸려 3일 정지인 사람에서 한 번이
  //      오탐이었다면 맞는 벌은 1일이다 — 0일이 아니다
  //
  // 그래서 욕설로 걸린 정지만 풀고, 남은 기록으로 다시 계산해서 필요하면 다시 건다.
  // **다시 걸 때는 처음 걸린 때부터 센다** — 지금부터 세면 오탐을 신고한 대가로 벌이 늘어난다
  //
  // ── 그리고 **되돌리는 쪽으로도 간다** ── (2026-10-26)
  //
  // 여태 `if (dismissed)` 였다 — **거는 자리 1 : 푸는 자리 0.** 「사전이 틀렸음」은
  // 누적에서 한 건을 빼고 정지를 푸는 단추인데, 잘못 누르면 되돌릴 길이 아예 없었다.
  // 서버는 `dismissed:false` 를 받아 적기는 했지만 **정지를 다시 계산하지 않아서**,
  // 되돌려도 풀린 정지는 풀린 채였다 — 즉 되돌리기가 반쪽이었다.
  // 10/24 에 `reviewed` 에 「확인 취소」를 붙인 것과 같은 자리인데, 더 무거운 쪽
  // (정지를 푸는 쪽)이 남아 있었다.
  //
  // 양쪽 다 하는 일은 하나다 — **욕설로 걸린 정지를 걷고, 남은 기록으로 다시 센다.**
  let unsuspended = 0;
  let rebuilt = null;
  if (dismissed !== undefined) {
    const userId = result.log.user_id;
    const removed = db.clearAbuseSuspensions(userId);
    unsuspended = removed.changes;
    const logs = db.abuseLogsOf(userId);
    const days = recomputeDays(logs);
    // 되돌리는 쪽에는 **풀어줄 정지가 없다** — 그래서 `removed.earliest` 도 없다.
    // 그때는 남은 기록 중 제일 이른 것을 처음 걸린 때로 본다 (여기도 지금부터 세지 않는다)
    //
    // ── ★ **남은 위반 중 가장 늦은 것부터 센다** ── (2026-11-25 · 근호)
    //
    // 정지는 걸릴 때마다 **그때부터** 누적 일수로 다시 선다(`abusePolicy.punish`). 그러니 지금
    // 서 있는 정지의 시작은 **마지막 위반**이다. 여태 「가장 먼저 선 정지」(`removed.earliest`)
    // 부터 셌다 — 11/1 · 11/10 · 11/20 · 11/22 네 번(7일, 11/29 해제)에서 11/1 오탐 하나를
    // 걷으면 「남은 셋 = 3일」을 **11/10 부터** 세어 11/13, 이미 지났다 → **정지가 통째로 풀렸다.**
    // `dismissed:false` 를 다시 보내기만 해도 같은 일이 났다
    const from = latestAbuseAt(logs) || removed.earliest;
    // 미움 표현이 남아 있으면 그 이름도 지킨다 — 다시 걸며 「abuse」로 바꾸면 기록이 거짓이 된다
    const hateLeft = (logs || []).some((a) => a && a.level === 'hate' && !a.dismissed);
    if (days > 0 && from) {
      const until = new Date(Date.parse(from) + days * 86400000);
      // 다시 세어보니 이미 지난 벌이면 그냥 풀린 채로 둔다
      if (until.getTime() > Date.now()) {
        db.createSuspension(userId, 3, hateLeft ? 'abuse-hate' : 'abuse',
          `욕설 기록을 다시 계산했습니다. 남은 누적으로 ${days}일 정지입니다 `
          // **서울 날짜로 말한다** (2026-10-27) — `abusePolicy` 와 같은 자리다
          + `(${seoulDay(until)} 해제).`,
          until.toISOString());
        rebuilt = { days, until: seoulDay(until) };
      }
    }
  }

  res.json({ ...result.log, unsuspended, rebuilt });
});

// 제보 등록
router.post('/', auth, spamCheck, (req, res) => {
  const { kind, title, body, meta, device } = req.body;

  if (!KINDS.includes(kind)) {
    return res.status(400).json({ error: '무엇에 대한 제보인지 골라주세요' });
  }

  const cleanTitle = typeof title === 'string' ? sanitize(title).slice(0, 100).trim() : '';
  if (!cleanTitle) {
    return res.status(400).json({ error: '제목을 한 줄만 적어주세요' });
  }

  // 내용은 없어도 받는다. 화면에서도 막지 않는다.
  // 줄바꿈은 살린다 — 재현 절차를 줄로 나눠 적는 게 제일 읽기 쉽다
  const cleanBody = typeof body === 'string' ? sanitizeMultiline(body).slice(0, BODY_MAX).trim() : '';

  // 욕설 · 비하 판정. 제목과 내용을 같이 본다 — 제목에만 쓰는 사람이 있다.
  //
  // 짜증 섞인 말(mild)은 통과시킨다. 안 되는 걸 겪고 화가 난 사람을 문법으로
  // 걸러내면 제보 자체가 안 들어온다. 대신 기록은 남겨서 흐름을 볼 수 있게 한다.
  const verdict = inspect(cleanTitle + '\n' + cleanBody);
  const result = punish(req.userId, verdict, 'report', cleanTitle + ' / ' + cleanBody);
  if (result.blocked) {
    return res.status(400).json({
      error: result.message,
      abuse: { level: verdict.level, days: result.days, count: result.count },
    });
  }

  // ── **한 사람이 쥘 수 있는 제보 수** ── (2026-11-26 · 정석, 전수검사 ①)
  //
  // 여태 `spamCheck`(분당 60)만 막았다 — 하루를 두면 8만 건이고, 이 DB 는 파일 하나를
  // 통째로 쓴다. 제보는 **할 말이 있을 때** 쓰는 것이라 300건이면 넉넉하다.
  // **욕설 판정 뒤에 센다** — 가득 찼다고 먼저 돌려보내면 그 사람의 위반이 안 적힌다
  if (db.getReports(req.userId).length >= capOf('reports')) {
    return res.status(409).json({ error: fullWhy('제보', 'reports') });
  }

  const record = db.createReport(req.userId, {
    kind,
    title: cleanTitle,
    body: cleanBody,
    meta: pick(meta, META_FIELDS),
    device: Object.keys(pick(device, DEVICE_FIELDS)).length ? pick(device, DEVICE_FIELDS) : null,
    // 짜증 섞인 말로 통과한 제보. 관리자 목록에서 눈에 띄게 하려고 표시만 해둔다 —
    // 처벌 대상이 아니다
    flagged: verdict.level === 'mild' ? 'mild' : null,
  });

  // 관리자에게 알린다. 기다리지 않는다 — 알림이 늦거나 실패해도 제보는 이미 받았다.
  // 제목까지만 보낸다. 본문을 통째로 메일에 넣으면 메일함이 제보함이 된다
  const KIND_LABEL = { bug: '버그', ask: '문의', idea: '건의' };
  notifyAdmin(
    'report',
    `새 제보 — ${KIND_LABEL[kind] || kind}`,
    [
      `유형: ${KIND_LABEL[kind] || kind}`,
      `제목: ${cleanTitle}`,
      record.meta?.screen ? `화면: ${record.meta.screen}` : '',
      `회원 번호: ${req.userId}`,
      '',
      '관리자 화면 > 제보 관리 에서 확인하고 답을 달 수 있습니다.',
    ].filter(Boolean),
  );

  res.status(201).json(record);
});

// 내 제보 지우기
router.delete('/:id', auth, (req, res) => {
  if (badId(req) !== null) return res.status(400).json({ error: '잘못된 ID에요' });
  const result = db.deleteReport(Number(req.params.id), req.userId);
  if (result.changes === 0) return res.status(404).json({ error: '제보를 찾을 수 없어요' });
  res.json({ message: '제보를 지웠어요' });
});

// 관리자 — 상태 변경 · 답변 달기
router.patch('/:id', adminAuth, (req, res) => {
  if (badId(req) !== null) return res.status(400).json({ error: '잘못된 ID에요' });
  const { status, reply } = req.body;

  const fields = {};
  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ error: '올바른 상태가 아니에요' });
    fields.status = status;
  }
  if (reply !== undefined) {
    if (reply === null || reply === '') {
      fields.reply = null;
    } else if (typeof reply === 'string') {
      const clean = sanitizeMultiline(reply).slice(0, BODY_MAX).trim();
      if (!clean) return res.status(400).json({ error: '답변 내용이 비어 있어요' });
      fields.reply = clean;
    } else {
      return res.status(400).json({ error: '답변 내용이 올바르지 않아요' });
    }
  }
  if (Object.keys(fields).length === 0) {
    return res.status(400).json({ error: '바꿀 내용이 없어요' });
  }

  const result = db.updateReport(Number(req.params.id), fields);
  if (result.changes === 0) return res.status(404).json({ error: '제보를 찾을 수 없어요' });
  res.json(result.report);
});

module.exports = router;
