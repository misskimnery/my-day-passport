const $ = (s) => document.querySelector(s);
const CATS = [['먹거리', '🍽️'], ['옷', '👕'], ['화장품', '💄'], ['전자기기', '📱'], ['생활용품', '🧺']];
const TYPES = { 먹거리: ['달콤한 연결형', '🍫'], 옷: ['포근한 연결형', '👕'], 화장품: ['반짝이는 연결형', '✨'], 전자기기: ['충전된 연결형', '🔋'], 생활용품: ['부지런한 연결형', '🧤'] };
const MASCOT = 'assets/mascot.png'; // 사진을 올리지 않으면 굿네이버스 마스코트
const STAMP_MAX = 16; // 도장 칸은 8칸씩 최대 2줄

let ITEMS, MAT, Q, CERTS, SOURCE, MAPNAMES, WORLD;
const state = { picked: new Set(), open: new Set(), query: '', mats: [], qids: [], vals: {}, pledges: new Set(), photo: null };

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
  if (id === 's-pick') requestAnimationFrame(drawLines); // 숨겨져 있던 동안엔 선 위치를 잴 수 없어서 보일 때 다시 그린다
}
// 숫자 문항(슬라이더): 값 → 표시 글자, 점수(0~100)
const rangeLabel = (r, v) => (v >= r.max ? r.maxLabel : `${v}${r.unit}`);
const rangeScore = (r, v) => Math.round(((v - r.min) / (r.max - r.min)) * 100);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// 숫자를 0부터 세어 올린다(움직임 줄이기 설정이면 바로 최종값)
function countUp(el, to, fmt = (v) => v.toLocaleString(), ms = 1100) {
  if (calm()) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(to * e));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
// 원재료 기록은 화면에 들어올 때 나타난다
const revealer = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.replace('wait', 'in'); revealer.unobserve(e.target); }
}), { rootMargin: '0px 0px -40px 0px' }) : null;
// 받침 있으면 '을', 없으면 '를'
const josa = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; };
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 인물 그림: 분야마다 이어질 부위(그림 기준 %)와 버튼 자리(왼쪽/오른쪽, 위에서 %)
const FIG = {
  화장품: { at: [41.8, 11.7], side: 'l', y: 9 },
  먹거리: { at: [58.5, 15.2], side: 'r', y: 7 },
  전자기기: { at: [72.2, 24.9], side: 'r', y: 30 },
  옷: { at: [57.3, 59.7], side: 'r', y: 62 },
  생활용품: { at: [22.6, 63.7], side: 'l', y: 80 },
};
function buildFigure() {
  const body = $('#fig-body'), fig = $('#fig');
  CATS.forEach(([cat, icon]) => {
    const f = FIG[cat];
    body.insertAdjacentHTML('beforeend', `<span class="dot" data-dot="${cat}" style="left:${f.at[0]}%;top:${f.at[1]}%"></span>`);
    fig.insertAdjacentHTML('beforeend', `<button type="button" class="fig-chip ${f.side}" data-fig="${cat}" aria-expanded="false" aria-controls="cats" style="top:${f.y}%">
      <span aria-hidden="true">${icon}</span>${cat}<span class="n" data-n2="${cat}"></span></button>`);
  });
  fig.addEventListener('click', (e) => { const c = e.target.closest('[data-fig]')?.dataset.fig; if (c) toggleCat(c); });
  addEventListener('resize', drawLines);
  body.querySelector('img').addEventListener('load', drawLines);
  document.fonts?.ready.then(drawLines);
  tiltFigure();
}
// 점(부위)에서 버튼까지 ㄱ자로 꺾인 선
function drawLines() {
  const fig = $('#fig'); if (!fig.offsetParent) return;
  const F = fig.getBoundingClientRect();
  $('#fig-lines').setAttribute('viewBox', `0 0 ${F.width} ${F.height}`);
  $('#fig-lines').innerHTML = CATS.map(([cat]) => {
    const d = fig.querySelector(`[data-dot="${cat}"]`).getBoundingClientRect();
    const c = fig.querySelector(`[data-fig="${cat}"]`).getBoundingClientRect();
    const dx = d.left + d.width / 2 - F.left, dy = d.top + d.height / 2 - F.top;
    const ax = (FIG[cat].side === 'l' ? c.right : c.left) - F.left, ay = c.top + c.height / 2 - F.top;
    const mx = (dx + ax) / 2;
    return `<path class="${state.openCat === cat ? 'on' : ''}" d="M${dx},${dy} H${mx} V${ay} H${ax}"/>`;
  }).join('');
}
function toggleCat(cat) {
  state.openCat = state.openCat === cat ? null : cat;
  renderCats();
  if (state.openCat && !calm()) $('#cats').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
// 3D 느낌: 마우스(또는 휴대폰 기울기)에 따라 인물이 살짝 돌아간다
function tiltFigure() {
  if (calm()) return;
  const body = $('#fig-body'), fig = $('#fig');
  const set = (rx, ry) => { body.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; };
  fig.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = fig.getBoundingClientRect();
    set(((e.clientY - r.top) / r.height - 0.5) * -8, ((e.clientX - r.left) / r.width - 0.5) * 14);
  });
  fig.addEventListener('pointerleave', () => set(0, 0));
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || !$('#s-pick').offsetParent) return;
    set(Math.max(-6, Math.min(6, (e.beta - 45) / 6)), Math.max(-10, Math.min(10, e.gamma / 3)));
  });
}

