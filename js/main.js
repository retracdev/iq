const dialog = document.getElementById("disclaimer");
const form = document.getElementById("disclaimer-form");
const agree = document.getElementById("agree");
const begin = document.getElementById("begin");
const status = document.getElementById("status");

document.getElementById("start").addEventListener("click", () => {
  form.reset();
  begin.disabled = true;
  status.textContent = "";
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
  // Placeholder: the test itself starts here once it's built.
  status.textContent = "The test isn't ready yet. Check back soon.";
});
