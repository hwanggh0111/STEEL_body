import { mergeServerPhotos } from '../data/photoMerge';
import { useRefreshTick } from '../store/refreshStore';
import { useState, useEffect, useRef } from 'react';
import { useInbodyStore } from '../store/inbodyStore';
import RadarChart from '../components/charts/Radar';
import { toast } from '../components/Toast';
import client from '../api/client';
import { readLS, saveLS, removeLS } from '../data/safeStorage';
import { PHOTO_MAX_BASE64, photoRejectMessage } from '../data/photoLimit';
import { COMPARE_PHOTOS_KEY } from '../data/localKeys';
import { shrinkImage } from '../data/shrinkImage';
import OverlayCamera from '../components/OverlayCamera';
// 사진 지우기는 **되돌릴 수 없다.** 한 번 묻는다 (2026-10-06 — 아래 `handleDelete`)
import { confirmDialog } from '../components/ConfirmModal';
import { pickReference } from '../data/overlayShot';
import { CHART } from '../data/chartColors';
import { orderPick, daysBetween, spanLabel, changes, diffLabel } from '../data/compare';
import { downloadable, dataUrlToBlob } from '../data/photoFile';
import { toFiles, shareFiles, shareSheetLikely } from '../data/sharePhotos';
import { mergeBeforeAfter } from '../data/mergeShots';
import { sessionEpoch, isSameSession } from '../store/session';

// ─────────────────────────────────────────────────────────────
// 비교 — 2026-09-02 에 다시 짰다.
//
// 이 화면은 **앱이 틀린 말을 하는 유일한 자리**였다.
//
//   · 「종합 평가」가 몸에 등급을 매겼다. 8/25 에 「등급을 안 매긴다」고 정했고 바로 위
//     표는 방향만 칠하는데, 그 아래 카드는 **체중 증가를 주황(주의) · 체지방 증가를
//     빨강(위험)**으로 칠했다. 벌크업 중인 사람에게 「체중 2kg 증가」를 경고로 줬다.
//     한 화면이 두 말을 했다 → **걷어냈다.** 무엇이 어느 쪽으로 갔는지만 적는다
//   · 과거와 현재를 **거꾸로 고를 수 있었다.** 칸 둘이 서로를 안 봐서, 5kg 뺀 사람의
//     화면에 「체중 5kg 증가」가 떴다 → 고르면 **알아서 앞뒤를 맞춘다**(`orderPick`)
//   · **같은 다섯 숫자를 세 번 그렸다** — 표 · 묶음 막대 · 오각형. 그중 **막대**가
//     체중(73) · 골격근(33) · 체지방(16) · BMI(23.5) · 체수분(41)을 **0부터 시작하는
//     한 눈금**에 세웠다. 0부터 시작하는 공통 축은 **같은 단위끼리일 때만** 맞다 —
//     73 짜리 눈금에서 체지방 1.5% 변화는 픽셀 두어 개다. **사람이 보러 온 바로 그
//     변화를 그림이 뭉갰다** → 막대를 뺐다.
//     오각형은 **축마다 눈금이 따로**고 그 사실을 그림에 적어둔다 — 이 화면이 보려는
//     「두 시점의 차이」에 맞는 그림이라 남겼다. 이름만 고쳤다: 「밸런스 비교」는
//     균형을 재는 그림이라는 뜻인데 그런 그림이 아니다
//   · **얼마 만에 달라졌는지가 아무 데도 없었다.** 3kg 을 2주에 뺀 것과 반년에 뺀 것은
//     다른 이야기다 → 고른 두 날짜 사이를 적는다
//   · 사진과 숫자가 서로 몰랐다. 사진은 전 · 후 한 장씩 고정이고 숫자는 날짜를 고른다 →
//     사진에 **언제 올린 것인지**를 적는다. 날짜를 지어내지 않고, 다른 것은 다르다고 적는다
//
// 덩어리 다섯(사진 · 상세 · 종합 평가 · 과거vs현재 · 밸런스)을 **셋**으로 줄였다 —
// 언제와 언제를 고른다 → 사진 → 얼마나 달라졌나(표 + 오각형).
// ─────────────────────────────────────────────────────────────

const PHOTO_KEY = COMPARE_PHOTOS_KEY;

function loadPhotos() {
  try { return JSON.parse(readLS(PHOTO_KEY)) || {}; } catch { return {}; }
}
// ── 기기에 담아두는 사본이 **조용히 못 담길 수 있다** ── (2026-10-05)
//
// 사진은 base64 로 들고 있고 서버가 **장당 2MB** 까지 받는다. 칸은 셋
// (profile · before · after)이니 다 채우면 6MB 다. 그런데 **안드로이드 웹뷰와
// 사파리의 localStorage 한도는 보통 5MB** 다 — 크게 찍는 사람은 넘는다.
//
// `saveLS` 는 터지지 않고 `false` 를 준다(8월에 그렇게 고쳤다). 그런데 여기서
// 그 값을 **안 보고 있었다.** 그래서 못 담겨도 아무 말이 없었고, 원본은 서버에
// 있으니 기록이 날아가지는 않았지만 **매번 서버에서 다시 받게** 됐다 — 느려지기만
// 하고 까닭은 안 보인다.
//
// 더 나쁜 자리가 하나 더 있었다. 못 담으면 **옛 사본이 그대로 남는다** —
// 다음에 들어오면 서버 답이 오기 전까지 **바꾸기 전 사진**이 떠 있다.
// 그래서 못 담으면 **그 자리를 비운다.** 비어 있으면 화면은 서버를 기다린다.
function savePhotos(photos) {
  if (saveLS(PHOTO_KEY, JSON.stringify(photos))) return true;
  // 자리가 모자란다. 옛 사본을 남기면 바꾸기 전 사진을 보여주게 된다
  removeLS(PHOTO_KEY);
  return false;
}

