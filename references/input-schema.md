# 输入契约

渲染分为 `source.json` 和 `edition.json`。前者只保存原始内容，后者只保存编辑决策。两者通过 `topic_id` 关联，避免模型复制或改写长正文。

## `source.json`

```json
{
  "schema_version": "1.0",
  "publication": {
    "group_id": "48844118148258",
    "group_name": "产品实验室",
    "group_url": "https://wx.zsxq.com/group/48844118148258"
  },
  "topics": [
    {
      "topic_id": "45811848118451888",
      "owner": { "name": "Owen" },
      "create_time": "2026-04-03T10:30:00+08:00",
      "content": "原帖完整正文",
      "images": [
        {
          "url": "https://example.invalid/image.jpg",
          "width": 1600,
          "height": 1200,
          "mime_type": "image/jpeg"
        }
      ],
      "files": [
        {
          "name": "研究报告.pdf",
          "size": 1843200,
          "duration": 0
        }
      ]
    }
  ]
}
```

`images[].url` 可以是 HTTPS URL 或 `data:image/...`。宽高应为正整数。从知识星球取数时优先写入 `original` URL，并用 `source_variant: "original"` 标记；渲染阶段再生成屏幕阅读版本。附件不需要直链；小刊统一链接回原帖。

## `edition.json`

```json
{
  "schema_version": "1.0",
  "publication": {
    "title": "做出来，还要走出去",
    "title_lines": ["做出来", "还要走出去"],
    "title_emphasis": ["走出去"],
    "subtitle": "轻应用的价值，不只在生成那一刻，也在分发、协作与持续打磨",
    "english_label": "FROM MAKING TO SHARING",
    "issue": "02",
    "author": "Owen",
    "accent": "#286052",
    "accent_dark": "#1d453b",
    "cover": {
      "mode": "image",
      "layout": "split",
      "topic_id": "45811848118451888",
      "image_index": 1,
      "alt": "可选的简洁图片说明"
    },
    "intro_title": "当构建越来越容易，产品的难题开始移向前后两端。",
    "intro": ["只描述本刊实际收录内容的简洁导读。"],
    "closing": "只基于收录主题形成的简短概括。",
    "compiled_date": "2026-08-19",
    "show_editorial_policy": false
  },
  "articles": [
    {
      "topic_id": "45811848118451888",
      "title": "轻应用第一次有了容器",
      "note": "说明这篇原帖为何属于本专题。",
      "transition_after": "可选；只在确有章节转折时添加。"
    }
  ]
}
```

## 必填与默认值

- 必填：`publication.title`、`articles[].topic_id`、`articles[].title`、`articles[].note`。
- 来源星球名称和链接来自 `source.json`，不得在编辑配置中重复维护。
- `title_lines` 省略时使用完整标题一行显示；它只控制视觉断行，不代表强调重点。
- `title_emphasis` 可为字符串或字符串数组，按语义指定首页标题中需要使用主题色的词或短语；省略或为空时不强调。强调短语必须原样出现在某一行 `title_lines` 中，不能为了配色改写标题或跨行拼接。
- `english_label` 由专题语义生成；不确定时省略，不使用泛化或虚构描述。
- `issue` 只用于文件版本、页面标题和打印页脚，不在封面重复展示。
- `accent` 与 `accent_dark` 默认使用克制的砖红色；避免蓝紫色和渐变。配色选择见 `editorial-rules.md` 的主题色规则。
- `cover` 省略时使用文字封面。只有图片通过 `editorial-rules.md` 的封面判断后才设置 `mode: "image"`；`topic_id` 必须属于本刊，`image_index` 从 `1` 开始并指向该原帖图片。
- 图片封面只引用 `source.json` 中的原帖图片，不在 `edition.json` 复制 URL，不引入外部图片。
- `cover.layout` 默认为 `split`，使用稳妥的图文并置。只有图片能代表整期专题、清晰，并有足够画面留白承载标题时，才显式使用 `immersive`；沉浸式封面不得依赖强裁切或复杂画面上的文字叠压。
- `compiled_date` 省略时使用运行当天日期。
- `transition_after` 属于当前文章之后的过场。没有真实转折就省略。
- `show_editorial_policy` 默认 `false`，避免在成品中加入解释性文字。

## 稳定性约束

- `topic_id` 在 `edition.json` 内必须唯一，并且能在 `source.json` 中找到。
- 文章顺序完全由 `edition.json` 决定。
- 不在 `edition.json` 复制 `content`、`images`、`files`，防止原文出现两个真源。
- 可给 `publication` 和 `article` 增加未知字段；当前渲染器会忽略它们，便于未来扩展。

## 图片输出

- 默认从原图生成 WebP，最长边 `1600px`、质量 `90`，不放大小图。
- `1600px` 为正文最大宽度约 `680px` 的 Retina 屏幕保留超过 2 倍像素密度。
- 可用 `--image-max-px 800..4096` 和 `--image-quality 70..100` 覆盖默认值。
- 压缩需要 ImageMagick 的 `magick` 或 `convert`。环境缺失时直接嵌入原图，不回退到模糊的缩略图。
