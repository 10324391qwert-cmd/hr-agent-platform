const http = require('http');

function fetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: options.method || 'GET', headers: options.headers || {} }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { resolve(data); }
      });
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function main() {
  let passed = 0, failed = 0;
  try {
    // 1. Login
    const login = await fetch('http://127.0.0.1:3001/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    console.log('1. Login:', login.success ? 'PASS' : 'FAIL');
    login.success ? passed++ : failed++;
    const token = login.data?.token;
    const auth = { Authorization: 'Bearer ' + token };

    // 2. Dashboard
    const dash = await fetch('http://127.0.0.1:3001/api/dashboard', { headers: auth });
    console.log('2. Dashboard:', dash.success ? 'PASS' : 'FAIL', '| totalResumes:', dash.data?.totalResumes);
    dash.success ? passed++ : failed++;

    // 3. Resumes
    const resumes = await fetch('http://127.0.0.1:3001/api/resumes?limit=3', { headers: auth });
    console.log('3. Resumes:', resumes.success ? 'PASS' : 'FAIL', '| count:', resumes.data?.length);
    resumes.success ? passed++ : failed++;

    // 4. JDs
    const jds = await fetch('http://127.0.0.1:3001/api/jds', { headers: auth });
    console.log('4. JDs:', jds.success ? 'PASS' : 'FAIL', '| count:', jds.data?.length);
    jds.success ? passed++ : failed++;

    // 5. Roles
    const roles = await fetch('http://127.0.0.1:3001/api/roles', { headers: auth });
    console.log('5. Roles:', roles.success ? 'PASS' : 'FAIL', '| count:', roles.data?.length);
    roles.success ? passed++ : failed++;

    // 6. Users
    const users = await fetch('http://127.0.0.1:3001/api/users', { headers: auth });
    console.log('6. Users:', users.success ? 'PASS' : 'FAIL', '| count:', users.data?.length);
    users.success ? passed++ : failed++;

    // 7. AI Config
    const aiConfig = await fetch('http://127.0.0.1:3001/api/settings/ai-config', { headers: auth });
    console.log('7. AI Config:', aiConfig.success ? 'PASS' : 'FAIL', '| engine:', aiConfig.data?.engine);
    aiConfig.success ? passed++ : failed++;

    // 8. Stats
    const stats = await fetch('http://127.0.0.1:3001/api/stats', { headers: auth });
    console.log('8. Stats:', stats.success ? 'PASS' : 'FAIL');
    stats.success ? passed++ : failed++;

    // 9. Batches
    const batches = await fetch('http://127.0.0.1:3001/api/batches', { headers: auth });
    console.log('9. Batches:', batches.success ? 'PASS' : 'FAIL', '| count:', batches.data?.length);
    batches.success ? passed++ : failed++;

    // 10. Frontend page
    const htmlReq = await new Promise((resolve, reject) => {
      http.get('http://127.0.0.1:3001/', (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(data));
      }).on('error', reject);
    });
    const hasReact = htmlReq.includes('root') || htmlReq.includes('react');
    console.log('10. Frontend HTML:', hasReact ? 'PASS' : 'FAIL', '| length:', htmlReq.length);
    hasReact ? passed++ : failed++;

    console.log('\n=== Result: ' + passed + ' PASSED, ' + failed + ' FAILED ===');
  } catch (e) {
    console.error('Error:', e.message);
  }
}
main();