/** '2026-06-14T…' → '6월 14일'. 못 읽으면 빈 문자열 (화면은 그 줄을 안 그린다) */
function shortDay(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// 늘고 줆에 **좋고 나쁨을 매기지 않는다. 방향만** 색으로 나눈다.
//
// 예전에는 항목마다 `reverse` 를 줘서 좋은 쪽 초록 · 나쁜 쪽 빨강으로 칠했다.
// 그런데 체중은 `reverse={false}` 였다 — 체중이 늘면 초록, 줄면 빨강이라는 뜻이다.
// 빼려고 오신 분에게는 정확히 거꾸로 말하고 있었다.
const dirColor = (dir) =>
  dir > 0 ? 'var(--accent)' : dir < 0 ? 'var(--info)' : 'var(--text-muted)';

function ChangeRow({ c }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '11px 0', borderBottom: '1px solid var(--border)', gap: 10,
    }}>
      <span style={{ fontSize: 13, color: 'var(--text-secondary)', flexShrink: 0 }}>{c.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{c.before}{c.unit}</span>
        <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>&#8594;</span>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{c.after}{c.unit}</span>
        <span style={{
          fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 14, letterSpacing: 1,
          color: dirColor(c.dir), minWidth: 58, textAlign: 'right', flexShrink: 0,
        }}>{diffLabel(c)}</span>
      </div>
    </div>
  );
}

