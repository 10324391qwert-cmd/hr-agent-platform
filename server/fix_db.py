import sqlite3
import os

db_path = 'c:/Users/Aurora/WorkBuddy/20260416190517/hr-agent-platform/server/hr_agent.db'
print('DB exists:', os.path.exists(db_path))

conn = sqlite3.connect(db_path)
c = conn.cursor()
c.execute('PRAGMA table_info(users)')
cols = [r[1] for r in c.fetchall()]
print('users 现有列:', cols)

if 'password_hash' not in cols:
    print('添加 password_hash 列...')
    c.execute('ALTER TABLE users ADD COLUMN password_hash TEXT')
    # 用 Python bcrypt 生成 hash
    try:
        import bcrypt
        hash_val = bcrypt.hashpw('admin123'.encode(), bcrypt.gensalt()).decode()
    except ImportError:
        # fallback: 用 passlib 或直接写一个简单的 hash
        print('bcrypt 未安装，尝试 pip install bcrypt')
        import subprocess
        subprocess.check_call(['pip', 'install', 'bcrypt'])
        import bcrypt
        hash_val = bcrypt.hashpw('admin123'.encode(), bcrypt.gensalt()).decode()
    
    c.execute("UPDATE users SET password_hash = ? WHERE username = 'admin'", [hash_val])
    conn.commit()
    print('已添加 password_hash 列，并为 admin 设置初始密码 admin123')
else:
    print('password_hash 列已存在')

conn.close()
print('完成')
