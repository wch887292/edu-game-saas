晋江市虹启智信息咨询工作室
飞扬研发中心
负责人 吴赐虹

# U 盘免联网运行说明

## 拷贝到 U 盘

1. 准备一个剩余空间不少于 100MB 的 U 盘。
2. 把整个 `edu-game-saas` 目录原样拷贝到 U 盘根目录，不要只拷贝部分子目录。
3. 拷贝完成后确认 U 盘中存在 `server/index.js`、`deploy/start.bat` 和 `deploy/start.sh`。

## 目标机器准备 Node.js

1. 优先安装 Node.js 22 或以上版本，安装时保持默认 PATH 设置。
2. 不能联网安装时，使用便携版 Node.js，把 `node.exe` 所在目录加入系统 PATH，或放到 U 盘并手动配置 PATH。
3. 目标机器只需要浏览器和 Node.js，不需要联网。

## 启动与访问

1. 双击 U 盘中的 `deploy/start.bat`。
2. 看到 Node 服务启动提示后，不要关闭命令行窗口。
3. 在浏览器打开以下入口：

| 端 | 地址 |
| --- | --- |
| 官网 | `http://localhost:3000/` |
| 学生端 | `http://localhost:3000/student/index.html` |
| 老师端 | `http://localhost:3000/teacher/index.html` |
| 运营后台 | `http://localhost:3000/admin/index.html` |

## 更新

1. 在联网机器上更新完整项目目录。
2. 把 U 盘里的旧 `edu-game-saas` 目录删除。
3. 重新拷贝整个新目录，不要只覆盖单个文件，避免遗漏部署脚本或测试文件。
