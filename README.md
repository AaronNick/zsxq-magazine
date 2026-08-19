# zsxq-magazine

知识星球专题 HTML 小刊 Skill。它会发现和筛选同一星球内的历史主题，保留原帖正文、图片与附件信息，并生成可离线阅读的单文件 HTML。

## 一键安装

不知道朋友使用哪种 AI 编程工具时，直接运行下面这条通用命令。它会安装到开放 Agent Skills 标准目录，以及 Codex、Claude Code 的标准目录；未使用的目录不会影响其他工具。

```bash
curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash
```

安装到 Codex：

```bash
curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash -s -- --target codex
```

安装到 Claude Code：

```bash
curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash -s -- --target claude
```

同时安装到 Codex 和 Claude Code：

```bash
curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash -s -- --target both
```

安装器默认不会覆盖已有 Skill；明确更新时追加 `--force`。

其他支持自定义 Skill 目录的 AI 工具，可先下载仓库后指定目录：

```bash
git clone https://github.com/AaronNick/zsxq-magazine.git
node zsxq-magazine/scripts/install.mjs --target path --path /path/to/your/skills/zsxq-magazine
```

网页聊天工具或不支持本地 Agent Skills 的 AI 无法通过命令安装；可把 GitHub 仓库地址交给该工具，并询问其扩展或系统提示导入方式。

## 依赖

- 必需：Node.js 18+
- 在线读取知识星球：`zsxq-cli`，并完成 `zsxq-cli auth login`
- 图片压缩：ImageMagick，可选；没有时仍可生成，但会保留原图

安装后运行：

```bash
node ~/.codex/skills/zsxq-magazine/scripts/doctor.mjs
```

完整使用规则见 [SKILL.md](SKILL.md)。
