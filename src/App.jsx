import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";

var CONDS = ["상", "중", "하"];
var DIFFS = ["복합판단", "단순판단", "복합노동", "단순노동"];
var DIFF_MATCH = { "상": ["복합판단"], "중": ["단순판단", "복합노동"], "하": ["단순노동"] };
var DIFF_DESC = { "복합판단": "O/X로 답 불가", "단순판단": "선택지 3개 이하", "복합노동": "복합 실행", "단순노동": "반복 작업" };
var CS = {
  "상": { bg: "#ECFDF5", tx: "#065F46", ac: "#10B981", db: "#064E3B", dt: "#A7F3D0" },
  "중": { bg: "#FFFBEB", tx: "#92400E", ac: "#F59E0B", db: "#78350F", dt: "#FDE68A" },
  "하": { bg: "#FEF2F2", tx: "#991B1B", ac: "#EF4444", db: "#7F1D1D", dt: "#FECACA" }
};
var TCOL = ["#3B82F6", "#8B5CF6", "#EC4899", "#F97316", "#14B8A6", "#6366F1", "#84CC16", "#EF4444"];
var DN = ["월", "화", "수", "목", "금", "토", "일"];

function fH(h) { return h < 12 ? h + "AM" : h === 12 ? "12PM" : (h - 12) + "PM"; }
function tK(d) { return d.toISOString().split("T")[0]; }
function NOW() { return tK(new Date()); }
function gDow(s) { return new Date(s + "T12:00:00").getDay(); }
function curHour() { return new Date().getHours(); }

function ld(k, fb) { try { var r = localStorage.getItem(k); return r !== null ? JSON.parse(r) : fb; } catch (e) { return fb; } }
function sv(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.error(e); } }

