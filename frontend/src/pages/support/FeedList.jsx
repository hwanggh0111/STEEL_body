import { useState } from 'react';
import { onEnterSpace } from '../../data/pressKey';
import { fmtDate, useFeedDetails } from './feedData';
import FeedDetailBody from './FeedDetailBody';

// 한 줄씩 세운 목록. 세부 내용이 있는 줄만 눌러서 펼친다.
//
// 예전에는 목록 데이터(FEED)와 이 컴포넌트가 한 파일에 있었다. 그러면 개발 중에
// Fast Refresh 가 매번 포기하고 화면을 통째로 새로 그린다 — 한 파일이 컴포넌트만
// 내보내야 붙는 기능이다. 데이터는 feedData.js 로 뺐다.


// ── ★ **날짜를 이미 말하는 자리에서는 안 말한다** ── (2026-12-02 · 맵시)
//
// 두 줄 꼴로 돌린 **그날** 라이브 공지함에서 찾았다. `NoticeArchive` 는 줄을
// **날짜별로 묶고 묶음 머리에 그 날짜를 적는다**(`2026. 11. 30.`). 옛 한 줄 꼴에서는
// 줄의 날짜가 왼쪽 46px 칸에 작게 들어가 반복이 덜 거슬렸는데, **위 줄로 올리고 나니
// 묶음 머리 바로 아래에 같은 날짜가 또 선다** — 152줄 공지함에서 묶음마다 두 번이다.
//
// 그래서 날짜를 **부르는 쪽이 끄게** 한다. 끄면 위 줄에 칩 하나만 남아 빈 줄처럼
// 보이므로, 그때는 **칩을 제목 줄 앞에** 되돌려 한 줄로 둔다(날짜가 없으니 제목이
// 먹히는 폭은 칩 하나뿐이다 — 애초에 좁았던 까닭은 날짜 칸이었다).
export default function FeedList({ items, showDate = true }) {
  const [open, setOpen] = useState(null);
  // 본문은 **펼칠 때** 받는다 (2026-10-16). 묶음에는 목록만 실려 있다 —
  // 까닭과 잰 값은 `feedData.js` 머리글에 적어뒀다
  const { details, failed, retry } = useFeedDetails(open != null);

  if (!items.length) {
    return (
      <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '14px 0' }}>
        여기에 해당하는 것이 없습니다.
      </div>
    );
  }

  return items.map((c, i) => {
    const on = open === c.key;
    // 갈래 칩은 **한 번만 짓는다** — 날짜를 켠 자리에서는 위 줄에, 끈 자리(공지함)에서는
    // 제목 줄 앞에 선다. 두 곳에 같은 모양을 적으면 반드시 한쪽만 고쳐진다
    const 칩 = (
      <span style={{
        fontSize: 11, flexShrink: 0,
        color: c.notice ? 'var(--accent)' : 'var(--text-muted)',
        ...(c.notice ? {
          borderRadius: 'var(--radius)', padding: '1px 6px',
          border: '1px solid var(--accent)', background: 'var(--accent-dim)',
        } : null),
      }}>{c.label}{!c.notice && c.scope ? ` · ${c.scope}` : ''}</span>
    );
    return (
      <div key={c.key} style={{
        // 줄 사이를 가르는 선은 **칸 테두리보다 한 단 흐리다**(`--border-soft`) —
        // 줄이 여섯만 돼도 같은 색이면 선이 글보다 먼저 눈에 든다.
        // 마지막 줄은 안 긋는다: 그 선은 섹션 경계와 겹친다 (12/02 · 맵시)
        borderBottom: i === items.length - 1 ? 'none' : '1px solid var(--border-soft)',
      }}>
        <div
          role={c.hasDetail ? 'button' : undefined}
          tabIndex={c.hasDetail ? 0 : undefined}
          aria-expanded={c.hasDetail ? on : undefined}
          onClick={() => c.hasDetail && setOpen(on ? null : c.key)}
          onKeyDown={c.hasDetail ? onEnterSpace(() => { setOpen(on ? null : c.key); }) : undefined}
          style={{ padding: '12px 0', cursor: c.hasDetail ? 'pointer' : 'default' }}
        >
          {/* ── **한 줄을 두 줄로 돌렸다** ── (2026-12-02 · 맵시 · 주인 「살짝 깔끔하게」)
              날짜(46) · 갈래 칩 · 펼침표가 한 줄에 같이 서서 **제목에서 가로 110px
              쯤을 먹고 있었다.** 390 폰에서 제목이 두 줄로 내려앉고, 글자를 150% 로
              키우면 네 줄이 됐다 — 읽을 글이 가장 좁은 칸을 쓰고 있었던 것이다.
              날짜와 갈래를 **위 줄로 올리면 제목이 폭을 다 쓴다.** 줄 높이는 2px
              늘지만(여섯 줄이면 12px) 접힘이 줄어 **실제로는 짧아진다.**
              날짜 폭도 46px 로 박지 않는다 — 글자를 키우면 따라 자라야 한다 */}
          {/* 공지는 색을 준다 — 커밋에서 온 줄과 성격이 다르다.
              커밋 줄의 칩은 **테두리를 벗긴다**: 줄마다 상자가 둘(칩 + 펼침표)이면
              목록이 시끄럽다. 금테는 공지 한 갈래만 쓴다 */}
          {/* 날짜를 끈 자리(공지함)에서는 위 줄을 세우지 않는다 — 칩 하나만 남으면
              빈 줄처럼 보인다. 그때 칩은 아래 제목 줄 앞에 선다 */}
          {showDate && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
              <span style={{
                fontSize: 11, color: 'var(--text-muted)', letterSpacing: 0.3, flexShrink: 0,
              }}>{fmtDate(c.date)}</span>
              {칩}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
            {!showDate && 칩}
            <span style={{
              fontSize: 14, lineHeight: 1.6, fontWeight: 300, flex: 1,
              color: c.notice ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}>
              {/* 갈래(`scope`)는 위 줄의 칩에 붙었다 — 공지에는 `scope` 가 없다 */}
              {c.notice && c.scope && <span style={{ color: 'var(--text-muted)' }}>{c.scope} · </span>}
              {c.text}
            </span>
            {/* 세부 내용이 있는 줄만 열린다. 없으면 표시도 안 한다 */}
            {c.hasDetail && (
              <span style={{
                color: 'var(--text-muted)', fontSize: 14, flexShrink: 0,
                transform: on ? 'rotate(45deg)' : 'none', transition: 'transform 0.15s',
              }}>+</span>
            )}
          </div>
        </div>
        {on && (
          <div style={{
            fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.85,
            // 들여쓰기 58 은 **옛 한 줄 꼴의 날짜 칸 폭**이었다. 두 줄로 돌린 뒤에는
            // 기댈 칸이 없어 본문만 혼자 밀려 있었다 — 제목과 같은 선에서 시작한다
            whiteSpace: 'pre-wrap', padding: '2px 0 16px', maxWidth: 460,
          }}>
            {/* ── ★ **상태는 셋인데 분기가 둘이었다** ── (2026-11-09, 라이브 검사)

                「아직 안 온 것」과 「못 받은 것」은 가려놨는데, **셋째가 비어
                있었다** — **묶음은 왔는데 그 줄의 본문이 없는 것.** 그러면 파일은
                200 으로 받아졌으니 `failed` 가 거짓이고, 열쇠가 없으니
                `undefined` 라 `??` 가 폴백으로 넘기고, 실패가 아니니
                **「불러오는 중…」이 영영 돈다.** 바로 위 주석이 스스로 경계한
                그 상황이다 — 영영 도는 「불러오는 중」 앞에서 사람은 기다린다.

                11/09 에 라이브에서 공지 두 줄이 그랬다(본문 파일이 이레 묵어
                열쇠가 없었다 — 뿌리는 `feedData.js` 의 `DETAIL_URL` 에서 막았다).
                그래도 이 자리를 막는다: **데이터가 다시 어긋나는 날 같은 증상이
                재발**하고, 그때 사람이 보는 것은 이 글자다 */}
            <FeedDetailBody itemKey={c.key} details={details} failed={failed} retry={retry} />
          </div>
        )}
      </div>
    );
  });
}
