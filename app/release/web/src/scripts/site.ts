const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const small = matchMedia('(max-width: 520px)').matches;

const userPaused = new WeakSet<HTMLVideoElement>();
const vo = new IntersectionObserver((es) => es.forEach((e) => {
  const v = e.target as HTMLVideoElement;
  if (e.isIntersecting && !calm && !saveData && !small && !userPaused.has(v)) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
}), { threshold: 0.3 });
document.querySelectorAll<HTMLButtonElement>('.vid .vidbtn').forEach((b) => {
  const v = b.parentElement!.querySelector('video')!;
  const label = () => { const p = v.paused; b.textContent = p ? b.dataset.play! : b.dataset.pause!; b.setAttribute('aria-pressed', String(!p)); };
  b.onclick = () => { if (v.paused) { userPaused.delete(v); v.preload = 'auto'; v.play().catch(() => {}); } else { userPaused.add(v); v.pause(); } };
  v.addEventListener('play', label); v.addEventListener('pause', label); label();
  b.hidden = false;
  if (document.readyState === 'complete') vo.observe(v); else addEventListener('load', () => vo.observe(v), { once: true });
});

type Asset = { name: string; size: number; browser_download_url: string; digest?: string | null };
type Rel = { tag_name: string; published_at?: string; assets: Asset[] };
const isLinux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
const ua = navigator.userAgent;
const myOs = isLinux ? 'linux' : /Windows/.test(ua) ? 'win' : 'other';
document.querySelectorAll<HTMLElement>('[data-os]').forEach((el) => el.toggleAttribute('data-mine', myOs === 'other' ? el.dataset.os === 'win' : el.dataset.os === myOs));
if (myOs === 'other') document.querySelectorAll<HTMLElement>('[data-osnote]').forEach((el) => (el.hidden = false));
const mb = (n: number) => (n / 1048576).toFixed(n > 104857600 ? 0 : 1) + ' MB';
document.querySelectorAll<HTMLElement>('[data-primary]').forEach((el) => {
  if (!isLinux) return;
  el.querySelector('[data-os-label]')!.textContent = el.dataset.linux!;
  el.querySelector('[data-dl-note]')!.textContent = el.dataset.linuxNote!;
  el.dataset.kind = 'appimage';
});
const apply = (rel: Rel) => {
  const find = (re: RegExp) => rel.assets.find((a) => re.test(a.name));
  const files: Record<string, Asset | undefined> = { win: find(/Portable.*\.zip$/i), appimage: find(/\.AppImage$/i), deb: find(/\.deb$/i) };
  document.querySelectorAll<HTMLAnchorElement>('[data-dl]').forEach((a) => {
    const f = files[a.dataset.kind || a.dataset.dl!];
    if (!f) return;
    a.href = f.browser_download_url;
    const note = a.querySelector('[data-dl-note]');
    if (note) note.textContent = rel.tag_name + ' · ' + mb(f.size);
  });
  document.querySelectorAll<HTMLElement>('[data-file]').forEach((el) => {
    const f = files[el.dataset.file!];
    if (!f) return;
    const set = (k: string, v?: string) => { const s = el.querySelector(`[data-f="${k}"]`); if (s && v) s.textContent = v; };
    set('ver', rel.tag_name); set('size', mb(f.size)); set('date', rel.published_at?.slice(0, 10));
    set('sha', f.digest?.startsWith('sha256:') ? f.digest.slice(7) : undefined);
    const name = el.querySelector('.fname'); if (name) name.textContent = f.name;
  });
};
const KEY = 'pzms_latest_release2';
let kept: Rel | null = null;
try { kept = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch {}
if (kept) apply(kept);
else fetch('https://api.github.com/repos/pzmodstudio/PZModStudio/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((rel) => {
    const slim: Rel = { tag_name: rel.tag_name, published_at: rel.published_at, assets: (rel.assets || []).map((a: Asset) => ({ name: a.name, size: a.size, browser_download_url: a.browser_download_url, digest: a.digest })) };
    try { sessionStorage.setItem(KEY, JSON.stringify(slim)); } catch {}
    apply(slim);
  })
  .catch(() => {});