// 1. 물건 고르기: 분야를 접었다 펼치는 목록. 처음엔 모두 접혀 있다.
// 검색어가 있으면 결과가 있는 분야만 펼쳐 보여 준다.
function renderCats() {
  const q = state.query.trim();
  const html = CATS.map(([cat, icon]) => {
    const list = ITEMS.filter((i) => i.cat === cat && (!q || i.name.includes(q)));
    if (q && !list.length) return '';
    return `<details class="cat" data-cat="${cat}" ${q || state.openCat === cat ? 'open' : ''}>
      <summary><span class="cat-ic" aria-hidden="true">${icon}</span><span class="cat-name">${cat}</span><span class="cat-n" data-n="${cat}"></span></summary>
      <div class="grid">${list.map((i) => `<button aria-pressed="false" data-id="${i.id}"><span class="ic" aria-hidden="true">${i.icon}</span>${i.name}</button>`).join('')}</div>
    </details>`;
  }).join('');
  $('#cats').innerHTML = html || '<p class="muted small">찾는 물건이 없어요. 비슷한 물건을 골라 보세요.</p>';
  $('#cats').classList.toggle('searching', !!q);
  document.querySelectorAll('[data-fig]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.fig === state.openCat));
  document.querySelectorAll('[data-dot]').forEach((d) => d.classList.toggle('on', d.dataset.dot === state.openCat));
  syncPicked();
  drawLines();
}
// 고른 상태만 바꿀 땐 목록을 다시 그리지 않는다(펼친 분야가 닫히지 않게)
function syncPicked() {
  document.querySelectorAll('#cats [data-id]').forEach((b) => b.setAttribute('aria-pressed', state.picked.has(b.dataset.id)));
  CATS.forEach(([cat]) => {
    const n = ITEMS.filter((i) => i.cat === cat && state.picked.has(i.id)).length;
    const el = document.querySelector(`[data-n="${cat}"]`);
    if (el) el.textContent = n ? `${n}개 선택` : '';
    const chip = document.querySelector(`[data-n2="${cat}"]`);
    if (chip) chip.textContent = n || '';
  });
  $('#pick-note').hidden = true;
  const c = $('#count'), txt = `${state.picked.size}개 선택`;
  if (c.textContent !== txt) { c.textContent = txt; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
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
  $('#map-count').textContent = `${countries.length} countries`;
  // 원재료 기록이 없는 물건(계란·채소 등)은 따로 밝힌다. '위험이 없다'는 뜻은 아니다.
  const none = picked.filter((i) => !i.materials.length);
  $('#no-record').hidden = !none.length;
  $('#no-record-items').textContent = none.map((i) => `${i.icon} ${i.name}`).join('  ');
  $('#mat-list').innerHTML = state.mats.map((m, i) => `
    <li>
      <span class="em" aria-hidden="true">${m.emoji}</span>
      <b><span class="no">${String(i + 1).padStart(2, '0')}</span>${m.name}</b>
      <span class="from">${byMat.get(m.id).join(' · ')}</span>
      ${m.story ? `<p>${m.story}</p>` : ''}
      <div class="risk"><span class="risk-ic" aria-hidden="true">🚨</span><div><b>위험이 보고된 국가</b><span>${m.risk}</span></div></div>
      <a href="${SOURCE.url}" target="_blank" rel="noopener">출처: 미국 노동부 ILAB</a>
    </li>`).join('');
  if (revealer && !calm()) document.querySelectorAll('#mat-list li').forEach((li) => { li.classList.add('wait'); revealer.observe(li); });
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
  let n = 0;
  const shapes = topojson.feature(WORLD, WORLD.objects.countries).features.map((f) => {
    const g = f.geometry; if (!g) return '';
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const hit = on.has(f.properties.name);
    return `<path class="${hit ? 'on' : ''}"${hit ? ` style="--i:${n++}"` : ''} d="${polys.flat().map(ring).join('')}"><title>${f.properties.name}</title></path>`;
  });
  // 110m 지도에 없는 작은 섬나라는 점으로 찍는다
  const dots = countries.map((c) => MAPNAMES[c]).filter(Array.isArray)
    .map(([x, y]) => `<circle cx="${x + 180}" cy="${90 - y}" r="1.6"/>`);
  $('#map').innerHTML = shapes.join('') + dots.join('');
  $('#map').removeAttribute('hidden'); // SVG는 .hidden 속성이 없어서 속성을 직접 지운다
}

// 3. 습관 체크(원재료별 질문 묶음 최대 5개 + 공통 2개) + 다짐
// 숫자로 답하는 문항은 슬라이더, 나머지는 보기 5개 토글(좋은 습관부터 100/75/50/25/0점).
// 길어 보이지 않게 한 문항씩 나타나고, 답하면 다음 문항이 열린다.
// 지난 답은 이 기기(localStorage)에만 남는다. 서버가 없어서 다른 기기와는 이어지지 않는다.
const SAVE_KEY = 'mdp-last';
const HIST_KEY = 'mdp-history';
const loadHistory = () => { try { return JSON.parse(localStorage.getItem(HIST_KEY)) || []; } catch { return []; } };
const saveHistory = (h) => { try { localStorage.setItem(HIST_KEY, JSON.stringify(h)); } catch {} };
const pad2 = (n) => String(n).padStart(2, '0');
// 기기 시간대 기준 날짜(YYYY-MM-DD). toISOString은 UTC라 한국 오전 9시 전엔 하루가 밀린다.
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dayBefore = (s) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() - 1); return ymd(d); };
// 오늘(오늘 기록 전이면 어제)부터 거꾸로 이어진 날짜 수
function streak(h) {
  const days = new Set(h.map((e) => e.date));
  let d = ymd();
  if (!days.has(d)) d = dayBefore(d);
  let n = 0;
  while (days.has(d)) { n++; d = dayBefore(d); }
  return n;
}
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch { return null; } };
const save = (data) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch {} };

