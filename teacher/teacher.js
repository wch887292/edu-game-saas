// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M3 老师端逻辑：登录、布置作业、学情看板三个视图切换
(function (globalScope) {
  // 内存保存登录态与基础数据，刷新页面后需重新登录
  const state = {
    token: '',
    wordbooks: [],
    levels: [],
  };

  // 本地直接打开 HTML 时，API 走本机 3000 端口
  const apiBase = globalScope.location && globalScope.location.protocol === 'file:'
    ? 'http://127.0.0.1:3000'
    : '';

  // 统一 JSON 请求；业务码不为 0 时抛出中文提示
  async function fetchJson(path, options = {}) {
    const response = await fetch(apiBase + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const body = await response.json();
    if (!response.ok || body.code !== 0) {
      throw new Error(body.message || '请求失败');
    }
    return body.data;
  }

  // 三个视图切换：登录 / 布置作业 / 学情看板
  function showView(viewId) {
    ['login-view', 'assignment-view', 'dashboard-view'].forEach((viewId) => {
      document.getElementById(viewId).classList.remove('active');
    });
    document.getElementById(viewId).classList.add('active');
  }

  // 登录函数：固定使用 admin / 123456，服务端内存验证成功后返回 token 占位
  async function login(username, password) {
    const data = await fetchJson('/api/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    state.token = data.token;
    return data.token;
  }

  // 拉取词库与关卡，渲染布置作业表单
  async function loadAssignmentOptions() {
    const [wordbooks, levels] = await Promise.all([
      fetchJson('/api/wordbooks?tenantId=1'),
      fetchJson('/api/levels?tenantId=1'),
    ]);
    state.wordbooks = wordbooks;
    state.levels = levels;

    const wordbookSelect = document.getElementById('teacher-wordbook-select');
    wordbookSelect.innerHTML = '';
    state.wordbooks.forEach((wordbook, index) => {
      const option = document.createElement('option');
      option.value = String(wordbook.id);
      option.textContent = `${wordbook.name}（${wordbook.words.length} 词）`;
      wordbookSelect.appendChild(option);
    });

    const levelList = document.getElementById('teacher-level-list');
    levelList.innerHTML = '';
    state.levels.forEach((level) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'level-checkbox';
      checkbox.value = String(level.id);
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(level.name));
      levelList.appendChild(label);
    });
  }

  // 布置作业：选词库、勾选关卡，提交后展示作业码和学生链接
  async function createAssignment() {
    const wordbookId = Number(document.getElementById('teacher-wordbook-select').value);
    const levelIds = [...document.querySelectorAll('.level-checkbox:checked')].map((item) => Number(item.value));
    if (!levelIds.length) {
      throw new Error('请至少选择一个关卡');
    }
    const assignment = await fetchJson('/api/assignments', {
      method: 'POST',
      body: JSON.stringify({ tenantId: 1, wordbookId, levelIds }),
    });
    document.getElementById('assignment-code').textContent = assignment.code;
    const link = `${globalScope.location.origin}/student/index.html?homeworkCode=${encodeURIComponent(assignment.code)}`;
    const linkElement = document.getElementById('assignment-link');
    linkElement.href = link;
    linkElement.textContent = link;
    document.getElementById('assignment-result').classList.remove('hidden');
    return assignment;
  }

  // 学情看板：按作业码拉取自动聚合的对错统计、完成率与错误单词 TOP 榜
  async function loadStats(assignmentCode) {
    const code = String(assignmentCode || '').trim();
    if (!code) {
      throw new Error('请输入作业码');
    }
    const stats = await fetchJson(`/api/teacher/stats?assignmentCode=${encodeURIComponent(code)}`);
    const tbody = document.getElementById('stats-body');
    tbody.innerHTML = '';
    stats.students.forEach((student) => {
      const row = document.createElement('tr');
      const wrongWords = student.wrongWords.map((item) => `${item.word}（${item.count}）`).join('、') || '-';
      row.innerHTML = `
        <td>${student.userId}</td>
        <td>${student.correctCount}</td>
        <td>${student.wrongCount}</td>
        <td>${student.completionRate}%</td>
        <td>${wrongWords}</td>
      `;
      tbody.appendChild(row);
    });

    const topList = document.getElementById('error-word-top');
    topList.innerHTML = '';
    stats.errorWordTop.forEach((item) => {
      const listItem = document.createElement('li');
      listItem.textContent = `${item.word}：错误 ${item.count} 次`;
      topList.appendChild(listItem);
    });
    return stats;
  }

  // 显示提示信息，成功与失败使用不同样式
  function showMessage(elementId, message, type = 'success') {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.className = `message ${type}`;
  }

  // 浏览器环境才绑定页面事件；Node 测试引入时不会执行
  if (typeof document !== 'undefined') {
    document.getElementById('login-btn').addEventListener('click', async () => {
      try {
        await login(
          document.getElementById('username-input').value.trim(),
          document.getElementById('password-input').value.trim(),
        );
        showMessage('login-message', '登录成功');
        await loadAssignmentOptions();
        showView('assignment-view');
      } catch (error) {
        showMessage('login-message', error.message, 'error');
      }
    });

    document.getElementById('logout-btn').addEventListener('click', () => {
      state.token = '';
      showView('login-view');
    });

    document.getElementById('create-assignment-btn').addEventListener('click', async () => {
      try {
        const assignment = await createAssignment();
        showMessage('assignment-message', `作业已生成：${assignment.code}`);
      } catch (error) {
        showMessage('assignment-message', error.message, 'error');
      }
    });

    document.getElementById('back-assignment-btn').addEventListener('click', () => showView('assignment-view'));

    document.getElementById('load-stats-btn').addEventListener('click', async () => {
      try {
        await loadStats(document.getElementById('stats-code-input').value);
        showMessage('stats-message', '学情已刷新');
      } catch (error) {
        showMessage('stats-message', error.message, 'error');
      }
    });
  }

  // 暴露给测试或后续扩展使用
  const teacherApp = { state, showView, login, loadAssignmentOptions, createAssignment, loadStats };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = teacherApp;
  }
  globalScope.TeacherApp = teacherApp;
}(typeof window !== 'undefined' ? window : globalThis));
