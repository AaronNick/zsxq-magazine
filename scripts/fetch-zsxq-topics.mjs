#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function args(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) throw new Error(`Unexpected argument: ${argv[i]}`);
    out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}

const options = args(process.argv);
if (!options.edition || !options.output) {
  console.error("Usage: fetch-zsxq-topics.mjs --edition edition.json --output source.json");
  process.exit(2);
}

const edition = JSON.parse(readFileSync(resolve(options.edition), "utf8"));
if (!Array.isArray(edition.articles) || edition.articles.length === 0) {
  throw new Error("edition.json must contain at least one article");
}

let detectedGroup = null;
const topics = edition.articles.map(({ topic_id: topicId }) => {
  if (!topicId) throw new Error("Every edition article requires topic_id");
  const raw = execFileSync(
    "zsxq-cli",
    ["topic", "+detail", "--topic-id", String(topicId), "--json"],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }
  );
  const topic = JSON.parse(raw).topic;
  if (!topic) throw new Error(`No topic returned for ${topicId}`);
  detectedGroup ||= topic.group;
  return {
    topic_id: String(topicId),
    owner: { name: topic.owner?.name || "" },
    create_time: topic.create_time,
    content: topic.content || "",
    images: (topic.images || []).map((image) => {
      const source = image.original || image.large || image.thumbnail;
      return {
        url: source?.url || "",
        width: source?.width || 0,
        height: source?.height || 0,
        mime_type: `image/${image.type === "jpg" ? "jpeg" : image.type || "jpeg"}`,
        source_variant: image.original ? "original" : image.large ? "large" : "thumbnail"
      };
    }).filter((image) => image.url && image.width > 0 && image.height > 0),
    files: (topic.files || []).map((file) => ({
      name: file.name || file.filename || "附件",
      size: Number(file.size || 0),
      duration: Number(file.duration || 0)
    }))
  };
});
const groupId = String(detectedGroup?.group_id || edition.publication?.group_id || "");
const groupName = detectedGroup?.name || edition.publication?.group_name || "";
if (!groupId || !groupName) throw new Error("Unable to determine source group");

const source = {
  schema_version: "1.0",
  publication: {
    group_id: groupId,
    group_name: groupName,
    group_url: `https://wx.zsxq.com/group/${groupId}`
  },
  topics
};
writeFileSync(resolve(options.output), `${JSON.stringify(source, null, 2)}\n`);
console.log(`${resolve(options.output)}\t${topics.length} topics`);