function buildCheck() {
  state.qids = [...new Set(state.mats.map((m) => m.q))].slice(0, 5).concat(['common1', 'common2']);
  state.vals = {};
  state.pledges.clear();
  const saved = loadSaved();
  $('#qs').innerHTML = state.qids.map((id, n) => {
    const q = Q[id];
    if (q.range) {
      const r = q.range, mid = Math.round((r.min + r.max) / 2);
      return `<div class="q" data-qid="${id}" hidden><b><span class="no">Q${n + 1}</span>${q.text}</b>
        <output class="q-val" id="out-${id}">${rangeLabel(r, mid)}</output>
        <input type="range" min="${r.min}" max="${r.max}" step="1" value="${mid}" data-q="${id}" aria-label="${q.text}" aria-valuetext="${rangeLabel(r, mid)}">
        <div class="ends"><span>${rangeLabel(r, r.min)}</span><span>${r.maxLabel}</span></div>
        <button type="button" class="ghost q-ok" data-ok="${id}">이대로 할게요</button>
      </div>`;
    }
    return `<fieldset class="q" data-qid="${id}" hidden><legend><span class="no">Q${n + 1}</span>${q.text}</legend>
      <div class="opts">${q.options.map((o, k) => `<label><input type="radio" name="${id}" value="${100 - k * 25}"><span>${o}</span></label>`).join('')}</div>
    </fieldset>`;
  }).join('');
  // 첫 방문은 필수, 지난 기록이 있고 지금 질문을 모두 덮으면 건너뛰기를 보여 준다
  $('#skip').hidden = !(saved && state.qids.every((id) => id in saved.vals));
  $('#after').hidden = true;
  reveal(false);
  renderPledges();
}

// 아직 안 답한 첫 문항까지 보여 주고, 다 답했으면 다짐·여권 정보를 연다
function reveal(scroll = true) {
  const next = state.qids.find((id) => !(id in state.vals));
  const upto = next ? state.qids.indexOf(next) : state.qids.length - 1;
  let opened = null;
  state.qids.forEach((id, i) => {
    const el = document.querySelector(`[data-qid="${id}"]`);
    if (i <= upto && el.hidden) { el.hidden = false; opened = el; }
  });
  const done = !next;
  $('#q-progress').textContent = done ? `${state.qids.length}개 모두 답했어요.` : `${upto + 1} / ${state.qids.length}`;
  if (done && $('#after').hidden) { $('#after').hidden = false; opened = $('#after'); }
  const smooth = matchMedia('(prefers-reduced-motion: no-preference)').matches;
  if (scroll && opened) opened.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
}

