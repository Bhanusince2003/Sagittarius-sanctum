const DB_NAME = "sanctum_prep_db";
const DB_VERSION = 1;
const LS_PREFIX = "sanctum_v1_";

const DEFAULT_PREFS = {
  user: null, // { name, email, role: 'super_admin' | 'team' | 'student', avatarDataUrl }
  selectedExam: "RRB_PO",
  dailyTargetMinutes: 90,
  streakDays: 1,
  lastActiveDate: null,
  xp: 0,
  activityLog: {}, // { "2026-12-29": { minutes, questions, correct } }
  featureFlags: {
    natureBanner: true,
    riverReflections: true,
    bookshelf: true,
    progressTree: true,
    dailyGk: true,
    breatheOrb: true,
    questionAuthoring: true
  }
};

function lsKey(key) {
  return `${LS_PREFIX}${key}`;
}

export const prefsStore = {
  load() {
    try {
      const raw = localStorage.getItem(lsKey("prefs"));
      if (!raw) return structuredClone(DEFAULT_PREFS);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_PREFS),
        ...parsed,
        featureFlags: {
          ...DEFAULT_PREFS.featureFlags,
          ...(parsed.featureFlags || {})
        }
      };
    } catch {
      return structuredClone(DEFAULT_PREFS);
    }
  },
  save(prefs) {
    localStorage.setItem(lsKey("prefs"), JSON.stringify(prefs));
  },
  reset() {
    localStorage.removeItem(lsKey("prefs"));
    return structuredClone(DEFAULT_PREFS);
  }
};

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("questions")) {
        const qStore = db.createObjectStore("questions", { keyPath: "id" });
        qStore.createIndex("by_pack", "pack_id", { unique: false });
        qStore.createIndex("by_section", "section", { unique: false });
        qStore.createIndex("by_topic", "topic", { unique: false });
      }
      if (!db.objectStoreNames.contains("topic_stats")) {
        db.createObjectStore("topic_stats", { keyPath: "topic" });
      }
      if (!db.objectStoreNames.contains("bookmarks")) {
        db.createObjectStore("bookmarks", { keyPath: "question_id" });
      }
      if (!db.objectStoreNames.contains("imported_packs")) {
        db.createObjectStore("imported_packs", { keyPath: "pack_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqDone(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const dbStore = {
  async upsertQuestions(questions) {
    if (!Array.isArray(questions) || questions.length === 0) return 0;
    const db = await openDB();
    const tx = db.transaction("questions", "readwrite");
    const store = tx.objectStore("questions");
    for (const q of questions) {
      if (!q || !q.id) continue;
      store.put(q);
    }
    await txDone(tx);
    return questions.length;
  },

  async getQuestionsByPack(packId) {
    const db = await openDB();
    const tx = db.transaction("questions", "readonly");
    const idx = tx.objectStore("questions").index("by_pack");
    return reqDone(idx.getAll(packId));
  },

  async getQuestionCountsBySection() {
    const db = await openDB();
    const tx = db.transaction("questions", "readonly");
    const all = await reqDone(tx.objectStore("questions").getAll());
    const counts = {};
    for (const q of all) {
      const sec = q.section || "general";
      counts[sec] = (counts[sec] || 0) + 1;
    }
    return counts;
  },

  async recordPackImported(packMeta) {
    const db = await openDB();
    const tx = db.transaction("imported_packs", "readwrite");
    tx.objectStore("imported_packs").put({
      ...packMeta,
      imported_at: new Date().toISOString()
    });
    await txDone(tx);
  },

  async getImportedPacks() {
    const db = await openDB();
    const tx = db.transaction("imported_packs", "readonly");
    return reqDone(tx.objectStore("imported_packs").getAll());
  },

  async getAllTopicStats() {
    const db = await openDB();
    const tx = db.transaction("topic_stats", "readonly");
    return reqDone(tx.objectStore("topic_stats").getAll());
  },

  async setBookmark(questionId, bookmarked = true) {
    const db = await openDB();
    const tx = db.transaction("bookmarks", "readwrite");
    const store = tx.objectStore("bookmarks");
    if (bookmarked) {
      store.put({ question_id: questionId, saved_at: Date.now() });
    } else {
      store.delete(questionId);
    }
    await txDone(tx);
  },

  async getBookmarkIds() {
    const db = await openDB();
    const tx = db.transaction("bookmarks", "readonly");
    const rows = await reqDone(tx.objectStore("bookmarks").getAll());
    return new Set(rows.map((r) => r.question_id));
  }
};
