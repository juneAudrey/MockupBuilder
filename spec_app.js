/* spec_app.js — 화면 (검색 · 결과 · 사양서 · 테이블 · 폴더 설정) */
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
// 프로젝트 묶음: { '원래 프로젝트': '묶음 이름' } — 여러 폴더(예: 목업빌더 시절 · AX사양서도구)를 한 프로젝트로 보고 찾는다 · 이 브라우저에만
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
const KIND = { name: '화면 이름', col: '컬럼', tbl: '테이블', sql: '쿼리', logic: '로직', svc: '서비스', cmb: '콤보', ov: '요약', memo: '결정 메모', req: '요청 글', rev: '검토', hist: '변경 이력', full: '본문', old: '옛 판에만' };
const KC = { col: 'var(--k-col)', tbl: 'var(--k-tbl)', sql: 'var(--k-sql)', logic: 'var(--k-logic)', svc: 'var(--k-svc)', cmb: 'var(--k-cmb)', old: 'var(--warn)' };
const kindTag = (k) => `<span class="kind" style="--kc:${KC[k] || 'var(--k-etc)'}">${KIND[k]}</span>`;
const MODN = { APPR: '결재', BC: '기준정보', BA: '기준정보', IM: '재고', MM: '구매', PP: '생산', SD: '영업', QM: '품질', FI: '재무', CO: '원가', HR: '인사', AC: '회계' };
// 모듈 배지 색 — 흰 글자와 대비 4.5:1 이상 (밝게 · 어둡게 둘 다)
const MODC = { SD: '#1d4ed8', MM: '#047857', IM: '#b45309', PP: '#be123c', BC: '#475569', APPR: '#6d28d9', QM: '#0e7490', FI: '#4338ca', CO: '#a21caf', HR: '#c2410c' };
function modColor(m) { if (MODC[m]) return MODC[m]; let h = 0; for (const c of m || '') h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 60% 34%)`; }
const modTag = (m) => `<span class="mod" style="--mc:${modColor(m)}" title="${esc(MODN[m] || m)}">${esc(m || '?')}</span>`;
const crudHtml = (c) => `<span class="crud">${'CRUD'.split('').map((x) => `<i class="${x} ${c && c.includes(x) ? 'on' : ''}">${x}</i>`).join('')}</span>`;
const tblHtml = (t) => `<span class="tbl" title="누르면 자세히 보기 · 복사 메뉴 (Ctrl + 클릭 = 바로 테이블 보기)" onclick="event.stopPropagation();go('${link('t', t)}')">${esc(t)}</span>`;
const srcChip = (s) => s.source === '수기' ? '<span class="chip src-m" title="도구 밖에서 만든 사양서">수기</span>' : '<span class="chip src-t" title="AX사양서도구로 만든 사양서">도구</span>';
const pidTxt = (s) => (s.programId === '미정' || !s.programId ? 'ID 미정' : s.programId);
/* 판 이름: 1 → 초판 · 2 → 2판 … (0 = 아직 모름 — 새 판 규칙으로 동기화하기 전 색인) */
const revName = (n) => (!n ? '' : +n === 1 ? '초판' : n + '판');
const dateTxt = (s) => [s.confirmedAt || '날짜 없음', revName(s.rev)].filter(Boolean).join(' · ');
const revTag = (s) => (s.rev ? `<span class="chip rev${s.rev > 1 ? ' up' : ''}" title="사양서 판 — 위가 최신">${revName(s.rev)}</span>` : '');
function mergeCrud(a, b) { const set = new Set(((a || '') + (b || '')).replace(/[^CRUD]/g, '').split('')); return 'CRUD'.split('').filter((x) => set.has(x)).join(''); }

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
      const t = (f.text || '').replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const x of t.matchAll(/\b(FROM|JOIN|INTO|UPDATE|MERGE(?:\s+INTO)?|DELETE(?:\s+FROM)?)\s+(?:\[?dbo\]?\.)?\[?([A-Za-z][A-Za-z0-9_]{2,})\]?/gi)) {
        const id = x[2].toUpperCase();
        if (!id.includes('_') || /^(UFN|USP|FN)_/.test(id)) continue;
        const k = x[1].toUpperCase();
        m[id] = (m[id] || '') + (k.startsWith('DELETE') ? 'D' : k === 'INTO' ? 'C' : k === 'UPDATE' || k.startsWith('MERGE') ? 'U' : 'R');
      }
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
}

/* ---------------- 같은 프로그램 · 다른 사양서 ----------------
 * 프로그램ID 는 개발 단계에서야 나오므로 같은 프로그램인지는 이름으로 가린다.
 * 프로젝트가 같고 이름(빈칸 · 끝의 (S) · - _ · . 뺌)이 같으면 같은 프로그램 — 모듈 · 폴더 · 도구/수기(목업빌더 · AX사양서도구)가 달라도.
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
  const h = `<div class="pm"><div class="muted small">같은 고객 프로젝트인데 폴더(예: 목업빌더 시절 폴더 · AX사양서도구 폴더)가 나뉘어 따로 나오면, 고른 프로젝트를 한 프로젝트로 묶습니다. 묶으면 콤보에 하나로 나오고 그 안에서 찾으며, 이름이 같은 사양서는 같은 프로그램으로 이어집니다. 폴더 · 파일은 그대로이고 이 브라우저에만 저장됩니다.</div>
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
  s.columns.forEach((c) => p.push(c.label, c.column, c.tbl, c.desc, c.source));
  s.tables.forEach((t) => p.push(t.id, t.name, t.note));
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
    s.columns.forEach((c) => add('col', c, [c.label, c.column, c.tbl, c.desc, c.source].join(' '), toks.some((t) => has(c.column, t) || has(c.tbl, t) || has(c.label, t)) ? 6 : 2));
    s.tables.forEach((t) => add('tbl', t, [t.id, t.name, t.note].join(' '), 5));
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
};
(() => {
  const f = document.createElement('nav'); f.className = 'fab'; f.id = 'fab'; f.setAttribute('aria-label', '화면 이동');
  const B = (k, t) => `<button type="button" data-f="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24">${FAB_ICON[k]}</svg></button>`;
  f.innerHTML = B('home', '처음 화면') + B('back', '뒤로 (Alt + ←)') + B('fwd', '앞으로 (Alt + →)') + B('top', '맨 위로') + B('bot', '맨 아래로');
  document.body.appendChild(f);
  const scroller = () => document.scrollingElement || document.documentElement;
  f.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.f;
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
}
function route() { const segs = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } }); return segs; }
let lastQ = null; // 지금 보이는 검색 결과의 검색어 (다른 화면이면 null)
function render() {
  const [r, a, b] = route();
  const hasData = !!IDX;
  updateBack();
  $('tsearch').style.visibility = hasData && r ? 'visible' : 'hidden';
  $('scopeTop').innerHTML = hasData && r && r !== 'settings' ? scopeSelect('scTop') : ''; bindScope('scTop');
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
  if (r === 'settings') return renderSettings();
  if (!hasData) return renderOnboard();
  if (r === 's') return renderSpec(a, b || 'sum');
  if (r === 't') return renderTable(a);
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
  const recent = [...SC].filter((s) => s.confirmedAt).sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt) || (b.rev || 0) - (a.rev || 0)).slice(0, 8);
  const tops = Object.values(TBL).map((t) => ({ id: t.id, name: t.name, n: Object.keys(t.specs).length })).sort((a, b) => b.n - a.n).slice(0, 9);
  const max = tops[0]?.n || 1;
  const nCols = SC.reduce((a, s) => a + s.columns.length, 0), nSql = SC.reduce((a, s) => a + s.sql.length, 0), nMock = SC.reduce((a, s) => a + s.mockups.length, 0);
  const colEx = (() => { for (const t of tops) { const c = Object.keys(TBL[t.id].cols).find((c) => c.length > 6); if (c) return c; } return ''; })();
  const sugg = [tops[0] && ['테이블', tops[0].id], colEx && ['컬럼', colEx], SC[0] && ['화면', SC[0].name.replace(/\(S\)$/, '')], ['로직', '확정']].filter(Boolean);
  $('app').innerHTML = `
  <section class="hero">
    <h1>무엇을 찾을까요?</h1>
    <p>테이블 · 컬럼 · 화면 라벨 · 프로그램ID · 로직에 나온 말로 찾습니다. 여러 말을 포함 · 또는 · 제외로 조합할 수 있습니다. <span class="muted">@프로젝트 로 범위 지정</span></p>
    <div class="bigsearch"><div class="box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="q1" placeholder="예) S_SO_HDR S_SO_DTL  ·  S_SO_HDR | S_SO_DTL  ·  S_SO_HDR -S_SO_DTL" autocomplete="off" spellcheck="false" autofocus></div>${scopeSelect('scHome')}</div>
    <div class="qrow"><div class="sugg" id="sugg"><span class="lab">이렇게 찾아 보세요</span>${sugg.map(([k, v]) => `<button data-q="${esc(v)}"><b>${k}</b>${esc(v)}</button>`).join('')}</div>
      <div class="qhelp" id="qhelp"></div></div>
  </section>
  <div class="stats">
    <div class="card stat"><div class="v">${SC.length}<small>건</small></div><div class="l">사양서 · ${esc(scopeLabel())}<br><span title="도구 = AX사양서도구로 확정 · 수기 = 도구 밖에서 만든 사양서">도구 ${nTool} · 수기 ${SC.length - nTool}</span>${hidden ? `<br><span title="같은 프로그램의 옛 판 · 다른 폴더 사본은 최신 판 하나로 묶어 셉니다">옛 판 · 사본 ${hidden}건 묶음</span>` : ''}</div></div>
    <div class="card stat"><div class="v">${Object.keys(TBL).length}</div><div class="l">테이블</div></div>
    <div class="card stat"><div class="v">${nCols.toLocaleString()}</div><div class="l">화면 컬럼 매핑</div></div>
    <div class="card stat"><div class="v">${nSql}</div><div class="l">쿼리 파일</div></div>
    <div class="card stat"><div class="v">${nMock}</div><div class="l">목업</div></div>
  </div>
  <div class="card"><div class="ch">모듈별 <span class="muted">눌러서 그 모듈만 보기</span></div><div class="cb"><div class="mods">
    ${Object.entries(mods).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="modt" style="--mc:${modColor(m)}" data-m="${esc(m)}">${modTag(m)}<div><b>${esc(MODN[m] || m)}</b><span>${n}건</span></div></div>`).join('')}
  </div></div></div>
  <div class="grid2">
    <div class="card"><div class="ch">최근 확정 · 개정 <span class="muted">최신 판 기준</span></div><div class="cb"><ul class="list">
      ${recent.map((s) => `<li>${modTag(s.module)}<a onclick="go('${link('s', s.key)}')">${esc(s.name)}</a>${s.source === '수기' ? '<span class="chip src-m">수기</span>' : ''}<span class="r">${revTag(s)}<span>${esc(s.confirmedAt)}</span></span></li>`).join('') || '<li class="muted">없음</li>'}
    </ul></div></div>
    <div class="card"><div class="ch">많이 쓴 테이블 <span class="muted">사양서 수</span></div><div class="cb">
      ${tops.map((t) => `<div class="bar"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${tblHtml(t.id)} <span class="muted small">${esc(t.name)}</span></span><div class="track"><div class="fill" style="width:${(t.n / max) * 100}%"></div></div><span class="n">${t.n}</span></div>`).join('')}
    </div></div>
  </div>`;
  bindSearch($('q1')); bindScope('scHome'); bindQHelp($('q1'), $('qhelp'));
  document.querySelectorAll('.sugg button').forEach((b) => (b.onclick = () => go(link('q', b.dataset.q))));
  document.querySelectorAll('.modt').forEach((d) => (d.onclick = () => { fMod = d.dataset.m; fSrc = fKind = null; go(link('q', '*')); }));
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
    ${shown.length ? `<div class="split"><div class="rlist" id="rlist">${shown.map((r) => resultItem(r, toks)).join('')}</div><div class="card pv" id="pv"></div></div>`
      : `<div class="card empty">찾은 사양서가 없습니다.<br><span class="small">단어를 줄이거나, 컬럼 대신 화면 라벨(예: 납기)로 찾아 보세요.</span></div>`}`;
  document.querySelectorAll('.filters button').forEach((b) => (b.onclick = () => {
    const v = b.dataset.v || null; if (b.dataset.f === 'src') fSrc = v; else if (b.dataset.f === 'mod') fMod = v; else fKind = v; renderResults(q);
  }));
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
  if (selKey) selectResult(selKey);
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

