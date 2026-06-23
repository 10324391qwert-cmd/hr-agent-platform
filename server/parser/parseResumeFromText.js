/**
 * 简历文本智能解析
 * 从原始文本中提取姓名、电话、邮箱、教育经历、工作经历、技能等
 */

function parseResumeFromText(text) {
  if (!text || !text.trim()) return {};
  const result = {};

  // 姓名：常见简历格式
  const nameMatch = text.match(/(?:姓\s*名|名\s*字|Name)\s*[:：]\s*(.+)/i)
    || text.match(/^([\u4e00-\u9fa5]{2,4})\s*$/m)
    || text.match(/^([\u4e00-\u9fa5]{2,4})\s*[|｜\t]/m);
  if (nameMatch) result.name = nameMatch[1].trim();

  // 电话
  const phoneMatch = text.match(/(?:电话|手机|联系方式|联系电话|Phone|Tel|Mobile|电话号码)\s*[:：]?\s*(1[3-9]\d{9})/)
    || text.match(/(1[3-9]\d{9})/);
  if (phoneMatch) result.phone = phoneMatch[1];

  // 邮箱
  const emailMatch = text.match(/(?:邮箱|邮件|电子邮件|Email|E-mail|邮箱地址)\s*[:：]?\s*([\w.-]+@[\w.-]+\.\w+)/)
    || text.match(/([\w.-]+@[\w.-]+\.\w+)/);
  if (emailMatch) result.email = emailMatch[1];

  // 性别
  const genderMatch = text.match(/(?:性别|Gender)\s*[:：]\s*(男|女|M|F)/i);
  if (genderMatch) result.gender = genderMatch[1] === '男' || genderMatch[1].toUpperCase() === 'M' ? '男' : '女';

  // 年龄
  const ageMatch = text.match(/(?:年龄|Age)\s*[:：]\s*(\d{2})/);
  if (ageMatch) result.age = parseInt(ageMatch[1]);

  // 所在地
  const locationMatch = text.match(/(?:所在城市|所在地|现居|城市|City|Location)\s*[:：]\s*(.+)/i);
  if (locationMatch) result.location = locationMatch[1].trim().substring(0, 20);

  // ============================================================
  // 教育经历提取 - 多策略
  // ============================================================
  const education = [];

  const eduSectionMatch = text.match(/(?:教育经历|教育背景|学历背景|Education|Educational Background)[：:\s]*\n([\s\S]*?)(?=\n(?:工作经历|工作背景|工作经验|实习经历|项目经历|专业技能|自我评价|Work Experience|Projects|Skills|自我)|$)/i);
  if (eduSectionMatch) {
    const eduText = eduSectionMatch[1];
    const lines = eduText.split('\n').map(l => l.trim()).filter(l => l);
    let currentEdu = null;
    for (const line of lines) {
      const fullLine = line.match(/(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)\s+([\u4e00-\u9fa5\w]+(?:大学|学院|学校|School|University|Institute|College))\s+([\u4e00-\u9fa5\w]+.*?)?\s*(本科|硕士|博士|大专|专科|高职|中专|中技|研究生|MBA|Bachelor|Master|PhD|Doctor)?\s*$/i);
      const schoolTime = line.match(/([\u4e00-\u9fa5\w]+(?:大学|学院|学校|School|University|Institute|College))\s+(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)/i);

      if (fullLine || schoolTime) {
        if (currentEdu) education.push(currentEdu);
        const m = fullLine || schoolTime;
        const isTimeFirst = !!fullLine;
        let major = '';
        let degree = '';
        if (isTimeFirst) {
          degree = m[5] || '';
          major = (m[4] || '').replace(/\s*(本科|硕士|博士|大专|专科|高职|中专|中技|研究生|MBA|Bachelor|Master|PhD|Doctor)\s*$/i, '').trim();
        }
        currentEdu = {
          school: isTimeFirst ? m[3] : m[1],
          major,
          degree,
          startDate: isTimeFirst ? m[1].replace(/[./]/g, '-') : m[2].replace(/[./]/g, '-'),
          endDate: /至今|present/i.test(isTimeFirst ? m[2] : m[3]) ? '至今' : (isTimeFirst ? m[2] : m[3]).replace(/[./]/g, '-'),
        };
      } else if (currentEdu) {
        const degMatch = line.match(/(本科|硕士|博士|大专|专科|高职|中专|中技|研究生|MBA|Bachelor|Master|PhD|Doctor)/i);
        if (degMatch && !currentEdu.degree) currentEdu.degree = degMatch[1];
        if (!line.match(/^\d{4}/) && !degMatch && line.length < 30 && !currentEdu.major) {
          currentEdu.major = line.replace(/[\s|｜，,]+$/, '');
        }
      } else {
        const looseMatch = line.match(/(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)/);
        if (looseMatch) {
          currentEdu = { school: '', major: '', degree: '', startDate: looseMatch[1].replace(/[./]/g, '-'), endDate: /至今|present/i.test(looseMatch[2]) ? '至今' : looseMatch[2].replace(/[./]/g, '-') };
        }
      }
    }
    if (currentEdu) education.push(currentEdu);
  }

  if (education.length === 0) {
    const eduPattern = /(\d{4}[./-]\d{1,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{1,2}|至今|present)\s+([\u4e00-\u9fa5\w]+(?:大学|学院|学校|School|University|Institute|College))\s*([\u4e00-\u9fa5\w]+)?\s*(本科|硕士|博士|大专|专科|高职|中专|中技|研究生|MBA|Bachelor|Master|PhD|Doctor)?/gi;
    let eduMatch;
    while ((eduMatch = eduPattern.exec(text)) !== null) {
      education.push({ school: eduMatch[3], major: eduMatch[4] || '', degree: eduMatch[5] || '', startDate: eduMatch[1].replace(/[./]/g, '-'), endDate: /至今|present/i.test(eduMatch[2]) ? '至今' : eduMatch[2].replace(/[./]/g, '-') });
    }
  }

  if (education.length === 0) {
    const schoolOnly = text.match(/([\u4e00-\u9fa5\w]+(?:大学|学院|学校))/g);
    if (schoolOnly) schoolOnly.forEach(s => education.push({ school: s, major: '', degree: '', startDate: '', endDate: '' }));
  }

  if (education.length > 0) result.education = education;

  // 学历 fallback：如果教育经历中无 degree 但全文出现"大专/高职"等，自动填充
  if (result.education && result.education.length > 0) {
    const hasAnyDegree = result.education.some(e => e.degree && e.degree.trim());
    if (!hasAnyDegree) {
      const fallbackDeg = text.match(/(本科|硕士|博士|大专|专科|高职|中专|中技|研究生|MBA|Bachelor|Master|PhD|Doctor)/i);
      if (fallbackDeg) {
        result.education[0].degree = fallbackDeg[1];
      }
    }
  }

  // ============================================================
  // 工作经历提取 - 多策略
  // ============================================================
  const workExperience = [];

  const workSectionMatch = text.match(/(?:工作经历|工作经验|工作背景|实习经历|实习经验|实习背景|实践经历|社会实践|Work Experience|Employment History|职业经历|Internship)[：:\s]*\n([\s\S]*?)(?=\n(?:教育经历|项目经历|专业技能|自我评价|Education|Projects|Skills|自我)|$)/i);
  if (workSectionMatch) {
    const workText = workSectionMatch[1];
    const lines = workText.split('\n').map(l => l.trim()).filter(l => l);
    let currentWork = null;

    for (const line of lines) {
      // 时间+公司名（标准公司后缀）
      const timeCompany = line.match(/(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)\s+([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限|Tech|Inc|Corp|Ltd|Company|Group|LLC))/i);
      // 公司名+时间（标准公司后缀）
      const companyTime = line.match(/([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限|Tech|Inc|Corp|Ltd|Company|Group|LLC))\s+(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)/i);
      // 实习经历：时间+公司/岗位混合行（如 "2023.06-2023.09  深圳市XXX  测试实习生"）
      const timeInternMixed = line.match(/(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)\s+([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限|部|中心|院|所|店|厂|Tech|Inc|Corp|Ltd|Company|Group|LLC)?)\s+([\u4e00-\u9fa5\w]*(?:实习生|实习|助理|专员|工程师|开发|测试|运营|设计|管培|文员|员|主管|经理|总监|Leader|Analyst|Engineer|Developer|Intern|Specialist)?)/i);

      if (timeCompany || companyTime) {
        if (currentWork) workExperience.push(currentWork);
        const m = timeCompany || companyTime;
        const companyIdx = timeCompany ? 3 : 1;
        const startIdx = timeCompany ? 1 : 2;
        const endIdx = timeCompany ? 2 : 3;
        currentWork = { company: m[companyIdx], position: '', department: '', startDate: m[startIdx].replace(/[./]/g, '-'), endDate: /至今|present/i.test(m[endIdx]) ? '至今' : m[endIdx].replace(/[./]/g, '-'), isCurrent: /至今|present/i.test(m[endIdx]), description: '', achievements: [] };
      } else if (timeInternMixed && timeInternMixed[4] && timeInternMixed[4].trim()) {
        // 实习经历混合行
        if (currentWork) workExperience.push(currentWork);
        currentWork = {
          company: timeInternMixed[3].trim(),
          position: timeInternMixed[4].trim(),
          department: '', startDate: timeInternMixed[1].replace(/[./]/g, '-'),
          endDate: /至今|present/i.test(timeInternMixed[2]) ? '至今' : timeInternMixed[2].replace(/[./]/g, '-'),
          isCurrent: /至今|present/i.test(timeInternMixed[2]),
          description: '', achievements: []
        };
      } else if (currentWork) {
        const posMatch = line.match(/(?:职位|岗位|职务|Position|Title|Role)\s*[:：]\s*(.+)/i);
        if (posMatch && !currentWork.position) {
          currentWork.position = posMatch[1].trim();
        } else if (!currentWork.position && line.length < 30 && !line.match(/^\d{4}/) && !line.match(/^(?:负责|参与|主导|完成|推动)/)) {
          currentWork.position = line;
        } else if (line.match(/^(?:负责|参与|主导|完成|推动|开发|设计|优化|实现|搭建|管理|带领)/)) {
          if (currentWork.description) currentWork.description += '\n' + line;
          else currentWork.description = line;
        }
      } else {
        const looseCompany = line.match(/([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限|Tech|Inc|Corp|Ltd|Company|Group|LLC))/);
        if (looseCompany) currentWork = { company: looseCompany[1], position: '', department: '', startDate: '', endDate: '', isCurrent: false, description: '', achievements: [] };
      }
    }
    if (currentWork) workExperience.push(currentWork);
  }

  if (workExperience.length === 0) {
    const workPattern = /(\d{4}[./-]\d{1,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{1,2}|至今|present)\s+([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限|部|中心|院|所|店|厂|Tech|Inc|Corp|Ltd|Company|Group|LLC))/gi;
    let workMatch;
    while ((workMatch = workPattern.exec(text)) !== null) {
      workExperience.push({ company: workMatch[3], position: '', department: '', startDate: workMatch[1].replace(/[./]/g, '-'), endDate: /至今|present/i.test(workMatch[2]) ? '至今' : workMatch[2].replace(/[./]/g, '-'), isCurrent: /至今|present/i.test(workMatch[2]), description: '', achievements: [] });
    }
  }

  // 策略2.5：实习经历专用 — 时间+任意公司名+职位（宽松匹配）
  if (workExperience.length === 0) {
    const internPattern = /(\d{4}[./-]\d{1,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{1,2}|至今|present)\s+([\u4e00-\u9fa5]{2,15}(?:公司|科技|集团|有限|部|中心|院|所|店|厂)?)\s*([\u4e00-\u9fa5\w]*(?:实习生|实习|助理|专员|工程师|开发|测试|运营|设计|管培|文员|员|主管|经理)?)?/gi;
    let internMatch;
    while ((internMatch = internPattern.exec(text)) !== null) {
      const company = internMatch[3] || '';
      const position = internMatch[4] || '';
      if (company.trim()) {
        workExperience.push({ company: company.trim(), position: position.trim(), department: '', startDate: internMatch[1].replace(/[./]/g, '-'), endDate: /至今|present/i.test(internMatch[2]) ? '至今' : internMatch[2].replace(/[./]/g, '-'), isCurrent: /至今|present/i.test(internMatch[2]), description: '', achievements: [] });
      }
    }
  }

  if (workExperience.length === 0) {
    const companyOnly = text.match(/([\u4e00-\u9fa5\w]+(?:公司|科技|集团|有限))/g);
    if (companyOnly) companyOnly.forEach(c => workExperience.push({ company: c, position: '', department: '', startDate: '', endDate: '', isCurrent: false, description: '', achievements: [] }));
  }

  if (workExperience.length > 0) result.workExperience = workExperience;

  // ============================================================
  // 项目经历提取 - 多策略
  // ============================================================
  const projects = [];

  const projSectionMatch = text.match(/(?:项目经历|项目经验|项目背景|实习项目|校园项目|实践项目|Project Experience|Projects|Key Projects)[：:\s]*\n([\s\S]*?)(?=\n(?:教育经历|工作经历|专业技能|自我评价|Education|Work Experience|Skills|证书|自我)|$)/i);
  if (projSectionMatch) {
    const projText = projSectionMatch[1];
    const lines = projText.split('\n').map(l => l.trim()).filter(l => l);
    let currentProj = null;

    for (const line of lines) {
      const timeProj = line.match(/(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)\s+(.+)/i);
      const projTime = line.match(/(.+?)\s+(\d{4}[./-]\d{0,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{0,2}|至今|present)/i);
      const projNameLine = line.match(/(?:项目名|项目名称|Project)\s*[:：]\s*(.+)/i);

      if (timeProj || projTime) {
        if (currentProj) projects.push(currentProj);
        const m = timeProj || projTime;
        const isTimeFirst = !!timeProj;
        const projName = isTimeFirst ? m[3].trim() : m[1].trim();
        currentProj = { name: projName.replace(/\s*[:：]\s*.*$/, '').substring(0, 80), role: '', startDate: (isTimeFirst ? m[1] : m[2]).replace(/[./]/g, '-'), endDate: /至今|present/i.test(isTimeFirst ? m[2] : m[3]) ? '至今' : (isTimeFirst ? m[2] : m[3]).replace(/[./]/g, '-'), description: '', technologies: [] };
      } else if (projNameLine) {
        if (currentProj) projects.push(currentProj);
        currentProj = { name: projNameLine[1].trim().substring(0, 80), role: '', startDate: '', endDate: '', description: '', technologies: [] };
      } else if (currentProj) {
        const roleMatch = line.match(/(?:角色|职责|担任|Role|Position)\s*[:：]\s*(.+)/i);
        if (roleMatch && !currentProj.role) {
          currentProj.role = roleMatch[1].trim();
        } else if (line.match(/^(?:负责|参与|主导|完成|推动|开发|设计|优化|实现|搭建|管理|带领|构建|改造|重构)/)) {
          if (currentProj.description) currentProj.description += '\n' + line;
          else currentProj.description = line;
        } else if (line.match(/(?:技术栈|使用技术|Tech|Stack|技术)\s*[:：]/i)) {
          const techStr = line.replace(/.*?[:：]\s*/, '');
          currentProj.technologies = techStr.split(/[,，、/|;\s]+/).map(t => t.trim()).filter(t => t && t.length < 30);
        } else if (!currentProj.role && line.length < 30 && !line.match(/^\d{4}/) && !line.match(/^(?:负责|参与|主导|完成|推动|开发|设计)/)) {
          currentProj.role = line;
        } else if (line.match(/^(?:负责|参与|主导|完成|推动|开发|设计|优化|实现|搭建|管理|带领|构建|改造|重构)/)) {
          if (currentProj.description) currentProj.description += '\n' + line;
          else currentProj.description = line;
        }
      } else {
        const looseProj = line.match(/^[•·\-\d.]+\s*(.{4,80})/);
        if (looseProj && !looseProj[1].match(/^\d{4}/)) {
          currentProj = { name: looseProj[1].trim(), role: '', startDate: '', endDate: '', description: '', technologies: [] };
        }
      }
    }
    if (currentProj) projects.push(currentProj);
  }

  if (projects.length === 0) {
    const projPattern = /(\d{4}[./-]\d{1,2})\s*[~\-至到—–]\s*(\d{4}[./-]\d{1,2}|至今|present)\s+(?:项目\s*[:：]?\s*)?(.{4,80}?)(?:\s*(?:项目|系统|平台|工具|应用|App|网站|小程序|后台|管理|服务|框架|测试|商城|门户))/gi;
    let projMatch;
    while ((projMatch = projPattern.exec(text)) !== null) {
      const name = projMatch[3].trim();
      if (name && !projects.find(p => p.name === name)) {
        projects.push({ name: name.substring(0, 80), role: '', startDate: projMatch[1].replace(/[./]/g, '-'), endDate: /至今|present/i.test(projMatch[2]) ? '至今' : projMatch[2].replace(/[./]/g, '-'), description: '', technologies: [] });
      }
    }
  }

  if (projects.length === 0) {
    const namedProjPattern = /(?:项目名|项目名称|Project Name)\s*[:：]\s*(.{4,80})/gi;
    let namedMatch;
    while ((namedMatch = namedProjPattern.exec(text)) !== null) {
      const name = namedMatch[1].trim();
      if (name && !projects.find(p => p.name === name)) {
        projects.push({ name: name.substring(0, 80), role: '', startDate: '', endDate: '', description: '', technologies: [] });
      }
    }
  }

  // 策略4：匹配"XXX系统"/"XXX平台"/"XXX项目"格式（无时间线）
  if (projects.length === 0) {
    const namedSystemPattern = /([\u4e00-\u9fa5\w]{2,20}(?:系统|平台|项目|工具|应用|App|网站|小程序|后台|服务|框架|商城|门户))/g;
    let sysMatch;
    while ((sysMatch = namedSystemPattern.exec(text)) !== null) {
      const name = sysMatch[1].trim();
      if (name && !projects.find(p => p.name === name) && !/^(?:操作|管理|教育|专业|金融|社会|国家|信息|数据)/.test(name)) {
        projects.push({ name: name.substring(0, 80), role: '', startDate: '', endDate: '', description: '', technologies: [] });
      }
    }
  }

  if (projects.length > 0) result.projects = projects;

  // ============================================================
  // 技能提取 - 多策略（改进版）
  // ============================================================
  const allSkills = [];

  function hasGarbledText(s) {
    if (!s || s.length < 1) return false;
    const garbledPattern = /[\u00c0-\u00ff]{2,}|[鍏寮鍙鍙戣繘棰勬湡缁撴灉鎿嶄綔缂栧啓娴嬭瘯鎼鍩轰簮ĘľĎ°žŔúš¤łĚĘŚÓ˘ÓďbźśĆŐÍ¨ť°śţŇŇ]/;
    if (garbledPattern.test(s)) return true;
    const nonStandardChars = s.replace(/[\u4e00-\u9fa5a-zA-Z0-9\s\+\-\/\.\,\，\、\(\)（）#]/g, '');
    if (nonStandardChars.length > s.length * 0.3) return true;
    return false;
  }

  function isDescriptionSentence(s) {
    if (/^(?:熟练|精通|掌握|熟悉|了解|能够|具备|具有|擅长|会|懂).{2,}/.test(s)) return true;
    if (s.length > 15 && /[，、；的和等以及中]/.test(s)) return true;
    return false;
  }

  const techKeywordsList = [
    'Java', 'Python', 'JavaScript', 'TypeScript', 'C\\+\\+', 'C#', 'Go', 'Rust', 'Swift', 'Kotlin',
    'React', 'Vue', 'Angular', 'Node\\.js', 'Spring', 'SpringMVC', 'Mybatis', 'MyBatis', 'Django', 'Flask', 'Express',
    'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Oracle', 'SQL Server', 'sqlServer', 'SqlServer', 'SQL',
    'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Linux', 'Git',
    'HTML', 'CSS', 'Sass', 'Webpack', 'Vite', 'JSP', 'Jsp', 'jsp',
    'Servlet', 'servlet', 'Jquery', 'jQuery', 'jquery',
    'TensorFlow', 'PyTorch', 'Pandas', 'NumPy',
    'Flutter', 'React Native', 'iOS', 'Android',
    'Elasticsearch', 'Kafka', 'RabbitMQ', 'Nginx',
    'Jenkins', 'CI/CD', 'DevOps', 'Agile', 'Scrum',
    'Postman', 'postman', 'posmant', 'JMeter', 'jmeter', 'jemeter', 'Selenium', 'selenium',
    'Tomcat', 'tomcat', 'Maven', 'maven',
    'JUnit', 'unittest', 'TestNG',
    'PhotoShop', 'Photoshop',
    'Eclipse', 'eclipse', 'IDEA', 'idea', 'PyCharm', 'pycharm',
    'Office', 'Word', 'Excel', 'PPT',
  ];

  function extractTechKeywordsFromText(t) {
    const found = [];
    const pattern = new RegExp(`(${techKeywordsList.join('|')})`, 'gi');
    let m;
    while ((m = pattern.exec(t)) !== null) {
      const name = m[1];
      const normalizedName = standardTechName(name);
      if (!found.find(f => f.toLowerCase() === name.toLowerCase())) found.push(normalizedName);
    }
    return found;
  }

  function standardTechName(name) {
    const nameMap = {
      'javascript': 'JavaScript', 'typescript': 'TypeScript',
      'java': 'Java', 'python': 'Python', 'jquery': 'jQuery',
      'jsp': 'JSP', 'html': 'HTML', 'css': 'CSS', 'sql': 'SQL',
      'mysql': 'MySQL', 'postgresql': 'PostgreSQL', 'mongodb': 'MongoDB',
      'redis': 'Redis', 'oracle': 'Oracle', 'sqlserver': 'SQL Server', 'sql server': 'SQL Server',
      'spring': 'Spring', 'springmvc': 'SpringMVC', 'mybatis': 'MyBatis',
      'servlet': 'Servlet', 'tomcat': 'Tomcat', 'maven': 'Maven',
      'docker': 'Docker', 'kubernetes': 'Kubernetes',
      'linux': 'Linux', 'git': 'Git', 'nginx': 'Nginx',
      'postman': 'Postman', 'posmant': 'Postman',
      'jmeter': 'JMeter', 'jemeter': 'JMeter',
      'selenium': 'Selenium', 'jenkins': 'Jenkins',
      'photoshop': 'PhotoShop',
      'node.js': 'Node.js', 'nodejs': 'Node.js',
      'react': 'React', 'vue': 'Vue', 'angular': 'Angular',
      'django': 'Django', 'flask': 'Flask', 'express': 'Express',
      'tensorflow': 'TensorFlow', 'pytorch': 'PyTorch',
      'pandas': 'Pandas', 'numpy': 'NumPy',
      'flutter': 'Flutter', 'ios': 'iOS', 'android': 'Android',
      'elasticsearch': 'Elasticsearch', 'kafka': 'Kafka', 'rabbitmq': 'RabbitMQ',
      'aws': 'AWS', 'azure': 'Azure', 'gcp': 'GCP',
      'sass': 'Sass', 'webpack': 'Webpack', 'vite': 'Vite',
      'junit': 'JUnit', 'unittest': 'unittest', 'testng': 'TestNG',
      'c++': 'C++', 'c#': 'C#', 'go': 'Go', 'rust': 'Rust', 'swift': 'Swift', 'kotlin': 'Kotlin',
      'ci/cd': 'CI/CD', 'devops': 'DevOps', 'agile': 'Agile', 'scrum': 'Scrum',
      'react native': 'React Native',
      'eclipse': 'Eclipse', 'idea': 'IDEA', 'pycharm': 'PyCharm',
      'office': 'Office', 'word': 'Word', 'excel': 'Excel', 'ppt': 'PPT',
    };
    return nameMap[name.toLowerCase()] || (name.charAt(0).toUpperCase() + name.slice(1).toLowerCase());
  }

  function inferLevel(desc) {
    if (/精通|专家|expert/i.test(desc)) return 'expert';
    if (/熟练|advanced|高手/i.test(desc)) return 'advanced';
    if (/熟悉|掌握|intermediate/i.test(desc)) return 'intermediate';
    if (/了解|入门|beginner/i.test(desc)) return 'beginner';
    return 'intermediate';
  }

  function addSkill(name, level) {
    if (!name || name.length < 2 || name.length > 25) return;
    if (hasGarbledText(name)) return;
    if (/^[\d\s/\\\-–—.,;:;！？!?，。、]+$/.test(name)) return;
    if (/^\/\d+$/.test(name)) return;
    if (/^[^\u4e00-\u9fa5a-zA-Z0-9]+$/.test(name)) return;
    const nonStandardChars = name.replace(/[\u4e00-\u9fa5a-zA-Z0-9\s\+\-\/\.#]/g, '');
    if (nonStandardChars.length > name.length * 0.4) return;
    const blacklist = [
      '教育背景', '工作经历', '项目经历', '自我评价', '求职意向', '基本信息', '个人简历',
      '实习经历', '校园经历', '其它证书', '证书', '主修课程',
      '包括', '范围', '要求', '描述', '题目', '以及', '的', '和', '等', '中', '在', '使用',
      '进行', '具有', '能够', '拥有', '擅长', '良好', '较强', '积极', '善于',
      '注册', '登录', '讲解', '答疑', '发现', '提出', '分析', '书写', '设计',
      '搭建', '编写', '构建', '运行', '输出', '测试', '开发', '管理',
      '现象', '步骤', '原因', '方案', '目的', '环境', '结果', '流程',
      '后台管理系统项目描述', '个人信息接口',
      '协助', '负责', '整理', '维护', '检查', '监督', '配合', '完成', '参加', '举办',
      '策划', '组织', '记录', '归档', '修改', '准备', '维持',
    ];
    if (blacklist.includes(name)) return;
    const hasTechKeyword = extractTechKeywordsFromText(name).length > 0;
    if (!hasTechKeyword && /助教|实习|老师|干事|培训|课堂|学生|教学|公司|生产|检测|策划/.test(name)) return;
    if (/项目描述|接口测试|性能测试|自动化测试|软件测试/.test(name) && name.length > 8) return;
    if (!hasTechKeyword && /^[\u4e00-\u9fa5，、。；]+$/.test(name) && name.length > 15) return;
    const existing = allSkills.find(s => s.name.toLowerCase() === name.toLowerCase() || standardTechName(s.name) === standardTechName(name));
    if (!existing) {
      allSkills.push({ name: standardTechName(name) || name, level: level || 'intermediate' });
    }
  }

  // 策略0：在"专业技能"标题前后搜索 ⚫/• 开头的技能描述条目
  const skillTitleIdx = text.search(/(?:专业技能|技术特长|核心技能|Skills|Technologies|Technical Skills)/i);
  if (skillTitleIdx >= 0) {
    const searchStart = Math.max(0, skillTitleIdx - 800);
    const searchEnd = Math.min(text.length, skillTitleIdx + 800);
    const nearbyText = text.substring(searchStart, searchEnd);
    const bulletItems = nearbyText.match(/[⚫•·][^\n⚫•]+/g);
    if (bulletItems) {
      bulletItems.forEach(item => {
        const cleaned = item.replace(/^[⚫•·\s]+/, '').trim();
        if (!cleaned || cleaned.length < 2 || hasGarbledText(cleaned)) return;
        if (/^(?:熟练|精通|掌握|熟悉|了解|能够|具备|具有|擅长|会|懂|计算机|编程|开发|数据库|框架|语言)/.test(cleaned)) {
          const keywords = extractTechKeywordsFromText(cleaned);
          const level = inferLevel(cleaned);
          if (keywords.length > 0) {
            keywords.forEach(kw => addSkill(kw, level));
          } else {
            const skillMatch = cleaned.match(/(?:熟练掌握|精通|熟悉|掌握|了解|擅长)\s*([A-Za-z\u4e00-\u9fa5\/\+\s]{2,20}?)(?:，|。|、|等|的|以及|（|$)/);
            if (skillMatch) {
              let skillName = skillMatch[1].trim().replace(/等$/, '').replace(/的.*$/, '').trim();
              if (skillName.length >= 2 && skillName.length <= 20 && !hasGarbledText(skillName)) addSkill(skillName, level);
            }
          }
        } else if (/^[A-Za-z]/.test(cleaned) && cleaned.length <= 30) {
          const keywords = extractTechKeywordsFromText(cleaned);
          if (keywords.length > 0) keywords.forEach(kw => addSkill(kw, inferLevel(cleaned)));
        }
      });
    }
  }

  // 策略1：从技能/专长段落中提取
  const skillSection = text.match(/(?:专业技能|技术特长|核心技能|Skills|Technologies|Technical Skills)[：:\s]*\n?([\s\S]*?)(?=\n(?:工作经历|实习经历|教育经历|项目经历|自我评价|校园经历|证书|简历|Work|Education|Projects|自我)|$)/i);
  if (skillSection) {
    const sectionText = skillSection[1].trim();
    const items = sectionText.split(/[•·\n]/).map(s => s.trim().replace(/^[\-–—\d.\s]+/, '')).filter(s => s.length > 0);
    items.forEach(item => {
      if (hasGarbledText(item)) return;
      const cleanItem = item.replace(/[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]/g, ',');
      if (item.length > 100) return;
      if (isDescriptionSentence(item)) {
        const keywords = extractTechKeywordsFromText(cleanItem);
        const level = inferLevel(item);
        if (keywords.length > 0) {
          keywords.forEach(kw => addSkill(kw, level));
        } else {
          const skillMatch = cleanItem.match(/(?:熟练掌握|精通|熟悉|掌握|了解|擅长)\s*([A-Za-z\u4e00-\u9fa5\/\+\s]{2,20}?)(?:，|。|、|等|的|以及|（|$)/);
          if (skillMatch) {
            let skillName = skillMatch[1].trim().replace(/等$/, '').replace(/的.*$/, '').trim();
            if (skillName.length >= 2 && skillName.length <= 20 && !hasGarbledText(skillName)) addSkill(skillName, level);
          }
        }
      } else {
        if (cleanItem.length <= 25) {
          const keywords = extractTechKeywordsFromText(cleanItem);
          if (keywords.length > 0) keywords.forEach(kw => addSkill(kw, 'intermediate'));
          else addSkill(cleanItem, 'intermediate');
        } else {
          const keywords = extractTechKeywordsFromText(cleanItem);
          const level = inferLevel(item);
          if (keywords.length > 0) keywords.forEach(kw => addSkill(kw, level));
          else if (cleanItem.length <= 40) addSkill(cleanItem, 'intermediate');
        }
      }
    });
  }

  // 策略1.5：从"主修课程"行提取技能
  const courseLine = text.match(/(?:主修课程|课程|Courses)\s*[:：]?\s*(.+)/i);
  if (courseLine) {
    const keywords = extractTechKeywordsFromText(courseLine[1]);
    keywords.forEach(kw => addSkill(kw, 'intermediate'));
  }

  // 策略2：从标签行提取
  const tagLine = text.match(/(?:技能标签|标签|Tags)\s*[:：]\s*(.+)/i);
  if (tagLine) {
    tagLine[1].split(/[/|、,，\s]+/).forEach(s => {
      const name = s.trim();
      if (name && name.length > 0 && name.length < 30 && !hasGarbledText(name)) addSkill(name, 'intermediate');
    });
  }

  // 策略3：从全文提取常见技术栈关键词
  const cleanText = text.replace(/[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]/g, ' ');
  const techPattern = new RegExp(`(?:^|[\\s,，、/|(;（\\+])(${techKeywordsList.join('|')})(?:$|[\\s,，、/|);）\\+])`, 'gi');
  let techMatch;
  while ((techMatch = techPattern.exec(cleanText)) !== null) {
    const name = techMatch[1];
    const normalizedName = standardTechName(name);
    addSkill(normalizedName, 'intermediate');
  }

  if (allSkills.length > 0) result.skills = allSkills;

  // ============================================================
  // 自我评价提取
  // ============================================================
  const selfEvalMatch = text.match(/(?:自我评价|个人评价|自我介绍|自我描述|个人简介|Self[- ]?Evaluation|Self[- ]?Introduction|Summary|About Me)[：:\s]*\n([\s\S]*?)(?=\n(?:教育经历|工作经历|实习经历|项目经历|专业技能|Education|Work Experience|Projects|Skills|证书|求职意向|期望|$))/i);
  if (selfEvalMatch) {
    const evalText = selfEvalMatch[1].trim();
    if (evalText.length >= 10) {
      result.selfEvaluation = evalText;
    }
  }

  // 期望薪资
  const salaryMatch = text.match(/(?:期望薪资|期望薪酬|薪资要求|Expected Salary)\s*[:：]?\s*(\d+)[kK万]?\s*[-~至到]\s*(\d+)[kK万]?/);
  if (salaryMatch) {
    const unit = /万/.test(text.match(/(?:期望薪资|期望薪酬).+/)?.[0] || '') ? 10000 : 1000;
    result.expectedSalary = { min: parseInt(salaryMatch[1]) * unit, max: parseInt(salaryMatch[2]) * unit };
  }

  // 如果没提取到姓名，回退策略
  if (!result.name) {
    const firstLine = text.split('\n').find(l => l.trim().length >= 2 && /^[\u4e00-\u9fa5]{2,4}$/.test(l.trim()));
    if (firstLine) {
      result.name = firstLine.trim();
    } else {
      const lineName = text.match(/^([\u4e00-\u9fa5]{2,4})[\s|｜,，、]/m);
      if (lineName) result.name = lineName[1];
      else result.name = text.trim().substring(0, 10).split('\n')[0].trim() || '未知';
    }
  }

  // ============================================================
  // 填充顶层便捷字段（从 education[0] 中复制）
  // ============================================================
  if (result.education && result.education.length > 0) {
    const firstEdu = result.education[0];
    if (!result.school && firstEdu.school) result.school = firstEdu.school;
    if (!result.major && firstEdu.major) result.major = firstEdu.major;
    if (!result.degree && firstEdu.degree) result.degree = firstEdu.degree;
  }

  return result;
}

module.exports = { parseResumeFromText };
