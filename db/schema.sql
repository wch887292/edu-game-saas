-- 晋江市虹启智信息咨询工作室
-- 飞扬研发中心
-- 负责人 吴赐虹

-- M1 阶段 SQLite 建表脚本：共十张表
-- 时间字段统一使用 TEXT 存 ISO 字符串，便于与 JS 侧保持一致

-- 机构表：SaaS 多租户主体
CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  subdomain TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 用户表：隶属于机构，role 区分 admin/teacher/student
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  nickname TEXT,
  role TEXT NOT NULL DEFAULT 'student',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

-- 单词本表：机构内维护的词书
CREATE TABLE IF NOT EXISTS wordbooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

-- 单词表：挂在词书下
CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  word TEXT NOT NULL,
  phonetic TEXT,
  meaning TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (book_id) REFERENCES wordbooks(id)
);

-- 关卡表：游戏关卡配置，可关联词书
CREATE TABLE IF NOT EXISTS levels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  book_id INTEGER,
  name TEXT NOT NULL,
  order_no INTEGER NOT NULL DEFAULT 1,
  exp_reward INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (book_id) REFERENCES wordbooks(id)
);

-- 游玩记录表：学生闯关流水
CREATE TABLE IF NOT EXISTS play_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  level_id INTEGER NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (level_id) REFERENCES levels(id)
);

-- 作业表：教师布置的单词任务
CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  book_id INTEGER,
  title TEXT NOT NULL,
  due_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (book_id) REFERENCES wordbooks(id)
);

-- 作业完成记录表：学生提交情况
CREATE TABLE IF NOT EXISTS assignment_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  score INTEGER,
  finished_at TEXT,
  FOREIGN KEY (assignment_id) REFERENCES assignments(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 广告位表：机构可配置的运营位
CREATE TABLE IF NOT EXISTS ad_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  position TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

-- 音标表：音标学习素材
CREATE TABLE IF NOT EXISTS phonetic_symbols (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  name_zh TEXT,
  example_word TEXT,
  audio_url TEXT
);
