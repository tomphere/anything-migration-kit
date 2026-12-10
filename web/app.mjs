import { analyzeVirtualProject, normalizeVirtualPaths, posixBasename, shouldScanText, shouldSkipPath } from '../src/core.mjs';
import { scoreAudit } from '../src/scorer.mjs';
import { renderAuditMarkdown } from '../src/report.mjs';
import { readZipArchive } from './zip-reader.mjs';
import { SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME } from './sample-data.mjs';

const dropzone = document.getElementById('dropzone');
const zipInput = document.getElementById('zip-input');
const folderInput = document.getElementById('folder-input');
const sampleBtn = document.getElementById('sample-btn');
const errorSampleBtn = document.getElementById('error-sample-btn');
const statusBanner = document.getElementById('status-banner');
const errorBanner = document.getElementById('error-banner');
const errorMessageEl = document.getElementById('error-message');
const resultsSection = document.getElementById('results');

const downloadReportBtn = document.getElementById('download-report-btn');
const copyQuoteBtn = document.getElementById('copy-quote-btn');

let currentAudit = null;
let activeCategoryFilter = 'all';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showStatus(msg) {
  errorBanner.classList.add('hidden');
  statusBanner.textContent = msg;
  statusBanner.classList.remove('hidden');
}

function showError(msg) {
  statusBanner.classList.add('hidden');
  errorMessageEl.textContent = msg;
  errorBanner.classList.remove('hidden');
}

function clearBanners() {
  statusBanner.classList.add('hidden');
  errorBanner.classList.add('hidden');
}

function buildFounderPlainSummary(audit) {
  const items = [];
  const cats = new Set(audit.activeCategories);

  if (cats.has('auth')) {
    items.push(
      'User Login & Sessions: Your app checks Anything / Create.xyz runtime sessions (useUser / x-create-session). Logins will stop working after Jan 4 unless switched to Supabase Auth (@supabase/ssr).'
    );
  }
  if (cats.has('database')) {
    items.push(
      `Database Connections: Queries rely on managed utils/sql or ANYTHING_DATABASE_URL (${audit.tables.length} table(s) detected). You must import the schema into Supabase Postgres and enable Row Level Security (RLS).`
    );
  }
  if (cats.has('llm')) {
    items.push(
      'Built-in AI Buttons: Calls to /integrations/chat-gpt or /integrations/anthropic proxy through Anything and will return 404 after Jan 4. Swap them to direct OpenAI or Anthropic API keys.'
    );
  }
  if (cats.has('storage')) {
    items.push(
      'File Uploads & Hosted Media: useUpload / ucarecdn.com / createusercontent.com references need to move to Supabase Storage (or Cloudflare R2) before legacy links go dark.'
    );
  }
  if (cats.has('sdk')) {
    items.push(
      'Proprietary Runtime Helpers: Remove @anything/* / runtime-helpers imports so Vercel or Cloudflare Pages can build cleanly.'
    );
  }
  if (items.length === 0) {
    items.push(
      'Good news: Zero proprietary Anything runtime couplings were detected. You mainly need clean Vercel/Cloudflare deployment, environment variable wiring, and custom domain DNS cutover.'
    );
  }
  return items;
}

function renderChecklist(audit) {
  const container = document.getElementById('res-checklist');
  const filtered =
    activeCategoryFilter === 'all'
      ? audit.couplings
      : audit.couplings.filter((c) => c.category === activeCategoryFilter);

  if (filtered.length === 0) {
    container.innerHTML = '<p class="muted">No coupling findings in this filter.</p>';
    return;
  }

  const byFile = new Map();
  for (const item of filtered) {
    if (!byFile.has(item.file)) byFile.set(item.file, []);
    byFile.get(item.file).push(item);
  }

  const chunks = [];
  for (const [file, list] of byFile.entries()) {
    const itemsHtml = list
      .map(
        (item) => `
        <div class="finding-item">
          <div>
            <strong>Line ${item.line}</strong>
            <code>${escapeHtml(item.category.toUpperCase())}</code>
            <span>${escapeHtml(item.label)}</span>
          </div>
          <code class="finding-code">${escapeHtml(item.snippet)}</code>
          <div class="muted small">Fix: ${escapeHtml(item.replacement)}</div>
        </div>`
      )
      .join('');

    chunks.push(`
      <div class="file-group">
        <div class="file-group-title">${escapeHtml(file)} (${list.length})</div>
        ${itemsHtml}
      </div>
    `);
  }
  container.innerHTML = chunks.join('');
}

