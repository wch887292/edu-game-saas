// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M1 服务入口：仅使用 Node 内置 http 模块，零 npm 依赖
const http = require('node:http');

// 机构存储骨架：M1 先用内存数组，后续再接入 SQLite
const tenants = [];
let nextTenantId = 1;

// 统一返回 JSON 的工具函数
function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(body);
}

// 读取并解析 JSON 请求体，解析失败时返回 null
function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        resolve(null);
      }
    });
  });
}

// 机构 CRUD 骨架路由处理
async function handleTenantRoutes(req, res, method, pathname) {
  // 集合路由：GET 查列表 / POST 新建机构
  if (pathname === '/api/tenants') {
    if (method === 'GET') {
      sendJson(res, 200, { code: 0, data: tenants });
      return;
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || typeof body.name !== 'string' || !body.name.trim()) {
        sendJson(res, 400, { code: 400, message: '缺少机构名称 name' });
        return;
      }
      const tenant = {
        id: nextTenantId,
        name: body.name.trim(),
        created_at: new Date().toISOString(),
      };
      nextTenantId += 1;
      tenants.push(tenant);
      sendJson(res, 201, { code: 0, data: tenant });
      return;
    }
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }

  // 单条路由：/api/tenants/:id
  const match = pathname.match(/^\/api\/tenants\/(\d+)$/);
  if (!match) {
    sendJson(res, 404, { code: 404, message: '接口不存在' });
    return;
  }

  const tenantId = Number(match[1]);
  const index = tenants.findIndex((item) => item.id === tenantId);

  if (method === 'GET') {
    if (index === -1) {
      sendJson(res, 404, { code: 404, message: '机构不存在' });
      return;
    }
    sendJson(res, 200, { code: 0, data: tenants[index] });
    return;
  }

  if (method === 'PUT' || method === 'PATCH') {
    if (index === -1) {
      sendJson(res, 404, { code: 404, message: '机构不存在' });
      return;
    }
    const body = await readJsonBody(req);
    if (body && typeof body.name === 'string' && body.name.trim()) {
      tenants[index].name = body.name.trim();
    }
    sendJson(res, 200, { code: 0, data: tenants[index] });
    return;
  }

  if (method === 'DELETE') {
    if (index === -1) {
      sendJson(res, 404, { code: 404, message: '机构不存在' });
      return;
    }
    const [removed] = tenants.splice(index, 1);
    sendJson(res, 200, { code: 0, data: removed });
    return;
  }

  sendJson(res, 405, { code: 405, message: '不支持该方法' });
}

// 请求总入口：测试可通过 http.createServer(app) 复用
async function app(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  let pathname;
  try {
    pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname;
  } catch (error) {
    sendJson(res, 400, { code: 400, message: '非法请求地址' });
    return;
  }

  // 健康检查：GET /health 返回 200 JSON
  if (method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { status: 'ok', service: 'edu-game-saas' });
    return;
  }

  // 机构 CRUD 骨架：/api/tenants 与 /api/tenants/:id
  if (pathname === '/api/tenants' || pathname.startsWith('/api/tenants/')) {
    await handleTenantRoutes(req, res, method, pathname);
    return;
  }

  sendJson(res, 404, { code: 404, message: '接口不存在' });
}

// 导出 app 供测试引用
module.exports = { app };

// 仅在直接运行本文件时启动服务，固定监听 3000 端口
if (require.main === module) {
  const server = http.createServer(app);
  server.listen(3000, () => {
    console.log('edu-game-saas 服务已启动：http://localhost:3000');
  });
}
