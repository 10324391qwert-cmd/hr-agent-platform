/**
 * 文件解析器 — PDF / DOCX / Excel
 */

const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');

async function parsePDF(buffer) {
  const data = await pdfParse(buffer);
  return data.text || '';
}

async function parseDOCX(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return result.value || '';
}

function parseExcel(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const texts = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    for (const row of rows) {
      const line = row.filter(c => c != null).map(c => String(c)).join('\t');
      if (line.trim()) texts.push(line);
    }
  }
  return texts.join('\n');
}

module.exports = { parsePDF, parseDOCX, parseExcel };
