// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M1 服务入口：仅使用 Node 内置 http 模块，零 npm 依赖
// M2 继续保持零 npm 依赖，静态文件与 API 都由内置模块提供
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// 机构存储骨架：M1 先用内存数组，后续再接入 SQLite
const tenants = [];
let nextTenantId = 1;

// M2 示例词库：先从内存返回，后续由老师端上传后同步到这里
const SAMPLE_WORDS = [
  { en: 'apple', zh: '苹果', phonetic: '/ˈæpl/' },
  { en: 'banana', zh: '香蕉', phonetic: '/bəˈnɑːnə/' },
  { en: 'orange', zh: '橙子', phonetic: '/ˈɒrɪndʒ/' },
  { en: 'grape', zh: '葡萄', phonetic: '/ɡreɪp/' },
  { en: 'peach', zh: '桃子', phonetic: '/piːtʃ/' },
  { en: 'melon', zh: '甜瓜', phonetic: '/ˈmelən/' },
  { en: 'lemon', zh: '柠檬', phonetic: '/ˈlemən/' },
  { en: 'mango', zh: '芒果', phonetic: '/ˈmæŋɡəʊ/' },
  { en: 'berry', zh: '莓果', phonetic: '/ˈberi/' },
  { en: 'kiwi', zh: '猕猴桃', phonetic: '/ˈkiːwiː/' },
];

const wordbooks = [
  {
    id: 1,
    tenantId: 1,
    name: '三年级水果单词库',
    className: '三年级一班',
    words: SAMPLE_WORDS,
  },
];

// M2 关卡列表：三种玩法各一关，学生地图按 tenantId 拉取
const levels = [
  { id: 1, tenantId: 1, wordbookId: 1, name: '第 1 关：单词拼写', type: 'spelling', questionCount: 10 },
  { id: 2, tenantId: 1, wordbookId: 1, name: '第 2 关：听音选词', type: 'listening', questionCount: 10 },
  { id: 3, tenantId: 1, wordbookId: 1, name: '第 3 关：音标配对', type: 'phonetic', questionCount: 10 },
];

// M2 闯关记录：内存存储，POST 后可通过 userId 查询
const playRecords = [];
let nextPlayRecordId = 1;

// M3 老师账号与作业码：先用内存验证和内存数组，后续可替换为数据库
const TEACHER_ACCOUNT = { username: 'admin', password: '123456' };
const assignments = [];
let nextAssignmentId = 1;

// M2 广告占位：真实环境可换成广告平台下发的素材
const AD_CONTENT = {
  title: '复活机会',
  content: '看一段短广告，即可立即复活并继续闯关。',
  actionText: '继续复活',
  sdk: 'placeholder',
};

// 统一返回 JSON 的工具函数
function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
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

// M2 词库接口：tenantId 存在时按机构过滤，示例数据默认属于机构 1
function handleWordbookRoutes(res, searchParams) {
  const tenantId = Number(searchParams.get('tenantId'));
  const data = Number.isInteger(tenantId)
    ? wordbooks.filter((item) => item.tenantId === tenantId)
    : wordbooks;
  sendJson(res, 200, { code: 0, data });
}

// M2 关卡接口：同样支持 tenantId 过滤
function handleLevelRoutes(res, searchParams) {
  const tenantId = Number(searchParams.get('tenantId'));
  const data = Number.isInteger(tenantId)
    ? levels.filter((item) => item.tenantId === tenantId)
    : levels;
  sendJson(res, 200, { code: 0, data });
}

