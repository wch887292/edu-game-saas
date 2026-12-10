// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M1 服务入口：仅使用 Node 内置 http 模块，零 npm 依赖
// M2 继续保持零 npm 依赖，静态文件与 API 都由内置模块提供
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// M4 子域名路由：从 Host 头解析机构标识
const { parseTenantHost } = require('./tenant.js');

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

// M4 运营后台内存数据：用户、广告位与招商线索
const users = [];
const adSlots = [];
const partners = [];
let nextUserId = 1;
let nextAdSlotId = 1;
let nextPartnerId = 1;
let nextAdminWordbookId = 2;
let nextAdminLevelId = 4;

// M5 会员功能预置数据：free 与 paid 各自控制可用的功能开关
const planFeatures = [
  { plan: 'free', featureKey: 'wordbooks-basic', enabled: true },
  { plan: 'free', featureKey: 'levels-basic', enabled: true },
  { plan: 'free', featureKey: 'play-records', enabled: true },
  { plan: 'paid', featureKey: 'ad-free', enabled: true },
  { plan: 'paid', featureKey: 'phonetic-tool', enabled: true },
  { plan: 'paid', featureKey: 'homework', enabled: true },
  { plan: 'paid', featureKey: 'stats-dashboard', enabled: true },
];

// M5 卡密预置数据：激活前保持 unused，激活后绑定机构并变为 used
const licenses = [
  { code: 'AGT1-8888', level: 'agent-1', status: 'unused', tenantId: null },
  { code: 'ORG-2024', level: 'org', status: 'unused', tenantId: null },
];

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

// 判断当前时间是否落在广告排期内
function isAdActive(ad, now = new Date()) {
  const start = new Date(ad.scheduleStart);
  const end = new Date(ad.scheduleEnd);
  return !Number.isNaN(start.getTime())
    && !Number.isNaN(end.getTime())
    && now >= start
    && now <= end;
}

// M4 广告接口：优先返回排期中的广告位，否则回退占位文案
function handleAdRoutes(res) {
  const activeAd = adSlots.find((item) => isAdActive(item));
  const data = activeAd
    ? {
      id: activeAd.id,
      title: activeAd.title,
      content: activeAd.content,
      position: activeAd.position,
      clicks: activeAd.clicks,
      actionText: '查看详情',
      sdk: 'scheduled',
    }
    : AD_CONTENT;
  sendJson(res, 200, { code: 0, data });
}