const allAnswered = () => state.qids.every((id) => id in state.vals);

// common1('원재료 이야기를 알고 있었나요?')은 습관이 아니라 인식 질문이라 점수에서 빼고 기록(firstTime)에만 남긴다
const SCORED = (id) => id !== 'common1';
const isFirstTime = () => state.vals.common1 !== undefined && state.vals.common1 <= 25; // 거의 몰랐어요·처음 알았어요

function result() {
  const v = state.qids.filter((id) => SCORED(id) && id in state.vals).map((id) => [id, state.vals[id]]);
  if (!v.length) return { avg: 1, best: null, worst: null, allTop: false };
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
  $('#pledge-lead').textContent = !worst ? '위 질문에 답하면 나에게 맞는 실천을 추천해 드려요.'
    : allTop ? '이미 좋은 습관이에요. 이어갈 실천을 하나 이상 골라 주세요.'
    : `보완하면 좋은 점: ${Q[worst].bad}. 하나 이상 골라 주세요.`;
  $('#chips').innerHTML = ordered.map((m) =>
    `<button class="${m.q === worst ? 'rec' : ''}" aria-pressed="${state.pledges.has(m.id)}" data-m="${m.id}">${m.emoji} ${m.action}</button>`).join('');
  const chosen = state.mats.filter((m) => state.pledges.has(m.id));
  const certs = [...new Set(chosen.flatMap((m) => m.certs))];
  $('#cert-hint').innerHTML = certs.map((c) =>
    `<div class="cert">🔎 <b>${CERTS[c].name}</b> 마크를 포장에서 찾아보세요. ${CERTS[c].text}. <a href="${CERTS[c].url}" target="_blank" rel="noopener">기관 사이트</a></div>`).join('')
    + (chosen.some((m) => !m.certs.length) ? '<div class="cert">일부 원재료는 아직 소비자가 확인할 마크가 드물어요. 오래 쓰기와 기업에 물어보기가 좋은 방법이에요.</div>' : '');
  $('#to-passport').disabled = state.pledges.size === 0 || !allAnswered();
}

function skipWithSaved() {
  const saved = loadSaved(); if (!saved) return;
  state.qids.forEach((id) => (state.vals[id] = saved.vals[id]));
  state.pledges = new Set((saved.pledges || []).filter((id) => state.mats.some((m) => m.id === id)));
  if (!state.pledges.size) {
    const { worst } = result();
    state.pledges.add((state.mats.find((m) => m.q === worst) || state.mats[0]).id);
  }
  if (!$('#nick').value && saved.nick) $('#nick').value = saved.nick;
  buildPassport();
}

// 다짐 체크인 결과: 여권을 발급하기 전에 떠나도 잃지 않게 바로 저장해 둔다
const KEPT_KEY = 'mdp-kept';
const loadKept = () => { try { const k = JSON.parse(localStorage.getItem(KEPT_KEY)); return k?.date === ymd() ? k : null; } catch { return null; } };
const saveKept = (k) => { try { localStorage.setItem(KEPT_KEY, JSON.stringify(k)); } catch {} };

// 오늘 기록 저장(같은 날 다시 발급하면 덮어쓰되, 그날 체크인한 실천 도장은 남긴다)
function recordToday(score) {
  const h = loadHistory(), date = ymd();
  const prev = h.find((e) => e.date === date);
  const entry = {
    date, picked: [...state.picked], mats: state.mats.map((m) => m.id), countries: state.countries,
    score, pledges: [...state.pledges], firstTime: isFirstTime(), kept: [...new Set([...(prev?.kept || []), ...(loadKept()?.ids || [])])],
  };
  saveHistory([...h.filter((e) => e.date !== date), entry].sort((a, b) => a.date.localeCompare(b.date)));
}

