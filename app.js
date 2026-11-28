const $ = (s) => document.querySelector(s);
const CATS = ['전체', '먹거리', '옷', '화장품', '전자기기', '생활용품'];
const TYPES = { 먹거리: ['달콤한 연결형', '🍫'], 옷: ['포근한 연결형', '👕'], 화장품: ['반짝이는 연결형', '✨'], 전자기기: ['충전된 연결형', '🔋'], 생활용품: ['부지런한 연결형', '🧤'] };
// 도장 자리 (left %, top %, 회전 deg)
const STAMP_SPOTS = [[6, 6, -12], [30, 0, 8], [54, 8, -4], [78, 2, 12], [17, 38, 6], [42, 34, -10], [66, 40, 4], [4, 72, 10], [30, 70, -6], [55, 74, 14], [80, 68, -8]];

let ITEMS, MAT, Q, CERTS, SOURCE, MAPNAMES, WORLD;
const state = { picked: new Set(), cat: '전체', query: '', mats: [], qids: [], vals: {}, pledges: new Set() };

function show(id, focus = true) {
  document.querySelectorAll('main > section').forEach((s) => (s.hidden = s.id !== id));
  const step = +$('#' + id).dataset.step;
  document.querySelectorAll('.steps li').forEach((li, i) => {
    li.classList.toggle('on', i < step);
    li.toggleAttribute('aria-current', i === step - 1);
  });
  scrollTo(0, 0);
  // 화면이 바뀌면 새 제목으로 초점을 옮겨, 스크린리더 사용자도 어디로 왔는지 알 수 있게 한다
  if (focus) $(`#${id} h1`).focus({ preventScroll: true });
}
// 슬라이더 위치를 소리로도 알 수 있게 (예: "고장 날 때까지 써요 쪽")
const valueText = (q, v) => (v === 50 ? '중간' : `${v < 50 ? q.low : q.high} 쪽${v === 0 || v === 100 ? ' 끝' : ''}`);
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 1. 물건 고르기
function renderTabs() {
  $('#tabs').innerHTML = CATS.map((c) => `<button aria-pressed="${c === state.cat}" data-cat="${c}">${c}</button>`).join('');
}
function renderGrid() {
  const q = state.query.trim();
  const list = ITEMS.filter((i) => (state.cat === '전체' || i.cat === state.cat) && (!q || i.name.includes(q)));
  $('#grid').innerHTML = list.map((i) =>
    `<button aria-pressed="${state.picked.has(i.id)}" data-id="${i.id}"><span class="ic">${i.icon}</span>${i.name}</button>`).join('')
    || '<p class="muted small">찾는 물건이 없어요. 비슷한 물건을 골라 보세요.</p>';
  $('#count').textContent = `${state.picked.size}개 선택`;
  $('#to-link').disabled = state.picked.size === 0;
}

// 2. 연결: 원재료로 모이고, 지도와 이야기를 한 화면에
function buildLink() {
  const picked = ITEMS.filter((i) => state.picked.has(i.id));
  const byMat = new Map();
  picked.forEach((i) => i.materials.forEach((m) => byMat.set(m, [...(byMat.get(m) || []), i.name])));
  state.mats = [...byMat.keys()].map((id) => MAT[id]).sort((a, b) => byMat.get(b.id).length - byMat.get(a.id).length);
  const countries = [...new Set(state.mats.flatMap((m) => m.countries))];
  state.countries = countries.length;

  $('#link-sub').textContent = `물건 ${picked.length}개 → 원재료 ${state.mats.length}가지`;
  $('#link-title').textContent = `오늘 당신의 하루는 ${countries.length}개국과 연결돼 있어요`;
  $('#mat-list').innerHTML = state.mats.map((m) => `
    <article class="mat">
      <div class="mat-head"><span class="em">${m.emoji}</span>
        <div><b>${m.name}</b><span class="from">${byMat.get(m.id).join(' · ')}</span></div></div>
      <p>${m.story || `<b>위험이 보고된 국가</b> ${m.risk}`}</p>
      <a class="small" href="${SOURCE.url}" target="_blank" rel="noopener">출처: 미국 노동부 ILAB (2024)</a>
    </article>`).join('');
  drawMap(countries);
  buildCheck();
  show('s-link');
}

// 지도: 정방형 투영(x = 경도+180, y = 90-위도). 지도를 못 불러오면 숨긴 채로 둔다.
// 날짜변경선(경도 ±180)을 넘는 구간은 선을 끊어 지도를 가로지르는 줄이 생기지 않게 한다
const ring = (r) => r.map(([x, y], i) =>
  (i === 0 || Math.abs(x - r[i - 1][0]) > 180 ? 'M' : 'L') + `${(x + 180).toFixed(1)},${(90 - y).toFixed(1)}`).join('');