// M4 机构审核：创建、按状态查询、审核通过
async function handleAdminTenantRoutes(req, res, method, pathname) {
  if (pathname === '/api/admin/tenants') {
    if (method === 'GET') {
      const status = new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams.get('status');
      const data = status ? tenants.filter((item) => item.status === status) : tenants;
      sendJson(res, 200, { code: 0, data });
      return;
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const name = body && typeof body.name === 'string' ? body.name.trim() : '';
      const code = body && typeof body.code === 'string' ? body.code.trim() : '';
      if (!name || !code) {
        sendJson(res, 400, { code: 400, message: '缺少机构名称或子域名标识' });
        return;
      }
      if (tenants.some((item) => item.code === code)) {
        sendJson(res, 409, { code: 409, message: '子域名标识已存在' });
        return;
      }
      const tenant = {
        id: nextTenantId,
        name,
        code,
        status: 'pending',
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

  const match = pathname.match(/^\/api\/admin\/tenants\/(\d+)\/approve$/);
  if (!match) {
    sendJson(res, 404, { code: 404, message: '接口不存在' });
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }
  const tenant = tenants.find((item) => item.id === Number(match[1]));
  if (!tenant) {
    sendJson(res, 404, { code: 404, message: '机构不存在' });
    return;
  }
  tenant.status = 'approved';
  sendJson(res, 200, { code: 0, data: tenant });
}

// M4 用户管理：内存为空时返回三条示例用户
function handleAdminUserRoutes(res) {
  if (users.length === 0) {
    users.push(
      { id: nextUserId, username: 'student-demo', role: 'student', tenantName: '示例机构A' },
      { id: nextUserId + 1, username: 'teacher-demo', role: 'teacher', tenantName: '示例机构A' },
      { id: nextUserId + 2, username: 'tenant-admin', role: 'tenant-admin', tenantName: '示例机构B' },
    );
    nextUserId += 3;
  }
  sendJson(res, 200, { code: 0, data: users });
}

// M4 内容管理：运营后台新建词库模板
async function handleAdminWordbookRoutes(req, res, method) {
  if (method === 'GET') {
    sendJson(res, 200, { code: 0, data: wordbooks });
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }
  const body = await readJsonBody(req);
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    sendJson(res, 400, { code: 400, message: '缺少词库名称' });
    return;
  }
  const wordbook = {
    id: nextAdminWordbookId,
    tenantId: Number(body.tenantId) || 1,
    name: body.name.trim(),
    className: body.className || '',
    words: Array.isArray(body.words) ? body.words : [],
  };
  nextAdminWordbookId += 1;
  wordbooks.push(wordbook);
  sendJson(res, 201, { code: 0, data: wordbook });
}

// M4 内容管理：运营后台新建关卡模板
async function handleAdminLevelRoutes(req, res, method) {
  if (method === 'GET') {
    sendJson(res, 200, { code: 0, data: levels });
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }
  const body = await readJsonBody(req);
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    sendJson(res, 400, { code: 400, message: '缺少关卡名称' });
    return;
  }
  const level = {
    id: nextAdminLevelId,
    tenantId: Number(body.tenantId) || 1,
    wordbookId: Number(body.wordbookId) || null,
    name: body.name.trim(),
    type: body.type || 'spelling',
    questionCount: Math.max(1, Number(body.questionCount) || 10),
  };
  nextAdminLevelId += 1;
  levels.push(level);
  sendJson(res, 201, { code: 0, data: level });
}

// M4 广告位管理：创建、查询与更新排期
async function handleAdminAdSlotRoutes(req, res, method, pathname) {
  if (pathname === '/api/admin/ad-slots') {
    if (method === 'GET') {
      sendJson(res, 200, { code: 0, data: adSlots });
      return;
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const requiredFields = ['title', 'content', 'position', 'scheduleStart', 'scheduleEnd'];
      const missing = requiredFields.some((field) => !body || !body[field]);
      if (missing) {
        sendJson(res, 400, { code: 400, message: '缺少广告位必要字段' });
        return;
      }
      const adSlot = {
        id: nextAdSlotId,
        title: body.title,
        content: body.content,
        position: body.position,
        scheduleStart: body.scheduleStart,
        scheduleEnd: body.scheduleEnd,
        clicks: 0,
      };
      nextAdSlotId += 1;
      adSlots.push(adSlot);
      sendJson(res, 201, { code: 0, data: adSlot });
      return;
    }
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }

  const match = pathname.match(/^\/api\/admin\/ad-slots\/(\d+)$/);
  if (!match) {
    sendJson(res, 404, { code: 404, message: '接口不存在' });
    return;
  }
  if (method !== 'PATCH') {
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }
  const adSlot = adSlots.find((item) => item.id === Number(match[1]));
  if (!adSlot) {
    sendJson(res, 404, { code: 404, message: '广告位不存在' });
    return;
  }
  const body = await readJsonBody(req);
  if (body.scheduleStart) adSlot.scheduleStart = body.scheduleStart;
  if (body.scheduleEnd) adSlot.scheduleEnd = body.scheduleEnd;
  sendJson(res, 200, { code: 0, data: adSlot });
}

// M4 广告点击统计：点击数加一
async function handleAdClickRoutes(req, res, method, pathname) {
  const match = pathname.match(/^\/api\/ad-slots\/(\d+)\/click$/);
  if (!match || method !== 'POST') {
    sendJson(res, 404, { code: 404, message: '接口不存在' });
    return;
  }
  const adSlot = adSlots.find((item) => item.id === Number(match[1]));
  if (!adSlot) {
    sendJson(res, 404, { code: 404, message: '广告位不存在' });
    return;
  }
  adSlot.clicks += 1;
  sendJson(res, 200, { code: 0, data: adSlot });
}

// M4 招商线索：官网表单提交与后台查询
async function handlePartnerRoutes(req, res, method) {
  if (method === 'GET') {
    sendJson(res, 200, { code: 0, data: partners });
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { code: 405, message: '不支持该方法' });
    return;
  }
  const body = await readJsonBody(req);
  if (!body || !body.name || !body.phone || !body.region) {
    sendJson(res, 400, { code: 400, message: '缺少姓名、电话或地区' });
    return;
  }
  const partner = {
    id: nextPartnerId,
    name: body.name,
    phone: body.phone,
    region: body.region,
    created_at: new Date().toISOString(),
  };
  nextPartnerId += 1;
  partners.push(partner);
  sendJson(res, 201, { code: 0, data: partner });
}

