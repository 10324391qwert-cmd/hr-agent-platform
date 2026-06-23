const jwt = require('jsonwebtoken');
const bc = require('bcryptjs');
console.log('jwt ok=', jwt !== null);
console.log('bcryptjs ok=', bc !== null);
// 测试签名
const token = jwt.sign({ sub: 'user_admin', role: 'admin' }, 'test-secret', { expiresIn: '1h' });
console.log('token sample=', token.substring(0, 20) + '...');
// 测试 bcrypt
const hash = bc.hashSync('admin123', 10);
console.log('bcrypt hash ok, len=', hash.length);
console.log('verify=', bc.compareSync('admin123', hash));
