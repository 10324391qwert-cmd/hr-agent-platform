/**
 * 用户业务逻辑层
 */

const { queryRows, queryOne, runWrite, getDb } = require('../db');
const { BusinessError } = require('../middleware/errorHandler');

function rowToUser(row) {
  if (!row) return null;
  const roleNameMap = { admin: '系统管理员', hr_manager: 'HR经理', hr: 'HR专员', viewer: '只读用户' };
  const role = queryRows("SELECT * FROM roles WHERE id = ?", [row.role_id]);
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email,
    phone: row.phone,
    roleId: row.role_id,
    roleName: role.length ? role[0].label : (roleNameMap[row.role_id] || '未知'),
    rolePermissions: role.length ? JSON.parse(role[0].permissions || '[]') : [],
    department: row.department,
    status: row.status,
    avatar: row.avatar,
    hasPassword: !!row.password_hash,  // 前端判断是否已设密码（不暴露 hash）
    lastLogin: row.last_login,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getAllUsers() {
  const rows = queryRows('SELECT * FROM users ORDER BY created_at ASC');
  return rows.map(rowToUser);
}

function getUserById(id) {
  const rows = queryRows('SELECT * FROM users WHERE id = ?', [id]);
  if (!rows.length) return null;
  return rowToUser(rows[0]);
}

function createUser(data) {
  const db = getDb();
  const id = `user_${Date.now()}${Math.random().toString(36).substr(2, 4)}`;
  const now = new Date().toISOString();
  // 兼容前端传 role 或 roleId（前端 SystemSettings 传 roleId，外部 API 可能传 role）
  const { username, name, email, phone, role, roleId: rid, department, status, avatar, password_hash } = data;
  const roleId = rid || (role ? `role_${role}` : undefined);

  if (!username) throw new BusinessError('用户名不能为空', 400);

  const dup = db.exec("SELECT 1 FROM users WHERE username = ?", [username]);
  if (dup[0] && dup[0].values.length > 0) {
    throw new BusinessError('用户名已存在', 409);
  }

  runWrite(
    "INSERT INTO users (id, username, name, email, phone, role_id, department, status, avatar, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, username, name || username, email || '', phone || '', roleId || 'role_hr', department || '', status || 'active', avatar || '', password_hash || null, now, now]
  );
  return { id };
}

function updateUser(id, data) {
  const now = new Date().toISOString();
  const { name, email, phone, role, roleId: rid, department, status, avatar, password_hash } = data;
  const roleId = rid || (role ? `role_${role}` : undefined);
  // 如果有 password_hash 就一起更新，否则跳过
  if (password_hash) {
    runWrite(
      "UPDATE users SET name=?, email=?, phone=?, role_id=?, department=?, status=?, avatar=?, password_hash=?, updated_at=? WHERE id=?",
      [name, email || '', phone || '', roleId, department || '', status || 'active', avatar || '', password_hash, now, id]
    );
  } else {
    runWrite(
      "UPDATE users SET name=?, email=?, phone=?, role_id=?, department=?, status=?, avatar=?, updated_at=? WHERE id=?",
      [name, email || '', phone || '', roleId, department || '', status || 'active', avatar || '', now, id]
    );
  }
}

function deleteUser(id) {
  if (id === 'user_admin') throw new BusinessError('默认管理员不可删除', 403);
  const existing = queryRows("SELECT 1 FROM users WHERE id = ?", [id]);
  if (!existing.length) throw new BusinessError('用户不存在', 404);
  runWrite("DELETE FROM users WHERE id = ?", [id]);
}

module.exports = { rowToUser, getAllUsers, getUserById, createUser, updateUser, deleteUser };
