export function steamItemId(input: string): string | null {
  const text = input.trim();
  if (/^[1-9]\d{0,19}$/.test(text)) return text;
  try {
    const url = new URL(text);
    if (url.origin !== 'https://steamcommunity.com' || url.username || url.password || !/^\/(sharedfiles|workshop)\/filedetails\/?$/.test(url.pathname)) return null;
    const ids = url.searchParams.getAll('id');
    return ids.length === 1 && /^[1-9]\d{0,19}$/.test(ids[0]) ? ids[0] : null;
  } catch {
    return null;
  }
}

export function readerMedia(items: string[]) {
  const images: string[] = [];
  const videos: string[] = [];
  for (const text of items.slice(0, 32)) {
    try {
      const u = new URL(text);
      if (u.protocol !== 'https:' || u.username || u.password || u.port) continue;
      if (['clan.akamai.steamstatic.com', 'shared.steamstatic.com', 'clan.cloudflare.steamstatic.com', 'images.steamusercontent.com', 'steamuserimages-a.akamaihd.net'].includes(u.hostname)) images.push(u.href);
      const video = u.searchParams.get('v');
      if (u.hostname === 'www.youtube.com' && u.pathname === '/watch' && video && /^[\w-]{11}$/.test(video)) videos.push(video);
    } catch {
      continue;
    }
  }
  return { images, videos };
}
