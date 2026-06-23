/**
 * 分块处理器 — 将单个文件拆分为多份简历
 */

const XLSX = require('xlsx');
const { parseResumeFromText } = require('./parseResumeFromText');

function chunkExcel(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const chunks = [];

  const headerMap = {
    '姓名': 'name', '名字': 'name', 'name': 'name', '候选人': 'name',
    '电话': 'phone', '手机': 'phone', '联系方式': 'phone', 'phone': 'phone', 'mobile': 'phone', 'tel': 'phone',
    '邮箱': 'email', '邮件': 'email', 'email': 'email', 'e-mail': 'email',
    '性别': 'gender', 'gender': 'gender',
    '年龄': 'age', 'age': 'age',
    '城市': 'location', '所在地': 'location', '现居': 'location', 'location': 'location', '地点': 'location',
    '学历': 'degree', '最高学历': 'degree', 'degree': 'degree',
    '学校': 'school', '毕业院校': 'school', 'school': 'school',
    '专业': 'major', 'major': 'major',
    '公司': 'company', '当前公司': 'company', '公司名称': 'company', 'company': 'company',
    '职位': 'position', '当前职位': 'position', '岗位': 'position', 'position': 'position',
    '技能': 'skills', '专业技能': 'skills', 'skills': 'skills',
    '期望薪资': 'expectedSalary', '薪资要求': 'expectedSalary',
    '来源': 'source', '渠道': 'source',
    '工作经验': 'workYears', '工作年限': 'workYears',
    '备注': 'notes', 'note': 'notes', 'remark': 'notes',
    '自我评价': 'selfEvaluation', '简介': 'selfEvaluation',
  };

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length < 2) continue;

    const rawHeaders = rows[0].map(h => String(h || '').trim().toLowerCase());
    const mappedHeaders = rawHeaders.map(h => headerMap[h] || h);

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every(c => c == null || String(c).trim() === '')) continue;

      const record = {};
      for (let j = 0; j < mappedHeaders.length; j++) {
        const key = mappedHeaders[j];
        const val = row[j] != null ? String(row[j]).trim() : '';
        if (val) record[key] = val;
      }

      if (record.name || record['姓名']) {
        if (!record.name && record['姓名']) record.name = record['姓名'];
        if (typeof record.skills === 'string') {
          record.skills = record.skills.split(/[,，、;；\/]/).map(s => ({ name: s.trim(), level: 'intermediate' })).filter(s => s.name);
        } else if (!record.skills) {
          record.skills = [];
        }
        if (typeof record.age === 'string') {
          const num = parseInt(record.age);
          if (!isNaN(num)) record.age = num;
        }
        const textParts = [];
        for (const [k, v] of Object.entries(record)) {
          if (k === 'skills') continue;
          textParts.push(`${k}: ${v}`);
        }
        record.rawContent = textParts.join('\n');

        chunks.push({ chunkIndex: chunks.length, source: 'excel', sheetName, rowIndex: i, data: record });
      }
    }
  }

  return chunks;
}

function chunkText(text) {
  if (!text || !text.trim()) return [];

  const chunks = [];
  const separatorPattern = /(?:\n\s*\n\s*\n)+|(?:\n[-=*~#]{3,}\n)|(?:\n[=-]{3,}\n)/g;
  const parts = text.split(separatorPattern).map(p => p.trim()).filter(p => p.length > 10);

  if (parts.length <= 1) {
    const parsed = parseResumeFromText(text);
    chunks.push({ chunkIndex: 0, source: 'text', data: { name: parsed.name || '未识别姓名', ...parsed }, rawContent: text });
  } else {
    for (let i = 0; i < parts.length; i++) {
      const parsed = parseResumeFromText(parts[i]);
      chunks.push({ chunkIndex: i, source: 'text', data: { name: parsed.name || `简历${i + 1}`, ...parsed }, rawContent: parts[i] });
    }
  }

  return chunks;
}

module.exports = { chunkExcel, chunkText };
