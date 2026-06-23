const { execSync } = require('child_process');
const http = require('http');

// Quick API test
function fetch(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data: data.substring(0, 200) }));
    }).on('error', reject);
  });
}

async function main() {
  const results = [];
  const endpoints = [
    'http://localhost:3001/api/health',
    'http://localhost:3001/api/resumes',
    'http://localhost:3001/api/stats',
    'http://localhost:3001/api/dashboard',
    'http://localhost:3001/api/roles',
    'http://localhost:3001/api/users',
    'http://localhost:3001/api/jds',
    'http://localhost:3001/api/batches',
  ];

  for (const url of endpoints) {
    try {
      const r = await fetch(url);
      results.push(`${url} -> ${r.status}: ${r.data}`);
    } catch (e) {
      results.push(`${url} -> ERROR: ${e.message}`);
    }
  }

  const fs = require('fs');
  fs.writeFileSync('/tmp/api_test_result.txt', results.join('\n'));
  console.log(results.join('\n'));
}

main().catch(e => console.error(e));
