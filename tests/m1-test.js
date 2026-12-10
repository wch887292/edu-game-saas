// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M1 验收测试：仅使用 Node 内置模块（assert / node:sqlite / http / fs）
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { DatabaseSync } = require('node:sqlite');

const { parseTenantHost, MAIN_DOMAIN } = require('../server/tenant.js');
const { app } = require('../server/index.js');

// ---------- 1. schema.sql 含十张 CREATE TABLE ----------
const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf8');

// 静态检查：CREATE TABLE 出现次数应为 10
const createTableCount = (schemaSql.match(/CREATE\s+TABLE/gi) || []).length;
assert.strictEqual(createTableCount, 10, 'schema.sql 应包含十张 CREATE TABLE');

// 动态检查：在内存 SQLite 中实际执行建表，并核对表名
const db = new DatabaseSync(':memory:');
db.exec(schemaSql);
const tableNames = db
  .prepare('SELECT name FROM sqlite_master WHERE type = \'table\' AND name NOT LIKE \'sqlite_%\' ORDER BY name')
  .all()
  .map((row) => row.name);
const expectedTables = [
  'ad_slots',
  'assignment_records',
  'assignments',
  'levels',
  'phonetic_symbols',
  'play_records',
  'tenants',
  'users',
  'wordbooks',
  'words',
];
assert.strictEqual(tableNames.length, 10, '实际建表数量应为 10');
assert.deepStrictEqual(tableNames, expectedTables, '十张表名应完全一致');

// ---------- 2. parseTenantHost 解析正确 ----------
assert.strictEqual(typeof MAIN_DOMAIN, 'string', '应导出 MAIN_DOMAIN 常量');
assert.strictEqual(parseTenantHost(`org.${MAIN_DOMAIN}`), 'org', '子域名应解析出机构标识');
assert.strictEqual(parseTenantHost(`org.${MAIN_DOMAIN}:3000`), 'org', '带端口也应解析出机构标识');
assert.strictEqual(parseTenantHost(MAIN_DOMAIN), null, '主域名本身应返回 null');
assert.strictEqual(parseTenantHost('127.0.0.1'), null, 'IPv4 应返回 null');
assert.strictEqual(parseTenantHost('localhost'), null, 'localhost 应返回 null');
assert.strictEqual(parseTenantHost(undefined), null, '空 Host 应返回 null');

// ---------- 3. 起服务请求 /health 返回 200 ----------
async function testHealthEndpoint() {
  // 用 app 组装服务，监听随机端口避免冲突
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    assert.strictEqual(response.status, 200, '/health 应返回 200');
    const body = await response.json();
    assert.strictEqual(body.status, 'ok', '/health 应返回 JSON 且 status 为 ok');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// 顺序执行全部用例
(async () => {
  try {
    await testHealthEndpoint();
    console.log('M1 测试全部通过：schema 十张表 / 子域名解析 / health 接口');
  } catch (error) {
    console.error(`M1 测试失败：${error.message}`);
    process.exitCode = 1;
  }
})();
