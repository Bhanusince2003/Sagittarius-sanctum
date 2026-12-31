export function getDayPhase(hour = new Date().getHours()) {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

function buildPetals(container, count = 16) {
  container.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const flake = document.createElement("span");
    const isLeaf = i % 4 === 3;
    flake.className = isLeaf ? "petal-flake is-leaf" : "petal-flake";
    flake.style.left = `${(i * 6.4 + 4) % 97}%`;
    flake.style.animationDuration = `${7.2 + (i % 5) * 1.5}s`;
    flake.style.animationDelay = `${-(i * 1.05)}s`;
    container.appendChild(flake);
  }
}

export function mountNatureBanner(containerId = "slot-nature-banner") {
  const host = document.getElementById(containerId);
  if (!host) return;

  const phase = getDayPhase();
  const isNight = phase === "night";
  host.className = "nature-banner";
  host.dataset.phase = phase;

  host.innerHTML = `
    <svg class="nature-svg" viewBox="0 0 1200 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="riverGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isNight ? "#2a566e" : "#6ca6bc"}" />
          <stop offset="100%" stop-color="${isNight ? "#122a3a" : "#3c738a"}" />
        </linearGradient>
        <radialGradient id="moonHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fff8d6" stop-opacity="${isNight ? "0.95" : "0.7"}" />
          <stop offset="100%" stop-color="#fff8d6" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- Sun / Moon + Halo -->
      <circle cx="1010" cy="64" r="${isNight ? "76" : "58"}" fill="url(#moonHalo)" />
      <circle cx="1010" cy="64" r="32" fill="${isNight ? "#fff5c8" : "#fff1b8"}" />

      <!-- Spread Sky Clouds -->
      <g class="anim-cloud-slow" opacity="${isNight ? "0.42" : "0.86"}">
        <path d="M140 72c0-16 14-29 32-29 6-14 20-23 37-23 21 0 38 15 41 34 15 1 26 12 26 26 0 15-13 26-30 26H170c-17 0-30-15-30-34z" fill="#ffffff" />
      </g>
      <g class="anim-cloud-mid" opacity="${isNight ? "0.35" : "0.72"}">
        <path d="M560 54c0-13 11-23 26-23 5-11 16-19 30-19 17 0 31 12 33 28 12 1 21 10 21 21 0 12-10 21-24 21H584c-13 0-24-12-24-28z" fill="#ffffff" />
      </g>

      <!-- Drifting Cloud That Covers Moon & Raises Darkness -->
      <g class="anim-moon-cloud" opacity="${isNight ? "0.92" : "0.52"}">
        <path d="M885 68c0-19 17-34 38-34 7-17 24-28 45-28 25 0 46 18 50 41 19 2 32 15 32 32 0 18-16 32-37 32H922c-21 0-37-18-37-43z" fill="${isNight ? "#334763" : "#f4f8fb"}" />
      </g>
      <rect class="night-eclipse-veil" x="0" y="0" width="1200" height="186" />

      <g class="anim-balloon" opacity="${isNight ? "0.65" : "1"}">
        <path d="M0 0c-16 0-26 12-26 26 0 12 10 24 18 33h16c8-9 18-21 18-33C26 12 16 0 0 0z" fill="#d97b6c" />
        <rect x="-7" y="66" width="14" height="9" rx="2" fill="#5c3d2e" />
      </g>

      <path d="M0 155 Q310 105 640 145 T1200 132 L1200 250 L0 250 Z" fill="${isNight ? "#4b6961" : "#a9c9ad"}" />
      <path d="M0 176 Q420 142 820 170 T1200 162 L1200 250 L0 250 Z" fill="${isNight ? "#32524c" : "#77a784"}" />

      <!-- Flowing River + Moon Reflections + Fish Ripples -->
      <rect x="0" y="186" width="1200" height="64" fill="url(#riverGrad)" />
      <g class="river-wave-primary" opacity="0.34">
        <path d="M0 202 Q90 196 180 202 T360 202 T540 202 T720 202 T900 202 T1080 202 T1260 202 T1440 202" fill="none" stroke="#e9f7fc" stroke-width="3" />
      </g>
      <g class="river-wave-secondary" opacity="0.24">
        <path d="M0 222 Q110 216 220 222 T440 222 T660 222 T880 222 T1100 222 T1320 222 T1540 222" fill="none" stroke="#d5eef7" stroke-width="2.5" />
      </g>

      <g class="moon-reflection-band">
        <rect x="935" y="194" width="150" height="5" rx="2.5" fill="#fff4c4" />
        <rect x="955" y="207" width="112" height="4" rx="2" fill="#fce79c" />
        <rect x="972" y="220" width="76" height="3.5" rx="2" fill="#f5d87e" />
      </g>

      <ellipse class="fish-ripple-a" cx="0" cy="0" rx="28" ry="6" fill="none" stroke="#e7f9ff" stroke-width="2.2" />
      <ellipse class="fish-ripple-b" cx="0" cy="0" rx="24" ry="5" fill="none" stroke="#dff6ff" stroke-width="2" />

      <g class="fish-leaper-a">
        <path d="M-16 0 Q0 -9 16 0 Q0 9 -16 0 Z" fill="#f8d8a8" />
        <polygon points="-15,0 -25,-7 -22,0 -25,7" fill="#e8b878" />
      </g>
      <g class="fish-leaper-b">
        <path d="M-14 0 Q0 -8 14 0 Q0 8 -14 0 Z" fill="#d9f2ff" />
        <polygon points="-13,0 -22,-6 -19,0 -22,6" fill="#9fd0ea" />
      </g>

      <!-- Wind-Swaying Trees -->
      <g class="anim-tree-a">
        <rect x="92" y="148" width="8" height="44" fill="#5c3d2e" />
        <circle cx="96" cy="134" r="24" fill="#f4b4c4" />
        <circle cx="78" cy="142" r="16" fill="#fad3dc" />
        <circle cx="114" cy="142" r="17" fill="#eb9bb0" />
      </g>
      <g class="anim-tree-b">
        <rect x="1095" y="150" width="8" height="42" fill="#5c3d2e" />
        <circle cx="1099" cy="136" r="22" fill="#4e8a70" />
        <circle cx="1082" cy="144" r="15" fill="#639f84" />
      </g>
    </svg>
    <div class="petals-layer" data-petals></div>
    <div class="nature-banner-hud">
      <span class="nature-pill">Sanctuary Sky: ${phase.toUpperCase()}</span>
      <span class="nature-pill" data-banner-target>Target: RRB PO</span>
    </div>
  `;

  const petalsEl = host.querySelector("[data-petals]");
  if (petalsEl) buildPetals(petalsEl, 16);
}

export function syncBannerTarget(examCode, containerId = "slot-nature-banner") {
  const host = document.getElementById(containerId);
  const pill = host?.querySelector("[data-banner-target]");
  if (pill) {
    pill.textContent = `Target: ${String(examCode || "RRB_PO").replaceAll("_", " ")}`;
  }
}