function renderAuditResult(audit) {
  currentAudit = audit;
  activeCategoryFilter = 'all';
  clearBanners();
  resultsSection.classList.remove('hidden');

  document.getElementById('res-project-name').textContent = audit.projectName;
  document.getElementById('res-stack-line').textContent = `${audit.primaryFramework} • ${
    audit.hasMiddleware ? 'Middleware detected' : 'No middleware'
  } • Scanned locally in browser`;

  const ratingBadge = document.getElementById('res-rating');
  ratingBadge.textContent = audit.complexity.rating;
  ratingBadge.className = `badge badge-${audit.complexity.rating.toLowerCase()}`;
  document.getElementById('res-score').textContent = `Score: ${audit.complexity.score}`;
  document.getElementById('res-hours').textContent = audit.complexity.estimatedHours.label;
  document.getElementById('res-tier-pill').textContent = `Recommended: ${audit.complexity.recommendedTier.label}`;

  document.getElementById('res-files-count').textContent = String(audit.totalFiles);
  document.getElementById('res-routes-count').textContent = String(audit.pageRoutes.length);
  document.getElementById('res-api-count').textContent = String(audit.apiRoutes.length);
  document.getElementById('res-tables-count').textContent = String(audit.tables.length);

  document.getElementById('res-couplings-total').textContent = `${audit.couplings.length} hits`;
  document.getElementById('res-coupled-files-line').textContent = `Across ${audit.coupledFiles.length} file(s) in ${audit.activeCategories.length} layer(s)`;

  const founderList = document.getElementById('res-founder-list');
  founderList.innerHTML = buildFounderPlainSummary(audit)
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');

  document.getElementById('res-categories').innerHTML = audit.categorySummary
    .map(
      (cat) => `
      <div class="cat-card ${cat.count > 0 ? 'has-hits' : ''}">
        <div class="cat-head">
          <span class="cat-name">${escapeHtml(cat.name)}</span>
          <span class="cat-count">${cat.count}</span>
        </div>
        <p class="cat-target">${escapeHtml(cat.replacementTarget)}</p>
      </div>`
    )
    .join('');

  const renderPills = (elId, items, emptyLabel) => {
    const el = document.getElementById(elId);
    if (!items.length) {
      el.innerHTML = `<span class="muted small">${escapeHtml(emptyLabel)}</span>`;
      return;
    }
    el.innerHTML = items.map((val) => `<span class="pill">${escapeHtml(val)}</span>`).join('');
  };

  renderPills('res-page-routes', audit.pageRoutes, 'Static / root entry');
  renderPills('res-api-routes', audit.apiRoutes, 'None detected');
  renderPills(
    'res-tables',
    audit.tables.map((t) => t.tableName),
    'None detected'
  );

  document.getElementById('res-env-count').textContent = String(audit.envVars.length);
  const envContainer = document.getElementById('res-env-vars');
  if (audit.envVars.length === 0) {
    envContainer.innerHTML = '<p class="muted small">No environment variable references detected.</p>';
  } else {
    envContainer.innerHTML = audit.envVars
      .map((ev) => {
        const cls =
          ev.classification === 'platform_coupled'
            ? 'env-platform'
            : ev.classification === 'public_client'
              ? 'env-public'
              : 'env-secret';
        const tagText =
          ev.classification === 'platform_coupled'
            ? 'Retire / Replace'
            : ev.classification === 'public_client'
              ? 'Public Client'
              : 'Server Secret';
        return `
          <div class="env-row">
            <code>${escapeHtml(ev.name)}</code>
            <span class="env-tag ${cls}">${tagText}</span>
          </div>`;
      })
      .join('');
  }

  const filterContainer = document.getElementById('category-filters');
  const filterButtons = [
    { key: 'all', label: `All (${audit.couplings.length})` },
    ...audit.categorySummary.filter((c) => c.count > 0).map((c) => ({ key: c.category, label: `${c.category} (${c.count})` })),
  ];
  filterContainer.innerHTML = filterButtons
    .map(
      (btn) =>
        `<button type="button" class="filter-btn ${btn.key === activeCategoryFilter ? 'active' : ''}" data-filter="${escapeHtml(btn.key)}">${escapeHtml(btn.label)}</button>`
    )
    .join('');

  for (const btn of filterContainer.querySelectorAll('.filter-btn')) {
    btn.addEventListener('click', () => {
      activeCategoryFilter = btn.getAttribute('data-filter') || 'all';
      for (const other of filterContainer.querySelectorAll('.filter-btn')) {
        other.classList.toggle('active', other === btn);
      }
      renderChecklist(audit);
    });
  }

  renderChecklist(audit);

  for (const card of document.querySelectorAll('#pricing-grid .tier-card')) {
    const match = card.getAttribute('data-tier') === audit.complexity.rating;
    card.classList.toggle('recommended', match);
    const badge = card.querySelector('.tier-badge');
    if (badge) badge.classList.toggle('hidden', !match);
  }
}

