// ── 비밀번호 해시 — **한 벌로 묶은 자리** ── (2026-12-03 · 정석 · 벼림이 재서 넘겼다)
//
// 여태 해시를 만지는 자리가 **일곱**이었고 각각 `bcrypt.` 를 직접 불렀다. 거기에
// `hashed.startsWith('$2')` 안전장치가 **세 곳**에 글자로 박혀 있었다. 오늘 하루에
// 「두 벌로 적어서」 생긴 것이 넷이라 **한 자리로 모은다.**
//
// ── 왜 바꾸나 (벼림이 같은 기계에서 잰 수) ──
//
//     bcryptjs 바퀴 12 (옛것)   318ms · 이벤트 루프 최대 밀림 83ms
//     crypto.scrypt            39ms · 최대 밀림  5ms      ← 8배 빠르고 16배 덜 막는다
//     crypto.pbkdf2           137ms · 최대 밀림 12ms
//
// **로그인이 도는 동안 `/api/health` 가 1.9ms → 190ms(100배)** 였다. `bcryptjs` 는
// **순수 자바스크립트**라 `await` 로 불러도 루프를 민다 — `config/security.js:140~`
// 에 그 까닭이 이미 적혀 있었고, 「고칠 자리는 **손**이다」까지 적혀 있었다.
//
// 그 글은 네이티브 `bcrypt` 만 봤고 **`node-gyp` 가 Render 빌드를 깬다**는 까닭으로
// 출시 뒤로 밀려 있었다. `crypto.scrypt` 는 **node 기본 손**이라 꾸러미도 `node-gyp`
// 도 없고 **스레드풀에서 돈다** — **미룬 까닭 자체가 없어진다.**
//
// ── 옛 해시를 버리지 않는다 ──
//
// 이미 가입한 사람은 `$2…`(bcrypt) 를 들고 있고 **원문이 없으니 한 번에 못 바꾼다.**
// 그래서 **꼴을 보고 갈라** 견주고, **로그인이 성공한 그 자리에서 새 꼴로 다시
// 해시**한다(점진 이사). `bcryptjs` 꾸러미는 **옛 해시를 견주려고 남겨 둔다** —
// 지우면 기존 사용자가 **영영 못 들어온다.**
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../config/security');

// scrypt 깃발. `N·r·p` 를 **해시 글자 안에** 적어 둔다 — 나중에 올려도 옛 해시가 산다
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32, saltlen: 16 };
// `N*r*128` = 16MB 가 한 번에 쓰는 메모리다. 기본 `maxmem`(32MB) 안쪽이지만
// **적어 둔다** — `N` 을 올리면 이 수도 올려야 하고, 동시 로그인마다 따로 쓴다
const MAXMEM = 64 * 1024 * 1024;
const 앞머리 = '$scrypt$';

/** 저장된 해시의 꼴 — `'bcrypt'` · `'scrypt'` · `'모름'` */
function 꼴(해시) {
  if (typeof 해시 !== 'string' || !해시) return '모름';
  if (해시.startsWith('$2')) return 'bcrypt';
  if (해시.startsWith(앞머리)) return 'scrypt';
  return '모름';
}

/**
 * **쓸 수 있는 해시인가** — 여태 세 곳에 `startsWith('$2')` 로 박혀 있던 안전장치.
 * ★ 그 글자를 그대로 두면 **새 꼴을 거절해 가입이 500 으로 막힌다.**
 */
function 쓸만한가(해시) {
  const 이꼴 = 꼴(해시);
  if (이꼴 === 'bcrypt') return 해시.length >= 59;      // `$2b$12$` + 소금22 + 해시31
  if (이꼴 === 'scrypt') return 뜯기(해시) !== null;     // ★ 모양까지 본다 — 앞머리만 보면 망가진 것도 통과한다
  return false;
}

/** 새 비밀번호를 해시한다 — 언제나 **새 꼴(scrypt)** 로 짓는다 */
function 해시하기(원문) {
  return new Promise((resolve, reject) => {
    const 소금 = crypto.randomBytes(SCRYPT.saltlen);
    crypto.scrypt(원문, 소금, SCRYPT.keylen,
      { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: MAXMEM }, (e, 열쇠) => {
        if (e) return reject(e);
        resolve(앞머리 + `N=${SCRYPT.N},r=${SCRYPT.r},p=${SCRYPT.p}$`
          + 소금.toString('base64') + '$' + 열쇠.toString('base64'));
      });
  });
}

/** 저장된 scrypt 해시를 뜯는다. 모양이 틀리면 `null` — **던지지 않는다** */
function 뜯기(해시) {
  const 칸 = 해시.split('$');            // ['', 'scrypt', 'N=..,r=..,p=..', 소금, 열쇠]
  if (칸.length !== 5) return null;
  const 깃발 = {};
  for (const kv of 칸[2].split(',')) {
    const [k, v] = kv.split('=');
    if (!/^[Nrp]$/.test(k) || !/^[0-9]+$/.test(v || '')) return null;
    깃발[k] = Number(v);
  }
  if (!깃발.N || !깃발.r || !깃발.p) return null;
  try {
    const 소금 = Buffer.from(칸[3], 'base64');
    const 열쇠 = Buffer.from(칸[4], 'base64');
    if (!소금.length || !열쇠.length) return null;
    return { 깃발, 소금, 열쇠 };
  } catch { return null; }
}

/**
 * 원문과 저장된 해시를 견준다.
 * @returns `{맞나, 꼴, 다시해시할까}` — `다시해시할까` 가 참이면 **맞은 그 자리에서**
 *          새 꼴로 다시 해시해 저장한다(점진 이사). 틀린 쪽에서는 아무것도 안 한다
 */
async function 견주기(원문, 저장된) {
  const 이꼴 = 꼴(저장된);
  if (typeof 원문 !== 'string' || !원문 || 이꼴 === '모름') {
    return { 맞나: false, 꼴: 이꼴, 다시해시할까: false };
  }
  if (이꼴 === 'bcrypt') {
    const 맞나 = await bcrypt.compare(원문, 저장된);
    // ★ **맞았을 때만** 이사한다 — 틀린 쪽에서 다시 해시하면 비용만 두 배다
    return { 맞나, 꼴: 이꼴, 다시해시할까: 맞나 };
  }
  const 뜯은것 = 뜯기(저장된);
  if (!뜯은것) return { 맞나: false, 꼴: '모름', 다시해시할까: false };
  const { 깃발, 소금, 열쇠 } = 뜯은것;
  const 받은열쇠 = await new Promise((resolve) => {
    crypto.scrypt(원문, 소금, 열쇠.length,
      { N: 깃발.N, r: 깃발.r, p: 깃발.p, maxmem: MAXMEM }, (e, k) => resolve(e ? null : k));
  });
  if (!받은열쇠 || 받은열쇠.length !== 열쇠.length) {
    return { 맞나: false, 꼴: 이꼴, 다시해시할까: false };
  }
  // **글자로 견주지 않는다** — 길이가 같을 때만 쓰는 상수시간 견주기
  const 맞나 = crypto.timingSafeEqual(받은열쇠, 열쇠);
  // 깃발이 지금 선보다 낮으면(나중에 `N` 을 올린 날) 맞은 자리에서 올려 둔다
  const 낡음 = 깃발.N < SCRYPT.N || 깃발.r < SCRYPT.r || 깃발.p < SCRYPT.p;
  return { 맞나, 꼴: 이꼴, 다시해시할까: 맞나 && 낡음 };
}

module.exports = { 해시하기, 견주기, 꼴, 쓸만한가, SCRYPT, 앞머리, BCRYPT_ROUNDS };