// M4 机构子域名入口：已审核机构返回专属入口页
function handleTenantHome(req, res) {
  const code = parseTenantHost(req.headers.host);
  const tenant = code && tenants.find((item) => item.code === code && item.status === 'approved');
  if (!tenant) {
    return false;
  }
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${tenant.name}</title></head><body><h1>${tenant.name} 机构后台入口</h1><p>机构标识：${tenant.code}</p></body></html>`;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
  return true;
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

// M4 运营后台静态文件：让服务可直接打开管理页
async function handleAdminRoutes(res, pathname) {
  const adminDir = path.join(__dirname, '..', 'admin');
  const relativePath = pathname === '/admin' ? 'index.html' : pathname.replace(/^\/admin\//, '');
  const filePath = path.resolve(adminDir, relativePath);

  // 阻止路径穿越，只允许读取 admin 目录内的静态资源
  if (filePath !== adminDir && !filePath.startsWith(`${adminDir}${path.sep}`)) {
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

// M4 官网静态文件：让服务可直接打开官网单页
async function handleWebRoutes(res, pathname) {
  const webDir = path.join(__dirname, '..', 'web');
  const relativePath = pathname === '/web' ? 'index.html' : pathname.replace(/^\/web\//, '');
  const filePath = path.resolve(webDir, relativePath);

  // 阻止路径穿越，只允许读取 web 目录内的静态资源
  if (filePath !== webDir && !filePath.startsWith(`${webDir}${path.sep}`)) {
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

// M5 会员功能查询：不传 plan 返回全部，传 plan 时只返回该版本功能
function handlePlanFeatureRoutes(req, res) {
  const searchParams = new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams;
  const plan = searchParams.get('plan');
  const data = plan ? planFeatures.filter((item) => item.plan === plan) : planFeatures;
  sendJson(res, 200, { code: 0, data });
}

// M5 卡密激活：按 code 查卡密，仅 unused 可激活并绑定 tenantId
async function handleLicenseActivate(req, res) {
  const body = await readJsonBody(req);
  const code = body && typeof body.code === 'string' ? body.code.trim() : '';
  const tenantId = body ? body.tenantId : undefined;
  const license = licenses.find((item) => item.code === code);
  if (!license || license.status !== 'unused' || tenantId === undefined || tenantId === null) {
    sendJson(res, 400, { code: 400, message: '卡密无效、已激活或缺少 tenantId' });
    return;
  }
  license.status = 'used';
  license.tenantId = Number(tenantId);
  sendJson(res, 200, { code: 0, data: license });
}

// M5 卡密查询：可按 level 过滤，便于不同角色查看自己的卡密
function handleLicenseRoutes(req, res) {
  const searchParams = new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams;
  const level = searchParams.get('level');
  const data = level ? licenses.filter((item) => item.level === level) : licenses;
  sendJson(res, 200, { code: 0, data });
}

// M5 支付预览：当前仅返回占位信息，不接真实商户号
function handlePaymentPreview(req, res) {
  sendJson(res, 200, {
    code: 0,
    data: {
      merchantId: 'placeholder',
      note: '支付商户号与 SDK 均为占位内容，暂不接入真实商户号',
      sdk: 'placeholder',
    },
  });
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

  // M4 首页路由：机构子域名返回机构入口，默认 Host 返回官网
  if (method === 'GET' && pathname === '/') {
    if (handleTenantHome(req, res)) {
      return;
    }
    await handleWebRoutes(res, '/web');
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

  // M4 运营后台与官网静态资源
  if (method === 'GET' && (pathname === '/admin' || pathname.startsWith('/admin/'))) {
    await handleAdminRoutes(res, pathname);
    return;
  }

  if (method === 'GET' && (pathname === '/web' || pathname.startsWith('/web/'))) {
    await handleWebRoutes(res, pathname);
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

  // M4 运营后台：机构审核、用户管理、内容管理与广告位管理
  if (pathname === '/api/admin/tenants' || pathname.startsWith('/api/admin/tenants/')) {
    await handleAdminTenantRoutes(req, res, method, pathname);
    return;
  }

  if (pathname === '/api/admin/users') {
    handleAdminUserRoutes(res);
    return;
  }

  if (pathname === '/api/admin/wordbooks') {
    await handleAdminWordbookRoutes(req, res, method);
    return;
  }

  if (pathname === '/api/admin/levels') {
    await handleAdminLevelRoutes(req, res, method);
    return;
  }

  if (pathname === '/api/admin/ad-slots' || pathname.startsWith('/api/admin/ad-slots/')) {
    await handleAdminAdSlotRoutes(req, res, method, pathname);
    return;
  }

  if (pathname === '/api/partners') {
    await handlePartnerRoutes(req, res, method);
    return;
  }

  // M5 会员功能与卡密激活接口
  if (method === 'GET' && pathname === '/api/plan-features') {
    handlePlanFeatureRoutes(req, res);
    return;
  }

  if (method === 'POST' && pathname === '/api/licenses/activate') {
    await handleLicenseActivate(req, res);
    return;
  }

  if (method === 'GET' && pathname === '/api/licenses') {
    handleLicenseRoutes(req, res);
    return;
  }

  // M5 支付预览：返回占位商户号与 SDK，不接真实商户号
  if (method === 'GET' && pathname === '/api/payment/preview') {
    handlePaymentPreview(req, res);
    return;
  }

  if (pathname === '/api/ad/serve') {
    handleAdRoutes(res);
    return;
  }

  // M4 广告位点击统计
  if (pathname.startsWith('/api/ad-slots/')) {
    await handleAdClickRoutes(req, res, method, pathname);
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
