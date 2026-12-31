import fs from 'node:fs';
import path from 'node:path';

const root = '';

const files = [
  'index.html',
  'manifest.json',

  // Styles
  'styles/tokens.css',
  'styles/layout.css',
  'styles/animations/sky-and-sun.css',
  'styles/animations/trees-and-petals.css',
  'styles/animations/river-reflections.css',
  'styles/animations/bookshelf-physics.css',
  'styles/animations/book-flip-3d.css',
  'styles/animations/progress-tree.css',
  'styles/animations/breathe-orb.css',

  // JS Core
  'js/core/router.js',
  'js/core/storage.js',
  'js/core/adaptive-engine.js',

  // JS Animations
  'js/animations/banner-controller.js',
  'js/animations/book-flip-controller.js',
  'js/animations/tree-meter-controller.js',

  // JS Modules
  'js/modules/auth-profile.js',
  'js/modules/exam-racks.js',
  'js/modules/book-test-engine.js',
  'js/modules/gk-static-linker.js',
  'js/modules/question-authoring.js',
  'js/app.js',

  // Data
  'data/questions/banking/rrb-po-mains-reasoning-001.json',
  'data/questions/regulatory/rbi-nabard-sebi-001.json',
  'data/questions/ssc/cgl-tier1-quant-001.json',
  'data/questions/upsc/csat-comprehension-001.json',
  'data/gk/2026-12-29.json',

  // Tools
  'tools/validate-pack.mjs',
];

for (const file of files) {
  const fullPath = path.join(root, file);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  if (!fs.existsSync(fullPath)) {
    // Initialize JSON files with valid empty JSON so parsers don't error out
    const content = file.endsWith('.json') ? '{}\n' : '';
    fs.writeFileSync(fullPath, content, 'utf8');
  }
}

console.log(`Created ${root}/ with ${files.length} files.`);