async function drawMap(countries) {
  try {
    WORLD ??= await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json').then((r) => r.json());
  } catch { return; }
  const on = new Set(countries.map((c) => MAPNAMES[c]).filter((v) => typeof v === 'string'));
  const shapes = topojson.feature(WORLD, WORLD.objects.countries).features.map((f) => {
    const g = f.geometry; if (!g) return '';
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return `<path class="${on.has(f.properties.name) ? 'on' : ''}" d="${polys.flat().map(ring).join('')}"><title>${f.properties.name}</title></path>`;
  });
  // 110m 지도에 없는 작은 섬나라는 점으로 찍는다
  const dots = countries.map((c) => MAPNAMES[c]).filter(Array.isArray)
    .map(([x, y]) => `<circle cx="${x + 180}" cy="${90 - y}" r="1.6"/>`);
  $('#map').innerHTML = shapes.join('') + dots.join('');
  $('#map').hidden = false;
}

// 3. 습관 스펙트럼(원재료별 질문 묶음 최대 5개 + 공통 2개) + 다짐
function buildCheck() {
  state.qids = [...new Set(state.mats.map((m) => m.q))].slice(0, 5).concat(['common1', 'common2']);
  state.vals = Object.fromEntries(state.qids.map((id) => [id, 50]));
  state.pledges.clear();
  $('#sliders').innerHTML = state.qids.map((id) => `
    <div class="q"><b>${Q[id].text}</b>
      <input type="range" min="0" max="100" step="25" value="50" data-q="${id}" aria-label="${Q[id].text}" aria-valuetext="중간">
      <div class="ends"><span>${Q[id].low}</span><span>${Q[id].high}</span></div>
    </div>`).join('');
  renderPledges();
}

function result() {
  const v = state.qids.map((id) => [id, state.vals[id]]);
  const avg = Math.max(1, Math.round(v.reduce((s, [, x]) => s + x, 0) / v.length));
  // 동점이면 잘한 점은 앞 문항, 보완할 점은 뒤 문항에서 골라 같은 문항이 겹치지 않게 한다
  const best = v.reduce((a, b) => (b[1] > a[1] ? b : a));
  const worst = v.reduce((a, b) => (b[1] <= a[1] ? b : a));
  return { avg, best: best[0], worst: worst[0], allTop: worst[1] === 100 };
}

// 가장 낮은 습관과 이어진 원재료의 실천을 '추천'으로 앞에 둔다
function renderPledges() {
  const { worst, allTop } = result();
  const ordered = [...state.mats].sort((a, b) => (b.q === worst) - (a.q === worst));
  $('#pledge-lead').textContent = allTop ? '이미 좋은 습관이에요. 이어갈 실천을 하나 이상 골라 주세요.' : `보완하면 좋은 점: ${Q[worst].bad}. 하나 이상 골라 주세요.`;
  $('#chips').innerHTML = ordered.map((m) =>
    `<button class="${m.q === worst ? 'rec' : ''}" aria-pressed="${state.pledges.has(m.id)}" data-m="${m.id}">${m.emoji} ${m.action}</button>`).join('');
  const chosen = state.mats.filter((m) => state.pledges.has(m.id));
  const certs = [...new Set(chosen.flatMap((m) => m.certs))];
  $('#cert-hint').innerHTML = certs.map((c) =>
    `<div class="cert">🔎 <b>${CERTS[c].name}</b> 마크를 포장에서 찾아보세요. ${CERTS[c].text}. <a href="${CERTS[c].url}" target="_blank" rel="noopener">기관 사이트</a></div>`).join('')
    + (chosen.some((m) => !m.certs.length) ? '<div class="cert">일부 원재료는 아직 소비자가 확인할 마크가 드물어요. 오래 쓰기와 기업에 물어보기가 좋은 방법이에요.</div>' : '');
  $('#to-passport').disabled = state.pledges.size === 0;
}

