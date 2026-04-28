// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

type Offender = {
  file: string;
  line: number;
  rule: string;
};

const root = process.cwd();
const middlewarePath = path.join(root, 'src/middleware.ts');
const scanRoots = [
  path.join(root, 'src/app'),
  path.join(root, 'src/components'),
  path.join(root, 'src/hooks'),
  path.join(root, 'src/lib')
];

const sourceFileExtensions = new Set(['.ts', '.tsx']);

const rules: Array<{ name: string; pattern: RegExp }> = [
  {
    name: 'fixture/mock import',
    pattern: /(?:from\s+|import\s+)['"]@\/lib\/(?:fixtures|mocks)(?:\/|['"])/,
  },
  {
    name: 'mobile clock fixture',
    pattern: /\b(?:mockAttendance|STAFF_FIXTURES)\b/,
  },
  {
    name: 'stub QR signature',
    pattern: /sig=stub/,
  },
];

function walk(dir: string): string[] {
  return readdirSync(dir)
    .flatMap((entry) => {
      const fullPath = path.join(dir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) return walk(fullPath);
      return sourceFileExtensions.has(path.extname(fullPath)) ? [fullPath] : [];
    })
    .sort();
}

function relative(file: string): string {
  return path.relative(root, file).split(path.sep).join('/');
}

function scanProductionDataOffenders(): Offender[] {
  const offenders: Offender[] = [];

  for (const file of scanRoots.flatMap(walk)) {
    const source = readFileSync(file, 'utf8');
    const lines = source.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const rule of rules) {
        if (rule.pattern.test(line)) {
          offenders.push({
            file: relative(file),
            line: index + 1,
            rule: rule.name,
          });
        }
      }
    }
  }

  const mockClockRoute = path.join(root, 'src/app/api/attendance/clock-in/route.ts');
  if (existsSync(mockClockRoute)) {
    offenders.push({
      file: relative(mockClockRoute),
      line: 1,
      rule: 'mock Next attendance clock route',
    });
  }

  return offenders.sort((a, b) => {
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });
}

function extractAllowedSegments(source: string): string[] {
  const match = source.match(/const PRODUCTION_LOCK_ALLOWED_SEGMENTS = \[([^\]]+)\]/);
  expect(match, 'PRODUCTION_LOCK_ALLOWED_SEGMENTS must be declared').not.toBeNull();
  const body = match![1] ?? '';
  return Array.from(body.matchAll(/['"]([^'"]+)['"]/g)).map((m) => m[1]!);
}

describe('production business lock', () => {
  it('keeps production business pages locked while fake-data surfaces remain', () => {
    const middleware = readFileSync(middlewarePath, 'utf8');
    const offenders = scanProductionDataOffenders();

    if (offenders.length === 0) {
      expect(offenders).toEqual([]);
      return;
    }

    expect(middleware).toContain(
      "const PRODUCTION_BUSINESS_LOCK = process.env.APP_ENV === 'production'"
    );
    const allowedSegments = extractAllowedSegments(middleware);
    expect(allowedSegments).toEqual([
      '/login',
      '/change-password',
      '/system-paused',
      '/403',
    ]);
    expect(allowedSegments).not.toContain('/c');
    expect(allowedSegments).not.toContain('/demo');

    const lockIndex = middleware.indexOf('if (PRODUCTION_BUSINESS_LOCK');
    const publicIndex = middleware.indexOf('if (isPublic(pathname))');
    expect(lockIndex, 'production lock must be present').toBeGreaterThanOrEqual(0);
    expect(publicIndex, 'public route check must be present').toBeGreaterThanOrEqual(0);
    expect(lockIndex, 'production lock must run before public routes').toBeLessThan(publicIndex);

  });
});
