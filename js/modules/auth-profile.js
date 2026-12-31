export const DEFAULT_AVATAR_SVG =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="20" fill="#2d5a47"/><circle cx="40" cy="31" r="14" fill="#e6f2ec"/><path d="M16 69c3-14 14-21 24-21s21 7 24 21" fill="#e6f2ec"/></svg>'
  );

const ADMIN_EMAIL = "sagittarius_2003@sanctum";
const ADMIN_PASS = "281Nu@#//3";

export function roleLabel(role) {
  return role === "super_admin" ? "Admin" : "User";
}

export function canManageQuestions(prefs) {
  return prefs.user?.role === "super_admin";
}

export function applyRbacVisibility(prefs) {
  const isAdmin = canManageQuestions(prefs);
  const studioNav = document.getElementById("nav-studio");
  if (studioNav) {
    studioNav.classList.toggle("is-hidden", !isAdmin);
  }
}

export function syncProfileUi(prefs) {
  const user = prefs.user;
  if (!user) return;
  const avatar = user.avatarDataUrl || DEFAULT_AVATAR_SVG;

  const railAvatar = document.getElementById("rail-avatar");
  const railName = document.getElementById("rail-user-name");
  const railRole = document.getElementById("rail-user-role");
  const preview = document.getElementById("profile-avatar-preview");
  const nameInput = document.getElementById("profile-name-input");
  const targetInput = document.getElementById("profile-target-input");

  if (railAvatar) railAvatar.src = avatar;
  if (railName) railName.textContent = user.name || "User";
  if (railRole) railRole.textContent = roleLabel(user.role);
  if (preview) preview.src = avatar;
  if (nameInput) nameInput.value = user.name || "";
  if (targetInput) targetInput.value = prefs.dailyTargetMinutes || 90;

  applyRbacVisibility(prefs);
}

function resolveRole(email, password) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (normalizedEmail === ADMIN_EMAIL.toLowerCase() && password === ADMIN_PASS) {
    return "super_admin";
  }
  return "student";
}

export function bindAuthAndProfile({ getPrefs, updatePrefs, onAuthSuccess, onLogout, toast }) {
  let mode = "login";

  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      mode = tab.dataset.mode;
      document.querySelectorAll(".auth-tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      document.getElementById("signup-name-group")?.classList.toggle("is-hidden", mode !== "signup");
    });
  });

  document.getElementById("auth-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("auth-email")?.value.trim() || "";
    const password = document.getElementById("auth-password")?.value || "";
    const typedName = document.getElementById("auth-name")?.value.trim();
    const role = resolveRole(email, password);
    const prev = getPrefs();

    const defaultName = role === "super_admin" ? "Sagittarius Admin" : email.split("@")[0] || "User";
    const user = {
      name: typedName || (prev.user?.email === email ? prev.user?.name : "") || defaultName,
      email,
      role,
      avatarDataUrl: prev.user?.avatarDataUrl || DEFAULT_AVATAR_SVG
    };

    updatePrefs((p) => ({ ...p, user }));
    toast(role === "super_admin" ? "Admin access unlocked" : "Signed in as User");
    onAuthSuccess();
  });

  document.getElementById("logout-btn")?.addEventListener("click", () => {
    updatePrefs((p) => ({ ...p, user: null }));
    onLogout();
  });

  document.getElementById("avatar-input")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      updatePrefs((p) => ({
        ...p,
        user: { ...(p.user || {}), avatarDataUrl: dataUrl }
      }));
      syncProfileUi(getPrefs());
      toast("Profile photo updated");
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("save-profile-btn")?.addEventListener("click", () => {
    const name = document.getElementById("profile-name-input")?.value.trim() || "User";
    const mins = Math.max(15, Math.min(480, Number(document.getElementById("profile-target-input")?.value || 90)));
    updatePrefs((p) => ({
      ...p,
      dailyTargetMinutes: mins,
      user: { ...(p.user || {}), name }
    }));
    syncProfileUi(getPrefs());
    toast("Profile saved");
  });
}
