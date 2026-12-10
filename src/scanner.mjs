import fs from 'node:fs';
import path from 'node:path';
import { IGNORED_DIRS, analyzeVirtualProject, shouldScanText } from './core.mjs';

function toPosixPath(p) {
  return p.split(path.sep).join('/');
}

function walkFiles(rootDir, currentDir = rootDir, result = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.tmp-test')) {
        continue;
      }
      walkFiles(rootDir, path.join(currentDir, entry.name), result);
    } else if (entry.isFile()) {
      const fullPath = path.join(currentDir, entry.name);
      result.push({
        fullPath,
        relPath: toPosixPath(path.relative(rootDir, fullPath)),
      });
    }
  }
  return result;
}

export function scanProject(targetDir) {
  const absRoot = path.resolve(targetDir);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Target directory does not exist: ${absRoot}`);
  }
  const stat = fs.statSync(absRoot);
  if (!stat.isDirectory()) {
    throw new Error(`Target path is not a directory: ${absRoot}`);
  }

  const discoveredFiles = walkFiles(absRoot);
  const virtualFiles = discoveredFiles.map((file) => {
    const needsRead = shouldScanText(file.relPath) || file.relPath === 'app.json';
    if (!needsRead) {
      return { relPath: file.relPath, content: null };
    }
    try {
      return {
        relPath: file.relPath,
        content: fs.readFileSync(file.fullPath, 'utf8'),
      };
    } catch {
      return { relPath: file.relPath, content: null };
    }
  });

  return analyzeVirtualProject({
    projectName: path.basename(absRoot),
    targetDir: absRoot,
    files: virtualFiles,
  });
}