function renderHistory() {
  const h = loadHistory();
  const mats = new Set(h.flatMap((e) => e.mats));
  const countries = new Set([...mats].flatMap((id) => MAT[id]?.countries || []));
  const kept = h.reduce((n, e) => n + (e.kept?.length || 0), 0);
  $('#h-streak').textContent = streak(h);
  $('#h-countries').textContent = countries.size;
  $('#h-stamps').textContent = `${mats.size}/${Object.keys(MAT).length}`;
  $('#h-kept').hidden = !kept;
  $('#h-kept').textContent = `✅ 지킨 다짐 ${kept}개`;
  const last7 = h.slice(-7);
  $('#h-chart').setAttribute('aria-label', last7.length ? `최근 연결 지수: ${last7.map((e) => `${e.date.slice(5)} ${e.score}점`).join(', ')}` : '기록 없음');
  $('#h-chart').innerHTML = last7.length
    ? last7.map((e, i) => `<div class="cbar" style="--i:${i}"><b>${e.score}</b><i style="--h:${e.score}%"></i><span>${e.date.slice(5).replace('-', '.')}</span></div>`).join('')
    : '<p class="chart-empty">아직 기록이 없어요. 오늘 첫 여권을 받아 보세요.</p>';
  $('#h-list').innerHTML = [...h].reverse().map((e) => `
    <li><span class="h-date">${e.date.replace(/-/g, '.')}</span><span class="h-emo" aria-label="원재료 ${e.mats.length}개">${e.mats.map((id) => MAT[id]?.emoji || '').join('')}</span><span class="h-score">${e.score}</span>
      <span class="h-meta">${e.countries}개국 · 다짐 ${e.pledges.length}개${e.kept?.length ? ` · 지킨 다짐 ${e.kept.length}개` : ''}</span></li>`).join('')
    || '<li><span class="h-meta">아직 기록이 없어요.</span></li>';
  renderDex();
}

// 오늘의 원재료: 열 때마다 18가지 중 하나를 무작위로(직전에 본 것과는 다르게)
function renderTodayMat() {
  const all = Object.values(MAT);
  let last = null; try { last = sessionStorage.getItem('mdp-tm-last'); } catch {}
  const pool = all.filter((x) => x.id !== last);
  const m = pool[Math.floor(Math.random() * pool.length)];
  try { sessionStorage.setItem('mdp-tm-last', m.id); } catch {}
  // 이야기(story)를 아직 쓰지 않은 원재료는 위험이 보고된 국가로 한 줄을 대신한다
  const closedKey = 'mdp-tm-closed';
  try { if (localStorage.getItem(closedKey) === ymd()) return; } catch {}
  $('#today-mat').innerHTML = `
    <span class="tag">Today's material</span>
    <button type="button" class="tm-x" aria-label="오늘의 원재료 닫기">✕</button>
    <div class="tm-head"><span class="em" aria-hidden="true">${m.emoji}</span><b>${m.name}</b></div>
    <p>${m.action}</p>`;
  $('#today-mat').setAttribute('aria-label', `오늘의 원재료 ${m.name}. ${m.story || `위험이 보고된 국가 ${m.risk}`}`);
  $('#today-mat').hidden = false;
  $('#today-mat .tm-x').onclick = () => {
    try { localStorage.setItem(closedKey, ymd()); } catch {}
    const el = $('#today-mat');
    if (calm()) { el.hidden = true; return; }
    el.classList.add('closing');
    el.addEventListener('animationend', () => { el.hidden = true; el.classList.remove('closing'); }, { once: true });
  };
}

// 첫 화면: 기록이 있으면 인사와 '오늘 기록하기 / 내 여권 보기'
function renderWelcome() {
  const h = loadHistory();
  const back = h.length > 0;
  $('#welcome').hidden = !back;
  $('#start').hidden = back;
  $('#start-note').hidden = back;
  if (!back) return;
  const name = loadSaved()?.nick || '여행자';
  const n = streak(h);
  $('#welcome-text').textContent = n ? `다시 오셨네요, ${name}님! 🔥 ${n}일째` : `다시 오셨네요, ${name}님! 오늘부터 다시 쌓아 봐요`;
}

// 오늘 기록하기: 오늘 이전 마지막 기록에 다짐이 있고 오늘 아직 체크인하지 않았다면 하나씩 묻는다
function goToday() {
  state.picked.clear(); syncPicked();
  const prev = [...loadHistory()].reverse().find((e) => e.date < ymd());
  const queue = (prev?.pledges || []).filter((id) => MAT[id]);
  if (!queue.length || loadKept()?.done) { show('s-pick'); return; }
  state.ci = { queue, i: 0, date: prev.date };
  saveKept({ date: ymd(), ids: loadKept()?.ids || [], done: false });
  showCheckin();
}
function showCheckin() {
  const { queue, i, date } = state.ci, m = MAT[queue[i]];
  $('#ci-progress').textContent = `다짐 ${i + 1} / ${queue.length}`;
  $('#ci-date').textContent = `${date.slice(5).replace('-', '월 ')}일에 이렇게 다짐했어요.`;
  $('#ci-em').textContent = m.emoji;
  $('#ci-action').textContent = m.action;
  show('s-checkin', i === 0);
}
function answerCheckin(kept) {
  const k = loadKept() || { date: ymd(), ids: [] };
  const id = state.ci.queue[state.ci.i];
  if (kept && !k.ids.includes(id)) k.ids.push(id);
  state.ci.i++;
  k.done = state.ci.i >= state.ci.queue.length;
  saveKept(k);
  if (k.done) show('s-pick'); else showCheckin();
}

