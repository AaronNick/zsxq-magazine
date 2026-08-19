# 集成方式

本 Skill 以 `source.json` 和 `edition.json` 为稳定数据边界。调用方负责提供内容访问能力或标准输入；小刊 Skill 负责策划流程、编辑决策、确定性渲染与验证。它可以编排搜索和读取动作，但不自行实现平台登录、星球检索或内容写入能力。

## 分发与安装

分享时只需提供完整的 `zsxq-magazine` 文件夹或压缩包，不要包含真实 `source.json`、输出 HTML、带签名图片 URL、Cookie 或 Token。解压后可用跨平台 Node 安装器：

```bash
# 不确定使用哪种工具：安装到 Agent Skills、Codex 和 Claude Code 标准目录
curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash

# 指定安装目标
node zsxq-magazine/scripts/install.mjs --target codex
node zsxq-magazine/scripts/install.mjs --target claude
# Codex 和 Claude Code 两边都安装
node zsxq-magazine/scripts/install.mjs --target both
```

安装器遇到已有目录时默认停止，避免覆盖朋友自己的修改；明确更新时使用 `--force`。也可手动复制，位置按调用模型选择：

| 调用环境 | 推荐位置 |
|---|---|
| 支持 Agent Skills 标准的工具 | `~/.agents/skills/zsxq-magazine` |
| Codex | `~/.codex/skills/zsxq-magazine` |
| Claude Code 全局 | `~/.claude/skills/zsxq-magazine` |
| Claude Code 项目 | `<项目>/.claude/skills/zsxq-magazine` |
| 其他模型或 CI | 任意目录；明确把该目录的 `SKILL.md` 作为指令，并运行其中的 Node 脚本 |

复制后运行：

```bash
node /path/to/zsxq-magazine/scripts/doctor.mjs
```

必需依赖只有 Node.js 18+。在线从知识星球发现和读取主题还需要：

```bash
npm install -g zsxq-cli
zsxq-cli auth login
```

ImageMagick 只用于图片压缩，不是阻断依赖；缺失时渲染器会保留原图。doctor 会根据当前系统打印对应安装提示。目标星球还必须允许当前账号读取内容；登录成功不等于拥有每个星球的 Skill 权限。

给朋友或其他 AI 的最短安装说明：

> 安装这个 `zsxq-magazine` Skill：不知道使用哪种工具时，直接运行 `curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash`，它会安装到 Agent Skills、Codex 和 Claude Code 的标准目录。其他支持自定义 Skill 目录的工具，可克隆仓库后运行 `node scripts/install.mjs --target path --path <你的 Skill 目录>`。安装后读取 `SKILL.md`，再按 doctor 提示补依赖。需要在线读取知识星球时安装并登录 `zsxq-cli`；已有 `source.json` 时可直接离线生成。

## 与 `zsxq-cli` 配合

在线策划需要调用方使用以下只读命令；因此只安装本 Skill、没有完整 `$zsxq` Skill 时，通用 Agent 仍能完成任务：

```bash
zsxq-cli group +list --limit 200 --json
zsxq-cli group +hashtags --group-id GROUP_ID --json
zsxq-cli group +topics --group-id GROUP_ID --limit 30 --json
zsxq-cli topic +search --group-id GROUP_ID --query "关键词" --json
zsxq-cli topic +detail --topic-id TOPIC_ID --json
```

`scripts/fetch-zsxq-topics.mjs` 是最终取数适配层。它对 `edition.json` 中已选定的主题逐一调用：

```bash
zsxq-cli topic +detail --topic-id TOPIC_ID --json
```

它把 CLI 返回值转换为稳定的 `source.json`，不写入 Cookie 或认证信息。CLI 字段变化时只更新该适配器，渲染器无需改动。认证、登录和 CLI 修复不属于本 Skill；调用 `$zsxq` 处理。

## 与 `zsxq` Skill 配合

在 `zsxq` 的场景路由中注册「生成专题小刊」后，按以下边界调用：

1. `zsxq` Skill 负责列星球、快速扫描、搜索主题和读取详情。
2. 按 `proposal-workflow.md` 先输出 3 个候选，或对用户指定话题输出 1 份拟收录清单；明确要求直接生成时跳过暂停。
3. 用户回复「继续」时采用推荐项；编号、组合、「全部」「更多」和自然语言调整按候选协议处理。
4. 创建 `edition.json`，其中只保存编辑选择。
5. 调用 `$zsxq-magazine` 的获取、渲染和验证脚本。
6. 返回 HTML 路径；不要把私密 `source.json` 随公开 Skill 分发。

两个 Skill 可以独立升级。`zsxq` 不应复制模板 CSS，`zsxq-magazine` 不应实现登录和星球管理。

调用链中的权限边界保持不变：读取主题不等于授权发布、上传、共享或修改内容。任何外部发布动作必须由调用方另行取得用户授权。

## 与其他模型配合

通用模型需要完成三件事：

1. 按 `proposal-workflow.md` 管理候选、默认动作和一次确认。
2. 根据原始主题列表生成符合契约的 `edition.json`。
3. 依次执行 3 个 Node 脚本；开始前可运行 `node scripts/doctor.mjs --json`，把错误和修复建议展示给用户。

渲染和验证不调用模型 API，不依赖 Codex。Claude、Gemini、本地模型或普通 CI 均可运行；要求 Node.js 18 或更高版本。只有从知识星球在线取数时才额外需要已登录的 `zsxq-cli`。

## 分享

分享整个 `zsxq-magazine` 目录或压缩包即可。公开包只应包含 `SKILL.md`、`agents/`、`scripts/`、`references/`、`assets/`；不要加入真实 `source.json`、带签名的图片 URL、输出小刊或账号凭证。
