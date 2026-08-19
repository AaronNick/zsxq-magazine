# zsxq-magazine

知识星球专题 HTML 小刊 Skill。它会发现和筛选同一星球内的历史主题，保留原帖正文、图片与附件信息，并生成可离线阅读的单文件 HTML。

## 一键安装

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

## 依赖

- 必需：Node.js 18+
- 在线读取知识星球：`zsxq-cli`，并完成 `zsxq-cli auth login`
- 图片压缩：ImageMagick，可选；没有时仍可生成，但会保留原图

安装后运行：

```bash
node ~/.codex/skills/zsxq-magazine/scripts/doctor.mjs
```

完整使用规则见 [SKILL.md](SKILL.md)。