// 원재료 도감: 만난 원재료는 컬러 + 처음 만난 날짜, 못 만난 건 회색 실루엣과 '?'
function renderDex() {
  const h = loadHistory();
  const first = {};
  h.forEach((e) => e.mats.forEach((id) => { if (!first[id] || e.date < first[id]) first[id] = e.date; }));
  const all = Object.values(MAT);
  const met = all.filter((m) => first[m.id]).length;
  $('#dex-count').textContent = `${all.length}가지 중 ${met}가지를 만났어요. 카드를 누르면 자세히 볼 수 있어요.`;
  // 힌트: 아직 못 만난 원재료가 들어간 물건 하나
  const unmet = all.filter((m) => !first[m.id]);
  // 물건 이름이 원재료 이름과 같으면(커피→커피) 힌트가 되지 않으니 다른 이름의 물건을 먼저 고른다
  const pairs = unmet.flatMap((m) => ITEMS.filter((i) => i.materials.includes(m.id)).map((i) => [m, i]));
  const hintItem = pairs.find(([m, i]) => !m.name.startsWith(i.name)) || pairs[0];
  $('#dex-hint').hidden = !hintItem;
  if (hintItem) $('#dex-hint').textContent = `💡 '${hintItem[1].name}'${josa(hintItem[1].name)} 고르면 아직 못 만난 '${hintItem[0].name}' 도장을 받을 수 있어요.`;
  $('#dex').innerHTML = all.map((m) => first[m.id]
    ? `<button aria-expanded="false" data-dex="${m.id}"><span class="em" aria-hidden="true">${m.emoji}</span>${m.name}<span class="dt">${first[m.id].slice(5).replace('-', '.')} 첫 만남</span></button>`
    : `<button class="no" aria-expanded="false" data-dex="${m.id}" aria-label="아직 못 만난 원재료: ${m.name}"><span class="em" aria-hidden="true">${m.emoji}</span>?<span class="dt">아직 못 만남</span></button>`).join('');
  $('#dex-detail').hidden = true;
}
function showDex(id) {
  const m = MAT[id], met = loadHistory().some((e) => e.mats.includes(id));
  const open = $('#dex-detail').dataset.id === id && !$('#dex-detail').hidden;
  document.querySelectorAll('#dex button').forEach((b) => b.setAttribute('aria-expanded', !open && b.dataset.dex === id));
  if (open) { $('#dex-detail').hidden = true; return; }
  const certs = m.certs.length
    ? `<ul>${m.certs.map((c) => `<li><a href="${CERTS[c].url}" target="_blank" rel="noopener">${CERTS[c].name}</a>: ${CERTS[c].text}</li>`).join('')}</ul>`
    : '<p class="small muted">이 원재료는 아직 소비자가 확인할 인증마크가 드물어요.</p>';
  $('#dex-detail').dataset.id = id;
  $('#dex-detail').innerHTML = `
    <h3>${m.emoji} ${m.name}${met ? '' : ' <span class="small muted">· 아직 못 만났어요</span>'}</h3>
    ${m.story ? `<p>${m.story}</p>` : ''}
    <div class="risk"><span class="risk-ic" aria-hidden="true">🚨</span><div><b>위험이 보고된 국가</b><span>${m.risk}</span></div></div>
    <p><b>확인할 수 있는 인증마크</b></p>${certs}
    <p class="act">실천: ${m.action}</p>
    <a class="small" href="${SOURCE.url}" target="_blank" rel="noopener">출처: 미국 노동부 ILAB</a>`;
  $('#dex-detail').hidden = false;
  if (!calm()) $('#dex-detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// 4. 결과 여권
function buildPassport() {
  save({ vals: { ...(loadSaved()?.vals || {}), ...state.vals }, pledges: [...state.pledges], nick: $('#nick').value.trim() });
  const { avg, best, worst, allTop } = result();
  const grade = avg >= 85 ? ['GOLD', '골드'] : avg >= 60 ? ['SILVER', '실버'] : avg >= 30 ? ['BRONZE', '브론즈'] : ['FIRST', '첫 여권'];
  const cats = ITEMS.filter((i) => state.picked.has(i.id)).map((i) => i.cat);
  const top = [...cats].sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0];
  const [type] = TYPES[top];
  const nick = esc($('#nick').value.trim() || '여행자');
  const d = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const date = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const pledges = state.mats.filter((m) => state.pledges.has(m.id)).map((m) => m.action);
  // 도장: 고른 원재료 수만큼만 칸을 만든다(빈 칸 없음). 넘치면 마지막 칸에 +N
  const shown = state.mats.length > STAMP_MAX ? state.mats.slice(0, STAMP_MAX - 1) : state.mats;
  const cells = shown.map((m, i) => `<span class="st" style="--i:${i}" title="${m.name}">${m.emoji}</span>`);
  if (state.mats.length > STAMP_MAX) cells.push(`<span class="st more">+${state.mats.length - shown.length}</span>`);
  const field = (label, value, cls = '') => `<div class="fd ${cls}"><i>${label}</i><b>${value}</b></div>`;

  $('#card').innerHTML = `
    <div class="pp">
      <div class="tk">
        <div class="tk-main">
          <div class="tk-head"><span>✈ BOARDING PASS</span><span>MY DAY</span></div>
          <div class="tk-row">
            <div><small>Passenger</small>${nick}</div>
            <div><small>Flight</small>SDG 12.8</div>
            <div><small>Class</small>${grade[0]}</div>
          </div>
          <div class="tk-route">
            <div><small>From</small><b>ROOM</b></div>
            <div class="tk-line" aria-hidden="true"><span></span>✈</div>
            <div><small>To</small><b>${pad(state.countries, 3)}</b></div>
          </div>
        </div>
        <div class="tk-stub" aria-hidden="true">
          <div class="tk-head">PASS</div>
          <div class="tk-mini"><small>Date</small>${date.slice(5)}</div>
          <div class="tk-mini"><small>Gate</small>8.7</div>
          <div class="tk-bar"></div>
        </div>
      </div>
      <div class="pp-fold" aria-hidden="true"></div>
      <div class="pp-title"><span aria-hidden="true">〰〰</span>PASSPORT<span aria-hidden="true">〰〰</span></div>
      <div class="pp-id">
        <div class="pp-left">
          <div class="pp-photo" role="img" aria-label="여권 사진" style="background-image:url('${state.photo || MASCOT}');${state.photo ? '' : 'background-size:contain'}"></div>
          <div class="pp-name"><i>Name</i><b>${nick}</b></div>
        </div>
        <div class="pp-fields">
          ${field('유형', type, 'full')}
          ${field('연결 지수', `<span id="pp-score">${avg}</span><small>/100</small>`)}
          ${field('등급', grade[1])}
          ${field('연결 국가', `${state.countries}개국`)}
          ${field('발급일', date.slice(2))}
        </div>
      </div>
      <div class="pp-notes">
        ${field('잘한 점', Q[best].good)}
        ${field('보완할 점', allTop ? '지금 습관을 주변에 나눠 주세요' : Q[worst].bad)}
        ${field('내 다짐', pledges.join(' · '), 'full pledge')}
      </div>
      <div class="pp-stamps" aria-label="원재료 도장 ${state.mats.length}개">${cells.join('')}</div>
    </div>`;
  countUp($('#pp-score'), avg, String, 900);
  recordToday(avg);
  show('s-passport');
}

async function init() {
  // 스플래시 숫자는 데이터를 기다리지 않고 바로 세기 시작(1억 3,800만 = 만 단위로 0 → 13,800)
  const man = (v) => `${v >= 10000 ? `${Math.floor(v / 10000)}억 ` : ''}${(v % 10000).toLocaleString()}만`;
  countUp($('#big-num'), 13800, man, 1300);
  const [items, data] = await Promise.all(['data/items.json', 'data/materials.json'].map((u) => fetch(u).then((r) => r.json())));
  ITEMS = items;
  MAT = Object.fromEntries(data.materials.map((m) => [m.id, m]));
  Q = data.questions; CERTS = data.certs; SOURCE = data.source; MAPNAMES = data.mapNames;
  $('#src').href = SOURCE.url; $('#src').textContent = SOURCE.name;
  buildFigure(); renderCats(); renderWelcome(); renderTodayMat(); show('s-intro', false);
  $('#start').onclick = () => show('s-pick');
  $('#today-btn').onclick = goToday;
  $('#book-btn').onclick = () => { renderHistory(); show('s-history'); };
  $('#kept-yes').onclick = () => answerCheckin(true);
  $('#kept-no').onclick = () => answerCheckin(false);

  $('#search').oninput = (e) => { state.query = e.target.value; renderCats(); };
  $('#cats').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.id; if (!id) return;
    state.picked.has(id) ? state.picked.delete(id) : state.picked.add(id);
    syncPicked();
  };
  // 목록 머리(summary)로 닫아도 인물 버튼 상태가 따라가게
  $('#cats').addEventListener('toggle', (e) => {
    if (state.query.trim()) return;
    const c = e.target.dataset.cat;
    if (!e.target.open && state.openCat === c) { state.openCat = null; renderCats(); }
  }, true);
  $('#to-link').onclick = () => {
    const hasMat = ITEMS.some((i) => state.picked.has(i.id) && i.materials.length);
    $('#pick-note').hidden = hasMat;
    if (hasMat) buildLink();
  };
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => show(b.dataset.go)));
  // 보기를 고르면 바로 다음 문항. 슬라이더는 움직이는 동안 값만 바꾸고, 손을 떼거나 '이대로 할게요'를 누르면 다음 문항.
  $('#qs').addEventListener('input', (e) => {
    const t = e.target;
    if (t.type !== 'range') return;
    const r = Q[t.dataset.q].range, label = rangeLabel(r, +t.value);
    $(`#out-${t.dataset.q}`).textContent = label;
    t.setAttribute('aria-valuetext', label);
  });
  $('#qs').addEventListener('change', (e) => {
    const t = e.target;
    if (t.type === 'radio') state.vals[t.name] = +t.value;
    else if (t.type === 'range') state.vals[t.dataset.q] = rangeScore(Q[t.dataset.q].range, +t.value);
    else return;
    renderPledges(); reveal();
  });
  $('#qs').addEventListener('click', (e) => {
    const id = e.target.dataset?.ok; if (!id) return;
    const t = document.querySelector(`[data-q="${id}"]`);
    state.vals[id] = rangeScore(Q[id].range, +t.value);
    renderPledges(); reveal();
  });
  $('#skip-btn').onclick = skipWithSaved;
  // 여권 사진: 고른 파일을 브라우저 안에서만 읽어 쓴다(어디에도 올리지 않음)
  const setPhoto = (src) => {
    state.photo = src;
    $('#photo-preview').style.backgroundImage = `url('${src || MASCOT}')`;
    $('#photo-preview').classList.toggle('mascot', !src);
    $('#photo-clear').hidden = !src;
  };
  $('#photo').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => setPhoto(rd.result);
    rd.readAsDataURL(f);
  };
  $('#photo-clear').onclick = () => { $('#photo').value = ''; setPhoto(null); };
  setPhoto(null);
  $('#chips').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.m; if (!id) return;
    state.pledges.has(id) ? state.pledges.delete(id) : state.pledges.add(id);
    renderPledges();
  };
  $('#to-passport').onclick = buildPassport;
  // 파일 공유가 되는 기기(대부분의 휴대폰)면 공유 시트로, 아니면 내려받기
  const canShareFiles = (() => { try { return !!navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();
  if (canShareFiles) $('#save').textContent = '이미지 공유·저장';
  $('#save').onclick = async () => {
    const btn = $('#save'), label = btn.textContent;
    btn.disabled = true; btn.textContent = '만드는 중…';
    try {
      // html2canvas는 둥근 모서리의 그림자를 안쪽 띠로 잘못 그려서, 저장할 때만 그림자를 뺀다
      const canvas = await html2canvas($('.pp'), { scale: 3, backgroundColor: null, onclone: (d) => d.querySelectorAll('.pp, .pp *').forEach((el) => (el.style.boxShadow = 'none')) });
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const file = new File([blob], `내-하루-여권-${ymd()}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: '내 하루 여권' }); }
        catch (e) { if (e.name !== 'AbortError') throw e; } // 사용자가 공유 창을 닫은 건 오류가 아님
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
    } catch {
      alert('이미지를 만들지 못했어요. 화면을 길게 눌러 캡처해 주세요.');
    } finally {
      btn.disabled = false; btn.textContent = label;
    }
  };
  $('#copy').onclick = async () => {
    const url = location.origin + location.pathname;
    try { await navigator.clipboard.writeText(url); $('#copy').textContent = '복사했어요'; }
    catch { prompt('이 링크를 복사하세요', url); }
  };
  $('#to-history').onclick = () => { renderHistory(); show('s-history'); };
  $('#h-home').onclick = () => { renderWelcome(); show('s-intro'); };
  $('#h-today').onclick = goToday;
  $('#dex').onclick = (e) => { const id = e.target.closest('button')?.dataset.dex; if (id) showDex(id); };
  $('#h-clear').onclick = () => {
    if (!confirm('이 기기에 저장된 여권 기록을 모두 지울까요? 되돌릴 수 없어요.')) return;
    try { localStorage.removeItem(HIST_KEY); } catch {}
    renderHistory();
  };
  $('#restart').onclick = () => { state.picked.clear(); $('#nick').value = ''; $('#copy').textContent = '링크 복사'; syncPicked(); show('s-pick'); };
}
init();