function PhotoUpload({ label, photoKey, photos, takenAt, applyPhotos, setPhotoAt, touch }) {
  const inputRef = useRef(null);
  const [camOpen, setCamOpen] = useState(false);
  const photo = photos[photoKey] || null;
  const accentBorder = photoKey === 'after';

  // **겹칠 지난 사진.** 「나중」을 찍을 때는 「과거」 위에 맞춰야 둘이 같은 각도가 된다
  const reference = pickReference(photos, photoKey);

  // 고른 사진이든 찍은 사진이든 **저장하는 길은 하나다.** 두 벌로 두면 한쪽만
  // 고치는 날이 오고, 그러면 같은 사진이 경로에 따라 다르게 저장된다
  const commit = (data, shrunk, unreadable) => {
    // ★ **못 읽은 것은 크기와 상관없이 거절한다** (2026-11-20 · 정석 1차 · `Layout` 과
    // 같은 자리). 아침에 고친 것은 **말**이었고 판단은 **크기 하나**에 매여 있었다 —
    // 못 읽은 사진이 한도 아래면 그냥 담겼고, 담긴 뒤에는 **아무도 그것을 볼 수 없다**
    if (unreadable || typeof data !== 'string' || data.length > PHOTO_MAX_BASE64) {
      // 까닭이 둘이다 — 진짜 크거나 **우리가 못 읽은 것**이다. 말은 한 자리에서
      // 만든다(`photoRejectMessage`) — 베껴 적으면 한쪽만 고치는 날이 온다 (11/20)
      toast(photoRejectMessage({ unreadable }));
      return;
    }
    // **지금 판 위에 얹는다** (2026-11-23). 여태 이 칸이 받은 `photos` 에 얹었는데,
    // 줄이는 동안(`shrinkImage`) 그 값은 이미 늙는다 — BEFORE 를 올리고 바로 AFTER 를
    // 올리면 뒤 것이 앞 것을 화면과 기기에서 지웠다(서버에는 둘 다 있다)
    // 기기에 담는 데 실패하면(자리 모자람) 서버에는 그대로 올라간다 —
    // 사라지지는 않지만 **신호가 없을 때 안 보인다.** 그 한 가지만 말해준다
    touch(photoKey);                        // **내 손이 닿았다** — 늦은 답이 덮지 못하게
    const cached = applyPhotos((prev) => ({ ...prev, [photoKey]: data }));
    // 올린 날도 같이 바꾼다 — 안 바꾸면 새 사진에 옛 날짜(「3월 1일에 올림」)가 붙고
    // 지우기 확인과 공유 카드까지 그 날짜를 말한다
    setPhotoAt((p) => ({ ...p, [photoKey]: new Date().toISOString() }));
    // 서버 저장 실패를 삼키고 '사진 저장!' 을 띄우고 있었다.
    // 이 기기 localStorage 에만 남으므로 기기를 바꾸면 사진이 사라지는데,
    // 사용자는 저장된 줄 안다. 어디에 저장됐는지를 그대로 말한다
    client.post('/photos', { type: photoKey, data })
      .then(() => toast(
        cached
          ? (shrunk ? '사진 저장! (올리기 좋게 줄였어요)' : '사진 저장!')
          : '사진 저장! (기기에는 다 못 담았어요 — 신호가 없을 땐 안 보입니다)',
      ))
      // **「이 기기에만 저장됐다」고 하지 않는다** (2026-11-23). 다음에 열면 화면이
      // 서버에 있는 것으로 갈아끼우므로 그 사진은 사라진다 — 지금 다시 올려야 한다
      .catch(() => toast('서버에 못 올렸어요 — 다시 올려주세요 (지금 나가면 이 사진은 사라집니다)', 'error'));
  };

  // 폰에서 고른 사진은 대개 3~8MB 다. 거절하지 않고 줄여서 올린다
  // (shrinkImage 주석 참고)
  const handleUpload = async (e) => {
    const file = e.target.files[0];
    // 같은 사진을 다시 고를 수 있어야 한다 — 값을 안 비우면 두 번째부터 아무 일도 안 난다
    e.target.value = '';
    if (!file) return;
    try {
      const { data, shrunk, unreadable } = await shrinkImage(file);
      commit(data, shrunk, unreadable);
    } catch {
      toast('사진을 읽지 못했어요', 'error');
    }
  };

  // ── 한 번 묻는다 ── (2026-10-06)
  //
  // 여태 **✕ 한 번에 바로 지웠다.** 그런데 이 앱은 **인바디 한 줄**을 지울 때도
  // 묻는다(`InbodyCard`) — 덜 아까운 것은 묻고 **더 아까운 것은 안 묻고** 있었다.
  //
  // 전·후 사진은 **반년을 모은 것**이고 되돌릴 길이 없다. 이 파일에도 그 값이
  // 적혀 있다 — 「계정을 지우면 30일 뒤에 사라지는 것들이다」, 「사진만 길이
  // 없었다」(그래서 내려받기를 붙였다). 그만큼 아끼는 것이 확인 한 번 없이 사라졌다.
  //
  // **언제 올린 사진인지 물음에 넣는다.** 전·후 두 칸이 나란히 있어서 ✕ 를 잘못
  // 누르기 쉽다 — 「전 사진을 지울까요」보다 **「6월 2일에 올린 전 사진」**이
  // 자기가 무엇을 지우는지 알려준다.
  const handleDelete = async () => {
    const when = takenAt ? `${shortDay(takenAt)}에 올린 ` : '';
    const yes = await confirmDialog(
      `${when}${label} 사진을 지웁니다.\n\n되돌릴 수 없어요 — 같은 사진이 기기에 남아 있지 않으면 다시 올릴 수 없습니다.`,
      { title: `${label} 사진을 지울까요`, confirmText: '지웁니다', danger: true },
    );
    if (!yes) return;

    touch(photoKey);                        // 지운 것도 손이다 (늦은 답이 되살리지 못하게)
    applyPhotos((prev) => {
      const updated = { ...prev };
      delete updated[photoKey];
      return updated;
    });
    setPhotoAt((p) => { const n = { ...p }; delete n[photoKey]; return n; });
    // 올릴 때는 「이 기기에만 저장됐어요」라고 정직하게 말하면서, 지울 때는
    // 서버 실패를 삼키고 「삭제!」만 띄우고 있었다. 서버에 남아 있으면
    // **다음에 열 때 사진이 되살아난다** — 지운 줄 알았는데 그대로다
    client.delete(`/photos/${photoKey}`)
      .then(() => toast('사진 삭제!'))
      .catch(() => toast('이 기기에서만 지워졌어요 — 다시 열면 되살아납니다', 'error'));
  };

  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{
        fontFamily: "'Bebas Neue', 'BI Sans KR', sans-serif", fontSize: 13, letterSpacing: 1.5,
        color: accentBorder ? 'var(--accent)' : 'var(--text-muted)',
        marginBottom: 4, textAlign: 'center',
      }}>{label}</div>
      {/* **언제 올린 사진인지 적는다.** 사진에는 날짜가 없어서, 반년 전 사진을 놓고
          「많이 달라졌다」고 보게 된다. 서버가 주는 `updated_at` 을 그대로 쓴다 */}
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginBottom: 6, minHeight: 16 }}>
        {photo ? (takenAt ? `${shortDay(takenAt)}에 올림` : '올린 날짜 모름') : ''}
      </div>
      {photo ? (
        <div style={{ position: 'relative' }}>
          <img
            src={photo}
            alt={label}
            /* 3:4 사진 **둘**이 나란히 선다 — 풀어 그리는 것을 다른 실로 옮긴다
               (2026-11-30 · 맵시) */
            decoding="async"
            style={{
              width: '100%', aspectRatio: '3/4', objectFit: 'cover',
              borderRadius: 'var(--radius)',
              border: `1px solid ${accentBorder ? 'var(--accent)' : 'var(--border)'}`,
            }}
          />
          {/* 사진 위에 **떠 있는** ✕ 라 옆에 누를 것이 없다 — 그래서 여기만 보이는 꼴은 작게
              두고 닿는 자리만 `tap-box` 로 넓힌다. 줄 안의 ✕ 처럼 제 폭을 44 로 키우면 사진
              모서리를 그만큼 가린다 (11/25 · 맵시 · 근호 잔말) */}
          <button
            className="delete-btn tap-box"
            onClick={handleDelete}
            aria-label={`${label} 사진 지우기`}
            style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.7)', borderRadius: 'var(--radius)', padding: '2px 6px' }}
          >&#10005;</button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
          style={{
            width: '100%', aspectRatio: '3/4',
            background: 'var(--bg-tertiary)',
            border: `1px dashed ${accentBorder ? 'var(--accent)' : 'var(--border)'}`,
            borderRadius: 'var(--radius)',
            display: 'flex', flexDirection: 'column',
            justifyContent: 'center', alignItems: 'center', cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: 28, color: 'var(--text-muted)', marginBottom: 4 }}>+</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>사진 추가</div>
        </div>
      )}
      {/* 찍는 길과 고르는 길. **겹쳐 찍기가 먼저다** — 겹칠 사진이 있으면
          그쪽이 훨씬 쓸모 있고, 없어도 이번 것이 다음번의 기준이 된다 */}
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <button
          className="btn-secondary"
          style={{ flex: 1, padding: '9px 0', fontSize: 12 }}
          onClick={() => setCamOpen(true)}
        >겹쳐 찍기</button>
        <button
          className="btn-secondary"
          style={{ flex: 1, padding: '9px 0', fontSize: 12 }}
          onClick={() => inputRef.current?.click()}
        >{photo ? '다시 고르기' : '사진 고르기'}</button>
      </div>

      <input ref={inputRef} type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} />

      {camOpen && (
        <OverlayCamera
          reference={reference?.data || null}
          label={reference
            ? `${reference.from === 'before' ? '과거' : '나중'} 사진에 맞춰서`
            : '겹칠 사진이 아직 없어요'}
          onShot={(data) => {
            setCamOpen(false);
            // 찍은 것은 이미 1280px · JPEG 이라 더 줄일 것이 없다
            commit(data, false);
          }}
          onClose={() => setCamOpen(false)}
        />
      )}
    </div>
  );
}

