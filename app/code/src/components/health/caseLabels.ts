const labels = {
  en: ['Cards', 'Cases', 'Show all', 'Collapse'],
  es: ['Tarjetas', 'Casos', 'Mostrar todos', 'Contraer'],
  de: ['Karten', 'Fälle', 'Alle anzeigen', 'Einklappen'],
  fr: ['Cartes', 'Cas', 'Tout afficher', 'Replier'],
  pt: ['Cartões', 'Casos', 'Mostrar todos', 'Recolher'],
  ru: ['Карточки', 'Случаи', 'Показать все', 'Свернуть'],
  zh: ['卡片', '条目', '显示全部', '收起'],
};

export const caseLabels = (language: string) => labels[language.split('-')[0] as keyof typeof labels] ?? labels.en;
