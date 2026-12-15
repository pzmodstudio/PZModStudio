import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const readGame = () => document.documentElement.getAttribute('data-game') ?? 'closed';

export const useGameRun = (): string => {
  const [game, setGame] = useState(readGame);
  useEffect(() => {
    const watch = new MutationObserver(() => setGame(readGame()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-game'] });
    setGame(readGame());
    return () => watch.disconnect();
  }, []);
  return game;
};

export const GameRunChip: React.FC = () => {
  const { t } = useTranslation();
  const game = useGameRun();
  if (game !== 'starting' && game !== 'menu' && game !== 'ingame') return null;
  return (
    <span className="pz-run-chip" data-run={game} role="status" title={t('header.run.title')}>
      <span className="pz-run-dot" aria-hidden="true" />
      <span className="pz-run-text">{t(`header.run.${game}`)}</span>
    </span>
  );
};
