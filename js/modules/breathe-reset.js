const PHASES = [
  { label: "Inhale", sec: 4, cls: "is-inhale" },
  { label: "Hold", sec: 4, cls: "is-inhale" },
  { label: "Exhale", sec: 6, cls: "is-exhale" },
  { label: "Rest", sec: 2, cls: "" }
];

export function renderBreatheReset({ containerId = "route-breathe" } = {}) {
  const host = document.getElementById(containerId);
  if (!host) return;

  let totalLeft = 60;
  let phaseIdx = 0;
  let phaseLeft = PHASES[0].sec;
  let timerId = null;

  function draw() {
    const p = PHASES[phaseIdx];
    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head">
          <h2>Breathe Reset</h2>
          <span class="m8-chip">60s Between-Section Reset</span>
        </div>
        <div class="breathe-wrap">
          <div class="breathe-ring ${p.cls}">
            <div>
              <div class="breathe-phase">${p.label}</div>
              <div class="breathe-sec">${phaseLeft}s • Total ${totalLeft}s</div>
            </div>
          </div>
          <div class="m8-filters">
            <button type="button" class="btn btn-primary" id="breathe-toggle">${timerId ? "Pause" : "Start Reset"}</button>
            <button type="button" class="btn btn-secondary" id="breathe-reset">Reset 60s</button>
          </div>
        </div>
      </div>
    `;

    host.querySelector("#breathe-toggle")?.addEventListener("click", () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
        draw();
        return;
      }
      timerId = setInterval(() => {
        totalLeft -= 1;
        phaseLeft -= 1;
        if (phaseLeft <= 0) {
          phaseIdx = (phaseIdx + 1) % PHASES.length;
          phaseLeft = PHASES[phaseIdx].sec;
        }
        if (totalLeft <= 0) {
          clearInterval(timerId);
          timerId = null;
          totalLeft = 60;
          phaseIdx = 0;
          phaseLeft = PHASES[0].sec;
        }
        draw();
      }, 1000);
      draw();
    });

    host.querySelector("#breathe-reset")?.addEventListener("click", () => {
      clearInterval(timerId);
      timerId = null;
      totalLeft = 60;
      phaseIdx = 0;
      phaseLeft = PHASES[0].sec;
      draw();
    });
  }

  draw();
}