// M2 闯关记录上报与查询：POST 创建，GET 按 userId 过滤
async function handlePlayRecordRoutes(req, res, method, searchParams) {
  if (method === 'GET') {
    const userId = searchParams.get('userId');
    const data = userId
      ? playRecords.filter((item) => item.userId === userId)
      : playRecords;
    sendJson(res, 200, { code: 0, data });
    return;
  }

  if (method === 'POST') {
    const body = await readJsonBody(req);
    if (!body || !body.userId || !body.levelId || !Number.isFinite(Number(body.score))) {
      sendJson(res, 400, { code: 400, message: '缺少 userId、levelId 或 score' });
      return;
    }

    const score = Math.max(0, Math.min(100, Number(body.score)));
    const record = {
      id: nextPlayRecordId,
      userId: String(body.userId),
      tenantId: Number(body.tenantId) || 1,
      wordbookId: Number(body.wordbookId) || null,
      levelId: Number(body.levelId),
      homeworkCode: body.homeworkCode || null,
      score,
      stars: Math.max(0, Math.min(3, Number(body.stars) || 0)),
      answers: Array.isArray(body.answers) ? body.answers : [],
      // M3 记录答错的单词，供老师看板聚合错误单词 TOP 榜
      wrongWords: Array.isArray(body.wrongWords) ? body.wrongWords.map(String) : [],
      created_at: new Date().toISOString(),
    };
    nextPlayRecordId += 1;
    playRecords.push(record);
    sendJson(res, 201, { code: 0, data: record });
    return;
  }

  sendJson(res, 405, { code: 405, message: '不支持该方法' });
}

// M3 老师登录：内存验证固定账号，成功返回 token 占位
async function handleTeacherLogin(req, res) {
  const body = await readJsonBody(req);
  if (!body || body.username !== TEACHER_ACCOUNT.username || body.password !== TEACHER_ACCOUNT.password) {
    sendJson(res, 401, { code: 401, message: '用户名或密码错误' });
    return;
  }
  sendJson(res, 200, { code: 0, data: { token: `teacher-token-${Date.now()}` } });
}

// 生成四位随机字母数字作业码，并保证当前内存列表内唯一
function generateAssignmentCode() {
  const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  do {
    var code = 'HW-';
    for (let index = 0; index < 4; index += 1) {
      code += characters[Math.floor(Math.random() * characters.length)];
    }
  } while (assignments.some((assignment) => assignment.code === code));
  return code;
}

// M3 老师端作业接口：POST 布置作业，GET 按 tenantId 查列表
async function handleAssignmentRoutes(req, res, method, searchParams) {
  if (method === 'GET') {
    const tenantId = Number(searchParams.get('tenantId'));
    const data = Number.isInteger(tenantId)
      ? assignments.filter((item) => item.tenantId === tenantId)
      : assignments;
    sendJson(res, 200, { code: 0, data });
    return;
  }

  if (method === 'POST') {
    const body = await readJsonBody(req);
    if (!body || !body.tenantId || !body.wordbookId || !body.levelIds || !Array.isArray(body.levelIds) || body.levelIds.length === 0) {
      sendJson(res, 400, { code: 400, message: '缺少 tenantId、wordbookId 或 levelIds' });
      return;
    }
    const assignment = {
      id: nextAssignmentId,
      tenantId: Number(body.tenantId),
      wordbookId: Number(body.wordbookId),
      levelIds: body.levelIds.map(Number),
      code: generateAssignmentCode(),
      created_at: new Date().toISOString(),
    };
    nextAssignmentId += 1;
    assignments.push(assignment);
    sendJson(res, 201, { code: 0, data: assignment });
    return;
  }

  sendJson(res, 405, { code: 405, message: '不支持该方法' });
}

// M3 学情看板：按作业码聚合每个学生的对错数量、完成率和错误单词 TOP 榜
function handleTeacherStats(req, res, searchParams) {
  const assignmentCode = searchParams.get('assignmentCode');
  if (!assignmentCode) {
    sendJson(res, 400, { code: 400, message: '缺少 assignmentCode' });
    return;
  }
  const records = playRecords.filter((record) => record.homeworkCode === assignmentCode);
  const studentMap = new Map();

  records.forEach((record) => {
    const student = studentMap.get(record.userId) || {
      userId: record.userId,
      correctCount: 0,
      wrongCount: 0,
      totalQuestions: 0,
      completionRate: 0,
      wrongWords: {},
    };
    const answers = Array.isArray(record.answers) ? record.answers : [];
    student.correctCount += answers.filter(Boolean).length;
    student.wrongCount += answers.filter((answer) => !answer).length;
    student.totalQuestions += answers.length;
    (record.wrongWords || []).forEach((word) => {
      student.wrongWords[word] = (student.wrongWords[word] || 0) + 1;
    });
    student.completionRate = student.totalQuestions
      ? Math.round((student.correctCount / student.totalQuestions) * 100)
      : 0;
    studentMap.set(record.userId, student);
  });

  // 汇总所有学生的错误单词，按次数倒序取前五
  const wordCountMap = {};
  records.forEach((record) => {
    (record.wrongWords || []).forEach((word) => {
      wordCountMap[word] = (wordCountMap[word] || 0) + 1;
    });
  });
  const errorWordTop = Object.entries(wordCountMap)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, 5);

  const students = [...studentMap.values()].map((student) => ({
    userId: student.userId,
    correctCount: student.correctCount,
    wrongCount: student.wrongCount,
    completionRate: student.completionRate,
    wrongWords: Object.entries(student.wrongWords)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)),
  }));
  sendJson(res, 200, { code: 0, data: { students, errorWordTop } });
}

