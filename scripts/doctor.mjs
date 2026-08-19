#!/usr/bin/env node
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const skillDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const json = process.argv.includes("--json");
const online = process.argv.includes("--online");
const checks = [];

function commandInfo(command, args = ["--version"]) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 15000 });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout || result.stderr || ""}`.trim();
}

function add(name, status, detail, fix = "") {
  checks.push({ name, status, detail, fix });
}

const major = Number(process.versions.node.split(".")[0]);
add(
  "Node.js",
  major >= 18 ? "ok" : "error",
  `当前版本 ${process.version}`,
  "安装 Node.js 18 或更高版本：macOS 可用 `brew install node`；Windows 可用 `winget install OpenJS.NodeJS.LTS`；Linux 可用 nvm 安装 LTS。"
);

const cliVersion = commandInfo("zsxq-cli", ["--version"]);
if (!cliVersion) {
  add("zsxq-cli", online ? "error" : "warn", "未找到命令", "在线取数需要安装：`npm install -g zsxq-cli`；安装后运行 `zsxq-cli auth login`。已有 source.json 时可跳过。" );
} else {
  add("zsxq-cli", "ok", cliVersion);
  const auth = commandInfo("zsxq-cli", ["auth", "status"]);
  if (auth) add("知识星球登录", /logged in|已登录|authenticated/i.test(auth) ? "ok" : "warn", auth.replace(/\s+/g, " "));
  else add("知识星球登录", "warn", "无法确认登录状态", "运行 `zsxq-cli auth status`；在线取数失败时运行 `zsxq-cli auth login`。" );
}

const imageTool = commandInfo("magick") ? "magick" : (commandInfo("convert") ? "convert" : "");
add(
  "ImageMagick",
  imageTool ? "ok" : "optional",
  imageTool ? `${imageTool} 可用，图片会按默认规则压缩` : "未找到；仍可生成，但会保留原图",
  "可选安装：macOS `brew install imagemagick`；Windows `winget install ImageMagick.ImageMagick`；Debian/Ubuntu `sudo apt-get install imagemagick`。"
);

for (const file of ["scripts/fetch-zsxq-topics.mjs", "scripts/render-magazine.mjs", "scripts/validate-magazine.mjs", "assets/magazine.css"]) {
  add(`资源 ${file}`, existsSync(resolve(skillDir, file)) ? "ok" : "error", existsSync(resolve(skillDir, file)) ? "存在" : "缺失", "请重新复制完整的 zsxq-magazine 文件夹。" );
}

if (online && cliVersion && commandInfo("zsxq-cli", ["group", "+list", "--limit", "1", "--json"])) add("在线访问", "ok", "可以读取星球列表");
else if (online && cliVersion) add("在线访问", "error", "无法读取星球列表", "确认已登录、网络可用，并确认账号对目标星球有访问权限。" );

const errors = checks.filter((check) => check.status === "error");
const warnings = checks.filter((check) => ["warn", "optional"].includes(check.status));
if (json) {
  console.log(JSON.stringify({ ok: errors.length === 0, errors: errors.length, warnings: warnings.length, checks }, null, 2));
} else {
  console.log("zsxq-magazine 环境检查");
  for (const check of checks) {
    const icon = { ok: "✓", error: "✗", warn: "!", optional: "~" }[check.status];
    console.log(`${icon} ${check.name}: ${check.detail}`);
    if (check.status !== "ok" && check.fix) console.log(`  → ${check.fix}`);
  }
  console.log(errors.length ? `\n未通过：${errors.length} 项；修复后重新运行 doctor。` : "\n基础环境已就绪，可以生成小刊。" );
  if (warnings.length) console.log("提示：标记为可选的依赖不会阻止生成，但可能影响在线取数或图片压缩。" );
}
process.exitCode = errors.length ? 1 : 0;
