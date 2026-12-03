// ── 글에서 **창을 잘라내는 한 벌** ── (2026-12-03 · 정석 · 근호가 류를 전수로 셌다)
//
// 자들이 소스 글에서 한 토막을 떼어 볼 때 이렇게 적어 왔다 —
//
//     const 창 = src.slice(src.indexOf("router.post('/login'"), src.indexOf("…'/refresh'"));
//
// ★ **`indexOf` 가 못 찾으면 `-1` 이다.** 그걸 그대로 `slice` 에 먹이면
// `slice(-1, …)` 이 **맨 끝 한 글자**가 되고, 그 1글자 창에 `.test()` 를 하면
// **조용히 `false`** 가 된다 — 즉 **거짓 FAIL** 이다. 「코드가 틀렸다」가 아니라
// 「자가 과녁을 잃었다」인데 화면에는 똑같이 빨갛게 보인다.
//
// 12/3 에 비밀번호 견주기를 **한 벌로 묶는 고침 하나**가 이 꼴을 자 **넷**에서
// 동시에 드러냈다 — `check-sociallink`(소셜 가입이 막힌 것처럼 보였다) ·
// `check-lockpair` · `check-security` · `check-signup`. 넷 다 **앱은 멀쩡했다.**
// 근호가 전수로 세어 **같은 꼴 38곳**(자 37 · 앱 1)을 확정했다.
//
// ── 왜 지킴을 서른여덟 번 넣지 않는가 ──
//
// 그러면 **새 자를 쓰는 사람이 그것을 기억해야 하는 구조**로 돌아간다 — 10/27 에
// `_tmpdb.cjs` 머리글에 적어둔 그 말이고, 실제로 그때 사진 쪽에서 잊었다.
// **한 자리에 두면 서른아홉 번째가 생겨도 지킴이 공짜로 따라온다.**
'use strict';

/**
 * 글에서 `시작글자`부터 `끝글자` 앞까지를 떼어 준다.
 *
 * ★ **못 찾으면 `null` 이다** — 빈 글자(`''`)를 주지 않는다. 빈 글자는
 * `.test()` 에서 조용히 `false` 가 되어 **`-1` 과 똑같은 거짓 FAIL** 을 낸다.
 * `null` 은 부르는 쪽이 **반드시 보고 가르게** 만든다.
 *
 * @param {string} 글          볼 글 전체
 * @param {string|RegExp} 시작글자  창의 머리 (없으면 글 맨 앞부터)
 * @param {string|RegExp} 끝글자    창의 꼬리 (없으면 글 끝까지)
 * @param {{부터?:number}} 옵션     `부터` 가 있으면 그 자리부터 찾는다
 * @returns {{글:string, 시작:number, 끝:number}|null}
 */
function 창(글, 시작글자, 끝글자, 옵션 = {}) {
  if (typeof 글 !== 'string' || !글) return null;
  const 부터 = Number.isInteger(옵션.부터) && 옵션.부터 >= 0 ? 옵션.부터 : 0;
  const 찾기 = (바늘, 어디부터) => {
    if (바늘 == null) return -2;                     // 안 준 것 — 끝까지/맨 앞부터
    if (바늘 instanceof RegExp) {
      const 꼬리 = 글.slice(어디부터);
      const m = 꼬리.search(바늘);
      return m < 0 ? -1 : 어디부터 + m;
    }
    return 글.indexOf(String(바늘), 어디부터);
  };
  const 시작 = 찾기(시작글자, 부터);
  if (시작 === -1) return null;                      // ★ 머리를 못 찾았다
  const 머리 = 시작 === -2 ? 부터 : 시작;
  const 끝 = 찾기(끝글자, 머리 + 1);
  if (끝 === -1) return null;                        // ★ 꼬리를 못 찾았다
  const 꼬리 = 끝 === -2 ? 글.length : 끝;
  if (꼬리 < 머리) return null;                      // 꼬리가 머리 앞 — 창이 뒤집혔다
  return { 글: 글.slice(머리, 꼬리), 시작: 머리, 끝: 꼬리 };
}

/**
 * `창()` 을 부르고 **못 찾으면 그 자리에서 판에 FAIL 을 올린다.**
 *
 * 부르는 쪽이 `null` 을 **잊지 않게** 하는 손이다 — 잊으면 다시 조용해진다.
 *
 * @param {(이름:string, 얻은것:any, 바란것:any)=>void} ok  그 자의 판정 손
 * @param {string} 이름   판에 적을 이름
 * @returns {string} 창 글. 못 찾으면 **빈 글자**지만 **FAIL 이 이미 올라가 있다**
 */
function 창잡기(ok, 이름, 글, 시작글자, 끝글자, 옵션 = {}) {
  const r = 창(글, 시작글자, 끝글자, 옵션);
  ok(`창을 잡았다 — ${이름} (못 잡으면 아래는 통과가 아니다)`, r !== null, true);
  return r ? r.글 : '';
}

module.exports = { 창, 창잡기 };
