import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getFirestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// Replace this object with your Firebase web app config from the Firebase Console.
// The app will show a setup message until apiKey and projectId are filled in.
const firebaseConfig = {
  apiKey: "AIzaSyC1bPU7tmkIW9BptiWQjMkybun9RIXpH70",
  authDomain: "als-digiconnect.firebaseapp.com",
  projectId: "als-digiconnect",
  storageBucket: "als-digiconnect.firebasestorage.app",
  messagingSenderId: "909105493719",
  appId: "1:909105493719:web:25530991b1efb4c0ffa292"
};

const PRESENTER_PASSCODE = "ALS2026";
const ACTIVE_SESSION_ID = "activeSession";

const questionBank = [
  { text: "What is the biggest challenge faced by ALS learners in completing learning activities?", type: "short_answer", options: [] },
  { text: "What learning material is easiest for your ALS learners to access?", type: "multiple_choice", options: ["Printed module", "PDF", "Video", "Audio", "Messenger/Chat", "LMS page", "Other"] },
  { text: "What is the biggest barrier to ALS digitization?", type: "multiple_choice", options: ["Internet access", "Lack of devices", "Digital skills", "Time constraints", "Motivation", "LMS familiarity", "Other"] },
  { text: "On a scale of 1 to 5, how ready are you to use an ALS LMS?", type: "rating", options: ["1", "2", "3", "4", "5"] },
  { text: "What LMS feature do you think will help ALS learners the most?", type: "short_answer", options: [] },
  { text: "What support do ALS teachers need most in digitizing learning resources?", type: "short_answer", options: [] },
  { text: "After this session, what is one thing you want to try in ALS LMS?", type: "short_answer", options: [] }
];

const commonStopWords = new Set([
  "ang", "ng", "sa", "the", "and", "is", "are", "po", "opo", "ako", "kami",
  "for", "with", "that", "this", "from", "mga", "may", "need", "needs", "als",
  "learners", "learner", "learning", "resources", "resource", "lms", "system"
]);

const appRoot = document.querySelector("#app");
const firebaseReady = !firebaseConfig.apiKey.includes("PASTE_") && !firebaseConfig.projectId.includes("PASTE_");
const firebaseApp = firebaseReady ? initializeApp(firebaseConfig) : null;
const db = firebaseReady ? getFirestore(firebaseApp) : null;
let unsubscribeCurrentQuestion = null;
let unsubscribeParticipants = null;
let unsubscribeResponses = null;
let currentQuestion = null;
let currentResponses = [];
let currentParticipants = [];

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function setupWarning() {
  if (firebaseReady) return "";
  return `<div class="status-banner">Firebase is not configured yet. Open app.js and replace firebaseConfig with your project settings before using live Firestore responses.</div>`;
}

function cleanupListeners() {
  [unsubscribeCurrentQuestion, unsubscribeParticipants, unsubscribeResponses].forEach((stop) => {
    if (typeof stop === "function") stop();
  });
  unsubscribeCurrentQuestion = null;
  unsubscribeParticipants = null;
  unsubscribeResponses = null;
}

function renderTopbar(extra = "") {
  return `
    <header class="topbar">
      <a class="brand" href="#">
        <span class="brand-mark">ALS</span>
        <span>DigiConnect</span>
      </a>
      ${extra}
    </header>
  `;
}

function navigate(hash) {
  window.location.hash = hash;
}

function renderRoute() {
  cleanupListeners();
  const route = window.location.hash.replace("#", "") || "home";
  if (route === "join") return renderJoin();
  if (route === "session") return renderParticipantSession();
  if (route === "presenter") return renderPresenter();
  appRoot.innerHTML = document.querySelector("#landing-template").innerHTML;
}

