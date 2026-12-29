import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

export type ProjectFile = { path: string; content: string };
export type Proposal = string | ProjectFile[];
export const maxFiles = 16;

export function projectBlocks(reply: string): ProjectFile[] | undefined {
  let open: { marker: string; path?: string } | undefined;
  const files: ProjectFile[] = [];
  let total = 0;
  let lines: string[] = [];
  for (const line of reply.replace(/\r\n?/g, '\n').split('\n')) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!open && match) {
      open = { marker: match[1] };
      const info = match[2].trim();
      if (!/^pzmod\b/i.test(info)) continue;
      const header = /^pzmod\s+(\d+)\/(\d+)\s+(.+)$/i.exec(info);
      if (!header || Number(header[1]) !== files.length + 1) return [];
      if (!total) total = Number(header[2]);
      if (total !== Number(header[2]) || total > maxFiles || total <= files.length) return [];
      open.path = header[3];
      lines = [];
    } else if (open && match && match[1].startsWith(open.marker) && !match[2].trim()) {
      if (open.path) files.push({ path: open.path, content: lines.join('\n') });
      open = undefined;
    } else if (open?.path) lines.push(line);
  }
  if (!total) return undefined;
  return !open?.path && files.length === total ? files : [];
}

export function withinLimits(files: ProjectFile[]) {
  return files.length > 0 && files.length <= maxFiles &&
    files.every(f => f.path.length <= 240 && f.content.length <= 16000 && !f.content.includes('\0')) &&
    files.reduce((n, f) => n + f.content.length, 0) <= 64000;
}

export function useProjectCheck(files: ProjectFile[]) {
  const [result, setResult] = useState<{ files: ProjectFile[]; errors: string[] }>();
  useEffect(() => {
    if (!withinLimits(files)) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const errors = await invoke<string[]>('check_mod_project_cmd', { files });
        if (!Array.isArray(errors) || errors.length !== files.length || errors.some(e => typeof e !== 'string')) throw Error();
        if (live) setResult({ files, errors });
      } catch {
        if (live) setResult({ files, errors: files.map(() => 'failed') });
      }
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [files]);
  return result?.files === files ? result.errors : undefined;
}
