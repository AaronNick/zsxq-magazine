#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function args(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) out[argv[i].slice(2)] = argv[++i];
  return out;
}

const decodeHtml = (value) => value
  .replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const normalize = (value) => decodeHtml(value)
  .replace(/<e\s+type="web"[^>]*title="([^"]*)"[^>]*\/>/g, (_, title) => decodeURIComponent(title))
  .replace(/<e\s+type="hashtag"[^>]*title="([^"]+)"[^>]*\/>/g, (_, title) => decodeURIComponent(title))
  .replace(/<e\s+type="mention"[^>]*title="([^"]+)"[^>]*\/>/g, (_, title) => decodeURIComponent(title))
  .replace(/!\[[^\]]*\]\(https?:\/\/[^)]+\)/g, "")
  .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
  .replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s*[-*●○]\s+/gm, "")
  .replace(/^\s*>\s?/gm, "")
  .replace(/^\s*\d+[.、]\s+/gm, "").replace(/\\[-*]/g, (match) => match[1])
  .replace(/\*\*|`/g, "").replace(/[\s\u00a0]+/g, "")
  .replace(/[“”]/g, "\"").replace(/[‘’]/g, "'");

const options = args(process.argv);
if (!options.source || !options.edition || !options.html) {
  console.error("Usage: validate-magazine.mjs --source source.json --edition edition.json --html magazine.html");
  process.exit(2);
}
const source = JSON.parse(readFileSync(resolve(options.source), "utf8"));
const edition = JSON.parse(readFileSync(resolve(options.edition), "utf8"));
const html = readFileSync(resolve(options.html), "utf8");
const errors = [];
const publication = edition.publication || {};
const titleLines = Array.isArray(publication.title_lines) && publication.title_lines.length
  ? publication.title_lines.map(String)
  : [String(publication.title || "")];
const titleEmphasis = Array.isArray(publication.title_emphasis)
  ? publication.title_emphasis.map(String).map((value) => value.trim()).filter(Boolean)
  : (publication.title_emphasis ? [String(publication.title_emphasis).trim()] : []);
if (titleEmphasis.length > 2) errors.push("At most 2 title_emphasis phrases are allowed");
for (const phrase of titleEmphasis) {
  if (!titleLines.some((line) => line.includes(phrase))) {
    errors.push(`title_emphasis is not contained in a title line: ${phrase}`);
  }
}
for (const [name, fallback] of [["accent", "#963c30"], ["accent_dark", "#682a23"]]) {
  const value = publication[name] || fallback;
  if (!/^#[0-9a-f]{6}$/i.test(value)) errors.push(`${name} must be a 6-digit hex color`);
}
const topicMap = new Map((source.topics || []).map((topic) => [String(topic.topic_id), topic]));
const visible = normalize(html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " "));
const sourceHasBlockquote = (source.topics || []).some((topic) => /^\s*>\s?/m.test(topic.content || ""));
if (sourceHasBlockquote && !/<blockquote\b/i.test(html)) errors.push("Markdown blockquote was not rendered");

for (const article of edition.articles || []) {
  const topic = topicMap.get(String(article.topic_id));
  if (!topic) { errors.push(`Missing source topic ${article.topic_id}`); continue; }
  const lines = topic.content.split(/\r?\n/).map(normalize).filter((line) => line.length >= 2 && !/^---+$/.test(line));
  const missing = lines.filter((line) => !visible.includes(line));
  if (missing.length) errors.push(`Topic ${article.topic_id}: ${missing.length} source line(s) missing`);
  for (const file of topic.files || []) if (!html.includes(String(file.name).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"))) errors.push(`Topic ${article.topic_id}: missing attachment ${file.name}`);
}
if (/<(?:audio|video|iframe|object|embed)\b/i.test(html)) errors.push("Interactive media element found");
if (/data:(?:audio|video|application)\//i.test(html)) errors.push("Attachment binary is embedded");
if (/object-fit\s*:\s*cover/i.test(html)) errors.push("Image cropping rule found");
const imageCount = (source.topics || []).reduce((sum, topic) => sum + (topic.images || []).length, 0);
if (imageCount > 0 && !html.includes("adaptive-gallery")) errors.push("Adaptive gallery styles are missing");
if (!html.includes("class=\"publication-shell\"")) errors.push("Unified publication shell is missing");
if (edition.publication?.cover?.mode === "image" && edition.publication?.cover?.layout !== "immersive" && !/<figure class="cover-visual">/.test(html)) errors.push("Configured cover image was not rendered");
if (edition.publication?.cover?.mode === "image" && edition.publication?.cover?.layout === "immersive" && !/class="cover[^\"]*cover-immersive/.test(html)) errors.push("Configured immersive cover was not rendered");
if (/专题小(?:册|志)/.test(visible)) errors.push("Deprecated 小册/小志 terminology found");
if (/收录时段<\/dt><dd>[^<]*[〇一二三四五六七八九]/.test(html)) errors.push("Non-Arabic numeral in colophon range");
if (!new RegExp(`href=["']${(source.publication.group_url || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(html)) errors.push("Linked source group is missing from colophon");

if (errors.length) {
  errors.forEach((error) => console.error(`FAIL ${error}`));
  process.exit(1);
}
console.log(`OK ${resolve(options.html)}: ${edition.articles.length} complete topics, static attachments, adaptive images`);
