import type { LiveEvent, LiveState } from './live';

type LiveWords = {
  automatic:string;
  autoHint:string;
  stallHint:string;
  around:string;
  before:string;
  absent:string;
  limits:string;
  pathHint:string;
  status: Record<LiveState['status'], string>;
  event: Record<LiveEvent['kind'], string>;
  enable: string;
  disable: string;
  profile: string;
  privacy: string;
  coverage: string;
  partial: string;
  scope: string;
  tcp: string;
  local: string;
  external: string;
  unsupported: string;
  timeline: string;
  clips: string;
  mark: string;
  save: string;
  empty: string;
  full: string;
  clear: string;
  noRecent: string;
  remove: string;
  cancel: string;
  keep: string;
  open: string;
  review: string;
};

const translations: Record<string, LiveWords> = {
  en: {
    status: { off:'Off', waiting:'Waiting for the game', running:'Recording', multiple:'Paused · multiple game clients', error:'Unable to read activity', ended:'Session ended' },
    before:'Before the error · up to 20 s', absent:'No recent context recorded', limits:'These events occurred nearby in time. They do not establish a cause. Studio Link logs activity categories without names, keys or coordinates.', pathHint:'ZombieBuddy failed to read a Workshop ID from a local path. Close the game and start from Studio without a custom -cachedir. Check Java loading again.',
    automatic:'Automatic', autoHint:'While recording, up to 3 automatic clips keep events from up to 20 s before a stall through 20 s after recovery. Nearby stalls share a clip.', stallHint:'Review the delay alongside loading and simulation activity. The timing alone cannot identify a responsible mod.', around:'Activity around the delay',
    event: { stall_wait:'Viewpoint waiting for a frame', stall:'Updates resumed after a delay', inventory:'Inventory expanded', loot:'Loot panel expanded', item_menu:'Item menu requested', world_menu:'World menu requested', map:'Map visible', pause:'Pause menu', vehicle:'In vehicle', play:'Gameplay', zb_path:'ZombieBuddy · Workshop path', game_files:'Game files changed', data_files:'Zomboid data files changed', zb_files:'ZombieBuddy files changed', start:'Game detected', stop:'Game closed', menu:'Main menu', world:'World loaded', zb_excluded:'ZombieBuddy exclusion', lua_error:'Lua error', java_error:'Java exception', network:'External TCP connections', mark:'Your marker', gap:'Gap in recording' },
    enable:'Enable for this profile', disable:'Turn off', profile:'Select a profile to start.',
    privacy:'Keeps event types, counts and times on this PC. No keystrokes, messages or IP addresses.',
    coverage:'Up to 300 events, newest first. Times show when Studio checked. Manual clips save the last minute.',
    partial:'Some events may be missing or unsaved.', scope:'An error or connection alone cannot identify a mod or prove malicious activity.',
    tcp:'Established TCP connections for the game process on Windows', local:'Local', external:'External', unsupported:'TCP data unavailable',
    timeline:'Timeline', clips:'Saved clips', mark:'Add marker', save:'Save last 60 s', empty:'No events recorded.', full:'Remove a clip to save another.',
    noRecent:'No recent events to save.',
    clear:'Clear timeline', remove:'Delete clip', cancel:'Cancel', keep:'Saved clips will stay.', open:'Open in Monitor Center', review:'Check the errors and exclusions against the game log.',
  },
  es: {
    status: { off:'Desactivado', waiting:'Esperando el juego', running:'Grabando', multiple:'En pausa · varios clientes abiertos', error:'No se pudo leer la actividad', ended:'Sesión finalizada' },
    before:'Antes del error · hasta 20 s', absent:'Sin contexto reciente registrado', limits:'La cercanía temporal no demuestra una causa. Studio Link anota categorías de actividad en el registro sin nombres, teclas ni coordenadas.', pathHint:'ZombieBuddy no pudo leer un ID del Workshop desde una ruta local. Cerrá el juego e iniciá desde Studio sin un -cachedir personalizado. Volvé a comprobar la carga de Java.',
    automatic:'Automático', autoHint:'Durante la grabación se guardan hasta 3 clips automáticos con eventos desde 20 s antes de la demora hasta 20 s después de la recuperación. Las demoras cercanas comparten un clip.', stallHint:'Compará la demora con la carga y la simulación. Los tiempos por sí solos no identifican al mod responsable.', around:'Actividad antes y durante la demora',
    event: { stall_wait:'Viewpoint espera un fotograma', stall:'Se reanudaron las actualizaciones tras una demora', inventory:'Inventario desplegado', loot:'Panel de saqueo desplegado', item_menu:'Menú de objeto solicitado', world_menu:'Menú del mundo solicitado', map:'Mapa visible', pause:'Menú de pausa', vehicle:'En vehículo', play:'En partida', zb_path:'ZombieBuddy · ruta del Workshop', game_files:'Archivos del juego modificados', data_files:'Archivos de datos de Zomboid modificados', zb_files:'Archivos de ZombieBuddy modificados', start:'Juego detectado', stop:'Juego cerrado', menu:'Menú principal', world:'Mundo cargado', zb_excluded:'Exclusión de ZombieBuddy', lua_error:'Error de Lua', java_error:'Excepción de Java', network:'Conexiones TCP externas', mark:'Tu marca', gap:'Interrupción del registro' },
    enable:'Activar para este perfil', disable:'Desactivar', profile:'Elegí un perfil para empezar.',
    privacy:'Guarda tipos de eventos, cantidades y horarios en esta PC. No guarda teclas, mensajes ni direcciones IP.',
    coverage:'Hasta 300 eventos, los más recientes primero. La hora indica cuándo comprobó Studio. Los clips manuales guardan el último minuto.',
    partial:'Pueden faltar eventos o haber datos sin guardar.', scope:'Un error o una conexión por sí solos no identifican al mod responsable ni prueban una actividad maliciosa.',
    tcp:'Conexiones TCP establecidas del proceso del juego en Windows', local:'Locales', external:'Externas', unsupported:'Datos TCP no disponibles',
    timeline:'Cronología', clips:'Clips guardados', mark:'Agregar marca', save:'Guardar últimos 60 s', empty:'Todavía no hay eventos.', full:'Eliminá un clip para guardar otro.',
    noRecent:'No hay eventos recientes para guardar.',
    clear:'Borrar cronología', remove:'Eliminar clip', cancel:'Cancelar', keep:'Se conservarán los clips.', open:'Abrir en el centro de monitoreo', review:'Compará los errores y las exclusiones con el registro del juego.',
  },
  pt: {
    status: { off:'Desativado', waiting:'Aguardando o jogo', running:'Gravando', multiple:'Pausado · vários clientes abertos', error:'Não foi possível ler a atividade', ended:'Sessão encerrada' },
    before:'Antes do erro · até 20 s', absent:'Sem contexto recente registrado', limits:'Eventos próximos no tempo não comprovam a causa. O Studio Link registra categorias de atividade sem nomes, teclas ou coordenadas.', pathHint:'O ZombieBuddy não conseguiu ler um ID do Workshop pelo caminho local. Feche o jogo e inicie pelo Studio sem -cachedir personalizado. Verifique o carregamento do Java novamente.',
    automatic:'Automático', autoHint:'Durante a gravação, até 3 clipes automáticos guardam eventos de até 20 s antes do atraso até 20 s após a recuperação. Atrasos próximos compartilham um clipe.', stallHint:'Compare o atraso com o carregamento e a simulação. O tempo por si só não identifica o mod responsável.', around:'Atividade antes e durante o atraso',
    event: { stall_wait:'Viewpoint aguarda um quadro', stall:'Atualizações retomadas após um atraso', inventory:'Inventário expandido', loot:'Painel de saque aberto', item_menu:'Menu de item solicitado', world_menu:'Menu do mundo solicitado', map:'Mapa visível', pause:'Menu de pausa', vehicle:'Em veículo', play:'Em partida', zb_path:'ZombieBuddy · caminho do Workshop', game_files:'Arquivos do jogo alterados', data_files:'Arquivos de dados do Zomboid alterados', zb_files:'Arquivos do ZombieBuddy alterados', start:'Jogo detectado', stop:'Jogo fechado', menu:'Menu principal', world:'Mundo carregado', zb_excluded:'Bloqueio do ZombieBuddy', lua_error:'Erro de Lua', java_error:'Exceção de Java', network:'Conexões TCP externas', mark:'Sua marca', gap:'Interrupção no registro' },
    enable:'Ativar para este perfil', disable:'Desativar', profile:'Escolha um perfil para começar.',
    privacy:'Salva tipos de eventos, contagens e horários neste PC. Não salva teclas, mensagens nem endereços IP.',
    coverage:'Até 300 eventos, os mais recentes primeiro. A hora indica quando o Studio verificou. Clipes manuais salvam o último minuto.',
    partial:'Alguns eventos podem estar ausentes ou não ter sido salvos.', scope:'Um erro ou uma conexão por si só não identifica um mod nem comprova atividade maliciosa.',
    tcp:'Conexões TCP estabelecidas do processo do jogo no Windows', local:'Locais', external:'Externas', unsupported:'Dados TCP indisponíveis',
    timeline:'Linha do tempo', clips:'Clipes salvos', mark:'Adicionar marca', save:'Salvar últimos 60 s', empty:'Nenhum evento registrado.', full:'Exclua um clipe para salvar outro.',
    noRecent:'Nenhum evento recente para salvar.',
    clear:'Limpar linha do tempo', remove:'Excluir clipe', cancel:'Cancelar', keep:'Os clipes salvos serão mantidos.', open:'Abrir na central de monitoramento', review:'Compare os erros e as exclusões com o registro do jogo.',
  },
  fr: {
    status: { off:'Désactivé', waiting:'En attente du jeu', running:'Enregistrement', multiple:'En pause · plusieurs clients ouverts', error:'Lecture de l’activité impossible', ended:'Session terminée' },
    before:'Avant l’erreur · jusqu’à 20 s', absent:'Aucun contexte récent enregistré', limits:'La proximité temporelle ne prouve pas la cause. Studio Link journalise les catégories d’activité sans noms, touches ni coordonnées.', pathHint:'ZombieBuddy n’a pas pu lire un identifiant Workshop depuis un chemin local. Fermez le jeu et lancez-le depuis Studio sans -cachedir personnalisé. Revérifiez le chargement Java.',
    automatic:'Automatique', autoHint:'Pendant l’enregistrement, jusqu’à 3 extraits automatiques conservent les événements de 20 s avant le retard à 20 s après la reprise. Les retards rapprochés sont regroupés.', stallHint:'Comparez le retard avec le chargement et la simulation. Les horaires seuls ne permettent pas d’identifier un mod responsable.', around:'Activité avant et pendant le retard',
    event: { stall_wait:'Viewpoint attend une image', stall:'Reprise des mises à jour après un retard', inventory:'Inventaire déplié', loot:'Butin déplié', item_menu:'Menu d’objet demandé', world_menu:'Menu du monde demandé', map:'Carte visible', pause:'Menu de pause', vehicle:'En véhicule', play:'En jeu', zb_path:'ZombieBuddy · chemin Workshop', game_files:'Fichiers du jeu modifiés', data_files:'Fichiers de données de Zomboid modifiés', zb_files:'Fichiers de ZombieBuddy modifiés', start:'Jeu détecté', stop:'Jeu fermé', menu:'Menu principal', world:'Monde chargé', zb_excluded:'Exclusion par ZombieBuddy', lua_error:'Erreur Lua', java_error:'Exception Java', network:'Connexions TCP externes', mark:'Votre repère', gap:'Lacune dans le journal' },
    enable:'Activer pour ce profil', disable:'Désactiver', profile:'Sélectionnez un profil pour commencer.',
    privacy:'Seuls les types d’événements, les compteurs et les heures sont conservés sur ce PC. Aucune touche, aucun message ni adresse IP.',
    coverage:'Jusqu’à 300 événements, les plus récents en premier. Les heures indiquent les contrôles de Studio. Les extraits manuels gardent la dernière minute.',
    partial:'Certains événements peuvent manquer ou ne pas avoir été enregistrés.', scope:'Une erreur ou une connexion seule ne permet ni d’identifier un mod ni de prouver une activité malveillante.',
    tcp:'Connexions TCP établies du processus du jeu sous Windows', local:'Locales', external:'Externes', unsupported:'Données TCP indisponibles',
    timeline:'Chronologie', clips:'Extraits enregistrés', mark:'Placer un repère', save:'Garder les 60 dernières s', empty:'Aucun événement enregistré.', full:'Supprimez un extrait pour en garder un autre.',
    noRecent:'Aucun événement récent à enregistrer.',
    clear:'Effacer la chronologie', remove:'Supprimer l’extrait', cancel:'Annuler', keep:'Les extraits seront conservés.', open:'Ouvrir le centre de surveillance', review:'Comparez les erreurs et exclusions au journal du jeu.',
  },
  de: {
    status: { off:'Aus', waiting:'Warte auf das Spiel', running:'Aufzeichnung läuft', multiple:'Pausiert · mehrere Spielclients', error:'Aktivität nicht lesbar', ended:'Sitzung beendet' },
    before:'Vor dem Fehler · bis zu 20 s', absent:'Kein aktueller Kontext erfasst', limits:'Zeitliche Nähe belegt keine Ursache. Studio Link protokolliert Aktivitätsarten ohne Namen, Tasten oder Koordinaten.', pathHint:'ZombieBuddy konnte aus einem lokalen Pfad keine Workshop-ID lesen. Spiel schließen und über Studio ohne eigenes -cachedir starten. Java-Ladevorgang erneut prüfen.',
    automatic:'Automatisch', autoHint:'Bei der Aufzeichnung sichern bis zu 3 automatische Clips Ereignisse von 20 s vor der Verzögerung bis 20 s nach der Erholung. Zeitnahe Verzögerungen teilen sich einen Clip.', stallHint:'Vergleiche die Verzögerung mit dem Laden und der Simulation. Die Zeit allein zeigt keine verantwortliche Mod an.', around:'Aktivität vor und während der Verzögerung',
    event: { stall_wait:'Viewpoint wartet auf ein Bild', stall:'Aktualisierungen nach Verzögerung fortgesetzt', inventory:'Inventar geöffnet', loot:'Beutefenster geöffnet', item_menu:'Gegenstandsmenü angefordert', world_menu:'Weltmenü angefordert', map:'Karte sichtbar', pause:'Pausenmenü', vehicle:'Im Fahrzeug', play:'Im Spiel', zb_path:'ZombieBuddy · Workshop-Pfad', game_files:'Geänderte Spieldateien', data_files:'Geänderte Zomboid-Datendateien', zb_files:'Geänderte ZombieBuddy-Dateien', start:'Spiel erkannt', stop:'Spiel geschlossen', menu:'Hauptmenü', world:'Welt geladen', zb_excluded:'Von ZombieBuddy ausgeschlossen', lua_error:'Lua-Fehler', java_error:'Java-Ausnahme', network:'Externe TCP-Verbindungen', mark:'Deine Markierung', gap:'Lücke in der Aufzeichnung' },
    enable:'Für dieses Profil aktivieren', disable:'Ausschalten', profile:'Wähle zuerst ein Profil aus.',
    privacy:'Speichert Ereignistypen, Anzahl und Uhrzeit auf diesem PC. Keine Tasteneingaben, Nachrichten oder IP-Adressen.',
    coverage:'Bis zu 300 Ereignisse, neueste zuerst. Die Uhrzeiten zeigen, wann Studio geprüft hat. Manuelle Clips sichern die letzte Minute.',
    partial:'Einige Ereignisse fehlen möglicherweise oder wurden nicht gespeichert.', scope:'Ein Fehler oder eine Verbindung allein identifiziert keine bestimmte Mod und belegt kein schädliches Verhalten.',
    tcp:'Bestehende TCP-Verbindungen des Spielprozesses unter Windows', local:'Lokal', external:'Extern', unsupported:'TCP-Daten nicht verfügbar',
    timeline:'Zeitverlauf', clips:'Gespeicherte Clips', mark:'Markierung setzen', save:'Letzte 60 s speichern', empty:'Keine Ereignisse erfasst.', full:'Lösche einen Clip, um einen weiteren zu speichern.',
    noRecent:'Keine aktuellen Ereignisse zum Speichern.',
    clear:'Verlauf löschen', remove:'Clip löschen', cancel:'Abbrechen', keep:'Gespeicherte Clips bleiben erhalten.', open:'Im Monitor öffnen', review:'Vergleiche Fehler und Ausschlüsse mit dem Spielprotokoll.',
  },
  ru: {
    status: { off:'Выключено', waiting:'Ожидание игры', running:'Идёт запись', multiple:'Пауза · открыто несколько клиентов', error:'Не удалось прочитать данные', ended:'Сеанс завершён' },
    before:'До ошибки · до 20 с', absent:'Нет недавних данных', limits:'Близость событий по времени не доказывает причину. Studio Link пишет в журнал типы действий без имён, клавиш и координат.', pathHint:'ZombieBuddy не смог прочитать ID Workshop из локального пути. Закройте игру и запустите через Studio без своего -cachedir. Снова проверьте загрузку Java.',
    automatic:'Автоматически', autoHint:'Во время записи сохраняется до 3 автофрагментов с событиями за 20 с до задержки и до 20 с после восстановления. Близкие задержки объединяются.', stallHint:'Сопоставьте задержку с загрузкой и симуляцией. Одного совпадения по времени недостаточно, чтобы определить виновный мод.', around:'Действия до и во время задержки',
    event: { stall_wait:'Viewpoint ожидает кадр', stall:'Обновления возобновились после задержки', inventory:'Инвентарь развёрнут', loot:'Панель добычи открыта', item_menu:'Запрос меню предмета', world_menu:'Запрос меню мира', map:'Карта открыта', pause:'Меню паузы', vehicle:'В машине', play:'В игре', zb_path:'ZombieBuddy · путь Workshop', game_files:'Изменено файлов игры', data_files:'Изменено файлов данных Zomboid', zb_files:'Изменено файлов ZombieBuddy', start:'Игра обнаружена', stop:'Игра закрыта', menu:'Главное меню', world:'Мир загружен', zb_excluded:'Исключение из загрузки ZombieBuddy', lua_error:'Ошибка Lua', java_error:'Исключение Java', network:'Внешние TCP-соединения', mark:'Ваша метка', gap:'Пропуск в записи' },
    enable:'Включить для профиля', disable:'Выключить', profile:'Сначала выберите профиль.',
    privacy:'На этом ПК сохраняются типы событий, их количество и время. Нажатия клавиш, сообщения и IP-адреса не записываются.',
    coverage:'До 300 событий, сначала новые. Время соответствует проверке Studio. Вручную сохраняется последняя минута.',
    partial:'Некоторые события могут отсутствовать или не сохраниться.', scope:'Ошибка или соединение сами по себе не указывают на конкретный мод и не доказывают вредоносность.',
    tcp:'Установленные TCP-соединения процесса игры в Windows', local:'Локальные', external:'Внешние', unsupported:'Данные TCP недоступны',
    timeline:'Хронология', clips:'Сохранённые фрагменты', mark:'Добавить метку', save:'Сохранить последние 60 с', empty:'Нет записанных событий.', full:'Удалите фрагмент, чтобы сохранить новый.',
    noRecent:'Нет недавних событий для сохранения.',
    clear:'Очистить историю', remove:'Удалить фрагмент', cancel:'Отмена', keep:'Фрагменты сохранятся.', open:'Открыть в центре мониторинга', review:'Сравните ошибки и исключённые моды с журналом игры.',
  },
  zh: {
    status: { off:'已关闭', waiting:'等待游戏启动', running:'正在记录', multiple:'已暂停 · 检测到多个客户端', error:'无法读取活动', ended:'会话已结束' },
    before:'错误前最多 20 秒', absent:'没有近期上下文记录', limits:'时间接近不代表存在因果关系。Studio Link 仅记录活动类别，不记录名称、按键或坐标。', pathHint:'ZombieBuddy 无法从本地路径读取创意工坊 ID。请关闭游戏，从 Studio 启动，不指定自定义 -cachedir。再次检查 Java 加载情况。',
    automatic:'自动', autoHint:'录制期间最多自动保存 3 个片段，涵盖延迟前 20 秒至恢复后 20 秒的事件。时间接近的延迟会合并保存。', stallHint:'请对照加载与模拟活动检查延迟。仅凭时间无法判定哪个模组引起了延迟。', around:'延迟前及期间的活动',
    event: { stall_wait:'Viewpoint 正在等待画面帧', stall:'延迟后已恢复更新', inventory:'物品栏已展开', loot:'拾取面板已展开', item_menu:'请求物品菜单', world_menu:'请求场景菜单', map:'地图已显示', pause:'暂停菜单', vehicle:'车内', play:'游戏中', zb_path:'ZombieBuddy · 创意工坊路径', game_files:'游戏文件更改', data_files:'Zomboid 数据文件更改', zb_files:'ZombieBuddy 文件更改', start:'检测到游戏', stop:'游戏已关闭', menu:'主菜单', world:'世界加载完成', zb_excluded:'ZombieBuddy 已排除', lua_error:'Lua 错误', java_error:'Java 异常', network:'外部 TCP 连接', mark:'你的标记', gap:'记录中断' },
    enable:'为此配置启用', disable:'关闭', profile:'请先选择配置。',
    privacy:'仅在本机保存事件类型、次数和时间。不记录按键、消息或 IP 地址。',
    coverage:'最多显示 300 个事件，最新的排在最前。时间为 Studio 的检查时间。手动保存的片段记录最近一分钟。',
    partial:'部分事件可能缺失或未保存。', scope:'仅凭错误或连接无法确定相关模组，也不能证明存在恶意行为。',
    tcp:'Windows 游戏进程已建立的 TCP 连接', local:'本地', external:'外部', unsupported:'无法获取 TCP 数据',
    timeline:'时间线', clips:'已保存的片段', mark:'添加标记', save:'保存最近 60 秒', empty:'尚未记录事件。', full:'请先删除一个片段。',
    noRecent:'没有可保存的近期事件。',
    clear:'清空时间线', remove:'删除片段', cancel:'取消', keep:'已保存的片段将保留。', open:'在监控中心打开', review:'请对照游戏日志检查错误及排除记录。',
  },
};

export const liveWords = (language: string) => translations[language.split('-')[0]] ?? translations.en;