function renderJoin() {
  const saved = JSON.parse(localStorage.getItem("alsParticipant") || "null");
  appRoot.innerHTML = `
    <main class="view">
      ${renderTopbar(`<a class="button button--ghost" href="#">Home</a>`)}
      ${setupWarning()}
      <section class="card">
        <p class="kicker">Mini ALS LMS Entry</p>
        <h2>Join the live interactive session</h2>
        <p class="muted">Enter your participant profile so your responses can be connected to sub-office, role, and learner support insights.</p>
        <form id="join-form">
          <div class="field">
            <label for="fullName">Full Name</label>
            <input id="fullName" required autocomplete="name" value="${escapeHtml(saved?.fullName || "")}">
          </div>
          <div class="field">
            <label for="subOffice">Sub-Office</label>
            <input id="subOffice" required value="${escapeHtml(saved?.subOffice || "")}">
          </div>
          <div class="field">
            <label for="role">Role / Position</label>
            <select id="role" required>
              ${["ALS Teacher", "EPSA", "ICT Coordinator", "School Head", "Learning Facilitator", "Other"].map((role) => `
                <option ${saved?.role === role ? "selected" : ""}>${role}</option>
              `).join("")}
            </select>
          </div>
          <button class="button button--primary" type="submit" ${firebaseReady ? "" : "disabled"}>Enter Session</button>
        </form>
      </section>
    </main>
  `;

  document.querySelector("#join-form").addEventListener("submit", handleJoin);
}

async function handleJoin(event) {
  event.preventDefault();
  const participantId = localStorage.getItem("alsParticipantId") || makeId("participant");
  const existingParticipant = await getDoc(doc(db, "participants", participantId));
  const existingScore = Number(existingParticipant.data()?.score || 0);
  const participant = {
    participantId,
    fullName: document.querySelector("#fullName").value.trim(),
    subOffice: document.querySelector("#subOffice").value.trim(),
    role: document.querySelector("#role").value,
    score: existingParticipant.exists() ? existingScore : 0,
    joinedAt: serverTimestamp()
  };

  await setDoc(doc(db, "participants", participantId), participant, { merge: true });
  localStorage.setItem("alsParticipantId", participantId);
  localStorage.setItem("alsParticipant", JSON.stringify({ ...participant, joinedAt: Date.now() }));
  navigate("session");
}

function renderParticipantSession() {
  const participant = JSON.parse(localStorage.getItem("alsParticipant") || "null");
  if (!participant) {
    navigate("join");
    return;
  }

  appRoot.innerHTML = `
    <main class="view">
      ${renderTopbar(`<a class="button button--ghost" href="#join">Edit Profile</a>`)}
      ${setupWarning()}
      <section class="grid">
        <div class="card">
          <p class="kicker">Digitization in action</p>
          <h2>Welcome, ${escapeHtml(participant.fullName)}</h2>
          <p class="muted">${escapeHtml(participant.subOffice)} · ${escapeHtml(participant.role)}</p>
        </div>
        <div id="participant-question" class="card">
          <div class="empty-state">Please wait for the next question.</div>
        </div>
      </section>
    </main>
  `;

  if (!firebaseReady) return;
  unsubscribeCurrentQuestion = onSnapshot(doc(db, "sessions", ACTIVE_SESSION_ID), (snapshot) => {
    currentQuestion = snapshot.data()?.currentQuestion || null;
    renderParticipantQuestion();
  });
}

async function renderParticipantQuestion() {
  const target = document.querySelector("#participant-question");
  const participant = JSON.parse(localStorage.getItem("alsParticipant") || "null");
  if (!target || !participant) return;

  if (!currentQuestion || currentQuestion.status !== "open") {
    target.innerHTML = `<div class="empty-state">Please wait for the next question.</div>`;
    return;
  }

  const responseId = `${currentQuestion.id}_${participant.participantId}`;
  const existing = await getDoc(doc(db, "responses", responseId));
  if (existing.exists()) {
    target.innerHTML = `
      <div class="question-box">
        <p class="kicker">Current ALS LMS prompt</p>
        <h2>${escapeHtml(currentQuestion.text)}</h2>
      </div>
      <p class="session-note">Response submitted. Please wait for the next question.</p>
    `;
    return;
  }

  target.innerHTML = `
    <div class="question-box">
      <p class="kicker">Current ALS LMS prompt</p>
      <h2>${escapeHtml(currentQuestion.text)}</h2>
    </div>
    <form id="response-form">
      ${renderAnswerInput(currentQuestion)}
      <button class="button button--primary" type="submit">Submit Response</button>
    </form>
  `;
  document.querySelector("#response-form").addEventListener("submit", submitResponse);
}

