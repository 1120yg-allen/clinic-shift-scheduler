// 排班邏輯測試：不開瀏覽器，用假的 DOM 載入 src/app.js，直接呼叫排班與檢查函式。
// 執行：node tests/logic.test.js
const fs = require('fs');
const path = require('path');

const el = () => ({ addEventListener() {}, set innerHTML(v) {}, get innerHTML() { return ''; }, querySelector() { return null }, hidden: true, style: {}, dataset: {} });
global.window = { Platform: { boot: () => new Promise(() => {}) } };
global.document = { getElementById: () => el(), addEventListener() {}, activeElement: { closest() { return null; } } };
global.innerWidth = 1000; global.innerHeight = 800;
global.location = { href: 'http://localhost/' };
global.localStorage = { getItem() { return null; }, setItem() {} };

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
const tests = `
let failed = 0;
const ok = (c, name) => { console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) failed++; };

cfg = normalizeCfg({ ...defaultCfg(), employees: demoEmployees(), published: ['2026-11'] });
isAdmin = true;
const months = ['2026-10', '2026-11', '2026-12'];
for (const m of months) {
  ym = m;
  [shiftMonth(m, -1), m, shiftMonth(m, 1)].forEach(x => { roster[x] = roster[x] || { cells: {} }; });
  autoMonth('pt'); autoMonth('asst');
}
const bad = /間隔|連續|沒有例假|沒有休息日|工時.*超過|只休/;
for (const m of months) for (const g of ['pt', 'asst']) {
  const msgs = analyze(m, g).msgs.filter(x => bad.test(x));
  ok(msgs.length === 0, '自動排班 ' + m + ' ' + GROUPS[g] + ' 沒有勞基法違規' + (msgs.length ? '：' + msgs[0] : ''));
}
// 助理的月工時接近應上班時數
const a1 = cfg.employees.find(e => e.group === 'asst');
const s1 = summaryOf(a1, '2026-11');
ok(Math.abs(s1.work - s1.base) <= 4, '助理 11 月工時接近應上班時數（' + f1(s1.work) + ' / ' + f1(s1.base) + '）');
// 基本工時 = 上班日 × 8
ok(workdaysOf('2026-10') === 20 && workdaysOf('2026-11') === 21, '2026 年 10、11 月上班日 20、21 天');
ok(workdaysOf('2027-01') === 20 && workdaysOf('2027-02') === 15 && workdaysOf('2027-12') === 21, '2027 年 1、2、12 月上班日 20、15、21 天');
ok(Array.from({ length: 12 }, (_, i) => workdaysOf('2027-' + String(i + 1).padStart(2, '0'))).reduce((a, b) => a + b, 0) === 365 - 121, '2027 年全年放假 121 天，與人事行政總處公告一致');
// 特休天數（週年制）
const e1 = cfg.employees[0]; // 2016-03-01 到職
ok(leavePeriod(e1.hire, '2026-10-31').days === 16, '滿 10 年特休 16 天');
ok(leavePeriod('2026-04-01', '2026-10-31').days === 3, '滿 6 個月特休 3 天');
ok(leavePeriod('2025-11-01', '2026-11-01').days === 7, '滿 1 年特休 7 天');
// 員工畫休優先
reqs = { u1: { empId: e1.id, dates: { '2026-11-04': 'o_manual', '2026-11-05': 'o_leave', '2026-11-10': 'o_fixed' } } };
ym = '2026-11'; autoMonth('pt');
ok(codeAt(e1.id, '2026-11-04') === 'o_manual' && codeAt(e1.id, '2026-11-05') === 'o_leave' && codeAt(e1.id, '2026-11-10') === 'o_fixed', '員工畫的徒手日、特休、例假會排進去');
ok(analyze('2026-11', 'pt').msgs.filter(x => bad.test(x)).length === 0, '有畫休時仍然沒有勞基法違規');
// 假別檢查
for (let i = 1; i <= 12; i++) setLocal(e1.id, '2026-11-' + String(i + 12).padStart(2, '0'), 'l_personal');
for (let i = 1; i <= 4; i++) setLocal(e1.id, '2026-12-' + String(i).padStart(2, '0'), 'l_family');
ok(analyze('2026-11', 'pt').msgs.some(x => /事假/.test(x) && /超過/.test(x)), '事假加照顧假超過 14 天會提醒');
cfg.employees[0].leaveAdj = { l_personal: 30 };
ok(!analyze('2026-11', 'pt').msgs.some(x => /事假.*超過/.test(x)), '管理者調高個人事假上限後不再提醒');
// 換班
const d1 = monthDates('2026-11').find(d => { const o = optOf(codeAt('e4', d)); return o && o.kind === 'work' && o.dept; });
const p = { id: 't', fromEmp: 'e4', toEmp: 'e5', type: 'cover', dateA: d1, dateB: '', fromCode: codeAt('e4', d1), toCodeA: codeAt('e5', d1), fromCodeB: '', toCodeB: '', createdAt: '2026-11-01T00:00:00Z' };
const before = [codeAt('e4', d1), codeAt('e5', d1)];
applySwapLocal(p);
ok(codeAt('e4', d1) === before[1] && codeAt('e5', d1) === before[0], '代班後兩人的班互換');
// 輔助
ok(f1(8) === '8.0' && f1(7.96) === '8.0', '時數顯示到小數點後一位');
ok(mdLite('# 標題\\n- 一\\n- 二').includes('<li>二</li>'), '自訂規則的簡易 markdown');
// 可調整的規則
cfg = normalizeCfg({ ...cfg, rules: { ...RULE_DEF, maxRun: 4 } });
ym = '2026-11'; autoMonth('pt');
const longest = Math.max(...cfg.employees.filter(e => e.group === 'pt').map(e => { let r = 0, m = 0; monthDates('2026-11').forEach(d => { const o = optOf(codeAt(e.id, d)); r = o && o.kind === 'work' ? r + 1 : 0; m = Math.max(m, r); }); return m; }));
ok(longest <= 4, '最多連續上班改成 4 天後，自動排班不超過 4 天（實際 ' + longest + '）');
cfg = normalizeCfg({ ...cfg, rules: { ...RULE_DEF, weekH: 32 } });
ok(analyze('2026-11', 'pt').msgs.some(m => /這週工時/.test(m)), '每週工時上限改成 32 小時會提醒');
cfg = normalizeCfg({ ...cfg, rules: { ...RULE_DEF, weekH: 32, checkWeekH: false } });
ok(!analyze('2026-11', 'pt').msgs.some(m => /這週工時/.test(m)), '關閉每週工時檢查後不再提醒');
cfg = normalizeCfg({ ...cfg, rules: { ...RULE_DEF } });
const nSes = cfg.sessions.length; addSession();
ok(cfg.sessions.length === nSes + 1 && cfg.demand.wk.d_bone.length === nSes + 1, '新增診次會同步加長最低人數表');
delSession(cfg.sessions[cfg.sessions.length - 1].id);
ok(cfg.sessions.length === nSes && cfg.demand.wk.d_bone.length === nSes, '刪除診次會同步縮短最低人數表');
cfg = normalizeCfg({ ...cfg, demandMode: 'weekday', demand: { ...cfg.demand, d0: { d_bone: [3, 3, 3] } } });
ok(demandFor('2026-11-02').d_bone[0] === 3 && JSON.stringify(demandFor('2026-11-03')) === '{}', '依星期分開設定最低人數');
cfg = normalizeCfg({ ...cfg, demandMode: 'simple' });
const ea = cfg.employees.find(e => e.group === 'asst');
cfg = normalizeCfg({ ...cfg, employees: cfg.employees.map(e => e.id === ea.id ? { ...e, baseHours: 60 } : e) });
ok(summaryOf(cfg.employees.find(e => e.id === ea.id), '2026-11').base === 60, '每月應上班時數可以手動設定');
cfg = normalizeCfg({ ...cfg, groupLabels: { pt: '治療師', asst: '小幫手' } });
ok(GROUPS.pt === '治療師' && GROUPS.asst === '小幫手', '分頁名稱可以改');
process.exit(failed ? 1 : 0);
`;
// eslint-disable-next-line no-eval
eval(src + tests);