// 인바디를 두 번 넣기 전에는 그래프에 그릴 것이 없다. 예시로 그리되
// **그것이 내 숫자가 아니라는 것을 그래프 위에 먼저** 적는다 (아래에 작게 적으면
// 다 보고 나서야 남의 숫자였다는 것을 알게 된다)
const SAMPLE_BEFORE = { date: '2026-06-10', weight: 78, fat_pct: 22, muscle_kg: 30, bmi: 25.1, water_l: 38 };
const SAMPLE_AFTER = { date: '2026-09-02', weight: 73, fat_pct: 16, muscle_kg: 33, bmi: 23.5, water_l: 41 };

// `embedded` — 「몸」 화면 안에 들어가 있다 (5차 리모델링, 2026-09-04).
// 제목은 「몸」이 들고 있다. 아래의 「얼마나 달라졌나」는 **그대로 둔다** —
// 그건 이 화면의 제목이 아니라 그 덩어리의 이름이다
export default function ComparePage({ embedded = false }) {
  const { records, loading, failed, fetchAll } = useInbodyStore();
  const [beforeIdx, setBeforeIdx] = useState(null);
  const [afterIdx, setAfterIdx] = useState(null);
  // **함수를 넘긴다** (2026-10-21에 고쳤다). `useState(loadPhotos())` 는 괄호를
  // 여기서 바로 풀어서, 처음 한 번만 쓰이는 값인데 **렌더마다 다시 센다** —
  // 이 자리가 세는 것은 `localStorage` 에서 읽은 사진 둘의 base64(최대 4MB)를
  // `JSON.parse` 하는 일이다. 날짜를 고르거나 사진을 올릴 때마다 그 일이 한 번씩
  // 더 일어나고 있었다. 홈트의 회복 이력은 `useState(loadRecoverLog)` 로
  // 제대로 넘기고 있었다 — **둘 중 하나만 달랐다**
  const [photos, setPhotos] = useState(loadPhotos);
  const [photoAt, setPhotoAt] = useState({});

  // ── **그리는 함수 안에서 기기에 담지 않는다** ── (2026-11-24)
  //
  // 11/23 에 「지금 판 위에 얹는다」를 `setPhotos((prev) => { … savePhotos(…) … })` 로
  // 고쳤다. 늙은 값에 얹던 것은 그것으로 닫혔는데, **담는 일이 그리는 함수 안으로
  // 들어갔다.** 그 함수는 React 가 **순수한 것으로 보고 한 번 더 부를 수 있다** —
  // 담기는 것이 base64 사진 둘(최대 4MB)이고, 담긴 결과(`cached`)를 **부른 쪽이 그
  // 자리에서 알 수 없어** 「기기에는 다 못 담았어요」가 앞 판을 보고 말했다.
  //
  // 최신 판을 **ref 로 들고**, 얹는 것은 보통 함수에서 한다 — 늙지도 않고, 두 번
  // 담지도 않고, 담긴 결과를 그 자리에서 돌려준다
  const photosRef = useRef(photos);
  // ── ★ **새로고침의 늦은 답이 방금 올린 사진을 덮었다** ── (2026-11-26 · 정석, 근호 11/25 의심 목록)
  //
  // 머리의 새로고침을 누르면 `GET /photos` 가 날아간다. 그 답이 오기 **전에** 사진을
  // 올리면(또는 지우면) — 돌아온 답은 **그 손을 모르는 옛 판**이고, 아래 effect 가
  // 그것으로 화면과 기기(`savePhotos`)를 통째로 갈아끼웠다. 올린 사진이 화면에서
  // 사라지고(서버에는 있다), **지운 사진은 되살아난다.** 몸 사진이라 특히 나쁘다.
  //
  // 사람 손이 **언제** 닿았는지 칸마다 적어둔다. 답을 받아 얹을 때, 그 요청이
  // **떠난 뒤에 손이 닿은 칸**은 서버 값으로 덮지 않는다 — 그 칸의 진실은 아직
  // 날아가고 있는 내 POST 쪽이다(`store/session.js` 의 「나간 뒤에 온 답」과 같은 결)
  const touchedAt = useRef({});
  // 올린 날도 **지금 판**을 들고 있어야 한다 (늦은 답이 날짜만 옛것으로 돌리지 않게)
  const photoAtRef = useRef({});
  const applyPhotos = (고치기) => {
    const next = 고치기(photosRef.current);
    photosRef.current = next;
    setPhotos(next);
    return savePhotos(next);
  };
  /** 올린 날을 고치면서 **ref 도 같이** 맞춘다 (자식이 부르는 손) */
  const applyPhotoAt = (고치기) => {
    setPhotoAt((prev) => {
      const next = 고치기(prev);
      photoAtRef.current = next;
      return next;
    });
  };
  /** 그 칸에 사람 손이 닿았다고 적는다 (올리기 · 지우기) */
  const touch = (key) => { touchedAt.current[key] = Date.now(); };

  // 머리의 새로고침이 올리는 값. deps 에 넣는 것만으로 다시 받는다
  const refreshTick = useRefreshTick();

  useEffect(() => { fetchAll(); }, []);

  useEffect(() => {
    // **서버가 답했으면 서버가 진실이다** — 「한 장도 없다」는 답도 답이다.
    //
    // 예전에는 사진이 하나라도 있을 때만 맞췄다. 그래서 다른 기기에서 전 · 후를 둘 다
    // 지우면, 이쪽은 브라우저에 남은 옛 사진을 **계속 띄웠다.** 지운 줄 아는데 그대로
    // 보이는 것은 몸 사진에서 특히 나쁘다.
    //
    // 못 불러왔을 때(catch)만 있던 것을 지킨다 — 인터넷이 끊긴 것과 지운 것은 다르다
    // **전·후 두 장만 받는다** (2026-11-02). 여태 셋을 다 받아 프로필을 버렸다 —
    // 재보니 900KB 중 **300KB** 가 그것이다(`npm run http`). 10/05 에 껍데기는
    // `?type=profile` 로 고쳤는데 이 화면이 그 자리에 없었다
    // ── 받는 중에 나갔으면 **담지 않는다** ── (2026-11-04)
    //
    // 아래 `savePhotos` 가 **기기에 담는다**(`COMPARE_PHOTOS_KEY`). 로그아웃이 지운
    // 그 자리에 **앞 사람 몸 사진**이 다시 적히고, 다음 사람이 이 화면을 열면
    // 서버 답이 오기 전까지 그것이 떠 있다. 몸 사진이라 특히 나쁘다
    const mine = sessionEpoch();
    const 떠난때 = Date.now();
    client.get('/photos', { params: { type: 'before,after' } }).then(({ data }) => {
      if (!isSameSession(mine)) return;
      if (!Array.isArray(data)) return;
      const before = data.find(p => p.type === 'before');
      const after = data.find(p => p.type === 'after');
      const serverPhotos = {};
      const at = {};
      if (before) { serverPhotos.before = before.data; at.before = before.updated_at || before.created_at; }
      if (after) { serverPhotos.after = after.data; at.after = after.updated_at || after.created_at; }
      // **이 요청이 떠난 뒤에 손이 닿은 칸은 지킨다** — 가르는 자는
      // `data/photoMerge.js` 한 곳이고, 그 자리에 까닭과 「같은 밀리초는 지키는 쪽」
      // 까지 적어뒀다. `npm run check` 가 올리는 중 · 지우는 중을 먹여 값으로 본다
      const 얹음 = mergeServerPhotos({
        server: serverPhotos, serverAt: at,
        local: photosRef.current, localAt: photoAtRef.current,
        touchedAt: touchedAt.current, sentAt: 떠난때,
      });
      photosRef.current = 얹음.photos;        // 들고 있는 판도 같이 맞춘다
      setPhotos(얹음.photos);
      setPhotoAt(얹음.at);
      photoAtRef.current = 얹음.at;
      savePhotos(얹음.photos);
    }).catch(() => {});
  // 머리의 새로고침 — 다른 기기에서 올린 사진이 여기서 보여야 한다
  }, [refreshTick]);

  // 처음 그릴 때 **맨 처음 것과 맨 나중 것**을 견주게 놓아준다.
  //
  // ── 사람이 고른 것을 새로고침이 지우지 않는다 ── (2026-09-18 리뷰에서 잡았다)
  //
  // 여태 `[records]` 로 걸려 있었다. 목록이 mount 때 한 번만 바뀔 때는 같은 뜻이었는데,
  // 머리에 새로고침 단추가 생기고 나서는 **보고 있는 동안에도 `records` 가 새 것으로
  // 바뀐다**(`fetchAll(true)`). 그러면 5월과 8월을 견주려고 골라둔 것이 새로고침 한 번에
  // 맨 처음·맨 나중으로 돌아갔다 — 사람이 한 일을 우리가 지운 것이다.
  //
  // **줄 수가 달라졌을 때만** 다시 놓는다. 새 인바디가 들어오면(또는 지워지면)
  // 자리가 밀리므로 다시 놓는 것이 맞고, 같은 목록을 다시 받은 것은 아무 일도 아니다.
  const placedFor = useRef(null);
  useEffect(() => {
    if (records.length < 2) return;
    if (placedFor.current === records.length) return;
    placedFor.current = records.length;
    setBeforeIdx(records.length - 1);
    setAfterIdx(0);
  }, [records]);

  // ── 사진 챙겨가기 ── (2026-09-17)
  //
  // 운동 · 인바디 · 측정은 CSV 로 빼갈 수 있는데 **몸 사진만 길이 없었다.**
  // 계정을 지우면 30일 뒤에 사라진다 — 그 안에 못 가져가면 반년 모은 전·후가 그냥 없어진다.
  //
  // **여기 있는 두 장만이 아니라 서버에 있는 것을 전부** 챙긴다 (프로필도 내 사진이다).
  // 그래서 화면의 state 가 아니라 서버에 다시 묻는다 — 이 화면은 전·후만 들고 있다.
  const [saving, setSaving] = useState(false);

  const takePhotos = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await client.get('/photos');
      const files = downloadable(data);
      if (files.length === 0) { toast('내려받을 사진이 없어요'); return; }

      // ── 폰이면 공유 시트로 넘긴다 ── (2026-10-15)
      //
      // 아래 내려받기는 **폰에서 두 군데서 막힌다** — 앱 웹뷰는 `blob:` 내려받기를
      // 잡아줄 자리가 없어서 눌러도 아무 일이 안 나고, 폰 브라우저도 여러 장을
      // 연달아 받으면 둘째부터 막는다(그래서 아래에 「한 박자씩 띄운다」가 있다).
      //
      // 공유 시트는 그 둘을 다 지난다. 사진 앱에 담든 누구에게 보내든 폰이 묻는다.
      // **안 되는 기기에서는 그대로 내려받기로 간다** — PC 에는 공유 시트가 없다.
      const shareable = toFiles(files);
      const how = await shareFiles(shareable, {
        title: '내 기록 사진',
        text: `BLACK IRON — 사진 ${shareable.length}장`,
      });
      if (how === 'shared') { toast(`사진 ${shareable.length}장을 보냈어요`, 'success'); return; }
      // **닫은 것은 실패가 아니다.** 「못 보냈어요」를 띄우면 아무 일도 안 했는데
      // 고장난 것처럼 보인다. 조용히 둔다
      if (how === 'cancelled') return;
      // 'unsupported'(PC 등) · 'failed'(iOS 가 손짓 차례를 끊은 경우) → 내려받기로

      let done = 0;
      for (const f of files) {
        const blob = dataUrlToBlob(f.dataUrl);
        // 한 장이 망가졌다고 나머지까지 못 챙기면 안 된다 — 건너뛰고 센다
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name;
        // 문서에 안 붙인 링크는 눌러도 아무 일이 없는 브라우저가 있다.
        // 곧바로 revoke 하면 내려받기가 시작되기 전에 주소가 사라져 빈 파일이 된다
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        done += 1;
        // **한꺼번에 쏘면 브라우저가 둘째부터 막는다.** 한 박자씩 띄운다
        if (done < files.length) await new Promise((r) => setTimeout(r, 400));
      }
      toast(done > 0 ? `사진 ${done}장을 내려받았어요` : '사진을 읽지 못했어요', done > 0 ? 'success' : 'error');
    } catch {
      toast('사진을 내려받지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  // **고른 두 날짜를 늘 과거 → 현재로 바로잡는다.** 막지 않고 앞뒤를 맞춘다
  const picked = orderPick(beforeIdx, afterIdx);
  const hasData = records.length >= 2 && beforeIdx !== null && afterIdx !== null && !picked.same;
  const before = hasData ? records[picked.before] : null;
  const after = hasData ? records[picked.after] : null;

  const graphBefore = before || SAMPLE_BEFORE;
  const graphAfter = after || SAMPLE_AFTER;
  const isExample = !before || !after;
  // 같은 날을 두 번 고르면 견줄 것이 없다. 예시 숫자로 바꿔 그리면 「내 것」으로 읽는다
  const sameDay = records.length >= 2 && picked.same;
  const list = sameDay ? [] : changes(graphBefore, graphAfter);
  const days = daysBetween(graphBefore.date, graphAfter.date);

  // 그림에 적을 한 줄. **내 기록이고 체중이 달라졌을 때만** 적는다 —
  // 예시 숫자(`SAMPLE_*`)로 그려진 화면의 값을 남에게 보내는 그림에 박으면 거짓이 된다
  const weightChange = isExample || sameDay ? null : list.find((c) => c.key === 'weight');
  const shotCaption = weightChange && weightChange.dir !== 0
    ? `${spanLabel(days)} ${diffLabel(weightChange)}`
    : '';

  // ── 전·후를 한 장으로 보내기 ── (2026-10-15)
  //
  // **두 장은 한 장보다 약하다.** 따로 보내면 받는 사람 화면에서 차례가 섞이고
  // 어느 것이 과거인지 모른다. 나란히 놓여야 변한 것이 보인다.
  //
  // 여기서는 **서버에 묻지 않는다.** 사진이 이미 화면 state 에 있어서다 —
  // iOS 는 누른 손짓과 **같은 차례**에서 공유를 불러야 하는데, 중간에 서버를 다녀오면
  // 그 차례가 끊긴다(`sharePhotos` 머리글). 합치는 일은 캔버스에서 끝난다.
  const [sharingOne, setSharingOne] = useState(false);
  const shareOne = async () => {
    if (sharingOne) return;
    setSharingOne(true);
    try {
      const dataUrl = await mergeBeforeAfter({
        before: photos.before,
        after: photos.after,
        beforeAt: photoAt.before,
        afterAt: photoAt.after,
        // **몸무게를 함부로 안 적는다.** 남에게 보내는 그림이다 —
        // 고른 두 기록이 **내 것일 때만**(예시 숫자가 아닐 때) 그리고 체중이 실제로
        // 달라졌을 때만 한 줄 적는다. 예시로 그려진 숫자를 그림에 박으면 거짓이 된다
        caption: shotCaption,
      });
      if (!dataUrl) { toast('사진을 읽지 못했어요', 'error'); return; }

      const files = toFiles([{ type: 'compare', dataUrl, name: 'blackiron_전후.jpg' }]);
      const how = await shareFiles(files, { title: '전·후', text: 'BLACK IRON' });
      if (how === 'shared') return;                  // 보냈으면 조용히 둔다
      if (how === 'cancelled') return;               // 닫은 것은 실패가 아니다

      // 공유를 못 하는 기기(PC 등) — 한 장을 내려받게 해준다
      const blob = dataUrlToBlob(dataUrl);
      if (!blob) { toast('사진을 만들지 못했어요', 'error'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'blackiron_전후.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast('전·후 한 장을 내려받았어요', 'success');
    } catch {
      toast('사진을 만들지 못했어요', 'error');
    } finally {
      setSharingOne(false);
    }
  };


  // ── ★ **못 받은 것을 「아직 없다」로 말하지 않는다** ── (2026-11-13, 정석)
  //
  // 아래의 「기록이 둘보다 적다」 칸은 **예시 숫자**를 띄우고 「인바디를 두 번 이상
  // 넣으시면 실제 기록으로 바뀝니다」라고 말한다. 처음 오는 사람에게는 맞는 말이다.
  //
  // 그런데 이 화면은 `loading` 만 보고 있었다. **받다가 실패하면** `records` 가
  // 빈 채로 `loading` 이 꺼지므로, **인바디를 열 번 넣은 사람**이 신호가 나쁜 자리에서
  // 그 칸을 본다 — 제 기록 대신 **남의 것도 아닌 예시 숫자**를 보면서 「넣으시면
  // 실제 기록으로 바뀝니다」를 읽는다. 없는 것을 없다고 하는 것보다 나쁘다.
  //
  // `inbodyStore` 는 **이미 `failed` 를 들고 있다**(10/? 에 「조용히 삼키던」 것을
  // 고치면서 세웠다). 읽는 쪽이 `InbodyPage` 하나뿐이었다 — 11/11 에 `goalStore`
  // 에서 고친 그 자리의 **나머지**다.
  if (failed && records.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 28 }}>
        <div style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 6 }}>
          인바디 기록을 못 받아왔어요
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 14 }}>
          기록이 없는 것이 아니라 <b>받아오지 못한 것</b>이에요.
          신호를 확인하고 다시 받아보세요.
        </div>
        <button className="btn-primary" onClick={() => fetchAll(true)}>다시 받기</button>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
        <div style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
        로딩 중...
      </div>
    );
  }

  const selectRow = (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <label className="label" htmlFor="cmp-before">과거</label>
        <select
          id="cmp-before" className="input" value={beforeIdx ?? ''}
          onChange={(e) => setBeforeIdx(Number(e.target.value))}
        >
          {records.map((r, i) => (
            <option key={`b-${r.id}`} value={i}>{r.date} ({r.weight}kg)</option>
          ))}
        </select>
      </div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)', paddingBottom: 11, flexShrink: 0 }}>&#8594;</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <label className="label" htmlFor="cmp-after">현재</label>
        <select
          id="cmp-after" className="input" value={afterIdx ?? ''}
          onChange={(e) => setAfterIdx(Number(e.target.value))}
        >
          {records.map((r, i) => (
            <option key={`a-${r.id}`} value={i}>{r.date} ({r.weight}kg)</option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div>
      {!embedded && (
        <div className="section-title">
          <div className="accent-bar" />
          비교
        </div>
      )}

      {/* ── 1. 언제와 언제 ──
          예전에는 날짜 고르는 자리가 사진 **아래**에 있었다. 무엇과 무엇을 견주는지가
          화면 중간에서야 정해졌다. 먼저 고르고 그 아래를 다 그린다 */}
      {records.length >= 2 && (
        <div style={{ marginBottom: 16 }}>
          {selectRow}
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.7 }}>
            {picked.same
              ? '같은 날을 두 번 고르셨어요. 다른 날을 골라주세요.'
              : `${graphBefore.date} → ${graphAfter.date}${days != null ? ` · ${spanLabel(days)}` : ''}`}
            {/* 거꾸로 고른 것을 조용히 바꿔놓으면 사람은 자기가 잘못 본 줄 안다 */}
            {picked.swapped && !picked.same && (
              <span style={{ color: 'var(--accent)' }}> · 앞뒤를 바꿔 놓았어요</span>
            )}
          </div>
        </div>
      )}

      {records.length < 2 && (
        <div className="card" style={{ borderLeft: '3px solid var(--warning)', marginBottom: 16 }}>
          <div style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 4 }}>
            아래 숫자는 제 것이 아닙니다
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            인바디를 두 번 이상 넣으시면 실제 기록으로 바뀝니다.
            지금은 화면이 어떻게 보이는지만 보여드리는 예시입니다.
          </div>
        </div>
      )}

      {/* ── 2. 사진 ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <PhotoUpload label="BEFORE" photoKey="before" photos={photos} takenAt={photoAt.before} applyPhotos={applyPhotos} setPhotoAt={applyPhotoAt} touch={touch} />
        <PhotoUpload label="AFTER" photoKey="after" photos={photos} takenAt={photoAt.after} applyPhotos={applyPhotos} setPhotoAt={applyPhotoAt} touch={touch} />
      </div>
      {/* **사진은 위에서 고른 날짜를 따라가지 않는다.** 없는 날짜를 지어내지 않고
          다른 것은 다르다고 적는다 — 안 적으면 사람은 같은 날의 것으로 읽는다 */}
      {(photos.before || photos.after) && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          gap: 10, marginBottom: 20,
        }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, minWidth: 0 }}>
            사진은 마지막에 올린 두 장입니다 — 위에서 고른 날짜와는 별개예요.
          </div>
          {/* **내 것을 챙겨 나가는 길.** 운동 · 인바디 · 측정은 CSV 로 뺄 수 있는데
              사진만 길이 없었다. 계정을 지우면 30일 뒤에 사라지는 것들이다.
              프로필 사진까지 같이 내려온다 — 그것도 내 사진이다 */}
          <button
            onClick={takePhotos}
            disabled={saving}
            style={{
              flexShrink: 0, background: 'none', border: '1px solid var(--border)',
              color: saving ? 'var(--text-muted)' : 'var(--text-secondary)',
              padding: '7px 12px', fontSize: 11, borderRadius: 'var(--radius)',
              cursor: saving ? 'default' : 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
            }}
          >
            {saving ? '챙기는 중…' : '사진 챙겨가기'}
          </button>
        </div>
      )}

      {/* ── 전·후 한 장 보내기 ── (2026-10-15)
          **두 장이 다 있을 때만** 보인다 — 한 장으로는 견줄 것이 없고,
          「보내기」가 떠 있는데 보낼 것이 없으면 누른 사람이 당황한다.

          이 앱이 하려는 것은 「몸이 변하는 걸 눈으로 보여주는 것」인데 **보여줄
          상대에게 보낼 길이 없었다.** 위의 「챙겨가기」는 내 보관용이고(파일 N개),
          이건 **한 장으로 묶어 보내는** 길이다 — 받는 쪽에서 차례가 안 섞인다. */}
      {photos.before && photos.after && (
        <button
          onClick={shareOne}
          disabled={sharingOne}
          className="btn-secondary"
          style={{
            width: '100%', marginBottom: 20, fontFamily: 'inherit',
            cursor: sharingOne ? 'default' : 'pointer',
          }}
        >
          {sharingOne
            ? '한 장으로 만드는 중…'
            : (shareSheetLikely() ? '전·후 한 장으로 보내기' : '전·후 한 장으로 내려받기')}
        </button>
      )}
      {!photos.before && !photos.after && <div style={{ marginBottom: 20 }} />}

      {/* ── 3. 얼마나 달라졌나 ──
          예전에는 이 자리에 「상세 비교」 표와 「종합 평가」 카드가 따로 있었고,
          표는 판단을 안 하는데 카드는 등급을 매겼다. 한 덩어리로 합치고 등급을 걷었다 */}
      <div className="section-title">
        <div className="accent-bar" />
        {sameDay ? '얼마나 달라졌나' : isExample ? '이렇게 보입니다 (예시)' : '얼마나 달라졌나'}
      </div>

      {list.length > 0 ? (
        <div className="card" style={{ marginBottom: 10 }}>
          {!isExample && days != null && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
              {spanLabel(days)}
            </div>
          )}
          {list.map((c) => <ChangeRow key={c.key} c={c} />)}
          {/* **판단하지 않는다고 말한다.** 색만 다르게 칠해두면 사람은 그 색을
              점수로 읽는다 — 초록이 없어도 주황이 있으면 주의로 읽는다 */}
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10, lineHeight: 1.7 }}>
            늘고 줆에 좋고 나쁨을 매기지 않습니다. 무엇이 어느 쪽으로 갔는지만 적어요 —
            <span style={{ color: 'var(--accent)' }}> 늘어난 것</span>과
            <span style={{ color: 'var(--info)' }}> 줄어든 것</span>.
          </div>
        </div>
      ) : (
        <div className="card" style={{ marginBottom: 10, fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 16 }}>
          {sameDay
            ? '위에서 서로 다른 두 날을 골라주세요.'
            : '견줄 항목이 없어요. 인바디에 체중 말고 다른 값도 넣어보세요.'}
        </div>
      )}

      {/* 표는 얼마나 달라졌는지를 숫자로, 이 그림은 **어느 쪽으로 갔는지를 한눈에** 준다.
          축마다 눈금이 따로라(그 말이 그림에 적혀 있다) 단위가 달라도 서로 안 뭉갠다.
          **묶음 막대는 뺐다** — 0부터 시작하는 한 눈금에 체중(73)과 체지방(16)을 같이
          세워서, 사람이 보러 온 1.5% 변화가 픽셀 두어 개로 뭉개졌다.
          제목도 「밸런스 비교」에서 고쳤다 — 균형을 재는 그림이 아니다.

          **단위를 같이 넘긴다** (2026-11-05) — 위의 표는 「22%」라고 적는데 바로 밑의
          이 그림은 「22」라고만 적고 있었다. 체중(kg) · 체지방률(%) · 체수분(L) 이
          다 단위 없이 나란히 적히면 **다른 단위로 읽힌다** (체지방률 22 → 16 을
          kg 으로 읽으면 6kg 을 뺀 것이 된다) */}
      {list.length >= 3 && (
        <>
          <div className="section-title">
            <div className="accent-bar" />
            한눈에 — 두 시점의 차이
          </div>
          <div className="card" style={{ marginBottom: 20, padding: 12 }}>
            <RadarChart
              height={260}
              series={[
                { key: 'before', label: '과거', color: CHART.muted },
                { key: 'after', label: '현재', color: CHART.accent },
              ]}
              data={list.map((c) => ({ subject: c.label, unit: c.unit, before: c.before, after: c.after }))}
            />
          </div>
        </>
      )}
    </div>
  );
}
