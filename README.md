# 小小脑力探险岛 · 儿童执行功能（EF）测评集成门户

## 项目简介

**小小脑力探险岛**是一个面向儿童执行功能（Executive Function, EF）现场测评的纯前端集成门户。

- **零构建部署**：纯 HTML / CSS / JavaScript 实现，无需打包编译或后端服务，开箱即用。
- **不依赖外部 CDN**：所有样式与脚本均在本地运行，加载迅速且适合网络受限的测评现场。
- **儿童友好界面**：视觉风格轻松友好，操作清晰，帮助小朋友保持专注与参与感。
- **多端适配**：适配 iPad、安卓平板及台式/笔记本电脑。
- **平滑衔接既有实验**：底层测评任务仍跳转至 `psyexp.online` 平台执行，门户负责统一入口、进度打卡与记录导出。

## 目录结构

```text
ef-portal/
├── index.html        # 主页面结构与交互入口
├── styles.css        # 页面样式与多端响应式布局
├── app.js            # 核心逻辑（被试登记、任务状态流转、设置、CSV 导出等）
├── tasks-config.js   # 默认任务列表与 psyexp.online 链接配置
├── README.md         # 项目说明与部署文档
├── .nojekyll         # GitHub Pages 静态资源直出标记
└── .gitignore        # Git 忽略规则
```

## 内置 4 项任务

| 任务标识 | 中文名称 | 默认 psyexp.online 链接 |
| :--- | :--- | :--- |
| `Flanker` | 小鱼方向大挑战 | `https://www.psyexp.online/exp?username=EFexam&name=flanker-PAD` |
| `Corsi_Block_Tapping` | 魔法积木记忆 | `https://www.psyexp.online/exp?username=EFexam&name=Corsi_Block_Tapping_Task-PAD` |
| `Wisconsin_Card_Sorting` | 奇妙卡片分类 | `https://www.psyexp.online/exp?username=EFexam&name=Wisconsin_Card_Sorting_Test-PAD` |
| `Go/No-Go` | 快手小反应 | `https://www.psyexp.online/exp?username=EFexam&name=GoNoGo-PAD` |

> **提示**：`psyexp.online` 裸域名可能出现证书告警及 `HTTP 418` 错误，请务必使用带 `www.` 的 `https://www.psyexp.online/...` 地址。门户程序也会自动将缺少 `www.` 的 `psyexp.online` 链接规范化为 `https://www.psyexp.online/...`。

## 如何修改游戏链接

### 方法一：永久修改 `tasks-config.js`

适合需要统一更改团队或项目默认实验地址的场景：

1. 使用文本编辑器打开 `tasks-config.js`。
2. 找到对应任务的链接字段，替换为新的 `psyexp.online` 实验 URL。
3. 保存文件并重新刷新页面（如已部署到 GitHub Pages，推送提交后等待自动更新生效）。

### 方法二：通过「主试设置」临时覆盖（`localStorage`）

适合主试在单台设备上临时切换实验版本或测试链接：

1. 点击页面右上角的 **「主试设置」** 按钮。
2. 在弹出的设置面板中修改对应任务的游戏链接并保存，自定义地址将保存在当前浏览器的 `localStorage` 中，仅对当前设备/浏览器生效。
3. 如需还原为 `tasks-config.js` 中的原始地址，在「主试设置」中点击 **「恢复默认」** 即可清除本地覆盖配置。

## 使用流程与数据导出说明

### 使用流程

1. **被试登记与一键复制编号**：录入小朋友的基本信息（如被试编号、姓名、主试、测评日期等），支持一键复制被试编号，方便粘贴到 `psyexp.online` 登录或记录表单中。
2. **三态流转与防误触打卡**：每项任务支持清晰的三种状态流转（待开始 / 进行中 / 已完成），并配备防误触确认机制，避免测评过程中因意外点击导致状态或时间记录出错。
3. **通关电子奖状与打印**：小朋友完成全部测评任务后，可生成通关电子奖状，并支持直接打印留念或激励。
4. **切换下一位小朋友归档**：完成当前被试测评后，可将本次记录归档并重置面板，无缝切换至下一位小朋友继续测评。

### CSV 数据导出

门户支持将测评记录导出为 CSV 文件，文件采用 **UTF-8 BOM** 编码，使用 **Microsoft Excel** 直接打开时中文不会乱码。

导出字段列表如下：

- `subject_id`（被试编号）
- `child_name`（儿童姓名）
- `experimenter`（主试）
- `test_date`（测评日期）
- `completed_count`（已完成任务数）
- `<task>_status`（任务状态）
- `<task>_start_time`（任务开始时间）
- `<task>_finish_time`（任务完成时间）
- `<task>_duration_sec`（任务耗时，单位：秒）
- `notes`（备注）

## 本地预览说明

### 方式一：直接打开

直接双击 `ef-portal/index.html`，在默认浏览器中即可打开使用。

### 方式二：使用本地 HTTP 服务（推荐）

在 `ef-portal` 目录下打开终端，运行：

```bash
python -m http.server 8000
```

随后在浏览器中访问：

```text
http://localhost:8000
```

## GitHub Pages 部署步骤

1. **创建仓库**：在 GitHub 上新建一个仓库（例如 `ef-portal`）。
2. **推送代码**：将 `ef-portal` 目录下的所有文件提交并推送到仓库的 `main` 分支。
3. **开启 Pages**：进入仓库的 `Settings` -> `Pages`，在 `Build and deployment` 下的 `Branch` 中选择 `main` 分支与 `/ (root)` 目录，点击 **Save** 保存。
4. **访问站点**：等待约 1～2 分钟构建完成后，即可通过 GitHub Pages 提供的网址在平板或电脑上直接访问。仓库内已包含 `.nojekyll` 文件，GitHub Pages 会直接提供静态资源。
