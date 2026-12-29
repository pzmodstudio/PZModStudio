const en = {
  open: 'The shelter', back: 'Home cards', full: 'All objects', lite: 'Essentials', bare: 'Scenery only',
  prev: 'Previous profile', next: 'Next profile', active: 'Active', preview: 'Preview', openProfile: 'Open in Profiles',
  week: 'Last 7 days', bars: 'Recent game sessions by day', unavailable: 'No data', empty: 'No favorites',
  pending: 'Needs attention', suggested: 'Your call', clear: 'No blockers found', inspect: 'Check mods',
  note: 'Chalk note for this profile', noteHint: 'Write a reminder…', failed: 'Note not saved',
  missing: 'Could not load the shelter. You can return to your Home cards.',
};

const translations: Record<string, typeof en> = {
  en,
  es: {
    open: 'El refugio', back: 'Tarjetas de Inicio', full: 'Todos los objetos', lite: 'Esenciales', bare: 'Solo fondo',
    prev: 'Perfil anterior', next: 'Perfil siguiente', active: 'Activo', preview: 'Vista previa', openProfile: 'Abrir en Perfiles',
    week: 'Últimos 7 días', bars: 'Sesiones de juego recientes por día', unavailable: 'Sin datos', empty: 'Sin favoritos',
    pending: 'Por resolver', suggested: 'Vos decidís', clear: 'Sin bloqueos detectados', inspect: 'Revisar mods',
    note: 'Nota de tiza de este perfil', noteHint: 'Anotá un recordatorio…', failed: 'No se guardó la nota',
    missing: 'No se pudo cargar el refugio. Podés volver a las tarjetas de Inicio.',
  },
  pt: {
    open: 'O abrigo', back: 'Cartões do início', full: 'Todos os objetos', lite: 'Essenciais', bare: 'Só o fundo',
    prev: 'Perfil anterior', next: 'Próximo perfil', active: 'Ativo', preview: 'Prévia', openProfile: 'Abrir em Perfis',
    week: 'Últimos 7 dias', bars: 'Sessões de jogo recentes por dia', unavailable: 'Sem dados', empty: 'Sem favoritos',
    pending: 'A resolver', suggested: 'Você decide', clear: 'Sem bloqueios detectados', inspect: 'Verificar mods',
    note: 'Nota de giz deste perfil', noteHint: 'Escreva um lembrete…', failed: 'Nota não salva',
    missing: 'Não foi possível carregar o abrigo. Volte aos cartões do início.',
  },
  fr: {
    open: 'Le refuge', back: 'Cartes d’accueil', full: 'Tous les objets', lite: 'Essentiel', bare: 'Décor seul',
    prev: 'Profil précédent', next: 'Profil suivant', active: 'Actif', preview: 'Aperçu', openProfile: 'Ouvrir dans Profils',
    week: '7 derniers jours', bars: 'Sessions de jeu récentes par jour', unavailable: 'Sans données', empty: 'Aucun favori',
    pending: 'À résoudre', suggested: 'À vous de voir', clear: 'Aucun blocage détecté', inspect: 'Vérifier les mods',
    note: 'Note à la craie de ce profil', noteHint: 'Écrire un rappel…', failed: 'Note non enregistrée',
    missing: 'Impossible de charger le refuge. Revenez aux cartes d’accueil.',
  },
  de: {
    open: 'Unterschlupf', back: 'Startkarten', full: 'Alle Objekte', lite: 'Das Wichtigste', bare: 'Nur Kulisse',
    prev: 'Vorheriges Profil', next: 'Nächstes Profil', active: 'Aktiv', preview: 'Vorschau', openProfile: 'In Profile öffnen',
    week: 'Letzte 7 Tage', bars: 'Letzte Spielsitzungen pro Tag', unavailable: 'Keine Daten', empty: 'Keine Favoriten',
    pending: 'Handlungsbedarf', suggested: 'Deine Wahl', clear: 'Keine Blockaden erkannt', inspect: 'Mods prüfen',
    note: 'Tafelnotiz für dieses Profil', noteHint: 'Erinnerung notieren…', failed: 'Notiz nicht gespeichert',
    missing: 'Der Unterschlupf konnte nicht geladen werden. Zurück zu den Startkarten.',
  },
  ru: {
    open: 'Убежище', back: 'Карточки главной', full: 'Все предметы', lite: 'Главное', bare: 'Только фон',
    prev: 'Предыдущий профиль', next: 'Следующий профиль', active: 'Активен', preview: 'Просмотр', openProfile: 'Открыть в профилях',
    week: 'За 7 дней', bars: 'Недавние игровые сеансы по дням', unavailable: 'Нет данных', empty: 'Нет избранного',
    pending: 'Нужно решить', suggested: 'Вам решать', clear: 'Препятствий не найдено', inspect: 'Проверить моды',
    note: 'Запись на доске для этого профиля', noteHint: 'Написать напоминание…', failed: 'Запись не сохранена',
    missing: 'Не удалось загрузить убежище. Вернитесь к карточкам главной страницы.',
  },
  zh: {
    open: '避难所', back: '主页卡片', full: '全部物件', lite: '基本物件', bare: '仅背景',
    prev: '上一个配置', next: '下一个配置', active: '当前', preview: '预览', openProfile: '在配置列表中打开',
    week: '最近七天', bars: '最近每天的游戏次数', unavailable: '暂无数据', empty: '暂无收藏',
    pending: '需要处理', suggested: '由你决定', clear: '未发现阻碍', inspect: '检查模组',
    note: '本配置的黑板便签', noteHint: '写下提醒…', failed: '便签未保存',
    missing: '无法加载避难所。可以返回主页卡片。',
  },
};

export const refugeWords = (language: string) => translations[language.split('-')[0]] ?? en;
