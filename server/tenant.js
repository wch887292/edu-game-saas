// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// 主域名常量：所有机构子域名都挂在该主域名下
const MAIN_DOMAIN = 'edu-game.com';

// IPv4 判断：用于排除 IP 直连访问
const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * 按 Host 头解析机构子域名。
 * 形如 org.maindomain.com 返回机构标识 org；
 * 主域名本身、IP、localhost 等返回 null。
 * @param {string|undefined} hostHeader 请求头中的 Host 值，可带端口
 * @returns {string|null} 机构标识
 */
function parseTenantHost(hostHeader) {
  if (!hostHeader) {
    return null;
  }

  // 统一小写并去掉端口，例如 org.edu-game.com:3000 -> org.edu-game.com
  const hostname = String(hostHeader).trim().toLowerCase().split(':')[0];

  if (!hostname) {
    return null;
  }

  // IPv4（如 127.0.0.1）不属于任何机构
  if (IPV4_PATTERN.test(hostname)) {
    return null;
  }

  // IPv6（如 [::1]）与 localhost 同样返回 null
  if (hostname.startsWith('[') || hostname === 'localhost') {
    return null;
  }

  const labels = hostname.split('.');
  const mainLabels = MAIN_DOMAIN.split('.');

  // 至少需要“机构标识 + 主域名”两段以上
  if (labels.length <= mainLabels.length) {
    return null;
  }

  // 校验尾部是否恰好为主域名
  const tail = labels.slice(-mainLabels.length).join('.');
  if (tail !== MAIN_DOMAIN) {
    return null;
  }

  // 取主域名前缀作为机构标识，例如 org.edu-game.com -> org
  const tenant = labels.slice(0, labels.length - mainLabels.length).join('.');
  return tenant || null;
}

module.exports = {
  parseTenantHost,
  MAIN_DOMAIN,
};
