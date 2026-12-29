type Language = {
  flags:[string,string,string];
  main:[string,string,string,string,string,string,string];
  status:[string,string,string,string,string,string,string];
  report:[string,string,string,string,string,string,string,string,string,string,string];
  files:[string,string,string,string,string,string];
  risks:[string,string,string,string];
  sources:[string,string,string,string];
};
const labels:Record<string,Language> = {
  en:{
    flags:['Review','Only part of the evidence or host list is shown.','No earlier distinct version for comparison'],
    main:['Inspect files','Open report','File analysis','Scan again','Static analysis finds code patterns. It does not prove that code ran or that a mod is safe.','Results from this session','Choose a report'],
    status:['Checking local files…','Download the mod first to inspect its files.','Could not read the mod. Check the installation and try again.','Another check is running. Try again shortly.','Incomplete. Some files could not be checked.','No patterns detected in the files checked.','Files checked'],
    report:['First complete check','Content changed','Same content','Compared with','Possible capabilities','New indicators','No longer detected','Host names in the code, not observed connections','Evidence','Analysis version','No change in detected capabilities'],
    files:['Java code','Java analysis incomplete','Check the file name','Common native file name','Native executable','External script'],
    risks:['High','Medium','Low','Information'],
    sources:['Workshop','Local','Upload folder','Another copy takes priority'],
  },
  es:{
    flags:['Para revisar','Se muestra solo parte de la evidencia o de los hosts.','Sin otra versión anterior para comparar'],
    main:['Analizar archivos','Abrir informe','Análisis de archivos','Volver a analizar','El análisis estático reconoce patrones en el código. No demuestra que se hayan ejecutado ni que el mod sea seguro.','Resultados de esta sesión','Elegí un informe'],
    status:['Revisando archivos locales…','Descargá el mod para analizar sus archivos.','No se pudo leer el mod. Revisá la instalación y volvé a intentarlo.','Hay otro análisis en curso. Probá de nuevo en un momento.','Análisis incompleto. Algunos archivos no se pudieron revisar.','Sin patrones detectados en los archivos revisados.','Archivos revisados'],
    report:['Primer análisis completo','Cambió el contenido','Mismo contenido','Comparado con','Capacidades posibles','Indicios nuevos','Ya no se detectan','Nombres de host en el código, sin constancia de conexión','Evidencia','Versión del análisis','Sin cambios en las capacidades detectadas'],
    files:['Código Java','Análisis de Java incompleto','Revisá el nombre del archivo','Nombre habitual de archivo nativo','Ejecutable nativo','Script externo'],
    risks:['Alto','Medio','Bajo','Información'],
    sources:['Workshop','Local','Carpeta de publicación','Otra copia tiene prioridad'],
  },
  pt:{
    flags:['Para revisar','Apenas parte das evidências ou dos hosts é exibida.','Sem outra versão anterior para comparar'],
    main:['Analisar arquivos','Abrir relatório','Análise de arquivos','Analisar de novo','A análise estática identifica padrões no código. Não comprova que o código foi executado nem que o mod é seguro.','Resultados desta sessão','Escolha um relatório'],
    status:['Verificando arquivos locais…','Baixe o mod para analisar os arquivos.','Não foi possível ler o mod. Verifique a instalação e tente novamente.','Outra verificação está em andamento. Tente novamente em instantes.','Análise incompleta. Alguns arquivos não puderam ser verificados.','Nenhum padrão detectado nos arquivos verificados.','Arquivos verificados'],
    report:['Primeira análise completa','Conteúdo alterado','Mesmo conteúdo','Comparado com','Possíveis recursos','Novos indícios','Não são mais detectados','Nomes de host no código, sem comprovação de conexão','Evidências','Versão da análise','Nenhuma mudança nos recursos detectados'],
    files:['Código Java','Análise de Java incompleta','Confira o nome do arquivo','Nome comum de arquivo nativo','Executável nativo','Script externo'],
    risks:['Alto','Médio','Baixo','Informação'],
    sources:['Workshop','Local','Pasta de publicação','Outra cópia tem prioridade'],
  },
  de:{
    flags:['Zur Prüfung','Nur ein Teil der Fundstellen oder Hostnamen wird angezeigt.','Keine andere frühere Version zum Vergleich'],
    main:['Dateien prüfen','Bericht öffnen','Dateianalyse','Erneut prüfen','Die statische Analyse erkennt Codemuster. Sie belegt weder die Ausführung noch die Sicherheit einer Mod.','Ergebnisse dieser Sitzung','Bericht wählen'],
    status:['Lokale Dateien werden geprüft…','Zum Prüfen zuerst die Mod herunterladen.','Mod konnte nicht gelesen werden. Installation prüfen und erneut versuchen.','Eine andere Prüfung läuft. Gleich erneut versuchen.','Unvollständig. Einige Dateien konnten nicht geprüft werden.','Keine Muster in den geprüften Dateien erkannt.','Geprüfte Dateien'],
    report:['Erste vollständige Prüfung','Inhalt geändert','Gleicher Inhalt','Vergleich mit','Mögliche Funktionen','Neue Hinweise','Nicht mehr erkannt','Hostnamen im Code, kein Nachweis für Verbindungen','Fundstellen','Analyseversion','Keine Änderung der erkannten Funktionen'],
    files:['Java-Code','Java-Analyse unvollständig','Dateinamen prüfen','Üblicher Name einer nativen Datei','Native ausführbare Datei','Externes Skript'],
    risks:['Hoch','Mittel','Niedrig','Information'],
    sources:['Workshop','Lokal','Upload-Ordner','Eine andere Kopie hat Vorrang'],
  },
  fr:{
    flags:['À vérifier','Seule une partie des éléments relevés ou des hôtes est affichée.','Aucune version antérieure différente à comparer'],
    main:['Analyser les fichiers','Ouvrir le rapport','Analyse des fichiers','Relancer l’analyse','L’analyse statique repère des motifs dans le code. Elle ne prouve ni son exécution ni la sécurité du mod.','Résultats de cette session','Choisir un rapport'],
    status:['Vérification des fichiers locaux…','Téléchargez le mod pour analyser ses fichiers.','Lecture du mod impossible. Vérifiez l’installation et réessayez.','Une autre analyse est en cours. Réessayez dans un instant.','Analyse incomplète. Certains fichiers n’ont pas pu être vérifiés.','Aucun motif détecté dans les fichiers vérifiés.','Fichiers vérifiés'],
    report:['Première analyse complète','Contenu modifié','Contenu identique','Comparaison avec','Fonctions possibles','Nouveaux indices','Ne sont plus détectés','Noms d’hôte dans le code, sans preuve de connexion','Éléments relevés','Version de l’analyse','Aucun changement dans les fonctions détectées'],
    files:['Code Java','Analyse Java incomplète','Vérifier le nom du fichier','Nom habituel de fichier natif','Exécutable natif','Script externe'],
    risks:['Élevé','Moyen','Faible','Information'],
    sources:['Workshop','Local','Dossier de publication','Une autre copie est prioritaire'],
  },
  ru:{
    flags:['На проверку','Показана лишь часть найденных признаков или хостов.','Другой версии для сравнения нет'],
    main:['Проверить файлы','Открыть отчёт','Анализ файлов','Проверить снова','Статический анализ выявляет признаки в коде. Он не доказывает, что код выполнялся или что мод безопасен.','Результаты сеанса','Выберите отчёт'],
    status:['Проверка локальных файлов…','Сначала загрузите мод для проверки файлов.','Не удалось прочитать мод. Проверьте установку и повторите попытку.','Другая проверка ещё идёт. Повторите попытку позже.','Проверка неполная. Некоторые файлы не удалось проверить.','В проверенных файлах признаков не обнаружено.','Проверено файлов'],
    report:['Первая полная проверка','Содержимое изменилось','Содержимое не изменилось','Сравнение с','Возможные действия','Новые признаки','Больше не обнаружены','Имена хостов в коде не доказывают факт подключения','Обнаруженные признаки','Версия анализа','Изменений в обнаруженных возможностях нет'],
    files:['Код Java','Анализ Java неполный','Проверьте имя файла','Типичное имя нативного файла','Нативный исполняемый файл','Внешний скрипт'],
    risks:['Высокий','Средний','Низкий','Информация'],
    sources:['Мастерская','Локальный','Папка публикации','Другая копия имеет приоритет'],
  },
  zh:{
    flags:['待检查','仅显示部分检测依据或主机名。','没有其他历史版本可供比较'],
    main:['分析文件','打开报告','文件分析','重新分析','静态分析只能识别代码特征，不能证明代码已运行或模组安全。','本次会话的结果','选择报告'],
    status:['正在检查本地文件…','请先下载模组再分析文件。','无法读取模组。请检查安装情况后重试。','另一项检查正在进行，请稍后重试。','分析不完整，部分文件无法检查。','在已检查的文件中未检测到特征。','已检查的文件'],
    report:['首次完整检查','内容已更改','内容未变','比较基准','可能具备的能力','新发现的特征','未再检测到','代码中的主机名，不能证明已连接','检测依据','分析版本','检测到的能力未变'],
    files:['Java 代码','Java 分析不完整','检查文件名','常见原生文件名','原生可执行文件','外部脚本'],
    risks:['高','中','低','信息'],
    sources:['创意工坊','本地','发布文件夹','其他副本优先'],
  },
};

export const scanWords=(lang:string)=>labels[lang.split('-')[0]]??labels.en;
