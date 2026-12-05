import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { scanProject } from './scanner.mjs';
import { scoreAudit } from './scorer.mjs';
import { renderAuditMarkdown } from './report.mjs';
import { generateScaffold } from './scaffold.mjs';

const CLI_VERSION = '1.0.0';

function getHelpText() {
  return `anything-migrate v${CLI_VERSION} — Anything / Create.xyz Migration Audit & Scaffold CLI

Usage:
  anything-migrate audit <target-dir> [--out <report-dir>] [--json]
  anything-migrate scaffold <target-dir> --out <output-dir>
  anything-migrate --help | -h
  anything-migrate --version | -v

Commands:
  audit <target-dir>       Scan an exported Anything/Create.xyz project, detect couplings,
                           estimate complexity (Simple/Medium/Complex), and write
                           MIGRATION_AUDIT_REPORT.md (plus audit.json with --json).
  scaffold <target-dir>    Generate Vercel + Supabase (and Cloudflare Pages) deployment
                           scaffold files into --out <output-dir>.

Options:
  --out <dir>              Output directory for reports or generated scaffold files
  --json                   Write audit.json and print machine-readable JSON to stdout
  -h, --help               Show this help message
  -v, --version            Show CLI version
`;
}

function validateTargetDir(targetDir) {
  if (!targetDir) {
    throw new Error('Missing required <target-dir> argument.');
  }
  const abs = path.resolve(targetDir);
  if (!fs.existsSync(abs)) {
    throw new Error(`Target directory not found: ${abs}`);
  }
  if (!fs.statSync(abs).isDirectory()) {
    throw new Error(`Target path is not a directory: ${abs}`);
  }
  return abs;
}

function formatHumanAuditSummary(audit, reportPath) {
  const activeCats = audit.categorySummary.filter((c) => c.count > 0);
  const catSummary = activeCats.length
    ? activeCats.map((c) => `${c.category}(${c.count})`).join(', ')
    : 'none';

  return [
    `[anything-migrate] Audit Complete: ${audit.projectName}`,
    `  Target:          ${audit.targetDir}`,
    `  Primary Stack:   ${audit.primaryFramework}`,
    `  Routes:          ${audit.pageRoutes.length} page(s), ${audit.apiRoutes.length} API endpoint(s)`,
    `  Database:        ${audit.tables.length} table(s)/model(s)`,
    `  Couplings:       ${audit.couplings.length} hit(s) across ${audit.coupledFiles.length} file(s) [${catSummary}]`,
    `  Env Vars:        ${audit.envVars.length} detected`,
    `  Complexity:      ${audit.complexity.rating} (Score: ${audit.complexity.score})`,
    `  Est. Effort:     ${audit.complexity.estimatedHours.label}`,
    `  Suggested Tier:  ${audit.complexity.recommendedTier.label}`,
    `  Report Written:  ${reportPath}`,
  ].join('\n');
}

export async function runCli(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o' },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (err) {
    console.error(`[anything-migrate] Argument error: ${err.message}\n`);
    console.error(getHelpText());
    return 1;
  }

  const { values, positionals } = parsed;

  if (values.version) {
    console.log(CLI_VERSION);
    return 0;
  }

  if (values.help || positionals[0] === 'help') {
    console.log(getHelpText());
    return 0;
  }

  const command = positionals[0];
  if (!command) {
    console.error('[anything-migrate] Error: Missing subcommand (expected "audit" or "scaffold").\n');
    console.error(getHelpText());
    return 1;
  }

  if (command === 'audit') {
    let targetDir;
    try {
      targetDir = validateTargetDir(positionals[1]);
    } catch (err) {
      console.error(`[anything-migrate] ${err.message}`);
      return 1;
    }

    const reportDir = path.resolve(values.out || targetDir);
    fs.mkdirSync(reportDir, { recursive: true });

    const scanResult = scanProject(targetDir);
    const audit = scoreAudit(scanResult);
    const markdown = renderAuditMarkdown(audit);

    const reportPath = path.join(reportDir, 'MIGRATION_AUDIT_REPORT.md');
    fs.writeFileSync(reportPath, markdown, 'utf8');

    if (values.json) {
      const jsonPath = path.join(reportDir, 'audit.json');
      const serialized = `${JSON.stringify(audit, null, 2)}\n`;
      fs.writeFileSync(jsonPath, serialized, 'utf8');
      process.stdout.write(serialized);
    } else {
      console.log(formatHumanAuditSummary(audit, reportPath));
    }
    return 0;
  }

  if (command === 'scaffold') {
    let targetDir;
    try {
      targetDir = validateTargetDir(positionals[1]);
    } catch (err) {
      console.error(`[anything-migrate] ${err.message}`);
      return 1;
    }

    if (!values.out || !values.out.trim()) {
      console.error('[anything-migrate] Error: "scaffold" requires --out <output-dir>.');
      return 1;
    }

    const scanResult = scanProject(targetDir);
    const audit = scoreAudit(scanResult);
    const result = generateScaffold(audit, values.out);

    console.log(`[anything-migrate] Scaffold Generated in: ${result.outputDir}`);
    console.log(`  Source Project:  ${audit.projectName} (${audit.complexity.rating} · ${audit.complexity.recommendedTier.label})`);
    for (const relPath of result.files) {
      console.log(`  + ${relPath}`);
    }
    return 0;
  }

  console.error(`[anything-migrate] Unknown command: "${command}"\n`);
  console.error(getHelpText());
  return 1;
}