async function runAuditFromFiles(projectName, virtualFiles) {
  const scan = analyzeVirtualProject({
    projectName,
    targetDir: `${projectName} (browser-local)`,
    files: virtualFiles,
  });
  const audit = scoreAudit(scan);
  renderAuditResult(audit);
}

async function handleZipFile(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.zip')) {
    showError(
      `Selected file "${file.name}" is not a .zip archive. Please drop a .zip file or click "Select Export Folder" for unzipped directories.`
    );
    return;
  }

  showStatus(`Reading "${file.name}" locally in browser...`);
  try {
    const buffer = await file.arrayBuffer();
    const entries = await readZipArchive(buffer);
    const baseName = file.name.replace(/\.zip$/i, '') || 'anything-export';
    await runAuditFromFiles(baseName, entries);
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
  }
}

async function handleFolderFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  showStatus(`Scanning ${files.length} files locally in browser...`);
  try {
    const rawEntries = [];
    for (const file of files) {
      const relPath = file.webkitRelativePath || file.name;
      if (shouldSkipPath(relPath)) continue;
      const needsText = shouldScanText(relPath) || posixBasename(relPath) === 'app.json';
      const content = needsText ? await file.text() : null;
      rawEntries.push({ relPath, content });
    }
    const normalized = normalizeVirtualPaths(rawEntries);
    if (normalized.length === 0) {
      throw new Error('No readable project files found in the selected folder.');
    }
    const firstPart = (files[0].webkitRelativePath || '').split('/')[0] || 'anything-export';
    await runAuditFromFiles(firstPart, normalized);
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
  }
}

async function loadSample() {
  showStatus('Running audit on sample Anything / Create.xyz export...');
  await runAuditFromFiles(SAMPLE_PROJECT_NAME, SAMPLE_PROJECT_FILES);
}

zipInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  handleZipFile(file);
  zipInput.value = '';
});

folderInput.addEventListener('change', (e) => {
  handleFolderFiles(e.target.files);
  folderInput.value = '';
});

sampleBtn.addEventListener('click', loadSample);
errorSampleBtn.addEventListener('click', loadSample);

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('drag-over');
});

dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('drag-over');
});

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  const files = e.dataTransfer?.files;
  if (!files || files.length === 0) return;
  if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
    handleZipFile(files[0]);
  } else if (files.length === 1 && files[0].size === 0 && !files[0].type) {
    showError('Folder drag-and-drop depends on browser permissions. Please click "Select Export Folder" or drop a .zip file.');
  } else if (files.length === 1) {
    handleZipFile(files[0]);
  } else {
    handleFolderFiles(files);
  }
});

downloadReportBtn.addEventListener('click', () => {
  if (!currentAudit) return;
  const md = renderAuditMarkdown(currentAudit);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'MIGRATION_AUDIT_REPORT.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

copyQuoteBtn.addEventListener('click', async () => {
  if (!currentAudit) return;
  const cats = currentAudit.activeCategories.length ? currentAudit.activeCategories.join(', ') : 'none';
  const summary = [
    `Anything Migration Audit — ${currentAudit.projectName}`,
    `Stack: ${currentAudit.primaryFramework}`,
    `Routes: ${currentAudit.pageRoutes.length} page(s), ${currentAudit.apiRoutes.length} API route(s), ${currentAudit.tables.length} DB table(s)`,
    `Couplings: ${currentAudit.couplings.length} hits across ${currentAudit.coupledFiles.length} files (${cats})`,
    `Complexity: ${currentAudit.complexity.rating} (Score ${currentAudit.complexity.score}, Est. ${currentAudit.complexity.estimatedHours.label})`,
    `Suggested Fiverr Tier: ${currentAudit.complexity.recommendedTier.label}`,
  ].join('\n');

  try {
    await navigator.clipboard.writeText(summary);
    const original = copyQuoteBtn.textContent;
    copyQuoteBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyQuoteBtn.textContent = original;
    }, 1800);
  } catch {
    showError('Clipboard write blocked by browser. Download MIGRATION_AUDIT_REPORT.md instead.');
  }
});
