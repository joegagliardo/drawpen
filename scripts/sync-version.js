#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const packageJsonPath = path.join(rootDir, 'package.json');
const packageLockPath = path.join(rootDir, 'package-lock.json');

const VERSION_REGEX = /^v?(\d+\.\d+\.\d+)$/;

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trim();
}

function parseVersionFromSubject(subject) {
  const match = (subject || '').trim().match(VERSION_REGEX);
  return match ? match[1] : null;
}

function updatePackageJson(version) {
  if (!fs.existsSync(packageJsonPath)) return false;

  const content = fs.readFileSync(packageJsonPath, 'utf8');
  const pkg = JSON.parse(content);
  if (pkg.version === version) return false;

  const updated = content.replace(
    /("version"\s*:\s*)"[^"]*"/,
    `$1"${version}"`
  );
  if (updated === content) return false;

  fs.writeFileSync(packageJsonPath, updated, 'utf8');
  return true;
}

function updatePackageLock(version) {
  if (!fs.existsSync(packageLockPath)) return false;

  const content = fs.readFileSync(packageLockPath, 'utf8');
  const lock = JSON.parse(content);
  const rootChanged = lock.version !== version;
  const rootPkgChanged = lock.packages && lock.packages[''] && lock.packages[''].version !== version;

  if (!rootChanged && !rootPkgChanged) return false;

  // Replace top-level "version" and root package (packages[""]) "version"
  let replacements = 0;
  const maxReplacements = rootPkgChanged ? 2 : 1;
  const updated = content.replace(/("version"\s*:\s*)"[^"]*"/g, (match, prefix) => {
    if (replacements < maxReplacements) {
      replacements += 1;
      return `${prefix}"${version}"`;
    }
    return match;
  });

  if (updated === content) return false;

  fs.writeFileSync(packageLockPath, updated, 'utf8');
  return true;
}

function isTracked(relPath) {
  try {
    git(['ls-files', '--error-unmatch', relPath]);
    return true;
  } catch {
    return false;
  }
}

function findLatestVersionFromGitLog() {
  try {
    const subjects = git(['log', '-n', '20', '--pretty=%s']).split(/\r?\n/);
    for (const subject of subjects) {
      const version = parseVersionFromSubject(subject);
      if (version) return version;
    }
  } catch {
    // Ignore when git is unavailable or not in a git repo
  }
  return null;
}

function main() {
  const isPostCommit = process.argv.includes('--post-commit');

  if (isPostCommit) {
    if (process.env.REBELDRAW_VERSION_AMEND === '1') {
      return;
    }

    let subject = '';
    try {
      subject = git(['log', '-1', '--pretty=%s']);
    } catch {
      return;
    }

    const version = parseVersionFromSubject(subject);
    if (!version) return;

    const changedFiles = [];
    if (updatePackageJson(version)) {
      changedFiles.push('package.json');
    }
    if (updatePackageLock(version) && isTracked('package-lock.json')) {
      changedFiles.push('package-lock.json');
    }

    if (changedFiles.length === 0) return;

    execFileSync(
      'git',
      ['commit', '--amend', '--no-edit', '--no-verify', '--only', '--', ...changedFiles],
      {
        cwd: rootDir,
        stdio: 'inherit',
        env: { ...process.env, REBELDRAW_VERSION_AMEND: '1' },
      }
    );
    return;
  }

  // Build-time sync: ensure package.json matches the latest x.y.z commit message
  const version = findLatestVersionFromGitLog();
  if (!version) return;

  const pkgUpdated = updatePackageJson(version);
  const lockUpdated = updatePackageLock(version);
  if (pkgUpdated || lockUpdated) {
    console.log(`Synced app version to ${version} from git commit history.`);
  }
}

main();
