/* app.js — 화면 (검색 · 결과 · 사양서 · 테이블 · 폴더 설정) */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trim = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const has = (text, t) => String(text ?? '').toLowerCase().includes(t.toLowerCase());
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
function hl(text, toks) {
  let h = esc(text);
  if (!toks || !toks.length) return h;
  const re = new RegExp('(' + toks.filter(Boolean).map((t) => reEsc(esc(t))).join('|') + ')', 'gi');
  return h.replace(re, '<mark>$1</mark>');
}
/* 문장 끝 줄바꿈: 마침표(.) 뒤에 글이 이어지면 다음 문장은 새 줄로. 숫자 뒤 마침표(1. · 1.5 · V1.0)는 그대로 */
const SENT_RE = /([^\d\s.])\.(\)?)[ \t]+(?=\S)/g;
// 원문에 있던 줄바꿈도 살린다 (엑셀 칸 안의 Alt+Enter)
const sent = (h) => String(h ?? '').replace(/\r?\n/g, '<br>').replace(SENT_RE, '$1.$2<br>');
const sentTxt = (t) => String(t ?? '').replace(/\r\n/g, '\n').replace(SENT_RE, '$1.$2\n');
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
window.go = (h) => { if (location.hash === h) render(); else location.hash = h; };
const link = (...segs) => '#/' + segs.map((s) => encodeURIComponent(s)).join('/');

/* ---------------- 상태 ---------------- */
let IDX = null, S = [], L = [], BYKEY = {}, TBL = {}, OLDT = {}, PROJ = {}, DEMO = false; // L = 최신 판(대표)만
// 보일 이름: { '프로젝트': '보일 이름', '프로젝트/작업공간': '보일 이름' } — 이 브라우저에만
let PNAME = {}; try { PNAME = JSON.parse(ls.get('sf.pname') || '{}') || {}; } catch (e) { PNAME = {}; }
const pName = (p) => (!DEMO && PNAME[p]) || p;
// 프로젝트 묶음: { '원래 프로젝트': '묶음 이름' } — 여러 폴더(예: 목업빌더 시절 · 컨설턴트 사양서 도구)를 한 프로젝트로 보고 찾는다 · 이 브라우저에만
let PMERGE = {}; try { PMERGE = JSON.parse(ls.get('sf.pmerge') || '{}') || {}; } catch (e) { PMERGE = {}; }
// 묶은 프로젝트의 작업공간 → [원래 프로젝트, 원래 작업공간] (이름 바꾸기 · 겹친 작업공간 이름 풀이용)
let WRAW = {};
const wName = (p, w) => {
  if (p && typeof p === 'object') { w = p.workspace; p = p.project; }
  if (DEMO) return w;
  const r = WRAW[p + '/' + w];
  if (PNAME[p + '/' + w] || !r) return PNAME[p + '/' + w] || w;
  const base = PNAME[r[0] + '/' + r[1]] || r[1];
  // 묶은 프로젝트들에 같은 이름의 작업공간이 있으면 어느 프로젝트 것인지 붙여 가른다
  return r[2] ? `${base} · ${pName(r[0])}` : base;
};
// 같은 프로그램 연결을 사람이 고친 것 — cut = 떼어 놓은 짝 · add = 직접 이은 짝 (짝 = 사양서 자리 두 개) — 이 브라우저에만
let PLINK = { cut: [], add: [] }; try { const v = JSON.parse(ls.get('sf.plink') || 'null'); if (v) PLINK = { cut: v.cut || [], add: v.add || [] }; } catch (e) {}
const savePlink = () => ls.set('sf.plink', JSON.stringify(PLINK));
// 사양서 자리 = 원래 프로젝트 · 모듈 · 이름 · 원래 작업공간 (판이 바뀌어도 · 프로젝트를 묶어도 그대로라 연결 고친 것이 남는다)
const nidOf = (s) => [s.projectRaw || s.project, s.module, s.name.replace(/\s/g, ''), s.workspaceRaw ?? s.workspace].join('\u0001');
const pairK = (a, b) => (a < b ? a + '\u0002' + b : b + '\u0002' + a);
// 같은 프로그램으로 볼 이름: 빈칸 · 끝의 (S) · - _ · . 를 빼고 대소문자 무시
const looseName = (n) => String(n || '').replace(/\s/g, '').replace(/\(S\)$/i, '').replace(/[-_·.]/g, '').toUpperCase();
let scope = ls.get('sf.scope') || '';
const KIND = { name: '화면 이름', col: '컬럼', tbl: '테이블', sql: '쿼리', logic: '로직', svc: '서비스', cmb: '콤보', ov: '요약', memo: '결정 메모', req: '요청 글', rev: '검토', hist: '변경 이력', full: '본문', ev: '근거', old: '옛 판에만' };
const KC = { col: 'var(--k-col)', tbl: 'var(--k-tbl)', sql: 'var(--k-sql)', logic: 'var(--k-logic)', svc: 'var(--k-svc)', cmb: 'var(--k-cmb)', ev: 'var(--ok)', old: 'var(--warn)' };
const kindTag = (k) => `<span class="kind" style="--kc:${KC[k] || 'var(--k-etc)'}">${KIND[k]}</span>`;
const MODN = { APPR: '결재', BC: '기준정보', BA: '기준정보', IM: '재고', MM: '구매', PP: '생산', SD: '영업', QM: '품질', FI: '재무', CO: '원가', HR: '인사', AC: '회계' };
// 모듈 배지 색 — 흰 글자와 대비 4.5:1 이상 (밝게 · 어둡게 둘 다)
const MODC = { SD: '#1d4ed8', MM: '#047857', IM: '#b45309', PP: '#be123c', BC: '#475569', APPR: '#6d28d9', QM: '#0e7490', FI: '#4338ca', CO: '#a21caf', HR: '#c2410c' };
function modColor(m) { if (MODC[m]) return MODC[m]; let h = 0; for (const c of m || '') h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 60% 34%)`; }
const modTag = (m) => `<span class="mod" style="--mc:${modColor(m)}" title="${esc(MODN[m] || m)}">${esc(m || '?')}</span>`;
const crudHtml = (c) => `<span class="crud">${'CRUD'.split('').map((x) => `<i class="${x} ${c && c.includes(x) ? 'on' : ''}">${x}</i>`).join('')}</span>`;
const tblHtml = (t) => `<span class="tbl" title="누르면 자세히 보기 · 복사 메뉴 (Ctrl + 클릭 = 바로 테이블 보기)" onclick="event.stopPropagation();go('${link('t', t)}')">${esc(t)}</span>`;
const srcChip = (s) => s.source === '수기' ? '<span class="chip src-m" title="도구 밖에서 만든 사양서">수기</span>' : '<span class="chip src-t" title="컨설턴트 사양서 도구로 만든 사양서">도구</span>';
const pidTxt = (s) => (s.programId === '미정' || !s.programId ? 'ID 미정' : s.programId);
/* 판 이름: 1 → 초판 · 2 → 2판 … (0 = 아직 모름 — 새 판 규칙으로 동기화하기 전 색인) */
const revName = (n) => (!n ? '' : +n === 1 ? '초판' : n + '판');
const dateTxt = (s) => [s.confirmedAt || '날짜 없음', revName(s.rev)].filter(Boolean).join(' · ');
const revTag = (s) => (s.rev ? `<span class="chip rev${s.rev > 1 ? ' up' : ''}" title="사양서 판 — 위가 최신">${revName(s.rev)}</span>` : '');
function mergeCrud(a, b) { const set = new Set(((a || '') + (b || '')).replace(/[^CRUD]/g, '').split('')); return 'CRUD'.split('').filter((x) => set.has(x)).join(''); }

/* 쿼리 파일 한 개가 쓰는 테이블 { 테이블ID: CRUD } — FROM·JOIN=R · INSERT=C · UPDATE·MERGE=U · DELETE=D */
function sqlTblOf(f) {
  const m = {};
  const t = String((f && f.text) || '').replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const x of t.matchAll(/\b(FROM|JOIN|INTO|UPDATE|MERGE(?:\s+INTO)?|DELETE(?:\s+FROM)?)\s+(?:\[?dbo\]?\.)?\[?([A-Za-z][A-Za-z0-9_]{2,})\]?/gi)) {
    const id = x[2].toUpperCase();
    if (!id.includes('_') || /^(UFN|USP|FN)_/.test(id)) continue;
    const k = x[1].toUpperCase();
    m[id] = (m[id] || '') + (k.startsWith('DELETE') ? 'D' : k === 'INTO' ? 'C' : k === 'UPDATE' || k.startsWith('MERGE') ? 'U' : 'R');
  }
  return m;
}
function prepare(index) {
  IDX = index; S = index.specs || [];
  S.forEach((s, i) => {
    s.i = i;
    ['columns', 'tables', 'mockups', 'sql', 'outputs', 'prompts', 'reviews', 'files', 'revisions', 'history', 'layout', 'same', 'services', 'combos', 'func', 'tech', 'tests', 'base', 'related', 'olds'].forEach((k) => (s[k] = s[k] || []));
    s.source = s.source || '도구'; s.workspace = s.workspace || ''; s.module = s.module || '?';
    // 원래 프로젝트 · 작업공간은 처음 한 번 남겨 두고, 묶음이 있으면 묶음 이름으로 본다 (다시 준비해도 원래 값에서 시작)
    if (s.projectRaw === undefined) { s.projectRaw = s.project || ''; s.workspaceRaw = s.workspace; }
    s.project = (!DEMO && PMERGE[s.projectRaw]) || s.projectRaw; s.workspace = s.workspaceRaw;
    // 판 번호: 새 색인은 rev 를 담는다. 옛 색인의 도구 사양서 version 은 파일 번호(_n)라 판 수가 아니다 → 모름(0)
    if (!s.rev) s.rev = s.source === '수기' ? s.revisions.length || 1 : DEMO ? s.version || 1 : 0;
    s.revisions.forEach((r, k) => { if (!r.no) r.no = s.revisions.length - k; });
  });
  // 묶은 프로젝트들에 같은 이름의 작업공간이 있으면 자리를 가른다 (보일 때는 wName 이 프로젝트 이름을 붙임)
  const wsRaws = {}; S.forEach((s) => { const k = s.project + '/' + s.workspaceRaw; (wsRaws[k] = wsRaws[k] || new Set()).add(s.projectRaw); });
  WRAW = {};
  S.forEach((s) => {
    const clash = wsRaws[s.project + '/' + s.workspaceRaw].size > 1;
    if (clash) s.workspace = s.workspaceRaw + ' · ' + s.projectRaw;
    if (s.project !== s.projectRaw || clash) WRAW[s.project + '/' + s.workspace] = [s.projectRaw, s.workspaceRaw, clash];
  });
  BYKEY = {}; S.forEach((s) => (BYKEY[s.key] = s));
  // 같은 프로그램(프로젝트 · 모듈 · 이름이 같은 사양서 — 다른 폴더의 사본 · 옛 판)은 하나로 묶고 최신 판 하나를 대표로 보인다
  const newer = (a, b) => (b.confirmedAt || '').localeCompare(a.confirmedAt || '') || (b.rev || 0) - (a.rev || 0)
    || (b.parsed ? 1 : 0) - (a.parsed ? 1 : 0) || (b.mtime || 0) - (a.mtime || 0) || b.workspace.localeCompare(a.workspace) || a.key.localeCompare(b.key);
  const G = new Map(), cut = new Set(PLINK.cut), subs = [];
  S.forEach((s) => { s.nid = nidOf(s); const k = s.project + '\u0001' + s.module + '\u0001' + s.name.replace(/\s/g, ''); if (!G.has(k)) G.set(k, []); G.get(k).push(s); });
  // 사람이 「따로 보기」로 떼어 놓은 폴더 사본은 다른 프로그램으로 나눈다
  G.forEach((list) => {
    const nodes = [...new Set(list.map((s) => s.nid))];
    if (!nodes.some((a, i) => nodes.slice(i + 1).some((b) => cut.has(pairK(a, b))))) { subs.push(list); return; }
    const up = {}; nodes.forEach((n) => (up[n] = n));
    const top = (x) => (up[x] === x ? x : (up[x] = top(up[x])));
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => { if (!cut.has(pairK(a, b))) up[top(a)] = top(b); }));
    const m = new Map(); list.forEach((s) => { const r = top(s.nid); if (!m.has(r)) m.set(r, []); m.get(r).push(s); });
    subs.push(...m.values());
  });
  subs.forEach((list) => {
    const sorted = [...list].sort(newer), rep = sorted[0];
    list.forEach((s) => {
      s.latest = rep.key; s.isLatest = s === rep; s.copies = sorted.filter((o) => o !== s).map((o) => o.key);
      // old = 대표보다 옛 판 · same = 같은 판이 다른 폴더에도 있음(대표가 아닌 사본)
      s.stale = s === rep ? '' : (rep.confirmedAt || '') > (s.confirmedAt || '') || ((rep.confirmedAt || '') === (s.confirmedAt || '') && (rep.rev || 0) > (s.rev || 0)) ? 'old' : 'same';
    });
  });
  L = S.filter((s) => s.isLatest);
  buildSameProg();
  // 사양서에 이름이 빠진 테이블은 다른 사양서에 적힌 이름을 빌려 쓴다 (빌린 이름은 nameFrom 에 출처를 남긴다)
  const TN = {}; S.forEach((s) => s.tables.forEach((t) => { if (t.id && t.name && !t.nameFrom && !TN[t.id]) TN[t.id] = { name: t.name, from: s.name }; }));
  S.forEach((s) => s.tables.forEach((t) => { if (t.id && !t.name && TN[t.id]) { t.name = TN[t.id].name; t.nameFrom = TN[t.id].from; } }));
  S.forEach((s) => (s.children = S.filter((o) => o.parent === s.key).map((o) => o.i)));
  // 쿼리에서 쓰는 테이블 (FROM·JOIN=R · INSERT=C · UPDATE·MERGE=U · DELETE=D)
  S.forEach((s) => {
    const m = {};
    s.sql.forEach((f) => {
      if (f.aux) return; // 확인 · 검증 · 시뮬레이션 쿼리는 이 화면이 쓰는 테이블로 세지 않는다
      Object.entries(sqlTblOf(f)).forEach(([id, c]) => (m[id] = (m[id] || '') + c));
    });
    s.sqlTables = m;
  });
  PROJ = {}; // 개수는 최신 판만 센다 (옛 판 · 사본만 있는 작업공간도 범위로 고를 수 있게 0 으로 둔다)
  S.forEach((s) => { const p = (PROJ[s.project] = PROJ[s.project] || {}); p[s.workspace] = (p[s.workspace] || 0) + (s.isLatest ? 1 : 0); });
  // 콤보에는 프로젝트만 나온다 — 예전에 고른 작업공간 범위는 그 프로젝트 범위로 넓힌다
  if (scope && scope.startsWith('w:')) { scope = 'p:' + scope.slice(2).split('/')[0]; ls.set('sf.scope', scope); }
  if (!scopeValid(scope)) scope = '';
  buildRelations();
  rebuild();
  try { buildEvidence(); } catch (e) { console.warn('근거 계산 실패', e); EV = { items: [], bySpec: {}, homes: [], srcs: [] }; }
  try { buildTdict(); } catch (e) { console.warn('테이블 사전 계산 실패', e); TD = { byP: {}, all: {}, std: {}, eff: {}, last: '' }; }
}

/* ---------------- 같은 프로그램 · 다른 사양서 ----------------
 * 프로그램ID 는 개발 단계에서야 나오므로 같은 프로그램인지는 이름으로 가린다.
 * 프로젝트가 같고 이름(빈칸 · 끝의 (S) · - _ · . 뺌)이 같으면 같은 프로그램 — 모듈 · 폴더 · 도구/수기(목업빌더 · 컨설턴트 사양서 도구)가 달라도.
 * (모듈까지 같은 것은 위에서 이미 한 프로그램으로 묶였다 — 여기는 그래도 따로 남은 것)
 * 잘못 이은 것은 「연결 해제」(cut) · 이름이 달라 못 찾은 것은 「직접 잇기」(add) — 이 브라우저에만 저장 */
function buildSameProg() {
  const cut = new Set(PLINK.cut);
  const nodesOf = {}; S.forEach((s) => (nodesOf[s.latest] = nodesOf[s.latest] || new Set()).add(s.nid));
  L.forEach((r) => { r.nodes = [...(nodesOf[r.key] || [r.nid])]; r.sameProg = []; });
  const isCut = (a, b) => a.nodes.some((x) => b.nodes.some((y) => cut.has(pairK(x, y))));
  const put = (a, b, how) => { if (a === b || a.project !== b.project) return; const e = a.sameProg.find((x) => x.key === b.key); if (e) { if (how === '직접') e.how = how; } else a.sameProg.push({ key: b.key, how }); };
  const byLoose = new Map();
  L.forEach((r) => { const k = r.project + '\u0001' + looseName(r.name); if (!byLoose.has(k)) byLoose.set(k, []); byLoose.get(k).push(r); });
  byLoose.forEach((list) => list.forEach((a) => list.forEach((b) => { if (a !== b && !isCut(a, b)) put(a, b, '이름'); })));
  PLINK.add.forEach((p) => { const [x, y] = p.split('\u0002'); const a = repOfNid(x), b = repOfNid(y); if (a && b && a !== b) { put(a, b, '직접'); put(b, a, '직접'); } });
  L.forEach((r) => r.sameProg.sort((p, q) => (BYKEY[q.key].confirmedAt || '').localeCompare(BYKEY[p.key].confirmedAt || '') || BYKEY[p.key].name.localeCompare(BYKEY[q.key].name)));
  S.forEach((s) => { if (!s.isLatest) { const r = BYKEY[s.latest]; s.sameProg = r ? r.sameProg : []; s.nodes = r ? r.nodes : [s.nid]; } });
}
function repOfNid(n) { const s = S.find((o) => o.nid === n); return s ? BYKEY[s.latest] : null; }
const spList = (s) => (s.sameProg || []).map((e) => ({ ...e, t: BYKEY[e.key] })).filter((e) => e.t);
/* 이 프로그램과 떼어 놓은 상대 — 상대 자리마다 하나 (상대 사양서가 지금 없으면 자리 이름만) */
function spCutList(s) {
  const mine = new Set(s.nodes || [s.nid]), m = new Map();
  PLINK.cut.forEach((p) => {
    const [x, y] = p.split('\u0002'), other = mine.has(x) ? y : mine.has(y) ? x : null;
    if (!other || mine.has(other)) return;
    const r = repOfNid(other), k = r ? r.key : other;
    if (!m.has(k)) { const [, mod, nm, ws] = other.split('\u0001'); m.set(k, { k, r, nid: other, mod, nm, ws }); }
  });
  return [...m.values()];
}
// 고친 뒤 다시 그려도 보던 자리를 지킨다
function rePrepare(msg) { const y = window.scrollY; prepare(IDX); render(); window.scrollTo(0, y); if (msg) toast(msg); }
const progOfKey = (k) => BYKEY[(BYKEY[k] || {}).latest] || BYKEY[k];
// 연결 해제: 두 프로그램의 자리끼리 모두 떼어 놓는다 (직접 이은 것도 지움)
window.spUnlink = (aKey, bKey) => {
  const a = progOfKey(aKey), b = progOfKey(bKey); if (!a || !b) return;
  const pairs = new Set(); a.nodes.forEach((x) => b.nodes.forEach((y) => pairs.add(pairK(x, y))));
  PLINK.add = PLINK.add.filter((p) => !pairs.has(p));
  // 직접 이은 것(이름이 다름)은 이은 것만 지우면 끝 — 이름이 같아 자동으로 이어진 것만 떼어 놓은 짝으로 남긴다
  const byName = a.project === b.project && looseName(a.name) === looseName(b.name);
  if (byName) pairs.forEach((p) => { if (!PLINK.cut.includes(p)) PLINK.cut.push(p); });
  savePlink(); rePrepare(byName ? `「${b.name}」 연결을 해제했습니다 — 「떼어 놓은 것」에서 되돌릴 수 있습니다` : `「${b.name}」 직접 이은 것을 풀었습니다`);
};
// 따로 보기: 같은 프로그램으로 묶인 다른 폴더 사본을 떼어 다른 프로그램으로
window.spSplit = (key) => {
  const s = BYKEY[key]; if (!s) return;
  const others = [...new Set(S.filter((o) => o.latest === s.latest && o.nid !== s.nid).map((o) => o.nid))];
  others.forEach((y) => { const p = pairK(s.nid, y); if (!PLINK.cut.includes(p)) PLINK.cut.push(p); });
  PLINK.add = PLINK.add.filter((p) => !others.some((y) => p === pairK(s.nid, y)));
  savePlink(); rePrepare(`「${wName(s)}」 사양서를 따로 떼어 보입니다 — 「떼어 놓은 것」에서 되돌릴 수 있습니다`);
};
// 다시 잇기: 떼어 놓은 짝을 지운다 (이름이 같으면 다시 같은 프로그램으로 보임)
// (자리 이름에는 구분 글자가 들어 있어 화면에서는 「떼어 놓은 것」 목록의 순번만 넘긴다)
window.spRelink = (key, i) => {
  const a = progOfKey(key), c = BYKEY[key] && spCutList(BYKEY[key])[i]; if (!a || !c) return;
  const otherNid = c.nid;
  const r = repOfNid(otherNid), on = new Set([otherNid, ...(r ? r.nodes : [])]);
  PLINK.cut = PLINK.cut.filter((p) => { const [x, y] = p.split('\u0002'); return !((a.nodes.includes(x) && on.has(y)) || (a.nodes.includes(y) && on.has(x))); });
  savePlink(); rePrepare('다시 이었습니다');
};
window.spLink = (aKey, bKey) => {
  const a = progOfKey(aKey), b = progOfKey(bKey); if (!a || !b || a === b) return;
  const pairs = new Set(); a.nodes.forEach((x) => b.nodes.forEach((y) => pairs.add(pairK(x, y))));
  PLINK.cut = PLINK.cut.filter((p) => !pairs.has(p));
  const p = pairK(a.nid, b.nid); if (!PLINK.add.includes(p)) PLINK.add.push(p);
  savePlink(); closeModal(); rePrepare(`「${b.name}」 을(를) 같은 프로그램으로 이었습니다`);
};
// 직접 잇기 고르기 창: 같은 프로젝트의 다른 프로그램(최신 판)
window.spPick = (key) => {
  const s = progOfKey(key); if (!s) return;
  const have = new Set([s.key, ...spList(s).map((e) => e.key)]);
  const cand = L.filter((o) => o.project === s.project && !have.has(o.key)).sort((a, b) => a.name.localeCompare(b.name));
  const row = (o) => `<li data-k="${esc(o.key)}" data-q="${esc((o.name + ' ' + o.module + ' ' + pidTxt(o) + ' ' + wName(o)).toLowerCase())}">${modTag(o.module)}<a onclick="spLink('${esc(s.key)}','${esc(o.key)}')">${esc(o.name)}</a><span class="r">${srcChip(o)}<span class="muted small">${esc(wName(o))} · ${esc(dateTxt(o))}</span></span></li>`;
  openModal('같은 프로그램 직접 잇기', `<div class="sppick"><div class="muted small">「${esc(s.name)}」 과(와) 같은 프로그램인 사양서를 고르세요. 이름이 달라 자동으로 못 찾은 것을 잇습니다 (이 브라우저에만 저장).</div>
    <input id="spq" placeholder="이름 · 모듈 · 프로그램ID · 폴더로 좁히기" autocomplete="off" spellcheck="false"><ul class="list" id="spl">${cand.map(row).join('') || '<li class="muted">이을 사양서가 없습니다</li>'}</ul></div>`);
  $('modal').classList.add('sm');
  const q = $('spq'); q.focus();
  q.oninput = () => { const v = q.value.trim().toLowerCase(); document.querySelectorAll('#spl li[data-q]').forEach((li) => (li.style.display = !v || v.split(/\s+/).every((w) => li.dataset.q.includes(w)) ? '' : 'none')); };
};
const spHow = (h) => (h === '직접' ? '<span class="chip sphow d" title="사람이 직접 이음">직접 이음</span>'
  : h === '사본' ? '<span class="chip sphow" title="프로젝트 · 모듈 · 이름이 같아 한 프로그램의 다른 폴더 사본으로 묶임 — 떼려면 「따로 보기」">한 프로그램 · 다른 폴더</span>'
  : '<span class="chip sphow" title="이름이 같아 같은 프로그램으로 봄 (빈칸 · 끝의 (S) 무시)">이름 같음</span>');
/* 한 프로그램으로 묶인 다른 폴더 사본 (같은 폴더의 옛 판은 뺌) — 「같은 프로그램」 표시에 함께 센다 */
const cpOther = (s) => s.copies.map((k) => BYKEY[k]).filter((o) => o && o.nid !== s.nid)
  .filter((o, i, a) => a.findIndex((x) => x.nid === o.nid) === i)          // 폴더마다 하나(가장 새 판)
  .map((o) => ({ t: o, how: '사본' }));
const spAll = (s) => [...spList(s), ...cpOther(s)];
const spMeta = (o) => `${srcChip(o)}<span class="muted small">${esc(wName(o))} · ${esc(dateTxt(o))}</span>`;
/* 사양서 · 미리보기 위 한 줄: 같은 프로그램의 다른 사양서로 바로 */
function spBar(s, compact) {
  const sp = spAll(s); if (!sp.length) return '';
  return `<div class="spbar"><span class="spl" title="프로그램 이름이 같은(또는 직접 이은) 다른 폴더 · 다른 도구의 사양서">같은 프로그램 · 다른 사양서 ${sp.length}</span>${sp.map((e) => `<a class="spi" onclick="event.stopPropagation();go('${link('s', e.t.key)}')" title="${esc(e.t.name)} — ${esc(e.t.source)} · ${esc(wName(e.t))} · ${esc(dateTxt(e.t))}${e.how === '직접' ? ' · 직접 이음' : e.how === '사본' ? ' · 한 프로그램 · 다른 폴더' : ''}">${modTag(e.t.module)}<b>${esc(e.t.name)}</b><span>${esc(e.t.source)} · ${esc(trim(wName(e.t), 14))} · ${esc(e.t.confirmedAt || '날짜 없음')}</span></a>`).join('')}${compact ? '' : `<a class="spm small" onclick="document.getElementById('spcard')?.scrollIntoView({block:'center'})">관리</a>`}</div>`;
}

/* ---------------- 연관 프로그램 ----------------
 * 사양서 글(요약 · 로직 · 컬럼 설명 · 서비스 · 메모 · 연관 프로그램 · 이력 · 요청 글)에 다른 사양서의
 * 화면 이름 · 프로그램ID · 요구ID 가 나오면 연관으로 본다. 그 줄의 말로 어떤 연관인지 가른다.
 * 같은 프로젝트 안에서만 · 대상은 최신 판(대표) · 자기 자신 · 같은 프로그램 사본 · 본 화면 ↔ 팝업은 뺀다(따로 보임). */
const RTYPES = [
  ['재사용', /재사용|재활용|공통\s*(?:으로)?\s*(?:사용|활용)|그대로\s*(?:사용|씀|쓴)/],
  ['기준', /기준\s*화면|기반|복사|본떠|베이스|기준으로/],
  ['참조', /참조/],
  ['참고', /참고|같은\s*방식|[와과]\s*같|같음|동일|처럼/],
  ['호출', /호출|팝업|열기|열어|열림|열린|엽니다|연다|띄우|띄움|이동|링크|누르면|클릭|더블/],
  ['연계', /연동|연계|전달|넘겨|넘김|넘어|가져와|가져온|받아\s*온|이어/],
];
const RORDER = ['같은 프로그램', '재사용', '기준', '참조', '참고', '호출', '연계', '같은 기준 화면', '연관', '언급'];
const RCOL = { '같은 프로그램': 'var(--sp)', 재사용: 'var(--ok)', 기준: 'var(--brand)', 참조: 'var(--k-svc)', 참고: 'var(--k-cmb)', 호출: 'var(--k-col)', 연계: 'var(--k-tbl)', '같은 기준 화면': 'var(--k-logic)', 연관: 'var(--k-sql)', 언급: 'var(--k-etc)' };
const relTag = (t) => `<span class="rt" style="--rc:${RCOL[t] || 'var(--k-etc)'}">${esc(t)}</span>`;
const WORDCH = /[0-9A-Za-z_가-힣]/;
const PARTICLE = /^(?:에서|에게|에는|에도|에|의|을|를|과|와|으로|로|은|는|이|가|도|만|화면|팝업|프로그램|사양서)/;
function relSources(s) {
  const out = [];
  const put = (loc, t) => { t = String(t ?? '').trim(); if (t) out.push([loc, t.length > 700 ? t.slice(0, 700) : t]); };
  put('요약', s.overview); put('화면 구성', s.screenDesc);
  s.func.forEach((l) => put('기능 로직', l)); s.tech.forEach((l) => put('기술 로직', l));
  s.columns.forEach((c) => put('화면 컬럼', [c.label, c.desc, c.source].filter(Boolean).join(' — ')));
  s.services.forEach((v) => put('서비스', [v.id, v.name, v.note].filter(Boolean).join(' '))); s.combos.forEach((v) => put('콤보', [v.usedBy, v.name].filter(Boolean).join(' ')));
  s.tables.forEach((t) => put('테이블 쓰임', t.note));
  (s.memo || '').split('\n').forEach((l) => put('결정 메모', l));
  s.related.forEach((l) => put('연관 프로그램', l));
  s.history.forEach((h) => put('변경 이력', [].concat(h).join(' · ')));
  s.prompts.forEach((f) => (f.text || '').split('\n').forEach((l) => put('요청 글', l)));
  return out;
}
function buildRelations() {
  S.forEach((s) => { s.relOut = []; s.relIn = []; });
  const byProj = {}; L.forEach((s) => (byProj[s.project] = byProj[s.project] || []).push(s));
  Object.entries(byProj).forEach(([p, targets]) => {
    // 찾을 말 → 대상 사양서들. 말 종류: n = 이름 그대로(…(S) 포함) · b = (S) 뗀 이름 · i = 프로그램ID · 요구ID
    const terms = new Map();
    const addT = (w, kind, t) => { if (!w) return; if (!terms.has(w)) terms.set(w, { kind, ts: new Set() }); terms.get(w).ts.add(t); };
    targets.forEach((t) => {
      if (t.name.length >= 4) addT(t.name, 'n', t);
      const bare = t.name.replace(/\s*\(S\)$/, '');
      if (bare !== t.name && bare.length >= 4) addT(bare, 'b', t);
      if (t.programId && t.programId !== '미정' && /^[A-Z][A-Z0-9]{5,}$/.test(t.programId)) addT(t.programId, 'i', t);
      const rq = /^[A-Z]{2}\d{3}$/.test(t.reqId || '') ? t.reqId : '';
      if (rq) addT(rq, 'i', t);
    });
    if (!terms.size) return;
    const re = new RegExp([...terms.keys()].sort((a, b) => b.length - a.length).map(reEsc).join('|'), 'g');
    const progOf = (x) => (x && BYKEY[x] ? BYKEY[x].latest : null);
    S.filter((s) => s.project === p).forEach((s) => {
      const me = s.latest, par = progOf(s.parent);
      const kids = new Set(S.filter((o) => o.parent && BYKEY[o.parent] && BYKEY[o.parent].latest === me).map((o) => o.latest));
      const found = new Map(); // 대상 key → { types:Set, ev:[] }
      const hit = (t, type, loc, line, term) => {
        if (t.key === me || t.key === par || kids.has(t.key)) return;
        if (!found.has(t.key)) found.set(t.key, { key: t.key, types: new Set(), ev: [] });
        const f = found.get(t.key); f.types.add(type);
        if (f.ev.length < 12 && !f.ev.some((e) => e.line === line)) f.ev.push({ loc, line, term, type });
      };
      relSources(s).forEach(([loc, line]) => {
        for (const m of line.matchAll(re)) {
          const w = m[0], tm = terms.get(w), i = m.index, prev = line[i - 1] || '', next = line.slice(i + w.length);
          if (prev && WORDCH.test(prev)) continue; // 앞 글자가 붙어 있으면 다른 말의 일부
          if (tm.kind === 'i' && next && /^[0-9A-Za-z]/.test(next)) continue;
          if (tm.kind === 'b' && next && WORDCH.test(next[0]) && !PARTICLE.test(next)) continue;
          // (S) 를 뗀 이름이 '표준 …' 이나 '이름(다른 ID)' 꼴이면 표준 화면을 말한 것 — 사이트 사양서가 아니다
          if (tm.kind === 'b' && (/^\s*\((?!S\))/.test(next) || /표준\s*['"‘“\[(]?\s*$/.test(line.slice(Math.max(0, i - 8), i)))) continue;
          // 연관 종류는 그 이름이 나온 문장(앞뒤 한 문장 · 길면 앞 40자 ~ 뒤 50자)의 말로 가른다
          const a = Math.max(line.lastIndexOf('. ', i), line.lastIndexOf('\n', i), line.lastIndexOf(' — ', i), i - 40);
          const z0 = [line.indexOf('. ', i + w.length), line.indexOf('\n', i + w.length), line.indexOf(' — ', i + w.length)].filter((x) => x >= 0);
          const z = Math.min(z0.length ? Math.min(...z0) : line.length, i + w.length + 50);
          const around = line.slice(Math.max(0, a), z).replace(w, ' ');
          const type = (RTYPES.find(([, rx]) => rx.test(around)) || [loc === '연관 프로그램' ? '연관' : '언급'])[0];
          // 이름이 같은 사양서가 여러 모듈에 있으면 같은 모듈 쪽으로 본다
          const ts = [...tm.ts], same = ts.filter((t) => t.module === s.module);
          (same.length ? same : ts).forEach((t) => hit(t, type, loc, line, w));
        }
      });
      // 기준 화면 ID 가 다른 사양서의 프로그램ID 이면 '기준'
      s.base.forEach((b) => targets.forEach((t) => { if (t.programId === b) hit(t, '기준', '기준 화면', '기준 화면 ' + b, b); }));
      s.relOut = [...found.values()].map((f) => ({ key: f.key, types: [...f.types], ev: f.ev }));
    });
    // 들어오는 연관: 최신 판이 말한 것만 (옛 판 · 사본이 말한 것은 빼서 겹치지 않게)
    targets.forEach((s) => s.relOut.forEach((r) => { const t = BYKEY[r.key]; if (t) t.relIn.push({ key: s.key, types: r.types, ev: r.ev }); }));
    // 같은 기준 화면을 쓰는 사양서
    const byBase = {}; targets.forEach((s) => s.base.forEach((b) => (byBase[b] = byBase[b] || []).push(s)));
    targets.forEach((s) => { s.sameBase = []; s.base.forEach((b) => byBase[b].forEach((o) => { if (o !== s && !s.sameBase.some((x) => x.key === o.key)) s.sameBase.push({ key: o.key, base: b }); })); });
  });
  S.forEach((s) => { if (!s.sameBase) s.sameBase = []; });
}
/* 한 사양서의 연관 목록: 대상마다 { t, types, out:[근거], in:[근거], base } — 옛 판 · 사본은 대표의 들어오는 연관을 함께 본다 */
function relList(s) {
  const rep = BYKEY[s.latest] || s, m = new Map();
  const get = (k) => { if (!m.has(k)) m.set(k, { t: BYKEY[k], types: new Set(), out: [], in: [], base: '' }); return m.get(k); };
  s.relOut.forEach((r) => { const e = get(r.key); r.types.forEach((x) => e.types.add(x)); e.out.push(...r.ev); });
  rep.relIn.forEach((r) => { if (r.key === s.key) return; const e = get(r.key); r.types.forEach((x) => e.types.add(x)); e.in.push(...r.ev); });
  (rep.sameBase || []).forEach((r) => { if (r.key === s.key) return; const e = get(r.key); e.types.add('같은 기준 화면'); e.base = r.base; });
  (rep.sameProg || []).forEach((r) => { if (r.key === s.key) return; const e = get(r.key); e.types.add('같은 프로그램'); e.how = r.how; });
  const rank = (e) => Math.min(...[...e.types].map((x) => RORDER.indexOf(x)));
  return [...m.values()].filter((e) => e.t).map((e) => ({ ...e, types: RORDER.filter((x) => e.types.has(x)) }))
    .sort((a, b) => rank(a) - rank(b) || (b.out.length + b.in.length) - (a.out.length + a.in.length) || a.t.name.localeCompare(b.t.name));
}
function scopeValid(sc) { if (!sc) return true; const [k, v] = [sc[0], sc.slice(2)]; if (k === 'p') return !!PROJ[v]; const [p, w] = v.split('/'); return !!(PROJ[p] && PROJ[p][w]); }
function inScope(s, sc = scope) { if (!sc) return true; const v = sc.slice(2); return sc[0] === 'p' ? s.project === v : s.project + '/' + s.workspace === v; }
function scopeLabel(sc = scope) {
  if (!sc) return '전체 프로젝트';
  const v = sc.slice(2); if (sc[0] === 'p') return pName(v);
  const i = v.indexOf('/'); return pName(v.slice(0, i)) + ' › ' + wName(v.slice(0, i), v.slice(i + 1));
}
function rebuild() {
  // 테이블 색인은 최신 판만 센다. 옛 판 · 사본에만 나오는 테이블은 OLDT 에 따로 둔다
  TBL = {}; OLDT = {};
  const add = (id, name, si, crud) => { const e = TBL[id] || (TBL[id] = { id, name: '', specs: {}, cols: {} }); if (!e.name && name) e.name = name; e.specs[si] = mergeCrud(e.specs[si], crud); return e; };
  // OLDT[id] = [{ i: 사양서, no: 옛 판 번호(0 = 최신이 아닌 다른 폴더 사본) }]
  S.filter((s) => inScope(s)).forEach((s) => {
    if (!s.isLatest) new Set([...s.tables.map((t) => t.id), ...s.columns.map((c) => c.tbl), ...Object.keys(s.sqlTables)].filter(Boolean)).forEach((id) => (OLDT[id] = OLDT[id] || []).push({ i: s.i, no: 0 }));
    else s.olds.forEach((o) => new Set((o.lines || []).filter((x) => x[0] === 'tbl').map((x) => x[1].split(/\s/)[0].toUpperCase())).forEach((id) => (OLDT[id] = OLDT[id] || []).push({ i: s.i, no: o.no })));
  });
  L.filter((s) => inScope(s)).forEach((s) => {
    s.tables.forEach((t) => t.id && add(t.id, t.name, s.i, t.crud));
    s.columns.forEach((c) => {
      if (!c.tbl) return;
      const e = add(c.tbl, '', s.i, c.crud || 'R');
      if (c.column && c.column !== '-') (e.cols[c.column] = e.cols[c.column] || []).push({ s: s.i, label: c.label, area: c.area });
    });
    Object.entries(s.sqlTables).forEach(([id, c]) => add(id, '', s.i, c));
  });
}
function setScope(sc) { scope = scope === sc ? scope : sc; ls.set('sf.scope', scope); rebuild(); render(); }
window.setScope = setScope;
function scopeSelect(id) {
  const ps = Object.keys(PROJ).sort();
  if (!ps.length) return '';
  let o = `<option value="">전체 프로젝트 (${L.length})</option>`;
  ps.forEach((p) => {
    const ws = PROJ[p]; const n = Object.values(ws).reduce((a, b) => a + b, 0);
    const mf = mergedFrom(p);
    o += `<option value="p:${esc(p)}"${mf.length > 1 ? ` title="묶음 — ${esc(mf.map(pName).join(' + '))}"` : ''}>${esc(pName(p))} (${n})${mf.length > 1 ? ' ⧉' : ''}</option>`;
  });
  const gear = DEMO ? '' : `<button type="button" class="icon scg" title="폴더 관리 — 프로젝트 묶기 · 이름 바꾸기 · 폴더 위치" onmousedown="this._open=!!document.querySelector('#ctxm[data-fm]')" onclick="openFolderMenu(this)"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>`;
  return `<span class="scwrap"><select class="scope" id="${id}" title="찾을 범위 — 고른 프로젝트 안에서만 찾습니다">${o}</select>${gear}</span>`;
}
function bindScope(id) {
  const el = $(id); if (!el) return; el.value = scope;
  el.onchange = () => setScope(el.value);
}
/* 범위 콤보 옆 톱니바퀴 — 폴더 관련 기능을 따로 모은 메뉴 (메뉴 모양 · 닫기는 복사 메뉴와 같다) */
function openFolderMenu(btn) {
  if (btn._open) { btn._open = false; return; }      // 열려 있을 때 다시 누르면 닫기만
  closeCtx();
  const I = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
  const cur = scope.startsWith('p:') ? scope.slice(2) : '';
  const mf = cur ? mergedFrom(cur) : [];
  const items = [
    ['merge', I('<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/>'), '프로젝트 묶기 · 폴더 위치', Object.keys(PMERGE).length ? `묶음 ${new Set(Object.values(PMERGE)).size}` : ''],
    ['names', I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), '이름 바꾸기', ''],
    ['set', I('<path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'), '폴더 연결 · 설정', ''],
  ];
  const m = document.createElement('div'); m.id = 'ctxm'; m.className = 'ctxm'; m.dataset.fm = '1'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="ctxh"><code>폴더 관리</code><span>${cur ? `지금 범위 ${esc(pName(cur))}${mf.length > 1 ? ` — ${esc(mf.map(pName).join(' + '))}` : ''}` : '지금 범위 전체 프로젝트'}</span></div>` +
    items.map(([k, ic, t, note]) => `<button type="button" role="menuitem" data-k="${k}">${ic}<span>${t}</span>${note ? `<em>${note}</em>` : ''}</button>`).join('');
  document.body.appendChild(m);
  const b = btn.getBoundingClientRect();
  m.style.left = '100px'; m.style.top = '0px';
  const rc = m.getBoundingClientRect(), z = rc.left > 0 ? rc.left / 100 : 1;   // 화면 배율 보정 (복사 메뉴와 같은 방법)
  const vw = document.documentElement.clientWidth;
  m.style.left = Math.max(8, Math.min(b.right - rc.width, vw - rc.width - 8)) / z + 'px';
  m.style.top = (b.bottom + 6) / z + 'px';
  m.onclick = (e) => {
    const t = e.target.closest('button[data-k]'); if (!t) return;
    closeCtx();
    if (t.dataset.k === 'merge') openMerge(); else if (t.dataset.k === 'names') openNames(); else go('#/settings');
  };
  m.querySelector('button')?.focus({ preventScroll: true });
}
window.openFolderMenu = openFolderMenu;
/* 묶은 프로젝트에 든 원래 프로젝트들 */
const mergedFrom = (p) => [...new Set(S.filter((s) => s.project === p).map((s) => s.projectRaw))].sort();

/* ---------------- 실제 폴더 위치 ----------------
 * 브라우저는 PC 의 전체 경로를 알 수 없다 — 연결한 폴더 이름 + 그 안 경로를 보이고,
 * 폴더 · 설정에 「이 폴더의 PC 경로」를 적었으면 전체 경로(D:\…)를 보인다. */
function folderTxt(ref) {
  if (!ref || DEMO) return '';
  const full = SF.fullPath(ref).replace(/[\\/]+$/, '');
  return full.replace(/\//g, ' › ');
}
// 작업공간(원래 프로젝트 · 원래 작업공간) 폴더: 그 안 사양서 폴더들의 공통 앞부분 (연결 폴더마다 하나)
function wsFolders(raw, ws) {
  const by = {};
  S.forEach((s) => { if (s.projectRaw === raw && s.workspaceRaw === ws && s.folder) { const [rid, rel] = s.folder.split('|'); (by[rid] = by[rid] || []).push(rel.split('/')); } });
  return Object.entries(by).map(([rid, list]) => {
    let segs = list[0].slice(0, list.length > 1 ? undefined : -1);
    list.forEach((p) => { let i = 0; while (i < segs.length && segs[i] === p[i]) i++; segs = segs.slice(0, i); });
    return rid + '|' + segs.join('/');
  });
}
const hasAbs = (ref) => { const r = SF.roots.find((x) => x.id === String(ref).split('|')[0]); return !!(r && r.absPath); };
const fpathHtml = (ref, cls) => (ref && !DEMO ? `<span class="fpath ${cls || ''}" onclick="event.stopPropagation();copyPath('${esc(ref)}')" title="실제 폴더 위치 — 누르면 경로 복사${hasAbs(ref) ? '' : ' (폴더 · 설정에 「이 폴더의 PC 경로」를 적으면 D:\\… 전체 경로가 보입니다)'}"><svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>${esc(folderTxt(ref))}</span></span>` : '');

/* 프로젝트 묶기 — 이름이 다른 여러 프로젝트(폴더)를 하나로 보고 그 안에서 찾는다 · 이 브라우저에만 저장 */
function openMerge() {
  const raws = [...new Set(S.map((s) => s.projectRaw))].sort();
  if (!raws.length || DEMO) { toast('먼저 사양서 폴더를 연결하세요'); return; }
  const cnt = {}; S.forEach((s) => (cnt[s.projectRaw] = (cnt[s.projectRaw] || 0) + 1));
  const groups = {}; Object.entries(PMERGE).forEach(([r, g]) => { if (raws.includes(r)) (groups[g] = groups[g] || []).push(r); });
  const wsOf = (r) => [...new Set(S.filter((s) => s.projectRaw === r).map((s) => s.workspaceRaw))].sort();
  const prow = (r) => `<div class="pmrow"><label class="pmh"><input type="checkbox" data-raw="${esc(r)}"><b>${esc(pName(r))}</b>${pName(r) !== r ? `<span class="muted small">원래 이름 ${esc(r)}</span>` : ''}<span class="muted small">사양서 ${cnt[r]}</span>${PMERGE[r] ? `<span class="chip pmg" title="이 묶음으로 보입니다">묶음 ${esc(PMERGE[r])}</span>` : ''}</label>
    <ul class="pmws">${wsOf(r).map((w) => `<li><span class="w">${esc(PNAME[r + '/' + w] || w)}</span>${wsFolders(r, w).map((f) => fpathHtml(f)).join('')}</li>`).join('')}</ul></div>`;
  const h = `<div class="pm"><div class="muted small">같은 고객 프로젝트인데 폴더(예: 목업빌더 시절 폴더 · 컨설턴트 사양서 도구 폴더)가 나뉘어 따로 나오면, 고른 프로젝트를 한 프로젝트로 묶습니다. 묶으면 콤보에 하나로 나오고 그 안에서 찾으며, 이름이 같은 사양서는 같은 프로그램으로 이어집니다. 폴더 · 파일은 그대로이고 이 브라우저에만 저장됩니다.</div>
    ${Object.keys(groups).length ? `<div class="sec">지금 묶음</div>${Object.entries(groups).map(([g, rs]) => `<div class="pmgrp"><b>${esc(g)}</b><span class="muted small">← ${rs.map((r) => esc(pName(r))).join(' + ')}</span><button class="btn ghost sm" data-unmerge="${esc(g)}">풀기</button></div>`).join('')}` : ''}
    <div class="sec">프로젝트 · 실제 폴더 위치</div>${raws.map(prow).join('')}
    <div class="pmact"><input id="pmName" placeholder="묶음 이름 (예: 동아일렉콤)" maxlength="60"><button class="btn pri" id="pmGo">고른 프로젝트 묶기</button><button class="btn ghost" onclick="closeModal()">닫기</button></div></div>`;
  openModal('프로젝트 묶기', h); $('modal').classList.add('sm');
  const name = $('pmName');
  document.querySelectorAll('#mBody [data-raw]').forEach((c) => (c.onchange = () => {
    const on = [...document.querySelectorAll('#mBody [data-raw]:checked')].map((x) => x.dataset.raw);
    // 이름 칸이 비어 있으면 [구] · (구) · 옛 같은 꼬리를 뗀 첫 이름을 넣어 준다
    if (on.length && !name.dataset.typed) name.value = PMERGE[on[0]] || pName(on.find((r) => !/[[(（]\s*구\s*[\])）]|옛|old/i.test(pName(r))) || on[0]).replace(/\s*[[(（]\s*구\s*[\])）]\s*/g, '').trim();
  }));
  name.oninput = () => (name.dataset.typed = name.value ? '1' : '');
  $('pmGo').onclick = () => {
    const on = [...document.querySelectorAll('#mBody [data-raw]:checked')].map((x) => x.dataset.raw);
    const g = name.value.trim().replace(/\//g, '·');
    if (on.length < 2 && !(on.length === 1 && Object.values(PMERGE).includes(g))) { toast('묶을 프로젝트를 둘 이상 고르세요 (있는 묶음에 더할 때는 하나도 됨)'); return; }
    if (!g) { toast('묶음 이름을 적으세요'); name.focus(); return; }
    // 묶음 이름이 묶지 않은 다른 프로젝트 이름과 같으면 그 프로젝트도 함께 묶인다 — 미리 알린다
    const extra = raws.filter((r) => !on.includes(r) && !PMERGE[r] && r === g);
    if (extra.length && !confirm(`「${g}」 이름의 프로젝트가 이미 있어 그 프로젝트도 함께 묶입니다. 계속할까요?`)) return;
    [...on, ...extra].forEach((r) => (PMERGE[r] = g));
    ls.set('sf.pmerge', JSON.stringify(PMERGE)); closeModal(); scope = 'p:' + g; ls.set('sf.scope', scope);
    rePrepare(`${on.length + extra.length}개 프로젝트를 「${g}」 로 묶었습니다 — 이 범위 안에서 찾습니다`);
  };
  document.querySelectorAll('#mBody [data-unmerge]').forEach((b) => (b.onclick = () => {
    const g = b.dataset.unmerge; Object.keys(PMERGE).forEach((r) => { if (PMERGE[r] === g) delete PMERGE[r]; });
    ls.set('sf.pmerge', JSON.stringify(PMERGE));
    // 묶음 이름과 같은 원래 프로젝트가 없으면 그 범위는 사라진다 — 전체로 되돌린다
    if (!raws.includes(g) && (scope === 'p:' + g || scope.startsWith('w:' + g + '/'))) { scope = ''; ls.set('sf.scope', ''); } rePrepare(`「${g}」 묶음을 풀었습니다`); openMerge();
  }));
}
window.openMerge = openMerge;

/* 콤보 · 화면에 보일 프로젝트 · 작업공간 이름 — 이 브라우저에만 저장 · 폴더 · 색인은 그대로(원래 이름으로 묶고 찾음) */
function openNames() {
  const ps = Object.keys(PROJ).sort();
  if (!ps.length) { toast('먼저 사양서 폴더를 연결하세요'); return; }
  const row = (k, orig, cur, sub) => `<div class="nmrow${sub ? ' sub' : ''}"><span class="orig" title="원래 이름 (폴더 · 작업공간 정보)">${sub ? '└ ' : ''}${esc(orig)}</span><input data-nk="${esc(k)}" value="${esc(PNAME[k] || '')}" placeholder="${esc(orig)}" maxlength="60"></div>`;
  let h = `<div class="muted small" style="margin-bottom:10px">콤보와 화면에 보일 이름만 바꿉니다. 비우면 원래 이름으로 돌아갑니다. 이 브라우저에만 저장되고 폴더 · 사양서 · 색인은 그대로입니다.</div><div class="nmlist">`;
  ps.forEach((p) => {
    h += row(p, p, PNAME[p], false);
    Object.keys(PROJ[p]).sort().forEach((w) => (h += row(p + '/' + w, w, PNAME[p + '/' + w], true)));
  });
  h += `</div><div class="acts" style="margin-top:14px"><button class="btn pri" id="nmSave">저장</button><button class="btn ghost" id="nmReset">모두 원래 이름으로</button><button class="btn ghost" onclick="closeModal()">취소</button></div>`;
  openModal('프로젝트 · 작업공간 이름 바꾸기', h); $('modal').classList.add('sm');
  $('nmSave').onclick = () => {
    const nx = {};
    document.querySelectorAll('#mBody [data-nk]').forEach((i) => { const v = i.value.trim(); if (v && v !== i.placeholder) nx[i.dataset.nk] = v; });
    PNAME = nx; ls.set('sf.pname', JSON.stringify(PNAME)); closeModal(); render(); toast('이름을 저장했습니다');
  };
  $('nmReset').onclick = () => document.querySelectorAll('#mBody [data-nk]').forEach((i) => (i.value = ''));
}
window.openNames = openNames;

/* ---------------- 검색 ---------------- */
/* 검색어 문법 (조합 검색)
 *   띄어쓰기 · 쉼표   = 모두 포함 (그리고)      S_SO_HDR S_SO_DTL
 *   |  · OR · 또는     = 둘 중 하나라도 포함      S_SO_HDR | S_SO_DTL
 *   -말 · !말          = 이 말이 있는 사양서 제외  S_SO_HDR -S_SO_DTL
 *   "두 단어"          = 띄어쓰기까지 붙은 말
 * 결과: { groups: [[또는로 묶인 말…], …](그룹끼리 그리고), not: [제외할 말…] } */
const OR_WORD = /^(\||or|또는)$/i, AND_WORD = /^(and|그리고|&)$/i;
function parseTerms(str) {
  const groups = [], not = []; let join = false;
  const push = (t, neg) => {
    t = t.trim(); if (!t) return;
    if (neg) { if (!not.some((x) => x.toLowerCase() === t.toLowerCase())) not.push(t); join = false; return; }
    if (join && groups.length) { const g = groups[groups.length - 1]; if (!g.some((x) => x.toLowerCase() === t.toLowerCase())) g.push(t); }
    else groups.push([t]);
    join = false;
  };
  const re = /(-|!)?"([^"]*)"|(\S+)/g; let m;
  while ((m = re.exec(String(str || '')))) {
    if (m[2] !== undefined) { push(m[2], !!m[1]); continue; }
    let w = m[3];
    if (OR_WORD.test(w)) { if (groups.length) join = true; continue; }
    if (AND_WORD.test(w)) { join = false; continue; }
    // 쉼표는 '그리고', 낱말 안의 | 는 '또는'
    w.split(',').forEach((piece, pi) => {
      if (pi > 0) join = false;
      if (!piece || piece === '-' || piece === '!') return;
      const neg = /^[-!]./.test(piece); if (neg) piece = piece.slice(1);
      const alts = piece.split('|');
      alts.forEach((a, ai) => {
        if (ai > 0) { if (groups.length) join = true; }
        if (a) push(a, neg); else if (ai === alts.length - 1 && ai > 0 && groups.length) join = true; // 'A|' 다음 말과 또는
      });
    });
  }
  return { groups, not };
}
const termsPos = (qx) => qx.groups.flat();
const termsEmpty = (qx) => !qx.groups.length && !qx.not.length;
function parseQuery(q) {
  let sc = scope; const rest = [];
  (String(q).match(/-?"[^"]*"|\S+/g) || []).forEach((t) => {
    if (t.startsWith('@') && t.length > 1) {
      const n = t.slice(1).toLowerCase();
      const hit = (orig, shown) => orig.toLowerCase().includes(n) || shown.toLowerCase().includes(n);
      const p = Object.keys(PROJ).find((x) => hit(x, pName(x))) || Object.keys(PROJ).find((x) => mergedFrom(x).some((r) => hit(r, pName(r))));
      if (p) { sc = 'p:' + p; return; }
      for (const pp of Object.keys(PROJ)) { const w = Object.keys(PROJ[pp]).find((x) => hit(x, wName(pp, x))); if (w) { sc = 'w:' + pp + '/' + w; return; } }
    }
    rest.push(t);
  });
  const qx = parseTerms(rest.join(' '));
  return { sc, qx, toks: termsPos(qx) };
}
/* 검색어 풀이를 칩으로: 포함 · 또는 · 제외 */
function termsHtml(qx, o = {}) {
  const chip = (t, cls) => `<span class="qt ${cls}">${esc(t)}</span>`;
  const parts = qx.groups.map((g) => g.length > 1
    ? `<span class="qor">${g.map((t) => chip(t, 'inc')).join('<span class="qop">또는</span>')}</span>`
    : chip(g[0], 'inc'));
  let h = parts.join(o.compact ? ' ' : '<span class="qop and">그리고</span>');
  if (qx.not.length) h += `${parts.length ? '<span class="qsep"></span>' : ''}<span class="qop not">제외</span>${qx.not.map((t) => chip(t, 'exc')).join('')}`;
  return h;
}
/* 사양서 한 건의 지금 판 전체 글 (제외 검사용 · 소문자) */
function specText(s) {
  if (s._xt) return s._xt;
  const p = [s.name, s.programId, s.reqId, s.base.join(' '), s.overview, s.memo];
  s.columns.forEach((c) => p.push(c.label, c.column, c.tbl, c.desc, c.source, tdColName(c.tbl, colOf(c), s.project)));
  s.tables.forEach((t) => p.push(t.id, t.name, t.note, tdName(t.id, s.project)));
  [...s.sql, ...s.prompts, ...s.reviews].forEach((f) => p.push(f.name, f.text));
  s.services.forEach((v) => p.push(v.id, v.name, v.note));
  s.combos.forEach((v) => p.push(v.id, v.usedBy, v.name));
  p.push(...s.func, ...s.tech, ...s.layout);
  s.history.forEach((h) => p.push(h.join(' ')));
  if (!s.parsed && s.fulltext) p.push(s.fulltext);
  return (s._xt = p.filter(Boolean).join('\n').toLowerCase());
}
const excluded = (s, not) => not.length > 0 && not.some((t) => specText(s).includes(t.toLowerCase()));
function searchAll(qx, sc) {
  if (Array.isArray(qx)) qx = { groups: qx.map((t) => [t]), not: [] };
  // 제외만 있으면: 범위 안 최신 판 중 그 말이 없는 사양서 모두
  if (!qx.groups.length) return qx.not.length ? L.filter((s) => inScope(s, sc) && !excluded(s, qx.not)).map((s) => ({ s, hits: [], score: 0, rank: 0, others: [] })).sort((a, b) => a.s.name.localeCompare(b.s.name)) : [];
  const toks = termsPos(qx);
  const ok = (cov) => qx.groups.every((g) => g.some((t) => cov.has(t.toLowerCase())));
  const out = [];
  S.filter((s) => inScope(s, sc) && !excluded(s, qx.not)).forEach((s) => {
    const hits = [], covered = new Set();
    const add = (kind, obj, txt, score) => {
      const m = toks.filter((t) => has(txt, t)); if (!m.length) return;
      m.forEach((t) => covered.add(t.toLowerCase()));
      hits.push({ kind, obj, m: m.map((t) => t.toLowerCase()), score: score * m.length * m.length });
    };
    add('name', null, [s.name, s.programId, s.reqId || '', s.base.join(' ')].join(' '), 10);
    s.columns.forEach((c) => add('col', c, [c.label, c.column, c.tbl, c.desc, c.source, tdColName(c.tbl, colOf(c), s.project)].join(' '), toks.some((t) => has(c.column, t) || has(c.tbl, t) || has(c.label, t)) ? 6 : 2));
    s.tables.forEach((t) => add('tbl', t, [t.id, t.name, t.note, tdName(t.id, s.project)].join(' '), 5));
    const addFile = (kind, f, k) => {
      const m = toks.filter((t) => has(f.text, t) || has(f.name, t)); if (!m.length) return;
      m.forEach((t) => covered.add(t.toLowerCase()));
      const line = (f.text || '').split('\n').find((l) => toks.some((t) => has(l, t))) || '';
      hits.push({ kind, obj: { name: f.name, line: line.trim(), key: s.key, k, t: m[0] }, m: m.map((t) => t.toLowerCase()), score: (kind === 'sql' ? (f.aux ? 2 : 3) : 1.5) * m.length * m.length });
    };
    s.sql.forEach((f, k) => addFile('sql', f, k)); s.prompts.forEach((f) => addFile('req', f)); s.reviews.forEach((f) => addFile('rev', f));
    s.services.forEach((v) => add('svc', v, [v.id, v.name, v.note].join(' '), 3));
    s.combos.forEach((v) => add('cmb', v, [v.id, v.usedBy, v.name].join(' '), 3));
    [...s.func, ...s.tech, ...s.layout].forEach((l) => add('logic', l, l, 1.5));
    if (s.overview) add('ov', s.overview, s.overview, 4);
    if (s.memo) s.memo.split('\n').filter((l) => l.trim().startsWith('-')).forEach((l) => add('memo', l, l, 1));
    s.history.forEach((h) => add('hist', h.join(' · '), h.join(' '), 1));
    if (!s.parsed && s.fulltext) s.fulltext.split('\n').forEach((l) => add('full', l, l, 1));
    if (s.isLatest) evOkOf(s).forEach((x) => add('ev', `${evMD(x.src.date)} ${evShort(x.src)} · ${x.line.t}`, x.line.t + ' ' + x.src.title + ' ' + (x.memo || ''), 1.5));
    if (ok(covered)) {
      hits.sort((a, b) => b.score - a.score);
      out.push({ s, hits, score: hits.reduce((a, h) => a + h.score, 0) });
      return;
    }
    // 지금 판에 없는 말이 옛 판에 있으면: 가장 최근 옛 판부터 보고 '옛 판에만 있음' 으로 낸다
    for (const o of [...s.olds].sort((a, b) => b.no - a.no)) {
      const oc = new Set(covered), oh = [];
      (o.lines || []).forEach(([k, t]) => {
        const m = toks.filter((x) => has(t, x)); if (!m.length) return;
        m.forEach((x) => oc.add(x.toLowerCase()));
        if (m.some((x) => !covered.has(x.toLowerCase()))) oh.push({ kind: 'old', obj: { sub: k, line: t, rev: o }, m: m.map((x) => x.toLowerCase()), score: m.length * m.length });
      });
      if (ok(oc)) {
        hits.sort((a, b) => b.score - a.score);
        const all = [...oh, ...hits];
        // 옛 판에만 있는 말 = 지금 판으로는 못 채운 그룹에서 옛 판이 채운 말
        const onlyOld = qx.groups.filter((g) => !g.some((t) => covered.has(t.toLowerCase()))).flatMap((g) => g.filter((t) => oc.has(t.toLowerCase())));
        out.push({ s, hits: all, score: all.reduce((a, h) => a + h.score, 0) * 0.5, oldRev: o, onlyOld });
        break;
      }
    }
  });
  // 같은 프로그램은 한 줄만: 최신 판 > 최신이 아닌 사본 > 최신 판의 옛 판 > 사본의 옛 판 순으로 고른다
  const best = new Map();
  out.forEach((r) => {
    r.rank = (r.oldRev ? 2 : 0) + (r.s.isLatest ? 0 : r.s.stale === 'same' ? 0.5 : 1);
    const b = best.get(r.s.latest);
    if (!b || r.rank < b.rank || (r.rank === b.rank && r.score > b.score)) best.set(r.s.latest, r);
  });
  const res = [...best.values()];
  res.forEach((r) => (r.others = out.filter((x) => x !== r && x.s.latest === r.s.latest).map((x) => x.s.key)));
  // 지금 판에서 찾은 것을 먼저, 옛 판에만 있는 것은 뒤에 (각각 점수 순)
  return res.sort((a, b) => (a.rank >= 2) - (b.rank >= 2) || b.score - a.score);
}

/* ---------------- 라우팅 ---------------- */
let fSrc = null, fMod = null, fKind = null, selKey = null;
/* 뒤로 · 앞으로: 브라우저 기록 칸마다 번호(history.state.sfi)를 붙여 지금 위치(NAVI) · 처음(NAVB) · 끝(NAVM)을 안다.
 * 새 주소로 가면 그 뒤 기록은 브라우저가 지우므로 끝 = 지금. 새로 고침해도 sessionStorage 로 이어 간다. */
const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
const stIdx = () => (history.state && typeof history.state.sfi === 'number' ? history.state.sfi : null);
let NAVI = stIdx(), NAVB, NAVM;
if (NAVI === null) { NAVI = 0; try { history.replaceState({ ...(history.state || {}), sfi: 0 }, ''); } catch (e) {} NAVB = 0; NAVM = 0; }
else { NAVB = Math.min(+ss.get('sf.navb') || 0, NAVI); NAVM = Math.max(+ss.get('sf.navm') || 0, NAVI); }
function track() {
  const i = stIdx();
  if (i === null) { NAVI = NAVI + 1; NAVM = NAVI; try { history.replaceState({ ...(history.state || {}), sfi: NAVI }, ''); } catch (e) {} }
  else { NAVI = i; if (i < NAVB) NAVB = i; if (i > NAVM) NAVM = i; }
  ss.set('sf.navb', NAVB); ss.set('sf.navm', NAVM);
}
const canBack = () => NAVI > NAVB, canFwd = () => NAVI < NAVM;
function updateBack() { updateFab(); }   // 뒤로 · 앞으로는 오른쪽 아래 이동 버튼에만 있다
function goBack() { if (canBack()) history.back(); else go('#/'); }
function goFwd() { if (canFwd()) history.forward(); }
window.addEventListener('hashchange', () => { track(); render(); });
ss.set('sf.navb', NAVB); ss.set('sf.navm', NAVM);

/* 오른쪽 아래 세로 버튼: 처음 · 뒤로 · 앞으로(뒤로 간 뒤에만) · 맨 위 · 맨 아래 */
const FAB_ICON = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  fwd: '<path d="M9 6l6 6-6 6"/>',
  top: '<path d="M6 5h12"/><path d="M12 19V9"/><path d="M7 13l5-5 5 5"/>',
  bot: '<path d="M6 19h12"/><path d="M12 5v10"/><path d="M7 11l5 5 5-5"/>',
  fav: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  rec: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};
let fpTab = 'fav', fpQ = ''; // 즐겨찾기 · 최근 본 창의 칸 · 거르기 말
(() => {
  const f = document.createElement('nav'); f.className = 'fab'; f.id = 'fab'; f.setAttribute('aria-label', '화면 이동');
  const B = (k, t) => `<button type="button" data-f="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24">${FAB_ICON[k]}</svg>${k === 'fav' || k === 'rec' ? '<span class="fbn" hidden></span>' : ''}</button>`;
  f.innerHTML = B('fav', '즐겨찾기 — 별 단추로 모은 사양서') + B('rec', '최근 본 사양서') + '<i class="fsep" aria-hidden="true"></i>'
    + B('home', '처음 화면') + B('back', '뒤로 (Alt + ←)') + B('fwd', '앞으로 (Alt + →)') + B('top', '맨 위로') + B('bot', '맨 아래로');
  document.body.appendChild(f);
  const scroller = () => document.scrollingElement || document.documentElement;
  f.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.f;
    if (k === 'fav' || k === 'rec') {
      // 같은 창이 이미 열려 있으면 닫기(토글) · 다른 칸이면 그 칸으로
      if ($('modal').classList.contains('on') && $('fpBox') && fpTab === k) { closeModal(); return; }
      if ($('fpBox')) { fpTab = k; drawFavPop(); return; }
      openFavPop(k); return;
    }
    if (k === 'home') go('#/');
    else if (k === 'back') goBack();
    else if (k === 'fwd') goFwd();
    else if (k === 'top' || k === 'bot') {
      const smooth = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      const el = scroller(), y0 = el.scrollTop, to = () => (k === 'top' ? 0 : el.scrollHeight);
      window.scrollTo({ top: to(), behavior: smooth ? 'smooth' : 'auto' });
      // 부드러운 스크롤이 시작도 못 했으면(배율 · 백그라운드 등) 바로 이동
      if (smooth) setTimeout(() => { if (Math.abs(el.scrollTop - y0) < 1) window.scrollTo({ top: to(), behavior: 'auto' }); }, 700);
    }
    [150, 600, 1200].forEach((t) => setTimeout(updateFab, t)); // 스크롤 이벤트가 늦거나 빠져도 상태를 맞춤
  });
  window.addEventListener('scroll', updateFab, { passive: true });
  window.addEventListener('scrollend', updateFab);
  window.addEventListener('resize', updateFab);
  new ResizeObserver(updateFab).observe(document.body);
})();
/* 테이블 이름 · 컬럼 · 프로그램ID 같은 말을 누르면 바로 넘어가지 않고 그 자리에 작은 메뉴(자세히 보기 · 복사 · 이 말로 찾기).
 * 끌어서 고른 글자가 있으면 메뉴도 이동도 하지 않는다(그대로 복사할 수 있게). Ctrl(⌘) + 클릭은 예전처럼 바로 이동. */
const CTX_SEL = '.tbl, .mt, .mc, .chip.id, code';
function ctxInfo(el) {
  if (el.closest('button, a, textarea, input, select, #ctxm, .fab, .mc.none')) return null;
  if (el.tagName === 'CODE' && el.closest('pre')) return null;   // 쿼리 글 안의 code 는 그대로(테이블 이름 .tbl 은 메뉴)
  const m = /go\('#\/t\/([^']+)'\)/.exec(el.getAttribute('onclick') || '');
  let text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (el.matches('.chip.id')) text = text.replace(/^기준\s+/, '');
  if (!text || text === 'ID 미정' || text.length > 200) return null;
  let tbl = null; try { tbl = m ? decodeURIComponent(m[1]) : (TBL[text] ? text : null); } catch (e) {}
  return { text, tbl };
}
function copyText(t, what) {
  const ok = () => toast(`${what || ''}「${trim(t, 40)}」 복사했습니다`), bad = () => toast('복사하지 못했습니다');
  const old = () => { try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const r = document.execCommand('copy'); a.remove(); r ? ok() : bad(); } catch (e) { bad(); } };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(ok, old); else old();
}
function closeCtx() { const m = $('ctxm'); if (m) m.remove(); document.querySelectorAll('.ctxon').forEach((x) => x.classList.remove('ctxon')); }
function openCtx(el, info, x, y) {
  closeCtx();
  const I = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
  const items = [];
  if (info.tbl) items.push(['view', I('<path d="M3 6h18M3 12h18M3 18h18M9 6v12"/>'), '테이블 자세히 보기', TBL[info.tbl] ? '' : '색인에 없음']);
  items.push(['copy', I('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'), '복사', '']);
  items.push(['find', I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'), '이 말로 찾기', '']);
  const m = document.createElement('div'); m.id = 'ctxm'; m.className = 'ctxm'; m.setAttribute('role', 'menu');
  const nm = info.tbl && TBL[info.tbl] && TBL[info.tbl].name;
  m.innerHTML = `<div class="ctxh"><code>${esc(trim(info.text, 60))}</code>${nm ? `<span>${esc(trim(nm, 30))}</span>` : ''}</div>` +
    items.map(([k, ic, t, note]) => `<button type="button" role="menuitem" data-k="${k}"${note ? ' disabled' : ''}>${ic}<span>${t}</span>${note ? `<em>${note}</em>` : ''}</button>`).join('');
  document.body.appendChild(m); el.classList.add('ctxon');
  // 화면 배율(body zoom)이 있으면 left · top 이 배율만큼 늘어나 클릭한 곳에서 멀어진다 — 실제 비율을 재서 나눈다
  m.style.left = '100px'; m.style.top = '0px';
  const rc = m.getBoundingClientRect(), z = rc.left > 0 ? rc.left / 100 : 1;
  const W = rc.width, H = rc.height, vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const L0 = Math.max(8, Math.min(x, vw - W - 8)), T0 = y + 8 + H > vh - 8 ? Math.max(8, y - H - 8) : y + 8;
  m.style.left = L0 / z + 'px';
  m.style.top = T0 / z + 'px';
  m.onclick = (e) => {
    const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return;
    const k = b.dataset.k; closeCtx();
    if (k === 'copy') { copyText(info.text); return; }
    closeModal();
    if (k === 'view') go(link('t', info.tbl));
    else go(link('q', /\s/.test(info.text) ? `"${info.text}"` : info.text));
  };
  m.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  if ($('ctxm') && !e.target.closest('#ctxm')) { closeCtx(); if (!e.target.closest(CTX_SEL)) return; }
  const el = e.target.closest(CTX_SEL); if (!el) return;
  const info = ctxInfo(el); if (!info) return;
  if ((e.ctrlKey || e.metaKey) && info.tbl) { e.preventDefault(); e.stopPropagation(); closeModal(); go(link('t', info.tbl)); return; }
  const sel = window.getSelection && String(window.getSelection()).trim();
  e.preventDefault(); e.stopPropagation();          // 원래 붙은 이동(onclick)은 막는다
  if (sel) return;                                   // 끌어서 고른 글자는 그대로 둔다
  openCtx(el, info, e.clientX, e.clientY);
}, true);
document.addEventListener('keydown', (e) => {
  const m = $('ctxm'); if (!m) return;
  if (e.key === 'Escape') { e.stopPropagation(); closeCtx(); return; }
  if (m.contains(document.activeElement) && (e.key === 'Enter' || e.key === ' ')) { e.stopPropagation(); return; } // 메뉴 단추만 눌리게(결과 목록 Enter 이동 막음)
  if (e.key === 'Tab') { closeCtx(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    const bs = [...m.querySelectorAll('button:not([disabled])')], i = bs.indexOf(document.activeElement);
    bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus();
  }
}, true);
['scroll', 'resize', 'hashchange'].forEach((ev) => window.addEventListener(ev, closeCtx, { passive: true }));
document.addEventListener('scroll', (e) => { if (!e.target.closest?.('#ctxm')) closeCtx(); }, { capture: true, passive: true });
function updateFab() {
  const f = $('fab'); if (!f) return;
  const el = document.scrollingElement || document.documentElement;
  const max = el.scrollHeight - el.clientHeight, y = el.scrollTop;
  const home = !location.hash || location.hash === '#/' || location.hash === '#';
  // 자리가 흔들리지 않게 — 앞으로만 생기고 없어지고, 나머지는 쓸 수 없을 때 흐리게
  const q = (k) => f.querySelector(`[data-f="${k}"]`);
  q('home').disabled = home;
  q('back').disabled = !canBack();
  q('fwd').hidden = !canFwd();
  q('top').disabled = !(max > 4 && y > 4);
  q('bot').disabled = !(max > 4 && y < max - 4);
  // 즐겨찾기 · 최근 본 — 자료가 있을 때만 · 개수 배지(0 이면 숨김)
  [['fav', () => favSpecs().length], ['rec', () => recentSpecs().length]].forEach(([k, cnt]) => {
    const b = q(k); if (!b) return;
    let n = 0; try { n = IDX ? cnt() : 0; } catch (e) { n = 0; }
    b.disabled = !IDX;
    const s = b.querySelector('.fbn'); s.hidden = !n; s.textContent = n > 99 ? '99+' : n;
    const t = (k === 'fav' ? '즐겨찾기' : '최근 본 사양서') + (IDX ? ` ${n}건 — 눌러서 보기` : ' — 폴더를 연결하면 씁니다');
    b.title = t; b.setAttribute('aria-label', t);
    b.classList.toggle('on', $('modal').classList.contains('on') && !!$('fpBox') && fpTab === k);
  });
}
function route() { const segs = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } }); return segs; }
let lastQ = null; // 지금 보이는 검색 결과의 검색어 (다른 화면이면 null)
function render() {
  const [r, a, b] = route();
  const hasData = !!IDX;
  updateBack();
  $('tsearch').style.visibility = hasData && r ? 'visible' : 'hidden';
  $('scopeTop').innerHTML = hasData && r && r !== 'settings' && r !== 'manual' ? scopeSelect('scTop') : ''; bindScope('scTop');
  if (r === 'manual') { lastQ = null; return renderManual(a); }
  if (r === 'q') {
    if (!hasData) return renderOnboard();
    // 새 검색어(또는 다른 화면에서 온 검색)는 맨 위부터 — 같은 검색 안에서 거르기만 바꿀 때는 자리 유지
    const fresh = lastQ !== a; lastQ = a;
    $('q2').value = a === '*' ? '' : a || ''; renderResults(a || '');
    if (fresh) window.scrollTo(0, 0);
    return;
  }
  lastQ = null;
  window.scrollTo(0, 0);
  if (r === 'settings') return renderSettings(a);
  if (!hasData) return renderOnboard();
  if (r === 'ai') return renderAi(a);
  if (r === 'evidence') return renderEvidence();
  if (r === 's') return renderSpec(a, b || 'sum');
  if (r === 't') return renderTable(a);
  if (r === 'c') return renderColumn(a, b);
  if (r === 'impact') return renderImpact();
  if (r === 'check') return renderCheck();
  if (r === 'progress') return renderProgress();
  if (r === 'gantt') return renderGantt();
  if (r === 'gallery') return renderGallery();
  if (r === 'tables') return renderTables();
  if (r === 'columns') return renderColumns();
  if (r === 'queries') return renderQueries();
  if (r === 'tmap') return renderTmap();
  if (r === 'trel') return renderTrel(a);
  if (r === 'memos') return renderMemos();
  if (r === 'm') { fMod = a; return go(link('q', '') ); }
  renderHome();
}
/* 검색창 아래 한 줄: 비어 있으면 조합 방법(누르면 넣어 줌) · 입력하면 '이렇게 찾습니다' 풀이 */
const QOPS = [
  { k: '모두 포함', ex: 'A B', ins: ' ', tip: '띄어쓰기(또는 쉼표)로 이으면 모두 들어간 사양서만' },
  { k: '또는', ex: 'A | B', ins: ' | ', tip: '| 또는 OR 로 이으면 둘 중 하나라도 들어간 사양서' },
  { k: '제외', ex: '-A', ins: ' -', tip: '말 앞에 - 를 붙이면 그 말이 있는 사양서는 뺌' },
  { k: '붙은 말', ex: '"A B"', ins: ' ""', tip: '따옴표로 묶으면 띄어쓰기까지 그대로 찾음' },
];
function bindQHelp(inp, box) {
  if (!inp || !box) return;
  const draw = () => {
    const v = inp.value.trim();
    const { qx } = v ? parseQuery(v) : { qx: { groups: [], not: [] } };
    const empty = !v || termsEmpty(qx);
    const ops = `<span class="qops">${empty ? '<span class="lab">조합 검색</span>' : ''}${QOPS.map((o, i) => `<button type="button" data-op="${i}" title="${esc(o.tip)} — 누르면 검색창에 넣습니다"><code>${esc(o.ex)}</code>${esc(o.k)}</button>`).join('')}</span>`;
    box.innerHTML = (empty ? '' : `<span class="qinterp"><span class="lab">이렇게 찾습니다</span><span class="qline">${termsHtml(qx)}</span></span>`) + ops;
    box.classList.toggle('typed', !empty);
    // 한 줄: 왼쪽 = 예시(비었을 때) 또는 풀이(입력 중) · 오른쪽 = 조합 버튼
    const sg = $('sugg'); if (sg) sg.hidden = !empty;
    box.querySelectorAll('[data-op]').forEach((b) => (b.onmousedown = (e) => {
      e.preventDefault();
      const o = QOPS[+b.dataset.op]; const cur = inp.value.replace(/\s+$/, '');
      // 비어 있을 때 '모두 포함' · '또는' 은 앞말이 없으니 넣지 않고 창만 고른다
      if (cur || !/^\s*\|?\s*$/.test(o.ins)) inp.value = cur ? cur + o.ins : o.ins.trimStart();
      let pos = inp.value.length; if (o.ins.endsWith('""')) pos -= 1;
      inp.focus(); inp.setSelectionRange(pos, pos); draw();
    }));
  };
  inp.addEventListener('input', draw); draw();
}
function bindSearch(inp) {
  // 한글 입력 중 Enter(조합 확정)는 건너뛴다 — 한 번 누른 Enter 가 두 번 들어오지 않게
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && inp.value.trim()) { fSrc = fMod = fKind = null; selKey = null; lastQ = null; go(link('q', inp.value.trim())); window.scrollTo(0, 0); } });
}
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement.tagName;
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); const i = $('q1') || $('q2'); i.focus(); i.select(); }
  if (e.key === 'Escape') closeModal();
  if (route()[0] === 'q' && tag !== 'INPUT' && !e.target.closest?.('.riopen') && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
    const items = [...document.querySelectorAll('.ri')]; if (!items.length) return;
    let k = items.findIndex((x) => x.classList.contains('sel'));
    if (e.key === 'Enter') { if (k >= 0) go(link('s', items[k].dataset.key)); return; }
    e.preventDefault(); k = Math.max(0, Math.min(items.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1)));
    selectResult(items[k].dataset.key); items[k].scrollIntoView({ block: 'nearest' });
  }
});
bindSearch($('q2'));

/* ---------------- 처음 (폴더 연결 전) ---------------- */
function renderOnboard() {
  const sup = SF.supported;
  $('app').innerHTML = `<div class="onb">
    <span class="pill">🔒 내 PC 안에서만 · 설치 없음</span>
    <h1>그 컬럼, <em>어느 사양서</em>였더라?</h1>
    <p class="lead">내 PC의 사양서 폴더를 연결하면 엑셀 사양서 · 목업 · 쿼리를 읽어 <b>테이블 · 컬럼 · 로직</b>으로 바로 찾아 줍니다.</p>
    <div class="acts">
      ${sup ? `<button class="btn pri big" id="addRoot"><svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 12v5M9.5 14.5h5"/></svg>사양서 폴더 연결</button>` : ''}
      <button class="btn big" id="demoBtn">예시로 둘러보기</button>
    </div>
    ${sup ? '' : `<div class="privacy" style="background:var(--warn-soft)"><svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg><div><b>이 브라우저는 폴더 연결을 지원하지 않습니다.</b><br>Chrome 또는 Edge(PC)에서 열어 주세요. 예시 둘러보기는 어디서나 됩니다.</div></div>`}
    <div class="steps">
      <div class="card step"><div class="n">1</div><b>폴더 연결</b><span>프로젝트 폴더(예: <code>01. 프로젝트</code>)를 고르면 그 아래 작업공간과 사양서 폴더를 모두 찾습니다. 사람마다 위치가 달라도 됩니다.</span></div>
      <div class="card step"><div class="n">2</div><b>자동 색인</b><span>도구로 만든 확정본 · 모델, 도구 밖 엑셀(판 묶음 · 팝업), 목업, SQL, 출력물을 읽습니다. 바뀐 파일만 다시 읽습니다.</span></div>
      <div class="card step"><div class="n">3</div><b>바로 찾기</b><span>테이블 이름 · 컬럼 · 화면 라벨 · 로직에 나온 말 무엇이든. 결과 오른쪽에 걸린 곳만 모아 보여 줍니다.</span></div>
    </div>
    <div class="privacy"><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>
      <div><b>사양서 파일은 이 PC 밖으로 나가지 않습니다.</b> 이 사이트는 화면(프로그램)만 내려받고, 폴더는 브라우저가 직접 읽습니다. 만든 색인도 이 브라우저(IndexedDB)에만 저장되어 다른 사람은 볼 수 없습니다.</div></div>
  </div>`;
  if ($('addRoot')) $('addRoot').onclick = addRootFlow;
  $('demoBtn').onclick = () => { DEMO = true; prepare(SF.demoIndex()); showBanner(); go('#/'); };
}

/* ---------------- 홈 ---------------- */
function renderHome() {
  const SC = L.filter((s) => inScope(s)), hidden = S.filter((s) => !s.isLatest && inScope(s)).length;
  const mods = {}; SC.forEach((s) => (mods[s.module] = (mods[s.module] || 0) + 1));
  const nTool = SC.filter((s) => s.source !== '수기').length;
  const recent = [...SC].filter((s) => s.confirmedAt).sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt) || (b.rev || 0) - (a.rev || 0)).slice(0, 10);
  const tops = Object.values(TBL).map((t) => ({ id: t.id, name: t.name, n: Object.keys(t.specs).length })).sort((a, b) => b.n - a.n).slice(0, 9);
  const max = tops[0]?.n || 1;
  const nCols = SC.reduce((a, s) => a + s.columns.length, 0), nSql = SC.reduce((a, s) => a + s.sql.length, 0), nMock = SC.reduce((a, s) => a + viewList(s).length, 0), nOut = SC.reduce((a, s) => a + viewList(s).filter((m) => viewKind(m) !== 'html').length, 0);
  const colEx = (() => { for (const t of tops) { const c = Object.keys(TBL[t.id].cols).find((c) => c.length > 6); if (c) return c; } return ''; })();
  const sugg = [tops[0] && ['테이블', tops[0].id], colEx && ['컬럼', colEx], SC[0] && ['화면', SC[0].name.replace(/\(S\)$/, '')], ['로직', '확정']].filter(Boolean);
  const nMod = Object.keys(mods).length, nRec = recent.length, nTd = Object.keys(tdBook()).length;
  const ST = (v, l, to, tip) => `<a class="hst"${to === '' ? ' id="hstAll"' : to ? ` onclick="go('${to}')"` : ''}${tip ? ` title="${esc(tip)}"` : ''}><b>${v}</b><span>${l}</span></a>`;
  $('app').innerHTML = `
  <section class="hero home2">
    <h1>무엇을 찾을까요?</h1>
    <p>테이블 · 컬럼 · 화면 라벨 · 프로그램ID · 로직에 나온 말로 찾습니다. 여러 말을 포함 · 또는 · 제외로 조합할 수 있습니다. <span class="muted">@프로젝트 로 범위 지정</span></p>
    <div class="bigsearch"><div class="box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="q1" placeholder="예) S_SO_HDR S_SO_DTL  ·  S_SO_HDR | S_SO_DTL  ·  S_SO_HDR -S_SO_DTL" autocomplete="off" spellcheck="false" autofocus></div>${scopeSelect('scHome')}</div>
    <div class="qrow"><div class="sugg" id="sugg"><span class="lab">이렇게 찾아 보세요</span>${sugg.map(([k, v]) => `<button data-q="${esc(v)}"><b>${k}</b>${esc(v)}</button>`).join('')}</div>
      <div class="qhelp" id="qhelp"></div></div>
    <div class="hstats${nTd ? ' n6' : ''}">
      ${ST(`${SC.length}<small>건</small>`, `사양서 · ${esc(scopeLabel())}<em>도구 ${nTool} · 수기 ${SC.length - nTool}${hidden ? ` · 옛 판 · 사본 ${hidden} 묶음` : ''}</em>`, '', '모든 사양서 목록 보기 — 도구 = 컨설턴트 사양서 도구로 확정 · 수기 = 도구 밖에서 만든 사양서' + (hidden ? ' · 같은 프로그램의 옛 판 · 다른 폴더 사본은 최신 판 하나로 묶어 셉니다' : ''))}
      ${ST(Object.keys(TBL).length, '테이블', '#/tables', '테이블 모음 열기 — 사양서가 쓰는 모든 테이블')}
      ${ST(nCols.toLocaleString(), '화면 컬럼 매핑', '#/columns', '컬럼 모음 열기 — 화면 칸과 이어진 테이블.컬럼')}
      ${ST(nSql, '쿼리 파일', '#/queries', '쿼리 모음 열기 — 사양서 폴더의 모든 쿼리 파일')}
      ${ST(nMock, nOut ? '목업 · 출력물' : '목업', '#/gallery', '목업 모음 열기')}
      ${nTd ? ST(nTd, '테이블 사전', '#/ai/tbl', 'AI 정리로 넣은 테이블 정보 — 누르면 AI 정리') : ''}
    </div>
  </section>
  ${(() => { const nc = evScopeItems().filter((x) => x.st === 'cand').length, ns = new Set(evScopeItems().filter((x) => x.st === 'cand').map((x) => x.spec.key)).size; return nc ? `<a class="evalert" onclick="evGo('cand')"><span class="ti"><svg viewBox="0 0 24 24">${ICO.evidence}</svg></span><span><b>근거 후보 ${nc}건 — 확인 대기</b><small>회의록 · 교육 자료의 줄이 사양서 ${ns}건과 이어질 수 있습니다 · 눌러서 ✓ 맞음 / ✕ 아님</small></span><span class="r">확인하기 →</span></a>` : ''; })()}
  <div class="tools">${TOOLS.map((t) => `<a class="toolt" style="--tc:${t.c}" onclick="go('${t.to}')"><span class="ti"><svg viewBox="0 0 24 24">${t.i}</svg></span><span><b>${t.t}</b><small>${t.d}</small></span></a>`).join('')}</div>
  <div class="hgrid">
    <div class="card hrec"><div class="ch">최근 확정 · 개정 <span class="muted">최신 판 기준 · ${nRec}건</span><a class="r small" onclick="go('#/progress')">진척 현황판 →</a></div><div class="cb"><ul class="list hlist">
      ${recent.map((s) => `<li>${modTag(s.module)}<a onclick="go('${link('s', s.key)}')" title="${esc(s.name)}">${esc(s.name)}</a>${s.source === '수기' ? '<span class="chip src-m">수기</span>' : ''}<span class="r"><span class="muted">${esc(pidTxt(s))}</span>${revTag(s)}<span>${esc(s.confirmedAt)}</span></span></li>`).join('') || '<li class="muted">아직 확정한 사양서가 없습니다</li>'}
    </ul></div></div>
    <div class="hside">
      <div class="card"><div class="ch">모듈별 <span class="muted">${nMod}개 · 눌러서 그 모듈만 보기</span></div><div class="cb"><div class="mods hmods">
        ${Object.entries(mods).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="modt" role="button" tabindex="0" style="--mc:${modColor(m)}" data-m="${esc(m)}" title="${esc(MODN[m] || m)} 사양서 ${n}건 보기">${modTag(m)}<div><b>${esc(MODN[m] || m)}</b><span>${n}건</span></div></div>`).join('') || '<span class="muted">없음</span>'}
      </div></div></div>
      <div class="card"><div class="ch">많이 쓴 테이블 <span class="muted">사양서 수</span><a class="r small" onclick="go('#/impact')">영향도 →</a></div><div class="cb">
        ${tops.map((t) => `<div class="bar"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${tblHtml(t.id)} <span class="muted small">${esc(t.name)}</span></span><div class="track"><div class="fill" style="width:${(t.n / max) * 100}%"></div></div><span class="n">${t.n}</span></div>`).join('') || '<span class="muted">없음</span>'}
      </div></div>
    </div>
  </div>`;
  bindSearch($('q1')); bindScope('scHome'); bindQHelp($('q1'), $('qhelp'));
  $('hstAll').onclick = () => { fMod = fSrc = fKind = null; go(link('q', '*')); };
  document.querySelectorAll('.sugg button').forEach((b) => (b.onclick = () => go(link('q', b.dataset.q))));
  document.querySelectorAll('.modt').forEach((d) => {
    d.onclick = () => { fMod = d.dataset.m; fSrc = fKind = null; go(link('q', '*')); };
    d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.click(); } };
  });
  updateFab();
}

/* ---------------- 결과 ---------------- */
let LAST = null, REF = [], refQ = null;
function renderResults(q) {
  if (q !== refQ) { REF = []; refQ = q; }
  const { sc, qx, toks: qt } = parseQuery(q);
  const all = q.trim() === '*' || (termsEmpty(qx) && fMod);
  let res = all ? L.filter((s) => inScope(s, sc)).map((s) => ({ s, hits: [], score: 0 })).sort((a, b) => a.s.name.localeCompare(b.s.name)) : searchAll(qx, sc);
  // 검색 내 검색: 좁히기 말(포함 · 또는 · 제외 문법 그대로)이 걸린 사양서(같은 프로그램 단위)만 남기고, 걸린 곳을 앞에 붙인다
  const rx = parseTerms(REF.join(' '));
  if (REF.length) {
    const sub = new Map(searchAll(rx, sc).map((r) => [r.s.latest, r]));
    res = res.filter((r) => sub.has(r.s.latest)).map((r) => { const x = sub.get(r.s.latest); return { ...r, hits: [...(x.s === r.s ? x.hits : []), ...r.hits], score: r.score + x.score }; });
  }
  const toks = [...qt, ...termsPos(rx)];
  const cnt = (f) => { const m = {}; res.forEach((r) => f(r).forEach((k) => (m[k] = (m[k] || 0) + 1))); return m; };
  const cSrc = cnt((r) => [r.s.source]), cMod = cnt((r) => [r.s.module]), cKind = cnt((r) => [...new Set(r.hits.map((h) => h.kind))].filter((k) => k !== 'name'));
  const shown = res.filter((r) => (!fSrc || r.s.source === fSrc) && (!fMod || r.s.module === fMod) && (!fKind || r.hits.some((h) => h.kind === fKind)));
  LAST = { toks, shown };
  if (!shown.find((r) => r.s.key === selKey)) selKey = shown[0]?.s.key || null;
  const RV = rvData(shown, toks);
  if (rView && !RV.n[rView]) rView = ''; // 고른 보기에 거리가 없으면 사양서 보기로
  const outside = sc && !all && !REF.length ? searchAll(qx, '').length - res.length : 0;
  const x13 = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const title = all ? (fMod ? `${esc(MODN[fMod] || fMod)} 모듈` : '전체 사양서') : `<span class="qline">${termsHtml(qx)}</span>`;
  const grp = (label, cur, counts, set, names) => {
    const keys = Object.keys(counts); if (keys.length < 2 && !cur) return '';
    return `<div class="g"><span>${label}</span><button class="${!cur ? 'on' : ''}" data-f="${set}" data-v="">전체</button>${keys.sort((a, b) => counts[b] - counts[a]).map((k) => `<button class="${cur === k ? 'on' : ''}" data-f="${set}" data-v="${esc(k)}">${esc(names ? names(k) : k)} <em>${counts[k]}</em></button>`).join('')}</div>`;
  };
  $('app').innerHTML = `
    <div class="rhead"><h2 class="crumbq">${title}${REF.length ? `<span class="gt">›</span><span class="qline">${termsHtml(rx)}</span>` : ''}</h2>
      <span class="cnt">사양서 <b>${shown.length}</b>건${shown.length !== res.length ? ` / ${res.length}` : ''} · ${esc(scopeLabel(sc))}</span>
      ${sc ? `<a class="small" onclick="setScope('');">범위 풀기</a>` : ''}${outside > 0 ? `<span class="small muted">범위 밖에 ${outside}건 더</span>` : ''}</div>
    <div class="refine"><span class="lab"><svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>결과 안에서</span>
      ${REF.map((t, i) => `<span class="rchip${/^[-!]./.test(t) ? ' exc' : ''}" title="${/^[-!]./.test(t) ? '이 말이 있는 사양서 제외' : t.includes('|') ? '둘 중 하나라도 포함' : '포함'}">${/^[-!]./.test(t) ? `<small>제외</small>${esc(t.slice(1))}` : esc(t.replace(/\|/g, ' 또는 '))}<button data-ri="${i}" title="이 조건 빼기">${x13}</button></span>`).join('')}
      <input id="rq" placeholder="${REF.length ? '더 좁힐 말 + Enter' : '이 결과에서 다시 찾기 — 예) 그리드 · -수량(제외) · A|B(또는) + Enter'}" autocomplete="off" spellcheck="false">
      ${REF.length ? '<button class="clr" id="rclr">모두 풀기</button>' : ''}</div>
    ${all ? '' : answerCard(qt)}
    <div class="filters">${grp('출처', fSrc, cSrc, 'src')}${grp('모듈', fMod, cMod, 'mod', (k) => k)}${grp('걸린 곳', fKind, cKind, 'kind', (k) => KIND[k])}</div>
    ${shown.length ? rvSwitch(RV, shown.length) : ''}
    ${!shown.length ? `<div class="card empty">찾은 사양서가 없습니다.<br><span class="small">단어를 줄이거나, 컬럼 대신 화면 라벨(예: 납기)로 찾아 보세요.</span></div>`
      : rView ? `<div class="card rvbox"><div class="cb">${rvBody(RV, toks)}</div></div>`
      : `<div class="split"><div class="rlist" id="rlist">${shown.map((r) => resultItem(r, toks)).join('')}</div><div class="card pv" id="pv"></div></div>`}`;
  document.querySelectorAll('.filters button[data-f]').forEach((b) => (b.onclick = () => {
    const v = b.dataset.v || null; if (b.dataset.f === 'src') fSrc = v; else if (b.dataset.f === 'mod') fMod = v; else fKind = v; renderResults(q);
  }));
  document.querySelectorAll('[data-rv]').forEach((b) => (b.onclick = () => { rView = b.dataset.rv; renderResults(q); }));
  if (rView === 'mock') hydrateLazy($('app'));
  const again = (focus) => { renderResults(q); if (focus) $('rq').focus(); };
  $('rq').onkeydown = (e) => {
    const v = e.target.value.trim();
    if (e.key === 'Enter' && v) {
      // 좁히기 말도 같은 문법: 그룹마다 칩 하나 (또는 = A|B · 제외 = -A)
      const px = parseTerms(v);
      [...px.groups.map((g) => g.map((t) => (/\s/.test(t) ? `"${t}"` : t)).join('|')), ...px.not.map((t) => '-' + (/\s/.test(t) ? `"${t}"` : t))]
        .forEach((t) => { if (!REF.some((x) => x.toLowerCase() === t.toLowerCase())) REF.push(t); });
      again(true);
    }
    else if (e.key === 'Backspace' && !e.target.value && REF.length) { REF.pop(); again(true); }
    else if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
  };
  document.querySelectorAll('[data-ri]').forEach((b) => (b.onclick = () => { REF.splice(+b.dataset.ri, 1); again(true); }));
  if ($('rclr')) $('rclr').onclick = () => { REF = []; again(true); };
  document.querySelectorAll('.ri').forEach((el) => {
    el.onclick = () => selectResult(el.dataset.key);
    el.ondblclick = (e) => { if (!e.target.closest('.riopen')) go(link('s', el.dataset.key)); };
    const ob = el.querySelector('.riopen');
    if (ob) { ob.onclick = (e) => { e.stopPropagation(); go(link('s', el.dataset.key)); }; ob.ondblclick = (e) => e.stopPropagation(); }
  });
  if (selKey && !rView) selectResult(selKey);
}
/* ---------------- 검색 결과 보기 전환 ----------------
 * 결과는 늘 사양서 단위로 찾는다. 찾은 사양서(지금 거른 결과)가 쓰는 테이블 · 화면 컬럼 · 목업 · 쿼리를 묶어서도 본다. */
let rView = ''; // '' = 사양서 · tbl · col · mock · sql
const RVS = [['', '사양서'], ['tbl', '테이블'], ['col', '화면 컬럼'], ['mock', '목업 · 출력물'], ['sql', '쿼리']];
const rvHit = (toks, ...xs) => toks.some((t) => t && xs.some((x) => has(x, t)));
function rvData(shown, toks) {
  const T = new Map(), C = new Map(), M = [], Q = [];
  shown.forEach(({ s }) => {
    const addT = (id, crud) => { if (!id) return; if (!T.has(id)) T.set(id, { id, sp: new Map() }); const e = T.get(id); e.sp.set(s.i, mergeCrud(e.sp.get(s.i), crud)); };
    s.tables.forEach((t) => addT(t.id, t.crud));
    s.columns.forEach((c) => {
      if (!c.tbl) return;
      addT(c.tbl, c.crud || 'R');
      const col = colOf(c); if (!col) return;
      const k = c.tbl + '.' + col;
      if (!C.has(k)) C.set(k, { t: c.tbl, c: col, sp: new Map() });
      const e = C.get(k); if (!e.sp.has(s.i)) e.sp.set(s.i, []); e.sp.get(s.i).push(c.label);
    });
    Object.entries(s.sqlTables).forEach(([id, c]) => addT(id, c));
    viewList(s).forEach((m) => M.push({ s, m, k: viewKind(m) }));
    sqlOrder(s).forEach((k) => Q.push({ s, k, f: s.sql[k] }));
  });
  const tN = (id) => (TBL[id] && TBL[id].name) || tdName(id) || '';
  const tbl = [...T.values()].map((e) => ({ ...e, nm: tN(e.id), hit: rvHit(toks, e.id, tN(e.id)) }))
    .sort((a, b) => b.hit - a.hit || b.sp.size - a.sp.size || a.id.localeCompare(b.id));
  const col = [...C.values()].map((e) => { const ls = [...e.sp.values()].flat(); return { ...e, ls, hit: rvHit(toks, e.c, ...ls) }; })
    .sort((a, b) => b.hit - a.hit || b.sp.size - a.sp.size || a.t.localeCompare(b.t) || a.c.localeCompare(b.c));
  const sql = Q.map((x) => ({ ...x, hit: rvHit(toks, x.f.name, x.f.text) })).sort((a, b) => b.hit - a.hit || a.s.name.localeCompare(b.s.name));
  return { tbl, col, mock: M, sql, n: { tbl: tbl.length, col: col.length, mock: M.length, sql: sql.length } };
}
function rvSwitch(RV, nSpec) {
  const n = { '': nSpec, ...RV.n };
  return `<div class="filters rvsw"><div class="g"><span>묶어 보기</span>${RVS.filter(([k]) => !k || n[k]).map(([k, l]) => `<button type="button" class="${rView === k ? 'on' : ''}" data-rv="${k}" title="${k ? `찾은 사양서 ${nSpec}건이 쓰는 ${l}` : '찾은 사양서 목록 + 걸린 곳 미리보기'}">${l} <em>${n[k].toLocaleString()}</em></button>`).join('')}</div>
    ${rView ? `<span class="muted small">찾은 사양서 ${nSpec}건 기준 · 검색어가 걸린 것을 먼저 보입니다</span>` : ''}</div>`;
}
/* 사양서 칩 — 누르면 그 사양서(탭) */
const rvUse = (s, tail, tab) => `<span class="use" onclick="go('${link('s', s.key, ...(tab ? [tab] : []))}')" title="${esc(s.name)}">${modTag(s.module)}<span class="unm">${esc(s.name)}</span>${tail || ''}</span>`;
const rvUses = (list, max = 6) => `<div class="rvuses">${list.slice(0, max).join('')}${list.length > max ? `<span class="muted small">외 ${list.length - max}</span>` : ''}</div>`;
function rvBody(RV, toks) {
  const LIM = 400, more = (n) => (n > LIM ? `<div class="muted small" style="margin-top:8px">앞 ${LIM}개만 보입니다.</div><div class="muted small">검색어를 더 넣어 좁혀 주세요.</div>` : '');
  if (rView === 'tbl') return `<div class="tscroll"><table class="t rvt"><tr><th style="width:240px">테이블</th><th style="width:96px">CRUD</th><th style="width:92px">찾은 사양서</th><th>쓰는 사양서</th></tr>
    ${RV.tbl.slice(0, LIM).map((e) => { const all = TBL[e.id] ? Object.keys(TBL[e.id].specs).length : 0, cr = [...e.sp.values()].reduce((a, c) => mergeCrud(a, c), '');
      return `<tr class="${e.hit ? 'hit' : ''}"><td>${tblHtml(e.id)}${e.nm ? `<div class="muted small rvnm">${hl(e.nm, toks)}</div>` : ''}</td><td>${crudHtml(cr)}</td><td class="nw"><b>${e.sp.size}</b>곳${all > e.sp.size ? `<div class="muted small" title="${esc(scopeLabel())} 안 최신 판 기준">전체 ${all}곳</div>` : ''}</td>
      <td>${rvUses([...e.sp.entries()].map(([i, c]) => rvUse(S[i], crudHtml(c), 'col')))}</td></tr>`; }).join('')}</table></div>${more(RV.tbl.length)}`;
  if (rView === 'col') return `<div class="tscroll"><table class="t rvt"><tr><th style="width:300px">테이블.컬럼</th><th style="width:220px">화면 라벨</th><th style="width:92px">찾은 사양서</th><th>쓰는 사양서</th></tr>
    ${RV.col.slice(0, LIM).map((e) => { const dn = tdColName(e.t, e.c);
      return `<tr class="${e.hit ? 'hit' : ''}"><td>${tblHtml(e.t)} <a class="mono rvcol" onclick="go('${link('c', e.t, e.c)}')" title="이 컬럼의 영향도(화면 · 쿼리 · 로직)">${hl(e.c, toks)}</a>${dn ? `<div class="muted small rvnm">사전: ${hl(dn, toks)}</div>` : ''}</td><td>${hl(labelsTxt(e.ls), toks)}</td><td class="nw"><b>${e.sp.size}</b>곳</td>
      <td>${rvUses([...e.sp.entries()].map(([i, ls]) => rvUse(S[i], `<span class="lb">· ${esc(labelsTxt(ls))}</span>`, 'col')))}</td></tr>`; }).join('')}</table></div>${more(RV.col.length)}`;
  if (rView === 'mock') return `<div class="gal">${RV.mock.map((x) => `<div class="galc"><div class="thumb vk-${x.k}" onclick="openMock('${esc(x.m)}')">${viewThumb(x.m, true)}<span class="cap">${x.k !== 'html' ? `<i class="vkt">${x.k === 'pdf' ? 'PDF' : '출력물'}</i>` : ''}${esc(fileName(x.m))}</span></div>
    <div class="galm">${specLink(x.s)}<span class="muted small">${esc(pidTxt(x.s))}</span></div></div>`).join('')}</div>`;
  if (rView === 'sql') return `<div class="tscroll"><table class="t rvt"><tr><th style="width:280px">쿼리 파일</th><th style="width:260px">사양서</th><th>쓰는 테이블</th></tr>
    ${RV.sql.slice(0, LIM).map((x) => { const tk = toks.find((t) => t && has(x.f.text, t)) || '', ts = Object.entries(sqlTblOf(x.f));
      return `<tr class="${x.hit ? 'hit' : ''}"><td><a class="sqlopen" onclick="openSql(${esc(JSON.stringify(x.s.key))}, ${x.k}, ${esc(JSON.stringify(tk))})" title="이 쿼리 보기"><code>${hl(x.f.name, toks)}</code></a>${x.f.aux ? `<span class="aux" title="${esc(AUX_TIP)}">확인용</span>` : ''}<div class="muted small rvnm">${esc(sqlGroup(x.f))}</div></td>
      <td class="nm">${specLink(x.s, 'sql')}</td><td>${ts.length ? `<div class="rvtbls">${ts.slice(0, 8).map(([id, c]) => `<span>${tblHtml(id)}${crudHtml(c)}</span>`).join('')}${ts.length > 8 ? `<span class="muted small">외 ${ts.length - 8}</span>` : ''}</div>` : '<span class="muted small">—</span>'}</td></tr>`; }).join('')}</table></div>${more(RV.sql.length)}`;
  return '';
}
function bestHit(r) { return r.hits.find((h) => h.kind !== 'name' && (!fKind || h.kind === fKind)); }
function resultItem(r, toks) {
  const s = r.s, h = bestHit(r);
  const kinds = {}; r.hits.forEach((x) => { if (x.kind !== 'name') kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
  return `<div class="ri ${s.key === selKey ? 'sel' : ''}" data-key="${esc(s.key)}">
    <div class="l1">${modTag(s.module)}<span class="nm" title="${esc(s.name)}">${hl(s.name, toks)}</span><span class="sd ${s.source === '수기' ? 'm' : ''}" title="${s.source} 사양서"></span><span class="dt">${esc(dateTxt(s))}</span><button class="riopen" type="button" title="이 사양서로 이동 — 결과를 더블클릭하거나 고른 뒤 Enter 를 눌러도 됩니다">열기<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button></div>
    ${staleBadges(s, r)}
    <div class="ans">${h ? `${kindTag(h.kind)}<span class="txt">${oneLine(h, toks)}</span>` : `<span class="txt">${hl(trim(s.overview || '', 120), toks) || '<span class="muted">요약 없음</span>'}</span>`}</div>
    ${Object.keys(kinds).length ? `<div class="l3">${Object.entries(kinds).map(([k, n]) => `<span>${KIND[k]} <b>${n}</b></span>`).join('')}</div>` : ''}
  </div>`;
}
/* 최신 판이 아님 · 옛 판에만 있음 표시 (결과 줄) */
function staleBadges(s, r) {
  const b = [];
  if (r && r.oldRev) b.push(`<span class="chip stale" title="검색어가 지금 판에는 없고 옛 판에만 있습니다">옛 판(${esc(revName(r.oldRev.no))})에만 있음</span>`);
  if (!s.isLatest) b.push(s.stale === 'old' ? '<span class="chip stale" title="같은 프로그램의 더 새 판이 있습니다">최신 판 아님</span>' : '<span class="chip" title="같은 날짜 · 같은 판의 같은 프로그램 사양서가 다른 폴더에도 있어 그쪽을 대표로 보입니다">같은 판 · 다른 폴더</span>');
  const sp = spAll(s);
  const ev = evOkOf(s).length, evc = evCandOf(s).length;
  if (ev || evc) b.push(`<span class="chip evb" title="회의 · 교육 근거 — 확인됨 ${ev}건${evc ? ` · 후보 ${evc}건` : ''}">근거 ${ev}${evc ? ` · 후보 ${evc}` : ''}</span>`);
  if (sp.length) b.push(`<span class="chip spc" title="같은 프로그램 · 다른 사양서: ${esc(sp.map((e) => `${e.t.name} (${e.t.source} · ${wName(e.t)} · ${e.t.confirmedAt || '날짜 없음'})`).join(', '))}">같은 프로그램 사양서 +${sp.length}</span>`);
  if (!b.length) return '';
  const L1 = BYKEY[s.latest];
  return `<div class="l2s">${b.join('')}${!s.isLatest && L1 ? `<a class="small" onclick="event.stopPropagation();go('${link('s', L1.key)}')">최신 판으로 →</a>` : ''}${r && r.oldRev && s.isLatest ? `<a class="small" onclick="event.stopPropagation();go('${link('s', s.key)}')">최신 판 열기 →</a>` : ''}</div>`;
}
/* 최신 판이 아님 · 옛 판에만 있음 안내 (미리보기 · 사양서 화면 위) */
function staleNote(s, r) {
  const L1 = BYKEY[s.latest]; let h = '';
  if (r && r.oldRev) {
    const o = r.oldRev;
    h += `<div class="stalebox"><svg viewBox="0 0 24 24"><path d="M12 8v5l3 2"/><circle cx="12" cy="12" r="9"/></svg><div>
      <b>${r.onlyOld.map((t) => `<mark>${esc(t)}</mark>`).join(' ')} — 옛 판에만 있습니다.</b>
      <div class="small">찾은 곳: ${esc(revName(o.no))}${o.label ? ' · ' + esc(o.label) : ''} <code>${esc(o.name)}</code> · 지금 판(${esc(revName(s.rev) || '최신')})에는 없음 — 바뀌었거나 빠진 내용입니다.</div>
      <div class="acts">${s.isLatest ? `<button class="btn pri" onclick="go('${link('s', s.key)}')">최신 판 열기 →</button>` : ''}${!DEMO && o.path ? `<button class="btn" onclick="openExcelRef('${esc(o.path)}')">옛 판 엑셀 보기</button>` : ''}</div></div></div>`;
  }
  if (!s.isLatest && L1) {
    h += `<div class="stalebox"><svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg><div>
      <b>${s.stale === 'old' ? '이 사양서는 최신 판이 아닙니다.' : '같은 날짜 · 같은 판의 같은 프로그램 사양서가 다른 폴더에도 있습니다.'}</b>
      <div class="small">지금 보는 것: ${esc(wName(s))} · ${esc(dateTxt(s))} → ${s.stale === 'old' ? '최신' : '대표'}: <b>${esc(L1.name)}</b> · ${esc(wName(L1))} · ${esc(dateTxt(L1))}</div>
      <div class="acts"><button class="btn pri" onclick="go('${link('s', L1.key)}')">${s.stale === 'old' ? '최신 판으로 →' : '대표 사양서로 →'}</button></div></div></div>`;
  }
  return h;
}
function oneLine(h, toks) {
  const o = h.obj;
  if (h.kind === 'old') return `<span class="muted">${esc(revName(o.rev.no))} · ${esc(KIND[o.sub] || '')}</span> ${hl(trim(snippet(o.line, toks), 120), toks)}`;
  if (h.kind === 'col') return `<span class="map"><span class="lb">${hl(o.label || '-', toks)}</span><span class="ar">←</span>${colOf(o) ? `${o.tbl ? `<span>${hl(o.tbl, toks)}</span>.` : ''}<code>${hl(colOf(o), toks)}</code>` : `${o.tbl ? `<span>${hl(o.tbl, toks)}</span> ` : ''}<span class="muted">${esc(trim(noColTxt(o), 40))}</span>`}</span>`;
  if (h.kind === 'tbl') return `<code>${hl(o.id, toks)}</code> ${hl(o.name, toks)}`;
  if (h.kind === 'sql' || h.kind === 'req' || h.kind === 'rev') return `<code>${hl(o.name, toks)}</code> <span class="muted">${hl(trim(o.line, 90), toks)}</span>`;
  if (h.kind === 'svc' || h.kind === 'cmb') return `<code>${hl(o.id, toks)}</code> ${hl(o.name || o.usedBy, toks)}`;
  return hl(trim(snippet(String(o), toks), 140), toks);
}
function snippet(t, toks) { const lo = t.toLowerCase(); const i = Math.min(...toks.map((x) => { const k = lo.indexOf(x.toLowerCase()); return k < 0 ? 1e9 : k; })); return i > 40 && i < 1e9 ? '…' + t.slice(i - 30) : t; }
window.selectResult = function (key) {
  selKey = key;
  document.querySelectorAll('.ri').forEach((x) => x.classList.toggle('sel', x.dataset.key === key));
  const r = LAST && LAST.shown.find((x) => x.s.key === key); if (!r || !$('pv')) return;
  $('pv').innerHTML = preview(r, LAST.toks); $('pv').scrollTop = 0;
  if ($('pvmap')) drawMapInto($('pvmap'), r.s, LAST.toks, { limit: 12 });
  hydrate($('pv'));
};
/* ---------------- 화면 ↔ DB 컬럼 매핑 ---------------- */
const TPAL = ['#2563eb', '#0d9488', '#d97706', '#db2777', '#7c3aed', '#16a34a', '#dc2626', '#0891b2', '#ca8a04', '#4f46e5', '#c026d3', '#64748b'];
function tblColors(s) { const m = {}; let k = 0; [...s.columns.map((c) => c.tbl), ...s.tables.map((t) => t.id)].forEach((id) => { if (id && !(id in m)) m[id] = TPAL[k++ % TPAL.length]; }); return m; }
const colHit = (c, toks) => toks.length > 0 && toks.some((t) => has([c.label, c.column, c.tbl, c.desc].join(' '), t));
const colOf = (c) => (c.column && c.column !== '-' ? c.column : '');
/* DB 컬럼이 적히지 않은 줄 — '—' 대신 어떤 칸인지 말로 보인다 */
function noColTxt(c) {
  const t = String(c.table || '').trim(), cond = /조회\s*조건/.test(c.area || '');
  if (c.tbl) return cond ? '조회 조건' : '컬럼 안 적힘';
  if (cond) return '조회 조건 · 저장 안 함';
  if (/저장\s*안\s*함/.test(t)) return '저장 안 함';
  if (/버튼/.test(c.area || '') && (!t || t === '-')) return '버튼';
  return t && t !== '-' ? t : 'DB 컬럼 없음';
}
function mapRow(c, toks, tc, wide) {
  const ch = c.change === '추가' ? '<span class="chip add">추가</span>' : c.change === '변경' ? '<span class="chip chg">변경</span>' : '';
  const col = colOf(c), nc = col ? '' : noColTxt(c);
  const db = c.tbl
    ? `<span class="mt" style="--tc:${tc[c.tbl]}" onclick="event.stopPropagation();go('${link('t', c.tbl)}')" title="${esc((TBL[c.tbl] && TBL[c.tbl].name) || c.tbl)} — 누르면 자세히 보기 · 복사 메뉴">${hl(c.tbl, toks)}</span>${col ? `<span class="mc" title="${esc(col)}">${hl(col, toks)}</span>` : `<span class="mc none" title="사양서에 이 칸의 DB 컬럼이 적혀 있지 않습니다">${esc(nc)}</span>`}`
    : col ? `<span class="mc solo">${hl(col, toks)}</span>` : `<span class="mnone" title="${esc(c.table && c.table !== '-' ? c.table : '사양서에 이 칸의 DB 컬럼이 적혀 있지 않습니다')}">${esc(trim(nc, 40))}</span>`;
  const req = c.required && !['불가', '선택', 'N', ''].includes(c.required) ? ` · <b>${esc(c.required)}</b>` : '';
  return `<div class="mrow ${colHit(c, toks) ? 'hit' : ''}"${wide ? '' : ` title="${esc(sentTxt(c.desc || ''))}"`}><span class="ml" title="${esc(c.label)}">${hl(c.label || '-', toks)}${ch}</span><span class="ma">→</span><span class="mdb">${db}</span>`
    + (wide ? `<span class="mdisp">${esc(c.display || '')}${req}</span><span class="mdesc">${sent(hl(c.desc || '', toks))}${c.default ? `<div class="muted">기본값 ${esc(c.default)}</div>` : ''}</span>` : `<span class="mdisp">${esc(c.display || '')}</span>`) + '</div>';
}
/* o = { wide, by:'area'|'table', tf:테이블 거르기, text:글자 거르기, area, limit } — 그리고 다시 그리기용 redraw(o) */
function mapView(s, toks, o, redraw) {
  const tc = tblColors(s), f = (o.text || '').toLowerCase();
  const cnt = {}; s.columns.forEach((c) => { if (c.tbl) cnt[c.tbl] = (cnt[c.tbl] || 0) + 1; });
  let cols = s.columns.filter((c) => (!o.tf || c.tbl === o.tf) && (!o.area || o.area === '전체' || c.area === o.area) && (!f || [c.label, c.column, c.tbl, c.desc].join(' ').toLowerCase().includes(f)));
  const total = cols.length;
  let cut = false;
  if (o.limit && cols.length > o.limit) { // 접힌 상태: 걸린 줄은 모두, 모자라면 앞에서부터 채운다 (순서는 화면 순서 그대로)
    const keep = new Set(cols.filter((c) => colHit(c, toks)));
    for (const c of cols) { if (keep.size >= o.limit) break; keep.add(c); }
    cols = cols.filter((c) => keep.has(c)); cut = true;
  }
  const groups = new Map();
  cols.forEach((c) => { const g = o.by === 'table' ? (c.tbl || '테이블 없음') : (c.area || '기타'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); });
  const head = o.wide ? `<div class="mrow mhd"><span>화면 라벨</span><span></span><span>테이블 · 컬럼</span><span>표시</span><span>어떤 값 · 규칙</span></div>` : '';
  const legend = Object.keys(cnt).length > 1 || o.tf ? `<div class="tleg">${Object.keys(tc).filter((t) => cnt[t]).map((t) => `<button class="${o.tf === t ? 'on' : o.tf ? 'off' : ''}" style="--tc:${tc[t]}" data-tf="${esc(t)}" title="${esc((TBL[t] && TBL[t].name) || '')} — 누르면 이 테이블 컬럼만"><i></i><code>${esc(t)}</code>${TBL[t] && TBL[t].name ? `<span>${esc(trim(TBL[t].name, 14))}</span>` : ''}<em>${cnt[t]}</em></button>`).join('')}</div>` : '';
  // 테이블 칩 너비(--mtw) · 테이블+컬럼 칸 너비(--mcw) — 글자 수(고정폭 글꼴 기준 · 한글은 1.8배)로 재서 모든 줄을 같은 열에 세운다
  const wlen = (t) => [...String(t || '')].reduce((a, ch) => a + (/[ㄱ-힣]/.test(ch) ? 1.8 : 1), 0);
  const mtw = Math.min(o.wide ? 24 : 18, Math.max(0, ...cols.map((c) => (c.tbl || '').length)));
  const mcw = Math.min(28, Math.ceil(Math.max(0, ...cols.map((c) => wlen(colOf(c) || noColTxt(c)) + (c.tbl ? 0 : -mtw)))));
  const html = `<div class="mapv ${o.wide ? 'wide' : ''}" style="--mtw:${mtw};--mcw:${Math.max(6, mcw)}">${legend}
    ${[...groups].map(([g, list]) => `<div class="mgrp"><div class="mgh">${o.by === 'table' && tc[g] ? `<span class="mt" style="--tc:${tc[g]};border-radius:6px;font-family:var(--mono)" onclick="go('${link('t', g)}')">${esc(g)}</span> <span style="font-weight:600;color:var(--ink2)">${esc((TBL[g] && TBL[g].name) || '')}</span>` : esc(g)} <em>${list.length}</em></div>${head}${list.map((c) => mapRow(c, toks, tc, o.wide)).join('')}</div>`).join('') || '<div class="empty small">맞는 컬럼이 없습니다.</div>'}
    ${cut ? `<div class="mfoot"><button data-more>전체 ${total}개 보기</button></div>` : ''}</div>`;
  return { html, bind: (root) => {
    root.querySelectorAll('[data-tf]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); o.tf = o.tf === b.dataset.tf ? null : b.dataset.tf; redraw(o); }));
    const m = root.querySelector('[data-more]'); if (m) m.onclick = (e) => { e.stopPropagation(); o.limit = 0; redraw(o); };
  } };
}
function drawMapInto(el, s, toks, o) { const v = mapView(s, toks, o, (o2) => drawMapInto(el, s, toks, o2)); el.innerHTML = v.html; v.bind(el); }

const ORDER = ['old', 'col', 'tbl', 'sql', 'logic', 'svc', 'cmb', 'ov', 'ev', 'memo', 'req', 'rev', 'hist', 'full'];
function preview(r, toks) {
  const s = r.s;
  const groups = {}; r.hits.forEach((h) => { if (h.kind !== 'name' && (!fKind || h.kind === fKind) && !(h.kind === 'col' && s.columns.length)) (groups[h.kind] = groups[h.kind] || []).push(h); });
  const seen = new Set();
  const body = ORDER.filter((k) => groups[k]).map((k) => {
    const list = groups[k].filter((h) => { const id = k + JSON.stringify(h.obj).slice(0, 200); if (seen.has(id)) return false; seen.add(id); return true; });
    const tab = { col: 'col', tbl: 'col', sql: 'sql', logic: 'logic', svc: 'flow', cmb: 'logic', memo: 'memo', req: 'mat', rev: 'mat', hist: 'mat', old: 'mat', ev: 'ev' }[k] || 'sum';
    return `<div class="hg"><div class="hgh">${kindTag(k)}<span class="n">${list.length}곳</span></div>
      ${list.slice(0, 6).map((h) => `<div class="hrow">${pvRow(h, toks)}</div>`).join('')}
      ${list.length > 6 ? `<a class="more" onclick="go('${link('s', s.key, tab)}')">${list.length - 6}곳 더 →</a>` : ''}</div>`;
  }).join('');
  const nRel = relList(s).length;
  return `<div class="ph">${staleNote(s, r)}<h3>${modTag(s.module)}${hl(s.name, toks)}</h3>
    <div class="chips"><span class="chip id">${esc(pidTxt(s))}</span>${s.reqId ? `<span class="chip id">${esc(s.reqId)}</span>` : ''}${srcChip(s)}${revTag(s)}${s.base.map((b) => `<span class="chip id" title="기준 화면">기준 ${esc(b)}</span>`).join('')}<span class="chip">${esc(wName(s))}</span>${s.parsed ? '' : '<span class="chip warn">구조 미해석</span>'}</div>
    ${s.folder && !DEMO ? `<div class="fprow">${fpathHtml(s.folder, 'sm')}</div>` : ''}
    ${spBar(s, true)}
    ${s.overview ? `<div class="ov">${sent(hl(s.overview, toks))}</div>` : ''}
    <div class="acts"><button class="btn pri" onclick="go('${link('s', s.key)}')">사양서 열기</button>${s.excel && !DEMO ? `<button class="btn" onclick="openExcel('${esc(s.key)}')">엑셀 미리보기</button>` : ''}${s.sql.length ? `<button class="btn" onclick="openSql('${esc(s.key)}', null, ${esc(JSON.stringify(sqlTok(r)))})">쿼리 ${s.sql.length}</button>` : ''}${nRel ? `<button class="btn" onclick="go('${link('s', s.key, 'rel')}')">연관 프로그램 ${nRel}</button>` : ''}</div>
    ${r.others && r.others.length ? `<div class="muted small" style="margin-top:8px">같은 프로그램의 ${r.others.map((k) => { const o = BYKEY[k]; return o ? `<a onclick="go('${link('s', k)}')">${esc(wName(o))} · ${esc(dateTxt(o))}</a>` : ''; }).join(', ')} 에서도 찾았습니다 (최신 기준으로 하나만 보임)</div>` : ''}
  </div><div class="pb">
    ${s.columns.length ? `<div class="pvsec">화면 ↔ DB 매핑 <span class="n">컬럼 ${s.columns.length} · 테이블 ${Object.keys(tblColors(s)).length}${r.hits.some((h) => h.kind === 'col') ? ` · <mark>검색어 걸린 줄</mark>` : ''}</span><a onclick="go('${link('s', s.key, 'col')}')">크게 보기 →</a></div><div id="pvmap"></div>` : ''}
    ${body ? `${s.columns.length ? '<div class="pvsec">그 밖에 걸린 곳</div>' : ''}${body}` : s.columns.length ? '' : `<div class="empty small">이름이 걸렸습니다.</div>`}
    ${(() => { const v = viewList(s), v0 = v[0]; return v0 ? `<div class="pvsec">${viewKind(v0) === 'html' ? '목업' : '출력물'}${v.length > 1 ? `<span class="n">${viewLabel(v) === '목업 · 출력물' ? viewCountTxt(v) : v.length + '개'}</span>` : ''}</div><div class="mini-mock vk-${viewKind(v0)}" style="margin-top:0" onclick="openMock('${esc(v0)}')">${viewThumb(v0)}</div>` : ''; })()}</div>`;
}
function pvRow(h, toks) {
  const o = h.obj;
  if (h.kind === 'old') return `<div><span class="chip stale" style="height:20px">${esc(revName(o.rev.no))}</span> <span class="muted small">${esc(KIND[o.sub] || '')}${o.rev.label ? ' · ' + esc(o.rev.label) : ''}</span></div><div class="d">${hl(trim(snippet(o.line, toks), 260), toks)}</div>`;
  if (h.kind === 'col') return `<div><span class="map"><span class="lb">${hl(o.label || '-', toks)}</span><span class="ar">←</span>${o.tbl ? tblHtml(o.tbl) : ''}${colOf(o) ? `<code>${hl(colOf(o), toks)}</code>` : ` <span class="muted">${esc(trim(noColTxt(o), 40))}</span>`}</span>
    ${o.display ? `<span class="chip" style="height:20px;margin-left:6px">${esc(o.display)}</span>` : ''}${o.change === '추가' ? '<span class="chip add" style="height:20px;margin-left:4px">추가</span>' : o.change === '변경' ? '<span class="chip chg" style="height:20px;margin-left:4px">변경</span>' : ''}
    <span class="muted small" style="margin-left:6px">${esc(o.area || '')}</span>${(() => { const dn = tdColName(o.tbl, colOf(o)); return dn && tdNz(dn) !== tdNz(o.label) ? `<span class="muted small" style="margin-left:6px">사전: ${hl(dn, toks)}</span>` : ''; })()}</div>${o.desc ? `<div class="d">${sent(hl(trim(o.desc, 220), toks))}</div>` : ''}`;
  if (h.kind === 'tbl') return `<div>${tblHtml(o.id)} ${esc(o.name)} ${crudHtml(o.crud)}${(() => { const dn = tdName(o.id); return dn && tdNz(dn) !== tdNz(o.name) ? `<span class="muted small" style="margin-left:6px">사전: ${hl(dn, toks)}</span>` : ''; })()}</div>${o.note ? `<div class="d">${sent(hl(trim(o.note, 200), toks))}</div>` : ''}`;
  if (h.kind === 'sql' && o.key) return `<div><a class="sqlopen" onclick="openSql(${esc(JSON.stringify(o.key))}, ${+o.k}, ${esc(JSON.stringify(o.t || ''))})" title="이 쿼리 바로 보기"><code>${hl(o.name, toks)}</code> 쿼리 보기 →</a></div><pre>${hl(trim(o.line, 220), toks)}</pre>`;
  if (h.kind === 'sql' || h.kind === 'req' || h.kind === 'rev') return `<div><code>${hl(o.name, toks)}</code></div><pre>${hl(trim(o.line, 220), toks)}</pre>`;
  if (h.kind === 'svc') return `<div><code>${hl(o.id, toks)}</code> ${hl(o.name, toks)}</div>${o.note ? `<div class="d">${sent(hl(trim(o.note, 200), toks))}</div>` : ''}`;
  if (h.kind === 'cmb') return `<div><code>${hl(o.id, toks)}</code> · ${hl(o.usedBy, toks)}</div>${o.name ? `<div class="d">${hl(trim(o.name, 200), toks)}</div>` : ''}`;
  return `<div>${hl(trim(snippet(String(o), toks), 260), toks)}</div>`;
}
/* 정답 카드: 검색어가 테이블 이름이나 컬럼 이름과 똑같으면 맨 위에 바로 보여 준다 */
function answerCard(toks) {
  for (const t of toks) {
    const T = t.toUpperCase();
    if (TBL[T]) {
      const e = TBL[T]; const sp = Object.entries(e.specs).map(([i, c]) => ({ s: S[i], c }));
      const w = sp.filter((x) => /[CUD]/.test(x.c)).length;
      return `<div class="answer"><div class="ai"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg></div><div style="flex:1;min-width:0">
        <h3>${tblHtml(T)} <span class="muted" style="font-weight:500;font-size:14px">${esc(e.name)}</span></h3>
        <div class="sub">사양서 <b>${sp.length}</b>곳에서 씀 · 저장 ${w} · 조회 ${sp.length - w} · 화면에 나온 컬럼 ${Object.keys(e.cols).length}개 <a onclick="go('${link('t', T)}')">테이블 전체 보기 →</a></div>
        <div class="uses">${sp.slice(0, 14).map((x) => `<span class="use" onclick="go('${link('s', x.s.key)}')">${modTag(x.s.module)}<span class="unm" title="${esc(x.s.name)}">${esc(x.s.name)}</span>${crudHtml(x.c)}</span>`).join('')}${sp.length > 14 ? `<span class="muted small">외 ${sp.length - 14}</span>` : ''}</div></div></div>`;
    }
    const tbls = Object.values(TBL).filter((e) => e.cols[T]);
    if (tbls.length) {
      const all = tbls.flatMap((e) => e.cols[T].map((u) => ({ ...u, t: e.id })));
      const bySpec = new Map(); all.forEach((u) => { const k = u.s + '|' + u.t; if (!bySpec.has(k)) bySpec.set(k, { ...u, ls: [] }); bySpec.get(k).ls.push(u.label); });
      const uses = [...bySpec.values()].map((u) => ({ ...u, label: labelsTxt(u.ls) }));
      const labels = [...new Set(uses.map((u) => u.label))];
      return `<div class="answer"><div class="ai"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h7"/></svg></div><div style="flex:1;min-width:0">
        <h3><code style="color:var(--k-col)">${esc(T)}</code> ${tbls.map((e) => tblHtml(e.id)).join(' ')}</h3>
        <div class="sub">화면 <b>${new Set(uses.map((u) => u.s)).size}</b>곳에 나옴 · 화면 라벨: ${labels.slice(0, 6).map((l) => `<b>${esc(l)}</b>`).join(', ')}</div>
        <div class="uses">${uses.slice(0, 14).map((u) => `<span class="use" onclick="go('${link('s', S[u.s].key, 'col')}')">${modTag(S[u.s].module)}<span class="unm" title="${esc(S[u.s].name)} · ${esc(u.label)}">${esc(S[u.s].name)} <span class="lb">· ${esc(u.label)}</span></span></span>`).join('')}</div></div></div>`;
    }
  }
  return '';
}

/* ---------------- 사양서 ---------------- */
function renderSpec(key, tab) {
  const s = BYKEY[key]; if (!s) return renderHome();
  const rels = relList(s);
  const nMat = s.prompts.length + s.reviews.length + s.outputs.length + s.files.length + s.revisions.length + s.history.length;
  const evN = evOkOf(s).length, evCN = evCandOf(s).length;
  const tabs = [['sum', '요약'], ['ev', '근거' + (evCN ? `<span class="n evc" title="확인 대기 후보">후보 ${evCN}</span>` : ''), evN || null], ['col', '테이블 · 컬럼', s.columns.length || s.tables.length], ['logic', '로직', s.func.length + s.tech.length],
    ...(s.sql.length ? [['sql', '쿼리', s.sql.length]] : []), ['flow', '흐름', s.services.length || null],
    ...(s.memo ? [['memo', '결정 메모']] : []), ['test', '테스트', s.tests.length], ['rel', '연관', rels.length], ...(nMat ? [['mat', '자료', nMat]] : []),
    ...(s.olds.length ? [['diff', '판 비교', s.olds.length]] : []), ...(hasStd(s) ? [['std', '표준 대비', s.columns.filter((c) => c.change).length || null]] : []), ['sim', '비슷한 화면'], ['deep', '심층']];
  if (!tabs.some((t) => t[0] === tab)) tab = 'sum';
  pushRecent(s.key);
  const par = s.parent && BYKEY[s.parent], kids = s.children.map((k) => S[k]);
  // 같은 프로그램의 다른 판 · 사본 / 이름만 같은 다른 모듈 사양서
  const copies = s.copies.map((k) => BYKEY[k]).filter(Boolean);
  const sp = spList(s), spCut = spCutList(s), spA = spAll(s);
  // 옆 「연관 프로그램」 카드는 같은 프로그램만인 것을 빼고 (바로 위 카드에 따로 보임)
  const relsO = rels.filter((e) => e.types.some((t) => t !== '같은 프로그램'));
  $('app').innerHTML = `
  <div class="crumb"><a onclick="go('#/')">홈</a>›<a onclick="setScope('p:${esc(s.project)}')">${esc(pName(s.project))}</a><span>(${esc(wName(s))})</span>›<a onclick="fMod='${esc(s.module)}';fSrc=fKind=null;go('${link('q', '*')}')">${esc(MODN[s.module] || s.module)}</a>›<span>${esc(s.name)}</span></div>
  ${staleNote(s, null)}
  <div class="card dhero" style="--mc:${modColor(s.module)}">
    <h1>${modTag(s.module)}${esc(s.name)}${favBtn(s)}</h1>
    <div class="chips"><span class="chip id">${esc(pidTxt(s))}</span>${s.reqId ? `<span class="chip id" title="요구ID">${esc(s.reqId)}</span>` : ''}${srcChip(s)}${revTag(s)}${!s.isLatest ? `<span class="chip stale">${s.stale === 'old' ? '최신 판 아님' : '같은 판 · 다른 폴더'}</span>` : ''}
      ${s.base.map((b) => `<span class="chip id" title="기준 화면">기준 ${esc(b)}</span>`).join('')}
      ${s.parsed ? `<span class="chip ok" title="읽은 방식">${esc(s.adapter)}</span>` : s.adapter === '자료만' ? '<span class="chip">엑셀 없음 · 자료만</span>' : '<span class="chip warn">구조 미해석 · 본문만</span>'}
      ${s.programType ? `<span class="chip">${esc(s.programType.split('(')[0])}</span>` : ''}</div>
    ${s.folder && !DEMO ? `<div class="fprow"><span class="muted small">폴더 위치</span>${fpathHtml(s.folder)}</div>` : ''}
    ${spBar(s)}
    <div class="ov">${sent(esc(s.overview || '요약이 없습니다 (1.개요를 읽지 못함).'))}</div>
    <div class="acts">${s.excel && !DEMO ? `<button class="btn" onclick="openExcel('${esc(s.key)}')"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/></svg>엑셀 미리보기</button>` : ''}
      ${s.sql.length ? `<button class="btn" onclick="openSql('${esc(s.key)}')"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/></svg>쿼리 미리보기 ${s.sql.length}</button>` : ''}
      ${s.folder && !DEMO ? `<button class="btn" onclick="copyPath('${esc(s.folder)}')" title="탐색기 주소창에 붙여 넣으세요"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>폴더 경로 복사</button>` : ''}</div>
    <div class="kpis">
      <div class="kpi"><div class="v">${esc(s.confirmedAt || '—')}</div><div class="l">${s.source === '수기' ? '최종 이력' : '확정'}${s.rev ? ` · ${revName(s.rev)}` : ''}${s.revisions.length > 1 ? ` <a onclick="go('${link('s', s.key, 'mat')}')">(판 ${s.revisions.length}개)</a>` : ''}</div></div>
      <div class="kpi"><div class="v">${s.tables.length}</div><div class="l">테이블</div></div>
      <div class="kpi"><div class="v">${s.columns.length}</div><div class="l">화면 컬럼</div></div>
      ${s.sql.length ? `<div class="kpi"><div class="v">${s.sql.length}</div><div class="l">쿼리</div></div>` : ''}
      <div class="kpi"><div class="v">${viewList(s).length}</div><div class="l">${viewLabel(viewList(s))}</div></div>
      <div class="kpi"><div class="v">${s.tests.length}</div><div class="l">테스트</div></div>
    </div>
  </div>
  <div class="dlay">
    <div class="card"><div style="padding:14px 14px 0"><div class="tabs">${tabs.map(([k, l, n]) => `<button class="tab ${tab === k ? 'on' : ''}" onclick="go('${link('s', s.key, k)}')">${l}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div></div>
      <div class="tbody" id="tb" style="padding-top:4px"></div></div>
    <div class="side">
      ${(() => { const v = viewList(s), mix = viewLabel(v) === '목업 · 출력물'; return `<div class="card"><div class="ch">${viewLabel(v)} <span class="muted">${mix ? viewCountTxt(v) : v.length + '개'}</span></div><div class="cb">
        ${v.length ? v.map((m, k) => `<div class="thumb vk-${viewKind(m)}" style="${k ? 'margin-top:8px;height:110px' : ''}" onclick="openMock('${esc(m)}')" title="누르면 크게">${viewThumb(m)}<span class="cap">${mix && viewKind(m) !== 'html' ? `<i class="vkt">${viewKind(m) === 'pdf' ? 'PDF' : '출력물'}</i>` : ''}${esc(fileName(m))}</span></div>`).join('') : '<div class="muted small">목업 없음</div>'}</div></div>`; })()}
      ${copies.length ? `<div class="card"><div class="ch">같은 프로그램의 판 · 사본 <span class="muted">${copies.length + 1}곳</span></div><div class="cb"><ul class="list cp">
        ${[s, ...copies].sort((a, b) => (b.isLatest ? 1 : 0) - (a.isLatest ? 1 : 0) || (b.confirmedAt || '').localeCompare(a.confirmedAt || '')).map((o) => `<li><span class="chip ${o.isLatest ? 'ok' : o.stale === 'old' ? 'stale' : ''}" style="height:20px">${o.isLatest ? '최신' : o.stale === 'old' ? '옛 판' : '사본'}</span>${o === s ? `<b>${esc(wName(o))}</b><span class="muted small">지금 보는 것</span>` : `<a onclick="go('${link('s', o.key)}')">${esc(wName(o))}</a>`}<span class="r">${esc(dateTxt(o))}${o.nid !== s.nid ? `<button class="spx" onclick="spSplit('${esc(o.key)}')" title="같은 프로그램이 아니면 이 폴더의 사양서를 따로 떼어 보입니다 (되돌릴 수 있음)">따로 보기</button>` : ''}</span></li>`).join('')}</ul></div></div>` : ''}
      <div class="card" id="spcard"><div class="ch">같은 프로그램 · 다른 사양서 <span class="muted">${spA.length}</span><a class="r small" onclick="spPick('${esc(s.key)}')" title="이름이 달라 자동으로 못 찾은 같은 프로그램 사양서를 잇습니다">+ 직접 잇기</a></div><div class="cb">
        ${spA.length ? `<ul class="list sp">${spA.map((e) => `<li>${modTag(e.t.module)}<a onclick="go('${link('s', e.t.key)}')" title="${esc(e.t.name)}">${esc(e.t.name)}</a><span class="r">${e.how === '사본' ? `<button class="spx" onclick="spSplit('${esc(e.t.key)}')" title="같은 프로그램이 아니면 이 폴더의 사양서를 따로 떼어 보입니다 (되돌릴 수 있음)">따로 보기</button>` : `<button class="spx" onclick="spUnlink('${esc(s.key)}','${esc(e.t.key)}')" title="같은 프로그램이 아니면 연결을 풉니다 (되돌릴 수 있음)">연결 해제</button>`}</span><div class="spm2">${spHow(e.how)}${spMeta(e.t)}</div></li>`).join('')}</ul>`
          : '<div class="muted small">이름이 같은 다른 폴더 · 다른 도구의 사양서가 없습니다. 이름이 다른데 같은 프로그램이면 「+ 직접 잇기」.</div>'}
        ${spCut.length ? `<details class="spcut"><summary>떼어 놓은 것 ${spCut.length}</summary><ul class="list">${spCut.map((c, ci) => `<li>${modTag(c.r ? c.r.module : c.mod)}${c.r ? `<a onclick="go('${link('s', c.r.key)}')">${esc(c.r.name)}</a>` : `<span>${esc(c.nm)}</span>`}<span class="r"><button class="spx" onclick="spRelink('${esc(s.key)}',${ci})">다시 잇기</button></span><div class="spm2"><span class="muted small">${esc(c.r ? wName(c.r) : c.ws)}${c.r ? ' · ' + esc(dateTxt(c.r)) : ' · 지금 색인에 없음'}</span></div></li>`).join('')}</ul></details>` : ''}</div></div>
      ${par || kids.length ? `<div class="card"><div class="ch">본 화면 · 팝업</div><div class="cb"><ul class="list">
        ${par ? `<li><span class="muted small">본 화면</span><a onclick="go('${link('s', par.key)}')">${esc(par.name)}</a></li>` : ''}
        ${kids.map((k) => `<li><span class="muted small">${k.name.includes('_출력물') || (!k.excel && (k.outputs || []).length) ? '출력물' : '팝업'}</span><a onclick="go('${link('s', k.key)}')">${esc(k.name.replace(s.name + '_', ''))}</a></li>`).join('')}</ul></div></div>` : ''}
      ${relsO.length || s.related.length ? `<div class="card"><div class="ch">연관 프로그램 <span class="muted">${relsO.length}</span>${relsO.length ? `<a class="r small" onclick="go('${link('s', s.key, 'rel')}')">전체 보기</a>` : ''}</div><div class="cb"><ul class="list">
        ${relsO.slice(0, 7).map((e) => `<li>${modTag(e.t.module)}<a onclick="go('${link('s', e.t.key)}')" title="${esc(e.t.name)}">${esc(e.t.name)}</a><span class="r">${e.types.slice(0, 2).map(relTag).join('')}</span></li>`).join('')}
        ${relsO.length > 7 ? `<li><a onclick="go('${link('s', s.key, 'rel')}')">${relsO.length - 7}개 더 →</a></li>` : ''}
        ${!relsO.length ? s.related.map((r) => `<li style="display:block">${linkify(r.replace('연관 프로그램: ', ''))}</li>`).join('') : ''}</ul></div></div>` : ''}
      <div class="card"><div class="ch">흐름 <a class="r small" onclick="go('${link('s', s.key, 'flow')}')">크게</a></div><div class="cb flowsvg">${flowSvg(s, true)}</div></div>
    </div>
  </div>`;
  ({ sum: tabSum, ev: tabEv, col: tabCol, logic: tabLogic, sql: tabSql, flow: tabFlow, memo: tabMemo, test: tabTest, rel: tabRel, mat: tabMat, diff: tabDiff, std: tabStd, sim: tabSim, deep: tabDeep }[tab] || tabSum)(s, rels);
  hydrate($('app'));
}
const fileName = (ref) => String(ref).split('/').pop();
function linkify(txt) { let h = esc(txt); L.forEach((o) => { if (o.name.length > 3 && h.includes(esc(o.name))) h = h.split(esc(o.name)).join(`<a onclick="go('${link('s', o.key)}')">${esc(o.name)}</a>`); }); return h; }
function linesHtml(arr) {
  // 한 줄 안의 여러 문장은 줄을 나누고, 이어지는 줄은 원래 들여쓰기 + 머리 번호만큼 띄운다
  arr = arr.flatMap((l) => { const m = /^(\s*)((?:\d+(?:-\d+)*\.?|[·\-•※])\s+)?/.exec(l); const pad = m[1] + ' '.repeat((m[2] || '').length); return sentTxt(l).split('\n').map((x, i) => (i ? pad + x : x)); });
  return arr.map((l) => { const t = esc(l); if (/^\d+\.\s/.test(l)) return `<span class="h1">${t}</span>`; if (/^\s{3,}·/.test(l)) return `<span class="sub">${t}</span>`; return t; }).join('\n')
    .replace(/(\b[A-Z][A-Z0-9]{0,5}_[A-Z0-9_]{2,}\b)/g, (m) => (TBL[m] ? tblHtml(m) : `<code>${m}</code>`));
}
/* 쓰는 테이블 카드: 테이블마다 색 · 이름 · CRUD · 쓰임(문장마다 줄바꿈) · 이 화면에서 쓰는 컬럼(라벨 → 컬럼) */
function tableCards(s) {
  if (!s.tables.length) return `<div class="muted">${s.parsed ? '사양서의 4.기술사양 테이블 표가 비어 있습니다 (사양서에 테이블 정보가 없음).' : '없음'}</div>`;
  const tc = tblColors(s);
  return `<div class="tcards">${s.tables.map((t) => {
    // 같은 컬럼을 쓰는 칸은 한 칩으로 묶는다 (1~12월 수량 | DN_BASE_QTY)
    const grp = new Map();
    s.columns.filter((c) => c.tbl === t.id).forEach((c) => { const k = colOf(c) || '§' + c.label; if (!grp.has(k)) grp.set(k, { ...c, ls: [], descs: [] }); const g = grp.get(k); g.ls.push(c.label); if (c.desc) g.descs.push(c.label + ': ' + trim(c.desc, 80)); });
    const cols = [...grp.values()].map((g) => ({ ...g, label: labelsTxt(g.ls), desc: g.ls.length > 1 ? g.descs.slice(0, 4).join('\n') : g.desc }));
    const nSpec = TBL[t.id] ? Object.keys(TBL[t.id].specs).length : 0;
    const MAX = 24;
    const dt = tdT(t.id, s.project), useD = !!(dt && dt.name && (!t.name || t.nameFrom));
    const ccOf = (c) => { const ks = tdIds(colOf(c)), dcs = dt ? ks.map((k) => dt.cols[k]).filter(Boolean) : []; return { dc: dcs.length === 1 && ks.length === 1 ? dcs[0] : null, dcs, miss: !!(ks.length && tdHasCols(dt) && dcs.length < ks.length) }; };
    return `<div class="tcard" style="--tc:${tc[t.id] || 'var(--line2)'}">
      <div class="tch"><span class="mt" onclick="go('${link('t', t.id)}')" title="누르면 자세히 보기 · 복사 메뉴${dt && dt.name ? `\n테이블 사전: ${esc(dt.name)}${dt.desc ? ' — ' + esc(trim(dt.desc, 120)) : ''}` : ''}">${esc(t.id)}</span><b>${esc(useD ? dt.name : t.name || (TBL[t.id] && TBL[t.id].name) || '')}</b>${useD ? '<span class="muted small" title="이 사양서에는 테이블 이름이 없어 테이블 사전(AI 정리)의 이름을 보여 줍니다">· 사전 이름</span>' : t.nameFrom ? `<span class="muted small" title="이 사양서에는 테이블 이름이 없어 「${esc(t.nameFrom)}」 사양서에 적힌 이름을 보여 줍니다">· 다른 사양서 이름</span>` : ''}${crudHtml(t.crud)}
        ${nSpec > 1 ? `<a class="r" onclick="go('${link('t', t.id)}')">사양서 ${nSpec}곳에서 씀 →</a>` : ''}</div>
      ${t.note ? `<div class="tcn">${sent(esc(t.note))}</div>` : ''}
      ${cols.length ? `<div class="tcc">${cols.slice(0, MAX).map((c) => { const q = ccOf(c); return `<span class="cc${q.miss ? ' miss' : ''}" title="${esc(c.area || '')}${c.desc ? ' — ' + esc(sentTxt(trim(c.desc, 160))) : ''}${q.dcs.length ? '\n\n사전: ' + esc(q.dcs.map(tdColTip).join('\n사전: ')) : ''}${q.miss ? '\n\n⚠ 테이블 사전에 없는 컬럼이 있습니다' : ''}"><span>${esc(c.label || '-')}</span>${colOf(c) ? `<code>${esc(colOf(c))}</code>` : `<code class="none">${esc(noColTxt(c))}</code>`}</span>`; }).join('')}
        ${cols.length > MAX ? `<a class="more" onclick="colKey='${esc(s.key)}';colTf='${esc(t.id)}';colBy='table';go('${link('s', s.key, 'col')}')">+${cols.length - MAX} 더 보기</a>` : ''}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}
function tabSum(s) {
  const added = s.columns.filter((c) => c.change === '추가'), changed = s.columns.filter((c) => c.change === '변경');
  $('tb').innerHTML = `${evWhyHtml(s)}
    ${s.screenDesc ? `<div class="sec">화면 구성</div><div class="lines">${esc(s.screenDesc)}</div>` : ''}
    ${s.devStyle ? `<div class="sec">개발 방식</div><div>${esc(s.devStyle.replace('개발 방식: ', ''))}</div>` : ''}
    <div class="sec">쓰는 테이블 ${s.tables.length}</div>
    ${tableCards(s)}
    ${added.length || changed.length ? `<div class="sec">표준 대비 바꾼 것 — 추가 ${added.length} · 변경 ${changed.length} <a class="small" style="font-weight:600" onclick="go('${link('s', s.key, 'std')}')">자세히 →</a></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${added.map((c) => `<span class="chip add">+ ${esc(c.label)}</span>`).join('')}${changed.map((c) => `<span class="chip chg">~ ${esc(c.label)}</span>`).join('')}</div>` : ''}
    ${!s.parsed && s.fulltext ? `<div class="sec">본문 (엑셀에서 읽은 글)</div><div class="lines" style="max-height:440px;overflow:auto;font-size:12px">${esc(trim(s.fulltext, 8000))}</div>` : ''}`;
}
let colFilter = '', colArea = '전체', colBy = 'area', colTf = null, colKey = null;
function tabCol(s) {
  if (colKey !== s.key) { colKey = s.key; colArea = '전체'; colTf = null; colFilter = ''; }
  const areas = ['전체', ...new Set(s.columns.map((c) => c.area))];
  if (!areas.includes(colArea)) colArea = '전체';
  // 검색 결과에서 왔으면 그 검색어가 걸린 줄을 칠해 둔다
  const fromSearch = LAST && LAST.shown.some((x) => x.s.key === s.key) ? LAST.toks : [];
  $('tb').innerHTML = s.columns.length ? `<div class="filterline"><input id="cf" placeholder="이 사양서 안에서 찾기 (라벨 · 컬럼 · 설명)" value="${esc(colFilter)}">
      <span class="seg" title="묶는 기준"><button class="${colBy === 'area' ? 'on' : ''}" data-by="area">화면 자리별</button><button class="${colBy === 'table' ? 'on' : ''}" data-by="table">테이블별</button></span>
      ${areas.length > 2 ? `<span class="seg">${areas.map((a) => `<button class="${a === colArea ? 'on' : ''}" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</span>` : ''}</div>
    ${fromSearch.length ? `<div class="muted small" style="margin:-4px 0 10px"><mark>노란 줄</mark> = 검색어 ${fromSearch.map((t) => `<b>${esc(t)}</b>`).join(' · ')} 가 걸린 컬럼</div>` : ''}
    <div id="colmap"></div>`
    : `<div class="empty">화면 컬럼을 읽지 못했습니다.</div><div class="sec">쓰는 테이블</div><div style="display:flex;gap:6px;flex-wrap:wrap">${s.tables.map((t) => tblHtml(t.id)).join('')}</div>`;
  if (!s.columns.length) return;
  const sync = (o) => { colTf = o.tf; };
  const redraw = () => { const o = { wide: true, by: colBy, tf: colTf, text: colFilter, area: colArea }; const v = mapView(s, [...fromSearch, ...(colFilter ? [colFilter] : [])], o, (o2) => { sync(o2); redraw(); }); $('colmap').innerHTML = v.html; v.bind($('colmap')); };
  $('cf').oninput = (e) => { colFilter = e.target.value; redraw(); };
  document.querySelectorAll('.seg button[data-a]').forEach((b) => (b.onclick = () => { colArea = b.dataset.a; tabCol(s); }));
  document.querySelectorAll('.seg button[data-by]').forEach((b) => (b.onclick = () => { colBy = b.dataset.by; tabCol(s); }));
  redraw();
}
function tabLogic(s) {
  $('tb').innerHTML = `<div class="sec">기능 · 업무 흐름</div><div class="lines">${linesHtml(s.func) || '<span class="muted">없음</span>'}</div>
    <div class="sec">기술 · 체크 로직</div><div class="lines">${linesHtml(s.tech) || '<span class="muted">없음</span>'}</div>
    ${s.combos.length ? `<div class="sec">콤보 · 값 출처</div><table class="t"><tr><th>콤보 서비스</th><th>쓰는 곳</th><th>설명</th></tr>${s.combos.map((c) => `<tr><td><code>${esc(c.id)}</code></td><td>${esc(c.usedBy)}</td><td class="desc">${sent(esc(c.name))}</td></tr>`).join('')}</table>` : ''}`;
}
let sqlPick = 0, sqlFind = '';
/* 쿼리 줄 정리(보기만 · 복사는 원문): 글자('…') · 주석은 그대로 두고 FROM · WHERE · JOIN … 앞에서 줄을 바꾸고 AND · OR 는 들여 쓴다 */
let SQLFMT = ls.get('sf.sqlfmt') === '1';
const SQL_SPLIT = /('(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\/)/;
function sqlPretty(t) {
  return String(t || '').split(SQL_SPLIT).map((p, i) => (i % 2 ? p : p
    .replace(/\b(BETWEEN\s+\S+\s+)AND\b/gi, '$1\u0001')
    .replace(/[ \t]*\n(?:[ \t]*\n){2,}/g, '\n\n')
    .replace(/[ \t\r\n]+\b((?:INNER|CROSS|(?:LEFT|RIGHT|FULL)(?:\s+OUTER)?)\s+JOIN|JOIN|FROM|WHERE|GROUP\s+BY|ORDER\s+BY|HAVING|UNION(?:\s+ALL)?|VALUES|SET)\b/gi, (m, k) => '\n' + k.toUpperCase().replace(/\s+/g, ' '))
    .replace(/[ \t\r\n]+\b(AND|OR)\b[ \t]*/gi, (m, k) => '\n   ' + k.toUpperCase() + ' ')
    .replace(/\u0001/g, 'AND'))).join('');
}
const sqlShow = (t) => (SQLFMT ? sqlPretty(t) : t || '');
/* 파라미터: @이름 · :이름 · #{…} · ${…} (글자 · 주석 밖에서만) */
function sqlParams(t) {
  const code = String(t || '').split(SQL_SPLIT).filter((p, i) => !(i % 2)).join(' ');
  const set = new Set();
  for (const m of code.matchAll(/(^|[^\w@:&#])(@[A-Za-z_]\w*|:[A-Za-z_]\w*|#\{[^}\n]+\}|\$\{[^}\n]+\})/g)) set.add(m[2]);
  return [...set];
}
const sqlParamsHtml = (t) => { const p = sqlParams(t); return p.length ? `<div class="sqlparams"><span class="muted small">파라미터 ${p.length}</span>${p.slice(0, 40).map((x) => `<span class="p">${esc(x)}</span>`).join('')}${p.length > 40 ? `<span class="muted small">외 ${p.length - 40}</span>` : ''}</div>` : ''; };
const fmtBtn = (id) => `<button class="btn sm${SQLFMT ? ' on' : ''}" id="${id}" title="긴 줄의 쿼리를 FROM · WHERE · JOIN · AND 앞에서 나눠 봅니다 (보기만 바뀌고 복사는 원문)">줄 정리${SQLFMT ? ' 켬' : ''}</button>`;
function sqlHtml(text, find) {
  let h = esc(text);
  h = h.replace(/(^|[^\w@:&#])(@[A-Za-z_]\w*|:[A-Za-z_]\w*|#\{[^}<\n]+\}|\$\{[^}<\n]+\})/g, '$1<span class="p">$2</span>');
  h = h.replace(/(--[^\n]*)/g, '<span class="c">$1</span>');
  h = h.replace(/\b(SELECT|FROM|WHERE|AND|OR|INNER|LEFT|RIGHT|OUTER|JOIN|ON|GROUP BY|ORDER BY|HAVING|INSERT|INTO|VALUES|UPDATE|SET|DELETE|MERGE|UNION|ALL|CASE|WHEN|THEN|ELSE|END|AS|IN|IS|NOT|NULL|EXISTS|WITH|DISTINCT|TOP)\b/g, '<span class="k">$1</span>');
  h = h.replace(/\b([A-Z][A-Z0-9]{0,6}_[A-Z0-9_]{2,})\b/g, (m) => (TBL[m] ? `<span class="tbl" onclick="go('${link('t', m)}')">${m}</span>` : m));
  if (find) h = h.replace(new RegExp('(' + reEsc(esc(find)) + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>');
  return h;
}
/* 쿼리 묶음 이름: 어느 폴더에서 왔는지(수기 폴더에서 합쳐 온 것은 그 작업공간) + 하위 폴더 */
const sqlGroup = (f) => [f.origin, f.dir || '(프로그램 폴더)'].filter(Boolean).join(' · ');
/* 보이는 순서: 화면 쿼리 먼저, 확인 · 검증 · 시뮬레이션은 뒤로 (원래 번호는 그대로) */
const sqlOrder = (s) => s.sql.map((f, k) => k).sort((a, b) => (s.sql[a].aux ? 1 : 0) - (s.sql[b].aux ? 1 : 0));
/* 검색 결과에서 쿼리를 열 때 쿼리에 걸린 검색어로 바로 찾아 둔다 */
const sqlTok = (r) => { const h = r && (r.hits || []).find((x) => x.kind === 'sql'); return (h && h.obj && h.obj.t) || ''; };
/* 색인에 앞부분(30000자)만 들어간 파일인가 — 새 색인은 cut 표시, 옛 색인은 글자 수로 가늠 */
const sqlCut = (f) => (f.cut != null ? !!f.cut : (f.text || '').length >= 30000);
const AUX_TIP = '확인 · 검증 · 시뮬레이션 · 작업용 쿼리 — 이 화면이 쓰는 테이블(CRUD)에는 넣지 않습니다';

/* 쿼리 미리보기 (엑셀 미리보기처럼 팝업) — 왼쪽 파일 목록 · 오른쪽 쿼리 · 위에 쿼리 안에서 찾기 */
const FULLSQL = new Map(); // path → 전체 글 (색인에는 앞 30000자만 있다)
window.openSql = (key, pick, find) => {
  const s = BYKEY[key]; if (!s || !s.sql.length) return;
  const st = { k: pick == null || !s.sql[pick] ? sqlOrder(s)[0] : +pick, q: find || '' };
  const hit = (f) => has(FULLSQL.get(f.path) || f.text, st.q) || has(f.name, st.q); // 쿼리 글이나 파일 이름에 있으면
  if (st.q && pick == null && !hit(s.sql[st.k])) { const k = sqlOrder(s).find((i) => hit(s.sql[i])); if (k != null) st.k = k; }
  const txt = (f) => FULLSQL.get(f.path) || f.text || '';
  const cut = (f) => !FULLSQL.has(f.path) && sqlCut(f); // 앞부분만 색인됨
  const cnt = (f) => (st.q ? txt(f).toLowerCase().split(st.q.toLowerCase()).length - 1 : 0);
  const list = () => {
    const groups = new Map();
    sqlOrder(s).forEach((k) => { const g = sqlGroup(s.sql[k]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); });
    return [...groups].map(([g, ks]) => `<li class="grp">${esc(g)}</li>` + ks.map((k) => {
      const f = s.sql[k], n = cnt(f);
      return `<li data-k="${k}" class="${k === st.k ? 'on' : ''}${st.q && !n && !has(f.name, st.q) ? ' dim' : ''}" title="${esc(f.name)}">${esc(f.name.replace(/\.sql$/i, ''))}${f.aux ? `<span class="aux" title="${esc(AUX_TIP)}">확인용</span>` : ''}${n ? `<em>${n}</em>` : ''}</li>`;
    }).join('')).join('');
  };
  const view = () => {
    const f = s.sql[st.k];
    return `<div class="sqlhead"><code title="${esc(f.path.split('|').pop())}">${esc(f.dir ? f.dir + '/' : '')}${esc(f.name)}</code>
      <span class="muted">${(f.size / 1024).toFixed(1)}KB${f.aux ? ' · 확인용' : ''}${cut(f) ? ' · <b>앞부분만</b>' : ''}</span>
      ${cut(f) && !DEMO ? '<button class="btn sm" id="sqlFull">전체 불러오기</button>' : ''}
      <span class="sp"></span>${st.q ? `<span class="muted">${cnt(f) ? cnt(f) + '곳' : '쿼리 글에는 없음'}</span>` : ''}
      ${fmtBtn('sqlFmt')}<button class="btn sm" id="sqlCopy">복사</button></div>${sqlParamsHtml(txt(f))}<pre class="code" id="sqlCode">${sqlHtml(sqlShow(txt(f)) || '(빈 파일)', st.q)}</pre>`;
  };
  const draw = (keepFocus) => {
    $('sqlList').innerHTML = list(); $('sqlView').innerHTML = view();
    $('sqlList').querySelectorAll('li[data-k]').forEach((li) => (li.onclick = () => { st.k = +li.dataset.k; draw(); }));
    $('sqlCopy').onclick = () => navigator.clipboard.writeText(txt(s.sql[st.k])).then(() => toast('쿼리를 복사했습니다'), () => toast('복사하지 못했습니다'));
    $('sqlFmt').onclick = () => { SQLFMT = !SQLFMT; ls.set('sf.sqlfmt', SQLFMT ? '1' : '0'); draw(); };
    const fb = $('sqlFull');
    if (fb) fb.onclick = async () => {
      const f = s.sql[st.k]; fb.disabled = true; fb.textContent = '불러오는 중…';
      try { FULLSQL.set(f.path, SF.decode(await (await (await SF.fileHandle(f.path)).getFile()).arrayBuffer())); draw(); }
      catch (e) { toast(e.message || '불러오지 못했습니다'); fb.disabled = false; fb.textContent = '전체 불러오기'; }
    };
    const m = $('sqlCode').querySelector('mark'); if (m && !keepFocus) m.scrollIntoView({ block: 'center' });
    else if (!keepFocus) $('sqlCode').scrollTop = 0;
  };
  openModal(`쿼리 — ${s.name}`, `<div class="sqlm"><div class="sqlmside"><input id="sqlQ" placeholder="쿼리 안에서 찾기 (컬럼 · 테이블 · 조건)" value="${esc(st.q)}" autocomplete="off" spellcheck="false"><ul class="sqllist" id="sqlList"></ul></div><div class="sqlmmain" id="sqlView"></div></div>`,
    `<span class="muted small">${s.sql.length}개 파일</span>`);
  $('sqlQ').oninput = (e) => {
    st.q = e.target.value.trim();
    if (st.q && !hit(s.sql[st.k])) { const k = sqlOrder(s).find((i) => hit(s.sql[i])); if (k != null) st.k = k; }
    draw(true); const m = $('sqlCode').querySelector('mark'); if (m) m.scrollIntoView({ block: 'center' });
  };
  // 쿼리 안의 테이블 이름을 누르면 테이블 화면으로 가면서 팝업을 닫는다
  $('sqlView').addEventListener('click', (e) => { if (e.target.closest('.tbl')) closeModal(); });
  draw();
};
function tabSql(s) {
  if (!s.sql.length) { $('tb').innerHTML = '<div class="empty">이 사양서 폴더에는 쿼리 파일이 없습니다.</div>'; return; }
  if (sqlPick >= s.sql.length) sqlPick = sqlOrder(s)[0];
  const groups = new Map(); sqlOrder(s).forEach((k) => { const g = sqlGroup(s.sql[k]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); });
  const used = Object.entries(s.sqlTables).sort();
  const draw = () => {
    const f = s.sql[sqlPick];
    const cut = sqlCut(f);
    $('sqlv').innerHTML = `<div class="sqlhead"><code>${esc(f.dir ? f.dir + '/' : '')}${esc(f.name)}</code><span class="muted">${(f.size / 1024).toFixed(1)}KB${f.aux ? ' · 확인용' : ''}${cut ? ' · 앞부분만' : ''}</span>
      <span class="sp"></span>${fmtBtn('sqlFmtT')}<button class="btn sm" onclick="openSql('${esc(s.key)}', ${sqlPick}, document.getElementById('sf').value)">크게 보기${cut ? ' · 전체' : ''}</button><button class="btn sm" id="sqlCopyT">복사</button></div>${sqlParamsHtml(f.text)}<pre class="code">${sqlHtml(sqlShow(f.text) || '(빈 파일)', sqlFind)}</pre>`;
    $('sqlCopyT').onclick = () => navigator.clipboard.writeText(f.text || '').then(() => toast('쿼리를 복사했습니다'), () => toast('복사하지 못했습니다'));
    $('sqlFmtT').onclick = () => { SQLFMT = !SQLFMT; ls.set('sf.sqlfmt', SQLFMT ? '1' : '0'); draw(); };
    document.querySelectorAll('.sqllist li[data-k]').forEach((li) => li.classList.toggle('on', +li.dataset.k === sqlPick));
  };
  $('tb').innerHTML = `${used.length ? `<div class="sec">쿼리에서 쓰는 테이블 ${used.length} <span class="muted small" style="font-weight:400">확인용 쿼리는 빼고 셉니다</span></div><div class="tgrid">${used.map(([t, c]) => `<span>${tblHtml(t)}${crudHtml(mergeCrud('', c))}</span>`).join('')}</div>` : ''}
    <div class="filterline"><input id="sf" placeholder="쿼리 안에서 찾기 (컬럼 · 조건)" value="${esc(sqlFind)}"></div>
    <div class="sqlwrap"><ul class="sqllist">${[...groups].map(([d, ks]) => `<li class="grp">${esc(d)}</li>` + ks.map((k) => {
      const n = sqlFind ? (s.sql[k].text || '').toLowerCase().split(sqlFind.toLowerCase()).length - 1 : 0;
      return `<li data-k="${k}" title="${esc(s.sql[k].name)}">${esc(s.sql[k].name.replace(/\.sql$/i, ''))}${s.sql[k].aux ? `<span class="aux" title="${esc(AUX_TIP)}">확인용</span>` : ''}${n ? `<em>${n}</em>` : ''}</li>`; }).join('')).join('')}</ul><div id="sqlv"></div></div>`;
  document.querySelectorAll('.sqllist li[data-k]').forEach((li) => (li.onclick = () => { sqlPick = +li.dataset.k; draw(); }));
  $('sf').oninput = (e) => {
    sqlFind = e.target.value;
    if (sqlFind && !has(s.sql[sqlPick].text, sqlFind)) { const k = s.sql.findIndex((f) => has(f.text, sqlFind)); if (k >= 0) sqlPick = k; }
    tabSql(s); const i = $('sf'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  };
  draw();
}
window.toastMsg = toast;
function flowSvg(s, mini) {
  const svcs = s.services.filter((v) => v.use !== '기준').slice(0, mini ? 4 : 8);
  const tbs = s.tables.slice(0, mini ? 5 : 10);
  if (!svcs.length && !tbs.length) return '<div class="muted small">흐름 정보 없음</div>';
  const W = mini ? 300 : 900, rowH = mini ? 30 : 42, bw = mini ? 88 : 250, bh = mini ? 22 : 32;
  const n = Math.max(svcs.length, tbs.length, 1), H = n * rowH + 20;
  const x1 = 6, x2 = (W - bw) / 2, x3 = W - bw - 6;
  const box = (x, y, cls, t, sub) => `<g class="n ${cls}"><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6"/><text x="${x + 8}" y="${y + (sub && !mini ? 14 : bh / 2 + 4)}"${mini ? ' style="font-size:10.5px"' : ''}>${esc(trim(t, mini ? 10 : 34))}</text><title>${esc(t)}</title>${sub && !mini ? `<text class="sm" x="${x + 8}" y="${y + 27}">${esc(trim(sub, 40))}</text>` : ''}</g>`;
  const uiY = H / 2 - bh / 2;
  let g = box(x1, uiY, 'ui', mini ? '화면' : '화면 · ' + s.name, mini ? '' : '조회조건 · 버튼');
  const mid = svcs.length ? svcs : [{ name: '조회 · 저장', id: '' }];
  mid.forEach((v, k) => { const y = 10 + k * rowH; g += `<path d="M${x1 + bw},${uiY + bh / 2} C${x2 - 20},${uiY + bh / 2} ${x1 + bw + 20},${y + bh / 2} ${x2},${y + bh / 2}"/>` + box(x2, y, 'svc', v.name || v.id, v.id); });
  tbs.forEach((t, k) => { const y = 10 + k * rowH; mid.forEach((v, j) => { const sy = 10 + j * rowH; if (j === 0 || (v.note || '').includes(t.id)) g += `<path d="M${x2 + bw},${sy + bh / 2} C${x3 - 20},${sy + bh / 2} ${x2 + bw + 20},${y + bh / 2} ${x3},${y + bh / 2}"/>`; }); g += box(x3, y, 'tb', t.id, (t.crud ? t.crud + ' · ' : '') + t.name); });
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function tabFlow(s) {
  $('tb').innerHTML = `<div class="muted small" style="margin-bottom:10px">사양서의 서비스와 테이블로 그린 흐름입니다.</div><div class="flowsvg">${flowSvg(s, false)}</div>
    ${s.services.length ? `<div class="sec">서비스</div><table class="t"><tr><th>서비스</th><th>이름</th><th>쓰임</th><th>설명</th></tr>${s.services.map((v) => `<tr><td><code>${esc(v.id)}</code></td><td>${esc(v.name)}</td><td style="white-space:nowrap">${esc(v.use)}</td><td class="desc">${sent(esc(v.note))}</td></tr>`).join('')}</table>` : ''}`;
}
function mdLite(md) {
  return md.split('\n').map((l) => { const t = esc(l);
    if (l.startsWith('### ')) return `<h3>${t.slice(4)}</h3>`; if (l.startsWith('## ')) return `<h2>${t.slice(3)}</h2>`;
    if (l.startsWith('# ') || l.startsWith('>')) return '';
    if (/^\s*- /.test(l)) return `<div style="padding-left:${l.match(/^\s*/)[0].length * 8 + 8}px">• ${t.replace(/^\s*- /, '')}</div>`;
    return t ? `<p>${t}</p>` : ''; }).join('').replace(/`([^`]+)`/g, '<code>$1</code>');
}
function tabMemo(s) { $('tb').innerHTML = s.memo ? `<div class="memo">${mdLite(s.memo)}</div>` : '<div class="empty">대화 메모 없음</div>'; }
function tabTest(s) {
  const row = (t) => (Array.isArray(t) ? t : [t.step || t.case || t.name || '', t.input || t.data || '', t.expected || t.exp || t.result || '']);
  $('tb').innerHTML = `<table class="t"><tr><th style="width:28%">상황 · 절차</th><th style="width:22%">입력</th><th>기대 결과</th></tr>${s.tests.map((t) => { const r = row(t); return `<tr><td>${sent(esc(r[0]))}</td><td>${sent(esc(r[1]))}</td><td class="desc">${sent(esc(r[2]))}</td></tr>`; }).join('') || '<tr><td colspan=3 class="muted">없음</td></tr>'}</table>`;
}
/* 연관 탭: 이 사양서가 말한 프로그램(→) · 이 사양서를 말한 프로그램(←) · 같은 기준 화면 */
let relType = '';
function tabRel(s, rels) {
  rels = rels || relList(s);
  const cnt = {}; rels.forEach((e) => e.types.forEach((t) => (cnt[t] = (cnt[t] || 0) + 1)));
  if (relType && !cnt[relType]) relType = '';
  const shown = rels.filter((e) => !relType || e.types.includes(relType));
  const evHtml = (ev, dir, t) => {
    const k = ev.term ? ev.line.indexOf(ev.term) : -1;
    const line = k > 60 ? '…' + ev.line.slice(k - 40) : ev.line;
    return `<div class="ev"><span class="dir ${dir}" title="${dir === 'out' ? '이 사양서에 적힌 글' : '「' + esc(t.name) + '」 사양서에 적힌 글'}">${dir === 'out' ? '→' : '←'}</span><span class="loc">${esc(ev.loc)}</span>${relTag(ev.type)}<span class="tx">${hl(trim(line, 220), ev.term ? [ev.term] : [])}</span></div>`;
  };
  $('tb').innerHTML = `
    <div class="muted small" style="margin-bottom:10px">사양서 글(요약 · 로직 · 컬럼 설명 · 서비스 · 메모 · 연관 프로그램 · 이력 · 요청 글)에 나온 다른 화면 이름 · 프로그램ID · 요구ID 로 찾았습니다. 종류는 그 줄의 말(재사용 · 기준 · 참조 · 참고 · 호출 · 연계)로 가릅니다. 「같은 프로그램」 = 이름이 같은(또는 직접 이은) 다른 폴더 · 다른 도구의 사양서. 같은 프로젝트 · 최신 판 기준.</div>
    ${rels.length ? `<div class="seg relseg"><button class="${relType ? '' : 'on'}" data-rt="">전체 <em>${rels.length}</em></button>${RORDER.filter((t) => cnt[t]).map((t) => `<button class="${relType === t ? 'on' : ''}" data-rt="${esc(t)}">${esc(t)} <em>${cnt[t]}</em></button>`).join('')}</div>` : ''}
    ${shown.length ? `<div class="rels">${shown.map((e) => {
      const ev = [...e.out.map((x) => ['out', x]), ...e.in.map((x) => ['in', x])];
      return `<div class="relrow"><div class="rh">${modTag(e.t.module)}<a onclick="go('${link('s', e.t.key)}')">${esc(e.t.name)}</a><span class="muted small">${esc(pidTxt(e.t))} · ${esc(dateTxt(e.t))}</span>
          <span class="rts">${e.types.map(relTag).join('')}</span>
          <span class="dirs">${e.out.length ? `<span title="이 사양서가 저 프로그램을 말함">→ 말함 ${e.out.length}</span>` : ''}${e.in.length ? `<span title="저 프로그램 사양서가 이 사양서를 말함">← 말해짐 ${e.in.length}</span>` : ''}${e.base ? `<span title="둘 다 같은 표준 화면을 기준으로 함">기준 ${esc(e.base)}</span>` : ''}${e.types.includes('같은 프로그램') ? `<span>${esc(e.t.source)} · ${esc(wName(e.t))}</span>` : ''}</span>
          ${e.types.includes('같은 프로그램') ? `${spHow(e.how)}<button class="spx" onclick="spUnlink('${esc(s.key)}','${esc(e.t.key)}')" title="같은 프로그램이 아니면 연결을 풉니다 (되돌릴 수 있음)">연결 해제</button>` : ''}</div>
        ${e.t.overview ? `<div class="rov">${esc(trim(e.t.overview, 160))}</div>` : ''}
        ${ev.slice(0, 3).map(([d, x]) => evHtml(x, d, e.t)).join('')}
        ${ev.length > 3 ? `<details class="evmore"><summary>근거 ${ev.length - 3}줄 더</summary>${ev.slice(3).map(([d, x]) => evHtml(x, d, e.t)).join('')}</details>` : ''}</div>`;
    }).join('')}</div>` : '<div class="empty">사양서 글에서 다른 프로그램을 말한 곳을 찾지 못했습니다.</div>'}
    ${s.related.length ? `<div class="sec">사양서에 적힌 연관 프로그램 (원문)</div><ul class="list">${s.related.map((r) => `<li style="display:block">${linkify(r.replace('연관 프로그램: ', ''))}</li>`).join('')}</ul>` : ''}`;
  document.querySelectorAll('[data-rt]').forEach((b) => (b.onclick = () => { relType = b.dataset.rt; tabRel(s, rels); }));
}
function tabMat(s) {
  const img = (f) => /\.(png|jpe?g|gif|webp)$/i.test(f.name);
  const fileLi = (f) => `<li><a onclick="openFile('${esc(f.path)}')">${esc(f.name)}</a><span class="r">${esc(f.dir || '')} · ${Math.max(1, Math.round(f.size / 1024))}KB</span></li>`;
  const txt = (t, arr) => (arr.length ? `<div class="sec">${t} ${arr.length}</div>${arr.map((f) => `<details class="txt"><summary><b>${esc(f.name)}</b> <span class="muted small">${esc(f.dir)}</span></summary><div class="lines">${esc(f.text || '')}</div></details>`).join('')}` : '');
  const GN = { oldspec: '구사양서 · 옛 판', legacy: '기존 소스', axsrc: '소스', etc: '기타' };
  const fg = {}; s.files.forEach((f) => (fg[f.group] = fg[f.group] || []).push(f));
  $('tb').innerHTML = `
    ${s.revisions.length ? `<div class="sec">사양서 판 ${s.revisions.length} · 위가 최신</div><ul class="list">${s.revisions.map((r, k) => `<li><span class="chip ${k ? '' : 'ok'}" style="height:20px">${k ? esc(revName(r.no)) : '현재 · ' + esc(revName(r.no))}</span>${DEMO || !r.path ? esc(r.name) : `<a onclick="openExcelRef('${esc(r.path)}')">${esc(r.name)}</a>`}<span class="r">${esc(r.label || '')}</span></li>`).join('')}</ul>
      ${s.olds.length ? '<div class="muted small" style="margin-top:6px">옛 판 내용도 검색합니다 — 검색어가 옛 판에만 있으면 결과에 「옛 판에만 있음」 으로 나옵니다.</div>' : ''}` : ''}
    ${s.history.length ? `<div class="sec">변경 이력 ${s.history.length}</div><table class="t">${s.history.map((h) => `<tr><td style="width:110px;white-space:nowrap">${esc(h[0])}</td><td class="desc">${esc(h.slice(1).join(' · '))}</td></tr>`).join('')}</table>` : ''}
    ${s.outputs.length ? `<div class="sec">출력물 ${s.outputs.length}</div><div class="outs">${s.outputs.filter(img).map((f) => `<div class="thumb" style="height:150px" onclick="openImg('${esc(f.path)}')"><img data-ref="${esc(f.path)}" alt=""><span class="cap">${esc(f.name)}</span></div>`).join('')}</div><ul class="list">${s.outputs.filter((f) => !img(f)).map(fileLi).join('')}</ul>` : ''}
    ${txt('요청 글 (프롬프트)', s.prompts)}${txt('검토 · 리뷰', s.reviews)}
    ${Object.entries(fg).map(([g, a]) => `<div class="sec">${GN[g] || g} ${a.length}</div><ul class="list">${a.slice(0, 60).map(fileLi).join('')}${a.length > 60 ? `<li class="muted">… ${a.length - 60}개 더</li>` : ''}</ul>`).join('')}
    ${(s.folders || []).length ? `<div class="sec">자료를 가져온 폴더</div><ul class="list">${s.folders.map((f) => `<li>${esc(f.label)}<span class="r">${esc(f.path.split('|')[1] || '')}</span></li>`).join('')}</ul>` : ''}`;
  hydrate($('tb'));
}
function tabDeep(s) {
  const byT = {}; s.columns.forEach((c) => { if (c.tbl && c.column && c.column !== '-') (byT[c.tbl] = byT[c.tbl] || new Map()).set(c.column, c); });
  const sqlish = [...s.tech, ...s.func].filter((l) => /JOIN|WHERE|=|LIKE|SUM|GROUP|ORDER|INSERT|UPDATE|DELETE/i.test(l) && /[A-Z_]{4,}/.test(l));
  $('tb').innerHTML = `
    <div class="sec">테이블별로 이 사양서가 쓰는 컬럼</div>
    ${Object.entries(byT).map(([t, m]) => `<div style="margin-bottom:14px"><div style="margin-bottom:6px">${tblHtml(t)} <span class="muted">${esc(TBL[t]?.name || '')}</span> ${crudHtml(TBL[t]?.specs[s.i])}</div>
      <table class="t"><tr><th style="width:220px">컬럼</th><th style="width:180px">화면 라벨</th><th>자리</th></tr>${[...m.values()].map((c) => `<tr><td><code>${esc(c.column)}</code></td><td>${esc(c.label)}</td><td class="muted">${esc(c.area)}</td></tr>`).join('')}</table></div>`).join('') || '<div class="muted">컬럼 매핑 없음</div>'}
    <div class="sec">사양서에 적힌 조회 · 저장 규칙</div><div class="lines">${linesHtml(sqlish.slice(0, 40)) || '<span class="muted">없음</span>'}</div>
    ${s.layout.length ? `<div class="sec">테이블 레이아웃 (5.테이블 레이아웃)</div><div class="lines" style="font-size:12.5px">${linesHtml(s.layout.slice(0, 200))}</div>` : ''}
    ${s.sql.length ? `<div class="sec">실제 쿼리</div><a onclick="go('${link('s', s.key, 'sql')}')">쿼리 ${s.sql.length}개 보기 →</a>` : ''}`;
}

/* 한 화면이 같은 컬럼을 여러 칸에 쓰면 라벨을 모두 보인다 — 숫자만 다른 라벨은 묶는다 (1월 수량 … 12월 수량 → 1~12월 수량) */
function labelsTxt(labels) {
  const g = new Map();
  [...new Set(labels)].forEach((l) => { const m = /^(\D*?)(\d+)(.*)$/.exec(l || ''); const k = m ? m[1] + '#' + m[3] : l; if (!g.has(k)) g.set(k, { m, ls: [] }); g.get(k).ls.push(l); });
  return [...g.values()].map(({ m, ls }) => {
    if (ls.length < 3 || !m) return ls.join(', ');
    const ns = ls.map((l) => +/^\D*?(\d+)/.exec(l)[1]).sort((a, b) => a - b);
    const run = ns.every((n, i) => !i || n === ns[i - 1] + 1);
    return m[1] + (run ? `${ns[0]}~${ns[ns.length - 1]}` : ns.join('·')) + m[3];
  }).join(', ');
}
/* ---------------- 테이블 ---------------- */
let tdF = 'all', tdQs = '';
function renderTable(id) {
  const t = TBL[id], d = tdT(id);
  // 옛 판 · 다른 폴더 사본에만 나오는 테이블
  // (그 프로그램의 최신 판이 이 테이블을 쓰면 빼고, 빠진 것만 보인다)
  const olds = (OLDT[id] || []).filter((x, k, a) => a.findIndex((y) => y.i === x.i && y.no === x.no) === k)
    .filter((x) => { const L1 = BYKEY[S[x.i].latest]; return !(t && L1 && t.specs[L1.i] !== undefined); });
  const oldCard = olds.length ? `<div class="card" style="margin-top:14px"><div class="ch">옛 판 · 사본에만 나옴 <span class="muted">최신 판에는 이 테이블이 없음</span></div><div class="cb"><ul class="list">${olds.map((x) => { const o = S[x.i], L1 = BYKEY[o.latest]; return `<li>${modTag(o.module)}<a onclick="go('${link('s', o.key)}')">${esc(o.name)}</a><span class="chip stale" style="height:20px">${x.no ? esc(revName(x.no)) + '에만' : o.stale === 'old' ? '최신 판 아님' : '다른 폴더 사본'}</span><span class="muted small">${esc(wName(o))}</span>${L1 && L1 !== o ? `<span class="r"><a onclick="go('${link('s', L1.key)}')">최신 판으로 →</a></span>` : ''}</li>`; }).join('')}</ul></div></div>` : '';
  if (!t && !d) { const hid = tdHiddenTxt(id); $('app').innerHTML = `<div class="card empty">${esc(id)} 를 쓰는 최신 판 사양서가 ${esc(scopeLabel())} 안에 없습니다.${hid ? `<div class="small" style="margin-top:8px">${esc(hid)}</div><div style="display:inline-block;text-align:left">${tdModeHtml()}</div>` : ''}</div>${oldCard}`; bindTdMode(); return; }
  const sp = t ? Object.entries(t.specs).map(([i, c]) => ({ s: S[i], c })).sort((a, b) => a.s.module.localeCompare(b.s.module) || a.s.name.localeCompare(b.s.name)) : [];
  const cols = t ? Object.keys(t.cols).sort() : [];
  const writers = sp.filter((x) => /[CUD]/.test(x.c)), readers = sp.filter((x) => !/[CUD]/.test(x.c));
  const li = (x) => `<li>${modTag(x.s.module)}<a onclick="go('${link('s', x.s.key, 'col')}')">${esc(x.s.name)}</a>${x.s.source === '수기' ? '<span class="chip src-m">수기</span>' : ''}<span class="r">${crudHtml(x.c)}</span></li>`;
  const nm = (t && t.name) || (d && d.name) || '';
  const fromD = !!(d && d.name && !(t && t.name));
  // 사양서 컬럼 글 → 컬럼 ID 별 쓰는 사양서 · 라벨
  const idUse = new Map();
  cols.forEach((c) => tdIds(c).forEach((k) => { if (!idUse.has(k)) idUse.set(k, { specs: new Set(), labels: [] }); const u = idUse.get(k); t.cols[c].forEach((z) => { u.specs.add(z.s); u.labels.push(z.label); }); }));
  const hasC = tdHasCols(d), used = new Set(idUse.keys()), std = tdHasStd() && !!d;
  const nAdd = hasC && std ? d.order.filter((c) => /^site/.test(d.cols[c]._o || '')).length : 0, nChg = hasC && std ? d.order.filter((c) => d.cols[c]._o === 'chg').length : 0;
  if ((tdF === 'sadd' && !nAdd) || (tdF === 'schg' && !nChg)) tdF = 'all';
  const miss = hasC ? [...used].filter((k) => !d.cols[k]).sort() : [];
  const nUsed = hasC ? d.order.filter((c) => used.has(c)).length : 0;
  const tip = (c) => { const ks = tdIds(c), xs = d ? ks.map((k) => d.cols[k]).filter(Boolean) : []; return (xs.length ? '\n\n사전: ' + xs.map(tdColTip).join('\n사전: ') : '') + (ks.some((k) => miss.includes(k)) ? '\n\n⚠ 테이블 사전에 없는 컬럼입니다' : ''); };
  $('app').innerHTML = `
  <div class="crumb"><a onclick="go('#/')">홈</a>›<span>테이블</span>›<span>${esc(scopeLabel())}</span></div>
  <div class="card dhero" style="--mc:var(--k-tbl)"><h1><span class="mono">${esc(id)}</span> <span class="muted" style="font-size:16px;font-weight:500">${esc(nm)}</span>${fromD ? ' <span class="muted small" title="사양서에 테이블 이름이 없어 테이블 사전의 이름을 보여 줍니다">· 사전 이름</span>' : ''}</h1>
    ${d ? `<div class="chips">${d.module ? `<span class="chip">${esc(d.module)}</span>` : ''}${d.kind ? `<span class="chip">${esc(d.kind)}</span>` : ''}${(d.keys || []).length ? `<span class="chip id" title="기본 키">키 ${esc(d.keys.join(', '))}</span>` : ''}<span class="chip ok" title="AI 정리로 넣은 테이블 정보가 있습니다">사전 있음</span>${tdOChip(d)}</div>
      ${tdModeHtml()}${tdTNote(d)}
      ${d.desc ? `<div class="ov">${sent(esc(d.desc))}</div>` : ''}<div class="td-src">${[d.src ? `출처: ${esc(d.src)}` : '', d.at ? `넣은 날 ${esc(d.at)}` : ''].filter(Boolean).join(' · ')}</div>`
      : `<div class="ov ai-lines"><span class="muted small">이 테이블은 테이블 사전에 없습니다.</span><span class="muted small">AI 정리로 넣으면 컬럼 이름 · 타입 · 관계가 보입니다.</span>${tdHiddenTxt(id) ? `<span class="small">${esc(tdHiddenTxt(id))}</span>` : ''}</div>${tdHiddenTxt(id) ? tdModeHtml() : ''}`}
    <div class="acts"><button class="btn" onclick="go('#/ai/tbl')">AI 로 정보 넣기</button><button class="btn" onclick="go('${link('trel', id)}')" title="이 테이블과 이어진 테이블을 그림으로">관계도</button><button class="btn" onclick="impGoT('${esc(id)}.')">영향도</button></div>
    <div class="kpis"><div class="kpi"><div class="v">${sp.length}</div><div class="l">사양서</div></div><div class="kpi"><div class="v">${writers.length}</div><div class="l">저장하는 화면</div></div><div class="kpi"><div class="v">${readers.length}</div><div class="l">읽기만</div></div><div class="kpi"><div class="v">${cols.length}</div><div class="l">화면에 나온 컬럼</div></div>${hasC ? `<div class="kpi click" data-tdk="all"><div class="v">${d.order.length}</div><div class="l">사전 컬럼</div></div><div class="kpi click" data-tdk="used"><div class="v">${nUsed}</div><div class="l">사양서에서 쓰는 컬럼</div></div><div class="kpi click" data-tdk="miss"><div class="v" style="${miss.length ? 'color:var(--bad)' : ''}">${miss.length}</div><div class="l">사전에 없는 컬럼</div></div>` : ''}</div></div>
  ${t ? `<div class="grid2"><div class="card"><div class="ch">값을 저장하는 화면 <span class="muted">C · U · D</span></div><div class="cb"><ul class="list">${writers.map(li).join('') || '<li class="muted">사양서 중에는 없음 — 표준 화면이 저장</li>'}</ul></div></div>
    <div class="card"><div class="ch">값을 보여 주는 화면 <span class="muted">R</span></div><div class="cb"><ul class="list">${readers.map(li).join('') || '<li class="muted">없음</li>'}</ul></div></div></div>` : `<div class="card" style="margin-top:14px"><div class="cb muted small">${esc(scopeLabel())} 의 최신 판 사양서는 이 테이블을 쓰지 않습니다.</div></div>`}
  ${hasC ? `<div class="card" style="margin-top:14px" id="tdCard"><div class="ch">컬럼 사전 <span class="muted">${d.order.length}개 · AI 정리로 넣은 정보 · 컬럼을 누르면 영향도</span></div><div class="cb">
    <div class="td-flt">${[['all', '전체'], ['used', '사양서에서 씀'], ['unused', '안 씀'], ['miss', '사전에 없음'], ['key', '키 · 코드 · 참조'], ...(nAdd ? [['sadd', `사이트 추가 ${nAdd}`]] : []), ...(nChg ? [['schg', `사이트 변경 ${nChg}`]] : [])].map(([k, l]) => `<button type="button" data-tdf="${k}" class="${tdF === k ? 'on' : ''}">${l}</button>`).join('')}<input id="tdQ" placeholder="컬럼 · 이름 · 설명에서 찾기" value="${esc(tdQs)}" autocomplete="off" spellcheck="false"></div>
    <div id="tdRows"></div></div></div>` : ''}
  ${d && (d.rels || []).length || (d && Object.values(tdBook()).some((o) => o.id !== id && (o.rels || []).some((r) => r.to === id))) ? `<div class="card" style="margin-top:14px"><div class="ch">관계 <span class="muted">테이블 사전</span></div><div class="cb"><div class="td-rel">${tdRelHtml(id, d)}</div></div></div>` : ''}
  ${t ? `<div class="card" style="margin-top:14px"><div class="ch">컬럼 × 화면 <span class="muted">칸 = 그 화면의 라벨 · 컬럼을 누르면 그 컬럼의 영향도(화면 · 쿼리 · 로직)</span></div><div class="cb">
    ${cols.length ? `<div class="mx"><table><thead><tr><th class="c0">컬럼</th>${sp.map((x) => `<th><a onclick="go('${link('s', x.s.key, 'col')}')">${esc(x.s.name)}</a><div class="muted small" style="font-weight:400">${esc(x.s.module)} ${crudHtml(x.c)}</div></th>`).join('')}</tr></thead>
    <tbody>${cols.map((c) => `<tr><td class="c0"><a onclick="go('${link('c', t.id, c)}')" title="컬럼 영향도${esc(tip(c))}">${esc(c)}</a>${tdIds(c).some((k) => miss.includes(k)) ? ' <span class="chip del" style="height:18px" title="테이블 사전에 없는 컬럼">⚠</span>' : ''}</td>${sp.map((x) => { const us = t.cols[c].filter((z) => z.s === x.s.i); return us.length ? `<td class="on" title="${esc(us.map((u) => u.area + ' · ' + u.label).join('\n'))}">${esc(labelsTxt(us.map((u) => u.label)))}${us.length > 1 ? ` <span class="muted small">(${us.length}칸)</span>` : ''}</td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div>`
    : '<div class="muted">화면 컬럼에 직접 매핑된 컬럼이 없습니다 (조인 · 조건 · 쿼리에만 쓰임).</div>'}
    <div class="impin sm"><span class="muted small">다른 컬럼 영향도</span><input id="tcQ" placeholder="컬럼 이름 — 쿼리에만 쓰는 컬럼도 됩니다" autocomplete="off" spellcheck="false"><button class="btn sm" id="tcGo">보기</button></div></div></div>` : ''}${oldCard}`;
  if ($('tcQ')) {
    const tcGo = () => { const v = $('tcQ').value.trim().toUpperCase().replace(/\s/g, ''); if (v) go(link('c', id, v.split('.').pop())); };
    $('tcGo').onclick = tcGo;
    $('tcQ').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) tcGo(); };
  }
  if (!hasC) { bindTdMode(); return; }
  const rows = () => {
    const nSpec = (k) => (idUse.has(k) ? idUse.get(k).specs.size : 0);
    const all = [...d.order.map((c) => ({ c, x: d.cols[c], n: nSpec(c) })), ...miss.map((c) => ({ c, x: null, n: nSpec(c), miss: true }))];
    const q = tdNz(tdQs);
    const list = all.filter((r) => (tdF === 'all' || (tdF === 'used' && r.n) || (tdF === 'unused' && !r.n && !r.miss) || (tdF === 'miss' && r.miss) || (tdF === 'key' && r.x && ((d.keys || []).includes(r.c) || r.x.ref)) || (tdF === 'sadd' && r.x && /^site/.test(r.x._o || '')) || (tdF === 'schg' && r.x && r.x._o === 'chg'))
      && (!q || tdNz([r.c, r.x && r.x.name, r.x && r.x.desc, r.x && r.x.ref].join(' ')).includes(q)));
    $('tdRows').innerHTML = list.length ? `<div class="tscroll"><table class="t td-dict"><tr><th>컬럼</th><th>이름</th><th>타입</th><th style="width:44px">필수</th><th>코드 · 참조</th><th>설명</th>${std ? '<th style="width:92px" title="표준 · 사이트 추가 · 사이트 변경">출처</th>' : ''}<th style="width:70px">사양서</th></tr>
      ${list.slice(0, 600).map((r) => r.miss ? `<tr class="miss"><td><a class="mono" onclick="go('${link('c', id, r.c)}')">${esc(r.c)}</a></td><td colspan="${std ? 6 : 5}"><span class="chip del">사전에 없음</span>${(() => { const sg = tdSimilar(d, r.c, idUse.has(r.c) ? idUse.get(r.c).labels : []); return sg ? ` <span class="small">비슷한 컬럼 <a class="mono" onclick="go('${link('c', id, sg)}')">${esc(sg)}</a> ${esc((d.cols[sg] || {}).name || '')}</span>` : ''; })()}</td><td>${r.n}곳</td></tr>`
        : `<tr class="${r.n ? '' : 'unused'}"><td><a onclick="go('${link('c', id, r.c)}')" title="컬럼 영향도"><code>${esc(r.c)}</code></a>${(d.keys || []).includes(r.c) ? '<span class="td-kb">키</span>' : ''}</td><td>${esc(r.x.name || '')}</td><td class="mono small">${esc(r.x.type || '')}</td><td>${r.x.req === 'Y' ? 'Y' : ''}</td><td class="small">${esc(r.x.ref || '')}</td><td class="small">${esc(r.x.desc || '')}</td>${std ? `<td>${tdCBadge(r.x)}${r.x._o === 'chg' ? `<div class="muted small tdstdv">${(r.x._df || []).map((f) => { const sv = tdNv(r.x[f]) === tdNv(r.x._b[f]); return `${sv ? '사이트' : '표준'} ${esc(TD_FW[f] || f)}: ${esc(trim(String((sv ? r.x._s : r.x._b)[f]), 40))}`; }).join('<br>')}</div>` : ''}</td>` : ''}<td>${r.n ? r.n + '곳' : '<span class="muted">—</span>'}</td></tr>`).join('')}</table></div>${list.length > 600 ? `<div class="muted small" style="margin-top:6px">앞 600개만 보입니다.</div>` : ''}`
      : '<div class="muted small">고른 조건에 맞는 컬럼이 없습니다.</div>';
  };
  rows();
  bindTdMode();
  const setF = (k) => { tdF = k; document.querySelectorAll('[data-tdf]').forEach((b) => b.classList.toggle('on', b.dataset.tdf === k)); rows(); };
  document.querySelectorAll('[data-tdf]').forEach((b) => (b.onclick = () => setF(b.dataset.tdf)));
  document.querySelectorAll('[data-tdk]').forEach((b) => (b.onclick = () => { setF(b.dataset.tdk); $('tdCard').scrollIntoView({ block: 'start', behavior: 'smooth' }); }));
  $('tdQ').oninput = (e) => { tdQs = e.target.value.trim(); rows(); };
}
/* 표준 + 사이트 테이블 알림 — 지금 보기에서 숨은 컬럼 · 표준과 다른 머리 칸 */
function tdTNote(d) {
  if (!d || !tdHasStd() || d._o !== 'both') return '';
  const ls2 = [];
  if (d._nStd) ls2.push(`표준에만 있는 컬럼 ${d._nStd}개는 지금 보기에서 숨겨져 있습니다. 「병합」으로 보면 함께 보입니다.`);
  if (d._nSite) ls2.push(`사이트에만 있는 컬럼 ${d._nSite}개는 지금 보기에서 숨겨져 있습니다. 「병합」으로 보면 함께 보입니다.`);
  if (d._hd.length) ls2.push(`표준과 다른 칸: ${d._hd.map((f) => `${TD_FW[f]}(표준 「${trim(String(d._b[f]), 30)}」 · 사이트 「${trim(String(d._a[f]), 30)}」)`).join(' · ')}`);
  return ls2.length ? `<div class="tdnote ai-lines">${ls2.map((x) => `<span class="small">${esc(x)}</span>`).join('')}</div>` : '';
}
/* 관계 — 이 테이블이 적은 관계 + 다른 테이블이 이 테이블을 가리킨 관계 */
function tdRelHtml(id, d) {
  const out = [], seen = new Set();
  const one = (dir, to, on, card) => { const k = dir + to + on; if (seen.has(k)) return; seen.add(k); out.push(`<span><b>${dir === 'in' ? '←' : '→'}</b>${tblHtml(to)}<em>${esc(tdName(to) || (TBL[to] && TBL[to].name) || '')}</em>${on ? `<em>${esc(on)}</em>` : ''}${card ? `<em>${esc(card)}</em>` : ''}</span>`); };
  ((d && d.rels) || []).forEach((r) => one(r.dir === 'in' ? 'in' : 'out', r.to, r.on || '', r.card || ''));
  Object.values(tdBook()).forEach((o) => { if (o.id !== id) (o.rels || []).forEach((r) => { if (r.to === id) one(r.dir === 'in' ? 'out' : 'in', o.id, r.on || '', r.card ? r.card.split(':').reverse().join(':') : ''); }); });
  return out.join('');
}

/* ======================================================================
 * 살펴보기 도구 — 컬럼 영향도 · 일관성 검사 · 진척 현황판 · 목업 모음 · 결정 메모 · 즐겨찾기 · 최근 본
 * 모두 「지금 범위(콤보)」 · 최신 판 기준. 이 브라우저에 저장하는 것은 즐겨찾기 · 최근 본 · 쿼리 줄 정리 켬/끔뿐.
 * ====================================================================== */
const SCL = () => L.filter((s) => inScope(s));
const ICO = {
  impact: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22"/>',
  progress: '<path d="M4 19V5M4 19h16"/><path d="M8 15l3-4 3 2 5-6"/>',
  check: '<path d="M9 11l2.5 2.5L16 9"/><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/>',
  memos: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  evidence: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  gantt: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M6 12.5h6M9 16h7"/>',
  ai: '<path d="M11 3l1.9 4.6L17.5 9.5l-4.6 1.9L11 16l-1.9-4.6L4.5 9.5l4.6-1.9z"/><path d="M18.5 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 15h18M9.5 9.5V20"/>',
  tmap: '<rect x="2.5" y="9.5" width="7" height="5" rx="1.2"/><rect x="14.5" y="3.5" width="7" height="5" rx="1.2"/><rect x="14.5" y="15.5" width="7" height="5" rx="1.2"/><path d="M9.5 12h2.5M12 6v12M12 6h2.5M12 18h2.5"/>',
};
const TOOLS = [
  { k: 'impact', t: '영향도', d: '바꾸면 볼 사양서', c: 'var(--k-col)', to: '#/impact' },
  { k: 'progress', t: '진척 현황판', d: '초안 · 확정 · 고칠 것', c: 'var(--ok)', to: '#/progress' },
  { k: 'check', t: '일관성 검사', d: '이름 · 컬럼 · 콤보 어긋남', c: 'var(--k-cmb)', to: '#/check' },
  { k: 'gallery', t: '목업 모음', d: '모든 목업을 한곳에', c: 'var(--brand2)', to: '#/gallery' },
  { k: 'tmap', t: '테이블 지도', d: '모듈 × 테이블 · 관계도', c: 'var(--k-tbl)', to: '#/tmap' },
  { k: 'memos', t: '결정 메모', d: '결정 · 미확정 모아 보기', c: 'var(--k-logic)', to: '#/memos' },
  { k: 'evidence', t: '근거 확인', d: '회의 · 교육 ↔ 사양서', c: 'var(--k-tbl)', to: '#/evidence' },
  { k: 'gantt', t: '작성 간트', d: '시작 ~ 확정 일정', c: 'var(--k-svc)', to: '#/gantt' },
  { k: 'ai', t: 'AI 정리', d: '프롬프트 복사 · 결과 넣기', c: 'var(--brand)', to: '#/ai' },
].map((t) => ({ ...t, i: ICO[t.k] }));
const toolCrumb = (t) => `<div class="crumb"><a onclick="go('#/')">홈</a>›<span>${t}</span>›<span>${esc(scopeLabel())}</span></div>`;
const wordRe = (w) => new RegExp('(^|[^A-Za-z0-9_])' + reEsc(w) + '(?![A-Za-z0-9_])', 'i');
const normLabel = (l) => String(l || '').replace(/\s/g, '').toUpperCase();
const specLink = (s, tab) => `${modTag(s.module)}<a onclick="go('${link('s', s.key, ...(tab ? [tab] : []))}')" title="${esc(s.name)}">${esc(s.name)}</a>`;
/* 엑셀(.xlsx)로 받기 — 머리 줄 + 행들 */
function xlsxDownload(fname, head, rows) {
  try {
    const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
    ws['!cols'] = head.map((h, k) => ({ wch: Math.min(60, Math.max(String(h).length * 2, ...rows.slice(0, 200).map((r) => String(r[k] ?? '').length)) + 2) }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '목록');
    XLSX.writeFile(wb, fname);
    toast(`${fname} 를 받았습니다`);
  } catch (e) { toast('엑셀을 만들지 못했습니다: ' + (e.message || e)); }
}
const todayTxt = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

/* ---------------- 즐겨찾기 · 최근 본 (이 브라우저에만 · 예시 데이터는 따로) ---------------- */
const favLS = () => (DEMO ? 'sf.fav.demo' : 'sf.fav'), recLS = () => (DEMO ? 'sf.recent.demo' : 'sf.recent');
const lsArr = (k) => { try { const v = JSON.parse(ls.get(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const isFav = (k) => lsArr(favLS()).includes(k);
const FAV_TIP = ['즐겨찾기에 넣기 — 오른쪽 아래 ★ 단추에 모아 보입니다', '즐겨찾기에서 빼기'];
const favBtn = (s) => `<button class="favbtn${isFav(s.key) ? ' on' : ''}" data-fk="${esc(s.key)}" onclick="toggleFav(this.dataset.fk)" title="${FAV_TIP[isFav(s.key) ? 1 : 0]}"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg></button>`;
window.toggleFav = (k) => {
  const a = lsArr(favLS()), i = a.indexOf(k);
  if (i >= 0) a.splice(i, 1); else a.unshift(k);
  ls.set(favLS(), JSON.stringify(a.slice(0, 300)));
  toast(i >= 0 ? '즐겨찾기에서 뺐습니다' : '즐겨찾기에 넣었습니다');
  document.querySelectorAll('.favbtn').forEach((b) => { if (b.dataset.fk === k) { b.classList.toggle('on', i < 0); b.title = FAV_TIP[i < 0 ? 1 : 0]; } });
  if ($('fpBox')) drawFavPop();
  updateFab();
};
function pushRecent(k) { const a = lsArr(recLS()).filter((x) => x && x.k !== k); a.unshift({ k, t: Date.now() }); ls.set(recLS(), JSON.stringify(a.slice(0, 30))); updateFab(); }
/* 즐겨찾기 · 최근 본 창 — 오른쪽 아래 ★ · 시계 단추로 엶(배지 범례와 같은 크기) · 위 두 칸으로 서로 바꿈 */
function openFavPop(tab) {
  if (!IDX) { toast('사양서 폴더를 연결하거나 예시로 둘러보면 쓸 수 있습니다'); return; }
  fpTab = tab === 'rec' ? 'rec' : 'fav'; fpQ = '';
  openModal('', `<div class="fp"><div class="fptop"><input id="fpQ" placeholder="목록에서 찾기 — 사양서 이름 · 프로그램ID · 모듈" autocomplete="off" spellcheck="false"><span class="muted small" id="fpHint"></span></div><div id="fpBox"></div></div>`);
  const q = $('fpQ');
  q.oninput = () => { fpQ = q.value.trim(); drawFavPop(); };
  q.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { const a = $('fpBox').querySelector('[data-go]'); if (a) a.click(); } };
  $('fpBox').onclick = (e) => {
    const a = e.target.closest('[data-go]'); if (!a) return;
    closeModal(); go(link('s', a.dataset.go));
  };
  drawFavPop();
  setTimeout(() => { if ($('fpQ')) $('fpQ').focus(); }, 30);
}
window.openFavPop = openFavPop;
function drawFavPop() {
  const box = $('fpBox'); if (!box) return;
  const favs = favSpecs(), recs = recentSpecs(), fav = fpTab === 'fav';
  $('mTitle').textContent = fav ? '즐겨찾기' : '최근 본 사양서';
  $('mTools').innerHTML = `<span class="seg fpseg" role="tablist"><button role="tab" aria-selected="${fav}" class="${fav ? 'on' : ''}" data-fp="fav"><svg viewBox="0 0 24 24">${FAB_ICON.fav}</svg>즐겨찾기<b>${favs.length}</b></button><button role="tab" aria-selected="${!fav}" class="${fav ? '' : 'on'}" data-fp="rec"><svg viewBox="0 0 24 24">${FAB_ICON.rec}</svg>최근 본<b>${recs.length}</b></button></span>${!fav && recs.length ? '<button class="btn ghost fpclr" id="fpClr" title="최근 본 기록을 모두 지웁니다(사양서는 그대로)">목록 지우기</button>' : ''}`;
  $('mTools').querySelectorAll('[data-fp]').forEach((b) => (b.onclick = () => { fpTab = b.dataset.fp; drawFavPop(); if ($('fpQ')) $('fpQ').focus(); }));
  if ($('fpClr')) $('fpClr').onclick = () => { ls.set(recLS(), '[]'); toast('최근 본 목록을 지웠습니다'); drawFavPop(); updateFab(); };
  const ok = (s) => !fpQ || has(s.name, fpQ) || has(pidTxt(s), fpQ) || has(s.module, fpQ) || has(MODN[s.module] || '', fpQ);
  const multiP = new Set(L.map((s) => s.project)).size > 1;
  const row = (s, right) => `<li class="fpr${inScope(s) ? '' : ' out'}" style="--mc:${modColor(s.module)}">
      ${modTag(s.module)}<div class="fpt"><a data-go="${esc(s.key)}" title="${esc(s.name)} — 사양서 열기">${esc(s.name)}</a>
        <span class="fpm">${esc(pidTxt(s))}${s.confirmedAt ? ` · 확정 ${esc(String(s.confirmedAt).slice(0, 10))}` : ' · 확정 전'}${multiP ? ` · ${esc(pName(s.project))}` : ''}${inScope(s) ? '' : ' · <span title="위쪽 범위(프로젝트 콤보) 밖의 사양서입니다">범위 밖</span>'}</span></div>
      ${right ? `<span class="fpa">${right}</span>` : ''}${srcChip(s)}${favBtn(s)}</li>`;
  let html = '', n = 0;
  if (fav) {
    const list = favs.filter(ok); n = list.length;
    html = list.length ? `<ul class="fplist">${list.map((s) => row(s)).join('')}</ul>` : '';
    $('fpHint').textContent = favs.length ? '최근에 넣은 것이 위 · ★ 를 누르면 뺌 · Enter = 첫 사양서 열기' : '';
    if (!favs.length) html = `<div class="fpempty"><svg viewBox="0 0 24 24">${FAB_ICON.fav}</svg><b>아직 즐겨찾기가 없습니다</b><span>사양서 화면 이름 옆 <b>☆</b> 를 누르면 여기에 모입니다. 이 브라우저에만 저장됩니다.</span></div>`;
  } else {
    const list = recs.filter((x) => ok(x.s)); n = list.length;
    const day = (t) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const dd = (d0 - new Date(t).setHours(0, 0, 0, 0)) / 864e5; return dd <= 0 ? '오늘' : dd === 1 ? '어제' : dd < 7 ? '이번 주' : '그 전'; };
    const grp = {}; list.forEach((x) => (grp[day(x.t)] = grp[day(x.t)] || []).push(x));
    html = ['오늘', '어제', '이번 주', '그 전'].filter((g) => grp[g]).map((g) => `<h4 class="fpg">${g}<span class="muted">${grp[g].length}</span></h4><ul class="fplist">${grp[g].map((x) => row(x.s, `<span title="${esc(new Date(x.t).toLocaleString())}">${agoTxt(x.t)}</span>`)).join('')}</ul>`).join('');
    $('fpHint').textContent = recs.length ? '최근 30건 · 이 브라우저 · ☆ 로 바로 즐겨찾기 · Enter = 첫 사양서 열기' : '';
    if (!recs.length) html = `<div class="fpempty"><svg viewBox="0 0 24 24">${FAB_ICON.rec}</svg><b>아직 본 사양서가 없습니다</b><span>사양서를 열면 여기에 시간 순으로 쌓입니다(최근 30건).</span></div>`;
  }
  if ((fav ? favs.length : recs.length) && !n) html = `<div class="fpempty"><b>「${esc(fpQ)}」 에 맞는 사양서가 없습니다</b></div>`;
  box.innerHTML = html;
}
/* 저장한 자리가 지금 색인에 있으면 그 프로그램의 최신 판으로 (없으면 뺀다) */
const favSpecs = () => lsArr(favLS()).map((k) => BYKEY[k] && progOfKey(k)).filter(Boolean).filter((s, i, a) => a.indexOf(s) === i);
const recentSpecs = () => lsArr(recLS()).map((x) => x && BYKEY[x.k] && { s: progOfKey(x.k), t: x.t }).filter(Boolean).filter((x, i, a) => a.findIndex((y) => y.s === x.s) === i);
const agoTxt = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; };

/* ---------------- 컬럼 영향도 ---------------- */
// 한 컬럼(테이블.컬럼)을 바꾸면 함께 볼 곳: 화면 칸 · 쿼리 · 로직 · 컬럼 설명
function colImpact(tid, col) {
  const re = wordRe(col), tre = wordRe(tid), SCs = SCL();
  const T = TBL[tid];
  const screen = ((T && T.cols[col]) || []).map((u) => ({ s: S[u.s], label: u.label, area: u.area }));
  const sql = [], logic = [], other = [];
  SCs.forEach((s) => {
    s.sql.forEach((f, k) => {
      const t = f.text || ''; if (!re.test(t) || !tre.test(t)) return;
      const ls2 = t.split('\n').filter((l) => re.test(l));
      sql.push({ s, f, k, n: ls2.length, ls: ls2.slice(0, 3) });
    });
    [...s.func, ...s.tech].forEach((l) => { if (re.test(l)) logic.push({ s, l, w: '로직' }); });
    s.columns.forEach((c) => {
      if (c.desc && re.test(c.desc) && !(c.tbl === tid && colOf(c) === col)) logic.push({ s, l: `${c.label}: ${c.desc}`, w: '컬럼 설명' });
      if (colOf(c) === col && c.tbl && c.tbl !== tid) other.push({ s, c });
    });
  });
  const by = new Map();
  const get = (s) => { if (!by.has(s.key)) by.set(s.key, { s, labels: new Set(), sql: 0, logic: 0 }); return by.get(s.key); };
  screen.forEach((x) => get(x.s).labels.add(x.label));
  sql.forEach((x) => (get(x.s).sql += 1));
  logic.forEach((x) => (get(x.s).logic += 1));
  const specs = [...by.values()].sort((a, b) => a.s.module.localeCompare(b.s.module) || a.s.name.localeCompare(b.s.name));
  return { screen, sql, logic, other, specs };
}
function renderColumn(tid, col) {
  tid = String(tid || '').toUpperCase(); col = String(col || '').toUpperCase();
  const T = TBL[tid], x = colImpact(tid, col);
  const crud = (s) => (T && T.specs[s.i]) || '';
  const writers = x.specs.filter((e) => /[CUD]/.test(crud(e.s))).length;
  $('app').innerHTML = `
  ${toolCrumb('컬럼 영향도')}
  <div class="card dhero" style="--mc:var(--k-col)"><h1><span class="mono">${esc(tid)}.${esc(col)}</span>${(T && T.name) || tdName(tid) ? ` <span class="muted" style="font-size:16px;font-weight:500">${esc((T && T.name) || tdName(tid))}</span>` : ''}</h1>
    ${tdColHero(tid, col)}
    <div class="ov">이 컬럼을 바꾸거나 지우면 <b>아래 사양서를 함께 확인</b>하세요.<br><span class="muted small">화면 칸 = 사양서 컬럼 매핑 · 쿼리 = 쿼리 파일에 테이블과 컬럼이 함께 나옴 · 로직 = 기능 · 기술 · 컬럼 설명 글</span></div>
    <div class="acts"><button class="btn" onclick="go('${link('t', tid)}')">테이블 보기</button><button class="btn" onclick="go('${link('q', col)}')">이 컬럼으로 검색</button></div>
    <div class="kpis"><div class="kpi"><div class="v">${x.specs.length}</div><div class="l">영향받는 사양서</div></div><div class="kpi"><div class="v">${writers}</div><div class="l">이 테이블에 저장</div></div><div class="kpi"><div class="v">${x.screen.length}</div><div class="l">화면 칸</div></div><div class="kpi"><div class="v">${x.sql.length}</div><div class="l">쿼리 파일</div></div><div class="kpi"><div class="v">${x.logic.length}</div><div class="l">로직 · 설명 줄</div></div></div></div>
  <div class="card" style="margin-top:14px"><div class="ch">영향받는 사양서 <span class="muted">${x.specs.length}건</span></div><div class="cb">
    ${x.specs.length ? `<div class="tscroll"><table class="t"><tr><th>사양서</th><th>화면 라벨</th><th style="width:70px">쿼리</th><th style="width:70px">로직</th><th style="width:110px">테이블 CRUD</th></tr>
      ${x.specs.map((e) => `<tr><td class="nm">${specLink(e.s, 'col')}</td><td>${esc(labelsTxt([...e.labels])) || '<span class="muted">—</span>'}</td><td>${e.sql ? `<a onclick="openSql('${esc(e.s.key)}', null, '${esc(col)}')">${e.sql}개</a>` : '<span class="muted">—</span>'}</td><td>${e.logic || '<span class="muted">—</span>'}</td><td>${crudHtml(crud(e.s))}</td></tr>`).join('')}</table></div>`
      : `<div class="empty" style="padding:24px">${esc(scopeLabel())} 의 최신 판 사양서에서 이 컬럼을 찾지 못했습니다.<br><span class="small">테이블 · 컬럼 이름을 확인하거나 범위를 「전체 프로젝트」로 바꿔 보세요.</span></div>`}</div></div>
  ${x.sql.length ? `<div class="card" style="margin-top:14px"><div class="ch">쿼리에 나온 곳 <span class="muted">${x.sql.length}개 파일 · 줄을 누르면 그 쿼리를 엽니다</span></div><div class="cb">
    ${x.sql.map((h) => `<div class="imrow"><div class="imh">${specLink(h.s, 'sql')}<code class="muted small">${esc(h.f.dir ? h.f.dir + '/' : '')}${esc(h.f.name)}</code>${h.f.aux ? '<span class="aux">확인용</span>' : ''}<span class="r muted small">${h.n}줄</span></div>
      ${h.ls.map((l) => `<div class="imln" onclick="openSql('${esc(h.s.key)}', ${h.k}, '${esc(col)}')">${hl(trim(l.trim(), 220), [col])}</div>`).join('')}</div>`).join('')}</div></div>` : ''}
  ${x.logic.length ? `<div class="card" style="margin-top:14px"><div class="ch">로직 · 컬럼 설명에 나온 곳 <span class="muted">${x.logic.length}줄</span></div><div class="cb">
    ${x.logic.slice(0, 300).map((h) => `<div class="imrow"><div class="imh">${specLink(h.s, 'logic')}<span class="chip" style="height:20px">${h.w}</span></div><div class="imln static">${hl(trim(h.l, 300), [col])}</div></div>`).join('')}</div></div>` : ''}
  ${x.other.length ? `<div class="card" style="margin-top:14px"><div class="ch">같은 컬럼 이름 · 다른 테이블 <span class="muted">참고 — 같은 뜻인지 확인</span></div><div class="cb"><ul class="list">
    ${x.other.slice(0, 200).map((o) => `<li>${specLink(o.s, 'col')}<span class="r">${esc(o.c.label)} ← <span class="tbl" onclick="go('${link('c', o.c.tbl, col)}')">${esc(o.c.tbl)}</span></span></li>`).join('')}</ul></div></div>` : ''}
  ${tdRefCard(tid, col)}`;
}
/* 영향도 첫 화면: 테이블 · 컬럼을 넣거나 많이 쓰는 컬럼에서 고른다 */
function renderImpact() {
  const cols = [];
  Object.values(TBL).forEach((t) => Object.entries(t.cols).forEach(([c, us]) => cols.push({ t: t.id, c, n: new Set(us.map((u) => u.s)).size })));
  cols.sort((a, b) => b.n - a.n || a.t.localeCompare(b.t) || a.c.localeCompare(b.c));
  const tbls = Object.values(TBL).map((t) => ({ id: t.id, name: t.name || tdName(t.id), n: Object.keys(t.specs).length, w: Object.values(t.specs).filter((c) => /[CUD]/.test(c)).length })).sort((a, b) => b.n - a.n).slice(0, 30);
  $('app').innerHTML = `
  ${toolCrumb('영향도')}
  <div class="card dhero" style="--mc:var(--k-col)"><h1>영향도 — 바꾸면 어디를 봐야 하나</h1>
    <div class="ov">테이블이나 컬럼을 바꾸기 전에 <b>함께 확인할 사양서</b>를 모읍니다.<br><span class="muted small">예) <code>S_SO_DTL</code> → 테이블 · <code>S_SO_DTL.DLVY_DT</code> → 컬럼 하나</span></div>
    <div class="impin"><input id="impQ" placeholder="테이블 또는 테이블.컬럼 — 예) S_SO_DTL.DLVY_DT" autocomplete="off" spellcheck="false" list="impList" value="${esc(impPre)}"><datalist id="impList">${[...new Set([...Object.keys(TBL), ...Object.keys(tdBook())])].sort().map((t) => { const nm = (TBL[t] && TBL[t].name) || tdName(t); return `<option value="${esc(t)}"${nm ? ` label="${esc(nm)}"` : ''}>`; }).join('')}</datalist><button class="btn pri" id="impGo">보기</button></div></div>
  <div class="grid2">
    <div class="card"><div class="ch">많이 쓰는 컬럼 <span class="muted">화면에 매핑한 사양서 수 · 누르면 영향도</span></div><div class="cb"><ul class="list">
      ${cols.slice(0, 30).map((c) => `<li><a class="mono" onclick="go('${link('c', c.t, c.c)}')">${esc(c.t)}.${esc(c.c)}</a><span class="r">${c.n}건</span></li>`).join('') || '<li class="muted">없음</li>'}</ul></div></div>
    <div class="card"><div class="ch">많이 쓰는 테이블 <span class="muted">사양서 수 · 저장 화면 수</span></div><div class="cb"><ul class="list">
      ${tbls.map((t) => `<li>${tblHtml(t.id)}<span class="muted small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.name)}</span><span class="r">${t.n}건${t.w ? ` · 저장 ${t.w}` : ''}</span></li>`).join('') || '<li class="muted">없음</li>'}</ul></div></div>
  </div>`;
  const goImp = () => {
    const raw = $('impQ').value.trim(), v = raw.toUpperCase().replace(/\s/g, ''); if (!v) return;
    // 한글 테이블 이름으로 넣어도 찾는다(사양서 이름 · 테이블 사전 이름)
    const byName = /[가-힣]/.test(raw) && (Object.values(TBL).find((o) => o.name && tdNz(o.name) === tdNz(raw)) || Object.values(tdBook()).find((o) => o.name && tdNz(o.name) === tdNz(raw)));
    if (byName) return go(link('t', byName.id));
    const [t, c] = v.split('.');
    if (c) go(link('c', t, c)); else if (TBL[t] || tdT(t)) go(link('t', t)); else toast(`${t} 를 쓰는 사양서가 ${scopeLabel()} 안에 없습니다`);
  };
  if (impPre) { impPre = ''; const q = $('impQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  $('impGo').onclick = goImp;
  $('impQ').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) goImp(); };
}

/* ---------------- 일관성 검사 ---------------- */
// ① 같은 컬럼 · 다른 화면 이름  ② 같은 화면 이름 · 다른 컬럼  ③ 같은 칸 · 다른 콤보(공통코드)
function checkData() {
  const SCs = SCL();
  const A = new Map(), B = new Map(), C = new Map();
  const put = (m, k, sub, s, extra) => { if (!m.has(k)) m.set(k, new Map()); const g = m.get(k); if (!g.has(sub)) g.set(sub, { name: extra, specs: new Set() }); g.get(sub).specs.add(s.i); };
  SCs.forEach((s) => {
    s.columns.forEach((c) => {
      const col = colOf(c); if (!c.tbl || !col || !c.label) return;
      // 숫자만 다른 라벨(1월 수량 · 2월 수량)은 같은 이름으로 본다
      put(A, c.tbl + '.' + col, normLabel(c.label).replace(/\d+/g, '#'), s, c.label);
      if (c.label.replace(/\s/g, '').length >= 3) put(B, normLabel(c.label), col, s, c.label);
    });
    s.combos.forEach((cb) => { const u = String(cb.usedBy || '').replace(/\(.*?\)/g, '').trim(); if (!u || !cb.id) return; put(C, normLabel(u), cb.id, s, u); });
  });
  // 서로 다른 이름(값)을 쓴 사양서 묶음이 실제로 갈릴 때만 (한 화면 안에서만 두 이름을 쓴 것은 빼고)
  const flag = (m) => [...m.entries()].map(([k, g]) => ({ k, items: [...g.entries()].map(([v, o]) => ({ v, name: o.name, specs: [...o.specs].map((i) => S[i]) })).sort((a, b) => b.specs.length - a.specs.length) }))
    .filter((x) => x.items.length > 1 && new Set(x.items.flatMap((i) => i.specs)).size > 1 && x.items.some((a) => x.items.some((b) => a !== b && a.specs.map((s) => s.i).sort().join() !== b.specs.map((s) => s.i).sort().join())))
    .sort((a, b) => b.items.length - a.items.length || new Set(b.items.flatMap((i) => i.specs)).size - new Set(a.items.flatMap((i) => i.specs)).size || a.k.localeCompare(b.k));
  // ④ 사전에 없는 컬럼 ⑤ 테이블 이름 다름 — 테이블 사전(AI 정리)에 넣은 테이블만 견준다
  const Dm = new Map(), Em = new Map();
  SCs.forEach((s) => {
    s.columns.forEach((c) => {
      if (!c.tbl) return;
      const dt = tdT(c.tbl, s.project); if (!tdHasCols(dt)) return;
      tdIds(colOf(c)).forEach((col) => {
        if (dt.cols[col]) return;
        const k = tdUp(c.tbl) + '.' + col;
        if (!Dm.has(k)) Dm.set(k, { k, dt, labels: new Set(), specs: new Set() });
        const g = Dm.get(k); if (c.label) g.labels.add(c.label); g.specs.add(s.i);
      });
    });
    s.tables.forEach((t) => {
      if (!t.id || !t.name || t.nameFrom) return;
      const dn = tdName(t.id, s.project); if (!dn || tdNz(dn) === tdNz(t.name)) return;
      const k = tdUp(t.id);
      if (!Em.has(k)) Em.set(k, { dn, names: new Map() });
      const g = Em.get(k); if (!g.names.has(t.name)) g.names.set(t.name, new Set()); g.names.get(t.name).add(s.i);
    });
  });
  const Dl = [...Dm.values()].map((g) => { const col = g.k.split('.')[1]; return { k: g.k, sug: tdSimilar(g.dt, col, [...g.labels]), items: [{ v: col, name: labelsTxt([...g.labels]) || '-', specs: [...g.specs].map((i) => S[i]) }] }; })
    .sort((a, b) => b.items[0].specs.length - a.items[0].specs.length || a.k.localeCompare(b.k));
  const El = [...Em.entries()].map(([k, g]) => ({ k, items: [{ v: g.dn, name: g.dn, dict: true, specs: [] }, ...[...g.names.entries()].map(([n, ss]) => ({ v: n, name: n, specs: [...ss].map((i) => S[i]) })).sort((a, b) => b.specs.length - a.specs.length)] }))
    .sort((a, b) => a.k.localeCompare(b.k));
  return { A: flag(A), B: flag(B), C: flag(C), D: Dl, E: El };
}
let chkTab = 'A', chkQ = '';
const CHK = {
  A: { t: '같은 컬럼 · 다른 이름', d: '같은 테이블.컬럼을 화면마다 다른 이름으로 부릅니다. 가장 많이 쓴 이름(맨 위)으로 맞출지 보세요.', k: '테이블.컬럼', v: '화면 이름' },
  B: { t: '같은 이름 · 다른 컬럼', d: '같은 화면 이름이 서로 다른 컬럼을 가리킵니다. 뜻이 다르면 이름을 나누고, 같으면 컬럼을 맞추세요.', k: '화면 이름', v: '컬럼' },
  C: { t: '같은 칸 · 다른 콤보', d: '같은 이름의 칸이 서로 다른 콤보 · 공통코드 서비스를 씁니다. 같은 코드를 써야 하는지 보세요.', k: '칸 이름', v: '콤보 서비스' },
  D: { t: '사전에 없는 컬럼', d: '사양서가 쓰는 컬럼이 테이블 사전에 없습니다. 오타인지, 사전에서 빠졌는지 보세요. 비슷한 컬럼이 있으면 함께 보입니다.', k: '테이블.컬럼', v: '화면 이름', td: 1 },
  E: { t: '테이블 이름 다름', d: '사양서에 적은 테이블 이름이 테이블 사전과 다릅니다. 맨 위가 사전 이름입니다.', k: '테이블', v: '테이블 이름', td: 1 },
};
function renderCheck() {
  const D = checkData();
  if (!CHK[chkTab]) chkTab = 'A';
  const list = D[chkTab].filter((x) => !chkQ || has(x.k, chkQ) || x.items.some((i) => has(i.name, chkQ) || has(i.v, chkQ) || i.specs.some((s) => has(s.name, chkQ))));
  const shown = (i) => (chkTab === 'A' || chkTab === 'D' ? i.name : i.v);
  const noTd = CHK[chkTab].td && !Object.keys(tdBook(null)).length;
  const kTxt = (x) => (chkTab === 'A' || chkTab === 'D' || chkTab === 'E' ? x.k : x.items[0].name);
  $('app').innerHTML = `
  ${toolCrumb('일관성 검사')}
  <div class="card dhero" style="--mc:var(--k-cmb)"><h1>일관성 검사</h1>
    <div class="ov">사양서끼리 <b>이름 · 컬럼 · 콤보가 어긋난 곳</b>을 찾습니다.<br><span class="muted small">틀렸다는 뜻은 아닙니다 — 맞출지 사람이 판단합니다. 최신 판 · ${esc(scopeLabel())} 기준.</span></div>
    <div class="kpis">${Object.entries(CHK).map(([k, o]) => `<div class="kpi click${chkTab === k ? ' on' : ''}" data-ck="${k}"><div class="v">${D[k].length}</div><div class="l">${o.t}</div></div>`).join('')}</div></div>
  <div class="card" style="margin-top:14px"><div class="ch">${CHK[chkTab].t} <span class="muted">${list.length}건</span><span class="r"><button class="btn sm" id="chkX">엑셀로 받기</button></span></div><div class="cb">
    <div class="muted small" style="margin-bottom:10px">${sent(CHK[chkTab].d)}</div>
    <div class="filterline"><input id="chkQ" placeholder="목록에서 찾기 — 컬럼 · 이름 · 화면" value="${esc(chkQ)}"></div>
    ${noTd ? `<div class="empty" style="padding:24px">테이블 사전이 아직 없습니다.<br><span class="small">AI 정리로 테이블 정보를 넣으면</span><br><span class="small">사양서와 사전이 다른 곳을 찾습니다.</span><br><button class="btn pri" style="margin-top:10px" onclick="go('#/ai/tbl')">AI 정리 — 테이블 정보</button></div>`
      : list.length ? `<div class="chk">${list.slice(0, 400).map((x) => `<div class="chkrow"><div class="chkk">${chkTab === 'A' || chkTab === 'D' ? `<a class="mono" onclick="go('${link('c', ...x.k.split('.'))}')" title="컬럼 영향도">${esc(x.k)}</a>` : chkTab === 'E' ? `<a class="mono" onclick="go('${link('t', x.k)}')" title="테이블 보기">${esc(x.k)}</a>` : `<b>${esc(x.items[0].name)}</b>`}<span class="muted small">${chkTab === 'D' ? '사전에 없음' : x.items.length + '가지'}</span>${x.sug ? `<span class="chip warn" title="테이블 사전에서 찾은 비슷한 컬럼">비슷한 컬럼&nbsp;<a class="mono" onclick="go('${link('c', x.k.split('.')[0], x.sug)}')">${esc(x.sug)}</a></span>` : ''}</div>
      <div class="chkv">${x.items.map((i, n) => `<div class="chki"><span class="chkn${n ? '' : ' top'}" title="${n ? '' : chkTab === 'E' ? '테이블 사전 이름' : chkTab === 'D' ? '이 컬럼을 쓰는 화면 칸' : '가장 많이 쓴 것'}">${chkTab === 'C' || chkTab === 'B' ? `<code>${esc(shown(i))}</code>` : esc(shown(i))}</span>${i.dict ? '<span class="chip ok">테이블 사전</span>' : `<span class="muted small">${i.specs.length}건</span>`}<span class="chks">${i.specs.slice(0, 8).map((s) => `<a onclick="go('${link('s', s.key, chkTab === 'C' ? 'logic' : 'col')}')">${esc(s.name)}</a>`).join('')}${i.specs.length > 8 ? `<span class="muted small">외 ${i.specs.length - 8}</span>` : ''}</span></div>`).join('')}</div></div>`).join('')}
      ${list.length > 400 ? `<div class="muted small" style="margin-top:8px">앞 400건만 보입니다 — 목록에서 찾기 칸으로 좁히거나 엑셀로 받으세요.</div>` : ''}</div>`
      : '<div class="empty" style="padding:24px">어긋난 곳이 없습니다.</div>'}</div></div>`;
  document.querySelectorAll('[data-ck]').forEach((b) => (b.onclick = () => { chkTab = b.dataset.ck; renderCheck(); }));
  $('chkQ').oninput = (e) => { chkQ = e.target.value.trim(); const p = e.target.selectionStart; renderCheck(); const i = $('chkQ'); i.focus(); i.setSelectionRange(p, p); };
  $('chkX').onclick = () => xlsxDownload(`일관성검사_${CHK[chkTab].t.replace(/[ ·]+/g, '_')}_${todayTxt()}.xlsx`, [CHK[chkTab].k, CHK[chkTab].v, '사양서 수', '사양서'],
    list.flatMap((x) => x.items.map((i) => [kTxt(x), i.dict ? `${shown(i)} (테이블 사전)` : shown(i), i.specs.length, i.specs.map((s) => s.name).join(', ')])));
}

/* ---------------- 진척 현황판 ---------------- */
// 도구 작업공간의 프로그램 폴더(초안만 있는 것 포함 · IDX.programs) + 수기 사양서. 옛 색인(programs 없음)은 확정본만.
function progRows() {
  const rows = [], seen = new Set();
  (IDX.programs || []).forEach((p) => {
    const sp = BYKEY[p.key];
    if (sp) seen.add(sp.key);
    const project = (!DEMO && PMERGE[p.project]) || p.project;
    rows.push({ ...p, projectRaw: p.project, project, source: '도구', spec: sp || null, idNone: !p.programId || p.programId === '미정' });
  });
  S.forEach((s) => {
    if (seen.has(s.key) || (s.source !== '수기' && IDX.programs) || !s.isLatest) return;
    const mo = SF.memoOpen(s.memo);
    rows.push({ key: s.key, project: s.project, workspace: s.workspace, module: s.module, programId: s.programId, name: s.name, folder: s.folder, source: s.source,
      draft: '', draftAt: '', conf: s.excel ? fileName(s.excel) : s.name /* 수기 사양서는 있는 엑셀이 곧 확정본 */, confAt: s.confirmedAt, fileFirst: s.fileFirst || '', fileLast: s.fileLast || '', newer: false, mockups: viewList(s).length, memo: !!s.memo, memoAt: mo.at, open: mo.open.length, openLines: mo.open.slice(0, 6), spec: s, idNone: !s.programId || s.programId === '미정' });
  });
  rows.forEach((r) => {
    r.status = !r.conf ? 'draft' : r.newer ? 'newer' : 'done';
    const s = r.spec; r.add = s ? s.columns.filter((c) => c.change === '추가').length : 0; r.chg = s ? s.columns.filter((c) => c.change === '변경').length : 0;
    r.rev = s ? s.rev : 0;
  });
  return rows.filter((r) => inScope(r));
}
const PST = { draft: ['초안만', 'warn'], newer: ['확정 뒤 고침', 'chg'], done: ['확정', 'ok'] };
let pgF = '', pgMod = '', pgQ = '', pgSort = 'mod';
function renderProgress() {
  const all = progRows();
  const cnt = { all: all.length, done: all.filter((r) => r.status === 'done').length, newer: all.filter((r) => r.status === 'newer').length, draft: all.filter((r) => r.status === 'draft').length, idNone: all.filter((r) => r.idNone).length, open: all.filter((r) => r.open).length };
  const F = { '': ['전체', cnt.all], done: ['확정', cnt.done], newer: ['확정 뒤 고침', cnt.newer], draft: ['초안만', cnt.draft], idNone: ['ID 미정', cnt.idNone], open: ['확인할 말', cnt.open] };
  if (!F[pgF]) pgF = '';
  const mods = [...new Set(all.map((r) => r.module))].sort();
  if (pgMod && !mods.includes(pgMod)) pgMod = '';
  let rows = all.filter((r) => (!pgF || (pgF === 'idNone' ? r.idNone : pgF === 'open' ? r.open : r.status === pgF)) && (!pgMod || r.module === pgMod)
    && (!pgQ || has(r.name, pgQ) || has(r.programId, pgQ) || has(r.workspace, pgQ)));
  const last = (r) => [r.draftAt, r.confAt, r.memoAt].filter(Boolean).sort().pop() || '';
  rows = rows.sort(pgSort === 'new' ? (a, b) => last(b).localeCompare(last(a)) || a.name.localeCompare(b.name) : (a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
  const old = !IDX.programs;
  const nameCell = (r) => r.spec ? `<a onclick="go('${link('s', r.spec.key)}')">${esc(r.name)}</a>` : DEMO || !r.folder ? `<span class="nmx">${esc(r.name)}</span>` : `<a onclick="copyPath('${esc(r.folder)}')" title="확정본이 없어 사양서 화면이 없습니다 — 누르면 폴더 경로를 복사합니다">${esc(r.name)}</a>`;
  $('app').innerHTML = `
  ${toolCrumb('진척 현황판')}
  <div class="card dhero" style="--mc:var(--ok)"><h1>진척 현황판</h1>
    <div class="ov">프로그램마다 <b>초안 · 확정 · 고칠 것</b>을 한눈에 봅니다.<br><span class="muted small">숫자를 누르면 그것만 거릅니다 · 확인할 말 = 대화 메모의 마지막 날짜에 미확정 · 확인 필요 · 대기 · 질문이 나온 줄</span></div>
    <div class="kpis">${Object.entries(F).map(([k, [l, n]]) => `<div class="kpi click${pgF === k ? ' on' : ''}" data-pf="${k}"><div class="v">${n}</div><div class="l">${l}</div></div>`).join('')}</div></div>
  ${old ? '<div class="bn" style="margin-top:14px">지금 색인에는 확정본만 있습니다. 「초안만」 · 「확정 뒤 고침」을 보려면 위쪽 동기화를 한 번 눌러 주세요.</div>' : ''}
  <div class="card" style="margin-top:14px"><div class="ch">프로그램 <span class="muted">${rows.length}건</span><span class="r"><button class="btn sm" id="pgX">엑셀로 받기</button></span></div><div class="cb">
    <div class="filterline"><input id="pgQ" placeholder="목록에서 찾기 — 화면 이름 · 프로그램ID · 작업공간" value="${esc(pgQ)}">
      ${mods.length > 1 ? `<span class="seg"><button class="${pgMod ? '' : 'on'}" data-pm="">모든 모듈</button>${mods.map((m) => `<button class="${pgMod === m ? 'on' : ''}" data-pm="${esc(m)}">${esc(m)}</button>`).join('')}</span>` : ''}
      <span class="seg"><button class="${pgSort === 'mod' ? 'on' : ''}" data-ps="mod">모듈순</button><button class="${pgSort === 'new' ? 'on' : ''}" data-ps="new">최근 작업순</button></span></div>
    ${rows.length ? `<div class="tscroll"><table class="t prog"><tr><th>프로그램</th><th>상태</th><th>확정</th><th>최근 초안</th><th title="표준(기준 화면) 대비 추가 · 변경한 컬럼">표준 대비</th><th title="목업 폴더의 화면 HTML · 출력물 그림 · PDF 수">목업</th><th>확인할 말</th><th>작업공간</th></tr>
      ${rows.map((r) => `<tr><td class="nm">${modTag(r.module)}${nameCell(r)}<span class="chip id${r.idNone ? ' warn' : ''}" style="height:20px">${esc(r.idNone ? 'ID 미정' : r.programId)}</span>${r.source === '수기' ? '<span class="chip src-m" style="height:20px">수기</span>' : ''}</td>
        <td><span class="chip ${PST[r.status][1]}" style="height:22px">${PST[r.status][0]}</span></td>
        <td class="nw">${esc(r.confAt || '—')}${r.rev ? ` <span class="muted small">${esc(revName(r.rev))}</span>` : ''}</td>
        <td class="nw">${esc(r.draftAt || (r.source === '수기' ? '' : '—'))}</td>
        <td class="nw">${r.add || r.chg ? `${r.add ? `<span class="chip add" style="height:20px">+${r.add}</span>` : ''}${r.chg ? ` <span class="chip chg" style="height:20px">~${r.chg}</span>` : ''}` : '<span class="muted">—</span>'}</td>
        <td>${r.mockups || '<span class="muted">—</span>'}</td>
        <td>${r.open ? `<details class="pgopen"><summary>${r.open}줄${r.memoAt ? ` <span class="muted small">${esc(r.memoAt.slice(5))}</span>` : ''}</summary><ul>${r.openLines.map((l) => `<li>${esc(trim(l, 200))}</li>`).join('')}</ul></details>` : '<span class="muted">—</span>'}</td>
        <td class="muted small">${esc(wName(r))}</td></tr>`).join('')}</table></div>`
      : '<div class="empty" style="padding:24px">조건에 맞는 프로그램이 없습니다.</div>'}</div></div>`;
  document.querySelectorAll('[data-pf]').forEach((b) => (b.onclick = () => { pgF = b.dataset.pf; renderProgress(); }));
  document.querySelectorAll('[data-pm]').forEach((b) => (b.onclick = () => { pgMod = b.dataset.pm; renderProgress(); }));
  document.querySelectorAll('[data-ps]').forEach((b) => (b.onclick = () => { pgSort = b.dataset.ps; renderProgress(); }));
  $('pgQ').oninput = (e) => { pgQ = e.target.value.trim(); const p = e.target.selectionStart; renderProgress(); const i = $('pgQ'); i.focus(); i.setSelectionRange(p, p); };
  $('pgX').onclick = () => xlsxDownload(`진척현황_${todayTxt()}.xlsx`, ['모듈', '프로그램ID', '화면 이름', '상태', '확정일', '판', '최근 초안', '표준 대비 추가', '표준 대비 변경', '목업', '확인할 말', '확인할 말 내용', '프로젝트', '작업공간', '출처'],
    rows.map((r) => [r.module, r.idNone ? 'ID 미정' : r.programId, r.name, PST[r.status][0], r.confAt || '', r.rev ? revName(r.rev) : '', r.draftAt || '', r.add, r.chg, r.mockups, r.open, r.openLines.join('\n'), pName(r.project), wName(r), r.source]));
}

/* ---------------- 작성 간트 ----------------
 * 진척 현황판과 같은 프로그램 목록(progRows · 범위 안)을 날짜 축에 그린다.
 * 시작 = 가장 이른 초안 파일 이름 날짜(초안/ · 초안/old/) — 없거나 첫 확정보다 늦으면 「시작 모름」 = 첫 확정일 하루
 * 확정 = 확정/_확정기록.json 의 확정 시각(첫 확정 · 재확정) — 기록이 없으면 확정본 파일 이름 날짜 · 수기 사양서는 확정일
 * 초안만 = 첫 초안 ~ 마지막 초안 · 확정 뒤 고침 = 마지막 확정 ~ 마지막 초안(점선)
 * 기간 = 보이는 사양서의 가장 이른 날 ~ 가장 늦은 날 · 토 · 일 = 휴일 색
 * 보기 — 묶음(사양서별 · 모듈별 · 전체 한 줄) × 단위(일 · 주 · 월) × 너비(좁게 · 보통 · 넓게 · 화면 맞춤) · 기본 = 사양서별 · 일 · 보통 */
const GDAY = 864e5, GWD = ['일', '월', '화', '수', '목', '금', '토'], GW_OK = [18, 28, 42];
const gD = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? new Date(String(s).slice(0, 10) + 'T00:00:00Z') : null);
const gIso = (d) => (d ? d.toISOString().slice(0, 10) : '');
const gMd = (d) => (d ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : '');
let gnQ = '', gnMod = '', gnSort = 'se', gnSel = '', GN_CUR = [], gnFull = false;
/* 보기 설정(이 브라우저에 저장) — unk: 「시작 모름」 글자(기본 끔) · fx: 상하로 움직이면 좌우 자동 · fy: 좌우로 움직이면 상하 자동(둘 다 기본 켬) */
const gOpt = (k) => (k === 'unk' ? ls.get('sf.gantt.unk') === '1' : ls.get('sf.gantt.' + k) !== '0');
/* 자동 따라가기 — 사람이 한 축을 움직이면 다른 축을 부드럽게 맞춘다. 스크립트가 움직인 값은 사람 움직임으로 치지 않는다(서로 부르며 도는 일 없음). */
const GF = { wrap: null, raf: 0, pend: 0, lastL: 0, lastT: 0, x: { t: null, set: null }, y: { t: null, set: null }, geo: [] };
function gFollowStop() { cancelAnimationFrame(GF.raf); cancelAnimationFrame(GF.pend); GF.raf = GF.pend = 0; GF.x.t = GF.y.t = null; GF.wrap = null; }
function gFollowInit(wrap, geo) {
  gFollowStop();
  GF.wrap = wrap; GF.geo = geo; GF.lastL = wrap.scrollLeft; GF.lastT = wrap.scrollTop; GF.x.set = GF.y.set = null;
  wrap.addEventListener('scroll', () => {
    if (GF.wrap !== wrap) return;
    const L = wrap.scrollLeft, T = wrap.scrollTop;
    const mvX = Math.abs(L - GF.lastL) > 0.5 && !(GF.x.set != null && Math.abs(L - GF.x.set) < 1.5);
    const mvY = Math.abs(T - GF.lastT) > 0.5 && !(GF.y.set != null && Math.abs(T - GF.y.set) < 1.5);
    GF.lastL = L; GF.lastT = T;
    if (mvX) { GF.x.t = null; GF.x.set = null; }
    if (mvY) { GF.y.t = null; GF.y.set = null; }
    if (mvX && mvY) return; // 대각선(트랙패드)으로 둘 다 움직이면 사람에게 맡긴다
    if (!mvX && !mvY) return;
    const ax = mvY ? 'x' : 'y';
    if (!gOpt(ax === 'x' ? 'fx' : 'fy')) return;
    cancelAnimationFrame(GF.pend);
    GF.pend = requestAnimationFrame(() => { GF.pend = 0; if (GF.wrap !== wrap) return; gGeoTops(wrap); const t = ax === 'x' ? gFollowX(wrap) : gFollowY(wrap); if (t != null) gFollowGo(ax, t); });
  }, { passive: true });
}
/* 줄 위치(바디 좌표) — 글자 크기 · 배율이 바뀌어도 맞도록 쓸 때마다 잰다 */
function gGeoTops(wrap) { wrap.querySelectorAll('.grow').forEach((el, k) => { const g = GF.geo[k]; if (g) { g.top = el.offsetTop; g.h = el.offsetHeight; } }); }
/* 크기 — 이름 칸 너비 · 머리 높이 · 날짜 창(트랙 좌표) · 줄 위치 */
function gDims(wrap) {
  const head = wrap.querySelector('.ghead'), nm = wrap.querySelector('.gname, .gcorner'), body = wrap.querySelector('.gbody');
  const gn = nm ? nm.offsetWidth : 0, hh = head ? head.offsetHeight : 0;
  return { gn, hh, vw: Math.max(40, wrap.clientWidth - gn), vh: Math.max(40, wrap.clientHeight - hh), bt: body ? body.offsetTop : hh, maxL: Math.max(0, wrap.scrollWidth - wrap.clientWidth), maxT: Math.max(0, wrap.scrollHeight - wrap.clientHeight) };
}
const gClamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* 위아래로 움직였을 때 — 보이는 줄의 막대가 가장 많이(시작 · 끝까지) 보이는 가로 자리. 지금 자리보다 나을 때만 옮긴다(덜 흔들림). */
function gFollowX(wrap) {
  const d = gDims(wrap), T = wrap.scrollTop, L = GF.x.t != null ? GF.x.t : wrap.scrollLeft;
  const top = T + d.hh - d.bt, bot = T + wrap.clientHeight - d.bt; // 바디 좌표의 보이는 세로 창
  const vis = GF.geo.filter((g) => g.top + g.h / 2 >= top && g.top + g.h / 2 <= bot);
  if (!vis.length) return null;
  const W = GF.geo.W, pad = Math.max(2 * W, 24), lab = 90;
  const score = (x) => vis.reduce((a, g) => a + (g.s < x + d.vw && g.e > x ? 2 : 0) + (g.s >= x && g.s <= x + d.vw - W ? 1 : 0) + (g.e + lab <= x + d.vw && g.e >= x ? 1 : 0), 0);
  const cur = score(L); let best = L, bs = cur;
  vis.forEach((g) => [g.s - pad, g.e + lab - d.vw].forEach((c) => {
    c = gClamp(Math.round(c), 0, d.maxL); const sc = score(c);
    if (sc > bs || (sc === bs && bs > cur && Math.abs(c - L) < Math.abs(best - L))) { best = c; bs = sc; }
  }));
  return bs > cur ? best : null;
}
/* 좌우로 움직였을 때 — 보이는 날짜에 막대가 걸린 사양서가 가장 많이 보이는 세로 자리. 걸린 것이 없으면 가장 가까운 날짜의 사양서. */
function gFollowY(wrap) {
  const d = gDims(wrap), L = wrap.scrollLeft, T = GF.y.t != null ? GF.y.t : wrap.scrollTop, W = GF.geo.W;
  const a = L, b = L + d.vw;
  let hit = GF.geo.filter((g) => g.s < b - W / 2 && g.e > a + W / 2);
  if (!hit.length) {
    const dist = (g) => (g.s >= b ? g.s - b : g.e <= a ? a - g.e : 0);
    const m = Math.min(...GF.geo.map(dist)); if (!isFinite(m)) return null;
    hit = GF.geo.filter((g) => dist(g) === m).slice(0, 1);
  }
  const pad = 6;
  const score = (t) => hit.reduce((s, g) => s + (g.top >= t + d.hh - d.bt - 1 && g.top + g.h <= t + wrap.clientHeight - d.bt + 1 ? 1 : 0), 0);
  const cur = score(T); let best = T, bs = cur;
  hit.forEach((g) => [g.top + d.bt - d.hh - pad, g.top + g.h + d.bt - wrap.clientHeight + pad].forEach((c) => {
    c = gClamp(Math.round(c), 0, d.maxT); const sc = score(c);
    if (sc > bs || (sc === bs && bs > cur && Math.abs(c - T) < Math.abs(best - T))) { best = c; bs = sc; }
  }));
  return bs > cur ? best : null;
}
/* 부드럽게 — 매 프레임 남은 거리의 일부만 간다(감속). 사람이 그 축을 만지면 바로 멈춘다. */
function gFollowGo(ax, t) {
  GF[ax].t = t;
  if (GF.raf) return;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => {
    GF.raf = 0;
    const w = GF.wrap; if (!w) return;
    let more = false;
    ['x', 'y'].forEach((k) => {
      const a = GF[k]; if (a.t == null) return;
      const p = k === 'x' ? 'scrollLeft' : 'scrollTop', cur = w[p], dd = a.t - cur;
      if (Math.abs(dd) < 0.75 || reduce) { w[p] = a.t; a.set = w[p]; a.t = null; return; }
      const nv = cur + (Math.abs(dd) * 0.16 < 1 ? Math.sign(dd) : dd * 0.16);
      w[p] = nv; a.set = w[p];
      if (Math.abs(a.set - cur) < 0.1) { a.t = null; return; } // 끝에 닿아 더 못 감
      more = true;
    });
    if (more) GF.raf = requestAnimationFrame(step);
  };
  GF.raf = requestAnimationFrame(step);
}
/* 전체 화면 — 간트 카드만 화면 가득(Esc · 단추로 닫기). 다른 화면으로 가면 저절로 닫힌다. */
function gFullSet(on) {
  gnFull = !!on;
  document.documentElement.classList.toggle('gfull', gnFull);
  const c = $('gCard'); if (c) c.classList.toggle('full', gnFull);
  const b = $('gFull'); if (b) { b.innerHTML = gFullBtn(); b.title = gnFull ? '전체 화면 닫기 (Esc)' : '간트만 전체 화면으로 보기 (Esc 로 닫기)'; b.classList.toggle('on', gnFull); }
  if (c && route()[0] === 'gantt' && ls.get('sf.gantt.w') === 'fit') renderGantt(); // 화면 맞춤 — 폭이 바뀌었으니 다시 맞춤
}
const gFullBtn = () => (gnFull
  ? '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg><span>닫기</span>'
  : '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span>전체 화면</span>');
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gnFull && !$('modal').classList.contains('on') && !$('ctxm')) gFullSet(false); }, true); // 먼저 듣는다 — 범례 창이 위에 있으면 그 창만 닫힘
window.addEventListener('hashchange', () => { if (route()[0] !== 'gantt') { if (gnFull) gFullSet(false); gFollowStop(); } });
const GEST_MAX = 180; // 파일 수정일로 채운 시작이 끝보다 이만큼(일) 넘게 앞서면 버림
function ganttRows() {
  const rows = [], none = [];
  const useF = gOpt('file'); // 날짜가 없으면 파일 수정일로 채움(기본 켬 · 추정 표시)
  progRows().forEach((r) => {
    let confs = (Array.isArray(r.confHist) && r.confHist.length ? r.confHist : r.confAt ? [r.confAt] : []).filter((c) => gD(c)).slice().sort();
    const fF = useF ? gD(r.fileFirst) : null, fL = useF ? gD(r.fileLast) : null;
    let estC = false, estE = false, estS = false;
    if (!confs.length && r.conf && fL) { confs = [gIso(fL)]; estC = true; } // 확정본은 있는데 날짜가 없음(수기) → 마지막 수정일을 확정일로
    let e = gD(confs[0]) || gD(r.draftAt) || gD(r.draftFirst);
    if (!e && fL) { e = fL; estE = true; } // 초안 이름에도 날짜가 없음 → 마지막 수정일
    if (!e) { none.push(r); return; }
    const lc = gD(confs[confs.length - 1]);
    const l = lc && lc > e ? lc : e;
    const fx = r.status === 'newer' && gD(r.draftAt) > l ? gD(r.draftAt) : null;
    const s0 = gD(r.draftFirst);
    let unk = !s0 || s0 > e, s = unk ? e : s0;
    // 시작을 모르면 가장 이른 파일 수정일 — 끝보다 반년(GEST_MAX일) 넘게 앞서면 옛 양식 · 원본을 복사해 온 날짜로 보고 쓰지 않음
    if (unk && fF && fF < e && (e - fF) / GDAY <= GEST_MAX) { s = fF; unk = false; estS = true; }
    rows.push({ r, confs, s, e, l, fx, unk, estS, estE: estE || estC, est: estS || estE || estC, draft: !confs.length, days: Math.round((e - s) / GDAY) + 1 });
  });
  return { rows, none };
}
/* 보기 — 묶음(사양서별 · 모듈별 · 전체 한 줄) · 단위(일 · 주 · 월) · 너비(좁게 · 보통 · 넓게 · 화면 맞춤)
 * 기본 = 사양서별 · 일 · 보통(처음부터 있던 보기). 고른 값은 이 브라우저에 저장. 모듈 막대를 누르면 그 모듈의 사양서별로 들어간다(저장 값은 그대로). */
const GU = {
  d: { t: '일', w: [18, 28, 42], min: 5, tip: '하루 한 칸 — 자세히' },
  w: { t: '주', w: [34, 54, 80], min: 14, tip: '한 주(월 ~ 일) 한 칸 — 몇 달을 한눈에' },
  m: { t: '월', w: [64, 100, 150], min: 30, tip: '한 달 한 칸 — 프로젝트 전체를 한눈에' },
};
const GG = { spec: ['사양서별', '사양서마다 한 줄 — 처음부터 있던 보기'], mod: ['모듈별', '모듈마다 긴 막대 한 줄(맨 위 = 전체) — 진할수록 동시에 쓰던 사양서가 많음 · 누르면 그 모듈의 사양서별'], all: ['전체 한 줄', '모든 사양서를 막대 하나로 — 첫 시작 ~ 마지막 확정'] };
const gUnitOf = () => (GU[ls.get('sf.gantt.unit')] ? ls.get('sf.gantt.unit') : 'd');
let gnGrp = GG[ls.get('sf.gantt.grp')] ? ls.get('sf.gantt.grp') : 'spec';
const gKey = (x) => (x.g ? 'g:' + x.g.key : x.r.key);
const gDayAdd = (d, n) => new Date(+d + n * GDAY);
const gMonAdd = (d, n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
const gR4 = (v) => Math.round(v * 1e4) / 1e4;
/* 칸 — 단위마다 칸 목록과 날짜 → 칸 자리(소수) */
function gCols(MIN, MAX, u) {
  const cols = []; let X;
  if (u === 'm') {
    const a = gMonAdd(MIN, 0);
    for (let d = a; d <= MAX; d = gMonAdd(d, 1)) cols.push({ s: d, e: gMonAdd(d, 1) });
    X = (d) => { const k = (d.getUTCFullYear() - a.getUTCFullYear()) * 12 + d.getUTCMonth() - a.getUTCMonth(), m0 = gMonAdd(d, 0); return k + (d - m0) / (gMonAdd(d, 1) - m0); };
  } else {
    const st = u === 'w' ? 7 : 1, a = u === 'w' ? gDayAdd(MIN, -((MIN.getUTCDay() + 6) % 7)) : MIN;
    for (let d = a; d <= MAX; d = gDayAdd(d, st)) cols.push({ s: d, e: gDayAdd(d, st) });
    X = (d) => (d - a) / (st * GDAY);
  }
  return { cols, X, XE: (d) => X(gDayAdd(d, 1)) };
}
/* ISO 주 번호 */
function gWeekNo(d) { const t = gDayAdd(d, 3 - ((d.getUTCDay() + 6) % 7)), y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)); return 1 + Math.round((t - y0) / GDAY / 7 - (3 - ((y0.getUTCDay() + 6) % 7)) / 7); }
const gEnd = (x) => x.fx || x.l;
/* 묶음 줄 — 모듈별이면 맨 위에 전체 한 줄(모듈이 둘 이상일 때) */
function ganttGroups(rows, grp) {
  const mk = (key, mod, label, items) => {
    const s = new Date(Math.min(...items.map((x) => +x.s))), end = new Date(Math.max(...items.map((x) => +gEnd(x))));
    const done = items.filter((x) => !x.draft), known = done.filter((x) => !x.unk);
    return { g: { key, mod, label, items }, s, end, n: items.length, nEst: items.filter((x) => x.est).length, nDone: done.length, nDraft: items.length - done.length, avg: known.length ? (known.reduce((a, x) => a + x.days, 0) / known.length).toFixed(1) : '', days: Math.round((end - s) / GDAY) + 1 };
  };
  if (!rows.length) return [];
  const all = mk('all', '', gnMod ? `${gnMod} 모듈 전체` : '전체 사양서', rows);
  if (grp === 'all') return [all];
  const mods = [...new Set(rows.map((x) => x.r.module))].sort((a, b) => (Object.keys(MODC).indexOf(a) + 99) % 99 - (Object.keys(MODC).indexOf(b) + 99) % 99 || a.localeCompare(b));
  const out = mods.map((m) => mk('m:' + m, m, `${m} 모듈`, rows.filter((x) => x.r.module === m)));
  if (out.length > 1) { all.top = 1; out.unshift(all); }
  return out;
}
function renderGantt() {
  const { rows: all, none } = ganttRows();
  const mods = [...new Set(all.map((x) => x.r.module))].sort((a, b) => (Object.keys(MODC).indexOf(a) + 99) % 99 - (Object.keys(MODC).indexOf(b) + 99) % 99 || a.localeCompare(b));
  if (gnMod && !mods.includes(gnMod)) gnMod = '';
  const by = {
    se: (a, b) => a.s - b.s || a.e - b.e || a.l - b.l || a.r.name.localeCompare(b.r.name, 'ko'),
    e: (a, b) => a.e - b.e || a.s - b.s || a.r.name.localeCompare(b.r.name, 'ko'),
    m: (a, b) => (Object.keys(MODC).indexOf(a.r.module) + 99) % 99 - (Object.keys(MODC).indexOf(b.r.module) + 99) % 99 || a.r.module.localeCompare(b.r.module) || a.s - b.s || a.e - b.e,
  }[gnSort] || ((a, b) => a.s - b.s);
  const rows = all.filter((x) => (!gnMod || x.r.module === gnMod) && (!gnQ || has(x.r.name, gnQ) || has(x.r.programId, gnQ))).sort(by);
  const grp = gnGrp, U = gUnitOf(), isG = grp !== 'spec';
  const items = isG ? ganttGroups(rows, grp) : rows;
  GN_CUR = items;
  if (gnSel && !items.some((x) => gKey(x) === gnSel)) gnSel = '';
  const wSet = ls.get('sf.gantt.w'), fit = wSet === 'fit';
  const wk = fit ? 1 : GW_OK.includes(+wSet) ? GW_OK.indexOf(+wSet) : 1;
  let W = GU[U].w[wk];
  const done = all.filter((x) => !x.draft), known = done.filter((x) => !x.unk);
  const avg = known.length ? (known.reduce((a, x) => a + x.days, 0) / known.length).toFixed(1) : '—';
  const stale = (IDX.revs || 0) < 5;
  const prev = $('gWrap'), keep = prev ? { x: prev.scrollLeft / Math.max(1, prev.scrollWidth), y: prev.scrollTop } : null;
  const showUnk = gOpt('unk'), geo = [];
  gFollowStop();
  let chart = '<div class="empty" style="padding:24px">조건에 맞는 사양서가 없습니다.</div>', N = 0;
  if (rows.length) {
    const MIN = new Date(Math.min(...rows.map((x) => +x.s))), MAX = new Date(Math.max(...rows.map((x) => +gEnd(x))));
    const { cols, X, XE } = gCols(MIN, MAX, U);
    N = cols.length;
    if (fit) { const host = $('gCard') || $('app'), avail = (host ? host.clientWidth : innerWidth) - (innerWidth <= 720 ? 170 : 300) - 60; W = Math.max(0.5, avail / N); }
    const cx = (d) => gR4((X(d) + XE(d)) / 2); // 그날 한가운데
    const ys = [], ms = []; let ds = '', bg = '';
    cols.forEach((c, k) => {
      const d = c.s, y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
      if (!ys.length || ys[ys.length - 1].y !== y) ys.push({ y, n: 0 }); ys[ys.length - 1].n++;
      if (U === 'd') {
        if (!ms.length || ms[ms.length - 1].y !== y || ms[ms.length - 1].m !== m) ms.push({ y, m, n: 0 }); ms[ms.length - 1].n++;
        const wd = d.getUTCDay(), we = wd === 0 || wd === 6, m1 = d.getUTCDate() === 1 && k;
        ds += `<div class="gc${wd === 6 ? ' sat' : wd === 0 ? ' sun' : ''}${m1 ? ' m1' : ''}" title="${gIso(d)} (${GWD[wd]})${we ? ' · 휴일' : ''}"><b>${d.getUTCDate()}</b>${W >= 22 ? `<i>${GWD[wd]}</i>` : ''}</div>`;
        if (we) bg += `<div class="gwk ${wd === 6 ? 'sat' : 'sun'}" style="left:calc(var(--gn) + ${k} * var(--gw))"></div>`;
        if (m1) bg += `<div class="gml" style="left:calc(var(--gn) + ${k} * var(--gw))"></div>`;
      } else if (U === 'w') {
        if (!ms.length || ms[ms.length - 1].y !== y || ms[ms.length - 1].m !== m) ms.push({ y, m, n: 0 }); ms[ms.length - 1].n++;
        const e = gDayAdd(c.e, -1);
        ds += `<div class="gc" title="${gIso(d)} (월) ~ ${gIso(e)} (일) · ${gWeekNo(d)}주"><b>${W >= 34 ? gMd(d) : d.getUTCDate()}</b>${W >= 44 ? `<i>${gWeekNo(d)}주</i>` : ''}</div>`;
        const m1 = new Date(Date.UTC(y, d.getUTCMonth() + 1, 1)); // 이 주 안에 다음 달 1일이 있으면 그 자리에 달 줄
        if (m1 < c.e && k) bg += `<div class="gml" style="left:calc(var(--gn) + ${gR4(X(m1))} * var(--gw))"></div>`;
      } else {
        ds += `<div class="gc${m === 1 && k ? ' m1' : ''}" title="${y}년 ${m}월"><b>${W >= 44 ? m + '월' : m}</b></div>`;
        if (m === 1 && k) bg += `<div class="gml" style="left:calc(var(--gn) + ${k} * var(--gw))"></div>`;
      }
    });
    const nw = new Date(), today = gD(`${nw.getFullYear()}-${String(nw.getMonth() + 1).padStart(2, '0')}-${String(nw.getDate()).padStart(2, '0')}`); // 이 PC 날짜
    if (today >= cols[0].s && today < cols[N - 1].e) bg += `<div class="gtd" style="left:calc(var(--gn) + ${cx(today)} * var(--gw))" title="오늘 ${gIso(today)}"></div>`;
    const span = (n) => `style="width:calc(${n} * var(--gw))"`;
    const box = (a, b, pad) => (U === 'd' ? `left:calc(${gR4(a)} * var(--gw) + ${pad}px);width:calc(${gR4(b - a)} * var(--gw) - ${2 * pad}px)` : `left:calc(${gR4(a)} * var(--gw) + 1px);width:max(6px, calc(${gR4(b - a)} * var(--gw) - 2px))`);
    const body = isG ? items.map((x, i) => {
      const g = x.g, a = X(x.s), b = XE(x.end), mc = g.mod ? modColor(g.mod) : 'var(--k-svc)';
      /* 진하기 — 칸마다 그때 쓰던(시작 ~ 마지막 날 사이) 사양서 수 · 같은 수가 이어지면 한 조각 */
      const k0 = Math.max(0, Math.floor(a)), k1 = Math.min(N - 1, Math.ceil(b) - 1), pcs = [];
      for (let k = k0; k <= k1; k++) {
        const c = cols[k], on = g.items.filter((y) => y.s < c.e && gEnd(y) >= c.s);
        const l = pcs[pcs.length - 1];
        if (l && l.n === on.length && l.k1 === k - 1) { l.k1 = k; on.forEach((y) => l.who.add(y.r.name)); } else pcs.push({ k0: k, k1: k, n: on.length, who: new Set(on.map((y) => y.r.name)) });
      }
      const mx = Math.max(1, ...pcs.map((v) => v.n));
      let h = `<div class="gspan" data-gi="${i}" style="${box(a, b, 2)}"></div>`;
      pcs.forEach((v) => {
        if (!v.n) return;
        const l = Math.max(a, v.k0), r = Math.min(b, v.k1 + 1), who = [...v.who];
        const tip = `${gIso(cols[v.k0].s)} ~ ${gIso(gDayAdd(cols[v.k1].e, -1))} · 쓰던 사양서 ${v.n}건${who.length ? ' — ' + who.slice(0, 12).join(', ') + (who.length > 12 ? ' …' : '') : ''}`;
        h += `<div class="gheat" data-gi="${i}" title="${esc(tip)}" style="left:calc(${gR4(l)} * var(--gw) + 2px);width:max(3px, calc(${gR4(r - l)} * var(--gw) - 4px));--hp:${Math.round(28 + 62 * v.n / mx)}%">${(r - l) * W >= 22 && v.n > 1 ? `<span>${v.n}</span>` : ''}</div>`;
      });
      /* 확정 표시 — 가까운(14px 안) 확정을 하나로 모음 · 숫자 = 모인 확정 수 · 좁은 칸에서도 겹치지 않음 */
      const cm = new Map();
      g.items.forEach((y) => [...new Set(y.confs.map((c) => c.slice(0, 10)))].forEach((c) => {
        const d = gD(c), at = cx(d), k = Math.floor((at * W) / 14);
        const o = cm.get(k) || { n: 0, sum: 0, a: d, b: d, who: [] }; o.n++; o.sum += at; if (d < o.a) o.a = d; if (d > o.b) o.b = d; o.who.push(y.r.name); cm.set(k, o);
      }));
      cm.forEach((o) => {
        const lab = gIso(o.a) + (o.b > o.a ? ' ~ ' + gIso(o.b) : '');
        h += `<div class="ggm" style="left:calc(${gR4(o.sum / o.n)} * var(--gw) - 5px)" title="${esc(`${lab} · 확정 ${o.n}건 — ${o.who.slice(0, 12).join(', ')}${o.who.length > 12 ? ' …' : ''}`)}">${o.n > 1 ? `<b>${o.n}</b>` : ''}</div>`;
      });
      h += `<div class="glb gglb" data-ga="${gR4(a)}" data-gb="${gR4(b)}" style="left:calc(${gR4(b)} * var(--gw) + 8px)"><b>${x.n}건</b> · ${x.days}일${x.nDone ? ` · 확정 ${x.nDone}` : ''}${x.nDraft ? ` · 초안만 ${x.nDraft}` : ''}</div>`;
      geo.push({ cs: a, ce: b });
      return `<div class="grow gg${x.top ? ' gtop' : ''}${gnSel === gKey(x) ? ' sel' : ''}" data-gi="${i}" style="--mc:${mc}">
        <div class="gname">${g.mod ? modTag(g.mod) : '<span class="gall">전체</span>'}<div class="gnt"><a class="gn" data-gi="${i}" title="이 ${g.mod ? '모듈' : '범위'}의 사양서별 보기로">${esc(g.label)}</a><span class="gid">${x.n}건 · ${gMd(x.s)} ~ ${gMd(x.end)}${x.s.getUTCFullYear() !== x.end.getUTCFullYear() ? ` (${x.s.getUTCFullYear()} ~ ${x.end.getUTCFullYear()})` : ''}</span></div></div>
        <div class="gtrack" ${span(N)}>${h}</div></div>`;
    }).join('') : rows.map((x, i) => {
      const r = x.r, si = X(x.s), eE = XE(x.e), lE = XE(x.l), fE = x.fx ? XE(x.fx) : -1;
      const cls = (x.draft ? ' draft' : x.unk ? ' unk' : '') + (x.est ? ' est' : '');
      const tip = `${r.name} · ${x.unk ? '시작 모름' : '시작 ' + gIso(x.s) + (x.estS ? '(파일 수정일)' : '')} · ${x.draft ? '확정 없음(초안만)' : '확정 ' + x.confs.map((c) => c.slice(0, 16)).join(', ') + (x.estE ? '(파일 수정일)' : '')}`;
      let h = `<div class="gbar${cls}" data-gi="${i}" title="${esc(tip)}" style="${box(si, eE, 2)}"></div>`;
      if (lE > eE) h += `<div class="gtail" style="left:calc(${gR4(eE)} * var(--gw) - 2px);width:calc(${gR4(lE - eE)} * var(--gw))"></div>`;
      if (fE > lE) h += `<div class="gfix" style="left:calc(${gR4(lE)} * var(--gw) - 2px);width:calc(${gR4(fE - lE)} * var(--gw))" title="확정 뒤 고친 초안 ${gIso(x.fx)}"></div>`;
      [...new Set(x.confs.map((c) => c.slice(0, 10)))].forEach((c, k) => { h += `<div class="gdm${k ? '' : ' first'}" style="left:calc(${cx(gD(c))} * var(--gw) - 5px)"></div>`; });
      const lp = x.draft ? ['<b>초안만</b>', x.est ? '<i class="gest">파일 날짜</i>' : ''].filter(Boolean) : [x.unk ? (showUnk ? '<b>시작 모름</b>' : '') : `<b>${x.days}일</b>`, x.confs.length > 1 ? `확정 ${x.confs.length}회` : '', x.fx ? '확정 뒤 고침' : '', x.est ? '<i class="gest">파일 날짜</i>' : ''].filter(Boolean);
      const xe = Math.max(lE, fE);
      if (lp.length) h += `<div class="glb" data-ga="${gR4(si)}" data-gb="${gR4(xe)}" style="left:calc(${gR4(xe)} * var(--gw) + 6px)">${lp.join(' · ')}</div>`;
      geo.push({ cs: si, ce: xe });
      return `<div class="grow${gnSel === r.key ? ' sel' : ''}" data-gi="${i}" style="--mc:${modColor(r.module)}">
        <div class="gname">${modTag(r.module)}<div class="gnt"><a class="gn" data-gi="${i}" title="${r.spec ? '사양서 열기' : '확정본이 없어 사양서 화면이 없습니다 — 누르면 폴더 경로를 복사합니다'}">${esc(r.name)}</a><span class="gid">${esc(r.idNone ? 'ID 미정' : r.programId)} · ${x.unk ? '시작 모름' : (x.estS ? '≈' : '') + gMd(x.s)} ~ ${x.estE ? '≈' : ''}${gMd(x.fx || x.l)}</span></div></div>
        <div class="gtrack" ${span(N)}>${h}</div></div>`;
    }).join('');
    const corner = isG ? `<b>${grp === 'all' ? '전체' : '모듈'}</b><span class="muted small">${rows.length}건 · 막대를 누르면 사양서별</span>` : `<b>사양서</b><span class="muted small">${rows.length}건 · 이름을 누르면 사양서</span>`;
    chart = `<div class="gwrap${isG ? ' gsum' : ''} gu-${U}" id="gWrap" style="--gw:${gR4(W)}px"><div class="ggrid" style="width:calc(var(--gn) + ${N} * var(--gw))">
      <div class="ghead"><div class="gcorner">${corner}</div>
        <div class="ghcols"><div class="ghr gy">${ys.map((v) => `<div class="gc" ${span(v.n)}><span class="glab">${v.y}년</span></div>`).join('')}</div>
          ${U !== 'm' ? `<div class="ghr gm">${ms.map((v) => `<div class="gc" ${span(v.n)}><span class="glab">${v.m}월</span></div>`).join('')}</div>` : ''}
          <div class="ghr gd">${ds}</div></div></div>
      <div class="gbody" style="background-size:var(--gw) 100%">${bg}${body}</div></div></div>`;
  }
  const seg = (attr, cur, list) => list.map(([v, t, tip]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-${attr}="${v}" aria-pressed="${cur === v}" title="${esc(tip)}">${t}</button>`).join('');
  const legend = isG
    ? `<span><i class="gl gspanl"></i>기간(첫 시작 ~ 마지막 날)</span><span><i class="gl heat"></i>진할수록 그때 쓰던 사양서가 많음(숫자 = 건수)</span><span><i class="gl dm"></i>확정(숫자 = 가까이 모인 확정 수)</span>${U === 'd' ? '<span><i class="gl wk"></i>토 · 일 휴일</span>' : ''}<span><i class="gl td"></i>오늘</span>`
    : `<span><i class="gl"></i>작성(시작 ~ 첫 확정)</span><span><i class="gl tail"></i>재확정까지</span><span><i class="gl dm"></i>확정</span><span><i class="gl fix"></i>확정 뒤 고침</span><span><i class="gl unk"></i>시작 모름(1일)</span><span><i class="gl est"></i>파일 수정일로 채운 날짜(추정)</span><span><i class="gl draft"></i>초안만</span>${U === 'd' ? '<span><i class="gl wk"></i>토 · 일 휴일</span>' : ''}<span><i class="gl td"></i>오늘</span>`;
  $('app').innerHTML = `
  ${toolCrumb('작성 간트')}
  <div class="card dhero" style="--mc:var(--k-svc)"><h1>작성 간트</h1>
    <div class="ov">사양서마다 <b>작성 시작 ~ 확정</b>을 날짜 위에 봅니다. <b>모듈별 · 전체 한 줄</b>로 묶고 <b>주 · 월</b> 단위로 바꾸면 긴 기간을 한눈에 봅니다.<br><span class="muted small">시작 = 가장 이른 초안 파일 날짜 · 확정 = 확정 기록 시각 · 날짜가 없으면 파일 수정일로 채움(점선 · ≈) · 그래도 시작을 모르면 확정일 하루 · 토 · 일 = 휴일 색 · ${esc(scopeLabel())} 기준</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${all.length}</div><div class="l">사양서</div></div><div class="kpi"><div class="v">${done.length}</div><div class="l">확정</div></div><div class="kpi"><div class="v">${all.length - done.length}</div><div class="l">초안만</div></div><div class="kpi"><div class="v">${all.filter((x) => x.unk && !x.draft).length}</div><div class="l">시작 모름</div></div>${all.some((x) => x.est) ? `<div class="kpi"><div class="v">${all.filter((x) => x.est).length}</div><div class="l">파일 날짜로 채움</div></div>` : ''}<div class="kpi"><div class="v">${avg}</div><div class="l">평균 작성 일수</div></div></div></div>
  ${stale ? '<div class="bn" style="margin-top:14px">지금 색인에는 시작일 · 확정 이력이 없습니다 — 위쪽 동기화를 한 번 눌러 주세요(그 전까지는 확정일 하루로 보입니다).</div>' : ''}
  <div class="card gcard${gnFull ? ' full' : ''}" id="gCard" style="margin-top:14px"><div class="cb">
    <div class="gopts gview" role="group" aria-label="간트 보기 — 묶음 · 단위 · 너비">
      <b class="gft">작성 간트</b>
      <span class="goh">묶음</span><span class="seg">${seg('gg', grp, Object.entries(GG).map(([k, v]) => [k, v[0], v[1]]))}</span>
      <span class="gsep"></span>
      <span class="goh">단위</span><span class="seg">${seg('gu', U, Object.entries(GU).map(([k, v]) => [k, v.t, v.tip]))}</span>
      <span class="gsep"></span>
      <span class="goh">너비</span><span class="seg">${seg('gw', fit ? 'fit' : String(GW_OK[wk]), [...GW_OK.map((w, k) => [String(w), ['좁게', '보통', '넓게'][k], `한 칸(${GU[U].t}) ${GU[U].w[k]}px`]), ['fit', '화면 맞춤', '처음 ~ 마지막 날을 화면 폭에 꽉 맞춤 — 좌우 스크롤 없음 · 끝에서 넘치는 글자는 막대 앞이나 막대 끝 안쪽에']])}</span>
      <button type="button" class="btn gfs${gnFull ? ' on' : ''}" id="gFull" title="${gnFull ? '전체 화면 닫기 (Esc)' : '간트만 전체 화면으로 보기 (Esc 로 닫기)'}">${gFullBtn()}</button>
    </div>
    <div class="gopts" role="group" aria-label="간트 보기 설정">
      <span class="goh">자동 맞춤</span>
      <button type="button" class="gsw${gOpt('fx') ? ' on' : ''}" data-gopt="fx" aria-pressed="${gOpt('fx')}" title="위아래로 움직이면 — 보이는 사양서의 막대가 보이도록 날짜(좌우)를 저절로 옮깁니다"><i></i>상하 이동 → 날짜 따라감</button>
      <button type="button" class="gsw${gOpt('fy') ? ' on' : ''}" data-gopt="fy" aria-pressed="${gOpt('fy')}" title="좌우로 움직이면 — 보이는 날짜에 막대가 걸린 사양서가 보이도록 줄(상하)을 저절로 옮깁니다"><i></i>좌우 이동 → 사양서 따라감</button>
      <span class="gsep"></span>
      <span class="goh">표시</span>
      <button type="button" class="gsw${gOpt('file') ? ' on' : ''}" data-gopt="file" aria-pressed="${gOpt('file')}" title="사양서 · 초안 이름이나 확정 기록에 날짜가 없으면 초안 · 확정본 · 목업 · 대화메모 파일의 수정일로 채웁니다(점선 막대 · ≈ 표시 · 추정). 브라우저는 파일을 만든 날을 알 수 없어 수정일만 씁니다."><i></i>날짜 없으면 파일 수정일</button>
      ${isG ? '' : `<button type="button" class="gsw${showUnk ? ' on' : ''}" data-gopt="unk" aria-pressed="${showUnk}" title="시작일을 모르는 막대(확정일 하루) 옆에 「시작 모름」 글자를 씁니다"><i></i>‘시작 모름’ 글자</button>`}
    </div>
    <div class="filterline gtools"><input id="gnQ" placeholder="목록에서 찾기 — 사양서 이름 · 프로그램ID" value="${esc(gnQ)}">
      ${mods.length > 1 ? `<span class="seg"><button class="${gnMod ? '' : 'on'}" data-gm2="">모든 모듈</button>${mods.map((m) => `<button class="${gnMod === m ? 'on' : ''}" data-gm2="${esc(m)}">${esc(m)}</button>`).join('')}</span>` : ''}
      ${isG ? '' : `<span class="seg" title="정렬"><button class="${gnSort === 'se' ? 'on' : ''}" data-gs="se">시작 · 종료순</button><button class="${gnSort === 'e' ? 'on' : ''}" data-gs="e">확정순</button><button class="${gnSort === 'm' ? 'on' : ''}" data-gs="m">모듈순</button></span>`}</div>
    <div class="glegend">${legend}</div>
    <div class="ginfo" id="gInfo">${ganttInfo(gnSel ? items.find((x) => gKey(x) === gnSel) : null)}</div>
    ${chart}
    ${none.length ? `<div class="muted small" style="margin-top:8px">날짜를 알 수 없어 빠진 프로그램 ${none.length}건${gOpt('file') ? '' : '(「날짜 없으면 파일 수정일」을 켜면 채울 수 있음)'} — ${none.slice(0, 8).map((r) => esc(r.name)).join(', ')}${none.length > 8 ? ' …' : ''}</div>` : ''}
  </div></div>`;
  const wrap = $('gWrap');
  /* 화면 맞춤 — 그린 뒤 실제 폭으로 다시 잰다(이름 칸 · 스크롤 막대 빼고) */
  if (wrap && fit) {
    const gn = (wrap.querySelector('.gcorner') || {}).offsetWidth || 0;
    W = Math.max(0.5, Math.floor(((wrap.clientWidth - gn - 1) / N) * 1e4) / 1e4); // 내림 — 반올림으로 1px 넘쳐 스크롤이 생기지 않게
    wrap.style.setProperty('--gw', W + 'px');
    wrap.classList.add('gfit');
    gFitLabels(wrap, N * W);
  }
  if (wrap) { wrap.classList.toggle('gnarrow', W < 22); wrap.classList.toggle('gtiny', W < 13); wrap.classList.toggle('gmicro', W < 7); } // gmicro — 칸이 아주 좁으면 휴일 색 · 칸 줄 숨김(촘촘한 줄무늬 방지)
  if (wrap && keep) { wrap.scrollLeft = keep.x * wrap.scrollWidth; wrap.scrollTop = keep.y; }
  $('gnQ').oninput = (e) => { gnQ = e.target.value.trim(); const p = e.target.selectionStart; renderGantt(); const i = $('gnQ'); i.focus(); i.setSelectionRange(p, p); };
  document.querySelectorAll('[data-gm2]').forEach((b) => (b.onclick = () => { gnMod = b.dataset.gm2; renderGantt(); }));
  document.querySelectorAll('[data-gs]').forEach((b) => (b.onclick = () => { gnSort = b.dataset.gs; renderGantt(); }));
  document.querySelectorAll('[data-gw]').forEach((b) => (b.onclick = () => { ls.set('sf.gantt.w', b.dataset.gw); renderGantt(); }));
  document.querySelectorAll('[data-gg]').forEach((b) => (b.onclick = () => { gnGrp = b.dataset.gg; ls.set('sf.gantt.grp', gnGrp); gnSel = ''; renderGantt(); }));
  document.querySelectorAll('[data-gu]').forEach((b) => (b.onclick = () => { ls.set('sf.gantt.unit', b.dataset.gu); renderGantt(); }));
  document.querySelectorAll('[data-gopt]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.gopt, on = !gOpt(k);
    ls.set('sf.gantt.' + k, on ? '1' : '0');
    if (k === 'unk' || k === 'file') { renderGantt(); if (k === 'file') toast(`날짜 없으면 파일 수정일 ${on ? '켬' : '끔'}`); return; } // 막대 · 날짜가 바뀌므로 다시 그림(스크롤 자리는 그대로)
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    if (!on) { const a = GF[k === 'fx' ? 'x' : 'y']; a.t = null; }
    toast(`${k === 'fx' ? '상하 이동 → 날짜 따라감' : '좌우 이동 → 사양서 따라감'} ${on ? '켬' : '끔'}`);
  }));
  $('gFull').onclick = () => gFullSet(!gnFull);
  document.documentElement.classList.toggle('gfull', gnFull);
  if (!wrap) return;
  geo.forEach((g) => { g.s = g.cs * W; g.e = g.ce * W; });
  geo.W = W;
  gFollowInit(wrap, geo);
  const open = (x) => {
    if (!x) return;
    if (x.g) { gnGrp = 'spec'; gnMod = x.g.mod; gnSel = ''; if (wrap) wrap.scrollTop = 0; renderGantt(); toast(`${x.g.mod ? x.g.mod + ' 모듈' : '전체'} 사양서별로 봅니다 — 위 「묶음」에서 돌아갑니다`); return; }
    if (x.r.spec) go(link('s', x.r.spec.key)); else if (x.r.folder && !DEMO) copyPath(x.r.folder); else toast('확정본이 없어 사양서 화면이 없습니다');
  };
  wrap.onclick = (e) => {
    const a = e.target.closest('.gn, .gbar, .gspan, .gheat'); if (a) { open(GN_CUR[+a.dataset.gi]); return; }
    const row = e.target.closest('.grow'); if (!row) return;
    const x = GN_CUR[+row.dataset.gi]; gnSel = gnSel === gKey(x) ? '' : gKey(x);
    wrap.querySelectorAll('.grow').forEach((el) => el.classList.toggle('sel', gKey(GN_CUR[+el.dataset.gi]) === gnSel));
    $('gInfo').innerHTML = ganttInfo(gnSel ? x : null);
  };
  let hv = -1;
  wrap.onmouseover = (e) => {
    const row = e.target.closest('.grow'); const i = row ? +row.dataset.gi : -1;
    if (i === hv) return; hv = i;
    const x = i >= 0 ? GN_CUR[i] : gnSel ? GN_CUR.find((y) => gKey(y) === gnSel) : null;
    $('gInfo').innerHTML = ganttInfo(x);
  };
  wrap.onmouseleave = () => { hv = -1; $('gInfo').innerHTML = ganttInfo(gnSel ? GN_CUR.find((y) => gKey(y) === gnSel) : null); };
}
/* 화면 맞춤 — 막대 뒤 글자가 오른쪽 끝을 넘으면 옮긴다
 * ① 막대 앞(왼쪽)에 자리가 있으면 막대 앞 ② 없으면 막대 끝 안쪽(바탕을 깔아 읽히게) */
function gFitLabels(wrap, tw) {
  wrap.querySelectorAll('.glb[data-gb]').forEach((el) => {
    const w = el.offsetWidth; if (el.offsetLeft + w <= tw - 2) return;
    const ga = +el.dataset.ga, gb = +el.dataset.gb, W = tw / Math.max(1, wrap.querySelector('.gd').children.length);
    if (ga * W - w - 8 >= 0) { el.style.left = `calc(${ga} * var(--gw) - 6px)`; el.style.transform = 'translateX(-100%)'; el.classList.add('gpre'); }
    else { el.style.left = `calc(${Math.min(gb * W, tw)}px - 4px)`; el.style.transform = 'translateX(-100%)'; el.classList.add('gin'); }
  });
}
/* 화면 맞춤이면 창 크기가 바뀔 때 다시 맞춘다 */
let gFitT = 0;
window.addEventListener('resize', () => { if (route()[0] !== 'gantt' || ls.get('sf.gantt.w') !== 'fit') return; clearTimeout(gFitT); gFitT = setTimeout(() => { if (route()[0] === 'gantt') renderGantt(); }, 200); });
/* 간트 위 안내 줄 — 마우스를 올린(또는 누른) 사양서 · 묶음 자세히 */
function ganttInfo(x) {
  if (!x) return gnGrp !== 'spec'
    ? '<span class="muted">막대에 마우스를 올리면 기간 · 건수가 보입니다 · 진한 조각 · ◆ 에 올리면 그때 쓰던 · 확정한 사양서 이름 · 이름이나 막대를 누르면 그 모듈의 사양서별 보기로 들어갑니다</span>'
    : '<span class="muted">이름 · 막대에 마우스를 올리면 자세히 보입니다 · 이름이나 막대를 누르면 그 사양서로 갑니다 · 행을 누르면 이 줄에 고정</span>';
  if (x.g) {
    const g = x.g;
    return `${g.mod ? modTag(g.mod) : '<span class="gall">전체</span>'}<b class="gin">${esc(g.label)}</b><span class="chip ok" style="height:20px">사양서 ${x.n}건</span>
      <span class="gik">기간</span>${esc(gIso(x.s))} ~ ${esc(gIso(x.end))} <b>${x.days}일</b>
      <span class="gik">확정</span>${x.nDone}건${x.nDraft ? ` <span class="gik">초안만</span>${x.nDraft}건` : ''}${x.nEst ? ` <span class="gik">파일 날짜로 채움</span>${x.nEst}건` : ''}
      ${x.avg ? `<span class="gik">평균 작성</span><b>${x.avg}일</b>` : ''}`;
  }
  const r = x.r;
  const st = x.draft ? '<span class="chip warn" style="height:20px">초안만</span>' : x.fx ? '<span class="chip chg" style="height:20px">확정 뒤 고침</span>' : '<span class="chip ok" style="height:20px">확정</span>';
  const cf = x.confs.length ? x.confs.map((c, k) => `<span class="gcf${k ? '' : ' first'}">${k ? '재확정' : '첫 확정'} ${esc(c.slice(0, 16))}</span>`).join('') : `<span class="muted">확정 기록 없음 · 마지막 초안 ${esc(gIso(x.l))}</span>`;
  return `${modTag(r.module)}<b class="gin">${esc(r.name)}</b><span class="chip id${r.idNone ? ' warn' : ''}" style="height:20px">${esc(r.idNone ? 'ID 미정' : r.programId)}</span>${st}
    <span class="gik">시작</span>${x.unk ? '<span class="gwarn">모름 — 확정일 하루로 표시</span>' : `${esc(gIso(x.s))} <span class="muted small">${x.estS ? '파일 수정일(추정)' : '첫 초안'}</span>`}
    <span class="gik">확정</span>${cf}${x.estE ? ' <span class="muted small">파일 수정일(추정)</span>' : ''}${x.fx ? `<span class="gik">고친 초안</span>${esc(gIso(x.fx))}` : ''}
    ${!x.draft && !x.unk ? `<span class="gik">작성</span><b>${x.days}일</b>` : ''}`;
}

/* ---------------- 목업 모음 ---------------- */
let galMod = '', galQ = '', galK = ''; // galK: '' 모두 · 'html' 목업 · 'out' 출력물(그림 · PDF)
function renderGallery() {
  const items = SCL().flatMap((s) => viewList(s).map((m) => ({ s, m, k: viewKind(m) })));
  const nOut = items.filter((x) => x.k !== 'html').length;
  if (!nOut) galK = '';
  const mods = [...new Set(items.map((x) => x.s.module))].sort();
  if (galMod && !mods.includes(galMod)) galMod = '';
  const shown = items.filter((x) => (!galK || (galK === 'out' ? x.k !== 'html' : x.k === 'html')) && (!galMod || x.s.module === galMod) && (!galQ || has(x.s.name, galQ) || has(fileName(x.m), galQ) || has(x.s.programId, galQ)))
    .sort((a, b) => a.s.module.localeCompare(b.s.module) || a.s.name.localeCompare(b.s.name));
  $('app').innerHTML = `
  ${toolCrumb('목업 모음')}
  <div class="card dhero" style="--mc:var(--brand2)"><h1>목업 모음</h1>
    <div class="ov">모든 사양서의 <b>목업 화면</b>과 <b>출력물</b>(목업 폴더의 그림 · PDF)을 한곳에 모아 봅니다.<br><span class="muted small">그림을 누르면 크게 엽니다 · 화면 이름을 누르면 사양서로 갑니다 · 보이는 그림만 그때그때 불러옵니다</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${items.length - nOut}</div><div class="l">목업</div></div>${nOut ? `<div class="kpi"><div class="v">${nOut}</div><div class="l">출력물</div></div>` : ''}<div class="kpi"><div class="v">${new Set(items.map((x) => x.s.key)).size}</div><div class="l">사양서</div></div></div></div>
  <div class="card" style="margin-top:14px"><div class="cb">
    <div class="filterline"><input id="galQ" placeholder="목록에서 찾기 — 화면 이름 · 파일 이름 · 프로그램ID" value="${esc(galQ)}">
      ${nOut ? `<span class="seg"><button class="${galK ? '' : 'on'}" data-gk="">모두</button><button class="${galK === 'html' ? 'on' : ''}" data-gk="html">목업</button><button class="${galK === 'out' ? 'on' : ''}" data-gk="out">출력물</button></span>` : ''}
      ${mods.length > 1 ? `<span class="seg"><button class="${galMod ? '' : 'on'}" data-gm="">모든 모듈</button>${mods.map((m) => `<button class="${galMod === m ? 'on' : ''}" data-gm="${esc(m)}">${esc(m)}</button>`).join('')}</span>` : ''}</div>
    ${shown.length ? `<div class="gal">${shown.map((x) => `<div class="galc"><div class="thumb vk-${x.k}" onclick="openMock('${esc(x.m)}')">${viewThumb(x.m, true)}<span class="cap">${x.k !== 'html' ? `<i class="vkt">${x.k === 'pdf' ? 'PDF' : '출력물'}</i>` : ''}${esc(fileName(x.m))}</span></div>
      <div class="galm">${specLink(x.s)}<span class="muted small">${esc(pidTxt(x.s))}</span></div></div>`).join('')}</div>`
      : '<div class="empty" style="padding:24px">목업이 없습니다.</div>'}</div></div>`;
  document.querySelectorAll('[data-gk]').forEach((b) => (b.onclick = () => { galK = b.dataset.gk; renderGallery(); }));
  document.querySelectorAll('[data-gm]').forEach((b) => (b.onclick = () => { galMod = b.dataset.gm; renderGallery(); }));
  $('galQ').oninput = (e) => { galQ = e.target.value.trim(); const p = e.target.selectionStart; renderGallery(); const i = $('galQ'); i.focus(); i.setSelectionRange(p, p); };
  hydrateLazy($('app'));
}
/* ---------------- 테이블 · 컬럼 · 쿼리 모음 ----------------
 * 홈 숫자 띠의 테이블 · 화면 컬럼 매핑 · 쿼리 파일을 누르면 온다. 범위(프로젝트) 안 최신 판 기준. */
let tbQ = '', tbMod = '', tbD = '', tbSort = 'n', tbO = '';
let clQ = '', clMod = '', clSort = 'n';
let qyQ = '', qyMod = '', qyK = '';
const LIST_LIM = 800;
const listMore = (n) => (n > LIST_LIM ? `<div class="muted small" style="margin-top:8px">앞 ${LIST_LIM}개만 보입니다.</div><div class="muted small">찾기 칸으로 좁혀 주세요.</div>` : '');
const segHtml = (key, cur, opts) => `<span class="seg">${opts.map(([v, l, tip]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-${key}="${esc(v)}"${tip ? ` title="${esc(tip)}"` : ''}>${l}</button>`).join('')}</span>`;
const modSeg = (key, cur, mods) => (mods.length > 1 ? segHtml(key, cur, [['', '모든 모듈'], ...mods.map((m) => [m, esc(m), MODN[m] || m])]) : '');
/* 찾기 칸 — 다시 그린 뒤에도 커서 자리를 지킨다 */
function bindListQ(id, set, redraw) {
  const i = $(id); if (!i) return;
  i.oninput = (e) => { set(e.target.value.trim()); const p = e.target.selectionStart; redraw(); const j = $(id); if (j) { j.focus(); j.setSelectionRange(p, p); } };
}
function renderTables() {
  const book = tdBook(), ids = [...new Set([...Object.keys(TBL), ...Object.keys(book)])];
  const rows = ids.map((id) => {
    const t = TBL[id], d = tdT(id), sp = t ? Object.entries(t.specs).map(([i, c]) => ({ s: S[i], c })) : [];
    const mods = {}; sp.forEach((x) => (mods[x.s.module] = (mods[x.s.module] || 0) + 1));
    return { id, t, d, sp, nm: (t && t.name) || (d && d.name) || '', w: sp.filter((x) => /[CUD]/.test(x.c)).length, nc: t ? Object.keys(t.cols).length : 0,
      nq: sp.filter((x) => x.s.sqlTables[id]).length, mods: Object.keys(mods).sort((a, b) => mods[b] - mods[a]) };
  });
  const allMods = [...new Set(rows.flatMap((r) => r.mods))].sort();
  if (tbMod && !allMods.includes(tbMod)) tbMod = '';
  const nD = rows.filter((r) => r.d).length, nOnly = rows.filter((r) => !r.t).length, std = tdHasStd();
  if (!nD) tbD = '';
  if (!std) tbO = '';
  const shown = rows.filter((r) => (!tbMod || r.mods.includes(tbMod)) && (!tbO || (r.d && r.d._o === tbO))
      && (!tbD || (tbD === 'has' ? r.d : tbD === 'no' ? !r.d : !r.t))
      && (!tbQ || has(r.id, tbQ) || has(r.nm, tbQ) || (r.d && has(r.d.desc, tbQ))))
    .sort(tbSort === 'id' ? (a, b) => a.id.localeCompare(b.id) : tbSort === 'w' ? (a, b) => b.w - a.w || b.sp.length - a.sp.length || a.id.localeCompare(b.id) : (a, b) => b.sp.length - a.sp.length || a.id.localeCompare(b.id));
  $('app').innerHTML = `
  ${toolCrumb('테이블 모음')}
  <div class="card dhero" style="--mc:var(--k-tbl)"><h1>테이블 모음</h1><div class="acts"><button class="btn" onclick="go('#/tmap')" title="모듈마다 어떤 테이블을 쓰는지 표로">모듈 × 테이블 지도</button><button class="btn" onclick="go('#/trel/')" title="한 테이블과 이어진 테이블을 그림으로">관계도</button></div>
    <div class="ov ai-lines"><span>사양서가 쓰는 모든 테이블을 한곳에서 봅니다.</span><span class="muted small">줄을 누르면 그 테이블의 쓰는 사양서 · 컬럼 · 사전을 봅니다.</span><span class="muted small">최신 판 사양서 기준입니다.</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${Object.keys(TBL).length}</div><div class="l">사양서가 쓰는 테이블</div></div><div class="kpi"><div class="v">${rows.filter((r) => r.w).length}</div><div class="l">저장하는 화면이 있는 테이블</div></div>${nD ? `<div class="kpi"><div class="v">${nD}</div><div class="l">테이블 사전 있음</div></div>` : ''}${nOnly ? `<div class="kpi"><div class="v">${nOnly}</div><div class="l">사전에만 있음</div></div>` : ''}</div></div>
  <div class="card" style="margin-top:14px"><div class="cb">
    <div class="filterline"><input id="tbQ" placeholder="목록에서 찾기 — 테이블ID · 이름 · 사전 설명" value="${esc(tbQ)}" autocomplete="off" spellcheck="false">
      ${modSeg('tbm', tbMod, allMods)}
      ${nD ? segHtml('tbd', tbD, [['', '전체'], ['has', '사전 있음'], ['no', '사전 없음', 'AI 정리로 테이블 정보를 넣을 테이블'], ...(nOnly ? [['only', '사전에만', '테이블 사전에는 있지만 사양서는 쓰지 않는 테이블']] : [])]) : ''}
      ${std ? segHtml('tbo', tbO, [['', '모든 출처'], ['std', '표준', TD_OT.std], ['site', '사이트', TD_OT.site], ['both', '표준 + 사이트', TD_OT.both]]) : ''}
      ${segHtml('tbs', tbSort, [['n', '사양서 많은 순'], ['w', '저장 화면 많은 순'], ['id', '이름 순']])}</div>${tdModeHtml()}
    <div class="muted small" style="margin-bottom:8px">${shown.length}개</div>
    ${shown.length ? `<div class="tscroll"><table class="t lst"><tr><th style="width:250px">테이블</th><th>모듈</th><th class="num">사양서</th><th class="num">저장</th><th class="num">읽기만</th><th class="num">화면 컬럼</th><th class="num">쿼리</th><th>사전</th>${std ? '<th>출처</th>' : ''}</tr>
      ${shown.slice(0, LIST_LIM).map((r) => `<tr class="go" data-to="${esc(link('t', r.id))}"><td>${tblHtml(r.id)}${r.nm ? `<div class="muted small rvnm">${esc(r.nm)}</div>` : ''}</td>
        <td class="nw">${r.mods.slice(0, 4).map(modTag).join(' ')}${r.mods.length > 4 ? ` <span class="muted small">+${r.mods.length - 4}</span>` : ''}</td>
        <td class="num"><b>${r.sp.length || '—'}</b></td><td class="num">${r.w || '—'}</td><td class="num">${r.sp.length - r.w || '—'}</td><td class="num">${r.nc || '—'}</td><td class="num">${r.nq || '—'}</td>
        <td class="nw">${r.d ? `<span class="chip ok" style="height:20px">있음</span>${tdHasCols(r.d) ? ` <span class="muted small">컬럼 ${r.d.order.length}</span>` : ''}` : '<span class="muted small">없음</span>'}</td>${std ? `<td class="nw">${r.d ? tdOChip(r.d) : ''}</td>` : ''}</tr>`).join('')}</table></div>${listMore(shown.length)}`
      : '<div class="empty" style="padding:24px">맞는 테이블이 없습니다.</div>'}</div></div>`;
  bindListRows(renderTables, { tbm: (v) => (tbMod = v), tbd: (v) => (tbD = v), tbs: (v) => (tbSort = v), tbo: (v) => (tbO = v) });
  bindTdMode();
  bindListQ('tbQ', (v) => (tbQ = v), renderTables);
}
function renderColumns() {
  const SC = SCL(), nCells = SC.reduce((a, s) => a + s.columns.length, 0), nNoCol = SC.reduce((a, s) => a + s.columns.filter((c) => !c.tbl || !colOf(c)).length, 0);
  const rows = [];
  Object.values(TBL).forEach((t) => Object.entries(t.cols).forEach(([c, us]) => {
    const sp = new Map(); us.forEach((u) => { if (!sp.has(u.s)) sp.set(u.s, []); sp.get(u.s).push(u.label); });
    rows.push({ t: t.id, c, sp, ls: us.map((u) => u.label), mods: [...new Set([...sp.keys()].map((i) => S[i].module))], dn: tdColName(t.id, c) });
  }));
  const allMods = [...new Set(rows.flatMap((r) => r.mods))].sort();
  if (clMod && !allMods.includes(clMod)) clMod = '';
  const shown = rows.filter((r) => (!clMod || r.mods.includes(clMod)) && (!clQ || has(r.t + '.' + r.c, clQ) || r.ls.some((l) => has(l, clQ)) || has(r.dn, clQ)))
    .sort(clSort === 'id' ? (a, b) => a.t.localeCompare(b.t) || a.c.localeCompare(b.c) : (a, b) => b.sp.size - a.sp.size || a.t.localeCompare(b.t) || a.c.localeCompare(b.c));
  $('app').innerHTML = `
  ${toolCrumb('컬럼 모음')}
  <div class="card dhero" style="--mc:var(--k-col)"><h1>컬럼 모음</h1>
    <div class="ov ai-lines"><span>화면 칸과 이어진 테이블.컬럼을 한곳에서 봅니다.</span><span class="muted small">컬럼을 누르면 영향도(화면 · 쿼리 · 로직)를 봅니다.</span><span class="muted small">같은 컬럼을 여러 화면이 쓰면 한 줄로 묶습니다.</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${nCells.toLocaleString()}</div><div class="l">화면 칸(매핑 줄)</div></div><div class="kpi"><div class="v">${rows.length.toLocaleString()}</div><div class="l">서로 다른 테이블.컬럼</div></div><div class="kpi"><div class="v">${nNoCol.toLocaleString()}</div><div class="l">DB 컬럼을 안 적은 칸</div></div></div></div>
  <div class="card" style="margin-top:14px"><div class="cb">
    <div class="filterline"><input id="clQ" placeholder="목록에서 찾기 — 테이블 · 컬럼 · 화면 라벨 · 사전 이름" value="${esc(clQ)}" autocomplete="off" spellcheck="false">
      ${modSeg('clm', clMod, allMods)}
      ${segHtml('cls', clSort, [['n', '많이 쓴 순'], ['id', '테이블 · 컬럼 순']])}</div>
    <div class="muted small" style="margin-bottom:8px">${shown.length.toLocaleString()}개</div>
    ${shown.length ? `<div class="tscroll"><table class="t lst"><tr><th style="width:320px">테이블.컬럼</th><th style="width:240px">화면 라벨</th><th class="num">사양서</th><th>쓰는 사양서</th></tr>
      ${shown.slice(0, LIST_LIM).map((r) => `<tr class="go" data-to="${esc(link('c', r.t, r.c))}"><td>${tblHtml(r.t)} <span class="mono rvcol">${esc(r.c)}</span>${r.dn ? `<div class="muted small rvnm">사전: ${esc(r.dn)}</div>` : ''}</td>
        <td>${esc(labelsTxt(r.ls))}</td><td class="num"><b>${r.sp.size}</b></td>
        <td>${rvUses([...r.sp.entries()].map(([i, ls]) => rvUse(S[i], `<span class="lb">· ${esc(labelsTxt(ls))}</span>`, 'col')), 4)}</td></tr>`).join('')}</table></div>${listMore(shown.length)}`
      : '<div class="empty" style="padding:24px">맞는 컬럼이 없습니다.</div>'}</div></div>`;
  bindListRows(renderColumns, { clm: (v) => (clMod = v), cls: (v) => (clSort = v) });
  bindListQ('clQ', (v) => (clQ = v), renderColumns);
}
function renderQueries() {
  const rows = SCL().flatMap((s) => sqlOrder(s).map((k) => ({ s, k, f: s.sql[k], ts: Object.entries(sqlTblOf(s.sql[k])) })));
  const allMods = [...new Set(rows.map((r) => r.s.module))].sort();
  if (qyMod && !allMods.includes(qyMod)) qyMod = '';
  const nAux = rows.filter((r) => r.f.aux).length;
  if (!nAux) qyK = '';
  const inText = (r) => !!qyQ && has(r.f.text, qyQ);
  const shown = rows.filter((r) => (!qyMod || r.s.module === qyMod) && (!qyK || (qyK === 'aux' ? r.f.aux : !r.f.aux))
      && (!qyQ || has(r.f.name, qyQ) || has(r.s.name, qyQ) || has(r.s.programId, qyQ) || r.ts.some(([id]) => has(id, qyQ)) || inText(r)))
    .sort((a, b) => a.s.module.localeCompare(b.s.module) || a.s.name.localeCompare(b.s.name) || (a.f.aux ? 1 : 0) - (b.f.aux ? 1 : 0) || a.f.name.localeCompare(b.f.name));
  $('app').innerHTML = `
  ${toolCrumb('쿼리 모음')}
  <div class="card dhero" style="--mc:var(--k-sql, var(--brand))"><h1>쿼리 모음</h1>
    <div class="ov ai-lines"><span>사양서 폴더의 모든 쿼리 파일을 한곳에서 봅니다.</span><span class="muted small">파일 이름을 누르면 쿼리를 바로 엽니다.</span><span class="muted small">찾기 칸은 쿼리 글 안까지 찾습니다.</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${rows.length}</div><div class="l">쿼리 파일</div></div><div class="kpi"><div class="v">${new Set(rows.map((r) => r.s.key)).size}</div><div class="l">사양서</div></div>${nAux ? `<div class="kpi"><div class="v">${nAux}</div><div class="l">확인용</div></div>` : ''}</div></div>
  <div class="card" style="margin-top:14px"><div class="cb">
    <div class="filterline"><input id="qyQ" placeholder="목록에서 찾기 — 파일 · 사양서 · 테이블 · 쿼리 글" value="${esc(qyQ)}" autocomplete="off" spellcheck="false">
      ${modSeg('qym', qyMod, allMods)}
      ${nAux ? segHtml('qyk', qyK, [['', '모두'], ['main', '화면 쿼리'], ['aux', '확인용', AUX_TIP]]) : ''}</div>
    <div class="muted small" style="margin-bottom:8px">${shown.length}개</div>
    ${shown.length ? `<div class="tscroll"><table class="t lst"><tr><th style="width:300px">쿼리 파일</th><th style="width:270px">사양서</th><th>쓰는 테이블</th></tr>
      ${shown.slice(0, LIST_LIM).map((r) => `<tr><td><a class="sqlopen" onclick="openSql(${esc(JSON.stringify(r.s.key))}, ${r.k}, ${esc(JSON.stringify(inText(r) ? qyQ : ''))})" title="이 쿼리 보기"><code>${esc(r.f.name)}</code></a>${r.f.aux ? `<span class="aux" title="${esc(AUX_TIP)}">확인용</span>` : ''}${inText(r) ? ' <span class="chip" style="height:20px" title="쿼리 글 안에 찾는 말이 있습니다">글에 있음</span>' : ''}<div class="muted small rvnm">${esc(sqlGroup(r.f))}</div></td>
        <td class="nm">${specLink(r.s, 'sql')}</td>
        <td>${r.ts.length ? `<div class="rvtbls">${r.ts.slice(0, 8).map(([id, c]) => `<span>${tblHtml(id)}${crudHtml(c)}</span>`).join('')}${r.ts.length > 8 ? `<span class="muted small">외 ${r.ts.length - 8}</span>` : ''}</div>` : '<span class="muted small">—</span>'}</td></tr>`).join('')}</table></div>${listMore(shown.length)}`
      : '<div class="empty" style="padding:24px">맞는 쿼리가 없습니다.</div>'}</div></div>`;
  bindListRows(renderQueries, { qym: (v) => (qyMod = v), qyk: (v) => (qyK = v) });
  bindListQ('qyQ', (v) => (qyQ = v), renderQueries);
}
/* 모음 화면 공통 — 거르기 단추 · 줄 누르면 이동(안의 링크 · 칩을 누르면 그쪽이 먼저) */
function bindListRows(redraw, segs) {
  Object.entries(segs).forEach(([k, set]) => document.querySelectorAll(`[data-${k}]`).forEach((b) => (b.onclick = () => { set(b.dataset[k]); redraw(); })));
  document.querySelectorAll('tr.go[data-to]').forEach((tr) => (tr.onclick = (e) => { if (e.target.closest('a,.tbl,.use,button') || String(window.getSelection && window.getSelection()).trim()) return; go(tr.dataset.to); }));
}
/* ---------------- 테이블 지도 — 모듈 × 테이블 지도 · 관계도 ----------------
 * 둘 다 지금 범위(콤보) · 최신 판 기준. 다시 동기화할 필요 없음.
 * 관계도 = 사전 관계(AI 정리로 넣은 테이블 사전) + 같은 쿼리 파일 + 같은 사양서. 사양서에는 DB 키가 없어 뒤 둘은 「함께 쓰는」 관계다. */
const SQLT_C = new WeakMap();
const sqlTblC = (f) => { if (!f || typeof f !== 'object') return sqlTblOf(f); let r = SQLT_C.get(f); if (!r) { r = sqlTblOf(f); SQLT_C.set(f, r); } return r; };
const tblNm = (id) => (TBL[id] && TBL[id].name) || tdName(id) || '';
const tmSwitch = (cur) => `<div class="acts">${segHtml('tmgo', cur, [['map', '모듈 × 테이블', '모듈마다 어떤 테이블을 쓰는지 표로'], ['rel', '관계도', '한 테이블과 이어진 테이블을 그림으로']])}</div>`;
let relLast = '';
function bindTmSwitch() {
  document.querySelectorAll('[data-tmgo]').forEach((b) => (b.onclick = () => go(b.dataset.tmgo === 'map' ? '#/tmap' : link('trel', relLast))));
}
let tmQ = '', tmV = '', tmSort = 'm', tmMod = '', tmOpen = '';
function tmapData() {
  const rows = Object.values(TBL).map((t) => {
    const cell = {};
    Object.entries(t.specs).forEach(([i, c]) => { const s = S[i]; if (!s) return; const m = s.module || '?'; const e = cell[m] || (cell[m] = { n: 0, c: '', sp: [] }); e.n++; e.c = mergeCrud(e.c, c); e.sp.push({ s, c }); });
    const ms = Object.keys(cell);
    return { id: t.id, nm: tblNm(t.id), cell, nmod: ms.length, nw: ms.filter((m) => /[CUD]/.test(cell[m].c)).length, n: ms.reduce((a, m) => a + cell[m].n, 0) };
  });
  const mc = {}; rows.forEach((r) => Object.keys(r.cell).forEach((m) => (mc[m] = (mc[m] || 0) + 1)));
  const mods = Object.keys(mc).sort((a, b) => mc[b] - mc[a] || a.localeCompare(b));
  return { rows, mods, mc };
}
function renderTmap() {
  const oldW = document.querySelector('.tmwrap'), keep = oldW ? [oldW.scrollTop, oldW.scrollLeft] : null;
  const { rows, mods, mc } = tmapData();
  if (tmMod && !mods.includes(tmMod)) tmMod = '';
  const nMulti = rows.filter((r) => r.nmod > 1).length, nMW = rows.filter((r) => r.nw > 1).length;
  if ((tmV === 'multi' && !nMulti) || (tmV === 'mw' && !nMW)) tmV = '';
  const shown = rows.filter((r) => (!tmMod || r.cell[tmMod]) && (!tmV || (tmV === 'multi' ? r.nmod > 1 : r.nw > 1)) && (!tmQ || has(r.id, tmQ) || has(r.nm, tmQ)))
    .sort(tmSort === 'id' ? (a, b) => a.id.localeCompare(b.id) : tmSort === 'n' ? (a, b) => b.n - a.n || a.id.localeCompare(b.id) : (a, b) => b.nmod - a.nmod || b.nw - a.nw || b.n - a.n || a.id.localeCompare(b.id));
  const [oT, oM] = tmOpen.split('|');
  if (tmOpen && !shown.some((r) => r.id === oT && r.cell[oM])) tmOpen = '';
  const kp = (v, l, k, tip) => `<div class="kpi${k !== null ? ' click' : ''}${k !== null && tmV === k ? ' on' : ''}"${k !== null ? ` data-tmv="${k}" title="${esc(tip)}"` : ''}><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const cellHtml = (r, m) => {
    const e = r.cell[m], foc = m === tmMod ? ' foc' : '';
    if (!e) return `<td class="tmc${foc}"></td>`;
    const k = r.id + '|' + m, w = /[CUD]/.test(e.c);
    return `<td class="tmc on${w ? ' w' : ''}${tmOpen === k ? ' sel' : ''}${foc}" data-tmc="${esc(k)}" style="--a:${Math.min(10 + e.n * 12, 62)}%" tabindex="0" title="${esc(`${r.id} · ${MODN[m] || m}(${m})\n사양서 ${e.n}건 · ${e.c}${w ? ' — 저장(C·U·D) 있음' : ' — 읽기만'}\n누르면 사양서 목록`)}"><b>${e.n}</b><span class="tmcrud">${esc(e.c)}</span></td>`;
  };
  const detHtml = (r) => {
    const e = r.cell[oM];
    const sp = e.sp.slice().sort((a, b) => (/[CUD]/.test(b.c) ? 1 : 0) - (/[CUD]/.test(a.c) ? 1 : 0) || a.s.name.localeCompare(b.s.name));
    return `<tr class="tmdet"><td colspan="${mods.length + 2}"><div class="tmdin">
      <div class="tmdh"><span>${tblHtml(r.id)} <span class="muted small">${esc(r.nm)}</span></span><span>${modTag(oM)} <b>${esc(MODN[oM] || oM)}</b> 사양서 ${e.n}건</span>
        <span class="r"><button type="button" class="btn sm" data-tmgo-t="${esc(link('t', r.id))}">테이블 화면</button><button type="button" class="btn sm" data-tmgo-t="${esc(link('trel', r.id))}">관계도</button><button type="button" class="btn sm" data-tmclose title="닫기">닫기</button></span></div>
      <ul class="list">${sp.map((x) => `<li>${specLink(x.s, 'col')}<span class="muted small">${esc(pidTxt(x.s))}</span><span class="r">${/[CUD]/.test(x.c) ? '<span class="chip warn" style="height:20px">저장</span>' : ''}${crudHtml(x.c)}</span></li>`).join('')}</ul></div></td></tr>`;
  };
  $('app').innerHTML = `
  ${toolCrumb('테이블 지도')}
  <div class="card dhero tmhero" style="--mc:var(--k-tbl)"><h1>모듈 × 테이블 지도</h1>${tmSwitch('map')}
    <div class="ov ai-lines"><span>모듈마다 어떤 테이블을 쓰는지 한 표로 봅니다.</span><span class="muted small">칸을 누르면 그 모듈에서 그 테이블을 쓰는 사양서가 보입니다.</span><span class="muted small">여러 모듈이 저장하는 테이블은 고칠 때 함께 확인할 곳입니다.</span></div>
    <div class="kpis">${kp(rows.length, '테이블', '', '모든 테이블 보기')}${kp(mods.length, '모듈', null)}${kp(nMulti, '여러 모듈이 쓰는 테이블', 'multi', '두 모듈 이상이 쓰는 테이블만 보기')}${kp(nMW, '여러 모듈이 저장하는 테이블', 'mw', '두 모듈 이상이 저장(C·U·D)하는 테이블만 보기')}</div></div>
  <div class="card" style="margin-top:14px"><div class="cb">
    ${rows.length ? `<div class="filterline"><input id="tmQ" placeholder="목록에서 찾기 — 테이블ID · 이름" value="${esc(tmQ)}" autocomplete="off" spellcheck="false">
      ${modSeg('tmm', tmMod, mods)}
      ${segHtml('tmv', tmV, [['', '전체'], ...(nMulti ? [['multi', '여러 모듈이 씀']] : []), ...(nMW ? [['mw', '여러 모듈이 저장', '두 모듈 이상이 저장(C·U·D)하는 테이블']] : [])])}
      ${segHtml('tms', tmSort, [['m', '모듈 많은 순'], ['n', '사양서 많은 순'], ['id', '이름 순']])}</div>
    <div class="tmlg"><span><i style="background:color-mix(in srgb,var(--k-tbl) 22%,var(--surface))"></i>숫자 = 그 모듈 사양서 수 · 진할수록 많이 씀</span><span><i style="box-shadow:inset 0 0 0 2px var(--k-logic)"></i>테두리 = 저장(C · U · D)</span><span>아래 글자 = CRUD</span><span>모듈 머리를 누르면 그 모듈만</span></div>
    <div class="muted small" style="margin-bottom:8px">${shown.length}개${tmMod ? ` · ${esc(MODN[tmMod] || tmMod)}(${esc(tmMod)})이 쓰는 테이블` : ''}</div>
    ${shown.length ? `<div class="tmwrap"><table class="tmap"><thead><tr><th class="c0">테이블</th>${mods.map((m) => `<th class="tmh${m === tmMod ? ' foc' : ''}" data-tmm="${esc(m)}" title="${esc(MODN[m] || m)} — 테이블 ${mc[m]}개\n누르면 이 모듈이 쓰는 테이블만 · 다시 누르면 풀기">${modTag(m)}<div class="muted small">${mc[m]}</div></th>`).join('')}<th class="num" title="쓰는 모듈 수 · 그중 저장하는 모듈 수">모듈</th></tr></thead>
      <tbody>${shown.slice(0, LIST_LIM).map((r) => `<tr${r.nw > 1 ? ' class="mw"' : ''}><td class="c0">${tblHtml(r.id)}${r.nm ? `<div class="muted small rvnm">${esc(r.nm)}</div>` : ''}</td>${mods.map((m) => cellHtml(r, m)).join('')}<td class="num"><b>${r.nmod}</b>${r.nw ? `<div class="muted small">저장 ${r.nw}</div>` : ''}</td></tr>${tmOpen && oT === r.id ? detHtml(r) : ''}`).join('')}</tbody></table></div>${listMore(shown.length)}`
      : '<div class="empty" style="padding:24px">맞는 테이블이 없습니다.</div>'}`
    : '<div class="empty" style="padding:24px">이 범위의 사양서가 쓰는 테이블이 없습니다.</div>'}</div></div>`;
  bindTmSwitch();
  bindListRows(renderTmap, { tmm: (v) => (tmMod = tmMod === v ? '' : v), tmv: (v) => (tmV = v), tms: (v) => (tmSort = v) });
  bindListQ('tmQ', (v) => (tmQ = v), renderTmap);
  const openC = (k) => { tmOpen = tmOpen === k ? '' : k; renderTmap(); };
  document.querySelectorAll('[data-tmc]').forEach((td) => { td.onclick = () => openC(td.dataset.tmc); td.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openC(td.dataset.tmc); } }; });
  document.querySelectorAll('[data-tmgo-t]').forEach((b) => (b.onclick = () => go(b.dataset.tmgoT)));
  document.querySelectorAll('[data-tmclose]').forEach((b) => (b.onclick = () => { tmOpen = ''; renderTmap(); }));
  const w = document.querySelector('.tmwrap');
  if (w && keep) { w.scrollTop = keep[0]; w.scrollLeft = keep[1]; }
}

/* 관계도 — 가운데 테이블과 이어진 테이블 */
let relK = '', relN = 12, relSel = '', relFor = '';
const REL_KN = { dict: '사전 관계', sql: '같은 쿼리', spec: '같은 사양서' };
function relData(id) {
  const U = {}; Object.keys(TBL).forEach((k) => (U[tdUp(k)] = k));
  const key = (x) => U[tdUp(x)] || tdUp(x);
  const me = key(id), meU = tdUp(me);
  const nb = new Map();
  const get = (t) => { if (!nb.has(t)) nb.set(t, { id: t, dict: [], sql: [], spec: [] }); return nb.get(t); };
  // ① 사전 관계 — 이 테이블이 적은 것 + 다른 테이블이 이 테이블을 가리킨 것
  const seen = new Set();
  const addD = (to, dir, on, card) => { if (!to) return; to = key(to); if (tdUp(to) === meU) return; const k = to + '|' + dir + '|' + on; if (seen.has(k)) return; seen.add(k); get(to).dict.push({ dir, on, card }); };
  const d = tdT(me);
  ((d && d.rels) || []).forEach((r) => addD(r.to, r.dir === 'in' ? 'in' : 'out', r.on || '', r.card || ''));
  Object.values(tdBook()).forEach((o) => { if (tdUp(o.id) !== meU) (o.rels || []).forEach((r) => { if (r.to && tdUp(r.to) === meU) addD(o.id, r.dir === 'in' ? 'out' : 'in', r.on || '', r.card ? String(r.card).split(':').reverse().join(':') : ''); }); });
  // ② 같은 쿼리 파일 · ③ 같은 사양서
  const t = TBL[me];
  if (t) {
    const byS = {}; Object.values(TBL).forEach((x) => Object.keys(x.specs).forEach((i) => (byS[i] = byS[i] || []).push(x.id)));
    Object.entries(t.specs).forEach(([i, c]) => {
      const s = S[i]; if (!s) return;
      (byS[i] || []).forEach((o) => { if (o !== me) get(o).spec.push({ s, c, c2: TBL[o].specs[i] }); });
      sqlOrder(s).forEach((k) => { const f = s.sql[k], m = sqlTblC(f); if (!m[me]) return; Object.entries(m).forEach(([o, c2]) => { if (key(o) !== me) get(key(o)).sql.push({ s, k, f, c: m[me], c2 }); }); });
    });
  }
  const list = [...nb.values()].map((x) => ({ ...x, nm: tblNm(x.id), score: (x.dict.length ? 1000 : 0) + x.sql.length * 3 + x.spec.length, kind: x.dict.length ? 'dict' : x.sql.length ? 'sql' : 'spec' }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { me, known: !!(t || d), list };
}
// SVG 글자 폭 어림 — 영문 · 숫자 0.62em · 그 밖 1em
const svgW = (s, fs) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) < 128 ? 0.62 : 1) * fs, 0);
const svgFit = (s, px, fs) => { s = String(s || ''); if (svgW(s, fs) <= px) return s; let o = ''; for (const ch of s) { if (svgW(o + ch + '…', fs) > px) break; o += ch; } return o + '…'; };
function relSvg(me, vis) {
  const NW = 214, NH = 54, RH = 64, CW = 236, CH = 62, VW = 940;
  const rowsN = Math.ceil(vis.length / 2), H = Math.max(CH + 60, rowsN * RH + 24), cy = H / 2;
  const cx0 = (VW - CW) / 2, LX = 16, RX = VW - 16 - NW;
  const pos = vis.map((x, i) => { const side = i % 2 ? 'L' : 'R', row = Math.floor(i / 2), n = side === 'R' ? Math.ceil(vis.length / 2) : Math.floor(vis.length / 2);
    const y = cy - (n * RH) / 2 + row * RH + (RH - NH) / 2; return { x: side === 'L' ? LX : RX, y, side }; });
  const edges = vis.map((x, i) => {
    const p = pos[i], x1 = p.side === 'L' ? cx0 : cx0 + CW, y1 = cy, x2 = p.side === 'L' ? p.x + NW : p.x, y2 = p.y + NH / 2, xm = (x1 + x2) / 2;
    const wgt = x.sql.length + x.spec.length, sw = Math.min(1.6 + wgt * 0.7 + (x.dict.length ? 1 : 0), 9);
    return `<path class="e ${x.kind}" data-ri="${i}" d="M${x1} ${y1} C${xm} ${y1},${xm} ${y2},${x2} ${y2}" stroke-width="${sw.toFixed(1)}"/>`;
  }).join('');
  const badge = (x) => [x.dict.length ? '사전' : '', x.sql.length ? `쿼리 ${x.sql.length}` : '', x.spec.length ? `사양서 ${x.spec.length}` : ''].filter(Boolean).join(' · ');
  const tip = (x) => `${x.id}${x.nm ? ' ' + x.nm : ''}\n${[x.dict.length ? `사전 관계: ${x.dict.map((r) => (r.dir === 'in' ? '← ' : '→ ') + [r.on, r.card].filter(Boolean).join(' ')).join(', ')}` : '', x.sql.length ? `같은 쿼리 파일 ${x.sql.length}개` : '', x.spec.length ? `같은 사양서 ${x.spec.length}건` : ''].filter(Boolean).join('\n')}\n누르면 오른쪽에 자세히`;
  const nodes = vis.map((x, i) => { const p = pos[i];
    return `<g class="rn ${x.kind}${relSel === x.id ? ' sel' : ''}" data-ri="${i}" tabindex="0" role="button" aria-label="${esc(x.id)}" transform="translate(${p.x} ${p.y})"><title>${esc(tip(x))}</title><rect width="${NW}" height="${NH}" rx="9"/><rect class="k" width="5" height="${NH}" rx="2.5"/>
      <text class="i" x="14" y="18">${esc(svgFit(x.id, NW - 22, 12))}</text><text class="n" x="14" y="33">${esc(svgFit(x.nm || '—', NW - 22, 11))}</text><text class="b" x="14" y="47">${esc(badge(x))}</text></g>`; }).join('');
  const mnm = tblNm(me);
  const center = `<g class="rc" tabindex="0" role="button" aria-label="${esc(me)} 테이블 화면" transform="translate(${cx0} ${cy - CH / 2})"><title>${esc(me)}${mnm ? ' ' + esc(mnm) : ''}\n누르면 테이블 화면</title><rect width="${CW}" height="${CH}" rx="12"/><text class="i" x="${CW / 2}" y="27" text-anchor="middle">${esc(svgFit(me, CW - 20, 14))}</text><text class="n" x="${CW / 2}" y="46" text-anchor="middle">${esc(svgFit(mnm || '이름 없음', CW - 20, 11.5))}</text></g>`;
  return `<svg class="relsvg" viewBox="0 0 ${VW} ${H}" preserveAspectRatio="xMidYMin meet">${edges}${center}${nodes}</svg>`;
}
function relSideHtml(me, list, vis) {
  const x = relSel && list.find((y) => y.id === relSel);
  if (x) {
    const both = (a, b) => `<span class="relcr" title="${esc(me)} · ${esc(x.id)}">${crudHtml(a)}<span class="muted small">·</span>${crudHtml(b)}</span>`;
    return `<div class="ch">${tblHtml(x.id)} <span class="muted">${esc(x.nm)}</span><a class="r small" data-relsel="">목록으로</a></div><div class="cb">
      <div class="relacts"><button type="button" class="btn sm" data-relgo="${esc(link('trel', x.id))}">이 테이블을 가운데로</button><button type="button" class="btn sm" data-relgo="${esc(link('t', x.id))}">테이블 화면</button></div>
      ${vis.some((y) => y.id === x.id) ? '' : '<div class="muted small" style="margin-bottom:8px">그림에는 없는 테이블입니다 — 보이는 개수를 늘리면 그림에도 나옵니다.</div>'}
      ${x.dict.length ? `<div class="relsec"><b class="k-dict">사전 관계</b><ul class="list">${x.dict.map((r) => `<li><span class="mono small">${r.dir === 'in' ? `${esc(x.id)} → ${esc(me)}` : `${esc(me)} → ${esc(x.id)}`}</span>${r.on ? `<span class="chip" style="height:20px">${esc(r.on)}</span>` : ''}${r.card ? `<span class="muted small">${esc(r.card)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${x.sql.length ? `<div class="relsec"><b class="k-sql">같은 쿼리 파일 ${x.sql.length}</b><span class="muted small"> CRUD = ${esc(me)} · ${esc(x.id)}</span><ul class="list">${x.sql.map((q) => `<li><a class="sqlopen" onclick="openSql(${esc(JSON.stringify(q.s.key))}, ${q.k}, ${esc(JSON.stringify(x.id))})" title="이 쿼리 보기"><code>${esc(q.f.name)}</code></a><span class="muted small">${esc(q.s.name)}</span><span class="r">${both(q.c, q.c2)}</span></li>`).join('')}</ul></div>` : ''}
      ${x.spec.length ? `<div class="relsec"><b class="k-spec">같은 사양서 ${x.spec.length}</b><span class="muted small"> CRUD = ${esc(me)} · ${esc(x.id)}</span><ul class="list">${x.spec.map((p) => `<li>${specLink(p.s, 'col')}<span class="r">${both(p.c, p.c2)}</span></li>`).join('')}</ul></div>` : ''}</div>`;
  }
  const L2 = relK ? list.filter((y) => y[relK].length) : list;
  return `<div class="ch">이어진 테이블 <span class="muted">${L2.length}개 · 누르면 자세히</span></div><div class="cb">
    ${L2.length ? `<div class="tscroll rells"><table class="t lst"><tr><th>테이블</th><th class="num" title="사전 관계">사전</th><th class="num" title="같은 쿼리 파일 수">쿼리</th><th class="num" title="같은 사양서 수">사양서</th></tr>
      ${L2.map((y) => `<tr class="go${vis.some((v) => v.id === y.id) ? '' : ' off'}" data-relsel="${esc(y.id)}"><td><span class="mono small relid k-${y.kind}">${esc(y.id)}</span>${y.nm ? `<div class="muted small rvnm">${esc(y.nm)}</div>` : ''}</td><td class="num">${y.dict.length ? '✓' : '—'}</td><td class="num">${y.sql.length || '—'}</td><td class="num">${y.spec.length || '—'}</td></tr>`).join('')}</table></div>
      ${L2.length > vis.length ? `<div class="muted small" style="margin-top:6px">흐린 줄은 그림에 없는 테이블입니다.</div>` : ''}` : '<div class="muted small">고른 기준에 맞는 테이블이 없습니다.</div>'}</div>`;
}
function renderTrel(id) {
  id = String(id || '').trim();
  const all = [...new Set([...Object.keys(TBL), ...Object.values(tdBook()).map((o) => o.id)])].sort();
  const dl = `<datalist id="relDl">${all.slice(0, 3000).map((k) => `<option value="${esc(k)}">${esc(tblNm(k))}</option>`).join('')}</datalist>`;
  const pick = `<div class="relpick"><input id="relIn" list="relDl" placeholder="가운데 둘 테이블 — 테이블ID 를 넣고 Enter" value="${esc(id)}" autocomplete="off" spellcheck="false"><button type="button" class="btn sm" id="relGo">보기</button></div>${dl}`;
  const R = id ? relData(id) : null;
  if (R && R.known) relLast = R.me;
  if (R && relFor !== R.me) { relFor = R.me; relSel = ''; }
  const tops = Object.values(TBL).map((t) => ({ id: t.id, n: Object.keys(t.specs).length })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, 14);
  const topsHtml = tops.length ? `<div class="reltops"><span class="muted small">많이 쓰는 테이블</span>${tops.map((t) => `<button type="button" class="chip" data-relgo="${esc(link('trel', t.id))}" title="${esc(tblNm(t.id))} — 사양서 ${t.n}건">${esc(t.id)}</button>`).join('')}</div>` : '';
  const head = (kpis) => `
  ${toolCrumb('테이블 지도')}
  <div class="card dhero tmhero" style="--mc:var(--k-tbl)"><h1>테이블 관계도</h1>${tmSwitch('rel')}
    <div class="ov ai-lines"><span>한 테이블을 가운데 두고 이어진 테이블을 봅니다.</span><span class="muted small">사전 관계는 AI 정리로 넣은 테이블 사전의 관계입니다.</span><span class="muted small">같은 쿼리 · 같은 사양서는 함께 쓰는 관계입니다. DB 키와는 다를 수 있습니다.</span></div>
    ${pick}${kpis || ''}</div>`;
  const bindCommon = () => {
    bindTmSwitch();
    const goIn = () => { const v = $('relIn').value.trim().toUpperCase(); if (v) go(link('trel', v)); };
    $('relGo').onclick = goIn;
    $('relIn').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) goIn(); };
    $('relIn').onchange = () => { const v = $('relIn').value.trim().toUpperCase(); if (v && all.includes(v) && v !== (R && R.me)) go(link('trel', v)); };
    document.querySelectorAll('[data-relgo]').forEach((b) => (b.onclick = () => go(b.dataset.relgo)));
  };
  if (!R) { $('app').innerHTML = head() + `<div class="card" style="margin-top:14px"><div class="cb">${topsHtml || '<div class="empty" style="padding:24px">이 범위의 사양서가 쓰는 테이블이 없습니다.</div>'}</div></div>`; bindCommon(); $('relIn').focus(); return; }
  if (!R.known) { $('app').innerHTML = head() + `<div class="card" style="margin-top:14px"><div class="cb"><div class="empty" style="padding:18px">${esc(id)} 를 찾지 못했습니다.<div class="muted small" style="margin-top:6px">${esc(scopeLabel())} 범위의 사양서 · 테이블 사전에 없습니다.</div><div class="muted small">아래 테이블을 고르거나 위 칸에 다시 넣어 주세요.</div></div>${topsHtml}</div></div>`; bindCommon(); return; }
  const { me, list } = R;
  const cnt = { dict: list.filter((x) => x.dict.length).length, sql: list.filter((x) => x.sql.length).length, spec: list.filter((x) => x.spec.length).length };
  if (relK && !cnt[relK]) relK = '';
  const L2 = relK ? list.filter((x) => x[relK].length) : list;
  const cap = relN || 80, vis = L2.slice(0, cap);
  const kp = (v, l, k) => `<div class="kpi click${relK === k ? ' on' : ''}" data-relk="${k}" title="${k ? esc(REL_KN[k]) + '만 보기' : '모두 보기'}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const kpis = `<div class="kpis">${kp(list.length, '이어진 테이블', '')}${cnt.dict ? kp(cnt.dict, '사전 관계', 'dict') : ''}${cnt.sql ? kp(cnt.sql, '같은 쿼리', 'sql') : ''}${cnt.spec ? kp(cnt.spec, '같은 사양서', 'spec') : ''}</div>`;
  $('app').innerHTML = head(kpis) + `
  <div class="card" style="margin-top:14px"><div class="cb">
    <div class="filterline">${segHtml('relk', relK, [['', '모두'], ...['dict', 'sql', 'spec'].filter((k) => cnt[k]).map((k) => [k, REL_KN[k]])])}
      ${L2.length > 12 ? segHtml('reln', String(relN), [['12', '12개'], ['24', '24개'], ['0', L2.length > 80 ? '앞 80개' : '모두']]) : ''}
      <span class="tmlg rellg"><span><i class="ld"></i>사전 관계</span><span><i class="lq"></i>같은 쿼리</span><span><i class="ls"></i>같은 사양서</span><span>굵을수록 많이 함께 씀</span></span></div>
    ${vis.length ? `<div class="relgrid"><div class="relsvgw">${relSvg(me, vis)}${L2.length > vis.length ? `<div class="muted small" style="margin-top:6px">그림에는 앞 ${vis.length}개만 보입니다. 나머지는 오른쪽 목록에 있습니다.</div>` : ''}</div><div class="card relside" id="relSide">${relSideHtml(me, list, vis)}</div></div>`
      : `<div class="empty" style="padding:24px">${esc(me)} 와 이어진 테이블이 없습니다.<div class="muted small" style="margin-top:6px">이 테이블만 쓰는 사양서이거나 쿼리 파일이 없습니다.</div></div>`}</div></div>`;
  bindCommon();
  bindListRows(() => renderTrel(me), { relk: (v) => (relK = v), reln: (v) => (relN = +v || 0) });
  const svg = document.querySelector('.relsvg');
  const mark = () => {
    if (!svg) return;
    svg.querySelectorAll('.rn').forEach((g) => g.classList.toggle('sel', vis[+g.dataset.ri].id === relSel));
    svg.querySelectorAll('.e').forEach((p) => p.classList.toggle('sel', vis[+p.dataset.ri].id === relSel));
    svg.classList.toggle('hassel', !!relSel && vis.some((v) => v.id === relSel));
  };
  const bindSide = () => {
    const side = $('relSide'); if (!side) return;
    side.querySelectorAll('[data-relsel]').forEach((el) => (el.onclick = (e) => { if (e.target.closest('a.sqlopen,.tbl,button') && !el.matches('a')) return; relSel = el.dataset.relsel; side.innerHTML = relSideHtml(me, list, vis); bindSide(); mark(); }));
    side.querySelectorAll('[data-relgo]').forEach((b) => (b.onclick = () => go(b.dataset.relgo)));
  };
  const pickN = (i) => { relSel = relSel === vis[i].id ? '' : vis[i].id; $('relSide').innerHTML = relSideHtml(me, list, vis); bindSide(); mark(); };
  if (svg) {
    svg.querySelectorAll('.rn').forEach((g) => {
      const i = +g.dataset.ri;
      g.onclick = () => pickN(i);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickN(i); } };
      g.onmouseenter = () => { svg.classList.add('dim'); g.classList.add('hl'); svg.querySelectorAll(`.e[data-ri="${i}"]`).forEach((p) => p.classList.add('hl')); };
      g.onmouseleave = () => { svg.classList.remove('dim'); svg.querySelectorAll('.hl').forEach((x) => x.classList.remove('hl')); };
    });
    const c = svg.querySelector('.rc');
    c.onclick = () => go(link('t', me));
    c.onkeydown = (e) => { if (e.key === 'Enter') go(link('t', me)); };
  }
  bindSide(); mark();
}
/* 화면에 들어온 목업만 불러온다 (목업이 많아도 가볍게) */
let LAZY_IO = null;
function hydrateLazy(root) {
  if (LAZY_IO) LAZY_IO.disconnect();
  const els = [...root.querySelectorAll('[data-lazy]')];
  const load = (el) => { el.dataset.ref = el.dataset.lazy; el.removeAttribute('data-lazy'); hydrate(el.closest('.thumb') || el.parentNode); };
  if (!('IntersectionObserver' in window)) { els.forEach(load); return; }
  LAZY_IO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { LAZY_IO.unobserve(e.target); load(e.target); } }), { rootMargin: '300px' });
  els.forEach((el) => LAZY_IO.observe(el));
}

/* ---------------- 결정 · 미확정 메모 ---------------- */
// 대화 메모(_대화메모.md)에서 결정 줄 · 미확정 · 확인 필요 줄을 모은다. 날짜 = 그 줄 위의 ## yyyy-mm-dd
function memoItems(s) {
  const out = []; let date = '';
  const lines = String(s.memo || '').split(/\r?\n/);
  let lastK = -1; lines.forEach((l, i) => { if (/^##\s+\d{4}-\d{2}-\d{2}/.test(l)) lastK = i; });
  lines.forEach((l, i) => {
    const h = l.match(/^##\s+(\d{4}-\d{2}-\d{2})/); if (h) { date = h[1]; return; }
    if (/^\s*(#|>)/.test(l) || !l.trim()) return;
    const t = l.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').trim();
    let kind = '';
    if (/^(\(?컨설턴트\s?)?(최종\s?)?결정|^\(컨설턴트 결정\)/.test(t)) kind = 'dec';
    else if (SF.OPEN_RE.test(t) && !SF.OPEN_NOT.test(t)) kind = 'open';
    else if (/결정/.test(t) && !/결정\s?(대기|필요)/.test(t)) kind = 'dec';
    if (kind) out.push({ s, kind, date, t, last: i > lastK || lastK < 0 });
  });
  return out;
}
let mmK = '', mmQ = '', mmMod = '', mmLast = false;
function renderMemos() {
  const all = SCL().flatMap(memoItems);
  const mods = [...new Set(all.map((x) => x.s.module))].sort();
  if (mmMod && !mods.includes(mmMod)) mmMod = '';
  const base = all.filter((x) => (!mmMod || x.s.module === mmMod) && (!mmLast || x.last) && (!mmQ || has(x.t, mmQ) || has(x.s.name, mmQ)));
  const list = base.filter((x) => !mmK || x.kind === mmK).sort((a, b) => b.date.localeCompare(a.date) || a.s.name.localeCompare(b.s.name));
  const nDec = base.filter((x) => x.kind === 'dec').length, nOpen = base.filter((x) => x.kind === 'open').length;
  const nSpec = new Set(all.map((x) => x.s.key)).size;
  $('app').innerHTML = `
  ${toolCrumb('결정 · 미확정 메모')}
  <div class="card dhero" style="--mc:var(--k-logic)"><h1>결정 · 미확정 메모</h1>
    <div class="ov">사양서마다 적은 <b>대화 메모</b>에서 결정한 것과 아직 확인할 것을 모읍니다.<br><span class="muted small">「결정」 · 「미확정」 · 「확인 필요」 · 「대기」 · 「질문」이 나온 줄 · 날짜 = 그 줄이 속한 ## 날짜 · 메모가 아주 길면 처음 · 끝 부분만 색인</span></div>
    <div class="kpis"><div class="kpi click${!mmK ? ' on' : ''}" data-mk=""><div class="v">${nDec + nOpen}</div><div class="l">모든 줄</div></div><div class="kpi click${mmK === 'dec' ? ' on' : ''}" data-mk="dec"><div class="v">${nDec}</div><div class="l">결정</div></div><div class="kpi click${mmK === 'open' ? ' on' : ''}" data-mk="open"><div class="v">${nOpen}</div><div class="l">미확정 · 확인할 것</div></div><div class="kpi"><div class="v">${nSpec}</div><div class="l">메모가 있는 사양서</div></div></div></div>
  <div class="card" style="margin-top:14px"><div class="ch">메모 줄 <span class="muted">${list.length}줄</span><span class="r"><button class="btn sm" id="mmX">엑셀로 받기</button></span></div><div class="cb">
    <div class="filterline"><input id="mmQ" placeholder="목록에서 찾기 — 메모 글 · 화면 이름" value="${esc(mmQ)}">
      <label class="chk1"><input type="checkbox" id="mmLast"${mmLast ? ' checked' : ''}> 사양서마다 마지막 날짜만</label>
      ${mods.length > 1 ? `<span class="seg"><button class="${mmMod ? '' : 'on'}" data-mm="">모든 모듈</button>${mods.map((m) => `<button class="${mmMod === m ? 'on' : ''}" data-mm="${esc(m)}">${esc(m)}</button>`).join('')}</span>` : ''}</div>
    ${list.length ? `<div class="mml">${list.slice(0, 600).map((x) => `<div class="mmr"><span class="mmd">${esc(x.date ? x.date.slice(2) : '—')}</span><span class="chip ${x.kind === 'dec' ? 'ok' : 'warn'}" style="height:20px">${x.kind === 'dec' ? '결정' : '확인'}</span><span class="mms">${specLink(x.s, 'memo')}</span><span class="mmt">${hl(trim(x.t, 400), mmQ ? [mmQ] : [])}</span></div>`).join('')}
      ${list.length > 600 ? '<div class="muted small" style="margin-top:8px">앞 600줄만 보입니다 — 목록에서 찾기 칸으로 좁히거나 엑셀로 받으세요.</div>' : ''}</div>`
      : '<div class="empty" style="padding:24px">해당하는 메모 줄이 없습니다.</div>'}</div></div>`;
  document.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = () => { mmK = b.dataset.mk; renderMemos(); }));
  document.querySelectorAll('[data-mm]').forEach((b) => (b.onclick = () => { mmMod = b.dataset.mm; renderMemos(); }));
  $('mmLast').onchange = (e) => { mmLast = e.target.checked; renderMemos(); };
  $('mmQ').oninput = (e) => { mmQ = e.target.value.trim(); const p = e.target.selectionStart; renderMemos(); const i = $('mmQ'); i.focus(); i.setSelectionRange(p, p); };
  $('mmX').onclick = () => xlsxDownload(`결정메모_${todayTxt()}.xlsx`, ['날짜', '종류', '모듈', '화면 이름', '프로그램ID', '메모'], list.map((x) => [x.date, x.kind === 'dec' ? '결정' : '확인할 것', x.s.module, x.s.name, pidTxt(x.s), x.t]));
}

/* ======================================================================
 * 근거 — 사양서를 왜 만들었나 (회의록 · 교육 보고서 ↔ 사양서)
 * 자료는 프로젝트 폴더의 _근거/ (엔진 SF.evParse · 머리 + 원문). 맞음 · 아님 · 메모 · 직접 추가는 _근거/_연결.json 에 바로 쓴다.
 * 후보 = 자료 줄에 화면 이름 · 프로그램ID · 요구ID · 드문 컬럼 라벨이 나온 사양서(같은 프로젝트 · 최신 판). 「아님」 한 것은 다시 잇지 않는다.
 * 예시 데이터에서는 화면에만 반영한다(파일을 쓰지 않음).
 * ====================================================================== */
const EVK = { dec: '결정', act: '액션', q: '질의', a: '답변', req: '요청', note: '내용' };
const EVC = { dec: 'var(--ok)', act: 'var(--k-svc)', q: 'var(--k-cmb)', a: 'var(--k-logic)', req: 'var(--k-col)', note: 'var(--k-etc)' };
const evKTag = (k) => `<span class="evk" style="--kc:${EVC[k] || 'var(--k-etc)'}">${EVK[k] || '내용'}</span>`;
let EV = { items: [], bySpec: {}, homes: [], srcs: [] };
const evData = () => (IDX && IDX.evidence) || null;
const evNz = (t) => String(t || '').replace(/\(s\)/gi, '').replace(/[\s\-_·.,()[\]{}<>/\\'"“”‘’:;!?~|+=*&^%$#@]/g, '').toLowerCase();
const EV_GEN = /^(비고|순번|선택|합계|수량|금액|단가|품목|품목명|품목코드|규격|단위|일자|날짜|번호|코드|구분|상태|사용여부|등록자|등록일|수정자|수정일|공장|창고|거래처|고객|담당자|부서|조회|저장|삭제|확정|취소|메모|설명)$/;
const evP = (p) => (!DEMO && PMERGE[p]) || p;
/* 근거의 대상(저장할 곳) — 묶음 「g:G」(묶은 프로젝트 사양서 모두) · 낱낱 프로젝트 「r:R」(그 프로젝트 사양서만)
 * 자료 머리 project 에 묶음은 「묶음:G」, 낱낱은 원래 프로젝트 이름 R 로 적는다(묶음 이름과 프로젝트 이름이 같아도 갈린다) */
const EV_GRP = '묶음:';
const evSrcTgt = (x) => { const v = String((x && x.project) || ''); return v.startsWith(EV_GRP) ? 'g:' + v.slice(EV_GRP.length) : 'r:' + v; };
const evTgtPool = (key) => { const v = String(key || '').slice(2); return key && key[0] === 'g' ? L.filter((s) => s.project === v) : L.filter((s) => s.projectRaw === v); };
const evTgtScope = (key) => (key && key[0] === 'g' ? key.slice(2) : evP(String(key || '').slice(2))); // 화면 범위(묶음 이름)와 견줄 때
const evUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const evMD = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '날짜 없음');
const evShort = (x) => { const t = String(x.title || '').replace(/(20\d{2})\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?\.?/g, '').replace(/#\s*\d+/g, '').replace(/(^|[^\d])\d{1,2}\s*\/\s*\d{1,2}(?!\d)/g, '$1').replace(/교육\s*결과\s*보고서|회의록|결과\s*보고서?/g, '').replace(/[()（）[\]]/g, ' ').replace(/\s+/g, ' ').trim(); return t || x.kind || '자료'; };
const isoToday = () => { const t = todayTxt(); return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}`; };
function buildEvidence() {
  const D = evData();
  EV = { items: [], bySpec: {}, homes: D ? D.homes || [] : [], srcs: D ? D.sources || [] : [] };
  if (!D) return;
  D.store = D.store || {}; D.sources = D.sources || []; D.homes = D.homes || [];
  // 사양서마다 찾을 말: 이름(빈칸 · (S) · 기호 뺌) · 팝업이면 끝 이름 · 프로그램ID · 요구ID · 기준 화면 ID · 드문 컬럼 라벨(그 프로젝트에서 3곳 이하)
  const df = {};
  L.forEach((s) => new Set(s.columns.map((c) => evNz(c.label))).forEach((z) => { if (z) { const k = s.project + '\u0001' + z; df[k] = (df[k] || 0) + 1; } }));
  const SM = new Map();
  L.forEach((s) => {
    const nz = [evNz(s.name)]; const tail = s.name.split('_').pop(); if (tail !== s.name && evNz(tail).length >= 4) nz.push(evNz(tail));
    const ids = [s.programId, s.reqId, ...(s.base || [])].filter((x) => x && x !== '미정' && String(x).length >= 5).map((x) => String(x).toUpperCase());
    const labels = [], seen = new Set();
    s.columns.forEach((c) => {
      const z = evNz(c.label);
      if (z.length >= 4 && !seen.has(z) && !EV_GEN.test(String(c.label || '').replace(/\s/g, '')) && df[s.project + '\u0001' + z] <= 3 && !nz.some((n) => n.includes(z))) { seen.add(z); labels.push({ z, t: String(c.label).trim() }); }
    });
    const n0 = nz[0];
    const bg = n0.length >= 5 ? [...new Set([...Array(n0.length - 1)].map((_, i) => n0.slice(i, i + 2)))] : null;
    SM.set(s, { nz: nz.filter((z) => z.length >= 3), ids, labels: labels.slice(0, 40), bg });
  });
  const items = new Map();
  // 1) 자동 후보
  EV.srcs.forEach((x) => {
    x.uid = x.home + '\u0001' + x.id;
    if (x.by === 'ai') return; // AI 결과로 넣은 자료 — AI 가 이은 것만(자동 후보 없음)
    // 자료의 대상(묶음 · 낱낱 프로젝트)의 사양서만 — 대상에 사양서가 없으면 자료가 든 폴더 아래 사양서
    let pool = evTgtPool(evSrcTgt(x));
    if (!pool.length) pool = L.filter((s) => x.home && s.folder && s.folder.startsWith(x.home + '/'));
    (x.lines || []).forEach((ln) => {
      const lz = evNz(ln.t), tz = evNz(ln.topic), up = String(ln.t || '').toUpperCase();
      pool.forEach((s) => {
        const m = SM.get(s); if (!m) return;
        let sc = 0, byName = false; const w = [];
        if (m.nz.some((z) => lz.includes(z))) { sc = 3; byName = true; w.push(s.name); }
        else {
          const ih = m.ids.find((id) => up.includes(id));
          if (ih) { sc = 3; byName = true; w.push(ih); }
          else if (tz && m.nz.some((z) => tz.includes(z))) { sc = 2; byName = true; w.push(s.name + ' (주제)'); }
          else if (m.bg && m.bg.filter((b) => lz.includes(b)).length / m.bg.length >= 0.8) { sc = 1.5; w.push('≈ ' + s.name); }
        }
        let nl = 0; for (const lb of m.labels) { if (lz.includes(lb.z)) { w.push(lb.t); if (++nl >= 2) break; } }
        sc += nl;
        if (sc < 2) return;
        if (!byName && x.mods && x.mods.length && !x.mods.includes(s.module)) return; // 이름 없이 컬럼 말만 걸린 것은 모듈이 같을 때만
        items.set(x.uid + '#' + ln.h + '@' + s.key, { uid: x.uid, home: x.home, src: x, line: ln, spec: s, st: 'cand', auto: true, score: sc, words: w, lkey: x.id + '#' + ln.h + '@' + s.key, memo: '', why: '' });
      });
    });
  });
  // 2) 사람(또는 Claude)이 정한 것 — 맞음 · 아님 · 후보 · 메모 · 직접 추가
  const srcBy = new Map(EV.srcs.map((x) => [x.uid, x]));
  const specOf = (key, n, proj, pool) => { const a = BYKEY[key]; if (a) return BYKEY[a.latest] || a; return n ? (pool || L.filter((o) => o.project === proj)).find((o) => o.name === n) || null : null; };
  Object.entries(D.store).forEach(([home, j]) => {
    if (!j) return;
    const hp = evP((EV.homes.find((h) => h.ref === home) || {}).project || '');
    Object.entries(j.links || {}).forEach(([lk, v]) => {
      if (!v || typeof v !== 'object') return;
      const a = lk.indexOf('#'), b = lk.indexOf('@', a + 1); if (a < 1 || b < 0) return;
      const sid = lk.slice(0, a), h = lk.slice(a + 1, b), skey = lk.slice(b + 1);
      const x = srcBy.get(home + '\u0001' + sid); if (!x) return; // 자료 파일이 없어진 연결
      const sp = specOf(skey, v.n, '', evTgtPool(evSrcTgt(x))); if (!sp) return;
      const ln = (x.lines || []).find((l) => l.h === h) || { h, k: v.k || 'note', t: v.t || '', topic: '', gone: true };
      if (!ln.t) return;
      const k = x.uid + '#' + h + '@' + sp.key, e = items.get(k);
      items.set(k, { uid: x.uid, home, src: x, line: ln, spec: sp, st: v.st === 'ok' || v.st === 'no' ? v.st : 'cand', auto: !!(e && e.auto), score: e ? e.score : 0, words: e ? e.words : [], lkey: lk, memo: v.memo || '', why: v.why || '', by: v.by || '' });
    });
    (j.manual || []).forEach((m) => {
      if (!m || !m.text || !m.id) return;
      const sp = specOf(m.spec, m.n, hp); if (!sp) return;
      const src = { id: 'm', uid: home + '\u0001m' + m.id, home, date: m.date || '', time: m.time || '', kind: '직접', title: m.title || '직접 추가', url: evUrl(m.url), manual: true };
      items.set('m\u0001' + home + '\u0001' + m.id, { uid: src.uid, home, src, line: { h: 'm' + m.id, k: EVK[m.k] ? m.k : 'dec', t: m.text, topic: '' }, spec: sp, st: 'ok', manual: true, mid: m.id, memo: m.memo || '', why: '', score: 0, words: [] });
    });
  });
  EV.items = [...items.values()];
  EV.items.forEach((it, i) => {
    it.n = i;
    it.later = !!(it.src.date && it.spec.confirmedAt && it.src.date > it.spec.confirmedAt);
    (EV.bySpec[it.spec.key] = EV.bySpec[it.spec.key] || []).push(it);
  });
}
const evOf = (s) => (s && EV.bySpec[(BYKEY[s.latest] || s).key]) || [];
const evOkOf = (s) => evOf(s).filter((x) => x.st === 'ok');
const evCandOf = (s) => evOf(s).filter((x) => x.st === 'cand');
const evSrcIn = (x) => !scope || evTgtScope(evSrcTgt(x)) === scope.slice(2).split('/')[0];
const evScopeItems = () => EV.items.filter((x) => inScope(x.spec));
/* 사양서 요약 맨 위 한 줄 — 확인된 근거 중 결정 · 요청 먼저, 그다음 날짜가 이른 것 */
function evWhyHtml(s) {
  const ok = evOkOf(s), cand = evCandOf(s);
  if (!ok.length) return cand.length ? `<div class="evwhy cand"><span class="lab">근거</span><span class="evwt">회의 · 교육 자료에서 찾은 후보 <b>${cand.length}</b>건이 확인을 기다립니다.</span><a onclick="go('${link('s', s.key, 'ev')}')">확인하기 →</a></div>` : '';
  const pr = { dec: 0, req: 1, act: 2, q: 3, a: 4, note: 5 };
  const b = [...ok].sort((p, q) => (pr[p.line.k] ?? 9) - (pr[q.line.k] ?? 9) || (p.src.date || '9').localeCompare(q.src.date || '9'))[0];
  return `<div class="evwhy"><span class="lab">왜 만들었나</span><span class="evwt"><b>${esc(evMD(b.src.date))} ${esc(evShort(b.src))} ${esc(EVK[b.line.k] || '')}</b> — ${esc(trim(b.line.t, 180))}</span><a onclick="go('${link('s', s.key, 'ev')}')">근거 ${ok.length}${cand.length ? ` · 후보 ${cand.length}` : ''} →</a></div>`;
}
function evSrcHead(x, inModal) {
  const u = evUrl(x.url), i = EV.srcs.indexOf(x);
  return `<div class="evsh"><span class="evd">${esc(x.date || '날짜 없음')}</span>${x.time ? `<span class="evt">${esc(x.time)}</span>` : ''}<span class="chip evkind">${esc(x.kind || '자료')}</span><b class="evtt" title="${esc(x.title)}">${esc(x.title)}</b>
    <span class="r">${u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="노션 원문 페이지를 새 탭으로 엽니다">노션 열기</a>` : ''}${!inModal && !x.manual && i >= 0 ? `<button class="btn sm" onclick="evOpenSrc(${i})" title="이 자료에서 읽은 줄 전체">원문</button>` : ''}</span></div>`;
}
function evRow(x, o) {
  const toks = (x.words || []).map((w) => w.replace(/^≈\s*/, '').replace(/\s*\(주제\)$/, '').replace(/\(S\)$/i, '').trim()).filter((w) => w.length >= 2);
  const btn = x.manual ? `<button class="evb" onclick="evMemo(${x.n})">메모</button><button class="evb no" onclick="evDelManual(${x.n})" title="직접 추가한 근거를 지웁니다">지우기</button>`
    : x.st === 'ok' ? `<button class="evb" onclick="evMemo(${x.n})">메모</button><button class="evb" onclick="evMark(${x.n},'undo')" title="맞음을 풀고 후보로 되돌립니다">되돌리기</button>`
    : x.st === 'no' ? `<button class="evb" onclick="evMark(${x.n},'undo')" title="다시 후보로 봅니다">↺ 되살리기</button>`
    : `<button class="evb ok" onclick="evMark(${x.n},'ok')" title="이 사양서의 근거가 맞음 — 바로 저장">✓ 맞음</button><button class="evb no" onclick="evMark(${x.n},'no')" title="이 사양서와 상관없음 — 다시 잇지 않음">✕ 아님</button><button class="evb" onclick="evMemo(${x.n})">메모</button>`;
  const meta = [
    o.spec ? `<span class="evsp">${specLink(x.spec, 'ev')}</span>` : '',
    x.words && x.words.length ? `<span class="evw" title="이 말이 걸려 후보가 되었습니다">걸린 말${x.words.map((w) => `<i>${esc(w)}</i>`).join('')}</span>` : '',
    x.why ? `<span class="evw" title="AI(Claude 등)가 이 사양서에 이은 까닭">${x.by === 'ai' ? 'AI 연결' : 'Claude'}<i>${esc(trim(x.why, 120))}</i></span>` : '',
    x.later ? '<span class="chip stale" title="사양서 확정일보다 뒤의 회의 · 교육 — 고친 근거일 수 있습니다">확정 뒤</span>' : '',
    x.line.gone ? '<span class="chip warn" title="원문에서 이 줄이 바뀌었거나 빠졌습니다 — 확인할 때 적어 둔 글을 보입니다">원문에 없음</span>' : '',
  ].join('');
  return `<div class="evr ${x.st}">${evKTag(x.line.k)}<div class="evx"><div class="evtx">${x.line.topic ? `<span class="evtp">${esc(trim(x.line.topic, 40))} ›</span> ` : ''}${hl(x.line.t, toks)}</div>
    ${meta ? `<div class="evm">${meta}</div>` : ''}${x.memo ? `<div class="evmemo"><b>메모</b> ${esc(x.memo)}</div>` : ''}</div><div class="eva">${btn}</div></div>`;
}
function evGroups(list, o) {
  const g = new Map();
  list.forEach((x) => { const k = x.src.uid || x.uid; if (!g.has(k)) g.set(k, { src: x.src, list: [] }); g.get(k).list.push(x); });
  const by = (a, b) => (o.desc ? (b.src.date || '').localeCompare(a.src.date || '') : (a.src.date || '9').localeCompare(b.src.date || '9')) || String(a.src.title).localeCompare(String(b.src.title));
  return [...g.values()].sort(by).map(({ src, list: l }) => `<div class="evg">${evSrcHead(src)}${l.map((x) => evRow(x, o)).join('')}</div>`).join('');
}
let evShowNo = false;
function tabEv(s) {
  const all = evOf(s), ok = all.filter((x) => x.st === 'ok'), cand = all.filter((x) => x.st === 'cand'), no = all.filter((x) => x.st === 'no');
  const nSrc = EV.srcs.length, noIdx = !evData();
  $('tb').innerHTML = `
    <div class="evbar"><span class="muted small">회의록 · 교육 보고서에서 이 사양서를 만든 까닭을 잇습니다.<br>맞음 · 아님 · 메모 · 직접 추가는 프로젝트 폴더 <code>_근거</code> 에 바로 저장됩니다${DEMO ? ' (예시 데이터는 화면에만)' : ''}.</span>
      <span class="r"><button class="btn sm pri" onclick="evAdd(${esc(JSON.stringify(s.key))})">+ 직접 추가</button><button class="btn sm" onclick="go('#/ai/ev')">AI 로 정리</button><button class="btn sm" onclick="go('#/settings/ev')">근거 자료 넣기</button><button class="btn sm" onclick="go('#/evidence')">근거 확인 전체</button></span></div>
    ${noIdx ? '<div class="empty" style="padding:22px">근거 기능을 쓰려면 동기화를 한 번 해 주세요.</div>' : ''}
    ${ok.length ? `<div class="sec">확인된 근거 ${ok.length}</div>${evGroups(ok, {})}` : ''}
    ${cand.length ? `<div class="sec">후보 ${cand.length} <span class="muted small" style="font-weight:500">— 맞으면 ✓ 맞음 · 아니면 ✕ 아님 (아님은 다시 잇지 않음)</span></div>${evGroups(cand, {})}` : ''}
    ${!noIdx && !ok.length && !cand.length ? `<div class="empty" style="padding:22px">${nSrc ? '이 사양서에 이어진 회의 · 교육 근거가 아직 없습니다.<br><span class="small">자료에 화면 이름이 나오지 않으면 후보로 못 찾습니다 — 「+ 직접 추가」로 넣으세요.</span>' : '아직 넣은 근거 자료가 없습니다.<br><span class="small">노션에서 회의록 · 교육 보고서를 내보내 「근거 자료 넣기」에 끌어다 놓으세요.<br>말로 정한 것은 「+ 직접 추가」.</span>'}</div>` : ''}
    ${no.length ? `<details class="evno"${evShowNo ? ' open' : ''}><summary>아님으로 뺀 것 ${no.length}</summary>${evGroups(no, {})}</details>` : ''}`;
  const d = document.querySelector('.evno'); if (d) d.ontoggle = () => (evShowNo = d.open);
}
/* 근거 확인 — 범위 안 모든 후보 · 확인됨 · 아님 */
let evF = 'cand', evQ = '';
window.evGo = (f) => { evF = f || ''; evQ = ''; go('#/evidence'); };
function renderEvidence() {
  const all = evScopeItems();
  const n = { cand: 0, ok: 0, no: 0 }; all.forEach((x) => n[x.st]++);
  const srcs = EV.srcs.filter(evSrcIn);
  const list = all.filter((x) => (!evF || x.st === evF) && (!evQ || has(x.line.t, evQ) || has(x.spec.name, evQ) || has(x.src.title, evQ) || has(x.memo, evQ)));
  const lab = { cand: '확인 대기 후보', ok: '확인된 근거', no: '아님으로 뺀 것', '': '모든 연결' }[evF];
  const kp = (k, v, l) => `<div class="kpi click${evF === k ? ' on' : ''}" data-ef="${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  $('app').innerHTML = `
  ${toolCrumb('근거 확인')}
  <div class="card dhero" style="--mc:var(--k-tbl)"><h1>근거 확인</h1>
    <div class="ov">회의록 · 교육 보고서의 줄과 사양서를 잇습니다.<br>후보를 보고 <b>✓ 맞음</b> · <b>✕ 아님</b>을 누르면 바로 저장됩니다.<br><span class="muted small">후보 = 자료 줄에 화면 이름 · 프로그램ID · 요구ID · 드문 컬럼 라벨이 나온 사양서(같은 프로젝트 · 최신 판) · 아님은 다시 잇지 않음 · 저장 = 프로젝트 폴더 _근거/_연결.json${DEMO ? ' · 예시 데이터는 화면에만' : ''}</span></div>
    <div class="acts"><button class="btn pri" onclick="go('#/ai/ev')">AI 로 정리</button><button class="btn" onclick="go('#/settings/ev')">근거 자료 넣기</button></div>
    <div class="kpis">${kp('cand', n.cand, '확인 대기 후보')}${kp('ok', n.ok, '확인됨')}${kp('no', n.no, '아님')}${kp('', all.length, '모두')}<div class="kpi"><div class="v">${srcs.length}</div><div class="l">넣은 자료</div></div></div></div>
  <div class="card" style="margin-top:14px"><div class="ch">${lab} <span class="muted">${list.length}줄</span><span class="r"><button class="btn sm" id="evX"${list.length ? '' : ' disabled'}>엑셀로 받기</button></span></div><div class="cb">
    <div class="filterline"><input id="evQ" placeholder="목록에서 찾기 — 자료 글 · 화면 이름 · 회의 제목 · 메모" value="${esc(evQ)}"></div>
    ${list.length ? evGroups(list.slice(0, 500), { spec: true, desc: true }) + (list.length > 500 ? '<div class="muted small" style="margin-top:8px">앞 500줄만 보입니다 — 목록에서 찾기 칸으로 좁히거나 엑셀로 받으세요.</div>' : '')
      : `<div class="empty" style="padding:24px">${!evData() ? '근거 기능을 쓰려면 동기화를 한 번 해 주세요.' : !srcs.length ? '아직 넣은 근거 자료가 없습니다.<br><span class="small">「근거 자료 넣기」에서 노션 회의록 · 교육 보고서를 끌어다 놓으세요.</span>' : evF === 'cand' ? '확인할 후보가 없습니다.' : '해당하는 줄이 없습니다.'}</div>`}</div></div>
  ${srcs.length ? `<div class="card" style="margin-top:14px"><div class="ch">넣은 자료 <span class="muted">${srcs.length}건 · ${esc(scopeLabel())}</span></div><div class="cb">${evSrcList(srcs)}</div></div>` : ''}`;
  document.querySelectorAll('[data-ef]').forEach((b) => (b.onclick = () => { evF = b.dataset.ef; renderEvidence(); }));
  $('evQ').oninput = (e) => { evQ = e.target.value.trim(); const p = e.target.selectionStart; renderEvidence(); const i = $('evQ'); i.focus(); i.setSelectionRange(p, p); };
  $('evX').onclick = () => xlsxDownload(`근거_${todayTxt()}.xlsx`, ['자료 날짜', '시간', '자료 종류', '자료 제목', '줄 종류', '글', '모듈', '화면 이름', '프로그램ID', '상태', '메모', '노션'],
    list.map((x) => [x.src.date, x.src.time, x.src.kind, x.src.title, EVK[x.line.k] || '', x.line.t, x.spec.module, x.spec.name, pidTxt(x.spec), { ok: '확인됨', no: '아님', cand: '후보' }[x.st], x.memo, evUrl(x.src.url)]));
}
/* 넣은 자료 목록 (최근 순) */
function evSrcList(srcs) {
  const cnt = (x, st) => EV.items.filter((it) => it.src === x && it.st === st).length;
  return `<div class="evsrcl">${[...srcs].sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(a.title).localeCompare(String(b.title))).map((x) => {
    const n = x.n || {};
    const i = EV.srcs.indexOf(x);
    return `<div class="evsi"><span class="evd">${esc(x.date || '날짜 없음')}</span><span class="chip evkind">${esc(x.kind || '자료')}</span><a class="evtt" onclick="evOpenSrc(${i})" title="읽은 줄 전체 보기">${esc(x.title)}</a>
      ${x.isList ? `<span class="chip warn" title="하위 페이지 링크 ${x.pageLinks || 0}개만 있는 목록 페이지입니다 — 회의 · 교육 내용이 없어 후보를 찾지 못합니다. 휴지통으로 지우고, 노션에서 「하위 페이지 포함」을 켜고 다시 내보내 넣으세요.">목록 페이지 · 내용 없음</span>` : !(x.lines || []).length ? '<span class="chip warn" title="결정 · 액션 · 질의 · 내용 줄을 하나도 읽지 못했습니다">읽은 줄 없음</span>' : ''}
      <span class="evc">결정 ${n.dec || 0} · 액션 ${n.act || 0} · 질의 ${n.q || 0}</span><span class="evc2">확인 ${cnt(x, 'ok')} · 후보 ${cnt(x, 'cand')}</span>${evUrl(x.url) ? `<a class="small" href="${esc(evUrl(x.url))}" target="_blank" rel="noopener noreferrer">노션</a>` : ''}<button class="evdel" type="button" onclick="evDelSrc(${i})" title="이 자료 지우기 — 원문 파일과 이 자료에서 이은 근거를 지웁니다" aria-label="${esc(x.title)} 지우기"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`;
  }).join('')}</div>`;
}
/* 넣은 자료 지우기 — 원문 파일(_근거/원문/…) + 이 자료에서 이은 맞음 · 아님 · 메모(_연결.json) */
window.evDelSrc = async (i) => {
  const x = EV.srcs[i], D = evData(); if (!x || !D) return;
  const pre = x.id + '#';
  const lk = Object.entries((D.store[x.home] || {}).links || {}).filter(([k]) => k.startsWith(pre));
  const nOk = lk.filter(([, v]) => v.st === 'ok').length, nNo = lk.filter(([, v]) => v.st === 'no').length, nMemo = lk.filter(([, v]) => v.memo).length;
  const also = lk.length ? `\n\n이 자료에서 이은 것도 함께 지웁니다 — 맞음 ${nOk} · 아님 ${nNo} · 메모 ${nMemo}` : '';
  if (!confirm(`넣은 자료를 지울까요?\n\n${x.date || '날짜 없음'} · ${x.title}\n${DEMO ? '(예시 — 화면에서만 지웁니다)' : `파일: ${x.path || ''}\n\n이 PC 에서 파일을 바로 지웁니다(휴지통에 남지 않음 · 되돌릴 수 없음).`}${also}`)) return;
  try {
    if (!DEMO && x.path) await SF.evDeleteSource(x.home, x.path);
    if (lk.length) await evStore(x.home, (j) => { Object.keys(j.links).forEach((k) => { if (k.startsWith(pre)) delete j.links[k]; }); });
    for (let k = D.sources.length - 1; k >= 0; k--) if (D.sources[k].home === x.home && D.sources[k].id === x.id) D.sources.splice(k, 1);
    const h = D.homes.find((o) => o.ref === x.home); if (h) h.n = D.sources.filter((o) => o.home === x.home).length;
    evPersist(); evRedraw('자료를 지웠습니다');
  } catch (e) { toast(e.message || String(e)); }
};
/* 저장할 곳(대상) 근거 초기화 — 그 대상으로 넣은 자료(원문 파일) + 그 자료에서 이은 맞음 · 아님 · 메모 + 그 대상 사양서에 직접 추가한 근거를 지운다.
 * 묶음과 낱낱 프로젝트는 따로 — 묶음을 초기화해도 낱낱 프로젝트로 넣은 자료는 그대로(반대도 같음). 사양서 · 목업 · 대화메모는 그대로 */
function evResetPlan(t) {
  const D = evData(); if (!D || !t) return null;
  const srcs = D.sources.filter((x) => evSrcTgt(x) === t.key);
  const pool = new Set(t.pool.map((s) => s.key)), refs = new Set([...t.homes.map((h) => h.ref), ...srcs.map((x) => x.home)]);
  const plan = { srcs, links: {}, manual: {}, ok: 0, no: 0, memo: 0, nManual: 0 };
  refs.forEach((ref) => {
    const j = (D.store && D.store[ref]) || {}, pre = srcs.filter((x) => x.home === ref).map((x) => x.id + '#');
    const lk = Object.keys(j.links || {}).filter((k) => pre.some((p) => k.startsWith(p)));
    const mn = (j.manual || []).filter((m) => { const a = BYKEY[m.spec]; const s = a ? BYKEY[a.latest] || a : null; return s && pool.has(s.key); }).map((m) => m.id);
    if (lk.length) plan.links[ref] = lk; if (mn.length) plan.manual[ref] = mn;
    lk.forEach((k) => { const v = j.links[k] || {}; if (v.st === 'ok') plan.ok++; if (v.st === 'no') plan.no++; if (v.memo) plan.memo++; });
    plan.nManual += mn.length;
  });
  plan.any = srcs.length + Object.keys(plan.links).length + plan.nManual > 0;
  return plan;
}
window.evResetTgt = async () => {
  const D = evData(), t = evPickTgt(); if (!D || !t) return;
  const pl = evResetPlan(t); if (!pl || !pl.any) return toast('지울 근거가 없습니다');
  const refs = [...new Set([...pl.srcs.map((x) => x.home), ...Object.keys(pl.links), ...Object.keys(pl.manual)])];
  const note = t.key[0] === 'g' ? `묶음 전체(${t.members.map(pName).join(' · ')})로 넣은 근거만 지웁니다 — 각 프로젝트로 따로 넣은 근거는 그대로입니다.` : t.group ? `이 프로젝트로 넣은 근거만 지웁니다 — 묶음 「${pName(t.group)}」 전체로 넣은 근거는 그대로입니다.` : '';
  if (!confirm(`「${t.title}」 근거를 모두 초기화할까요?${note ? '\n' + note : ''}

· 넣은 자료 ${pl.srcs.length}건
· 그 자료에서 이은 근거 — 맞음 ${pl.ok} · 아님 ${pl.no} · 메모 ${pl.memo}
· 이 범위 사양서에 직접 추가한 근거 ${pl.nManual}건
· 폴더: ${refs.map((r) => evHomeTxt(EV.homes.find((h) => h.ref === r))).join(' / ')}

${DEMO ? '(예시 — 화면에서만 지웁니다)' : '이 PC 에서 원문 파일과 연결을 바로 지웁니다(휴지통에 남지 않음 · 되돌릴 수 없음).'}
사양서 · 목업 · 대화메모는 건드리지 않습니다.`)) return;
  let bad = 0;
  try {
    for (const x of pl.srcs) { if (!DEMO && x.path) { try { await SF.evDeleteSource(x.home, x.path); } catch (e) { bad++; console.warn(e); } } }
    for (const ref of refs) {
      const lk = new Set(pl.links[ref] || []), mn = new Set(pl.manual[ref] || []);
      if (lk.size || mn.size) await evStore(ref, (j) => { lk.forEach((k) => delete j.links[k]); j.manual = j.manual.filter((m) => !mn.has(m.id)); });
    }
    const gone = new Set(pl.srcs);
    for (let k = D.sources.length - 1; k >= 0; k--) if (gone.has(D.sources[k])) D.sources.splice(k, 1);
    D.homes.forEach((h) => { h.n = D.sources.filter((o) => o.home === h.ref).length; });
    EVP = []; evPersist(); evRedraw(`「${t.title}」 근거를 초기화했습니다 — 자료 ${pl.srcs.length}건${bad ? ` · 지우지 못한 파일 ${bad}건(다시 동기화해 확인)` : ''}`);
  } catch (e) { toast(e.message || String(e)); }
};
/* 자료 한 편 — 읽은 줄 전체 · 이어진 사양서 */
window.evOpenSrc = (i) => {
  const x = EV.srcs[i]; if (!x) return;
  let tp = null;
  const rows = (x.lines || []).map((l) => {
    const head = l.topic && l.topic !== tp ? `<div class="evtph">${esc(l.topic)}</div>` : ''; tp = l.topic;
    const ln = EV.items.filter((it) => it.src === x && it.line.h === l.h && it.st !== 'no');
    return `${head}<div class="evsl${ln.some((it) => it.st === 'ok') ? ' on' : ''}">${evKTag(l.k)}<span class="t">${esc(l.t)}</span>${ln.length ? `<span class="evsls">${ln.map((it) => `<a class="${it.st}" onclick="closeModal();go('${link('s', it.spec.key, 'ev')}')" title="${it.st === 'ok' ? '확인된 근거' : '후보 — 눌러서 확인'}">${esc(it.spec.name)}${it.st === 'cand' ? ' · 후보' : ''}</a>`).join('')}</span>` : ''}</div>`;
  }).join('');
  const meta = [x.people ? `<div><b>참석 · 강사</b> ${esc(x.people)}</div>` : '', x.modules ? `<div><b>모듈</b> ${esc(x.modules)}</div>` : '', x.summary ? `<div><b>요약</b> ${esc(x.summary)}</div>` : ''].join('');
  openModal(x.title, `<div class="evsrc">${evSrcHead(x, true)}${meta ? `<div class="evmeta">${meta}</div>` : ''}<div class="muted small" style="margin:8px 0">읽은 줄 ${(x.lines || []).length} · 결정 ${(x.n || {}).dec || 0} · 액션 ${(x.n || {}).act || 0} · 질의 ${(x.n || {}).q || 0} — 사이트는 요약하지 않고 줄을 그대로 보입니다</div>${rows || '<div class="empty">읽은 줄이 없습니다.</div>'}</div>`,
    !DEMO && x.path ? `<button class="btn" onclick="openFile(${esc(JSON.stringify(x.path))})">원문 파일</button><button class="btn" onclick="copyPath(${esc(JSON.stringify(x.path))})">경로 복사</button>` : '');
};
/* 저장 — 예시 데이터는 화면에만 · 아니면 _연결.json 을 다시 읽어 고친 뒤 쓴다 */
let evSaveT = 0;
function evPersist() { if (DEMO || !IDX) return; clearTimeout(evSaveT); const ix = IDX; evSaveT = setTimeout(() => SF.set('evpatch', { builtAt: ix.builtAt, evidence: ix.evidence }), 400); }
function evRedraw(msg) {
  const y = window.scrollY; buildEvidence();
  Promise.resolve(render()).then(() => window.scrollTo(0, y));
  if (msg) toast(msg + (DEMO ? ' (예시 — 화면에만)' : ''));
}
async function evStore(home, fn) {
  const D = evData(); if (!D) throw new Error('근거 기능을 쓰려면 동기화를 한 번 해 주세요');
  if (DEMO) { D.store[home] = D.store[home] || { version: 1, links: {}, manual: [] }; fn(D.store[home]); return; }
  const j = await SF.evUpdateLinks(home, fn);
  D.store[home] = j;
  const h = D.homes.find((x) => x.ref === home); if (h) h.has = true;
  evPersist();
}
window.evMark = async (n, st) => {
  const x = EV.items[n]; if (!x || x.manual) return;
  try {
    await evStore(x.home, (j) => {
      const l = { ...(j.links[x.lkey] || {}) };
      if (st === 'undo') {
        delete l.st; if (l.why) l.st = 'cand';
        if (!l.memo && !l.why) { delete j.links[x.lkey]; return; }
      } else Object.assign(l, { st, t: x.line.t, k: x.line.k, n: x.spec.name, at: isoToday() });
      j.links[x.lkey] = l;
    });
    evRedraw(st === 'ok' ? '근거로 이었습니다' : st === 'no' ? '아님 — 다시 잇지 않습니다' : '후보로 되돌렸습니다');
  } catch (e) { toast(e.message || String(e)); }
};
window.evMemo = (n) => {
  const x = EV.items[n]; if (!x) return;
  openModal('근거 메모', `<div class="evform"><div class="muted small">${esc(x.src.date || '')} ${esc(x.src.title)} → ${esc(x.spec.name)}</div><div class="evq">${esc(trim(x.line.t, 240))}</div>
    <textarea id="evMemoT" rows="4" placeholder="이 근거에 붙일 메모 — 예) 7/22 통화로 다시 확인함">${esc(x.memo || '')}</textarea>
    <div class="acts"><button class="btn pri" id="evMemoS">저장</button><button class="btn ghost" onclick="closeModal()">닫기</button></div></div>`);
  $('modal').classList.add('sm'); $('evMemoT').focus();
  $('evMemoS').onclick = async () => {
    const v = $('evMemoT').value.trim();
    try {
      await evStore(x.home, (j) => {
        if (x.manual) { const m = j.manual.find((o) => o.id === x.mid); if (m) m.memo = v; return; }
        const l = { ...(j.links[x.lkey] || {}) };
        if (v) l.memo = v; else delete l.memo;
        Object.assign(l, { t: x.line.t, k: x.line.k, n: x.spec.name });
        if (!l.st && !l.memo && !l.why) delete j.links[x.lkey]; else j.links[x.lkey] = l;
      });
      closeModal(); evRedraw(v ? '메모를 저장했습니다' : '메모를 지웠습니다');
    } catch (e) { toast(e.message || String(e)); }
  };
};
/* 근거를 둘 자리 — 사양서 폴더를 품은 가장 가까운 자리(작업공간 · 수기 폴더 묶음) → 같은 프로젝트의 자리 */
function evHomeFor(s) {
  // 자료가 이미 있는 프로젝트(묶음) 자리가 있으면 거기 — 근거를 한 폴더에 모은다
  const ph = evProjHomes(s.project); if (ph.length && ph[0].n) return ph[0];
  const hs = EV.homes.filter((h) => s.folder && s.folder.startsWith(h.ref + '/')).sort((a, b) => b.ref.length - a.ref.length);
  return hs[0] || EV.homes.find((h) => evP(h.project) === s.project && h.kind !== 'root') || EV.homes.find((h) => evP(h.project) === s.project) || null;
}
const evHomeTxt = (h) => (h ? `${h.rootName || ''}${h.rel ? '/' + h.rel : ''}/${SF.EV_DIR}` : '');
window.evAdd = (key) => {
  const s = progOfKey(key); if (!s) return;
  if (!evData()) return toast('근거 기능을 쓰려면 동기화를 한 번 해 주세요');
  const home = evHomeFor(s); if (!home) return toast('근거를 저장할 폴더를 찾지 못했습니다 — 동기화를 한 번 해 주세요');
  openModal('근거 직접 추가', `<div class="evform"><div class="muted small">「${esc(s.name)}」 — 회의록에 없는 말 · 통화 · 구두로 정한 것을 남깁니다.<br>저장할 곳: <code>${esc(evHomeTxt(home))}/${esc(SF.EV_LINKS)}</code>${DEMO ? ' (예시 — 화면에만)' : ''}</div>
    <div class="evf2"><label>날짜<input type="date" id="evaD" value="${isoToday()}"></label><label>시간 (선택)<input id="evaT" placeholder="예) 14:00~15:00"></label>
      <label>종류<select id="evaK">${['dec', 'req', 'q', 'act', 'note'].map((k) => `<option value="${k}">${EVK[k]}</option>`).join('')}</select></label></div>
    <label>어디서 (선택)<input id="evaW" placeholder="예) 영업팀 통화 · 구두 결정 · 7/22 주간회의"></label>
    <label>내용<textarea id="evaX" rows="3" placeholder="예) 납기변경일은 마지막 변경 1건만 보이기로 함"></textarea></label>
    <label>메모 (선택)<input id="evaM" placeholder="예) 김OO 팀장 확인"></label>
    <label>노션 주소 (선택)<input id="evaU" placeholder="https://www.notion.so/…"></label>
    <div class="acts"><button class="btn pri" id="evaS">추가</button><button class="btn ghost" onclick="closeModal()">닫기</button></div></div>`);
  $('modal').classList.add('sm'); $('evaX').focus();
  $('evaS').onclick = async () => {
    const text = $('evaX').value.trim(); if (!text) { toast('내용을 적어 주세요'); $('evaX').focus(); return; }
    const m = { id: 'm' + Date.now().toString(36), spec: s.key, n: s.name, date: $('evaD').value || '', time: $('evaT').value.trim(), title: $('evaW').value.trim(), k: $('evaK').value, text, memo: $('evaM').value.trim(), url: evUrl($('evaU').value), at: isoToday() };
    try { await evStore(home.ref, (j) => { j.manual.push(m); }); closeModal(); evRedraw('근거를 추가했습니다'); }
    catch (e) { toast(e.message || String(e)); }
  };
};
window.evDelManual = async (n) => {
  const x = EV.items[n]; if (!x || !x.manual) return;
  if (!confirm(`직접 추가한 근거를 지울까요?\n\n${trim(x.line.t, 120)}`)) return;
  try { await evStore(x.home, (j) => { j.manual = j.manual.filter((o) => o.id !== x.mid); }); evRedraw('지웠습니다'); }
  catch (e) { toast(e.message || String(e)); }
};
/* ======================================================================
 * 테이블 사전 — AI 정리로 넣은 테이블 · 컬럼 정보
 * 파일 = 프로젝트 자리의 _테이블/테이블사전.json (+ 붙여 넣은 원문 _테이블/원문/) · 동기화 때 IDX.tdict.stores[자리] 로 읽는다.
 * 보일 때는 고객 프로젝트(묶음이면 묶음)마다 합친다. 사양서 파일은 고치지 않는다.
 * 같은 테이블을 다시 넣으면 빈 칸이 아닌 값만 바꾼다(결과에 없는 컬럼은 지우지 않음).
 * ====================================================================== */
let TD = { byP: {}, all: {}, std: {}, eff: {}, last: '' }, TD_RAW = {};
const tdData = () => (IDX && IDX.tdict) || null;
const TD_TF = ['name', 'module', 'kind', 'desc', 'src']; // 테이블 머리 칸
const TD_CF = ['name', 'type', 'req', 'ref', 'desc']; // 컬럼 칸
const TD_FW = { name: '이름', module: '모듈', kind: '구분', desc: '설명', src: '출처', keys: '키', type: '타입', req: '필수', ref: '코드·참조', rel: '관계' };
const tdUp = (x) => String(x || '').trim().toUpperCase();
const tdNz = (x) => String(x || '').replace(/\s/g, '').toLowerCase();
const tdRelK = (r) => `${r.dir === 'in' ? 'in' : 'out'}|${tdUp(r.to)}|${tdUp(r.on)}`;
/* 사전 하나(book)에 테이블 하나를 합친다 — 빈 칸이 아닌 값만 덮는다 */
function tdMerge(book, t) {
  const o = book[t.id] || (book[t.id] = { id: t.id, cols: {}, order: [], rels: [], keys: [] });
  TD_TF.concat('at').forEach((f) => { if (t[f]) o[f] = t[f]; });
  if (t.keys && t.keys.length) o.keys = [...t.keys];
  (t.order && t.order.length ? t.order : Object.keys(t.cols || {})).forEach((cid) => {
    const c = (t.cols || {})[cid]; if (!c) return;
    const x = o.cols[cid] || (o.cols[cid] = { id: cid });
    TD_CF.forEach((f) => { if (c[f]) x[f] = c[f]; });
    if (!o.order.includes(cid)) o.order.push(cid);
  });
  (t.rels || []).forEach((r) => { if (r && r.to && !o.rels.some((y) => tdRelK(y) === tdRelK(r))) o.rels.push({ ...r }); });
  return o;
}
const tdStoreAt = (j) => String(((j && j.history) || [])[0] ? j.history[0].at || '' : '');
function buildTdict() {
  TD = { byP: {}, all: {}, std: {}, eff: {}, last: '', stdLast: '' };
  const D = tdData(), homes = (evData() && evData().homes) || [];
  if (D) {
    D.stores = D.stores || {};
    // 오래된 자리부터 합친다 — 같은 칸은 나중에 넣은 값이 이긴다
    Object.entries(D.stores).map(([ref, j]) => ({ ref, j, at: tdStoreAt(j) })).sort((a, b) => a.at.localeCompare(b.at)).forEach(({ ref, j, at }) => {
      if (ref.startsWith(TD_STD)) { Object.values((j && j.tables) || {}).forEach((t) => tdMerge(TD.std, t)); if (at > TD.stdLast) TD.stdLast = at; return; }
      const h = homes.find((x) => x.ref === ref), p = h ? evP(h.project) : '';
      const bp = TD.byP[p] || (TD.byP[p] = {});
      Object.values((j && j.tables) || {}).forEach((t) => { tdMerge(bp, t); tdMerge(TD.all, t); });
      if (at > TD.last) TD.last = at;
    });
  }
  S.forEach((s) => delete s._xt); // 검색 글에 사전 이름이 들어가므로 다시 만든다
}
/* 사전 고르기 — p 를 주면 그 프로젝트(묶음) · 안 주면 지금 범위(전체 프로젝트면 모두 합친 것) */
/* ---- 표준 · 사이트 테이블 사전 ----
 * 표준 = 솔루션 표준 테이블 정보(연결한 폴더 맨 위 _테이블/표준테이블사전.json) · 모든 프로젝트가 같이 쓴다 · stores['std:<자리>']
 * 사이트 = 고객 프로젝트마다 넣은 테이블 정보(_테이블/테이블사전.json) · 표준에서 추가 · 변경한 테이블 · 컬럼
 * 보기(TDM.m): auto = 사이트에 넣은 테이블은 사이트 정보 · 없으면 표준(기본) · std = 표준만 · site = 사이트만 · merge = 둘을 합침(겹치는 칸은 TDM.p 쪽)
 * 화면 · 검색 · 영향도 · 일관성 검사 · 관계도는 모두 tdBook() 으로 읽는다 — 보기를 바꾸면 한꺼번에 바뀐다. 원본 사전은 고치지 않는다. */
const TD_STD = 'std:';
const TDM_M = { auto: '자동', std: '표준', site: '사이트', merge: '병합' };
const TDM_TIP = { auto: '사이트 정보를 넣은 테이블은 사이트 정보 · 넣지 않은 테이블은 표준 정보', std: '표준 테이블 정보만 봅니다', site: '이 프로젝트에 넣은 사이트 테이블 정보만 봅니다', merge: '표준과 사이트를 합쳐 봅니다 — 둘 다 값이 있는 칸은 고른 쪽 값을 보입니다' };
let TDM = (() => { try { const o = JSON.parse(ls.get('sf.tdmode') || '{}'); return { m: TDM_M[o.m] ? o.m : 'auto', p: o.p === 'std' ? 'std' : 'site' }; } catch (e) { return { m: 'auto', p: 'site' }; } })();
const tdHasStd = () => !!(TD.std && Object.keys(TD.std).length);
const tdNv = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();
/* 컬럼 출처 — a = 사이트 컬럼 · b = 표준 컬럼 */
function tdColO(a, b) {
  if (a && !b) return { o: 'site' };
  if (b && !a) return { o: 'std' };
  const df = TD_CF.filter((f) => a[f] && b[f] && tdNv(a[f]) !== tdNv(b[f]));
  return df.length ? { o: 'chg', df } : { o: 'same' };
}
/* 보이는 테이블 하나 — a = 사이트 · b = 표준 */
function tdEffOne(a, b) {
  const m = TDM.m;
  const src = m === 'std' ? (b ? 'std' : '') : m === 'site' ? (a ? 'site' : '') : m === 'auto' ? (a ? 'site' : 'std') : (a && b ? 'merge' : a ? 'site' : 'std');
  if (!src) return null;
  const first = src === 'merge' ? (TDM.p === 'std' ? b : a) : src === 'site' ? a : b;
  const second = src === 'merge' ? (first === a ? b : a) : null;
  const o = { id: first.id, cols: {}, order: [], rels: [], keys: [] };
  TD_TF.concat('at', 'by').forEach((f) => { const v = first[f] || (second && second[f]); if (v) o[f] = v; });
  o.keys = [...((first.keys && first.keys.length ? first.keys : second && second.keys) || [])];
  const order = [...(first.order || [])];
  if (second) (second.order || []).forEach((c) => { if (!order.includes(c)) order.push(c); });
  order.forEach((cid) => {
    const x = (first.cols || {})[cid], y = second ? (second.cols || {})[cid] : null;
    if (!x && !y) return;
    const c = { id: cid };
    TD_CF.forEach((f) => { const v = (x && x[f]) || (y && y[f]); if (v) c[f] = v; });
    const sa = a && a.cols ? a.cols[cid] : null, sb = b && b.cols ? b.cols[cid] : null, og = tdColO(sa, sb);
    c._o = og.o === 'site' && !b ? 'siteT' : og.o;
    if (og.df) { c._df = og.df; c._s = sa; c._b = sb; }
    o.cols[cid] = c; o.order.push(cid);
  });
  [...(first.rels || []), ...((second && second.rels) || [])].forEach((r) => { if (r && r.to && !o.rels.some((y) => tdRelK(y) === tdRelK(r))) o.rels.push({ ...r }); });
  o._o = a && b ? 'both' : a ? 'site' : 'std';
  o._v = src;
  o._hd = a && b ? ['name', 'module', 'kind', 'desc'].filter((f) => a[f] && b[f] && tdNv(a[f]) !== tdNv(b[f])) : [];
  o._a = a || null; o._b = b || null;
  o._nStd = b ? (b.order || []).filter((c) => !o.cols[c]).length : 0;   // 표준에 있지만 지금 안 보이는 컬럼
  o._nSite = a ? (a.order || []).filter((c) => !o.cols[c]).length : 0; // 사이트에 있지만 지금 안 보이는 컬럼
  return o;
}
const tdSite = (p) => (p == null ? TD.all : TD.byP[p] || {});
/* 사전 고르기 — p 를 주면 그 프로젝트(묶음) · 안 주면 지금 범위(전체 프로젝트면 모든 사이트를 합친 것) · 표준과 보기(TDM)를 얹은 결과 */
function tdBook(p) {
  if (p === undefined) p = scope && scope[0] === 'p' ? scope.slice(2) : null;
  if (!TD.eff) TD.eff = {};
  const k = p == null ? '\u0001' : 'p:' + p;
  if (TD.eff[k]) return TD.eff[k];
  const site = tdSite(p), std = TD.std || {}, out = {};
  new Set([...Object.keys(site), ...Object.keys(std)]).forEach((id) => { const t = tdEffOne(site[id], std[id]); if (t) out[id] = t; });
  return (TD.eff[k] = out);
}
window.tdSetMode = (m, p) => {
  if (m && TDM_M[m]) TDM.m = m;
  if (p === 'std' || p === 'site') TDM.p = p;
  ls.set('sf.tdmode', JSON.stringify(TDM));
  TD.eff = {}; S.forEach((s) => delete s._xt);
  const y = window.scrollY; render(); window.scrollTo(0, y);
};
/* 보기 고르기 — 표준 사전이 있을 때만 보인다 */
function tdModeHtml() {
  if (!tdHasStd()) return '';
  return `<div class="tdmode"><span class="lab" title="표준 = 솔루션 표준 테이블 정보&#10;사이트 = 이 프로젝트에 넣은 테이블 정보">테이블 정보 보기</span>${segHtml('tdm', TDM.m, Object.entries(TDM_M).map(([k, l]) => [k, l, TDM_TIP[k]]))}${TDM.m === 'merge' ? `<span class="lab">겹치는 칸</span>${segHtml('tdp', TDM.p, [['site', '사이트 먼저', '표준과 사이트 둘 다 값이 있으면 사이트 값'], ['std', '표준 먼저', '표준과 사이트 둘 다 값이 있으면 표준 값']])}` : ''}<span class="muted small">${esc(TDM_TIP[TDM.m])}</span></div>`;
}
function bindTdMode(root) {
  (root || document).querySelectorAll('.tdmode [data-tdm]').forEach((b) => (b.onclick = () => tdSetMode(b.dataset.tdm)));
  (root || document).querySelectorAll('.tdmode [data-tdp]').forEach((b) => (b.onclick = () => tdSetMode('', b.dataset.tdp)));
}
const TD_OL = { std: '표준', site: '사이트', both: '표준 + 사이트' };
const TD_OT = { std: '표준 테이블 정보만 있습니다', site: '사이트 테이블입니다 — 표준에 없습니다', both: '표준에 있고 이 프로젝트의 사이트 정보도 넣은 테이블입니다' };
const tdOChip = (d) => (d && tdHasStd() ? `<span class="chip tdo ${d._o}" title="${esc(TD_OT[d._o] + (d._o === 'both' ? `\n지금 보기: ${d._v === 'merge' ? '병합' : d._v === 'site' ? '사이트' : '표준'}` : ''))}">${TD_OL[d._o]}</span>` : '');
const TD_CL = { std: ['표준', 'std', '표준에만 있는 컬럼'], same: ['표준', 'std', '표준과 사이트가 같은 컬럼'], site: ['사이트 추가', 'add', '사이트에서 추가한 컬럼 — 표준에 없음'], siteT: ['사이트', 'add', '사이트 테이블의 컬럼'], chg: ['사이트 변경', 'chg', '사이트에서 바꾼 컬럼'] };
function tdCBadge(c) {
  if (!c || !c._o || !tdHasStd()) return '';
  const [l, k, tip] = TD_CL[c._o] || TD_CL.std;
  const det = c._o === 'chg' ? '\n' + (c._df || []).map((f) => `${TD_FW[f] || f}: 표준 ${c._b[f]} → 사이트 ${c._s[f]}`).join('\n') : '';
  return `<span class="tdob ${k}" title="${esc(tip + det)}">${l}</span>`;
}
/* 지금 보기에서 숨은 테이블 — 다른 쪽 사전에는 있을 때 알림 */
function tdHiddenTxt(id) {
  const k = tdUp(id), inStd = !!(TD.std || {})[k], inSite = !!tdSite(scope && scope[0] === 'p' ? scope.slice(2) : null)[k];
  if (tdBook()[k]) return '';
  if (TDM.m === 'std' && inSite) return '사이트 테이블 정보에는 있습니다. 보기를 「자동」이나 「사이트」로 바꾸면 보입니다.';
  if (TDM.m === 'site' && inStd) return '표준 테이블 정보에는 있습니다. 보기를 「자동」이나 「표준」으로 바꾸면 보입니다.';
  return '';
}
const tdT = (id, p) => tdBook(p)[tdUp(id)] || null;
const tdHasCols = (t) => !!(t && t.order && t.order.length);
const tdName = (id, p) => { const t = tdT(id, p); return (t && t.name) || ''; };
/* 사양서 한 칸의 컬럼 글 → 컬럼 ID 들 (예: 「ITEM_ACCT · MAJOR_SL_CD」 → 두 개) · ID 꼴이 아닌 글(식 · 설명)은 뺀다 */
const tdIds = (txt) => [...new Set(String(txt || '').split(/\s*[·,\/]\s*|\s+/).map((x) => x.trim().toUpperCase().replace(/^[A-Z0-9_]+\./, '')).filter((x) => /^[A-Z_][A-Z0-9_$#]*$/.test(x)))];
const tdColName = (id, col, p) => { const t = tdT(id, p); if (!t || !col) return ''; const c = t.cols[tdUp(col)]; if (c) return c.name || ''; return tdIds(col).map((k) => (t.cols[k] && t.cols[k].name) || '').filter(Boolean).join(' · '); };
const tdColTip = (c) => (c ? [c.name, c.type, c.req === 'Y' ? '필수' : '', c.ref].filter(Boolean).join(' · ') + (c.desc ? '\n' + c.desc : '') : '');
function tdLev(a, b) {
  a = a.slice(0, 40); b = b.slice(0, 40);
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
}
/* 사전에 없는 컬럼의 비슷한 컬럼 — ① 사전 컬럼 이름 = 화면 라벨 ② ID 가 한두 글자만 다름 ③ 앞이 같음 */
function tdSimilar(t, col, labels) {
  if (!tdHasCols(t)) return '';
  const C = tdUp(col), lz = (labels || []).map(tdNz).filter(Boolean);
  const byName = t.order.find((c) => c !== C && t.cols[c] && t.cols[c].name && lz.includes(tdNz(t.cols[c].name)));
  if (byName) return byName;
  let best = '', bd = 99;
  t.order.forEach((c) => { if (c === C) return; const d = tdLev(C, c); if (d < bd) { bd = d; best = c; } });
  if (best && bd <= (C.length >= 8 ? 2 : 1)) return best;
  // 앞 · 뒤가 같음 — 예) CHG_DLVY_DT ↔ DLVY_DT (뒤는 _ 경계에서만)
  const near = (a, b) => a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a) || a.endsWith('_' + b) || b.endsWith('_' + a));
  return t.order.find((c) => c !== C && near(c, C)) || '';
}
let tdSaveT = 0;
function tdPersist() { if (DEMO || !IDX) return; clearTimeout(tdSaveT); const ix = IDX; tdSaveT = setTimeout(() => SF.set('tdpatch', { builtAt: ix.builtAt, tdict: ix.tdict }), 400); }

/* ---- 「@@테이블 v1」 결과 읽기 → { tables, errs:[{ n: 줄 번호, t: 글 }] } ---- */
const TD_HK = { 이름: 'name', 테이블명: 'name', 한글명: 'name', 모듈: 'module', 업무: 'module', 구분: 'kind', 종류: 'kind', 유형: 'kind', 설명: 'desc', 키: 'keys', pk: 'keys', 기본키: 'keys', 출처: 'src', 자료: 'src', 파일: 'src' };
function tdParse(text) {
  const tables = [], errs = [];
  let t = null, sec = '';
  const v = (x) => { const s = String(x == null ? '' : x).replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim(); return /^(-|—|없음|\(없음\)|null|n\/a)$/i.test(s) ? '' : s; };
  const req = (x) => { const s = v(x).toUpperCase(); return /^(Y|YES|O|●|필수|NOT\s*NULL|NN|TRUE|1)$/.test(s) ? 'Y' : /^(N|NO|X|선택|NULL|FALSE|0)$/.test(s) ? 'N' : ''; };
  String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach((l0, i) => {
    const l = l0.replace(/^\s*(?:>\s*)+/, '').replace(/\*\*|__/g, '').trim();
    if (!l || /^```/.test(l) || /^@@/.test(l)) return;
    const tm = l.match(/^={3,}\s*테이블\s*[:：]?\s*\[?`?([A-Za-z][A-Za-z0-9_$#.]*)`?\]?/);
    if (tm) { const id = tdUp(tm[1].split('.').pop()); t = { id, cols: {}, order: [], rels: [], keys: [] }; tables.push(t); sec = ''; return; }
    if (/^={3,}/.test(l)) { t = null; errs.push({ n: i + 1, t: l }); return; }
    if (!t) return;
    const sm = l.match(/^-{3,}\s*(컬럼|관계)?/);
    if (sm) { sec = sm[1] === '컬럼' ? 'col' : sm[1] === '관계' ? 'rel' : ''; return; }
    const rm = l.match(/^[-*•]?\s*(→|->|=>|⇒|←|<-)\s*(.+)$/);
    if (rm || sec === 'rel') {
      if (!rm) { errs.push({ n: i + 1, t: l }); return; }
      const ps = rm[2].split(/\s*[|｜]\s*/), to = tdUp(String(ps[0] || '').replace(/[[\]`]/g, '').trim().split(/\s/)[0].split('.').pop());
      if (!/^[A-Z][A-Z0-9_$#]*$/.test(to)) { errs.push({ n: i + 1, t: l }); return; }
      const r = { to, dir: /←|<-/.test(rm[1]) ? 'in' : 'out', on: v(ps[1]), card: v(ps[2]) };
      if (v(ps.slice(3).join(' | '))) r.desc = v(ps.slice(3).join(' | '));
      if (!t.rels.some((y) => tdRelK(y) === tdRelK(r))) t.rels.push(r);
      return;
    }
    if (sec === 'col') {
      const ps = l.replace(/^[-*•]\s+/, '').replace(/^\|/, '').replace(/\|$/, '').split(/\s*[|｜]\s*/);
      const id = tdUp(String(ps[0] || '').replace(/[`[\]]/g, ''));
      if (/^:?-{2,}:?$/.test(id) || (/^(ID|컬럼|컬럼ID|COLUMN)$/i.test(id) && /이름|명|NAME/i.test(ps[1] || ''))) return; // 머리 줄 · 표 구분 줄
      if (!/^[A-Z_][A-Z0-9_$#]*$/.test(id) || ps.length < 2) { errs.push({ n: i + 1, t: l }); return; }
      const c = { id, name: v(ps[1]), type: v(ps[2]).toUpperCase().replace(/\s+/g, ''), req: req(ps[3]), ref: v(ps[4]), desc: v(ps.slice(5).join(' | ')) };
      Object.keys(c).forEach((k) => { if (!c[k]) delete c[k]; }); c.id = id;
      t.cols[id] = { ...(t.cols[id] || {}), ...c };
      if (!t.order.includes(id)) t.order.push(id);
      return;
    }
    const hm = l.match(/^[-*•]?\s*([가-힣A-Za-z]{1,5})\s*[:：]\s*(.*)$/);
    const f = hm && TD_HK[hm[1].toLowerCase()];
    if (f) {
      const val = v(hm[2]); if (!val) return;
      if (f === 'keys') t.keys = [...new Set(val.split(/\s*[,，·+/]\s*|\s+/).map((x) => tdUp(x.replace(/[`[\]()]/g, ''))).filter((x) => /^[A-Z_][A-Z0-9_$#]*$/.test(x)))];
      else t[f] = val.slice(0, f === 'desc' ? 400 : 120);
      return;
    }
    errs.push({ n: i + 1, t: l });
  });
  return { tables, errs };
}
/* 넣을 자리의 지금 값과 견줌 → { st: new | chg | same, add, chg, ch:[{ k: a | c, c?, f?, o?, n }] } */
function tdDiff(cur, t) {
  const ch = [];
  if (!cur) return { st: 'new', add: t.order.length, chg: 0, ch };
  ['name', 'module', 'kind', 'desc'].forEach((f) => { if (t[f] && t[f] !== (cur[f] || '')) ch.push({ k: 'c', f, o: cur[f] || '', n: t[f] }); });
  if (t.keys.length && t.keys.join(',') !== (cur.keys || []).join(',')) ch.push({ k: 'c', f: 'keys', o: (cur.keys || []).join(', '), n: t.keys.join(', ') });
  let add = 0, chg = 0;
  t.order.forEach((cid) => {
    const c = t.cols[cid], x = (cur.cols || {})[cid];
    if (!x) { add++; ch.push({ k: 'a', c: cid, n: [c.name, c.type].filter(Boolean).join(' · ') }); return; }
    let any = false;
    TD_CF.forEach((f) => { if (c[f] && c[f] !== (x[f] || '')) { any = true; ch.push({ k: 'c', c: cid, f, o: x[f] || '', n: c[f] }); } });
    if (any) chg++;
  });
  t.rels.forEach((r) => { if (!(cur.rels || []).some((y) => tdRelK(y) === tdRelK(r))) ch.push({ k: 'a', f: 'rel', n: `${r.dir === 'in' ? '←' : '→'} ${r.to}${r.on ? ' · ' + r.on : ''}` }); });
  return { st: ch.length ? 'chg' : 'same', add, chg, ch };
}
/* 고친 것을 사전 파일(j)에 넣는다 — 되돌리기용으로 바꾸기 전 값을 기록에 남긴다 */
function tdApply(j, pick, meta) {
  const ch = []; let nNew = 0, nChg = 0;
  pick.forEach(({ t }) => {
    let o = j.tables[t.id]; const isNew = !o; let any = isNew;
    if (isNew) { o = j.tables[t.id] = { id: t.id, cols: {}, order: [], rels: [], keys: [] }; ch.push({ t: t.id, f: '*', o: null }); }
    TD_TF.forEach((f) => { if (t[f] && t[f] !== o[f]) { if (!isNew) ch.push({ t: t.id, f, o: o[f] ?? null }); o[f] = t[f]; any = true; } });
    if (t.keys.length && t.keys.join(',') !== (o.keys || []).join(',')) { if (!isNew) ch.push({ t: t.id, f: 'keys', o: [...(o.keys || [])] }); o.keys = [...t.keys]; any = true; }
    t.order.forEach((cid) => {
      const c = t.cols[cid]; let x = o.cols[cid]; const nc = !x;
      if (nc) { x = o.cols[cid] = { id: cid }; o.order.push(cid); if (!isNew) ch.push({ t: t.id, c: cid, f: '*', o: null }); any = true; }
      TD_CF.forEach((f) => { if (c[f] && c[f] !== x[f]) { if (!isNew && !nc) ch.push({ t: t.id, c: cid, f, o: x[f] ?? null }); x[f] = c[f]; any = true; } });
    });
    t.rels.forEach((r) => { if (!o.rels.some((y) => tdRelK(y) === tdRelK(r))) { o.rels.push({ ...r }); if (!isNew) ch.push({ t: t.id, f: 'rel', r: tdRelK(r) }); any = true; } });
    if (!any) return;
    if (!isNew) ch.push({ t: t.id, f: 'at', o: o.at ?? null }, { t: t.id, f: 'by', o: o.by ?? null });
    o.at = meta.day; o.by = 'ai';
    if (isNew) nNew++; else nChg++;
  });
  j.history.unshift({ id: meta.id, at: meta.at, file: meta.file, src: meta.src || '', n: { add: nNew, chg: nChg }, tables: pick.map((x) => x.t.id), changes: ch });
  j.history = j.history.slice(0, 50);
  return { nNew, nChg };
}
function tdRevert(j, chs) {
  [...chs].reverse().forEach((x) => {
    const t = j.tables[x.t]; if (!t) return;
    if (x.f === '*' && !x.c) { delete j.tables[x.t]; return; }
    if (x.c) {
      if (x.f === '*') { delete t.cols[x.c]; t.order = (t.order || []).filter((c) => c !== x.c); return; }
      const c = t.cols[x.c]; if (!c) return;
      if (x.o == null) delete c[x.f]; else c[x.f] = x.o;
      return;
    }
    if (x.f === 'rel') { t.rels = (t.rels || []).filter((r) => tdRelK(r) !== x.r); return; }
    if (x.f === 'keys') { t.keys = Array.isArray(x.o) ? x.o : []; return; }
    if (x.o == null) delete t[x.f]; else t[x.f] = x.o;
  });
}

/* ======================================================================
 * AI 정리 — ① 종류 · 저장할 곳 ② 프롬프트 복사 ③ AI 에 보내기 ④ 결과 붙여 넣기 ⑤ 확인 후 저장
 * 화면 · 단계 · 기록은 같이 쓰고, 종류(AIK)마다 프롬프트 · 결과 읽기 · 미리 보기 · 저장만 따로 둔다.
 * 붙여 넣는 칸은 하나 — 결과 첫 줄(@@테이블 v1 · @@근거 v1)로 종류를 알아본다.
 * ====================================================================== */
const AIK = {
  ev: { t: '근거 자료', c: 'var(--k-tbl)', i: ICO.evidence, d: ['회의록 · 교육 자료에서', '사양서의 근거를 뽑아 잇습니다.'], f: '첨부: 노션 .md · 워드 · PDF · 메모', h: '@@근거 v1', mark: /@@\s*근거\s*v\d/, blkG: /^\s*={3,}\s*자료/gm,
    files: [['회의록 · 교육 자료', '.md'], ['워드 문서', '.docx'], ['PDF', '.pdf'], ['메모 · 붙여 넣은 글', '.txt']] },
  tbl: { t: '테이블 정보', c: 'var(--k-col)', i: ICO.table, d: ['테이블 정의서 · DDL · ERD 에서', '테이블과 컬럼 정보를 뽑습니다.'], f: '첨부: 정의서 .xlsx · DDL .sql · ERD .pdf', h: '@@테이블 v1', isNew: true, mark: /@@\s*테이블\s*v\d/, blkG: /^\s*={3,}\s*테이블/gm,
    files: [['테이블 정의서', '.xlsx'], ['DDL 스크립트', '.sql'], ['ERD · DB 문서', '.pdf'], ['사양서', '.xlsx']] },
};
let aiKind = ls.get('sf.aikind') === 'tbl' ? 'tbl' : 'ev', aiTxt = '', aiCopied = false, aiDone = null;
const aiOpt = { all: false, fill: true, skipStd: true };
let TDP = null; // 읽은 테이블 결과 { items, errs, text }
let tdTgtSel = ls.get('sf.tdtgt') || '';
function aiDetect(v) {
  v = String(v || '');
  if (!v.trim()) return { k: '', n: 0 };
  const k = AIK.tbl.mark.test(v) ? 'tbl' : AIK.ev.mark.test(v) ? 'ev' : /^\s*={3,}\s*테이블/m.test(v) ? 'tbl' : /^\s*={3,}\s*자료/m.test(v) ? 'ev' : '';
  return { k, n: k ? (v.match(AIK[k].blkG) || []).length : 0 };
}
/* 테이블 정보를 넣을 곳 — 묶음 전체 · 묶지 않은 프로젝트(묶음 안 낱 프로젝트는 묶음 사전을 같이 쓰므로 빼고) */
const tdTargets = () => (evData() ? evTargets().filter((t) => !t.group) : []);
const tdPKey = (t) => (t.key[0] === 'g' ? t.key.slice(2) : evP(t.key.slice(2)));
function tdPickTgt() {
  if (tdTgtSel === 'std' && evData()) return tdStdTgt();
  const ts = tdTargets();
  let t = ts.find((x) => x.key === tdTgtSel);
  if (!t) { const sp = scope && scope[0] === 'p' ? scope.slice(2) : ''; t = (sp && ts.find((x) => tdPKey(x) === sp)) || ts[0] || null; tdTgtSel = t ? t.key : ''; }
  return t;
}
/* 표준 테이블 저장할 곳 — 연결한 폴더 맨 위(자리 kind root) · 여럿이면 이미 표준 사전이 있는 곳 → 고른 곳 → 첫 번째 */
let tdStdSel = ls.get('sf.tdstdhome') || '';
const tdStdHomes = () => { const hs = (EV.homes || []).filter((h) => h.kind === 'root'); return hs.length ? hs : (EV.homes || []).filter((h) => !h.rel).slice(0, 1); };
function tdStdHome() {
  const hs = tdStdHomes(), st = (tdData() || {}).stores || {};
  const h = hs.find((x) => x.ref === tdStdSel) || hs.find((x) => st[TD_STD + x.ref]) || hs[0];
  return h ? { ...h, ref: TD_STD + h.ref, real: h.ref, std: true } : null;
}
const tdStdTgt = () => ({ key: 'std', std: true, title: '표준 테이블', pool: L, homes: [], members: [], n: 0 });
const tdTgtBook = (tg) => (!tg ? {} : tg.std ? TD.std || {} : TD.byP[tdPKey(tg)] || {});
const tdReal = (ref) => (String(ref).startsWith(TD_STD) ? { ref: String(ref).slice(TD_STD.length), file: SF.TD_STD_FILE } : { ref, file: SF.TD_FILE });
function tdHomeOf(t) { if (!t) return null; if (t.std) return tdStdHome(); const st = (tdData() || {}).stores || {}; return t.homes.find((h) => st[h.ref]) || t.homes[0] || null; }
const tdHomeTxt = (h) => (h ? `${h.rootName || ''}${h.rel ? '/' + h.rel : ''}/${SF.TD_DIR}` : '');
const tdFileOf = (h) => (h && h.std ? SF.TD_STD_FILE : SF.TD_FILE);
/* 대상 사양서가 쓰는 테이블 — 테이블 표 · 화면 컬럼 · 쿼리 */
function tdPoolTables(tg) {
  const m = new Map();
  const get = (id) => { id = tdUp(id); if (!m.has(id)) m.set(id, { id, name: '', cols: new Set(), specs: new Set() }); return m.get(id); };
  ((tg && tg.pool) || []).forEach((s) => {
    s.tables.forEach((t) => { if (!t.id) return; const e = get(t.id); if (!e.name && t.name && !t.nameFrom) e.name = t.name; e.specs.add(s.key); });
    s.columns.forEach((c) => { if (!c.tbl) return; const e = get(c.tbl); e.specs.add(s.key); tdIds(colOf(c)).forEach((k) => e.cols.add(k)); });
    Object.keys(s.sqlTables || {}).forEach((id) => get(id).specs.add(s.key));
  });
  return [...m.values()].filter((e) => /^[A-Z][A-Z0-9_$#]*$/.test(e.id)).sort((a, b) => b.specs.size - a.specs.size || a.id.localeCompare(b.id));
}
function tdGaps(e, d) {
  const g = ['name', 'module', 'kind', 'desc'].filter((f) => !d[f]).map((f) => TD_FW[f]);
  if (!(d.keys || []).length) g.push('키');
  const miss = [...e.cols].filter((c) => !d.cols[c]);
  if (miss.length) g.push(`컬럼 ${miss.slice(0, 15).join(', ')}${miss.length > 15 ? ` 외 ${miss.length - 15}` : ''}`);
  const half = d.order.filter((c) => d.cols[c] && (!d.cols[c].name || !d.cols[c].type)).length;
  if (half) g.push(`이름 · 타입이 빈 컬럼 ${half}개`);
  if (!(d.rels || []).length) g.push('관계');
  return g;
}
function tdPromptParts(tg) {
  const book = tdTgtBook(tg);
  const all = tdPoolTables(tg);
  const done = aiOpt.fill ? all.filter((e) => book[e.id]) : [];
  // 사이트에 넣을 때: 표준에 이미 있는 테이블은 사이트에서 바뀐 것만 (사이트에 아직 안 넣은 것)
  const stdK = tg && !tg.std && aiOpt.skipStd && tdHasStd() ? all.filter((e) => !book[e.id] && TD.std[e.id]) : [];
  const find = all.filter((e) => !done.includes(e) && !stdK.includes(e));
  const gaps = done.map((e) => ({ e, g: tdGaps(e, book[e.id]) })).filter((x) => x.g.length);
  return { all, done, find, gaps, stdK };
}
function tdPrompt(tg) {
  const { find, gaps, stdK } = tdPromptParts(tg);
  const who = tg.std ? '표준 테이블' : tg.key[0] === 'g' ? `${pName(tg.grp)} (${tg.members.map(pName).join(' + ')})` : tg.title;
  const line = (e) => `- ${e.id} · ${e.name || '(이름 없음)'}${e.cols.size ? ` · ${[...e.cols].slice(0, 30).join(', ')}${e.cols.size > 30 ? ` 외 ${e.cols.size - 30}` : ''}` : ''}`;
  return `너는 ERP 구축 프로젝트의 DB 자료로 「테이블 사전」을 만드는 도우미다.
이 메시지에 첨부한 파일(테이블 정의서 · DDL · ERD · DB 문서 · 사양서)을 모두 읽는다.
${tg.std ? '이번 결과는 「표준 테이블 사전」에 넣는다.\n솔루션 표준 테이블 · 컬럼만 정리한다.\n프로젝트에서 추가하거나 바꾼 사이트 테이블 · 사이트 컬럼은 넣지 않는다.\n' : `이번 결과는 「${who}」의 사이트 테이블 사전에 넣는다.\n이 프로젝트에서 쓰는 모양 그대로 정리한다.\n사이트에서 추가하거나 바꾼 테이블 · 컬럼도 모두 넣는다.\n`}${aiOpt.all ? '첨부 자료에 나오는 테이블을 모두 정리한다.' : '아래 「찾을 테이블」을 먼저 정리한다.\n그다음 첨부 자료에 있는 다른 테이블도 정리한다.'}
「출력 형식」 그대로만 답한다.

[규칙]
1. 테이블 하나 = 「=== 테이블 <ID>」 블록 하나.
   ID 는 DB 이름 그대로 대문자로 쓴다. 스키마(dbo.)는 뺀다.
2. 머리 줄은 이름 · 모듈 · 구분 · 설명 · 키 · 출처 여섯 가지다.
   이름 = 한글 테이블 이름.
   모듈 = 영업 · 구매 · 재고 · 생산 · 품질 · 회계 · 공통 가운데 하나.
   구분 = 마스터 · 트랜잭션 · 이력 · 코드 · 뷰 가운데 하나.
   키 = PK 컬럼. 여럿이면 쉼표로 잇는다.
   출처 = 정보를 읽은 파일 이름.
3. 「--- 컬럼」 아래 한 줄에 컬럼 하나를 쓴다.
   모양: ID | 이름 | 타입 | 필수 | 코드·참조 | 설명
   타입은 VARCHAR(18) · NUMERIC(18,4) · DATETIME 꼴로 쓴다.
   필수는 Y 또는 N 으로 쓴다.
   코드·참조는 PK · 공통코드 <코드> · → 테이블.컬럼 꼴로 쓴다.
   자료에 없는 칸은 비운다. 지어내지 않는다.
   컬럼이 많아도 줄이지 않는다.
4. 「--- 관계」 아래 한 줄에 관계 하나를 쓴다.
   자식 테이블: → 테이블 | 잇는 컬럼 | 1:N
   부모 테이블: ← 테이블 | 잇는 컬럼 | N:1
5. 「이미 넣은 테이블」은 적힌 빈 칸만 채운다.
   이미 있는 값은 다시 쓰지 않아도 된다.
${stdK.length ? '   「표준에 이미 있는 테이블」은 사이트에서 추가하거나 바꾼 컬럼이 있을 때만 쓴다.\n   쓸 때는 그 테이블의 컬럼을 빠짐없이 모두 쓴다.\n' : ''}6. 답 전체를 코드 블록 하나(\`\`\`) 안에 쓴다. 앞뒤에 설명을 쓰지 않는다.
   첫 줄은 「@@테이블 v1」, 끝 줄은 「@@끝」.
   답이 길어 끊기면, 이어 쓸 때도 첫 줄 「@@테이블 v1」 부터 쓴다.

[출력 형식] (아래 값은 모양을 보이기 위한 예)
\`\`\`
@@테이블 v1
=== 테이블 S_SO_HDR
이름: 수주 헤더
모듈: 영업
구분: 트랜잭션
설명: 수주 한 건의 머리 정보
키: SO_NO
출처: 테이블정의서_영업.xlsx
--- 컬럼
SO_NO | 수주번호 | VARCHAR(18) | Y | PK | 자동 채번
SO_TYPE | 수주형태 | VARCHAR(4) | Y | 공통코드 S0001 |
SOLD_TO_PARTY | 주문처 | VARCHAR(10) | Y | → B_BIZ_PARTNER.BP_CD |
--- 관계
→ S_SO_DTL | SO_NO | 1:N
@@끝
\`\`\`
${aiOpt.all ? '' : `
[찾을 테이블] ${who} · ${find.length}개
(테이블 ID · 사양서에 적힌 이름 · 사양서에서 쓰는 컬럼)
${find.map(line).join('\n') || '- (없음)'}
`}${gaps.length ? `
[이미 넣은 테이블] ${gaps.length}개 — 빈 칸만
${gaps.map((x) => `- ${x.e.id} · 빈 칸: ${x.g.join(' · ')}`).join('\n')}
` : ''}${stdK.length ? `
[표준에 이미 있는 테이블] ${stdK.length}개 — 사이트에서 추가 · 변경한 것이 있을 때만
${stdK.map((e) => `- ${e.id} · ${(TD.std[e.id] && TD.std[e.id].name) || e.name || '(이름 없음)'}`).join('\n')}
` : ''}`;
}
/* 결과 읽기 → TDP(미리 보기) */
function tdRead(text) {
  const tg = tdPickTgt();
  if (!tg) { toast('저장할 곳을 고르세요.'); return 0; }
  const { tables, errs } = tdParse(text);
  if (!tables.length) { TDP = { items: [], errs, text }; toast('테이블을 읽지 못했습니다.\n「=== 테이블 <ID>」 줄이 있는지 확인해 주세요.'); return 0; }
  const h = tdHomeOf(tg), cur = ((((tdData() || {}).stores || {})[h ? h.ref : '']) || { tables: {} }).tables || {};
  const merged = {}; tables.forEach((t) => tdMerge(merged, t)); // 같은 테이블이 두 번 나오면 합친다
  const used = new Map(tdPoolTables(tg).map((e) => [e.id, e]));
  const items = Object.values(merged).map((t) => {
    const d = tdDiff(cur[t.id], t), u = used.get(t.id);
    const miss = u ? [...u.cols].filter((c) => !t.cols[c] && !(cur[t.id] && cur[t.id].cols[c])) : [];
    return { t, ...d, nSpec: u ? u.specs.size : 0, miss, on: d.st !== 'same' };
  }).sort((a, b) => ({ chg: 0, new: 1, same: 2 })[a.st] - ({ chg: 0, new: 1, same: 2 })[b.st] || b.nSpec - a.nSpec || a.t.id.localeCompare(b.t.id));
  TDP = { items, errs, text };
  const n = { new: 0, chg: 0, same: 0 }; items.forEach((x) => n[x.st]++);
  toast(`테이블 ${items.length}개를 읽었습니다.\n새로 ${n.new} · 바뀜 ${n.chg} · 같음 ${n.same}${errs.length ? ` · 못 읽은 줄 ${errs.length}` : ''}`);
  return items.length;
}
function tdPrevHtml() {
  if (!TDP) return '<div class="muted small">「읽기」를 누르면 넣을 테이블이 여기에 보입니다.</div>';
  const it = TDP.items, n = { new: 0, chg: 0, same: 0 }; it.forEach((x) => n[x.st]++);
  const on = it.filter((x) => x.on && x.st !== 'same').length;
  const FW = (f) => TD_FW[f] || f;
  const err = TDP.errs.length ? `<div class="ai-err"><b>못 읽은 줄 ${TDP.errs.length}개</b><span class="muted small">형식에 맞지 않아 건너뛰었습니다.</span><span class="muted small">대개 프롬프트를 다시 복사해 보내면 맞습니다.</span>
    <ul>${TDP.errs.slice(0, 8).map((e) => `<li><span class="muted">${e.n}번째 줄</span> <code>${esc(trim(e.t, 90))}</code></li>`).join('')}${TDP.errs.length > 8 ? `<li class="muted">외 ${TDP.errs.length - 8}줄</li>` : ''}</ul></div>` : '';
  if (!it.length) return err || '<div class="muted small">읽은 테이블이 없습니다.</div>';
  const st = { new: '<span class="chip ok">새로</span>', chg: '<span class="chip chg">바뀜</span>', same: '<span class="chip">같음</span>' };
  const dl = (x) => {
    const ls2 = x.ch.map((c) => c.k === 'a' ? `<span class="a">+ ${c.f === 'rel' ? '관계 ' + esc(c.n) : `${esc(c.c)}${c.n ? ' · ' + esc(c.n) : ''}`}</span>`
      : `<span class="c">~ ${c.c ? esc(c.c) + ' ' : ''}${FW(c.f)} · ${c.o ? esc(trim(c.o, 40)) : '없음'} → ${esc(trim(c.n, 60))}</span>`);
    return ls2.slice(0, 14).join('') + (ls2.length > 14 ? `<span class="muted">외 ${ls2.length - 14}개</span>` : '');
  };
  return `${err}<div class="ai-pvh"><b>읽은 테이블 ${it.length}개</b>${n.new ? `<span class="chip ok">새로 ${n.new}</span>` : ''}${n.chg ? `<span class="chip chg">바뀜 ${n.chg}</span>` : ''}${n.same ? `<span class="chip">같음 ${n.same}</span>` : ''}<span style="flex:1"></span><button class="btn sm ghost" id="tdClr" type="button">비우기</button><button class="btn sm pri" id="tdSave" type="button"${on ? '' : ' disabled'}>저장 ${on}건</button></div>
  <div class="tscroll"><table class="ai-pvt"><tr><th style="width:30px"></th><th style="width:64px">상태</th><th>테이블</th><th style="width:110px">컬럼</th><th style="width:70px">사양서</th><th>살펴볼 것</th></tr>
  ${it.map((x, i) => `<tr><td><input type="checkbox" data-tdp="${i}"${x.on && x.st !== 'same' ? ' checked' : ''}${x.st === 'same' ? ' disabled title="바뀐 것이 없어 저장하지 않습니다"' : ' title="저장할 것"'}></td><td>${st[x.st]}</td>
    <td><span class="mono">${esc(x.t.id)}</span>${x.t.name ? `<br><span class="small">${esc(x.t.name)}</span>` : ''}</td>
    <td>${x.t.order.length}${x.st === 'chg' && (x.add || x.chg) ? `<br><span class="muted small">${[x.add ? '+' + x.add : '', x.chg ? '바뀜 ' + x.chg : ''].filter(Boolean).join(' · ')}</span>` : ''}</td>
    <td>${x.nSpec ? x.nSpec + '곳' : '<span class="muted">—</span>'}</td>
    <td>${x.miss.length ? `<span class="chip del" title="사양서에서 쓰지만 이 결과와 사전에 없는 컬럼:\n${esc(x.miss.join(', '))}">사전에 없는 컬럼 ${x.miss.length}</span>` : ''}${x.st === 'same' ? '<span class="muted small">바뀐 것 없음</span>' : ''}${!x.t.order.length ? '<span class="chip warn">컬럼 없음</span>' : ''}</td></tr>
    ${x.st === 'chg' ? `<tr class="sub"><td colspan="6"><div class="ai-dl">${dl(x)}</div></td></tr>` : ''}`).join('')}</table></div>
  <ul class="ai-pts muted small"><li>사양서에 없는 테이블도 저장합니다.</li><li>결과에 없는 컬럼은 지우지 않습니다.</li><li>빈 칸은 이미 넣은 값을 지우지 않습니다.</li></ul>`;
}
function bindTdPrev() {
  document.querySelectorAll('[data-tdp]').forEach((c) => (c.onchange = () => { const x = TDP && TDP.items[+c.dataset.tdp]; if (x) x.on = c.checked; const b = $('tdSave'), on = TDP.items.filter((y) => y.on && y.st !== 'same').length; if (b) { b.disabled = !on; b.textContent = `저장 ${on}건`; } }));
  if ($('tdClr')) $('tdClr').onclick = () => { TDP = null; renderAi(); };
  if ($('tdSave')) $('tdSave').onclick = tdSaveNow;
}
async function tdSaveNow() {
  const D = tdData(), tg = tdPickTgt(), h = tdHomeOf(tg);
  if (!D) return toast('테이블 정보를 넣으려면 동기화를 한 번 해 주세요.');
  if (!tg || !h) return toast('저장할 곳을 찾지 못했습니다.\n동기화를 한 번 해 주세요.');
  const pick = ((TDP && TDP.items) || []).filter((x) => x.on && x.st !== 'same');
  if (!pick.length) return toast('저장할 테이블을 체크하세요.');
  const now = new Date(), id = 'h' + now.getTime().toString(36);
  const srcs = [...new Set(pick.map((x) => x.t.src).filter(Boolean))];
  const slug = (srcs[0] || '붙여넣기').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^가-힣A-Za-z0-9_\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || '붙여넣기';
  const file = `${todayTxt()}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}_${slug}.txt`;
  const meta = { id, at: now.toISOString(), day: isoToday(), file: srcs.length ? srcs.slice(0, 3).join(', ') + (srcs.length > 3 ? ` 외 ${srcs.length - 3}` : '') : '붙여 넣은 결과' };
  const btn = $('tdSave'); if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
  let r = { nNew: 0, nChg: 0 };
  try {
    if (DEMO) {
      const j = D.stores[h.ref] = SF.tdClean(D.stores[h.ref] || {});
      r = tdApply(j, pick, meta); TD_RAW[id] = TDP.text;
    } else {
      const j = await SF.tdUpdate(h.real || h.ref, (jj, rawPath) => { r = tdApply(jj, pick, { ...meta, src: rawPath }); }, { name: (h.std ? '표준_' : '') + file, text: TDP.text }, tdFileOf(h));
      D.stores[h.ref] = j;
      tdPersist();
    }
    h.td = Object.keys(D.stores[h.ref].tables).length;
    buildTdict();
    TDP = null; aiTxt = '';
    aiDone = { k: 'tbl', h: `${h.std ? '표준 ' : ''}테이블 ${r.nNew + r.nChg}개를 저장했습니다.`, l: [`새로 ${r.nNew} · 바뀜 ${r.nChg}`, ...(h.std ? ['사이트 정보가 없는 테이블은 모든 프로젝트에서 이 정보를 씁니다.'] : []), '테이블 화면 · 영향도 · 검색 · 일관성 검사에 바로 보입니다.', DEMO ? '예시 데이터라 화면에만 반영했습니다.' : `파일: ${tdHomeTxt(h)}/${tdFileOf(h)}`] };
    toast(`테이블 ${r.nNew + r.nChg}개를 저장했습니다.${DEMO ? '\n예시 데이터라 화면에만 반영했습니다.' : ''}`);
    renderAi();
  } catch (e) { toast(e.message || String(e)); if (btn) { btn.disabled = false; btn.textContent = `저장 ${pick.length}건`; } }
}
/* 기록 — 원문 보기 · 되돌리기(자리마다 마지막 저장 한 번만) */
window.tdRaw = async (ref, id) => {
  const j = ((tdData() || {}).stores || {})[ref], x = j && (j.history || []).find((y) => y.id === id);
  if (!x) return;
  let t = TD_RAW[id] || null;
  if (t == null && !DEMO && x.src) { try { t = await SF.tdReadRaw(tdReal(ref).ref, x.src); } catch (e) { t = null; } }
  openModal(`붙여 넣은 원문 — ${x.file}`, t != null ? `<pre class="ai-pre">${esc(t)}</pre>` : `<div class="empty">원문을 읽지 못했습니다.<br><span class="small">폴더 읽기 허용을 확인해 주세요.</span></div>`,
    t != null ? '<button class="btn" id="tdRawCp">복사</button>' : '');
  if ($('tdRawCp')) $('tdRawCp').onclick = () => aiCopyText(t, '원문을 복사했습니다.');
};
window.tdUndo = async (ref, id) => {
  const D = tdData(), j0 = D && D.stores[ref], x0 = j0 && (j0.history || [])[0];
  if (!x0 || x0.id !== id) return toast('되돌릴 수 있는 것은 마지막 저장 한 번뿐입니다.');
  if (!confirm(`마지막으로 넣은 테이블 정보를 되돌릴까요?\n\n${x0.file} · 테이블 ${(x0.tables || []).length}개\n넣기 전 값으로 돌립니다.\n원문 파일은 그대로 둡니다.`)) return;
  const fn = (j) => { const x = (j.history || [])[0]; if (!x || x.id !== id) throw new Error('그사이 다른 저장이 있었습니다.\n화면을 새로 열고 다시 해 주세요.'); tdRevert(j, x.changes || []); j.history.shift(); };
  try {
    if (DEMO) fn(j0);
    else { D.stores[ref] = await SF.tdUpdate(tdReal(ref).ref, fn, null, tdReal(ref).file); tdPersist(); }
    const h = EV.homes.find((y) => y.ref === ref); if (h) h.td = Object.keys(D.stores[ref].tables).length;
    buildTdict(); aiDone = null;
    toast(`되돌렸습니다.${DEMO ? '\n예시 데이터라 화면에만 반영했습니다.' : ''}`);
    renderAi();
  } catch (e) { toast(e.message || String(e)); }
};
function aiCopyText(t, msg) {
  const ok = () => toast(msg);
  const old = () => { try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const r = document.execCommand('copy'); a.remove(); r ? ok() : toast('복사하지 못했습니다.'); } catch (e) { toast('복사하지 못했습니다.'); } };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(ok, old); else old();
}
const aiTgt = () => (aiKind === 'tbl' ? tdPickTgt() : evPickTgt());
const aiPrompt = (tg) => (aiKind === 'tbl' ? tdPrompt(tg) : evAiPrompt(tg));
function aiDetHtml(v) {
  const d = aiDetect(v);
  if (!String(v || '').trim()) return '<span class="ai-det no">아직 없음</span>';
  if (!d.k) return `<span class="ai-det bad">첫 줄 ${esc(AIK[aiKind].h)} 이 없습니다</span>`;
  if (d.k !== aiKind) return `<span class="ai-det ok">✓ ${AIK[d.k].t}로 바꿔 읽습니다</span>`;
  return `<span class="ai-det ok">✓ ${AIK[d.k].t} · ${d.n}${d.k === 'tbl' ? '개' : '건'}</span>`;
}
/* 넣은 기록 — 대상 프로젝트(묶음)의 테이블 저장 · 근거 자료 */
function aiHistHtml(tg) {
  if (!tg) return '<li class="muted">저장할 곳을 고르면 보입니다.</li>';
  const P = tg.std ? '' : evTgtScope(tg.key), st = (tdData() || {}).stores || {};
  const th = [];
  Object.entries(st).forEach(([ref, j]) => {
    if (tg.std) { if (ref.startsWith(TD_STD)) (j.history || []).slice(0, 6).forEach((x, k) => th.push({ ref, x, last: k === 0 })); return; }
    const h = EV.homes.find((x) => x.ref === ref); if (!h || evP(h.project) !== P) return;
    (j.history || []).slice(0, 6).forEach((x, k) => th.push({ ref, x, last: k === 0 }));
  });
  th.sort((a, b) => String(b.x.at).localeCompare(String(a.x.at)));
  const es = tg.std ? [] : EV.srcs.map((x, i) => ({ x, i })).filter(({ x }) => evTgtScope(evSrcTgt(x)) === P).sort((a, b) => (b.x.date || '').localeCompare(a.x.date || '')).slice(0, 5);
  const md = (iso) => String(iso || '').slice(5, 10) || '—';
  const r = [
    ...th.slice(0, 6).map(({ ref, x, last }) => `<li><span class="chip">테이블</span><span title="${esc(x.file)}">${esc(trim(x.file, 28))} · ${(x.tables || []).length}개</span><span class="r">${md(x.at)} · <a onclick="tdRaw(${esc(JSON.stringify(ref))}, '${esc(x.id)}')">원문</a>${last ? ` · <a onclick="tdUndo(${esc(JSON.stringify(ref))}, '${esc(x.id)}')" title="이 저장 전으로 돌립니다">되돌리기</a>` : ''}</span></li>`),
    ...es.map(({ x, i }) => `<li><span class="chip">근거</span><span title="${esc(x.title)}">${esc(trim(evShort(x), 28))}</span><span class="r">${x.date ? md(x.date) : '날짜 없음'} · <a onclick="evOpenSrc(${i})">원문</a></span></li>`),
  ];
  return r.join('') || '<li class="muted">아직 넣은 것이 없습니다.</li>';
}
function aiTgtOpts(ts, sel, tbl) {
  const stdOpt = tbl ? `<optgroup label="모든 프로젝트 공통"><option value="std"${sel && sel.std ? ' selected' : ''}>표준 테이블 · 솔루션 기본${tdHasStd() ? ` · 테이블 ${Object.keys(TD.std).length}` : ''}</option></optgroup>` : '';
  const opt = (t, sub) => {
    const nT = tbl ? Object.keys(TD.byP[tdPKey(t)] || {}).length : 0;
    return `<option value="${esc(t.key)}"${sel && t.key === sel.key ? ' selected' : ''}>${sub ? '　└ ' : ''}${esc(t.title)}${t.key[0] === 'g' ? ` (${t.members.map(pName).join(' + ')})` : ''} · 사양서 ${t.pool.length}${tbl ? (nT ? ` · 테이블 ${nT}` : '') : t.n ? ` · 자료 ${t.n}건` : ''}</option>`;
  };
  return stdOpt + [...new Set(ts.map((t) => t.grp))].map((g) => (g
    ? `<optgroup label="묶음 ${esc(pName(g))}">${ts.filter((t) => t.grp === g).map((t) => opt(t, t.key[0] === 'r')).join('')}</optgroup>`
    : `<optgroup label="프로젝트">${ts.filter((t) => !t.grp).map((t) => opt(t, false)).join('')}</optgroup>`)).join('');
}
function renderAi(k) {
  if (k && AIK[k] && k !== aiKind) { aiKind = k; aiCopied = false; aiDone = null; }
  ls.set('sf.aikind', aiKind);
  if (!evData()) {
    $('app').innerHTML = `${toolCrumb('AI 정리')}<div class="card empty">AI 정리를 쓰려면 동기화를 한 번 해 주세요.<br><button class="btn pri" style="margin-top:10px" onclick="document.getElementById('syncBtn').click()">지금 동기화</button></div>`;
    return;
  }
  const K = AIK[aiKind], tbl = aiKind === 'tbl', noTd = tbl && !tdData();
  const ts = tbl ? tdTargets() : evTargets(), tg = aiTgt();
  const isStd = !!(tbl && tg && tg.std);
  const P = tg && !tg.std ? evTgtScope(tg.key) : '';
  const nTbl = Object.keys(isStd ? TD.std || {} : TD.byP[P] || {}).length, nEv = EV.srcs.filter((x) => P && evTgtScope(evSrcTgt(x)) === P).length;
  const lastAt = isStd ? TD.stdLast || '' : Object.entries((tdData() || {}).stores || {}).reduce((m, [ref, j]) => { if (ref.startsWith(TD_STD)) return m; const h = EV.homes.find((x) => x.ref === ref); const a = h && evP(h.project) === P ? tdStoreAt(j) : ''; return a > m ? a : m; }, '');
  const hasPrev = tbl ? !!(TDP && (TDP.items.length || TDP.errs.length)) : EVP.length > 0;
  const cur = !tg ? 1 : hasPrev || aiDone ? 5 : aiTxt.trim() ? 4 : aiCopied ? 3 : 2;
  const sc = (i) => (i < cur ? ' done' : i === cur ? ' cur' : '');
  const parts = tbl && tg ? tdPromptParts(tg) : null;
  const prompt = tg && !noTd ? aiPrompt(tg) : '';
  const hEv = tbl ? null : EV.homes.find((h) => h.ref === evHomeSel), hTd = tbl ? tdHomeOf(tg) : null;
  const kindCard = (kk) => { const o = AIK[kk]; return `<button class="ai-kind${aiKind === kk ? ' on' : ''}" type="button" data-aik="${kk}" style="--kc:${o.c}">${o.isNew ? '<span class="chip ok ai-kc">새로</span>' : ''}<span class="ai-kt"><i><svg viewBox="0 0 24 24">${o.i}</svg></i>${o.t}</span>
      <span class="ai-kd ai-lines">${o.d.map((x) => `<span>${x}</span>`).join('')}</span><span class="ai-kf">${o.f}</span><span class="ai-kh">${o.h}</span></button>`; };
  $('app').innerHTML = `
  ${toolCrumb('AI 정리')}
  <div class="card dhero" style="--mc:var(--brand2)"><h1>AI 정리</h1>
    <div class="ov ai-lines"><span>AI 에 맡길 일을 한곳에 모았습니다.</span><span>프롬프트를 복사해 자료와 함께 AI 에 보냅니다.</span><span>나온 결과를 붙여 넣으면 사양서와 이어 저장합니다.</span>
      <span class="muted small">자료 파일은 AI 대화창으로만 갑니다.</span><span class="muted small">이 사이트는 붙여 넣은 결과만 이 PC 에 저장합니다.</span>${DEMO ? '<span class="muted small">예시 데이터는 화면에만 반영합니다.</span>' : ''}</div>
    <div class="kpis"><div class="kpi"><div class="v">${Object.keys(AIK).length}</div><div class="l">쓸 수 있는 종류</div></div><div class="kpi click" onclick="go('#/ai/tbl')"><div class="v">${nTbl}</div><div class="l">${isStd ? '넣은 표준 테이블' : '넣은 테이블'}</div></div><div class="kpi click" onclick="go('#/ai/ev')"><div class="v">${nEv}</div><div class="l">근거 자료</div></div><div class="kpi"><div class="v">${lastAt ? lastAt.slice(5, 10) : '—'}</div><div class="l">테이블을 마지막으로 넣은 날</div></div></div></div>
  <div class="ai-side">
    <div class="card"><div class="cb"><div class="ai-steps">
      <div class="ai-step${sc(1)}"><div class="ai-num">1</div><div>
        <div class="ai-sh">무엇을 정리할까요</div>
        <div class="ai-kinds">${kindCard('ev')}${kindCard('tbl')}<button class="ai-kind off" type="button" disabled style="--kc:var(--k-cmb)"><span class="chip ai-kc">나중에</span><span class="ai-kt"><i><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h7"/></svg></i>공통코드 · 메시지</span>
          <span class="ai-kd ai-lines"><span>종류는 계속 늘릴 수 있습니다.</span><span>같은 단계를 그대로 씁니다.</span></span><span class="ai-kf">예: 공통코드 · 메시지 · 용어 사전</span></button></div>
        <div class="muted small" style="margin-top:8px">결과를 붙여 넣으면 종류는 저절로 맞춰집니다.</div>
        <div class="ai-tgt"><b>저장할 곳</b>${ts.length ? `<select id="aiTgt" aria-label="저장할 곳">${aiTgtOpts(ts, tg, tbl)}</select>` : '<span class="muted small">사양서가 있는 프로젝트가 없습니다.</span>'}</div>
        ${isStd && tdStdHomes().length > 1 ? `<div class="ai-tgt"><b>표준을 둘 폴더</b><select id="aiStdHome" aria-label="표준을 둘 폴더">${tdStdHomes().map((h) => `<option value="${esc(h.ref)}"${hTd && hTd.real === h.ref ? ' selected' : ''}>${esc(h.rootName || h.label)}${h.tdStd ? ` · 표준 ${h.tdStd}` : ''}</option>`).join('')}</select></div>` : ''}
        <div class="ai-lines muted small" style="margin-top:6px">${isStd ? `<span>표준 테이블은 모든 프로젝트가 함께 씁니다.</span><span>프로젝트에 사이트 정보를 넣은 테이블은 사이트 정보를 먼저 씁니다.</span><span>표준이 바뀔 때마다 다시 넣으면 바뀐 칸만 고칩니다.</span>${hTd ? `<span>파일 위치: <code>${esc(tdHomeTxt(hTd))}/${esc(SF.TD_STD_FILE)}</code></span>` : ''}` : tbl ? `<span>사이트 테이블 정보는 고객 프로젝트마다 따로 둡니다.</span><span>묶은 프로젝트는 사전 하나를 함께 씁니다.</span>${tdHasStd() ? '<span>넣은 테이블은 그 프로젝트에서 표준 대신 쓰입니다.</span>' : ''}${hTd ? `<span>파일 위치: <code>${esc(tdHomeTxt(hTd))}/${esc(SF.TD_FILE)}</code></span>` : ''}`
          : `${tg && tg.key[0] === 'g' ? '<span>묶은 프로젝트의 사양서 모두에 근거를 잇습니다.</span>' : tg && tg.group ? '<span>이 프로젝트 사양서에만 근거를 잇습니다.</span>' : ''}${hEv ? `<span>파일 위치: <code>${esc(evHomeTxt(hEv))}</code></span>` : ''}`}</div>
        ${noTd ? '<div class="ai-err"><b>동기화를 한 번 해 주세요.</b><span class="muted small">테이블 정보는 새 색인에서 쓸 수 있습니다.</span></div>' : ''}
      </div></div>
      <div class="ai-step${sc(2)}"><div class="ai-num">2</div><div>
        <div class="ai-sh">프롬프트 복사</div>
        ${tbl && parts ? `<div class="ai-opts"><label class="ai-opt${aiOpt.all ? '' : ' on'}"><input type="radio" name="aiAll" value="0"${aiOpt.all ? '' : ' checked'}> 사양서에 나온 테이블 먼저 (<b>${parts.find.length}개</b>)</label><label class="ai-opt${aiOpt.all ? ' on' : ''}"><input type="radio" name="aiAll" value="1"${aiOpt.all ? ' checked' : ''}> 첨부 자료의 테이블 모두</label><label class="ai-opt${aiOpt.fill ? ' on' : ''}"><input type="checkbox" id="aiFill"${aiOpt.fill ? ' checked' : ''}> 이미 넣은 테이블은 빈 칸만 (${parts.all.filter((e) => tdTgtBook(tg)[e.id]).length}개)</label>${!tg.std && tdHasStd() ? `<label class="ai-opt${aiOpt.skipStd ? ' on' : ''}" title="표준 테이블 사전에 이미 있는 테이블은 사이트에서 추가 · 변경한 것이 있을 때만 AI 가 씁니다"><input type="checkbox" id="aiSkipStd"${aiOpt.skipStd ? ' checked' : ''}> 표준에 있는 테이블은 바뀐 것만 (${parts.stdK.length || parts.all.filter((e) => !tdTgtBook(tg)[e.id] && TD.std[e.id]).length}개)</label>` : ''}</div>` : ''}
        <div class="ai-row"><button class="btn pri" id="aiCopy" type="button"${prompt ? '' : ' disabled'}><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></svg>프롬프트 복사</button><button class="btn sm ghost" id="aiPeek" type="button"${prompt ? '' : ' disabled'}>미리 보기</button></div>
        <div class="muted small" style="margin-top:6px">${prompt ? `${tbl ? '테이블 목록' : `「${esc(tg.title)}」 사양서 ${tg.pool.length}개 목록`}과 결과 형식이 들어 있습니다. (약 ${prompt.length.toLocaleString()}자)` : '저장할 곳을 먼저 고르세요.'}</div>
      </div></div>
      <div class="ai-step${sc(3)}"><div class="ai-num">3</div><div>
        <div class="ai-sh">AI 에 보내기</div>
        <div class="ai-lines small"><span>AI 대화창에 프롬프트를 붙여 넣습니다.</span><span>아래 자료를 함께 첨부해 보냅니다.</span></div>
        <div class="ai-files">${K.files.map(([a, b]) => `<span>${esc(a)} <code>${esc(b)}</code></span>`).join('')}</div>
        <ul class="ai-pts muted small"><li>AI 답의 코드 블록을 「복사」 단추로 통째로 복사합니다.</li><li>자료가 많으면 여러 번 나눠 보내도 됩니다.</li><li>결과도 여러 번 붙여 넣으면 합쳐집니다.</li></ul>
      </div></div>
      <div class="ai-step${sc(4)}"><div class="ai-num">4</div><div>
        <div class="ai-sh">결과 붙여 넣기 <span id="aiDet">${aiDetHtml(aiTxt)}</span></div>
        <textarea class="ai-paste" id="aiOut" spellcheck="false" placeholder="AI 결과를 여기에 Ctrl + V&#10;@@테이블 v1 또는 @@근거 v1 로 시작하는 글">${esc(aiTxt)}</textarea>
        <div class="ai-row"><button class="btn sm" id="aiClip" type="button">클립보드에서 붙여 넣기</button><span style="flex:1"></span><button class="btn pri" id="aiRead" type="button">읽기</button></div>
      </div></div>
      <div class="ai-step${sc(5)}" id="aiS5"><div class="ai-num">5</div><div>
        <div class="ai-sh">확인 후 저장</div>
        ${aiDone && aiDone.k === aiKind ? `<div class="ai-note"><b>${esc(aiDone.h)}</b><span class="ai-lines small">${aiDone.l.map((x) => `<span>${esc(x)}</span>`).join('')}</span></div>` : ''}
        ${tbl ? `<div id="tdPrev">${tdPrevHtml()}</div>` : `<div id="evPrev">${evPrevHtml() || (aiDone && aiDone.k === 'ev' ? '' : '<div class="muted small">「읽기」를 누르면 넣을 자료가 여기에 보입니다.</div>')}</div>`}
      </div></div>
    </div></div></div>
    <div class="ai-aside">
      ${tbl && tdHasStd() ? `<div class="card"><div class="ch">표준 · 사이트 <span class="muted">모든 화면에 함께 적용</span></div><div class="cb">${tdModeHtml()}</div></div>` : ''}
      <div class="card"><div class="ch">넣은 기록 <span class="muted">${tg ? esc(tg.std && tbl ? '표준 테이블' : pName(P)) : ''}</span></div><div class="cb"><ul class="list ai-hist">${aiHistHtml(tg)}</ul>
        <div class="muted small" style="margin-top:6px">되돌리기는 마지막 저장 한 번만 됩니다.</div></div></div>
      <div class="card"><div class="ch">이 화면으로 오는 길</div><div class="cb"><ul class="ai-pts small">
        <li>홈 · 살펴보기 「AI 정리」</li><li>테이블 화면 「AI 로 정보 넣기」</li><li>사양서 근거 탭 「AI 로 정리」</li><li>폴더 · 설정의 근거 자료 카드</li></ul>
        <div class="muted small" style="margin-top:8px">온 곳에 맞는 종류가 미리 골라집니다.</div></div></div>
      <div class="card"><div class="ch">결과를 못 읽으면</div><div class="cb"><ul class="ai-pts small muted">
        <li>못 읽은 줄을 짚어 보여 줍니다.</li><li>대개 프롬프트를 다시 복사해 보내면 맞습니다.</li><li>형식이 바뀌어도 옛 결과는 계속 읽습니다.</li></ul></div></div>
    </div>
  </div>`;
  const reAi = () => { const y = window.scrollY; renderAi(); window.scrollTo(0, y); };
  document.querySelectorAll('[data-aik]').forEach((b) => (b.onclick = () => {
    if (b.dataset.aik === aiKind) return;
    aiKind = b.dataset.aik; aiCopied = false; aiDone = null;
    history.replaceState(null, '', link('ai', aiKind)); reAi();
  }));
  if ($('aiTgt')) $('aiTgt').onchange = (e) => {
    if (tbl) { tdTgtSel = e.target.value; ls.set('sf.tdtgt', tdTgtSel); TDP = null; }
    else { evTgtSel = e.target.value; ls.set('sf.evtgt', evTgtSel); }
    aiCopied = false; aiDone = null; reAi();
  };
  document.querySelectorAll('input[name="aiAll"]').forEach((r) => (r.onchange = () => { aiOpt.all = r.value === '1'; aiCopied = false; reAi(); }));
  if ($('aiFill')) $('aiFill').onchange = (e) => { aiOpt.fill = e.target.checked; aiCopied = false; reAi(); };
  if ($('aiSkipStd')) $('aiSkipStd').onchange = (e) => { aiOpt.skipStd = e.target.checked; aiCopied = false; reAi(); };
  if ($('aiStdHome')) $('aiStdHome').onchange = (e) => { tdStdSel = e.target.value; ls.set('sf.tdstdhome', tdStdSel); TDP = null; aiDone = null; reAi(); };
  bindTdMode();
  if ($('aiCopy')) $('aiCopy').onclick = () => {
    const t = tg && aiPrompt(tg); if (!t) return toast('저장할 곳을 고르세요.');
    aiCopyText(t, `프롬프트를 복사했습니다.\nAI 대화창에 붙여 넣고 자료를 첨부해 보내세요.`);
    aiCopied = true; reAi();
  };
  if ($('aiPeek')) $('aiPeek').onclick = () => {
    const t = tg && aiPrompt(tg); if (!t) return;
    openModal(`프롬프트 미리 보기 — ${K.t}`, `<pre class="ai-pre">${esc(t)}</pre>`, '<button class="btn pri" id="aiPeekCp">복사</button>');
    $('aiPeekCp').onclick = () => { aiCopyText(t, '프롬프트를 복사했습니다.\nAI 대화창에 붙여 넣고 자료를 첨부해 보내세요.'); aiCopied = true; closeModal(); reAi(); };
  };
  const out = $('aiOut');
  out.oninput = () => { aiTxt = out.value; $('aiDet').innerHTML = aiDetHtml(aiTxt); };
  $('aiClip').onclick = async () => {
    try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('클립보드가 비어 있습니다.'); out.value = aiTxt = t; $('aiDet').innerHTML = aiDetHtml(t); }
    catch (e) { toast('클립보드를 읽지 못했습니다.\nCtrl + V 로 붙여 넣어 주세요.'); out.focus(); }
  };
  $('aiRead').onclick = () => {
    const t = out.value;
    if (!t.trim()) { toast('AI 결과를 붙여 넣어 주세요.'); out.focus(); return; }
    const d = aiDetect(t);
    if (!d.k) { toast(`결과 형식을 알아보지 못했습니다.\n첫 줄이 ${AIK[aiKind].h} 인지 확인해 주세요.`); return; }
    if (d.k !== aiKind) { aiKind = d.k; aiCopied = false; history.replaceState(null, '', link('ai', aiKind)); }
    aiTxt = t; aiDone = null;
    if (aiKind === 'tbl') { if (!tdData()) { reAi(); return toast('테이블 정보를 넣으려면 동기화를 한 번 해 주세요.'); } if (tdRead(t)) aiTxt = ''; }
    else if (evAiRead(t)) aiTxt = '';
    reAi();
    const s5 = $('aiS5'); if (s5) s5.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  if (tbl) bindTdPrev(); else bindEvPrev();
}
/* 테이블 화면 「영향도」 — 영향도 입력칸에 이 테이블을 넣고 연다 */
let impPre = '';
window.impGoT = (id) => { impPre = id; go('#/impact'); };
/* 컬럼 영향도 머리 — 사전 정의 칩 · 사전에 없으면 비슷한 컬럼 */
function tdColHero(tid, col) {
  const d = tdT(tid), c = d && d.cols[col];
  if (c) return `<div class="chips">${c.name ? `<span class="chip">${esc(c.name)}</span>` : ''}${c.type ? `<span class="chip id">${esc(c.type)}</span>` : ''}${c.req === 'Y' ? '<span class="chip">필수</span>' : ''}${(d.keys || []).includes(col) ? '<span class="chip">키</span>' : ''}${c.ref ? `<span class="chip">${esc(c.ref)}</span>` : ''}<span class="chip ok" title="AI 정리로 넣은 테이블 정보입니다">사전</span></div>${c.desc ? `<div class="ov">${esc(c.desc)}</div>` : ''}`;
  if (tdHasCols(d)) {
    const T = TBL[tid], sug = tdSimilar(d, col, T && T.cols[col] ? T.cols[col].map((u) => u.label) : []);
    return `<div class="chips"><span class="chip del" title="테이블 사전에 이 컬럼이 없습니다 — 오타인지, 사전에서 빠졌는지 확인하세요">사전에 없는 컬럼</span>${sug ? `<span class="chip warn">비슷한 컬럼&nbsp;<a onclick="go('${link('c', tid, sug)}')">${esc(sug)}</a>${d.cols[sug].name ? '&nbsp;' + esc(d.cols[sug].name) : ''}</span>` : ''}</div>`;
  }
  return '';
}
/* 이 컬럼을 참조하는 사전 컬럼(→ 테이블.컬럼) */
function tdRefCard(tid, col) {
  const re = new RegExp('(^|[^A-Za-z0-9_])' + reEsc(tid) + '\\.' + reEsc(col) + '(?![A-Za-z0-9_])', 'i'), out = [];
  Object.values(tdBook()).forEach((o) => o.order.forEach((cc) => { const x = o.cols[cc]; if (x && x.ref && re.test(x.ref) && !(o.id === tid && cc === col)) out.push({ t: o.id, c: cc, n: x.name || '' }); }));
  if (!out.length) return '';
  return `<div class="card" style="margin-top:14px"><div class="ch">이 컬럼을 참조하는 컬럼 <span class="muted">테이블 사전 · ${out.length}개</span></div><div class="cb"><ul class="list">${out.slice(0, 100).map((x) => `<li><a class="mono" onclick="go('${link('c', x.t, x.c)}')">${esc(x.t)}.${esc(x.c)}</a><span class="muted small">${esc(x.n)}</span><span class="r muted small">${esc(tdName(x.t))}</span></li>`).join('')}</ul></div></div>`;
}
/* 폴더 · 설정 — 근거 자료 넣기 (끌어다 놓기 · 파일 고르기 · 붙여 넣기 → 미리보기 → 저장) */
let EVP = [], evHomeSel = '', evPasteOpen = false, evSavedOpen = false;
const evHomeKind = { ws: '작업공간', manual: '사양서 폴더', root: '연결한 폴더', dir: '폴더' };
function evHomesSorted() {
  const ord = { ws: 0, manual: 1, dir: 2, root: 3 };
  return [...EV.homes].sort((a, b) => (evSrcIn(b) ? 1 : 0) - (evSrcIn(a) ? 1 : 0) || (b.has ? 1 : 0) - (a.has ? 1 : 0) || (ord[a.kind] ?? 9) - (ord[b.kind] ?? 9) || String(a.ref).localeCompare(String(b.ref)));
}
/* 저장할 곳 = 프로젝트(묶음이면 묶은 이름) — 같은 프로젝트의 자리(폴더)가 여럿이면 자료가 이미 있는 곳 → 작업공간 → 사양서 폴더 순으로 한 곳에 모은다 */
const evProjOf = (h) => evP(h.project);
const evProjHomes = (p) => evHomesSorted().filter((h) => evProjOf(h) === p).sort((a, b) => (b.n || 0) - (a.n || 0));
const evMembers = (p) => (DEMO ? [] : Object.keys(PMERGE).filter((r) => PMERGE[r] === p));
/* 저장할 곳 목록 — 묶음마다 [묶음 전체 · 묶은 프로젝트 하나씩] + 묶지 않은 프로젝트.
 * 파일을 둘 폴더는 자동: 그 대상 자료가 이미 있는 폴더 → 작업공간 → 사양서 폴더 → 그 밖 */
let evTgtSel = ls.get('sf.evtgt') || '';
function evTargets() {
  const ord = { ws: 0, manual: 1, dir: 2, root: 3 };
  const mk = (key, title, extra) => {
    const pool = evTgtPool(key), v = key.slice(2), srcs = EV.srcs.filter((x) => evSrcTgt(x) === key);
    let homes = EV.homes.filter((h) => (key[0] === 'g' ? evP(h.project) === v : h.project === v));
    if (!homes.length) { const hr = new Set(pool.map((s) => (evHomeFor(s) || {}).ref).filter(Boolean)); homes = EV.homes.filter((h) => hr.has(h.ref)); }
    const cnt = (h) => srcs.filter((x) => x.home === h.ref).length;
    homes = [...homes].sort((a, b) => cnt(b) - cnt(a) || (b.n || 0) - (a.n || 0) || (ord[a.kind] ?? 9) - (ord[b.kind] ?? 9) || String(a.ref).localeCompare(String(b.ref)));
    return { key, title, pool, homes, n: srcs.length, proj: key[0] === 'g' ? EV_GRP + v : v, ...extra };
  };
  const raws = [...new Set([...L.map((s) => s.projectRaw), ...EV.srcs.map((x) => evSrcTgt(x)).filter((k) => k[0] === 'r').map((k) => k.slice(2))])].filter(Boolean);
  const groups = DEMO ? [] : [...new Set(raws.map((r) => PMERGE[r]).filter(Boolean))].sort((a, b) => pName(a).localeCompare(pName(b)));
  const out = [];
  groups.forEach((g) => {
    const mem = raws.filter((r) => PMERGE[r] === g).sort((a, b) => pName(a).localeCompare(pName(b)));
    out.push(mk('g:' + g, `${pName(g)} — 묶음 전체`, { members: mem, grp: g }));
    mem.forEach((r) => out.push(mk('r:' + r, pName(r), { members: [], grp: g, group: g })));
  });
  raws.filter((r) => !PMERGE[r] || DEMO).sort((a, b) => pName(a).localeCompare(pName(b))).forEach((r) => out.push(mk('r:' + r, pName(r), { members: [], grp: '' })));
  return out.filter((t) => t.pool.length || t.n);
}
function evPickTgt() {
  const ts = evTargets();
  let t = ts.find((x) => x.key === evTgtSel);
  if (!t) { t = ts.find((x) => x.n) || ts.find((x) => x.key[0] === 'g') || ts[0] || null; evTgtSel = t ? t.key : ''; }
  evHomeSel = t && t.homes.length ? t.homes[0].ref : '';
  return t;
}
function evSettingsHtml() {
  if (!IDX) return '';
  if (!evData()) return `<div class="card" id="evset" style="margin-top:14px"><div class="ch">근거 자료 — 회의록 · 교육 보고서</div><div class="cb"><span class="muted small">근거 기능을 쓰려면 동기화를 한 번 해 주세요.</span> <button class="btn" style="margin-left:8px" onclick="document.getElementById('syncNow').click()">지금 동기화</button></div></div>`;
  const tSel = evPickTgt(), ts = evTargets();
  const nCand = evScopeItems().filter((x) => x.st === 'cand').length;
  const hSel = EV.homes.find((h) => h.ref === evHomeSel);
  const mine = tSel ? EV.srcs.filter((x) => evSrcTgt(x) === tSel.key) : [];
  const pl = evResetPlan(tSel);
  const opt = (t, sub) => `<option value="${esc(t.key)}"${tSel && t.key === tSel.key ? ' selected' : ''}>${sub ? '　└ ' : ''}${esc(t.title)}${t.key[0] === 'g' ? ` (${t.members.map(pName).join(' + ')})` : ''} · 사양서 ${t.pool.length}${t.n ? ` · 자료 ${t.n}건` : ''}</option>`;
  const optHtml = [...new Set(ts.map((t) => t.grp))].map((g) => (g
    ? `<optgroup label="묶음 ${esc(pName(g))}">${ts.filter((t) => t.grp === g).map((t) => opt(t, t.key[0] === 'r')).join('')}</optgroup>`
    : `<optgroup label="프로젝트">${ts.filter((t) => !t.grp).map((t) => opt(t, false)).join('')}</optgroup>`)).join('');
  const what = !tSel ? '' : tSel.key[0] === 'g' ? `묶은 프로젝트 ${tSel.members.map((r) => `<b>${esc(pName(r))}</b>`).join(' + ')} 의 사양서 <b>${tSel.pool.length}개</b>에 근거를 잇습니다 — 두 프로젝트에 걸친 회의 · 교육 자료에.`
    : `<b>${esc(tSel.title)}</b> 사양서 <b>${tSel.pool.length}개</b>에만 근거를 잇습니다${tSel.group ? ` — 묶음 「${esc(pName(tSel.group))}」 의 다른 프로젝트에는 잇지 않습니다` : ''}.`;
  return `<div class="card" id="evset" style="margin-top:14px"><div class="ch">근거 자료 — 회의록 · 교육 보고서 <span class="muted">넣은 자료 ${EV.srcs.length}건${nCand ? ` · 확인 대기 후보 ${nCand}건` : ''}</span><a class="r small" onclick="go('#/evidence')">근거 확인 →</a></div><div class="cb">
    <div class="muted small">AI 결과를 붙여 넣으면 AI 가 이은 사양서에 바로 잇고, 노션에서 내보낸 글을 넣으면 화면 이름 · 컬럼 말로 사양서 후보를 찾습니다.<br>파일은 이 PC 의 프로젝트 폴더 <code>_근거</code> 에만 저장되고 밖으로 나가지 않습니다.${DEMO ? ' <b>예시 데이터는 화면에만 반영됩니다.</b>' : ''}</div>
    <div class="evtgt"><div class="evtgth"><span class="evstep">1</span><b>저장할 곳</b><span class="muted small">먼저 고르세요 — 근거를 어느 프로젝트 사양서에 이을지 정합니다. 프롬프트 · 저장 · 초기화가 모두 이 기준입니다.</span></div>
      <div class="evtgtr"><select id="evTgt" aria-label="저장할 곳">${optHtml}</select>
        <button class="btn evreset" id="evReset" type="button"${pl && pl.any ? '' : ' disabled'} title="고른 저장할 곳으로 넣은 자료와 그 근거를 모두 지웁니다 — 지우기 전에 한 번 더 묻습니다">근거 초기화</button></div>
      ${tSel ? `<div class="evtgtd">${what}<br><span class="muted small">넣은 자료 ${mine.length}건 · 파일 위치 <code>${esc(evHomeTxt(hSel))}</code> (자동 — 이 대상 자료가 있는 폴더 → 작업공간 → 사양서 폴더 순)</span></div>` : '<div class="evtgtd muted small">사양서가 있는 프로젝트가 없습니다 — 폴더를 연결하고 동기화해 주세요.</div>'}</div>
    <div class="evai ai-link"><div class="evaih"><b>AI 로 정리해서 넣기</b><span class="chip evaic">추천</span></div>
      <div class="ai-lines small"><span>AI 로 정리하는 일은 「AI 정리」 화면에 모았습니다.</span><span>회의록을 AI 에 맡기고 결과를 붙여 넣으면 사양서에 바로 이어집니다.</span></div>
      <button class="btn sm pri" type="button" onclick="go('#/ai/ev')">AI 정리 열기</button></div>
    <div class="evsub">또는 노션에서 내보낸 파일 그대로 넣기 — 화면 이름 · 컬럼 말로 후보를 찾고, 맞음 · 아님으로 확인합니다.</div>
    <div class="evdrop" id="evDrop"><svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
      <div><b>여기에 끌어다 놓기</b><span>노션 페이지 ⋯ → 내보내기 → Markdown 으로 받은 <code>.md</code> 파일(여러 개) 또는 <code>.zip</code></span></div>
      <button class="btn sm" id="evPick" type="button">파일 고르기</button><input type="file" id="evFile" multiple accept=".md,.txt,.markdown,.zip" hidden></div>
    <details class="evpaste" id="evPasteBox"${evPasteOpen ? ' open' : ''}><summary>+ 붙여 넣기 — 노션 페이지에서 Ctrl + A → Ctrl + C 한 글</summary>
      <textarea id="evPaste" rows="6" placeholder="노션 페이지 글을 여기에 Ctrl + V — 한 번에 회의 한 편"></textarea>
      <div class="evprow"><input id="evUrl" placeholder="노션 주소 (선택) — 페이지 ⋯ → 링크 복사"><button class="btn sm pri" id="evRead" type="button">읽기</button></div></details>
    <div id="evPrev">${evPrevHtml()}</div>
    ${mine.length ? `<details class="evsaved" id="evSavedBox"${evSavedOpen ? ' open' : ''}><summary>「${esc(tSel.title)}」 로 넣은 자료 ${mine.length}건</summary>${evSrcList(mine)}</details>` : ''}
  </div></div>`;
}
function evPrevHtml() {
  if (!EVP.length) return '';
  const tg = evPickTgt();
  const have = new Set(tg ? EV.srcs.filter((x) => evSrcTgt(x) === tg.key).map((x) => x.id) : []); // 같은 저장할 곳으로 이미 넣은 것
  const idOf = (d) => (tg ? evIdFor(tg, d.id) : d.id);
  const on = EVP.filter((p) => p.on).length;
  return `<div class="evpl"><div class="evplh"><b>읽은 자료 ${EVP.length}건</b> <span class="muted small">저장할 것만 체크 · 날짜를 못 찾은 것은 골라 주세요</span><span class="r"><button class="btn sm ghost" id="evClr" type="button">비우기</button><button class="btn sm pri" id="evSave" type="button"${on ? '' : ' disabled'}>저장 ${on}건</button></span></div>
    ${EVP.map((p, i) => `<div class="evpi"><input type="checkbox" data-evp="${i}"${p.on ? ' checked' : ''}${p.d.isList ? ' disabled title="목록 페이지는 회의 · 교육 내용이 없어 저장하지 않습니다 — 노션에서 「하위 페이지 포함」을 켜고 다시 내보내 주세요"' : ' title="저장할 것"'}><span class="evd">${p.d.date ? esc(p.d.date) : `<input type="date" data-evdate="${i}" title="날짜를 못 찾았습니다 — 골라 주세요">`}</span><span class="evt">${esc(p.d.time || '')}</span><span class="chip evkind">${esc(p.d.kind)}</span><b class="evtt" title="${esc(p.name || '')}">${esc(p.d.title)}</b>
      <span class="evc">결정 ${p.d.n.dec} · 액션 ${p.d.n.act} · 질의 ${p.d.n.q}${p.d.n.req ? ` · 요청 ${p.d.n.req}` : ''} · 줄 ${p.d.lines.length}</span>${have.has(idOf(p.d)) ? '<span class="chip warn" title="같은 날짜 · 제목의 자료가 이미 있습니다 — 저장하면 새 글로 바꿉니다(이어 둔 것은 그대로)">이미 있음 · 바꿈</span>' : ''}${p.d.isList ? `<span class="chip warn" title="하위 페이지 링크 ${p.d.pageLinks}개만 있는 목록 페이지입니다 — 링크된 회의 · 교육 페이지 내용은 이 내보내기에 들어 있지 않아 저장하지 않습니다. 노션 ⋯ → 내보내기에서 「하위 페이지 포함」을 켜고 다시 받은 .zip 을 넣어 주세요.">목록 페이지 · 링크 ${p.d.pageLinks} · 저장 안 함</span>` : !p.d.lines.length ? '<span class="chip warn" title="결정 · 액션 · 질의 · 내용 줄을 하나도 읽지 못했습니다">읽은 줄 없음</span>' : ''}${evUrl(p.d.url) ? '<span class="chip" title="노션 주소가 있습니다">노션</span>' : ''}${p.ai ? `<span class="chip evaic" title="${esc([...new Set(p.ai.map((a) => a.spec.name))].join(' · ') || 'AI 가 이은 사양서가 없습니다')}">AI 연결 ${p.ai.length}줄 · 사양서 ${p.nRef}</span>` : ''}${p.miss && p.miss.length ? `<span class="chip warn" title="사양서 목록에서 찾지 못해 잇지 않습니다:\n${esc(p.miss.join('\n'))}">못 찾은 화면 ${p.miss.length}</span>` : ''}${p.lost && p.lost.length ? `<span class="chip warn" title="저장할 글에서 이 줄을 찾지 못해 잇지 않습니다(너무 짧은 줄 등) — 저장 뒤 사양서 근거 탭의 「근거 직접 추가」로 넣어 주세요:\n${esc(p.lost.join('\n'))}">못 이은 줄 ${p.lost.length}</span>` : ''}</div>`).join('')}</div>`;
}
function evAddText(text, name, url) {
  if (!String(text || '').trim()) return false;
  const d = SF.evParse(String(text), name || '');
  if (evUrl(url)) d.url = evUrl(url);
  // 읽은 줄이 없는 글(노션 폴더 페이지 · 목차만 있는 글)은 처음부터 「저장 안 함」 — 미리 보기에서 다시 켤 수 있음
  const o = { name: name || '붙여 넣은 글', d, on: d.lines.length > 0 && !d.isList };
  const k = EVP.findIndex((p) => p.d.id === d.id);
  if (k >= 0) EVP[k] = o; else EVP.push(o);
  return true;
}
async function evAddFiles(files) {
  let n = 0, bad = [];
  for (const f of files) {
    try {
      if (/\.zip$/i.test(f.name)) { const xs = SF.evUnzip(await f.arrayBuffer()); xs.forEach((x) => { if (evAddText(x.text, x.name)) n++; }); if (!xs.length) bad.push(f.name + '(안에 .md 없음)'); }
      else if (/\.(md|txt|markdown)$/i.test(f.name)) { if (evAddText(SF.decode(await f.arrayBuffer()), f.name)) n++; else bad.push(f.name + '(빈 파일)'); }
      else bad.push(f.name);
    } catch (e) { console.warn(e); bad.push(f.name + '(읽기 실패)'); }
  }
  evPrevDraw();
  const nList = EVP.filter((p) => p.d.isList).length;
  toast(`${n}건 읽음${bad.length ? ` · 못 읽음: ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? ` 외 ${bad.length - 3}` : ''}` : ''}${nList ? ` · 목록 페이지 ${nList}건은 내용이 없어 저장하지 않습니다 — 노션에서 「하위 페이지 포함」을 켜고 다시 내보내 주세요` : ' — 확인 후 「저장」'}`);
}
/* ---- AI 결과 붙여 넣기 — 프롬프트 복사 → AI(Claude 등)에 회의록 파일과 함께 → 결과를 통째로 붙여 넣기 → 자료 저장 + 사양서에 바로 이음(맞음) ----
 * 형식(@@근거 v1): 「=== 자료」 블록마다 머리(날짜: · 시간: · 종류: · 제목: · 노션: · 참석: · 모듈: · 요약:) + 줄 「[결정] 글」 + 그 아래 「→ 화면 이름 [ID] | 이유」 */
const EV_AIK = { 결정: 'dec', 합의: 'dec', 확정: 'dec', 요청: 'req', 요구: 'req', 질의: 'q', 질문: 'q', 문의: 'q', 답변: 'a', 회신: 'a', 액션: 'act', 조치: 'act', 후속: 'act', 할일: 'act', 내용: 'note', 참고: 'note', 메모: 'note' };
const EV_AIW = { dec: '결정', req: '요청', q: '질의', a: '답변', act: '액션', note: '' };
const evAiPool = (t) => (t ? t.pool : []);
/* 자료 id — 묶음에 든 프로젝트 · 묶음 전체로 넣을 때는 대상마다 따로(같은 회의를 묶음 · 낱낱으로 넣어도 서로 덮지 않게). 묶지 않은 프로젝트는 그대로 */
const evIdFor = (t, id) => (t && (t.key[0] === 'g' || t.group) && !String(id).includes('~') ? `${id}~${SF.hash(t.key).slice(0, 4)}` : id);
const evAiId = (s) => (s.programId && s.programId !== '미정' ? s.programId : s.reqId || 'ID미정');
const evAiRef = (s) => `${s.name} [${evAiId(s)}]`;
/* 사양서 한 건 설명 — AI 가 화면 이름 없이도 회의 내용과 맞춰 보게 · 한 칸씩 짧게
 * 회의록은 화면을 업무 말(「수주납기일 변경 화면」 「자재수급계획현황표」)과 문제 · 결정으로 부른다 → 사양서의
 * 개요(무엇) · 메뉴 · 배경(누가 · 왜 — 3.기능사양 「프로세스 및 배경」) · 바뀐 것 · 요청 · 결정(_대화메모) · 이력(날짜) · 화면 말 을 준다 */
function evAiDesc(s, df) {
  const one = (t, n) => trim(String(t || '').replace(/`/g, '').replace(/\s+/g, ' ').replace(/^[-*•·\d.)\s]+/, '').trim(), n);
  const uniq = (a) => [...new Set(a.map((x) => String(x || '').trim()).filter(Boolean))];
  const out = [];
  // 개요 — 「1. …를 조회합니다. 2. …」 처럼 번호 여러 줄이면 이어 붙인다
  const ov = one(String(s.overview || '').split(/\n+/).map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean).join(' '), 200) || one(s.screenDesc, 200);
  if (ov && evNz(ov) !== evNz(s.name)) out.push(`개요: ${ov}`);
  const menu = one(String(s.menu || '').split(/\s+—\s+/)[0], 60);
  const dev = one(String(s.devStyle || '').replace(/^개발 방식:\s*/, '').split(/\s+—\s+/)[0], 40);
  if ((menu && !/^메뉴\s*없음/.test(menu)) || dev) out.push([menu && !/^메뉴\s*없음/.test(menu) ? `메뉴: ${menu}` : '', dev ? `방식: ${dev}` : ''].filter(Boolean).join(' · '));
  // 배경 — 3.기능사양 「업무 흐름 - 프로세스 및 배경」 아래 줄(누가 · 왜). 없으면 머리줄을 뺀 첫 줄들
  const HEADL = /^\s*\d+(-\d+)*\.\s|업무\s*흐름\s*-|^\s*[[■]/;
  const bg = []; let inBg = false;
  for (const l of s.func) {
    if (/업무\s*흐름\s*-/.test(l)) { inBg = /배경|프로세스/.test(l) && !/프로그램/.test(l); continue; }
    if (inBg && !HEADL.test(l)) bg.push(l);
  }
  // 배경이 없고 개요가 있으면 기능 첫 줄(화면 열기 · 기본값 따위)은 매핑에 도움이 안 돼 뺀다
  const fn = (bg.length ? bg : ov ? [] : s.func.filter((l) => !HEADL.test(l))).map((l) => one(l, 110)).filter((l) => l.length >= 8 && !/^(없음|-|해당\s*없음)$/.test(l)).slice(0, bg.length ? 3 : 2);
  if (fn.length) out.push(`${bg.length ? '배경' : '주요 기능'}: ${fn.join(' / ')}`);
  const add = uniq(s.columns.filter((c) => c.change === '추가').map((c) => c.label)), chg = uniq(s.columns.filter((c) => c.change === '변경').map((c) => c.label));
  const nt = uniq((s.newTables || []).map((t) => (typeof t === 'string' ? t : t.name || t.id)));
  const ch = [add.length ? `추가 ${add.slice(0, 10).join(', ')}${add.length > 10 ? ` 외 ${add.length - 10}` : ''}` : '', chg.length ? `변경 ${chg.slice(0, 8).join(', ')}${chg.length > 8 ? ` 외 ${chg.length - 8}` : ''}` : '', nt.length ? `새 테이블 ${nt.slice(0, 4).join(', ')}` : ''].filter(Boolean);
  if (ch.length) out.push(`바뀐 것: ${ch.join(' · ')}`);
  // 요청 · 결정 — _대화메모.md 의 「요청」 「결정」 묶음 아래 줄(날짜 붙여) · 코드 · 경로는 걷어 내고 짧게
  const req = [], dec = [];
  if (s.memo) {
    let d = '', grp = '';
    for (const raw of String(s.memo).split(/\r?\n/)) {
      const hm = raw.match(/^#{1,3}\s*(20\d\d-\d\d-\d\d)/); if (hm) { d = hm[1]; grp = ''; continue; }
      const top = raw.match(/^[-*]\s*(.*)$/);
      if (top) { const t = top[1]; grp = /^(요청|컨설턴트\s*요청)/.test(t) ? 'req' : /^결정/.test(t) ? 'dec' : ''; const rest = t.replace(/^[^:：]*[:：]\s*/, ''); if (grp && rest && rest !== t) (grp === 'req' ? req : dec).push([d, rest]); continue; }
      const sub = raw.match(/^\s{2,}(?:[-*]|\d+[.)])\s*(.*)$/);
      if (sub && grp) (grp === 'req' ? req : dec).push([d, sub[1]]);
    }
  }
  // 업무 말만 남김 — 영문 · 긴 숫자(메시지 코드 · 테이블 · WF) 든 괄호와 「 — · ·」 토막은 뺀다
  const asc = (x) => (x.match(/[A-Za-z0-9_'.]/g) || []).length / Math.max(1, x.replace(/\s/g, '').length);
  const clean = (t) => one(String(t).replace(/\*\*/g, '').replace(/\([^()]*(?:[A-Za-z]|\d{4,})[^()]*\)/g, '').split(/\s+(?:—|·|=)\s+/).filter((x, i) => x.trim() && (i === 0 ? asc(x) < 0.6 : asc(x) < 0.35 && !/\d{5,}/.test(x))).join(' · ').replace(/[\s·→:,]+$/, ''), 90);
  const memoLine = (a, n) => { let pd = ''; return a.filter(([, t]) => !/^\**\s*(목업|산출물|단위\s*테스트|검사|초안|확정본?)(?=[\s:：(]|$)/.test(t)).map(([d, t]) => [d, clean(t)]).filter(([, t]) => t.length >= 6).slice(0, n).map(([d, t]) => { const p = d && d !== pd ? `(${d}) ` : ''; pd = d; return p + t; }).join(' / '); };
  const rq = memoLine(req, 3), dc = memoLine(dec, 3);
  if (rq) out.push(`요청: ${rq}`);
  if (dc) out.push(`결정: ${dc}`);
  // 이력 — 0.변경이력 날짜 줄(최근 3) · 회의 날짜와 맞춰 보게
  const hs = (s.history || []).filter((h) => h[0] && h[1]).slice(-3).map((h) => `${String(h[0]).slice(0, 10)} ${one(h[1], 80)}`);
  if (hs.length) out.push(`이력: ${hs.join(' / ')}`);
  // 화면 말 — 이 프로젝트에서 드문 컬럼 라벨(흔한 말 · 이름에 든 말 · 이미 쓴 말 빼고)
  const nz = evNz(s.name), seen = new Set([...add, ...chg].map(evNz));
  const kw = uniq(s.columns.map((c) => String(c.label || '').trim())).filter((l) => { const z = evNz(l); if (z.length < 3 || /^[a-z][A-Za-z0-9]*$/.test(l) || seen.has(z) || nz.includes(z) || EV_GEN.test(l.replace(/\s/g, '')) || (df[s.project + '\u0001' + z] || 0) > 4) return false; seen.add(z); return true; }).slice(0, 12);
  if (kw.length) out.push(`화면 말: ${kw.join(', ')}`);
  // 테이블 — 쓰는 테이블의 한글 이름(테이블 사전 → 사양서) · 회의는 테이블을 한글 이름으로 부른다
  const tn = uniq(s.tables.map((t) => { const n = tdName(t.id, s.project) || (!t.nameFrom && t.name) || ''; return n ? `${n}(${t.id})` : ''; })).slice(0, 6);
  if (tn.length) out.push(`테이블: ${tn.join(', ')}`);
  return out;
}
function evAiPrompt(t) {
  const pool = [...evAiPool(t)].sort((a, b) => String(a.module).localeCompare(String(b.module)) || String(a.name).localeCompare(String(b.name)));
  const df = {};
  L.forEach((s) => new Set(s.columns.map((c) => evNz(c.label))).forEach((z) => { if (z) { const k = s.project + '\u0001' + z; df[k] = (df[k] || 0) + 1; } }));
  const list = pool.map((s) => [`- ${s.module || '-'} · ${evAiRef(s)}${s.programType ? ` · ${s.programType.split('(')[0].trim()}` : ''}${s.base && s.base.length ? ` · 기준 화면 ${s.base.join(', ')}` : ''}${s.reqId && s.reqId !== evAiId(s) ? ` · 요구ID ${s.reqId}` : ''}`,
    ...evAiDesc(s, df).map((l) => `  ${l}`)].join('\n')).join('\n');
  return `너는 ERP 구축 프로젝트의 회의록 · 교육 자료에서 「프로그램사양서의 근거」를 뽑는 도우미다.
이 메시지에 첨부한 파일(노션 내보내기 .md · 워드 .docx · PDF · 메모 · 붙여 넣은 글)을 모두 읽고,
아래 「사양서 목록」의 화면과 이어지는 결정 · 요청 · 질의 · 답변 · 액션을 찾아 「출력 형식」 그대로만 답하라.

[규칙]
1. 회의 · 교육 한 편 = 「=== 자료」 블록 하나. 한 파일에 날짜가 다른 회의가 여럿이면 날짜마다 블록을 나눈다.
   하위 페이지 링크(목차)만 있는 파일은 건너뛴다.
2. 머리: 날짜는 YYYY-MM-DD(모르면 비움) · 시간은 14:00~15:30 꼴(없으면 비움) · 종류는 회의 / 교육 / 메모 중 하나(섞이면 제목에 가까운 것) ·
   제목은 원문 제목 · 노션은 파일 안의 노션 주소, 없으면 파일 이름 끝 32자리 영문 · 숫자(노션 페이지 id)로 https://www.notion.so/<32자리> (둘 다 없으면 비움) ·
   참석은 참석자 · 강사 · 교육 대상(없으면 비움) · 모듈은 다룬 업무(영업 · 구매 · 재고 · 생산 · 품질 따위, 없으면 비움) · 요약은 한 줄.
3. 줄은 「[종류] 글」 한 줄에 한 문장. 종류 = 결정 · 요청 · 질의 · 답변 · 액션 · 내용 중 하나(다른 말 — 이슈 · 확인 · 결정사항 — 은 쓰지 않는다).
   「질의: … / 답변: …」 처럼 한 줄에 둘이면 [질의] · [답변] 두 줄로 나눈다.
   글은 원문 문장을 거의 그대로(300자 이내) 쓴다 — 지어내거나 여러 문장을 합치지 않는다. 줄 안에서 줄을 바꾸지 않는다.
4. 사양서와 이어지는 줄 바로 아래에 「→ 화면 이름 [ID] | 이유」 를 쓴다. 여러 화면이면 → 줄을 여러 개 쓴다.
   「화면 이름 [ID]」 는 사양서 목록에 있는 그대로 복사한다(목록에 없는 화면은 쓰지 않는다).
   회의록에는 화면 이름 · ID 가 거의 나오지 않는다. 화면은 업무 말로 부른다 — 「(S)」 없이, 띄어 쓰기 · 끝말이 다르게
   (「수주납기일 변경 화면」 = 수주납기일변경관리(S) · 「자재수급계획현황표」 = 자재수급계획현황(S)), 옛 이름 · 표준 화면 이름 · 출력물 이름으로도 부른다.
   그래서 아래 순서로 견준다.
   ① 줄이 든 소제목(「### 6. 수주납기일 변경 화면 개선」)과 문장의 업무 · 화면 말 ↔ 목록의 화면 이름 · 개요 · 메뉴
   ② 회의의 요구 · 문제 · 결정(컬럼 추가 · 삭제, 조회조건, 첨부, 출력, 저장 방식) ↔ 목록의 요청 · 결정 · 바뀐 것 · 배경
   ③ 회의 날짜 ↔ 목록의 요청 · 결정 · 이력 날짜(같은 날이나 며칠 뒤면 강한 단서 · 회의가 사양서보다 몇 달 앞이면 그 화면을 만든 까닭일 수 있다)
   ④ 회의의 컬럼 · 조건 이름 ↔ 화면 말
   분명히 그 화면 이야기이면 잇는다. 같은 업무의 화면이 여럿이면(등록 · 조회 · 팝업) 내용(조회인지 등록인지, 바뀐 것)이 맞는 쪽만.
   시연 순서 · 일정 · 환경(운영DB · 계정) · 표준 기능 소개처럼 사양서와 상관없는 줄은 잇지 않는다. 애매하면 잇지 않는다.
   이유는 40자 안팎 — 회의의 어느 말이 사양서의 어느 칸(개요 · 요청 · 결정 · 바뀐 것 · 이력)과 맞는지.
5. 사양서와 이어지는 줄은 종류와 상관없이 빠짐없이 쓴다. 이어지지 않는 줄은 결정 · 요청만 남긴다(나머지는 뺀다).
   같은 결정이 본문과 「결정사항」 표 · 목록에 두 번 나오면 더 자세한 한 줄만 쓴다(같은 뜻을 두 번 쓰지 않는다).
6. 답 전체를 코드 블록 하나(\`\`\`) 안에 쓴다. 코드 블록 앞뒤에 설명을 쓰지 않는다. 첫 줄 「@@근거 v1」, 끝 줄 「@@끝」.

[출력 형식] (아래 글과 화면은 모양을 보이기 위한 예)
\`\`\`
@@근거 v1
=== 자료
날짜: 2026-11-30
시간: 14:00~15:00
종류: 회의
제목: 영업 업무 회의
노션: https://www.notion.so/…
참석: 영업팀, 컨설턴트
모듈: 영업
요약: 수주 화면 납기 관리 방식 결정
[결정] 수주현황 화면에 변경 납기일 컬럼을 추가하고 마지막 변경 1건만 보인다.
→ 수주현황조회(S) [SDSOQUI0000] | 변경 납기일 컬럼 추가 결정
[질의] 납기를 바꾼 이력은 어디서 보는가?
[답변] 수주납기일변경관리 화면에서 이력 팝업으로 본다.
→ 수주납기일변경관리(S) [SDSOMUI0000] | 납기 변경 이력 조회 위치
[결정] 다음 주부터 주간 회의를 화요일로 옮긴다.
=== 자료
…
@@끝
\`\`\`

[사양서 목록] ${t.key[0] === 'g' ? `${pName(t.grp)} (${t.members.map(pName).join(' + ')})` : t.title} · ${pool.length}개
(첫 줄 = 모듈 · 화면 이름 [ID] · 유형 · 기준 화면 / 아래 줄 = 개요(무엇을 하는 화면) · 메뉴 · 방식(신규 · 수정) · 배경(누가 · 왜) ·
 바뀐 것(기준 화면 대비 추가 · 변경 컬럼) · 요청 · 결정(컨설턴트 대화 메모 · 괄호 안 날짜) · 이력(변경이력 날짜) · 화면 말(이 화면에만 있는 컬럼) · 테이블(쓰는 테이블 한글 이름) — 사양서에 있는 것만)
${list || '- (없음)'}
`;
}
/* 화면 지목 「화면 이름 [ID]」 → 사양서 (ID 먼저 · 다음 이름) */
function evAiFind(raw, pool) {
  const r = String(raw || '').replace(/\*\*|`/g, '').trim(); if (!r) return null;
  const ids = [...r.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim().toUpperCase()).concat((r.match(/\b[A-Z]{2,}[A-Z0-9_]{4,}\b/g) || []).map((x) => x.toUpperCase())).filter((x) => x && !/^(ID\s*)?미정$/.test(x));
  const name = evNz(r.replace(/\[[^\]]*\]/g, ''));
  const byId = ids.length ? pool.filter((s) => [s.programId, s.reqId, ...(s.base || [])].some((v) => v && ids.includes(String(v).toUpperCase()))) : [];
  const own = byId.filter((s) => ids.includes(String(s.programId || '').toUpperCase()) || ids.includes(String(s.reqId || '').toUpperCase()));
  const c = own.length ? own : byId;
  if (c.length === 1) return c[0];
  const pick = (arr) => arr.find((s) => evNz(s.name) === name) || null;
  if (c.length > 1) return pick(c) || null;
  if (!name) return null;
  const ex = pool.filter((s) => evNz(s.name) === name); if (ex.length === 1) return ex[0];
  const nm = pool.filter((s) => name.length >= 4 && (evNz(s.name).includes(name) || name.includes(evNz(s.name))));
  return nm.length === 1 ? nm[0] : null;
}
/* AI 결과 글 → [{ meta, items:[{ k, t, refs:[{ raw, why, spec }] }] }] */
function evAiParse(text, pool) {
  const src = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/^\s*(?:>\s*)+/, '').replace(/^\s*```.*$/, '').replace(/\t/g, ' '));
  const docs = []; let d = null, it = null;
  const clean = (t) => String(t || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, '$1').replace(/\*\*|__|~~|`/g, '').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\s+/g, ' ').trim();
  const HK = { 날짜: 'date', 일시: 'date', 일자: 'date', 시간: 'time', 종류: 'kind', 구분: 'kind', 제목: 'title', 노션: 'url', 주소: 'url', url: 'url', 링크: 'url', 참석: 'people', 참석자: 'people', 강사: 'people', 모듈: 'modules', 요약: 'summary', 파일: 'file' };
  for (const l0 of src) {
    const l = l0.replace(/\*\*|__/g, '').trim(); if (!l) continue; // 「**날짜**: …」 · 「**[결정]** …」 처럼 굵게 쓴 것도
    if (/^@@/.test(l)) continue;
    if (/^={3,}\s*자료/.test(l) || /^#{1,4}\s*=*\s*자료\s*\d*\s*=*$/.test(l)) { d = { meta: {}, items: [] }; docs.push(d); it = null; continue; }
    if (!d) continue;
    const ar = l.match(/^[-*•]?\s*(?:→|->|=>|⇒|➜)\s*(.+)$/);
    if (ar) {
      if (!it) continue;
      const bar = ar[1].search(/\s[|｜]\s|[|｜]/); const left = bar >= 0 ? ar[1].slice(0, bar) : ar[1], right = bar >= 0 ? ar[1].slice(bar).replace(/^\s*[|｜]\s*/, '') : '';
      it.refs.push({ raw: clean(left), why: clean(right).replace(/^(이유|근거|까닭)\s*[:：]\s*/, '').slice(0, 200), spec: evAiFind(left, pool) });
      continue;
    }
    const im = l.match(/^[-*•]?\s*[[【]\s*([가-힣a-zA-Z][가-힣a-zA-Z\s]{0,7})\s*[\]】]\s*(.+)$/);
    if (im) {
      // 형식 밖 종류(「[결정사항]」 「[이슈]」 「[확인]」)도 버리지 않는다 — 버리면 아래 「→」 줄이 앞 줄에 붙어 엉뚱한 줄이 이어진다
      const kw = im[1].replace(/\s/g, '');
      const kk = EV_AIK[kw] || (/결정|합의|확정/.test(kw) ? 'dec' : /요청|요구/.test(kw) ? 'req' : /질|문의/.test(kw) ? 'q' : /답|회신/.test(kw) ? 'a' : /액션|조치|할일|후속|todo/i.test(kw) ? 'act' : 'note');
      let t = clean(im[2]).replace(/^(결정|요청|질의|질문|답변|액션|조치|내용)\s*[:：]\s*/, '');
      const inl = t.match(/^(.*?)\s+(?:→|=>|⇒|➜)\s+(.*\[[^\]]+\].*)$/); // 한 줄에 「글 → 화면 [ID] | 이유」 로 쓴 것
      const refs = [];
      if (inl) {
        t = inl[1].trim();
        const bar = inl[2].search(/[|｜]/), left = bar >= 0 ? inl[2].slice(0, bar) : inl[2], right = bar >= 0 ? inl[2].slice(bar + 1) : '';
        refs.push({ raw: clean(left), why: clean(right).replace(/^(이유|근거|까닭)\s*[:：]\s*/, '').slice(0, 200), spec: evAiFind(left, pool) });
      }
      // 짧은 줄도 넣는다 — 저장 글에서 빠지면(4자 미만) 아래 → 와 함께 「못 이은 줄」로 알린다
      it = { k: kk, t, refs }; if (t) d.items.push(it); else it = null;
      continue;
    }
    const hm = !d.items.length && l.match(/^[-*•]?\s*([가-힣A-Za-z]{1,4})\s*[:：]\s*(.*)$/);
    if (hm && HK[hm[1].toLowerCase()] !== undefined) { const v = clean(hm[2]); if (v && v !== '-' && !/^\(?(없음|모름|비움)\)?$/.test(v)) d.meta[HK[hm[1].toLowerCase()]] = v; continue; }
    if (it && !/^[-*•]?\s*[[【]/.test(l)) it.t = (it.t + ' ' + clean(l)).trim(); // 줄이 꺾여 이어진 글
  }
  return docs.filter((x) => x.items.length || x.meta.title);
}
/* 블록 하나 → 저장할 글(머리 + 줄) · 줄 id 를 이 글을 다시 읽어 맞춘다 */
function evAiDoc(b, n) {
  const m = b.meta, nd = SF.nDate ? SF.nDate(m.date) : '';
  const kind = /교육/.test(m.kind || '') ? '교육' : /메모/.test(m.kind || '') ? '메모' : m.kind ? String(m.kind).slice(0, 10) : /교육/.test(m.title || '') ? '교육' : '회의';
  const head = { date: nd || (/^\d{4}-\d{2}-\d{2}$/.test(m.date || '') ? m.date : ''), time: m.time || '', kind, title: m.title || `AI 정리 자료 ${n}`, people: m.people || '', modules: m.modules || '', url: evUrl(m.url) || (String(m.url || '').match(/\b[0-9a-f]{32}\b/i) ? 'https://www.notion.so/' + String(m.url).match(/\b[0-9a-f]{32}\b/i)[0] : ''), summary: m.summary || '', project: '', by: 'ai' };
  const body = `<!-- AI 결과 붙여 넣기로 넣은 글 — 원문에서 근거 줄만 정리한 것 -->\n${b.items.map((x) => `- ${EV_AIW[x.k] ? EV_AIW[x.k] + ': ' : ''}${x.t}`).join('\n')}\n`;
  const d = SF.evParse(SF.evDoc({ ...head, id: '', body }), '');
  d.by = 'ai';
  // 블록 줄 차례대로 읽은 줄과 짝 맞춤(「질의: … / 답변: …」 처럼 한 줄이 둘로 나뉘어도)
  const ln = d.lines; let j = 0;
  const links = [], lost = [];
  b.items.forEach((x) => {
    const z = evNorm0(x.t), hs = [];
    while (j < ln.length && z.includes(evNorm0(ln[j].t))) { hs.push(ln[j]); j++; }
    if (!hs.length) { const k = ln.findIndex((o) => evNorm0(o.t) === z); if (k >= 0) hs.push(ln[k]); }
    if (!hs.length && x.refs.some((r) => r.spec)) lost.push(x.t); // 저장 글에서 그 줄을 못 찾음(너무 짧은 줄 등) — 조용히 빠지지 않게 알린다
    x.refs.forEach((r) => { if (r.spec) hs.forEach((o) => links.push({ h: o.h, t: o.t, k: o.k, spec: r.spec, why: r.why || '' })); });
  });
  const miss = [...new Set(b.items.flatMap((x) => x.refs.filter((r) => !r.spec).map((r) => r.raw)))];
  const nRef = new Set(links.map((x) => x.spec.key)).size;
  return { name: 'AI 결과', d, on: d.lines.length > 0, ai: links, miss, lost, nRef };
}
const evNorm0 = (t) => String(t || '').replace(/\s+/g, '');
function evAiRead(text) {
  const tg = evPickTgt();
  if (!tg) { toast('저장할 곳을 고르세요'); return 0; }
  const pool = evAiPool(tg);
  const blocks = evAiParse(text, pool);
  if (!blocks.length) { toast('AI 결과를 읽지 못했습니다 — 「=== 자료」 블록과 「[결정] …」 줄이 있는지 확인해 주세요(프롬프트를 다시 복사해 쓰면 형식이 맞습니다)'); return 0; }
  let nl = 0, nm = 0, nlost = 0;
  blocks.forEach((b, i) => {
    const o = evAiDoc(b, i + 1);
    const k = EVP.findIndex((p) => p.d.id === o.d.id);
    if (k >= 0) EVP[k] = o; else EVP.push(o);
    nl += o.ai.length; nm += o.miss.length; nlost += o.lost.length;
  });
  evPrevDraw();
  toast(`AI 결과 ${blocks.length}건 읽음 · 이을 줄 ${nl}${nm ? ` · 목록에서 못 찾은 화면 ${nm}` : ''}${nlost ? ` · 너무 짧아 못 이은 줄 ${nlost}` : ''} — 확인 후 「저장」`);
  return blocks.length;
}
function evPrevDraw() { const el = $('evPrev'); if (!el) return; el.innerHTML = evPrevHtml(); bindEvPrev(); }
function bindEvPrev() {
  document.querySelectorAll('[data-evp]').forEach((c) => (c.onchange = () => { EVP[+c.dataset.evp].on = c.checked; evPrevDraw(); }));
  document.querySelectorAll('[data-evdate]').forEach((c) => (c.onchange = () => {
    const p = EVP[+c.dataset.evdate]; if (!p || !c.value) return;
    p.d.date = c.value; if (/^e[0-9a-f]+$/.test(p.d.id)) p.d.id = 'e' + SF.hash(p.d.date + '|' + p.d.title.replace(/\s/g, '')).slice(0, 12);
    evPrevDraw();
  }));
  if ($('evClr')) $('evClr').onclick = () => { EVP = []; evPrevDraw(); };
  if ($('evSave')) $('evSave').onclick = evSaveNow;
}
async function evSaveNow() {
  const D = evData(), tg = evPickTgt(), h = EV.homes.find((x) => x.ref === evHomeSel);
  if (!D || !tg || !h) return toast('저장할 곳을 고르세요');
  const pick = EVP.filter((p) => p.on); if (!pick.length) return toast('저장할 자료를 체크하세요');
  const exist = EV.srcs.filter((x) => x.home === h.ref);
  const base = h.ref + '/' + SF.EV_DIR + '/';
  const used = new Set(exist.map((x) => String(x.path || '').slice(base.length)));
  const docs = pick.map((p) => {
    // 자료 머리 project = 저장할 곳(묶음은 「묶음:이름」) · id 는 대상마다 따로
    const d = { ...p.d, project: tg.proj, id: evIdFor(tg, p.d.id) };
    const old = exist.find((x) => x.id === d.id);
    let parts;
    if (old && String(old.path || '').startsWith(base)) parts = old.path.slice(base.length).split('/');
    else {
      let f = SF.evFileName(d); const b = f.replace(/\.md$/, ''); let k = 2;
      while (used.has(SF.EV_SRC + '/' + f)) f = `${b}_${k++}.md`;
      parts = [SF.EV_SRC, f];
    }
    used.add(parts.join('/'));
    return { d, parts, text: SF.evDoc(d), ai: p.ai || null };
  });
  const btn = $('evSave'); if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
  try {
    if (!DEMO) await SF.evSaveSources(h.ref, docs.map((x) => ({ parts: x.parts, text: x.text })));
    docs.forEach((x) => {
      const s = { ...x.d, home: h.ref, path: base + x.parts.join('/'), file: x.parts[x.parts.length - 1] }; delete s.body;
      const k = D.sources.findIndex((o) => o.home === h.ref && o.id === s.id);
      if (k >= 0) D.sources[k] = s; else D.sources.push(s);
    });
    h.has = true; h.n = D.sources.filter((o) => o.home === h.ref).length;
    // AI 결과 — 이은 줄을 바로 「맞음」으로(이미 「아님」 한 것 · 메모는 그대로) · 같은 자료를 다시 넣으면 AI 가 전에 이은 것 중 이번에 없는 것은 뺀다
    const ai = docs.filter((x) => x.ai);
    if (ai.length) {
      await evStore(h.ref, (j) => {
        ai.forEach((x) => {
          const pre = x.d.id + '#', keep = new Set();
          x.ai.forEach((a) => {
            const k = pre + a.h + '@' + a.spec.key; keep.add(k);
            const l = { ...(j.links[k] || {}) }; if (l.st === 'no') return;
            Object.assign(l, { st: 'ok', t: a.t, k: a.k, n: a.spec.name, at: isoToday(), by: 'ai' });
            if (a.why) l.why = a.why;
            j.links[k] = l;
          });
          Object.keys(j.links).forEach((k) => { const v = j.links[k]; if (k.startsWith(pre) && !keep.has(k) && v && v.by === 'ai' && !v.memo) delete j.links[k]; });
        });
      });
    }
    EVP = []; evPersist(); buildEvidence();
    const ids = new Set(docs.map((x) => x.d.id));
    const nc = EV.items.filter((it) => it.home === h.ref && ids.has(it.src.id) && it.st === 'cand').length;
    const nok = EV.items.filter((it) => it.home === h.ref && ids.has(it.src.id) && it.st === 'ok' && it.by === 'ai').length;
    toast(`근거 자료 ${docs.length}건 저장${DEMO ? ' (예시 — 화면에만)' : ''}${ai.length ? ` · AI 가 이은 근거 ${nok}줄` : ''}${nc || !ai.length ? ` · 확인 대기 후보 ${nc}건` : ''}`);
    if (route()[0] === 'ai') {
      aiDone = { k: 'ev', h: `근거 자료 ${docs.length}건을 저장했습니다.`, l: [[ai.length ? `AI 가 이은 근거 ${nok}줄` : '', nc || !ai.length ? `확인 대기 후보 ${nc}건` : ''].filter(Boolean).join(' · '), '사양서 근거 탭과 근거 확인에 바로 보입니다.', DEMO ? '예시 데이터라 화면에만 반영했습니다.' : `파일: ${evHomeTxt(h)}`] };
      aiTxt = ''; renderAi();
    } else renderSettings('ev');
  } catch (e) { toast(e.message || String(e)); if (btn) { btn.disabled = false; btn.textContent = `저장 ${pick.length}건`; } }
}
function bindEvSettings() {
  const drop = $('evDrop'); if (!drop) return;
  $('evTgt').onchange = (e) => { evTgtSel = e.target.value; ls.set('sf.evtgt', evTgtSel); renderSettings('ev'); };
  $('evReset').onclick = () => evResetTgt();
  $('evPick').onclick = () => $('evFile').click();
  $('evFile').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) evAddFiles(fs); };
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; drop.classList.add('on'); }));
  ['dragleave', 'dragend'].forEach((t) => drop.addEventListener(t, (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('on'); }));
  drop.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('on');
    const fs = [...(e.dataTransfer.files || [])];
    if (fs.length) return evAddFiles(fs);
    const t = e.dataTransfer.getData('text/plain'); if (t && evAddText(t, '')) { evPrevDraw(); toast('끌어다 놓은 글을 읽었습니다 — 확인 후 「저장」'); }
  });
  $('evPasteBox').ontoggle = () => (evPasteOpen = $('evPasteBox').open);
  if ($('evSavedBox')) $('evSavedBox').ontoggle = () => (evSavedOpen = $('evSavedBox').open);
  $('evRead').onclick = () => {
    const t = $('evPaste').value;
    if (!t.trim()) { toast('노션 글을 붙여 넣어 주세요'); $('evPaste').focus(); return; }
    evAddText(t, '', $('evUrl').value); $('evPaste').value = ''; $('evUrl').value = '';
    evPrevDraw(); toast('읽었습니다 — 아래 목록에서 확인 후 「저장」');
  };
  bindEvPrev();
}

/* ---------------- 사양서 탭: 판 비교 · 표준 대비 · 비슷한 화면 ---------------- */
const DKIND = { ov: '요약', col: '화면 컬럼', tbl: '테이블', svc: '서비스', cmb: '콤보', logic: '로직', full: '본문' };
// 줄 짝 맞추기 열쇠 — 컬럼은 라벨, 테이블 · 서비스 · 콤보는 첫 낱말, 요약은 하나
const dKey = (k, t) => (k === 'col' ? t.split(' ← ')[0] : k === 'ov' ? 'ov' : /^(tbl|svc|cmb)$/.test(k) ? t.split(/\s/)[0] : null);
function revDiff(oldL, curL) {
  const res = {};
  Object.keys(DKIND).forEach((k) => {
    const o = oldL.filter((x) => x[0] === k).map((x) => x[1]), c = curL.filter((x) => x[0] === k).map((x) => x[1]);
    const os = new Set(o), cs = new Set(c);
    let add = c.filter((t) => !os.has(t)), del = o.filter((t) => !cs.has(t));
    const chg = [];
    if (dKey(k, '') !== null) {
      const dm = new Map(); del.forEach((t) => { const kk = dKey(k, t); if (!dm.has(kk)) dm.set(kk, t); });
      add = add.filter((t) => { const kk = dKey(k, t); if (dm.has(kk)) { chg.push([dm.get(kk), t]); dm.delete(kk); return false; } return true; });
      const used = new Set(chg.map((x) => x[0])); del = del.filter((t) => !used.has(t));
    }
    if (add.length || del.length || chg.length) res[k] = { add, del, chg };
  });
  const oh = new Set(oldL.filter((x) => x[0] === 'hist').map((x) => x[1]));
  res.hist = curL.filter((x) => x[0] === 'hist' && !oh.has(x[1])).map((x) => x[1]);
  return res;
}
let diffPick = {};
function tabDiff(s) {
  const olds = [...s.olds].sort((a, b) => b.no - a.no);
  if (!olds.length) { $('tb').innerHTML = '<div class="empty">옛 판이 없습니다 — 판이 하나뿐인 사양서입니다.</div>'; return; }
  const no = olds.some((o) => o.no === diffPick[s.key]) ? diffPick[s.key] : olds[0].no;
  const o = olds.find((x) => x.no === no);
  const d = revDiff(o.lines || [], SF.oldLines(s));
  const ks = Object.keys(DKIND).filter((k) => d[k]);
  const n = (f) => ks.reduce((a, k) => a + d[k][f].length, 0);
  $('tb').innerHTML = `
    <div class="filterline"><span class="muted small">견줄 판</span><span class="seg">${olds.map((x) => `<button class="${x.no === no ? 'on' : ''}" data-dn="${x.no}">${esc(revName(x.no))}${x.date ? ` · ${esc(x.date.slice(5))}` : ''}</button>`).join('')}</span><span class="muted small">↔ 지금(${esc(revName(s.rev) || '현재')})</span></div>
    <div class="dsum"><span class="chip add">+ 추가 ${n('add')}</span><span class="chip chg">~ 바뀜 ${n('chg')}</span><span class="chip del">− 빠짐 ${n('del')}</span>${(o.lines || []).length ? '' : '<span class="chip warn">옛 판 내용을 읽지 못함 — 동기화를 다시 해 보세요</span>'}</div>
    ${ks.length ? ks.map((k) => `<div class="sec">${DKIND[k]} <span class="muted small" style="font-weight:500">+${d[k].add.length} · ~${d[k].chg.length} · −${d[k].del.length}</span></div><div class="dl">
      ${d[k].chg.map(([a, b]) => `<div class="dr chg"><span class="dm">~</span><div><div class="was">${esc(trim(a, 400))}</div><div>${esc(trim(b, 400))}</div></div></div>`).join('')}
      ${d[k].add.map((t) => `<div class="dr add"><span class="dm">+</span><div>${esc(trim(t, 400))}</div></div>`).join('')}
      ${d[k].del.map((t) => `<div class="dr del"><span class="dm">−</span><div>${esc(trim(t, 400))}</div></div>`).join('')}</div>`).join('')
      : '<div class="empty" style="padding:24px">내용 차이가 없습니다 (이력 줄만 다름).</div>'}
    ${d.hist.length ? `<div class="sec">이번 판에 더해진 변경 이력</div><div class="lines">${esc(d.hist.join('\n'))}</div>` : ''}
    <div class="muted small" style="margin-top:14px">요약 · 컬럼 · 테이블 · 서비스 · 콤보 · 로직 줄을 견줍니다. 같은 라벨(컬럼) · 같은 ID(테이블 · 서비스 · 콤보)는 「바뀜」 으로 묶습니다.</div>`;
  document.querySelectorAll('[data-dn]').forEach((b) => (b.onclick = () => { diffPick[s.key] = +b.dataset.dn; tabDiff(s); }));
}
const hasStd = (s) => s.base.length || s.columns.some((c) => c.change) || (s.newTables || []).length;
function tabStd(s) {
  const added = s.columns.filter((c) => c.change === '추가'), changed = s.columns.filter((c) => c.change === '변경');
  const nt = (s.newTables || []).map((t) => (typeof t === 'string' ? { id: t } : { id: t.id || t.name || '', name: t.name && t.id ? t.name : t.desc || '' })).filter((t) => t.id);
  const saves = s.tables.filter((t) => /[CUD]/.test(t.crud || ''));
  const baseSpec = (b) => L.find((o) => o.programId === b && o !== s);
  const sb = (s.sameBase || []).map((x) => ({ t: BYKEY[x.key], b: x.base })).filter((x) => x.t);
  const colT = (arr) => `<table class="t"><tr><th style="width:90px">자리</th><th style="width:170px">화면 이름</th><th style="width:240px">테이블.컬럼</th><th>설명</th></tr>${arr.map((c) => `<tr><td class="muted">${esc(c.area)}</td><td>${esc(c.label)}</td><td>${c.tbl && colOf(c) ? `<a class="mono small" onclick="go('${link('c', c.tbl, colOf(c))}')" title="컬럼 영향도">${esc(c.tbl)}.${esc(colOf(c))}</a>` : `<span class="muted">${esc(noColTxt(c))}</span>`}</td><td class="desc">${sent(esc(c.desc))}</td></tr>`).join('')}</table>`;
  $('tb').innerHTML = `
    <div class="stdsum">
      <div><b>기준 화면</b><span>${s.base.length ? s.base.map((b) => { const o = baseSpec(b); return o ? `<a class="chip id" onclick="go('${link('s', o.key)}')">${esc(b)}</a>` : `<span class="chip id">${esc(b)}</span>`; }).join(' ') : '<span class="muted">없음 — 새로 만든 화면</span>'}</span></div>
      ${s.devStyle ? `<div><b>개발 방식</b><span>${esc(s.devStyle.replace('개발 방식: ', ''))}</span></div>` : ''}
      <div><b>바꾼 양</b><span><span class="chip add">+ 추가 ${added.length}</span> <span class="chip chg">~ 변경 ${changed.length}</span>${nt.length ? ` <span class="chip">새 테이블 ${nt.length}</span>` : ''}</span></div>
    </div>
    ${added.length ? `<div class="sec">추가한 컬럼 ${added.length}</div>${colT(added)}` : ''}
    ${changed.length ? `<div class="sec">변경한 컬럼 ${changed.length}</div>${colT(changed)}` : ''}
    ${!added.length && !changed.length ? '<div class="muted" style="margin:14px 0">사양서에 「추가 · 변경」 표시가 된 컬럼이 없습니다.</div>' : ''}
    ${nt.length ? `<div class="sec">새로 만든 테이블 ${nt.length}</div><div class="tgrid">${nt.map((t) => `<span>${tblHtml(t.id)} <span class="muted small">${esc(t.name || '')}</span></span>`).join('')}</div>` : ''}
    ${saves.length ? `<div class="sec">값을 저장하는 테이블 <span class="muted small" style="font-weight:500">C · U · D</span></div><div class="tgrid">${saves.map((t) => `<span>${tblHtml(t.id)}${crudHtml(t.crud)}</span>`).join('')}</div>` : ''}
    ${sb.length ? `<div class="sec">같은 기준 화면을 쓴 다른 사양서 ${sb.length}</div><ul class="list">${sb.map((x) => `<li>${specLink(x.t, 'std')}<span class="r"><span class="chip id" style="height:20px">기준 ${esc(x.b)}</span></span></li>`).join('')}</ul>` : ''}`;
}
/* 비슷한 화면: 같은 프로젝트의 최신 판 중 테이블(60%) · 테이블.컬럼(40%)이 많이 겹치는 것 */
function similarTo(s, n) {
  const tset = (x) => new Set([...x.tables.map((t) => t.id), ...x.columns.map((c) => c.tbl), ...Object.keys(x.sqlTables || {})].filter(Boolean));
  const cset = (x) => new Set(x.columns.filter((c) => c.tbl && colOf(c)).map((c) => c.tbl + '.' + colOf(c)));
  const A = tset(s), C = cset(s);
  const ex = new Set([s.key, s.latest, ...s.copies, ...(s.sameProg || []).map((e) => e.key)]);
  const J = (a, b, i) => i / (a.size + b.size - i || 1);
  return L.filter((o) => o.project === s.project && !ex.has(o.key)).map((o) => {
    const B = tset(o), D = cset(o), ti = [...A].filter((x) => B.has(x)), ci = [...C].filter((x) => D.has(x));
    return { o, ti, ci, score: J(A, B, ti.length) * 0.6 + J(C, D, ci.length) * 0.4, base: s.base.find((b) => o.base.includes(b)) };
  }).filter((x) => x.ti.length).sort((a, b) => b.score - a.score || b.ci.length - a.ci.length).slice(0, n || 12);
}
function tabSim(s) {
  const sim = similarTo(s, 15);
  $('tb').innerHTML = `<div class="muted small" style="margin-bottom:12px">같은 프로젝트에서 <b>쓰는 테이블 · 컬럼이 많이 겹치는 화면</b>입니다. 새 화면을 만들 때 참고 · 재사용할 후보로 보세요.<br>점수 = 테이블 겹침 60% + 테이블.컬럼 겹침 40% (같은 프로그램 · 사본은 뺌)</div>
    ${sim.length ? `<div class="sims">${sim.map((x) => `<div class="simr"><div class="simh"><span class="simp" title="비슷한 정도">${Math.round(x.score * 100)}%</span>${specLink(x.o)}<span class="muted small">${esc(pidTxt(x.o))}${x.o.programType ? ' · ' + esc(x.o.programType.split('(')[0]) : ''}</span>${x.base ? `<span class="chip id" style="height:20px" title="같은 기준 화면">기준 ${esc(x.base)}</span>` : ''}</div>
      <div class="simb"><span class="muted small">겹치는 테이블 ${x.ti.length}</span>${x.ti.slice(0, 10).map(tblHtml).join('')}${x.ti.length > 10 ? `<span class="muted small">외 ${x.ti.length - 10}</span>` : ''}</div>
      ${x.ci.length ? `<div class="simb"><span class="muted small">겹치는 컬럼 ${x.ci.length}</span><span class="small simc" title="${esc(x.ci.join('\n'))}">${esc(x.ci.slice(0, 8).map((c) => c.split('.')[1]).join(' · '))}${x.ci.length > 8 ? ' …' : ''}</span></div>` : ''}</div>`).join('')}</div>`
      : '<div class="empty">테이블이 겹치는 다른 화면이 없습니다.</div>'}`;
}

/* ======================================================================
 * 매뉴얼 — 모든 기능 설명 · 화면(manual_shots.js · 예시 데이터로 띄운 실제 화면 태그 · 그림 파일 없음) · 바로 가기
 * MAN[].img = 화면 id(SF_MAN_SHOTS 의 키) · '' 이면 화면 없음
 * 바로 가기는 데이터가 없으면 「예시 데이터」를 열고 간다. 사양서 예시는 조건(옛 판 · 쿼리 · 표준 대비)에 맞는 것을 그때 고른다.
 * ====================================================================== */
const MG = (t, to) => ({ t, to }); // to: 해시 · 또는 'spec:<조건>:<탭>' · 'tbl' · 'col' · 'q' · 'legend' · 'view' · 'notes'
const MAN = [
  { g: '시작하기', id: 'start', t: '처음 쓰기 — 폴더 연결', img: 'start',
    lead: '내 PC의 사양서 폴더를 한 번 연결하면 끝입니다.',
    sum: ['설치 없음 · Chrome / Edge(PC)', '파일은 PC 밖으로 나가지 않음', '폴더가 없으면 「예시로 둘러보기」'],
    steps: ['<b>사양서 폴더 연결</b>을 누릅니다.', '프로젝트 폴더(예: <code>01. 프로젝트</code>)를 고릅니다.<span class="sub">그 아래 작업공간 · 사양서 폴더를 모두 찾습니다.</span>', '<b>읽기 허용</b>을 누르면 색인을 만듭니다.<span class="sub">처음 한 번만 오래 걸리고, 다음부터는 바뀐 파일만 읽습니다.</span>'],
    tip: '브라우저를 다시 열면 <b>다시 허용</b>을 물을 수 있습니다. 위쪽 띠의 버튼을 누르면 됩니다.',
    go: [MG('설정에서 폴더 연결', '#/settings')] },
  { g: '시작하기', id: 'sync', t: '동기화 — 색인 새로 만들기', img: '',
    lead: '사양서가 바뀌면 위쪽 <b>동기화</b>를 누릅니다.',
    sum: ['바뀐 파일만 다시 읽음', '점 색: 초록 = 최신 · 주황 = 다시 읽을 것 있음', '새 기능을 쓰려면 한 번 다시 동기화'],
    steps: ['상단 오른쪽 <b>동기화</b> 버튼을 누릅니다.', '끝나면 「새로 읽음 N건」 알림이 뜹니다.', '읽지 못한 파일은 <b>폴더 · 설정 → 읽기 품질 리포트</b>에 남습니다.'],
    go: [MG('읽기 품질 리포트 보기', '#/settings')] },
  { g: '찾기', id: 'home', t: '홈 화면', img: 'home',
    lead: '검색창 · 숫자 띠 · 도구 바로 가기 · 최근 확정 사양서가 한 화면에 모여 있습니다.',
    sum: ['큰 검색창 + 범위(프로젝트) 콤보', '검색 카드 아래 숫자 띠 — 누르면 그 모음으로(사양서 → 전체 목록 · 테이블 · 화면 컬럼 매핑 · 쿼리 파일 · 목업)', '근거 후보가 있으면 「근거 후보 N건 — 확인 대기」 띠', '살펴보기 도구 타일 9개: 영향도 · 진척 · 일관성 · 목업 · 테이블 지도 · 결정 · 근거 · 작성 간트 · AI 정리', '왼쪽 최근 확정 · 개정 10건 · 오른쪽 모듈별 + 많이 쓴 테이블', '즐겨찾기 · 최근 본 = 오른쪽 아래 ★ · 시계 단추 · 매뉴얼 = 상단 오른쪽 책 아이콘'],
    steps: ['범위 콤보에서 <b>프로젝트</b>를 고릅니다.<span class="sub">모든 화면 · 도구가 이 범위 안에서만 셉니다.</span>', '검색창에 말을 넣고 <span class="mkbd">Enter</span>.', '도구 타일 · 모듈 칸 · 숫자를 누르면 그 화면으로 갑니다.'],
    go: [MG('홈으로', '#/')] },
  { g: '찾기', id: 'search', t: '검색 · 조합 검색', img: 'search',
    lead: '테이블 · 컬럼 · 화면 이름 · 프로그램ID · 로직 글 무엇이든 찾습니다.',
    sum: ['<code>A B</code> 모두 포함 · <code>A | B</code> 또는', '<code>-A</code> 제외 · <code>"A B"</code> 붙은 말', '왼쪽: 출처 · 모듈 · 걸린 곳으로 좁혀 보기', '오른쪽: 고른 결과의 걸린 곳 미리보기', '<b>묶어 보기</b>: 찾은 사양서가 쓰는 테이블 · 화면 컬럼 · 목업 · 쿼리를 따로 모아 봄'],
    steps: ['어디서든 <span class="mkbd">/</span> 를 누르면 검색창으로 갑니다.', '검색창 아래 조합 버튼을 누르면 문법이 들어갑니다.<span class="sub">입력하면 「이렇게 찾습니다」 풀이가 보입니다.</span>', '결과에서 <span class="mkbd">↑</span> <span class="mkbd">↓</span> 로 고르고 <span class="mkbd">Enter</span> 로 엽니다.', '결과 위 <b>좁히기</b> 칸으로 결과 안에서 다시 찾습니다.', '<b>묶어 보기</b> 줄에서 테이블 · 화면 컬럼 · 목업 · 쿼리를 누릅니다.<span class="sub">찾은 사양서 기준입니다. 검색어가 걸린 것이 먼저 나옵니다.</span>'],
    tip: '<b>@프로젝트</b>를 앞에 붙이면 그 프로젝트 안에서만 찾습니다.',
    go: [MG('많이 쓴 테이블로 검색', 'q'), MG('전체 목록 보기', '#/q/*')] },
  { g: '사양서', id: 'spec', t: '사양서 화면 · 요약', img: 'spec',
    lead: '사양서 한 건의 모든 것을 탭으로 나눠 봅니다.',
    sum: ['머리: 모듈 · 이름 · 프로그램ID · 판 · 기준 화면', '☆ 를 누르면 즐겨찾기', '오른쪽: 목업 · 같은 프로그램 · 연관 · 흐름'],
    steps: ['검색 결과나 목록에서 화면 이름을 누릅니다.', '탭을 바꿔 가며 봅니다.<span class="sub">요약 · 테이블·컬럼 · 로직 · 쿼리 · 흐름 · 결정 메모 · 테스트 · 연관 · 자료 · 판 비교 · 표준 대비 · 비슷한 화면 · 심층</span>', '<b>엑셀 미리보기</b> · <b>폴더 경로 복사</b>로 원본을 엽니다.'],
    go: [MG('예시 사양서 열기', 'spec:any:sum')] },
  { g: '사양서', id: 'cols', t: '테이블 · 컬럼 탭', img: 'spec_col',
    lead: '화면 칸이 어느 테이블 · 컬럼인지 봅니다.',
    sum: ['테이블 카드: 이름 · CRUD · 쓰임 · 쓰는 컬럼', '컬럼 표: 자리 · 라벨 · 테이블.컬럼 · 설명', '추가 · 변경 표시 = 표준 대비 바꾼 칸'],
    steps: ['사양서 화면에서 <b>테이블 · 컬럼</b> 탭을 누릅니다.', '테이블 이름을 누르면 작은 메뉴가 뜹니다.<span class="sub">자세히 보기 · 복사 · 이 말로 찾기</span>'],
    go: [MG('테이블 · 컬럼 탭 열기', 'spec:any:col')] },
  { g: '사양서', id: 'sql', t: '쿼리 탭 · 줄 정리 · 파라미터', img: 'sql',
    lead: '사양서 폴더의 SQL 파일을 바로 봅니다.',
    sum: ['테이블 이름 · 키워드 색 표시', '<b>줄 정리</b>: 긴 한 줄을 FROM · JOIN · WHERE · AND 앞에서 나눔', '파라미터(<code>@값</code>) 목록을 위에 모음', '복사는 늘 원문 그대로'],
    steps: ['<b>쿼리</b> 탭 또는 <b>쿼리 미리보기</b> 버튼을 누릅니다.', '왼쪽 목록에서 파일을 고릅니다.', '<b>줄 정리</b>를 누르면 켜고 끕니다.<span class="sub">이 브라우저가 기억합니다.</span>'],
    go: [MG('쿼리 있는 사양서 열기', 'spec:sql:sql')] },
  { g: '사양서', id: 'diff', t: '판 비교', img: 'diff',
    lead: '옛 판과 지금 판의 <b>달라진 줄</b>만 봅니다.',
    sum: ['<span class="chip add">+ 추가</span> <span class="chip chg">~ 바뀜</span> <span class="chip del">− 빠짐</span>', '요약 · 컬럼 · 테이블 · 서비스 · 콤보 · 로직', '같은 라벨 · 같은 ID 는 「바뀜」으로 묶음'],
    steps: ['옛 판이 있는 사양서에서 <b>판 비교</b> 탭을 누릅니다.', '위 <b>견줄 판</b>에서 옛 판을 고릅니다.', '바뀜 줄은 위가 옛 글(줄 그음) · 아래가 새 글입니다.'],
    tip: '판 비교 탭은 옛 판이 있을 때만 보입니다. 안 보이면 <b>동기화</b>를 한 번 하세요.',
    go: [MG('판 비교 예시 열기', 'spec:diff:diff')] },
  { g: '사양서', id: 'std', t: '표준 대비', img: 'std',
    lead: '기준(표준) 화면에서 <b>무엇을 더하고 바꿨는지</b> 봅니다.',
    sum: ['기준 화면 · 개발 방식', '추가 · 변경한 컬럼 표', '새 테이블 · 값을 저장하는 테이블', '같은 기준 화면을 쓴 다른 사양서'],
    steps: ['<b>표준 대비</b> 탭을 누릅니다.<span class="sub">요약 탭의 「자세히 →」로도 갑니다.</span>', '컬럼을 누르면 그 컬럼의 <b>영향도</b>로 갑니다.'],
    go: [MG('표준 대비 예시 열기', 'spec:std:std')] },
  { g: '사양서', id: 'sim', t: '비슷한 화면 (재사용 후보)', img: 'sim',
    lead: '같은 프로젝트에서 <b>테이블 · 컬럼이 많이 겹치는</b> 화면입니다.',
    sum: ['점수 = 테이블 겹침 60% + 컬럼 겹침 40%', '같은 프로그램 · 사본은 뺌', '새 화면 설계 때 참고 · 재사용'],
    steps: ['<b>비슷한 화면</b> 탭을 누릅니다.', '점수가 높은 순으로 봅니다.', '겹치는 테이블을 누르면 메뉴가 뜹니다.'],
    go: [MG('비슷한 화면 열기', 'spec:any:sim')] },
  { g: '사양서', id: 'same', t: '같은 프로그램 · 연관', img: 'same',
    lead: '같은 프로그램의 다른 폴더 · 다른 도구 사양서를 잇습니다.',
    sum: ['이름이 같으면 자동으로 이음', '<b>연결 해제</b> · <b>+ 직접 잇기</b> · <b>따로 보기</b>', '연관 탭: 같은 테이블 · 서비스 · 화면 이동으로 엮인 화면'],
    steps: ['사양서 화면 오른쪽 <b>같은 프로그램 · 다른 사양서</b> 카드를 봅니다.', '다른 프로그램이면 <b>연결 해제</b>.<span class="sub">「떼어 놓은 것」에서 다시 이을 수 있습니다.</span>', '이름이 다른데 같은 프로그램이면 <b>+ 직접 잇기</b>.'],
    tip: '고친 연결은 이 브라우저에만 저장됩니다. <b>폴더 · 설정</b>에서 모두 처음대로 돌릴 수 있습니다.',
    go: [MG('연관 탭 열기', 'spec:any:rel')] },
  { g: '테이블 · 컬럼', id: 'table', t: '테이블 화면', img: 'table',
    lead: '테이블 하나를 <b>어느 화면이 쓰는지</b> 봅니다.',
    sum: ['값을 저장하는 화면(C · U · D) / 보여 주는 화면(R)', '컬럼 × 화면 표', '테이블 사전(넣었을 때): 모듈 · 구분 · 키 · 컬럼 이름 · 타입 · 관계', '옛 판 · 사본에만 나오는 화면'],
    steps: ['테이블 이름을 누르고 <b>테이블 자세히 보기</b>.', '컬럼 × 화면 표에서 컬럼 이름을 누르면 <b>컬럼 영향도</b>.', '표에 없는 컬럼은 아래 <b>다른 컬럼 영향도</b> 칸에 넣습니다.'],
    go: [MG('많이 쓴 테이블 열기', 'tbl')] },
  { g: '테이블 · 컬럼', id: 'impact', t: '영향도 (컬럼 · 테이블)', img: 'impact',
    lead: '바꾸기 전에 <b>함께 확인할 사양서</b>를 모읍니다.',
    sum: ['화면 칸 · 쿼리 · 로직 · 컬럼 설명을 한 번에', '쿼리 줄을 누르면 그 쿼리가 열림', '같은 컬럼 이름 · 다른 테이블도 참고로'],
    steps: ['홈의 <b>영향도</b> 타일을 누릅니다.', '<code>테이블</code> 또는 <code>테이블.컬럼</code> 을 넣고 <b>보기</b>.<span class="sub">예) S_SO_DTL.DLVY_DT</span>', '영향받는 사양서 표에서 하나씩 엽니다.'],
    go: [MG('영향도 열기', '#/impact'), MG('많이 쓴 컬럼 영향도', 'col')] },
  { g: '테이블 · 컬럼', id: 'tdict', t: '테이블 사전 — AI 로 테이블 정보 넣기', img: '',
    lead: '테이블 정의서 · DDL · ERD 를 AI 에 맡겨 <b>테이블 사전</b>을 만듭니다.',
    sum: ['<b>AI 정리 → 테이블 정보</b>에서 프롬프트 복사', '프롬프트에 사양서가 쓰는 테이블 목록이 들어감', '결과(<code>@@테이블 v1</code>)를 붙여 넣고 <b>읽기</b> → <b>저장</b>', '저장 = 프로젝트 폴더 <code>_테이블/</code>'],
    steps: ['홈의 <b>AI 정리</b> 타일에서 <b>테이블 정보</b>를 고릅니다.<span class="sub">테이블 화면의 「AI 로 정보 넣기」로 와도 됩니다.</span>', '<b>저장할 곳</b>(고객 프로젝트)을 고르고 <b>프롬프트 복사</b>.', 'AI 대화창에 붙여 넣습니다.<span class="sub">테이블 정의서 · DDL · ERD 파일을 첨부해 보냅니다.</span>', 'AI 답의 코드 블록을 통째로 붙여 넣고 <b>읽기</b>.<span class="sub">새로 · 바뀜 · 같음과 바뀐 칸이 보입니다.</span>', '저장할 테이블만 체크하고 <b>저장</b>.'],
    tip: '사전은 고객 프로젝트마다 하나입니다.<br>묶은 프로젝트는 하나를 같이 씁니다.<br>빈 칸은 이미 넣은 값을 지우지 않습니다.<br>결과에 없는 컬럼도 지우지 않습니다.<br>마지막 저장은 「넣은 기록」의 <b>되돌리기</b>로 되돌립니다.<br>넣은 정보는 테이블 화면 · 컬럼 영향도 · 검색 · 일관성 검사 ④ ⑤ 에 보입니다.',
    go: [MG('AI 정리 — 테이블 정보 열기', '#/ai/tbl')] },
  { g: '살펴보기 도구', id: 'check', t: '일관성 검사', img: 'check',
    lead: '사양서끼리 <b>어긋난 이름 · 컬럼 · 콤보</b>를 찾습니다.',
    sum: ['① 같은 컬럼 · 다른 이름', '② 같은 이름 · 다른 컬럼', '③ 같은 칸 · 다른 콤보', '④ 사전에 없는 컬럼 · ⑤ 테이블 이름 다름 (테이블 사전을 넣었을 때)', '초록 = 가장 많이 쓴 것 · 엑셀로 받기'],
    steps: ['홈의 <b>일관성 검사</b> 타일을 누릅니다.', '위 숫자 다섯 개 중 하나를 누릅니다.', '맞출지 판단하고, 화면 이름을 눌러 사양서를 엽니다.'],
    tip: '틀렸다는 뜻이 아닙니다. 사람이 보고 맞출지 정합니다.',
    go: [MG('일관성 검사 열기', '#/check')] },
  { g: '살펴보기 도구', id: 'progress', t: '진척 현황판', img: 'progress',
    lead: '프로그램마다 <b>초안 · 확정 · 고칠 것</b>을 한눈에 봅니다.',
    sum: ['<span class="chip ok">확정</span> <span class="chip chg">확정 뒤 고침</span> <span class="chip warn">초안만</span>', 'ID 미정 · 확인할 말(메모의 미확정 줄)', '모듈 · 최근 작업순 · 엑셀로 받기'],
    steps: ['홈의 <b>진척 현황판</b> 타일을 누릅니다.', '위 숫자를 누르면 그것만 거릅니다.', '<b>확인할 말</b>을 펴면 미확정 줄이 보입니다.'],
    tip: '「초안만」 · 「확정 뒤 고침」은 도구 작업공간만 셉니다. 처음 한 번은 <b>동기화</b>가 필요합니다.',
    go: [MG('진척 현황판 열기', '#/progress')] },
  { g: '살펴보기 도구', id: 'gantt', t: '작성 간트', img: 'gantt',
    lead: '사양서마다 <b>작성 시작 ~ 확정</b>을 날짜 위에 봅니다.',
    sum: ['<b>묶음</b>: 사양서별(기본) · 모듈별(모듈마다 긴 막대 + 맨 위 전체) · 전체 한 줄', '<b>단위</b>: 일(기본) · 주 · 월 — 긴 기간을 한눈에', '<b>너비</b>: 좁게 · 보통 · 넓게 · <b>화면 맞춤</b>(처음 ~ 마지막 날을 화면 폭에 꽉 · 좌우 스크롤 없음)', '모듈별 · 전체 막대: 진할수록 그때 쓰던 사양서가 많음 · 아래 ◆ 숫자 = 모인 확정 수', '머리: 년 · 월 · 일(주 · 월 단위면 년 · 월 · 주 / 년 · 월) — 좌우로 움직여도 년 · 월 글자는 보임', '사양서 이름 칸은 고정 · 토 · 일 = 휴일 색', '시작 = 가장 이른 초안 파일 날짜 · 날짜가 없으면 파일 수정일로 채움(점선 · ≈ · 추정) · 그래도 모르면 확정일 하루', '◆ 확정 · 재확정 · 점선 = 확정 뒤 고친 초안', '정렬: 시작 · 종료순 / 확정순 / 모듈순 · 칸 넓이 3단', '자동 맞춤(기본 켬): 상하로 움직이면 날짜가, 좌우로 움직이면 사양서 줄이 저절로 따라감', '표시: <b>날짜 없으면 파일 수정일</b>(기본 켬) · ‘시작 모름’ 글자(기본 끔) · 오른쪽 <b>전체 화면</b>(Esc 로 닫기)'],
    steps: ['홈의 <b>작성 간트</b> 타일을 누릅니다.', '맨 위 보기 줄에서 <b>묶음 · 단위 · 너비</b>를 고릅니다.<span class="sub">예) 프로젝트 전체 일정 = 모듈별 + 월 + 화면 맞춤 · 이 브라우저에 기억됩니다.</span>', '모듈 막대(또는 이름)를 누르면 그 모듈의 <b>사양서별</b> 보기로 들어갑니다.<span class="sub">돌아갈 때는 묶음에서 모듈별을 다시 누릅니다.</span>', '그 아래 설정 줄에서 <b>자동 맞춤</b> 두 개와 <b>‘시작 모름’ 글자</b>를 켜고 끕니다.<span class="sub">이 브라우저에 기억됩니다. 자동으로 움직이는 중에 그 방향을 직접 움직이면 바로 멈춥니다.</span>', '막대에 마우스를 올리면 위 띠에 시작 · 확정 · 작성 일수가 보입니다.', '이름이나 막대를 누르면 그 사양서로 갑니다.<span class="sub">행을 누르면 그 줄만 강조합니다.</span>'],
    tip: '도구 작업공간 사양서만 날짜를 압니다. 처음 한 번은 <b>동기화</b>가 필요합니다.',
    go: [MG('작성 간트 열기', '#/gantt')] },
  { g: '살펴보기 도구', id: 'gallery', t: '목업 모음', img: 'gallery',
    lead: '모든 사양서의 <b>목업</b>과 <b>출력물</b>(목업 폴더의 그림 · PDF)을 한곳에 모아 봅니다.',
    sum: ['모듈 · 이름으로 좁혀 보기 · 모두 / 목업 / 출력물 고르기(출력물이 있을 때)', '그림을 누르면 크게 · PDF 는 쪽 넘기기 · 확대 되는 PDF 보기', '보이는 그림만 그때 불러와 가벼움'],
    steps: ['홈의 <b>목업 모음</b> 타일을 누릅니다.', '그림을 누르면 크게 엽니다.<span class="sub">출력물 사양서는 목업 폴더에 둔 png · jpg · PDF 가 같은 자리에 보입니다. 사양서 화면 오른쪽 「출력물」 카드 · 검색 미리보기도 같습니다.</span>', '화면 이름을 누르면 사양서로 갑니다.'],
    go: [MG('목업 모음 열기', '#/gallery')] },
  { g: '살펴보기 도구', id: 'lists', t: '테이블 · 컬럼 · 쿼리 모음', img: '',
    lead: '홈 숫자 띠의 <b>테이블 · 화면 컬럼 매핑 · 쿼리 파일</b>을 누르면 그 모음이 열립니다.',
    sum: ['테이블 모음: 쓰는 사양서 · 저장 · 읽기만 · 화면 컬럼 · 쿼리 · 사전 있음', '컬럼 모음: 테이블.컬럼 · 화면 라벨 · 쓰는 사양서', '쿼리 모음: 파일 · 사양서 · 쓰는 테이블(CRUD) · 확인용', '모듈 · 찾기 칸으로 좁혀 보기 · 최신 판 기준'],
    steps: ['홈 숫자 띠에서 <b>테이블</b>을 누릅니다.', '「사전 없음」을 고르면 AI 정리로 넣을 테이블이 보입니다.', '줄을 누르면 테이블 화면 · 컬럼 영향도로 갑니다.<span class="sub">쿼리 모음은 파일 이름을 누르면 쿼리가 열립니다.</span>'],
    go: [MG('테이블 모음 열기', '#/tables'), MG('컬럼 모음 열기', '#/columns'), MG('쿼리 모음 열기', '#/queries')] },
  { g: '살펴보기 도구', id: 'tmap', t: '테이블 지도 · 관계도', img: '',
    lead: '모듈마다 쓰는 테이블을 <b>한 표</b>로 보고, 한 테이블과 <b>이어진 테이블</b>을 그림으로 봅니다.',
    sum: ['<b>모듈 × 테이블 지도</b>: 줄 = 테이블 · 열 = 모듈 · 칸 숫자 = 그 모듈 사양서 수', '진할수록 많이 씀 · 테두리 = 저장(C · U · D) · 아래 글자 = CRUD', '「여러 모듈이 저장」 = 고칠 때 함께 확인할 테이블', '<b>관계도</b>: 가운데 테이블 + 이어진 테이블', '선 색: 초록 = 사전 관계 · 보라 = 같은 쿼리 · 회색 점선 = 같은 사양서 · 굵을수록 많이 함께 씀', '최신 판 · 지금 범위 기준 · 다시 동기화 필요 없음'],
    steps: ['홈의 <b>테이블 지도</b> 타일을 누릅니다.<span class="sub">테이블 모음 · 테이블 화면의 「관계도」 단추로도 옵니다.</span>', '지도에서 칸을 누르면 그 모듈에서 그 테이블을 쓰는 사양서가 펼쳐집니다.<span class="sub">모듈 머리를 누르면 그 모듈이 쓰는 테이블만 보입니다.</span>', '위 「관계도」로 바꾸고 가운데 둘 테이블을 넣습니다.', '이어진 테이블을 누르면 오른쪽에 사전 관계 · 같은 쿼리 · 같은 사양서가 보입니다.<span class="sub">「이 테이블을 가운데로」를 누르면 그 테이블 기준으로 다시 그립니다.</span>'],
    tip: '같은 쿼리 · 같은 사양서는 함께 쓰는 관계입니다. DB 키(FK)와는 다를 수 있습니다. 진짜 관계는 AI 정리로 테이블 사전을 넣으면 보입니다.',
    go: [MG('모듈 × 테이블 지도 열기', '#/tmap'), MG('관계도 열기', '#/trel/')] },
  { g: '살펴보기 도구', id: 'tdstd', t: '표준 · 사이트 테이블 정보', img: '',
    lead: '솔루션 <b>표준 테이블</b> 정보를 한 번 넣으면 모든 프로젝트가 기본으로 씁니다. 프로젝트에 <b>사이트 테이블</b> 정보를 넣으면 그 테이블은 사이트 정보를 씁니다.',
    sum: ['<b>표준</b> = 연결한 폴더 맨 위 <code>_테이블/표준테이블사전.json</code> · 모든 프로젝트 공통', '<b>사이트</b> = 프로젝트마다 <code>_테이블/테이블사전.json</code> · 표준에서 추가 · 변경한 테이블 · 컬럼', '보기 <b>자동</b>(기본): 사이트 정보를 넣은 테이블은 사이트 · 나머지는 표준', '보기 <b>표준</b> · <b>사이트</b>: 한쪽만 봄', '보기 <b>병합</b>: 둘을 합침 · 겹치는 칸은 「사이트 먼저」 또는 「표준 먼저」', '컬럼 출처 표시: 표준 · 사이트 추가 · 사이트 변경(표준 값은 마우스를 올리면 보임)', '보기를 바꾸면 테이블 화면 · 검색 · 영향도 · 일관성 검사 · 관계도가 함께 바뀜'],
    steps: ['<b>AI 정리</b> → 테이블 정보 → 저장할 곳에서 <b>표준 테이블</b>을 고릅니다.', '프롬프트를 복사해 표준 테이블 정의서와 함께 AI 에 보냅니다.<span class="sub">표준이 바뀔 때마다 다시 넣으면 바뀐 칸만 고칩니다.</span>', '프로젝트 사이트 정보는 저장할 곳에서 그 프로젝트를 골라 넣습니다.<span class="sub">「표준에 있는 테이블은 바뀐 것만」을 켜 두면 AI 가 표준과 같은 테이블은 건너뜁니다.</span>', '테이블 화면 · 테이블 모음 · AI 정리 오른쪽의 <b>테이블 정보 보기</b>에서 자동 · 표준 · 사이트 · 병합을 고릅니다.'],
    tip: '보기는 이 PC 에 기억됩니다. 넣은 사전 파일은 보기를 바꿔도 그대로입니다. 표준 사전이 없으면 보기 고르기는 나오지 않습니다.',
    go: [MG('표준 테이블 넣기', '#/ai/tbl'), MG('테이블 모음 열기', '#/tables')] },
  { g: '살펴보기 도구', id: 'memos', t: '결정 · 미확정 메모', img: 'memos',
    lead: '대화 메모에서 <b>결정한 것과 확인할 것</b>을 모읍니다.',
    sum: ['<span class="chip ok">결정</span> <span class="chip warn">확인</span> 두 가지', '날짜 = 그 줄이 속한 <code>## 날짜</code>', '「마지막 날짜만」으로 지금 상태만'],
    steps: ['홈의 <b>결정 메모</b> 타일을 누릅니다.', '숫자를 눌러 결정 / 확인할 것만 봅니다.', '화면 이름을 누르면 그 사양서의 결정 메모 탭.'],
    go: [MG('결정 메모 열기', '#/memos')] },
  { g: '살펴보기 도구', id: 'fav', t: '즐겨찾기 · 최근 본', img: 'home_fav',
    lead: '자주 보는 사양서와 최근 본 사양서를 오른쪽 아래 단추로 어느 화면에서나 엽니다.',
    sum: ['오른쪽 아래 세로 단추 맨 위 — ★ 즐겨찾기 · 시계 최근 본 (숫자 = 개수)', '누르면 배지 범례와 같은 크기의 창 · 위 두 칸으로 서로 바꿈', '목록에서 찾기 칸 · Enter = 첫 사양서 열기 · ★ 로 바로 넣고 빼기', '최근 본 30건 자동 기록(오늘 · 어제 · 이번 주 · 그 전) · 이 브라우저에만 저장'],
    steps: ['사양서 화면 이름 옆 <b>☆</b>를 누릅니다.', '오른쪽 아래 <b>★</b> 단추를 누르면 즐겨찾기 창이 뜹니다.<span class="sub">시계 단추 = 최근 본 · 창 위 두 칸으로 바꿈 · Esc 로 닫기</span>', '사양서 이름을 누르면 그 사양서로 갑니다. 최근 본은 <b>목록 지우기</b>로 비웁니다.'],
    go: [MG('즐겨찾기 창 열기', 'fav'), MG('최근 본 창 열기', 'rec')] },
  { g: '근거 (왜 만들었나)', id: 'evai', t: 'AI 로 정리해서 넣기 — 프롬프트 · 결과 붙여 넣기', img: '',
    lead: '노션 · 워드 · 메모 회의록을 AI(Claude 등)에 맡기고, 나온 결과를 통째로 붙여 넣으면 <b>사양서에 바로 이어집니다</b>(맞음 · 아님 확인 없이).',
    sum: ['<b>AI 정리 → 근거 자료</b>에서 <b>프롬프트 복사</b>', '프롬프트: 사양서 목록(화면 이름 [ID] · 기준 화면 + 개요 · 메뉴 · 배경 · 바뀐 것 · 요청 · 결정 · 이력 · 화면 말 · 테이블) + 결과 형식', 'AI 에 회의록 파일(<code>.md</code> · <code>.docx</code> · <code>.pdf</code> · 메모)을 함께 첨부', '결과(<code>@@근거 v1</code> 코드 블록)를 통째로 붙여 넣고 <b>읽기</b> → <b>저장</b>', '저장하면 AI 가 이은 줄 = <b>확인됨</b> · 「AI 연결」 이유가 붙음'],
    steps: ['홈의 <b>AI 정리</b> 타일에서 <b>근거 자료</b>를 고릅니다.<span class="sub">사양서 근거 탭 · 근거 확인의 「AI 로 정리」로 와도 됩니다.</span>', '<b>저장할 곳</b>을 고릅니다.<span class="sub">묶은 프로젝트(A + B → C)는 「C — 묶음 전체」 · 「A」 · 「B」가 따로 나옵니다.</span><span class="sub">C 를 고르면 A + B 사양서 모두를 봅니다.</span><span class="sub">A 를 고르면 A 사양서만 봅니다.</span>', '<b>프롬프트 복사</b> → AI 대화창에 붙여 넣습니다.<span class="sub">회의록 · 교육 파일을 함께 첨부해 보냅니다.</span><span class="sub">노션은 내보낸 .md · 워드는 .docx 그대로.</span>', 'AI 답의 코드 블록을 통째로 붙여 넣고 <b>읽기</b>.<span class="sub">미리 보기에 「AI 연결 N줄 · 사양서 N」이 보입니다.</span><span class="sub">목록에서 못 찾은 화면은 「못 찾은 화면 N」으로 보이고 잇지 않습니다.</span>', '미리 보기를 보고 <b>저장</b>.<span class="sub">날짜가 빈 자료는 날짜 칸에서 골라 줍니다.</span>'],
    tip: '파일 내용은 AI 대화창으로만 갑니다. 이 사이트는 붙여 넣은 결과만 프로젝트 폴더 <code>_근거/</code> 에 씁니다.<br>같은 회의(날짜 + 제목)를 다시 넣으면 새 결과로 바꿉니다 — 「아님」 · 메모는 그대로 둡니다. AI 로 넣은 자료는 자동 후보를 찾지 않습니다.<br>잘못 이은 것은 근거 탭에서 <b>되돌리기</b>(후보로) → <b>✕ 아님</b>.',
    go: [MG('AI 정리 — 근거 자료 열기', '#/ai/ev')] },
  { g: '근거 (왜 만들었나)', id: 'evadd', t: '근거 자료 넣기 — 노션 내보내기 파일', img: '',
    lead: '노션의 회의록 · 교육 보고서를 넣으면 <b>사양서 후보를 자동으로</b> 찾습니다.',
    sum: ['끌어다 놓기: <code>.md</code> 여러 개 · <code>.zip</code>(노션 내보내기 그대로)', '붙여 넣기: 노션 페이지에서 <span class="mkbd">Ctrl</span> + <span class="mkbd">A</span> → <span class="mkbd">Ctrl</span> + <span class="mkbd">C</span>', '미리보기: 날짜 · 시간 · 제목 · 결정 / 액션 / 질의 수', '저장 = 프로젝트 폴더 <code>_근거/</code> · PC 밖으로 안 나감'],
    steps: ['<b>폴더 · 설정 → 근거 자료</b> 카드로 갑니다.<span class="sub">사양서 근거 탭의 「근거 자료 넣기」로도 갑니다.</span>', '맨 위 <b>① 저장할 곳</b>(묶음 전체 · 낱 프로젝트)을 고릅니다.<span class="sub">파일 위치는 자동입니다(그 대상 자료가 있는 폴더 → 작업공간 → 사양서 폴더 순) — 상자 아래에 위치가 보입니다.</span>', '노션에서 내보낸 <code>.md</code> · <code>.zip</code>을 끌어다 놓거나, 글을 붙여 넣고 <b>읽기</b>.<span class="sub">노션: 「회의록」 같은 목록 페이지를 열고 오른쪽 위 ⋯ → 내보내기 → <b>Markdown 및 CSV</b> · <b>하위 페이지 포함</b> 켜기 → 받은 .zip 그대로</span><span class="sub">하위 페이지 포함을 끄면 목록 페이지 하나만 들어옵니다(미리보기에 「목록 페이지 · 링크 N」).</span>', '미리보기를 보고 <b>저장</b>.<span class="sub">날짜를 못 찾은 자료는 날짜 칸에서 골라 줍니다. 목록 페이지는 처음부터 저장 체크가 꺼져 있습니다.</span>'],
    tip: '처음 저장할 때 브라우저가 <b>파일 수정 허용</b>을 묻습니다. 「변경 사항 저장」을 눌러 주세요.<br><b>근거 초기화</b>(① 상자의 빨간 단추): <b>고른 대상으로 넣은 것만</b> — 넣은 자료 · 맞음 · 아님 · 메모 · 직접 추가를 한꺼번에 지웁니다(묶음 전체를 고르면 낱 프로젝트로 넣은 것은 남음). 지우기 전에 건수를 보여 주고 한 번 더 묻습니다 — 원문 파일은 휴지통에 남지 않습니다. 사양서 · 목업 · 대화메모는 그대로입니다.<br>사이트는 요약하지 않습니다. 대화창의 Claude 에게 <b>「근거 업데이트」</b>라고 하면 같은 모양으로 정리해 넣을 수 있습니다.',
    go: [MG('근거 자료 넣기 열기', '#/settings/ev')] },
  { g: '근거 (왜 만들었나)', id: 'evtab', t: '사양서 근거 탭 · 왜 만들었나', img: 'ev_tab',
    lead: '사양서마다 <b>어느 회의 · 교육에서 정한 것인지</b> 봅니다.',
    sum: ['자료 머리: 날짜 · 시간 · 제목 · <b>노션 열기</b> · <b>원문</b>', '줄마다 종류 배지(결정 · 액션 · 질의 · 요청) + <b>걸린 말</b>', '<b>✓ 맞음</b> · <b>✕ 아님</b> · <b>메모</b> → 바로 저장', '<b>+ 직접 추가</b>: 통화 · 구두로 정한 것'],
    steps: ['사양서 화면에서 <b>근거</b> 탭을 누릅니다.<span class="sub">「후보 N」 배지 = 확인을 기다리는 줄</span>', '후보 줄이 이 사양서 근거가 맞으면 <b>✓ 맞음</b>, 아니면 <b>✕ 아님</b>.<span class="sub">아님으로 뺀 것은 다시 잇지 않습니다. 「아님으로 뺀 것」에서 되살릴 수 있습니다.</span>', '회의록에 없는 결정은 <b>+ 직접 추가</b>(날짜 + 한 줄).'],
    tip: '확인된 근거는 <b>요약</b> 탭 맨 위 「왜 만들었나」 한 줄과 검색 결과 <span class="chip evb">근거 N</span> 배지로도 보입니다.<br><span class="chip stale">확정 뒤</span> = 사양서 확정일보다 뒤의 회의 — 고칠 근거일 수 있습니다.',
    go: [MG('근거 탭 예시 열기', 'spec:ev:ev'), MG('요약의 「왜 만들었나」 보기', 'spec:evok:sum')] },
  { g: '근거 (왜 만들었나)', id: 'evcheck', t: '근거 확인 — 후보 한꺼번에', img: 'ev_check',
    lead: '범위 안 <b>모든 후보</b>를 한 화면에서 확인합니다.',
    sum: ['숫자: 확인 대기 후보 · 확인됨 · 아님 · 모두 · 넣은 자료', '목록에서 찾기: 자료 글 · 화면 이름 · 회의 제목 · 메모', '엑셀로 받기 · 넣은 자료 목록'],
    steps: ['홈의 <b>근거 확인</b> 타일이나 「근거 후보 N건」 띠를 누릅니다.', '후보를 보고 <b>✓ 맞음</b> / <b>✕ 아님</b>.', '자료 제목 · <b>원문</b>을 누르면 그 자료에서 읽은 줄 전체와 이어진 사양서를 봅니다.'],
    tip: '후보 = 자료 줄에 화면 이름 · 프로그램ID · 요구ID · 드문 컬럼 라벨이 나온 사양서(같은 프로젝트 · 최신 판)입니다.<br>새 사양서도 다음 동기화 때 지난 회의에서 후보를 찾습니다.',
    go: [MG('근거 확인 열기', '#/evidence')] },
  { g: '화면 도구', id: 'ctx', t: '단어 메뉴 (복사 · 이 말로 찾기)', img: '',
    lead: '테이블 · 컬럼 · 프로그램ID 같은 말을 누르면 작은 메뉴가 뜹니다.',
    sum: ['자세히 보기 (테이블)', '복사', '이 말로 찾기'],
    steps: ['테이블 이름 · <code>코드</code> · ID 칩을 누릅니다.', '메뉴에서 고릅니다.'],
    tip: '<span class="mkbd">Ctrl</span> + 클릭은 메뉴 없이 바로 이동합니다. 끌어서 고른 글자는 그대로 복사할 수 있습니다.',
    go: [MG('테이블 · 컬럼 탭에서 해 보기', 'spec:any:col')] },
  { g: '화면 도구', id: 'tools', t: '상단 · 오른쪽 아래 버튼', img: 'legend',
    lead: '화면을 보기 좋게 바꾸는 버튼들입니다.',
    sum: ['📖 매뉴얼 · ? 배지 범례 · 📁 폴더 · 설정', '가 = 글자 크기 · 화면 배율', '🌙 밝게 · 어둡게', '오른쪽 아래: ★ 즐겨찾기 · 최근 본 · 처음 · 뒤로 · 앞으로 · 맨 위 · 맨 아래'],
    table: [['매뉴얼', '이 화면'], ['?', '배지 · 표시가 뜻하는 것'], ['폴더', '폴더 연결 · 이름 · 묶기 · 리포트'], ['가', '글자 크기 · 배율 (<span class="mkbd">Ctrl</span> + 휠)'], ['달', '밝게 · 어둡게'], ['ver.', '버전 글자를 누르면 패치 노트']],
    go: [MG('배지 범례 열기', 'legend'), MG('글자 크기 · 배율', 'view'), MG('패치 노트', 'notes')] },
  { g: '설정', id: 'settings', t: '폴더 · 설정', img: 'settings',
    lead: '연결한 폴더와 이 브라우저에 저장된 것을 관리합니다.',
    sum: ['폴더 연결 · 허용 · 연결 끊기', '프로젝트 이름 바꾸기 · 프로젝트 묶기', '같은 프로그램 연결 고친 것', '읽기 품질 리포트 · 색인 지우기'],
    steps: ['상단 <b>폴더</b> 아이콘을 누릅니다.', '<b>프로젝트 묶기</b>: 나뉜 같은 고객 프로젝트를 하나로.', '<b>이름 바꾸기</b>: 콤보에 보일 이름만 바꿈.'],
    go: [MG('폴더 · 설정 열기', '#/settings')] },
  { g: '설정', id: 'privacy', t: '저장되는 것 · 개인정보', img: '',
    lead: '사양서 파일은 <b>이 PC 밖으로 나가지 않습니다</b>.',
    sum: ['색인 = 이 브라우저(IndexedDB)', '이름 · 묶기 · 즐겨찾기 · 최근 본 · 화면 설정 = 이 브라우저(localStorage)', '근거 자료 · 맞음 / 아님 · 메모 = 프로젝트 폴더 <code>_근거/</code>', '테이블 사전 · 붙여 넣은 원문 = 프로젝트 폴더 <code>_테이블/</code>', '이 사이트가 쓰는 파일은 이 두 폴더뿐', '다른 사람은 볼 수 없음'],
    steps: ['다른 PC에서는 그 사람이 자기 폴더를 따로 연결합니다.', '모두 지우려면 <b>폴더 · 설정 → 모두 지우기</b>.<span class="sub">사양서 파일은 건드리지 않습니다.</span>'],
    go: [MG('폴더 · 설정 열기', '#/settings')] },
];
const MAN_ARROW = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
/* 바로 가기 — 데이터가 없으면 예시를 연다 */
function manNeedData() { if (IDX) return true; DEMO = true; prepare(SF.demoIndex()); showBanner(); toast('예시 데이터로 엽니다'); return true; }
function manSpec(kind) {
  const ok = { any: (s) => s.columns.length, sql: (s) => s.sql.length, diff: (s) => s.olds.length, std: (s) => s.columns.some((c) => c.change), ev: (s) => evOf(s).length, evok: (s) => evOkOf(s).length }[kind] || (() => true);
  const pool = SCL().length ? SCL() : L;
  const by = kind === 'ev' ? (a, b) => evCandOf(b).length - evCandOf(a).length || evOf(b).length - evOf(a).length : (a, b) => b.columns.length - a.columns.length;
  return pool.filter(ok).sort(by)[0] || (kind.startsWith('ev') ? pool[0] : null) || null;
}
window.manGo = (i, j) => {
  const g = MAN[i] && MAN[i].go[j]; if (!g) return;
  const to = g.to;
  if (to === 'legend') return openLegend();
  if (to === 'fav' || to === 'rec') { manNeedData(); return IDX && openFavPop(to); }
  if (to === 'notes') return $('verBtn').click();
  if (to === 'view') { window.scrollTo(0, 0); setTimeout(() => $('viewBtn').click(), 0); return; }
  if (to === '#/settings') return go(to);
  if (to === '#/' && !IDX) return go('#/');
  manNeedData();
  if (to.startsWith('#/')) return go(to);
  if (to === 'q' || to === 'tbl') {
    const t = Object.values(TBL).sort((a, b) => Object.keys(b.specs).length - Object.keys(a.specs).length)[0];
    if (!t) return toast('이 범위에 테이블이 없습니다');
    return go(to === 'q' ? link('q', t.id) : link('t', t.id));
  }
  if (to === 'col') {
    let best = null; Object.values(TBL).forEach((t) => Object.entries(t.cols).forEach(([c, us]) => { const n = new Set(us.map((u) => u.s)).size; if (!best || n > best.n) best = { t: t.id, c, n }; }));
    return best ? go(link('c', best.t, best.c)) : go('#/impact');
  }
  const m = /^spec:(\w+):(\w+)$/.exec(to);
  if (m) { const s = manSpec(m[1]); if (!s) return toast('이 범위에 맞는 예시 사양서가 없습니다 — 범위를 「전체」로 바꿔 보세요'); return go(link('s', s.key, m[2])); }
};
/* 매뉴얼 화면 — manual_shots.js 를 매뉴얼을 열 때만 읽고, 화면마다 1280 × 820 틀(iframe · 스크립트 못 돌게 막음)에 그려 폭에 맞춰 줄인다.
 * 화면은 지금 app.css 로 그리므로 밝게 · 어둡게를 따라가고, 글자 크기 · 배율은 늘 기본(1)이다. */
const SHOT_W = 1280, SHOT_H = 820;
let manShotsP = null, manShotRO = null, manShotIO = null, manThemeMO = null;
function manShotsLoad() {
  if (window.SF_MAN_SHOTS) return Promise.resolve(window.SF_MAN_SHOTS);
  if (manShotsP) return manShotsP;
  const me = document.querySelector('script[src*="app.js"]'); // 같은 ?v= 로 읽는다(옛 화면 파일이 남지 않게)
  const v = (/[?&]v=([^&#]+)/.exec(me ? me.getAttribute('src') : '') || [])[1] || '';
  manShotsP = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'manual_shots.js' + (v ? '?v=' + encodeURIComponent(v) : '');
    s.onload = () => (window.SF_MAN_SHOTS ? ok(window.SF_MAN_SHOTS) : no(new Error('empty')));
    s.onerror = () => { s.remove(); manShotsP = null; no(new Error('매뉴얼 화면 파일(manual_shots.js)을 읽지 못했습니다')); };
    document.head.appendChild(s);
  });
  return manShotsP;
}
function manShotDoc(x) {
  const css = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => `<link rel="stylesheet" href="${esc(l.href)}">`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">${css}<style>html{overflow:hidden}body{min-height:${x.y + SHOT_H}px}.shotph{background:var(--surface2);min-height:60px;border-radius:8px}</style></head><body>${x.h}</body></html>`;
}
const manShotTheme = (f) => { try { const d = f.contentDocument && f.contentDocument.documentElement; if (!d) return; const t = document.documentElement.dataset.theme; if (t) d.dataset.theme = t; else delete d.dataset.theme; } catch (e) { /* 그대로 */ } };
function manShotFit(w) { const f = w.querySelector('iframe'); if (f && w.clientWidth) f.style.setProperty('--k', String(w.clientWidth / SHOT_W)); }
/* 틀(.mshotw[data-shot]) 하나에 화면을 그린다 — 화면이 없으면 false */
function manShotMount(w) {
  const x = (window.SF_MAN_SHOTS || {})[w.dataset.shot]; if (!x) return false;
  if (w.querySelector('iframe')) return true;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('scrolling', 'no');
  f.onload = () => {
    try {
      const d = f.contentDocument; manShotTheme(f);
      d.querySelectorAll('[data-st],[data-sl]').forEach((e) => { if (e.dataset.st) e.scrollTop = +e.dataset.st; if (e.dataset.sl) e.scrollLeft = +e.dataset.sl; });
      const ver = d.getElementById('verBtn'), mine = $('verBtn'); if (ver && mine) ver.textContent = mine.textContent;
      f.contentWindow.scrollTo(0, x.y);
    } catch (e) { /* 그대로 */ }
  };
  f.srcdoc = manShotDoc(x);
  w.textContent = ''; w.appendChild(f); manShotFit(w);
  if (manShotRO) manShotRO.observe(w);
  return true;
}
function manShotsInit() {
  if (!manThemeMO && 'MutationObserver' in window) {
    manThemeMO = new MutationObserver(() => document.querySelectorAll('.mshotw iframe').forEach(manShotTheme));
    manThemeMO.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  if (!manShotRO && 'ResizeObserver' in window) manShotRO = new ResizeObserver((es) => es.forEach((e) => manShotFit(e.target)));
  if (manShotIO) manShotIO.disconnect();
  const ws = [...document.querySelectorAll('.mfig .mshotw[data-shot]')]; if (!ws.length) return;
  manShotsLoad().then(() => {
    const drop = (w) => { const fig = w.closest('.mfig'); if (fig) { const b = fig.parentElement; fig.remove(); if (b) b.classList.add('one'); } };
    ws.forEach((w) => { if (!(window.SF_MAN_SHOTS || {})[w.dataset.shot]) drop(w); });
    const live = ws.filter((w) => w.isConnected);
    if ('IntersectionObserver' in window) {
      manShotIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { manShotIO.unobserve(e.target); manShotMount(e.target); } }), { rootMargin: '600px 0px' });
      live.forEach((w) => manShotIO.observe(w));
    } else live.forEach(manShotMount);
  }).catch((e) => { ws.forEach((w) => { if (w.isConnected) w.innerHTML = '<span class="mshotx">화면을 불러오지 못했습니다</span>'; }); console.warn(e); });
}
window.manShot = (id, t) => {
  openModal(t, `<div class="mshotw big" data-shot="${esc(id)}"><span class="mshotx">불러오는 중…</span></div>`);
  const w = $('mBody').querySelector('.mshotw');
  manShotsLoad().then(() => { if (w.isConnected && !manShotMount(w)) w.innerHTML = '<span class="mshotx">화면이 없습니다</span>'; })
    .catch(() => { if (w.isConnected) w.innerHTML = '<span class="mshotx">화면을 불러오지 못했습니다</span>'; });
};
function renderManual(sec) {
  const groups = [...new Set(MAN.map((m) => m.g))];
  const no = (m) => MAN.indexOf(m) + 1;
  $('app').innerHTML = `
  <div class="crumb"><a onclick="go('#/')">홈</a>›<span>매뉴얼</span></div>
  <div class="manl">
    <nav class="mtoc" id="mtoc">${groups.map((g) => `<b>${esc(g)}</b>${MAN.filter((m) => m.g === g).map((m) => `<a data-mid="${m.id}" href="#/manual/${m.id}">${no(m)}. ${esc(m.t)}</a>`).join('')}`).join('')}</nav>
    <div>
      <div class="card mhero"><h1>Spec Finder 매뉴얼</h1>
        <p>사양서 폴더를 연결하고, 찾고, 살펴보는 모든 기능입니다.<br>제목 옆 <b>바로 가기</b>를 누르면 그 기능이 열립니다.<br><span class="muted small">화면은 모두 「예시 데이터」로 띄운 실제 화면입니다. 폴더를 연결하지 않았으면 바로 가기가 예시 데이터를 엽니다.</span></p>
        <div class="mquick"><div><b>① 연결</b>사양서 폴더를 한 번 고르면<br>색인이 만들어집니다.</div><div><b>② 찾기</b>테이블 · 컬럼 · 화면 · 로직<br>무엇이든 검색창에.</div><div><b>③ 살펴보기</b>영향도 · 진척 · 일관성<br>· 목업 · 결정 메모 · 근거.</div></div>
        <div class="mtocm"><select id="mtocSel"><option value="">— 기능으로 바로 내려가기 —</option>${groups.map((g) => `<optgroup label="${esc(g)}">${MAN.filter((m) => m.g === g).map((m) => `<option value="${m.id}">${no(m)}. ${esc(m.t)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
      ${MAN.map((m, i) => `<section class="card mans" id="m-${m.id}">
        <h2><span class="no">${i + 1}</span>${esc(m.t)}</h2>
        <p class="lead">${m.lead}</p>
        <div class="msum"><div class="t">요약</div><ul>${m.sum.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div class="mbody2${m.img ? '' : ' one'}">
          ${m.img ? `<figure class="mfig" role="button" tabindex="0" aria-label="${esc(m.t)} 화면 — 누르면 크게" onclick="manShot('${m.img}', '${esc(m.t)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}" title="누르면 크게"><div class="mshotw" data-shot="${m.img}"></div><figcaption>${esc(m.t)} — 누르면 크게</figcaption></figure>` : ''}
          <div>${(m.steps || []).length ? `<div class="mh3">이렇게 씁니다</div><ol class="msteps">${m.steps.map((x) => `<li>${x}</li>`).join('')}</ol>` : '<div class="mh3">버튼마다</div>'}
            ${m.table ? `<table class="mtbl">${m.table.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>` : ''}
            ${m.tip ? `<div class="mtip"><b>참고</b> · ${m.tip}</div>` : ''}
            <div class="mgo">${m.go.map((g, j) => `<button class="btn sm${j ? '' : ' pri'}" onclick="manGo(${i},${j})">${esc(g.t)} ${MAN_ARROW}</button>`).join('')}</div></div>
        </div></section>`).join('')}
    </div>
  </div>`;
  manShotsInit();
  const toc = $('mtoc');
  const mark = (id) => toc.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.mid === id));
  // 목차는 해시를 바꾸지 않고 그 자리로 내린다 (뒤로 가기 기록을 어지럽히지 않게)
  toc.querySelectorAll('a').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const el = $('m-' + a.dataset.mid); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); mark(a.dataset.mid); history.replaceState(null, '', '#/manual/' + a.dataset.mid); } }));
  $('mtocSel').onchange = (e) => { const el = $('m-' + e.target.value); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) mark(e.target.id.slice(2)); }), { rootMargin: '-80px 0px -70% 0px' });
    document.querySelectorAll('.mans').forEach((s) => io.observe(s));
  }
  const target = sec && $('m-' + sec);
  if (target) { mark(sec); setTimeout(() => target.scrollIntoView({ block: 'start' }), 0); } else window.scrollTo(0, 0);
}

/* ---------------- 폴더 · 설정 ---------------- */
async function renderSettings(sec) {
  const rows = [];
  for (const r of SF.roots) rows.push({ r, ok: await SF.perm(r.handle, false) });
  const cnt = {}; S.forEach((s) => { const rid = (s.folder || '').split('|')[0]; cnt[rid] = (cnt[rid] || 0) + 1; });
  $('app').innerHTML = `
  <div class="crumb"><a onclick="go('#/')">홈</a>›<span>폴더 · 설정</span></div>
  <div class="card dhero"><h1>연결한 사양서 폴더</h1>
    <div class="ov">폴더는 이 브라우저만 읽습니다. 다른 사람 PC에서는 그 사람이 자기 폴더를 따로 연결합니다. 위치가 사람마다 달라도 됩니다 — 폴더 안 모양(작업공간 · 사양서 폴더)으로 찾습니다.</div>
    <div class="acts">${SF.supported ? '<button class="btn pri" id="addRoot">+ 폴더 연결</button>' : ''}<button class="btn" id="syncNow">지금 동기화</button></div></div>
  <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
    ${rows.map(({ r, ok }) => `<div class="card root"><div class="fi"><svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></div>
      <div><div class="nm">${esc(r.name)} <span class="chip ${ok ? 'ok' : 'warn'}">${ok ? '읽기 허용됨' : '다시 허용 필요'}</span> <span class="muted small">사양서 ${cnt[r.id] || 0}건</span></div>
        <div class="fields"><label>프로젝트 이름 (작업공간 정보가 없는 폴더에 씀)<input data-id="${r.id}" data-k="project" value="${esc(r.project)}" placeholder="예) 고객사 이름"></label>
          <label>이 폴더의 PC 경로 (선택 · 경로 복사용)<input data-id="${r.id}" data-k="absPath" value="${esc(r.absPath)}" placeholder="예) D:\\프로젝트"></label></div></div>
      <div style="display:flex;gap:6px">${ok ? '' : `<button class="btn" data-grant="${r.id}">허용</button>`}<button class="btn ghost" data-rm="${r.id}">연결 끊기</button></div></div>`).join('') || '<div class="card empty">연결한 폴더가 없습니다.</div>'}
  </div>
  ${evSettingsHtml()}
  ${Object.keys(PROJ).length && !DEMO ? `<div class="card" style="margin-top:14px"><div class="ch">콤보에 보일 프로젝트 이름 <span class="muted">${Object.keys(PNAME).length ? `바꾼 이름 ${Object.keys(PNAME).length}개` : '원래 이름'}</span></div><div class="cb"><span class="muted small">프로젝트 · 작업공간이 콤보와 화면에 보일 이름을 바꿉니다. 이 브라우저에만 저장되고 다시 동기화해도 그대로입니다.</span> <button class="btn" style="margin-left:8px" onclick="openNames()">이름 바꾸기</button></div></div>` : ''}
  ${IDX && !DEMO ? `<div class="card" style="margin-top:14px"><div class="ch">프로젝트 묶기 <span class="muted">${(() => { const g = new Set(Object.values(PMERGE)); return g.size ? `묶음 ${g.size}개 · ${[...g].map((x) => esc(x)).join(', ')}` : '묶음 없음'; })()}</span></div><div class="cb"><span class="muted small">폴더가 나뉘어 같은 고객 프로젝트가 따로 나오면(예: 목업빌더 시절 · 컨설턴트 사양서 도구) 하나로 묶어 그 안에서 찾습니다. 프로젝트마다 실제 폴더 위치도 보입니다. 이 브라우저에만 저장 · 동기화해도 그대로.</span> <button class="btn" style="margin-left:8px" onclick="openMerge()">프로젝트 묶기</button></div></div>` : ''}
  ${IDX ? `<div class="card" style="margin-top:14px"><div class="ch">같은 프로그램 연결 고친 것 <span class="muted">떼어 놓은 짝 ${PLINK.cut.length} · 직접 이은 짝 ${PLINK.add.length}</span></div><div class="cb"><span class="muted small">이름이 같은 사양서는 다른 폴더 · 다른 도구라도 같은 프로그램으로 잇습니다. 사양서 화면 「같은 프로그램 · 다른 사양서」 에서 연결 해제 · 직접 잇기 · 다시 잇기를 하고, 이 브라우저에만 저장됩니다(다시 동기화해도 그대로).</span>${PLINK.cut.length || PLINK.add.length ? ` <button class="btn ghost" id="plReset" style="margin-left:8px">모두 처음대로</button>` : ''}</div></div>` : ''}
  ${IDX ? `<div class="card" style="margin-top:14px"><div class="ch">읽기 품질 리포트 <span class="muted">${(IDX.warnings || []).length}건 · 마지막 동기화 ${esc(fmtTime(IDX.builtAt))}</span></div><div class="cb"><ul class="list">${(IDX.warnings || []).map((w) => `<li>${esc(w)}</li>`).join('') || '<li class="muted">문제 없음</li>'}</ul></div></div>` : ''}
  <div class="card" style="margin-top:14px"><div class="ch">이 브라우저의 색인 지우기</div><div class="cb"><span class="muted small">만든 색인과 폴더 연결을 모두 지웁니다. 사양서 파일은 건드리지 않습니다.</span> <button class="btn ghost" id="wipe" style="margin-left:8px">모두 지우기</button></div></div>`;
  if ($('addRoot')) $('addRoot').onclick = addRootFlow;
  if ($('plReset')) $('plReset').onclick = () => { if (!confirm('연결 해제 · 직접 잇기로 고친 것을 모두 지우고 이름으로 판단한 처음 상태로 돌릴까요?')) return; PLINK = { cut: [], add: [] }; savePlink(); rePrepare('같은 프로그램 연결을 처음대로 돌렸습니다'); };
  $('syncNow').onclick = () => runSync(true);
  document.querySelectorAll('.root input').forEach((i) => (i.onchange = async () => { const r = SF.roots.find((x) => x.id === i.dataset.id); r[i.dataset.k] = i.value.trim(); await SF.saveRoots(); toast('저장했습니다 — 프로젝트 이름은 다음 동기화부터 반영됩니다'); }));
  document.querySelectorAll('[data-grant]').forEach((b) => (b.onclick = async () => { const r = SF.roots.find((x) => x.id === b.dataset.grant); if (await SF.perm(r.handle, true)) { showBanner(); renderSettings(); } }));
  document.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => { if (!confirm('이 폴더 연결을 끊을까요? (파일은 그대로입니다)')) return; await SF.removeRoot(b.dataset.rm); renderSettings(); }));
  bindEvSettings();
  if (sec === 'ev' && $('evset')) $('evset').scrollIntoView({ block: 'start' });
  $('wipe').onclick = async () => { if (!confirm('이 브라우저의 색인과 폴더 연결을 모두 지울까요?')) return; await SF.del('index'); await SF.del('xcache'); await SF.del('evpatch'); await SF.del('tdpatch'); EVP = []; TDP = null; TD = { byP: {}, all: {}, std: {}, eff: {}, last: '' }; SF.roots = []; await SF.saveRoots(); IDX = null; S = []; PROJ = {}; TBL = {}; updateSyncBtn(); go('#/'); };
}
const fmtTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? iso : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* ---------------- 동기화 ---------------- */
let syncing = false;
async function addRootFlow() {
  try { await SF.addRoot(); } catch (e) { if (e.name !== 'AbortError') toast('폴더를 열지 못했습니다: ' + e.message); return; }
  DEMO = false; await runSync(true);
}
async function runSync(ask) {
  if (syncing || !SF.roots.length) { if (!SF.roots.length) toast('먼저 사양서 폴더를 연결하세요'); return; }
  if (ask) for (const r of SF.roots) await SF.perm(r.handle, true);
  syncing = true; DEMO = false; updateSyncBtn('읽는 중…');
  const bar = document.createElement('div'); bar.className = 'progress'; bar.style.width = '5%'; document.body.appendChild(bar);
  let ticks = 0;
  try {
    const idx = await SF.sync((msg, n) => { ticks++; bar.style.width = Math.min(92, 5 + ticks * 0.6) + '%'; $('syncTxt').textContent = `읽는 중 · ${n}건`; $('syncBtn').title = msg; });
    prepare(idx); showBanner();
    toast(`사양서 ${idx.specs.length}건 색인 완료${idx.parsedNow ? ` · 엑셀 ${idx.parsedNow}개 새로 읽음` : ' · 바뀐 엑셀 없음'}`);
    const [r] = route(); if (r !== 'q') render(); else render();
  } catch (e) { console.error(e); toast('동기화 실패: ' + (e.message || e)); }
  finally { syncing = false; bar.style.width = '100%'; setTimeout(() => bar.remove(), 400); updateSyncBtn(); }
}
function updateSyncBtn(txt) {
  const b = $('syncBtn');
  b.classList.toggle('busy', !!txt); b.classList.toggle('off', !IDX || DEMO);
  $('syncTxt').textContent = txt || (DEMO ? '예시 데이터' : IDX ? `${S.length}건 · ${fmtTime(IDX.builtAt).slice(5)}` : '폴더 연결');
  b.title = IDX && !DEMO ? `마지막 동기화 ${fmtTime(IDX.builtAt)} — 누르면 다시 읽습니다` : '';
}
$('syncBtn').onclick = () => (SF.roots.length ? runSync(true) : SF.supported ? addRootFlow() : toast('Chrome 또는 Edge 에서 폴더를 연결할 수 있습니다'));
async function showBanner() {
  updateSyncBtn();
  const need = [];
  for (const r of SF.roots) if (!(await SF.perm(r.handle, false))) need.push(r);
  $('banner').innerHTML = DEMO ? `<div class="bn" style="background:var(--brand-soft);color:var(--brand-ink)">예시 데이터로 보는 중입니다. 내 사양서를 보려면 폴더를 연결하세요.<button class="btn pri" onclick="document.getElementById('syncBtn').click()">폴더 연결</button></div>`
    : need.length ? `<div class="bn">브라우저를 다시 열어 폴더 읽기 허용이 풀렸습니다. 검색은 되지만 목업 · 엑셀 미리보기와 새 사양서 반영을 하려면 허용해 주세요.<button class="btn" id="regrant">폴더 다시 허용</button></div>`
    : IDX && !syncing && (IDX.revs || 0) < SF.INDEX_REVS ? `<div class="bn">새 기능을 쓰려면 동기화를 한 번 해 주세요 — ${(IDX.revs || 0) < 2 ? '판 표시 · 옛 판 검색 · ' : ''}${(IDX.revs || 0) < 3 ? '진척 현황판(초안만 있는 프로그램 · 확정 뒤 고친 초안) · ' : ''}${(IDX.revs || 0) < 4 ? '근거 자료(회의록 · 교육 ↔ 사양서) · ' : ''}${(IDX.revs || 0) < 5 ? '작성 간트(시작일 · 확정 이력) · ' : ''}${(IDX.revs || 0) < 6 ? '출력물 미리보기(목업 폴더의 그림 · PDF) · ' : ''}${(IDX.revs || 0) < 7 ? '작성 간트 — 날짜가 없을 때 파일 수정일로 채우기 · ' : ''}테이블 사전(AI 정리로 넣은 테이블 정보).<button class="btn" id="regrant">지금 동기화</button></div>` : '';
  if ($('regrant')) $('regrant').onclick = () => runSync(true);
}

/* ---------------- 미리보기 (목업 · 그림 · 엑셀) ----------------
 * 목업 = 화면 HTML · 출력물 = 목업 폴더(수기는 출력물 자료)의 그림 · PDF — 같은 자리에서 미리보고 눌러서 크게 연다 */
const VIEW_IMG = /\.(png|jpe?g|gif|webp|bmp|svg)$/i, VIEW_PDF = /\.pdf$/i;
function viewKind(ref) { const n = fileName(ref); return VIEW_IMG.test(n) ? 'img' : VIEW_PDF.test(n) ? 'pdf' : 'html'; }
function viewList(s) {
  const out = [...(s.mockups || [])];
  for (const f of s.outputs || []) if (f.path && (VIEW_IMG.test(f.name) || VIEW_PDF.test(f.name)) && !out.includes(f.path)) out.push(f.path);
  const rk = (m) => ({ html: 0, img: 1, pdf: 2 })[viewKind(m)];
  return out.map((m, i) => [m, i]).sort((a, b) => rk(a[0]) - rk(b[0]) || a[1] - b[1]).map((x) => x[0]);
}
function viewLabel(v) { const o = v.filter((m) => viewKind(m) !== 'html').length; return !o ? '목업' : o === v.length ? '출력물' : '목업 · 출력물'; }
function viewCountTxt(v) { const o = v.filter((m) => viewKind(m) !== 'html').length, h = v.length - o; return [h ? `목업 ${h}` : '', o ? `출력물 ${o}` : ''].filter(Boolean).join(' · '); }
/* lazy = 목업 모음처럼 화면에 들어올 때 불러오기(data-lazy) */
function viewThumb(ref, lazy) {
  const k = viewKind(ref), a = lazy ? 'data-lazy' : 'data-ref';
  if (k === 'img') return `<img ${a}="${esc(ref)}" alt="">`;
  if (k === 'pdf') return `<div class="pdfph"><svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg><b>PDF</b><small>누르면 크게</small></div>`;
  return `<iframe ${a}="${esc(ref)}" tabindex="-1"${lazy ? ' loading="lazy"' : ''}></iframe>`;
}
async function hydrate(root) {
  if (DEMO) {
    root.querySelectorAll('[data-ref]').forEach((el) => {
      // 예시 목업(demo:이름)은 예시 데이터 안의 HTML 로 그린다
      const v = (SF.demoMocks || {})[el.dataset.ref];
      if (v && el.tagName === 'IFRAME') { el.srcdoc = v; el.removeAttribute('data-ref'); return; }
      if (v && el.tagName === 'IMG') { el.src = v; el.removeAttribute('data-ref'); return; } // 예시 출력물 그림(data: 주소)
      const p = el.closest('.thumb,.mini-mock'); if (p) p.innerHTML = '<div class="ph">예시 — 미리보기 없음</div>';
    });
    return;
  }
  for (const el of root.querySelectorAll('iframe[data-ref],img[data-ref]')) {
    try { el.src = el.tagName === 'IFRAME' ? await SF.thumbUrl(el.dataset.ref) : await SF.blobUrl(el.dataset.ref); }
    catch (e) { const p = el.closest('.thumb,.mini-mock'); if (p) { el.remove(); p.insertAdjacentHTML('afterbegin', '<div class="ph">폴더 허용이 필요합니다</div>'); } }
  }
}
/* ---------------- 패치 노트 ----------------
 * 새 판을 올릴 때 맨 위에 한 줄 추가한다. 위쪽 버전 표시는 맨 위 항목(PATCH[0].v)으로 바뀐다.
 * index.html 의 (ver.…) 표시와 css · js 주소 끝 ?v=… 도 같은 버전으로 바꾼다 (옛 파일 캐시 방지).
 * 버전을 올리지 않고 css · js 만 고쳐도 ?v= 는 바꾼다(버전.1 · 버전.2 …) — 같은 주소면 옛 파일이 그대로 쓰인다.
 * 버전 = 날짜(yyyymmdd).번호(3자리) — 날짜가 바뀌면 번호는 001 부터 다시 센다. */
const PATCH = [
  { v: '20261211.004', at: '2026-12-11 19:00', sum: '표준 테이블 사전 — 표준 · 사이트 · 병합 보기',
    items: ['AI 정리 테이블 정보의 저장할 곳에 「표준 테이블」 추가 — 모든 프로젝트 공통', '표준 사전 파일 = 연결한 폴더 맨 위 _테이블/표준테이블사전.json', '사이트 정보를 넣지 않은 테이블은 모든 프로젝트에서 표준 정보를 씀', '테이블 정보 보기 — 자동 · 표준 · 사이트 · 병합', '병합 때 겹치는 칸은 「사이트 먼저」 · 「표준 먼저」 중에서 고름', '테이블 화면 컬럼 사전에 출처 칸 — 표준 · 사이트 추가 · 사이트 변경', '「사이트 추가」 · 「사이트 변경」으로 거르기', '테이블 모음에 출처 칸과 거르기', '사이트 정보를 넣을 때 「표준에 있는 테이블은 바뀐 것만」 선택', '표준 사전을 읽으려면 동기화를 한 번 해 주세요'] },
  { v: '20261211.003', at: '2026-12-11 17:00', sum: '테이블 지도 — 모듈 × 테이블 · 관계도',
    items: ['홈 도구 타일 「테이블 지도」 추가', '모듈 × 테이블 지도 — 줄 = 테이블 · 열 = 모듈 · 칸 = 사양서 수와 CRUD', '칸을 누르면 그 모듈에서 그 테이블을 쓰는 사양서가 펼쳐짐', '「여러 모듈이 쓰는 테이블」 · 「여러 모듈이 저장하는 테이블」로 거르기', '관계도 — 가운데 테이블과 이어진 테이블을 그림으로', '사전 관계 · 같은 쿼리 · 같은 사양서를 선 색으로 나눔', '이어진 테이블을 누르면 근거(쿼리 파일 · 사양서 · CRUD)가 오른쪽에', '테이블 모음 · 테이블 화면에 「관계도」 단추', '다시 동기화할 필요 없음'] },
  { v: '20261211.002', at: '2026-12-11 14:00', sum: '테이블 · 컬럼 · 쿼리 모음 · 검색 결과 묶어 보기',
    items: ['검색 결과에 「묶어 보기」 줄 추가', '찾은 사양서가 쓰는 테이블 · 화면 컬럼 · 목업 · 쿼리를 따로 모아 봄', '검색어가 걸린 테이블 · 컬럼 · 쿼리를 먼저 보임', '홈 숫자 띠의 테이블 · 화면 컬럼 매핑 · 쿼리 파일을 누르면 그 모음으로 감', '테이블 모음 — 사전 있음 · 없음 · 사전에만으로 거르기', '쿼리 모음 — 쿼리 글 안까지 찾기', '다시 동기화할 필요 없음'] },
  { v: '20261211.001', at: '2026-12-11 10:00', sum: '작성 간트 — 화면 맞춤을 꽉 차게',
    items: ['화면 맞춤이 처음 ~ 마지막 날을 화면 폭에 꽉 채움', '오른쪽에 비워 두던 글자 자리를 없앰', '끝에서 넘치는 글자는 막대 앞으로 옮김', '막대 앞에 자리가 없으면 막대 끝 안쪽에 씀', '칸 최소 폭을 없애 기간이 길어도 좌우 스크롤이 생기지 않음', '칸이 아주 좁으면 날짜 숫자는 숨김(마우스를 올리면 보임)'] },
  { v: '20261210.002', at: '2026-12-10 19:00', sum: '용어 정리',
    items: ['사양서 도구 이름을 「컨설턴트 사양서 도구」로 통일', '제품 이름을 화면 글에서 뺌 — 목업 모음 무리 이름은 「소스」', '폴더 이름을 알아보는 규칙은 그대로', '다시 동기화할 필요 없음'] },
  { v: '20261210.001', at: '2026-12-10 18:00', sum: 'AI 정리 화면 · 테이블 사전',
    items: ['AI 에 맡기는 일을 「AI 정리」 화면 한곳에 모음 — 홈 도구 타일 「AI 정리」', '단계는 하나로 같음 — 종류 고르기 · 프롬프트 복사 · AI 에 보내기 · 결과 붙여 넣기 · 확인 후 저장', '붙여 넣는 칸은 하나 — 결과 첫 줄로 종류를 알아봄', '근거 자료의 AI 상자는 폴더 · 설정에서 AI 정리로 옮김 — 옛 결과도 그대로 읽음', '새 종류 「테이블 정보」 — 테이블 정의서 · DDL · ERD 를 AI 로 정리해 테이블 사전을 만듦', '사전은 고객 프로젝트마다 하나 — 프로젝트 폴더 _테이블/ 에 저장 · 묶은 프로젝트는 하나를 같이 씀', '저장 전 미리 보기 — 새로 · 바뀜 · 같음과 바뀐 칸', '빈 칸은 이미 넣은 값을 지우지 않음 · 마지막 저장은 되돌리기 가능', '테이블 화면 — 사전 정보 · 컬럼 사전(사양서에서 쓰는지) · 관계', '사양서 테이블 카드 — 사전 이름 · 컬럼 정보 · 사전에 없는 컬럼 ⚠', '컬럼 영향도 · 검색 · 영향도 입력칸에 사전 이름', '일관성 검사 ④ 사전에 없는 컬럼 · ⑤ 테이블 이름 다름', '근거 프롬프트에 테이블 한글 이름', '알림 글이 길면 줄을 나눠 보임', '새 기능을 쓰려면 한 번 다시 동기화'] },
  { v: '20261209.007', at: '2026-12-09 19:00', sum: '작성 간트 — 날짜가 없으면 파일 수정일로 채움',
    items: ['초안 이름 · 확정 기록에 날짜가 없거나 시작을 모르면 초안 · 확정본(old 포함) · 목업 · 대화메모 파일의 수정일로 채움(가장 이른 날 = 시작 · 마지막 날 = 끝)', '수기 사양서는 엑셀 판 · 목업 파일의 수정일(없으면 SQL · 프롬프트 · 검토 자료) · 확정일이 없으면 마지막 수정일을 확정일로', '끝보다 반년 넘게 앞선 파일 날짜는 옛 양식을 복사해 온 것으로 보고 시작일로 쓰지 않음', '채운 날짜는 추정 — 점선 막대 · 이름 아래 ≈ · 막대 옆 「파일 날짜」 · 위 숫자 「파일 날짜로 채움」', '표시 스위치 「날짜 없으면 파일 수정일」(기본 켬)로 끄면 예전처럼 · 브라우저는 파일 만든 날을 알 수 없어 수정일만 씀', '새 기능을 쓰려면 한 번 다시 동기화'] },
  { v: '20261209.006', at: '2026-12-09 18:00', sum: '작성 간트 보기 옵션 — 모듈별 · 전체 한 줄 · 주 · 월 · 화면 맞춤',
    items: ['묶음: 사양서별(기본 · 처음부터 있던 보기) · 모듈별(모듈마다 긴 막대 한 줄 + 맨 위 전체) · 전체 한 줄(첫 시작 ~ 마지막 확정 막대 하나)', '모듈별 · 전체 막대는 진할수록 그때 쓰던 사양서가 많음(숫자 = 건수) · 아래 ◆ = 그 칸에서 확정한 수 · 마우스를 올리면 사양서 이름', '모듈 막대(또는 이름)를 누르면 그 모듈의 사양서별 보기로 들어감', '단위: 일(기본) · 주(월 ~ 일 한 칸 · 주 번호) · 월 — 세 보기 모두에 씀', '너비: 좁게 · 보통 · 넓게에 「화면 맞춤」 추가 — 처음 ~ 마지막 날을 좌우 스크롤 없이 화면 폭에 맞춤(창 크기 · 전체 화면에 따라 다시 맞춤)', '고른 묶음 · 단위 · 너비는 이 브라우저에 저장 · 범례에 오늘 줄 추가'] },
  { v: '20261209.005', at: '2026-12-09 17:00', sum: '출력물 미리보기 — 목업 폴더의 그림 · PDF 도 목업처럼',
    items: ['출력물 사양서의 목업 폴더에 둔 png · jpg · gif · webp · svg 그림과 PDF 를 목업과 같은 자리에서 미리보기 — 사양서 오른쪽 카드 · 검색 미리보기 · 목업 모음', '그림은 작게 바로 보이고 누르면 크게 · PDF 는 PDF 카드를 누르면 브라우저 PDF 보기로 열림(쪽 넘기기 · 확대)', '카드 이름: 목업만 = 목업 · 출력물만 = 출력물 · 둘 다 = 목업 · 출력물(개수 따로) · 수기 사양서의 출력물 그림 · PDF 도 같은 카드에', '목업 모음에 모두 · 목업 · 출력물 고르기 · 처음 화면 숫자 · 진척 현황판 목업 수에도 출력물 포함', '새 기능을 쓰려면 한 번 다시 동기화'] },
  { v: '20261209.004', at: '2026-12-09 13:00', sum: '처음 화면 — 「살펴보기 도구」 제목 줄 뺌',
    items: ['검색 카드 바로 아래에 도구 타일 · 제목과 「즐겨찾기 · 최근 본 = 오른쪽 아래」 안내 줄 없앰', '매뉴얼 「상단 · 오른쪽 아래 버튼」 설명에 ★ 즐겨찾기 · 최근 본 단추 넣음'] },
  { v: '20261209.003', at: '2026-12-09 11:30', sum: '파일 이름에서 spec_ 를 뺌 — 시작 페이지는 index.html',
    items: ['spec_index.html → index.html · spec_app.js → app.js 등 모든 파일 이름 앞의 spec_ 를 뺌 · 파일 안 주소 · README 도 같이', '저장소 주소만으로 바로 열림(…/index.html 을 붙이지 않아도 됨) · 색인 · 즐겨찾기 · 설정은 그대로'] },
  { v: '20261209.002', at: '2026-12-09 11:00', sum: '목록 입력칸 안내 글 「거르기」 → 「목록에서 찾기」',
    items: ['즐겨찾기 · 최근 본 창 · 점검 · 진척 · 간트 · 목업 모음 · 메모 · 근거 확인 입력칸 안내 글을 「목록에서 찾기 — …」 로 · 사양서 안 컬럼 칸은 「이 사양서 안에서 찾기」', '「앞 N건만 보입니다」 안내 · 매뉴얼 설명 · 매뉴얼 화면 그림도 같은 말로'] },
  { v: '20261209.001', at: '2026-12-09 10:00', sum: '처음 화면 새 배치 — 즐겨찾기 · 최근 본은 오른쪽 아래 단추 창으로',
    items: ['오른쪽 아래 세로 단추 맨 위에 ★ 즐겨찾기 · 시계 최근 본 단추 — 개수 배지 · 누르면 배지 범례와 같은 크기의 창', '창: 위 두 칸으로 즐겨찾기 ↔ 최근 본 바꾸기 · 거르기 칸(이름 · 프로그램ID · 모듈) · Enter = 첫 사양서 열기 · ★ 로 바로 넣고 빼기 · 최근 본은 오늘 · 어제 · 이번 주 · 그 전으로 묶음 · 목록 지우기', '처음 화면: 검색 카드 아래 숫자 띠(사양서 수 → 전체 목록 · 목업 수 → 목업 모음) → 살펴보기 도구 → 왼쪽 최근 확정 · 개정 10건 · 오른쪽 모듈별 + 많이 쓴 테이블', '모듈 칸은 키보드(Tab · Enter)로도 열림 · 좁은 화면에서는 한 줄씩 쌓임'] },
  { v: '20261203.002', at: '2026-12-03 14:00', sum: '작성 간트 — 자동 맞춤 스크롤 · 전체 화면 · ‘시작 모름’ 글자 켜고 끄기',
    items: ['간트 위 설정 줄 — 스위치로 켜고 끔(이 브라우저에 기억)', '상하 이동 → 날짜 따라감(기본 켬): 위아래로 움직이면 보이는 사양서의 막대가 보이도록 날짜가 부드럽게 옮겨감', '좌우 이동 → 사양서 따라감(기본 켬): 좌우로 움직이면 그 날짜에 막대가 걸린 사양서 줄로 부드럽게 옮겨감 · 자동으로 움직이는 중에 그 방향을 직접 움직이면 바로 멈춤', '‘시작 모름’ 글자(기본 끔) — 시작일을 모르는 막대 옆 글자', '전체 화면 — 간트만 화면 가득 · 닫기 단추 · Esc · 다른 화면으로 가면 저절로 닫힘'] },
  { v: '20261203.001', at: '2026-12-03 13:39', sum: '작성 간트 — 사양서마다 작성 시작 ~ 확정 일정',
    items: ['홈 도구 타일 「작성 간트」(근거 확인 오른쪽) — 매뉴얼 타일은 빼고 상단 오른쪽 책 아이콘으로만 엶', '가로 = 날짜(머리 3줄: 년 · 월 · 일 · 좌우로 움직여도 년 · 월 글자는 보임) · 세로 = 사양서명(이름 칸 고정) · 토 · 일 휴일 색 · 오늘 선', '시작 = 초안 · 초안/old 의 가장 이른 초안 파일 날짜 · 모르면 확정일 하루(빗금) · ◆ 확정 · 재확정(_확정기록.json 이력) · 점선 = 확정 뒤 고친 초안', '정렬 시작 · 종료순 / 확정순 / 모듈순 · 모듈 · 글자 거르기 · 칸 넓이 3단 · 막대나 이름을 누르면 그 사양서로', '새 기능을 쓰려면 한 번 다시 동기화 · 매뉴얼에 작성 간트 항목 · 화면 추가'] },
  { v: '20261202.002', at: '2026-12-02 16:49', sum: '근거 — AI 결과 붙여 넣기 · 자료 지우기 · 매뉴얼 화면 정리',
    items: ['근거 자료 카드 「AI 로 정리해서 넣기」 — 프롬프트 복사(이 자리 사양서 목록 · 결과 형식) → AI 에 노션 · 워드 · 메모 회의록 첨부 → 결과를 통째로 붙여 넣으면 사양서에 바로 이어짐(확인됨 · 「AI 연결」 이유)', '목록에서 못 찾은 화면은 「못 찾은 화면 N」 으로 알림 · 같은 회의를 다시 넣으면 새 결과로 바꿈(아님 · 메모는 그대로) · AI 로 넣은 자료는 자동 후보를 찾지 않음', '넣은 자료마다 빨간 휴지통 — 원문 파일과 그 자료에서 이은 근거를 함께 지움', '노션 목록 페이지(하위 페이지 링크만)는 「목록 페이지 · 내용 없음」 으로 알리고 저장하지 않음 — 「하위 페이지 포함」 으로 다시 내보내기 안내 · zip 안의 zip 도 읽음', '매뉴얼 — 캡처 그림 대신 예시 데이터로 띄운 실제 화면(태그) · 밝게 · 어둡게 따라감 · 누르면 크게 · 왼쪽 목차 들여쓰기'] },
  { v: '20261202.001', at: '2026-12-02 10:00', sum: '근거 연결 — 회의록 · 교육 보고서 ↔ 사양서 (왜 만들었나)',
    items: ['폴더 · 설정 → 근거 자료 — 노션 .md · .zip 을 끌어 놓거나 글을 붙여 넣고 미리 본 뒤 저장 (프로젝트 폴더 _근거/)', '자료 줄에 화면 이름 · 프로그램ID · 요구ID · 기준 화면 ID · 드문 컬럼 라벨이 나오면 그 사양서의 근거 후보 — 새 사양서도 다음 동기화 때 찾음', '사양서 「근거」 탭 — ✓맞음 · ✕아님(다시 잇지 않음) · 메모 · +직접 추가 · 원문 · 노션 열기 · 확정 뒤 자료는 「확정 후」 표시', '요약 탭 맨 위 「왜 만들었나」 한 줄 · 홈 「근거 후보 N건 — 확인 대기」 알림 · 검색 결과 「근거 N」 배지', '근거 확인 화면 — 전체 · 후보 · 맞음 · 아님 거르기 · 글자 필터 · 엑셀 내보내기 · 매뉴얼에 근거 3항목 추가'] },
  { v: '20261130.006', at: '2026-11-30 14:08', sum: '묶음 표시 간단히 · 좁은 화면 가로 넘침 고침',
    items: ['범위 콤보의 묶은 프로젝트는 「묶음 N」 글자 없이 ⧉ 아이콘만 — 마우스를 올리면 묶은 프로젝트 이름', '화면 폭이 좁을 때(1100px 이하) 검색 결과가 화면보다 넓어져 가로 스크롤이 생기던 것 고침 — 긴 쿼리 줄은 자기 칸 안에서 잘림', '휴대폰에서 사양서 상세 화면이 탭 줄 때문에 넓어지던 것 고침 — 탭 줄만 옆으로 밀어 봄'] },
  { v: '20261130.005', at: '2026-11-30 13:54', sum: '범위 콤보 크기 · 모양 정리',
    items: ['범위 콤보 화살표를 크게 — 기본 작은 화살표 대신 꺾쇠 · 앞에 세로 구분선(칸 나눔)', '처음 화면 콤보 폭 넓힘 · 톱니바퀴 아이콘 크게 — 검색창 · 콤보 · 톱니 크기를 맞춤', '위쪽 막대 콤보도 같은 모양 · 밝게 · 어둡게 모두 꺾쇠 색 맞춤'] },
  { v: '20261130.004', at: '2026-11-30 13:41', sum: '검색 후 스크롤 · 같은 프로그램 사본 표시 · 새 파일 바로 받기',
    items: ['검색하면 결과가 맨 위부터 — 미리보기 목업이 입력칸에 커서를 두며 화면을 끌어내리던 것 막음 (작은 목업만 · 크게 열면 원본 그대로)', '새 검색어는 맨 위부터 · 같은 검색 안에서 모듈 거르기는 보던 자리 유지 · 한글 입력 중 Enter 두 번 들어가던 것 막음', '이름 · 모듈이 같아 한 프로그램으로 묶인 다른 폴더 사본도 「같은 프로그램 · 다른 사양서」 · 검색 배지에 보임 — 「따로 보기」 로 뗌', '새 판을 올리면 브라우저가 옛 css · js 대신 새 파일을 받음'] },
  { v: '20261130.003', at: '2026-11-30 12:55', sum: '범위 콤보 정리 · 톱니바퀴 폴더 관리',
    items: ['검색 범위 콤보에는 전체 프로젝트 · 프로젝트(묶음)만 — 작업공간 하위 줄 · 묶기 · 이름 바꾸기 항목은 뺌', '콤보 오른쪽 톱니바퀴 = 폴더 관리 — 프로젝트 묶기 · 폴더 위치 · 이름 바꾸기 · 폴더 연결 · 설정', '예전에 작업공간 범위를 골라 두었으면 그 프로젝트 범위로 넓힘 — 작업공간으로 좁히려면 검색창에 @작업공간이름'] },
  { v: '20261130.002', at: '2026-11-30 11:51', sum: '프로젝트 묶기 · 실제 폴더 위치',
    items: ['폴더가 나뉘어 따로 나오던 프로젝트(예: 동아일렉콤 [구] · 동아일렉콤)를 하나로 묶음 — 범위 콤보 「⧉ 프로젝트 묶기…」 또는 폴더 · 설정', '묶으면 콤보에 한 프로젝트로 나오고 그 안에서 찾음 · 이름이 같은 사양서는 프로젝트가 달라도 같은 프로그램으로 이어짐', '양쪽에 같은 이름 작업공간이 있으면 원래 프로젝트 이름을 붙여 구분', '「풀기」 로 되돌림 — 폴더 · 파일은 그대로 · 이 브라우저에만 저장', '사양서 머리 · 미리보기 · 묶기 창에 실제 폴더 위치 — 누르면 경로 복사 (폴더 · 설정에 PC 경로를 적으면 D:\\… 전체 경로)'] },
  { v: '20261130.001', at: '2026-11-30 11:34', sum: '같은 프로그램 · 다른 사양서 잇기 · 연결 해제',
    items: ['프로그램 이름이 같으면(빈칸 · 끝의 (S) 무시) 폴더 · 도구/수기 · 모듈이 달라도 같은 프로그램으로 이어 보임 — 검색 결과 「같은 프로그램 사양서 +N」 · 미리보기와 사양서 머리 줄에서 바로 이동 · 연관 탭 「같은 프로그램」', '잘못 이어진 것은 「연결 해제」 — 「떼어 놓은 것」 에서 「다시 잇기」 로 되돌림', '이미 한 프로그램으로 묶인 다른 폴더 사본은 「따로 보기」 로 떼어 냄', '이름이 달라 못 찾은 것은 「+ 직접 잇기」 로 골라 이음', '고친 것은 이 브라우저에만 저장 · 동기화해도 유지 — 폴더 · 설정에서 「모두 처음대로」'] },
  { v: '20261126.004', at: '2026-11-26 17:30', sum: '줄 맞춤 · 메뉴가 누른 자리에서 열림',
    items: ['테이블 · 컬럼 매핑 — 화살표 · 테이블 이름 · 컬럼 이름이 모든 줄에서 같은 열에 섬 (컬럼 이름은 잘리지 않음)', '검색 결과 위 테이블 안내의 쓰는 사양서 · 쿼리 탭의 쓰는 테이블을 같은 너비 칸으로 — 이름 · CRUD 자리 맞춤', '화면 배율이 100% 가 아닐 때 복사 메뉴가 멀리 열리던 것 — 누른 자리에서 열림'] },
  { v: '20261126.003', at: '2026-11-26 17:07', sum: '테이블 이름 · 컬럼 누르면 복사 메뉴 · 헤더 뒤로 버튼 정리',
    items: ['테이블 이름 · 컬럼 · 프로그램ID 를 누르면 바로 넘어가지 않고 그 자리에 메뉴 — 테이블 자세히 보기 · 복사 · 이 말로 찾기', '끌어서 고른 글자는 그대로 남아 Ctrl + C 로 복사 · Ctrl + 클릭은 예전처럼 바로 테이블 보기', '쿼리 팝업 안의 테이블 이름도 같은 메뉴 (복사해도 팝업은 그대로)', '왼쪽 위 뒤로 버튼 없앰 — 뒤로 · 앞으로는 오른쪽 아래 버튼'] },
  { v: '20261126.002', at: '2026-11-26 14:21', sum: '검색 결과 「열기」 버튼',
    items: ['검색 결과 줄마다 오른쪽 끝에 「열기 >」 버튼 — 누르면 그 사양서로 이동 (더블클릭 · 고른 뒤 Enter 와 같음)', '한 번 클릭은 그대로 오른쪽 미리보기만 바꿈'] },
  { v: '20261126.001', at: '2026-11-26 13:39', sum: '쿼리 미리보기 · 도구 작업공간 쿼리 색인',
    items: ['쿼리를 엑셀 미리보기처럼 팝업으로 바로 보기 — 사양서 화면 「쿼리 미리보기」 · 검색 미리보기 「쿼리 N」 · 걸린 줄의 「쿼리 보기 →」', '팝업에서 쿼리 안 찾기(파일별 개수) · 복사 · 테이블 이름 눌러 이동 · 30000자 넘는 파일은 전체 불러오기', '도구 작업공간의 쿼리(초안 · 시뮬레이션 · _작업 · _분석)도 그 프로그램에 붙여 검색 · 보기 (동기화 한 번 필요)', '확인 · 검증 · 시뮬레이션 쿼리는 「확인용」 표시 — 그 화면이 쓰는 테이블(CRUD)에는 넣지 않음'] },
  { v: '20261125.005', at: '2026-11-25 15:08', sum: '오른쪽 아래 이동 버튼 · 배지 범례 · 도구/수기 건수',
    items: ['오른쪽 아래 세로 버튼 — 처음 화면 · 뒤로 · 앞으로(뒤로 간 뒤에만) · 맨 위로 · 맨 아래로 (쓸 수 없을 때는 흐리게)', '상단 ? 버튼 — 화면에 나오는 배지를 실제 모양 그대로 한 줄 풀이(출처 · 모듈 · 판 · 걸린 곳 · 연관 · 테이블 · 동기화)', '처음 화면 사양서 수 밑에 도구 · 수기 건수'] },
  { v: '20261125.004', at: '2026-11-25 11:20', sum: '조합 검색(포함 · 또는 · 제외 · 붙은 말) · 검색창 넓힘',
    items: ['A B(또는 쉼표) = 모두 포함 · A | B(OR · 또는) = 둘 중 하나 · -A = 제외 · "A B" = 붙은 말 — 섞어 쓸 수 있음', '검색창 아래에 조합 버튼(누르면 넣어 줌)과 입력 중 \'이렇게 찾습니다\' 풀이 칩', '결과 제목 · 결과 안에서 다시 찾기도 같은 문법과 칩으로 보임', '검색창과 프로젝트 콤보가 한 줄을 꽉 채움'] },
  { v: '20261125.003', at: '2026-11-25 10:36', sum: '프로젝트 · 작업공간 이름을 콤보에 보일 이름으로 바꿀 수 있게 함',
    items: ['프로젝트 콤보 맨 아래 \'✎ 이름 바꾸기…\' · 폴더 · 설정의 \'이름 바꾸기\' 로 엶', '바꾼 이름은 콤보 · 범위 표시 · 사양서 경로 · @검색에 쓰임 (이 브라우저에만 저장 · 동기화해도 유지)', '버전 표시를 누르면 패치 노트(이 화면)가 열림'] },
  { v: '20261125.002', at: '2026-11-25 10:18', sum: '상단 버전 표시 모양 정리',
    items: ['\'사양서 찾기 (ver.…)\' 한 칸 띄움 · 버전 글자를 2/3 크기로'] },
  { v: '20261125.001', at: '2026-11-25 09:32', sum: '리비전(판) 관리 · 연관 프로그램 · 뒤로 가기 추가',
    items: ['같은 프로그램은 최신 판 하나로 묶어 보이고, 옛 판에만 있는 내용은 \'옛 판에만 있음\' 표시와 최신 판으로 가는 버튼', '최근 확정 · 개정과 사양서 화면에 초판 · 2판 · 3판 표시', '사양서마다 연관 탭 — 재사용 · 기준 · 참조 · 참고 · 호출 · 연계 관계와 근거 문장', '뒤로 가기 버튼(Alt + ←)', '프로젝트 콤보를 검색창 크기에 맞춤 · 밝게 모드 모듈 네모 글자 잘 보이게', '상단에 버전 표시'] },
  { v: '첫 공개', at: '2026-11-24 11:50', sum: '사양서 폴더를 연결해 테이블 · 컬럼 · 화면 · 로직 · 쿼리를 찾는 도구 첫 공개',
    items: ['여러 폴더 연결 · 동기화 (파일은 브라우저 밖으로 나가지 않음)', '통합 검색 · 결과 안에서 다시 찾기 · @프로젝트 범위', '테이블 화면(컬럼 × 화면 매핑) · 엑셀 미리보기', '글자 크기 · 화면 배율 · 밝게/어둡게 · 데모 모드'] },
];
function openPatch() {
  const rows = PATCH.map((p, i) => `<tr><td class="v">${/^\d/.test(p.v) ? 'ver.' : ''}${esc(p.v)}${i === 0 ? '<span class="now">현재</span>' : ''}</td><td class="d">${esc(p.at)}</td><td class="s"><b>${esc(p.sum)}</b>${p.items.length ? `<ul>${p.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</td></tr>`).join('');
  openModal('패치 노트', `<div class="pn"><div class="pnh">Spec Finder · 사양서 찾기 — 판마다 바뀐 기능 (최근 순)</div><table><thead><tr><th>버전</th><th>일시</th><th>요약</th></tr></thead><tbody>${rows}</tbody></table></div>`);
}
window.openPatch = openPatch;

/* 배지 범례 — 화면에 나오는 배지를 실제 모양 그대로 보이고 한 줄로 풀이 */
function openLegend() {
  const C = (cls, t, st) => `<span class="chip ${cls}"${st ? ` style="${st}"` : ''}>${esc(t)}</span>`;
  const KD = { name: '검색어가 화면(프로그램) 이름에 있음', col: '화면 컬럼 라벨 · 테이블 컬럼에 있음', tbl: '쓰는 테이블 이름에 있음', sql: '쿼리 · SQL 파일에 있음', logic: '처리 로직 · 동작 설명에 있음', svc: '서비스 · API 이름에 있음', cmb: '콤보 · 코드 정의에 있음', ov: '개요 · 요약에 있음', memo: '결정 메모(_대화메모.md)에 있음', req: '요청 글(컨설턴트 요청 원문)에 있음', rev: '검토 기록에 있음', hist: '변경 이력 시트에 있음', full: '위 구역이 아닌 엑셀 본문 어딘가에 있음', ev: '확인된 회의 · 교육 근거 줄에 있음', old: '지금 판에는 없고 옛 판에만 있음' };
  const RD = { '같은 프로그램': '이름이 같은(또는 직접 이은) 다른 폴더 · 다른 도구의 사양서 — 연결 해제 · 직접 잇기 가능', 재사용: '저 화면 · 기능을 그대로 다시 씀', 기준: '저 화면을 기준(기반)으로 만듦', 참조: '저 화면 · 자료를 참조함', 참고: '저 화면과 같은 방식 · 동일하게 처리', 호출: '저 화면을 팝업 · 이동 · 클릭으로 엶', 연계: '저 화면과 값을 주고받음(전달 · 가져옴)', '같은 기준 화면': '둘 다 같은 표준 화면을 기준으로 함', 연관: '「연관 프로그램」 칸에 적혀 있음', 언급: '글에 이름만 나옴(종류를 가를 말이 없음)' };
  const row = (b, d) => `<div class="lgr"><div class="lgb">${b}</div><div class="lgd">${d}</div></div>`;
  const grp = (t, rows, note) => `<section class="lgg"><h4>${t}</h4>${note ? `<div class="lgn">${note}</div>` : ''}${rows.join('')}</section>`;
  const mods = Object.keys(MODC);
  const html = `<div class="pn lg"><div class="pnh">화면에 나오는 배지 · 표시가 무엇을 뜻하는지 한 줄로 풀었습니다. 배지 위에 마우스를 올려도 설명이 나옵니다.</div><div class="lgcols">
  ${grp('출처 — 누가 만든 사양서인가', [
    row(srcChip({ source: '도구' }), '컨설턴트 사양서 도구로 만들어 확정한 사양서 — 연결 폴더에 <code>_프로젝트정보.json</code> 이 있고 <code>확정/…_컨설턴트확정.xlsx</code> 를 읽음'),
    row(srcChip({ source: '수기' }), '도구 밖에서 사람이 직접 만든 사양서 — 폴더 이름이 <code>모듈_ID_이름</code> 꼴(예 SD_SD001_판매계획등록)'),
    row('<span class="lgdot"></span><span class="lgdot m"></span>', '검색 결과 이름 옆 점 — 파랑 = 도구 · 주황 = 수기'),
  ])}
  ${grp('모듈', [
    row(mods.map((m) => modTag(m)).join(''), mods.map((m) => `${m} ${MODN[m] || ''}`).join(' · ')),
    row(modTag('XX'), '위에 없는 모듈은 이름으로 색을 정함 · <code>?</code> = 모듈을 알 수 없음'),
  ], '색 네모를 누르면(처음 화면 모듈별) 그 모듈만 봅니다.')}
  ${grp('판(리비전)', [
    row(revTag({ rev: 1 }), '처음 확정한 판'),
    row(revTag({ rev: 2 }), '다시 확정한 판 — 숫자가 클수록 새 판'),
    row(C('stale', '최신 판 아님'), '같은 프로그램의 더 새 판이 있음 → 최신 판으로 가는 버튼이 함께 나옴'),
    row(C('', '같은 판 · 다른 폴더'), '날짜 · 판이 같은 사본이 다른 폴더에도 있어 한쪽을 대표로 보임'),
    row(C('stale', '옛 판(초판)에만 있음'), '검색어가 지금 판에는 없고 옛 판에만 있음(지워졌거나 바뀐 내용)'),
  ], '같은 프로그램은 최신 판 하나로 묶어 셉니다.')}
  ${grp('사양서 머리', [
    row(C('id', 'SDSOQUI0023') + C('id', 'ID 미정'), '프로그램ID · 아직 ID 를 받지 않은 신규 화면은 ID 미정'),
    row(C('id', 'SD001'), '요구ID(요구사항 번호) — 있을 때만'),
    row(C('ok', '모델JSON v1') + C('ok', '표준엑셀 v1'), '구조를 읽은 방식 — 도구 모델 JSON 또는 표준 엑셀 양식을 알아보고 구역별로 색인함'),
    row(C('warn', '구조 미해석 · 본문만'), '양식을 알아보지 못해 글만 색인함 — 걸린 곳이 「본문」으로만 나옴'),
    row(C('', '엑셀 없음 · 자료만'), '엑셀 사양서 없이 목업 · 쿼리 · 메모 같은 자료만 있음'),
  ])}
  ${grp('걸린 곳 — 검색어가 사양서 어디에 나왔나', Object.keys(KIND).map((k) => row(kindTag(k), KD[k])))}
  ${grp('연관 종류 — 다른 프로그램과의 관계', [
    ...RORDER.map((t) => row(relTag(t), RD[t])),
    row('<span class="lgdir">→</span><span class="lgdir">←</span>', '→ 이 사양서가 저 프로그램을 말함 · ← 저 프로그램 사양서가 이 사양서를 말함'),
    row(C('spc', '같은 프로그램 사양서 +1'), '검색 결과 — 이름이 같은 사양서가 다른 폴더 · 다른 도구에도 있음 (사양서 머리 줄에서 바로 이동)'),
    row(spHow('이름') + spHow('직접'), '같은 프로그램으로 본 까닭 — 이름이 같음(빈칸 · 끝의 (S) 무시) · 사람이 직접 이음'),
  ], '사양서 글에 다른 화면 이름 · 프로그램ID · 요구ID 가 나오면 그 문장의 말로 종류를 가릅니다(같은 프로젝트 · 최신 판).')}
  ${grp('테이블 · 컬럼', [
    row(`<span class="tbl">S_SO_HDR</span>`, '테이블 이름 — 누르면 그 테이블을 쓰는 사양서 · 컬럼 매핑'),
    row(crudHtml('CR'), '그 화면이 테이블에 하는 일 — C 등록 · R 조회 · U 수정 · D 삭제(진한 글자만 함)'),
    row(C('add', '추가'), '이 사양서에서 새로 넣은 컬럼 · 항목'),
    row(C('chg', '변경'), '기준 화면에서 바꾼 컬럼 · 항목'),
    row('<span class="aux">확인용</span>', '쿼리 목록에서 확인 · 검증 · 시뮬레이션 · 작업용 쿼리 — 보기 · 검색은 되지만 그 화면이 쓰는 테이블(CRUD)에는 넣지 않음'),
  ])}
  ${grp('폴더 · 동기화', [
    row(C('ok', '읽기 허용됨'), '연결한 폴더를 지금 읽을 수 있음'),
    row(C('warn', '다시 허용 필요'), '브라우저가 폴더 권한을 잊음 — 눌러서 다시 허용(파일은 그대로)'),
    row('<span class="sync lgsync"><span class="dot"></span>127건 · 11-25 09:18</span>', '상단 동기화 — 사양서 수 · 마지막으로 다시 읽은 때. 새로 확정한 사양서는 눌러서 동기화해야 나옴'),
  ])}
  </div></div>`;
  openModal('배지 범례', html);
}
window.openLegend = openLegend;
(() => {
  const b = $('verBtn'); if (!b) return;
  b.textContent = '(ver.' + PATCH[0].v + ')';
  const open = (e) => { e.preventDefault(); e.stopPropagation(); openPatch(); };
  b.addEventListener('click', open);
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); });
})();

function openModal(title, html, tools) { $('modal').classList.remove('sm'); $('mTitle').textContent = title; $('mBody').innerHTML = html; $('mTools').innerHTML = tools || ''; $('modal').classList.add('on'); updateFab(); }
function closeModal() { $('modal').classList.remove('on', 'sm'); $('mBody').innerHTML = ''; updateFab(); }
window.closeModal = closeModal;
window.openMock = async (ref) => {
  const vk = viewKind(ref);
  if (vk === 'img') return openImg(ref);
  if (vk === 'pdf') return openPdf(ref);
  if (DEMO) { const h = (SF.demoMocks || {})[ref]; if (h) { openModal(fileName(ref), '<iframe id="demoMock"></iframe>'); $('demoMock').srcdoc = h; } else toast('예시 데이터라 목업 미리보기가 없습니다'); return; }
  try { const u = await SF.blobUrl(ref, 'text/html;charset=utf-8'); openModal(fileName(ref), `<iframe src="${u}"></iframe>`); } catch (e) { toast(e.message); } };
window.openImg = async (ref) => {
  if (DEMO) { const u = (SF.demoMocks || {})[ref]; if (u) openModal(fileName(ref), `<img src="${u}">`); else toast('예시 데이터라 그림 미리보기가 없습니다'); return; }
  try { const u = await SF.blobUrl(ref); openModal(fileName(ref), `<img src="${u}">`); } catch (e) { toast(e.message); } };
window.openPdf = async (ref) => {
  if (DEMO) { toast('예시 데이터라 PDF 미리보기가 없습니다'); return; }
  try { const u = await SF.blobUrl(ref, 'application/pdf'); openModal(fileName(ref), `<iframe src="${u}"></iframe>`); } catch (e) { toast(e.message); } };
window.openFile = async (ref) => {
  const n = fileName(ref).toLowerCase();
  if (/\.(png|jpe?g|gif|webp)$/.test(n)) return openImg(ref);
  if (/\.xlsx$/.test(n)) return openExcelRef(ref);
  if (/\.html?$/.test(n)) return openMock(ref);
  try {
    const f = await (await SF.fileHandle(ref)).getFile();
    if (/\.pdf$/.test(n)) return openPdf(ref);
    if (f.size < 2e6 && /\.(sql|txt|md|json|xml|cs|js|vb|asp|aspx|config|csv|log)$/.test(n)) return openModal(fileName(ref), `<pre class="code" style="border-radius:0;max-height:none;min-height:100%">${esc(SF.decode(await f.arrayBuffer()))}</pre>`);
    copyPath(ref);
  } catch (e) { toast(e.message); }
};
window.openExcel = (key) => { const s = BYKEY[key]; if (s && s.excel) openExcelRef(s.excel); };
window.openExcelRef = async (ref) => {
  try {
    openModal(fileName(ref), '<div class="empty">엑셀을 읽는 중…</div>');
    const f = await (await SF.fileHandle(ref)).getFile();
    const wb = SF.readBook(await f.arrayBuffer());
    const show = (n) => {
      $('mBody').innerHTML = `<div class="xltabs">${wb.SheetNames.map((x) => `<button class="${x === n ? 'on' : ''}" data-n="${esc(x)}">${esc(x)}</button>`).join('')}</div><div class="xl">${XLSX.utils.sheet_to_html(wb.Sheets[n], { header: '', footer: '' })}</div>`;
      $('mBody').querySelectorAll('.xltabs button').forEach((b) => (b.onclick = () => show(b.dataset.n)));
    };
    $('mTools').innerHTML = `<button class="btn" id="dlx">파일 받기</button><button class="btn" onclick="copyPath('${esc(ref)}')">경로 복사</button>`;
    $('dlx').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); };
    show(wb.SheetNames.find((n) => /^\s*2[.\s]/.test(n)) || wb.SheetNames[0]);
  } catch (e) { closeModal(); toast(e.message || String(e)); }
};
window.copyPath = (ref) => {
  const p = SF.fullPath(ref);
  try { navigator.clipboard.writeText(p); } catch (e) {}
  const root = SF.roots.find((r) => r.id === String(ref).split('|')[0]);
  toast(root && root.absPath ? '경로를 복사했습니다 — 탐색기 주소창에 붙여 넣으세요' : '폴더 안 경로를 복사했습니다 (폴더 설정에 PC 경로를 적으면 전체 경로가 복사됩니다)');
};

SF._app = { load: (idx) => { DEMO = false; prepare(idx); showBanner(); render(); }, demo: () => { DEMO = true; prepare(SF.demoIndex()); showBanner(); render(); } }; // 시험용 · 매뉴얼 그림용

/* ---------------- 시작 ---------------- */
$('themeBtn').onclick = () => {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const nx = cur === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = nx; ls.set('sf.theme', nx);
};
/* 보기 설정 — 글자 크기(--fz)와 화면 배율(--zoom). 이 브라우저에 기억한다 */
const VIEW = { fz: { min: 0.85, max: 1.5, step: 0.05, def: 1, lab: '글자 크기', sub: '글자만 키움 · 배치 그대로' }, zoom: { min: 0.7, max: 1.6, step: 0.1, def: 1, lab: '화면 배율', sub: '여백 · 도형까지 함께' } };
function viewGet(k) { const v = parseFloat(ls.get('sf.' + k)); return isNaN(v) ? VIEW[k].def : v; }
function viewSet(k, v) {
  const o = VIEW[k]; v = Math.round(Math.min(o.max, Math.max(o.min, v)) * 100) / 100;
  document.documentElement.style.setProperty('--' + k, v); ls.set('sf.' + k, v); drawView();
}
function drawView() {
  $('dpop').innerHTML = Object.entries(VIEW).map(([k, o]) => `<div class="r"><b>${o.lab}<small>${o.sub}</small></b>
    <span class="st"><button data-k="${k}" data-d="-1" title="작게">−</button><span>${Math.round(viewGet(k) * 100)}%</span><button data-k="${k}" data-d="1" title="크게">+</button></span></div>`).join('')
    + `<div class="ft"><span>이 브라우저에 기억합니다</span><a id="viewReset">기본값</a></div>`;
  $('dpop').querySelectorAll('.st button').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.k; viewSet(k, viewGet(k) + VIEW[k].step * +b.dataset.d); }));
  $('viewReset').onclick = (e) => { e.stopPropagation(); viewSet('fz', 1); viewSet('zoom', 1); };
}
$('viewBtn').onclick = (e) => { e.stopPropagation(); drawView(); $('dpop').classList.toggle('on'); };
$('dpop').onclick = (e) => e.stopPropagation();
document.addEventListener('click', () => $('dpop').classList.remove('on'));
(async function boot() {
  track();
  await SF.loadRoots();
  const idx = await SF.get('index');
  if (idx && idx.schema === SF.SCHEMA && SF.roots.length) {
    // 근거(맞음 · 아님 · 메모 · 넣은 자료)는 파일에 바로 쓰고, 다음 동기화 전까지는 이 브라우저에 둔 사본으로 보인다
    try { const p = await SF.get('evpatch'); if (p && p.evidence && p.builtAt === idx.builtAt) idx.evidence = p.evidence; } catch (e) { console.warn(e); }
    // 테이블 사전(AI 정리로 넣은 것)도 같은 방식 — 다음 동기화 때 파일에서 다시 읽는다
    try { const p = await SF.get('tdpatch'); if (p && p.tdict && p.builtAt === idx.builtAt) idx.tdict = p.tdict; } catch (e) { console.warn(e); }
    prepare(idx);
  }
  await showBanner();
  render();
  // 열 때마다 조용히 다시 읽기 (허용이 살아 있을 때만 · 바뀐 엑셀만 새로 읽음)
  if (SF.roots.length) {
    let all = true; for (const r of SF.roots) if (!(await SF.perm(r.handle, false))) all = false;
    if (all) runSync(false);
  }
})();
})();
