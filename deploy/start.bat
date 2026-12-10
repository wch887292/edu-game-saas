rem 晋江市虹启智信息咨询工作室
rem 飞扬研发中心
rem 负责人 吴赐虹

@echo off
setlocal

rem 切换到脚本所在目录
cd /d "%~dp0"

rem 回到项目根目录，保证 server/index.js 相对路径可用
cd ..

rem 检查 Node.js 是否已安装
where node >nul 2>nul
if errorlevel 1 (
    echo 未检测到 Node.js，请先安装 Node.js 22 或以上版本后重试。
    pause
    exit /b 1
)

rem 启动本地服务，默认端口为 3000
node server/index.js