function renderAnswerInput(question) {
  if (question.type === "multiple_choice") {
    return `
      <div class="choice-list">
        ${question.options.map((option, index) => `
          <label class="choice-option">
            <input type="radio" name="answer" value="${escapeHtml(option)}" ${index === 0 ? "required" : ""}>
            <span>${escapeHtml(option)}</span>
          </label>
        `).join("")}
      </div>
    `;
  }

  if (question.type === "rating") {
    return `
      <div class="rating-list">
        ${[1, 2, 3, 4, 5].map((rating) => `
          <label class="rating-option">
            <input class="hidden" type="radio" name="answer" value="${rating}" ${rating === 1 ? "required" : ""}>
            <span>${rating}</span>
          </label>
        `).join("")}
      </div>
    `;
  }

  return `
    <div class="field">
      <label for="answer">Your response</label>
      <textarea id="answer" name="answer" required placeholder="Share an ALS digitization insight, challenge, or support need."></textarea>
    </div>
  `;
}

async function submitResponse(event) {
  event.preventDefault();
  const participant = JSON.parse(localStorage.getItem("alsParticipant") || "null");
  const form = new FormData(event.target);
  const answer = String(form.get("answer") || "").trim();
  if (!participant || !currentQuestion || !answer) return;

  const responseId = `${currentQuestion.id}_${participant.participantId}`;
  await setDoc(doc(db, "responses", responseId), {
    questionId: currentQuestion.id,
    questionText: currentQuestion.text,
    participantId: participant.participantId,
    fullName: participant.fullName,
    subOffice: participant.subOffice,
    role: participant.role,
    answer,
    createdAt: serverTimestamp()
  });
  renderParticipantQuestion();
}

function renderPresenter() {
  if (sessionStorage.getItem("alsPresenterUnlocked") !== "true") {
    appRoot.innerHTML = `
      <main class="view">
        ${renderTopbar(`<a class="button button--ghost" href="#">Home</a>`)}
        <section class="card">
          <p class="kicker">Presenter Dashboard</p>
          <h2>Enter presenter passcode</h2>
          <form id="passcode-form">
            <div class="field">
              <label for="passcode">Passcode</label>
              <input id="passcode" type="password" required>
            </div>
            <button class="button button--primary" type="submit">Open Dashboard</button>
          </form>
        </section>
      </main>
    `;
    document.querySelector("#passcode-form").addEventListener("submit", unlockPresenter);
    return;
  }

  appRoot.innerHTML = `
    <main class="view">
      ${renderTopbar(`<a class="button button--ghost" href="#">Home</a>`)}
      ${setupWarning()}
      <div class="grid grid--dashboard">
        <section class="dashboard-main">
          <div class="card" id="overview-card"></div>
          <div class="card">
            <p class="kicker">Create / Launch Question</p>
            <h2>Facilitate a live ALS learning interaction</h2>
            <form id="question-form">
              <div class="field">
                <label for="questionText">Question text</label>
                <textarea id="questionText" required></textarea>
              </div>
              <div class="field">
                <label for="questionType">Question type</label>
                <select id="questionType">
                  <option value="short_answer">short_answer</option>
                  <option value="multiple_choice">multiple_choice</option>
                  <option value="rating">rating</option>
                </select>
              </div>
              <div class="field" id="optionsField">
                <label for="questionOptions">Multiple choice options, comma-separated</label>
                <input id="questionOptions" placeholder="Printed module, PDF, Video">
              </div>
              <div class="action-row">
                <button class="button button--primary" type="submit" ${firebaseReady ? "" : "disabled"}>Launch Question</button>
                <button class="button button--ghost" type="button" id="close-question">Close Question</button>
                <button class="button button--danger" type="button" id="clear-responses">Clear Current Responses</button>
                <button class="button button--secondary" type="button" id="archive-question">Archive Question</button>
              </div>
            </form>
          </div>
          <div class="card" id="responses-card"></div>
        </section>
        <aside class="dashboard-main">
          <div class="card" id="participants-card"></div>
          <div class="card" id="analysis-card"></div>
          <div class="card" id="bank-card"></div>
        </aside>
      </div>
    </main>
  `;

  bindPresenterEvents();
  if (!firebaseReady) {
    renderPresenterStatic();
    return;
  }
  watchPresenterData();
}

