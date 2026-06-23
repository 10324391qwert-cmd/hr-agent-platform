/**
 * Parser 模块汇总导出
 */

const { parseResumeFromText } = require('./parseResumeFromText');
const { parsePDF, parseDOCX, parseExcel } = require('./fileParser');
const { chunkExcel, chunkText } = require('./chunkParser');

module.exports = { parseResumeFromText, parsePDF, parseDOCX, parseExcel, chunkExcel, chunkText };
