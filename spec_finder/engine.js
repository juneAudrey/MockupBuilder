/* engine.js — 사양서 폴더 읽기 · 색인 만들기
 * 모든 일이 이 브라우저 안에서 일어난다. 파일은 어디로도 보내지 않는다.
 *   폴더 접근 : File System Access API (Chrome · Edge)
 *   엑셀 읽기 : SheetJS (window.XLSX)
 *   저장      : IndexedDB (이 PC · 이 브라우저에만)
 * 양식이 바뀌면 adapters.js 만 고친다.
 */
(function () {
  const SF = (window.SF = window.SF || {});
  SF.SCHEMA = 3;
  SF.INDEX_REVS = 8; // 8: 테이블 사전(tdict · _테이블 폴더) · 7: 프로그램 · 수기 사양서의 파일 수정일(fileFirst · fileLast — 작성 간트에서 날짜가 없을 때 추정) · 6: 목업 폴더의 출력물(그림 · PDF)도 mockups 에 담음 · 2: 판 번호(초판 · 2판) · 옛 판 내용(olds)을 색인에 담음 · 3: 진척 현황판용 프로그램 목록(programs · 초안만 있는 것 포함) · 4: 근거 자료(evidence · _근거 폴더) · 5: 작성 간트(programs 의 draftFirst · confHist) — 이보다 낮은 색인은 열 때 다시 동기화를 권한다

  /* ---------------- IndexedDB (키-값) ---------------- */
  const DBN = 'spec-finder';
  let dbp = null;
  function idb() {
    if (!dbp) dbp = new Promise((ok, no) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    return dbp;
  }
  SF.get = async (k) => {
    try {
      const db = await idb();
      return await new Promise((ok, no) => {
        const q = db.transaction('kv').objectStore('kv').get(k);
        q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
      });
    } catch (e) { console.warn('IndexedDB 읽기 실패', e); return undefined; }
  };
  SF.set = async (k, v) => {
    try {
      const db = await idb();
      await new Promise((ok, no) => {
        const t = db.transaction('kv', 'readwrite');
        t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error);
      });
    } catch (e) { console.warn('IndexedDB 쓰기 실패', e); }
  };
  SF.del = async (k) => {
    try {
      const db = await idb();
      await new Promise((ok) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = ok; t.onerror = ok; });
    } catch (e) { /* 무시 */ }
  };

  /* ---------------- 연결한 폴더 ---------------- */
  SF.supported = 'showDirectoryPicker' in window;
  SF.roots = [];   // [{id, name, handle, project, absPath}]
  SF.loadRoots = async () => { SF.roots = (await SF.get('roots')) || []; return SF.roots; };
  SF.saveRoots = () => SF.set('roots', SF.roots);
  SF.addRoot = async () => {
    const handle = await window.showDirectoryPicker({ id: 'spec-finder', mode: 'read' });
    for (const r of SF.roots) if (await r.handle.isSameEntry(handle)) return r;
    const r = { id: 'r' + Date.now().toString(36), name: handle.name, handle, project: '', absPath: '' };
    SF.roots.push(r); await SF.saveRoots(); return r;
  };
  SF.removeRoot = async (id) => { SF.roots = SF.roots.filter((r) => r.id !== id); await SF.saveRoots(); };
  SF.perm = async (h, ask) => {
    const o = { mode: 'read' };
    try {
      if ((await h.queryPermission(o)) === 'granted') return true;
      if (ask) return (await h.requestPermission(o)) === 'granted';
    } catch (e) { /* 핸들이 사라졌거나 권한 API 없음 */ }
    return false;
  };

  /* ---------------- 파일 다루기 ---------------- */
  async function listDir(dh) {
    const files = [], dirs = [];
    for await (const [name, h] of dh.entries()) (h.kind === 'directory' ? dirs : files).push({ name, h });
    const by = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    files.sort(by); dirs.sort(by);
    return { files, dirs };
  }
  async function child(dh, name, kind) {
    try { return kind === 'dir' ? await dh.getDirectoryHandle(name) : await dh.getFileHandle(name); } catch (e) { return null; }
  }
  const SKIP_DIR = /^99[.\s]/;
  async function rlist(dh, parts, out) {
    const { files, dirs } = await listDir(dh);
    files.forEach((f) => out.push({ parts: [...parts, f.name], h: f.h }));
    for (const d of dirs) { if (SKIP_DIR.test(d.name)) continue; await rlist(d.h, [...parts, d.name], out); }
    return out;
  }
  function decode(buf) {
    const u = new Uint8Array(buf);
    if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
    if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('euc-kr').decode(u); }
  }
  SF.decode = decode;
  function hash(s) { // cyrb53
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }

  /* 파일 위치(ref) = "<폴더id>|<상대 경로>" — 다시 열 때 핸들을 따라간다 */
  SF.fileHandle = async (ref) => {
    const [rid, rel] = ref.split('|');
    const root = SF.roots.find((r) => r.id === rid);
    if (!root) throw new Error('연결이 끊긴 폴더입니다');
    if (!(await SF.perm(root.handle, true))) throw new Error('폴더 읽기 권한이 없습니다');
    const parts = rel.split('/').slice(1); // 맨 앞은 연결한 폴더 이름
    let h = root.handle;
    for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p);
    return h.getFileHandle(parts[parts.length - 1]);
  };
  const urlCache = new Map();
  SF.blobUrl = async (ref, type) => {
    if (urlCache.has(ref)) return urlCache.get(ref);
    const f = await (await SF.fileHandle(ref)).getFile();
    const b = type ? new Blob([await f.arrayBuffer()], { type }) : f;
    const u = URL.createObjectURL(b); urlCache.set(ref, u); return u;
  };
  /* 작은 미리보기(썸네일)용 목업 — 목업이 열리자마자 입력칸에 커서를 두면(focus) 브라우저가
   * 바깥 화면을 그 칸까지 내려 버리고 키보드도 빼앗긴다. 맨 앞에 focus · scrollIntoView · 알림 창을 끄는
   * 한 줄을 넣은 사본을 쓴다(그림은 그대로). 크게 여는 목업(openMock)은 원본 그대로. */
  const MUTE = '<script>(function(){var n=function(){};try{HTMLElement.prototype.focus=n;SVGElement.prototype.focus=n;Element.prototype.scrollIntoView=n;Element.prototype.scrollIntoViewIfNeeded=n;window.scrollTo=window.scroll=window.scrollBy=n;window.alert=n;window.confirm=function(){return false};window.prompt=function(){return null};}catch(e){}})();<\/script>';
  SF.thumbUrl = async (ref) => {
    const k = 'thumb\u0001' + ref;
    if (urlCache.has(k)) return urlCache.get(k);
    const f = await (await SF.fileHandle(ref)).getFile();
    let t = await f.text();
    // <!doctype> 앞에 넣으면 문서 모드가 바뀌므로 <head> 바로 뒤(없으면 <html> 뒤 · 그것도 없으면 맨 앞)에 넣는다
    const m = t.match(/<head(\s[^>]*)?>/i) || t.match(/<html(\s[^>]*)?>/i);   // <header> 는 안 걸리게
    t = m ? t.slice(0, m.index + m[0].length) + MUTE + t.slice(m.index + m[0].length) : MUTE + t;
    const u = URL.createObjectURL(new Blob([t], { type: 'text/html;charset=utf-8' })); urlCache.set(k, u); return u;
  };
  SF.fullPath = (ref) => {
    const [rid, rel] = ref.split('|');
    const root = SF.roots.find((r) => r.id === rid);
    if (!root) return rel;
    return root.absPath ? root.absPath.replace(/[\\/]+$/, '') + '\\' + rel.split('/').slice(1).join('\\') : rel;
  };

  /* ---------------- 엑셀 → 시트별 행 ---------------- */
  const p2 = (n) => String(n).padStart(2, '0');
  function cv(v) {
    if (v == null) return '';
    if (v instanceof Date) {
      if (isNaN(v)) return '';
      const d = new Date(v.getTime() + 12 * 3600e3); // SheetJS 날짜의 몇 초 어긋남 보정
      return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    }
    return String(v).trim();
  }
  SF.readBook = (buf) => XLSX.read(buf, { type: 'array', cellDates: true, cellStyles: false, cellHTML: false });
  SF.bookSheets = (wb) => wb.SheetNames.map((n) => {
    const ws = wb.Sheets[n];
    if (!ws || !ws['!ref']) return { title: n, rows: [] };
    const e = XLSX.utils.decode_range(ws['!ref']).e;
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true, range: { s: { r: 0, c: 0 }, e } });
    return { title: n, rows: rows.map((r) => r.map(cv)) };
  });

  /* ---------------- 도구 사양서 (작업공간) ---------------- */
  const LINKED = new Set(['00_common_env', '02_현행자료수집', '03_Policy_Rule작성', '05_공용도구', 'node_modules']);
  const skipName = (n) => n.startsWith('.') || LINKED.has(n) || SKIP_DIR.test(n);

  async function readExcelCached(ctx, ref, fh, fn) {
    const f = await fh.getFile();
    const c = ctx.cacheOld[ref];
    if (c && c.m === f.lastModified && c.s === f.size && c.v === SF.ADAPTER_VERSION) { ctx.cacheNew[ref] = c; return c.body; }
    const sheets = SF.bookSheets(SF.readBook(await f.arrayBuffer()));
    const body = fn(sheets);
    ctx.cacheNew[ref] = { m: f.lastModified, s: f.size, v: SF.ADAPTER_VERSION, body };
    ctx.parsedNow++;
    return body;
  }

  async function toolWorkspace(ctx, dh, rel, info) {
    const project = info.customerProject || info.projectNm || ctx.parentName(rel) || ctx.root.name;
    const ws = rel.split('/').pop() || ctx.root.name;
    ctx.homes[rel] = { kind: 'ws', project, label: ws };
    const { dirs: mods } = await listDir(dh);
    for (const m of mods) {
      if (skipName(m.name) || m.name.startsWith('_')) continue;
      const { dirs: progs } = await listDir(m.h);
      for (const pd of progs) {
        if (skipName(pd.name)) continue;
        const conf = await child(pd.h, '확정', 'dir');
        // 진척 현황판용 — 확정이 없는 프로그램(초안만)도 가볍게 적어 둔다 (엑셀은 읽지 않음)
        try { await progInfo(ctx, { project, ws, mod: m.name, pd, conf, rel: (rel ? rel + '/' : '') + m.name + '/' + pd.name }); }
        catch (e) { ctx.warn(`[${project} · ${ws}] ${pd.name}: 진척 정보 읽기 실패 ${e.message || e}`); }
        if (!conf) continue;
        ctx.progress(`${ws} · ${pd.name}`);
        await toolProgram(ctx, { project, ws, mod: m.name, pd, conf, rel: (rel ? rel + '/' : '') + m.name + '/' + pd.name });
      }
    }
    await toolLooseSql(ctx, dh, rel, project, ws);
    ctx.wsProject[ctx.parentRel(rel)] = project;
  }

  /* 진척 현황판: 프로그램 폴더 하나 → { 초안 · 확정 · 목업 · 메모 } 요약
   * 초안 = 초안/ 의 <…>_excel_<yyyymmdd>_<n>.xlsx 중 이름 순 마지막 · 확정 = 확정/ 의 _컨설턴트확정.xlsx 중 마지막
   * 「확정 뒤 초안이 더 새로움」 = 마지막 초안 파일이 확정본보다 1분 넘게 늦게 저장됨 (확정본 번호는 초안 번호와 다를 수 있어 시각으로 견줌)
   * 확인할 말 = 대화 메모의 마지막 날짜 절(## yyyy-mm-dd)에서 미확정 · 확인 필요 · 대기 · 질문이 나온 줄 */
  const DRE = /_excel_(\d{8})_(\d+)\.xlsx$/, CRE = /_excel_(\d{8})_(\d+)_컨설턴트확정\.xlsx$/;
  SF.OPEN_RE = /미확정|확인\s?필요|결정\s?대기|답\s?대기|미결정|질문/;
  SF.OPEN_NOT = /확인\s?필요\s?(사항)?\s*[「(]?\s*없|모두\s?(종결|끝)|해소|종결/;
  SF.memoOpen = (text) => {
    const lines = String(text || '').split(/\r?\n/);
    let k = -1; lines.forEach((l, i) => { if (/^##\s+\d{4}-\d{2}-\d{2}/.test(l)) k = i; });
    const at = k >= 0 ? lines[k].match(/\d{4}-\d{2}-\d{2}/)[0] : '';
    const open = lines.slice(k + 1).filter((l) => !/^\s*(#|>)/.test(l) && SF.OPEN_RE.test(l) && !SF.OPEN_NOT.test(l))
      .map((l) => l.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').trim()).filter(Boolean);
    return { at, open };
  };
  async function progInfo(ctx, o) {
    const { project, ws, mod, pd, conf } = o;
    const m = pd.name.match(/^(_ID미정|[A-Z0-9]+)_(.+)$/);
    const pid = pd.name.startsWith('_ID미정') ? '미정' : m ? m[1] : '';
    const name = m ? m[2] : pd.name;
    const last = (re, files) => files.filter((f) => !f.name.startsWith('~$')).reduce((a, f) => { const d = f.name.match(re); if (!d) return a; const v = +d[1] * 1000 + +d[2]; return v > a.v ? { v, f, date: isoDate(d[1]) } : a; }, { v: 0, f: null, date: '' });
    const draftDir = await child(pd.h, '초안', 'dir');
    const dFiles = draftDir ? (await listDir(draftDir)).files : [];
    const dr = draftDir ? last(DRE, dFiles) : { v: 0, f: null, date: '' };
    const cFiles = conf ? (await listDir(conf)).files : [];
    const cf = conf ? last(CRE, cFiles) : { v: 0, f: null, date: '' };
    // 작성 간트: 시작 = 가장 이른 초안 파일 이름 날짜(초안/ · 초안/old/) · 확정 이력 = 확정/_확정기록.json history[].at(없으면 확정본 파일 이름 날짜)
    const first = (re, files) => files.reduce((a, f) => { if (f.name.startsWith('~$')) return a; const d = f.name.match(re); return d && (!a || d[1] < a) ? d[1] : a; }, '');
    let df = first(DRE, dFiles);
    const dOld = draftDir ? await child(draftDir, 'old', 'dir') : null;
    if (dOld) { const o = first(DRE, (await listDir(dOld)).files); if (o && (!df || o < df)) df = o; }
    let confHist = [];
    if (conf) {
      const rec = await child(conf, '_확정기록.json', 'file');
      if (rec) {
        try { const j = JSON.parse(decode(await (await rec.getFile()).arrayBuffer())); confHist = (Array.isArray(j.history) ? j.history : []).map((h) => String((h && h.at) || '').slice(0, 16)).filter((x) => /^\d{4}-\d{2}-\d{2}/.test(x)); }
        catch (e) { ctx.warn(`[${project} · ${ws}] ${pd.name}: _확정기록.json 읽기 실패 ${e.message || e}`); }
      }
      if (!confHist.length) {
        const cOld = await child(conf, 'old', 'dir');
        const names = [...cFiles, ...(cOld ? (await listDir(cOld)).files : [])].filter((f) => !f.name.startsWith('~$')).map((f) => (f.name.match(CRE) || [])[1]).filter(Boolean);
        confHist = [...new Set(names)].map(isoDate);
      }
      confHist.sort();
    }
    const mock = await child(pd.h, '목업', 'dir');
    const mFiles = mock ? (await listDir(mock)).files.filter((f) => VIEW_RE.test(f.name) && !f.name.startsWith('~$')) : [];
    const nMock = mFiles.length;
    const mf = await child(pd.h, '_대화메모.md', 'file');
    if (!dr.f && !cf.f && !nMock && !mf) return; // 프로그램 폴더가 아님
    // 작성 간트: 이름 · 기록에 날짜가 없을 때 쓸 파일 수정일 — 초안(old 포함) · 확정본(old 포함) · 목업 · 대화메모 중 가장 이른 날 ~ 가장 늦은 날
    const xl = (fs) => fs.filter((f) => /\.xlsx$/i.test(f.name) && !f.name.startsWith('~$')).map((f) => f.h);
    const cOld2 = conf ? await child(conf, 'old', 'dir') : null;
    const span = await mtimeSpan([...xl(dFiles), ...(dOld ? xl((await listDir(dOld)).files) : []), ...xl(cFiles), ...(cOld2 ? xl((await listDir(cOld2)).files) : []), ...mFiles.map((f) => f.h), ...(mf ? [mf] : [])]);
    const dm = dr.f ? (await dr.f.h.getFile()).lastModified : 0, cm = cf.f ? (await cf.f.h.getFile()).lastModified : 0;
    const mo = mf ? SF.memoOpen(decode(await (await mf.getFile()).arrayBuffer())) : { at: '', open: [] };
    ctx.programs.push({
      key: `${project}/${ws}/${mod}/${name}`, project, workspace: ws, module: mod, programId: pid, name,
      folder: ctx.root.id + '|' + ctx.relRoot + o.rel,
      draft: dr.f ? dr.f.name : '', draftAt: dr.date, draftMtime: dm, conf: cf.f ? cf.f.name : '', confAt: cf.date, confMtime: cm, draftFirst: isoDate(df), confHist, ...span,
      newer: !!(dm && cm && dm > cm + 60000), mockups: nMock, memo: !!mf, memoAt: mo.at, open: mo.open.length, openLines: mo.open.slice(0, 6).map((l) => l.slice(0, 300)),
    });
  }

  /* 옛 판 엑셀 → 검색용 줄 [종류, 글] (현재 판과 같은 종류 이름을 쓴다) */
  function oldLines(b) {
    const L = [];
    const put = (k, t) => { t = String(t ?? '').trim(); if (t) L.push([k, t.slice(0, 600)]); };
    if (!b || !b.parsed) { String((b && b.fulltext) || '').split('\n').forEach((l) => put('full', l)); return L.slice(0, 3000); }
    put('ov', b.overview);
    (b.columns || []).forEach((c) => put('col', [c.label, '←', c.tbl ? c.tbl + '.' + (c.column || '') : c.column, c.desc].filter(Boolean).join(' ')));
    (b.tables || []).forEach((t) => put('tbl', [t.id, t.name, t.note].filter(Boolean).join(' ')));
    (b.services || []).forEach((v) => put('svc', [v.id, v.name, v.note].filter(Boolean).join(' ')));
    (b.combos || []).forEach((v) => put('cmb', [v.id, v.usedBy, v.name].filter(Boolean).join(' ')));
    [...(b.func || []), ...(b.tech || [])].forEach((l) => put('logic', l));
    (b.history || []).forEach((h) => put('hist', [].concat(h).join(' · ')));
    return L.slice(0, 3000);
  }
  SF.oldLines = oldLines; // 판 비교 — 지금 판도 같은 줄 모양으로 만들어 견준다
  async function readOld(ctx, ref, fh, fn, tag) {
    try { return oldLines(await readExcelCached(ctx, ref, fh, fn)); }
    catch (e) { ctx.warn(`${tag}: 옛 판 읽기 실패 ${e.message || e}`); return []; }
  }
  const stdOrFull = (sh) => { const b = SF.adapters.std(sh); return b.parsed ? b : SF.adapters.full(sh); };
  const isoDate = (d) => (d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : '');
  // 파일 수정 시각(ms) → 이 PC 날짜 yyyy-mm-dd (브라우저는 파일을 만든 날을 알려 주지 않아 수정일만 쓴다)
  const isoMs = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  async function mtimeSpan(hs) {
    let a = 0, b = 0;
    for (const h of hs) { try { const m = (await h.getFile()).lastModified; if (m > 0) { if (!a || m < a) a = m; if (m > b) b = m; } } catch (e) { /* 지워진 파일 */ } }
    return { fileFirst: isoMs(a), fileLast: isoMs(b) };
  }
  const spanMs = (ms) => { const v = ms.filter((m) => m > 0); return v.length ? { fileFirst: isoMs(Math.min(...v)), fileLast: isoMs(Math.max(...v)) } : { fileFirst: '', fileLast: '' }; };
  // 목업 폴더에서 미리볼 파일 — 화면 HTML · 출력물 그림 · PDF
  const VIEW_RE = /\.(html?|png|jpe?g|gif|webp|bmp|svg|pdf)$/i;
  const viewRank = (n) => (/\.html?$/i.test(n) ? 0 : /\.pdf$/i.test(n) ? 2 : 1);

  async function toolProgram(ctx, o) {
    const { project, ws, mod, pd, conf } = o;
    const name = pd.name;
    const m = name.match(/^(_ID미정|[A-Z0-9]+)_(.+)$/);
    const pid = name.startsWith('_ID미정') ? '미정' : m ? m[1] : '';
    const pname = m ? m[2] : name;
    // 확정본 = 확정/ 의 <…>_excel_<yyyymmdd>_<n>_컨설턴트확정.xlsx · 옛 확정본 = 확정/old/ ('.확정중' 은 확정본이 아니다)
    const XRE = /_excel_(\d{8})_(\d+)_컨설턴트확정\.xlsx$/;
    const seq = (f) => { const d = f.name.match(XRE); return d ? +d[1] * 1000 + +d[2] : 0; };
    const { files: cf } = await listDir(conf);
    const xs = cf.filter((f) => /_컨설턴트확정\.xlsx$/.test(f.name)).sort((a, b) => seq(a) - seq(b) || (a.name < b.name ? -1 : 1));
    if (!xs.length) return;
    const x = xs[xs.length - 1];
    const oldDir = await child(conf, 'old', 'dir');
    const olds = oldDir ? (await listDir(oldDir)).files.filter((f) => /_컨설턴트확정\.xlsx$/.test(f.name)).map((f) => ({ ...f, dir: '확정/old/' })) : [];
    // 판 순서: 날짜 · 번호 순 (현재 확정본이 마지막)
    const prev = [...olds, ...xs.slice(0, -1).map((f) => ({ ...f, dir: '확정/' }))].filter((f) => seq(f) <= seq(x) || !seq(x)).sort((a, b) => seq(a) - seq(b) || (a.name < b.name ? -1 : 1));
    const dm = x.name.match(XRE);
    const cdate = dm ? isoDate(dm[1]) : '';
    const rev = prev.length + 1;
    const ref = (p) => ctx.root.id + '|' + ctx.relRoot + o.rel + '/' + p;
    const xref = ref('확정/' + x.name);
    const revLabel = (f) => { const d = f.name.match(XRE); return d ? `${isoDate(d[1])} 확정` : ''; }; // 판 이름(초판 · 2판)은 화면이 no 로 붙인다
    const revisions = [{ no: rev, label: revLabel(x, rev), path: xref, name: x.name }, ...prev.map((f, k) => ({ no: k + 1, label: revLabel(f, k + 1), path: ref(f.dir + f.name), name: f.name })).reverse()];
    const oldRevs = [];
    for (let k = 0; k < prev.length; k++) {
      const f = prev[k], p = ref(f.dir + f.name), d = f.name.match(XRE);
      oldRevs.push({ no: k + 1, label: revLabel(f, k + 1), name: f.name, path: p, date: d ? isoDate(d[1]) : '', lines: await readOld(ctx, p, f.h, stdOrFull, `[${project} · ${ws}] ${pname}`) });
    }
    const xmt = (await x.h.getFile()).lastModified;
    // 모델 JSON (초안)
    let model = null;
    const draft = await child(pd.h, '초안', 'dir');
    if (draft) {
      const { files } = await listDir(draft);
      let best = null, bt = -1;
      for (const f of files) {
        if (!/_model\.json$/.test(f.name) || /^(ref_|base_)/.test(f.name) || f.name.includes('_base_')) continue;
        const ff = await f.h.getFile();
        if (ff.lastModified > bt) { bt = ff.lastModified; best = ff; }
      }
      if (best) model = best;
    }
    const tag = `[${project} · ${ws}] ${pname}`;
    let body;
    try {
      if (model) body = SF.adapters.model(JSON.parse(decode(await model.arrayBuffer())));
      else {
        body = await readExcelCached(ctx, xref, x.h, (sh) => {
          const b = SF.adapters.std(sh);
          return b.parsed ? b : SF.adapters.full(sh);
        });
        if (body.parsed) ctx.warn(`${tag}: 모델 JSON 없음 — 확정 엑셀을 표준 양식으로 읽음`);
      }
    } catch (e) {
      ctx.warn(`${tag}: ${e.message || e}`);
      try { body = await readExcelCached(ctx, xref + '#full', x.h, SF.adapters.full); } catch (e2) { body = { adapter: '읽기 실패', parsed: false, columns: [], tables: [] }; }
    }
    if (body.parsed && !(body.columns || []).length) ctx.warn(`${tag}: 화면 컬럼 매핑 0건`);
    if (!body.parsed) ctx.warn(`${tag}: 엑셀 본문만 색인(구조 미해석)`);
    const mock = await child(pd.h, '목업', 'dir');
    // 목업 = 화면 HTML + 출력물 그림 · PDF (출력물 사양서는 목업 폴더에 미리보기 png · pdf 를 둔다) — HTML · 그림 · PDF 순
    const mockups = mock ? (await listDir(mock)).files.filter((f) => VIEW_RE.test(f.name) && !f.name.startsWith('~$'))
      .sort((a, b) => viewRank(a.name) - viewRank(b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((f) => ref('목업/' + f.name)) : [];
    let memo = '';
    const mf = await child(pd.h, '_대화메모.md', 'file');
    // 메모는 날짜 순으로 뒤에 쌓인다 — 길면 처음 4000자 + 끝 16000자 (새 결정 · 미확정이 잘리지 않게)
    if (mf) { const t = decode(await (await mf.getFile()).arrayBuffer()); memo = t.length > 20000 ? t.slice(0, 4000) + '\n\n…(중간 생략)…\n\n' + t.slice(-16000) : t; }
    // 프로그램 폴더 안의 쿼리 파일(초안/ · 초안/시뮬레이션/ · 초안/_작업/ …) — 확정 엑셀과 함께 바로 본다
    const sql = [];
    for (const f of await rlist(pd.h, [], [])) {
      const fn = f.parts[f.parts.length - 1];
      if (extOf(fn) !== '.sql' || fn.startsWith('~$')) continue;
      sql.push(await sqlItem(f, ref(f.parts.join('/')), f.parts.slice(0, -1).join('/')));
    }
    ctx.specs.push({
      key: `${project}/${ws}/${mod}/${pname}`, source: '도구', project, workspace: ws, module: mod, programId: pid, name: pname,
      confirmedAt: cdate, version: rev, rev, revisions, olds: oldRevs, mtime: xmt, excel: xref, folder: ctx.root.id + '|' + ctx.relRoot + o.rel, mockups, memo, ...body, sql,
    });
  }

  /* 쿼리 파일 한 개 → { name, path, dir, size, text(앞 30000자), aux }
   * aux = 확인 · 검증 · 시뮬레이션 · 작업용 쿼리 — 보기 · 검색은 되지만 '이 화면이 쓰는 테이블(CRUD)' 에는 넣지 않는다 */
  const SQL_MAX = 30000;
  const AUX_DIR = /(^|\/)(시뮬레이션|_작업|_분석|old|_DS등록|_테이블스크립트)(\/|$)/i;
  const AUX_NAME = /검증|확인|점검|시뮬|대조|ALTER|_create|레거시|옛데이터|과거데이터|보정|반려|되돌림|상태확인|버튼표시조건/i;
  async function sqlItem(f, path, dir, text) {
    const fn = f.parts[f.parts.length - 1];
    const file = await f.h.getFile();
    if (text == null) text = decode(await file.arrayBuffer());
    return { name: fn, path, dir: dir || '', ext: '.sql', size: file.size, text: text.slice(0, SQL_MAX), cut: text.length > SQL_MAX, aux: AUX_DIR.test(dir || '') || AUX_NAME.test(fn) };
  }

  /* 작업공간 맨 위 · '_' 로 시작하는 폴더(_분석 · _DS등록 …)의 쿼리 → 파일 이름이 프로그램 이름으로 시작하면 그 프로그램에,
   * 파일 이름이 테이블 ID 이면 그 테이블을 쓰는 프로그램에 붙인다. 못 붙인 것은 읽기 품질 리포트에 남긴다. */
  async function toolLooseSql(ctx, dh, rel, project, ws) {
    const loose = [];
    const { files, dirs } = await listDir(dh);
    files.forEach((f) => loose.push({ parts: [f.name], h: f.h }));
    for (const d of dirs) if (d.name.startsWith('_') && !skipName(d.name)) await rlist(d.h, [d.name], loose);
    const mine = ctx.specs.filter((s) => s.source === '도구' && s.project === project && s.workspace === ws);
    if (!mine.length) return;
    const nz = (t) => String(t || '').replace(/\s/g, '').toLowerCase();
    const base = (n) => nz(n).replace(/\(s\)$/, '');
    const ref = (p) => ctx.root.id + '|' + ctx.relRoot + (rel ? rel + '/' : '') + p;
    for (const f of loose) {
      const fn = f.parts[f.parts.length - 1];
      if (extOf(fn) !== '.sql' || fn.startsWith('~$')) continue;
      const st = nz(stemOf(fn));
      // 이름이 가장 길게 맞는 프로그램 하나 (예: 출고요청현황조회(S) 가 출고요청(…)보다 먼저)
      let hit = null, len = 0;
      for (const s of mine) {
        const a = nz(s.name), b = base(s.name);
        const ok = st.startsWith(a) || (b && (st === b || st.startsWith(b + '_') || st.startsWith(b + '(')));
        if (ok && a.length > len) { hit = s; len = a.length; }
      }
      let targets = hit ? [hit] : [];
      if (!targets.length) { const id = stemOf(fn).toUpperCase(); targets = mine.filter((s) => (s.tables || []).some((t) => (t.id || '').toUpperCase() === id)); }
      if (!targets.length) { ctx.warn(`[${project} · ${ws}] 어느 프로그램 것인지 모르는 쿼리: ${f.parts.join('/')}`); continue; }
      const item = await sqlItem(f, ref(f.parts.join('/')), (f.parts.length > 1 ? f.parts.slice(0, -1).join('/') : '(작업공간)'));
      item.aux = true; // 작업공간 공용 자리의 쿼리는 확인 · 분석용으로 본다
      targets.forEach((s) => s.sql.push({ ...item }));
    }
  }

  /* ---------------- 수기 사양서 폴더 (도구 밖) ----------------
   * <접두어>_<요구ID>_<명>/ 폴더 묶음. 판(_Rev01 · _V02 · _2)은 한 건으로, 팝업(<요구ID>_<n>_…)은 따로 한 건. */
  const REV_RE = /_(?:(Rev|V|rev)_?(\d*)|(\d))$/;
  const FOLDER_RE = /^[A-Za-z]+_([A-Z]{2}\d{3})_(.+)$/;
  const FILE_RE = /^[A-Za-z]+_([A-Z]{2}\d{3})(?:_(\d))?_(.+)$/;
  const TEXT_EXT = new Set(['.txt', '.md']);
  const MOD_MAP = { BA: 'BC' }; // 요구ID 앞 두 글자 → 모듈
  const GROUPS = [[/SQL/i, 'sql'], [/출력/, 'output'], [/프롬프트/, 'prompt'], [/검토|리뷰/, 'review'], [/구사양서|rev$/i, 'oldspec'], [/기존소스/, 'legacy'], [/AX소스/, 'axsrc']];
  SF.isManualFolderName = (n) => FOLDER_RE.test(n);
  const extOf = (n) => { const i = n.lastIndexOf('.'); return i < 0 ? '' : n.slice(i).toLowerCase(); };
  const stemOf = (n) => { const i = n.lastIndexOf('.'); return i < 0 ? n : n.slice(0, i); };
  const normName = (n) => n.replace(/_S_/g, '(S)').replace(/ /g, '');
  function revOf(stem) {
    const m = stem.match(REV_RE);
    if (!m) return [stem, 0, ''];
    const num = m[2] || m[3] || '0';
    return [stem.slice(0, m.index), /^\d+$/.test(num) ? +num : 0, m[0].replace(/^_/, '')];
  }

  async function manualFolder(ctx, progs, rel, project) {
    const label = rel.split('/').pop() || ctx.root.name;
    const base = ctx.relRoot + (rel ? rel + '/' : '');
    // 1) 모든 파일 목록 + 공통 양식 글 찾기
    const all = [];
    for (const d of progs) { ctx.progress(`${label} · ${d.name} 목록`); all.push({ d, files: await rlist(d.h, [], []) }); }
    const texts = new Map(); const hc = new Map();
    for (const { d, files } of all) for (const f of files) {
      if (!TEXT_EXT.has(extOf(f.parts[f.parts.length - 1]))) continue;
      const t = decode(await (await f.h.getFile()).arrayBuffer());
      const h = hash(t); texts.set(f.h, { t, h }); hc.set(h, (hc.get(h) || 0) + 1);
    }
    const common = new Set([...hc].filter(([, c]) => c >= 3).map(([h]) => h));
    const used = new Set();
    for (const { d, files } of all) {
      ctx.progress(`${label} · ${d.name}`);
      const [, req, fname] = d.name.match(FOLDER_RE);
      const R = (parts) => ctx.root.id + '|' + base + d.name + '/' + parts.join('/');
      const extras = { sql: [], output: [], prompt: [], review: [], oldspec: [], legacy: [], axsrc: [], etc: [] };
      const top = [];
      for (const f of files) {
        const fn = f.parts[f.parts.length - 1];
        if (fn.startsWith('~$')) continue;
        if (f.parts.length === 1) { top.push(f); continue; }
        const g = (GROUPS.find(([rx]) => rx.test(f.parts[0])) || [0, 'etc'])[1];
        const ext = extOf(fn);
        const file = await f.h.getFile();
        const item = { name: fn, path: R(f.parts), dir: f.parts.slice(0, -1).join('/'), ext, size: file.size, mt: file.lastModified || 0 };
        if (g === 'sql' || (ext === '.sql' && g !== 'legacy')) {
          const full = texts.get(f.h)?.t ?? decode(await file.arrayBuffer());
          item.text = full.slice(0, SQL_MAX); item.cut = full.length > SQL_MAX; item.aux = AUX_DIR.test(item.dir) || AUX_NAME.test(fn);
          extras.sql.push(item);
        } else if ((g === 'prompt' || g === 'review') && TEXT_EXT.has(ext)) {
          const tx = texts.get(f.h);
          if (tx && common.has(tx.h)) continue;
          item.text = (tx ? tx.t : '').slice(0, 20000);
          extras[g].push(item);
        } else extras[g].push(item);
      }
      // 사양서 엑셀 → 판 묶음
      // 이름이 <접두어>_<요구ID>_… 꼴이 아니고 표준 양식으로도 읽히지 않는 엑셀(CI · PL 출력 양식 등)은 사양서가 아니라 자료다
      const fam = new Map();
      for (const f of top) {
        const fn = f.parts[0];
        if (extOf(fn) !== '.xlsx' || fn.startsWith('~$')) continue;
        if (!FILE_RE.test(revOf(stemOf(fn))[0])) {
          let ok = false;
          try { ok = !!(await readExcelCached(ctx, R([fn]), f.h, SF.adapters.std)).parsed; } catch (e) { ok = false; }
          if (!ok) {
            const file = await f.h.getFile();
            extras[/출력|양식/.test(fn) ? 'output' : 'etc'].push({ name: fn, path: R([fn]), dir: '', ext: '.xlsx', size: file.size, mt: file.lastModified || 0 });
            continue;
          }
        }
        let [b, rv, tag] = revOf(stemOf(fn));
        if (!FILE_RE.test(b)) {
          // 사양서도구가 만든 이름(ID미정_<명>_excel_<yyyymmdd>_<n>_컨설턴트확정) 등 — 이 폴더의 프로그램 그 자체다.
          // 폴더 이름으로 묶어 판(날짜 · 번호)으로 쌓는다. '.확정중' 파일은 같은 판의 확정본보다 뒤로 둔다.
          const st = stemOf(fn), tm = st.match(/_excel_(\d{8})_(\d+)/);
          b = d.name; rv = tm ? +tm[1] * 1000 + +tm[2] - (/\.확정중$/.test(st) ? 0.5 : 0) : 0; tag = tm ? `${tm[1]}_${tm[2]}${/\.확정중$/.test(st) ? ' 확정중' : ''}` : st;
        }
        const ff = await f.h.getFile();
        if (!fam.has(b)) fam.set(b, []);
        fam.get(b).push({ rv, mt: ff.lastModified, tag, f, name: fn });
      }
      const htmls = top.filter((f) => /\.html?$/i.test(f.parts[0]));
      const nk = (s) => normName(revOf(s)[0]);
      let fams = [...fam.entries()].sort((a, b) => {
        const sa = !!(FILE_RE.exec(a[0]) || [])[2], sb = !!(FILE_RE.exec(b[0]) || [])[2];
        return sa !== sb ? (sa ? 1 : -1) : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
      });
      if (!fams.length && (Object.values(extras).some((a) => a.length) || htmls.length)) fams = [[d.name, []]];
      const famKeys = new Set(fams.map(([b]) => nk(b)));
      const byFam = new Map();
      for (const h of htmls) {
        const k0 = nk(stemOf(h.parts[0])); const k = famKeys.has(k0) ? k0 : '__main__';
        if (!byFam.has(k)) byFam.set(k, []); byFam.get(k).push(h);
      }
      let mainKey = null, mainName = '';
      for (const [b, vs0] of fams) {
        // '.확정중' 파일은 확정을 마치지 못한 사본이다 — 다른 판이 있으면 판으로 세지 않는다
        const versions = vs0.some((v) => !/확정중/.test(v.tag)) ? vs0.filter((v) => !/확정중/.test(v.tag)) : vs0;
        versions.sort((a, c) => a.rv - c.rv || a.mt - c.mt);
        const m = FILE_RE.exec(b);
        const sub = m ? m[2] : null;
        const pname = m ? m[3] : fname;
        // 번호 없이 '<본 화면명>_<팝업명>' 으로만 붙은 파일(예: 구매요청등록(S)_구매요청번호(S))도 본 화면의 팝업이다
        const child = !sub && mainKey !== null && !!mainName && normName(pname).startsWith(mainName + '_');
        const cur = versions.length ? versions[versions.length - 1] : null;
        let body = { adapter: '자료만', parsed: false, columns: [], tables: [] };
        if (cur) {
          try { body = await readExcelCached(ctx, R([cur.name]), cur.f.h, SF.adapters.std); }
          catch (e) { ctx.warn(`[${project} · ${label}] ${cur.name}: 읽기 실패 ${e.message || e}`); body = { adapter: '읽기 실패', parsed: false, columns: [], tables: [] }; }
          if (!body.parsed) ctx.warn(`[${project} · ${label}] ${cur.name}: 표준 양식으로 읽지 못함`);
          else if (!body.columns.length) ctx.warn(`[${project} · ${label}] ${pname}: 화면 컬럼 0건`);
        }
        let key = `${project}/${label}/${req}${sub ? '-' + sub : child ? '~' + normName(pname) : ''}`;
        if (used.has(key)) key += '~' + d.name;
        used.add(key);
        const isMain = !sub && !child;
        const own = isMain || !cur; // 엑셀 없이 자료만 있는 폴더(예: <요구ID>_2_…출력 폴더)는 그 자료를 직접 가진다
        const mock = [...(byFam.get(nk(b)) || [])].sort((x, y) => revOf(stemOf(y.parts[0]))[1] - revOf(stemOf(x.parts[0]))[1]);
        if (own && mainKey === null) mock.push(...(byFam.get('__main__') || []));
        if (isMain && mainKey === null) { mainKey = key; mainName = normName(pname); }
        const dates = (body.history || []).map((h) => h[0]).sort();
        // 작성 간트 — 날짜가 없을 때 쓸 파일 수정일: 엑셀 판 · 목업. 엑셀이 없는 자료 폴더는 작업 자료(SQL · 프롬프트 · 검토)의 수정일(옮겨 온 원본 소스 · 구사양서 · 출력 양식은 날짜가 옛것이라 뺌)
        let span = await mtimeSpan([...versions.map((v) => v.f.h), ...mock.map((h) => h.h)]);
        if (!span.fileLast && own) span = spanMs(['sql', 'prompt', 'review'].flatMap((g) => extras[g].map((x) => x.mt)));
        // 옛 판(현재 판을 뺀 나머지)도 읽어 둔다 — 검색어가 옛 판에만 있을 때 알려 주려고
        const oldRevs = [];
        for (let k = 0; k < versions.length - 1; k++) {
          const v = versions[k];
          oldRevs.push({ no: k + 1, label: v.tag || '최초', name: v.name, path: R([v.name]), date: '', lines: await readOld(ctx, R([v.name]), v.f.h, SF.adapters.std, `[${project} · ${label}] ${v.name}`) });
        }
        ctx.specs.push({
          key, project, workspace: label, source: '수기',
          module: MOD_MAP[req.slice(0, 2)] || req.slice(0, 2), reqId: req + (sub ? '-' + sub : ''), programId: body.programIdText || '미정',
          name: normName(pname), confirmedAt: dates.length ? dates[dates.length - 1] : '', version: versions.length || 1, rev: versions.length || 1,
          excel: cur ? R([cur.name]) : '', mtime: cur ? cur.mt : 0, olds: oldRevs, ...span,
          revisions: [...versions].map((v, k) => ({ no: k + 1, label: v.tag || '최초', path: R([v.name]), name: v.name })).reverse(),
          folder: ctx.root.id + '|' + base + d.name, mockups: mock.map((h) => R(h.parts)),
          parent: isMain ? null : mainKey,
          sql: own ? extras.sql : [], outputs: own ? extras.output : [], prompts: own ? extras.prompt : [], reviews: own ? extras.review : [],
          files: own ? ['oldspec', 'legacy', 'axsrc', 'etc'].flatMap((g) => extras[g].map((f) => ({ ...f, group: g }))) : [],
          memo: '', ...body,
        });
      }
    }
  }

  /* ---------------- 근거 자료 (_근거) ----------------
   * 사양서를 왜 만들었나 — 회의록 · 교육 보고서(노션에서 내보낸 글)를 사양서에 잇는다.
   * 자리: 작업공간(_프로젝트정보.json 이 있는 폴더) · 수기 사양서 폴더들의 부모 폴더 · 연결한 폴더 바로 아래의 _근거/
   *   _근거/원문/<날짜>_<제목>.md  — 머리(--- id · date · time · kind · title · people · modules · url · summary · project ---) + 원문 그대로
   *   _근거/_연결.json             — { version, links: { "<자료id>#<줄id>@<사양서key>": { st: ok|no|cand, t, n, memo, why, at } }, manual: [...] }
   * 사이트도 · 대화창의 Claude(「근거 업데이트」)도 같은 모양으로 쓴다. 사이트는 요약하지 않는다 — 결정 · 액션 · 질의 줄을 그대로 보인다. */
  SF.EV_DIR = '_근거'; SF.EV_SRC = '원문'; SF.EV_LINKS = '_연결.json';
  /* 테이블 사전 (_테이블) — AI 정리로 넣은 테이블 · 컬럼 정보. 근거와 같은 자리에 둔다.
   *   _테이블/테이블사전.json — { version, tables: { "<ID>": { id, name, module, kind, desc, keys, src, at, cols: { "<COL>": { id, name, type, req, ref, desc } }, order, rels } }, history: [...] }
   *   _테이블/원문/<날짜>_<자료>.txt — 붙여 넣은 AI 결과 그대로
   * 사양서 파일은 건드리지 않는다. */
  SF.TD_DIR = '_테이블'; SF.TD_FILE = '테이블사전.json'; SF.TD_SRC = '원문';
  /* 표준 테이블 사전 — 솔루션 표준 테이블 정보. 모든 프로젝트가 같이 쓴다.
   *   연결한 폴더 맨 위 _테이블/표준테이블사전.json (모양은 테이블사전.json 과 같음) · 색인에는 stores['std:<자리>'] 로 담는다. */
  SF.TD_STD_FILE = '표준테이블사전.json'; SF.TD_STD = 'std:';
  SF.nDate = (s) => nDate(s); // 아래 const nDate — 부를 때는 이미 있음
  SF.hash = hash;
  const EV_LBL = [
    [/^(일시|일자|날짜|회의\s*일시|회의\s*일자|교육\s*일자|교육\s*일시|date)$/i, 'date'],
    [/^(시간|교육\s*시간|회의\s*시간|time)$/i, 'time'],
    [/^(참석자.*|참석|참석\s*인원|교육\s*강사|강사|교육\s*대상)$/, 'people'],
    [/^(관련\s*모듈|대상\s*모듈|모듈)$/, 'modules'],
    [/^(장소|방식|장소\s*\/\s*방식|교육\s*장소|회의\s*장소|작성자|작성일|구분)$/, 'skip'],
    [/^(교육명|회의명|제목|과정명|교육\s*과정)$/, 'title'],
    [/^(url|노션|링크)$/i, 'url'],
  ];
  const evLabel = (s) => { const t = String(s || '').replace(/[*_`#■●○▶◆□]/g, '').replace(/\s*[:：]\s*$/, '').trim(); const m = EV_LBL.find(([re]) => re.test(t)); return m ? m[1] : null; };
  // 구역 이름 — 「결정사항: …」 처럼 뒤에 글이 붙어도 구역으로 본다. 낱말 하나(결정 · 요청 · 질문)는 그 낱말만 있는 줄일 때만 구역 (「요청: …」 은 그 줄만 요청)
  const EV_SEC = [[/^(결정\s*사항|합의\s*사항|확정\s*사항|결정된\s*사항)$/, 'dec'], [/^(액션\s*아이템|action\s*items?|to\s*-?\s*do|조치\s*사항|후속\s*(작업|조치)|향후\s*(일정|계획)|다음\s*할\s*일)$/i, 'act'],
    [/^(질의\s*응답|q\s*&\s*a|질의\s*사항|문의\s*사항)$/i, 'q'], [/^(요청\s*사항|요구\s*사항)$/, 'req']];
  const EV_SEC1 = { 결정: 'dec', 합의: 'dec', 요청: 'req', 질문: 'q', 질의: 'q', 할일: 'act', 액션: 'act' };
  const evSec = (h, one) => { const t = h.replace(/\s+/g, ' ').trim().replace(/^(주요|핵심|교육|회의|현업|고객)\s+(?=\S{2,})/, ''); const m = EV_SEC.find(([re]) => re.test(t)); return m ? m[1] : one ? EV_SEC1[t.replace(/\s/g, '')] || null : null; };
  // 줄 앞 말머리 → 종류
  const EV_PRE = [[/^(질의|질문|문의|Q)\s*[:：]\s*/i, 'q'], [/^(답변|회신|A)\s*[:：]\s*/i, 'a'], [/^(결정|확정|합의)\s*[:：]\s*/, 'dec'], [/^(요청|요구)\s*[:：]\s*/, 'req'],
    [/^(액션|조치|할\s*일|후속|todo)\s*[:：]\s*/i, 'act'], [/^(참고|비고|메모)\s*[:：]\s*/, 'note'], [/^[[(【]\s*(결정|확정)\s*[\])】]\s*/, 'dec'], [/^[[(【]\s*(질의|질문)\s*[\])】]\s*/, 'q'],
    [/^[[(【]\s*(답변)\s*[\])】]\s*/, 'a'], [/^[[(【]\s*(요청)\s*[\])】]\s*/, 'req'], [/^[[(【]\s*(액션|조치)\s*[\])】]\s*/, 'act']];
  const EV_SPLIT = /\s*(?:\s[\/|]\s|→|=>|\s-\s)\s*(?=(?:질의|질문|답변|회신|결정|확정|요청|요구|조치|액션)\s*[:：])/;
  // 구조 머리(주제가 아닌 것): 개요 · 참석자 · 안건 · 내용 · 특이사항
  const EV_STRUCT = /^(교육\s*개요|회의\s*개요|개요|참석자.*|안건.*|주요.*내용|논의\s*내용|회의\s*내용|교육\s*내용|특이\s*사항.*|기타.*|첨부.*|다음\s*회의.*|비고)$/;
  const MOD_WORDS = [[/영업|판매|수주|출하|SD\b/i, 'SD'], [/구매|발주|입고|MM\b/i, 'MM'], [/재고|자재|IM\b/i, 'IM'], [/생산|제조|PP\b/i, 'PP'], [/품질|QM\b/i, 'QM'], [/재무|회계|FI\b/i, 'FI'], [/원가|CO\b/, 'CO'], [/인사|HR\b/, 'HR'], [/결재|APPR\b/i, 'APPR'], [/기준\s*정보|BC\b/, 'BC']];
  const nDate = (s) => {
    s = String(s || '');
    let m = s.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
    if (!m) m = s.match(/(?:^|[^\d])(20\d{2})(\d{2})(\d{2})(?!\d)/);
    if (!m) return '';
    const mo = +m[2], d = +m[3];
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${m[1]}-${p2(mo)}-${p2(d)}` : '';
  };
  // 시간 — 14:00~15:30 · 오후 2:00 ~ 3:00(→ 14:00~15:00) · PM 2:00 · 한 시각만 있으면 그것만
  const nTime = (s) => {
    const t = String(s || '');
    const pm = /(오후|PM|p\.m\.)\s*(\d{1,2}:\d{2})/i.test(t);
    const to24 = (hm, add) => { let [h, m] = hm.split(':').map(Number); if (add && h < 12) h += 12; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
    const m = t.match(/(\d{1,2}:\d{2})\s*[~\-–—]\s*(오전|오후|AM|PM)?\s*(\d{1,2}:\d{2})/i);
    if (m) {
      const p1 = /(오후|PM|p\.m\.)\s*$/i.test(t.slice(0, m.index + (m[0].indexOf(m[1])))), a = to24(m[1], p1), am2 = /^(오전|AM)$/i.test(m[2] || ''), pm2 = /^(오후|PM)$/i.test(m[2] || '');
      let b = to24(m[3], pm2 || (p1 && !am2));
      if (b < a && !am2) b = to24(m[3], true); // 11:30~1:00 → 13:00
      return `${a}~${b}`;
    }
    const o = t.match(/(?:^|[^\d])(\d{1,2}:\d{2})(?!\d)/); return o ? to24(o[1], pm) : '';
  };
  const NOTION_URL = /https?:\/\/(?:www\.)?(?:notion\.so|app\.notion\.com|[\w-]+\.notion\.site)\/[^\s)\]>"'<]+/i;
  const HEX32 = /([0-9a-f]{32})(?=\.(?:md|txt|markdown)$|$)/i;
  const evNorm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  /* 머리(--- … ---) 읽기 — 한 줄에 key: value */
  function evFront(text) {
    const m = String(text).replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!m) return { fm: null, body: String(text).replace(/^﻿/, '') };
    const fm = {};
    m[1].split(/\r?\n/).forEach((l) => { const k = l.match(/^([A-Za-z]+)\s*:\s*(.*)$/); if (k) fm[k[1].toLowerCase()] = k[2].trim().replace(/^"(.*)"$/, '$1'); });
    return { fm, body: String(text).replace(/^﻿/, '').slice(m[0].length) };
  }
  /* 글 한 편 → { id, date, time, kind, title, people, modules, mods[], url, summary, project, body, lines[{h, k, t, topic}] }
   * k = dec 결정 · act 액션(후속) · q 질의 · a 답변 · req 요청 · note 그 밖의 줄 */
  SF.evParse = (text, fileName) => {
    const { fm, body } = evFront(text);
    const meta = { date: '', time: '', people: [], modules: [], title: '', url: '' };
    const raw = body.replace(/\r\n?/g, '\n').split('\n');
    const lines = [];
    let sec = '', topic = '', title = fm && fm.title ? fm.title : '', pageLinks = 0;
    const stripMd = (l) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, '$1').replace(/\*\*|__|~~|`/g, '').replace(/<\/?[a-z][^>]*>/gi, '');
    const putMeta = (k, v) => {
      v = evNorm(stripMd(v)); if (!v || k === 'skip') return;
      if (k === 'date') { if (!meta.date) meta.date = v; if (!meta.time && nTime(v)) meta.time = v; }
      else if (k === 'time') { if (!meta.time) meta.time = v; }
      else if (k === 'people') meta.people.push(v);
      else if (k === 'modules') meta.modules.push(v);
      else if (k === 'title') { if (!meta.title) meta.title = v; }
      else if (k === 'url') { if (!meta.url) meta.url = v; }
    };
    const push = (k, t) => {
      t = evNorm(t).replace(/^[-*•·●○◦▪■□▶◆✓✔☐☑]\s*/, '').trim();
      if (t.length < 4 || /^[-=_*\s|:]+$/.test(t) || /^[-=\s]*이\s*상\s*[-=.\s]*$/.test(t)) return;
      if (k === 'note') {
        if (t.length < 8) return;
        if (/(하기로|으로|로)\s*(결정|합의|확정)|(결정|합의|확정)\s*(함|됨|하였|했|되었)/.test(t)) k = 'dec';
      }
      if (lines.length >= 600) return;
      lines.push({ h: hash(t), k, t: t.slice(0, 600), topic });
    };
    const content = (txt) => {
      // 한 줄에 「질의: … / 답변: …」 처럼 여럿이면 나눈다
      txt.split(EV_SPLIT).forEach((seg) => {
        let k = '', t = seg.trim();
        for (const [re, kk] of EV_PRE) { if (re.test(t)) { k = kk; t = t.replace(re, ''); break; } }
        push(k || (sec === 'q' ? 'q' : sec || 'note'), t);
      });
    };
    for (let i = 0; i < raw.length; i++) {
      const l0 = raw[i];
      if (!l0.trim()) continue;
      if (/^\s*(```|---+\s*$|<!--)/.test(l0)) continue;
      // 노션 내보내기의 하위 페이지 링크 줄(폴더 페이지의 목차) — [제목](폴더/제목 id.md) · 근거 줄이 아님
      if (/^\s*[-*]?\s*\[[^\]]*\]\([^\n]*\.(?:md|csv)\)\s*$/i.test(l0)) { pageLinks++; continue; }
      // 노션 페이지 링크만 있는 줄(목록 페이지의 「페이지 링크」) — [제목](https://app.notion.com/p/…)
      if (/^\s*[-*]?\s*\[[^\]]*\]\(\s*https?:\/\/(?:www\.)?(?:notion\.so|app\.notion\.com|[\w-]+\.notion\.site)\/[^\s)]*\)\s*$/i.test(l0)) { pageLinks++; continue; }
      // 인용 · 콜아웃(> …) — 기호만 떼고 읽음 · 빈 인용 줄은 건너뜀
      if (/^\s*>/.test(l0)) { const q = l0.replace(/^\s*(?:>\s*)+/, ''); if (!q.trim()) continue; raw[i] = q; i--; continue; }
      // 표 한 줄: | a | b | 또는 a<TAB>b
      let cells = null;
      if (/^\s*\|.*\|\s*$/.test(l0)) { if (/^[\s|:\-]+$/.test(l0)) continue; cells = l0.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()); }
      else if (l0.includes('\t')) cells = l0.split('\t').map((c) => c.trim());
      if (cells) {
        const ne = cells.filter(Boolean);
        const k = ne.length >= 2 ? evLabel(ne[0]) : null;
        if (k) { putMeta(k, ne.slice(1).join(' ')); continue; }
        const j = ne.map(stripMd).join(' · ');
        if (j.length >= 12 && ne.length) content(j);
        continue;
      }
      let l = stripMd(l0).replace(/\s+$/, '');
      const isH = /^\s*#{1,6}\s/.test(l);
      let h = l.replace(/^\s*#{1,6}\s*/, '').replace(/^\s*[-*•]\s+(?=[■●○▶◆□])/, '').replace(/^\s*[■●○▶◆□]\s*/, '').trim();
      const hadMark = isH || /^\s*[■●○▶◆□]/.test(l) || /^\s*[-*]\s+[■●○▶◆□]/.test(l);
      // 「라벨: 값」 · 라벨만 있는 줄 다음 줄이 값(노션 표를 글로 복사한 모양)
      const kv = h.match(/^([^:：]{1,16})\s*[:：]\s*(.*)$/);
      if (kv && evLabel(kv[1]) && !hadMark) {
        if (kv[2].trim()) { putMeta(evLabel(kv[1]), kv[2]); continue; }
      }
      if (!hadMark && evLabel(h) && h.length <= 12) {
        let j = i + 1; while (j < raw.length && !raw[j].trim()) j++;
        if (j < raw.length && raw[j].trim().length <= 120 && !evLabel(raw[j].trim()) && !/^\s*\|/.test(raw[j]) && !raw[j].includes('\t')) { putMeta(evLabel(h), raw[j]); i = j; continue; }
      }
      // 날짜 · 시간만 있는 줄(노션 속성을 글로 복사한 모양) — 「2026년 11월 20일 오후 2:00 ~ 3:00」
      if (!hadMark && nDate(h) && h.replace(/20\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?|\(.\)|[월화수목금토일]요일|오전|오후|AM|PM|\d{1,2}:\d{2}|[~\-–—.,\s]/gi, '').length < 3) { putMeta('date', h); continue; }
      // 제목: 첫 # 머리 (없으면 첫 줄)
      if (!title && (isH && /^\s*#\s/.test(l) || !lines.length && !meta.date && i === raw.findIndex((x) => x.trim()))) {
        if (h.length <= 150 && !evLabel(h)) { title = h; continue; }
      }
      // 구역 머리: 결정사항 · 액션아이템 · 후속작업 … (콜론 뒤 글이 있으면 그 줄은 그 종류)
      const hs = h.replace(/^\d{1,2}[.)]\s*/, '');
      const secOnly = hs.match(/^([^:：]{2,20}?)\s*[:：]?\s*$/);
      if (secOnly && evSec(secOnly[1], true)) { sec = evSec(secOnly[1], true); topic = ''; continue; }
      const secLine = hs.match(/^([^:：]{2,14}?)\s*[:：]\s*(.+)$/);
      if (secLine && evSec(secLine[1])) { sec = evSec(secLine[1]); topic = ''; content(secLine[2]); continue; }
      if (hadMark) {
        const t = hs.replace(/[\s:：]+$/, '');
        if (EV_STRUCT.test(t.replace(/\s*\/.*$/, '').trim()) || /특이\s*사항|후속\s*조치/.test(t)) { sec = /후속\s*조치/.test(t) ? 'act' : ''; topic = ''; continue; }
        if (t.length <= 60) { sec = ''; topic = t; continue; }
      }
      // 번호 붙은 짧은 줄(문장이 아님) = 주제
      const nm = h.match(/^(\d{1,2})[.)]\s+(.{2,50})$/);
      if (nm && !sec && !/[:：]/.test(nm[2]) && !/(다|요|함|음|됨|임)\.?$/.test(nm[2].trim())) { topic = nm[2].trim(); continue; }
      content(h.replace(/^\s*(?:[-*•·●○◦▪]|\d{1,2}[.)]|[a-z][.)]|[①-⑳])\s+/i, '').replace(/^\[[ xX]\]\s*/, ''));
    }
    const f = fm || {};
    const tt = evNorm(stripMd(f.title || meta.title || title || String(fileName || '').replace(/\.(md|txt|markdown)$/i, '').replace(HEX32, '').trim() || '제목 없음'));
    const date = nDate(f.date) || nDate(meta.date) || nDate(tt) || nDate(body.slice(0, 3000)) || nDate(fileName);
    const time = nTime(f.time) || nTime(meta.time) || nTime(meta.date) || nTime(body.slice(0, 1500).split('\n').filter((l) => /시간|일시|:\d\d\s*[~\-–]/.test(l)).join(' '));
    const kind = f.kind || (/교육/.test(tt) ? '교육' : '회의');
    const urlM = String(text).match(NOTION_URL), hx = String(fileName || '').match(HEX32);
    const url = f.url || (meta.url && /^https?:/.test(meta.url) ? meta.url : '') || (urlM ? urlM[0] : '') || (hx ? 'https://www.notion.so/' + hx[1] : '');
    const modTxt = [f.modules, ...meta.modules].filter(Boolean).join(' ');
    const mods = [...new Set(MOD_WORDS.filter(([re]) => re.test(modTxt || tt)).map(([, m]) => m))];
    const id = f.id || 'e' + hash(date + '|' + tt.replace(/\s/g, '')).slice(0, 12);
    const cnt = (k) => lines.filter((x) => x.k === k).length;
    return { id, date, time, kind, title: tt, people: f.people || meta.people.join(' / ').slice(0, 300), modules: f.modules || meta.modules.join(' / ').slice(0, 120), mods,
      url, summary: f.summary || '', project: f.project || '', by: f.by || '', body, lines, pageLinks,
      // 목록 페이지: 페이지 링크 줄이 읽은 줄보다 많고, 자기 날짜(머리 · 속성 · 제목)가 없거나 결정 · 액션 · 질의 · 요청 줄이 하나도 없음
      // (본문 날짜는 링크 제목에서 온 것이라 보지 않음 · 저장한 뒤에는 머리에 날짜가 붙으므로 줄 종류로도 본다)
      isList: pageLinks >= 2 && pageLinks >= lines.length && (!(nDate(f.date) || nDate(meta.date) || nDate(tt)) || !lines.some((x) => x.k !== 'note')), n: { dec: cnt('dec'), act: cnt('act'), q: cnt('q'), a: cnt('a'), req: cnt('req'), note: cnt('note') } };
  };
  /* 저장용 글 — 머리 + 원문 그대로 (다시 읽어도 같은 줄 · 같은 줄id) */
  SF.evDoc = (d) => {
    const one = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
    // by = 누가 정리했나(ai = AI 결과 붙여 넣기 — 자동 후보를 찾지 않고 AI 가 이은 것만) · 비면 쓰지 않음
    const head = ['id', 'date', 'time', 'kind', 'title', 'people', 'modules', 'url', 'summary', 'project', ...(d.by ? ['by'] : [])].map((k) => `${k}: ${one(d[k])}`).join('\n');
    return `---\n${head}\n---\n${String(d.body || '').replace(/^\s*\n/, '')}`;
  };
  SF.evFileName = (d) => {
    const t = String(d.title || '').replace(/(20\d{2})\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?\.?/g, '').replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
    return `${d.date || '날짜없음'}_${t || d.kind || '자료'}.md`;
  };
  /* 압축(zip) 안의 .md · .txt (노션 「내보내기」 그대로 · 안에 zip 이 또 있어도) */
  SF.evUnzip = (buf, depth) => {
    const out = [];
    if (!window.XLSX || !XLSX.CFB) throw new Error('압축 풀기 도구가 없습니다');
    const z = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    z.FileIndex.forEach((e, i) => {
      if (!e || e.type !== 2 || !e.content) return;
      let name = String(z.FullPaths[i] || e.name || '').split(/[\\/]/).pop();
      // 압축 안 파일 이름이 바이트 그대로 읽힌 경우(한글 깨짐) — UTF-8 → 안 되면 CP949 로 다시 읽는다
      if (/[\u0080-ÿ]/.test(name) && !/[^\u0000-ÿ]/.test(name)) {
        const b = Uint8Array.from(name, (c) => c.charCodeAt(0));
        try { name = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (x) { try { name = new TextDecoder('euc-kr').decode(b); } catch (y) { /* 그대로 */ } }
      }
      if (/\.(md|txt|markdown)$/i.test(name)) out.push({ name, text: decode(e.content) });
      else if (/\.zip$/i.test(name) && (depth || 0) < 2) out.push(...SF.evUnzip(e.content, (depth || 0) + 1));
    });
    return out;
  };
  /* 쓰기 — 폴더를 「편집 허용」으로 다시 묻는다 (누른 순간에만 물을 수 있다) */
  SF.permW = async (h) => {
    const o = { mode: 'readwrite' };
    try { if ((await h.queryPermission(o)) === 'granted') return true; return (await h.requestPermission(o)) === 'granted'; } catch (e) { return false; }
  };
  async function evDir(homeRef, create, dirName) {
    const i = homeRef.indexOf('|'), rid = homeRef.slice(0, i), rel = homeRef.slice(i + 1);
    const root = SF.roots.find((r) => r.id === rid);
    if (!root) throw new Error('연결이 끊긴 폴더입니다');
    if (!(await SF.permW(root.handle))) throw new Error('폴더 편집 허용이 필요합니다 — 브라우저가 묻는 창에서 「파일 수정 허용(변경 사항 저장)」을 눌러 주세요');
    let h = root.handle;
    for (const p of rel.split('/').slice(1)) if (p) h = await h.getDirectoryHandle(p);
    return h.getDirectoryHandle(dirName || SF.EV_DIR, { create: !!create });
  }
  async function writeIn(dh, parts, text) {
    let h = dh;
    for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p, { create: true });
    const fh = await h.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable(); await w.write(text); await w.close();
  }
  async function readIn(dh, parts) {
    try { let h = dh; for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p); return decode(await (await (await h.getFileHandle(parts[parts.length - 1])).getFile()).arrayBuffer()); }
    catch (e) { return null; }
  }
  const evEmpty = () => ({ version: 1, links: {}, manual: [] });
  const evClean = (j) => { j = j && typeof j === 'object' ? j : {}; return { ...j, version: j.version || 1, links: j.links && typeof j.links === 'object' ? j.links : {}, manual: Array.isArray(j.manual) ? j.manual : [] }; };
  /* 원문 저장: docs = [{ parts: ['원문', '<파일>'] (_근거 안 경로), text }] → 쓴 파일 ref 목록 */
  SF.evSaveSources = async (homeRef, docs) => {
    const d = await evDir(homeRef, true);
    const out = [];
    for (const x of docs) {
      const parts = (x.parts || [SF.EV_SRC, x.file]).filter((p) => p && p !== '.' && p !== '..');
      await writeIn(d, parts, x.text); out.push(homeRef + '/' + SF.EV_DIR + '/' + parts.join('/'));
    }
    return out;
  };
  /* 원문 지우기 — path = '<homeRef>/_근거/<…>.md' (넣은 자료 한 편) · 없으면 false */
  SF.evDeleteSource = async (homeRef, path) => {
    const base = homeRef + '/' + SF.EV_DIR + '/';
    if (!String(path || '').startsWith(base)) throw new Error('지울 파일 경로가 맞지 않습니다');
    const parts = String(path).slice(base.length).split('/');
    if (parts.some((p) => !p || p === '.' || p === '..') || !/\.(md|txt|markdown)$/i.test(parts[parts.length - 1]) || parts[parts.length - 1].startsWith('_')) throw new Error('근거 원문 파일만 지울 수 있습니다');
    const d = await evDir(homeRef, false);
    try {
      let h = d; for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p);
      await h.removeEntry(parts[parts.length - 1]);
      return true;
    } catch (e) { if (e && e.name === 'NotFoundError') return false; throw e; }
  };
  /* 연결 고치기 — 파일을 다시 읽고(다른 창 · Claude 가 고쳤을 수 있음) 고친 뒤 쓴다. 차례로 한 번씩. */
  let evQ = Promise.resolve();
  SF.evUpdateLinks = (homeRef, fn) => {
    const run = async () => {
      const d = await evDir(homeRef, true);
      let j = evEmpty();
      const t = await readIn(d, [SF.EV_LINKS]);
      if (t != null && t.trim()) { try { j = evClean(JSON.parse(t)); } catch (e) { throw new Error(`${SF.EV_LINKS} 를 읽지 못했습니다(JSON 형식 오류) — 파일을 확인해 주세요`); } }
      fn(j);
      await writeIn(d, [SF.EV_LINKS], JSON.stringify(j, null, 1));
      return j;
    };
    const p = evQ.then(run, run); evQ = p.catch(() => {}); return p;
  };
  /* 테이블 사전 — 모양 맞추기 · 고치기(다시 읽고 고친 뒤 쓴다 · 차례로) */
  const tdObj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  SF.tdClean = (j) => {
    j = tdObj(j);
    const tables = {};
    Object.entries(tdObj(j.tables)).forEach(([k, t]) => {
      t = tdObj(t); const id = String(t.id || k).trim().toUpperCase(); if (!id) return;
      const cols = {};
      Object.entries(tdObj(t.cols)).forEach(([ck, c]) => { c = tdObj(c); const cid = String(c.id || ck).trim().toUpperCase(); if (cid) cols[cid] = { ...c, id: cid }; });
      tables[id] = { ...t, id, cols, order: Array.isArray(t.order) ? t.order.map((x) => String(x).toUpperCase()).filter((x) => cols[x]) : Object.keys(cols), rels: Array.isArray(t.rels) ? t.rels.filter((r) => r && r.to) : [], keys: Array.isArray(t.keys) ? t.keys : [] };
      Object.keys(cols).forEach((c) => { if (!tables[id].order.includes(c)) tables[id].order.push(c); });
    });
    return { ...j, version: j.version || 1, tables, history: Array.isArray(j.history) ? j.history : [] };
  };
  let tdQ = Promise.resolve();
  /* raw = { name, text } — 붙여 넣은 원문(있으면 _테이블/원문/<name> 에 먼저 쓴다) */
  SF.tdUpdate = (homeRef, fn, raw, file) => {
    const FN = file || SF.TD_FILE;
    const run = async () => {
      const d = await evDir(homeRef, true, SF.TD_DIR);
      let j = SF.tdClean({});
      const t = await readIn(d, [FN]);
      if (t != null && t.trim()) { try { j = SF.tdClean(JSON.parse(t)); } catch (e) { throw new Error(`${FN} 를 읽지 못했습니다(JSON 형식 오류) — 파일을 확인해 주세요`); } }
      let rawPath = '';
      if (raw && raw.name && raw.text) {
        const name = String(raw.name).replace(/[\\/:*?"<>|]/g, '_');
        await writeIn(d, [SF.TD_SRC, name], raw.text); rawPath = homeRef + '/' + SF.TD_DIR + '/' + SF.TD_SRC + '/' + name;
      }
      fn(j, rawPath);
      await writeIn(d, [FN], JSON.stringify(j, null, 1));
      return j;
    };
    const p = tdQ.then(run, run); tdQ = p.catch(() => {}); return p;
  };
  /* 원문 읽기 — path = '<homeRef>/_테이블/원문/<파일>' */
  SF.tdReadRaw = async (homeRef, path) => {
    const base = homeRef + '/' + SF.TD_DIR + '/';
    if (!String(path || '').startsWith(base)) return null;
    const parts = String(path).slice(base.length).split('/');
    if (parts.some((p) => !p || p === '.' || p === '..')) return null;
    const i = homeRef.indexOf('|'), rid = homeRef.slice(0, i), rel = homeRef.slice(i + 1);
    const root = SF.roots.find((r) => r.id === rid); if (!root) return null;
    try { let h = root.handle; for (const p of rel.split('/').slice(1)) if (p) h = await h.getDirectoryHandle(p); h = await h.getDirectoryHandle(SF.TD_DIR); return await readIn(h, parts); } catch (e) { return null; }
  };
  /* 동기화 때: 찾은 _근거 폴더 읽기 */
  async function evRead(ctx, home, dh) {
    const files = await rlist(dh, [], []);
    let n = 0;
    for (const f of files) {
      const fn = f.parts[f.parts.length - 1];
      if (fn.startsWith('~$') || fn.startsWith('.')) continue;
      if (f.parts.length === 1 && fn === SF.EV_LINKS) {
        try { ctx.ev.store[home.ref] = evClean(JSON.parse(decode(await (await f.h.getFile()).arrayBuffer()))); }
        catch (e) { ctx.warn(`[근거] ${home.label}: ${SF.EV_LINKS} 읽기 실패 — ${e.message || e}`); }
        continue;
      }
      if (!/\.(md|txt|markdown)$/i.test(fn) || fn.startsWith('_')) continue;
      try {
        const d = SF.evParse(decode(await (await f.h.getFile()).arrayBuffer()), fn);
        delete d.body;
        ctx.ev.sources.push({ ...d, project: d.project || home.project, home: home.ref, path: home.ref + '/' + SF.EV_DIR + '/' + f.parts.join('/'), file: fn });
        n++;
      } catch (e) { ctx.warn(`[근거] ${home.label}: ${f.parts.join('/')} 읽기 실패 — ${e.message || e}`); }
    }
    home.n = n; home.has = true;
  }

  /* ---------------- 폴더 훑기 ---------------- */
  async function walk(ctx, dh, rel, depth) {
    const evd = await child(dh, SF.EV_DIR, 'dir');
    if (evd) ctx.evFound.push({ rel, dh: evd });
    const tdd = await child(dh, SF.TD_DIR, 'dir');
    if (tdd) ctx.tdFound.push({ rel, dh: tdd });
    const info = await child(dh, '_프로젝트정보.json', 'file');
    if (info) {
      let j = {};
      try { j = JSON.parse(decode(await (await info.getFile()).arrayBuffer())); } catch (e) { ctx.warn(`${rel || ctx.root.name}: _프로젝트정보.json 을 읽지 못함`); }
      await toolWorkspace(ctx, dh, rel, j);
      return;
    }
    const { dirs } = await listDir(dh);
    const progs = dirs.filter((d) => FOLDER_RE.test(d.name));
    if (progs.length) { ctx.manual.push({ progs, rel }); return; }
    if (depth >= 4) return;
    for (const d of dirs) {
      if (skipName(d.name) || d.name.startsWith('_')) continue;
      await walk(ctx, d.h, rel ? rel + '/' + d.name : d.name, depth + 1);
    }
  }

  const MATERIALS = ['sql', 'outputs', 'prompts', 'reviews', 'files'];
  function linkSame(specs) {
    const nk = (s) => s.project + '\u0001' + s.name.replace(/ /g, '');
    // 같은 작업공간 안에 내용이 똑같은 사본 폴더(예: …공급처지정등록 · …공급처지정등록(S))는 한 건으로 합치고 사본 폴더는 기록만 남긴다
    const fpSeen = new Map();
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (s.source !== '수기' || !s.excel || !s.parsed) continue;
      const fp = JSON.stringify([s.project, s.workspace, s.reqId, s.name, s.columns, s.tables, s.overview, s.func, s.tech, s.history]);
      const first = fpSeen.get(fp);
      if (!first) { fpSeen.set(fp, s); continue; }
      (first.folders = first.folders || []).push({ label: '내용이 같은 사본 폴더', path: s.folder });
      specs.forEach((o) => { if (o.parent === s.key) o.parent = first.key; });
      specs.splice(i--, 1);
    }
    const tool = new Map(specs.filter((s) => s.source === '도구').map((s) => [nk(s), s]));
    const keep = [];
    for (const s of specs) {
      if (s.source === '수기' && s.adapter === '자료만' && tool.has(nk(s))) {
        const t = tool.get(nk(s));
        for (const k of MATERIALS) t[k] = (t[k] || []).concat((s[k] || []).map((x) => ({ ...x, origin: s.workspace })));
        t.mockups = (t.mockups || []).concat(s.mockups || []);
        (t.folders = t.folders || []).push({ label: s.workspace, path: s.folder });
        t.reqId = t.reqId || s.reqId;
        continue;
      }
      if (s.source === '수기' && s.adapter === '자료만' && !MATERIALS.some((k) => (s[k] || []).length) && !(s.mockups || []).length) continue;
      keep.push(s);
    }
    specs.length = 0; specs.push(...keep);
    const main = new Map();
    specs.forEach((s) => { if (s.reqId && !s.parent && !s.name.includes('_출력물')) main.set(s.project + '|' + s.reqId, s.key); });
    specs.forEach((s) => { if (s.name.includes('_출력물') && !s.parent) s.parent = main.get(s.project + '|' + s.reqId) || null; });
    // 다른 폴더에 있는 <요구ID>_<n>_… (예: SD003_2 CI 출력) 은 같은 작업공간의 본 화면(<요구ID>)에 붙인다
    const mainW = new Map(); specs.forEach((s) => { if (s.reqId && !s.parent && !/-\d+$/.test(s.reqId) && !s.name.includes('_출력물')) mainW.set(s.project + '|' + s.workspace + '|' + s.reqId, s.key); });
    specs.forEach((s) => { if (!s.parent && /-\d+$/.test(s.reqId || '')) s.parent = mainW.get(s.project + '|' + s.workspace + '|' + s.reqId.replace(/-\d+$/, '')) || null; });
    const groups = new Map(); specs.forEach((s) => { if (!groups.has(nk(s))) groups.set(nk(s), []); groups.get(nk(s)).push(s.key); });
    const req = new Map(); specs.forEach((s) => { if (s.reqId) req.set(nk(s), s.reqId); });
    specs.forEach((s) => { s.same = groups.get(nk(s)).filter((k) => k !== s.key); if (!s.reqId && req.get(nk(s))) s.reqId = req.get(nk(s)); });
  }

  /* 전체 동기화: 연결한 폴더를 모두 훑어 색인을 새로 만든다. 바뀌지 않은 엑셀은 지난 결과를 다시 쓴다. */
  SF.sync = async (onProgress) => {
    const specs = [], warnings = [], programs = [];
    const cacheOld = (await SF.get('xcache')) || {};
    const cacheNew = {};
    let parsedNow = 0;
    const skipped = [];
    const ev = { homes: [], sources: [], store: {} };
    const td = { stores: {} };
    for (const root of SF.roots) {
      if (!(await SF.perm(root.handle, false))) { skipped.push(root.name); continue; }
      const ctx = {
        root, relRoot: root.name + '/', specs, programs, cacheOld, cacheNew, manual: [], wsProject: {}, homes: {}, evFound: [], tdFound: [], ev,
        get parsedNow() { return parsedNow; }, set parsedNow(v) { parsedNow = v; },
        warn: (w) => warnings.push(w),
        progress: (msg) => onProgress && onProgress(`${root.name} › ${msg}`, specs.length),
        parentRel: (rel) => rel.split('/').slice(0, -1).join('/'),
        parentName: (rel) => { const p = rel.split('/'); return p.length > 1 ? p[p.length - 2] : (rel ? root.name : ''); },
      };
      try {
        await walk(ctx, root.handle, '', 0);
        for (const m of ctx.manual) {
          const pr = ctx.parentRel(m.rel);
          // 프로젝트 이름: 같은 폴더나 위 폴더에 있는 작업공간의 고객 프로젝트 → 폴더 설정에 적은 이름
          //               → (깊이 2 이상이면) 연결한 폴더 바로 아래 폴더 이름 → 연결한 폴더 이름
          let project = '';
          for (let p = pr; ; p = ctx.parentRel(p)) { if (ctx.wsProject[p] !== undefined) { project = ctx.wsProject[p]; break; } if (!p) break; }
          const segs = m.rel.split('/');
          project = project || root.project || (segs.length >= 2 ? segs[0] : '') || root.name;
          if (!ctx.homes[m.rel]) ctx.homes[m.rel] = { kind: 'manual', project, label: m.rel.split('/').pop() || root.name };
          await manualFolder(ctx, m.progs, m.rel, project);
        }
      } catch (e) {
        warnings.push(`${root.name}: 읽다가 멈춤 — ${e.message || e}`);
      }
      // 근거 자료: 저장할 수 있는 자리(작업공간 · 수기 폴더 묶음 · 연결한 폴더) + 이미 있는 _근거 폴더
      try {
        if (!ctx.homes['']) ctx.homes[''] = { kind: 'root', project: root.project || root.name, label: root.name };
        const upProject = (rel) => { for (let p = rel; ; p = ctx.parentRel(p)) { if (ctx.homes[p] && ctx.homes[p].kind !== 'root') return ctx.homes[p].project; if (ctx.wsProject[p] !== undefined) return ctx.wsProject[p]; if (!p) break; } const segs = rel.split('/'); return root.project || (segs.length >= 2 ? segs[0] : '') || root.name; };
        for (const f of ctx.evFound.concat(ctx.tdFound)) if (!ctx.homes[f.rel]) ctx.homes[f.rel] = { kind: 'dir', project: upProject(f.rel), label: f.rel.split('/').pop() || root.name };
        const mine = Object.entries(ctx.homes).map(([rel, h]) => ({ ...h, rel, rootId: root.id, rootName: root.name, ref: root.id + '|' + root.name + (rel ? '/' + rel : ''), has: false, n: 0 }));
        for (const f of ctx.evFound) { const h = mine.find((x) => x.rel === f.rel); await evRead(ctx, h, f.dh); }
        // 테이블 사전: _테이블/테이블사전.json
        for (const f of ctx.tdFound) {
          const h = mine.find((x) => x.rel === f.rel);
          const t = await readIn(f.dh, [SF.TD_FILE]);
          if (t != null && t.trim()) {
            try { td.stores[h.ref] = SF.tdClean(JSON.parse(t)); h.td = Object.keys(td.stores[h.ref].tables).length; }
            catch (e) { warnings.push(`[테이블] ${h.label}: ${SF.TD_FILE} 읽기 실패 — ${e.message || e}`); }
          }
          const ts = await readIn(f.dh, [SF.TD_STD_FILE]);
          if (ts != null && ts.trim()) {
            try { td.stores[SF.TD_STD + h.ref] = SF.tdClean(JSON.parse(ts)); h.tdStd = Object.keys(td.stores[SF.TD_STD + h.ref].tables).length; }
            catch (e) { warnings.push(`[표준 테이블] ${h.label}: ${SF.TD_STD_FILE} 읽기 실패 — ${e.message || e}`); }
          }
        }
        ev.homes.push(...mine);
      } catch (e) { warnings.push(`${root.name}: 근거 자료 읽다가 멈춤 — ${e.message || e}`); }
    }
    linkSame(specs);
    const index = { schema: SF.SCHEMA, revs: SF.INDEX_REVS, builtAt: new Date().toISOString(), specs, programs, warnings, skipped, parsedNow, evidence: ev, tdict: td };
    await SF.set('index', index);
    await SF.set('xcache', cacheNew);
    return index;
  };
})();
