/**
 * 角色业务逻辑层
 */

const { queryRows, runWrite } = require('../db');
const { BusinessError } = require('../middleware/errorHandler');

function getAllRoles() {
  return queryRows('SELECT * FROM roles ORDER BY created_at ASC');
}

function createRole(data) {
  const id = `role_${Date.now()}${Math.random().toString(36).substr(2, 4)}`;
  const now = new Date().toISOString();
  const { name, label, description, permissions } = data;
  runWrite(
    "INSERT INTO roles (id, name, label, description, permissions, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
    [id, name, label || name, description || '', JSON.stringify(permissions || []), now, now]
  );
  return { id, name, label, description };
}

function updateRole(id, data) {
  const now = new Date().toISOString();
  const { name, label, description, permissions } = data;
  runWrite(
    "UPDATE roles SET name=?, label=?, description=?, permissions=?, updated_at=? WHERE id=?",
    [name, label || name, description || '', JSON.stringify(permissions || []), now, id]
  );
}

function deleteRole(id) {
  const role = queryRows("SELECT * FROM roles WHERE id = ?", [id]);
  if (!role.length) throw new BusinessError('角色不存在', 404);
  if (role[0].is_system) {
    throw new BusinessError('系统内置角色不可删除', 403);
  }
  runWrite("DELETE FROM roles WHERE id = ?", [id]);
}

module.exports = { getAllRoles, createRole, updateRole, deleteRole };