function unlockPresenter(event) {
  event.preventDefault();
  if (document.querySelector("#passcode").value === PRESENTER_PASSCODE) {
    sessionStorage.setItem("alsPresenterUnlocked", "true");
    renderPresenter();
    return;
  }
  alert("Incorrect passcode.");
}

function bindPresenterEvents() {
  document.querySelector("#questionType").addEventListener("change", (event) => {
    document.querySelector("#optionsField").classList.toggle("hidden", event.target.value !== "multiple_choice");
  });
  document.querySelector("#question-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = document.querySelector("#questionText").value.trim();
    const type = document.querySelector("#questionType").value;
    const options = type === "multiple_choice"
      ? document.querySelector("#questionOptions").value.split(",").map((item) => item.trim()).filter(Boolean)
      : type === "rating" ? ["1", "2", "3", "4", "5"] : [];
    launchQuestion({ text, type, options });
  });
  document.querySelector("#close-question").addEventListener("click", closeQuestion);
  document.querySelector("#clear-responses").addEventListener("click", clearCurrentResponses);
  document.querySelector("#archive-question").addEventListener("click", archiveQuestion);
}

function watchPresenterData() {
  unsubscribeCurrentQuestion = onSnapshot(doc(db, "sessions", ACTIVE_SESSION_ID), (snapshot) => {
    currentQuestion = snapshot.data()?.currentQuestion || null;
    renderOverview();
    watchCurrentResponses();
  });

  unsubscribeParticipants = onSnapshot(collection(db, "participants"), (snapshot) => {
    currentParticipants = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    renderOverview();
    renderParticipants();
    renderResponses();
  });

  renderQuestionBank();
}

function watchCurrentResponses() {
  if (typeof unsubscribeResponses === "function") unsubscribeResponses();
  if (!currentQuestion?.id) {
    currentResponses = [];
    renderResponses();
    renderAnalysis();
    return;
  }

  const responsesQuery = query(collection(db, "responses"), where("questionId", "==", currentQuestion.id));
  unsubscribeResponses = onSnapshot(responsesQuery, (snapshot) => {
    currentResponses = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    renderOverview();
    renderResponses();
    renderAnalysis();
  });
}

function renderPresenterStatic() {
  currentQuestion = null;
  currentResponses = [];
  currentParticipants = [];
  renderOverview();
  renderParticipants();
  renderResponses();
  renderAnalysis();
  renderQuestionBank();
}

function renderOverview() {
  const target = document.querySelector("#overview-card");
  if (!target) return;
  target.innerHTML = `
    <p class="kicker">Session Overview</p>
    <h2>Real-time learner response monitoring</h2>
    <div class="stat-grid">
      <div class="stat"><span class="stat-label">Participants</span><span class="stat-value">${currentParticipants.length}</span></div>
      <div class="stat"><span class="stat-label">Current Responses</span><span class="stat-value">${currentResponses.length}</span></div>
      <div class="stat"><span class="stat-label">Status</span><span class="stat-value">${escapeHtml(currentQuestion?.status || "Idle")}</span></div>
    </div>
    <div class="question-box" style="margin-top:14px;">
      <p class="kicker">Active question</p>
      <h2>${escapeHtml(currentQuestion?.text || "No active question launched.")}</h2>
    </div>
  `;
}

function renderParticipants() {
  const target = document.querySelector("#participants-card");
  if (!target) return;
  const sortedParticipants = [...currentParticipants].sort((a, b) => {
    const scoreDiff = Number(b.score || 0) - Number(a.score || 0);
    return scoreDiff || String(a.fullName || "").localeCompare(String(b.fullName || ""));
  });

  target.innerHTML = `
    <div class="section-heading">
      <div>
        <p class="kicker">Participant Scores</p>
        <h2>Roster and leaderboard</h2>
      </div>
      <button class="button button--ghost button--small" type="button" id="reset-scores" ${sortedParticipants.length ? "" : "disabled"}>Reset</button>
    </div>
    <div class="participant-list">
      ${sortedParticipants.length ? sortedParticipants.map(renderParticipantRow).join("") : `<div class="empty-state">Participants appear here after joining.</div>`}
    </div>
  `;
  document.querySelector("#reset-scores")?.addEventListener("click", resetScores);
}

