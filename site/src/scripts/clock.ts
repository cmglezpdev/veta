/** The status bar clock, local time, HH:MM:SS. */
const clock = document.querySelector("[data-clock]");
const pad = (n: number) => String(n).padStart(2, "0");

function tick(): void {
  const now = new Date();
  if (clock) clock.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

tick();
setInterval(tick, 1000);
