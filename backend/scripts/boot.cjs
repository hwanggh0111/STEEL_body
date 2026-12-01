// 서버가 뜨는 데 얼마나 드나 — 재보는 자리 (2026-10-07).
//
//   npm run boot         다섯 번 띄워 가운뎃값
//   npm run boot -- 9    아홉 번
//
// **왜 이것만 따로 재나.** `npm run bench` 는 **돌고 있는 서버 안**에서 재는 자다 —
// 저장이 몇 ms 인가, 조회가 몇 ms 인가. 그런데 이 앱이 올라갈 **Render 무료 판은
// 15분 놀면 잠든다.** 다음 사람이 열면 프로세스가 **처음부터 다시 뜬다** —
// 하루에 몇 번씩이다. 그 값은 bench 가 재는 어느 줄에도 안 들어 있었다.
//
// **무엇을 재나** — 프로세스를 새로 띄워서 `/api/health` 가 **200 으로 답할 때까지**다.
// 「떴다」고 찍는 줄까지만 재면 안 된다. 그 줄 뒤에도 할 일이 남아 있을 수 있고,
// 사람이 겪는 것은 **답이 오는 때**다.
//
// **검사가 아니다.** 통과·실패가 없다 — 수를 적어두고 다음에 견준다.
// 그래서 `npm run check` 에 안 넣는다 (여러 번 띄우느라 오래 걸리고, 기계마다 다르다).
//
// **진짜 서버 자리(4000)를 안 건드린다.** 딴 번호로 띄우고 끝나면 죽인다.
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const PORT = 4321;
const RUNS = Math.max(1, Number(process.argv[2]) || 5);
const ROOT = path.join(__dirname, '..');

// ── ★ **깃발을 베끼지 않는다 — `render.yaml` 에서 읽는다** ── (2026-12-01 · 정석)
//
// 여태 `--max-old-space-size=256` 을 **글자로 박아** 띄우고, 바로 윗 주석에
// 「배포와 같은 깃발로 띄운다」고 적어뒀다. 11/30 에 라이브 뚜껑이 **320** 으로
// 올랐는데(`8438b76`) 이 자는 **256 으로 남았다.** 그 뒤로 이 자가 적은 「깨어나는
// 시간」은 **라이브가 아닌 서버의 값**이다 — 그리고 Render 무료는 15분 놀면 잠들어
// 다음 사람이 깨우니, 이 수가 **사람이 실제로 기다리는 그 값**이다.
//
// 자 `check-heapcap` 이 두 곳(`render.yaml` ↔ `package.json`)만 견뤄서 **셋째 자리인
// 여기**를 안 봤다. 수를 하나 더 베끼면 넷째가 온다 — 그래서 **베끼지 않고 읽는다.**
// 읽지 못하면 **멈춘다**(옛 수로 조용히 재는 것이 더 나쁘다).
const 배포깃발 = (() => {
  const yaml = fs.readFileSync(path.join(ROOT, '..', 'render.yaml'), 'utf8');
  // 주석에도 그 수가 적혀 있다 — `startCommand` 줄에서만 읽는다
  const 줄 = (/^\s*startCommand:\s*(.+)$/m.exec(yaml) || [])[1] || '';
  const 깃발 = 줄.match(/--[A-Za-z0-9-]+(?:=\S+)?/g) || [];
  if (!깃발.some((f) => f.startsWith('--max-old-space-size='))) {
    console.error('[boot] render.yaml 의 startCommand 에서 깃발을 못 읽었습니다 —'
      + ' 옛 수로 재면 라이브가 아닌 서버를 재게 됩니다. 멈춥니다.');
    process.exit(1);
  }
  return 깃발;
})();

