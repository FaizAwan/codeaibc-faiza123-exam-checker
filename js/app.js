/* Poular Grooming Spot MS — static demo. Data lives in localStorage of THIS browser only.
   Auth tries the Flask backend (/api/login, /api/register) first and falls back to
   localStorage when the API is unreachable (static preview). */
"use strict";

const KEY = "pgs_data_v1";
const DEFAULT_DATA = {
  users: [
    { id: 1, name: "Super Admin", email: "super@school.com", pass: "super123", role: "super_admin", status: "active" },
    { id: 2, name: "School Admin", email: "admin@school.com", pass: "admin123", role: "admin", status: "active" }
  ],
  students: [
    { id: 1, name: "Ayesha Khan", cls: "Class 5", roll: "101", guardian: "Imran Khan", phone: "0300-1112223" },
    { id: 2, name: "Bilal Ahmed", cls: "Class 8", roll: "205", guardian: "Sana Ahmed", phone: "0301-4445556" },
    { id: 3, name: "Hira Malik", cls: "Class 5", roll: "102", guardian: "Tariq Malik", phone: "0333-7778889" }
  ],
  attendance: [], fees: [
    { id: 1, studentId: 1, month: "2025-01", amount: 3500, paidOn: "2025-01-05" },
    { id: 2, studentId: 2, month: "2025-01", amount: 4200, paidOn: "" }
  ],
  results: [], notices: [
    { id: 1, title: "Parent-teacher meeting", body: "PTM on Saturday 10 AM in main hall.", date: "2025-01-10" }
  ],
  nextId: 100
};
const CLASSES = ["Class 1","Class 2","Class 3","Class 4","Class 5","Class 6","Class 7","Class 8","Class 9","Class 10"];

/* ---------- storage ---------- */
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || structuredClone(DEFAULT_DATA); }
  catch { return structuredClone(DEFAULT_DATA); }
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
let db = load();
let session = null; // { userId, role, name }

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const uid = () => ++db.nextId;
const studentName = (id) => (db.students.find(s => s.id === id) || {}).name || "—";
const grade = (m, t) => { const p = (m / t) * 100; return p >= 80 ? "A+" : p >= 70 ? "A" : p >= 60 ? "B" : p >= 50 ? "C" : p >= 40 ? "D" : "F"; };

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, 2600);
}
function showErr(sel, msg) { const e = $(sel); e.textContent = msg; e.hidden = false; }

/* ---------- inline field validation helpers ---------- */
function setFieldErr(inputSel, msg) {
  const input = $(inputSel);
  const err = document.querySelector(`[data-err-for="${input.id}"]`);
  if (err) { err.textContent = msg; err.hidden = !msg; }
  input.classList.toggle("invalid", !!msg);
  input.classList.toggle("valid", !msg && input.value.trim() !== "");
  input.setAttribute("aria-invalid", msg ? "true" : "false");
}
function clearFieldErrs(form) {
  form.querySelectorAll(".field-err").forEach(e => { e.hidden = true; e.textContent = ""; });
  form.querySelectorAll("input").forEach(i => i.classList.remove("invalid", "valid"));
}
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* ---------- password show/hide toggles ---------- */
document.querySelectorAll(".pw-toggle").forEach(btn => {
  btn.addEventListener("click", () => {
    const input = $("#" + btn.dataset.toggle);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", show);
    btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    input.focus();
  });
});

/* ---------- password strength meter ---------- */
function pwStrength(pw) {
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.max(1, s); // 1..4 (non-empty input always shows at least weak)
}
$("#reg-password").addEventListener("input", (e) => {
  const meter = $("#pw-meter"), pw = e.target.value;
  if (!pw) { meter.className = "pw-meter"; meter.querySelector(".pw-label").textContent = ""; return; }
  const s = pwStrength(pw);
  meter.className = "pw-meter s" + s;
  meter.querySelector(".pw-label").textContent = ["Weak", "Weak", "Medium", "Good", "Strong"][s];
});

