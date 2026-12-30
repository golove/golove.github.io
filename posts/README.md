# 在这里写文章

本地新建一个 Markdown 文件放进这个 `posts/` 文件夹，push 到 main 后网站自动更新。

文件头模板：

```markdown
---
title: "文章标题"
published: 2026-12-30
description: "一句话摘要"
tags: ["随笔"]
category: 随笔
draft: false
---

正文从这里开始，支持标题、列表、表格、引用、代码块、图片和链接。
```

GitHub Trending 自动文章仍由流水线生成到 `src/content/posts/`，不用管。
旧 Astro 站备份在分支 `backup/astro-2026-12-30`。
