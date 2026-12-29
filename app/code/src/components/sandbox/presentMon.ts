export function readPresentMon(text: string, pid: number) {
  const lines = text.split(/\r?\n/);
  const headers = lines.shift()?.trim().toLowerCase().split(',').map(h => h.trim().replace(/^"|"$/g, '')) ?? [];
  const process = headers.indexOf('processid');
  const chain = headers.indexOf('swapchainaddress');
  const modern = headers.indexOf('displayedtime');
  const duration = modern >= 0 ? modern : headers.indexOf('msbetweendisplaychange');
  const drop = headers.indexOf('dropped');
  if (process < 0 || duration < 0 || chain < 0 || pid <= 0) return null;
  const spans = new Map<string, number[]>();
  for (const line of lines) {
    const fields = line.split(',');
    if (fields.length !== headers.length || Number(fields[process]) !== pid || (drop >= 0 && /^(1|true)$/i.test(fields[drop]))) continue;
    const ms = Number(fields[duration]);
    const key = fields[chain]?.trim();
    if (!key || !Number.isFinite(ms) || ms <= 0) continue;
    if (!spans.has(key)) spans.set(key, []);
    spans.get(key)!.push(ms);
  }
  if (spans.size !== 1) return null;
  const samples = [...spans.values()][0];
  if (samples.length < 2) return null;
  const sum = samples.reduce((a,b) => a+b, 0);
  samples.sort((a,b) => a-b);
  return { count: samples.length, fps: 1000 * samples.length / sum, p95: samples[Math.ceil(samples.length * 0.95)-1] };
}
