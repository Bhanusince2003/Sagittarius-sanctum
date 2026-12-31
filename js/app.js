import { prefsStore, dbStore } from "./core/storage.js";
import { createRouter } from "./core/router.js";
import { bindAuthAndProfile, canManageQuestions, syncProfileUi } from "./modules/auth-profile.js";
import { mountNatureBanner, syncBannerTarget } from "./animations/banner-controller.js";
import { renderExamBookshelf } from "./modules/exam-racks.js";
import { createBookFlipController } from "./modules/book-flip-controller.js";
import { renderProgressTree } from "./modules/progress-tree.js";
import { renderDailyGk } from "./modules/daily-gk.js";
import { renderBreatheReset } from "./modules/breathe-reset.js";
import { createInterviewBoard } from "./modules/interview-board.js";
import { renderQuestionStudio } from "./modules/question-studio.js";

let prefs = prefsStore.load();
let appManifest = { question_packs: [], gk_batches: [] };
let bannerMounted = false;
let module8Mounted = false;
let interviewBoard = null;
let interviewMounted = false;

const ROUTE_PEEK_META = {
  home: {
    title: "Dashboard",
    desc: "Nature banner, bookshelf rack, and role progress overview.",
    items: ["Living Banner", "Bookshelf Rack", "Role Tree"]
  },
  bookshelf: {
    title: "Bookshelf",
    desc: "Exam-specific books & 3D page-turn practice sets.",
    items: ["RRB / SBI / IBPS", "RBI / NABARD / SEBI", "SSC & UPSC"]
  },
  gk: {
    title: "Daily GK & Static",
    desc: "Sector-tagged current affairs with linked static facts.",
    items: ["Banking Tags", "SSC Tags", "UPSC Tags"]
  },
  progress: {
    title: "Progress Tree",
    desc: "Bottom-to-top BANKER / SSC / UPSC fill & day blocks.",
    items: ["Vertical Fill", "12-Week Blocks", "Streak XP"]
  },
  breathe: {
    title: "Breathe Reset",
    desc: "1-minute calm focus timer between sections.",
    items: ["Inhale / Exhale", "60s Timer", "Section Reset"]
  },
  interview: {
    title: "Interview Board",
    desc: "CA + static questions, webcam gaze/posture cues & coach.",
    items: ["Webcam Cues", "Follow-up Qs", "Rubric Score"]
  },
  studio: {
    title: "Studio & JSON",
    desc: "Admin only: add, edit, delete, or import question JSON.",
    items: ["Bulk JSON", "Manual Add", "Delete / Edit"]
  },
  profile: {
    title: "Profile & Target",
    desc: "Photo upload, display name, and daily target minutes.",
    items: ["Avatar Upload", "Target Exam", "Daily Goal"]
  }
};

function renderPeekHtml(route) {
  const meta = ROUTE_PEEK_META[route];
  if (!meta) return "";
  const isActive = router.getCurrent() === route;
  const chips = meta.items.map((x) => `<span class="peek-chip">${x}</span>`).join("");
  return `
    <div class="peek-head">
      <h4>${meta.title}</h4>
      <span class="peek-badge">${isActive ? "Active Page" : "Click to Open"}</span>
    </div>
    <p>${meta.desc}</p>
    <div class="peek-chips">${chips}</div>
  `;
}

function toast(msg) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h < 5) return "Late night focus";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
}

function renderGreeting() {
  const name = prefs.user?.name || "Bhanu";
  const exam = prefs.selectedExam || "RRB_PO";
  const titleEl = document.getElementById("greeting-title");
  const subEl = document.getElementById("greeting-subtitle");
  if (titleEl) titleEl.textContent = `${getTimeGreeting()}, ${name}`;
  if (subEl) subEl.textContent = `Target: ${exam.replaceAll("_", " ")} • Daily goal: ${prefs.dailyTargetMinutes}m`;
}

function updatePrefs(updater) {
  prefs = updater(prefs);
  prefsStore.save(prefs);
  syncProfileUi(prefs);
  renderGreeting();
}

function refreshBookshelf() {
  renderExamBookshelf({
    examCode: prefs.selectedExam,
    manifest: appManifest,
    onSelectBook: (payload) => {
      bookFlip.open({ ...payload, manifest: appManifest });
    }
  });
}

function refreshProgressTree() {
  renderProgressTree({ examCode: prefs.selectedExam });
}

function refreshStudio() {
  if (!canManageQuestions(prefs)) return;
  renderQuestionStudio({
    containerId: "route-studio",
    onChanged: () => {
      refreshBookshelf();
      refreshProgressTree();
    },
    toast
  });
}

const bookFlip = createBookFlipController({
  onSessionUpdated: () => {
    refreshBookshelf();
    refreshProgressTree();
  },
  toast
});

function refreshDailyGk() {
  renderDailyGk({
    manifest: appManifest,
    containerId: "route-gk",
    onStartQuiz: (quizQuestions, batchDate) => {
      if (!quizQuestions?.length) {
        toast("No GK quiz questions available yet");
        return;
      }
      bookFlip.open({
        examCode: prefs.selectedExam,
        section: "general_awareness",
        title: `Daily GK Quiz • ${batchDate}`,
        questions: quizQuestions,
        manifest: appManifest
      });
    }
  });
}