// M2 广告接口：始终返回占位文案，前端拿到后展示并允许复活
function handleAdRoutes(res) {
  sendJson(res, 200, { code: 0, data: AD_CONTENT });
}

// M2 学生端静态文件：让服务可直接打开 H5 单页
async function handleStudentRoutes(res, pathname) {
  const studentDir = path.join(__dirname, '..', 'student');
  const relativePath = pathname === '/student' ? 'index.html' : pathname.replace(/^\/student\//, '');
  const filePath = path.resolve(studentDir, relativePath);

  // 阻止路径穿越，只允许读取 student 目录内的静态资源
  if (filePath !== studentDir && !filePath.startsWith(`${studentDir}${path.sep}`)) {
    sendJson(res, 404, { code: 404, message: '文件不存在' });
    return;
  }

  const mimeTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
  };
  const extname = path.extname(filePath);

  try {
    const content = await fs.promises.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[extname] || 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(content);
  } catch (error) {
    sendJson(res, 404, { code: 404, message: '文件不存在' });
  }
}

// M3 老师端静态文件：让服务可直接打开 H5 单页
async function handleTeacherRoutes(res, pathname) {
  const teacherDir = path.join(__dirname, '..', 'teacher');
  const relativePath = pathname === '/teacher' ? 'index.html' : pathname.replace(/^\/teacher\//, '');
  const filePath = path.resolve(teacherDir, relativePath);

  // 阻止路径穿越，只允许读取 teacher 目录内的静态资源
  if (filePath !== teacherDir && !filePath.startsWith(`${teacherDir}${path.sep}`)) {
    sendJson(res, 404, { code: 404, message: '文件不存在' });
    return;
  }

  const mimeTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
  };
  const extname = path.extname(filePath);

  try {
    const content = await fs.promises.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[extname] || 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(content);
  } catch (error) {
    sendJson(res, 404, { code: 404, message: '文件不存在' });
  }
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

  // 允许 H5 学生端在本地文件或不同端口下调用 API
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  // M2 学生端页面与静态资源
  if (method === 'GET' && (pathname === '/student' || pathname.startsWith('/student/'))) {
    await handleStudentRoutes(res, pathname);
    return;
  }

  // M3 老师端页面与静态资源
  if (method === 'GET' && (pathname === '/teacher' || pathname.startsWith('/teacher/'))) {
    await handleTeacherRoutes(res, pathname);
    return;
  }

  // M2 词库、关卡、闯关记录与广告接口
  if (pathname === '/api/wordbooks') {
    handleWordbookRoutes(res, new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams);
    return;
  }

  if (pathname === '/api/levels') {
    handleLevelRoutes(res, new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams);
    return;
  }

  if (pathname === '/api/play-records') {
    await handlePlayRecordRoutes(req, res, method, new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams);
    return;
  }

  // M3 老师端登录、作业与学情看板接口
  if (pathname === '/api/teacher/login') {
    await handleTeacherLogin(req, res);
    return;
  }

  if (pathname === '/api/assignments') {
    await handleAssignmentRoutes(req, res, method, new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams);
    return;
  }

  if (pathname === '/api/teacher/stats') {
    handleTeacherStats(req, res, new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams);
    return;
  }

  if (pathname === '/api/ad/serve') {
    handleAdRoutes(res);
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
