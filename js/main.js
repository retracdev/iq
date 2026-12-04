import { startTest } from "./test.js";

const dialog = document.getElementById("disclaimer");
const form = document.getElementById("disclaimer-form");
const agree = document.getElementById("agree");
const begin = document.getElementById("begin");
const hero = document.getElementById("hero");

document.getElementById("start").addEventListener("click", () => {
  form.reset();
  begin.disabled = true;
  dialog.showModal();
  dialog.scrollTop = 0;
});

document.getElementById("close").addEventListener("click", () => dialog.close());

agree.addEventListener("change", () => {
  begin.disabled = !agree.checked;
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!agree.checked) return;
  dialog.close();
  hero.hidden = true;
  startTest(() => {
    hero.hidden = false;
    document.getElementById("start").focus();
  });
});
