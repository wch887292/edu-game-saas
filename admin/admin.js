// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// 统一请求 JSON 接口，方便各视图复用
async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.message || '请求失败');
  }
  return body.data;
}

// 转义 HTML，避免后台数据注入页面结构
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// 根据机构状态渲染标签与审核按钮
function renderTenants(items) {
  document.querySelector('#tenant-list').innerHTML = items.map((item) => `
    <tr>
      <td>${item.id}</td>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.code || '-')}</td>
      <td><span class="status ${item.status === 'approved' ? 'ok' : 'pending'}">${
        item.status === 'approved' ? '已通过' : '待审核'
      }</span></td>
      <td>${
        item.status === 'approved'
          ? '<button disabled>已审核</button>'
          : `<button data-approve="${item.id}">审核通过</button>`
      }</td>
    </tr>
  `).join('');
}

// 渲染用户列表
function renderUsers(items) {
  document.querySelector('#user-list').innerHTML = items.map((item) => `
    <tr>
      <td>${item.id}</td>
      <td>${escapeHtml(item.username)}</td>
      <td>${escapeHtml(item.role)}</td>
      <td>${escapeHtml(item.tenantName || '-')}</td>
    </tr>
  `).join('');
}

// 渲染内容模板列表
function renderContent(wordbooks, levels) {
  document.querySelector('#wordbook-list').innerHTML = wordbooks.map((item) => `
    <li>${escapeHtml(item.name)}（${escapeHtml(item.className || '-')}）</li>
  `).join('');
  document.querySelector('#level-list').innerHTML = levels.map((item) => `
    <li>${escapeHtml(item.name)}（${escapeHtml(item.type)} / ${item.questionCount}题）</li>
  `).join('');
}

// 渲染广告位列表
function renderAds(items) {
  document.querySelector('#ad-list').innerHTML = items.map((item) => `
    <tr>
      <td>${item.id}</td>
      <td>${escapeHtml(item.title)}</td>
      <td>${escapeHtml(item.position)}</td>
      <td>${escapeHtml(`${item.scheduleStart || '-'} 至 ${item.scheduleEnd || '-'}`)}</td>
      <td>${item.clicks || 0}</td>
    </tr>
  `).join('');
}

// 加载机构列表
async function loadTenants() {
  renderTenants(await requestJson('/api/admin/tenants'));
}

// 加载用户列表
async function loadUsers() {
  renderUsers(await requestJson('/api/admin/users'));
}

// 加载词库、关卡与广告数据
async function loadContentAndAds() {
  const [wordbooks, levels, ads] = await Promise.all([
    requestJson('/api/admin/wordbooks'),
    requestJson('/api/admin/levels'),
    requestJson('/api/admin/ad-slots'),
  ]);
  renderContent(wordbooks, levels);
  renderAds(ads);
}

// 提交通用表单，成功后刷新对应数据
async function submitForm(form, path, transform) {
  const data = new FormData(form);
  const payload = transform ? transform(data) : Object.fromEntries(data.entries());
  await requestJson(path, { method: 'POST', body: JSON.stringify(payload) });
  form.reset();
}
// 初始化视图切换与事件
function init() {
  document.querySelector('#nav').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    document.querySelectorAll('#nav button').forEach((item) => item.classList.remove('active'));
    document.querySelectorAll('.view').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
    document.querySelector(`#${button.dataset.view}-view`).classList.add('active');
  });

  document.querySelector('#tenant-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await submitForm(event.target, '/api/admin/tenants');
      await loadTenants();
    } catch (error) {
      alert(error.message);
    }
  });

  document.querySelector('#tenant-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-approve]');
    if (!button) return;
    try {
      await requestJson(`/api/admin/tenants/${button.dataset.approve}/approve`, { method: 'POST' });
      await loadTenants();
    } catch (error) {
      alert(error.message);
    }
  });

  document.querySelector('#wordbook-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const payload = {
      name: data.get('name'),
      className: data.get('className'),
      words: String(data.get('words')).split(/\r?\n/).filter(Boolean).map((line) => {
        const [en, zh] = line.split(',');
        return { en: en.trim(), zh: (zh || '').trim() };
      }),
    };
    try {
      await submitForm(event.target, '/api/admin/wordbooks', () => payload);
      await loadContentAndAds();
    } catch (error) {
      alert(error.message);
    }
  });

  document.querySelector('#level-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await submitForm(event.target, '/api/admin/levels', (data) => ({
        name: data.get('name'),
        type: data.get('type'),
        questionCount: Number(data.get('questionCount')),
      }));
      await loadContentAndAds();
    } catch (error) {
      alert(error.message);
    }
  });

  document.querySelector('#ad-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await submitForm(event.target, '/api/admin/ad-slots');
      await loadContentAndAds();
    } catch (error) {
      alert(error.message);
    }
  });

  Promise.all([loadTenants(), loadUsers(), loadContentAndAds()]).catch((error) => {
    console.error(error);
  });
}

init();
