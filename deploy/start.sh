#!/usr/bin/env sh
# 晋江市虹启智信息咨询工作室
# 飞扬研发中心
# 负责人 吴赐虹

set -eu

# 切换到脚本所在目录
cd "$(dirname "$0")"

# 回到项目根目录，保证 server/index.js 相对路径可用
cd ..

# 检查 Node.js 是否可用
if ! command -v node >/dev/null 2>&1; then
    echo "未检测到 Node.js，请先安装 Node.js 22 或以上版本后重试。"
    exit 1
fi

# 启动本地服务，默认端口为 3000
node server/index.js
