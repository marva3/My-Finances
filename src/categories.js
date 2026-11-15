const expenseGroups = [
  ['Еда', ['Еда', 'Продукты', 'Кафе и рестораны', 'Напитки']],
  ['Дом и счета', ['Жильё', 'Коммунальные услуги', 'Связь и интернет', 'Дом и ремонт', 'Страхование', 'Налоги и сборы']],
  ['Транспорт', ['Транспорт', 'Такси и каршеринг', 'Топливо и парковка', 'Путешествия']],
  ['Покупки и семья', ['Покупки', 'Одежда и обувь', 'Дети и семья', 'Питомцы']],
  ['Здоровье и досуг', ['Здоровье', 'Спорт', 'Образование', 'Развлечения', 'Подписки']],
  ['Другое', ['Другое', 'Благотворительность']],
];
const incomeGroups = [
  ['Работа', ['Зарплата', 'Подработка', 'Фриланс', 'Премии']],
  ['Доход от активов', ['Продажи', 'Арендный доход', 'Проценты', 'Дивиденды']],
  ['Другое', ['Подарки', 'Возвраты', 'Стипендия', 'Пенсия и пособия', 'Другое']],
];

export function categoryGroups(kind, savedCategories = []) {
  const groups = kind === 'income' ? incomeGroups : expenseGroups;
  const defaults = new Set(groups.flatMap(([, categories]) => categories));
  const custom = [...new Set(savedCategories)].filter(category => category && !defaults.has(category));
  return custom.length ? [...groups, ['Свои категории', custom]] : groups;
}

export function categorySearchText(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}
