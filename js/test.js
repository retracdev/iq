import { CATEGORIES, scoreMemory, visibleFaces } from "./generators.js";
import { createRandom } from "./random.js";
import { cubesSvg, describeTile, tileSvg } from "./render.js";
import { estimateIq } from "./score.js";

const LETTERS = ["A", "B", "C", "D"];
const SHOW_PATTERN_MS = 2800;
const STEP_MS = 650;
const byId = (id) => document.getElementById(id);
const icon = (id) => byId(`icon-${id}`).innerHTML;

const view = byId("test");
const prompt = byId("question-prompt");
const body = byId("question-body");
const next = byId("next");
const results = byId("results");

let questions = [];
let responses = [];
let index = 0;
let respond = null; // returns this question's response once it's answered
let run = 0; // changes with each question, so old memory timers know to stop
let finish = () => {};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function startTest(onQuit) {
  const random = createRandom(crypto.getRandomValues(new Uint32Array(1))[0]);
  questions = CATEGORIES.map(({ generate }) => generate(random));
  responses = [];
  finish = onQuit;
  results.hidden = true;
  view.hidden = false;
  show(0);
}

function setAnswer(answer) {
  respond = answer;
  next.disabled = !answer;
}

function show(i) {
  index = i;
  run++;
  const question = questions[i];
  byId("question-step").textContent = `Question ${i + 1} of ${questions.length} · ${CATEGORIES[i].name}`;
  byId("progress").style.setProperty("--progress", i / questions.length);
  prompt.textContent = question.prompt;
  byId("next-label").textContent = i === questions.length - 1 ? "See my score" : "Next";
  setAnswer(null);
  body.className = `question-body question-${question.category}`;
  if (question.category === "memory") showMemory(question);
  else showChoices(question);
  // Restarts the entrance animation.
  for (const el of [prompt, body]) {
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
  }
  scrollTo(0, 0);
  prompt.focus({ preventScroll: true });
}

/* ---------- Multiple choice ---------- */

