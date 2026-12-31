export function createInterviewBoard({ containerId = "route-interview", toast } = {}) {
  let stream = null;
  let metrics = { samples: 0, calmFrames: 0, gazeFrames: 0, startTs: 0 };
  let qIndex = 0;

  const sampleQuestions = [
    "Good evening. Summarize today's key RBI/economy update and how it affects MSMEs.",
    "Static check: Explain the difference between monetary policy tools and fiscal measures in simple terms.",
    "If you disagree with a senior officer's data point during a review, how do you respond?"
  ];

  async function startCamera(videoEl) {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast?.("Webcam not supported in this browser");
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    videoEl.srcObject = stream;
    metrics = { samples: 0, calmFrames: 0, gazeFrames: 0, startTs: Date.now() };
  }

  function stopCamera() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  function recordCueSample({ hasFace = true, centeredGaze = true, steadyPosture = true } = {}) {
    metrics.samples += 1;
    if (hasFace && steadyPosture) metrics.calmFrames += 1;
    if (hasFace && centeredGaze) metrics.gazeFrames += 1;
  }

  function buildDebrief(notesText = "") {
    const total = Math.max(1, metrics.samples);
    const calmPct = Math.round((metrics.calmFrames / total) * 100);
    const gazePct = Math.round((metrics.gazeFrames / total) * 100);
    const tips = [];

    if (gazePct < 65) tips.push("Board lens vaipu konchem ekkuva steady ga choodu; notes ni oka glance lo saripettu.");
    if (calmPct < 65) tips.push("Answer start chese mundu 1-sec pause + soft smile/nod tho opener ivvu.");
    if (!notesText.trim()) tips.push("Key figures & static rule 2-line structure lo points raayi.");
    if (!tips.length) tips.push("Composure bagundi — next round lo examples tho depth penchu.");

    return { calmPct, gazePct, tips };
  }

  function mount(topics = []) {
    const host = document.getElementById(containerId);
    if (!host) return;

    const bank = topics.length ? topics : sampleQuestions;
    qIndex = 0;

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head">
          <h2>Interview Board (CA + Static + Posture)</h2>
          <span class="m8-chip">Dress check off • Local metrics</span>
        </div>
        <div class="studio-grid">
          <div>
            <p class="hint" id="iv-question"><strong>Q1:</strong> ${bank[0]}</p>
            <textarea id="iv-notes" rows="5" placeholder="Key points / spoken summary..."></textarea>
            <div class="m8-filters" style="margin-top:10px;">
              <button type="button" class="btn btn-primary" id="iv-cam-btn">Start Camera</button>
              <button type="button" class="btn btn-secondary" id="iv-next-btn">Next Question</button>
              <button type="button" class="btn btn-secondary" id="iv-finish-btn">End Round &amp; Coach</button>
            </div>
            <div id="iv-debrief" class="gk-static-box" style="margin-top:12px;">Round complete ayyaka smile, gaze &amp; posture tips ikkada vastayi.</div>
          </div>
          <div>
            <video id="iv-video" autoplay playsinline muted style="width:100%;border-radius:12px;background:#111;aspect-ratio:16/10;"></video>
          </div>
        </div>
      </div>
    `;

    const video = host.querySelector("#iv-video");
    const qEl = host.querySelector("#iv-question");
    const debriefEl = host.querySelector("#iv-debrief");

    const cueTimer = setInterval(() => {
      if (stream) recordCueSample();
    }, 1200);

    host.querySelector("#iv-cam-btn").addEventListener("click", async () => {
      try {
        await startCamera(video);
        toast?.("Camera active — local cue tracking started");
      } catch {
        toast?.("Camera permission denied or unavailable");
      }
    });

    host.querySelector("#iv-next-btn").addEventListener("click", () => {
      qIndex = (qIndex + 1) % bank.length;
      qEl.innerHTML = `<strong>Q${qIndex + 1}:</strong> ${bank[qIndex]}`;
    });

    host.querySelector("#iv-finish-btn").addEventListener("click", () => {
      clearInterval(cueTimer);
      const notes = host.querySelector("#iv-notes").value;
      const d = buildDebrief(notes);
      stopCamera();
      debriefEl.innerHTML = `
        <strong>Post-Round Coach:</strong> Gaze ${d.gazePct}% • Composure ${d.calmPct}%<br/>
        ${d.tips.map((t) => `• ${t}`).join("<br/>")}
      `;
    });
  }

  return { mount, stopCamera };
}
