// **움직임을 줄여둔 사람에게 스르륵을 강제하지 않는다** (2026-12-04 · 맵시)
//
// 운영체제에서 「동작 줄이기」를 켜는 사람은 취향으로 켜는 것이 아니다 — 미끄러지는
// 화면에 **멀미가 난다**(전정기관 쪽). 우리 앱은 헬스장에서 세트 사이에 보는 것이라
// 그 사람이 가장 자주 보는 자리가 바로 **올려주는 스르륵**이다.
//
// ── ★ 왜 CSS 막으로는 안 되나 ──
//
// `styles/globals.css:872` 에 전역 막이 있다 —
// `animation-duration: .01ms !important` · `transition-duration: .01ms !important` ·
// **`scroll-behavior: auto !important`**. 그래서 보기에는 다 덮은 것 같다.
//
// 안 덮는다. `window.scrollTo({ behavior: 'smooth' })` 와
// `el.scrollIntoView({ behavior: 'smooth' })` 의 `behavior` 는 **인자로 준 값이라
// CSS 의 `scroll-behavior` 를 덮어쓴다.** `!important` 도 못 막는다 — 겨루는 자리가
// 아니기 때문이다. 막 안에 있는 것처럼 보이면서 **막 밖**이다.
//
// 그래서 **부르는 쪽이 매번 물어야 한다.** 11/20 에 `components/Layout.jsx` 에서
// 한 번, 그 뒤 `pages/SettingsPage.jsx` 와 `components/SessionFinish.jsx` 에서
// 또 한 번 — 같은 `matchMedia` 식을 **손으로 세 벌** 베꼈고, 나머지 **여덟 자리는
// 안 따라왔다.** 손으로 베끼는 것은 한 벌만 고쳐지는 길이다(`a085034` 와 같은 류).
// 그래서 여기 **한 벌**로 둔다.
//
// **판단만 여기 둔다** — 화면도 스크롤도 안 만진다. 그래야 `npm run check` 가
// 브라우저 없이 돌려볼 수 있다. 실제로 움직이는 두 손(`위로`·`끌어오기`)도 여기
// 두지만, 둘 다 **창이 없으면 아무 일도 안 하고 조용히 돌아온다.**

/** 운영체제가 「동작 줄이기」를 켜뒀다고 말하는 물음 */
export const STILL_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * 이 사람이 **멈춰 있길** 원하나.
 *
 * 창이 없거나(서버·자) `matchMedia` 가 없는 낡은 그릇이면 **false** 로 둔다 —
 * 모르는 것을 「줄여달라」로 읽으면 멀쩡한 사람의 화면에서 스르륵이 사라진다.
 *
 * @param {{ matchMedia?: (q: string) => { matches?: boolean } }} [win]
 *   잴 창. 안 주면 `window`. **자가 가짜 창을 넣어 볼 수 있게** 열어둔다
 * @returns {boolean}
 */
export function wantsStill(win = typeof window === 'undefined' ? undefined : window) {
  return Boolean(win?.matchMedia?.(STILL_QUERY)?.matches);
}

/**
 * 스크롤에 넘길 `behavior` 한 글자.
 *
 * ★ 이 자리에서 `'auto'` 는 「알아서 해라」가 아니라 **「바로 뛰어라」**다.
 *   스크롤 쪽 `behavior` 의 기본값이 `'auto'` = 즉시다.
 *
 * @param {boolean} [still] 안 주면 그 자리에서 창에 물어본다
 * @returns {'auto' | 'smooth'}
 */
export function scrollBehavior(still = wantsStill()) {
  return still ? 'auto' : 'smooth';
}

/**
 * 화면을 맨 위로. 움직임을 줄여둔 사람에게는 **바로** 올린다.
 *
 * ── ★ 왜 창을 첫 인자로 안 받나 ── (12/4 · 맵시)
 *
 * 처음엔 `위로(win)` 로 뒀다. 그러면 `onClick={위로}` 라고 쓰는 순간
 * **클릭 이벤트가 창 자리에 들어가** `event.scrollTo` 가 없으니 **조용히 돌아오고
 * 단추가 죽는다.** 내가 `components/Layout.jsx` 에 그 꼴을 실제로 한 번 넣었다.
 * 꾸러미로 받으면 이벤트가 들어와도 `opts.win` 이 없어 **창으로 되돌아간다** —
 * 잘못 써도 **일은 제대로 되는** 쪽으로 기울여 둔다.
 *
 *  {{ win?: Window }} [opts] 잴 창. 안 주면 `window`. 창이 없으면 조용히 돌아온다
 */
export function 위로(opts = {}) {
  const win = opts?.win ?? (typeof window === 'undefined' ? undefined : window);
  if (!win?.scrollTo) return;
  win.scrollTo({ top: 0, behavior: scrollBehavior(wantsStill(win)) });
}

/**
 * 그 자리를 화면에 끌어온다. 움직임을 줄여둔 사람에게는 **바로** 끌어온다.
 *
 * @param {Element | null | undefined} el 없으면 조용히 돌아온다 (`?.` 쓰는 자리를 덮는다)
 * @param {ScrollIntoViewOptions} [opts] `behavior` 는 여기서 정한다 — 넣어도 덮어쓴다
 */
export function 끌어오기(el, opts = {}) {
  if (!el?.scrollIntoView) return;
  el.scrollIntoView({ block: 'start', ...opts, behavior: scrollBehavior() });
}
