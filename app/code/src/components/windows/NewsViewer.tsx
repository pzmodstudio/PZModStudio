import { useTranslation } from 'react-i18next';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { AppWin } from '../../utils/windows';
import { TauriService } from '../../services/tauri';
import { winNavigate } from '../../services/windows';
import { useGameNews } from '../hub/useGameNews';
import { NewsMedia, SteamReader } from './SteamReader';
import { useViewerHost } from './viewerHost';

export function NewsViewer({ win }: { win: AppWin }) {
  const { t, i18n } = useTranslation();
  const { paths } = useViewerHost();
  const { data, busy, failed, refresh } = useGameNews(paths, true);
  const posts = data?.news ?? [];
  const post = posts.find(p => p.gid === win.target);
  const url = /^\d+$/.test(win.target) ? 'https://store.steampowered.com/news/app/108600/view/' + win.target : null;
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex gap-3 flex-wrap px-4 py-3 border-b border-white/10">
        <button className="hub-link flex items-center gap-2" disabled={busy} onClick={refresh}>
          <RefreshCw size={14} />{t(busy ? 'hub.news.checking' : 'hub.news.refresh')}
        </button>
        {url && <button className="hub-link flex items-center gap-2" onClick={() => void TauriService.openExternalUrl(url)}>
          <ExternalLink size={14} />{t('rights.openOutside')}
        </button>}
      </div>
      <article key={win.target} className="overflow-y-auto min-h-0 p-5 text-sm leading-6 select-text" style={{ overflowWrap: 'anywhere' }}>
        <h2 className="text-xl font-bold mb-2">{post?.title || win.title}</h2>
        {post && <p className="pz-quiet mb-4">{new Date(post.date * 1000).toLocaleDateString(i18n.language)} · {post.author}</p>}
        {failed && <p role="status">{t('hub.news.failed')}</p>}
        {!post && !failed && <p>{t(data || !paths.is_valid ? 'hub.news.none' : 'hub.news.reading')}</p>}
        {post && !post.article && <p className="pz-quiet mb-3">{t('rights.summaryOnly')}</p>}
        <div className="whitespace-pre-wrap">{post?.article || post?.excerpt}</div>
        <NewsMedia links={post?.media ?? []} />
        <SteamReader />
        {posts.length > 1 && <nav className="mt-6 border-t border-white/10 pt-4 flex flex-col gap-3">
          <strong>{t('hub.card.news')}</strong>
          {posts.filter(p => p.gid !== win.target).map(p => <button key={p.gid} className="hub-link text-left" onClick={() => winNavigate(win.id, { kind: 'news', target: p.gid, title: p.title })}>{p.title}</button>)}
        </nav>}
      </article>
    </div>
  );
}