const ORDER = ['old', 'col', 'tbl', 'sql', 'logic', 'svc', 'cmb', 'ov', 'memo', 'req', 'rev', 'hist', 'full'];
function preview(r, toks) {
  const s = r.s;
  const groups = {}; r.hits.forEach((h) => { if (h.kind !== 'name' && (!fKind || h.kind === fKind) && !(h.kind === 'col' && s.columns.length)) (groups[h.kind] = groups[h.kind] || []).push(h); });
  const seen = new Set();
  const body = ORDER.filter((k) => groups[k]).map((k) => {
    const list = groups[k].filter((h) => { const id = k + JSON.stringify(h.obj).slice(0, 200); if (seen.has(id)) return false; seen.add(id); return true; });
    const tab = { col: 'col', tbl: 'col', sql: 'sql', logic: 'logic', svc: 'flow', cmb: 'logic', memo: 'memo', req: 'mat', rev: 'mat', hist: 'mat', old: 'mat' }[k] || 'sum';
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
    ${s.mockups[0] ? `<div class="pvsec">목업</div><div class="mini-mock" style="margin-top:0" onclick="openMock('${esc(s.mockups[0])}')"><iframe data-ref="${esc(s.mockups[0])}" tabindex="-1"></iframe></div>` : ''}</div>`;
}
function pvRow(h, toks) {
  const o = h.obj;
  if (h.kind === 'old') return `<div><span class="chip stale" style="height:20px">${esc(revName(o.rev.no))}</span> <span class="muted small">${esc(KIND[o.sub] || '')}${o.rev.label ? ' · ' + esc(o.rev.label) : ''}</span></div><div class="d">${hl(trim(snippet(o.line, toks), 260), toks)}</div>`;
  if (h.kind === 'col') return `<div><span class="map"><span class="lb">${hl(o.label || '-', toks)}</span><span class="ar">←</span>${o.tbl ? tblHtml(o.tbl) : ''}${colOf(o) ? `<code>${hl(colOf(o), toks)}</code>` : ` <span class="muted">${esc(trim(noColTxt(o), 40))}</span>`}</span>
    ${o.display ? `<span class="chip" style="height:20px;margin-left:6px">${esc(o.display)}</span>` : ''}${o.change === '추가' ? '<span class="chip add" style="height:20px;margin-left:4px">추가</span>' : o.change === '변경' ? '<span class="chip chg" style="height:20px;margin-left:4px">변경</span>' : ''}
    <span class="muted small" style="margin-left:6px">${esc(o.area || '')}</span></div>${o.desc ? `<div class="d">${sent(hl(trim(o.desc, 220), toks))}</div>` : ''}`;
  if (h.kind === 'tbl') return `<div>${tblHtml(o.id)} ${esc(o.name)} ${crudHtml(o.crud)}</div>${o.note ? `<div class="d">${sent(hl(trim(o.note, 200), toks))}</div>` : ''}`;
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
  const tabs = [['sum', '요약'], ['col', '테이블 · 컬럼', s.columns.length || s.tables.length], ['logic', '로직', s.func.length + s.tech.length],
    ...(s.sql.length ? [['sql', '쿼리', s.sql.length]] : []), ['flow', '흐름', s.services.length || null],
    ...(s.memo ? [['memo', '결정 메모']] : []), ['test', '테스트', s.tests.length], ['rel', '연관', rels.length], ...(nMat ? [['mat', '자료', nMat]] : []), ['deep', '심층']];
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
    <h1>${modTag(s.module)}${esc(s.name)}</h1>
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
      <div class="kpi"><div class="v">${s.mockups.length}</div><div class="l">목업</div></div>
      <div class="kpi"><div class="v">${s.tests.length}</div><div class="l">테스트</div></div>
    </div>
  </div>
  <div class="dlay">
    <div class="card"><div style="padding:14px 14px 0"><div class="tabs">${tabs.map(([k, l, n]) => `<button class="tab ${tab === k ? 'on' : ''}" onclick="go('${link('s', s.key, k)}')">${l}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div></div>
      <div class="tbody" id="tb" style="padding-top:4px"></div></div>
    <div class="side">
      <div class="card"><div class="ch">목업 <span class="muted">${s.mockups.length}개</span></div><div class="cb">
        ${s.mockups.length ? s.mockups.map((m, k) => `<div class="thumb" style="${k ? 'margin-top:8px;height:110px' : ''}" onclick="openMock('${esc(m)}')"><iframe data-ref="${esc(m)}" tabindex="-1"></iframe><span class="cap">${esc(fileName(m))}</span></div>`).join('') : '<div class="muted small">목업 없음</div>'}</div></div>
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
  ({ sum: tabSum, col: tabCol, logic: tabLogic, sql: tabSql, flow: tabFlow, memo: tabMemo, test: tabTest, rel: tabRel, mat: tabMat, deep: tabDeep }[tab] || tabSum)(s, rels);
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
    return `<div class="tcard" style="--tc:${tc[t.id] || 'var(--line2)'}">
      <div class="tch"><span class="mt" onclick="go('${link('t', t.id)}')" title="누르면 자세히 보기 · 복사 메뉴">${esc(t.id)}</span><b>${esc(t.name || (TBL[t.id] && TBL[t.id].name) || '')}</b>${t.nameFrom ? `<span class="muted small" title="이 사양서에는 테이블 이름이 없어 「${esc(t.nameFrom)}」 사양서에 적힌 이름을 보여 줍니다">· 다른 사양서 이름</span>` : ''}${crudHtml(t.crud)}
        ${nSpec > 1 ? `<a class="r" onclick="go('${link('t', t.id)}')">사양서 ${nSpec}곳에서 씀 →</a>` : ''}</div>
      ${t.note ? `<div class="tcn">${sent(esc(t.note))}</div>` : ''}
      ${cols.length ? `<div class="tcc">${cols.slice(0, MAX).map((c) => `<span class="cc" title="${esc(c.area || '')}${c.desc ? ' — ' + esc(sentTxt(trim(c.desc, 160))) : ''}"><span>${esc(c.label || '-')}</span>${colOf(c) ? `<code>${esc(colOf(c))}</code>` : `<code class="none">${esc(noColTxt(c))}</code>`}</span>`).join('')}
        ${cols.length > MAX ? `<a class="more" onclick="colKey='${esc(s.key)}';colTf='${esc(t.id)}';colBy='table';go('${link('s', s.key, 'col')}')">+${cols.length - MAX} 더 보기</a>` : ''}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}
function tabSum(s) {
  const added = s.columns.filter((c) => c.change === '추가'), changed = s.columns.filter((c) => c.change === '변경');
  $('tb').innerHTML = `
    ${s.screenDesc ? `<div class="sec">화면 구성</div><div class="lines">${esc(s.screenDesc)}</div>` : ''}
    ${s.devStyle ? `<div class="sec">개발 방식</div><div>${esc(s.devStyle.replace('개발 방식: ', ''))}</div>` : ''}
    <div class="sec">쓰는 테이블 ${s.tables.length}</div>
    ${tableCards(s)}
    ${added.length || changed.length ? `<div class="sec">표준 대비 바꾼 것 — 추가 ${added.length} · 변경 ${changed.length}</div>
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
  $('tb').innerHTML = s.columns.length ? `<div class="filterline"><input id="cf" placeholder="이 사양서 안에서 거르기 (라벨 · 컬럼 · 설명)" value="${esc(colFilter)}">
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
function sqlHtml(text, find) {
  let h = esc(text);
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
      <button class="btn sm" id="sqlCopy">복사</button></div><pre class="code" id="sqlCode">${sqlHtml(txt(f) || '(빈 파일)', st.q)}</pre>`;
  };
  const draw = (keepFocus) => {
    $('sqlList').innerHTML = list(); $('sqlView').innerHTML = view();
    $('sqlList').querySelectorAll('li[data-k]').forEach((li) => (li.onclick = () => { st.k = +li.dataset.k; draw(); }));
    $('sqlCopy').onclick = () => navigator.clipboard.writeText(txt(s.sql[st.k])).then(() => toast('쿼리를 복사했습니다'), () => toast('복사하지 못했습니다'));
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
      <span class="sp"></span><button class="btn sm" onclick="openSql('${esc(s.key)}', ${sqlPick}, document.getElementById('sf').value)">크게 보기${cut ? ' · 전체' : ''}</button><button class="btn sm" id="sqlCopyT">복사</button></div><pre class="code">${sqlHtml(f.text || '(빈 파일)', sqlFind)}</pre>`;
    $('sqlCopyT').onclick = () => navigator.clipboard.writeText(f.text || '').then(() => toast('쿼리를 복사했습니다'), () => toast('복사하지 못했습니다'));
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
  const GN = { oldspec: '구사양서 · 옛 판', legacy: '기존 소스', axsrc: 'AX 소스', etc: '기타' };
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
function renderTable(id) {
  const t = TBL[id];
  // 옛 판 · 다른 폴더 사본에만 나오는 테이블
  // (그 프로그램의 최신 판이 이 테이블을 쓰면 빼고, 빠진 것만 보인다)
  const olds = (OLDT[id] || []).filter((x, k, a) => a.findIndex((y) => y.i === x.i && y.no === x.no) === k)
    .filter((x) => { const L1 = BYKEY[S[x.i].latest]; return !(t && L1 && t.specs[L1.i] !== undefined); });
  const oldCard = olds.length ? `<div class="card" style="margin-top:14px"><div class="ch">옛 판 · 사본에만 나옴 <span class="muted">최신 판에는 이 테이블이 없음</span></div><div class="cb"><ul class="list">${olds.map((x) => { const o = S[x.i], L1 = BYKEY[o.latest]; return `<li>${modTag(o.module)}<a onclick="go('${link('s', o.key)}')">${esc(o.name)}</a><span class="chip stale" style="height:20px">${x.no ? esc(revName(x.no)) + '에만' : o.stale === 'old' ? '최신 판 아님' : '다른 폴더 사본'}</span><span class="muted small">${esc(wName(o))}</span>${L1 && L1 !== o ? `<span class="r"><a onclick="go('${link('s', L1.key)}')">최신 판으로 →</a></span>` : ''}</li>`; }).join('')}</ul></div></div>` : '';
  if (!t) { $('app').innerHTML = `<div class="card empty">${esc(id)} 를 쓰는 최신 판 사양서가 ${esc(scopeLabel())} 안에 없습니다.</div>${oldCard}`; return; }
  const sp = Object.entries(t.specs).map(([i, c]) => ({ s: S[i], c })).sort((a, b) => a.s.module.localeCompare(b.s.module) || a.s.name.localeCompare(b.s.name));
  const cols = Object.keys(t.cols).sort();
  const writers = sp.filter((x) => /[CUD]/.test(x.c)), readers = sp.filter((x) => !/[CUD]/.test(x.c));
  const li = (x) => `<li>${modTag(x.s.module)}<a onclick="go('${link('s', x.s.key, 'col')}')">${esc(x.s.name)}</a>${x.s.source === '수기' ? '<span class="chip src-m">수기</span>' : ''}<span class="r">${crudHtml(x.c)}</span></li>`;
  $('app').innerHTML = `
  <div class="crumb"><a onclick="go('#/')">홈</a>›<span>테이블</span>›<span>${esc(scopeLabel())}</span></div>
  <div class="card dhero" style="--mc:var(--k-tbl)"><h1><span class="mono">${esc(t.id)}</span> <span class="muted" style="font-size:16px;font-weight:500">${esc(t.name)}</span></h1>
    <div class="kpis"><div class="kpi"><div class="v">${sp.length}</div><div class="l">사양서</div></div><div class="kpi"><div class="v">${writers.length}</div><div class="l">저장하는 화면</div></div><div class="kpi"><div class="v">${readers.length}</div><div class="l">읽기만</div></div><div class="kpi"><div class="v">${cols.length}</div><div class="l">화면에 나온 컬럼</div></div></div></div>
  <div class="grid2"><div class="card"><div class="ch">값을 저장하는 화면 <span class="muted">C · U · D</span></div><div class="cb"><ul class="list">${writers.map(li).join('') || '<li class="muted">사양서 중에는 없음 — 표준 화면이 저장</li>'}</ul></div></div>
    <div class="card"><div class="ch">값을 보여 주는 화면 <span class="muted">R</span></div><div class="cb"><ul class="list">${readers.map(li).join('') || '<li class="muted">없음</li>'}</ul></div></div></div>
  <div class="card" style="margin-top:14px"><div class="ch">컬럼 × 화면 <span class="muted">칸 = 그 화면의 라벨 · 컬럼을 누르면 검색</span></div><div class="cb">
    ${cols.length ? `<div class="mx"><table><thead><tr><th class="c0">컬럼</th>${sp.map((x) => `<th><a onclick="go('${link('s', x.s.key, 'col')}')">${esc(x.s.name)}</a><div class="muted small" style="font-weight:400">${esc(x.s.module)} ${crudHtml(x.c)}</div></th>`).join('')}</tr></thead>
    <tbody>${cols.map((c) => `<tr><td class="c0"><a onclick="go('${link('q', c)}')">${esc(c)}</a></td>${sp.map((x) => { const us = t.cols[c].filter((z) => z.s === x.s.i); return us.length ? `<td class="on" title="${esc(us.map((u) => u.area + ' · ' + u.label).join('\n'))}">${esc(labelsTxt(us.map((u) => u.label)))}${us.length > 1 ? ` <span class="muted small">(${us.length}칸)</span>` : ''}</td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div>`
    : '<div class="muted">화면 컬럼에 직접 매핑된 컬럼이 없습니다 (조인 · 조건 · 쿼리에만 쓰임).</div>'}</div></div>${oldCard}`;
}

/* ---------------- 폴더 · 설정 ---------------- */
async function renderSettings() {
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
  ${Object.keys(PROJ).length && !DEMO ? `<div class="card" style="margin-top:14px"><div class="ch">콤보에 보일 프로젝트 이름 <span class="muted">${Object.keys(PNAME).length ? `바꾼 이름 ${Object.keys(PNAME).length}개` : '원래 이름'}</span></div><div class="cb"><span class="muted small">프로젝트 · 작업공간이 콤보와 화면에 보일 이름을 바꿉니다. 이 브라우저에만 저장되고 다시 동기화해도 그대로입니다.</span> <button class="btn" style="margin-left:8px" onclick="openNames()">이름 바꾸기</button></div></div>` : ''}
  ${IDX && !DEMO ? `<div class="card" style="margin-top:14px"><div class="ch">프로젝트 묶기 <span class="muted">${(() => { const g = new Set(Object.values(PMERGE)); return g.size ? `묶음 ${g.size}개 · ${[...g].map((x) => esc(x)).join(', ')}` : '묶음 없음'; })()}</span></div><div class="cb"><span class="muted small">폴더가 나뉘어 같은 고객 프로젝트가 따로 나오면(예: 목업빌더 시절 · AX사양서도구) 하나로 묶어 그 안에서 찾습니다. 프로젝트마다 실제 폴더 위치도 보입니다. 이 브라우저에만 저장 · 동기화해도 그대로.</span> <button class="btn" style="margin-left:8px" onclick="openMerge()">프로젝트 묶기</button></div></div>` : ''}
  ${IDX ? `<div class="card" style="margin-top:14px"><div class="ch">같은 프로그램 연결 고친 것 <span class="muted">떼어 놓은 짝 ${PLINK.cut.length} · 직접 이은 짝 ${PLINK.add.length}</span></div><div class="cb"><span class="muted small">이름이 같은 사양서는 다른 폴더 · 다른 도구라도 같은 프로그램으로 잇습니다. 사양서 화면 「같은 프로그램 · 다른 사양서」 에서 연결 해제 · 직접 잇기 · 다시 잇기를 하고, 이 브라우저에만 저장됩니다(다시 동기화해도 그대로).</span>${PLINK.cut.length || PLINK.add.length ? ` <button class="btn ghost" id="plReset" style="margin-left:8px">모두 처음대로</button>` : ''}</div></div>` : ''}
  ${IDX ? `<div class="card" style="margin-top:14px"><div class="ch">읽기 품질 리포트 <span class="muted">${(IDX.warnings || []).length}건 · 마지막 동기화 ${esc(fmtTime(IDX.builtAt))}</span></div><div class="cb"><ul class="list">${(IDX.warnings || []).map((w) => `<li>${esc(w)}</li>`).join('') || '<li class="muted">문제 없음</li>'}</ul></div></div>` : ''}
  <div class="card" style="margin-top:14px"><div class="ch">이 브라우저의 색인 지우기</div><div class="cb"><span class="muted small">만든 색인과 폴더 연결을 모두 지웁니다. 사양서 파일은 건드리지 않습니다.</span> <button class="btn ghost" id="wipe" style="margin-left:8px">모두 지우기</button></div></div>`;
  if ($('addRoot')) $('addRoot').onclick = addRootFlow;
  if ($('plReset')) $('plReset').onclick = () => { if (!confirm('연결 해제 · 직접 잇기로 고친 것을 모두 지우고 이름으로 판단한 처음 상태로 돌릴까요?')) return; PLINK = { cut: [], add: [] }; savePlink(); rePrepare('같은 프로그램 연결을 처음대로 돌렸습니다'); };
  $('syncNow').onclick = () => runSync(true);
  document.querySelectorAll('.root input').forEach((i) => (i.onchange = async () => { const r = SF.roots.find((x) => x.id === i.dataset.id); r[i.dataset.k] = i.value.trim(); await SF.saveRoots(); toast('저장했습니다 — 프로젝트 이름은 다음 동기화부터 반영됩니다'); }));
  document.querySelectorAll('[data-grant]').forEach((b) => (b.onclick = async () => { const r = SF.roots.find((x) => x.id === b.dataset.grant); if (await SF.perm(r.handle, true)) { showBanner(); renderSettings(); } }));
  document.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => { if (!confirm('이 폴더 연결을 끊을까요? (파일은 그대로입니다)')) return; await SF.removeRoot(b.dataset.rm); renderSettings(); }));
  $('wipe').onclick = async () => { if (!confirm('이 브라우저의 색인과 폴더 연결을 모두 지울까요?')) return; await SF.del('index'); await SF.del('xcache'); SF.roots = []; await SF.saveRoots(); IDX = null; S = []; PROJ = {}; TBL = {}; updateSyncBtn(); go('#/'); };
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
    : IDX && !syncing && (IDX.revs || 0) < SF.INDEX_REVS ? `<div class="bn">새 기능(판 표시 · 옛 판 검색)을 쓰려면 동기화를 한 번 해 주세요. 옛 판 엑셀을 처음 읽습니다.<button class="btn" id="regrant">지금 동기화</button></div>` : '';
  if ($('regrant')) $('regrant').onclick = () => runSync(true);
}

/* ---------------- 미리보기 (목업 · 그림 · 엑셀) ---------------- */
async function hydrate(root) {
  if (DEMO) { root.querySelectorAll('[data-ref]').forEach((el) => { const p = el.closest('.thumb,.mini-mock'); if (p) p.innerHTML = '<div class="ph">예시 — 미리보기 없음</div>'; }); return; }
  for (const el of root.querySelectorAll('iframe[data-ref],img[data-ref]')) {
    try { el.src = el.tagName === 'IFRAME' ? await SF.thumbUrl(el.dataset.ref) : await SF.blobUrl(el.dataset.ref); }
    catch (e) { const p = el.closest('.thumb,.mini-mock'); if (p) { el.remove(); p.insertAdjacentHTML('afterbegin', '<div class="ph">폴더 허용이 필요합니다</div>'); } }
  }
}
/* ---------------- 패치 노트 ----------------
 * 새 판을 올릴 때 맨 위에 한 줄 추가한다. 위쪽 버전 표시는 맨 위 항목(PATCH[0].v)으로 바뀐다.
 * spec_index.html 의 (ver.…) 표시와 css · js 주소 끝 ?v=… 도 같은 버전으로 바꾼다 (옛 파일 캐시 방지).
 * 버전을 올리지 않고 css · js 만 고쳐도 ?v= 는 바꾼다(버전.1 · 버전.2 …) — 같은 주소면 옛 파일이 그대로 쓰인다.
 * 버전 = 날짜(yyyymmdd).번호(3자리) — 날짜가 바뀌면 번호는 001 부터 다시 센다. */
const PATCH = [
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
  const KD = { name: '검색어가 화면(프로그램) 이름에 있음', col: '화면 컬럼 라벨 · 테이블 컬럼에 있음', tbl: '쓰는 테이블 이름에 있음', sql: '쿼리 · SQL 파일에 있음', logic: '처리 로직 · 동작 설명에 있음', svc: '서비스 · API 이름에 있음', cmb: '콤보 · 코드 정의에 있음', ov: '개요 · 요약에 있음', memo: '결정 메모(_대화메모.md)에 있음', req: '요청 글(컨설턴트 요청 원문)에 있음', rev: '검토 기록에 있음', hist: '변경 이력 시트에 있음', full: '위 구역이 아닌 엑셀 본문 어딘가에 있음', old: '지금 판에는 없고 옛 판에만 있음' };
  const RD = { '같은 프로그램': '이름이 같은(또는 직접 이은) 다른 폴더 · 다른 도구의 사양서 — 연결 해제 · 직접 잇기 가능', 재사용: '저 화면 · 기능을 그대로 다시 씀', 기준: '저 화면을 기준(기반)으로 만듦', 참조: '저 화면 · 자료를 참조함', 참고: '저 화면과 같은 방식 · 동일하게 처리', 호출: '저 화면을 팝업 · 이동 · 클릭으로 엶', 연계: '저 화면과 값을 주고받음(전달 · 가져옴)', '같은 기준 화면': '둘 다 같은 표준 화면을 기준으로 함', 연관: '「연관 프로그램」 칸에 적혀 있음', 언급: '글에 이름만 나옴(종류를 가를 말이 없음)' };
  const row = (b, d) => `<div class="lgr"><div class="lgb">${b}</div><div class="lgd">${d}</div></div>`;
  const grp = (t, rows, note) => `<section class="lgg"><h4>${t}</h4>${note ? `<div class="lgn">${note}</div>` : ''}${rows.join('')}</section>`;
  const mods = Object.keys(MODC);
  const html = `<div class="pn lg"><div class="pnh">화면에 나오는 배지 · 표시가 무엇을 뜻하는지 한 줄로 풀었습니다. 배지 위에 마우스를 올려도 설명이 나옵니다.</div><div class="lgcols">
  ${grp('출처 — 누가 만든 사양서인가', [
    row(srcChip({ source: '도구' }), 'AX사양서도구로 만들어 확정한 사양서 — 연결 폴더에 <code>_프로젝트정보.json</code> 이 있고 <code>확정/…_컨설턴트확정.xlsx</code> 를 읽음'),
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

function openModal(title, html, tools) { $('modal').classList.remove('sm'); $('mTitle').textContent = title; $('mBody').innerHTML = html; $('mTools').innerHTML = tools || ''; $('modal').classList.add('on'); }
function closeModal() { $('modal').classList.remove('on', 'sm'); $('mBody').innerHTML = ''; }
window.closeModal = closeModal;
window.openMock = async (ref) => { if (DEMO) return; try { const u = await SF.blobUrl(ref, 'text/html;charset=utf-8'); openModal(fileName(ref), `<iframe src="${u}"></iframe>`); } catch (e) { toast(e.message); } };
window.openImg = async (ref) => { try { const u = await SF.blobUrl(ref); openModal(fileName(ref), `<img src="${u}">`); } catch (e) { toast(e.message); } };
window.openFile = async (ref) => {
  const n = fileName(ref).toLowerCase();
  if (/\.(png|jpe?g|gif|webp)$/.test(n)) return openImg(ref);
  if (/\.xlsx$/.test(n)) return openExcelRef(ref);
  if (/\.html?$/.test(n)) return openMock(ref);
  try {
    const f = await (await SF.fileHandle(ref)).getFile();
    if (/\.pdf$/.test(n)) { const u = await SF.blobUrl(ref, 'application/pdf'); return openModal(fileName(ref), `<iframe src="${u}"></iframe>`); }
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

SF._app = { load: (idx) => { DEMO = false; prepare(idx); showBanner(); render(); } }; // 시험용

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
  if (idx && idx.schema === SF.SCHEMA && SF.roots.length) prepare(idx);
  await showBanner();
  render();
  // 열 때마다 조용히 다시 읽기 (허용이 살아 있을 때만 · 바뀐 엑셀만 새로 읽음)
  if (SF.roots.length) {
    let all = true; for (const r of SF.roots) if (!(await SF.perm(r.handle, false))) all = false;
    if (all) runSync(false);
  }
})();
})();
