import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const startVideo = async (page, dir) => {
  const frames = join(dir, 'frames');
  mkdirSync(frames, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  let stopped = false;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    if (stopped) return;
    const file = join(frames, `f${String(shots.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    shots.push({ file, at: metadata.timestamp ?? Date.now() / 1000 });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });

  const stop = async (name = 'video') => {
    stopped = true;
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    if (shots.length === 0) return null;
    const end = Date.now() / 1000;
    const lines = shots.map((s, i) => {
      const next = i + 1 < shots.length ? shots[i + 1].at : end;
      const d = Math.min(Math.max(next - s.at, 0.04), 5);
      return `file '${s.file.replace(/\\/g, '/')}'\nduration ${d.toFixed(3)}`;
    });
    lines.push(`file '${shots[shots.length - 1].file.replace(/\\/g, '/')}'`);
    const list = join(frames, 'list.txt');
    writeFileSync(list, lines.join('\n'));
    const out = join(dir, `${name}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=25', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', out], { encoding: 'utf8' });
    if (r.status !== 0) return { frames, error: r.error?.message ?? r.stderr };
    rmSync(frames, { recursive: true, force: true });
    return { file: out };
  };
  return { stop };
};