function renderParticipantRow(participant) {
  return `
    <article class="participant-row">
      <div>
        <strong>${escapeHtml(participant.fullName || "Unnamed participant")}</strong>
        <div class="response-meta">${escapeHtml(participant.subOffice || "No sub-office")} &middot; ${escapeHtml(participant.role || "No role")}</div>
      </div>
      <span class="score-badge">${Number(participant.score || 0)} pts</span>
    </article>
  `;
}

function renderResponses() {
  const target = document.querySelector("#responses-card");
  if (!target) return;
  if (!currentQuestion) {
    target.innerHTML = `<p class="kicker">Live Responses</p><h2>Responses appear instantly</h2><div class="empty-state">Launch a question to begin learner response monitoring.</div>`;
    return;
  }

  const summary = currentQuestion.type === "multiple_choice"
    ? renderOptionCounts(currentQuestion.options || [], currentResponses)
    : currentQuestion.type === "rating"
      ? renderRatingCounts(currentResponses)
      : "";

  target.innerHTML = `
    <p class="kicker">Live Responses</p>
    <h2>${escapeHtml(typeLabel(currentQuestion.type))}</h2>
    ${summary}
    <div style="margin-top:14px;">
      ${currentResponses.length ? currentResponses.map(renderResponseCard).join("") : `<div class="empty-state">Waiting for participant responses.</div>`}
    </div>
  `;
  document.querySelectorAll(".score-action").forEach((button) => {
    button.addEventListener("click", () => {
      updateScore(button.dataset.participantId, Number(button.dataset.scoreDelta));
    });
  });
}

function renderResponseCard(response) {
  const participant = currentParticipants.find((item) => item.participantId === response.participantId || item.id === response.participantId);
  const score = Number(participant?.score || 0);
  return `
    <article class="response-card">
      <div class="response-card__header">
        <div>
          <strong>${escapeHtml(response.fullName)}</strong>
          <div class="response-meta">${escapeHtml(response.subOffice)} &middot; ${escapeHtml(response.role)}</div>
        </div>
        <span class="score-badge">${score} pts</span>
      </div>
      <p class="response-answer">${escapeHtml(response.answer)}</p>
      <div class="score-actions" aria-label="Score ${escapeHtml(response.fullName)}">
        <button class="button button--ghost button--small score-action" type="button" data-participant-id="${escapeHtml(response.participantId)}" data-score-delta="1">+1</button>
        <button class="button button--ghost button--small score-action" type="button" data-participant-id="${escapeHtml(response.participantId)}" data-score-delta="5">+5</button>
        <button class="button button--danger button--small score-action" type="button" data-participant-id="${escapeHtml(response.participantId)}" data-score-delta="-1">-1</button>
      </div>
    </article>
  `;
}

async function updateScore(participantId, delta) {
  if (!participantId || !Number.isFinite(delta)) return;
  await setDoc(doc(db, "participants", participantId), {
    score: increment(delta),
    scoreUpdatedAt: serverTimestamp()
  }, { merge: true });
}

async function resetScores() {
  if (!currentParticipants.length || !confirm("Reset all participant scores to 0?")) return;
  await Promise.all(currentParticipants.map((participant) => setDoc(doc(db, "participants", participant.participantId || participant.id), {
    score: 0,
    scoreUpdatedAt: serverTimestamp()
  }, { merge: true })));
}

function renderOptionCounts(options, responses) {
  const counts = Object.fromEntries(options.map((option) => [option, 0]));
  responses.forEach((response) => {
    counts[response.answer] = (counts[response.answer] || 0) + 1;
  });
  return Object.entries(counts).map(([option, count]) => renderCountRow(option, count, responses.length)).join("");
}

function renderRatingCounts(responses) {
  const values = responses.map((response) => Number(response.answer)).filter(Boolean);
  const average = values.length ? (values.reduce((sum, item) => sum + item, 0) / values.length).toFixed(2) : "0.00";
  const rows = [1, 2, 3, 4, 5].map((rating) => renderCountRow(`${rating}`, values.filter((value) => value === rating).length, values.length)).join("");
  return `<div class="stat" style="margin-bottom:10px;"><span class="stat-label">Average Rating</span><span class="stat-value">${average}</span></div>${rows}`;
}

