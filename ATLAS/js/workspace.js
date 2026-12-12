// ATLAS Workspace — notes and tasks saved in this browser using localStorage.
const NOTES_KEY = "atlas-workspace-notes-v1";
const TASKS_KEY = "atlas-workspace-tasks-v1";
const noteForm = document.getElementById("noteForm");
const taskForm = document.getElementById("taskForm");
const notesList = document.getElementById("notesList");
const tasksList = document.getElementById("tasksList");
let notes = readStorage(NOTES_KEY);
let tasks = readStorage(TASKS_KEY);
let subjectFilter = "all", editingId = null;
const subjectSelect = document.createElement("select");
subjectSelect.setAttribute("aria-label", "Filter notes by subject"); subjectSelect.style.cssText = "margin:0 0 12px;padding:9px 12px;border-radius:8px;border:1px solid rgba(var(--atlas-rgb),.3);background:#061725;color:#e7f7ff;font:inherit";
notesList.before(subjectSelect);
subjectSelect.addEventListener("change", () => { subjectFilter = subjectSelect.value; renderNotes(); });
function refreshSubjects() {
  const subjects = [...new Set(notes.map(n => n.subject || "GENERAL"))].sort();
  if (subjectFilter !== "all" && !subjects.includes(subjectFilter)) subjectFilter = "all";
  subjectSelect.innerHTML = ""; [["all", "All subjects"], ...subjects.map(x => [x, x])].forEach(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; subjectSelect.append(o); });
  subjectSelect.value = subjectFilter; subjectSelect.hidden = subjects.length < 2;
}

function readStorage(key) {
  try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { alert("Your browser could not save this item. Check available site storage."); }
}
function makeId() { return `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function safeText(value) {
  return String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}
function formatDate(value) {
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function renderNotes() {
  document.getElementById("notesTotal").textContent = String(notes.length).padStart(2, "0");
  document.getElementById("notesCountLabel").textContent = `${String(notes.length).padStart(2, "0")} ENTRIES`;
  const shownNotes = notes.filter(n => subjectFilter === "all" || (n.subject || "GENERAL") === subjectFilter);
  notesList.innerHTML = shownNotes.map(note => `<article class="note-item"><div class="note-item-top"><div><h4>${safeText(note.title)}</h4><div class="note-tag">${safeText(note.subject || "GENERAL")}</div></div><button class="delete-note" data-edit-note="${safeText(note.id)}" aria-label="Edit note" title="Edit" style="margin-right:6px">✎</button><button class="delete-note" data-delete-note="${safeText(note.id)}" aria-label="Delete note">×</button></div><p>${safeText(note.body)}</p><div class="note-date">${formatDate(note.createdAt)}</div></article>`).join("");
  document.getElementById("notesEmpty").hidden = shownNotes.length > 0;
  refreshSubjects();
  notesList.querySelectorAll("[data-edit-note]").forEach(button => button.addEventListener("click", () => {
    const n = notes.find(x => x.id === button.dataset.editNote); if (!n) return;
    editingId = n.id; document.getElementById("noteTitle").value = n.title; document.getElementById("noteSubject").value = n.subject || ""; document.getElementById("noteBody").value = n.body;
    noteForm.querySelector("[type=submit]").textContent = "SAVE CHANGES"; document.getElementById("noteTitle").focus();
  }));
  notesList.querySelectorAll("[data-delete-note]").forEach(button => button.addEventListener("click", () => {
    notes = notes.filter(note => note.id !== button.dataset.deleteNote);
    writeStorage(NOTES_KEY, notes); renderNotes();
  }));
}

function renderTasks() {
  const completed = tasks.filter(task => task.done).length;
  const open = tasks.length - completed;
  const percent = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  document.getElementById("tasksOpen").textContent = String(open).padStart(2, "0");
  document.getElementById("tasksDone").textContent = String(completed).padStart(2, "0");
  document.getElementById("taskPercent").textContent = `${percent}%`;
  document.getElementById("taskProgressBar").style.width = `${percent}%`;
  tasksList.innerHTML = tasks.map(task => `<div class="task-item ${task.done ? "done" : ""}"><input type="checkbox" data-toggle-task="${safeText(task.id)}" ${task.done ? "checked" : ""} aria-label="Mark task complete"><span class="task-text">${safeText(task.text)}</span><button class="delete-task" data-delete-task="${safeText(task.id)}" aria-label="Delete task">×</button></div>`).join("");
  document.getElementById("tasksEmpty").hidden = tasks.length > 0;
  tasksList.querySelectorAll("[data-toggle-task]").forEach(input => input.addEventListener("change", () => {
    tasks = tasks.map(task => task.id === input.dataset.toggleTask ? { ...task, done: input.checked } : task);
    writeStorage(TASKS_KEY, tasks); renderTasks();
  }));
  tasksList.querySelectorAll("[data-delete-task]").forEach(button => button.addEventListener("click", () => {
    tasks = tasks.filter(task => task.id !== button.dataset.deleteTask);
    writeStorage(TASKS_KEY, tasks); renderTasks();
  }));
}

noteForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = document.getElementById("noteTitle").value.trim();
  const subject = document.getElementById("noteSubject").value.trim();
  const body = document.getElementById("noteBody").value.trim();
  if (!title || !body) return;
  if (editingId) { notes = notes.map(n => n.id === editingId ? { ...n, title, subject, body, updatedAt: new Date().toISOString() } : n); editingId = null; noteForm.querySelector("[type=submit]").textContent = "SAVE NOTE ↗"; }
  else notes.unshift({ id: makeId(), title, subject, body, createdAt: new Date().toISOString() });
  writeStorage(NOTES_KEY, notes); noteForm.reset(); renderNotes();
});

taskForm.addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("taskInput");
  const text = input.value.trim();
  if (!text) return;
  tasks.unshift({ id: makeId(), text, done: false, createdAt: new Date().toISOString() });
  writeStorage(TASKS_KEY, tasks); input.value = ""; renderTasks();
});

document.getElementById("clearCompleted").addEventListener("click", () => {
  tasks = tasks.filter(task => !task.done);
  writeStorage(TASKS_KEY, tasks); renderTasks();
});

function updateClockAndDate() {
  const now = new Date();
  document.getElementById("workspaceClock").textContent = now.toLocaleTimeString([], { hour12: false });
  document.getElementById("dateLabel").textContent = now.toLocaleDateString([], { day: "2-digit", month: "short" });
  document.getElementById("dayLabel").textContent = now.toLocaleDateString([], { weekday: "long" }).toUpperCase();
  document.getElementById("todayLabel").textContent = now.toLocaleDateString([], { month: "long", year: "numeric" }).toUpperCase();
}
updateClockAndDate(); window.setInterval(updateClockAndDate, 1000);
document.getElementById("workspaceYear").textContent = new Date().getFullYear();
renderNotes(); renderTasks();
