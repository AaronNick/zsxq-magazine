#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const source = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : "";
};
const target = value("--target") || "universal";
const customPath = value("--path");
const force = args.includes("--force");
const destinations = target === "universal"
  ? [
      resolve(homedir(), ".agents/skills/zsxq-magazine"),
      resolve(homedir(), ".codex/skills/zsxq-magazine"),
      resolve(homedir(), ".claude/skills/zsxq-magazine")
    ]
  : target === "both"
  ? [resolve(homedir(), ".codex/skills/zsxq-magazine"), resolve(homedir(), ".claude/skills/zsxq-magazine")]
  : target === "codex" ? [resolve(homedir(), ".codex/skills/zsxq-magazine")]
    : target === "claude" ? [resolve(homedir(), ".claude/skills/zsxq-magazine")]
      : target === "path" && customPath ? [resolve(customPath)] : [];

if (!destinations.length) {
  console.error("Usage: node scripts/install.mjs --target universal|codex|claude|both|path [--path DIR] [--force]");
  process.exit(2);
}

for (const destination of destinations) {
  if (destination === source) {
    console.log(`✓ 已位于目标目录：${destination}`);
    continue;
  }
  if (existsSync(destination) && !force) {
    console.error(`✗ 目标已存在：${destination}`);
    console.error("  为避免覆盖已有修改，安装已停止。确认要更新时加 --force。" );
    process.exitCode = 1;
    continue;
  }
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, {
    recursive: true,
    force,
    filter: (entry) => {
      const name = basename(entry);
      return ![".DS_Store", "source.json", "edition.json"].includes(name)
        && !name.endsWith(".html")
        && !(statSync(entry).isDirectory() && [".git", "node_modules"].includes(name));
    }
  });
  console.log(`✓ 已安装到：${destination}`);
  const doctor = spawnSync(process.execPath, [resolve(destination, "scripts/doctor.mjs")], { encoding: "utf8" });
  process.stdout.write(doctor.stdout || "");
  process.stderr.write(doctor.stderr || "");
}