function renderCountRow(label, count, total) {
  const percent = total ? Math.round((count / total) * 100) : 0;
  return `
    <div class="count-row">
      <div class="count-row__top"><span>${escapeHtml(label)}</span><span>${count} · ${percent}%</span></div>
      <div class="meter"><span style="width:${percent}%"></span></div>
    </div>
  `;
}

function renderAnalysis() {
  const target = document.querySelector("#analysis-card");
  if (!target) return;
  const themes = currentQuestion?.type === "short_answer" ? getThemes(currentResponses) : [];
  target.innerHTML = `
    <p class="kicker">Quick Analysis Panel</p>
    <h2>Common Themes</h2>
    ${currentQuestion?.type === "short_answer"
      ? `<div class="theme-list">${themes.length ? themes.map((theme) => `<span class="theme-pill">${escapeHtml(theme.word)} (${theme.count})</span>`).join("") : `<span class="muted">Themes will appear after repeated words are detected.</span>`}</div>
         <button class="button button--secondary" id="copy-summary">Copy Summary</button>`
      : `<p class="muted">Short-answer questions activate automatic theme detection for workshop synthesis.</p>`}
  `;
  document.querySelector("#copy-summary")?.addEventListener("click", () => copySummary(themes));
}

function getThemes(responses) {
  const counts = new Map();
  responses.forEach((response) => {
    String(response.answer || "")
      .toLowerCase()
      .replace(/[^a-z0-9ñ\s]/gi, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2 && !commonStopWords.has(word))
      .forEach((word) => counts.set(word, (counts.get(word) || 0) + 1));
  });
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));
}

async function copySummary(themes) {
  const themeText = themes.length ? themes.map((theme) => theme.word).join(", ") : "accessibility, flexibility, learner support, and clear organization";
  const summary = `Based on participant responses, common concerns include: ${themeText}. These responses show that ALS digitization must focus on accessibility, flexibility, learner support, and clear organization of learning resources.`;
  await navigator.clipboard.writeText(summary);
  alert("Summary copied.");
}

function renderQuestionBank() {
  const target = document.querySelector("#bank-card");
  if (!target) return;
  target.innerHTML = `
    <p class="kicker">Question Bank</p>
    <h2>Workshop prompts</h2>
    ${questionBank.map((question, index) => `
      <article class="question-bank-item">
        <strong>${index + 1}. ${escapeHtml(question.text)}</strong>
        <p class="muted">${escapeHtml(typeLabel(question.type))}</p>
        <button class="button button--ghost bank-launch" data-index="${index}" ${firebaseReady ? "" : "disabled"}>Launch</button>
      </article>
    `).join("")}
  `;
  document.querySelectorAll(".bank-launch").forEach((button) => {
    button.addEventListener("click", () => launchQuestion(questionBank[Number(button.dataset.index)]));
  });
}

async function launchQuestion(question) {
  if (!question.text) return;
  const launched = {
    id: makeId("question"),
    text: question.text,
    type: question.type,
    options: question.options || [],
    status: "open",
    createdAt: Date.now()
  };
  await setDoc(doc(db, "sessions", ACTIVE_SESSION_ID), { currentQuestion: launched }, { merge: true });
}

async function closeQuestion() {
  if (!currentQuestion) return;
  await setDoc(doc(db, "sessions", ACTIVE_SESSION_ID), {
    currentQuestion: { ...currentQuestion, status: "closed" }
  }, { merge: true });
}

async function clearCurrentResponses() {
  if (!currentQuestion?.id || !confirm("Clear responses for the current question?")) return;
  const snapshot = await getDocs(query(collection(db, "responses"), where("questionId", "==", currentQuestion.id)));
  await Promise.all(snapshot.docs.map((item) => deleteDoc(item.ref)));
}

async function archiveQuestion() {
  if (!currentQuestion?.id) return;
  await setDoc(doc(db, "archivedQuestions", currentQuestion.id), {
    ...currentQuestion,
    responseCount: currentResponses.length,
    archivedAt: serverTimestamp()
  });
  await setDoc(doc(db, "sessions", ACTIVE_SESSION_ID), { currentQuestion: null }, { merge: true });
}

function typeLabel(type) {
  return {
    short_answer: "Short answer",
    multiple_choice: "Multiple choice",
    rating: "Rating scale 1-5"
  }[type] || type || "Question";
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(console.error);
  });
}

window.addEventListener("hashchange", renderRoute);
renderRoute();
