/* demo.js — "예시로 둘러보기" 용 가상 데이터. 실제 고객 사양서가 아니다. (매뉴얼 그림도 이 데이터로 찍는다) */
(function () {
  const SF = (window.SF = window.SF || {});
  const col = (area, label, tbl, column, display, desc, change) => ({ area, label, column, table: tbl ? tbl + ' (R)' : '', tbl, crud: 'R', display, desc, change: change || '', required: '', default: '', source: '' });

  /* 예시 목업 — 키(예시/…)로 부른다 */
  const mock = (title, conds, heads, rows) => `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;font:13px/1.5 "Malgun Gothic",sans-serif;background:#f3f5f9;color:#1f2937}
    .bar{background:#1e3a8a;color:#fff;padding:10px 16px;font-weight:700;display:flex;justify-content:space-between}
    .bar span{font-weight:400;opacity:.85}
    .cond{margin:12px 16px;background:#fff;border:1px solid #d6dbe6;border-radius:6px;padding:12px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px 14px}
    .cond label{display:flex;flex-direction:column;font-size:12px;color:#475569}
    .cond i{display:block;height:26px;border:1px solid #cbd2df;border-radius:4px;background:#fff;margin-top:3px}
    .btns{margin:0 16px 8px;text-align:right}.btns b{display:inline-block;background:#2563eb;color:#fff;border-radius:4px;padding:4px 14px;margin-left:6px;font-weight:600}
    table{margin:0 16px;width:calc(100% - 32px);border-collapse:collapse;background:#fff;font-size:12px}
    th{background:#e8edf6;border:1px solid #d6dbe6;padding:6px;text-align:left}td{border:1px solid #e3e7ef;padding:6px}
  </style></head><body><div class="bar">${title}<span>예시 목업</span></div>
  <div class="cond">${conds.map((c) => `<label>${c}<i></i></label>`).join('')}</div><div class="btns"><b>조회</b><b>저장</b></div>
  <table><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
  SF.demoMocks = {
    '예시/수주현황조회_목업.html': mock('수주현황조회(S)', ['수주일', '고객', '품목', '영업그룹'], ['수주번호', '품목', '수주수량', '납기일', '납기변경일', '고객발주번호'],
      [['SO-0001', 'A-100', '120', '2026-12-10', '2026-12-15', 'PO-77'], ['SO-0002', 'B-220', '40', '2026-12-12', '', 'PO-81'], ['SO-0003', 'C-310', '8', '2026-12-20', '2026-12-28', '']]),
    '예시/수주등록_목업.html': mock('수주등록(S)', ['수주번호', '주문처', '수주일', '수주형태'], ['순번', '품목', '수량', '단가', '납기', '비고'],
      [['1', 'A-100', '120', '3,500', '2026-12-10', ''], ['2', 'A-110', '60', '4,200', '2026-12-10', '긴급']]),
    '예시/출고요청등록_목업.html': mock('출고요청등록(S)', ['요청번호', '요청일', '요청공장', '프로젝트'], ['품목', '요청수량', '현재고', '창고'],
      [['A-100', '20', '150', 'W01'], ['B-220', '5', '3', 'W02']]),
  };

  /* 예시 근거 자료 — 노션에서 내보낸 회의록 · 교육 보고서 모양 (가상의 글) */
  const EV_DOCS = [
    { file: '2026-11-05_영업 회의록.md', url: 'https://www.notion.so/', text: `# 영업 회의록 (11/5)
날짜: 2026년 11월 5일
시간: 14:00 ~ 15:30
참석자: 영업팀 3명, 컨설턴트
모듈: SD

## 결정사항
- 수주현황조회(S)에 납기변경일과 고객발주번호 컬럼을 추가한다
- 출하요청수량은 출고예정량 기준으로 보이기로 결정

## 질의응답
- 질의: 수주등록(S)에서 승인 뒤 단가를 고칠 수 있나? / 답변: 확정취소 후에만 고칠 수 있다

## 액션아이템
- 수주등록(S) 확정취소 버튼 위치를 목업으로 다시 보여 주기 (컨설턴트, 11/12)` },
    { file: '2026-10-01_자재 교육결과보고서.md', url: 'https://www.notion.so/', text: `# 2026.10.01 자재 교육결과보고서
일시: 2026-10-01 10:00~12:00
강사: 컨설턴트
모듈: IM

## 요청사항
- 출고요청 화면에서 BOM 자품목을 참조해 한 번에 넣고 싶다
- 출고요청등록 화면에서 현재고를 요청 줄 옆에 보여 달라

## 결정사항
- 출고요청등록 화면에 BOM참조팝업을 새로 만든다` },
    { file: '2026-11-25_구매 주간회의.md', url: '', text: `# 구매 주간회의 11/25
날짜: 2026-11-25
시간: 09:30~10:00
모듈: MM

## 결정사항
- 발주납기변동현황 화면에서 변경 전 납기와 변경 후 납기를 나란히 보인다
- 납기 변경 사유 칸은 다음 판에서 검토` },
  ];
  function demoEvidence(specs) {
    const home = { ref: 'demo|예시상사', kind: 'ws', project: '예시상사', label: '설계', rootId: 'demo', rootName: '예시', rel: '', has: true, n: 0 };
    const sources = EV_DOCS.map((d) => {
      const p = SF.evParse(d.text, d.file);
      if (d.url) p.url = d.url;
      delete p.body;
      return { ...p, project: p.project || '예시상사', home: home.ref, path: home.ref + '/_근거/원문/' + d.file, file: d.file };
    });
    home.n = sources.length;
    const byName = (n) => (specs.find((s) => s.name === n) || {}).key;
    const links = {};
    const put = (si, part, name, st, extra) => {
      const x = sources[si], ln = (x.lines || []).find((l) => l.t.includes(part)), key = byName(name);
      if (ln && key) links[x.id + '#' + ln.h + '@' + key] = { st, t: ln.t, k: ln.k, n: name, at: '2026-11-28', ...(extra || {}) };
    };
    put(0, '납기변경일과 고객발주번호', '수주현황조회(S)', 'ok', { memo: '11/13 확정본에 반영' });
    put(0, '출고예정량 기준', '수주현황조회(S)', 'ok');
    put(1, 'BOM참조팝업', '출고요청등록(S)_BOM참조팝업', 'ok');
    put(1, 'BOM참조팝업', '출고요청등록(S)', 'ok');
    put(1, '현재고', '출고요청등록(S)', 'no');
    const manual = [{ id: 'mdemo1', spec: byName('수주등록(S)'), n: '수주등록(S)', date: '2026-11-14', time: '', title: '영업팀 통화', k: 'dec', text: '승인된 수주는 확정취소 후 반려하는 순서로 고치기로 함', memo: '영업팀장 확인', url: '', at: '2026-11-14' }];
    return { homes: [home], sources, store: { [home.ref]: { version: 1, links, manual } } };
  }

  SF.demoIndex = () => {
    const specs = [
      {
        key: '예시상사/설계/SD/수주현황조회(S)', source: '도구', project: '예시상사', workspace: '설계', module: 'SD', programId: 'SDSOQUI9001', name: '수주현황조회(S)',
        confirmedAt: '2026-11-13', version: 2, rev: 2, adapter: '모델JSON v1', parsed: true, base: ['SDSOQUI0009'], programType: '조회(Query)',
        devStyle: '개발 방식: 표준 화면 복사 후 수정',
        overview: '수주 헤더 · 품목을 한 그리드로 보여 주고 납기 변경일 · 고객 발주번호를 함께 조회한다.',
        screenDesc: '조회조건 4칸 격자 · 그리드 1개 (헤더+품목 평평하게)',
        columns: [
          col('조회조건', '수주일', 'S_SO_HDR', 'SO_DT', '기간', '기본값 이번 달 1일 ~ 오늘'),
          col('조회조건', '고객', 'S_SO_HDR', 'SOLD_TO_PARTY', '팝업', '고객 팝업'),
          col('조회조건', '영업그룹', 'S_SO_HDR', 'SALES_GRP', '콤보', '영업그룹 콤보'),
          col('그리드', '수주번호', 'S_SO_HDR', 'SO_NO', '텍스트', '누르면 수주등록 화면으로 이동'),
          col('그리드', '품목', 'S_SO_DTL', 'ITEM_CD', '텍스트', ''),
          col('그리드', '수주수량', 'S_SO_DTL', 'SO_QTY', '숫자', '소수 3자리'),
          col('그리드', '납기일', 'S_SO_DTL', 'DLVY_DT', '날짜', ''),
          col('그리드', '납기변경일', 'S_SO_DTL', 'CHG_DLVY_DT', '날짜', '납기를 바꾼 마지막 날짜. 없으면 빈칸', '추가'),
          col('그리드', '고객발주번호', 'S_SO_HDR', 'CUST_PO_NO', '텍스트', '고객이 준 PO 번호', '추가'),
          col('그리드', '출하요청수량', 'S_DN_DTL', 'GI_REMAIN_QTY', '숫자', '출고예정량 = 요청 - 출고', '추가'),
          col('그리드', '수주수량(표시)', 'S_SO_DTL', 'SO_QTY', '숫자', '단위 환산 없이 그대로', '변경'),
        ],
        tables: [{ id: 'S_SO_HDR', name: '수주 헤더', crud: 'R', note: '수주번호 · 고객 · 수주일' }, { id: 'S_SO_DTL', name: '수주 품목', crud: 'R', note: '품목 · 수량 · 납기' }, { id: 'S_DN_DTL', name: '출하 품목', crud: 'R', note: '출고예정량 계산' }],
        services: [{ id: 'SDSOQUI9001_Q01', name: '수주현황 조회', use: '화면', note: 'S_SO_HDR S_SO_DTL S_DN_DTL 조인' }],
        combos: [{ id: 'SALES_GRP_COMBO', usedBy: '영업그룹 (SALES_GRP)', name: '영업그룹 목록' }],
        func: ['1. 조회', '   · 수주일 기간 필수, 고객은 선택', '2. 수주번호 누르면 수주등록(S) 열기'],
        tech: ['1-1. 납기변경일 = S_SO_DTL.CHG_DLVY_DT (값이 없으면 빈칸)', '1-2. 출하요청수량 = SUM(S_DN_DTL.GI_REMAIN_QTY) GROUP BY SO_NO, SO_SEQ'],
        tests: [['수주일 이번 달 · 고객 비움', '조회', '이번 달 수주 전체가 나온다'], ['납기를 바꾼 수주', '조회', '납기변경일이 채워진다']],
        history: [['2026-11-10', '최초 작성'], ['2026-11-13', '출하요청수량 추가 · 확정']],
        revisions: [{ no: 2, label: '2026-11-13 확정', name: 'SDSOQUI9001_수주현황조회(S)_excel_20261113_1_컨설턴트확정.xlsx', path: '' }, { no: 1, label: '2026-11-10 확정', name: 'SDSOQUI9001_수주현황조회(S)_excel_20261110_1_컨설턴트확정.xlsx', path: '' }],
        memo: '# 대화 메모 — 수주현황조회(S)\n\n## 2026-11-10\n- 결정(컨설턴트): 납기변경일은 마지막 변경일만 보여 준다\n- 미확정: 고객발주번호를 조회조건에도 넣을지\n\n## 2026-11-13\n- 결정: 출하요청수량은 출고예정량 기준\n- 결정(컨설턴트): 고객발주번호는 그리드에만 둔다\n- 확인 필요: 영업그룹 콤보를 수주등록(S)과 같은 서비스로 맞출지',
        mockups: ['예시/수주현황조회_목업.html'],
        sql: [{ name: '01_조회.sql', dir: '초안', path: '', size: 520, text: "-- 수주현황 조회\nSELECT A.SO_NO, B.ITEM_CD, B.SO_QTY, B.DLVY_DT, B.CHG_DLVY_DT, A.CUST_PO_NO, SUM(C.GI_REMAIN_QTY) AS GI_REMAIN_QTY FROM S_SO_HDR A INNER JOIN S_SO_DTL B ON A.SO_NO = B.SO_NO LEFT JOIN S_DN_DTL C ON B.SO_NO = C.SO_NO AND B.SO_SEQ = C.SO_SEQ WHERE A.SO_DT BETWEEN @FR_DT AND @TO_DT AND (@SOLD_TO = '' OR A.SOLD_TO_PARTY = @SOLD_TO) GROUP BY A.SO_NO, B.ITEM_CD, B.SO_QTY, B.DLVY_DT, B.CHG_DLVY_DT, A.CUST_PO_NO ORDER BY A.SO_NO" }],
      },
      {
        key: '예시상사/설계/SD/수주등록(S)', source: '도구', project: '예시상사', workspace: '설계', module: 'SD', programId: 'SDSOMUI9002', name: '수주등록(S)',
        confirmedAt: '2026-11-18', version: 1, rev: 1, adapter: '모델JSON v1', parsed: true, base: ['SDSOMUI0005'], programType: '등록(Entry)',
        overview: '수주 헤더와 품목을 등록 · 수정하고 확정한다. 납기를 바꾸면 변경일을 남긴다.',
        columns: [
          col('헤더', '수주번호', 'S_SO_HDR', 'SO_NO', '텍스트', '자동 채번'),
          col('헤더', '주문처', 'S_SO_HDR', 'SOLD_TO_PARTY', '팝업', '고객 팝업'),
          col('헤더', '수주일', 'S_SO_HDR', 'SO_DT', '날짜', ''),
          col('헤더', '영업그룹', 'S_SO_HDR', 'SALES_GRP', '콤보', ''),
          col('품목', '품목', 'S_SO_DTL', 'ITEM_CD', '팝업', ''),
          col('품목', '수량', 'S_SO_DTL', 'SO_QTY', '숫자', ''),
          col('품목', '납기', 'S_SO_DTL', 'DLVY_DT', '날짜', '바꾸면 CHG_DLVY_DT 에 오늘을 넣는다', '변경'),
        ],
        tables: [{ id: 'S_SO_HDR', name: '수주 헤더', crud: 'CRU', note: '' }, { id: 'S_SO_DTL', name: '수주 품목', crud: 'CRUD', note: '' }],
        services: [{ id: 'SDSOMUI9002_S01', name: '수주 저장', use: '화면', note: 'S_SO_HDR S_SO_DTL' }],
        combos: [{ id: 'B_SALES_GRP_CB', usedBy: '영업그룹 (SALES_GRP)', name: '영업그룹 (공통)' }],
        func: ['1. 저장 · 확정', '2. 확정 뒤에는 품목 수정 불가'], tech: ['1-1. DLVY_DT 를 바꾸면 S_SO_DTL.CHG_DLVY_DT = 오늘'], tests: [['납기 변경', '저장', '납기변경일이 오늘로 들어간다']],
        history: [['2026-11-18', '확정']], memo: '## 2026-11-18\n- 결정(컨설턴트): 확정 뒤 품목 수정 불가\n- 미확정: 확정취소 권한을 누구에게 줄지',
        mockups: ['예시/수주등록_목업.html'], sql: [],
      },
      {
        key: '예시상사/설계/MM/발주납기변동현황(S)', source: '도구', project: '예시상사', workspace: '설계', module: 'MM', programId: '미정', name: '발주납기변동현황(S)',
        confirmedAt: '2026-11-20', version: 1, rev: 1, adapter: '모델JSON v1', parsed: true, base: [],
        overview: '발주 품목의 납기 변경 이력을 기간으로 조회한다.',
        columns: [
          col('조회조건', '발주일', 'M_PUR_ORD_HDR', 'PO_DT', '기간', ''),
          col('그리드', '발주번호', 'M_PUR_ORD_HDR', 'PO_NO', '텍스트', ''),
          col('그리드', '변경 전 납기', 'M_PUR_ORD_DTL', 'DLVY_DT', '날짜', ''),
          col('그리드', '변경 후 납기', 'M_PUR_ORD_DTL', 'CHG_DLVY_DT', '날짜', '변경 이력 테이블의 마지막 값'),
        ],
        tables: [{ id: 'M_PUR_ORD_HDR', name: '발주 헤더', crud: 'R', note: '' }, { id: 'M_PUR_ORD_DTL', name: '발주 품목', crud: 'R', note: '' }],
        services: [], func: ['1. 기간 조회'], tech: [], tests: [], history: [['2026-11-20', '확정']], memo: '', mockups: [],
        sql: [{ name: '01_조회.sql', dir: 'SQL', path: '', size: 420, text: 'SELECT A.PO_NO, B.ITEM_CD, B.DLVY_DT, B.CHG_DLVY_DT\nFROM M_PUR_ORD_HDR A\nINNER JOIN M_PUR_ORD_DTL B ON A.PO_NO = B.PO_NO\nWHERE A.PO_DT BETWEEN @FR_DT AND @TO_DT' }],
      },
      {
        key: '예시상사/사양서/IM001', source: '수기', project: '예시상사', workspace: '사양서', module: 'IM', reqId: 'IM001', programId: '미정', name: '출고요청등록(S)',
        confirmedAt: '2026-10-02', version: 3, adapter: '표준엑셀 v1', parsed: true, base: ['IMRQMUI0001'],
        overview: '생산 · 프로젝트 출고 요청을 등록하고 BOM 참조로 품목을 불러온다.',
        revisions: [{ label: 'V03', name: 'IM001_출고요청등록_V03.xlsx', path: '' }, { label: 'V02', name: 'IM001_출고요청등록_V02.xlsx', path: '' }, { label: '최초', name: 'IM001_출고요청등록.xlsx', path: '' }],
        columns: [
          col('헤더', '요청번호', 'I_MATERIAL_ISSUE_REQ_HDR', 'REQ_NO', '텍스트', '자동 채번'),
          col('품목', '품목', 'I_MATERIAL_ISSUE_REQ_DTL', 'ITEM_CD', '팝업', 'BOM 참조 팝업으로 여러 개 불러오기'),
          col('품목', '요청수량', 'I_MATERIAL_ISSUE_REQ_DTL', 'REQ_QTY', '숫자', '현재고보다 크면 경고'),
          col('품목', '현재고', 'I_ONHAND_STOCK', 'GOOD_ON_HAND_QTY', '숫자', '창고별 현재고', '추가'),
        ],
        tables: [{ id: 'I_MATERIAL_ISSUE_REQ_HDR', name: '출고요청 헤더', crud: 'CRUD', note: '' }, { id: 'I_MATERIAL_ISSUE_REQ_DTL', name: '출고요청 품목', crud: 'CRUD', note: '' }, { id: 'I_ONHAND_STOCK', name: '현재고', crud: 'R', note: '' }],
        services: [], func: ['1. 저장 · 확정', '2. 확정 뒤에는 수정 불가'], tech: ['1-1. 요청수량 > 현재고 이면 메시지'], tests: [],
        history: [['2026-09-01', '최초'], ['2026-10-02', 'V03 · 현재고 컬럼 추가']], memo: '', mockups: ['예시/출고요청등록_목업.html'],
        sql: [{ name: 'SAVE.sql', dir: '41. SQL', path: '', size: 300, text: 'INSERT INTO I_MATERIAL_ISSUE_REQ_DTL (REQ_NO, REQ_SEQ, ITEM_CD, REQ_QTY)\nVALUES (@REQ_NO, @REQ_SEQ, @ITEM_CD, @REQ_QTY)\n\nUPDATE I_MATERIAL_ISSUE_REQ_HDR SET STATUS = \'C\' WHERE REQ_NO = @REQ_NO' }],
        outputs: [], prompts: [], reviews: [], files: [],
      },
      {
        key: '예시상사/사양서/IM001-1', source: '수기', project: '예시상사', workspace: '사양서', module: 'IM', reqId: 'IM001-1', programId: '미정', name: '출고요청등록(S)_BOM참조팝업',
        parent: '예시상사/사양서/IM001', confirmedAt: '2026-09-15', version: 1, adapter: '표준엑셀 v1', parsed: true, base: [],
        overview: '모품목의 BOM 을 펼쳐 출고요청 품목으로 넘긴다.',
        columns: [col('그리드', '자품목', 'B_BOM_DETAIL', 'CHILD_ITEM_CD', '텍스트', ''), col('그리드', '소요량', 'B_BOM_DETAIL', 'CHILD_ITEM_QTY', '숫자', '모품목 수량 × 소요량')],
        tables: [{ id: 'B_BOM_DETAIL', name: 'BOM 품목', crud: 'R', note: '' }], services: [], func: [], tech: [], tests: [], history: [], memo: '', mockups: [],
      },
    ];
    // 판 비교 예시: 수주현황조회(S) 초판 = 지금 판에서 출하요청수량 · 고객발주번호가 없고 납기변경일 설명이 달랐던 판
    const s0 = specs[0];
    if (SF.oldLines) {
      const first = { ...s0, columns: s0.columns.filter((c) => !/출하요청수량|고객발주번호|수주수량\(표시\)/.test(c.label)).map((c) => (c.label === '납기변경일' ? { ...c, desc: '납기를 바꾼 날짜' } : c)),
        tables: s0.tables.filter((t) => t.id !== 'S_DN_DTL'), tech: [s0.tech[0]], history: [s0.history[0]], overview: '수주 헤더 · 품목을 한 그리드로 보여 준다.' };
      s0.olds = [{ no: 1, label: '2026-11-10 확정', name: s0.revisions[1].name, path: '', date: '2026-11-10', lines: SF.oldLines(first) }];
    }
    // 진척 현황판 예시: 도구 작업공간의 프로그램 폴더 (초안만 · 확정 뒤 고친 초안 포함)
    // 작성 간트 예시: draftFirst = 가장 이른 초안 날짜 · confHist = 확정 기록 시각(첫 확정 · 재확정)
    const prog = (sp, o) => ({ key: sp.key, project: sp.project, workspace: sp.workspace, module: sp.module, programId: sp.programId, name: sp.name, folder: '', draft: 'x', draftAt: sp.confirmedAt, conf: 'x', confAt: sp.confirmedAt, newer: false, mockups: sp.mockups.length, memo: !!sp.memo, memoAt: '', open: 0, openLines: [], draftFirst: sp.confirmedAt, confHist: [sp.confirmedAt + ' 17:00'], ...o });
    const programs = [
      prog(specs[0], { memoAt: '2026-11-13', open: 1, openLines: ['확인 필요: 영업그룹 콤보를 수주등록(S)과 같은 서비스로 맞출지'], draftFirst: '2026-11-06', confHist: ['2026-11-10 16:20', '2026-11-13 15:46'] }),
      prog(specs[1], { draftAt: '2026-11-21', newer: true, memoAt: '2026-11-18', open: 1, openLines: ['미확정: 확정취소 권한을 누구에게 줄지'], draftFirst: '2026-11-16', confHist: ['2026-11-18 17:35'] }),
      prog(specs[2], { draftFirst: '2026-11-19', confHist: ['2026-11-20 10:31'] }),
      { key: '예시상사/설계/SD/출하지시현황(S)', project: '예시상사', workspace: '설계', module: 'SD', programId: '미정', name: '출하지시현황(S)', folder: '', draft: 'x', draftAt: '2026-11-27', conf: '', confAt: '', newer: false, mockups: 1, memo: true, memoAt: '2026-11-27', open: 2, openLines: ['미확정: 출하지시 취소분을 보일지', '질문: 창고 조건을 필수로 할지'], draftFirst: '2026-11-24', confHist: [] },
      { key: '예시상사/설계/MM/구매요청현황(S)', project: '예시상사', workspace: '설계', module: 'MM', programId: 'MMRQQUI9003', name: '구매요청현황(S)', folder: '', draft: 'x', draftAt: '2026-11-29', conf: '', confAt: '', newer: false, mockups: 0, memo: false, memoAt: '', open: 0, openLines: [], draftFirst: '2026-11-29', confHist: [] },
    ];
    return { schema: SF.SCHEMA, revs: SF.INDEX_REVS, builtAt: new Date().toISOString(), warnings: ['[예시] 실제 폴더를 연결하면 읽기 경고가 여기에 나옵니다'], specs, programs, evidence: demoEvidence(specs), tdict: demoTdict() };
  };
  /* 예시 테이블 사전 — S_SO_DTL 은 이름을 「수주 상세」로(일관성 검사 ⑤) · CHG_DLVY_DT 는 빼 둠(④ · 비슷한 컬럼 DLVY_DT) */
  function demoTdict() {
    const T = (id, o, cols, rels) => { const c = {}; cols.forEach(([cid, name, type, req, ref, desc]) => { c[cid] = { id: cid, name, type, req, ref, desc }; Object.keys(c[cid]).forEach((k) => { if (!c[cid][k]) delete c[cid][k]; }); c[cid].id = cid; }); return { id, ...o, cols: c, order: cols.map((x) => x[0]), rels: rels || [], at: '2026-12-08', by: 'ai' }; };
    const tables = {
      S_SO_HDR: T('S_SO_HDR', { name: '수주 헤더', module: '영업', kind: '트랜잭션', desc: '수주 한 건의 머리 정보. 주문처 · 수주일 · 영업그룹을 둔다.', keys: ['SO_NO'], src: '테이블정의서_영업.xlsx' }, [
        ['SO_NO', '수주번호', 'VARCHAR(18)', 'Y', 'PK', '자동 채번'], ['SO_TYPE', '수주형태', 'VARCHAR(4)', 'Y', '공통코드 S0001', ''], ['SO_DT', '수주일', 'DATETIME', 'Y', '', ''],
        ['SOLD_TO_PARTY', '주문처', 'VARCHAR(10)', 'Y', '→ B_BIZ_PARTNER.BP_CD', ''], ['SALES_GRP', '영업그룹', 'VARCHAR(4)', 'Y', '→ B_SALES_GRP.SALES_GRP', ''], ['CUST_PO_NO', '고객발주번호', 'VARCHAR(30)', 'N', '', ''],
        ['CUR', '화폐', 'VARCHAR(3)', 'Y', '공통코드 B0004', ''], ['REMARK', '비고', 'NVARCHAR(200)', 'N', '', '']],
        [{ to: 'S_SO_DTL', dir: 'out', on: 'SO_NO', card: '1:N' }, { to: 'B_BIZ_PARTNER', dir: 'in', on: 'SOLD_TO_PARTY', card: 'N:1' }]),
      S_SO_DTL: T('S_SO_DTL', { name: '수주 상세', module: '영업', kind: '트랜잭션', desc: '수주 품목 한 줄.', keys: ['SO_NO', 'SO_SEQ'], src: '테이블정의서_영업.xlsx' }, [
        ['SO_NO', '수주번호', 'VARCHAR(18)', 'Y', 'PK · → S_SO_HDR.SO_NO', ''], ['SO_SEQ', '수주순번', 'INT', 'Y', 'PK', ''], ['ITEM_CD', '품목', 'VARCHAR(18)', 'Y', '→ B_ITEM.ITEM_CD', ''],
        ['SO_QTY', '수주수량', 'NUMERIC(18,4)', 'Y', '', ''], ['DLVY_DT', '납기일', 'DATETIME', 'Y', '', '고객에게 약속한 납기'], ['SO_PRC', '단가', 'NUMERIC(18,4)', 'N', '', '']],
        [{ to: 'S_SO_HDR', dir: 'in', on: 'SO_NO', card: 'N:1' }]),
      B_BIZ_PARTNER: T('B_BIZ_PARTNER', { name: '거래처', module: '공통', kind: '마스터', desc: '고객 · 공급처 마스터.', keys: ['BP_CD'], src: '테이블정의서_공통.xlsx' }, [
        ['BP_CD', '거래처코드', 'VARCHAR(10)', 'Y', 'PK', ''], ['BP_NM', '거래처명', 'NVARCHAR(100)', 'Y', '', ''], ['BP_TYPE', '거래처구분', 'VARCHAR(2)', 'Y', '공통코드 B9003', '고객 · 공급처 · 둘 다']]),
    };
    // 표준 테이블 사전 — 솔루션 표준 모양. 사이트(예시상사)는 S_SO_HDR 에 고객발주번호를 추가하고 비고 길이를 바꿨다
    const std = {
      S_SO_HDR: T('S_SO_HDR', { name: '수주 헤더', module: '영업', kind: '트랜잭션', desc: '수주 머리 정보(표준).', keys: ['SO_NO'], src: '표준_테이블정의서.xlsx' }, [
        ['SO_NO', '수주번호', 'VARCHAR(18)', 'Y', 'PK', '자동 채번'], ['SO_TYPE', '수주형태', 'VARCHAR(4)', 'Y', '공통코드 S0001', ''], ['SO_DT', '수주일', 'DATETIME', 'Y', '', ''],
        ['SOLD_TO_PARTY', '주문처', 'VARCHAR(10)', 'Y', '→ B_BIZ_PARTNER.BP_CD', ''], ['SALES_GRP', '영업그룹', 'VARCHAR(4)', 'Y', '→ B_SALES_GRP.SALES_GRP', ''],
        ['CUR', '화폐', 'VARCHAR(3)', 'Y', '공통코드 B0004', ''], ['EXPORT_FLG', '수출여부', 'CHAR(1)', 'N', '', 'Y = 수출'], ['REMARK', '비고', 'NVARCHAR(100)', 'N', '', '']],
        [{ to: 'S_SO_DTL', dir: 'out', on: 'SO_NO', card: '1:N' }]),
      S_SO_DTL: T('S_SO_DTL', { name: '수주 상세', module: '영업', kind: '트랜잭션', desc: '수주 품목 한 줄(표준).', keys: ['SO_NO', 'SO_SEQ'], src: '표준_테이블정의서.xlsx' }, [
        ['SO_NO', '수주번호', 'VARCHAR(18)', 'Y', 'PK · → S_SO_HDR.SO_NO', ''], ['SO_SEQ', '수주순번', 'INT', 'Y', 'PK', ''], ['ITEM_CD', '품목', 'VARCHAR(18)', 'Y', '→ B_ITEM.ITEM_CD', ''],
        ['SO_QTY', '수주수량', 'NUMERIC(18,4)', 'Y', '', ''], ['DLVY_DT', '납기일', 'DATETIME', 'Y', '', ''], ['SO_PRC', '단가', 'NUMERIC(18,4)', 'N', '', ''], ['BONUS_QTY', '덤수량', 'NUMERIC(18,4)', 'N', '', '']],
        [{ to: 'S_SO_HDR', dir: 'in', on: 'SO_NO', card: 'N:1' }]),
      S_DN_DTL: T('S_DN_DTL', { name: '출하 상세', module: '영업', kind: '트랜잭션', desc: '출하 품목 한 줄.', keys: ['DN_NO', 'DN_SEQ'], src: '표준_테이블정의서.xlsx' }, [
        ['DN_NO', '출하번호', 'VARCHAR(18)', 'Y', 'PK', ''], ['DN_SEQ', '출하순번', 'INT', 'Y', 'PK', ''], ['SO_NO', '수주번호', 'VARCHAR(18)', 'N', '→ S_SO_DTL.SO_NO', ''], ['GI_QTY', '출고수량', 'NUMERIC(18,4)', 'Y', '', '']],
        [{ to: 'S_SO_DTL', dir: 'in', on: 'SO_NO · SO_SEQ', card: 'N:1' }]),
    };
    return { stores: {
      'demo|예시상사': { version: 1, tables, history: [{ id: 'hdemo1', at: '2026-12-08T10:20:00.000Z', file: '테이블정의서_영업.xlsx, 테이블정의서_공통.xlsx', src: '', n: { add: 3, chg: 0 }, tables: Object.keys(tables), changes: [] }] },
      'std:demo|예시상사': { version: 1, tables: std, history: [{ id: 'hdstd1', at: '2026-12-01T09:00:00.000Z', file: '표준_테이블정의서.xlsx', src: '', n: { add: 3, chg: 0 }, tables: Object.keys(std), changes: [] }] },
    } };
  }
})();
