// M5 验收测试：仅使用 Node 内置模块 assert / http，零 npm 依赖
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

// 统一请求接口，支持 GET / POST 与 JSON body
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

    // a. 会员功能按版本过滤：free 只有基础三项，paid 包含去广告
    const freeFeaturesResponse = await api(base, '/api/plan-features?plan=free');
    assert.strictEqual(freeFeaturesResponse.status, 200, '查询 free 功能应返回 200');
    assert.strictEqual(freeFeaturesResponse.body.data.length, 3, 'free 功能应只有三项');
    assert.deepStrictEqual(
      freeFeaturesResponse.body.data.map((item) => item.featureKey).sort(),
      ['levels-basic', 'play-records', 'wordbooks-basic'],
      'free 功能键应完全匹配',
    );

    const paidFeaturesResponse = await api(base, '/api/plan-features?plan=paid');
    assert.strictEqual(paidFeaturesResponse.status, 200, '查询 paid 功能应返回 200');
    assert.ok(
      paidFeaturesResponse.body.data.some((item) => item.featureKey === 'ad-free'),
      'paid 功能应包含去广告',
    );

    // b. 卡密全链路：创建机构 -> 激活 -> 重复激活失败 -> 查询状态
    const tenantResponse = await api(base, '/api/admin/tenants', {
      method: 'POST',
      body: JSON.stringify({ name: 'M5测试机构', code: 'm5-org' }),
    });
    assert.strictEqual(tenantResponse.status, 201, '创建机构应返回 201');
    const tenantId = tenantResponse.body.data.id;

    const activateResponse = await api(base, '/api/licenses/activate', {
      method: 'POST',
      body: JSON.stringify({ code: 'ORG-2024', tenantId }),
    });
    assert.strictEqual(activateResponse.status, 200, '首次激活应返回 200');
    assert.strictEqual(activateResponse.body.data.status, 'used', '激活后状态应为 used');
    assert.strictEqual(activateResponse.body.data.tenantId, tenantId, '激活后应绑定机构');

    const repeatActivateResponse = await api(base, '/api/licenses/activate', {
      method: 'POST',
      body: JSON.stringify({ code: 'ORG-2024', tenantId }),
    });
    assert.strictEqual(repeatActivateResponse.status, 400, '重复激活应返回 400');

    const licenseListResponse = await api(base, '/api/licenses?level=org');
    assert.strictEqual(licenseListResponse.status, 200, '按 level 查询卡密应返回 200');
    const activatedLicense = licenseListResponse.body.data.find((item) => item.code === 'ORG-2024');
    assert.ok(activatedLicense, 'org 卡密列表应包含 ORG-2024');
    assert.strictEqual(activatedLicense.status, 'used', '查询到的卡密应为 used');
    assert.strictEqual(activatedLicense.tenantId, tenantId, '查询到的卡密应绑定正确机构');

    // c. 支付预览：商户号保持占位，不接真实商户号
    const paymentPreviewResponse = await api(base, '/api/payment/preview');
    assert.strictEqual(paymentPreviewResponse.status, 200, '支付预览应返回 200');
    assert.strictEqual(paymentPreviewResponse.body.data.merchantId, 'placeholder', '商户号应为占位值');

    console.log('M5 测试全部通过：会员功能 / 卡密激活 / 支付预览');
  } catch (error) {
    console.error(`M5 测试失败：${error.message}`);
    process.exitCode = 1;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
})();
