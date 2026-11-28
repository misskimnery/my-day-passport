const $ = (s) => document.querySelector(s);
const CATS = ['전체', '먹거리', '옷', '화장품', '전자기기', '생활용품'];
const TYPES = { 먹거리: ['달콤한 연결형', '🍫'], 옷: ['포근한 연결형', '👕'], 화장품: ['반짝이는 연결형', '✨'], 전자기기: ['충전된 연결형', '🔋'], 생활용품: ['부지런한 연결형', '🧤'] };
const SCORES = [100, 50, 0];

let ITEMS, MAT, Q, CERTS;
const state = { picked: new Set(), cat: '전체', query: '', mats: [], qids: [], answers: {} };

function show(id) {
  document.querySelectorAll('main > section').forEach((s) => (s.hidden = s.id !== id));
  scrollTo(0, 0);
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 1. 물건 고르기
function renderTabs() {
  $('#tabs').innerHTML = CATS.map((c) => `<button role="tab" aria-selected="${c === state.cat}" data-cat="${c}">${c}</button>`).join('');
}
function renderGrid() {
  const q = state.query.trim();
  const list = ITEMS.filter((i) => (state.cat === '전체' || i.cat === state.cat) && (!q || i.name.includes(q)));
  $('#grid').innerHTML = list.map((i) =>
    `<button aria-pressed="${state.picked.has(i.id)}" data-id="${i.id}"><span class="ic">${i.icon}</span>${i.name}</button>`).join('')
    || '<p class="muted small">찾는 물건이 없어요. 비슷한 물건을 골라 보세요.</p>';
  $('#count').textContent = `${state.picked.size}개 선택`;
  $('#to-gather').disabled = state.picked.size === 0;
}

// 2. 원재료로 모이기
function gather() {
  const picked = ITEMS.filter((i) => state.picked.has(i.id));
  const byMat = new Map();
  picked.forEach((i) => i.materials.forEach((m) => byMat.set(m, [...(byMat.get(m) || []), i.name])));
  state.mats = [...byMat.keys()].map((id) => MAT[id]).sort((a, b) => byMat.get(b.id).length - byMat.get(a.id).length);
  state.byMat = byMat;

  $('#gather-title').textContent = `고른 ${picked.length}개 물건이 ${state.mats.length}가지 원재료로 모였어요`;
  $('#gather-list').innerHTML = state.mats.map((m) =>
    `<div class="box"><h3>${m.emoji} ${m.name}</h3><div class="from">${byMat.get(m.id).join(' · ')}</div></div>`).join('');

  const countries = [...new Set(state.mats.flatMap((m) => m.countries))];
  state.countries = countries.length;
  $('#world-title').textContent = `오늘 당신의 하루는 ${countries.length}개국과 연결돼 있어요`;
  $('#world-list').textContent = countries.join(' · ');
  drawMap(countries);

  $('#story-list').innerHTML = state.mats.map((m) => `
    <div class="box"><h3>${m.emoji} ${m.name}</h3>
      <p>${m.story || `${m.name}은(는) 다음 나라에서 노동 위험이 보고됐어요.`}</p>
      <p class="small"><b>위험이 보고된 국가</b>: ${m.risk}</p>
      <a class="small" href="${SOURCE.url}" target="_blank" rel="noopener">출처: 미국 노동부 ILAB (2024)</a>
    </div>`).join('');
  buildQuiz();
  show('s-gather');
}

// 3. 세계 지도: 정방형 투영(x = 경도+180, y = 90-위도). 지도 로드 실패 시 국가 목록만 보인다.
let WORLD;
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

// 4. 생활 습관 체크: 원재료별 질문 묶음 최대 5개 + 공통 2개
function buildQuiz() {
  state.qids = [...new Set(state.mats.map((m) => m.q))].slice(0, 5).concat(['common1', 'common2']);
  state.answers = {};
  $('#quiz').innerHTML = state.qids.map((id, n) => `
    <fieldset><legend>${n + 1}. ${Q[id].text}</legend>
      ${Q[id].options.map((o, k) => `<label><input type="radio" name="${id}" value="${k}"> ${o}</label>`).join('')}
    </fieldset>`).join('');
  $('#to-pledge').disabled = true;
}

function score() {
  const vals = state.qids.map((id) => ({ id, v: SCORES[state.answers[id]] }));
  const avg = Math.max(1, Math.round(vals.reduce((s, x) => s + x.v, 0) / vals.length));
  const best = vals.reduce((a, b) => (b.v > a.v ? b : a));
  const worst = vals.reduce((a, b) => (b.v < a.v ? b : a));
  return { avg, best: best.id, worst: worst.id };
}
const grade = (s) => (s >= 85 ? '골드 여권' : s >= 60 ? '실버 여권' : s >= 30 ? '브론즈 여권' : '첫 여권');

// 5. 실천 다짐: 가장 낮은 점수 영역의 원재료를 먼저
function buildPledge() {
  state.result = score();
  const weakQ = state.result.worst;
  const ordered = [...state.mats].sort((a, b) => (b.q === weakQ) - (a.q === weakQ));
  $('#pledge-lead').textContent = `보완할 점: ${Q[weakQ].bad}. 오늘 해볼 실천을 하나 이상 골라 주세요.`;
  $('#pledge-list').innerHTML = ordered.map((m) => {
    const certs = m.certs.length
      ? m.certs.map((c) => `<div class="cert"><b>${CERTS[c].name}</b> — ${CERTS[c].text}. 포장에서 이 마크를 찾아보세요. <a href="${CERTS[c].url}" target="_blank" rel="noopener">기관 사이트</a></div>`).join('')
      : '<div class="cert">이 원재료는 아직 소비자가 확인할 마크가 드물어요. 오래 쓰기나 기업에 물어보기가 좋은 방법이에요.</div>';
    return `<label class="box pledge ${m.q === weakQ ? 'weak' : ''}">
      <input type="checkbox" value="${m.id}">
      <div>${m.q === weakQ ? '<span class="tag">추천</span><br>' : ''}<b>${m.emoji} ${m.action}</b>${certs}</div>
    </label>`;
  }).join('');
  $('#to-passport').disabled = true;
  show('s-pledge');
}

// 6. 결과 여권
function buildPassport() {
  const { avg, best, worst } = state.result;
  const pledges = [...document.querySelectorAll('#pledge-list input:checked')].map((i) => MAT[i.value].action);
  const cats = ITEMS.filter((i) => state.picked.has(i.id)).map((i) => i.cat);
  const top = cats.sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0];
  const [type, icon] = TYPES[top];
  const nick = $('#nick').value.trim() || '여행자';
  const today = new Date().toLocaleDateString('ko-KR');

  $('#card').innerHTML = `
    <div class="ticket">
      <div class="label">BOARDING PASS · 내 하루 여권</div>
      <div class="route"><span>내 방</span><span>✈</span><span>${state.countries}개국</span></div>
      <div class="meta"><span>편명 SDG 12.8</span><span>${today}</span></div>
      <div class="barcode"></div>
    </div>
    <div class="tear"></div>
    <div class="info">
      <div class="head">
        <div class="photo">${icon}</div>
        <div><div class="name">${esc(nick)}</div><div class="muted small">${type}</div></div>
      </div>
      <div><div class="muted small">연결 지수</div><div class="score">${avg}</div><div><b>${grade(avg)}</b></div></div>
      <dl class="kv">
        <dt>연결 국가</dt><dd>${state.countries}개국</dd>
        <dt>잘한 점</dt><dd>${Q[best].good}</dd>
        <dt>보완할 점</dt><dd>${Q[worst].bad}</dd>
        <dt>내 다짐</dt><dd>${pledges.join(' / ')}</dd>
        <dt>발급일</dt><dd>${today}</dd>
      </dl>
      <div class="stamps">${state.mats.map((m) => m.emoji).join('')}</div>
    </div>`;
  show('s-passport');
}

