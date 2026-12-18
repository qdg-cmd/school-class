/* Smart Teacher Studio — Standalone Mobile Web App (GitHub Pages Ready, Zero Secrets) */
(() => {
  const STORAGE_KEY = 'sts_mobile_cfg_v1';
  const SESSION_KEY = 'sts_mobile_session_v1';
  const CACHE_KEY = 'sts_mobile_cache_v1';
  const OAUTH_SCOPES = [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.readonly',
  ].join(' ');

  const ATT_DETAIL_HEADERS = [
    '날짜', '학번', '번호', '성명', '구분', '사유', '세부인정',
    '체험학습', '교시', '비고', '서류제출', '체험보고서', '수정시각', '상태',
  ];
  const CN_DETAIL_HEADERS = ['ID', '날짜', '학번', '성명', '분류', '내용', '후속조치', '수정시각', '상태'];
  const TODO_HEADERS = ['제목', '마감일', '완료여부', '연계학생', 'ID', '수정시각', '상태'];

  const TYPES = ['결석', '지각', '조퇴', '결과', '보류'];
  const REASONS = ['질병', '미인정', '기타', '출석인정'];
  const SUB_RECOGNITIONS = ['교외체험학습', '생리', '공문'];
  const DAY_PERIODS = ['조회', '1교시', '2교시', '3교시', '4교시', '5교시', '6교시', '7교시', '종례'];
  const DEFAULT_TIMES = {
    조회: ['08:30', '08:40'],
    '1교시': ['08:40', '09:30'],
    '2교시': ['09:40', '10:30'],
    '3교시': ['10:40', '11:30'],
    '4교시': ['11:40', '12:30'],
    '5교시': ['13:40', '14:30'],
    '6교시': ['14:40', '15:30'],
    '7교시': ['15:40', '16:30'],
    종례: ['16:30', '16:40'],
  };
  const DEFAULT_SMS_TEMPLATES = {
    parent: '안녕하세요. {학생이름} 학생이 등교하지 않아 연락드립니다. 회신 부탁드립니다.',
    student: '어디냐',
    earlyLeaveParent: '{학생이름} 학생 {사유} 조퇴하였습니다.',
    holdParent: '안녕하세요, {학생이름} 학생 출결 확인 부탁드립니다.',
    holdStudent: '어디냐',
    docMissingParent: '안녕하세요, {학생이름} 학생({날짜} {사유}) 결석 신고서 제출 부탁드립니다.',
    docMissingStudent: '결석 신고서 아직 안 들어왔다, 부모님께 바로 말씀드려.',
  };
  const AUTO_SMS_ITEMS = [
    { key: 'docMissingParent', studentKey: 'docMissingStudent', label: '자동·미제출' },
    { key: 'holdParent', studentKey: 'holdStudent', label: '자동·보류' },
    { key: 'earlyLeaveParent', studentKey: '', label: '자동·조퇴' },
    { key: 'parent', studentKey: 'student', label: '자동·출결안내' },
  ];
  const QUICK_ATT_PRESETS = [
    { id: 'sick_late', label: '질병지각', cls: 'q-amber', build: () => ({ type: '지각', reason: '질병', recognitionSubType: '', period: autoPeriodForNow('지각', DAY_PERIODS), note: '몸살', reportSubmitted: false, expReportSubmitted: false }) },
    { id: 'unexc_late', label: '미인정지각', cls: 'q-orange', build: () => ({ type: '지각', reason: '미인정', recognitionSubType: '', period: autoPeriodForNow('지각', DAY_PERIODS), note: '태만', reportSubmitted: false, expReportSubmitted: false }) },
    { id: 'sick_abs', label: '질병결석', cls: 'q-rose', build: () => ({ type: '결석', reason: '질병', recognitionSubType: '', period: defaultPeriodForType('결석', DAY_PERIODS), note: '몸살', reportSubmitted: false, expReportSubmitted: false }) },
    { id: 'rec_abs', label: '인정결석', cls: 'q-sky', build: () => ({ type: '결석', reason: '출석인정', recognitionSubType: '교외체험학습', period: defaultPeriodForType('결석', DAY_PERIODS), note: '교외체험', reportSubmitted: false, expReportSubmitted: false }) },
    { id: 'hold', label: '보류', cls: 'q-slate', build: () => ({ type: '보류', reason: '보류', recognitionSubType: '', period: defaultPeriodForType('보류', DAY_PERIODS), note: '', reportSubmitted: false, expReportSubmitted: false }) },
  ];
  const NOTE_BADGES = ['몸살', '감기', '두통', '태만', '체대입시', '생리통', '교외체험'];
  const AUTO_BADGE_BY_SUBTYPE = { 생리: '생리통', 교외체험학습: '교외체험' };
  const AUTO_BADGE_BY_REASON = { 질병: '몸살', 미인정: '태만' };
  const CN_CATS = ['일반상담', '학업·진로', '교우·생활', '학부모통화', '출결상담'];

  function hhmmToMin(s) {
    const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function normalizePeriodTimesMap(raw) {
    const out = {};
    for (const lbl of DAY_PERIODS) {
      const def = DEFAULT_TIMES[lbl];
      const v = raw && raw[lbl];
      if (Array.isArray(v) && v.length >= 2 && hhmmToMin(v[0]) !== null && hhmmToMin(v[1]) !== null) {
        out[lbl] = [String(v[0]), String(v[1])];
      } else if (v && typeof v === 'object' && hhmmToMin(v.start) !== null && hhmmToMin(v.end) !== null) {
        out[lbl] = [String(v.start), String(v.end)];
      } else {
        out[lbl] = [def[0], def[1]];
      }
    }
    return out;
  }

  function getActivePeriodTimes() {
    if (S?.cfg?.customPeriodTimes) return normalizePeriodTimesMap(S.cfg.customPeriodTimes);
    if (S?.sheetPeriodTimes) return normalizePeriodTimesMap(S.sheetPeriodTimes);
    return normalizePeriodTimesMap(DEFAULT_TIMES);
  }

  function getActiveSmsTemplates() {
    return {
      ...DEFAULT_SMS_TEMPLATES,
      ...(S?.sheetSmsTemplates || {}),
      ...(S?.cfg?.customSmsTemplates || {}),
    };
  }

  function renderSmsTemplate(tpl, ctx = {}) {
    return String(tpl || '')
      .replace(/\{학생이름\}/g, ctx.name || '')
      .replace(/\{날짜\}/g, ctx.date || '')
      .replace(/\{구분\}/g, ctx.type || '')
      .replace(/\{사유\}/g, ctx.reason || '')
      .replace(/\{교시\}/g, ctx.period || '');
  }

  function buildSmsHref(phone, body) {
    const clean = String(phone || '').replace(/[^\d+]/g, '');
    if (!clean) return '#';
    const sep = isIosBrowser ? '&' : '?';
    return `sms:${clean}${sep}body=${encodeURIComponent(String(body || ''))}`;
  }

  function buildGroupSmsHref(phones, body) {
    const cleanList = Array.from(new Set(
      (phones || []).map((p) => String(p || '').replace(/[^\d+]/g, '')).filter((p) => p.length >= 7)
    ));
    if (!cleanList.length) return '#';
    const sep = isIosBrowser ? '&' : '?';
    return `sms:${cleanList.join(',')}${sep}body=${encodeURIComponent(String(body || ''))}`;
  }

  function mergeCustomSmsLists(localList, remoteList) {
    const byId = {};
    const apply = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || '').trim();
        if (!id) continue;
        const norm = {
          id,
          title: String(item.title || '').trim(),
          target: String(item.target || 'parent').trim() || 'parent',
          body: String(item.body || ''),
          updatedAt: String(item.updatedAt || '1970-01-01T00:00:00Z'),
          status: String(item.status || 'active').toLowerCase() === 'deleted' ? 'deleted' : 'active',
        };
        const prev = byId[id];
        if (!prev || parseTsEpoch(norm.updatedAt) >= parseTsEpoch(prev.updatedAt)) {
          byId[id] = norm;
        }
      }
    };
    apply(localList);
    apply(remoteList);
    return Object.values(byId).sort((a, b) => parseTsEpoch(b.updatedAt) - parseTsEpoch(a.updatedAt));
  }

  function getActiveCustomSmsList() {
    return (S.customSmsList || []).filter((x) => x && x.status !== 'deleted');
  }

  function defaultPeriodForType(type, list = DAY_PERIODS) {
    if (type === '결석' || type === '보류') return `${list[0]}~${list[list.length - 1]}`;
    if (type === '지각') return list[0];
    if (type === '조퇴') return list[list.length - 1];
    return '';
  }

  function autoPeriodForNow(type, list = DAY_PERIODS, now = new Date()) {
    if (type === '결석' || type === '보류') return `${list[0]}~${list[list.length - 1]}`;
    if (type !== '지각' && type !== '조퇴') return '';
    const times = getActivePeriodTimes();
    const hMin = now.getHours() * 60 + now.getMinutes();
    const mapped = list
      .map((lbl, idx) => {
        const pair = times[lbl] || DEFAULT_TIMES[lbl];
        const s = hhmmToMin(pair?.[0]);
        const e = hhmmToMin(pair?.[1]);
        return s !== null && e !== null ? { idx, lbl, s, e } : null;
      })
      .filter(Boolean);
    let inside = -1;
    let prev = null;
    let next = null;
    for (const m of mapped) {
      if (m.s <= hMin && hMin < m.e) { inside = m.idx; break; }
      if (m.e <= hMin) prev = m;
      if (m.s > hMin && !next) next = m;
    }
    if (type === '지각') {
      const idx = inside !== -1 ? inside : (prev ? prev.idx : 1);
      return idx <= 0 ? list[0] : `${list[0]}~${list[idx]}`;
    }
    const idx = inside !== -1 ? inside : (next ? next.idx : Math.max(1, list.length - 4));
    return idx >= list.length - 1 ? list[list.length - 1] : `${list[idx]}~${list[list.length - 1]}`;
  }

  function parsePeriodIndices(periodStr, type, list = DAY_PERIODS) {
    if (type === '결석') return list.map((_, i) => i);
    if (!['지각', '조퇴', '결과'].includes(type) || !periodStr) return [];
    const raw = String(periodStr).trim();
    if (type === '결과') {
      const set = new Set();
      raw.split(',').map((x) => x.trim()).filter(Boolean).forEach((part) => {
        if (part.includes('~')) {
          const [a, b] = part.split('~').map((x) => x.trim());
          const ia = list.indexOf(a);
          const ib = list.indexOf(b);
          if (ia !== -1 && ib !== -1) {
            for (let k = Math.min(ia, ib); k <= Math.max(ia, ib); k++) set.add(k);
          }
        } else {
          const idx = list.indexOf(part);
          if (idx !== -1) set.add(idx);
        }
      });
      return Array.from(set).sort((a, b) => a - b);
    }
    if (raw.includes('~')) {
      const [a, b] = raw.split('~').map((x) => x.trim());
      const ia = list.indexOf(a);
      const ib = list.indexOf(b);
      if (ia !== -1 && ib !== -1) {
        const lo = Math.min(ia, ib);
        const hi = Math.max(ia, ib);
        return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
      }
      if (type === '지각' && ib !== -1) return Array.from({ length: ib + 1 }, (_, k) => k);
      if (type === '조퇴' && ia !== -1) return Array.from({ length: list.length - ia }, (_, k) => ia + k);
    }
    const idx = list.indexOf(raw);
    if (idx === -1) return [];
    if (type === '지각') return Array.from({ length: idx + 1 }, (_, k) => k);
    if (type === '조퇴') return Array.from({ length: list.length - idx }, (_, k) => idx + k);
    return [idx];
  }

  function togglePeriodSelection(idx, type, list = DAY_PERIODS, currentStr = '') {
    if (type === '결석') return `${list[0]}~${list[list.length - 1]}`;
    if (type === '지각') return idx <= 0 ? list[0] : `${list[0]}~${list[idx]}`;
    if (type === '조퇴') return idx >= list.length - 1 ? list[list.length - 1] : `${list[idx]}~${list[list.length - 1]}`;
    if (type === '결과') {
      const set = new Set(parsePeriodIndices(currentStr, '결과', list));
      if (set.has(idx)) set.delete(idx);
      else set.add(idx);
      return Array.from(set).sort((a, b) => a - b).map((i) => list[i]).filter(Boolean).join(', ');
    }
    return list[idx] || list[0];
  }

  const root = document.getElementById('mobile-root');
  const modalRoot = document.getElementById('mobile-modal-root');
  const toastRoot = document.getElementById('mobile-toast-root');

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const pad2 = (n) => String(n).padStart(2, '0');
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const shiftDate = (iso, deltaDays) => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const formatDateDay = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T00:00:00`);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return `${iso} (${days[d.getDay()]})`;
  };
  const utcNowIso = () => new Date().toISOString().slice(0, 19) + 'Z';

  const LUNAR_TABLE = {
    2025: { seollal: '2025-01-29', buddha: '2025-05-05', chuseok: '2025-10-06' },
    2026: { seollal: '2026-02-17', buddha: '2026-05-24', chuseok: '2026-09-25' },
    2027: { seollal: '2027-02-07', buddha: '2027-05-13', chuseok: '2027-09-15' },
    2028: { seollal: '2028-01-27', buddha: '2028-05-02', chuseok: '2028-10-03' },
    2029: { seollal: '2029-02-13', buddha: '2029-05-20', chuseok: '2029-09-22' },
    2030: { seollal: '2030-02-03', buddha: '2030-05-09', chuseok: '2030-09-12' },
    2031: { seollal: '2031-01-23', buddha: '2031-05-28', chuseok: '2031-10-01' },
    2032: { seollal: '2032-02-11', buddha: '2032-05-16', chuseok: '2032-09-19' },
  };
  const EVENT_PREFIX_RE = /^(?:\[(?:학사|구글|대입|할일|공휴일)\]\s*)+/;
  const HOLIDAY_SYNONYMS = {
    '31절': '삼일절', 삼일절: '삼일절',
    석가탄신일: '부처님오신날', 부처님오신날: '부처님오신날',
    기독탄신일: '성탄절', 성탄절: '성탄절', 크리스마스: '성탄절', 크리스마스성탄절: '성탄절',
    신정: '신정', 새해첫날: '신정', '1월1일': '신정',
    노동절: '근로자의날', 근로자의날: '근로자의날',
    어린이날: '어린이날', 현충일: '현충일', 광복절: '광복절', 개천절: '개천절', 한글날: '한글날', 제헌절: '제헌절',
    설날: '설날', 설날연휴: '설날', 추석: '추석', 추석연휴: '추석',
  };
  function stripEventPrefix(title) {
    return String(title || '').trim().replace(EVENT_PREFIX_RE, '').trim();
  }
  function normalizeEventKey(title) {
    const norm = stripEventPrefix(title).replace(/[\s·.\-_()[\]!?:,'"]+/g, '').toLowerCase();
    if (!norm) return '';
    if (norm.includes('대체공휴일') || norm.includes('대체휴일')) return '대체공휴일';
    if (norm.includes('임시공휴일')) return '임시공휴일';
    return HOLIDAY_SYNONYMS[norm] || norm;
  }
  function getKrHolidaysMap(year) {
    const raw = {};
    const add = (d, name, sub = false, grp = '') => {
      if (!d) return;
      (raw[d] = raw[d] || []).push({ name, sub, grp });
    };
    add(`${year}-01-01`, '신정');
    add(`${year}-03-01`, '삼일절', true);
    add(`${year}-05-05`, '어린이날', true);
    add(`${year}-06-06`, '현충일');
    if (year >= 2026) add(`${year}-07-17`, '제헌절', true);
    add(`${year}-08-15`, '광복절', true);
    add(`${year}-10-03`, '개천절', true);
    add(`${year}-10-09`, '한글날', true);
    add(`${year}-12-25`, '성탄절', year >= 2023);
    if (year === 2026) add('2026-06-03', '제9회 전국동시지방선거');
    const l = LUNAR_TABLE[year] || {};
    if (l.seollal) {
      add(shiftDate(l.seollal, -1), '설날 연휴', true, 'seollal');
      add(l.seollal, '설날', true, 'seollal');
      add(shiftDate(l.seollal, 1), '설날 연휴', true, 'seollal');
    }
    if (l.buddha) add(l.buddha, '부처님오신날', true);
    if (l.chuseok) {
      add(shiftDate(l.chuseok, -1), '추석 연휴', true, 'chuseok');
      add(l.chuseok, '추석', true, 'chuseok');
      add(shiftDate(l.chuseok, 1), '추석 연휴', true, 'chuseok');
    }
    const out = {};
    Object.keys(raw).forEach((d) => { out[d] = { date: d, name: raw[d].map((x) => x.name).join(' · ') }; });
    const addSub = (base, name) => {
      let cur = shiftDate(base, 1);
      for (let i = 0; i < 14; i++) {
        const dow = new Date(`${cur}T00:00:00`).getDay();
        if (dow !== 0 && dow !== 6 && !out[cur]) { out[cur] = { date: cur, name }; return; }
        cur = shiftDate(cur, 1);
      }
    };
    const handled = new Set();
    [['seollal', '설날'], ['chuseok', '추석']].forEach(([grp, lbl]) => {
      const ds = Object.keys(raw).filter((d) => raw[d].some((e) => e.grp === grp)).sort();
      if (ds.length && ds.some((d) => new Date(`${d}T00:00:00`).getDay() === 0 || raw[d].length > 1)) {
        ds.forEach((d) => handled.add(d));
        addSub(ds[ds.length - 1], `대체공휴일(${lbl})`);
      }
    });
    Object.keys(raw).sort().forEach((d) => {
      if (handled.has(d)) return;
      const dow = new Date(`${d}T00:00:00`).getDay();
      const elig = raw[d].filter((e) => e.sub && !e.grp);
      if (elig.length && (dow === 0 || dow === 6 || raw[d].length > 1)) {
        addSub(d, `대체공휴일(${elig.map((e) => e.name).join('·')})`);
      }
    });
    return out;
  }
  function dedupScheduleItems(items = []) {
    const best = new Map();
    const order = [];
    for (const item of items) {
      const d = String(item?.date || '').slice(0, 10);
      const rawTitle = String(item?.title || '').trim();
      if (!d || !rawTitle) continue;
      const key = `${d}|${normalizeEventKey(rawTitle) || rawTitle.toLowerCase()}`;
      const prio = Number(item.prio ?? 1);
      if (!best.has(key)) {
        best.set(key, { ...item, _prio: prio });
        order.push(key);
      } else if (prio > best.get(key)._prio) {
        best.set(key, { ...item, _prio: prio });
      }
    }
    return order.map((k) => {
      const o = { ...best.get(k) };
      delete o._prio;
      return o;
    });
  }

  let toastTimer = null;
  function showToast(msg, tone = 'info') {
    clearTimeout(toastTimer);
    const cls = tone === 'error' ? 'is-err' : tone === 'success' ? 'is-ok' : '';
    toastRoot.innerHTML = `<div class="m-toast ${cls}">${esc(msg)}</div>`;
    toastTimer = setTimeout(() => { toastRoot.innerHTML = ''; }, 2800);
  }

  function showUndoToast(msg, onUndo) {
    clearTimeout(toastTimer);
    toastRoot.innerHTML = `<div class="m-toast is-ok"><span class="m-toast-undo"><span>${esc(msg)}</span><button type="button" id="m-toast-undo-btn">실행 취소</button></span></div>`;
    const btn = toastRoot.querySelector('#m-toast-undo-btn');
    if (btn) btn.onclick = () => {
      clearTimeout(toastTimer);
      toastRoot.innerHTML = '';
      if (typeof onUndo === 'function') onUndo();
    };
    toastTimer = setTimeout(() => { toastRoot.innerHTML = ''; }, 3600);
  }

  function loadCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        clientId: String(raw.clientId || '').trim(),
        sheetId: String(raw.sheetId || '').trim(),
        sheetTitle: String(raw.sheetTitle || '').trim(),
        atptCode: String(raw.atptCode || '').trim(),
        schoolCode: String(raw.schoolCode || '').trim(),
        schoolName: String(raw.schoolName || '').trim(),
        loginHint: String(raw.loginHint || '').trim(),
        customPeriodTimes: raw.customPeriodTimes && typeof raw.customPeriodTimes === 'object' ? raw.customPeriodTimes : null,
        customSmsTemplates: raw.customSmsTemplates && typeof raw.customSmsTemplates === 'object' ? raw.customSmsTemplates : null,
        geminiApiKey: String(raw.geminiApiKey || '').trim(),
        todoNotifEnabled: Boolean(raw.todoNotifEnabled),
        todoNotifTime: String(raw.todoNotifTime || '08:30').trim() || '08:30',
        todoNotifTime2: String(raw.todoNotifTime2 || '').trim(),
        todoNotifScope: raw.todoNotifScope === 'due_today' ? 'due_today' : 'all',
        todoCalAlarmAuto: Boolean(raw.todoCalAlarmAuto),
        lastNotifSlotKey: String(raw.lastNotifSlotKey || ''),
      };
    } catch {
      return {
        clientId: '', sheetId: '', sheetTitle: '', atptCode: '', schoolCode: '', schoolName: '', loginHint: '',
        customPeriodTimes: null, customSmsTemplates: null, geminiApiKey: '',
        todoNotifEnabled: false, todoNotifTime: '08:30', todoNotifTime2: '', todoNotifScope: 'all', todoCalAlarmAuto: false, lastNotifSlotKey: '',
      };
    }
  }

  function saveCfg(cfg) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  }

  function loadSession() {
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}');
      return {
        accessToken: String(raw.accessToken || ''),
        tokenExpiresAt: Number(raw.tokenExpiresAt || 0),
        user: raw.user && typeof raw.user === 'object' ? raw.user : null,
      };
    } catch {
      return { accessToken: '', tokenExpiresAt: 0, user: null };
    }
  }

  function saveSession() {
    if (S.demoMode) return;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        accessToken: S.accessToken || '',
        tokenExpiresAt: S.tokenExpiresAt || 0,
        user: S.user || null,
      }));
      if (S.user?.email && S.cfg.loginHint !== S.user.email) {
        S.cfg.loginHint = S.user.email;
        saveCfg(S.cfg);
      }
    } catch {}
  }

  function clearSessionStorage() {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(CACHE_KEY);
    } catch {}
  }

  function loadDataCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function saveDataCache() {
    if (S.demoMode) return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        students: S.students,
        attMap: S.attMap,
        todos: S.todos,
        counseling: S.counseling,
        timetable: S.timetable,
        timetableBySem: S.timetableBySem,
        ttSemester: S.ttSemester,
        ttView: S.ttView,
        schoolEvents: S.schoolEvents,
        neisSchoolEvents: S.neisSchoolEvents,
        neisSchedSchoolKey: S.neisSchedSchoolKey,
        sheetPeriodTimes: S.sheetPeriodTimes,
        sheetSmsTemplates: S.sheetSmsTemplates,
        customSmsList: S.customSmsList,
        admissions: S.admissions,
        lessons: S.lessons,
        calendarEvents: S.calendarEvents,
        lastSyncAt: S.lastSyncAt,
        attQueue: S.attQueue,
        todoQueue: S.todoQueue,
        cnQueue: S.cnQueue,
        calQueue: S.calQueue,
        smsSyncPending: Boolean(S.smsSyncPending),
        syncStateByKey: S.syncStateByKey,
      }));
    } catch {}
  }

  function extractSheetId(val) {
    const s = String(val || '').trim();
    if (s.includes('/d/')) return s.split('/d/')[1].split('/')[0];
    return s;
  }

  const initialCfg = loadCfg();
  const qp = new URLSearchParams(window.location.search);
  const hp = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  let cfgChanged = false;
  const pickParam = (k1, k2) => (hp.get(k1) || qp.get(k2) || '').trim();
  const inCid = pickParam('c', 'clientId');
  const inSid = pickParam('s', 'sheetId');
  const inTitle = pickParam('t', 'sheetTitle');
  const inAtpt = pickParam('a', 'atptCode');
  const inSc = pickParam('sc', 'schoolCode');
  const inSn = pickParam('sn', 'schoolName');
  if (inCid) { initialCfg.clientId = inCid; cfgChanged = true; }
  if (inSid) { initialCfg.sheetId = extractSheetId(inSid); cfgChanged = true; }
  if (inTitle) { initialCfg.sheetTitle = inTitle; cfgChanged = true; }
  if (inAtpt) { initialCfg.atptCode = inAtpt; cfgChanged = true; }
  if (inSc) { initialCfg.schoolCode = inSc; cfgChanged = true; }
  if (inSn) { initialCfg.schoolName = inSn; cfgChanged = true; }
  if (cfgChanged) {
    saveCfg(initialCfg);
    try { window.history.replaceState({}, '', window.location.pathname); } catch {}
  }

  const savedSession = loadSession();
  const savedCache = loadDataCache();
  const hasValidToken = Boolean(savedSession.accessToken && Date.now() < savedSession.tokenExpiresAt - 60000);
  const isStandaloneDisplay = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true
  );
  const isIosBrowser = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const isAndroidBrowser = /android/i.test(navigator.userAgent || '');
  const isSamsungBrowser = /SamsungBrowser/i.test(navigator.userAgent || '');

  const S = {
    cfg: initialCfg,
    accessToken: hasValidToken ? savedSession.accessToken : '',
    tokenExpiresAt: hasValidToken ? savedSession.tokenExpiresAt : 0,
    user: savedSession.user,
    sessionExpired: Boolean(savedSession.user && !hasValidToken),
    sessionExpiringSoon: false,
    demoMode: false,
    busy: false,
    showSecrets: false,
    authError: '',
    lastSyncAt: String(savedCache.lastSyncAt || ''),
    activeTab: 'home', // home | attendance | todos | counseling | schedule | sync
    mealsToday: [],
    mealsLoadedDate: '',
    mealDate: (() => {
      const td = todayStr();
      const dow = new Date(`${td}T00:00:00`).getDay();
      return dow === 6 ? shiftDate(td, 2) : dow === 0 ? shiftDate(td, 1) : td;
    })(),
    mealViewMode: 'day', // day | week
    mealsCacheByDate: {},
    mealsWeekKey: '',
    mealsWeekStatus: '',
    mealStatus: '', // '' | 'loading' | 'ok' | 'empty' | 'error'
    schoolResults: [],
    schoolSearchQuery: '',
    schoolSearching: false,
    selectedDate: todayStr(),
    showCalendar: false,
    attFilter: 'all', // all | today | missing | hold
    attSearch: '',
    quickAttMode: false,
    todoFilter: 'pending', // pending | done | all
    todoEditId: '',
    cnSearch: '',
    cnStudentKey: '',
    cnPickerOpen: false,
    cnDraft: '',
    voiceListening: false,
    voiceStopping: false,
    voiceStatusMsg: '',
    voiceInterim: '',
    voiceDiagMsg: '',
    sheetPeriodTimes: savedCache.sheetPeriodTimes && typeof savedCache.sheetPeriodTimes === 'object' ? savedCache.sheetPeriodTimes : null,
    sheetSmsTemplates: savedCache.sheetSmsTemplates && typeof savedCache.sheetSmsTemplates === 'object' ? savedCache.sheetSmsTemplates : null,
    customSmsList: Array.isArray(savedCache.customSmsList) ? savedCache.customSmsList : [],
    neisSchoolEvents: Array.isArray(savedCache.neisSchoolEvents) ? savedCache.neisSchoolEvents : [],
    neisSchedSchoolKey: String(savedCache.neisSchedSchoolKey || ''),
    ttDay: (() => {
      const dow = new Date().getDay();
      return dow >= 1 && dow <= 5 ? ['일', '월', '화', '수', '목', '금', '토'][dow] : '월';
    })(),
    ttSemester: String(savedCache.ttSemester || '1'),
    ttView: String(savedCache.ttView || 'teacher'), // teacher | class | both
    schedView: 'calendar', // calendar | list
    schedMonth: todayStr().slice(0, 7),
    schedSelectedDate: '',
    tabHistory: [],
    lastBackPressAt: 0,
    driveSheets: [],
    students: Array.isArray(savedCache.students) ? savedCache.students : [],
    attMap: savedCache.attMap && typeof savedCache.attMap === 'object' ? savedCache.attMap : {},
    todos: Array.isArray(savedCache.todos) ? savedCache.todos : [],
    counseling: Array.isArray(savedCache.counseling) ? savedCache.counseling : [],
    timetable: savedCache.timetable && typeof savedCache.timetable === 'object' ? savedCache.timetable : {},
    timetableBySem: savedCache.timetableBySem && typeof savedCache.timetableBySem === 'object'
      ? { '1': savedCache.timetableBySem['1'] || {}, '2': savedCache.timetableBySem['2'] || {} }
      : { '1': {}, '2': {} },
    schoolEvents: Array.isArray(savedCache.schoolEvents) ? savedCache.schoolEvents : [],
    admissions: Array.isArray(savedCache.admissions) ? savedCache.admissions : [],
    lessons: Array.isArray(savedCache.lessons) ? savedCache.lessons : [],
    calendarEvents: Array.isArray(savedCache.calendarEvents) ? savedCache.calendarEvents : [],
    attQueue: Array.isArray(savedCache.attQueue) ? savedCache.attQueue : [],
    todoQueue: Array.isArray(savedCache.todoQueue) ? savedCache.todoQueue : [],
    cnQueue: Array.isArray(savedCache.cnQueue) ? savedCache.cnQueue : [],
    calQueue: Array.isArray(savedCache.calQueue) ? savedCache.calQueue : [],
    smsSyncPending: Boolean(savedCache.smsSyncPending),
    syncStateByKey: savedCache.syncStateByKey && typeof savedCache.syncStateByKey === 'object' ? savedCache.syncStateByKey : {},
    attSyncStatus: Array.isArray(savedCache.attQueue) && savedCache.attQueue.length > 0 ? 'pending' : 'idle', // idle | pending | syncing | synced | error
    attSyncError: '',
    attSyncLastAt: '',
    bgSyncStatus: ((savedCache.todoQueue?.length || 0) + (savedCache.cnQueue?.length || 0) + (savedCache.calQueue?.length || 0) + (savedCache.smsSyncPending ? 1 : 0)) > 0 ? 'pending' : 'idle',
    bgSyncError: '',
    bgSyncLabel: '',
    deferredInstallPrompt: null,
    isStandalone: isStandaloneDisplay,
    isIos: isIosBrowser,
  };

  function studentKeyOf(st) {
    return String(st?.studentId || st?.number || st?.name || '').trim();
  }

  function isDocRequired(rec) {
    if (!rec || rec.status === 'deleted' || rec.type === '보류') return false;
    if (rec.type === '결석' && (rec.reason === '질병' || rec.reason === '출석인정')) return true;
    if ((rec.type === '지각' || rec.type === '조퇴' || rec.type === '결과') && rec.reason === '출석인정') return true;
    return false;
  }

  // ==================== Google API Client ====================

  let gisTokenClient = null;
  const verifiedTabsBySheet = new Map();

  async function waitForGsi(maxMs = 3000) {
    const start = Date.now();
    while (!window.google?.accounts?.oauth2) {
      if (Date.now() - start > maxMs) return false;
      await new Promise((r) => setTimeout(r, 100));
    }
    return true;
  }

  async function ensureSignedIn(opts = {}) {
    const { interactive = true, forcePrompt = false } = opts;
    if (S.demoMode) return 'demo';
    if (!forcePrompt && S.accessToken && Date.now() < S.tokenExpiresAt - 45000) {
      S.sessionExpired = false;
      return S.accessToken;
    }
    if (!interactive) {
      S.sessionExpired = Boolean(S.user);
      throw new Error('구글 로그인 세션이 만료되었습니다. 상단 [세션 재연결] 버튼을 눌러주세요.');
    }
    if (!S.cfg.clientId) {
      throw new Error('먼저 [연동] 탭의 고급 설정에 Google OAuth Client ID를 입력하세요.');
    }
    const ready = await waitForGsi(3000);
    if (!ready) {
      throw new Error('Google 로그인 라이브러리(accounts.google.com)를 불러오지 못했습니다. 기관 방화벽 또는 네트워크 연결을 확인하세요.');
    }
    const hintEmail = (S.user?.email || S.cfg.loginHint || '').trim();
    return new Promise((resolve, reject) => {
      gisTokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: S.cfg.clientId,
        scope: OAUTH_SCOPES,
        hint: hintEmail || undefined,
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          S.authError = '';
          S.accessToken = resp.access_token;
          S.tokenExpiresAt = Date.now() + Number(resp.expires_in || 3500) * 1000;
          S.sessionExpired = false;
          saveSession();
          resolve(S.accessToken);
        },
        error_callback: (err) => {
          const etype = err?.type || '';
          if (etype === 'popup_failed_to_open') {
            reject(new Error('브라우저가 구글 로그인 팝업 창을 차단했습니다. 주소창 오른쪽 팝업 차단을 허용해 주세요.'));
          } else if (etype === 'popup_closed') {
            reject(new Error(`구글 로그인 팝업이 닫혔습니다. 창에 origin_mismatch 오류가 떴다면 Google Cloud Console → [승인된 자바스크립트 원본]에 ${window.location.origin} 을 추가하세요.`));
          } else {
            reject(new Error(err?.message || `구글 로그인에 실패했습니다 (${etype || '인증 취소'}).`));
          }
        },
      });
      const reqOpts = { prompt: !forcePrompt && hintEmail ? '' : 'consent' };
      if (hintEmail) reqOpts.hint = hintEmail;
      gisTokenClient.requestAccessToken(reqOpts);
    });
  }

  async function gFetch(url, opts = {}) {
    const { interactive = true, ...fetchOpts } = opts;
    const token = await ensureSignedIn({ interactive });
    const res = await fetch(url, {
      ...fetchOpts,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(fetchOpts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(fetchOpts.headers || {}),
      },
    });
    if (res.status === 401) {
      S.accessToken = '';
      S.tokenExpiresAt = 0;
      S.sessionExpired = Boolean(S.user);
      saveSession();
      throw new Error('구글 로그인 세션이 만료되었습니다. [세션 재연결]을 눌러 다시 동기화하세요.');
    }
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch {}
    if (!res.ok) {
      const msg = json?.error?.message || `Google API 오류 (${res.status})`;
      throw new Error(msg);
    }
    return json;
  }

  async function fetchUserInfo() {
    S.user = await gFetch('https://www.googleapis.com/oauth2/v2/userinfo');
    saveSession();
  }

  async function fetchDriveSpreadsheets() {
    const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
    const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
    const data = await gFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=30&fields=${fields}`);
    S.driveSheets = data.files || [];
    if (!S.cfg.sheetId && S.driveSheets.length > 0) {
      const auto = S.driveSheets.find((f) => f.name.includes('통합') || f.name.includes('스마트교무실')) || S.driveSheets[0];
      S.cfg.sheetId = auto.id;
      S.cfg.sheetTitle = auto.name;
      saveCfg(S.cfg);
    }
  }

  async function ensureSheetTabs(sid, neededTabs, opts = {}) {
    const { interactive = true } = opts;
    const cachedSet = verifiedTabsBySheet.get(sid);
    if (cachedSet && neededTabs.every((t) => cachedSet.has(t))) {
      return cachedSet;
    }
    const meta = await gFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sid)}?fields=properties.title,sheets.properties.title`,
      { interactive }
    );
    if (meta?.properties?.title && !S.cfg.sheetTitle) {
      S.cfg.sheetTitle = meta.properties.title;
      saveCfg(S.cfg);
    }
    const existing = new Set((meta.sheets || []).map((sh) => sh.properties?.title || ''));
    const missing = neededTabs.filter((t) => !existing.has(t));
    if (missing.length > 0) {
      await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sid)}:batchUpdate`, {
        method: 'POST',
        interactive,
        body: JSON.stringify({ requests: missing.map((t) => ({ addSheet: { properties: { title: t } } })) }),
      });
      missing.forEach((t) => existing.add(t));
    }
    verifiedTabsBySheet.set(sid, existing);
    return existing;
  }

  async function readSheetValues(sid, rangeA1, opts = {}) {
    try {
      const data = await gFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sid)}/values/${encodeURIComponent(rangeA1)}`,
        opts
      );
      return data.values || [];
    } catch (err) {
      if (String(err?.message || '').includes('세션이 만료')) throw err;
      return [];
    }
  }

  async function writeSheetValues(sid, tabName, rows, opts = {}) {
    const clr = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sid)}/values/${encodeURIComponent(`${tabName}!A1:Z3000`)}:clear`;
    await gFetch(clr, { method: 'POST', body: '{}', ...opts });
    if (!rows.length) return;
    const upd = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sid)}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=RAW`;
    await gFetch(upd, { method: 'PUT', body: JSON.stringify({ values: rows }), ...opts });
  }

  function parseTsEpoch(ts) {
    const s = String(ts || '').trim();
    if (!s) return 0;
    const norm = s.includes(' ') && !s.includes('T') ? s.replace(' ', 'T') : s;
    const ms = Date.parse(norm);
    return Number.isNaN(ms) ? 0 : ms;
  }

  // ==================== Parsing & Merging (Parity with PC Python) ====================

  function parseStudentsFromAttendanceTab(rows) {
    const list = [];
    rows.forEach((r, idx) => {
      if (idx === 0 && (r[0] === '학번' || r[1] === '번호' || r[2] === '성명')) return;
      const sid = String(r[0] || '').trim();
      const num = String(r[1] || '').trim();
      const name = String(r[2] || '').trim();
      if (!name && !sid) return;
      list.push({
        studentId: sid || num || String(idx),
        number: Number(num) || idx,
        name: name || sid,
        studentPhone: String(r[4] || '').trim(),
        parentPhone: String(r[5] || '').trim(),
      });
    });
    return list;
  }

  function parseAttDetailRows(rows) {
    const map = {};
    rows.forEach((r, idx) => {
      if (idx === 0 && (r[0] === '날짜' || r[0] === 'date')) return;
      const v = Array.from({ length: 14 }, (_, i) => String(r[i] || '').trim());
      const [date, sid, num, name, type, reason, sub, exp, period, note, rep, expRep, updatedAt, status] = v;
      if (!date) return;
      const stKey = sid || num || name;
      if (!stKey) return;
      const key = `${stKey}|${date}`;
      const rec = {
        date,
        studentId: sid,
        number: num,
        name,
        type: type || '결석',
        reason: reason || (type === '보류' ? '보류' : '질병'),
        recognitionSubType: sub,
        isExperiential: exp.toUpperCase() === 'Y' || sub === '교외체험학습',
        period,
        note,
        reportSubmitted: rep.toUpperCase() === 'Y',
        expReportSubmitted: expRep.toUpperCase() === 'Y',
        updatedAt: updatedAt || '1970-01-01T00:00:00Z',
        status: status.toLowerCase() === 'deleted' ? 'deleted' : 'active',
      };
      if (!map[key] || parseTsEpoch(rec.updatedAt) >= parseTsEpoch(map[key].updatedAt)) {
        map[key] = rec;
      }
    });
    return map;
  }

  function buildAttDetailRows(attMap) {
    const rows = [ATT_DETAIL_HEADERS];
    const items = Object.values(attMap).sort((a, b) => (a.date || '').localeCompare(b.date || '') || String(a.studentId || '').localeCompare(String(b.studentId || '')));
    for (const r of items) {
      rows.push([
        r.date || '',
        r.studentId || '',
        String(r.number || ''),
        r.name || '',
        r.status === 'deleted' ? '' : (r.type || ''),
        r.status === 'deleted' ? '' : (r.reason || ''),
        r.status === 'deleted' ? '' : (r.recognitionSubType || ''),
        r.status === 'deleted' ? '' : (r.isExperiential ? 'Y' : ''),
        r.status === 'deleted' ? '' : (r.period || ''),
        r.status === 'deleted' ? '' : (r.note || ''),
        r.status === 'deleted' ? '' : (r.reportSubmitted ? 'Y' : ''),
        r.status === 'deleted' ? '' : (r.expReportSubmitted ? 'Y' : ''),
        r.updatedAt || utcNowIso(),
        r.status || 'active',
      ]);
    }
    return rows;
  }

  function buildAttSummaryRows(students, attMap) {
    const rows = [['학번', '번호', '성명', '출결요약', '학생연락처', '보호자연락처']];
    for (const st of students) {
      const k = studentKeyOf(st);
      const recs = Object.values(attMap)
        .filter((r) => r.status !== 'deleted' && (r.studentId === st.studentId || `${r.studentId || r.number || r.name}` === k || r.name === st.name))
        .sort((a, b) => a.date.localeCompare(b.date));
      const summary = recs.map((r) => `${r.date} ${r.type}(${r.reason})`).join('; ');
      rows.push([st.studentId, String(st.number), st.name, summary, st.studentPhone || '', st.parentPhone || '']);
    }
    return rows;
  }

  function parseTodoRows(rows) {
    const byId = {};
    rows.forEach((r, idx) => {
      if (idx === 0 && (r[0] === '제목' || r[0] === 'title')) return;
      const v = Array.from({ length: 7 }, (_, i) => String(r[i] || '').trim());
      const [title, dueDate, doneLbl, studentName, rawId, updatedAt, status] = v;
      if (!title && !rawId) return;
      const id = rawId || `m_td_${idx}_${title.slice(0, 8)}`;
      const item = {
        id,
        title,
        dueDate,
        completed: doneLbl === '완료' || doneLbl.toUpperCase() === 'Y' || doneLbl.toLowerCase() === 'true',
        studentName,
        updatedAt: updatedAt || '1970-01-01T00:00:00Z',
        status: status.toLowerCase() === 'deleted' ? 'deleted' : 'active',
      };
      if (!byId[id] || parseTsEpoch(item.updatedAt) >= parseTsEpoch(byId[id].updatedAt)) byId[id] = item;
    });
    return Object.values(byId);
  }

  function buildTodoRows(todos) {
    const rows = [TODO_HEADERS];
    for (const td of todos) {
      rows.push([
        td.status === 'deleted' ? '' : (td.title || ''),
        td.status === 'deleted' ? '' : (td.dueDate || ''),
        td.status === 'deleted' ? '' : (td.completed ? '완료' : '진행중'),
        td.status === 'deleted' ? '' : (td.studentName || ''),
        td.id || '',
        td.updatedAt || utcNowIso(),
        td.status || 'active',
      ]);
    }
    return rows;
  }

  function parseCounselingRows(rows) {
    const byId = {};
    rows.forEach((r, idx) => {
      if (idx === 0 && (r[0] === 'ID' || r[0] === 'id')) return;
      const v = Array.from({ length: 9 }, (_, i) => String(r[i] || '').trim());
      const [id, date, sid, name, category, content, followUp, updatedAt, status] = v;
      if (!id && !content) return;
      const rid = id || `cn_m_${idx}`;
      const item = {
        id: rid,
        date: date || todayStr(),
        studentId: sid,
        name,
        category: category || '일반상담',
        content,
        followUp,
        updatedAt: updatedAt || '1970-01-01T00:00:00Z',
        status: status.toLowerCase() === 'deleted' ? 'deleted' : 'active',
      };
      if (!byId[rid] || parseTsEpoch(item.updatedAt) >= parseTsEpoch(byId[rid].updatedAt)) byId[rid] = item;
    });
    return Object.values(byId).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  function buildCounselingDetailRows(list) {
    const rows = [CN_DETAIL_HEADERS];
    for (const c of list) {
      rows.push([
        c.id,
        c.status === 'deleted' ? '' : c.date,
        c.status === 'deleted' ? '' : c.studentId,
        c.status === 'deleted' ? '' : c.name,
        c.status === 'deleted' ? '' : c.category,
        c.status === 'deleted' ? '' : c.content,
        c.status === 'deleted' ? '' : (c.followUp || ''),
        c.updatedAt || utcNowIso(),
        c.status || 'active',
      ]);
    }
    return rows;
  }

  function buildCounselingSummaryRows(students, list) {
    const rows = [['학번', '성명', '상담누가(C열)', '학생연락처', '보호자연락처']];
    for (const st of students) {
      const recs = list.filter((c) => c.status !== 'deleted' && (c.studentId === st.studentId || c.name === st.name));
      const str = recs.map((r) => `[${r.date} ${r.category}] ${r.content}`).join(' / ');
      rows.push([st.studentId, st.name, str, st.studentPhone || '', st.parentPhone || '']);
    }
    return rows;
  }

  function normTimetableKey(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/^([월화수목금])[\-_](\d+)$/);
    return m ? `${m[1]}-${m[2]}` : s;
  }

  function getTimetableCell(semKey, day, period) {
    const semMap = (S.timetableBySem && S.timetableBySem[semKey]) || {};
    const kDash = `${day}-${period}`;
    const kUnder = `${day}_${period}`;
    return semMap[kDash] || semMap[kUnder] || (semKey === S.ttSemester ? (S.timetable[kDash] || S.timetable[kUnder]) : null) || { teacher: '', classSubj: '' };
  }

  function parseTimetableRows(rows) {
    const bySem = { '1': {}, '2': {} };
    let activeSem = '';
    const schoolEvents = [];
    rows.forEach((r, idx) => {
      if (idx === 0 && r[0] === '요일_교시') return;
      const k = String(r[0] || '').trim();
      if (!k) return;
      if (k === '__학교__') {
        const parts = String(r[1] || '').split('|');
        const atpt = (parts[0] || '').trim();
        const sc = (parts[1] || '').trim();
        const sn = String(r[2] || '').trim();
        if (atpt && sc) {
          S.cfg.atptCode = atpt;
          S.cfg.schoolCode = sc;
          if (sn) S.cfg.schoolName = sn;
          saveCfg(S.cfg);
        }
        return;
      }
      if (k === '__활성학기__') {
        const val = String(r[1] || '').trim();
        if (val === '1' || val === '2') activeSem = val;
        return;
      }
      if (k === '__학사__') {
        const rawD = String(r[1] || '').trim();
        const title = String(r[2] || '').trim();
        if (rawD && title) {
          const parts = rawD.split('~');
          const dStart = (parts[0] || '').trim().slice(0, 10);
          const dEnd = ((parts[1] || parts[0]) || '').trim().slice(0, 10);
          if (dStart) {
            schoolEvents.push({
              date: dStart,
              endDate: dEnd >= dStart ? dEnd : dStart,
              title,
              source: String(r[3] || 'neis').trim(),
            });
          }
        }
        return;
      }
      if (k === '__교시시각__') {
        try {
          const parsed = JSON.parse(String(r[1] || '{}'));
          if (parsed && typeof parsed === 'object') S.sheetPeriodTimes = parsed;
        } catch {}
        return;
      }
      if (k === '__문자템플릿__') {
        try {
          const parsed = JSON.parse(String(r[1] || '{}'));
          if (parsed && typeof parsed === 'object') S.sheetSmsTemplates = parsed;
        } catch {}
        return;
      }
      if (k === '__사용자문자__') {
        try {
          const parsed = JSON.parse(String(r[1] || '[]'));
          if (Array.isArray(parsed)) {
            S.customSmsList = mergeCustomSmsLists(S.customSmsList, parsed);
          }
        } catch {}
        return;
      }
      const sem = String(r[3] || '').trim() === '2' ? '2' : (String(r[3] || '').trim() === '1' ? '1' : '1');
      const nk = normTimetableKey(k);
      bySem[sem][nk] = { teacher: String(r[1] || '').trim(), classSubj: String(r[2] || '').trim() };
    });
    if (!activeSem) {
      activeSem = Object.keys(bySem['2']).length > 0 && Object.keys(bySem['1']).length === 0 ? '2' : (S.ttSemester || '1');
    }
    return { bySem, activeSem, schoolEvents };
  }

  // ==================== Full Refresh / Read-Before-Write Sync ====================

  async function syncAllFromGoogle(silent = false, interactive = !silent) {
    if (S.demoMode) {
      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      if (!silent) showToast('체험 모드 데이터가 갱신되었습니다.', 'success');
      render();
      return;
    }
    if (!S.cfg.sheetId) {
      if (!silent) {
        showToast('먼저 [연동] 탭에서 통합 구글 시트를 선택하세요.', 'error');
        S.activeTab = 'sync';
        render();
      }
      return;
    }
    S.busy = true;
    render();
    try {
      const sid = S.cfg.sheetId;
      const gOpts = { interactive };
      await ensureSheetTabs(sid, ['출결기록', '출결상세', '상담일지', '상담상세', '할일관리', '시간표'], gOpts);
      const [attRows, detRows, tdRows, cnRows, ttRows, admRows, lesRows] = await Promise.all([
        readSheetValues(sid, '출결기록!A1:F300', gOpts),
        readSheetValues(sid, '출결상세!A1:N3000', gOpts),
        readSheetValues(sid, '할일관리!A1:G1500', gOpts),
        readSheetValues(sid, '상담상세!A1:I2000', gOpts),
        readSheetValues(sid, '시간표!A1:D300', gOpts),
        readSheetValues(sid, '대입관리!A1:D300', gOpts),
        readSheetValues(sid, '수업자료실!A1:C300', gOpts),
      ]);

      S.students = parseStudentsFromAttendanceTab(attRows);
      const remoteAttMap = parseAttDetailRows(detRows);
      // Preserve any queued/unsynced local attendance mutations over older remote rows
      const queuedKeys = new Set(S.attQueue.map((q) => q.key));
      for (const [k, v] of Object.entries(S.attMap)) {
        if (queuedKeys.has(k) && (!remoteAttMap[k] || parseTsEpoch(v.updatedAt) >= parseTsEpoch(remoteAttMap[k].updatedAt))) {
          remoteAttMap[k] = v;
        }
      }
      S.attMap = remoteAttMap;
      // Mark all non-queued active records as synced
      const nextSyncStates = {};
      for (const [k, v] of Object.entries(S.attMap)) {
        if (queuedKeys.has(k)) {
          nextSyncStates[k] = S.syncStateByKey[k] || 'pending';
        } else if (v.status !== 'deleted') {
          nextSyncStates[k] = 'synced';
        }
      }
      S.syncStateByKey = nextSyncStates;

      S.todos = parseTodoRows(tdRows);
      for (const q of S.todoQueue) applyTodoOpToList(S.todos, q);
      S.counseling = parseCounselingRows(cnRows);
      for (const q of S.cnQueue) applyCounselingOpToList(S.counseling, q);
      S.counseling.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      const parsedTt = parseTimetableRows(ttRows);
      S.timetableBySem = parsedTt.bySem;
      S.ttSemester = parsedTt.activeSem || S.ttSemester || '1';
      S.timetable = parsedTt.bySem[S.ttSemester] || {};
      S.schoolEvents = parsedTt.schoolEvents || [];
      S.admissions = admRows.slice(1).filter((r) => r.length >= 3);
      S.lessons = lesRows.slice(1).filter((r) => r.length >= 2);
      fetchTodayMeals(true);
      fetchNeisSchoolSchedule();

      // Google Calendar upcoming events
      try {
        const tMin = new Date(Date.now() - 3 * 86400000).toISOString();
        const tMax = new Date(Date.now() + 90 * 86400000).toISOString();
        const calData = await gFetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(tMin)}&timeMax=${encodeURIComponent(tMax)}&singleEvents=true&orderBy=startTime&maxResults=40`,
          gOpts
        );
        S.calendarEvents = (calData.items || []).map((ev) => ({
          id: ev.id,
          title: ev.summary || '(제목 없음)',
          date: (ev.start?.date || ev.start?.dateTime || '').slice(0, 10),
          time: ev.start?.dateTime ? ev.start.dateTime.slice(11, 16) : '종일',
        }));
      } catch {
        S.calendarEvents = [];
      }
      for (const q of S.calQueue) {
        if (q.op === 'add' && !S.calendarEvents.some((e) => e.id === q.tempId)) {
          S.calendarEvents.unshift({ id: q.tempId, title: q.title, date: q.date, time: '종일' });
        } else if (q.op === 'delete') {
          S.calendarEvents = S.calendarEvents.filter((e) => e.id !== q.id);
        }
      }

      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      if (S.attQueue.length === 0) S.attSyncStatus = 'synced';
      if (getPendingNonAttCount() === 0) S.bgSyncStatus = 'synced';
      S.attSyncLastAt = S.lastSyncAt;
      saveDataCache();
      if (!silent) showToast(`구글 시트 동기화 완료 (학생 ${S.students.length}명)`, 'success');
      if (S.attQueue.length > 0) scheduleAttendanceFlush(300);
      if (getPendingNonAttCount() > 0) scheduleBgFlush(350);
    } catch (err) {
      if (!silent) showToast(err.message, 'error');
    } finally {
      S.busy = false;
      render();
    }
  }

  async function syncCustomSmsToSheet(opts = {}) {
    saveDataCache();
    if (S.demoMode || !S.cfg.sheetId || !S.user) {
      return { synced: false, localOnly: true };
    }
    const gOpts = { interactive: opts.interactive !== false };
    try {
      const sid = S.cfg.sheetId;
      await ensureSheetTabs(sid, ['시간표'], gOpts);
      const rawRows = await readSheetValues(sid, '시간표!A1:D300', gOpts);
      const rows = Array.isArray(rawRows) && rawRows.length > 0
        ? rawRows.map((r) => [...r])
        : [['요일_교시', '내 시간표', '학급 시간표', '학기']];
      let foundIdx = -1;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i]?.[0] || '').trim() === '__사용자문자__') {
          foundIdx = i;
          try {
            const remoteList = JSON.parse(String(rows[i]?.[1] || '[]'));
            if (Array.isArray(remoteList)) {
              S.customSmsList = mergeCustomSmsLists(S.customSmsList, remoteList);
            }
          } catch {}
          break;
        }
      }
      const nextRow = ['__사용자문자__', JSON.stringify(S.customSmsList), '', ''];
      if (foundIdx >= 0) rows[foundIdx] = nextRow;
      else rows.push(nextRow);
      await writeSheetValues(sid, '시간표', rows, gOpts);
      saveDataCache();
      return { synced: true };
    } catch (err) {
      return { synced: false, error: err?.message || '시트 동기화 실패' };
    }
  }

  let attFlushTimer = null;
  let attFlushRunning = false;
  let attFlushRequestedAgain = false;

  function applyAttendanceRecordToMap(targetMap, student, date, patchOrDelete, nowTs) {
    const stKey = studentKeyOf(student);
    const key = `${stKey}|${date}`;
    if (patchOrDelete === 'delete') {
      targetMap[key] = {
        ...(targetMap[key] || {}),
        date,
        studentId: student.studentId,
        number: String(student.number),
        name: student.name,
        updatedAt: nowTs,
        status: 'deleted',
      };
    } else {
      targetMap[key] = {
        date,
        studentId: student.studentId,
        number: String(student.number),
        name: student.name,
        type: patchOrDelete.type,
        reason: patchOrDelete.type === '보류' ? '보류' : patchOrDelete.reason,
        recognitionSubType: patchOrDelete.reason === '출석인정' ? (patchOrDelete.recognitionSubType || '') : '',
        isExperiential: patchOrDelete.reason === '출석인정' && patchOrDelete.recognitionSubType === '교외체험학습',
        period: patchOrDelete.period || '',
        note: (patchOrDelete.note || '').replace(/\n/g, ' ').trim(),
        reportSubmitted: Boolean(patchOrDelete.reportSubmitted),
        expReportSubmitted: Boolean(patchOrDelete.expReportSubmitted),
        updatedAt: nowTs,
        status: 'active',
      };
    }
    return key;
  }

  function enqueueAttendanceMutation(student, date, patchOrDelete) {
    const stKey = studentKeyOf(student);
    const key = `${stKey}|${date}`;
    const nowTs = utcNowIso();

    // Enforce monthly 1-time menstrual rule immediately on frontend
    if (patchOrDelete !== 'delete') {
      const rec = patchOrDelete;
      if (rec.type !== '보류' && rec.reason === '출석인정' && rec.recognitionSubType === '생리') {
        const ym = date.slice(0, 7);
        const dup = Object.values(S.attMap).find(
          (r) =>
            r.status !== 'deleted' &&
            (r.studentId === student.studentId || studentKeyOf(r) === stKey) &&
            r.date !== date &&
            r.date.startsWith(ym) &&
            r.type !== '보류' &&
            r.reason === '출석인정' &&
            r.recognitionSubType === '생리'
        );
        if (dup) {
          throw new Error(`${ym}월에는 생리 출석인정을 월 1회만 등록할 수 있습니다. (이미 ${dup.date} 등록됨)`);
        }
      }
    }

    // 1. Optimistic local state update (instant UI response)
    applyAttendanceRecordToMap(S.attMap, student, date, patchOrDelete, nowTs);
    if (S.demoMode) {
      S.syncStateByKey[key] = 'synced';
      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      S.attSyncLastAt = S.lastSyncAt;
      S.attSyncStatus = 'synced';
      render();
      showToast(`${student.name} 출결 반영 완료 (체험 모드)`, 'success');
      return;
    }

    // 2. Coalesce into persistent background sync queue
    const entry = {
      key,
      student: {
        studentId: student.studentId,
        number: student.number,
        name: student.name,
      },
      date,
      patchOrDelete: patchOrDelete === 'delete' ? 'delete' : { ...patchOrDelete },
      updatedAt: nowTs,
    };
    S.attQueue = S.attQueue.filter((q) => q.key !== key);
    S.attQueue.push(entry);
    S.syncStateByKey[key] = 'pending';
    S.attSyncStatus = 'pending';
    S.attSyncError = '';
    saveDataCache();
    render();
    scheduleAttendanceFlush(550);
  }

  function scheduleAttendanceFlush(delayMs = 550) {
    clearTimeout(attFlushTimer);
    attFlushTimer = setTimeout(() => {
      flushAttendanceQueue({ interactive: false });
    }, delayMs);
  }

  async function flushAttendanceQueue(opts = {}) {
    const { interactive = false } = opts;
    if (S.demoMode || S.attQueue.length === 0) return;
    if (attFlushRunning) {
      attFlushRequestedAgain = true;
      return;
    }
    if (!S.cfg.sheetId) {
      S.attSyncStatus = 'error';
      S.attSyncError = '연결된 구글 시트가 없습니다. [연동] 탭에서 시트를 선택해 주세요.';
      render();
      return;
    }

    attFlushRunning = true;
    const batch = S.attQueue.map((q) => ({ ...q }));
    const batchTsByKey = new Map(batch.map((q) => [q.key, q.updatedAt]));
    batch.forEach((q) => { S.syncStateByKey[q.key] = 'syncing'; });
    S.attSyncStatus = 'syncing';
    S.attSyncError = '';
    render();

    try {
      const sid = S.cfg.sheetId;
      const gOpts = { interactive };
      await ensureSheetTabs(sid, ['출결기록', '출결상세'], gOpts);
      // Sheet-first read-before-write: start from live Google Sheet and apply ONLY queued Mobile mutations
      const remoteRows = await readSheetValues(sid, '출결상세!A1:N3000', gOpts);
      const mergedMap = parseAttDetailRows(remoteRows);
      for (const q of batch) {
        const curRemote = mergedMap[q.key];
        if (!curRemote || parseTsEpoch(q.updatedAt) >= parseTsEpoch(curRemote.updatedAt)) {
          applyAttendanceRecordToMap(mergedMap, q.student, q.date, q.patchOrDelete, q.updatedAt);
        }
      }
      // Write detail and summary sheets in parallel to minimize latency
      await Promise.all([
        writeSheetValues(sid, '출결상세', buildAttDetailRows(mergedMap), gOpts),
        writeSheetValues(sid, '출결기록', buildAttSummaryRows(S.students, mergedMap), gOpts),
      ]);

      // Remove only items whose updatedAt was not superseded by a newer tap while flushing
      S.attQueue = S.attQueue.filter((q) => {
        const flushedTs = batchTsByKey.get(q.key);
        return !flushedTs || q.updatedAt !== flushedTs;
      });
      // Merge server map back while preserving any newer taps that arrived mid-flight
      for (const q of S.attQueue) {
        if (S.attMap[q.key]) mergedMap[q.key] = S.attMap[q.key];
      }
      S.attMap = mergedMap;
      const stillQueued = new Set(S.attQueue.map((q) => q.key));
      batch.forEach((q) => {
        if (!stillQueued.has(q.key)) {
          S.syncStateByKey[q.key] = 'synced';
        }
      });
      const nowTime = new Date().toLocaleTimeString('ko-KR');
      S.lastSyncAt = nowTime;
      S.attSyncLastAt = nowTime;
      S.attSyncStatus = S.attQueue.length > 0 ? 'pending' : 'synced';
      S.attSyncError = '';
      saveDataCache();
      render();
      const names = [...new Set(batch.map((q) => q.student?.name).filter(Boolean))];
      const label = names.length === 1 ? `${names[0]} 출결` : `출결 ${batch.length}건`;
      showToast(`✓ ${label} 구글 시트 동기화 완료`, 'success');
    } catch (err) {
      batch.forEach((q) => {
        if (S.attQueue.some((x) => x.key === q.key)) {
          S.syncStateByKey[q.key] = 'error';
        }
      });
      S.attSyncStatus = 'error';
      S.attSyncError = err?.message || '구글 시트 동기화 실패';
      saveDataCache();
      render();
      showToast(`시트 반영 보류 (${S.attQueue.length}건): ${S.attSyncError}`, 'error');
    } finally {
      attFlushRunning = false;
      if (attFlushRequestedAgain || (S.attQueue.length > 0 && S.attSyncStatus !== 'error')) {
        attFlushRequestedAgain = false;
        scheduleAttendanceFlush(250);
      }
    }
  }

  let bgFlushTimer = null;
  let bgFlushRunning = false;
  let bgFlushRequestedAgain = false;

  function getPendingNonAttCount() {
    return S.todoQueue.length + S.cnQueue.length + S.calQueue.length + (S.smsSyncPending ? 1 : 0);
  }

  function getTotalPendingCount() {
    return S.attQueue.length + getPendingNonAttCount();
  }

  function scheduleBgFlush(delayMs = 450) {
    clearTimeout(bgFlushTimer);
    bgFlushTimer = setTimeout(() => {
      flushBackgroundQueues({ interactive: false });
    }, delayMs);
  }

  function applyTodoOpToList(list, q) {
    const idx = list.findIndex((t) => t.id === q.id);
    if (q.op === 'delete') {
      if (idx >= 0) {
        list[idx] = { ...list[idx], status: 'deleted', updatedAt: q.updatedAt };
      } else {
        list.push({ id: q.id, title: '', dueDate: '', completed: false, studentName: '', updatedAt: q.updatedAt, status: 'deleted' });
      }
      return;
    }
    const nextItem = {
      ...(idx >= 0 ? list[idx] : {}),
      ...(q.item || {}),
      id: q.id,
      updatedAt: q.updatedAt,
      status: 'active',
    };
    if (idx >= 0) list[idx] = nextItem;
    else list.unshift(nextItem);
  }

  function enqueueTodoMutation(op, itemOrId) {
    const nowTs = utcNowIso();
    const id = typeof itemOrId === 'string' ? itemOrId : String(itemOrId?.id || `m_td_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
    const curLocal = S.todos.find((t) => t.id === id) || {};
    const entry = op === 'delete'
      ? { id, op: 'delete', item: null, updatedAt: nowTs }
      : { id, op: 'upsert', item: { ...curLocal, ...itemOrId, id, updatedAt: nowTs, status: 'active' }, updatedAt: nowTs };

    applyTodoOpToList(S.todos, entry);
    if (S.demoMode) {
      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      render();
      return;
    }
    S.todoQueue = S.todoQueue.filter((q) => q.id !== id);
    S.todoQueue.push(entry);
    S.bgSyncStatus = 'pending';
    S.bgSyncError = '';
    saveDataCache();
    render();
    scheduleBgFlush(450);
  }

  function applyCounselingOpToList(list, q) {
    const idx = list.findIndex((c) => c.id === q.id);
    if (q.op === 'delete') {
      if (idx >= 0) {
        list[idx] = { ...list[idx], status: 'deleted', updatedAt: q.updatedAt };
      } else {
        list.push({ id: q.id, date: '', studentId: '', name: '', category: '', content: '', followUp: '', updatedAt: q.updatedAt, status: 'deleted' });
      }
      return;
    }
    const nextItem = { ...(idx >= 0 ? list[idx] : {}), ...(q.item || {}), id: q.id, updatedAt: q.updatedAt, status: 'active' };
    if (idx >= 0) list[idx] = nextItem;
    else list.unshift(nextItem);
  }

  function enqueueCounselingMutation(op, itemOrId) {
    const nowTs = utcNowIso();
    const id = typeof itemOrId === 'string' ? itemOrId : String(itemOrId?.id || `cn_m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
    const curLocal = S.counseling.find((c) => c.id === id) || {};
    const entry = op === 'delete'
      ? { id, op: 'delete', item: null, updatedAt: nowTs }
      : { id, op: 'upsert', item: { ...curLocal, ...itemOrId, id, updatedAt: nowTs, status: 'active' }, updatedAt: nowTs };

    applyCounselingOpToList(S.counseling, entry);
    S.counseling.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (S.demoMode) {
      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      render();
      return;
    }
    S.cnQueue = S.cnQueue.filter((q) => q.id !== id);
    S.cnQueue.push(entry);
    S.bgSyncStatus = 'pending';
    S.bgSyncError = '';
    saveDataCache();
    render();
    scheduleBgFlush(450);
  }

  function enqueueCalendarMutation(op, payload) {
    const nowTs = utcNowIso();
    if (op === 'add') {
      const tempId = `tmp_cal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const evObj = { id: tempId, title: payload.title, date: payload.date, time: '종일' };
      S.calendarEvents.unshift(evObj);
      if (S.demoMode) {
        render();
        return;
      }
      S.calQueue.push({ op: 'add', tempId, date: payload.date, title: payload.title, updatedAt: nowTs });
    } else if (op === 'delete') {
      const id = String(payload?.id || '');
      S.calendarEvents = S.calendarEvents.filter((e) => e.id !== id);
      if (S.demoMode) {
        render();
        return;
      }
      // If user deleted a still-queued optimistic add before it flushed, just cancel the queued add
      const pendingAddIdx = S.calQueue.findIndex((q) => q.op === 'add' && q.tempId === id);
      if (pendingAddIdx >= 0) {
        S.calQueue.splice(pendingAddIdx, 1);
      } else if (id) {
        S.calQueue = S.calQueue.filter((q) => !(q.op === 'delete' && q.id === id));
        S.calQueue.push({ op: 'delete', id, updatedAt: nowTs });
      }
    }
    S.bgSyncStatus = getPendingNonAttCount() > 0 ? 'pending' : 'synced';
    S.bgSyncError = '';
    saveDataCache();
    render();
    if (getPendingNonAttCount() > 0) scheduleBgFlush(450);
  }

  function enqueueCustomSmsSync() {
    saveDataCache();
    if (S.demoMode) return;
    S.smsSyncPending = true;
    S.bgSyncStatus = 'pending';
    S.bgSyncError = '';
    saveDataCache();
    scheduleBgFlush(450);
  }

  async function flushBackgroundQueues(opts = {}) {
    const { interactive = false } = opts;
    if (S.demoMode || getPendingNonAttCount() === 0) return;
    if (bgFlushRunning) {
      bgFlushRequestedAgain = true;
      return;
    }
    if (!S.cfg.sheetId && (S.todoQueue.length > 0 || S.cnQueue.length > 0 || S.smsSyncPending)) {
      S.bgSyncStatus = 'error';
      S.bgSyncError = '연결된 구글 시트가 없습니다. [연동] 탭에서 시트를 선택해 주세요.';
      render();
      return;
    }

    bgFlushRunning = true;
    const gOpts = { interactive };
    const sid = S.cfg.sheetId;
    const labelsDone = [];
    S.bgSyncStatus = 'syncing';
    S.bgSyncError = '';
    const activeParts = [];
    if (S.todoQueue.length) activeParts.push(`할일 ${S.todoQueue.length}`);
    if (S.cnQueue.length) activeParts.push(`상담 ${S.cnQueue.length}`);
    if (S.calQueue.length) activeParts.push(`일정 ${S.calQueue.length}`);
    if (S.smsSyncPending) activeParts.push('문자문구');
    S.bgSyncLabel = activeParts.join(' · ');
    render();

    try {
      // 1. Flush Todo Queue (Sheet-first merge)
      if (S.todoQueue.length > 0) {
        const batch = S.todoQueue.map((q) => ({ ...q }));
        const tsById = new Map(batch.map((q) => [q.id, q.updatedAt]));
        await ensureSheetTabs(sid, ['할일관리'], gOpts);
        const mergedList = parseTodoRows(await readSheetValues(sid, '할일관리!A1:G1500', gOpts));
        for (const q of batch) {
          const remoteItem = mergedList.find((t) => t.id === q.id);
          if (!remoteItem || parseTsEpoch(q.updatedAt) >= parseTsEpoch(remoteItem.updatedAt)) {
            applyTodoOpToList(mergedList, q);
          }
        }
        await writeSheetValues(sid, '할일관리', buildTodoRows(mergedList), gOpts);
        S.todoQueue = S.todoQueue.filter((q) => !tsById.has(q.id) || q.updatedAt !== tsById.get(q.id));
        // Re-apply any newer mid-flight local edits on top of server list
        for (const q of S.todoQueue) applyTodoOpToList(mergedList, q);
        S.todos = mergedList;
        labelsDone.push(`할일 ${batch.length}건`);
      }

      // 2. Flush Counseling Queue (Sheet-first merge)
      if (S.cnQueue.length > 0) {
        const batch = S.cnQueue.map((q) => ({ ...q }));
        const tsById = new Map(batch.map((q) => [q.id, q.updatedAt]));
        await ensureSheetTabs(sid, ['상담일지', '상담상세'], gOpts);
        const mergedList = parseCounselingRows(await readSheetValues(sid, '상담상세!A1:I2000', gOpts));
        for (const q of batch) {
          const remoteItem = mergedList.find((c) => c.id === q.id);
          if (!remoteItem || parseTsEpoch(q.updatedAt) >= parseTsEpoch(remoteItem.updatedAt)) {
            applyCounselingOpToList(mergedList, q);
          }
        }
        mergedList.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        await Promise.all([
          writeSheetValues(sid, '상담상세', buildCounselingDetailRows(mergedList), gOpts),
          writeSheetValues(sid, '상담일지', buildCounselingSummaryRows(S.students, mergedList), gOpts),
        ]);
        S.cnQueue = S.cnQueue.filter((q) => !tsById.has(q.id) || q.updatedAt !== tsById.get(q.id));
        for (const q of S.cnQueue) applyCounselingOpToList(mergedList, q);
        S.counseling = mergedList;
        labelsDone.push(`상담 ${batch.length}건`);
      }

      // 3. Flush Google Calendar Queue
      if (S.calQueue.length > 0) {
        const batch = S.calQueue.map((q) => ({ ...q }));
        let calOk = 0;
        for (const q of batch) {
          if (q.op === 'add') {
            const endDate = shiftDate(q.date, 1);
            const created = await gFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
              method: 'POST',
              body: JSON.stringify({ summary: q.title, start: { date: q.date }, end: { date: endDate } }),
              ...gOpts,
            });
            if (created?.id) {
              const target = S.calendarEvents.find((e) => e.id === q.tempId);
              if (target) target.id = created.id;
            }
            calOk += 1;
          } else if (q.op === 'add_alarm') {
            const hm = String(q.time || S.cfg.todoNotifTime || '08:30').trim();
            const [hh, mm] = hm.split(':').map((x) => Number(x) || 0);
            const startMin = hh * 60 + mm;
            const endMin = Math.min(23 * 60 + 55, startMin + 15);
            const endHm = `${pad2(Math.floor(endMin / 60))}:${pad2(endMin % 60)}`;
            const startIso = `${q.date}T${pad2(hh)}:${pad2(mm)}:00+09:00`;
            const endIso = `${q.date}T${endHm}:00+09:00`;
            await gFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
              method: 'POST',
              body: JSON.stringify({
                summary: `[할일 알림] ${q.title}`,
                description: q.studentName ? `연계 학생: ${q.studentName} · 스마트 교무실 미완료 할일 알림` : '스마트 교무실 미완료 학교 할일 알림',
                start: { dateTime: startIso, timeZone: 'Asia/Seoul' },
                end: { dateTime: endIso, timeZone: 'Asia/Seoul' },
                reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
              }),
              ...gOpts,
            });
            calOk += 1;
          } else if (q.op === 'delete' && q.id) {
            try {
              await gFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(q.id)}`, {
                method: 'DELETE',
                ...gOpts,
              });
            } catch (delErr) {
              if (!String(delErr?.message || '').includes('404') && !String(delErr?.message || '').includes('410')) throw delErr;
            }
            calOk += 1;
          }
          S.calQueue = S.calQueue.filter((x) => x.updatedAt !== q.updatedAt || x.op !== q.op || x.id !== q.id || x.tempId !== q.tempId);
        }
        if (calOk > 0) labelsDone.push(`일정 ${calOk}건`);
      }

      // 4. Flush Custom SMS Templates
      if (S.smsSyncPending) {
        S.smsSyncPending = false;
        const res = await syncCustomSmsToSheet(gOpts);
        if (!res.synced) {
          S.smsSyncPending = true;
          throw new Error(res.error || '맞춤 문구 동기화 실패');
        }
        labelsDone.push('맞춤 문구');
      }

      S.lastSyncAt = new Date().toLocaleTimeString('ko-KR');
      S.bgSyncStatus = getPendingNonAttCount() > 0 ? 'pending' : 'synced';
      S.bgSyncError = '';
      S.bgSyncLabel = '';
      saveDataCache();
      render();
      if (labelsDone.length > 0) {
        showToast(`✓ ${labelsDone.join(' · ')} 구글 반영 완료`, 'success');
      }
    } catch (err) {
      S.bgSyncStatus = 'error';
      S.bgSyncError = err?.message || '구글 동기화 실패';
      saveDataCache();
      render();
      showToast(`백그라운드 반영 보류 (${getPendingNonAttCount()}건): ${S.bgSyncError}`, 'error');
    } finally {
      bgFlushRunning = false;
      if (bgFlushRequestedAgain || (getPendingNonAttCount() > 0 && S.bgSyncStatus !== 'error')) {
        bgFlushRequestedAgain = false;
        scheduleBgFlush(250);
      }
    }
  }

  async function flushAllPendingQueues(opts = {}) {
    if (S.attQueue.length > 0) await flushAttendanceQueue(opts);
    if (getPendingNonAttCount() > 0) await flushBackgroundQueues(opts);
  }

  // ==================== Native Phone Notifications & Calendar Push Alarms for Todos ====================

  function getNotificationPermissionState() {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission || 'default';
  }

  function getIncompleteTodosForNotif(scope = S.cfg.todoNotifScope || 'all') {
    const td = todayStr();
    const pending = sortTodosChrono(S.todos.filter((t) => t.status !== 'deleted' && !t.completed));
    if (scope === 'due_today') {
      return pending.filter((t) => !t.dueDate || t.dueDate <= td);
    }
    return pending;
  }

  async function requestNativeNotificationPermission() {
    if (typeof Notification === 'undefined') {
      showToast(
        S.isIos && !S.isStandalone
          ? '아이폰에서는 Safari 공유(↑) → [홈 화면에 추가]로 앱 설치 후 알림을 켤 수 있습니다.'
          : '현재 브라우저에서는 기기 알림을 지원하지 않습니다. 아래 [구글 캘린더 알림]을 활용해 주세요.',
        'error'
      );
      return false;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        S.cfg.todoNotifEnabled = true;
        saveCfg(S.cfg);
        showToast('✓ 휴대폰 알림 권한이 허용되었습니다!', 'success');
        render();
        return true;
      }
      showToast('알림 권한이 거부되었습니다. 휴대폰 앱/브라우저 알림 설정에서 허용해 주세요.', 'error');
      render();
      return false;
    } catch (err) {
      showToast(err?.message || '알림 권한 요청에 실패했습니다.', 'error');
      return false;
    }
  }

  async function sendTodoNativeNotification(opts = {}) {
    const { isTest = false, slotKey = '' } = opts;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      if (isTest) showToast('먼저 [휴대폰 알림 허용하기]를 눌러 권한을 허용해 주세요.', 'error');
      return false;
    }
    const items = getIncompleteTodosForNotif();
    if (!isTest && items.length === 0) return false;

    const title = items.length > 0
      ? `📝 미완료 학교 할일 ${items.length}건`
      : '📝 스마트 교무실 테스트 알림';
    const body = items.length > 0
      ? items.slice(0, 3).map((t, idx) => `${idx + 1}. ${t.title}${t.dueDate ? ` (${t.dueDate.slice(5)})` : ''}`).join('\n')
        + (items.length > 3 ? `\n외 ${items.length - 3}건 더 있음` : '')
      : '현재 미완료 학교 할일이 없습니다! 알림이 정상 작동하고 있습니다.';

    const notifOpts = {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: isTest ? `sts-todo-test-${Date.now()}` : 'sts-todo-reminder',
      renotify: true,
      vibrate: [180, 80, 180],
      data: { tab: 'todos' },
    };

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, notifOpts);
          if (slotKey) { S.cfg.lastNotifSlotKey = slotKey; saveCfg(S.cfg); }
          if (isTest) showToast('휴대폰 상단 알림창을 확인해 주세요!', 'success');
          return true;
        }
      }
      const n = new Notification(title, notifOpts);
      n.onclick = () => { window.focus(); navigateTab('todos'); n.close(); };
      if (slotKey) { S.cfg.lastNotifSlotKey = slotKey; saveCfg(S.cfg); }
      if (isTest) showToast('휴대폰 알림을 전송했습니다!', 'success');
      return true;
    } catch (err) {
      if (isTest) showToast(`알림 전송 실패: ${err?.message || '기기 설정 확인'}`, 'error');
      return false;
    }
  }

  function checkScheduledTodoNotifications() {
    if (!S.cfg.todoNotifEnabled) return;
    if (getNotificationPermissionState() !== 'granted') return;
    const now = new Date();
    const td = todayStr();
    const nowHm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const slots = [S.cfg.todoNotifTime, S.cfg.todoNotifTime2].filter((t) => /^\d{2}:\d{2}$/.test(String(t || '')));
    // Check from latest elapsed slot so we send at most one alert per configured time slot
    const elapsed = slots.filter((t) => nowHm >= t).sort();
    if (elapsed.length === 0) return;
    const latestSlot = elapsed[elapsed.length - 1];
    const slotKey = `${td}|${latestSlot}`;
    if (S.cfg.lastNotifSlotKey === slotKey) return;
    sendTodoNativeNotification({ isTest: false, slotKey });
  }

  function enqueueCalendarAlarmForTodo(todo) {
    if (!todo || !todo.title) return;
    const targetDate = String(todo.dueDate || '').trim() || todayStr();
    const alarmTime = S.cfg.todoNotifTime || '08:30';
    if (S.demoMode) {
      showToast(`[체험] ${targetDate} ${alarmTime} 구글 캘린더 푸시 알림 등록됨`, 'success');
      return;
    }
    S.calQueue.push({
      op: 'add_alarm',
      date: targetDate,
      time: alarmTime,
      title: todo.title,
      studentName: todo.studentName || '',
      updatedAt: utcNowIso(),
    });
    S.bgSyncStatus = 'pending';
    S.bgSyncError = '';
    saveDataCache();
    render();
    scheduleBgFlush(400);
    showToast(`🔔 ${targetDate} ${alarmTime} 구글 캘린더 알림 등록 중...`, 'info');
  }

  // ==================== Fictional Sample Demo Mode (Zero Real Data) ====================

  function enableDemoMode() {
    S.demoMode = true;
    S.user = { name: '체험 교사', email: 'demo@example.com' };
    const td = todayStr();
    S.students = [
      { studentId: '10101', number: 1, name: '김예시', studentPhone: '010-0000-0001', parentPhone: '010-0000-1001' },
      { studentId: '10102', number: 2, name: '이샘플', studentPhone: '010-0000-0002', parentPhone: '010-0000-1002' },
      { studentId: '10103', number: 3, name: '박모의', studentPhone: '010-0000-0003', parentPhone: '010-0000-1003' },
      { studentId: '10104', number: 4, name: '최테스트', studentPhone: '010-0000-0004', parentPhone: '010-0000-1004' },
    ];
    S.attMap = {
      [`10101|${td}`]: {
        date: td, studentId: '10101', number: '1', name: '김예시', type: '결석', reason: '질병',
        recognitionSubType: '', isExperiential: false, period: '조회~종례', note: '감기 몸살',
        reportSubmitted: false, expReportSubmitted: false, updatedAt: utcNowIso(), status: 'active',
      },
      [`10102|${td}`]: {
        date: td, studentId: '10102', number: '2', name: '이샘플', type: '보류', reason: '보류',
        recognitionSubType: '', isExperiential: false, period: '조회~종례', note: '연락 확인 중',
        reportSubmitted: false, expReportSubmitted: false, updatedAt: utcNowIso(), status: 'active',
      },
    };
    S.todos = [
      { id: 'demo_td_1', title: '가정통신문 수합 확인', dueDate: td, completed: false, studentName: '', updatedAt: utcNowIso(), status: 'active' },
      { id: 'demo_td_2', title: '김예시 학생 결석신고서 받기', dueDate: td, completed: false, studentName: '김예시', updatedAt: utcNowIso(), status: 'active' },
    ];
    S.counseling = [
      { id: 'demo_cn_1', date: td, studentId: '10101', name: '김예시', category: '학부모통화', content: '병원 진료 후 내일 등교 예정', followUp: '진료확인서 수합', updatedAt: utcNowIso(), status: 'active' },
    ];
    S.timetableBySem = {
      '1': {
        [`${S.ttDay}-1`]: { teacher: '수학 (1-1)', classSubj: '국어' },
        [`${S.ttDay}-2`]: { teacher: '공강', classSubj: '수학' },
        [`${S.ttDay}-3`]: { teacher: '수학 (1-3)', classSubj: '영어' },
        [`${S.ttDay}-4`]: { teacher: '공강', classSubj: '통합과학' },
        [`${S.ttDay}-5`]: { teacher: '수학 (1-2)', classSubj: '체육' },
      },
      '2': {
        [`${S.ttDay}-2`]: { teacher: '확통 (2-1)', classSubj: '영어' },
        [`${S.ttDay}-4`]: { teacher: '확통 (2-2)', classSubj: '문학' },
      },
    };
    S.ttSemester = '1';
    S.timetable = S.timetableBySem['1'];
    S.schoolEvents = [
      { date: shiftDate(td, 3), title: '2차 정기시험', source: 'neis' },
      { date: shiftDate(td, 10), title: '교내 학예제', source: 'neis' },
    ];
    S.calendarEvents = [
      { id: 'demo_ev_1', title: '2차 지필평가 시작', date: shiftDate(td, 3), time: '종일' },
      { id: 'demo_ev_2', title: '학급 회의', date: shiftDate(td, 5), time: '15:30' },
    ];
    S.mealsToday = [
      { type: '중식', calories: '650.4 Kcal', protein: '28.5g', menu: '잡곡밥\n김치찌개\n돈까스\n시금치나물\n깍두기\n요구르트' },
    ];
    S.customSmsList = [
      { id: 'demo_csms_1', title: '생활교육(징계) 안내', target: 'parent', body: '안녕하세요. {학생이름} 학생 교내 생활교육 절차 안내드립니다. 통화 가능하신 시간에 회신 부탁드립니다.', updatedAt: utcNowIso(), status: 'active' },
      { id: 'demo_csms_2', title: '학급 공지', target: 'group', body: '[학급 공지] 내일 1교시 전까지 가정통신문 회신서 제출 바랍니다.', updatedAt: utcNowIso(), status: 'active' },
    ];
    S.mealsLoadedDate = td;
    S.lastSyncAt = '체험 모드';
    S.activeTab = 'home';
    showToast('체험 모드를 시작했습니다. (실제 구글 시트에는 저장되지 않습니다)', 'info');
    render();
  }

  function parseMealNutrition(ntrInfo) {
    const raw = String(ntrInfo || '').replace(/<br\s*\/?>/gi, '\n');
    const pick = (re) => {
      const m = raw.match(re);
      return m ? `${m[1]}g` : '';
    };
    return {
      protein: pick(/단백질\s*(?:\(g\))?\s*[:：]\s*([\d.]+)/i),
      carbs: pick(/탄수화물\s*(?:\(g\))?\s*[:：]\s*([\d.]+)/i),
      fat: pick(/지방\s*(?:\(g\))?\s*[:：]\s*([\d.]+)/i),
    };
  }

  function shiftMealWeekday(iso, delta) {
    let cur = shiftDate(iso || todayStr(), delta);
    for (let i = 0; i < 4; i++) {
      const dow = new Date(`${cur}T00:00:00`).getDay();
      if (dow !== 0 && dow !== 6) return cur;
      cur = shiftDate(cur, delta >= 0 ? 1 : -1);
    }
    return cur;
  }

  function getWeekMonFri(iso) {
    const d = new Date(`${iso || todayStr()}T00:00:00`);
    const dow = d.getDay();
    const monDelta = dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow;
    const mon = shiftDate(iso || todayStr(), monDelta);
    return [0, 1, 2, 3, 4].map((offset) => shiftDate(mon, offset));
  }

  function parseMealRowsFromNeis(rows) {
    return (rows || []).map((r) => {
      const nutri = parseMealNutrition(r.NTR_INFO);
      const rawYmd = String(r.MLSV_YMD || '').trim();
      const dateIso = rawYmd.length === 8 ? `${rawYmd.slice(0, 4)}-${rawYmd.slice(4, 6)}-${rawYmd.slice(6, 8)}` : '';
      return {
        date: dateIso,
        type: String(r.MMEAL_SC_NM || '중식').trim(),
        calories: String(r.CAL_INFO || '').trim(),
        protein: nutri.protein,
        carbs: nutri.carbs,
        fat: nutri.fat,
        menu: String(r.DDISH_NM || '').replace(/<br\s*\/?>/gi, '\n').trim(),
      };
    });
  }

  async function fetchTodayMeals(force = false, targetDate = S.mealDate || todayStr()) {
    const dt = targetDate || todayStr();
    S.mealDate = dt;
    if (S.demoMode) {
      S.mealsToday = [
        { date: dt, type: '중식', calories: '650.4 Kcal', protein: '28.5g', menu: '잡곡밥\n김치찌개\n돈까스\n시금치나물\n깍두기\n요구르트' },
      ];
      S.mealsCacheByDate[dt] = S.mealsToday;
      S.mealStatus = 'ok';
      if (S.activeTab === 'home') render();
      return;
    }
    if (!S.cfg.atptCode || !S.cfg.schoolCode) {
      S.mealStatus = '';
      S.mealsToday = [];
      return;
    }
    if (!force && Array.isArray(S.mealsCacheByDate[dt])) {
      S.mealsToday = S.mealsCacheByDate[dt];
      S.mealsLoadedDate = dt;
      S.mealStatus = S.mealsToday.length > 0 ? 'ok' : 'empty';
      if (S.activeTab === 'home') render();
      return;
    }
    S.mealsLoadedDate = dt;
    S.mealStatus = 'loading';
    if (S.activeTab === 'home') render();
    try {
      const ymd = dt.replace(/-/g, '');
      const url = `https://open.neis.go.kr/hub/mealServiceDietInfo?Type=json&pIndex=1&pSize=5&ATPT_OFCDC_SC_CODE=${encodeURIComponent(S.cfg.atptCode)}&SD_SCHUL_CODE=${encodeURIComponent(S.cfg.schoolCode)}&MLSV_YMD=${ymd}`;
      const res = await fetch(url);
      if (!res.ok) {
        S.mealStatus = 'error';
        if (S.activeTab === 'home') render();
        return;
      }
      const data = await res.json();
      const rows = data?.mealServiceDietInfo?.[1]?.row || [];
      S.mealsToday = parseMealRowsFromNeis(rows);
      S.mealsCacheByDate[dt] = S.mealsToday;
      S.mealStatus = S.mealsToday.length > 0 ? 'ok' : 'empty';
      if (S.activeTab === 'home') render();
    } catch {
      S.mealStatus = 'error';
      if (S.activeTab === 'home') render();
    }
  }

  async function fetchWeeklyMeals(baseIso = S.mealDate || todayStr(), force = false) {
    const days = getWeekMonFri(baseIso);
    const weekKey = `${S.cfg.schoolCode}|${days[0]}~${days[4]}`;
    if (S.demoMode) {
      days.forEach((d, idx) => {
        S.mealsCacheByDate[d] = [{ date: d, type: '중식', calories: `${640 + idx * 18}.2 Kcal`, protein: `${27 + idx * 2}.4g`, menu: `잡곡밥\n${['김치찌개', '된장국', '미역국', '육개장', '어묵국'][idx]}\n${['돈까스', '제육볶음', '닭갈비', '생선까스', '불고기'][idx]}\n나물무침\n김치` }];
      });
      S.mealsWeekKey = weekKey;
      S.mealsWeekStatus = 'ok';
      if (S.activeTab === 'home') render();
      return;
    }
    if (!S.cfg.atptCode || !S.cfg.schoolCode) return;
    if (!force && S.mealsWeekKey === weekKey && S.mealsWeekStatus === 'ok') return;
    S.mealsWeekKey = weekKey;
    S.mealsWeekStatus = 'loading';
    if (S.activeTab === 'home') render();
    try {
      const fromYmd = days[0].replace(/-/g, '');
      const toYmd = days[4].replace(/-/g, '');
      const url = `https://open.neis.go.kr/hub/mealServiceDietInfo?Type=json&pIndex=1&pSize=30&ATPT_OFCDC_SC_CODE=${encodeURIComponent(S.cfg.atptCode)}&SD_SCHUL_CODE=${encodeURIComponent(S.cfg.schoolCode)}&MLSV_FROM_YMD=${fromYmd}&MLSV_TO_YMD=${toYmd}`;
      const res = await fetch(url);
      if (!res.ok) {
        S.mealsWeekStatus = 'error';
        if (S.activeTab === 'home') render();
        return;
      }
      const data = await res.json();
      const all = parseMealRowsFromNeis(data?.mealServiceDietInfo?.[1]?.row || []);
      days.forEach((d) => { S.mealsCacheByDate[d] = []; });
      all.forEach((m) => {
        if (m.date && S.mealsCacheByDate[m.date]) S.mealsCacheByDate[m.date].push(m);
      });
      if (S.mealsCacheByDate[S.mealDate]) S.mealsToday = S.mealsCacheByDate[S.mealDate];
      S.mealsWeekStatus = 'ok';
      if (S.activeTab === 'home') render();
    } catch {
      S.mealsWeekStatus = 'error';
      if (S.activeTab === 'home') render();
    }
  }

  async function fetchNeisSchoolSchedule(force = false, fromIso = todayStr()) {
    if (S.demoMode || !S.cfg.atptCode || !S.cfg.schoolCode) return;
    const baseIso = String(fromIso || todayStr()).slice(0, 10);
    const toIso = shiftDate(baseIso, 365);
    const sKey = `${S.cfg.atptCode}|${S.cfg.schoolCode}|${baseIso.slice(0, 7)}`;
    if (!force && S.neisSchedSchoolKey === sKey && S.neisSchoolEvents.length > 0) return;
    try {
      const fromYmd = baseIso.replace(/-/g, '');
      const toYmd = toIso.replace(/-/g, '');
      const url = `https://open.neis.go.kr/hub/SchoolSchedule?Type=json&pIndex=1&pSize=300&ATPT_OFCDC_SC_CODE=${encodeURIComponent(S.cfg.atptCode)}&SD_SCHUL_CODE=${encodeURIComponent(S.cfg.schoolCode)}&AA_FROM_YMD=${fromYmd}&AA_TO_YMD=${toYmd}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      const rows = data?.SchoolSchedule?.[1]?.row || [];
      const parsed = [];
      for (const r of rows) {
        const ymd = String(r.AA_YMD || '').trim();
        const nm = String(r.EVENT_NM || '').trim();
        if (ymd.length !== 8 || !nm || nm === '토요휴업일') continue;
        parsed.push({
          date: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`,
          title: nm,
          source: 'neis',
        });
      }
      // Merge with existing cached NEIS events so switching months accumulates cleanly
      const merged = new Map();
      for (const ev of [...(S.neisSchoolEvents || []), ...parsed]) {
        merged.set(`${ev.date}|${normalizeEventKey(ev.title)}`, ev);
      }
      S.neisSchoolEvents = Array.from(merged.values());
      S.neisSchedSchoolKey = sKey;
      saveDataCache();
      if (S.activeTab === 'home' || S.activeTab === 'schedule') render();
    } catch {}
  }

  function computeLivePeriodStatus(now = new Date()) {
    const dow = now.getDay();
    const dowNames = ['일', '월', '화', '수', '목', '금', '토'];
    if (dow === 0 || dow === 6) {
      return { icon: '🌿', text: '즐거운 주말입니다 · 다가오는 월요일 시간표를 확인하세요' };
    }
    const dayKor = dowNames[dow];
    const times = getActivePeriodTimes();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const slots = DAY_PERIODS.map((lbl) => {
      const pair = times[lbl] || DEFAULT_TIMES[lbl];
      const s = hhmmToMin(pair?.[0]);
      const e = hhmmToMin(pair?.[1]);
      const pMatch = lbl.match(/^(\d+)교시$/);
      let subj = '';
      if (pMatch) {
        const cell = getTimetableCell(S.ttSemester, dayKor, Number(pMatch[1]));
        subj = S.ttView === 'class' ? (cell.classSubj || cell.teacher || '') : (cell.teacher || cell.classSubj || '');
      }
      return s !== null && e !== null ? { lbl, s, e, subj, isPeriod: Boolean(pMatch) } : null;
    }).filter(Boolean).sort((a, b) => a.s - b.s);

    if (!slots.length) return { icon: '⏰', text: '교시 시각표를 설정해 주세요' };
    if (curMin < slots[0].s) {
      return { icon: '🌅', text: `${slots[0].lbl} 시작까지 ${slots[0].s - curMin}분 (${String(Math.floor(slots[0].s / 60)).padStart(2, '0')}:${pad2(slots[0].s % 60)})` };
    }
    for (let i = 0; i < slots.length; i++) {
      const cur = slots[i];
      if (curMin >= cur.s && curMin < cur.e) {
        const rem = cur.e - curMin;
        const subjStr = cur.subj ? ` (${cur.subj})` : cur.isPeriod ? ' (공강)' : '';
        return { icon: '🔔', text: `현재 ${cur.lbl} 진행 중${subjStr} · 종료까지 ${rem}분` };
      }
      const next = slots[i + 1];
      if (next && curMin >= cur.e && curMin < next.s) {
        const rem = next.s - curMin;
        const isLunch = next.s - cur.e >= 35;
        const subjStr = next.subj ? ` (${next.subj})` : next.isPeriod ? ' (공강)' : '';
        return {
          icon: isLunch ? '🍽️' : '☕',
          text: `${isLunch ? '점심시간' : '쉬는시간'} · ${next.lbl}${subjStr} 시작까지 ${rem}분`,
        };
      }
    }
    return { icon: '🏠', text: '오늘 정규 수업이 종료되었습니다 · 수고하셨습니다!' };
  }

  async function searchSchoolsNeis(query) {
    const q = String(query || '').trim();
    if (q.length < 2) {
      showToast('학교명을 2글자 이상 입력하세요.', 'error');
      return;
    }
    S.schoolSearchQuery = q;
    S.schoolSearching = true;
    render();
    try {
      const url = `https://open.neis.go.kr/hub/schoolInfo?Type=json&pIndex=1&pSize=20&SCHUL_NM=${encodeURIComponent(q)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('학교 검색 응답 오류');
      const data = await res.json();
      const rows = data?.schoolInfo?.[1]?.row || [];
      S.schoolResults = rows.map((r) => ({
        atptCode: String(r.ATPT_OFCDC_SC_CODE || '').trim(),
        schoolCode: String(r.SD_SCHUL_CODE || '').trim(),
        schoolName: String(r.SCHUL_NM || '').trim(),
        office: String(r.ATPT_OFCDC_SC_NM || '').trim(),
        address: String(r.ORG_RDNMA || '').trim(),
      })).filter((x) => x.atptCode && x.schoolCode);
      if (S.schoolResults.length === 0) {
        showToast('검색된 학교가 없습니다. 학교명을 정확히 입력해 주세요.', 'info');
      }
    } catch (err) {
      S.schoolResults = [];
      showToast(`학교 검색 실패: ${err?.message || '네트워크 확인'}`, 'error');
    } finally {
      S.schoolSearching = false;
      render();
    }
  }

  // ==================== Modal: Attendance Editor Bottom Sheet ====================

  function openAttendanceEditor(student, date) {
    try { window.history.pushState({ stsModal: true, tab: S.activeTab }, ''); } catch {}
    const stKey = studentKeyOf(student);
    const existing = S.attMap[`${stKey}|${date}`];
    const isActive = existing && existing.status !== 'deleted';
    const form = {
      type: isActive ? existing.type : '결석',
      reason: isActive ? (existing.reason === '보류' ? '질병' : existing.reason) : '질병',
      recognitionSubType: isActive ? (existing.recognitionSubType || '교외체험학습') : '교외체험학습',
      period: isActive ? (existing.period || defaultPeriodForType(existing.type)) : defaultPeriodForType('결석'),
      note: isActive ? (existing.note || '') : '',
      reportSubmitted: isActive ? Boolean(existing.reportSubmitted) : false,
      expReportSubmitted: isActive ? Boolean(existing.expReportSubmitted) : false,
    };

    const drawSheet = () => {
      const isHold = form.type === '보류';
      const activeIdxSet = new Set(parsePeriodIndices(form.period, form.type, DAY_PERIODS));
      const showProofCheck = !isHold && (form.reason === '출석인정' || (form.type === '결석' && form.reason === '질병'));
      const showExpCheck = !isHold && form.reason === '출석인정' && form.recognitionSubType === '교외체험학습';

      modalRoot.innerHTML = `
        <div class="m-sheet-backdrop" id="m-att-bg">
          <div class="m-sheet-modal">
            <div class="m-row">
              <div>
                <strong style="font-size:16px;">${esc(pad2(student.number))}번 ${esc(student.name)}</strong>
                <div style="font-size:11.5px;color:#64748b;">${esc(formatDateDay(date))} 출결 입력 · 수정</div>
              </div>
              <button class="m-btn m-btn-sm" id="m-att-close">닫기</button>
            </div>

            ${student.parentPhone || student.studentPhone ? `
              <div class="m-wrap">
                ${student.parentPhone ? `<a class="m-btn m-btn-sm m-btn-soft-sky" href="tel:${esc(student.parentPhone)}">📞 보호자 전화</a>` : ''}
                ${student.studentPhone ? `<a class="m-btn m-btn-sm m-btn-soft-emerald" href="tel:${esc(student.studentPhone)}">📞 학생 전화</a>` : ''}
                <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="m-att-open-sms">✉️ 안내 문자</button>
              </div>` : `<div class="m-wrap"><button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="m-att-open-sms">✉️ 안내 문자 · 복사</button></div>`}

            <div>
              <div style="font-size:11.5px;font-weight:800;margin-bottom:5px;color:#475569;">1. 출결 구분</div>
              <div class="m-seg-grid">
                ${TYPES.map((t) => `<button type="button" class="m-seg-btn ${form.type === t ? 'is-on' : ''}" data-mt="${t}">${t}</button>`).join('')}
              </div>
            </div>

            ${!isHold ? `
              <div>
                <div style="font-size:11.5px;font-weight:800;margin-bottom:5px;color:#475569;">2. 출결 사유</div>
                <div class="m-seg-grid-4">
                  ${REASONS.map((r) => `<button type="button" class="m-seg-btn ${form.reason === r ? 'is-on' : ''}" data-mr="${r}">${r}</button>`).join('')}
                </div>
              </div>

              ${form.reason === '출석인정' ? `
                <div>
                  <div style="font-size:11.5px;font-weight:800;margin-bottom:5px;color:#475569;">출석인정 세부 분류</div>
                  <div class="m-sub-grid">
                    ${SUB_RECOGNITIONS.map((sr) => `<button type="button" class="m-seg-btn ${form.recognitionSubType === sr ? 'is-on' : ''}" data-msub="${esc(sr)}">${esc(sr)}</button>`).join('')}
                  </div>
                </div>` : ''}

              <div>
                <div class="m-row" style="margin-bottom:5px;">
                  <span style="font-size:11.5px;font-weight:800;color:#475569;">3. 교시 선택 (<strong style="color:#0284c7;">${esc(form.period || '미선택')}</strong>)</span>
                  <span style="font-size:10.5px;color:#64748b;">${form.type === '지각' ? '선택 시 조회~해당교시' : form.type === '조퇴' ? '선택 시 해당교시~종례' : form.type === '결과' ? '개별 교시 복수 선택' : '전 교시 자동'}</span>
                </div>
                <div class="m-period-grid">
                  ${DAY_PERIODS.map((p, idx) => `<button type="button" class="m-seg-btn ${activeIdxSet.has(idx) ? 'is-on' : ''}" data-mpidx="${idx}">${esc(p.replace('교시', ''))}</button>`).join('')}
                </div>
              </div>

              ${showProofCheck || showExpCheck ? `
                <div class="m-wrap" style="background:#f8fafc;padding:9px 10px;border-radius:10px;border:1px solid var(--border);">
                  ${showProofCheck ? `<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;"><input type="checkbox" id="m-att-rep" ${form.reportSubmitted ? 'checked' : ''} /> 결석신고서 / 증빙 제출 완료</label>` : ''}
                  ${showExpCheck ? `<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;"><input type="checkbox" id="m-att-exp" ${form.expReportSubmitted ? 'checked' : ''} /> 체험학습 보고서 제출</label>` : ''}
                </div>` : ''}
            ` : '<div style="font-size:12px;color:#64748b;background:#f8fafc;padding:9px;border-radius:10px;">보류 상태로 저장되며 추후 확인 후 결석·지각·출석인정으로 확정할 수 있습니다.</div>'}

            <div>
              <div style="font-size:11.5px;font-weight:800;margin-bottom:5px;color:#475569;">4. 상세 사유 (나이스 문구)</div>
              ${!isHold ? `
                <div class="m-wrap" style="margin-bottom:6px;">
                  ${NOTE_BADGES.map((bg) => `<button type="button" class="m-badge-chip ${form.note.trim() === bg ? 'is-on' : ''}" data-mbadge="${esc(bg)}">${esc(bg)}</button>`).join('')}
                </div>` : ''}
              <input id="m-att-note" class="m-input" value="${esc(form.note)}" placeholder="예: 감기 몸살, 학부모 통화 완료" />
            </div>

            <div class="m-row" style="margin-top:4px;">
              ${isActive ? '<button class="m-btn m-btn-soft-rose" id="m-att-del">기록 삭제</button>' : '<span></span>'}
              <button class="m-btn m-btn-primary" id="m-att-save" style="flex:1;max-width:220px;">구글 시트에 저장</button>
            </div>
          </div>
        </div>`;

      modalRoot.querySelector('#m-att-close').onclick = () => { modalRoot.innerHTML = ''; };
      modalRoot.querySelector('#m-att-bg').onclick = (e) => { if (e.target.id === 'm-att-bg') modalRoot.innerHTML = ''; };
      const attSmsBtn = modalRoot.querySelector('#m-att-open-sms');
      if (attSmsBtn) attSmsBtn.onclick = () => {
        const ctxRec = {
          date,
          type: form.type,
          reason: form.type === '보류' ? '보류' : form.reason,
          period: form.period,
          reportSubmitted: form.reportSubmitted,
          status: 'active',
        };
        const autoKey = form.type === '보류' ? 'holdParent' : form.type === '조퇴' ? 'earlyLeaveParent' : (isDocRequired(ctxRec) && !form.reportSubmitted) ? 'docMissingParent' : 'parent';
        openSmsComposerModal({ mode: 'single', student, record: ctxRec, date, defaultAutoKey: autoKey });
      };
      modalRoot.querySelectorAll('[data-mt]').forEach((b) => {
        b.onclick = () => {
          const nextType = b.dataset.mt;
          form.type = nextType;
          if (nextType === '보류') {
            form.period = defaultPeriodForType('결석', DAY_PERIODS);
          } else if (nextType === '지각' || nextType === '조퇴') {
            form.period = autoPeriodForNow(nextType, DAY_PERIODS);
          } else {
            form.period = defaultPeriodForType(nextType, DAY_PERIODS);
          }
          drawSheet();
        };
      });
      modalRoot.querySelectorAll('[data-mr]').forEach((b) => {
        b.onclick = () => {
          const r = b.dataset.mr;
          form.reason = r;
          if (!form.note.trim()) {
            form.note = r === '출석인정' ? (AUTO_BADGE_BY_SUBTYPE[form.recognitionSubType] || '') : (AUTO_BADGE_BY_REASON[r] || '');
          }
          drawSheet();
        };
      });
      modalRoot.querySelectorAll('[data-msub]').forEach((b) => {
        b.onclick = () => {
          const sub = b.dataset.msub;
          form.recognitionSubType = sub;
          if (AUTO_BADGE_BY_SUBTYPE[sub]) form.note = AUTO_BADGE_BY_SUBTYPE[sub];
          drawSheet();
        };
      });
      modalRoot.querySelectorAll('[data-mpidx]').forEach((b) => {
        b.onclick = () => {
          form.period = togglePeriodSelection(Number(b.dataset.mpidx), form.type, DAY_PERIODS, form.period);
          drawSheet();
        };
      });
      modalRoot.querySelectorAll('[data-mbadge]').forEach((b) => {
        b.onclick = () => {
          const val = b.dataset.mbadge;
          form.note = form.note.trim() === val ? '' : val;
          drawSheet();
        };
      });
      const repEl = modalRoot.querySelector('#m-att-rep');
      if (repEl) repEl.onchange = (e) => { form.reportSubmitted = e.target.checked; };
      const expEl = modalRoot.querySelector('#m-att-exp');
      if (expEl) expEl.onchange = (e) => { form.expReportSubmitted = e.target.checked; };
      modalRoot.querySelector('#m-att-note').oninput = (e) => { form.note = e.target.value; };

      const delBtn = modalRoot.querySelector('#m-att-del');
      if (delBtn) delBtn.onclick = () => {
        if (!confirm(`${student.name} 학생의 ${date} 출결 기록을 삭제할까요?`)) return;
        try {
          modalRoot.innerHTML = '';
          enqueueAttendanceMutation(student, date, 'delete');
        } catch (err) {
          showToast(err.message, 'error');
        }
      };

      const saveBtn = modalRoot.querySelector('#m-att-save');
      saveBtn.onclick = () => {
        try {
          enqueueAttendanceMutation(student, date, form);
          modalRoot.innerHTML = '';
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    };
    drawSheet();
  }

  function pickDefaultAutoSmsKey(rec) {
    if (!rec || rec.status === 'deleted') return '';
    if (rec.type === '보류') return 'holdParent';
    if (rec.type === '조퇴') return 'earlyLeaveParent';
    if (isDocRequired(rec) && !rec.reportSubmitted) return 'docMissingParent';
    return 'parent';
  }

  function openCallPickerModal(student) {
    if (!student) return;
    try { window.history.pushState({ stsModal: true, tab: S.activeTab }, ''); } catch {}
    const pPhone = String(student.parentPhone || '').trim();
    const sPhone = String(student.studentPhone || '').trim();
    modalRoot.innerHTML = `
      <div class="m-sheet-backdrop" id="m-call-bg">
        <div class="m-sheet-modal">
          <div class="m-card-head">
            <div>
              <strong style="font-size:15.5px;">📞 ${esc(pad2(student.number))}번 ${esc(student.name)} 전화 걸기</strong>
              <div style="font-size:11.5px;color:#64748b;">통화할 대상을 선택하세요 (오발신 방지)</div>
            </div>
            <button type="button" class="m-btn m-btn-sm" id="m-call-close">닫기</button>
          </div>
          ${pPhone
            ? `<a class="m-call-option is-parent" href="tel:${esc(pPhone)}"><span>👨‍👩‍👧 보호자 전화</span><span>${esc(pPhone)}</span></a>`
            : `<div class="m-call-option is-disabled"><span>👨‍👩‍👧 보호자 전화</span><span>번호 미등록</span></div>`}
          ${sPhone
            ? `<a class="m-call-option is-student" href="tel:${esc(sPhone)}"><span>🎓 학생 전화</span><span>${esc(sPhone)}</span></a>`
            : `<div class="m-call-option is-disabled"><span>🎓 학생 전화</span><span>번호 미등록</span></div>`}
          <button type="button" class="m-btn m-btn-soft-indigo" id="m-call-to-sms">✉️ 안내 문자 · 맞춤 문구 보내기</button>
        </div>
      </div>`;
    const close = () => { modalRoot.innerHTML = ''; };
    modalRoot.querySelector('#m-call-close').onclick = close;
    modalRoot.querySelector('#m-call-bg').onclick = (e) => { if (e.target.id === 'm-call-bg') close(); };
    const toSms = modalRoot.querySelector('#m-call-to-sms');
    if (toSms) toSms.onclick = () => {
      const stKey = studentKeyOf(student);
      const rec = S.attMap[`${stKey}|${S.selectedDate}`];
      const activeRec = rec && rec.status !== 'deleted' ? rec : null;
      openSmsComposerModal({
        mode: 'single',
        student,
        record: activeRec,
        date: S.selectedDate,
        defaultAutoKey: pickDefaultAutoSmsKey(activeRec),
      });
    };
  }

  function openSmsComposerModal(opts = {}) {
    const mode = opts.mode === 'group' ? 'group' : 'single';
    const student = opts.student || null;
    const record = opts.record || null;
    const dateStr = String(opts.date || record?.date || S.selectedDate || todayStr());
    const autoRecommendedKey = opts.defaultAutoKey !== undefined ? opts.defaultAutoKey : pickDefaultAutoSmsKey(record);

    const allStudentKeys = S.students.map((s) => studentKeyOf(s));
    const selectedKeys = new Set(allStudentKeys);
    const attChangedKeys = new Set();
    for (const r of Object.values(S.attMap)) {
      if (r && r.status !== 'deleted' && r.date === dateStr) {
        const stObj = S.students.find((s) => s.studentId === r.studentId || s.name === r.name);
        if (stObj) attChangedKeys.add(studentKeyOf(stObj));
      }
    }

    const collectGroupPhones = () => {
      const pickedSts = S.students.filter((s) => selectedKeys.has(studentKeyOf(s)));
      const pPhones = Array.from(new Set(
        pickedSts.map((s) => String(s.parentPhone || '').replace(/[^\d+]/g, '')).filter((p) => p.length >= 7)
      ));
      const sPhones = Array.from(new Set(
        pickedSts.map((s) => String(s.studentPhone || '').replace(/[^\d+]/g, '')).filter((p) => p.length >= 7)
      ));
      const bPhones = Array.from(new Set([...pPhones, ...sPhones]));
      return { pickedSts, pPhones, sPhones, bPhones };
    };

    const initPhones = collectGroupPhones();
    const ctx = {
      name: mode === 'single' ? (student?.name || '') : '학생',
      date: dateStr.slice(5),
      type: record?.type || '',
      reason: record?.reason || '',
      period: record?.period || '',
    };

    const resolveAutoBody = (autoKey, recipientKind) => {
      const tpls = getActiveSmsTemplates();
      const item = AUTO_SMS_ITEMS.find((x) => x.key === autoKey);
      let raw = tpls[autoKey] || tpls.parent || '';
      if (recipientKind === 'student' && item?.studentKey && tpls[item.studentKey]) {
        raw = tpls[item.studentKey];
      }
      return renderSmsTemplate(raw, ctx);
    };

    const activeCustoms0 = getActiveCustomSmsList();
    let recipient = mode === 'group'
      ? (initPhones.pPhones.length > 0 ? 'parents' : initPhones.sPhones.length > 0 ? 'students' : 'copyOnly')
      : (student?.parentPhone ? 'parent' : student?.studentPhone ? 'student' : 'parent');

    let selectedKind = 'auto';
    let selectedId = autoRecommendedKey || 'parent';
    if (mode === 'group') {
      if (activeCustoms0.length > 0) {
        selectedKind = 'custom';
        selectedId = activeCustoms0[0].id;
      } else {
        selectedKind = 'blank';
        selectedId = '';
      }
    } else if (!autoRecommendedKey && activeCustoms0.length > 0) {
      selectedKind = 'custom';
      selectedId = activeCustoms0[0].id;
    }

    const computeBody = () => {
      if (selectedKind === 'auto') return resolveAutoBody(selectedId, recipient);
      if (selectedKind === 'custom') {
        const found = getActiveCustomSmsList().find((x) => x.id === selectedId);
        return found ? renderSmsTemplate(found.body, ctx) : '';
      }
      return '';
    };

    let bodyText = computeBody();
    let editorMode = opts.openAddForm ? 'new' : null; // null | 'new' | 'edit'
    let editDraft = { id: '', title: '', target: mode === 'group' ? 'group' : 'parent', body: '' };
    let syncingSms = false;

    try { window.history.pushState({ stsModal: true, tab: S.activeTab }, ''); } catch {}

    const drawSmsModal = () => {
      const customs = getActiveCustomSmsList();
      const selectedCustom = selectedKind === 'custom' ? customs.find((c) => c.id === selectedId) : null;
      const grp = mode === 'group' ? collectGroupPhones() : null;

      let targetHref = '#';
      let canSendSms = false;
      let sendBtnLabel = '✉️ 문자 앱 열기';
      const resolveActivePhones = () => {
        if (mode === 'single') {
          if (recipient === 'both') {
            return [student?.parentPhone, student?.studentPhone].map((p) => String(p || '').replace(/[^\d+]/g, '')).filter((p) => p.length >= 7);
          }
          const ph = recipient === 'student' ? (student?.studentPhone || '') : (student?.parentPhone || '');
          const clean = String(ph).replace(/[^\d+]/g, '');
          return clean.length >= 7 ? [clean] : [];
        }
        if (recipient === 'parents') return grp.pPhones;
        if (recipient === 'students') return grp.sPhones;
        if (recipient === 'both') return grp.bPhones;
        return [];
      };

      const activePhones = resolveActivePhones();
      if (mode === 'single') {
        if (activePhones.length > 0) {
          canSendSms = true;
          targetHref = activePhones.length === 1 ? buildSmsHref(activePhones[0], bodyText) : buildGroupSmsHref(activePhones, bodyText);
          sendBtnLabel = recipient === 'both'
            ? '✉️ 보호자+학생 문자 앱'
            : `✉️ ${recipient === 'student' ? '학생' : '보호자'} 문자 앱 열기`;
        } else {
          sendBtnLabel = '전화번호 없음 (복사 이용)';
        }
      } else if (recipient === 'copyOnly') {
        canSendSms = false;
        sendBtnLabel = '복사 전용 모드';
      } else if (activePhones.length > 0) {
        canSendSms = true;
        targetHref = buildGroupSmsHref(activePhones, bodyText);
        const targetNm = recipient === 'both' ? '보호자+학생' : recipient === 'students' ? '학생' : '학부모';
        sendBtnLabel = `✉️ ${targetNm} 문자 (${activePhones.length}건)`;
      } else {
        sendBtnLabel = selectedKeys.size === 0 ? '학생을 먼저 선택하세요' : '선택 인원 전화번호 없음';
      }

      const targetBadgeLabel = (t) => (t === 'group' ? '단체' : t === 'student' ? '학생' : '보호자');

      modalRoot.innerHTML = `
        <div class="m-sheet-backdrop" id="m-sms-bg">
          <div class="m-sheet-modal">
            <div class="m-card-head">
              <div style="min-width:0;">
                <strong style="font-size:15.5px;">${mode === 'group' ? '📢 학급 단체 공지 · 문자' : `✉️ ${esc(pad2(student?.number || ''))}번 ${esc(student?.name || '')} 안내 문자`}</strong>
                <div style="font-size:11.5px;color:#64748b;">
                  ${mode === 'group'
                    ? `선택 ${selectedKeys.size}/${S.students.length}명 · 학부모 ${grp.pPhones.length}명 · 학생 ${grp.sPhones.length}명`
                    : `${esc(formatDateDay(dateStr))}${record ? ` · ${esc(record.type)}(${esc(record.reason)})` : ' · 일반 안내'}`}
                </div>
              </div>
              <button type="button" class="m-btn m-btn-sm" id="m-sms-close">닫기</button>
            </div>

            ${mode === 'group' ? `
              <div>
                <div class="m-card-head" style="margin-bottom:5px;">
                  <span style="font-size:11.5px;font-weight:800;color:#475569;">1. 대상 학생 선택 (${selectedKeys.size}/${S.students.length}명)</span>
                  <div style="display:flex;gap:4px;flex-shrink:0;">
                    <button type="button" class="m-btn m-btn-sm" id="m-sms-sel-all" style="padding:3px 7px;font-size:11px;">전체</button>
                    <button type="button" class="m-btn m-btn-sm" id="m-sms-sel-none" style="padding:3px 7px;font-size:11px;">해제</button>
                    <button type="button" class="m-btn m-btn-sm m-btn-soft-amber" id="m-sms-sel-att" style="padding:3px 7px;font-size:11px;">출결변동 (${attChangedKeys.size})</button>
                  </div>
                </div>
                ${S.students.length === 0
                  ? '<div style="font-size:11.5px;color:#64748b;padding:6px;">불러온 학생 명단이 없습니다.</div>'
                  : `<div class="m-sms-st-grid">
                      ${S.students.map((st) => {
                        const sk = studentKeyOf(st);
                        const isSel = selectedKeys.has(sk);
                        return `<button type="button" class="m-sms-st-chip ${isSel ? 'is-on' : ''}" data-sms-st="${esc(sk)}">${isSel ? '✓ ' : ''}${esc(pad2(st.number))} ${esc(st.name)}</button>`;
                      }).join('')}
                    </div>`}
              </div>` : ''}

            <div>
              <div style="font-size:11.5px;font-weight:800;color:#475569;margin-bottom:5px;">${mode === 'group' ? '2. 발송 대상' : '1. 받는 사람'}</div>
              <div class="m-wrap" style="gap:5px;">
                ${mode === 'single' ? `
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'parent' ? 'm-btn-primary' : ''}" data-sms-rec="parent">
                    보호자 ${student?.parentPhone ? `(${esc(student.parentPhone)})` : '(없음)'}
                  </button>
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'student' ? 'm-btn-emerald' : ''}" data-sms-rec="student">
                    학생 ${student?.studentPhone ? `(${esc(student.studentPhone)})` : '(없음)'}
                  </button>
                  ${student?.parentPhone && student?.studentPhone ? `<button type="button" class="m-btn m-btn-sm ${recipient === 'both' ? 'm-btn-soft-indigo' : ''}" data-sms-rec="both">보호자+학생</button>` : ''}
                ` : `
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'parents' ? 'm-btn-primary' : ''}" data-sms-rec="parents">학부모만 (${grp.pPhones.length})</button>
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'students' ? 'm-btn-emerald' : ''}" data-sms-rec="students">학생만 (${grp.sPhones.length})</button>
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'both' ? 'm-btn-soft-sky' : ''}" data-sms-rec="both">학부모+학생 (${grp.bPhones.length})</button>
                  <button type="button" class="m-btn m-btn-sm ${recipient === 'copyOnly' ? 'm-btn-soft-indigo' : ''}" data-sms-rec="copyOnly">📋 복사 전용</button>
                `}
              </div>
            </div>

            ${mode === 'single' ? `
              <div>
                <div class="m-card-head" style="margin-bottom:5px;">
                  <span style="font-size:11.5px;font-weight:800;color:#475569;">2. 출결 상황 자동 문구</span>
                  ${autoRecommendedKey ? '<span class="m-pill" style="background:#e0f2fe;color:#0369a1;">상황 자동 선택됨</span>' : ''}
                </div>
                <div class="m-sms-chip-row">
                  ${AUTO_SMS_ITEMS.map((item) => {
                    const isOn = selectedKind === 'auto' && selectedId === item.key;
                    const isRec = autoRecommendedKey === item.key;
                    return `<button type="button" class="m-sms-chip ${isOn ? 'is-on' : ''}" data-sms-auto="${item.key}">${esc(item.label)}${isRec ? ' ★' : ''}</button>`;
                  }).join('')}
                </div>
              </div>` : ''}

            <div>
              <div class="m-card-head" style="margin-bottom:5px;">
                <span style="font-size:11.5px;font-weight:800;color:#475569;">3. 내 맞춤 문구 (구글 시트 동기화)</span>
                <button type="button" class="m-btn m-btn-sm m-btn-soft-emerald" id="m-sms-add-open">+ 문구 추가</button>
              </div>
              ${customs.length === 0
                ? `<div style="font-size:11.5px;color:#64748b;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:8px 10px;line-height:1.5;">
                    등록된 맞춤 문구가 없습니다. <strong>[+ 문구 추가]</strong>를 눌러 <em>징계 절차 안내, 현장학습 공지, 준비물 안내</em> 등을 저장해 두세요.
                   </div>`
                : `<div class="m-sms-chip-row">
                    ${customs.map((c) => {
                      const isOn = selectedKind === 'custom' && selectedId === c.id;
                      return `<button type="button" class="m-sms-chip is-custom ${isOn ? 'is-on' : ''}" data-sms-custom="${esc(c.id)}">
                        <span>${esc(c.title || '제목없음')}</span>
                        <span class="m-sms-tag">${esc(targetBadgeLabel(c.target))}</span>
                      </button>`;
                    }).join('')}
                  </div>
                  ${selectedCustom ? `
                    <div class="m-wrap" style="margin-top:6px;gap:5px;">
                      <button type="button" class="m-btn m-btn-sm m-btn-soft-sky" id="m-sms-edit-cur">✎ "${esc(selectedCustom.title)}" 수정</button>
                      <button type="button" class="m-btn m-btn-sm m-btn-soft-rose" id="m-sms-del-cur" ${syncingSms ? 'disabled' : ''}>🗑 삭제</button>
                    </div>` : ''}`}
            </div>

            ${editorMode ? `
              <div class="m-sms-editor-box">
                <div class="m-card-head">
                  <strong style="font-size:12.5px;color:#0f172a;">${editorMode === 'edit' ? '✎ 맞춤 문구 수정' : '+ 새 맞춤 문구 추가'}</strong>
                  <button type="button" class="m-btn m-btn-sm" id="m-sms-ed-cancel">취소</button>
                </div>
                <div style="display:grid;grid-template-columns:minmax(0,1fr) 98px;gap:6px;">
                  <input id="m-sms-ed-title" class="m-input" style="padding:7px 9px;font-size:12.5px;" placeholder="문구 이름 (예: 징계 안내, 학급 공지)" value="${esc(editDraft.title)}" />
                  <select id="m-sms-ed-target" class="m-select" style="padding:7px 6px;font-size:12px;">
                    <option value="parent" ${editDraft.target === 'parent' ? 'selected' : ''}>보호자용</option>
                    <option value="student" ${editDraft.target === 'student' ? 'selected' : ''}>학생용</option>
                    <option value="group" ${editDraft.target === 'group' ? 'selected' : ''}>단체 공지</option>
                  </select>
                </div>
                <div class="m-wrap" style="gap:4px;">
                  <span style="font-size:10.5px;color:#64748b;font-weight:700;">변수 삽입:</span>
                  ${['{학생이름}', '{날짜}', '{구분}', '{사유}', '{교시}'].map((v) => `<button type="button" class="m-badge-chip" data-sms-ins="${v}">${v}</button>`).join('')}
                </div>
                <textarea id="m-sms-ed-body" class="m-textarea" rows="3" style="font-size:12.5px;" placeholder="예: 안녕하세요. {학생이름} 학생 생활교육위원회 안내드립니다.">${esc(editDraft.body)}</textarea>
                <button type="button" class="m-btn m-btn-emerald" id="m-sms-ed-save" ${syncingSms ? 'disabled' : ''}>
                  ${syncingSms ? '구글 시트에 저장 중...' : '저장 및 구글 시트 동기화'}
                </button>
              </div>` : ''}

            <div>
              <div class="m-card-head" style="margin-bottom:4px;">
                <span style="font-size:11.5px;font-weight:800;color:#475569;">보낼 내용 (직접 수정 가능)</span>
                <span id="m-sms-char-cnt" style="font-size:10.5px;color:#64748b;">${bodyText.length}자</span>
              </div>
              <textarea id="m-sms-body" class="m-textarea" rows="4" placeholder="전송할 문자 또는 공지 내용을 입력하거나 위 문구를 선택하세요...">${esc(bodyText)}</textarea>
            </div>

            <div class="m-row" style="gap:7px;">
              <button type="button" class="m-btn m-btn-soft-sky" id="m-sms-copy" style="flex:1;">📋 문구 복사</button>
              ${canSendSms
                ? `<a class="m-btn m-btn-primary" id="m-sms-send-link" href="${esc(targetHref)}" style="flex:1.4;">${esc(sendBtnLabel)}</a>`
                : `<button type="button" class="m-btn" disabled style="flex:1.4;">${esc(sendBtnLabel)}</button>`}
            </div>
            ${mode === 'group' ? '<div style="font-size:11px;color:#64748b;line-height:1.45;">• 선택한 학생의 학부모/학생 번호로 기기 기본 문자 앱이 열립니다. 카톡·알림장에는 <strong>[📋 문구 복사]</strong>를 이용하세요.</div>' : ''}
          </div>
        </div>`;

      const closeModal = () => { modalRoot.innerHTML = ''; };
      modalRoot.querySelector('#m-sms-close').onclick = closeModal;
      modalRoot.querySelector('#m-sms-bg').onclick = (e) => { if (e.target.id === 'm-sms-bg') closeModal(); };

      const selAllBtn = modalRoot.querySelector('#m-sms-sel-all');
      if (selAllBtn) selAllBtn.onclick = () => { allStudentKeys.forEach((k) => selectedKeys.add(k)); drawSmsModal(); };
      const selNoneBtn = modalRoot.querySelector('#m-sms-sel-none');
      if (selNoneBtn) selNoneBtn.onclick = () => { selectedKeys.clear(); drawSmsModal(); };
      const selAttBtn = modalRoot.querySelector('#m-sms-sel-att');
      if (selAttBtn) selAttBtn.onclick = () => {
        selectedKeys.clear();
        attChangedKeys.forEach((k) => selectedKeys.add(k));
        if (attChangedKeys.size === 0) showToast('선택일에 출결 변동 학생이 없습니다.', 'info');
        drawSmsModal();
      };
      modalRoot.querySelectorAll('[data-sms-st]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.smsSt;
          if (selectedKeys.has(k)) selectedKeys.delete(k);
          else selectedKeys.add(k);
          drawSmsModal();
        };
      });

      modalRoot.querySelectorAll('[data-sms-rec]').forEach((b) => {
        b.onclick = () => {
          recipient = b.dataset.smsRec;
          if (selectedKind === 'auto') bodyText = computeBody();
          drawSmsModal();
        };
      });
      modalRoot.querySelectorAll('[data-sms-auto]').forEach((b) => {
        b.onclick = () => {
          selectedKind = 'auto';
          selectedId = b.dataset.smsAuto;
          bodyText = computeBody();
          editorMode = null;
          drawSmsModal();
        };
      });
      modalRoot.querySelectorAll('[data-sms-custom]').forEach((b) => {
        b.onclick = () => {
          selectedKind = 'custom';
          selectedId = b.dataset.smsCustom;
          bodyText = computeBody();
          editorMode = null;
          drawSmsModal();
        };
      });

      const addOpenBtn = modalRoot.querySelector('#m-sms-add-open');
      if (addOpenBtn) addOpenBtn.onclick = () => {
        editorMode = 'new';
        editDraft = { id: '', title: '', target: mode === 'group' ? 'group' : (recipient === 'student' ? 'student' : 'parent'), body: '' };
        drawSmsModal();
      };
      const editCurBtn = modalRoot.querySelector('#m-sms-edit-cur');
      if (editCurBtn && selectedCustom) editCurBtn.onclick = () => {
        editorMode = 'edit';
        editDraft = { id: selectedCustom.id, title: selectedCustom.title, target: selectedCustom.target || 'parent', body: selectedCustom.body };
        drawSmsModal();
      };
      const delCurBtn = modalRoot.querySelector('#m-sms-del-cur');
      if (delCurBtn && selectedCustom) delCurBtn.onclick = async () => {
        if (!confirm(`"${selectedCustom.title}" 문구를 삭제할까요?`)) return;
        syncingSms = true;
        const ts = utcNowIso();
        S.customSmsList = S.customSmsList.map((item) =>
          item.id === selectedCustom.id ? { ...item, status: 'deleted', updatedAt: ts } : item
        );
        const rem = getActiveCustomSmsList();
        if (rem.length > 0) {
          selectedKind = 'custom';
          selectedId = rem[0].id;
        } else if (mode === 'single') {
          selectedKind = 'auto';
          selectedId = autoRecommendedKey || 'parent';
        } else {
          selectedKind = 'blank';
          selectedId = '';
        }
        bodyText = computeBody();
        syncingSms = false;
        enqueueCustomSmsSync();
        showToast('문구를 삭제했습니다. 백그라운드에서 시트에 반영됩니다.', 'info');
        drawSmsModal();
      };

      const edCancel = modalRoot.querySelector('#m-sms-ed-cancel');
      if (edCancel) edCancel.onclick = () => { editorMode = null; drawSmsModal(); };
      const edTitle = modalRoot.querySelector('#m-sms-ed-title');
      if (edTitle) edTitle.oninput = (e) => { editDraft.title = e.target.value; };
      const edTarget = modalRoot.querySelector('#m-sms-ed-target');
      if (edTarget) edTarget.onchange = (e) => { editDraft.target = e.target.value; };
      const edBody = modalRoot.querySelector('#m-sms-ed-body');
      if (edBody) edBody.oninput = (e) => { editDraft.body = e.target.value; };
      modalRoot.querySelectorAll('[data-sms-ins]').forEach((b) => {
        b.onclick = () => {
          const token = b.dataset.smsIns;
          const ta = modalRoot.querySelector('#m-sms-ed-body');
          if (ta) {
            const pos = ta.selectionStart ?? ta.value.length;
            const end = ta.selectionEnd ?? ta.value.length;
            ta.value = ta.value.slice(0, pos) + token + ta.value.slice(end);
            editDraft.body = ta.value;
            ta.focus();
            ta.setSelectionRange(pos + token.length, pos + token.length);
          } else {
            editDraft.body = (editDraft.body || '') + token;
          }
        };
      });
      const edSave = modalRoot.querySelector('#m-sms-ed-save');
      if (edSave) edSave.onclick = async () => {
        const title = String(editDraft.title || '').trim();
        const body = String(editDraft.body || '').trim();
        if (!title || !body) {
          showToast('문구 이름과 내용을 모두 입력하세요.', 'error');
          return;
        }
        syncingSms = true;
        const ts = utcNowIso();
        const itemId = editorMode === 'edit' && editDraft.id ? editDraft.id : `csms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const entry = {
          id: itemId,
          title,
          target: editDraft.target || 'parent',
          body,
          updatedAt: ts,
          status: 'active',
        };
        S.customSmsList = mergeCustomSmsLists(S.customSmsList, [entry]);
        selectedKind = 'custom';
        selectedId = itemId;
        bodyText = renderSmsTemplate(body, ctx);
        editorMode = null;
        syncingSms = false;
        enqueueCustomSmsSync();
        showToast(`"${title}" 문구 저장됨 (백그라운드 시트 반영 중)`, 'success');
        drawSmsModal();
      };

      const bodyTa = modalRoot.querySelector('#m-sms-body');
      if (bodyTa) bodyTa.oninput = (e) => {
        bodyText = e.target.value;
        const cntEl = modalRoot.querySelector('#m-sms-char-cnt');
        if (cntEl) cntEl.textContent = `${bodyText.length}자`;
        const sendA = modalRoot.querySelector('#m-sms-send-link');
        if (sendA && canSendSms) {
          const curPhones = resolveActivePhones();
          sendA.href = curPhones.length === 1 ? buildSmsHref(curPhones[0], bodyText) : buildGroupSmsHref(curPhones, bodyText);
        }
      };

      const copyBtn = modalRoot.querySelector('#m-sms-copy');
      if (copyBtn) copyBtn.onclick = async () => {
        const txt = String(bodyText || '').trim();
        if (!txt) { showToast('복사할 내용이 비어 있습니다.', 'error'); return; }
        try {
          await navigator.clipboard.writeText(txt);
          showToast('문구를 클립보드에 복사했습니다.', 'success');
        } catch {
          const ta = modalRoot.querySelector('#m-sms-body');
          if (ta) { ta.select(); document.execCommand('copy'); }
          showToast('문구를 복사했습니다.', 'success');
        }
      };
    };

    drawSmsModal();
  }

  function openQrGeneratorModal(initialText = '', initialTitle = '') {
    try { window.history.pushState({ stsModal: true, tab: S.activeTab }, ''); } catch {}
    let qrText = String(initialText || '').trim() || `${window.location.origin}${window.location.pathname}`;
    let qrTitle = String(initialTitle || '').trim();
    let qrColor = '#0f172a';
    const colors = [
      { hex: '#0f172a', lbl: '블랙' },
      { hex: '#0369a1', lbl: '블루' },
      { hex: '#047857', lbl: '그린' },
      { hex: '#4338ca', lbl: '인디고' },
    ];

    const renderPreview = () => {
      const box = modalRoot.querySelector('#m-qr-preview');
      if (!box) return;
      if (!window.MobileQR) {
        box.innerHTML = '<div style="color:#be123c;font-size:12px;">QR 모듈을 불러오지 못했습니다.</div>';
        return;
      }
      const txt = String(qrText || '').trim();
      if (!txt) {
        box.innerHTML = '<div style="color:#94a3b8;font-size:12.5px;padding:36px 8px;">링크나 문구를 입력하면 즉시 QR 코드가 생성됩니다.</div>';
        return;
      }
      try {
        box.innerHTML = window.MobileQR.renderSvg(txt, { fg: qrColor, bg: '#ffffff', title: qrTitle });
      } catch (err) {
        box.innerHTML = `<div style="color:#be123c;font-size:12px;padding:18px;">${esc(err.message || 'QR 생성 오류')}</div>`;
      }
    };

    const drawQrModal = () => {
      const sheetUrl = S.cfg.sheetId ? `https://docs.google.com/spreadsheets/d/${S.cfg.sheetId}/edit` : '';
      modalRoot.innerHTML = `
        <div class="m-modal-bg" id="m-qr-bg">
          <div class="m-modal" style="max-height:92vh;overflow:auto;">
            <div class="m-row">
              <strong style="font-size:15px;">🔗 모바일 QR 코드 생성기</strong>
              <button type="button" class="m-btn m-btn-sm" id="m-qr-close">닫기</button>
            </div>

            <div class="m-wrap" style="gap:5px;">
              <button type="button" class="m-btn m-btn-sm m-btn-soft-sky" id="m-qr-p-app">📱 모바일 앱 주소</button>
              ${sheetUrl ? '<button type="button" class="m-btn m-btn-sm m-btn-soft-emerald" id="m-qr-p-sheet">📊 통합 시트</button>' : ''}
              <button type="button" class="m-btn m-btn-sm" id="m-qr-p-clear">지우기</button>
            </div>

            <div style="display:flex;flex-direction:column;gap:6px;">
              <label style="font-size:11.5px;font-weight:800;color:#475569;">링크(URL) 또는 안내 문구</label>
              <input id="m-qr-text" class="m-input" placeholder="https://... 또는 학생 안내 텍스트" value="${esc(qrText)}" />
              <label style="font-size:11.5px;font-weight:800;color:#475569;">하단 제목 캡션 (선택)</label>
              <input id="m-qr-title" class="m-input" placeholder="예: 학급 설문 참여하기" value="${esc(qrTitle)}" />
            </div>

            <div class="m-wrap" style="gap:6px;align-items:center;">
              <span style="font-size:11.5px;font-weight:800;color:#475569;">색상:</span>
              ${colors.map((c) => `
                <button type="button" class="m-btn m-btn-sm ${qrColor === c.hex ? 'm-btn-primary' : ''}" data-qr-col="${c.hex}" style="${qrColor === c.hex ? '' : `border-color:${c.hex};color:${c.hex};`}">
                  ● ${c.lbl}
                </button>`).join('')}
            </div>

            <div id="m-qr-preview" style="width:100%;max-width:250px;margin:2px auto;padding:10px;background:#fff;border:1px solid #cbd5e1;border-radius:14px;text-align:center;"></div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" class="m-btn m-btn-primary" id="m-qr-dl">💾 PNG 이미지 저장</button>
              <button type="button" class="m-btn m-btn-soft-sky" id="m-qr-copy">📋 텍스트 복사</button>
            </div>
            <div style="font-size:11px;color:#64748b;text-align:center;">인터넷 연결 없이 오프라인에서도 즉시 고화질 QR을 생성합니다.</div>
          </div>
        </div>`;

      renderPreview();
      modalRoot.querySelector('#m-qr-bg').onclick = (e) => { if (e.target.id === 'm-qr-bg') modalRoot.innerHTML = ''; };
      modalRoot.querySelector('#m-qr-close').onclick = () => { modalRoot.innerHTML = ''; };
      const txtEl = modalRoot.querySelector('#m-qr-text');
      const ttlEl = modalRoot.querySelector('#m-qr-title');
      txtEl.oninput = (e) => { qrText = e.target.value; renderPreview(); };
      ttlEl.oninput = (e) => { qrTitle = e.target.value; renderPreview(); };
      modalRoot.querySelector('#m-qr-p-app').onclick = () => {
        qrText = `${window.location.origin}${window.location.pathname}`;
        qrTitle = '스마트 교무실 모바일';
        drawQrModal();
      };
      const sheetBtn = modalRoot.querySelector('#m-qr-p-sheet');
      if (sheetBtn) sheetBtn.onclick = () => {
        qrText = sheetUrl;
        qrTitle = S.cfg.sheetTitle || '학급 통합 구글 시트';
        drawQrModal();
      };
      modalRoot.querySelector('#m-qr-p-clear').onclick = () => {
        qrText = '';
        qrTitle = '';
        drawQrModal();
      };
      modalRoot.querySelectorAll('[data-qr-col]').forEach((b) => {
        b.onclick = () => { qrColor = b.dataset.qrCol; drawQrModal(); };
      });
      modalRoot.querySelector('#m-qr-dl').onclick = () => {
        const txt = String(qrText || '').trim();
        if (!txt || !window.MobileQR) { showToast('QR로 만들 내용을 먼저 입력해 주세요.', 'error'); return; }
        try {
          const canvas = document.createElement('canvas');
          window.MobileQR.renderToCanvas(canvas, txt, { fg: qrColor, bg: '#ffffff', title: qrTitle, size: 720 });
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `qr_${(qrTitle || 'smart_teacher').replace(/[^a-zA-Z0-9가-힣_-]/g, '_').slice(0, 24)}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('QR 코드 PNG 이미지를 저장했습니다.', 'success');
        } catch (err) {
          showToast(err.message || 'PNG 저장 실패', 'error');
        }
      };
      modalRoot.querySelector('#m-qr-copy').onclick = async () => {
        const txt = String(qrText || '').trim();
        if (!txt) { showToast('복사할 내용이 없습니다.', 'error'); return; }
        try {
          await navigator.clipboard.writeText(txt);
          showToast('내용을 클립보드에 복사했습니다.', 'success');
        } catch {
          showToast(txt, 'info');
        }
      };
    };
    drawQrModal();
  }

  // ==================== Tab Renderers ====================

  function renderAttSyncChip(stKey, date) {
    if (S.demoMode) return '';
    const key = `${stKey}|${date}`;
    const st = S.syncStateByKey[key];
    if (st === 'pending') return '<span class="m-sync-chip is-pending">⏳ 반영대기</span>';
    if (st === 'syncing') return '<span class="m-sync-chip is-syncing">🔄 시트반영중</span>';
    if (st === 'error') return '<span class="m-sync-chip is-err">⚠ 미반영</span>';
    if (st === 'synced') return '<span class="m-sync-chip is-ok">✓ 시트됨</span>';
    return '';
  }

  function renderSyncStatusBanner() {
    if (S.demoMode) return '';
    const totalPending = getTotalPendingCount();
    const isSyncingAny = S.attSyncStatus === 'syncing' || S.bgSyncStatus === 'syncing';
    const hasErrorAny = (S.attSyncStatus === 'error' && S.attQueue.length > 0) || (S.bgSyncStatus === 'error' && getPendingNonAttCount() > 0);
    if (isSyncingAny) {
      const parts = [];
      if (S.attQueue.length) parts.push(`출결 ${S.attQueue.length}건`);
      if (S.bgSyncLabel) parts.push(S.bgSyncLabel);
      else if (getPendingNonAttCount() > 0) parts.push(`작업 ${getPendingNonAttCount()}건`);
      return `
        <div class="m-sync-banner is-syncing">
          <span>🔄 ${esc(parts.join(' · ') || `${totalPending}건`)} 백그라운드 반영 중... (계속 작업 가능)</span>
        </div>`;
    }
    if (hasErrorAny) {
      const errTxt = S.attSyncError || S.bgSyncError || '네트워크/로그인 확인';
      return `
        <div class="m-sync-banner is-error">
          <span style="min-width:0;flex:1;">⚠ 구글 미반영 ${totalPending}건 (${esc(errTxt)})</span>
          <button class="m-btn m-btn-sm m-btn-rose" id="sync-flush-now">다시 시도</button>
        </div>`;
    }
    if (totalPending > 0) {
      return `
        <div class="m-sync-banner is-pending">
          <span>⏳ 구글 반영 대기 ${totalPending}건 · 백그라운드 자동 반영 예정</span>
          <button class="m-btn m-btn-sm m-btn-soft-amber" id="sync-flush-now">지금 반영</button>
        </div>`;
    }
    if (S.sessionExpired && S.user) {
      return `
        <div class="m-sync-banner is-auth">
          <span>🔑 로그인 세션 만료 (${esc(S.user.email || S.user.name)}) · 캐시 보기 중</span>
          <button class="m-btn m-btn-sm m-btn-primary" id="banner-reconnect-btn">원터치 재연결</button>
        </div>`;
    }
    if (S.sessionExpiringSoon && S.user && !S.sessionExpired) {
      return `
        <div class="m-sync-banner is-pending">
          <span>⏰ 구글 로그인 세션이 곧 만료됩니다</span>
          <button class="m-btn m-btn-sm m-btn-primary" id="banner-reconnect-btn">1초 연장</button>
        </div>`;
    }
    return '';
  }

  async function triggerPwaInstall() {
    if (!S.deferredInstallPrompt) {
      showToast(S.isIos ? 'Safari 하단 공유(↑) → [홈 화면에 추가]를 선택해 주세요.' : '브라우저 메뉴(⋮)에서 [앱 설치] 또는 [홈 화면에 추가]를 선택하세요.', 'info');
      return;
    }
    try {
      S.deferredInstallPrompt.prompt();
      const choice = await S.deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        showToast('스마트 교무실 앱 설치를 시작합니다!', 'success');
        S.deferredInstallPrompt = null;
        render();
      }
    } catch {
      showToast('브라우저 메뉴에서 [앱 설치]를 선택해 주세요.', 'info');
    }
  }

  function navigateTab(nextTab, opts = {}) {
    const { fromPop = false } = opts;
    if (!nextTab) return;
    if (nextTab === S.activeTab) return;
    if (S.voiceListening) stopCounselingVoice(true);
    if (!fromPop) {
      if (S.tabHistory[S.tabHistory.length - 1] !== S.activeTab) {
        S.tabHistory.push(S.activeTab);
        if (S.tabHistory.length > 30) S.tabHistory.shift();
      }
      try { window.history.pushState({ stsNav: true, tab: nextTab }, ''); } catch {}
    }
    S.activeTab = nextTab;
    render();
    window.scrollTo(0, 0);
  }

  function eventTimeSortKey(ev) {
    const t = String(ev?.time || '').trim();
    if (!t || t === '종일') return '00:00';
    const m = t.match(/(\d{1,2}):(\d{2})/);
    if (m) return `${String(m[1]).padStart(2, '0')}:${m[2]}`;
    return '23:59';
  }

  function sortEventsChrono(list) {
    return [...(list || [])].sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
      || eventTimeSortKey(a).localeCompare(eventTimeSortKey(b))
      || (b.prio || 0) - (a.prio || 0)
      || String(a.title || '').localeCompare(String(b.title || ''))
    );
  }

  function sortTodosChrono(list) {
    return [...(list || [])].sort((a, b) => {
      if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
      const da = String(a.dueDate || '').trim() || '9999-99-99';
      const db = String(b.dueDate || '').trim() || '9999-99-99';
      return da.localeCompare(db) || String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  function compressMobileScheduleEvents(list) {
    const sorted = sortEventsChrono(list);
    const out = [];
    for (const ev of sorted) {
      const start = String(ev.date || '').slice(0, 10);
      const end = String(ev.endDate || start).slice(0, 10) >= start ? String(ev.endDate || start).slice(0, 10) : start;
      const isAllDay = !ev.time || ev.time === '종일';
      const prev = out[out.length - 1];
      if (
        isAllDay
        && prev
        && (!prev.time || prev.time === '종일')
        && prev.kind === ev.kind
        && normalizeEventKey(prev.title) === normalizeEventKey(ev.title)
        && shiftDate(prev.endDate || prev.date, 1) >= start
      ) {
        if (end > (prev.endDate || prev.date)) prev.endDate = end;
        continue;
      }
      out.push({ ...ev, date: start, endDate: end });
    }
    return sortEventsChrono(out);
  }

  function getUnifiedScheduleEvents(opts = {}) {
    const { fromDate = '', toDate = '', expandRanges = false } = opts;
    const td = todayStr();
    const pendingTodos = S.todos.filter((t) => t.status !== 'deleted' && !t.completed);
    const todoTitleSet = new Set(pendingTodos.map((t) => `${t.dueDate || ''}|${normalizeEventKey(t.title)}`));
    const baseYr = Number((fromDate || td).slice(0, 4)) || new Date().getFullYear();
    const hMap = { ...getKrHolidaysMap(baseYr - 1), ...getKrHolidaysMap(baseYr), ...getKrHolidaysMap(baseYr + 1) };
    const raw = [];
    for (const h of Object.values(hMap)) {
      if (fromDate && h.date < fromDate) continue;
      if (toDate && h.date > toDate) continue;
      raw.push({ date: h.date, endDate: h.date, title: h.name, tag: '공휴일', bg: '#ffe4e6', fg: '#be123c', prio: 4, kind: 'holiday' });
    }
    for (const ev of [...(S.schoolEvents || []), ...(S.neisSchoolEvents || [])]) {
      const dStart = String(ev.date || '').slice(0, 10);
      const dEndRaw = String(ev.endDate || dStart).slice(0, 10);
      const dEnd = dEndRaw >= dStart ? dEndRaw : dStart;
      if (!dStart) continue;
      if (fromDate && dEnd < fromDate) continue;
      if (toDate && dStart > toDate) continue;
      const cleanT = stripEventPrefix(ev.title);
      if (!cleanT) continue;
      if (expandRanges && dEnd > dStart) {
        let cur = fromDate && fromDate > dStart ? fromDate : dStart;
        const limitEnd = toDate && toDate < dEnd ? toDate : dEnd;
        let guard = 0;
        while (cur <= limitEnd && guard < 90) {
          raw.push({ date: cur, endDate: cur, title: cleanT, tag: '학사', bg: '#e0e7ff', fg: '#3730a3', prio: 3, kind: 'school' });
          cur = shiftDate(cur, 1);
          guard += 1;
        }
      } else {
        raw.push({ date: dStart, endDate: dEnd, title: cleanT, tag: '학사', bg: '#e0e7ff', fg: '#3730a3', prio: 3, kind: 'school' });
      }
    }
    for (const adm of S.admissions || []) {
      if (adm[0] !== '일정') continue;
      const d = String(adm[1] || '').slice(0, 10);
      if (!d || (fromDate && d < fromDate) || (toDate && d > toDate)) continue;
      raw.push({ date: d, endDate: d, title: stripEventPrefix(adm[2]), tag: adm[3] || '대입', bg: '#ede9fe', fg: '#6d28d9', prio: 3, kind: 'admission' });
    }
    for (const ev of S.calendarEvents || []) {
      const d = String(ev.date || '').slice(0, 10);
      if (!d || (fromDate && d < fromDate) || (toDate && d > toDate)) continue;
      const rawT = String(ev.title || '');
      const cleanT = stripEventPrefix(rawT);
      if (!cleanT) continue;
      if (rawT.startsWith('[할일]') && todoTitleSet.has(`${d}|${normalizeEventKey(cleanT)}`)) continue;
      const tag = rawT.startsWith('[학사]') ? '학사' : rawT.startsWith('[대입]') ? '대입' : rawT.startsWith('[할일]') ? '할일' : '구글';
      const prio = tag === '구글' ? 1 : 2;
      raw.push({
        id: ev.id,
        date: d,
        endDate: d,
        time: ev.time || '종일',
        title: cleanT,
        tag,
        bg: tag === '구글' ? '#d1fae5' : '#e0e7ff',
        fg: tag === '구글' ? '#065f46' : '#3730a3',
        prio,
        kind: 'google',
      });
    }
    const deduped = dedupScheduleItems(raw);
    return expandRanges ? sortEventsChrono(deduped) : compressMobileScheduleEvents(deduped);
  }

  function renderHomeTab() {
    const td = todayStr();
    const activeRecs = Object.values(S.attMap).filter((r) => r.status !== 'deleted');
    const todayRecs = activeRecs.filter((r) => r.date === td);
    const pendingTodos = sortTodosChrono(S.todos.filter((t) => t.status !== 'deleted' && !t.completed));
    const dowNames = ['일', '월', '화', '수', '목', '금', '토'];
    const nowDow = new Date(`${td}T00:00:00`).getDay();
    const ttDay = nowDow >= 1 && nowDow <= 5 ? dowNames[nowDow] : '월';
    const ttDayLabel = nowDow >= 1 && nowDow <= 5 ? `오늘(${ttDay}요일)` : '다가오는 월요일';

    const horizon = shiftDate(td, 90);
    const upcomingEvs = getUnifiedScheduleEvents({ fromDate: td, toDate: horizon });

    const attSnippet = todayRecs.length === 0
      ? '전원 정상 출석'
      : todayRecs.slice(0, 2).map((r) => `${r.name}(${r.type})`).join(', ') + (todayRecs.length > 2 ? ` 외 ${todayRecs.length - 2}` : '');
    const evSnippet = upcomingEvs.length === 0 ? '일정 없음' : upcomingEvs[0].title;
    const tdSnippet = pendingTodos.length === 0 ? '할일 없음' : pendingTodos[0].title;

    const renderMeals = () => {
      if (!S.cfg.schoolCode) {
        return `<div class="m-empty">학교가 아직 지정되지 않았습니다. <button class="m-btn m-btn-sm m-btn-soft-sky" data-mh-tab="sync" style="margin-left:4px;">학교 지정하기</button></div>`;
      }
      const renderMealNutri = (m) => `
        <div class="m-wrap" style="gap:5px;">
          <span class="m-pill" style="background:#d1fae5;color:#065f46;">${esc(m.type)}</span>
          ${m.calories ? `<span class="m-nutri-pill m-nutri-cal">🔥 ${esc(m.calories)}</span>` : ''}
          ${m.protein ? `<span class="m-nutri-pill m-nutri-pro">💪 단백질 ${esc(m.protein)}</span>` : ''}
        </div>`;
      if (S.mealViewMode === 'week') {
        if (S.mealsWeekStatus === 'loading') {
          return '<div class="m-empty">이번 주(월~금) 식단을 불러오는 중...</div>';
        }
        const weekDays = getWeekMonFri(S.mealDate || td);
        return `
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${weekDays.map((dIso) => {
              const list = S.mealsCacheByDate[dIso] || [];
              const lunch = list.find((x) => x.type === '중식') || list[0];
              const isSel = dIso === S.mealDate;
              return `
                <div style="padding:8px 10px;background:${isSel ? '#f0fdf4' : '#fff'};border:1px solid ${isSel ? '#34d399' : '#a7f3d0'};border-radius:10px;font-size:12px;color:#064e3b;display:flex;flex-direction:column;gap:4px;">
                  <div class="m-row">
                    <strong>${esc(formatDateDay(dIso).slice(5))}</strong>
                    ${lunch ? `<div class="m-wrap" style="gap:4px;">${lunch.calories ? `<span class="m-nutri-pill m-nutri-cal">🔥 ${esc(lunch.calories)}</span>` : ''}${lunch.protein ? `<span class="m-nutri-pill m-nutri-pro">💪 ${esc(lunch.protein)}</span>` : ''}</div>` : '<span style="font-size:11px;color:#94a3b8;">급식 없음</span>'}
                  </div>
                  ${lunch ? `<div style="font-size:11.5px;color:#065f46;line-height:1.45;">${esc(lunch.menu.split('\n').map((x) => x.replace(/\s*\([0-9.]+\)/g, '').trim()).filter(Boolean).join(' · '))}</div>` : ''}
                </div>`;
            }).join('')}
          </div>`;
      }
      if (S.mealStatus === 'loading') {
        return '<div class="m-empty">나이스(NEIS)에서 급식을 불러오는 중...</div>';
      }
      if (S.mealStatus === 'error') {
        return '<div class="m-empty">급식 정보를 불러오지 못했습니다. [↻] 버튼을 눌러 다시 시도해 주세요.</div>';
      }
      const curMeals = S.mealsCacheByDate[S.mealDate] || S.mealsToday || [];
      if (!curMeals || curMeals.length === 0) {
        return `<div class="m-empty">${esc(formatDateDay(S.mealDate))} 등록된 급식이 없습니다. (방학·휴업 또는 미등록)</div>`;
      }
      return curMeals.map((m) => `
        <div style="padding:8px 10px;background:#fff;border:1px solid #a7f3d0;border-radius:10px;font-size:12px;color:#064e3b;display:flex;flex-direction:column;gap:5px;">
          ${renderMealNutri(m)}
          <span style="white-space:pre-line;line-height:1.5;">${esc(m.menu)}</span>
        </div>`).join('');
    };

    const liveStatus = computeLivePeriodStatus();
    const mealDateLbl = S.mealDate === td ? '오늘' : formatDateDay(S.mealDate).slice(5);

    return `
      <div class="m-home-hero">
        <div style="font-size:11.5px;color:#93c5fd;font-weight:800;">모바일 통합 교무 대시보드 · ${esc(S.cfg.sheetTitle || '스마트 교무실')} (${S.students.length}명)</div>
        <div style="font-size:17px;font-weight:900;">${esc(formatDateDay(td))}</div>
        <div class="m-countdown-bar" id="mh-countdown-bar">
          <span id="mh-countdown-text">${esc(liveStatus.icon)} ${esc(liveStatus.text)}</span>
          <button type="button" class="m-btn m-btn-sm" data-mh-tab="sync" style="padding:2px 7px;font-size:10.5px;background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.28);color:#fff;">시각</button>
        </div>
        <div class="m-wrap">
          <button class="m-btn m-btn-sm" id="mh-go-att" style="background:#38bdf8;border-color:#38bdf8;color:#0f172a;font-weight:900;">출결 입력 바로가기 →</button>
          <button class="m-btn m-btn-sm" id="mh-open-qr" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.3);color:#fff;">🔗 QR 생성</button>
          ${!S.user ? `<button class="m-btn m-btn-sm" id="mh-go-sync" style="background:rgba(255,255,255,0.18);border-color:rgba(255,255,255,0.3);color:#fff;">구글 연동/로그인</button>` : ''}
        </div>
      </div>

      <div class="m-stat-grid">
        <div class="m-stat-box" data-mh-tab="attendance" style="cursor:pointer;background:#f0f9ff;border-color:#bae6fd;">
          <strong>${todayRecs.length}명</strong>
          <span>출결 변동</span>
          <div style="font-size:10.5px;color:#0369a1;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(attSnippet)}</div>
        </div>
        <div class="m-stat-box" data-mh-tab="schedule" style="cursor:pointer;background:#eef2ff;border-color:#c7d2fe;">
          <strong>${upcomingEvs.length}건</strong>
          <span>다가오는 일정</span>
          <div style="font-size:10.5px;color:#4338ca;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(evSnippet)}</div>
        </div>
        <div class="m-stat-box" data-mh-tab="todos" style="cursor:pointer;background:#fffbeb;border-color:#fde68a;">
          <strong>${pendingTodos.length}건</strong>
          <span>미완료 할일</span>
          <div style="font-size:10.5px;color:#92400e;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(tdSnippet)}</div>
        </div>
      </div>

      <div class="m-card" style="background:#ecfdf5;border-color:#a7f3d0;">
        <div class="m-row" style="flex-wrap:wrap;">
          <strong style="font-size:14px;color:#065f46;">🍱 급식 (${esc(S.cfg.schoolName || '학교 미지정')})</strong>
          <div class="m-wrap" style="gap:4px;">
            ${S.cfg.schoolCode ? `
              <button class="m-btn m-btn-sm" id="mh-meal-prev" style="background:#fff;border-color:#6ee7b7;color:#065f46;" title="이전 평일">◀</button>
              <button class="m-btn m-btn-sm" id="mh-meal-today" style="background:#fff;border-color:#6ee7b7;color:#065f46;">${esc(mealDateLbl)}</button>
              <button class="m-btn m-btn-sm" id="mh-meal-next" style="background:#fff;border-color:#6ee7b7;color:#065f46;" title="다음 평일">▶</button>
              <button class="m-btn m-btn-sm ${S.mealViewMode === 'week' ? 'm-btn-emerald' : ''}" id="mh-meal-week" style="${S.mealViewMode === 'week' ? '' : 'background:#fff;border-color:#6ee7b7;color:#065f46;'}">${S.mealViewMode === 'week' ? '일간' : '주간'}</button>
              <button class="m-btn m-btn-sm" id="mh-meal-ref" style="background:#fff;border-color:#6ee7b7;color:#065f46;">↻</button>` : ''}
            <button class="m-btn m-btn-sm" data-mh-tab="sync" style="background:#fff;border-color:#6ee7b7;color:#065f46;">학교</button>
          </div>
        </div>
        ${renderMeals()}
      </div>

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14px;">✅ 오늘의 학급 출결 현황 (${todayRecs.length}명)</strong>
          <button class="m-btn m-btn-sm m-btn-soft-sky" data-mh-tab="attendance">출결 입력</button>
        </div>
        ${todayRecs.length === 0
          ? '<div class="m-empty">오늘 출결 특이사항이 있는 학생이 없습니다.</div>'
          : todayRecs.map((r) => `
            <div class="m-student-item has-rec" data-mh-att="${esc(r.studentId || r.name)}" style="cursor:pointer;">
              <div>
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <strong>${esc(pad2(r.number))} ${esc(r.name)}</strong>
                  ${renderAttSyncChip(r.studentId || r.number || r.name, td)}
                </div>
                ${r.period ? `<span style="font-size:11.5px;color:#64748b;">(${esc(r.period)})</span>` : ''}
                ${r.note ? `<div style="font-size:11px;color:#475569;">${esc(r.note)}</div>` : ''}
              </div>
              <span class="m-pill badge-${esc(r.type)}">${esc(r.type)}·${esc(r.reason)}</span>
            </div>`).join('')}
      </div>

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14px;">📝 미완료 할일 (${pendingTodos.length}건)</strong>
          <button class="m-btn m-btn-sm m-btn-soft-amber" data-mh-tab="todos">전체 보기</button>
        </div>
        ${pendingTodos.length === 0
          ? '<div class="m-empty">남아 있는 미완료 할일이 없습니다.</div>'
          : pendingTodos.slice(0, 5).map((t) => `
            <div class="m-student-item">
              <label style="display:flex;align-items:center;gap:8px;flex:1;cursor:pointer;">
                <input type="checkbox" data-mh-td="${esc(t.id)}" style="width:17px;height:17px;" />
                <span style="font-weight:700;">${esc(t.title)}</span>
              </label>
              ${t.dueDate ? `<span class="m-pill" style="background:#fef3c7;color:#92400e;">${esc(t.dueDate)}</span>` : ''}
            </div>`).join('')}
      </div>

      <div class="m-card">
        <div class="m-card-head">
          <strong class="m-card-title">🗓️ ${esc(ttDayLabel)} 시간표 (${esc(S.ttSemester)}학기)</strong>
          <button class="m-btn m-btn-sm m-btn-soft-sky" data-mh-tab="schedule">전체 보기</button>
        </div>
        <div class="m-wrap" style="justify-content:space-between;">
          <div class="m-wrap" style="gap:4px;">
            <button class="m-btn m-btn-sm ${S.ttSemester === '1' ? 'm-btn-primary' : ''}" data-ttsem="1">1학기</button>
            <button class="m-btn m-btn-sm ${S.ttSemester === '2' ? 'm-btn-primary' : ''}" data-ttsem="2">2학기</button>
          </div>
          <div class="m-wrap" style="gap:4px;">
            <button class="m-btn m-btn-sm ${S.ttView === 'teacher' ? 'm-btn-soft-indigo' : ''}" data-ttview="teacher">내 수업</button>
            <button class="m-btn m-btn-sm ${S.ttView === 'class' ? 'm-btn-soft-emerald' : ''}" data-ttview="class">우리 학급</button>
            <button class="m-btn m-btn-sm ${S.ttView === 'both' ? 'm-btn-soft-sky' : ''}" data-ttview="both">함께</button>
          </div>
        </div>
        ${[1, 2, 3, 4, 5, 6, 7].map((p) => {
          const cell = getTimetableCell(S.ttSemester, ttDay, p);
          const txt = S.ttView === 'teacher'
            ? (cell.teacher || '')
            : S.ttView === 'class'
            ? (cell.classSubj || '')
            : (cell.teacher && cell.classSubj && cell.teacher !== cell.classSubj
              ? `내 수업: ${cell.teacher} · 학급: ${cell.classSubj}`
              : (cell.teacher || cell.classSubj || ''));
          const hasAny = Boolean(txt);
          return `
            <div class="m-student-item" style="padding:7px 10px;background:${hasAny ? '#f0f9ff' : '#f8fafc'};">
              <span class="m-pill" style="background:${hasAny ? '#bae6fd' : '#e2e8f0'};color:${hasAny ? '#0369a1' : '#64748b'};">${p}교시</span>
              <span style="flex:1;font-size:12.5px;font-weight:${hasAny ? '800' : '600'};color:${hasAny ? '#0f172a' : '#94a3b8'};">
                ${esc(txt || '공강 / 미입력')}
              </span>
            </div>`;
        }).join('')}
      </div>

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14px;">📅 다가오는 일정</strong>
          <button class="m-btn m-btn-sm m-btn-soft-indigo" data-mh-tab="schedule">캘린더 열기</button>
        </div>
        ${upcomingEvs.length === 0
          ? '<div class="m-empty">다가오는 일정이 없습니다.</div>'
          : upcomingEvs.slice(0, 6).map((ev) => `
            <div class="m-student-item" style="padding:7px 10px;">
              <span style="font-size:11.5px;font-weight:700;color:#475569;white-space:nowrap;">${esc(formatDateDay(ev.date))}</span>
              <span style="flex:1;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0 6px;">${esc(ev.title)}</span>
              <span class="m-pill" style="background:${ev.bg || '#e0e7ff'};color:${ev.fg || '#3730a3'};">${esc(ev.tag)}</span>
            </div>`).join('')}
      </div>`;
  }

  function renderAttendanceTab() {
    const activeRecs = Object.values(S.attMap).filter((r) => r.status !== 'deleted');
    const dateRecs = activeRecs.filter((r) => r.date === S.selectedDate);
    const missingRecs = activeRecs.filter((r) => isDocRequired(r) && !r.reportSubmitted);
    const holdRecs = activeRecs.filter((r) => r.type === '보류');

    const byStudentOnDate = {};
    for (const r of dateRecs) {
      byStudentOnDate[r.studentId || r.name] = r;
    }

    const q = S.attSearch.trim().toLowerCase();
    const filteredStudents = S.students.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !String(st.number).includes(q) && !st.studentId.includes(q)) return false;
      const rec = byStudentOnDate[st.studentId] || byStudentOnDate[st.name];
      if (S.attFilter === 'today') return Boolean(rec);
      if (S.attFilter === 'missing') return missingRecs.some((r) => r.studentId === st.studentId || r.name === st.name);
      if (S.attFilter === 'hold') return holdRecs.some((r) => r.studentId === st.studentId || r.name === st.name);
      return true;
    });

    const renderMiniCalendar = () => {
      if (!S.showCalendar) return '';
      const yr = Number(S.selectedDate.slice(0, 4));
      const mo = Number(S.selectedDate.slice(5, 7)) - 1;
      const firstDow = new Date(yr, mo, 1).getDay();
      const lastDay = new Date(yr, mo + 1, 0).getDate();
      const countByDate = {};
      for (const r of activeRecs) countByDate[r.date] = (countByDate[r.date] || 0) + 1;
      let cells = '';
      for (let i = 0; i < firstDow; i++) cells += '<div></div>';
      for (let d = 1; d <= lastDay; d++) {
        const iso = `${yr}-${pad2(mo + 1)}-${pad2(d)}`;
        const cnt = countByDate[iso] || 0;
        cells += `<button class="m-cal-cell ${iso === S.selectedDate ? 'is-sel' : ''}" data-cal-d="${iso}">
          <span>${d}</span>
          ${cnt > 0 ? `<span style="font-size:10px;color:#e11d48;font-weight:800;">${cnt}명</span>` : '<span></span>'}
        </button>`;
      }
      return `
        <div class="m-card" style="padding:10px;">
          <div style="font-size:12px;font-weight:800;text-align:center;">${yr}년 ${mo + 1}월 출결 달력</div>
          <div class="m-cal-grid" style="font-size:10.5px;font-weight:800;color:#64748b;text-align:center;">
            <span style="color:#e11d48;">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span style="color:#0284c7;">토</span>
          </div>
          <div class="m-cal-grid">${cells}</div>
        </div>`;
    };

    return `
      <div class="m-card">
        <div class="m-date-bar">
          <button class="m-btn m-btn-sm" id="att-prev">◀</button>
          <input type="date" id="att-date" class="m-input" value="${esc(S.selectedDate)}" />
          <button class="m-btn m-btn-sm m-btn-soft-sky" id="att-today">오늘</button>
          <button class="m-btn m-btn-sm" id="att-next">▶</button>
          <button class="m-btn m-btn-sm ${S.showCalendar ? 'm-btn-primary' : ''}" id="att-cal-tog">📅</button>
        </div>

        <div class="m-stat-grid">
          <div class="m-stat-box"><strong>${dateRecs.length}명</strong><span>선택일 변동</span></div>
          <div class="m-stat-box"><strong style="color:${missingRecs.length ? '#e11d48' : '#059669'};">${missingRecs.length}건</strong><span>미제출 서류</span></div>
          <div class="m-stat-box"><strong style="color:${holdRecs.length ? '#d97706' : '#64748b'};">${holdRecs.length}건</strong><span>보류 확인</span></div>
        </div>

        <div class="m-wrap">
          <button class="m-btn m-btn-sm ${S.attFilter === 'all' ? 'm-btn-primary' : ''}" data-af="all">전체 (${S.students.length})</button>
          <button class="m-btn m-btn-sm ${S.attFilter === 'today' ? 'm-btn-primary' : ''}" data-af="today">선택일 변동 (${dateRecs.length})</button>
          <button class="m-btn m-btn-sm ${S.attFilter === 'missing' ? 'm-btn-rose' : 'm-btn-soft-rose'}" data-af="missing">미제출 (${missingRecs.length})</button>
          <button class="m-btn m-btn-sm ${S.attFilter === 'hold' ? 'm-btn-soft-amber' : ''}" data-af="hold">보류 (${holdRecs.length})</button>
          <button class="m-btn m-btn-sm ${S.quickAttMode ? 'm-btn-emerald' : 'm-btn-soft-indigo'}" id="att-quick-tog">⚡ 빠른입력 ${S.quickAttMode ? 'ON' : 'OFF'}</button>
          <button class="m-btn m-btn-sm m-btn-soft-sky" id="att-group-sms">📢 단체 공지</button>
        </div>
        <input id="att-search" class="m-input" placeholder="번호 또는 이름 검색..." value="${esc(S.attSearch)}" />
      </div>

      ${renderMiniCalendar()}

      ${S.attFilter === 'missing' && missingRecs.length > 0 ? `
        <div class="m-card" style="border-color:#fecdd3;background:#fff1f2;">
          <strong style="font-size:13.5px;color:#be123c;">📄 미제출 서류 원터치 완료 · 안내 문자</strong>
          ${missingRecs.map((r) => {
            const stObj = S.students.find((s) => s.studentId === r.studentId || s.name === r.name);
            const stKey = stObj ? studentKeyOf(stObj) : (r.studentId || r.name);
            return `
              <div class="m-student-item">
                <div>
                  <strong>${esc(r.name)}</strong> <span style="font-size:11.5px;color:#64748b;">${esc(r.date)} · ${esc(r.type)}(${esc(r.reason)})</span>
                </div>
                <div class="m-wrap" style="gap:4px;">
                  <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" data-open-sms-missing="${esc(stKey)}|${esc(r.date)}" title="서류 안내 문자">✉️ 문자</button>
                  <button class="m-btn m-btn-sm m-btn-emerald" data-mark-rep="${esc(r.studentId || r.name)}|${esc(r.date)}">제출 완료 ✓</button>
                </div>
              </div>`;
          }).join('')}
        </div>` : ''}

      <div class="m-card">
        <div class="m-card-head">
          <strong class="m-card-title">학생 출결 (${esc(formatDateDay(S.selectedDate).slice(5))})</strong>
          ${!S.demoMode && S.attQueue.length === 0 && S.attSyncLastAt
            ? `<span class="m-sync-chip is-ok">✓ 동기화 ${esc(S.attSyncLastAt)}</span>`
            : `<span style="font-size:11px;color:#64748b;white-space:nowrap;flex-shrink:0;">${S.quickAttMode ? '⚡ 원터치 입력' : '터치해 입력'}</span>`}
        </div>
        ${S.students.length === 0
          ? '<div class="m-empty">불러온 명렬표가 없습니다.<br/>[연동] 탭에서 구글 로그인 후 통합 시트를 선택해 주세요.</div>'
          : filteredStudents.length === 0
          ? '<div class="m-empty">해당 조건에 맞는 학생이 없습니다.</div>'
          : filteredStudents.map((st) => {
              const stKey = studentKeyOf(st);
              const rec = byStudentOnDate[st.studentId] || byStudentOnDate[st.name];
              const syncChip = rec ? renderAttSyncChip(stKey, S.selectedDate) : (S.syncStateByKey[`${stKey}|${S.selectedDate}`] === 'pending' || S.syncStateByKey[`${stKey}|${S.selectedDate}`] === 'syncing' ? renderAttSyncChip(stKey, S.selectedDate) : '');
              return `
                <div class="m-student-item ${rec ? 'has-rec' : ''}" data-open-st="${esc(stKey)}" style="cursor:pointer;flex-direction:column;align-items:stretch;gap:4px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <strong>${esc(pad2(st.number))} ${esc(st.name)}</strong>
                        ${rec ? `<span class="m-pill badge-${esc(rec.type)}">${esc(rec.type)}·${esc(rec.reason)}${rec.recognitionSubType ? `(${esc(rec.recognitionSubType)})` : ''}</span>` : '<span style="font-size:11.5px;color:#94a3b8;">정상 출석</span>'}
                        ${rec && isDocRequired(rec) ? `<span class="m-pill" style="background:${rec.reportSubmitted ? '#d1fae5' : '#ffe4e6'};color:${rec.reportSubmitted ? '#065f46' : '#be123c'};">${rec.reportSubmitted ? '서류✓' : '서류미제출'}</span>` : ''}
                        ${syncChip}
                      </div>
                      ${rec && (rec.period || rec.note) ? `<div style="font-size:11.5px;color:#475569;margin-top:2px;">${esc(rec.period)}${rec.note ? ` · ${esc(rec.note)}` : ''}</div>` : ''}
                    </div>
                    <div class="m-wrap" style="flex-shrink:0;gap:4px;flex-wrap:nowrap;" onclick="event.stopPropagation()">
                      <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" data-open-sms-st="${esc(stKey)}" title="안내 문자 · 맞춤 문구">✉️</button>
                      ${st.parentPhone || st.studentPhone ? `<button type="button" class="m-btn m-btn-sm" data-open-call-st="${esc(stKey)}" title="보호자·학생 전화 선택">📞</button>` : ''}
                      <button class="m-btn m-btn-sm ${rec ? 'm-btn-soft-sky' : ''}" data-open-st="${esc(stKey)}">${rec ? '수정' : '입력'}</button>
                    </div>
                  </div>
                  ${S.quickAttMode ? `
                    <div class="m-quick-bar" onclick="event.stopPropagation()">
                      ${QUICK_ATT_PRESETS.map((pr) => `<button type="button" class="m-quick-btn ${pr.cls}" data-qatt="${esc(stKey)}|${pr.id}">${esc(pr.label)}</button>`).join('')}
                    </div>` : ''}
                </div>`;
            }).join('')}
      </div>`;
  }

  function renderTodosTab() {
    const active = S.todos.filter((t) => t.status !== 'deleted');
    const pending = sortTodosChrono(active.filter((t) => !t.completed));
    const done = sortTodosChrono(active.filter((t) => t.completed));
    const shown = S.todoFilter === 'pending' ? pending : S.todoFilter === 'done' ? done : sortTodosChrono(active);
    const notifOn = Boolean(S.cfg.todoNotifEnabled && getNotificationPermissionState() === 'granted');

    return `
      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14.5px;">📝 새 할일 추가</strong>
          <button type="button" class="m-btn m-btn-sm ${notifOn || S.cfg.todoCalAlarmAuto ? 'm-btn-soft-emerald' : 'm-btn-soft-amber'}" id="td-open-notif">
            ${notifOn || S.cfg.todoCalAlarmAuto ? `🔔 알림 ON (${esc(S.cfg.todoNotifTime || '08:30')})` : '🔕 휴대폰 알림 설정'}
          </button>
        </div>
        <input id="td-title" class="m-input" placeholder="예: 체험학습 신청서 결재, 학부모 상담 전화" />
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <input type="date" id="td-due" class="m-input" value="${esc(todayStr())}" />
          <input id="td-st" class="m-input" placeholder="연계 학생 (선택)" />
        </div>
        <button class="m-btn m-btn-primary" id="td-add">할일 추가 및 동기화</button>
      </div>

      <div class="m-card">
        <div class="m-wrap">
          <button class="m-btn m-btn-sm ${S.todoFilter === 'pending' ? 'm-btn-primary' : ''}" data-tf="pending">진행중 (${pending.length})</button>
          <button class="m-btn m-btn-sm ${S.todoFilter === 'done' ? 'm-btn-emerald' : ''}" data-tf="done">완료 (${done.length})</button>
          <button class="m-btn m-btn-sm ${S.todoFilter === 'all' ? 'm-btn-soft-indigo' : ''}" data-tf="all">전체 (${active.length})</button>
        </div>
        ${shown.length === 0
          ? '<div class="m-empty">표시할 할일이 없습니다.</div>'
          : shown.map((td) => {
            if (S.todoEditId === td.id) {
              return `
                <div class="m-student-item" style="flex-direction:column;align-items:stretch;gap:7px;background:#f0f9ff;border-color:#38bdf8;">
                  <input id="td-ed-title" class="m-input" value="${esc(td.title)}" placeholder="할일 제목" />
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                    <input type="date" id="td-ed-due" class="m-input" value="${esc(td.dueDate || '')}" />
                    <input id="td-ed-st" class="m-input" value="${esc(td.studentName || '')}" placeholder="연계 학생 (선택)" />
                  </div>
                  <div style="display:flex;justify-content:flex-end;gap:6px;">
                    <button type="button" class="m-btn m-btn-sm" id="td-ed-cancel">취소</button>
                    <button type="button" class="m-btn m-btn-sm m-btn-primary" id="td-ed-save">저장 · 동기화</button>
                  </div>
                </div>`;
            }
            return `
              <div class="m-student-item">
                <label style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer;">
                  <input type="checkbox" data-td-tog="${esc(td.id)}" ${td.completed ? 'checked' : ''} style="width:18px;height:18px;flex-shrink:0;" />
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:800;${td.completed ? 'text-decoration:line-through;color:#94a3b8;' : ''}">${esc(td.title)}</div>
                    <div style="font-size:11px;color:#64748b;">
                      ${td.dueDate ? `마감 ${esc(td.dueDate)}` : ''} ${td.studentName ? `· ${esc(td.studentName)}` : ''}
                    </div>
                  </div>
                </label>
                <div style="display:flex;gap:4px;flex-shrink:0;">
                  ${!td.completed ? `<button type="button" class="m-btn m-btn-sm m-btn-soft-amber" data-td-alarm="${esc(td.id)}" title="구글 캘린더 정시 푸시 알림 등록">🔔</button>` : ''}
                  <button type="button" class="m-btn m-btn-sm m-btn-soft-sky" data-td-edit="${esc(td.id)}">수정</button>
                  <button type="button" class="m-btn m-btn-sm m-btn-soft-rose" data-td-del="${esc(td.id)}">삭제</button>
                </div>
              </div>`;
          }).join('')}
      </div>`;
  }

  function renderCounselingTab() {
    const q = S.cnSearch.trim().toLowerCase();
    const filtered = S.students.filter((s) => !q || s.name.toLowerCase().includes(q) || String(s.number).includes(q));
    if (!S.cnStudentKey && filtered.length > 0) S.cnStudentKey = studentKeyOf(filtered[0]);
    const picked = S.students.find((s) => studentKeyOf(s) === S.cnStudentKey) || filtered[0] || null;
    const pickedIdx = picked ? S.students.findIndex((s) => studentKeyOf(s) === studentKeyOf(picked)) : -1;
    const cnCountByStudent = {};
    for (const c of S.counseling) {
      if (c.status === 'deleted') continue;
      if (c.studentId) cnCountByStudent[c.studentId] = (cnCountByStudent[c.studentId] || 0) + 1;
      if (c.name) cnCountByStudent[c.name] = (cnCountByStudent[c.name] || 0) + 1;
    }
    const recs = picked
      ? S.counseling.filter((c) => c.status !== 'deleted' && (c.studentId === picked.studentId || c.name === picked.name))
      : [];
    const showGrid = S.cnPickerOpen || !picked;

    return `
      <div class="m-card">
        <div class="m-card-head">
          <strong class="m-card-title">💬 학생 상담 · 연락처</strong>
          <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
            <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="cn-group-sms">📢 단체 공지</button>
            ${S.students.length > 0 ? `<button class="m-btn m-btn-sm ${showGrid ? 'm-btn-primary' : 'm-btn-soft-sky'}" id="cn-toggle-picker">${showGrid ? '접기 ▲' : '학생 선택 ▾'}</button>` : ''}
          </div>
        </div>
        ${picked ? `
          <div class="m-row" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:11px;padding:8px 10px;">
            <button class="m-btn m-btn-sm" id="cn-prev-st" ${pickedIdx <= 0 ? 'disabled' : ''}>◀</button>
            <div style="text-align:center;flex:1;cursor:pointer;" id="cn-picked-bar">
              <strong style="font-size:14.5px;color:#0c4a6e;">${esc(pad2(picked.number))}번 ${esc(picked.name)}</strong>
              <span class="m-pill" style="margin-left:5px;background:#fff;color:#0369a1;">상담 ${recs.length}건</span>
            </div>
            <button class="m-btn m-btn-sm" id="cn-next-st" ${pickedIdx < 0 || pickedIdx >= S.students.length - 1 ? 'disabled' : ''}>▶</button>
          </div>` : ''}
        ${showGrid ? `
          <input id="cn-search" class="m-input" style="padding:7px 10px;" placeholder="번호 또는 이름 빠른 검색..." value="${esc(S.cnSearch)}" />
          ${filtered.length === 0
            ? '<div class="m-empty">불러온 학생이 없습니다.</div>'
            : `<div class="m-st-chip-grid">
                ${filtered.map((s) => {
                  const sk = studentKeyOf(s);
                  const isSel = picked && sk === studentKeyOf(picked);
                  const hasCn = Boolean(cnCountByStudent[s.studentId] || cnCountByStudent[s.name]);
                  return `<button type="button" class="m-st-chip ${isSel ? 'is-on' : ''}" data-cn-st="${esc(sk)}" title="${esc(pad2(s.number))}번 ${esc(s.name)}">
                    <span>${esc(pad2(s.number))} ${esc(s.name)}</span>
                    ${hasCn ? '<span class="m-cn-dot"></span>' : ''}
                  </button>`;
                }).join('')}
              </div>
              <div style="font-size:10.5px;color:#64748b;">• 초록 점(●)은 상담 기록이 있는 학생 · 터치하면 자동으로 접힙니다.</div>`}` : ''}
        ${picked ? `
          <div class="m-wrap">
            ${picked.parentPhone ? `<a class="m-btn m-btn-sm m-btn-soft-sky" href="tel:${esc(picked.parentPhone)}">📞 보호자 ${esc(picked.parentPhone)}</a>` : ''}
            ${picked.studentPhone ? `<a class="m-btn m-btn-sm m-btn-soft-emerald" href="tel:${esc(picked.studentPhone)}">📞 학생 ${esc(picked.studentPhone)}</a>` : ''}
            <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="cn-open-sms">✉️ 안내 문자 · 맞춤 문구</button>
          </div>` : ''}
      </div>

      ${picked ? `
        <div class="m-card">
          <div class="m-row">
            <strong style="font-size:13.5px;">+ ${esc(picked.name)} 학생 상담 기록 추가</strong>
            <button type="button" class="m-btn m-btn-sm m-voice-btn ${S.voiceListening ? 'is-rec' : 'm-btn-soft-rose'}" id="cn-voice-btn" ${S.voiceStopping ? 'disabled' : ''}>
              ${S.voiceStopping ? '⏳ 변환 중...' : S.voiceListening ? '⏹ 음성 정지' : (S.cfg.geminiApiKey ? '🎙️ AI 녹음' : '🎤 말로 입력')}
            </button>
          </div>
          ${S.voiceListening ? `<div id="cn-voice-live" style="font-size:11.5px;color:#be123c;background:#fff1f2;border:1px solid #fecdd3;border-radius:9px;padding:7px 9px;font-weight:700;">${esc(S.voiceStatusMsg || '🎤 듣는 중... 말씀해 주세요')}${S.voiceInterim ? `<div style="color:#0f172a;margin-top:3px;">💬 ${esc(S.voiceInterim)}</div>` : ''}</div>` : ''}
          ${!S.voiceListening && S.voiceDiagMsg ? `
            <div style="font-size:11.5px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">
              <div style="line-height:1.45;">${esc(S.voiceDiagMsg)}</div>
              <div class="m-wrap" style="gap:5px;">
                <button type="button" class="m-btn m-btn-sm m-btn-soft-sky" id="cn-focus-kb">⌨️ 키보드 마이크로 입력</button>
                <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="cn-go-ai-voice">🎙️ AI 녹음 설정 (연동)</button>
              </div>
            </div>` : ''}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <input type="date" id="cn-date" class="m-input" value="${esc(todayStr())}" />
            <select id="cn-cat" class="m-select">${CN_CATS.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select>
          </div>
          <textarea id="cn-text" class="m-textarea" rows="3" placeholder="상담 내용이나 학부모 통화 요지를 입력하세요...">${esc(S.cnDraft || '')}</textarea>
          <input id="cn-follow" class="m-input" placeholder="후속 조치 (선택)" />
          <button class="m-btn m-btn-primary" id="cn-add">상담 기록 저장 및 동기화</button>
        </div>

        <div class="m-card">
          <strong style="font-size:13.5px;">누적 상담 내역 (${recs.length}건)</strong>
          ${recs.length === 0
            ? '<div class="m-empty">등록된 상담 기록이 없습니다.</div>'
            : recs.map((r) => `
              <div class="m-student-item" style="align-items:flex-start;">
                <div style="flex:1;">
                  <div class="m-wrap" style="margin-bottom:4px;">
                    <span class="m-pill">${esc(r.date)}</span>
                    <span class="m-pill" style="background:#e0f2fe;color:#0369a1;">${esc(r.category)}</span>
                  </div>
                  <div style="font-size:13px;white-space:pre-line;">${esc(r.content)}</div>
                  ${r.followUp ? `<div style="font-size:11.5px;color:#047857;margin-top:3px;">후속: ${esc(r.followUp)}</div>` : ''}
                </div>
                <button class="m-btn m-btn-sm m-btn-soft-rose" data-cn-del="${esc(r.id)}">삭제</button>
              </div>`).join('')}
        </div>` : ''}`;
  }

  function renderScheduleTab() {
    const days = ['월', '화', '수', '목', '금'];
    const periods = [1, 2, 3, 4, 5, 6, 7];
    const td = todayStr();
    const ym = S.schedMonth || td.slice(0, 7);
    const yr = Number(ym.slice(0, 4));
    const mo = Number(ym.slice(5, 7)) - 1;
    const monthStart = `${yr}-${pad2(mo + 1)}-01`;
    const lastDay = new Date(yr, mo + 1, 0).getDate();
    const monthEnd = `${yr}-${pad2(mo + 1)}-${pad2(lastDay)}`;
    const firstDow = new Date(yr, mo, 1).getDay();
    const hMap = { ...getKrHolidaysMap(yr - 1), ...getKrHolidaysMap(yr), ...getKrHolidaysMap(yr + 1) };

    const monthEvents = getUnifiedScheduleEvents({ fromDate: monthStart, toDate: monthEnd, expandRanges: true });
    const monthCompactEvents = getUnifiedScheduleEvents({ fromDate: monthStart, toDate: monthEnd, expandRanges: false });
    const upcomingEvents = getUnifiedScheduleEvents({ fromDate: td, toDate: shiftDate(td, 180), expandRanges: false });
    const byDate = {};
    for (const ev of monthEvents) {
      (byDate[ev.date] = byDate[ev.date] || []).push(ev);
    }
    const listEvents = S.schedView === 'calendar'
      ? (S.schedSelectedDate ? (byDate[S.schedSelectedDate] || []) : monthCompactEvents)
      : upcomingEvents;

    let calCells = '';
    for (let i = 0; i < firstDow; i++) calCells += '<div></div>';
    for (let d = 1; d <= lastDay; d++) {
      const iso = `${yr}-${pad2(mo + 1)}-${pad2(d)}`;
      const dow = (firstDow + d - 1) % 7;
      const hol = hMap[iso];
      const dayEvs = byDate[iso] || [];
      const numCol = hol || dow === 0 ? '#e11d48' : dow === 6 ? '#0284c7' : '#0f172a';
      const firstEv = dayEvs[0];
      calCells += `
        <button type="button" class="m-sched-cal-cell ${iso === td ? 'is-today' : ''} ${iso === S.schedSelectedDate ? 'is-sel' : ''} ${hol ? 'is-hol' : ''}" data-sc-day="${iso}">
          <span style="font-weight:800;color:${numCol};">${d}</span>
          ${firstEv ? `<span class="m-sched-mini-tag" style="background:${firstEv.bg || '#e0e7ff'};color:${firstEv.fg || '#3730a3'};">${esc(firstEv.title.slice(0, 5))}</span>` : ''}
          ${dayEvs.length > 1 ? `<span style="font-size:9px;color:#64748b;font-weight:800;">+${dayEvs.length - 1}</span>` : ''}
        </button>`;
    }

    const semLabel = `${S.ttSemester}학기 · ${S.ttView === 'class' ? '우리 학급' : S.ttView === 'both' ? '내 수업+학급' : '내 수업'}`;
    const semHasAny = Object.keys((S.timetableBySem && S.timetableBySem[S.ttSemester]) || {}).length > 0;

    return `
      <div class="m-card">
        <div class="m-card-head">
          <strong class="m-card-title">🗓️ 시간표 (${esc(S.ttSemester)}학기)</strong>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button class="m-btn m-btn-sm ${S.ttSemester === '1' ? 'm-btn-primary' : ''}" data-ttsem="1">1학기</button>
            <button class="m-btn m-btn-sm ${S.ttSemester === '2' ? 'm-btn-primary' : ''}" data-ttsem="2">2학기</button>
          </div>
        </div>
        <div class="m-row" style="flex-wrap:wrap;">
          <div class="m-wrap" style="gap:4px;">
            <button class="m-btn m-btn-sm ${S.ttView === 'teacher' ? 'm-btn-soft-indigo' : ''}" data-ttview="teacher">내 수업</button>
            <button class="m-btn m-btn-sm ${S.ttView === 'class' ? 'm-btn-soft-emerald' : ''}" data-ttview="class">우리 학급</button>
            <button class="m-btn m-btn-sm ${S.ttView === 'both' ? 'm-btn-soft-sky' : ''}" data-ttview="both">함께 보기</button>
          </div>
          <div class="m-wrap" style="gap:4px;">
            ${days.map((d) => `<button class="m-btn m-btn-sm ${S.ttDay === d ? 'm-btn-primary' : ''}" data-ttd="${d}">${d}</button>`).join('')}
          </div>
        </div>
        ${!semHasAny ? '<div style="font-size:11.5px;color:#64748b;background:#f8fafc;padding:8px 10px;border-radius:9px;">이 학기에 동기화된 시간표가 아직 없습니다. PC에서 시간표 입력 후 [구글 시트 동기화]를 실행하고 모바일 상단 [↻ 동기화]를 눌러주세요.</div>' : ''}
        ${periods.map((p) => {
          const cell = getTimetableCell(S.ttSemester, S.ttDay, p);
          const txt = S.ttView === 'teacher'
            ? (cell.teacher || '')
            : S.ttView === 'class'
            ? (cell.classSubj || '')
            : (cell.teacher && cell.classSubj && cell.teacher !== cell.classSubj
              ? `내 수업: ${cell.teacher} · 학급: ${cell.classSubj}`
              : (cell.teacher || cell.classSubj || ''));
          const hasAny = Boolean(txt);
          return `
            <div class="m-student-item" style="background:${hasAny ? '#f0f9ff' : '#f8fafc'};">
              <span class="m-pill" style="background:${hasAny ? '#bae6fd' : '#e2e8f0'};color:${hasAny ? '#0369a1' : '#64748b'};">${p}교시</span>
              <div style="flex:1;font-weight:${hasAny ? '800' : '600'};color:${hasAny ? '#0f172a' : '#94a3b8'};">
                ${esc(txt || '공강 / 미입력')}
              </div>
            </div>`;
        }).join('')}
      </div>

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14.5px;">📅 학사 · 공휴일 · 구글 일정</strong>
          <div class="m-wrap" style="gap:4px;">
            <button class="m-btn m-btn-sm ${S.schedView === 'calendar' ? 'm-btn-primary' : ''}" data-sc-view="calendar">📅 달력</button>
            <button class="m-btn m-btn-sm ${S.schedView === 'list' ? 'm-btn-primary' : ''}" data-sc-view="list">📋 리스트</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:116px minmax(0, 1fr) auto;gap:6px;align-items:center;">
          <input type="date" id="cal-ev-date" class="m-input" style="padding:7px 5px;font-size:12px;" value="${esc(S.schedSelectedDate || td)}" />
          <input id="cal-ev-title" class="m-input" style="padding:7px 8px;font-size:13px;" placeholder="새 구글 일정 제목" />
          <button class="m-btn m-btn-primary m-btn-sm" id="cal-ev-add">추가</button>
        </div>

        ${S.schedView === 'calendar' ? `
          <div class="m-row" style="margin-top:2px;">
            <button class="m-btn m-btn-sm" id="sc-prev-mo">◀</button>
            <strong style="font-size:13.5px;">${yr}년 ${mo + 1}월</strong>
            <div class="m-wrap" style="gap:4px;">
              <button class="m-btn m-btn-sm m-btn-soft-sky" id="sc-this-mo">이번 달</button>
              <button class="m-btn m-btn-sm" id="sc-next-mo">▶</button>
            </div>
          </div>
          <div class="m-cal-grid" style="font-size:10.5px;font-weight:800;color:#64748b;text-align:center;">
            <span style="color:#e11d48;">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span style="color:#0284c7;">토</span>
          </div>
          <div class="m-cal-grid">${calCells}</div>
          <div class="m-row" style="margin-top:4px;">
            <strong style="font-size:12.5px;color:#334155;">${S.schedSelectedDate ? `${esc(formatDateDay(S.schedSelectedDate))} 일정 (${listEvents.length}건)` : `${yr}년 ${mo + 1}월 전체 일정 (${listEvents.length}건)`}</strong>
            ${S.schedSelectedDate ? '<button class="m-btn m-btn-sm" id="sc-clr-day">월 전체 보기</button>' : ''}
          </div>` : `
          <div style="font-size:12px;font-weight:800;color:#334155;">다가오는 통합 일정 (${listEvents.length}건)</div>`}

        ${listEvents.length === 0
          ? '<div class="m-empty">표시할 일정이 없습니다.</div>'
          : listEvents.slice(0, 30).map((ev) => `
            <div class="m-student-item">
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:5px;">
                  <span class="m-pill" style="background:${ev.bg || '#e0e7ff'};color:${ev.fg || '#3730a3'};">${esc(ev.tag)}</span>
                  <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ev.title)}</strong>
                </div>
                <div style="font-size:11.5px;color:#64748b;margin-top:2px;">${esc(formatDateDay(ev.date))}${ev.endDate && ev.endDate > ev.date ? ` ~ ${esc(formatDateDay(ev.endDate))}` : ''}${ev.time && ev.time !== '종일' ? ` · ${esc(ev.time)}` : ''}</div>
              </div>
              ${ev.kind === 'google' && ev.id ? `<button class="m-btn m-btn-sm m-btn-soft-rose" data-cal-del="${esc(ev.id)}">삭제</button>` : ''}
            </div>`).join('')}
      </div>

      ${S.lessons.length > 0 ? `
        <div class="m-card">
          <strong style="font-size:14px;">📚 수업 자료실 링크 (${S.lessons.length}건)</strong>
          ${S.lessons.slice(0, 10).map((it) => `
            <div class="m-student-item">
              <div style="min-width:0;flex:1;">
                <span class="m-pill">${esc(it[0] || '공통')}</span> <strong>${esc(it[1] || '')}</strong>
              </div>
              ${it[2] ? `<a class="m-btn m-btn-sm m-btn-soft-sky" href="${esc(it[2])}" target="_blank" rel="noopener">열기 ↗</a>` : ''}
            </div>`).join('')}
        </div>` : ''}`;
  }

  function renderSyncTab() {
    const signedIn = Boolean(S.user);
    const hasBothCfg = Boolean(S.cfg.clientId && S.cfg.sheetId);
    const inputType = S.showSecrets ? 'text' : 'password';
    return `
      <div class="m-card" style="background:#f0f9ff;border-color:#bae6fd;">
        <strong style="font-size:15px;color:#0369a1;">☁️ 구글 계정 · 통합 시트 양방향 연동</strong>
        <div style="font-size:12px;color:#0c4a6e;line-height:1.55;">
          이 모바일 웹앱은 서버·비밀키 없이 브라우저에서 선생님의 <strong>Google 통합 시트</strong>와 <strong>Google 캘린더</strong>만 직접 읽고 씁니다.
          PC에서 <strong>[양방향 시트 동기화]</strong>를 누르면 모바일에서 입력한 출결·할일·상담이 그대로 합쳐집니다.
        </div>
        ${signedIn
          ? `<div style="display:flex;flex-direction:column;gap:7px;">
               <span class="m-pill" style="background:#d1fae5;color:#065f46;align-self:flex-start;max-width:100%;overflow:hidden;text-overflow:ellipsis;">✓ ${esc(S.user.name || S.user.email)} (${esc(S.user.email || '')})</span>
               <div class="m-wrap" style="gap:6px;">
                 <button class="m-btn m-btn-sm m-btn-primary" id="sy-refresh">지금 동기화 ↻</button>
                 <button class="m-btn m-btn-sm m-btn-soft-rose" id="sy-logout">로그아웃</button>
               </div>
             </div>`
          : `<div class="m-wrap">
               <button class="m-btn m-btn-primary" id="sy-login">☁️ Google 계정 로그인</button>
               <button class="m-btn m-btn-soft-indigo" id="sy-demo">미리보기 체험 (샘플)</button>
             </div>`}
        ${S.authError ? `
          <div style="padding:10px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#be123c;font-size:12px;line-height:1.55;">
            <strong>구글 로그인 안내:</strong> ${esc(S.authError)}<br/>
            <div class="m-wrap" style="margin-top:6px;">
              <code style="background:#fff;padding:2px 6px;border-radius:6px;border:1px solid #fecdd3;color:#0f172a;">${esc(window.location.origin)}</code>
              <button class="m-btn m-btn-sm" id="sy-copy-origin">원본 주소 복사</button>
            </div>
          </div>` : ''}
      </div>

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14px;">🔐 연동 설정 (${hasBothCfg ? '등록 완료 · 화면 가림' : '최초 1회 입력'})</strong>
          ${hasBothCfg ? `<span class="m-pill" style="background:#d1fae5;color:#065f46;">자동 연동됨</span>` : `<span class="m-pill" style="background:#fef3c7;color:#92400e;">설정 필요</span>`}
        </div>
        ${S.cfg.sheetId ? `<div style="font-size:12px;color:#047857;">연결 시트: <strong>${esc(S.cfg.sheetTitle || '통합 구글 시트')}</strong> · <a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(S.cfg.sheetId)}/edit" target="_blank" rel="noopener">구글 시트 열기 ↗</a></div>` : ''}
        <details ${!hasBothCfg ? 'open' : ''}>
          <summary style="cursor:pointer;font-size:12px;font-weight:700;color:#475569;padding:4px 0;">
            ${hasBothCfg ? '연동 ID 직접 보기 · 수정하기 (보안상 기본 숨김)' : 'Client ID · 통합 시트 ID 입력'}
          </summary>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <div style="font-size:11.5px;color:#64748b;line-height:1.5;">
              • Client ID는 구글 로그인 창을 여는 공개 식별자이며 <code>Client Secret</code>은 저장하지 않습니다. 화면 캡처 노출 방지를 위해 기본 가림 처리됩니다.
            </div>
            <label style="font-size:11.5px;font-weight:800;">Google OAuth Client ID</label>
            <input id="sy-cid" type="${inputType}" autocomplete="off" class="m-input" placeholder="xxxx.apps.googleusercontent.com" value="${esc(S.cfg.clientId)}" />
            <label style="font-size:11.5px;font-weight:800;">통합 Google 시트 ID (또는 URL)</label>
            <input id="sy-sid" type="${inputType}" autocomplete="off" class="m-input" placeholder="구글 시트 URL 또는 ID 붙여넣기" value="${esc(S.cfg.sheetId)}" />
            <div class="m-wrap">
              <button type="button" class="m-btn m-btn-sm" id="sy-toggle-vis">${S.showSecrets ? '🙈 숨기기' : '👁️ 내용 보기'}</button>
              <button type="button" class="m-btn m-btn-emerald" id="sy-save-cfg" style="flex:1;">연동 설정 저장</button>
            </div>
          </div>
        </details>
      </div>

      ${signedIn && !S.demoMode ? `
        <div class="m-card">
          <div class="m-row">
            <strong style="font-size:14px;">내 드라이브 통합 시트 목록</strong>
            <button class="m-btn m-btn-sm m-btn-soft-sky" id="sy-list-drive">목록 불러오기</button>
          </div>
          ${S.driveSheets.length === 0
            ? '<div class="m-empty">[목록 불러오기]를 누르면 내 드라이브의 구글 시트 목록이 표시됩니다.</div>'
            : S.driveSheets.map((f) => `
              <div class="m-student-item">
                <div style="min-width:0;flex:1;">
                  <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📊 ${esc(f.name)}</strong>
                  <span style="font-size:11px;color:#64748b;">${esc((f.modifiedTime || '').slice(0, 10))}</span>
                </div>
                <button class="m-btn m-btn-sm ${S.cfg.sheetId === f.id ? 'm-btn-emerald' : 'm-btn-soft-sky'}" data-pick-sheet="${esc(f.id)}" data-pick-title="${esc(f.name)}">${S.cfg.sheetId === f.id ? '선택됨' : '선택'}</button>
              </div>`).join('')}
        </div>` : ''}

      <div class="m-card" style="background:#f8fafc;border-color:#cbd5e1;">
        <div class="m-row">
          <div>
            <strong style="font-size:14px;color:#0f172a;">🔗 모바일 QR 코드 생성기</strong>
            <div style="font-size:11.5px;color:#64748b;margin-top:2px;">설문·수업 링크·안내 문구를 오프라인에서 즉시 QR 이미지로 저장</div>
          </div>
          <button type="button" class="m-btn m-btn-sm m-btn-primary" id="sy-open-qr">QR 만들기</button>
        </div>
      </div>

      ${(() => {
        const perm = getNotificationPermissionState();
        const permBadge = perm === 'granted'
          ? '<span class="m-pill" style="background:#d1fae5;color:#065f46;">알림 허용됨</span>'
          : perm === 'denied'
          ? '<span class="m-pill" style="background:#ffe4e6;color:#be123c;">브라우저 차단됨</span>'
          : '<span class="m-pill" style="background:#fef3c7;color:#92400e;">권한 미허용</span>';
        return `
          <div class="m-card" id="sy-notif-card" style="background:#fffbeb;border-color:#fde68a;">
            <div class="m-row">
              <strong style="font-size:14px;color:#92400e;">🔔 미완료 학교 할일 휴대폰 알림</strong>
              ${permBadge}
            </div>
            <div style="font-size:11.5px;color:#78350f;line-height:1.5;">
              • <strong>방식 1 (앱 자체 알림)</strong>: 지정 시각에 미완료 학교 할일을 휴대폰 상단 알림으로 띄우고, 터치 시 [할일] 탭으로 바로 이동합니다. ${S.isIos && !S.isStandalone ? '<br/>• <strong>아이폰 안내</strong>: Safari 공유(↑) → [홈 화면에 추가]로 설치해야 자체 알림이 동작합니다.' : ''}<br/>
              • <strong>방식 2 (구글 캘린더 푸시·강력 추천)</strong>: 화면이 꺼져 있거나 앱을 완전히 종료해도 <strong>구글 캘린더 앱이 정시에 100% 소리·진동 알림</strong>을 울려줍니다.
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <div>
                <label style="font-size:11px;font-weight:800;color:#78350f;display:block;margin-bottom:2px;">1차 알림 시각</label>
                <input type="time" id="sy-notif-t1" class="m-input" style="padding:6px 8px;" value="${esc(S.cfg.todoNotifTime || '08:30')}" />
              </div>
              <div>
                <label style="font-size:11px;font-weight:800;color:#78350f;display:block;margin-bottom:2px;">2차 알림 시각 (선택)</label>
                <input type="time" id="sy-notif-t2" class="m-input" style="padding:6px 8px;" value="${esc(S.cfg.todoNotifTime2 || '')}" />
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;background:rgba(255,255,255,0.75);padding:9px 10px;border-radius:10px;border:1px solid #fde68a;">
              <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#0f172a;cursor:pointer;">
                <input type="checkbox" id="sy-notif-en" ${S.cfg.todoNotifEnabled ? 'checked' : ''} style="width:16px;height:16px;" />
                <span>스마트폰 앱 자체 알림 켜기 (미완료 할일 요약)</span>
              </label>
              <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#0f172a;cursor:pointer;">
                <input type="checkbox" id="sy-notif-cal-auto" ${S.cfg.todoCalAlarmAuto ? 'checked' : ''} style="width:16px;height:16px;" />
                <span>📅 새 할일 추가 시 구글 캘린더 정시 알림 자동 등록 (화면 꺼짐 완벽 지원)</span>
              </label>
              <div style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:#475569;margin-top:2px;">
                <span>알림 대상:</span>
                <select id="sy-notif-scope" class="m-select" style="padding:4px 8px;font-size:12px;flex:1;">
                  <option value="all" ${S.cfg.todoNotifScope !== 'due_today' ? 'selected' : ''}>전체 미완료 할일</option>
                  <option value="due_today" ${S.cfg.todoNotifScope === 'due_today' ? 'selected' : ''}>오늘 마감 · 기한 지난 할일만</option>
                </select>
              </div>
            </div>
            <div class="m-wrap" style="gap:6px;">
              ${perm !== 'granted' ? '<button type="button" class="m-btn m-btn-sm m-btn-primary" id="sy-notif-perm">🔔 알림 권한 허용하기</button>' : ''}
              <button type="button" class="m-btn m-btn-sm m-btn-emerald" id="sy-notif-save">알림 설정 저장</button>
              <button type="button" class="m-btn m-btn-sm m-btn-soft-amber" id="sy-notif-test">🔔 테스트 알림</button>
            </div>
          </div>`;
      })()}

      <div class="m-card">
        <div class="m-row">
          <strong style="font-size:14px;">🍱 급식 학교 지정 (나이스 연동)</strong>
          ${S.cfg.schoolCode ? `<span class="m-pill" style="background:#d1fae5;color:#065f46;">${esc(S.cfg.schoolName || S.cfg.schoolCode)}</span>` : '<span class="m-pill" style="background:#fef3c7;color:#92400e;">미지정</span>'}
        </div>
        <div style="font-size:11.5px;color:#64748b;line-height:1.5;">
          학교를 검색해 선택하면 홈 대시보드에 <strong>오늘의 급식</strong>이 바로 표시됩니다. (PC에서 양방향 시트 동기화를 실행해도 자동 반영됩니다.)
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <input id="sy-sch-q" class="m-input" style="flex:1;min-width:0;" placeholder="학교명 입력 (예: 충무고)" value="${esc(S.schoolSearchQuery || S.cfg.schoolName)}" />
          <button class="m-btn m-btn-primary m-btn-sm" id="sy-sch-go" ${S.schoolSearching ? 'disabled' : ''}>${S.schoolSearching ? '검색중' : '검색'}</button>
        </div>
        ${S.schoolResults.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow:auto;">
            ${S.schoolResults.map((sc, idx) => `
              <div class="m-student-item" style="padding:7px 9px;">
                <div style="min-width:0;flex:1;">
                  <strong style="font-size:13px;">${esc(sc.schoolName)}</strong>
                  <div style="font-size:11px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sc.office)} · ${esc(sc.address)}</div>
                </div>
                <button class="m-btn m-btn-sm ${S.cfg.schoolCode === sc.schoolCode ? 'm-btn-emerald' : 'm-btn-soft-sky'}" data-pick-school="${idx}">${S.cfg.schoolCode === sc.schoolCode ? '지정됨' : '선택'}</button>
              </div>`).join('')}
          </div>` : ''}
      </div>

      <div class="m-card">
        <details>
          <summary style="cursor:pointer;font-size:14px;font-weight:800;color:#0f172a;padding:2px 0;">⏰ 교시 시작·종료 시각 설정 (카운트다운·지각 기준)</summary>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">
            <div style="font-size:11.5px;color:#64748b;line-height:1.5;">
              PC 출결 설정의 교시 시각과 자동 연동되며, 여기서 직접 수정하면 홈 교시 카운트다운과 지각·조퇴 자동교시에 즉시 반영됩니다.
            </div>
            ${(() => {
              const curTimes = getActivePeriodTimes();
              return DAY_PERIODS.map((lbl) => `
                <div class="m-time-row">
                  <strong>${esc(lbl)}</strong>
                  <input type="time" class="m-input" style="padding:5px 7px;font-size:12px;" data-pt-start="${esc(lbl)}" value="${esc(curTimes[lbl][0])}" />
                  <span style="text-align:center;color:#94a3b8;">~</span>
                  <input type="time" class="m-input" style="padding:5px 7px;font-size:12px;" data-pt-end="${esc(lbl)}" value="${esc(curTimes[lbl][1])}" />
                </div>`).join('');
            })()}
            <div class="m-wrap" style="margin-top:4px;">
              <button type="button" class="m-btn m-btn-emerald" id="sy-save-times" style="flex:1;">교시 시각 저장</button>
              <button type="button" class="m-btn m-btn-sm" id="sy-reset-times">PC/기본값 복원</button>
            </div>
          </div>
        </details>
      </div>

      <div class="m-card">
        <details>
          <summary style="cursor:pointer;font-size:14px;font-weight:800;color:#0f172a;padding:2px 0;">✉️ 학부모 안내 문자(SMS) 문구 설정</summary>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
            <div style="font-size:11.5px;color:#64748b;line-height:1.5;">
              치환 변수: <code>{학생이름}</code> <code>{날짜}</code> <code>{구분}</code> <code>{사유}</code> <code>{교시}</code> (PC 문자 양식과 자동 연동)
            </div>
            ${(() => {
              const tpls = getActiveSmsTemplates();
              return [
                ['docMissingParent', '결석신고서 미제출 안내'],
                ['holdParent', '보류(출결 확인 요청)'],
                ['earlyLeaveParent', '조퇴 안내'],
                ['parent', '일반 출결 안내'],
              ].map(([k, lbl]) => `
                <div>
                  <label style="font-size:11.5px;font-weight:800;color:#334155;">${esc(lbl)}</label>
                  <input class="m-input" style="margin-top:3px;font-size:12.5px;" data-sms-tpl="${k}" value="${esc(tpls[k] || '')}" />
                </div>`).join('');
            })()}
            <div class="m-wrap">
              <button type="button" class="m-btn m-btn-emerald" id="sy-save-sms" style="flex:1;">문자 문구 저장</button>
              <button type="button" class="m-btn m-btn-sm" id="sy-reset-sms">PC/기본값 복원</button>
            </div>
            <div style="border-top:1px solid var(--border);padding-top:10px;margin-top:4px;display:flex;flex-direction:column;gap:7px;">
              <div class="m-row">
                <strong style="font-size:12.5px;color:#0f172a;">📌 내 맞춤 문구 (${getActiveCustomSmsList().length}개 · 시트 동기화)</strong>
                <button type="button" class="m-btn m-btn-sm m-btn-soft-indigo" id="sy-manage-custom-sms">+ 추가 · 관리</button>
              </div>
              ${(() => {
                const customs = getActiveCustomSmsList();
                if (!customs.length) {
                  return '<div style="font-size:11.5px;color:#64748b;">징계 안내, 현장학습 공지, 준비물 안내 등 자주 쓰는 문구를 추가하면 안드로이드·아이폰·PC에 자동 동기화됩니다.</div>';
                }
                return customs.map((c) => `
                  <div class="m-student-item" style="padding:7px 9px;">
                    <div style="min-width:0;flex:1;">
                      <strong style="font-size:12.5px;">${esc(c.title)}</strong>
                      <div style="font-size:11px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.body)}</div>
                    </div>
                    <button type="button" class="m-btn m-btn-sm m-btn-soft-rose" data-sy-del-csms="${esc(c.id)}">삭제</button>
                  </div>`).join('');
              })()}
            </div>
          </div>
        </details>
      </div>

      <div class="m-card">
        <details>
          <summary style="cursor:pointer;font-size:14px;font-weight:800;color:#0f172a;padding:2px 0;">🎙️ 고품질 AI 음성 녹음·받아쓰기 ${S.cfg.geminiApiKey ? '(연결됨 ✓)' : '(선택)'}</summary>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
            <div style="font-size:11.5px;color:#64748b;line-height:1.55;">
              갤럭시/아이폰 기본 웹 음성인식이 불안정할 때, 본인 <strong>Gemini API 키</strong>(무료 발급 가능 · Google AI Studio)를 입력하면 실제 마이크로 녹음한 뒤 AI가 정확하게 받아씁니다.<br/>
              • 입력한 키는 <strong>이 스마트폰 내부(localStorage)에만</strong> 저장되며 구글 시트나 서버로 전송되지 않습니다.
            </div>
            <input id="sy-gemini-key" type="${inputType}" autocomplete="off" class="m-input" placeholder="AIza... (선택 입력)" value="${esc(S.cfg.geminiApiKey || '')}" />
            <div class="m-wrap">
              <button type="button" class="m-btn m-btn-emerald" id="sy-save-gemini" style="flex:1;">AI 음성 키 저장</button>
              ${S.cfg.geminiApiKey ? '<button type="button" class="m-btn m-btn-sm m-btn-soft-rose" id="sy-del-gemini">삭제</button>' : ''}
            </div>
          </div>
        </details>
      </div>

      <div class="m-card" style="background:#f8fafc;">
        <div class="m-row">
          <strong style="font-size:14px;">📲 스마트폰 앱으로 설치하기 (PWA)</strong>
          ${S.isStandalone
            ? '<span class="m-pill" style="background:#d1fae5;color:#065f46;">✓ 앱 설치됨</span>'
            : S.deferredInstallPrompt
            ? '<button class="m-btn m-btn-sm m-btn-primary" id="pwa-install-card-btn">📲 지금 앱 설치</button>'
            : '<span class="m-pill" style="background:#e0f2fe;color:#0369a1;">PWA 지원</span>'}
        </div>
        <div style="font-size:12px;color:#475569;line-height:1.6;">
          ${S.isStandalone
            ? '현재 홈 화면에 설치된 <strong>독립 앱(PWA) 모드</strong>로 실행 중입니다. 새로고침·재실행 시 로그인과 최근 데이터가 자동 유지됩니다.'
            : S.deferredInstallPrompt
            ? '위 <strong>[📲 지금 앱 설치]</strong> 버튼을 누르면 스마트폰 홈 화면에 앱 아이콘이 생성되어 일반 앱처럼 전체화면으로 바로 실행됩니다.'
            : `• <strong>안드로이드 (Chrome / Edge)</strong>: 우측 상단 <code>⋮</code> → <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong><br/>
               • <strong>아이폰 (Safari)</strong>: 하단 <strong>공유(↑)</strong> → <strong>홈 화면에 추가</strong>`}
          <br/>• <strong>Google Cloud 필수 설정</strong>: OAuth 클라이언트 → <code>승인된 자바스크립트 원본</code>에 현재 주소(<code>${esc(window.location.origin)}</code>)를 추가해 주세요.
        </div>
      </div>`;
  }

  // ==================== Main Render & Event Wiring ====================

  function render() {
    const signedIn = Boolean(S.user);
    const body =
      S.activeTab === 'home' ? renderHomeTab() :
      S.activeTab === 'attendance' ? renderAttendanceTab() :
      S.activeTab === 'todos' ? renderTodosTab() :
      S.activeTab === 'counseling' ? renderCounselingTab() :
      S.activeTab === 'schedule' ? renderScheduleTab() :
      renderSyncTab();

    const syncBtnLabel = S.busy
      ? '동기화중...'
      : S.sessionExpired && signedIn
      ? '🔑 재연결'
      : signedIn
      ? '↻ 동기화'
      : '구글 로그인';
    const syncBtnCls = S.sessionExpired && signedIn ? 'm-btn-soft-amber' : signedIn ? 'm-btn-soft-sky' : 'm-btn-primary';

    root.innerHTML = `
      <div class="m-shell">
        <header class="m-topbar">
          <div class="m-brand">
            <span style="font-size:20px;">🏫</span>
            <div style="min-width:0;">
              <div class="m-brand-title">스마트 교무실 모바일 ${S.demoMode ? '<span class="m-pill" style="background:#fef3c7;color:#92400e;">체험</span>' : ''}</div>
              <div class="m-brand-sub">${signedIn ? `${esc(S.cfg.sheetTitle || '시트 미선택')} · ${S.lastSyncAt ? `동기화 ${esc(S.lastSyncAt)}` : '대기'}` : '구글 시트 양방향 연동'}</div>
            </div>
          </div>
          <div class="m-wrap" style="flex-shrink:0;gap:5px;">
            ${!S.isStandalone && S.deferredInstallPrompt ? '<button class="m-btn m-btn-sm m-btn-soft-emerald" id="pwa-install-btn">📲 설치</button>' : ''}
            <button class="m-btn m-btn-sm ${syncBtnCls}" id="top-sync-btn" ${S.busy ? 'disabled' : ''}>
              ${syncBtnLabel}
            </button>
          </div>
        </header>

        ${renderSyncStatusBanner()}

        <main class="m-main">${body}</main>

        <nav class="m-tabs-bar">
          <div class="m-tabs-inner">
            ${[
              ['home', '🏠', '홈'],
              ['attendance', '✅', '출결'],
              ['todos', '📝', '할일'],
              ['counseling', '💬', '상담'],
              ['schedule', '🗓️', '일정'],
              ['sync', '⚙️', '연동'],
            ].map(([id, ic, lbl]) => `
              <button class="m-tab-btn ${S.activeTab === id ? 'is-active' : ''}" data-mtab="${id}">
                <span class="ic">${ic}</span>
                <span>${lbl}</span>
              </button>`).join('')}
          </div>
        </nav>
      </div>`;

    root.querySelectorAll('[data-mtab]').forEach((b) => {
      b.onclick = () => navigateTab(b.dataset.mtab);
    });

    const pwaTopBtn = root.querySelector('#pwa-install-btn');
    if (pwaTopBtn) pwaTopBtn.onclick = triggerPwaInstall;
    const syncFlushBtn = root.querySelector('#sync-flush-now');
    if (syncFlushBtn) syncFlushBtn.onclick = () => flushAllPendingQueues({ interactive: true });
    const reconnBtn = root.querySelector('#banner-reconnect-btn');
    if (reconnBtn) reconnBtn.onclick = handleGoogleLogin;

    root.querySelector('#top-sync-btn').onclick = async () => {
      if (!signedIn || S.sessionExpired) {
        if (!S.cfg.clientId) {
          S.activeTab = 'sync';
          render();
          showToast('먼저 Google OAuth Client ID를 입력하세요.', 'error');
          return;
        }
        await handleGoogleLogin();
      } else {
        await flushAllPendingQueues({ interactive: true });
        await syncAllFromGoogle(false, true);
      }
    };

    bindTabEvents();
  }

  async function handleGoogleLogin() {
    S.demoMode = false;
    S.authError = '';
    const cidInput = root.querySelector('#sy-cid');
    const sidInput = root.querySelector('#sy-sid');
    if (cidInput && cidInput.value.trim()) {
      S.cfg.clientId = cidInput.value.trim();
      saveCfg(S.cfg);
    }
    if (sidInput && sidInput.value.trim()) {
      S.cfg.sheetId = extractSheetId(sidInput.value.trim());
      saveCfg(S.cfg);
    }
    try {
      await ensureSignedIn();
      await fetchUserInfo();
      await fetchDriveSpreadsheets();
      if (S.cfg.sheetId) {
        if (S.activeTab === 'sync') S.activeTab = 'home';
        await flushAllPendingQueues({ interactive: false });
        await syncAllFromGoogle(false, true);
        fetchTodayMeals();
      } else {
        showToast('로그인 완료! 통합 구글 시트를 선택하세요.', 'success');
        S.activeTab = 'sync';
        render();
      }
    } catch (err) {
      S.authError = err.message;
      showToast(err.message, 'error');
      S.activeTab = 'sync';
      render();
    }
  }

  function bindTabEvents() {
    if (S.activeTab === 'home') {
      const goAtt = root.querySelector('#mh-go-att');
      if (goAtt) goAtt.onclick = () => navigateTab('attendance');
      const openQrHome = root.querySelector('#mh-open-qr');
      if (openQrHome) openQrHome.onclick = () => openQrGeneratorModal();
      const goSync = root.querySelector('#mh-go-sync');
      if (goSync) goSync.onclick = () => navigateTab('sync');
      const mealPrev = root.querySelector('#mh-meal-prev');
      if (mealPrev) mealPrev.onclick = () => {
        const nextD = shiftMealWeekday(S.mealDate || todayStr(), -1);
        S.mealDate = nextD;
        if (S.mealViewMode === 'week') fetchWeeklyMeals(nextD);
        else fetchTodayMeals(false, nextD);
      };
      const mealNext = root.querySelector('#mh-meal-next');
      if (mealNext) mealNext.onclick = () => {
        const nextD = shiftMealWeekday(S.mealDate || todayStr(), 1);
        S.mealDate = nextD;
        if (S.mealViewMode === 'week') fetchWeeklyMeals(nextD);
        else fetchTodayMeals(false, nextD);
      };
      const mealToday = root.querySelector('#mh-meal-today');
      if (mealToday) mealToday.onclick = () => {
        const td0 = todayStr();
        const dow = new Date(`${td0}T00:00:00`).getDay();
        S.mealDate = dow === 6 ? shiftDate(td0, 2) : dow === 0 ? shiftDate(td0, 1) : td0;
        if (S.mealViewMode === 'week') fetchWeeklyMeals(S.mealDate);
        else fetchTodayMeals(false, S.mealDate);
      };
      const mealWeek = root.querySelector('#mh-meal-week');
      if (mealWeek) mealWeek.onclick = () => {
        S.mealViewMode = S.mealViewMode === 'week' ? 'day' : 'week';
        if (S.mealViewMode === 'week') fetchWeeklyMeals(S.mealDate || todayStr());
        else fetchTodayMeals(false, S.mealDate || todayStr());
        render();
      };
      const mealRef = root.querySelector('#mh-meal-ref');
      if (mealRef) mealRef.onclick = () => {
        if (S.mealViewMode === 'week') fetchWeeklyMeals(S.mealDate || todayStr(), true);
        else fetchTodayMeals(true, S.mealDate || todayStr());
        showToast('급식을 다시 불러옵니다.', 'info');
      };
      root.querySelectorAll('[data-mh-tab]').forEach((b) => {
        b.onclick = () => navigateTab(b.dataset.mhTab);
      });
      root.querySelectorAll('[data-ttsem]').forEach((b) => {
        b.onclick = () => { S.ttSemester = b.dataset.ttsem; saveDataCache(); render(); };
      });
      root.querySelectorAll('[data-ttview]').forEach((b) => {
        b.onclick = () => { S.ttView = b.dataset.ttview; saveDataCache(); render(); };
      });
      root.querySelectorAll('[data-mh-att]').forEach((el) => {
        el.onclick = () => {
          const st = S.students.find((s) => s.studentId === el.dataset.mhAtt || s.name === el.dataset.mhAtt || studentKeyOf(s) === el.dataset.mhAtt);
          if (st) openAttendanceEditor(st, todayStr());
        };
      });
      root.querySelectorAll('[data-mh-td]').forEach((chk) => {
        chk.onchange = () => {
          const tid = chk.dataset.mhTd;
          const target = S.todos.find((t) => t.id === tid);
          if (!target) return;
          enqueueTodoMutation('upsert', { ...target, completed: chk.checked });
          showToast(chk.checked ? '✓ 할일 완료 (백그라운드 시트 반영 중)' : '할일 복원 (백그라운드 반영 중)', 'info');
        };
      });
    } else if (S.activeTab === 'attendance') {
      root.querySelector('#att-prev').onclick = () => { S.selectedDate = shiftDate(S.selectedDate, -1); render(); };
      root.querySelector('#att-next').onclick = () => { S.selectedDate = shiftDate(S.selectedDate, 1); render(); };
      root.querySelector('#att-today').onclick = () => { S.selectedDate = todayStr(); render(); };
      root.querySelector('#att-date').onchange = (e) => { if (e.target.value) { S.selectedDate = e.target.value; render(); } };
      root.querySelector('#att-cal-tog').onclick = () => { S.showCalendar = !S.showCalendar; render(); };
      root.querySelectorAll('[data-cal-d]').forEach((b) => {
        b.onclick = () => { S.selectedDate = b.dataset.calD; render(); };
      });
      root.querySelectorAll('[data-af]').forEach((b) => {
        b.onclick = () => { S.attFilter = b.dataset.af; render(); };
      });
      const quickTog = root.querySelector('#att-quick-tog');
      if (quickTog) quickTog.onclick = () => { S.quickAttMode = !S.quickAttMode; render(); };
      const attGroupSms = root.querySelector('#att-group-sms');
      if (attGroupSms) attGroupSms.onclick = () => openSmsComposerModal({ mode: 'group', date: S.selectedDate });
      root.querySelectorAll('[data-open-sms-st]').forEach((b) => {
        b.onclick = () => {
          const stKey = b.dataset.openSmsSt;
          const st = S.students.find((s) => studentKeyOf(s) === stKey);
          if (!st) return;
          const rec = S.attMap[`${stKey}|${S.selectedDate}`];
          const activeRec = rec && rec.status !== 'deleted' ? rec : null;
          openSmsComposerModal({
            mode: 'single',
            student: st,
            record: activeRec,
            date: S.selectedDate,
            defaultAutoKey: pickDefaultAutoSmsKey(activeRec),
          });
        };
      });
      root.querySelectorAll('[data-open-call-st]').forEach((b) => {
        b.onclick = () => {
          const stKey = b.dataset.openCallSt;
          const st = S.students.find((s) => studentKeyOf(s) === stKey);
          if (st) openCallPickerModal(st);
        };
      });
      root.querySelectorAll('[data-open-sms-missing]').forEach((b) => {
        b.onclick = () => {
          const [stKey, dt] = b.dataset.openSmsMissing.split('|');
          const st = S.students.find((s) => studentKeyOf(s) === stKey || s.studentId === stKey || s.name === stKey);
          if (!st) return;
          const rec = S.attMap[`${studentKeyOf(st)}|${dt}`] || null;
          openSmsComposerModal({
            mode: 'single',
            student: st,
            record: rec,
            date: dt,
            defaultAutoKey: 'docMissingParent',
          });
        };
      });
      root.querySelectorAll('[data-qatt]').forEach((b) => {
        b.onclick = () => {
          const [stKey, pid] = b.dataset.qatt.split('|');
          const st = S.students.find((s) => studentKeyOf(s) === stKey);
          const preset = QUICK_ATT_PRESETS.find((p) => p.id === pid);
          if (!st || !preset) return;
          const date = S.selectedDate;
          const prevRec = S.attMap[`${stKey}|${date}`] ? { ...S.attMap[`${stKey}|${date}`] } : null;
          try {
            enqueueAttendanceMutation(st, date, preset.build());
            showUndoToast(`✓ ${st.name} ${preset.label} 등록`, () => {
              try {
                if (prevRec && prevRec.status !== 'deleted') {
                  enqueueAttendanceMutation(st, date, prevRec);
                } else {
                  enqueueAttendanceMutation(st, date, 'delete');
                }
                showToast(`${st.name} 입력을 취소했습니다.`, 'info');
              } catch (e2) { showToast(e2.message, 'error'); }
            });
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
      });
      const srch = root.querySelector('#att-search');
      srch.oninput = (e) => { S.attSearch = e.target.value; render(); const el2 = root.querySelector('#att-search'); if (el2) { el2.focus(); el2.setSelectionRange(el2.value.length, el2.value.length); } };
      root.querySelectorAll('[data-open-st]').forEach((el) => {
        el.onclick = () => {
          const st = S.students.find((s) => studentKeyOf(s) === el.dataset.openSt);
          if (st) openAttendanceEditor(st, S.selectedDate);
        };
      });
      root.querySelectorAll('[data-mark-rep]').forEach((b) => {
        b.onclick = () => {
          const [stId, dt] = b.dataset.markRep.split('|');
          const st = S.students.find((s) => s.studentId === stId || s.name === stId);
          const rec = S.attMap[`${studentKeyOf(st)}|${dt}`];
          if (!st || !rec) return;
          try {
            enqueueAttendanceMutation(st, dt, { ...rec, reportSubmitted: true });
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
      });
    } else if (S.activeTab === 'todos') {
      root.querySelectorAll('[data-tf]').forEach((b) => { b.onclick = () => { S.todoFilter = b.dataset.tf; render(); }; });
      const openNotifBtn = root.querySelector('#td-open-notif');
      if (openNotifBtn) openNotifBtn.onclick = () => {
        navigateTab('sync');
        setTimeout(() => { root.querySelector('#sy-notif-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80);
      };
      root.querySelector('#td-add').onclick = () => {
        const title = root.querySelector('#td-title').value.trim();
        const dueDate = root.querySelector('#td-due').value;
        const studentName = root.querySelector('#td-st').value.trim();
        if (!title) { showToast('할일 제목을 입력하세요.', 'error'); return; }
        const newTodo = { id: `m_td_${Date.now()}`, title, dueDate, completed: false, studentName };
        enqueueTodoMutation('upsert', newTodo);
        if (S.cfg.todoCalAlarmAuto) {
          enqueueCalendarAlarmForTodo(newTodo);
        } else {
          showToast('✓ 할일 추가됨 (백그라운드 시트 반영 중)', 'info');
        }
      };
      root.querySelectorAll('[data-td-alarm]').forEach((b) => {
        b.onclick = () => {
          const tid = b.dataset.tdAlarm;
          const target = S.todos.find((t) => t.id === tid);
          if (target) enqueueCalendarAlarmForTodo(target);
        };
      });
      root.querySelectorAll('[data-td-tog]').forEach((chk) => {
        chk.onchange = () => {
          const tid = chk.dataset.tdTog;
          const target = S.todos.find((t) => t.id === tid);
          if (!target) return;
          enqueueTodoMutation('upsert', { ...target, completed: chk.checked });
          showToast(chk.checked ? '✓ 완료 처리됨 (시트 반영 중)' : '진행중으로 변경됨 (시트 반영 중)', 'info');
        };
      });
      root.querySelectorAll('[data-td-edit]').forEach((b) => {
        b.onclick = () => { S.todoEditId = b.dataset.tdEdit; render(); const inp = root.querySelector('#td-ed-title'); if (inp) inp.focus(); };
      });
      const tdEdCancel = root.querySelector('#td-ed-cancel');
      if (tdEdCancel) tdEdCancel.onclick = () => { S.todoEditId = ''; render(); };
      const tdEdSave = root.querySelector('#td-ed-save');
      if (tdEdSave) tdEdSave.onclick = () => {
        const title = (root.querySelector('#td-ed-title')?.value || '').trim();
        if (!title) { showToast('할일 제목을 입력하세요.', 'error'); return; }
        const dueDate = root.querySelector('#td-ed-due')?.value || '';
        const studentName = (root.querySelector('#td-ed-st')?.value || '').trim();
        const tid = S.todoEditId;
        const target = S.todos.find((t) => t.id === tid);
        S.todoEditId = '';
        if (target) {
          enqueueTodoMutation('upsert', { ...target, title, dueDate, studentName });
          showToast('✓ 할일 수정됨 (백그라운드 시트 반영 중)', 'info');
        } else {
          render();
        }
      };
      root.querySelectorAll('[data-td-del]').forEach((b) => {
        b.onclick = () => {
          const tid = b.dataset.tdDel;
          if (S.todoEditId === tid) S.todoEditId = '';
          enqueueTodoMutation('delete', tid);
          showToast('할일을 삭제했습니다. (백그라운드 시트 반영 중)', 'info');
        };
      });
    } else if (S.activeTab === 'counseling') {
      const togBtn = root.querySelector('#cn-toggle-picker');
      if (togBtn) togBtn.onclick = () => { S.cnPickerOpen = !S.cnPickerOpen; render(); };
      const cnGroupSms = root.querySelector('#cn-group-sms');
      if (cnGroupSms) cnGroupSms.onclick = () => openSmsComposerModal({ mode: 'group', date: todayStr() });
      const cnOpenSms = root.querySelector('#cn-open-sms');
      if (cnOpenSms) cnOpenSms.onclick = () => {
        const st = S.students.find((s) => studentKeyOf(s) === S.cnStudentKey);
        if (!st) return;
        const todayRec = S.attMap[`${studentKeyOf(st)}|${todayStr()}`];
        const activeRec = todayRec && todayRec.status !== 'deleted' ? todayRec : null;
        openSmsComposerModal({
          mode: 'single',
          student: st,
          record: activeRec,
          date: todayStr(),
          defaultAutoKey: pickDefaultAutoSmsKey(activeRec),
        });
      };
      const pickBar = root.querySelector('#cn-picked-bar');
      if (pickBar) pickBar.onclick = () => { S.cnPickerOpen = !S.cnPickerOpen; render(); };
      const prevBtn = root.querySelector('#cn-prev-st');
      if (prevBtn) prevBtn.onclick = () => {
        const idx = S.students.findIndex((s) => studentKeyOf(s) === S.cnStudentKey);
        if (idx > 0) { S.cnStudentKey = studentKeyOf(S.students[idx - 1]); render(); }
      };
      const nextBtn = root.querySelector('#cn-next-st');
      if (nextBtn) nextBtn.onclick = () => {
        const idx = S.students.findIndex((s) => studentKeyOf(s) === S.cnStudentKey);
        if (idx >= 0 && idx < S.students.length - 1) { S.cnStudentKey = studentKeyOf(S.students[idx + 1]); render(); }
      };
      const sr = root.querySelector('#cn-search');
      if (sr) sr.oninput = (e) => { S.cnSearch = e.target.value; render(); const el2 = root.querySelector('#cn-search'); if (el2) { el2.focus(); el2.setSelectionRange(el2.value.length, el2.value.length); } };
      root.querySelectorAll('[data-cn-st]').forEach((b) => {
        b.onclick = () => {
          S.cnStudentKey = b.dataset.cnSt;
          S.cnPickerOpen = false;
          render();
        };
      });
      const voiceBtn = root.querySelector('#cn-voice-btn');
      if (voiceBtn) voiceBtn.onclick = () => toggleCounselingVoice();
      const kbBtn = root.querySelector('#cn-focus-kb');
      if (kbBtn) kbBtn.onclick = () => {
        const ta = root.querySelector('#cn-text');
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
        showToast('키보드가 올라오면 키보드 상단 마이크(🎙️) 버튼을 눌러 말씀하세요.', 'info');
      };
      const aiVoiceBtn = root.querySelector('#cn-go-ai-voice');
      if (aiVoiceBtn) aiVoiceBtn.onclick = () => navigateTab('sync');
      const cnTa = root.querySelector('#cn-text');
      if (cnTa) cnTa.oninput = (e) => { S.cnDraft = e.target.value; };
      const addBtn = root.querySelector('#cn-add');
      if (addBtn) {
        addBtn.onclick = () => {
          if (S.voiceListening) stopCounselingVoice(true);
          const st = S.students.find((s) => studentKeyOf(s) === S.cnStudentKey);
          const taNow = root.querySelector('#cn-text');
          const content = String((taNow ? taNow.value : S.cnDraft) || '').trim();
          if (!st || !content) { showToast('상담 내용을 입력하세요.', 'error'); return; }
          const entry = {
            id: `cn_m_${Date.now()}`,
            date: root.querySelector('#cn-date').value || todayStr(),
            studentId: st.studentId,
            name: st.name,
            category: root.querySelector('#cn-cat').value,
            content,
            followUp: root.querySelector('#cn-follow').value.trim(),
          };
          S.cnDraft = '';
          enqueueCounselingMutation('upsert', entry);
          showToast(`✓ ${st.name} 상담 기록됨 (백그라운드 시트 반영 중)`, 'info');
        };
      }
      root.querySelectorAll('[data-cn-del]').forEach((b) => {
        b.onclick = () => {
          const rid = b.dataset.cnDel;
          enqueueCounselingMutation('delete', rid);
          showToast('상담 기록을 삭제했습니다. (백그라운드 시트 반영 중)', 'info');
        };
      });
    } else if (S.activeTab === 'schedule') {
      root.querySelectorAll('[data-ttsem]').forEach((b) => { b.onclick = () => { S.ttSemester = b.dataset.ttsem; saveDataCache(); render(); }; });
      root.querySelectorAll('[data-ttview]').forEach((b) => { b.onclick = () => { S.ttView = b.dataset.ttview; saveDataCache(); render(); }; });
      root.querySelectorAll('[data-ttd]').forEach((b) => { b.onclick = () => { S.ttDay = b.dataset.ttd; render(); }; });
      root.querySelectorAll('[data-sc-view]').forEach((b) => { b.onclick = () => { S.schedView = b.dataset.scView; render(); }; });
      const shiftSchedMonth = (delta) => {
        const cur = S.schedMonth || todayStr().slice(0, 7);
        const dt = new Date(Number(cur.slice(0, 4)), Number(cur.slice(5, 7)) - 1 + delta, 1);
        S.schedMonth = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
        S.schedSelectedDate = '';
        fetchNeisSchoolSchedule(false, `${S.schedMonth}-01`);
        render();
      };
      const prevMo = root.querySelector('#sc-prev-mo');
      if (prevMo) prevMo.onclick = () => shiftSchedMonth(-1);
      const nextMo = root.querySelector('#sc-next-mo');
      if (nextMo) nextMo.onclick = () => shiftSchedMonth(1);
      const thisMo = root.querySelector('#sc-this-mo');
      if (thisMo) thisMo.onclick = () => { S.schedMonth = todayStr().slice(0, 7); S.schedSelectedDate = ''; render(); };
      const clrDay = root.querySelector('#sc-clr-day');
      if (clrDay) clrDay.onclick = () => { S.schedSelectedDate = ''; render(); };
      root.querySelectorAll('[data-sc-day]').forEach((b) => {
        b.onclick = () => {
          const d = b.dataset.scDay;
          S.schedSelectedDate = S.schedSelectedDate === d ? '' : d;
          render();
        };
      });
      root.querySelector('#cal-ev-add').onclick = () => {
        const date = root.querySelector('#cal-ev-date').value;
        const title = root.querySelector('#cal-ev-title').value.trim();
        if (!date || !title) { showToast('날짜와 일정 제목을 입력하세요.', 'error'); return; }
        enqueueCalendarMutation('add', { date, title });
        showToast('✓ 일정 추가됨 (백그라운드 캘린더 반영 중)', 'info');
      };
      root.querySelectorAll('[data-cal-del]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.calDel;
          if (!confirm('이 구글 캘린더 일정을 삭제할까요?')) return;
          enqueueCalendarMutation('delete', { id });
          showToast('일정을 삭제했습니다. (백그라운드 캘린더 반영 중)', 'info');
        };
      });
    } else if (S.activeTab === 'sync') {
      const loginBtn = root.querySelector('#sy-login');
      if (loginBtn) loginBtn.onclick = handleGoogleLogin;
      const demoBtn = root.querySelector('#sy-demo');
      if (demoBtn) demoBtn.onclick = enableDemoMode;
      const refBtn = root.querySelector('#sy-refresh');
      if (refBtn) refBtn.onclick = () => syncAllFromGoogle(false);
      const outBtn = root.querySelector('#sy-logout');
      if (outBtn) outBtn.onclick = () => {
        if (S.accessToken && window.google?.accounts?.oauth2) {
          try { window.google.accounts.oauth2.revoke(S.accessToken); } catch {}
        }
        S.accessToken = '';
        S.tokenExpiresAt = 0;
        S.user = null;
        S.sessionExpired = false;
        S.demoMode = false;
        S.students = [];
        S.attMap = {};
        S.todos = [];
        S.counseling = [];
        S.customSmsList = [];
        S.attQueue = [];
        S.todoQueue = [];
        S.cnQueue = [];
        S.calQueue = [];
        S.smsSyncPending = false;
        S.syncStateByKey = {};
        S.attSyncStatus = 'idle';
        S.bgSyncStatus = 'idle';
        S.cfg.loginHint = '';
        saveCfg(S.cfg);
        clearSessionStorage();
        verifiedTabsBySheet.clear();
        showToast('로그아웃했습니다.', 'info');
        render();
      };
      const pwaCardBtn = root.querySelector('#pwa-install-card-btn');
      if (pwaCardBtn) pwaCardBtn.onclick = triggerPwaInstall;
      const syOpenQr = root.querySelector('#sy-open-qr');
      if (syOpenQr) syOpenQr.onclick = () => openQrGeneratorModal();
      const notifPermBtn = root.querySelector('#sy-notif-perm');
      if (notifPermBtn) notifPermBtn.onclick = () => requestNativeNotificationPermission();
      const notifTestBtn = root.querySelector('#sy-notif-test');
      if (notifTestBtn) notifTestBtn.onclick = async () => {
        if (getNotificationPermissionState() !== 'granted') {
          const ok = await requestNativeNotificationPermission();
          if (!ok) return;
        }
        await sendTodoNativeNotification({ isTest: true });
      };
      const notifSaveBtn = root.querySelector('#sy-notif-save');
      if (notifSaveBtn) notifSaveBtn.onclick = async () => {
        const wantEn = Boolean(root.querySelector('#sy-notif-en')?.checked);
        const wantCalAuto = Boolean(root.querySelector('#sy-notif-cal-auto')?.checked);
        const t1 = String(root.querySelector('#sy-notif-t1')?.value || '08:30').trim();
        const t2 = String(root.querySelector('#sy-notif-t2')?.value || '').trim();
        const scope = root.querySelector('#sy-notif-scope')?.value === 'due_today' ? 'due_today' : 'all';
        if (wantEn && getNotificationPermissionState() !== 'granted') {
          await requestNativeNotificationPermission();
        }
        S.cfg.todoNotifEnabled = wantEn;
        S.cfg.todoCalAlarmAuto = wantCalAuto;
        S.cfg.todoNotifTime = t1 || '08:30';
        S.cfg.todoNotifTime2 = t2;
        S.cfg.todoNotifScope = scope;
        S.cfg.lastNotifSlotKey = '';
        saveCfg(S.cfg);
        showToast('할일 휴대폰 알림 설정을 저장했습니다.', 'success');
        render();
      };
      const copyOri = root.querySelector('#sy-copy-origin');
      if (copyOri) copyOri.onclick = async () => {
        try { await navigator.clipboard.writeText(window.location.origin); showToast('원본 주소를 복사했습니다.', 'success'); }
        catch { showToast(window.location.origin, 'info'); }
      };
      const visBtn = root.querySelector('#sy-toggle-vis');
      if (visBtn) visBtn.onclick = () => { S.showSecrets = !S.showSecrets; render(); };
      const saveCfgBtn = root.querySelector('#sy-save-cfg');
      if (saveCfgBtn) saveCfgBtn.onclick = () => {
        S.cfg.clientId = root.querySelector('#sy-cid').value.trim();
        S.cfg.sheetId = extractSheetId(root.querySelector('#sy-sid').value.trim());
        saveCfg(S.cfg);
        showToast('연동 설정을 이 기기에 저장했습니다.', 'success');
        render();
      };
      const listBtn = root.querySelector('#sy-list-drive');
      if (listBtn) listBtn.onclick = async () => {
        try { await fetchDriveSpreadsheets(); render(); } catch (err) { showToast(err.message, 'error'); }
      };
      root.querySelectorAll('[data-pick-sheet]').forEach((b) => {
        b.onclick = async () => {
          S.cfg.sheetId = b.dataset.pickSheet;
          S.cfg.sheetTitle = b.dataset.pickTitle;
          saveCfg(S.cfg);
          await syncAllFromGoogle(false);
        };
      });
      const schInput = root.querySelector('#sy-sch-q');
      const schBtn = root.querySelector('#sy-sch-go');
      if (schBtn && schInput) {
        schBtn.onclick = () => searchSchoolsNeis(schInput.value);
        schInput.onkeydown = (e) => { if (e.key === 'Enter') searchSchoolsNeis(schInput.value); };
      }
      const saveTimesBtn = root.querySelector('#sy-save-times');
      if (saveTimesBtn) saveTimesBtn.onclick = () => {
        const nextTimes = {};
        DAY_PERIODS.forEach((lbl) => {
          const sEl = root.querySelector(`[data-pt-start="${lbl}"]`);
          const eEl = root.querySelector(`[data-pt-end="${lbl}"]`);
          const sVal = sEl?.value || DEFAULT_TIMES[lbl][0];
          const eVal = eEl?.value || DEFAULT_TIMES[lbl][1];
          nextTimes[lbl] = [sVal, eVal];
        });
        S.cfg.customPeriodTimes = nextTimes;
        saveCfg(S.cfg);
        showToast('교시 시각표를 저장했습니다. 카운트다운에 즉시 반영됩니다.', 'success');
        render();
      };
      const resetTimesBtn = root.querySelector('#sy-reset-times');
      if (resetTimesBtn) resetTimesBtn.onclick = () => {
        S.cfg.customPeriodTimes = null;
        saveCfg(S.cfg);
        showToast('교시 시각을 PC/기본 설정으로 복원했습니다.', 'info');
        render();
      };
      const saveSmsBtn = root.querySelector('#sy-save-sms');
      if (saveSmsBtn) saveSmsBtn.onclick = () => {
        const nextSms = { ...getActiveSmsTemplates() };
        root.querySelectorAll('[data-sms-tpl]').forEach((inp) => {
          nextSms[inp.dataset.smsTpl] = inp.value.trim();
        });
        S.cfg.customSmsTemplates = nextSms;
        saveCfg(S.cfg);
        showToast('학부모 안내 문자 문구를 저장했습니다.', 'success');
        render();
      };
      const resetSmsBtn = root.querySelector('#sy-reset-sms');
      if (resetSmsBtn) resetSmsBtn.onclick = () => {
        S.cfg.customSmsTemplates = null;
        saveCfg(S.cfg);
        showToast('문자 문구를 PC/기본 설정으로 복원했습니다.', 'info');
        render();
      };
      const saveGeminiBtn = root.querySelector('#sy-save-gemini');
      if (saveGeminiBtn) saveGeminiBtn.onclick = () => {
        const val = String(root.querySelector('#sy-gemini-key')?.value || '').trim();
        S.cfg.geminiApiKey = val;
        saveCfg(S.cfg);
        S.voiceDiagMsg = '';
        showToast(val ? 'AI 음성 녹음 키를 이 기기에 저장했습니다. 상담 탭에서 [🎙️ AI 녹음]을 사용할 수 있습니다.' : 'AI 음성 키를 비웠습니다.', 'success');
        render();
      };
      const delGeminiBtn = root.querySelector('#sy-del-gemini');
      if (delGeminiBtn) delGeminiBtn.onclick = () => {
        S.cfg.geminiApiKey = '';
        saveCfg(S.cfg);
        showToast('AI 음성 키를 삭제했습니다. 기본 브라우저 음성 입력으로 전환됩니다.', 'info');
        render();
      };
      const manageCustomSmsBtn = root.querySelector('#sy-manage-custom-sms');
      if (manageCustomSmsBtn) manageCustomSmsBtn.onclick = () => openSmsComposerModal({ mode: 'group', openAddForm: getActiveCustomSmsList().length === 0 });
      root.querySelectorAll('[data-sy-del-csms]').forEach((b) => {
        b.onclick = async () => {
          const cid = b.dataset.syDelCsms;
          const target = getActiveCustomSmsList().find((x) => x.id === cid);
          if (!target || !confirm(`"${target.title}" 맞춤 문구를 삭제할까요?`)) return;
          const ts = utcNowIso();
          S.customSmsList = S.customSmsList.map((item) =>
            item.id === cid ? { ...item, status: 'deleted', updatedAt: ts } : item
          );
          enqueueCustomSmsSync();
          render();
          showToast('맞춤 문구를 삭제했습니다. (백그라운드 시트 반영 중)', 'info');
        };
      });
      root.querySelectorAll('[data-pick-school]').forEach((b) => {
        b.onclick = () => {
          const picked = S.schoolResults[Number(b.dataset.pickSchool)];
          if (!picked) return;
          S.cfg.atptCode = picked.atptCode;
          S.cfg.schoolCode = picked.schoolCode;
          S.cfg.schoolName = picked.schoolName;
          saveCfg(S.cfg);
          S.mealsLoadedDate = '';
          S.mealsCacheByDate = {};
          S.neisSchedSchoolKey = '';
          showToast(`${picked.schoolName} 급식·학사일정이 연동되었습니다.`, 'success');
          fetchTodayMeals(true);
          fetchNeisSchoolSchedule(true);
          render();
        };
      });
    }
  }

  // Continuous Voice Dictation for Counseling Notes (Web Speech + Optional MediaRecorder/Gemini AI)
  let voiceRecog = null;
  let voiceMediaRec = null;
  let voiceMediaStream = null;
  let voiceMediaChunks = [];
  let voiceRecTimer = null;
  let voiceRecStartedAt = 0;
  let voiceSessionCommitted = false;
  let voiceEverStarted = false;
  let voiceEverHeard = false;
  let voiceResultCount = 0;
  let voiceLastError = '';
  let voiceSilentEndCount = 0;
  let voiceStopDelayTimer = null;
  let voiceStopTimer = null;
  let voiceBaseDraft = '';

  function updateVoiceLiveUi() {
    const liveEl = root.querySelector('#cn-voice-live');
    if (liveEl) {
      liveEl.innerHTML = `${esc(S.voiceStatusMsg || '🎤 듣는 중... 말씀해 주세요')}${S.voiceInterim ? `<div style="color:#0f172a;margin-top:3px;">💬 ${esc(S.voiceInterim)}</div>` : ''}`;
    }
    const btn = root.querySelector('#cn-voice-btn');
    if (btn) {
      btn.disabled = Boolean(S.voiceStopping);
      btn.textContent = S.voiceStopping ? '⏳ 변환 중...' : S.voiceListening ? '⏹ 음성 정지' : (S.cfg.geminiApiKey ? '🎙️ AI 녹음' : '🎤 말로 입력');
    }
    // Mirror interim speech live into #cn-text so user immediately sees words appearing
    if (S.voiceListening && S.voiceInterim) {
      const ta = root.querySelector('#cn-text');
      if (ta) {
        const base = String(voiceBaseDraft || '').trim();
        ta.value = base ? `${base} ${S.voiceInterim}` : S.voiceInterim;
      }
    }
  }

  function commitVoiceChunk(rawText) {
    const chunk = String(rawText || '').trim();
    if (!chunk) return false;
    const ta = root.querySelector('#cn-text');
    const cur = String(voiceBaseDraft || S.cnDraft || '').trim();
    if (cur && (cur === chunk || cur.endsWith(` ${chunk}`) || cur.endsWith(chunk))) {
      voiceBaseDraft = cur;
      S.cnDraft = cur;
      if (ta) ta.value = cur;
      return false;
    }
    const next = cur ? `${cur} ${chunk}` : chunk;
    voiceBaseDraft = next;
    S.cnDraft = next;
    if (ta) ta.value = next;
    return true;
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('녹음 파일을 읽을 수 없습니다.'));
      reader.readAsDataURL(blob);
    });
  }

  async function transcribeAudioWithGemini(blob) {
    const apiKey = String(S.cfg.geminiApiKey || '').trim();
    const rawMime = String(blob?.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const b64 = await blobToBase64(blob);
    const prompt = '다음 한국어 음성은 학교 담임교사의 학생 또는 학부모 상담 내용 메모입니다. 서론·설명·기호 없이 들린 내용을 자연스럽고 정확한 한국어 문장으로만 받아적어 주세요.';
    const payload = {
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: rawMime, data: b64 } },
        ],
      }],
    };
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastErr = '';
    for (const model of models) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const txt = (json?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || '').join(' ').trim();
        if (txt) return txt;
        throw new Error('녹음된 음성이 너무 작거나 말이 감지되지 않았습니다.');
      }
      lastErr = json?.error?.message || `HTTP ${res.status}`;
      if (res.status !== 404) break;
    }
    throw new Error(`AI 음성 변환 실패: ${lastErr || 'API 키를 확인하세요.'}`);
  }

  function releaseMediaStream() {
    clearInterval(voiceRecTimer);
    voiceRecTimer = null;
    if (voiceMediaStream) {
      try { voiceMediaStream.getTracks().forEach((t) => t.stop()); } catch {}
      voiceMediaStream = null;
    }
    voiceMediaRec = null;
    voiceMediaChunks = [];
  }

  async function startAiAudioRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('이 브라우저에서는 오디오 녹음(MediaRecorder)을 지원하지 않습니다.', 'error');
      return;
    }
    const ta0 = root.querySelector('#cn-text');
    if (ta0) { S.cnDraft = ta0.value; voiceBaseDraft = ta0.value; }
    S.voiceDiagMsg = '';
    S.voiceListening = true;
    S.voiceStopping = false;
    S.voiceInterim = '';
    S.voiceStatusMsg = '🎙️ 마이크 권한 확인 중...';
    render();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceMediaStream = stream;
      const candTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const pickedMime = candTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const mr = pickedMime ? new MediaRecorder(stream, { mimeType: pickedMime }) : new MediaRecorder(stream);
      voiceMediaChunks = [];
      voiceMediaRec = mr;
      voiceRecStartedAt = Date.now();
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceMediaChunks.push(ev.data);
      };
      mr.start(500);
      S.voiceStatusMsg = '🔴 AI 녹음 중 (00:00) · 완료 후 [음성 정지]를 누르세요';
      updateVoiceLiveUi();
      voiceRecTimer = setInterval(() => {
        if (!S.voiceListening || S.voiceStopping) return;
        const sec = Math.max(0, Math.floor((Date.now() - voiceRecStartedAt) / 1000));
        S.voiceStatusMsg = `🔴 AI 녹음 중 (${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}) · 완료 후 [음성 정지]를 누르세요`;
        updateVoiceLiveUi();
      }, 1000);
    } catch {
      releaseMediaStream();
      S.voiceListening = false;
      S.voiceStopping = false;
      S.voiceStatusMsg = '';
      render();
      showToast('마이크 권한을 허용해 주세요. (브라우저·앱 권한 확인)', 'error');
    }
  }

  function stopAiAudioRecording(silent = false) {
    const mr = voiceMediaRec;
    if (!mr) {
      releaseMediaStream();
      S.voiceListening = false;
      S.voiceStopping = false;
      if (!silent && S.activeTab === 'counseling') render();
      return;
    }
    if (silent) {
      try { mr.onstop = null; if (mr.state !== 'inactive') mr.stop(); } catch {}
      releaseMediaStream();
      S.voiceListening = false;
      S.voiceStopping = false;
      S.voiceStatusMsg = '';
      return;
    }
    if (S.voiceStopping) return;
    S.voiceStopping = true;
    S.voiceStatusMsg = '⏳ AI가 녹음 내용을 텍스트로 변환하는 중...';
    updateVoiceLiveUi();
    mr.onstop = async () => {
      const chunks = [...voiceMediaChunks];
      const mime = mr.mimeType || 'audio/webm';
      releaseMediaStream();
      try {
        const blob = new Blob(chunks, { type: mime });
        if (!blob.size) throw new Error('녹음된 데이터가 없습니다.');
        const text = await transcribeAudioWithGemini(blob);
        commitVoiceChunk(text);
        S.voiceListening = false;
        S.voiceStopping = false;
        S.voiceStatusMsg = '';
        S.voiceDiagMsg = '';
        if (S.activeTab === 'counseling') render();
        showToast('✓ AI 음성 변환 결과를 상담창에 입력했습니다.', 'success');
      } catch (err) {
        S.voiceListening = false;
        S.voiceStopping = false;
        S.voiceStatusMsg = '';
        if (S.activeTab === 'counseling') render();
        showToast(err?.message || 'AI 음성 변환에 실패했습니다.', 'error');
      }
    };
    try {
      if (mr.state !== 'inactive') mr.stop();
      else mr.onstop();
    } catch {
      releaseMediaStream();
      S.voiceListening = false;
      S.voiceStopping = false;
      render();
    }
  }

  function finishVoiceSession(opts = {}) {
    clearTimeout(voiceStopDelayTimer);
    clearTimeout(voiceStopTimer);
    voiceStopDelayTimer = null;
    voiceStopTimer = null;
    if (S.voiceInterim) {
      if (commitVoiceChunk(S.voiceInterim)) voiceSessionCommitted = true;
    } else {
      const ta0 = root.querySelector('#cn-text');
      if (ta0 && !S.voiceListening) S.cnDraft = ta0.value;
    }
    const hadNew = voiceSessionCommitted;
    const started = voiceEverStarted;
    const heard = voiceEverHeard;
    const resCnt = voiceResultCount;
    const lastErr = voiceLastError;
    S.voiceListening = false;
    S.voiceStopping = false;
    S.voiceStatusMsg = '';
    S.voiceInterim = '';
    if (voiceRecog) {
      try {
        voiceRecog.onresult = null;
        voiceRecog.onerror = null;
        voiceRecog.onend = null;
        voiceRecog.onstart = null;
        voiceRecog.onspeechstart = null;
        voiceRecog.onspeechend = null;
        voiceRecog.onnomatch = null;
      } catch {}
      voiceRecog = null;
    }
    if (!opts.silent) {
      if (hadNew) {
        S.voiceDiagMsg = '';
      } else if (!opts.toastMsg) {
        const diagTag = `[진단: 시작${started ? '✓' : '✕'} · 말소리${heard ? '✓' : '✕'} · 결과${resCnt}${lastErr ? ` · 오류:${lastErr}` : ''}]`;
        S.voiceDiagMsg = heard
          ? `이 기기의 브라우저 음성엔진이 말소리를 감지했으나 텍스트 결과를 반환하지 않았습니다. ${diagTag} 아래 입력창의 키보드 마이크(🎙️)를 쓰시거나 [연동] 탭에서 AI 음성 녹음을 연결하면 100% 정확히 입력됩니다.`
          : `마이크에서 말소리가 감지되지 않았습니다. ${diagTag}`;
      }
    }
    if (!opts.silent && S.activeTab === 'counseling') {
      render();
      const ta2 = root.querySelector('#cn-text');
      if (ta2 && S.cnDraft) ta2.value = S.cnDraft;
    }
    if (opts.toastMsg) {
      showToast(opts.toastMsg, opts.toastTone || 'info');
    } else if (!opts.silent) {
      if (hadNew) {
        showToast('✓ 음성 입력 내용을 상담창에 반영했습니다.', 'success');
      } else if (!started && isSamsungBrowser) {
        showToast('삼성 인터넷에서는 웹 음성인식이 제한될 수 있습니다. 키보드 마이크(🎙️) 또는 AI 녹음을 이용해 주세요.', 'error');
      } else if (!heard) {
        showToast('말소리가 감지되지 않았습니다. 마이크 권한 확인 후 다시 시도해 주세요.', 'info');
      } else {
        showToast('기기의 웹 음성엔진이 텍스트를 반환하지 않았습니다. 아래 안내 버튼(키보드 마이크 / AI 녹음)을 이용해 주세요.', 'info');
      }
    }
    voiceSessionCommitted = false;
  }

  function stopCounselingVoice(silent = false) {
    if (voiceMediaRec) {
      stopAiAudioRecording(silent);
      return;
    }
    if (silent || !voiceRecog) {
      if (voiceRecog) {
        try {
          voiceRecog.onresult = null;
          voiceRecog.onerror = null;
          voiceRecog.onend = null;
          voiceRecog.stop();
        } catch {}
      }
      finishVoiceSession({ silent: true });
      return;
    }
    if (S.voiceStopping) return;
    S.voiceStopping = true;
    S.voiceStatusMsg = '⏳ 말씀 마무리 변환 중... (잠시만 기다려 주세요)';
    updateVoiceLiveUi();

    clearTimeout(voiceStopDelayTimer);
    clearTimeout(voiceStopTimer);
    // CRITICAL Android Chrome Fix:
    // Calling rec.stop() immediately on Android cancels the in-flight SpeechRecognizer session and drops onresult.
    // Wait 1200ms first so Android's natural silence detector finishes and emits onresult -> onend!
    const triggerStopNow = () => {
      if (!voiceRecog || !S.voiceStopping) return;
      try { voiceRecog.stop(); } catch { finishVoiceSession({ silent: false }); }
    };
    if (isAndroidBrowser && !voiceSessionCommitted && !S.voiceInterim) {
      voiceStopDelayTimer = setTimeout(triggerStopNow, 1200);
      voiceStopTimer = setTimeout(() => {
        if (S.voiceListening || S.voiceStopping) finishVoiceSession({ silent: false });
      }, 2800);
    } else {
      triggerStopNow();
      voiceStopTimer = setTimeout(() => {
        if (S.voiceListening || S.voiceStopping) finishVoiceSession({ silent: false });
      }, 1800);
    }
  }

  function toggleCounselingVoice() {
    if (S.voiceListening) {
      stopCounselingVoice(false);
      return;
    }
    if (S.cfg.geminiApiKey) {
      startAiAudioRecording();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      S.voiceDiagMsg = '이 브라우저는 웹 음성 인식을 지원하지 않습니다. 키보드 마이크(🎙️)를 쓰시거나 [연동] 탭에서 AI 음성 녹음을 연결해 주세요.';
      render();
      showToast('이 브라우저는 웹 음성 인식을 지원하지 않습니다.', 'error');
      return;
    }
    const ta0 = root.querySelector('#cn-text');
    if (ta0) { S.cnDraft = ta0.value; voiceBaseDraft = ta0.value; }
    else { voiceBaseDraft = S.cnDraft || ''; }
    S.voiceDiagMsg = '';
    S.voiceListening = true;
    S.voiceStopping = false;
    S.voiceInterim = '';
    S.voiceStatusMsg = '🎙️ 마이크 연결 중...';
    voiceSessionCommitted = false;
    voiceEverStarted = false;
    voiceEverHeard = false;
    voiceResultCount = 0;
    voiceLastError = '';
    voiceSilentEndCount = 0;
    let lastRestartAt = 0;

    const startSession = () => {
      if (!S.voiceListening || S.voiceStopping) return;
      try {
        const rec = new SR();
        rec.lang = 'ko-KR';
        rec.continuous = !isAndroidBrowser;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        let sessionFinalIdx = 0;

        rec.onstart = () => {
          voiceEverStarted = true;
          voiceSilentEndCount = 0;
          if (!S.voiceStopping) {
            S.voiceStatusMsg = '🎤 듣는 중... (말씀 후 1초 쉬면 자동 입력됩니다)';
            updateVoiceLiveUi();
          }
        };
        rec.onspeechstart = () => {
          voiceEverHeard = true;
          if (!S.voiceStopping) {
            S.voiceStatusMsg = '🗣️ 말소리 감지됨 · 받아쓰는 중...';
            updateVoiceLiveUi();
          }
        };
        rec.onspeechend = () => {
          if (!S.voiceStopping) {
            S.voiceStatusMsg = '⏳ 음성 텍스트 변환 중...';
            updateVoiceLiveUi();
          }
        };
        rec.onnomatch = () => {
          voiceLastError = 'no-match';
        };
        rec.onresult = (ev) => {
          voiceEverHeard = true;
          voiceResultCount += 1;
          const finalParts = [];
          const interimParts = [];
          const startIdx = Math.max(ev.resultIndex || 0, sessionFinalIdx);
          for (let i = startIdx; i < ev.results.length; i++) {
            const tr = String(ev.results[i]?.[0]?.transcript || '').trim();
            if (!tr) continue;
            if (ev.results[i].isFinal) {
              finalParts.push(tr);
              sessionFinalIdx = i + 1;
            } else {
              interimParts.push(tr);
            }
          }
          const finalTxt = finalParts.join(' ').trim();
          if (finalTxt) {
            if (commitVoiceChunk(finalTxt)) voiceSessionCommitted = true;
            S.voiceInterim = '';
          }
          const interimTxt = interimParts.join(' ').trim();
          if (interimTxt) S.voiceInterim = interimTxt;
          else if (finalTxt) S.voiceInterim = '';
          updateVoiceLiveUi();
          if (S.voiceStopping && finalTxt) {
            finishVoiceSession({ silent: false });
          }
        };
        rec.onerror = (err) => {
          const code = String(err?.error || '');
          if (code && code !== 'no-speech') voiceLastError = code;
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            finishVoiceSession({
              silent: false,
              toastMsg: isIosBrowser
                ? '마이크 또는 받아쓰기 권한이 필요합니다. (설정 → 일반 → 키보드 → 받아쓰기 켜기)'
                : '마이크 권한을 허용해 주세요. (브라우저·앱 권한 설정 확인)',
              toastTone: 'error',
            });
          } else if (code === 'audio-capture') {
            finishVoiceSession({ silent: false, toastMsg: '마이크 장치를 찾을 수 없습니다. 기기 권한을 확인해 주세요.', toastTone: 'error' });
          } else if (code === 'network') {
            finishVoiceSession({ silent: false, toastMsg: '음성 인식 네트워크 오류가 발생했습니다. 인터넷 연결을 확인해 주세요.', toastTone: 'error' });
          } else if (code === 'language-not-supported') {
            finishVoiceSession({ silent: false, toastMsg: '한국어 음성 인식을 지원하지 않는 환경입니다. 키보드 마이크 또는 AI 녹음을 이용해 주세요.', toastTone: 'error' });
          } else if (code === 'no-speech' && !S.voiceStopping) {
            S.voiceStatusMsg = '🎤 소리를 기다리는 중... 말씀해 주세요';
            updateVoiceLiveUi();
          }
        };
        rec.onend = () => {
          if (S.voiceInterim) {
            if (commitVoiceChunk(S.voiceInterim)) voiceSessionCommitted = true;
            S.voiceInterim = '';
          }
          if (S.voiceStopping) {
            finishVoiceSession({ silent: false });
            return;
          }
          if (!voiceEverStarted) {
            voiceSilentEndCount += 1;
            if (voiceSilentEndCount >= 2) {
              finishVoiceSession({
                silent: false,
                toastMsg: isSamsungBrowser
                  ? '삼성 인터넷에서는 웹 음성인식이 차단될 수 있습니다. 키보드 마이크(🎙️) 또는 AI 녹음을 이용해 주세요.'
                  : '브라우저 음성 인식이 시작되지 않았습니다. 키보드 마이크(🎙️) 또는 AI 녹음을 이용해 주세요.',
                toastTone: 'error',
              });
              return;
            }
          }
          if (S.voiceListening && S.activeTab === 'counseling') {
            const now = Date.now();
            const delay = now - lastRestartAt < 600 ? 350 : 180;
            lastRestartAt = now;
            setTimeout(() => { if (S.voiceListening && !S.voiceStopping && S.activeTab === 'counseling') startSession(); }, delay);
          }
        };
        voiceRecog = rec;
        rec.start();
      } catch {
        finishVoiceSession({ silent: false, toastMsg: '음성 인식을 시작할 수 없습니다. 키보드 마이크(🎙️)를 이용해 주세요.', toastTone: 'error' });
      }
    };
    startSession();
    render();
  }

  // Live 30s period countdown ticker & 60s proactive Google session monitor
  setInterval(() => {
    const el = root.querySelector('#mh-countdown-text');
    if (el && S.activeTab === 'home') {
      const st = computeLivePeriodStatus();
      el.textContent = `${st.icon} ${st.text}`;
    }
    if (S.user && !S.demoMode && S.tokenExpiresAt) {
      const remain = S.tokenExpiresAt - Date.now();
      const wasSoon = S.sessionExpiringSoon;
      const wasExp = S.sessionExpired;
      if (remain <= 60000) {
        S.sessionExpired = true;
        S.sessionExpiringSoon = false;
      } else if (remain <= 8 * 60 * 1000) {
        S.sessionExpiringSoon = true;
      } else {
        S.sessionExpiringSoon = false;
      }
      if (wasSoon !== S.sessionExpiringSoon || wasExp !== S.sessionExpired) {
        render();
      }
    }
    checkScheduledTodoNotifications();
  }, 30000);

  // Hardware Back Button: Close Modal -> Previous Tab -> Double-Back to Exit
  window.addEventListener('popstate', () => {
    if (modalRoot.innerHTML.trim()) {
      modalRoot.innerHTML = '';
      try { window.history.pushState({ stsGuard: true, tab: S.activeTab }, ''); } catch {}
      return;
    }
    if (S.tabHistory.length > 0) {
      const prev = S.tabHistory.pop();
      S.activeTab = prev || 'home';
      render();
      window.scrollTo(0, 0);
      if (S.tabHistory.length === 0) {
        try { window.history.pushState({ stsGuard: true, tab: S.activeTab }, ''); } catch {}
      }
      return;
    }
    if (S.activeTab !== 'home') {
      S.activeTab = 'home';
      render();
      window.scrollTo(0, 0);
      try { window.history.pushState({ stsGuard: true, tab: 'home' }, ''); } catch {}
      return;
    }
    const now = Date.now();
    if (now - S.lastBackPressAt < 2200) {
      window.history.back();
      return;
    }
    S.lastBackPressAt = now;
    try { window.history.pushState({ stsGuard: true, tab: 'home' }, ''); } catch {}
    showToast('뒤로가기를 한 번 더 누르면 앱이 종료됩니다.', 'info');
  });

  // PWA Install & Service Worker Wiring
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    S.deferredInstallPrompt = e;
    render();
  });
  window.addEventListener('appinstalled', () => {
    S.deferredInstallPrompt = null;
    S.isStandalone = true;
    showToast('스마트 교무실 모바일 앱이 설치되었습니다!', 'success');
    render();
  });
  window.addEventListener('online', () => {
    if (S.accessToken && Date.now() < S.tokenExpiresAt - 30000) {
      if (S.attQueue.length > 0) scheduleAttendanceFlush(400);
      if (getPendingNonAttCount() > 0) scheduleBgFlush(500);
    }
  });
  let lastMobileAutoPullAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || S.demoMode || S.busy || S.voiceListening) return;
    if (!S.user || !S.accessToken || Date.now() >= S.tokenExpiresAt - 60000 || !S.cfg.sheetId) return;
    if (modalRoot.innerHTML.trim()) return;
    if (Date.now() - lastMobileAutoPullAt < 10000) return;
    lastMobileAutoPullAt = Date.now();
    if (getTotalPendingCount() > 0) flushAllPendingQueues({ interactive: false });
    else syncAllFromGoogle(true, false);
    checkScheduledTodoNotifications();
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev.data?.type === 'OPEN_TAB' && ev.data.tab) {
        navigateTab(ev.data.tab);
      }
    });
  }

  // Initial route: restore cached Google session & bootstrap public config quietly
  async function bootstrap() {
    if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') {
      try {
        const res = await fetch('/api/mobile/bootstrap');
        if (res.ok) {
          const data = await res.json();
          if (data.clientId && !S.cfg.clientId) S.cfg.clientId = data.clientId;
          if (data.sheetId && !S.cfg.sheetId) S.cfg.sheetId = data.sheetId;
          if (data.sheetTitle && !S.cfg.sheetTitle) S.cfg.sheetTitle = data.sheetTitle;
          if (data.atptCode && data.schoolCode) {
            S.cfg.atptCode = data.atptCode;
            S.cfg.schoolCode = data.schoolCode;
            if (data.schoolName) S.cfg.schoolName = data.schoolName;
          }
          saveCfg(S.cfg);
        }
      } catch {}
    }
    const urlTab = qp.get('tab');
    if (!S.cfg.clientId || !S.cfg.sheetId) {
      S.activeTab = 'sync';
    } else if (urlTab && ['home', 'attendance', 'todos', 'counseling', 'schedule', 'sync'].includes(urlTab)) {
      S.activeTab = urlTab;
    } else {
      S.activeTab = 'home';
    }
    try {
      window.history.replaceState({ stsRoot: true, tab: S.activeTab }, '');
      window.history.pushState({ stsGuard: true, tab: S.activeTab }, '');
    } catch {}
    fetchTodayMeals(true);
    fetchNeisSchoolSchedule();
    render();

    // Auto-resume active session on refresh with zero login prompt
    if (S.user && S.accessToken && Date.now() < S.tokenExpiresAt - 60000 && S.cfg.sheetId) {
      if (getTotalPendingCount() > 0) {
        await flushAllPendingQueues({ interactive: false });
      }
      await syncAllFromGoogle(true, false);
      checkScheduledTodoNotifications();
    }
  }
  bootstrap();
})();
