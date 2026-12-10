// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M4 验收测试：仅使用 Node 内置模块 assert / http，零 npm 依赖
const assert = require('node:assert');
const http = require('node:http');

const { app } = require('../server/index.js');

// 启动临时 HTTP 服务，避免占用固定端口
function listen(server) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', onError);
      resolve(server.address().port);
    });
  });
}

// 统一请求接口，可自定义 Host 头验证子域名路由
function request(base, path, options = {}) {
  const url = new URL(base + path);
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    }, (res) => {
      let raw = '';
      res.on('data', (chunk) => {
        raw += chunk;
      });
      res.on('end', () => {
        resolve({ status: res.statusCode, body: raw });
      });
    });
    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

// 统一请求 JSON 接口
async function api(base, path, options = {}) {
  const response = await request(base, path, options);
  return { status: response.status, body: JSON.parse(response.body) };
}

(async () => {
  const server = http.createServer(app);
  try {
    const port = await listen(server);
    const base = `http://127.0.0.1:${port}`;

    // a. 机构创建 -> 审核 -> 子域名入口生效；默认 Host 返回官网
    const tenantResponse = await api(base, '/api/admin/tenants', {
      method: 'POST',
      body: JSON.stringify({ name: 'M4测试机构', code: 'm4-org' }),
    });
    assert.strictEqual(tenantResponse.status, 201, '创建机构应返回 201');
    assert.strictEqual(tenantResponse.body.data.status, 'pending', '新机构状态应为 pending');

    const pendingListResponse = await api(base, '/api/admin/tenants?status=pending');
    assert.ok(
      pendingListResponse.body.data.some((item) => item.code === 'm4-org'),
      '待审核列表应包含新机构',
    );

    const approveResponse = await api(base, '/api/admin/tenants/1/approve', { method: 'POST' });
    assert.strictEqual(approveResponse.status, 200, '审核通过应返回 200');
    assert.strictEqual(approveResponse.body.data.status, 'approved', '审核后状态应为 approved');

    const tenantHomeResponse = await request(base, '/', {
      headers: { Host: 'm4-org.edu-game.com' },
    });
    assert.strictEqual(tenantHomeResponse.status, 200, '机构子域名首页应返回 200');
    assert.ok(tenantHomeResponse.body.includes('M4测试机构'), '机构入口应包含机构名称');
    assert.ok(tenantHomeResponse.body.includes('m4-org'), '机构入口应包含机构标识');

    const webHomeResponse = await request(base, '/');
    assert.strictEqual(webHomeResponse.status, 200, '默认 Host 首页应返回官网 200');
    assert.ok(webHomeResponse.body.includes('招商'), '官网首页应包含招商入口');

    // b. 广告位全链：创建 -> 列表 -> 改排期 -> 点击两次 -> 排期内广告生效
    const scheduleStart = new Date(Date.now() - 60 * 1000).toISOString();
    const scheduleEnd = new Date(Date.now() + 60 * 1000).toISOString();
    const adResponse = await api(base, '/api/admin/ad-slots', {
      method: 'POST',
      body: JSON.stringify({
        title: 'M4广告',
        content: '限时活动',
        position: 'game-revive',
        scheduleStart,
        scheduleEnd,
      }),
    });
    assert.strictEqual(adResponse.status, 201, '创建广告位应返回 201');
    assert.strictEqual(adResponse.body.data.clicks, 0, '新广告位点击数应为 0');

    const adListResponse = await api(base, '/api/admin/ad-slots');
    assert.ok(
      adListResponse.body.data.some((item) => item.title === 'M4广告'),
      '广告位列表应包含新广告',
    );

    const patchResponse = await api(base, '/api/admin/ad-slots/1', {
      method: 'PATCH',
      body: JSON.stringify({ scheduleStart, scheduleEnd }),
    });
    assert.strictEqual(patchResponse.status, 200, '更新排期应返回 200');

    await api(base, '/api/ad-slots/1/click', { method: 'POST' });
    const secondClickResponse = await api(base, '/api/ad-slots/1/click', { method: 'POST' });
    assert.strictEqual(secondClickResponse.body.data.clicks, 2, '点击两次后计数应为 2');

    const serveResponse = await api(base, '/api/ad/serve');
    assert.strictEqual(serveResponse.body.data.id, 1, '排期内广告应被优先返回');
    assert.strictEqual(serveResponse.body.data.title, 'M4广告', '排期内广告标题应正确');
    assert.strictEqual(serveResponse.body.data.clicks, 2, '排期内广告点击数应为 2');

    // c. 词库与关卡模板创建后 GET 可查
    const wordbookResponse = await api(base, '/api/admin/wordbooks', {
      method: 'POST',
      body: JSON.stringify({ name: 'M4词库', className: '四年级一班', words: [{ en: 'apple', zh: '苹果' }] }),
    });
    assert.strictEqual(wordbookResponse.status, 201, '创建词库模板应返回 201');

    const levelResponse = await api(base, '/api/admin/levels', {
      method: 'POST',
      body: JSON.stringify({ name: 'M4关卡', type: 'spelling', questionCount: 8 }),
    });
    assert.strictEqual(levelResponse.status, 201, '创建关卡模板应返回 201');

    const wordbookListResponse = await api(base, '/api/admin/wordbooks');
    assert.ok(
      wordbookListResponse.body.data.some((item) => item.name === 'M4词库'),
      '词库列表应包含新模板',
    );

    const levelListResponse = await api(base, '/api/admin/levels');
    assert.ok(
      levelListResponse.body.data.some((item) => item.name === 'M4关卡'),
      '关卡列表应包含新模板',
    );

    // d. 招商线索提交后 GET 可查
    const partnerResponse = await api(base, '/api/partners', {
      method: 'POST',
      body: JSON.stringify({ name: '吴赐虹', phone: '13800000000', region: '福建泉州' }),
    });
    assert.strictEqual(partnerResponse.status, 201, '提交招商线索应返回 201');

    const partnerListResponse = await api(base, '/api/partners');
    assert.ok(
      partnerListResponse.body.data.some((item) => item.name === '吴赐虹'),
      '招商线索列表应包含新线索',
    );

    console.log('M4 测试全部通过：机构审核 / 子域名入口 / 广告位 / 内容模板 / 招商线索');
  } catch (error) {
    console.error(`M4 测试失败：${error.message}`);
    process.exitCode = 1;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
})();