let SOURCE, MAPNAMES;
async function init() {
  const [items, data] = await Promise.all(['data/items.json', 'data/materials.json'].map((u) => fetch(u).then((r) => r.json())));
  ITEMS = items;
  MAT = Object.fromEntries(data.materials.map((m) => [m.id, m]));
  Q = data.questions; CERTS = data.certs; SOURCE = data.source; MAPNAMES = data.mapNames;
  $('#src').href = SOURCE.url; $('#src').textContent = SOURCE.name;
  renderTabs(); renderGrid();

  $('#tabs').onclick = (e) => { const c = e.target.dataset.cat; if (c) { state.cat = c; renderTabs(); renderGrid(); } };
  $('#search').oninput = (e) => { state.query = e.target.value; renderGrid(); };
  $('#grid').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.id; if (!id) return;
    state.picked.has(id) ? state.picked.delete(id) : state.picked.add(id);
    renderGrid();
  };
  $('#to-gather').onclick = gather;
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => show(b.dataset.go)));
  $('#quiz').onchange = (e) => {
    state.answers[e.target.name] = +e.target.value;
    $('#to-pledge').disabled = state.qids.some((id) => !(id in state.answers));
  };
  $('#to-pledge').onclick = buildPledge;
  $('#pledge-list').onchange = () => { $('#to-passport').disabled = !document.querySelector('#pledge-list input:checked'); };
  $('#to-passport').onclick = buildPassport;
  $('#save').onclick = async () => {
    const canvas = await html2canvas($('#card'), { scale: 2, backgroundColor: null });
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png'); a.download = '내-하루-여권.png'; a.click();
  };
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(location.origin + location.pathname); $('#copy').textContent = '복사했어요!'; }
    catch { prompt('이 링크를 복사하세요', location.origin + location.pathname); }
  };
  $('#restart').onclick = () => { state.picked.clear(); $('#nick').value = ''; renderGrid(); show('s-pick'); };
}
init();