const FIGURES = {
  pattern: (q) => `<div class="matrix" role="group" aria-label="3 by 3 grid, last tile missing">${q.cells.map((tile, i) => (
    `<div class="tile" role="img" aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}: ${describeTile(tile)}">${tileSvg(tile)}</div>`
  )).join("")}<div class="tile tile-missing" role="img" aria-label="Missing tile">?</div></div>`,
  number: (q) => `<p class="sequence">${q.terms.map((n) => `<span>${n}</span>`).join("")}<span class="unknown">?</span></p>`,
  spatial: (q) => `<div class="reference" role="img" aria-label="The shape to match">${cubesSvg(visibleFaces(q.reference))}</div>`,
  logic: (q) => `<ul class="statements">${q.statements.map((s) => `<li>${s}</li>`).join("")}</ul><p class="note">${q.note}</p>`,
};
const OPTIONS = {
  pattern: tileSvg,
  spatial: (cubes) => cubesSvg(visibleFaces(cubes)),
  number: (n) => `<span class="option-text">${n}</span>`,
  logic: (text) => `<span class="option-text">${text}</span>`,
};
const optionLabel = (question, option, letter) => ({
  pattern: () => `${letter}: ${describeTile(option)}`,
  spatial: () => `Shape ${letter}`,
}[question.category] ?? (() => `${letter}: ${option}`))();

function showChoices(question) {
  body.innerHTML = `${FIGURES[question.category](question)}<div class="options" role="radiogroup" aria-labelledby="question-prompt">${question.options.map((option, i) => (
    `<label class="option"><input type="radio" name="option" value="${i}" aria-label="${optionLabel(question, option, LETTERS[i])}">${OPTIONS[question.category](option)}<span class="letter" aria-hidden="true">${LETTERS[i]}</span></label>`
  )).join("")}</div>`;
  body.querySelector(".options").addEventListener("change", (event) => {
    const credit = Number(event.target.value) === question.answer ? 1 : 0;
    setAnswer(() => ({ guess: 1 / question.options.length, credit, label: credit ? "Correct" : "Incorrect" }));
  });
}

/* ---------- Working memory ---------- */

function showMemory(question) {
  const { ordered, size, cells } = question;
  body.innerHTML = `<p class="note" id="memory-status" role="status">You'll see it once. Then repeat it from memory.</p>
    <div class="memory" style="--size: ${size}">${Array.from({ length: size * size }, (_, i) => (
      `<button class="cell" type="button" disabled aria-label="Row ${Math.floor(i / size) + 1}, column ${i % size + 1}"></button>`
    )).join("")}</div>
    <div class="memory-actions"><button class="button" id="memory-show" type="button">Show me</button>
    <button class="button button-quiet" id="memory-clear" type="button" hidden>Clear</button></div>`;
  const status = byId("memory-status");
  const squares = [...body.querySelectorAll(".cell")];
  const clear = byId("memory-clear");
  let recalled = [];

  const update = () => {
    squares.forEach((square, i) => {
      const place = recalled.indexOf(i);
      square.classList.toggle("is-picked", place >= 0);
      square.setAttribute("aria-pressed", String(place >= 0));
      square.textContent = ordered && place >= 0 ? place + 1 : "";
    });
    clear.disabled = recalled.length === 0;
    status.textContent = `${ordered ? "Tap the squares in the same order." : "Tap the squares that lit up."} ${recalled.length} of ${cells.length}`;
    setAnswer(recalled.length < cells.length ? null : () => {
      const { right, total } = scoreMemory(question, recalled);
      return { guess: 0, credit: right / total, label: `${right} of ${total}` };
    });
  };

  squares.forEach((square, i) => square.addEventListener("click", () => {
    if (recalled.includes(i)) recalled = recalled.filter((cell) => cell !== i);
    else if (recalled.length < cells.length) recalled.push(i);
    update();
  }));
  clear.addEventListener("click", () => { recalled = []; update(); });

  byId("memory-show").addEventListener("click", async (event) => {
    event.currentTarget.hidden = true;
    const current = run;
    status.textContent = "Watch closely…";
    await wait(700);
    if (ordered) {
      for (const cell of cells) {
        if (run !== current) return;
        squares[cell].classList.add("is-lit");
        await wait(STEP_MS);
        squares[cell].classList.remove("is-lit");
        await wait(180);
      }
    } else {
      cells.forEach((cell) => squares[cell].classList.add("is-lit"));
      await wait(SHOW_PATTERN_MS);
      cells.forEach((cell) => squares[cell].classList.remove("is-lit"));
    }
    if (run !== current) return;
    squares.forEach((square) => { square.disabled = false; });
    clear.hidden = false;
    update();
    squares[0].focus({ preventScroll: true });
  });
}

/* ---------- Results ---------- */

function showResults() {
  const { iq, low, high } = estimateIq(responses);
  view.hidden = true;
  results.hidden = false;
  byId("score").textContent = iq;
  byId("score-range").textContent = `Likely range ${low} to ${high}`;
  byId("breakdown").innerHTML = responses.map(({ label, credit }, i) => (
    `<li>${icon(CATEGORIES[i].id)}<span>${CATEGORIES[i].name}</span><span class="mark${credit === 1 ? " is-right" : ""}">${label}${credit === 1 ? icon("check") : credit === 0 ? icon("x") : ""}</span></li>`
  )).join("");
  scrollTo(0, 0);
  byId("results-title").focus({ preventScroll: true });
}

byId("question").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!respond) return;
  responses.push({ difficulty: questions[index].difficulty, ...respond() });
  if (index + 1 < questions.length) show(index + 1);
  else showResults();
});

byId("quit").addEventListener("click", () => {
  run++;
  view.hidden = true;
  finish();
});
byId("retake").addEventListener("click", () => startTest(finish));
byId("home").addEventListener("click", () => {
  results.hidden = true;
  finish();
});