/* ---------- auth tabs ---------- */
function setTab(login) {
  $("#login-form").hidden = !login;
  $("#staff-register-form").hidden = login;
  $("#show-login").classList.toggle("active", login);
  $("#show-register").classList.toggle("active", !login);
  $("#show-login").setAttribute("aria-selected", login);
  $("#show-register").setAttribute("aria-selected", !login);
}
$("#show-register").addEventListener("click", () => setTab(false));
$("#show-login").addEventListener("click", () => setTab(true));

/* ---------- button loading state helper ---------- */
function setLoading(btn, on, label) {
  btn.classList.toggle("loading", on);
  btn.disabled = on;
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span class="btn-label">${label}</span>`;
}

/* ---------- forgot password (info dialog — no reset endpoint exists) ---------- */
$("#forgot-link").addEventListener("click", () => $("#forgot-dialog").showModal());

/* ---------- login ---------- */
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFieldErrs(e.target);
  const email = $("#login-email").value.trim().toLowerCase();
  const pass = $("#login-password").value;
  let bad = false;
  if (!email) { setFieldErr("#login-email", "Email is required."); bad = true; }
  else if (!emailOk(email)) { setFieldErr("#login-email", "Enter a valid email address."); bad = true; }
  if (!pass) { setFieldErr("#login-password", "Password is required."); bad = true; }
  if (bad) return;

  const btn = $("#login-submit");
  setLoading(btn, true, "Signing in…");
  $("#login-error").hidden = true;

  // Try the real backend first; fall back to the localStorage demo.
  let user = null, serverErr = null;
  try {
    const res = await fetch("api/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass })
    });
    const json = await res.json();
    if (res.ok) user = { id: json.data.id, name: json.data.name, role: json.data.role, status: "active" };
    else serverErr = json.error?.message || "Login failed.";
  } catch { /* API unreachable — static preview mode */ }

  if (!user && !serverErr) {
    const u = db.users.find(u => u.email.toLowerCase() === email && u.pass === pass);
    if (!u) serverErr = "Invalid email or password.";
    else if (u.status !== "active") serverErr = "Account pending admin approval.";
    else user = u;
  }

  setLoading(btn, false, "Sign in");
  if (serverErr) return showErr("#login-error", serverErr);
  if ($("#remember-me").checked) localStorage.setItem("pgs_remember", email);
  else localStorage.removeItem("pgs_remember");
  startSession(user);
});

/* ---------- staff registration ---------- */
$("#staff-register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFieldErrs(e.target);
  const name = $("#reg-name").value.trim();
  const email = $("#reg-email").value.trim().toLowerCase();
  const pass = $("#reg-password").value;
  const confirm = $("#reg-confirm").value;
  let bad = false;
  if (!name) { setFieldErr("#reg-name", "Full name is required."); bad = true; }
  if (!email) { setFieldErr("#reg-email", "Email is required."); bad = true; }
  else if (!emailOk(email)) { setFieldErr("#reg-email", "Enter a valid email address."); bad = true; }
  if (pass.length < 6) { setFieldErr("#reg-password", "Password must be at least 6 characters."); bad = true; }
  if (confirm !== pass) { setFieldErr("#reg-confirm", "Passwords do not match."); bad = true; }
  if (bad) return;

  const btn = $("#reg-submit");
  setLoading(btn, true, "Creating account…");
  $("#reg-error").hidden = true;

  let ok = false, serverErr = null;
  try {
    const res = await fetch("api/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password: pass, phone: $("#reg-phone").value.trim(), role: $("#reg-role").value })
    });
    const json = await res.json();
    if (res.ok) ok = true; else serverErr = json.error?.message || "Registration failed.";
  } catch { /* API unreachable — static preview mode */ }

  if (!ok && !serverErr) {
    if (db.users.some(u => u.email.toLowerCase() === email)) serverErr = "This email is already registered.";
    else {
      db.users.push({ id: uid(), name, email, pass, role: $("#reg-role").value, status: "pending" });
      save(); ok = true;
    }
  }

  setLoading(btn, false, "Create staff account");
  if (serverErr) return showErr("#reg-error", serverErr);
  e.target.reset();
  $("#pw-meter").className = "pw-meter"; $("#pw-meter").querySelector(".pw-label").textContent = "";
  setTab(true);
  toast("Registration submitted — waiting for admin approval.");
});

/* prefill remembered email */
try { const r = localStorage.getItem("pgs_remember"); if (r) { $("#login-email").value = r; $("#remember-me").checked = true; } } catch {}

function startSession(u) {
  session = { userId: u.id, role: u.role, name: u.name };
  $("#login-screen").hidden = true; $("#app").hidden = false;
  $("#whoami").textContent = `${u.name} · ${u.role.replace("_", " ")}`;
  buildNav(); go("dashboard");
  toast(`Welcome back, ${u.name}!`);
}
$("#logout-btn").addEventListener("click", () => {
  session = null; $("#app").hidden = true; $("#login-screen").hidden = false;
  $("#login-password").value = "";
});

/* ---------- roles & nav ---------- */
const PAGES = [
  { id: "dashboard", label: "Dashboard", roles: ["super_admin", "admin", "teacher", "accountant", "clerk"] },
  { id: "students", label: "Students", roles: ["super_admin", "admin", "teacher", "clerk"] },
  { id: "staff", label: "Staff", roles: ["super_admin", "admin"] },
  { id: "attendance", label: "Attendance", roles: ["super_admin", "admin", "teacher"] },
  { id: "fees", label: "Fees", roles: ["super_admin", "admin", "accountant"] },
  { id: "exams", label: "Exams", roles: ["super_admin", "admin", "teacher"] },
  { id: "notices", label: "Notices", roles: ["super_admin", "admin", "teacher", "accountant", "clerk"] }
];
const can = (pageId) => session && PAGES.find(p => p.id === pageId).roles.includes(session.role);
const canWrite = () => ["super_admin", "admin"].includes(session.role);

function buildNav() {
  const ul = $("#nav-list"); ul.innerHTML = "";
  PAGES.filter(p => can(p.id)).forEach(p => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.textContent = p.label; b.dataset.go = p.id;
    b.addEventListener("click", () => { go(p.id); closeDrawer(); });
    li.appendChild(b); ul.appendChild(li);
  });
}

function go(page) {
  document.querySelectorAll("#main section").forEach(s => s.hidden = s.dataset.page !== page);
  document.querySelectorAll("#nav-list button").forEach(b => b.classList.toggle("active", b.dataset.go === page));
  render(page);
}

/* ---------- drawer (mobile) ---------- */
$("#menu-btn").addEventListener("click", () => {
  const open = $("#sidebar").classList.toggle("open");
  $("#backdrop").hidden = !open;
  $("#menu-btn").setAttribute("aria-expanded", open);
});
function closeDrawer() { $("#sidebar").classList.remove("open"); $("#backdrop").hidden = true; }
$("#backdrop").addEventListener("click", closeDrawer);

/* ---------- dialogs ---------- */
document.querySelectorAll("[data-open]").forEach(btn =>
  btn.addEventListener("click", () => {
    if (!canWrite()) return toast("Only admins can add records.");
    const d = $("#" + btn.dataset.open);
    d.querySelector("[data-err]").hidden = true;
    if (btn.dataset.open === "fee-dialog" || btn.dataset.open === "result-dialog") fillStudentSelects();
    d.showModal();
  }));
document.querySelectorAll("[data-close]").forEach(b =>
  b.addEventListener("click", () => b.closest("dialog").close()));

/* ---------- renderers ---------- */
function render(page) {
  if (page === "dashboard") renderDashboard();
  if (page === "students") renderStudents();
  if (page === "staff") renderStaff();
  if (page === "attendance") { fillClassSelect(); $("#att-form").hidden = true; }
  if (page === "fees") renderFees();
  if (page === "exams") renderExams();
  if (page === "notices") renderNotices();
}

function renderDashboard() {
  const unpaid = db.fees.filter(f => !f.paidOn).length;
  const kpis = [
    ["Students", db.students.length], ["Staff", db.users.filter(u => u.role !== "super_admin").length],
    ["Fees due", unpaid], ["Notices", db.notices.length]
  ];
  $("#kpi-grid").innerHTML = kpis.map(([l, n]) =>
    `<div class="kpi"><div class="num">${n}</div><div class="lbl">${l}</div></div>`).join("");
  $("#dash-notices").innerHTML = db.notices.slice(-4).reverse().map(n =>
    `<li><strong>${esc(n.title)}</strong> <span class="badge pending">${esc(n.date)}</span><br>${esc(n.body)}</li>`).join("")
    || "<li>No notices yet.</li>";
}

function renderStudents() {
  const q = ($("#student-search").value || "").toLowerCase();
  const rows = db.students.filter(s => (s.name + s.cls + s.roll).toLowerCase().includes(q));
  $("#students-table tbody").innerHTML = rows.map(s => `<tr>
    <td>${esc(s.name)}</td><td>${esc(s.cls)}</td><td>${esc(s.roll)}</td>
    <td>${esc(s.guardian)}</td><td>${esc(s.phone)}</td>
    <td>${canWrite() ? `<button class="btn btn-sm btn-danger" data-del-student="${s.id}">Delete</button>` : ""}</td></tr>`).join("")
    || "<tr><td colspan=\"6\">No students found.</td></tr>";
}
$("#student-search").addEventListener("input", renderStudents);
document.addEventListener("click", (e) => {
  const id = e.target.dataset && e.target.dataset.delStudent;
  if (id && confirm("Delete this student? This cannot be undone.")) {
    db.students = db.students.filter(s => s.id !== +id); save(); renderStudents(); toast("Student deleted.");
  }
});

function renderStaff() {
  const staff = db.users.filter(u => u.role !== "super_admin");
  $("#staff-note").textContent = canWrite()
    ? "Pending accounts need approval before they can sign in." : "";
  $("#staff-table tbody").innerHTML = staff.map(u => `<tr>
    <td>${esc(u.name)}</td><td>${esc(u.role)}</td><td>${esc(u.email)}</td><td>${esc(u.phone || "—")}</td>
    <td><span class="badge ${u.status === "active" ? "ok" : "due"}">${esc(u.status)}</span></td>
    <td>${u.status === "pending" && canWrite()
      ? `<button class="btn btn-sm btn-primary" data-approve="${u.id}">Approve</button>` : ""}</td></tr>`).join("")
    || "<tr><td colspan=\"6\">No staff yet.</td></tr>";
}
document.addEventListener("click", (e) => {
  const id = e.target.dataset && e.target.dataset.approve;
  if (id) { const u = db.users.find(u => u.id === +id); u.status = "active"; save(); renderStaff(); toast("Staff approved."); }
});

/* attendance */
function fillClassSelect() {
  $("#att-class").innerHTML = CLASSES.map(c => `<option>${c}</option>`).join("");
  if (!$("#att-date").value) $("#att-date").value = new Date().toISOString().slice(0, 10);
}
$("#att-load").addEventListener("click", () => {
  if (!can("attendance")) return;
  const cls = $("#att-class").value, date = $("#att-date").value;
  const list = db.students.filter(s => s.cls === cls);
  const form = $("#att-form");
  if (!list.length) { form.hidden = true; return toast("No students in this class."); }
  form.hidden = false;
  $("#att-table tbody").innerHTML = list.map(s => {
    const rec = db.attendance.find(a => a.studentId === s.id && a.date === date);
    const st = rec ? rec.status : "present";
    return `<tr><td>${esc(s.name)}</td><td>
      <label><input type="radio" name="att-${s.id}" value="present" ${st === "present" ? "checked" : ""}> Present</label>
      <label><input type="radio" name="att-${s.id}" value="absent" ${st === "absent" ? "checked" : ""}> Absent</label>
      <label><input type="radio" name="att-${s.id}" value="leave" ${st === "leave" ? "checked" : ""}> Leave</label>
    </td></tr>`;
  }).join("");
});
$("#att-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const date = $("#att-date").value, cls = $("#att-class").value;
  db.students.filter(s => s.cls === cls).forEach(s => {
    const val = document.querySelector(`input[name="att-${s.id}"]:checked`).value;
    const rec = db.attendance.find(a => a.studentId === s.id && a.date === date);
    if (rec) rec.status = val; else db.attendance.push({ id: uid(), studentId: s.id, date, status: val });
  });
  save(); $("#att-msg").hidden = false; $("#att-msg").textContent = "Attendance saved ✓";
  setTimeout(() => $("#att-msg").hidden = true, 2500);
});

function fillStudentSelects() {
  const opts = db.students.map(s => `<option value="${s.id}">${esc(s.name)} — ${esc(s.cls)}</option>`).join("");
  $("#fee-student").innerHTML = opts; $("#res-student").innerHTML = opts;
}

function renderFees() {
  $("#fees-table tbody").innerHTML = db.fees.map(f => `<tr>
    <td>${esc(studentName(f.studentId))}</td><td>${esc(f.month)}</td><td>${f.amount.toLocaleString()}</td>
    <td><span class="badge ${f.paidOn ? "ok" : "due"}">${f.paidOn ? "Paid" : "Due"}</span></td>
    <td>${esc(f.paidOn || "—")}</td></tr>`).join("")
    || "<tr><td colspan=\"5\">No fee records.</td></tr>";
}

function renderExams() {
  $("#exams-table tbody").innerHTML = db.results.map(r => `<tr>
    <td>${esc(studentName(r.studentId))}</td><td>${esc(r.exam)}</td><td>${esc(r.subject)}</td>
    <td>${r.marks}</td><td>${r.total}</td><td><span class="badge ${r.marks / r.total >= .4 ? "ok" : "due"}">${grade(r.marks, r.total)}</span></td></tr>`).join("")
    || "<tr><td colspan=\"6\">No results yet.</td></tr>";
}

function renderNotices() {
  $("#notices-list").innerHTML = [...db.notices].reverse().map(n =>
    `<li><strong>${esc(n.title)}</strong> <span class="badge pending">${esc(n.date)}</span><p>${esc(n.body)}</p></li>`).join("")
    || "<li>No notices yet.</li>";
}

/* ---------- form submissions ---------- */
$("#student-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!canWrite()) return;
  db.students.push({ id: uid(), name: $("#st-name").value.trim(), cls: $("#st-class").value,
    roll: $("#st-roll").value.trim(), guardian: $("#st-guardian").value.trim(), phone: $("#st-phone").value.trim() });
  save(); e.target.reset(); $("#student-dialog").close(); renderStudents(); toast("Student added.");
});
$("#st-class").innerHTML = CLASSES.map(c => `<option>${c}</option>`).join("");

$("#staff-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#sf-email").value.trim().toLowerCase();
  if (db.users.some(u => u.email.toLowerCase() === email))
    return showErr("#staff-dialog [data-err]", "Email already exists.");
  db.users.push({ id: uid(), name: $("#sf-name").value.trim(), email, role: $("#sf-role").value,
    phone: $("#sf-phone").value.trim(), pass: $("#sf-pass").value, status: "active" });
  save(); e.target.reset(); $("#staff-dialog").close(); renderStaff(); toast("Staff member added.");
});

$("#fee-form").addEventListener("submit", (e) => {
  e.preventDefault();
  db.fees.push({ id: uid(), studentId: +$("#fee-student").value, month: $("#fee-month").value,
    amount: +$("#fee-amount").value, paidOn: new Date().toISOString().slice(0, 10) });
  save(); e.target.reset(); $("#fee-dialog").close(); renderFees(); toast("Payment recorded.");
});

$("#result-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const marks = +$("#res-marks").value, total = +$("#res-total").value;
  if (marks > total) return showErr("#result-dialog [data-err]", "Marks cannot exceed total.");
  db.results.push({ id: uid(), studentId: +$("#res-student").value, exam: $("#res-exam").value,
    subject: $("#res-subject").value, marks, total });
  save(); e.target.reset(); $("#result-dialog").close(); renderExams(); toast("Result added.");
});

$("#notice-form").addEventListener("submit", (e) => {
  e.preventDefault();
  db.notices.push({ id: uid(), title: $("#nt-title").value.trim(), body: $("#nt-body").value.trim(),
    date: new Date().toISOString().slice(0, 10) });
  save(); e.target.reset(); $("#notice-dialog").close(); renderNotices(); toast("Notice posted.");
});