async function buildInterviewTopics() {
  const topics = [];
  const latestPath = appManifest?.gk_latest || appManifest?.gk_batches?.[0]?.path;
  if (latestPath) {
    try {
      const res = await fetch(latestPath);
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json) ? json : json.items || [];
        for (const row of items.slice(0, 4)) {
          if (row?.headline) {
            topics.push(`Discuss today's ${row.sector || "GK"} brief: "${row.headline}" — what is the core static rule and impact?`);
          }
        }
      }
    } catch {}
  }
  return topics;
}

async function mountInterviewRoute(force = false) {
  if (interviewMounted && !force) return;
  interviewBoard = createInterviewBoard({
    containerId: "route-interview",
    examCode: prefs.selectedExam || "RRB_PO",
    toast
  });
  const topics = await buildInterviewTopics();
  interviewBoard.mount(topics);
  interviewMounted = true;
}

const router = createRouter({
  onRouteChange(route) {
    if (route !== "interview") {
      interviewBoard?.stopCamera();
    } else {
      mountInterviewRoute(false);
    }

    if (route === "studio") {
      if (!canManageQuestions(prefs)) {
        router.navigate("home");
        return;
      }
      refreshStudio();
    }
  }
});

function showShell() {
  document.getElementById("auth-view")?.classList.add("is-hidden");
  document.getElementById("app-shell")?.classList.remove("is-hidden");
  const picker = document.getElementById("exam-picker");
  if (picker) picker.value = prefs.selectedExam || "RRB_PO";
  syncProfileUi(prefs);
  renderGreeting();

  if (!bannerMounted) {
    mountNatureBanner();
    bannerMounted = true;
  }
  syncBannerTarget(prefs.selectedExam);
  refreshBookshelf();
  refreshProgressTree();

  if (!module8Mounted) {
    refreshDailyGk();
    renderBreatheReset({ containerId: "route-breathe" });
    module8Mounted = true;
  }
  if (canManageQuestions(prefs)) {
    refreshStudio();
  }

  router.navigate("home");
}

function showAuth() {
  interviewBoard?.stopCamera();
  document.getElementById("app-shell")?.classList.add("is-hidden");
  document.getElementById("auth-view")?.classList.remove("is-hidden");
}

function bindSidebarHoverPeek() {
  const rail = document.getElementById("rail");
  if (!rail) return;

  let peek = document.getElementById("rail-peek-window");
  if (!peek) {
    peek = document.createElement("div");
    peek.id = "rail-peek-window";
    peek.className = "rail-peek-window is-hidden";
    document.body.appendChild(peek);
  }

  let hideTimer = null;
  const scheduleHide = () => {
    hideTimer = setTimeout(() => peek.classList.add("is-hidden"), 90);
  };

  rail.querySelectorAll("[data-route]").forEach((el) => {
    const show = () => {
      clearTimeout(hideTimer);
      const route = el.dataset.route;
      if (route === "studio" && !canManageQuestions(prefs)) return;
      const html = renderPeekHtml(route);
      if (!html) return;
      const rect = el.getBoundingClientRect();
      peek.innerHTML = html;
      peek.style.top = `${Math.min(window.innerHeight - 150, Math.max(16, rect.top))}px`;
      peek.classList.remove("is-hidden");
    };

    el.addEventListener("mouseenter", show);
    el.addEventListener("mouseleave", scheduleHide);
    el.addEventListener("click", () => peek.classList.add("is-hidden"));
  });

  rail.addEventListener("mouseleave", scheduleHide);
}

async function boot() {
  router.bindRail();
  bindSidebarHoverPeek();
  bindAuthAndProfile({
    getPrefs: () => prefs,
    updatePrefs,
    onAuthSuccess: showShell,
    onLogout: showAuth,
    toast
  });

  document.getElementById("exam-picker")?.addEventListener("change", (e) => {
    updatePrefs((p) => ({ ...p, selectedExam: e.target.value }));
    syncBannerTarget(e.target.value);
    refreshBookshelf();
    refreshProgressTree();
    if (interviewMounted) {
      mountInterviewRoute(true);
    }
    toast(`Target switched to ${e.target.value.replaceAll("_", " ")}`);
  });

  try {
    const manifestRes = await fetch("manifest.json");
    if (manifestRes.ok) {
      appManifest = await manifestRes.json();
    }

    const counts = await dbStore.getQuestionCountsBySection();
    if (Object.keys(counts).length === 0) {
      const firstPack = appManifest.question_packs?.[0];
      if (firstPack?.path) {
        const packRes = await fetch(firstPack.path);
        if (packRes.ok) {
          const packJson = await packRes.json();
          const { flattenPackQuestions } = await import("./core/adaptive-engine.js");
          const flat = flattenPackQuestions(packJson);
          await dbStore.upsertQuestions(flat);
        }
      }
    }
  } catch (err) {
    console.warn("Initial pack seed skipped:", err);
  }

  if (prefs.user) {
    showShell();
  } else {
    showAuth();
  }
}

boot();
