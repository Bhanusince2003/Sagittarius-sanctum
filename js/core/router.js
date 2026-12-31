export function createRouter({ onRouteChange } = {}) {
  let currentRoute = "home";

  function navigate(route) {
    const panels = document.querySelectorAll(".route-panel");
    const targetPanel = document.getElementById(`route-${route}`);
    if (!targetPanel) return;

    currentRoute = route;
    panels.forEach((p) => p.classList.toggle("is-active", p.id === `route-${route}`));

    document.querySelectorAll(".rail-item[data-route], .rail-profile[data-route]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.route === route);
    });

    if (typeof onRouteChange === "function") {
      onRouteChange(route);
    }
  }

  function bindRail() {
    document.querySelectorAll("[data-route]").forEach((el) => {
      el.addEventListener("click", () => navigate(el.dataset.route));
    });
  }

  return {
    navigate,
    bindRail,
    getCurrent: () => currentRoute
  };
}
