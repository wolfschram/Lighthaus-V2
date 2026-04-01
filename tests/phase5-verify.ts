/**
 * Phase 5 Verification — Gravity Well UI
 * Tests: all panels render (file structure), design lock compliance, correct components
 */
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passed = 0;
let failed = 0;

function check(name: string, fn: () => boolean): void {
  try {
    const result = fn();
    if (result) { console.log(`✓ ${name}`); passed++; }
    else { console.log(`✗ ${name}`); failed++; }
  } catch (e: any) {
    console.log(`✗ ${name} — ERROR: ${e.message}`);
    failed++;
  }
}

const BASE = path.join(__dirname, '..');

console.log('\n=== Phase 5 Verification — Gravity Well UI ===\n');

// Test 1: All 5 panel components exist
check('TodayPanel component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/TodayPanel.tsx'));
});

check('PromisesPanel component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/PromisesPanel.tsx'));
});

check('ProjectsPanel component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/ProjectsPanel.tsx'));
});

check('BrainSearchPanel component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/BrainSearchPanel.tsx'));
});

check('StatusBar component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/StatusBar.tsx'));
});

// Test 2: Main App layout with all panels
check('App.tsx includes all 4 panels + status bar', () => {
  const app = fs.readFileSync(path.join(BASE, 'src/renderer/App.tsx'), 'utf8');
  return app.includes('TodayPanel') && app.includes('PromisesPanel') &&
         app.includes('ProjectsPanel') && app.includes('BrainSearchPanel') &&
         app.includes('StatusBar');
});

// Test 3: Design lock compliance — colors from Stitch
check('Tailwind config uses Stitch design tokens', () => {
  const config = fs.readFileSync(path.join(BASE, 'tailwind.config.js'), 'utf8');
  // Check for key design tokens
  const hasBackground = config.includes('#020617') || config.includes('020617');
  const hasSurface = config.includes('#0f172a') || config.includes('0f172a');
  const hasPrimary = config.includes('#38bdf8') || config.includes('38bdf8');
  const hasError = config.includes('#fb7185') || config.includes('fb7185');
  console.log(`  → bg: ${hasBackground}, surface: ${hasSurface}, primary: ${hasPrimary}, error: ${hasError}`);
  return hasBackground && hasSurface && hasPrimary && hasError;
});

// Test 4: Font loading
check('Styles load Atkinson Hyperlegible + JetBrains Mono', () => {
  const styles = fs.readFileSync(path.join(BASE, 'src/renderer/styles.css'), 'utf8');
  return styles.includes('Atkinson') && styles.includes('JetBrains');
});

// Test 5: Gmail shows in Today panel (email triage)
check('TodayPanel includes email inbox section', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/TodayPanel.tsx'), 'utf8');
  return panel.includes('Inbox') || panel.includes('inbox') || panel.includes('email') || panel.includes('Email');
});

// Test 6: Calendar shows in Today panel
check('TodayPanel includes calendar section', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/TodayPanel.tsx'), 'utf8');
  return panel.includes('Calendar') || panel.includes('calendar');
});

// Test 7: Promises panel shows overdue items in red
check('PromisesPanel has overdue section with error color', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/PromisesPanel.tsx'), 'utf8');
  return (panel.includes('overdue') || panel.includes('Overdue')) && panel.includes('error');
});

// Test 8: Projects panel shows items from DB
check('ProjectsPanel renders project cards', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/ProjectsPanel.tsx'), 'utf8');
  return panel.includes('importance') || panel.includes('status');
});

// Test 9: Brain search has input + results
check('BrainSearchPanel has search input and results', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/BrainSearchPanel.tsx'), 'utf8');
  return panel.includes('input') && (panel.includes('results') || panel.includes('Results'));
});

// Test 10: Promise detail modal exists
check('PromiseDetailModal component exists', () => {
  return fs.existsSync(path.join(BASE, 'src/renderer/components/PromiseDetailModal.tsx'));
});

check('PromiseDetailModal has Done/Snooze/Never actions', () => {
  const modal = fs.readFileSync(path.join(BASE, 'src/renderer/components/PromiseDetailModal.tsx'), 'utf8');
  return modal.includes('Done') && modal.includes('Snooze') && (modal.includes('Never') || modal.includes('never'));
});

// Test 11: Vite build output exists
check('Vite build output exists', () => {
  return fs.existsSync(path.join(BASE, 'dist/renderer/index.html'));
});

// Test 12: Design lock file exists
check('DESIGN.md lock file exists in .stitch/', () => {
  return fs.existsSync(path.join(BASE, '.stitch/DESIGN.md'));
});

// Test 13: All 7 screen PNGs exist
check('All 7 Stitch screen PNGs saved', () => {
  const screens = fs.readdirSync(path.join(BASE, '.stitch/screens')).filter(f => f.endsWith('.png'));
  console.log(`  → ${screens.length} PNGs found`);
  return screens.length === 7;
});

// Test 14: All 7 screen HTMLs exist
check('All 7 Stitch screen HTMLs saved', () => {
  const screens = fs.readdirSync(path.join(BASE, '.stitch/screens')).filter(f => f.endsWith('.html'));
  console.log(`  → ${screens.length} HTMLs found`);
  return screens.length === 7;
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