// 4. 결과 여권
function buildPassport() {
  const { avg, best, worst, allTop } = result();
  const grade = avg >= 85 ? ['gold', 'GOLD · 골드 여권'] : avg >= 60 ? ['silver', 'SILVER · 실버 여권'] : avg >= 30 ? ['bronze', 'BRONZE · 브론즈 여권'] : ['first', 'FIRST · 첫 여권'];
  const cats = ITEMS.filter((i) => state.picked.has(i.id)).map((i) => i.cat);
  const top = [...cats].sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0];
  const [type, icon] = TYPES[top];
  const nick = $('#nick').value.trim() || '여행자';
  const d = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const pledges = state.mats.filter((m) => state.pledges.has(m.id)).map((m) => m.action);
  const stamps = state.mats.slice(0, STAMP_SPOTS.length).map((m, i) => {
    const [l, t, r] = STAMP_SPOTS[i];
    return `<span class="pp-stamp" style="left:${l}%;top:${t}%;transform:rotate(${r}deg)">${m.emoji}</span>`;
  }).join('');

  $('#card').innerHTML = `
    <div class="pp ${grade[0]}">
      <div class="pp-pass">
        <div class="pp-top"><span>BOARDING PASS</span><span>MY DAY PASSPORT</span></div>
        <div class="pp-route">
          <div><small>FROM</small><b>ROOM</b><span>내 방</span></div>
          <div class="pp-plane" aria-hidden="true">✈</div>
          <div><small>TO</small><b>${pad(state.countries, 3)}</b><span>개국</span></div>
        </div>
        <div class="pp-meta">
          <div><small>FLIGHT</small>SDG12.8</div>
          <div><small>GATE</small>8.7</div>
          <div><small>DATE</small>${pad(d.getMonth() + 1)}.${pad(d.getDate())}</div>
        </div>
      </div>
      <div class="pp-body">
        <div class="pp-who">
          <div class="pp-photo" aria-hidden="true">${icon}</div>
          <div><small>NAME</small><div class="pp-name">${esc(nick)}</div><div class="pp-type">${type}</div></div>
          <div class="pp-score"><small>연결 지수</small><b>${avg}</b><span class="pp-grade">${grade[1]}</span></div>
        </div>
        <ul class="pp-notes">
          <li><i>잘한 점</i><span>${Q[best].good}</span></li>
          <li><i>보완할 점</i><span>${allTop ? '지금 습관을 주변에 나눠 주세요' : Q[worst].bad}</span></li>
          <li><i>내 다짐</i><span><b>${pledges.join(' · ')}</b></span></li>
        </ul>
        <div class="pp-stamps" aria-hidden="true">${stamps}</div>
      </div>
      <div class="pp-tear"></div>
      <div class="pp-mrz" aria-hidden="true">P&lt;MYDAY&lt;&lt;SDG12&lt;8&lt;&lt;SDG8&lt;7&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;<br>${pad(avg, 3)}&lt;${pad(state.countries, 3)}&lt;${ymd}&lt;&lt;${pad(state.mats.length)}&lt;MATERIALS&lt;&lt;&lt;&lt;&lt;&lt;</div>
    </div>`;
  show('s-passport');
}

async function init() {
  const [items, data] = await Promise.all(['data/items.json', 'data/materials.json'].map((u) => fetch(u).then((r) => r.json())));
  ITEMS = items;
  MAT = Object.fromEntries(data.materials.map((m) => [m.id, m]));
  Q = data.questions; CERTS = data.certs; SOURCE = data.source; MAPNAMES = data.mapNames;
  $('#src').href = SOURCE.url; $('#src').textContent = SOURCE.name;
  renderTabs(); renderGrid(); show('s-pick', false);

  $('#tabs').onclick = (e) => { const c = e.target.dataset.cat; if (c) { state.cat = c; renderTabs(); renderGrid(); } };
  $('#search').oninput = (e) => { state.query = e.target.value; renderGrid(); };
  $('#grid').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.id; if (!id) return;
    state.picked.has(id) ? state.picked.delete(id) : state.picked.add(id);
    renderGrid();
  };
  $('#to-link').onclick = buildLink;
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => show(b.dataset.go)));
  $('#sliders').oninput = (e) => {
    const id = e.target.dataset.q;
    state.vals[id] = +e.target.value;
    e.target.setAttribute('aria-valuetext', valueText(Q[id], state.vals[id]));
    renderPledges();
  };
  $('#chips').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.m; if (!id) return;
    state.pledges.has(id) ? state.pledges.delete(id) : state.pledges.add(id);
    renderPledges();
  };
  $('#to-passport').onclick = buildPassport;
  $('#save').onclick = async () => {
    // html2canvas는 둥근 모서리의 그림자를 안쪽 띠로 잘못 그려서, 저장할 때만 그림자를 뺀다
    const canvas = await html2canvas($('.pp'), { scale: 3, backgroundColor: null, onclone: (d) => (d.querySelector('.pp').style.boxShadow = 'none') });
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png'); a.download = '내-하루-여권.png'; a.click();
  };
  $('#copy').onclick = async () => {
    const url = location.origin + location.pathname;
    try { await navigator.clipboard.writeText(url); $('#copy').textContent = '복사했어요'; }
    catch { prompt('이 링크를 복사하세요', url); }
  };
  $('#restart').onclick = () => { state.picked.clear(); $('#nick').value = ''; $('#copy').textContent = '링크 복사'; renderGrid(); show('s-pick'); };
}
init();
