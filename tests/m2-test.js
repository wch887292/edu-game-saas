// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M2 验收测试：仅使用 Node 内置模块 assert / http，零 npm 依赖
const assert = require('node:assert');
const http = require('node:http');

const { app } = require('../server/index.js');
const {
  createQuestion,
  createSpellingQuestion,
  createListeningQuestion,
  createPhoneticQuestion,
  calculateScore,
  getStars,
  isAnswerCorrect,
  requestRevival,
} = require('../student/game.js');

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

    // e. 词库接口返回 10 个带中文释义的单词
    const wordbookResponse = await api(base, '/api/wordbooks?tenantId=1');
    assert.strictEqual(wordbookResponse.status, 200, '词库接口应返回 200');
    assert.strictEqual(wordbookResponse.body.data.length, 1, '机构 1 应有一个词库');
    const wordbook = wordbookResponse.body.data[0];
    assert.strictEqual(wordbook.words.length, 10, '词库应包含 10 个单词');
    assert.deepStrictEqual(
      wordbook.words.map((word) => word.en),
      ['apple', 'banana', 'orange', 'grape', 'peach', 'melon', 'lemon', 'mango', 'berry', 'kiwi'],
      '十个示例单词应完全一致',
    );
    wordbook.words.forEach((word) => {
      assert.strictEqual(typeof word.zh, 'string', '每个单词必须有中文释义');
      assert.ok(word.zh.length > 0, '中文释义不能为空');
    });

    // a. 三种玩法都能出题，且选择题的正确答案在四个选项内
    const spellingQuestion = createSpellingQuestion(wordbook.words[0], wordbook.words);
    assert.strictEqual(spellingQuestion.type, 'spelling', '拼写题类型应正确');
    assert.ok(spellingQuestion.prompt.includes('苹果'), '拼写题应显示中文释义');
    assert.strictEqual(spellingQuestion.answer, 'apple', '拼写题答案应为英文单词');

    const listeningQuestion = createListeningQuestion(wordbook.words[1], wordbook.words);
    assert.strictEqual(listeningQuestion.type, 'listening', '听音题类型应正确');
    assert.strictEqual(listeningQuestion.options.length, 4, '听音题应有四个选项');
    assert.ok(listeningQuestion.options.includes(listeningQuestion.answer), '听音题正确答案必须在选项内');
    assert.strictEqual(new Set(listeningQuestion.options).size, 4, '听音题选项不能重复');

    const phoneticQuestion = createPhoneticQuestion(wordbook.words[2], wordbook.words);
    assert.strictEqual(phoneticQuestion.type, 'phonetic', '音标题类型应正确');
    assert.strictEqual(phoneticQuestion.options.length, 4, '音标题应有四个选项');
    assert.ok(phoneticQuestion.options.includes(phoneticQuestion.answer), '音标题正确答案必须在选项内');

    assert.strictEqual(createQuestion('spelling', wordbook.words[0], wordbook.words).type, 'spelling', '分发器应支持拼写题');
    assert.strictEqual(createQuestion('listening', wordbook.words[0], wordbook.words).type, 'listening', '分发器应支持听音题');
    assert.strictEqual(createQuestion('phonetic', wordbook.words[0], wordbook.words).type, 'phonetic', '分发器应支持音标题');

    // b. 计分与星级规则：90 三星、70 两星、60 一星、50 零星
    assert.strictEqual(calculateScore(9, 10), 90, '9 题正确应得 90 分');
    assert.strictEqual(calculateScore(7, 10), 70, '7 题正确应得 70 分');
    assert.strictEqual(calculateScore(6, 10), 60, '6 题正确应得 60 分');
    assert.strictEqual(calculateScore(5, 10), 50, '5 题正确应得 50 分');
    assert.strictEqual(calculateScore(0, 10), 0, '0 题正确应得 0 分');
    assert.strictEqual(getStars(90), 3, '90 分应为三星');
    assert.strictEqual(getStars(70), 2, '70 分应为两星');
    assert.strictEqual(getStars(60), 1, '60 分应为一星');
    assert.strictEqual(getStars(50), 0, '50 分应为零星');

    // c. 模拟答错后调用广告接口，确认返回广告文案
    const wrongAnswer = listeningQuestion.options.find((option) => option !== listeningQuestion.answer);
    assert.strictEqual(isAnswerCorrect(listeningQuestion, wrongAnswer), false, '错误选项应判定失败');
    const ad = await requestRevival(`${base}/api/ad/serve`);
    assert.strictEqual(typeof ad.title, 'string', '广告应有标题');
    assert.ok(ad.content.length > 0, '广告应有文案');
    assert.strictEqual(ad.actionText, '继续复活', '广告按钮应为继续复活');

    const adResponse = await api(base, '/api/ad/serve');
    assert.strictEqual(adResponse.status, 200, '广告接口应返回 200');
    assert.ok(adResponse.body.data.content.length > 0, '广告接口应返回文案');

    // d. POST 闯关记录后，可通过 userId 查询
    const userId = `student-${Date.now()}`;
    const recordPayload = {
      userId,
      tenantId: 1,
      wordbookId: wordbook.id,
      levelId: 1,
      homeworkCode: 'HW-2026',
      score: 90,
      stars: 3,
      answers: Array.from({ length: 10 }, () => true),
    };
    const postResponse = await api(base, '/api/play-records', {
      method: 'POST',
      body: JSON.stringify(recordPayload),
    });
    assert.strictEqual(postResponse.status, 201, '闯关记录上报应返回 201');
    assert.strictEqual(postResponse.body.data.score, 90, '上报记录应保留 90 分');

    const queryResponse = await api(base, `/api/play-records?userId=${encodeURIComponent(userId)}`);
    assert.strictEqual(queryResponse.status, 200, '记录查询应返回 200');
    assert.ok(
      queryResponse.body.data.some((record) => record.id === postResponse.body.data.id),
      '查询结果应包含刚上报的记录',
    );

    // 关卡接口一并验证，保证地图页有三种玩法可选
    const levelResponse = await api(base, '/api/levels?tenantId=1');
    assert.strictEqual(levelResponse.status, 200, '关卡接口应返回 200');
    assert.deepStrictEqual(
      levelResponse.body.data.map((level) => level.type),
      ['spelling', 'listening', 'phonetic'],
      '关卡应包含三种玩法',
    );

    console.log('M2 测试全部通过：出题 / 计分星级 / 复活广告 / 记录上报 / 词库接口');
  } catch (error) {
    console.error(`M2 测试失败：${error.message}`);
    process.exitCode = 1;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
})();
