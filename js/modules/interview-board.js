import { evaluateInterviewRound } from "./interview-coach-api.js";

export function createInterviewBoard({ containerId = "route-interview", examCode = "RRB_PO", toast } = {}) {
  let stream = null;
  let cueTimer = null;
  let faceDetector = null;
  let prevFrame = null;
  let metrics = { samples: 0, calmFrames: 0, gazeFrames: 0, smileFrames: 0, startTs: 0 };
  let qIndex = 0;

  const sampleQuestions = [
    "Good evening. Summarize today's key RBI/economy update and how it affects MSMEs.",
    "Static check: Explain the difference between monetary policy tools and fiscal measures in simple terms.",
    "If you disagree with a senior officer's data point during a review, how do you respond?"
  ];

  function initFaceDetector() {
    if ("FaceDetector" in window) {
      try {
        faceDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      } catch {
        faceDetector = null;
      }
    }
  }

  async function analyzeFrame(videoEl, canvasEl) {
    if (!videoEl || videoEl.readyState < 2 || !canvasEl) return null;

    const w = 160;
    const h = 100;
    canvasEl.width = w;
    canvasEl.height = h;
    const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(videoEl, 0, 0, w, h);

    // Lightweight frame-diff motion check for steady posture
    const curr = ctx.getImageData(0, 0, w, h).data;
    let diffSum = 0;
    if (prevFrame && prevFrame.length === curr.length) {
      for (let i = 0; i < curr.length; i += 16) {
        diffSum += Math.abs(curr[i] - prevFrame[i]);
      }
    }
    const avgDiff = prevFrame ? diffSum / (curr.length / 16) : 0;
    prevFrame = new Uint8ClampedArray(curr);
    const steadyPosture = avgDiff < 18;

    let hasFace = true;
    let centeredGaze = steadyPosture;
    let smileDetected = false;

    if (faceDetector) {
      try {
        const faces = await faceDetector.detect(canvasEl);
        if (faces.length > 0) {
          const box = faces[0].boundingBox;
          const cx = (box.x + box.width / 2) / w;
          const cy = (box.y + box.height / 2) / h;
          hasFace = true;
          centeredGaze = cx > 0.28 && cx < 0.72 && cy > 0.18 && cy < 0.78;
          // Basic opener cue: face present & centered with low head jitter
          smileDetected = centeredGaze && steadyPosture && avgDiff > 1.2 && avgDiff < 10;
        } else {
          hasFace = false;
          centeredGaze = false;
        }
      } catch {
        // Fallback to motion stability if FaceDetector throws
      }
    }

    return { hasFace, centeredGaze, steadyPosture, smileDetected };
  }

  async function startCamera(videoEl) {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast?.("Webcam not supported in this browser");
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    videoEl.srcObject = stream;
    prevFrame = null;
    initFaceDetector();
    metrics = { samples: 0, calmFrames: 0, gazeFrames: 0, smileFrames: 0, startTs: Date.now() };
  }

  function stopCamera() {
    if (cueTimer) {
      clearInterval(cueTimer);
      cueTimer = null;
    }
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    prevFrame = null;
  }

  function recordCueSample({ hasFace = true, centeredGaze = true, steadyPosture = true, smileDetected = false } = {}) {
    metrics.samples += 1;
    if (hasFace && steadyPosture) metrics.calmFrames += 1;
    if (hasFace && centeredGaze) metrics.gazeFrames += 1;
    if (smileDetected) metrics.smileFrames += 1;
  }

  function getCueMetrics() {
    const total = Math.max(1, metrics.samples);
    return {
      samples: metrics.samples,
      calmPct: Math.round((metrics.calmFrames / total) * 100),
      gazePct: Math.round((metrics.gazeFrames / total) * 100),
      smileDetected: metrics.smileFrames > 0
    };
  }

  function mount(topics = []) {
    const host = document.getElementById(containerId);
    if (!host) return;

    stopCamera();
    const bank = topics.length ? topics : sampleQuestions;
    qIndex = 0;

    host.innerHTML = `
      <div class="m8-card">
        <div class="m8-head">
          <h2>Interview Board (CA + Static + Posture)</h2>
          <span class="m8-chip" id="iv-live-status">Camera off • Local metrics</span>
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
            <div id="iv-debrief" class="gk-static-box" style="margin-top:12px;">Round complete ayyaka score, gaze, posture &amp; cross-question ikkada vastayi.</div>
          </div>
          <div>
            <video id="iv-video" autoplay playsinline muted style="width:100%;border-radius:12px;background:#111;aspect-ratio:16/10;"></video>
            <canvas id="iv-canvas" style="display:none;"></canvas>
          </div>
        </div>
      </div>
    `;

    const video = host.querySelector("#iv-video");
    const canvas = host.querySelector("#iv-canvas");
    const statusEl = host.querySelector("#iv-live-status");
    const qEl = host.querySelector("#iv-question");
    const debriefEl = host.querySelector("#iv-debrief");

    host.querySelector("#iv-cam-btn").addEventListener("click", async () => {
      try {
        await startCamera(video);
        statusEl.textContent = faceDetector
          ? "Live • Face & posture cues active"
          : "Live • Motion posture cues active";
        toast?.("Camera active — local cue tracking started");

        if (cueTimer) clearInterval(cueTimer);
        cueTimer = setInterval(async () => {
          if (!stream) return;
          const sample = await analyzeFrame(video, canvas);
          if (sample) recordCueSample(sample);
        }, 1200);
      } catch {
        toast?.("Camera permission denied or unavailable");
      }
    });

    host.querySelector("#iv-next-btn").addEventListener("click", () => {
      qIndex = (qIndex + 1) % bank.length;
      qEl.innerHTML = `<strong>Q${qIndex + 1}:</strong> ${bank[qIndex]}`;
    });

    host.querySelector("#iv-finish-btn").addEventListener("click", async () => {
      const notes = host.querySelector("#iv-notes").value;
      const cueMetrics = getCueMetrics();
      stopCamera();
      statusEl.textContent = "Round ended • Local metrics";

      const question = bank[qIndex];
      const coach = await evaluateInterviewRound({
        examCode,
        topic: "Current Affairs & Static",
        question,
        answerText: notes,
        cueMetrics
      });

      debriefEl.innerHTML = `
        <strong>Score: ${coach.score}/10</strong> • Gaze ${cueMetrics.gazePct}% • Composure ${cueMetrics.calmPct}%<br/>
        • <strong>Opener:</strong> ${coach.openerFeedback}<br/>
        • <strong>Content:</strong> ${coach.contentFeedback}<br/>
        • <strong>Follow-up:</strong> ${coach.nextFollowUp}
      `;
    });
  }

  return { mount, stopCamera };
}
