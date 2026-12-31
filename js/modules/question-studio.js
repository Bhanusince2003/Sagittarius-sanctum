import { dbStore } from "../core/storage.js";
import { flattenPackQuestions } from "../core/adaptive-engine.js";

async function loadAllQuestionsSafe() {
  for (const name of ["getAllQuestions", "listQuestions", "readAllQuestions"]) {
    const fn = dbStore?.[name];
    if (typeof fn === "function") {
      try {
        const rows = await fn.call(dbStore);
        if (Array.isArray(rows)) return rows;
      } catch {}
    }
  }
  return [];
}

async function upsertSafe(items) {
  for (const name of ["upsertQuestions", "putQuestions", "saveQuestions"]) {
    const fn = dbStore?.[name];
    if (typeof fn === "function") {
      await fn.call(dbStore, items);
      return true;
    }
  }
  return false;
}

async function deleteSafe(id) {
  for (const name of ["deleteQuestion", "removeQuestion"]) {
    const fn = dbStore?.[name];
    if (typeof fn === "function") {
      await fn.call(dbStore, id);
      return true;
    }
  }
  return false;
}

export async function renderQuestionStudio({ containerId = "route-studio", onChanged, toast } = {}) {
  const host = document.getElementById(containerId);
  if (!host) return;

  const list = await loadAllQuestionsSafe();
  let editingId = null;

  host.innerHTML = `
    <div class="m8-card">
      <div class="m8-head">
        <h2>Admin Question Studio &amp; JSON Importer</h2>
        <div class="m8-filters">
          <button type="button" class="btn btn-secondary" id="studio-export-btn">Export JSON (${list.length})</button>
        </div>
      </div>

      <div class="studio-grid">
        <form class="studio-form" id="studio-form">
          <select id="studio-section">
            <option value="reasoning">reasoning</option>
            <option value="quant">quant</option>
            <option value="english">english</option>
            <option value="general_awareness">general_awareness</option>
            <option value="comprehension">comprehension</option>
            <option value="computer">computer</option>
          </select>
          <input id="studio-topic" type="text" placeholder="Topic (e.g. Monetary Policy, Puzzles)" required />
          <textarea id="studio-passage" rows="2" placeholder="Optional left-page passage / DI context"></textarea>
          <textarea id="studio-question" rows="3" placeholder="Question text" required></textarea>
          <input id="studio-opt-0" type="text" placeholder="Option A" required />
          <input id="studio-opt-1" type="text" placeholder="Option B" required />
          <input id="studio-opt-2" type="text" placeholder="Option C" required />
          <input id="studio-opt-3" type="text" placeholder="Option D" required />
          <select id="studio-answer">
            <option value="0">Correct: A</option>
            <option value="1">Correct: B</option>
            <option value="2">Correct: C</option>
            <option value="3">Correct: D</option>
          </select>
          <input id="studio-exp" type="text" placeholder="Explanation" />
          <div class="m8-filters">
            <button type="submit" class="btn btn-primary" id="studio-save-btn">Save Question</button>
            <button type="button" class="btn btn-secondary" id="studio-clear-btn">Clear</button>
          </div>

          <hr />
          <label class="m8-chip">Bulk JSON Import (Pack or Array)</label>
          <textarea id="studio-json-input" rows="4" placeholder='[{"section":"quant","topic":"SI/CI","question":"...","options":["1","2","3","4"],"answer":0}]'></textarea>
          <button type="button" class="btn btn-secondary" id="studio-import-btn">Import JSON into IndexedDB</button>
        </form>

        <div class="studio-list" id="studio-list">
          ${list
            .slice(-40)
            .reverse()
            .map(
              (q) => `
                <div class="studio-row" data-id="${q.id}">
                  <div>
                    <strong>[${q.section}] ${q.topic || "General"}</strong>
                    <p style="margin:4px 0 0;font-size:12.5px;">${q.question}</p>
                  </div>
                  <div class="studio-row-actions">
                    <button type="button" class="btn btn-secondary" data-edit="${q.id}">Edit</button>
                    <button type="button" class="btn btn-secondary" data-del="${q.id}">Del</button>
                  </div>
                </div>
              `
            )
            .join("") || `<p class="hint">No questions stored yet.</p>`}
        </div>
      </div>
    </div>
  `;

  const form = host.querySelector("#studio-form");
  const setForm = (q) => {
    editingId = q?.id || null;
    host.querySelector("#studio-section").value = q?.section || "reasoning";
    host.querySelector("#studio-topic").value = q?.topic || "";
    host.querySelector("#studio-passage").value = q?.passage || "";
    host.querySelector("#studio-question").value = q?.question || "";
    host.querySelector("#studio-opt-0").value = q?.options?.[0] || "";
    host.querySelector("#studio-opt-1").value = q?.options?.[1] || "";
    host.querySelector("#studio-opt-2").value = q?.options?.[2] || "";
    host.querySelector("#studio-opt-3").value = q?.options?.[3] || "";
    host.querySelector("#studio-answer").value = String(q?.answer ?? 0);
    host.querySelector("#studio-exp").value = q?.explanation || "";
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const record = {
      id: editingId || `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pack_id: "studio_manual",
      section: host.querySelector("#studio-section").value,
      topic: host.querySelector("#studio-topic").value.trim(),
      passage: host.querySelector("#studio-passage").value.trim(),
      question: host.querySelector("#studio-question").value.trim(),
      options: [0, 1, 2, 3].map((i) => host.querySelector(`#studio-opt-${i}`).value.trim()),
      answer: Number(host.querySelector("#studio-answer").value),
      explanation: host.querySelector("#studio-exp").value.trim(),
      target_sec: 60
    };
    await upsertSafe([record]);
    toast?.(editingId ? "Question updated" : "Question added");
    editingId = null;
    await renderQuestionStudio({ containerId, onChanged, toast });
    onChanged?.();
  });

  host.querySelector("#studio-clear-btn")?.addEventListener("click", () => setForm(null));

  host.querySelector("#studio-import-btn")?.addEventListener("click", async () => {
    const raw = host.querySelector("#studio-json-input").value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const flat = Array.isArray(parsed) ? parsed : flattenPackQuestions(parsed);
      const normalized = flat.map((q, i) => ({
        id: q.id || `imp-${Date.now()}-${i}`,
        pack_id: q.pack_id || parsed.pack_id || "studio_import",
        section: q.section || parsed.section || "reasoning",
        topic: q.topic || "Imported",
        passage: q.passage || "",
        question: q.question,
        options: q.options || [],
        answer: Number(q.answer ?? 0),
        explanation: q.explanation || "",
        target_sec: Number(q.target_sec || 60)
      }));
      await upsertSafe(normalized);
      toast?.(`Imported ${normalized.length} questions`);
      await renderQuestionStudio({ containerId, onChanged, toast });
      onChanged?.();
    } catch {
      toast?.("Invalid JSON format");
    }
  });

  host.querySelector("#studio-export-btn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sanctum-questions.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  host.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const row = list.find((x) => String(x.id) === String(btn.dataset.edit));
      if (row) setForm(row);
    });
  });

  host.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteSafe(btn.dataset.del);
      toast?.("Question deleted");
      await renderQuestionStudio({ containerId, onChanged, toast });
      onChanged?.();
    });
  });
}
