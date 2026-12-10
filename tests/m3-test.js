// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M3 验收测试：仅使用 Node 内置模块 assert / http，零 npm 依赖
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

// 统一请求 JSON 接口，返回状态码与响应体
async function api(base, path, options = {}) {
  const response = await fetch(base + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  return {
    status: response.status,
    body: await response.json(),
  };
}

(async () => {
  const server = http.createServer(app);
  try {
    const port = await listen(server);
    const base = `http://127.0.0.1:${port}`;

    // a. 正确账号登录成功并返回 token 占位；错误密码返回 401
    const loginResponse = await api(base, '/api/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password: '123456' }),
    });
    assert.strictEqual(loginResponse.status, 200, '老师登录应返回 200');
    assert.match(loginResponse.body.data.token, /^teacher-token-/, '登录成功应返回 token 占位');

    const badLoginResponse = await api(base, '/api/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
    });
    assert.strictEqual(badLoginResponse.status, 401, '密码错误应返回 401');

    // b. 布置作业生成 HW-四位随机字母数字作业码，且列表接口可查
    const assignmentResponse = await api(base, '/api/assignments', {
      method: 'POST',
      body: JSON.stringify({ tenantId: 1, wordbookId: 1, levelIds: [1, 2] }),
    });
    assert.strictEqual(assignmentResponse.status, 201, '布置作业应返回 201');
    const assignment = assignmentResponse.body.data;
    assert.match(assignment.code, /^HW-[A-Z2-9]{4}$/, '作业码格式应为 HW-四位字母数字');

    const assignmentListResponse = await api(base, '/api/assignments?tenantId=1');
    assert.strictEqual(assignmentListResponse.status, 200, '作业列表应返回 200');
    assert.ok(
      assignmentListResponse.body.data.some((item) => item.code === assignment.code),
      '作业列表应包含刚布置的作业',
    );

    // c. 学生带 homeworkCode 上报闯关记录，老师端自动聚合统计
    const recordPayload = {
      userId: 'student-m3',
      tenantId: 1,
      wordbookId: 1,
      levelId: 1,
      homeworkCode: assignment.code,
      score: 80,
      stars: 2,
      answers: [true, true, true, true, true, true, true, true, false, false],
      wrongWords: ['apple', 'banana', 'apple'],
    };
    const recordResponse = await api(base, '/api/play-records', {
      method: 'POST',
      body: JSON.stringify(recordPayload),
    });
    assert.strictEqual(recordResponse.status, 201, '学生记录上报应返回 201');
    assert.strictEqual(recordResponse.body.data.homeworkCode, assignment.code, '记录应保留作业码');

    const statsResponse = await api(base, `/api/teacher/stats?assignmentCode=${encodeURIComponent(assignment.code)}`);
    assert.strictEqual(statsResponse.status, 200, '学情看板应返回 200');
    const stats = statsResponse.body.data;
    assert.strictEqual(stats.students.length, 1, '看板应有一个学生统计');
    assert.deepStrictEqual(stats.students[0], {
      userId: 'student-m3',
      correctCount: 8,
      wrongCount: 2,
      completionRate: 80,
      wrongWords: [
        { word: 'apple', count: 2 },
        { word: 'banana', count: 1 },
      ],
    }, '学生做对、做错、完成率与常错单词应正确');
    assert.deepStrictEqual(stats.errorWordTop, [
      { word: 'apple', count: 2 },
      { word: 'banana', count: 1 },
    ], '错误单词 TOP 榜应按错误次数排序');

    // d. 统计完全来自 play_records 聚合，没有人工批改字段或人工输入分数
    assert.ok(!Object.prototype.hasOwnProperty.call(stats, 'manualReview'), '统计结果不应包含人工批改字段');
    assert.strictEqual(stats.students[0].correctCount, recordPayload.answers.filter(Boolean).length, '做对数量应自动来自上报答案');

    console.log('M3 测试全部通过：老师登录 / 布置作业 / 学情看板自动统计');
  } catch (error) {
    console.error(`M3 测试失败：${error.message}`);
    process.exitCode = 1;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
})();
