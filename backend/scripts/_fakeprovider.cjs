// **제공자만 가짜로 세운다 — 서버는 진짜로 띄운 채로** (2026-11-30 · 정석)
//
//   node --require ./scripts/_fakeprovider.cjs src/index.js
//
// `routes/oauth.js` 는 `axios` 를 **쓸 때** 불러온다(그 머리글에 까닭이 있다:
// 소셜 단추를 누른 사람만 지나는 꾸러미를 뜰 때마다 들지 않으려고). 그래서 **들이는
// 손**을 가로채면 바깥으로 나가는 요청만 가짜가 되고 **나머지는 전부 진짜 코드**다.
//
// ── 왜 이것이 필요했나 ──
//
// `check-oauth` 는 라우터를 한 프로세스 안에서 직접 불러 깐다(`axios.defaults.adapter`
// 로 가로챈다) — 빠르고 넓게 보지만 **쿠키가 실제로 나가는지**는 못 본다.
// 11/30 에 「막힌 계정이 소셜로 들어오면 열쇠를 받는다」를 고치고 보니, 사람이 겪는
// 그 자리가 바로 **열쇠 세 장이 응답에 실려 나가는가**였다. 그것은 **진짜 HTTP** 로만
// 보인다. 그래서 서버를 띄우고, 제공자만 바꿔 끼운다.
//
// 가짜가 돌려줄 메일은 `FAKE_EMAIL` 로 준다 (없으면 `social@fake.local`).
// `FAKE_NO_EMAIL=1` 이면 **메일을 안 주는 제공자**(인스타 · X 가 그렇다)를 흉내 낸다 —
// 그때 앱은 계정을 만들지 않고 **메일을 묻는 걸음**으로 보내고, 그 길이
// `POST /api/oauth/email` 이다. 그쪽도 열쇠를 찍는 자리라 가림이 서야 한다.
const Module = require('module');
const 원래 = Module.prototype.require;

const 메일 = process.env.FAKE_EMAIL || 'social@fake.local';
const 아이디 = process.env.FAKE_PROVIDER_ID || 'fake-provider-1234';
// 메일 확인을 **안 해주는 제공자**(네이버)를 흉내 내려면 `FAKE_MAIL_TRUSTED=0`
const 믿을메일 = process.env.FAKE_MAIL_TRUSTED !== '0';

const 가짜 = {
  async post(url) {
    if (/oauth2\.googleapis\.com\/token/.test(url)) {
      return { data: { access_token: 'fake-at', id_token: 'fake-it', expires_in: 3600 } };
    }
    if (/nid\.naver\.com/.test(url)) {
      return { data: { access_token: 'fake-at', token_type: 'bearer' } };
    }
    if (/api\.x\.com\/2\/oauth2\/token/.test(url)) {
      return { data: { access_token: 'fake-at', token_type: 'bearer', expires_in: 7200 } };
    }
    throw new Error('가짜 제공자가 모르는 주소: ' + url);
  },
  async get(url) {
    const 메일없이 = process.env.FAKE_NO_EMAIL === '1';
    if (/googleapis\.com\/oauth2\/v2\/userinfo/.test(url)) {
      return 메일없이
        ? { data: { id: 아이디, name: '가짜사람' } }
        : { data: { id: 아이디, email: 메일, verified_email: 믿을메일, name: '가짜사람' } };
    }
    if (/openapi\.naver\.com/.test(url)) {
      return 메일없이
        ? { data: { response: { id: 아이디, name: '가짜사람' } } }
        : { data: { response: { id: 아이디, email: 메일, name: '가짜사람' } } };
    }
    // X(트위터)는 **메일을 안 준다** — 그래서 이 길이 「메일을 묻는 걸음」으로 간다
    // (`ASK_EMAIL` 에 들어 있다). 구글은 메일이 없으면 오류로 간다(늘 주기 때문이다)
    if (/api\.x\.com\/2\/users\/me/.test(url)) {
      return { data: { data: { id: 아이디, username: 'fakehandle', name: '가짜사람' } } };
    }
    throw new Error('가짜 제공자가 모르는 주소: ' + url);
  },
};
// `check-oauth` 가 보는 그 칸도 둔다 — 없으면 거기서 터진다
가짜.defaults = { adapter: null };

Module.prototype.require = function (name) {
  if (name === 'axios') return 가짜;
  return 원래.apply(this, arguments);
};