var B = { border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", outline: "none", background: "none", fontFamily: "inherit" };

var CSS_TEXT = [
  "@keyframes pop{0%{transform:scale(1)}50%{transform:scale(1.25)}100%{transform:scale(1)}}",
  "@keyframes fadeUp{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:translateY(0)}}",
  "@keyframes glow{0%{box-shadow:0 0 0 0 rgba(34,197,94,0.4)}70%{box-shadow:0 0 0 10px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}",
  "@keyframes slideIn{0%{opacity:0;transform:translateY(12px)}100%{opacity:1;transform:translateY(0)}}",
  "@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}",
  "@keyframes undoIn{0%{opacity:0;transform:translateY(20px)}100%{opacity:1;transform:translateY(0)}}",
  "@keyframes undoOut{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(20px)}}",
  ".slide-in{animation:slideIn 0.25s ease-out}",
  ".row-enter{animation:fadeUp 0.2s ease-out}",
  ".check-pop{animation:pop 0.3s ease-out}",
  ".glow-ring{animation:glow 0.6s ease-out}",
  ".now-pulse{animation:pulse 2s ease-in-out infinite}",
  ".cb{transition:all 0.15s ease}.cb:active{transform:scale(0.9)!important}",
  ".tb{transition:all 0.12s ease}.tb:active{transform:scale(0.97)}",
  ".undo-toast{animation:undoIn 0.2s ease-out}",
  ".undo-toast-out{animation:undoOut 0.2s ease-out forwards}"
].join("\n");

function getNudge(hr, mustDone, mustTotal, schCnt, streak, autoPrefilled) {
  if (schCnt === 0) {
    if (hr < 10) return "컨디션을 체크하고 자동 배치를 눌러보세요.";
    if (hr < 14) return "아직 시작 안 했어요. 지금이라도.";
    return "하루가 기록 없이 지나가고 있어요.";
  }
  if (autoPrefilled && mustTotal > 0 && mustDone === 0) return "지난 패턴 기반으로 오늘이 세팅되었습니다. 핵심을 확정하고 시작하세요.";
  if (mustTotal > 0 && mustDone >= mustTotal) return "오늘의 핵심을 모두 완료했습니다! 보너스에 도전해보세요.";
  if (hr >= 20 && mustDone < mustTotal) return "미완료 블록은 영점 조정의 근거가 됩니다.";
  if (hr >= 15 && mustTotal > 0 && mustDone < mustTotal) return "핵심 " + (mustTotal - mustDone) + "개 남았어요. 지금 하나만.";
  if (streak >= 5) return "🔥 " + streak + "일 연속. 오늘도 이어가세요.";
  return null;
}

function autoSchedule(hours, conditions, tasks) {
  var schedule = {}; var rest = {};
  var sorted = tasks.slice().sort(function(a, b) {
    if (a.isCore !== b.isCore) return b.isCore ? 1 : -1;
    if (a.isTimeSaver !== b.isTimeSaver) return b.isTimeSaver ? 1 : -1;
    return (b.importance || 0) - (a.importance || 0);
  });
  var lastCat = null;
  for (var i = 0; i < hours.length; i++) {
    var hr = hours[i]; var cond = conditions[hr]; if (!cond) continue;
    var matched = DIFF_MATCH[cond] || [];
    var available = sorted.filter(function(t) { return matched.indexOf(t.difficulty) >= 0; });
    if (available.length === 0) continue;
    var pick = null;
    if (lastCat) { var sameCat = available.filter(function(t) { return t.category && t.category === lastCat; }); if (sameCat.length > 0) pick = sameCat[0]; }
    if (!pick) pick = available[0];
    schedule[hr] = pick.id; lastCat = pick.category || null;
  }
  for (var j = 0; j < hours.length - 1; j++) {
    if (conditions[hours[j]] === "하" && conditions[hours[j + 1]] === "하" && schedule[hours[j]]) { delete schedule[hours[j]]; rest[hours[j]] = true; }
  }
  return { schedule: schedule, rest: rest };
}

function regroupSchedule(hours, schedule, conditions, tasks) {
  var entries = []; var catGroups = {}; var noCat = [];
  hours.forEach(function(hr) { var tid = schedule[hr]; if (!tid) return; var task = tasks.find(function(t) { return t.id === tid; }); if (!task) return; entries.push({ hr: hr, tid: tid, task: task }); if (task.category) { if (!catGroups[task.category]) catGroups[task.category] = []; catGroups[task.category].push(task); } else { noCat.push(task); } });
  var catOrder = Object.keys(catGroups).sort(function(a, b) { return entries.findIndex(function(e) { return e.task.category === a; }) - entries.findIndex(function(e) { return e.task.category === b; }); });
  var desiredTasks = []; catOrder.forEach(function(cat) { catGroups[cat].forEach(function(t) { desiredTasks.push(t); }); }); noCat.forEach(function(t) { desiredTasks.push(t); });
  var availSlots = hours.filter(function(h) { return schedule[h]; }).sort(function(a, b) { return a - b; });
  var newSch = {}; var unplaced = desiredTasks.slice();
  availSlots.forEach(function(hr) { var cond = conditions[hr]; var matched = DIFF_MATCH[cond] || []; for (var i = 0; i < unplaced.length; i++) { if (matched.indexOf(unplaced[i].difficulty) >= 0) { newSch[hr] = unplaced[i].id; unplaced.splice(i, 1); return; } } if (schedule[hr]) newSch[hr] = schedule[hr]; });
  return newSch;
}

function detectSwitches(hours, schedule, tasks) {
  var catBlocks = {};
  hours.forEach(function(hr) { var tid = schedule[hr]; if (!tid) return; var task = tasks.find(function(t) { return t.id === tid; }); if (!task || !task.category) return; if (!catBlocks[task.category]) catBlocks[task.category] = []; catBlocks[task.category].push(hr); });
  var warnings = [];
  Object.keys(catBlocks).forEach(function(cat) { var hrs = catBlocks[cat].sort(function(a, b) { return a - b; }); if (hrs.length < 2) return; var gaps = 0; for (var i = 1; i < hrs.length; i++) { if (hrs[i] - hrs[i - 1] > 1) gaps++; } if (gaps > 0) warnings.push({ category: cat, gaps: gaps, savedMinutes: gaps * 20 }); });
  return warnings;
}

function suggestMustDos(schedule, tasks, maxCount) {
  var entries = []; Object.keys(schedule).forEach(function(hr) { var task = tasks.find(function(t) { return t.id === schedule[hr]; }); if (!task) return; entries.push({ hr: Number(hr), task: task }); });
  entries.sort(function(a, b) { if (a.task.isCore !== b.task.isCore) return b.task.isCore ? 1 : -1; if (a.task.isTimeSaver !== b.task.isTimeSaver) return b.task.isTimeSaver ? 1 : -1; return (b.task.importance || 0) - (a.task.importance || 0); });
  var seen = {}; var result = [];
  entries.forEach(function(e) { if (!seen[e.task.id] && result.length < maxCount) { seen[e.task.id] = true; result.push(e.hr); } });
  return result;
}

// 4-week trend calculator
function calcWeekRate(hist, weekStart) {
  var ts = 0; var tc = 0;
  for (var i = 0; i < 7; i++) {
    var d = new Date(weekStart); d.setDate(weekStart.getDate() + i);
    var k = tK(d); var dd = hist[k];
    if (!dd) continue;
    ts += Object.keys(dd.schedule || {}).length + Object.keys(dd.rest || {}).length;
    tc += Object.keys(dd.completed || {}).length;
  }
  return ts > 0 ? Math.round((tc / ts) * 100) : -1;
}

export default function App() {
  var [dark, setDark] = useState(function() { return window.matchMedia && window.matchMedia("(prefers-color-scheme:dark)").matches; });
  var [tab, setTab] = useState("today");
  var [date, setDate] = useState(NOW());
  var [day, setDay] = useState({ conditions: {}, schedule: {}, rest: {}, completed: {}, committed: false, mustDos: [] });
  var [tasks, setTasks] = useState([]);
  var [ready, setReady] = useState(false);
  var [wk, setWk] = useState({});
  var [showAdd, setShowAdd] = useState(false);
  var [editTask, setEditTask] = useState(null);
  var [selSlot, setSelSlot] = useState(null);
  var [preds, setPreds] = useState({});
  var [hist, setHist] = useState({});
  var [histOk, setHistOk] = useState(false);
  var [templates, setTemplates] = useState([]);
  var [showTplName, setShowTplName] = useState(false);
  var [tplName, setTplName] = useState("");
  var [showReport, setShowReport] = useState(false);
  var [taskStats, setTaskStats] = useState({});
  var [settings, setSettings] = useState({ startHour: 9, endHour: 19, onboarded: false });
  var [onboardStep, setOnboardStep] = useState(0);
  var [showSettings, setShowSettings] = useState(false);
  var [showGuide, setShowGuide] = useState(false);
  var [celebrate, setCelebrate] = useState(null);
  var [streak, setStreak] = useState(0);
  var [nowHr, setNowHr] = useState(curHour());
  var [switchWarnings, setSwitchWarnings] = useState([]);
  var [showMustConfirm, setShowMustConfirm] = useState(false);
  var [expandedTask, setExpandedTask] = useState(null);
  var [autoPrefilled, setAutoPrefilled] = useState(false);
  // UNDO
  var [undoState, setUndoState] = useState(null); // {day, label}
  var [undoVisible, setUndoVisible] = useState(false);
  var [undoFading, setUndoFading] = useState(false);
  var undoTimer = useRef(null);

  var HOURS = useMemo(function() { var h = []; for (var i = settings.startHour; i < settings.endHour; i++) h.push(i); return h; }, [settings.startHour, settings.endHour]);

  useEffect(function() { var iv = setInterval(function() { setNowHr(curHour()); }, 60000); return function() { clearInterval(iv); }; }, []);
  useEffect(function() { var mq = window.matchMedia("(prefers-color-scheme:dark)"); var fn = function(e) { setDark(e.matches); }; mq.addEventListener("change", fn); return function() { mq.removeEventListener("change", fn); }; }, []);

  useEffect(function() {
    (async function() {
      var results = await Promise.all([ld("day:" + date, { conditions: {}, schedule: {}, rest: {}, completed: {}, committed: false, mustDos: [] }), ld("tasks", []), ld("templates", []), ld("settings", { startHour: 9, endHour: 19, onboarded: false })]);
      var dd = results[0]; if (!dd.completed) dd.completed = {}; if (!dd.rest) dd.rest = {}; if (!dd.mustDos) dd.mustDos = [];
      setDay(dd); setTasks(results[1]); setTemplates(results[2]); setSettings(results[3]); setReady(true); setAutoPrefilled(false);
    })();
  }, [date]);

  useEffect(function() {
    (async function() {
      var h = {}; var now = new Date();
      for (var i = 0; i <= 35; i++) { var d = new Date(now); d.setDate(now.getDate() - i); var k = tK(d); var dd = await ld("day:" + k, null); if (dd && (Object.keys(dd.conditions || {}).length > 0 || Object.keys(dd.schedule || {}).length > 0)) h[k] = dd; }
      var stk = 0; for (var j = 1; j <= 35; j++) { var d2 = new Date(now); d2.setDate(now.getDate() - j); if (h[tK(d2)]) stk++; else break; }
      setHist(h); setHistOk(true); setStreak(stk);
    })();
  }, []);

  useEffect(function() {
    if (!histOk) return;
    var dow = gDow(date);
    var same = Object.entries(hist).filter(function(x) { return gDow(x[0]) === dow; }).map(function(x) { return x[1]; });
    if (!same.length) { setPreds({}); return; }
    var p = {};
    HOURS.forEach(function(hr) { var c = { "상": 0, "중": 0, "하": 0 }; same.forEach(function(d) { if (d.conditions && d.conditions[hr]) c[d.conditions[hr]]++; }); var best = Object.entries(c).sort(function(a, b) { return b[1] - a[1]; })[0]; if (best[1] > 0) p[hr] = { cond: best[0] }; });
    setPreds(p);
  }, [date, histOk, hist, HOURS]);

  // AUTO-PREFILL: When opening today with enough history, fill everything automatically
  useEffect(function() {
    if (!histOk || !ready || autoPrefilled) return;
    if (date !== NOW()) return;
    if (!settings.onboarded) return;
    if (Object.keys(day.conditions).length > 0) return; // already has conditions
    if (Object.keys(day.schedule).length > 0) return; // already has schedule
    if (tasks.length === 0) return;

    // Check if we have predictions
    var dow = gDow(date);
    var same = Object.entries(hist).filter(function(x) { return gDow(x[0]) === dow; }).map(function(x) { return x[1]; });
    if (same.length < 2) return; // need at least 2 same-day data points

    // Auto-apply predictions
    var nc = {};
    HOURS.forEach(function(hr) {
      var c = { "상": 0, "중": 0, "하": 0 };
      same.forEach(function(d) { if (d.conditions && d.conditions[hr]) c[d.conditions[hr]]++; });
      var best = Object.entries(c).sort(function(a, b) { return b[1] - a[1]; })[0];
      if (best[1] > 0) nc[hr] = best[0];
    });

    if (Object.keys(nc).length < 3) return; // not enough predictions

    // Auto-schedule
    var result = autoSchedule(HOURS, nc, tasks);
    var suggested = suggestMustDos(result.schedule, tasks, 3);

    var newDay = Object.assign({}, day, {
      conditions: nc,
      schedule: result.schedule,
      rest: result.rest,
      mustDos: suggested,
      committed: false
    });

    setDay(newDay);
    sv("day:" + date, newDay);
    setAutoPrefilled(true);

    // Show undo
    setUndoState({ day: Object.assign({}, day), label: "자동 세팅" });
    setUndoVisible(true); setUndoFading(false);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(function() { setUndoFading(true); setTimeout(function() { setUndoVisible(false); setUndoState(null); }, 200); }, 5000);

    // Show must-do confirmation overlay
    if (suggested.length > 0) {
      setShowMustConfirm(true);
    }
  }, [histOk, ready, date, day, tasks, settings, HOURS, hist, autoPrefilled]);

  useEffect(function() {
    if (!histOk || !tasks.length) return; var stats = {};
    tasks.forEach(function(t) { stats[t.id] = { scheduled: 0, completed: 0 }; });
    Object.values(hist).forEach(function(dd) { if (!dd.schedule) return; Object.entries(dd.schedule).forEach(function(x) { if (!stats[x[1]]) return; stats[x[1]].scheduled++; if (dd.completed && dd.completed[x[0]]) stats[x[1]].completed++; }); });
    setTaskStats(stats);
  }, [histOk, hist, tasks]);

  useEffect(function() {
    if (Object.keys(day.schedule).length < 2) { setSwitchWarnings([]); return; }
    setSwitchWarnings(detectSwitches(HOURS, day.schedule, tasks));
  }, [day.schedule, HOURS, tasks]);

  // 4-week trend data
  var weekTrend = useMemo(function() {
    if (!histOk) return [];
    var now = new Date();
    var currentDow = now.getDay();
    var currentMon = new Date(now);
    currentMon.setDate(now.getDate() - ((currentDow + 6) % 7));
    var weeks = [];
    for (var w = 0; w < 4; w++) {
      var weekStart = new Date(currentMon);
      weekStart.setDate(currentMon.getDate() - (w * 7));
      var rate = calcWeekRate(hist, weekStart);
      var label = (weekStart.getMonth() + 1) + "/" + weekStart.getDate();
      weeks.unshift({ label: label, rate: rate });
    }
    return weeks;
  }, [histOk, hist]);

  // UNDO helper
  function saveDayWithUndo(nd, label) {
    setUndoState({ day: JSON.parse(JSON.stringify(day)), label: label });
    setDay(nd); sv("day:" + date, nd);
    setUndoVisible(true); setUndoFading(false);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(function() { setUndoFading(true); setTimeout(function() { setUndoVisible(false); setUndoState(null); }, 200); }, 4000);
  }

  function doUndo() {
    if (!undoState) return;
    setDay(undoState.day); sv("day:" + date, undoState.day);
    setUndoVisible(false); setUndoState(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }

  var saveDay = useCallback(async function(nd) { setDay(nd); await sv("day:" + date, nd); }, [date]);
  var saveTasks = useCallback(async function(nt) { setTasks(nt); await sv("tasks", nt); }, []);
  var saveTpls = useCallback(async function(nt) { setTemplates(nt); await sv("templates", nt); }, []);
  var saveSettings = useCallback(async function(ns) { setSettings(ns); await sv("settings", ns); }, []);

  function setCond(hr, c) { var nc = Object.assign({}, day.conditions); if (nc[hr] === c) delete nc[hr]; else nc[hr] = c; saveDay(Object.assign({}, day, { conditions: nc })); }
  function setAllCond(c) { var nc = Object.assign({}, day.conditions); HOURS.forEach(function(hr) { nc[hr] = c; }); saveDayWithUndo(Object.assign({}, day, { conditions: nc }), "전체 컨디션 " + c); }
  function applyPreds() { var nc = Object.assign({}, day.conditions); HOURS.forEach(function(hr) { if (!nc[hr] && preds[hr]) nc[hr] = preds[hr].cond; }); saveDayWithUndo(Object.assign({}, day, { conditions: nc }), "예측 채우기"); }

  function setSch(hr, tid) {
    var ns = Object.assign({}, day.schedule); var nr = Object.assign({}, day.rest); var nco = Object.assign({}, day.completed);
    if (tid === null) { delete ns[hr]; delete nr[hr]; delete nco[hr]; }
    else if (tid === "rest") { delete ns[hr]; nr[hr] = true; delete nco[hr]; }
    else { ns[hr] = tid; delete nr[hr]; }
    saveDay(Object.assign({}, day, { schedule: ns, rest: nr, completed: nco })); setSelSlot(null);
  }

  function togComp(hr) {
    var nc = Object.assign({}, day.completed); var was = !!nc[hr];
    if (was) delete nc[hr]; else nc[hr] = true;
    saveDay(Object.assign({}, day, { completed: nc }));
    if (!was) { var mDone = day.mustDos.filter(function(h) { return nc[h]; }).length; if (day.mustDos.length > 0 && mDone >= day.mustDos.length) setCelebrate({ type: "must" }); else setCelebrate({ type: "check", hr: hr }); setTimeout(function() { setCelebrate(null); }, 1200); }
  }

  function runAutoSchedule() {
    var result = autoSchedule(HOURS, day.conditions, tasks);
    var suggested = suggestMustDos(result.schedule, tasks, 3);
    saveDayWithUndo(Object.assign({}, day, { schedule: result.schedule, rest: result.rest, mustDos: suggested, committed: false }), "자동 배치");
    setShowMustConfirm(true);
  }

  function runRegroup() {
    var newSch = regroupSchedule(HOURS, day.schedule, day.conditions, tasks);
    saveDayWithUndo(Object.assign({}, day, { schedule: newSch }), "재배치");
  }

  function toggleMustDo(hr) { var m = day.mustDos.slice(); var idx = m.indexOf(hr); if (idx >= 0) m.splice(idx, 1); else if (m.length < 3) m.push(hr); saveDay(Object.assign({}, day, { mustDos: m })); }
  function confirmMustDos() { setShowMustConfirm(false); saveDay(Object.assign({}, day, { committed: true })); }

  function saveTemplate(name) { var tpl = { name: name, id: Date.now().toString(), created: NOW(), days: {} }; weekDates.forEach(function(wd, i) { var dd = wk[wd] || {}; tpl.days[i] = { schedule: dd.schedule || {}, rest: dd.rest || {} }; }); saveTpls(templates.concat([tpl])); setShowTplName(false); setTplName(""); }
  async function applyTemplate(tpl) { for (var i = 0; i < 7; i++) { var wd = weekDates[i]; var existing = await ld("day:" + wd, { conditions: {}, schedule: {}, rest: {}, completed: {} }); if (!existing.completed) existing.completed = {}; if (!existing.rest) existing.rest = {}; existing.schedule = Object.assign({}, (tpl.days[i] && tpl.days[i].schedule) || {}); existing.rest = Object.assign({}, (tpl.days[i] && tpl.days[i].rest) || {}); await sv("day:" + wd, existing); } var dd = await ld("day:" + date, { conditions: {}, schedule: {}, rest: {}, completed: {} }); if (!dd.completed) dd.completed = {}; if (!dd.rest) dd.rest = {}; setDay(dd); var cache = {}; for (var k of weekDates) cache[k] = await ld("day:" + k, { conditions: {}, schedule: {}, rest: {}, completed: {} }); setWk(cache); }

  var suggest = useCallback(function(hr) { var c = day.conditions[hr]; if (!c) return []; var m = DIFF_MATCH[c] || []; return tasks.filter(function(t) { return m.indexOf(t.difficulty) >= 0; }).sort(function(a, b) { if (a.isCore !== b.isCore) return b.isCore ? 1 : -1; if (a.isTimeSaver !== b.isTimeSaver) return b.isTimeSaver ? 1 : -1; return (b.importance || 0) - (a.importance || 0); }); }, [day, tasks]);

  var schCnt = Object.keys(day.schedule).length + Object.keys(day.rest).length;
  var compCnt = Object.keys(day.completed).length;
  var compRate = schCnt > 0 ? Math.round((compCnt / schCnt) * 100) : 0;
  var condCnt = Object.keys(day.conditions).length;
  var predCnt = Object.keys(preds).filter(function(hr) { return !day.conditions[hr]; }).length;
  var hasPred = predCnt > 0 && histOk;
  var isToday = date === NOW();
  var mustDone = day.mustDos.filter(function(h) { return day.completed[h]; }).length;
  var mustTotal = day.mustDos.length;
  var mustRate = mustTotal > 0 ? Math.round((mustDone / mustTotal) * 100) : 0;

  var weekDates = useMemo(function() { var d = new Date(date + "T12:00:00"); var mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return Array.from({ length: 7 }, function(_, i) { var dd = new Date(mon); dd.setDate(mon.getDate() + i); return tK(dd); }); }, [date]);
  useEffect(function() { if (tab !== "week") return; (async function() { var c = {}; for (var k of weekDates) c[k] = await ld("day:" + k, { conditions: {}, schedule: {}, rest: {}, completed: {} }); setWk(c); })(); }, [tab, date, weekDates]);

  var wkStats = useMemo(function() { var ts = 0, tc = 0; Object.values(wk).forEach(function(d) { ts += Object.keys(d.schedule || {}).length + Object.keys(d.rest || {}).length; tc += Object.keys(d.completed || {}).length; }); return { ts: ts, tc: tc, rate: ts > 0 ? Math.round((tc / ts) * 100) : 0 }; }, [wk]);

  var report = useMemo(function() {
    if (!Object.keys(wk).length) return null; var insights = []; var sf = {};
    Object.entries(hist).forEach(function(x) { var dk = x[0]; var dd = x[1]; if (!dd.schedule) return; Object.entries(dd.schedule).forEach(function(y) { if (dd.completed && dd.completed[y[0]]) return; var dow = gDow(dk); var key = dow + "-" + y[0]; if (!sf[key]) sf[key] = { count: 0, dow: dow, hr: Number(y[0]), tasks: [] }; sf[key].count++; var t = tasks.find(function(z) { return z.id === y[1]; }); if (t && sf[key].tasks.indexOf(t.name) < 0) sf[key].tasks.push(t.name); }); });
    Object.values(sf).filter(function(s) { return s.count >= 2; }).sort(function(a, b) { return b.count - a.count; }).slice(0, 3).forEach(function(s) { insights.push({ type: "chronic", icon: "🔴", title: DN[(s.dow + 6) % 7] + " " + fH(s.hr) + " — " + s.count + "회 미완료", desc: "컨디션이 실제보다 높게 설정됐을 수 있습니다.", tasks: s.tasks }); });
    var best = weekDates.reduce(function(b, wd, i) { var dd = wk[wd] || {}; var s = Object.keys(dd.schedule || {}).length; var c = Object.keys(dd.completed || {}).length; var r = s > 0 ? c / s : 0; return r > b.rate ? { rate: r, idx: i, s: s } : b; }, { rate: 0, idx: -1, s: 0 });
    if (best.rate >= 0.8 && best.s >= 3) insights.push({ type: "positive", icon: "🟢", title: DN[best.idx] + " 최고 — " + Math.round(best.rate * 100) + "%", desc: "이 패턴을 참고하세요." });
    return { insights: insights, weekRate: wkStats.rate };
  }, [wk, weekDates, tasks, hist, wkStats]);

  var nudge = isToday ? getNudge(nowHr, mustDone, mustTotal, schCnt, streak, autoPrefilled) : null;
  var T = { bg: dark ? "#111" : "#FAFAF8", card: dark ? "#1c1c1c" : "#FFF", cb: dark ? "#2a2a2a" : "#E8E8E4", tx: dark ? "#e8e8e4" : "#1a1a1a", tm: dark ? "#888" : "#777", tl: dark ? "#555" : "#bbb", ib: dark ? "#252525" : "#F3F3EE", ta: dark ? "#e8e8e4" : "#1a1a1a", ti: dark ? "#555" : "#bbb", sb: dark ? "#052e16" : "#F0FDF4", st: dark ? "#86efac" : "#166534", sa: "#22c55e", nl: dark ? "#818CF8" : "#4F46E5" };

  if (!ready) return <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", color: T.tm, fontFamily: "system-ui" }}>불러오는 중...</div>;

  // ===== ONBOARDING =====
  if (!settings.onboarded) {
    return (
      <div style={{ fontFamily: "'Pretendard Variable',system-ui,sans-serif", background: T.bg, color: T.tx, minHeight: "100vh", maxWidth: 480, margin: "0 auto", padding: "24px 20px" }}>
        <style>{CSS_TEXT}</style>
        
        {onboardStep === 0 && <div className="slide-in"><div style={{ fontSize: 28, fontWeight: 800, marginBottom: 8 }}>시간 블록</div><div style={{ fontSize: 15, color: T.tm, marginBottom: 32 }}>5단계 시간 설계 시스템</div><div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 16, padding: 20, marginBottom: 16 }}>{[["1주차", "컨디션 체크", CS["상"].ac], ["2주차~", "자동 배치 + 핵심 3가지", CS["중"].ac], ["매주", "영점 조정", CS["하"].ac]].map(function(x, i) { return <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: i < 2 ? 16 : 0 }}><div style={{ width: 36, height: 36, borderRadius: 18, background: x[2] + "22", color: x[2], display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{i + 1}</div><div><div style={{ fontSize: 14, fontWeight: 700 }}>{x[0]}</div><div style={{ fontSize: 13, color: T.tm, marginTop: 2 }}>{x[1]}</div></div></div>; })}</div><button onClick={function() { setOnboardStep(1); }} style={Object.assign({}, B, { width: "100%", padding: 16, borderRadius: 14, fontSize: 16, fontWeight: 700, background: T.tx, color: T.bg })}>시작하기</button></div>}
        {onboardStep === 1 && <div className="slide-in"><div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>활동 시간대</div><div style={{ fontSize: 14, color: T.tm, marginBottom: 24 }}>주요 과업 시간대를 설정하세요.</div><div style={{ display: "flex", gap: 16, marginBottom: 24 }}>{[["시작", "startHour", 5, 18], ["종료", "endHour", 10, 23]].map(function(x) { return <div key={x[1]} style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 8 }}>{x[0]}</div><select value={settings[x[1]]} onChange={function(e) { var ns = Object.assign({}, settings); ns[x[1]] = +e.target.value; setSettings(ns); }} style={{ width: "100%", padding: 12, borderRadius: 10, border: "1px solid " + T.cb, background: T.ib, color: T.tx, fontSize: 16, fontFamily: "inherit", outline: "none" }}>{Array.from({ length: x[3] - x[2] + 1 }, function(_, i) { return i + x[2]; }).map(function(h) { return <option key={h} value={h}>{fH(h)}</option>; })}</select></div>; })}</div><div style={{ textAlign: "center", fontSize: 14, color: T.tm, marginBottom: 24 }}>{"총 "}<span style={{ color: T.tx, fontSize: 20, fontWeight: 700 }}>{settings.endHour - settings.startHour}</span>{" 블록"}</div><button onClick={function() { setOnboardStep(2); }} style={Object.assign({}, B, { width: "100%", padding: 16, borderRadius: 14, fontSize: 16, fontWeight: 700, background: T.tx, color: T.bg })}>다음</button></div>}
        {onboardStep === 2 && <div className="slide-in"><div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>업무 등록</div><div style={{ fontSize: 14, color: T.tm, marginBottom: 20 }}>2~3개만 먼저 등록하세요.</div>{tasks.map(function(t) { return <div key={t.id} className="row-enter" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", marginBottom: 6, background: T.card, border: "1px solid " + T.cb, borderRadius: 12 }}><span style={{ width: 12, height: 12, borderRadius: 6, background: t.color }}></span><div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 500 }}>{t.name}</div><div style={{ fontSize: 12, color: T.tm }}>{t.difficulty}</div></div><button onClick={function() { saveTasks(tasks.filter(function(x) { return x.id !== t.id; })); }} style={Object.assign({}, B, { fontSize: 12, color: CS["하"].ac })}>삭제</button></div>; })}<button onClick={function() { setEditTask(null); setShowAdd(true); }} style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 14, background: T.ib, color: T.tx, border: "1px dashed " + T.cb, marginBottom: 24 })}>+ 업무 추가</button><button onClick={async function() { await saveSettings(Object.assign({}, settings, { onboarded: true })); }} style={Object.assign({}, B, { width: "100%", padding: 16, borderRadius: 14, fontSize: 16, fontWeight: 700, background: T.tx, color: T.bg, opacity: tasks.length > 0 ? 1 : 0.4 })}>{tasks.length > 0 ? "완료 — 시작하기" : "업무를 1개 이상 등록하세요"}</button>{showAdd && <TaskForm dark={dark} T={T} task={editTask} onSave={function(t) { saveTasks(tasks.concat([Object.assign({}, t, { id: Date.now().toString() })])); setShowAdd(false); }} onCancel={function() { setShowAdd(false); setEditTask(null); }} />}</div>}
      </div>
    );
  }

  // ===== MAIN =====
  return (
    <div style={{ fontFamily: "'Pretendard Variable',system-ui,sans-serif", background: T.bg, color: T.tx, minHeight: "100vh", maxWidth: 480, margin: "0 auto", padding: "0 0 20px" }}>
      <style>{CSS_TEXT}</style>
      

      {celebrate && celebrate.type === "must" && <div style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, pointerEvents: "none" }}><div style={{ fontSize: 48, animation: "pop 0.5s ease-out" }}>🎯</div></div>}

      {/* UNDO TOAST */}
      {undoVisible && undoState && (
        <div className={undoFading ? "undo-toast-out" : "undo-toast"} style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", zIndex: 150, background: dark ? "#333" : "#1a1a1a", color: "#fff", borderRadius: 12, padding: "10px 16px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 4px 20px rgba(0,0,0,0.3)", fontSize: 13 }}>
          <span>{"'" + undoState.label + "' 실행됨"}</span>
          <button onClick={doUndo} style={Object.assign({}, B, { background: "#fff", color: "#1a1a1a", padding: "4px 12px", borderRadius: 8, fontSize: 13, fontWeight: 700 })}>되돌리기</button>
        </div>
      )}

      {/* Header */}
      <div style={{ padding: "16px 16px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>시간 블록</div>
          {streak > 0 && isToday && <div style={{ fontSize: 11, color: T.nl, fontWeight: 600, marginTop: 2 }}>{"🔥 " + streak + "일 연속"}</div>}
        </div>
        <div style={{ display: "flex", gap: 5 }}>
          <button onClick={function() { setShowGuide(true); }} style={Object.assign({}, B, { background: T.ib, color: T.tm, width: 34, height: 34, borderRadius: 10, fontSize: 14 })}>?</button>
          <button onClick={function() { setShowSettings(true); }} style={Object.assign({}, B, { background: T.ib, color: T.tm, width: 34, height: 34, borderRadius: 10, fontSize: 16 })}>⚙</button>
          <button onClick={function() { var d = new Date(date + "T12:00:00"); d.setDate(d.getDate() - 1); setDate(tK(d)); }} style={Object.assign({}, B, { background: T.ib, color: T.tx, width: 34, height: 34, borderRadius: 10, fontSize: 15 })}>←</button>
          <button onClick={function() { setDate(NOW()); }} style={Object.assign({}, B, { background: isToday ? T.tx : T.ib, color: isToday ? T.bg : T.tx, height: 34, borderRadius: 10, padding: "0 14px", fontSize: 13, fontWeight: 600 })}>오늘</button>
          <button onClick={function() { var d = new Date(date + "T12:00:00"); d.setDate(d.getDate() + 1); setDate(tK(d)); }} style={Object.assign({}, B, { background: T.ib, color: T.tx, width: 34, height: 34, borderRadius: 10, fontSize: 15 })}>→</button>
        </div>
      </div>
      <div style={{ padding: "4px 16px 8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 13, color: T.tm }}>{(function() { var d = new Date(date + "T12:00:00"); return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + ["일", "월", "화", "수", "목", "금", "토"][d.getDay()] + "요일"; })()}</span>
        {mustTotal > 0 && tab === "today" && <div style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ fontSize: 11, color: T.tm }}>핵심</span><div style={{ display: "flex", gap: 3 }}>{day.mustDos.map(function(h) { return <div key={h} style={{ width: 10, height: 10, borderRadius: 5, background: day.completed[h] ? T.sa : T.cb }}></div>; })}</div><span style={{ fontSize: 13, fontWeight: 700, color: mustDone >= mustTotal ? T.sa : T.tm }}>{mustDone + "/" + mustTotal}</span></div>}
      </div>
      <div style={{ display: "flex", padding: "0 16px", borderBottom: "1px solid " + T.cb, marginBottom: 4 }}>
        {[["today", "오늘"], ["tasks", "업무"], ["week", "주간"]].map(function(x) { return <button key={x[0]} onClick={function() { setTab(x[0]); setShowReport(false); }} style={Object.assign({}, B, { flex: 1, padding: "10px 0", fontSize: 14, fontWeight: tab === x[0] ? 700 : 400, color: tab === x[0] ? T.ta : T.ti, borderBottom: tab === x[0] ? "2px solid " + T.ta : "2px solid transparent", borderRadius: 0 })}>{x[1]}</button>; })}
      </div>

      {/* TODAY */}
      {tab === "today" && (
        <div style={{ padding: "6px 12px" }}>
          {nudge && <div className="slide-in" style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 8, background: dark ? "#1a1a2e" : "#F8F7FF", borderLeft: "3px solid " + T.nl, fontSize: 13, color: dark ? "#C4B5FD" : "#5B21B6" }}>{nudge}</div>}
          {isToday && day.committed && schCnt > 0 && mustRate < 100 && <div style={{ padding: "6px 12px", borderRadius: 8, marginBottom: 8, background: dark ? "#1a2e1a22" : "#F0FDF444", fontSize: 12, color: T.sa, textAlign: "center" }}>{"✊ 실행 약속 — " + (mustTotal - mustDone) + "개 남음"}</div>}
          {condCnt < HOURS.length && <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>{hasPred && <button onClick={applyPreds} className="tb" style={Object.assign({}, B, { flex: 1, padding: "8px 0", borderRadius: 8, fontSize: 11, fontWeight: 600, background: dark ? "#1a2332" : "#EFF6FF", color: dark ? "#93C5FD" : "#1E40AF", border: "1px solid " + (dark ? "#1e3a5f" : "#BFDBFE") })}>{"🔮 예측 (" + predCnt + ")"}</button>}{CONDS.map(function(c) { return <button key={c} onClick={function() { setAllCond(c); }} className="tb" style={Object.assign({}, B, { padding: "8px 10px", borderRadius: 8, fontSize: 11, fontWeight: 600, background: dark ? CS[c].db + "44" : CS[c].bg, color: dark ? CS[c].dt : CS[c].tx, border: "1px solid " + CS[c].ac + "33" })}>{"전체" + c}</button>; })}</div>}
          {condCnt >= HOURS.length && schCnt === 0 && tasks.length > 0 && <button onClick={runAutoSchedule} className="slide-in tb" style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 15, fontWeight: 700, background: T.tx, color: T.bg, marginBottom: 8 })}>⚡ 자동 배치</button>}
          {switchWarnings.length > 0 && !showMustConfirm && <div className="slide-in" style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 8, background: dark ? "#2d2218" : "#FFF7ED", border: "1px solid " + (dark ? "#5c3a1a44" : "#FDBA7444"), fontSize: 12 }}><div style={{ fontWeight: 600, color: dark ? "#FDBA74" : "#9A3412", marginBottom: 4 }}>⚠ 컨텍스트 스위칭</div>{switchWarnings.map(function(w, i) { return <div key={i} style={{ color: T.tm }}>{"'" + w.category + "' " + w.gaps + "번 분리 — " + w.savedMinutes + "분 절약 가능"}</div>; })}<button onClick={runRegroup} className="tb" style={Object.assign({}, B, { marginTop: 8, padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: dark ? "#9A3412" : "#EA580C", color: "#FFF" })}>재배치</button></div>}

          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2, padding: "0 2px" }}><div style={{ width: 38 }}></div><div style={{ display: "flex", gap: 3, width: 84 }}>{CONDS.map(function(c) { return <div key={c} style={{ flex: 1, textAlign: "center", fontSize: 10, color: CS[c].ac, fontWeight: 600 }}>{c}</div>; })}</div><div style={{ flex: 1, fontSize: 10, color: T.tl, paddingLeft: 4 }}>업무</div><div style={{ width: 34 }}></div></div>

          {HOURS.map(function(hr) {
            var cond = day.conditions[hr]; var pred = preds[hr]; var tid = day.schedule[hr]; var isR = day.rest && day.rest[hr]; var isDone = day.completed && day.completed[hr]; var task = tid ? tasks.find(function(t) { return t.id === tid; }) : null; var open = selSlot === hr; var hasT = task || isR; var isNow = isToday && nowHr === hr; var isPast = isToday && nowHr > hr; var isMust = day.mustDos.indexOf(hr) >= 0; var isCel = celebrate && celebrate.hr === hr;
            return (
              <div key={hr} style={{ position: "relative" }}>
                {isNow && <div style={{ position: "absolute", left: 0, right: 0, top: -1, height: 2, background: T.nl, borderRadius: 1, zIndex: 2 }}><div className="now-pulse" style={{ width: 8, height: 8, borderRadius: 4, background: T.nl, position: "absolute", left: -4, top: -3 }}></div></div>}
                <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2, opacity: isPast && isDone ? 0.5 : isPast && !hasT ? 0.4 : 1, background: isNow ? (dark ? "#1a1a2e22" : "#F8F7FF44") : "transparent", borderRadius: 8, padding: "1px 2px" }}>
                  <div style={{ width: 38, fontSize: 12, fontWeight: isNow ? 700 : 500, color: isNow ? T.nl : T.tm, textAlign: "right", paddingRight: 2, flexShrink: 0 }}>{fH(hr)}{isMust && <span style={{ display: "block", fontSize: 8, color: T.sa }}>핵심</span>}</div>
                  <div style={{ display: "flex", gap: 3, flexShrink: 0, width: 84 }}>{CONDS.map(function(c) { var act = cond === c; var isPr = !cond && pred && pred.cond === c; var s = CS[c]; return <button key={c} onClick={function() { setCond(hr, c); }} className="cb" style={Object.assign({}, B, { width: 26, height: 34, borderRadius: 8, fontSize: 13, fontWeight: act ? 700 : 400, background: act ? (dark ? s.db : s.bg) : isPr ? (dark ? s.db + "44" : s.bg + "77") : "transparent", color: act ? (dark ? s.dt : s.tx) : isPr ? (dark ? s.dt + "77" : s.tx + "55") : T.tl, border: act ? "2px solid " + s.ac : isPr ? "1px dashed " + s.ac + "44" : "1px solid " + T.cb, transform: act ? "scale(1.05)" : "scale(1)" })}>{c}</button>; })}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>{isR ? <button onClick={function() { setSch(hr, null); }} className="tb" style={Object.assign({}, B, { width: "100%", height: 34, borderRadius: 8, fontSize: 12, background: dark ? "#222" : "#F0F0EC", color: T.tm, border: "1px dashed " + T.cb })}>☕ 휴식</button> : task ? <button onClick={function() { setSch(hr, null); }} className="tb" style={Object.assign({}, B, { width: "100%", height: 34, borderRadius: 8, fontSize: 12, fontWeight: 500, background: isDone ? T.sb : task.color + "14", color: isDone ? T.st : (dark ? "#ddd" : task.color), border: (isMust ? "2" : "1") + "px solid " + (isDone ? T.sa + "44" : task.color + "33"), textAlign: "left", padding: "0 8px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: isDone ? "line-through" : "none", opacity: isDone ? 0.7 : 1 })}><span style={{ width: 7, height: 7, borderRadius: 4, background: isDone ? T.sa : task.color, marginRight: 5, display: "inline-block" }}></span>{task.name}</button> : cond && !open ? (function() { var hasMatching = suggest(hr).length > 0; return hasMatching ? <button onClick={function() { setSelSlot(hr); }} className="tb" style={Object.assign({}, B, { width: "100%", height: 34, borderRadius: 8, fontSize: 11, color: T.tl, border: "1px dashed " + T.cb })}>+ 업무</button> : <div style={Object.assign({}, B, { width: "100%", height: 34, borderRadius: 8, fontSize: 11, color: dark ? "#555" : "#ccc", border: "1px dashed " + (dark ? "#333" : "#E0E0DC"), background: dark ? "#1a1a1a" : "#F8F8F4" })}>맞는 업무 없음</div>; })() : !cond ? <div style={{ height: 34 }}></div> : null}</div>
                  {hasT ? <button onClick={function() { togComp(hr); }} className={isCel ? "check-pop glow-ring" : "cb"} style={Object.assign({}, B, { width: 34, height: 34, borderRadius: 8, flexShrink: 0, fontSize: 15, background: isDone ? T.sb : "transparent", border: "2px solid " + (isDone ? T.sa : T.cb), color: isDone ? T.sa : T.tl })}>{isDone ? "✓" : ""}</button> : <div style={{ width: 34, flexShrink: 0 }}></div>}
                </div>
                {open && cond && <div className="slide-in" style={{ display: "flex", gap: 4, flexWrap: "wrap", marginLeft: 126, marginBottom: 6, marginTop: 2 }}>{suggest(hr).map(function(t) { return <button key={t.id} onClick={function() { setSch(hr, t.id); }} className="tb" style={Object.assign({}, B, { fontSize: 11, padding: "5px 10px", borderRadius: 7, background: t.color + "14", color: dark ? "#ddd" : t.color, border: "1px solid " + t.color + "33", whiteSpace: "nowrap" })}>{(t.isCore ? "◆ " : "") + (t.isTimeSaver ? "⏱ " : "") + t.name}</button>; })}<button onClick={function() { setSch(hr, "rest"); }} className="tb" style={Object.assign({}, B, { fontSize: 11, padding: "5px 10px", borderRadius: 7, background: T.ib, color: T.tm, border: "1px solid " + T.cb })}>☕</button><button onClick={function() { setSelSlot(null); }} style={Object.assign({}, B, { fontSize: 11, padding: "5px 6px", color: T.tl })}>✕</button></div>}
              </div>
            );
          })}

          {schCnt > 0 && <div style={{ marginTop: 10, padding: 12, background: T.card, border: "1px solid " + T.cb, borderRadius: 12 }}>{mustTotal > 0 && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}><div><span style={{ fontSize: 13, fontWeight: 700 }}>🎯 핵심</span><span style={{ fontSize: 12, color: T.tm, marginLeft: 6 }}>{mustDone + "/" + mustTotal}</span></div><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ width: 60, height: 8, borderRadius: 4, background: T.ib, overflow: "hidden" }}><div style={{ width: mustRate + "%", height: "100%", borderRadius: 4, background: mustRate >= 100 ? T.sa : CS["중"].ac }}></div></div><span style={{ fontSize: 18, fontWeight: 800, color: mustRate >= 100 ? T.sa : CS["중"].ac }}>{mustRate + "%"}</span></div></div>}<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><div><span style={{ fontSize: 12, color: T.tm }}>전체</span><span style={{ fontSize: 11, color: T.tl, marginLeft: 6 }}>{compCnt + "/" + schCnt}</span></div><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ width: 60, height: 5, borderRadius: 3, background: T.ib, overflow: "hidden" }}><div style={{ width: compRate + "%", height: "100%", borderRadius: 3, background: compRate >= 80 ? T.sa : compRate >= 50 ? CS["중"].ac : CS["하"].ac }}></div></div><span style={{ fontSize: 14, fontWeight: 600, color: T.tm }}>{compRate + "%"}</span></div></div></div>}
        </div>
      )}

      {/* TASKS */}
      {tab === "tasks" && <div style={{ padding: "8px 16px" }}>
        <button onClick={function() { setEditTask(null); setShowAdd(true); }} className="tb" style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 14, fontWeight: 600, background: T.tx, color: T.bg, marginBottom: 14 })}>+ 업무 추가</button>
        {tasks.length > 0 && <div style={{ fontSize: 12, color: T.tm, marginBottom: 8 }}>{tasks.length + "개 업무 · 탭하여 상세보기"}</div>}
        {tasks.map(function(task) {
          var st = taskStats[task.id];
          var rate = st && st.scheduled > 0 ? Math.round((st.completed / st.scheduled) * 100) : null;
          var isLow = rate !== null && rate < 50 && st.scheduled >= 3;
          var isOpen = expandedTask === task.id;
          var ck = task.difficulty === "복합판단" ? "상" : task.difficulty === "단순노동" ? "하" : "중";
          return (
            <div key={task.id} className="row-enter" style={{ marginBottom: 6, background: T.card, border: "1px solid " + (isLow ? CS["하"].ac + "44" : T.cb), borderRadius: 12, overflow: "hidden" }}>
              {/* Collapsed: color + name + difficulty badge + warning dot */}
              <button onClick={function() { setExpandedTask(isOpen ? null : task.id); }} style={Object.assign({}, B, { width: "100%", padding: "14px 14px", justifyContent: "flex-start", gap: 10 })}>
                <span style={{ width: 12, height: 12, borderRadius: 6, background: task.color, flexShrink: 0 }}></span>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 500, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.tx }}>{task.name}</span>
                {task.isCore && <span style={{ fontSize: 10, background: task.color + "22", color: dark ? "#ddd" : task.color, padding: "2px 6px", borderRadius: 4 }}>근간</span>}
                <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 6, background: dark ? CS[ck].db + "66" : CS[ck].bg, color: dark ? CS[ck].dt : CS[ck].tx, fontWeight: 600 }}>{ck}</span>
                {isLow && <span style={{ width: 8, height: 8, borderRadius: 4, background: CS["하"].ac, flexShrink: 0 }}></span>}
                <span style={{ fontSize: 14, color: T.tl, transform: isOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}>▾</span>
              </button>

              {/* Expanded details */}
              {isOpen && (
                <div className="slide-in" style={{ padding: "0 14px 14px" }}>
                  {/* Info row */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                    <span style={{ fontSize: 12, color: T.tm }}>{task.difficulty}</span>
                    <span style={{ fontSize: 12, color: T.tm }}>{"중요도 " + "★".repeat(task.importance || 1) + "☆".repeat(5 - (task.importance || 1))}</span>
                    {task.isTimeSaver && <span style={{ fontSize: 12, color: CS["상"].ac }}>⏱ 시간절약</span>}
                    {task.category && <span style={{ fontSize: 12, color: T.tl }}>{"#" + task.category}</span>}
                  </div>

                  {/* Completion stats - only show if data exists */}
                  {rate !== null && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <span style={{ fontSize: 12, color: T.tm }}>완료율</span>
                      <div style={{ flex: 1, height: 6, borderRadius: 3, background: T.ib, overflow: "hidden" }}>
                        <div style={{ width: rate + "%", height: "100%", borderRadius: 3, background: rate >= 80 ? T.sa : rate >= 50 ? CS["중"].ac : CS["하"].ac, transition: "width 0.3s" }}></div>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 700, color: rate >= 80 ? T.sa : rate >= 50 ? CS["중"].ac : CS["하"].ac }}>{rate + "%"}</span>
                      <span style={{ fontSize: 11, color: T.tl }}>{st.completed + "/" + st.scheduled}</span>
                    </div>
                  )}

                  {/* Warning for low completion */}
                  {isLow && <div style={{ padding: "8px 10px", borderRadius: 8, background: dark ? "#2d1b1b" : "#FEF2F2", fontSize: 12, color: dark ? "#FCA5A5" : "#991B1B", marginBottom: 10, lineHeight: 1.5 }}>⚠ 완료율이 낮습니다. 난이도를 한 단계 올리거나 배치 시간대를 변경해보세요.</div>}

                  {/* Actions */}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={function() { setEditTask(task); setShowAdd(true); }} className="tb" style={Object.assign({}, B, { flex: 1, padding: "10px", borderRadius: 8, fontSize: 13, fontWeight: 500, background: T.ib, color: T.tx })}>수정</button>
                    <button onClick={function() { if (confirm("'" + task.name + "' 삭제?")) saveTasks(tasks.filter(function(t) { return t.id !== task.id; })); }} className="tb" style={Object.assign({}, B, { padding: "10px 16px", borderRadius: 8, fontSize: 13, color: CS["하"].ac, background: dark ? "#1c1111" : "#FEF2F2" })}>삭제</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {!tasks.length && <div style={{ textAlign: "center", padding: 40, color: T.tm, fontSize: 14, lineHeight: 1.8 }}>등록된 업무가 없습니다.<br />업무를 추가하고 난이도를 분류하세요.</div>}
      </div>}

      {/* WEEK */}
      {tab === "week" && !showReport && <div style={{ padding: "8px 16px" }}>
        {/* BLOCK SCHEDULE — first, because this is why users open the week tab */}
        <div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 14, padding: 16, marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>블록 시간표</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: wkStats.rate >= 80 ? T.sa : wkStats.rate >= 50 ? CS["중"].ac : T.tm }}>{wkStats.rate + "%"}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "32px repeat(7, 1fr)", gap: 2 }}>
            <div></div>{weekDates.map(function(wd, i) { return <div key={wd} style={{ textAlign: "center", fontSize: 10, fontWeight: wd === NOW() ? 700 : 400, color: wd === NOW() ? T.tx : T.tm }}>{DN[i]}</div>; })}
            {HOURS.map(function(hr) { return <React.Fragment key={"wr" + hr}><div style={{ fontSize: 10, color: T.tm, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 3 }}>{hr}</div>{weekDates.map(function(wd) { var dd = wk[wd] || {}; var co = dd.conditions && dd.conditions[hr]; var tid = dd.schedule && dd.schedule[hr]; var iR = dd.rest && dd.rest[hr]; var iC = dd.completed && dd.completed[hr]; var tk = tid ? tasks.find(function(t) { return t.id === tid; }) : null; var bg = "transparent"; var bd = "1px solid " + T.cb; if (iC) { bg = T.sb; bd = "1px solid " + T.sa + "44"; } else if (iR) { bg = dark ? "#222" : "#F0F0EC"; } else if (tk) { bg = tk.color + (dark ? "33" : "18"); bd = "1px solid " + tk.color + "33"; } else if (co) { bg = dark ? CS[co].db + "33" : CS[co].bg; } return <div key={wd + hr} onClick={function() { setDate(wd); setTab("today"); }} style={{ height: 20, borderRadius: 4, background: bg, border: bd, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>{iC ? <span style={{ color: T.sa, fontSize: 8 }}>✓</span> : tk ? <span style={{ width: 5, height: 5, borderRadius: 3, background: tk.color }}></span> : ""}</div>; })}</React.Fragment>; })}
          </div>
        </div>

        {/* Daily completion bars — compact */}
        <div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 14, padding: 16, marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 6 }}>{weekDates.map(function(wd, i) { var dd = wk[wd] || {}; var s = Object.keys(dd.schedule || {}).length + Object.keys(dd.rest || {}).length; var c = Object.keys(dd.completed || {}).length; var r = s > 0 ? Math.round((c / s) * 100) : 0; return <div key={wd} style={{ flex: 1, textAlign: "center", cursor: "pointer" }} onClick={function() { setDate(wd); setTab("today"); }}><div style={{ height: 36, background: T.ib, borderRadius: 6, display: "flex", alignItems: "flex-end", overflow: "hidden" }}><div style={{ width: "100%", height: Math.max(r, 4) + "%", background: r >= 80 ? T.sa : r >= 50 ? CS["중"].ac : r > 0 ? CS["하"].ac : "transparent" }}></div></div><div style={{ fontSize: 10, marginTop: 3, fontWeight: wd === NOW() ? 700 : 400, color: wd === NOW() ? T.tx : T.tm }}>{DN[i]}</div><div style={{ fontSize: 10, color: T.tl }}>{r > 0 ? r + "%" : "-"}</div></div>; })}</div>
        </div>

        {/* 4-WEEK TREND */}
        {weekTrend.length > 0 && weekTrend.some(function(w) { return w.rate >= 0; }) && (
          <div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 14, padding: 16, marginBottom: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>4주 추이</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 80 }}>
              {weekTrend.map(function(w, i) {
                var isThis = i === weekTrend.length - 1;
                var rate = w.rate >= 0 ? w.rate : 0;
                var hasData = w.rate >= 0;
                var barColor = rate >= 80 ? T.sa : rate >= 50 ? CS["중"].ac : rate > 0 ? CS["하"].ac : T.ib;
                return (
                  <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                    {hasData && <span style={{ fontSize: 12, fontWeight: isThis ? 700 : 400, color: isThis ? (rate >= 80 ? T.sa : T.tx) : T.tm }}>{rate + "%"}</span>}
                    <div style={{ width: "100%", height: 48, background: T.ib, borderRadius: 6, display: "flex", alignItems: "flex-end", overflow: "hidden" }}>
                      <div style={{ width: "100%", height: hasData ? Math.max(rate * 0.48, 3) : 3, background: hasData ? barColor : T.cb, borderRadius: "0 0 6px 6px" }}></div>
                    </div>
                    <span style={{ fontSize: 10, color: isThis ? T.tx : T.tl, fontWeight: isThis ? 700 : 400 }}>{w.label}</span>
                  </div>
                );
              })}
            </div>
            {(function() {
              var validWeeks = weekTrend.filter(function(w) { return w.rate >= 0; });
              if (validWeeks.length >= 2) {
                var first = validWeeks[0].rate;
                var last = validWeeks[validWeeks.length - 1].rate;
                var diff = last - first;
                if (diff > 0) return <div style={{ fontSize: 12, color: T.sa, marginTop: 8 }}>{"📈 " + diff + "%p 상승"}</div>;
                if (diff < 0) return <div style={{ fontSize: 12, color: CS["하"].ac, marginTop: 8 }}>{"📉 " + Math.abs(diff) + "%p 하락"}</div>;
                return <div style={{ fontSize: 12, color: T.tm, marginTop: 8 }}>유지 중</div>;
              }
              return null;
            })()}
          </div>
        )}

        {/* Report button */}
        {report && report.insights.length > 0 && <button onClick={function() { setShowReport(true); }} className="tb" style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 14, fontWeight: 600, background: dark ? "#1f1a2e" : "#F5F3FF", color: dark ? "#C4B5FD" : "#5B21B6", border: "1px solid " + (dark ? "#3b2d5e" : "#DDD6FE"), marginBottom: 12 })}>{"📊 영점 조정 · " + report.insights.length + "개"}</button>}

        {/* Template */}
        <div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 14, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}><span style={{ fontSize: 14, fontWeight: 700 }}>템플릿</span>{!showTplName && <button onClick={function() { setShowTplName(true); }} style={Object.assign({}, B, { padding: "6px 12px", borderRadius: 8, fontSize: 12, background: T.ib, color: T.tx, border: "1px solid " + T.cb })}>저장</button>}</div>
          {showTplName && <div style={{ display: "flex", gap: 6, marginBottom: 10 }}><input value={tplName} onChange={function(e) { setTplName(e.target.value); }} placeholder="이름" style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: "1px solid " + T.cb, background: T.ib, color: T.tx, fontSize: 13, outline: "none", fontFamily: "inherit" }} autoFocus /><button onClick={function() { if (tplName.trim()) saveTemplate(tplName.trim()); }} style={Object.assign({}, B, { padding: "8px 12px", borderRadius: 8, fontSize: 13, fontWeight: 600, background: T.tx, color: T.bg })}>저장</button><button onClick={function() { setShowTplName(false); setTplName(""); }} style={Object.assign({}, B, { fontSize: 13, color: T.tm })}>취소</button></div>}
          {templates.map(function(tpl) { return <div key={tpl.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", marginBottom: 4, background: T.ib, borderRadius: 8 }}><span style={{ flex: 1, fontSize: 13 }}>{tpl.name}</span><button onClick={function() { if (confirm(tpl.name + " 적용?")) applyTemplate(tpl); }} style={Object.assign({}, B, { fontSize: 11, padding: "4px 8px", borderRadius: 6, background: dark ? "#1a2332" : "#EFF6FF", color: dark ? "#93C5FD" : "#1E40AF" })}>적용</button><button onClick={function() { saveTpls(templates.filter(function(t) { return t.id !== tpl.id; })); }} style={Object.assign({}, B, { fontSize: 11, color: CS["하"].ac })}>✕</button></div>; })}
          {!templates.length && !showTplName && <div style={{ fontSize: 12, color: T.tl }}>배치 완성 시 저장하세요.</div>}
        </div>
      </div>}

      {/* REPORT */}
      {tab === "week" && showReport && report && <div style={{ padding: "8px 16px" }}><button onClick={function() { setShowReport(false); }} style={Object.assign({}, B, { justifyContent: "flex-start", padding: "8px 0", fontSize: 13, color: T.tm, marginBottom: 8 })}>← 돌아가기</button><div style={{ background: T.card, border: "1px solid " + T.cb, borderRadius: 16, padding: 20 }}><div style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>영점 조정 리포트</div><div style={{ display: "flex", alignItems: "center", gap: 14, padding: 14, borderRadius: 12, background: T.ib, marginBottom: 16 }}><div style={{ fontSize: 36, fontWeight: 800, color: report.weekRate >= 80 ? T.sa : report.weekRate >= 50 ? CS["중"].ac : CS["하"].ac }}>{report.weekRate + "%"}</div><div><div style={{ fontSize: 14, fontWeight: 600 }}>주간 실현율</div><div style={{ fontSize: 12, color: T.tm, marginTop: 2 }}>{report.weekRate >= 80 ? "잘 맞고 있습니다." : report.weekRate >= 60 ? "아래를 반영하세요." : "영점 조정이 필요합니다."}</div></div></div>{report.insights.map(function(ins, i) { return <div key={i} className="slide-in" style={{ padding: "12px 14px", marginBottom: 6, borderRadius: 12, background: ins.type === "positive" ? (dark ? "#052e16" : "#F0FDF4") : ins.type === "chronic" ? (dark ? "#2d1b1b" : "#FEF2F2") : (dark ? "#2d2b1b" : "#FFFBEB"), border: "1px solid " + (ins.type === "positive" ? T.sa + "33" : ins.type === "chronic" ? CS["하"].ac + "33" : CS["중"].ac + "33") }}><div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{ins.icon + " " + ins.title}</div><div style={{ fontSize: 12, color: T.tm, lineHeight: 1.6 }}>{ins.desc}</div>{ins.tasks && ins.tasks.length > 0 && <div style={{ fontSize: 11, color: T.tl, marginTop: 4 }}>{"관련: " + ins.tasks.join(", ")}</div>}</div>; })}</div></div>}

      {/* MUST-DO OVERLAY */}
      {showMustConfirm && mustTotal > 0 && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 100 }}>
          <div className="slide-in" style={{ width: "100%", maxWidth: 480, background: T.card, borderRadius: "20px 20px 0 0", padding: 24 }}>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>🎯 오늘의 핵심 3가지</div>
            <div style={{ fontSize: 13, color: T.tm, marginBottom: 16 }}>자동 선정되었습니다. 수정하거나 확정하세요.</div>
            {HOURS.filter(function(hr) { return day.schedule[hr]; }).map(function(hr) {
              var task = tasks.find(function(t) { return t.id === day.schedule[hr]; });
              if (!task) return null;
              var sel = day.mustDos.indexOf(hr) >= 0;
              return (
                <button key={hr} onClick={function() { toggleMustDo(hr); }} className="tb" style={Object.assign({}, B, { width: "100%", padding: "12px 14px", borderRadius: 10, marginBottom: 6, fontSize: 14, fontWeight: sel ? 600 : 400, background: sel ? task.color + "18" : "transparent", color: sel ? (dark ? "#ddd" : task.color) : T.tm, border: "1px solid " + (sel ? task.color + "44" : T.cb), justifyContent: "flex-start", gap: 10 })}>
                  <span style={{ width: 22, height: 22, borderRadius: 11, border: "2px solid " + (sel ? task.color : T.cb), background: sel ? task.color : "transparent", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 12, flexShrink: 0 }}>{sel ? "✓" : ""}</span>
                  <span style={{ fontSize: 12, color: T.tl, width: 40 }}>{fH(hr)}</span>
                  <span style={{ flex: 1, textAlign: "left" }}>{task.name}</span>
                </button>
              );
            })}
            <button onClick={confirmMustDos} style={Object.assign({}, B, { width: "100%", padding: 16, borderRadius: 12, fontSize: 15, fontWeight: 700, background: T.tx, color: T.bg, marginTop: 12 })}>{"✊ " + mustTotal + "개 확정 — 오늘 실행합니다"}</button>
            <button onClick={function() { setShowMustConfirm(false); }} style={Object.assign({}, B, { width: "100%", padding: 10, fontSize: 13, color: T.tm, marginTop: 4 })}>나중에</button>
          </div>
        </div>
      )}

      {/* GUIDE */}
      {showGuide && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 100 }} onClick={function() { setShowGuide(false); }}>
          <div onClick={function(e) { e.stopPropagation(); }} className="slide-in" style={{ width: "100%", maxWidth: 480, background: T.card, borderRadius: "20px 20px 0 0", padding: 24, maxHeight: "85vh", overflowY: "auto" }}>
            
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>시간 블록</div>
              <div style={{ fontSize: 13, color: T.tm }}>5단계 시간 설계 시스템</div>
            </div>

            <div style={{ padding: "16px", borderRadius: 12, background: dark ? "#1a1a2e" : "#F8F7FF", marginBottom: 16, lineHeight: 1.8, fontSize: 13, color: dark ? "#C4B5FD" : "#5B21B6" }}>
              시간표를 짜는 것이 목적이 아닙니다. 시간표를 통해 나를 더 정확히 파악하는 것이 목적입니다. 못 지키면 더 좋습니다. 나에 대한 파악이 올라가니까요.
            </div>

            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>5단계 원칙</div>

            {[
              ["1", CS["상"].ac, "컨디션 체크", "시간표를 바로 짜지 않는다. 첫 주는 매 시간 상/중/하만 기록한다. 이것이 모든 것의 기초."],
              ["2", CS["중"].ac, "업무 난이도 배정", "컨디션 '상'에 복합판단, '중'에 단순판단/복합노동, '하'에 단순노동. 판단력은 하루에 쓸 수 있는 양이 정해져 있다."],
              ["3", T.nl, "업무 간 상호 연관성", "모든 도미노를 무너뜨리는 단 한 가지(근간 업무)를 찾아 먼저 배치한다. 같은 난이도라면 중요도가 높은 것이 먼저."],
              ["4", CS["하"].ac, "장기적 시간 절약 가점", "교육, 인수인계, 시스템 구축은 계속 밀린다. 억지로 가점을 줘야 한다. 지하철 공사 중 한 차선을 희생하듯이."],
              ["5", dark ? "#888" : "#555", "블록화 (패턴화)", "같은 종류의 업무를 연속 배치해서 습관형 뇌로 넘긴다. 매 시간 뭘 해야 하는지 의식하면 판단력이 소모된다."]
            ].map(function(x, i) {
              return (
                <div key={i} style={{ display: "flex", gap: 12, marginBottom: 14 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 14, background: x[1] + "22", color: x[1], display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0, marginTop: 2 }}>{x[0]}</div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{x[2]}</div>
                    <div style={{ fontSize: 12, color: T.tm, lineHeight: 1.6 }}>{x[3]}</div>
                  </div>
                </div>
              );
            })}

            <div style={{ height: 1, background: T.cb, margin: "16px 0" }}></div>

            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>왜 이 시스템이 필요한가</div>

            {[
              ["능력 10인데 일 12를 받으면", "0.1짜리 낙엽 하나에도 무너진다. 이 앱은 10을 넘지 않게 관리한다."],
              ["시간표를 못 지키면", "실패가 아니라 데이터다. 다음 주 영점 조정의 근거가 된다."],
              ["시간표를 아예 안 짜면", "내가 누구인지, 어디까지 할 수 있는지를 영원히 모른다."],
              ["오늘 핵심 3가지만 하면", "10개 중 6개 완료(60%)보다, 3개 중 3개 완료(100%)가 내일도 앱을 열게 만든다."]
            ].map(function(x, i) {
              return (
                <div key={i} style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: T.tx }}>{x[0]}</div>
                  <div style={{ fontSize: 12, color: T.tm, marginTop: 2, lineHeight: 1.5 }}>{x[1]}</div>
                </div>
              );
            })}

            <div style={{ height: 1, background: T.cb, margin: "16px 0" }}></div>

            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>사용 흐름</div>

            <div style={{ fontSize: 12, color: T.tm, lineHeight: 2 }}>
              {"1주차: 컨디션만 체크 → 패턴 파악"}<br />
              {"2주차~: 앱을 열면 자동 세팅 → 핵심 확정 → 실행"}<br />
              {"매주: 영점 조정 리포트 → 다음 주 개선"}<br />
              {"매월: 4주 추이에서 성장 확인"}
            </div>

            <div style={{ padding: "14px", borderRadius: 12, background: dark ? "#1a2e1a" : "#F0FDF4", marginTop: 16, marginBottom: 16, fontSize: 13, color: dark ? "#86efac" : "#166534", lineHeight: 1.7 }}>
              거절을 못하는 이유는 '조금만 더 하면 되는데'라는 생각 때문이다. 이 시스템은 내가 진짜 할 수 있는 것과 없는 것을 명확하게 보여준다. 그것이 자존감을 지키는 방법이다.
            </div>

            <button onClick={function() { setShowGuide(false); }} style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 15, fontWeight: 600, background: T.tx, color: T.bg })}>닫기</button>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {showSettings && <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 100 }} onClick={function() { setShowSettings(false); }}><div onClick={function(e) { e.stopPropagation(); }} className="slide-in" style={{ width: "100%", maxWidth: 480, background: T.card, borderRadius: "20px 20px 0 0", padding: 24 }}><div style={{ fontSize: 18, fontWeight: 700, marginBottom: 20 }}>설정</div><div style={{ display: "flex", gap: 16, marginBottom: 20 }}>{[["시작", "startHour", 5, 18], ["종료", "endHour", 10, 23]].map(function(x) { return <div key={x[1]} style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>{x[0]}</div><select value={settings[x[1]]} onChange={function(e) { saveSettings(Object.assign({}, settings, { [x[1]]: +e.target.value })); }} style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid " + T.cb, background: T.ib, color: T.tx, fontSize: 15, fontFamily: "inherit", outline: "none" }}>{Array.from({ length: x[3] - x[2] + 1 }, function(_, i) { return i + x[2]; }).map(function(h) { return <option key={h} value={h}>{fH(h)}</option>; })}</select></div>; })}</div>{streak > 0 && <div style={{ padding: "12px 14px", borderRadius: 12, background: T.ib, marginBottom: 16, fontSize: 14 }}>{"🔥 연속 기록: " + streak + "일"}</div>}<button onClick={function() { setShowSettings(false); }} style={Object.assign({}, B, { width: "100%", padding: 14, borderRadius: 12, fontSize: 15, fontWeight: 600, background: T.tx, color: T.bg })}>닫기</button></div></div>}

      {showAdd && <TaskForm dark={dark} T={T} task={editTask} onSave={function(t) { if (editTask) saveTasks(tasks.map(function(x) { return x.id === editTask.id ? Object.assign({}, editTask, t) : x; })); else saveTasks(tasks.concat([Object.assign({}, t, { id: Date.now().toString() })])); setShowAdd(false); setEditTask(null); }} onCancel={function() { setShowAdd(false); setEditTask(null); }} />}
    </div>
  );
}

function TaskForm(props) {
  var dark = props.dark; var T = props.T; var task = props.task; var onSave = props.onSave; var onCancel = props.onCancel;
  var [name, setName] = useState(task ? task.name : "");
  var [diff, setDiff] = useState(task ? task.difficulty : "복합판단");
  var [imp, setImp] = useState(task ? task.importance : 3);
  var [ts, setTs] = useState(task ? task.isTimeSaver : false);
  var [core, setCore] = useState(task ? task.isCore : false);
  var [col, setCol] = useState(task ? task.color : TCOL[Math.floor(Math.random() * TCOL.length)]);
  var [cat, setCat] = useState(task ? task.category : "");
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 100 }} onClick={onCancel}>
      <div onClick={function(e) { e.stopPropagation(); }} className="slide-in" style={{ width: "100%", maxWidth: 480, background: T.card, borderRadius: "20px 20px 0 0", padding: 24, maxHeight: "85vh", overflowY: "auto" }}>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 20 }}>{task ? "업무 수정" : "업무 추가"}</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>업무명</div>
        <input value={name} onChange={function(e) { setName(e.target.value); }} placeholder="예: 유튜브 원고 작성" style={{ width: "100%", padding: 12, borderRadius: 10, border: "1px solid " + T.cb, background: T.ib, color: T.tx, fontSize: 15, marginBottom: 16, boxSizing: "border-box", outline: "none", fontFamily: "inherit" }} autoFocus />
        <div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>난이도</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 16 }}>{DIFFS.map(function(d) { var a = diff === d; var ck = d === "복합판단" ? "상" : d === "단순노동" ? "하" : "중"; return <button key={d} onClick={function() { setDiff(d); }} className="tb" style={Object.assign({}, B, { padding: "12px 10px", borderRadius: 10, fontSize: 14, fontWeight: a ? 600 : 400, background: a ? (dark ? CS[ck].db : CS[ck].bg) : "transparent", color: a ? (dark ? CS[ck].dt : CS[ck].tx) : T.tm, border: a ? "2px solid " + CS[ck].ac : "1px solid " + T.cb, textAlign: "left", flexDirection: "column", alignItems: "flex-start" })}><div>{d}</div><div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>{DIFF_DESC[d]}</div></button>; })}</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>중요도</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>{[1, 2, 3, 4, 5].map(function(i) { return <button key={i} onClick={function() { setImp(i); }} style={Object.assign({}, B, { fontSize: 24, color: i <= imp ? "#F59E0B" : T.tl })}>{i <= imp ? "★" : "☆"}</button>; })}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 16 }}>{[["근간 업무", "도미노의 첫 번째", core, function() { setCore(!core); }], ["장기적 시간 절약", "교육·인수인계 (가점)", ts, function() { setTs(!ts); }]].map(function(x) { return <div key={x[0]} style={{ display: "flex", alignItems: "center", gap: 10 }}><button onClick={x[3]} style={Object.assign({}, B, { width: 48, height: 28, borderRadius: 14, background: x[2] ? CS["상"].ac : T.ib, position: "relative", border: "1px solid " + (x[2] ? CS["상"].ac : T.cb), flexShrink: 0 })}><span style={{ position: "absolute", top: 3, left: x[2] ? 22 : 3, width: 20, height: 20, borderRadius: 10, background: "#fff", transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.15)" }}></span></button><div><div style={{ fontSize: 14 }}>{x[0]}</div><div style={{ fontSize: 11, color: T.tm }}>{x[1]}</div></div></div>; })}</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>카테고리 (블록화 + 스위칭 감지)</div>
        <input value={cat} onChange={function(e) { setCat(e.target.value); }} placeholder="예: 유튜브, 강의" style={{ width: "100%", padding: 12, borderRadius: 10, border: "1px solid " + T.cb, background: T.ib, color: T.tx, fontSize: 14, marginBottom: 16, boxSizing: "border-box", outline: "none", fontFamily: "inherit" }} />
        <div style={{ fontSize: 13, fontWeight: 600, color: T.tm, marginBottom: 6 }}>컬러</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>{TCOL.map(function(c) { return <button key={c} onClick={function() { setCol(c); }} style={Object.assign({}, B, { width: 36, height: 36, borderRadius: 10, background: c + (dark ? "55" : "33"), border: col === c ? "3px solid " + c : "1px solid transparent" })}></button>; })}</div>
        <div style={{ display: "flex", gap: 8 }}><button onClick={onCancel} style={Object.assign({}, B, { flex: 1, padding: 16, borderRadius: 12, fontSize: 15, fontWeight: 600, background: T.ib, color: T.tm })}>취소</button><button onClick={function() { if (name.trim()) onSave({ name: name.trim(), difficulty: diff, importance: imp, isTimeSaver: ts, isCore: core, color: col, category: cat.trim() }); }} style={Object.assign({}, B, { flex: 2, padding: 16, borderRadius: 12, fontSize: 15, fontWeight: 700, background: T.tx, color: T.bg, opacity: name.trim() ? 1 : 0.4 })}>저장</button></div>
      </div>
    </div>
  );
}