// **`NODE_ENV` 도 라이브 쪽이 기본이다** (2026-12-01 · 정석).
//
// 안 세우면 `preCompressed`(`index.js:571`) 와 라우트 폴백의 압축 길이 통째로 꺼지고
// (`NODE_ENV !== 'production'` 이면 `return next()`), 정적 `Cache-Control` 도 갈린다.
// 뜨는 길은 그만큼 **덜 하고 끝난다** — 즉 라이브보다 **좋은 수**가 나온다.
// 밖에서 준 값은 그대로 쓴다(개발 조건으로도 볼 수 있어야 한다).
const 배포환경 = process.env.NODE_ENV || 'production';
// **진짜 DB 를 안 건드린다** (2026-10-07, 코드 검토에서 잡혔다).
//
// 처음에 `DB_FILE` 을 안 줬다. 그러면 띄운 서버가 `.env` 를 읽어서 **진짜
// `blackiron.json` 을 연다** — 다섯 번 띄우고 죽이는 동안 진짜 기록에 대고
// 열고 닫기를 다섯 번 한 셈이다. `DATABASE_URL` 이 있는 자리면 **진짜 DB** 다.
//
// 이 폴더의 다른 스크립트는 전부 임시 파일을 쓴다. 여기만 빠져 있었다.
const TMP = path.join(ROOT, '.boot.json');
const cleanTmp = () => {
  for (const f of [TMP, TMP.replace(/\.json$/, '.photos.json')]) {
    try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* 없으면 그만이다 */ }
  }
};
cleanTmp();

function once() {
  return new Promise((done) => {
    const t0 = Number(process.hrtime.bigint());
    // **배포와 같은 깃발로 띄운다** — 위에서 `render.yaml` 에서 읽은 그대로다
    const p = spawn(process.execPath, [...배포깃발, 'src/index.js'], {
        cwd: ROOT,
        // `DATABASE_URL` 도 지운다 — 있으면 `DB_FILE` 이 있어도 그쪽으로 간다
        env: {
          ...process.env, PORT: String(PORT), DB_FILE: TMP, DATABASE_URL: '',
          NODE_ENV: 배포환경,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    let said = 0;
    p.stdout.on('data', (c) => {
      if (!said && /Server running/.test(String(c))) said = Number(process.hrtime.bigint());
    });
    p.stderr.on('data', () => {});
    const poll = setInterval(() => {
      http.get({ host: 'localhost', port: PORT, path: '/api/health' }, (r) => {
        r.resume();
        if (r.statusCode === 200) {
          clearInterval(poll);
          clearTimeout(guard);
          const ready = Number(process.hrtime.bigint());
          p.kill();
          done({ said: said ? (said - t0) / 1e6 : null, ready: (ready - t0) / 1e6 });
        }
      }).on('error', () => { /* 아직 안 떴다 */ });
    }, 5);
    // 20초가 넘으면 뭔가 잘못된 것이다 — 그 판은 안 센다.
    //
    // **다 됐으면 이 타이머를 끈다** (2026-10-07, 코드 검토에서 잡혔다). 안 끄면
    // 잴 것을 다 재고도 **20초를 더 떠 있고**, 그 사이 죽은 자식을 또 죽이려 든다.
    const guard = setTimeout(() => {
      clearInterval(poll); p.kill(); done({ said: null, ready: -1 });
    }, 20000);
  });
}

const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

(async () => {
  console.log('── 서버가 뜨는 데 ── (' + RUNS + '번 띄운다)');
  const saids = [];
  const readys = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await once();
    if (r.ready > 0) { readys.push(r.ready); if (r.said) saids.push(r.said); }
    // 바로 다음 판을 띄우면 앞 프로세스가 아직 번호를 쥐고 있다
    await new Promise((r2) => setTimeout(r2, 300));
  }
  if (!readys.length) {
    console.log('  한 번도 못 띄웠다 — 번호 ' + PORT + ' 가 막혀 있나 보라');
    process.exit(1);
  }
  const say = (label, value) =>
    console.log('  ' + label.padEnd(34, ' ') + String(value.toFixed(0)).padStart(6) + ' ms');
  if (saids.length) say('「떴다」고 말할 때까지', med(saids));
  say('첫 요청에 답할 때까지 (가운뎃값)', med(readys));
  say('  제일 빠를 때', Math.min(...readys));
  say('  제일 느릴 때', Math.max(...readys));
  console.log('');
  console.log('Render 무료 판은 15분 놀면 잠든다 — 이 값은 **깨울 때마다** 치른다.');
  console.log('바꾼 것이 이 줄을 움직였으면 README 개발 일지에 적는다.');
  cleanTmp();
})();
