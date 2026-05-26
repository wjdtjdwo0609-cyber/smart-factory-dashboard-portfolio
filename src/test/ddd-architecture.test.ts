import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contextsRoot = path.join(srcRoot, 'contexts');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(entry => {
    const fullPath = path.join(dir, entry);
    if (statSync(fullPath).isDirectory()) return walk(fullPath);
    return fullPath.endsWith('.ts') || fullPath.endsWith('.tsx') ? [fullPath] : [];
  });
}

function read(file: string) {
  return readFileSync(file, 'utf8');
}

describe('DDD module boundaries', () => {
  it('keeps domain models free of React, Supabase, and layer imports', () => {
    const domainFiles = walk(contextsRoot).filter(file => file.includes(`${path.sep}domain${path.sep}`));

    expect(domainFiles.length).toBeGreaterThan(0);
    domainFiles.forEach(file => {
      const source = read(file);
      expect(source, file).not.toMatch(/@\/integrations\/supabase\/client/);
      expect(source, file).not.toMatch(/from ['"]react['"]/);
      expect(source, file).not.toMatch(/\/infrastructure\//);
      expect(source, file).not.toMatch(/\/presentation\//);
    });
  });

  it('keeps application services independent from infrastructure and presentation', () => {
    const applicationFiles = walk(contextsRoot).filter(file => file.includes(`${path.sep}application${path.sep}`));

    expect(applicationFiles.length).toBeGreaterThan(0);
    applicationFiles.forEach(file => {
      const source = read(file);
      expect(source, file).not.toMatch(/\/infrastructure\//);
      expect(source, file).not.toMatch(/\/presentation\//);
      expect(source, file).not.toMatch(/@\/integrations\/supabase\/client/);
    });
  });

  it('keeps UI and legacy hooks away from direct Supabase client access', () => {
    const uiFiles = [
      ...walk(path.join(srcRoot, 'pages')),
      ...walk(path.join(srcRoot, 'components')),
      ...walk(path.join(srcRoot, 'hooks')),
    ];

    uiFiles.forEach(file => {
      expect(read(file), file).not.toContain("@/integrations/supabase/client");
    });
  });

  it('keeps Supabase adapters inside infrastructure layers', () => {
    const contextFiles = walk(contextsRoot);

    contextFiles.forEach(file => {
      const source = read(file);
      if (!source.includes("@/integrations/supabase/client")) return;
      expect(file, file).toContain(`${path.sep}infrastructure${path.sep}`);
    });
  });
});
