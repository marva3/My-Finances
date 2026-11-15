import ExcelJS from 'exceljs/dist/exceljs.min.js';

export const excelMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const colors = {
  income: ['FFDCFCE7', 'FF166534'],
  expense: ['FFFEE2E2', 'FF991B1B'],
};

export async function operationsWorkbook(operations, getAccount, categoryLabel, t) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t('Операции'), {views: [{state: 'frozen', ySplit: 1}]});
  sheet.columns = [
    [t('Дата'), 15], [t('Тип'), 21], [t('Счёт'), 23], [t('Валюта'), 10],
    [t('Сумма'), 16], [t('Категория'), 23], [t('Заметка'), 38],
    [t('Счёт получателя'), 24], [t('Зачислено'), 16],
  ].map(([header, width]) => ({header, width}));
  sheet.getRow(1).font = {bold: true, color: {argb: 'FFFFFFFF'}};
  sheet.getRow(1).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF273762'}};
  sheet.getColumn(1).numFmt = 'yyyy-mm-dd';
  for (const column of [5, 9]) sheet.getColumn(column).numFmt = '#,##0.00';
  const days = new Map();
  for (const operation of operations) {
    if (!days.has(operation.occurred_on)) days.set(operation.occurred_on, []);
    days.get(operation.occurred_on).push(operation);
  }
  const names = {income: t('Доход'), expense: t('Расход'), transfer: t('Перевод')};
  for (const [day, rows] of [...days].sort(([a], [b]) => b.localeCompare(a))) {
    const date = new Date(day + 'T00:00:00Z');
    const totals = new Map();
    for (const operation of rows) {
      const source = getAccount(operation.account_id);
      const target = getAccount(operation.to_account_id);
      const currency = source?.currency ?? '';
      const minor = Number(operation.amount_minor);
      const signed = operation.kind === 'expense' ? -minor : minor;
      const row = sheet.addRow([
        date, names[operation.kind], source?.name, currency, signed / 100,
        categoryLabel(operation.category), operation.note, target?.name,
        operation.received_minor == null ? null : Number(operation.received_minor) / 100,
      ]);
      const palette = colors[operation.kind];
      if (palette) {
        row.getCell(5).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: palette[0]}};
        row.getCell(5).font = {color: {argb: palette[1]}};
        totals.set(currency, (totals.get(currency) ?? 0) + signed);
      }
    }
    for (const [currency, total] of totals) {
      const row = sheet.addRow([date, t('Итог за день'), null, currency, total / 100]);
      row.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFFFFFFF'}};
      row.font = {bold: true};
      row.border = {top: {style: 'thin', color: {argb: 'FFB8C3D6'}}};
    }
  }
  return workbook.xlsx.writeBuffer();
}
