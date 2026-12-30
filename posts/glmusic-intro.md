---
title: "glMusic：听歌这件事，值得一个原生应用"
published: 2026-12-30
description: "我自己做的全平台原生音乐播放器 glMusic：毛玻璃界面、逐字歌词、私人 FM、本地音乐库，macOS / Android / iOS / Windows / Linux 都能听。"
tags: ["glMusic", "音乐播放器", "开源", "macOS", "SwiftUI"]
category: 我的作品
image: https://golove.github.io/glMusic/screenshots/home.jpg
draft: false
---

这是我自己做的一个音乐播放器，叫 **glMusic**。

做它的原因很简单：听歌这件事，值得一个原生应用。不是套壳网页，不是臃肿的 Electron，而是用每个平台自己的原生技术认真打磨——macOS 上是 SwiftUI，Android 上是 Kotlin + Compose / Media3，iOS 是 SwiftUI，Windows 和 Linux 用 Flutter 对齐同样的视觉。打开快、占用低，播放时 CPU 大约 5%。

![glMusic 首页](https://golove.github.io/glMusic/screenshots/home.jpg)

## 歌词，唱到哪，亮到哪

这是我最在意的部分。有逐字时间轴（YRC）的歌，扫光精确到每个字的起落和长音延展；只有行级歌词的歌，就老老实实整行高亮，绝不拿估算的假进度糊弄。双语对照、景深虚焦、封面模糊沉浸打底，桌面上还有悬浮双行歌词，锁定后鼠标穿透，工作游戏都不打扰。

![双语逐字歌词](https://golove.github.io/glMusic/screenshots/lyrics.jpg)

## 发现音乐

私人 FM 根据你的红心品味默默续播，每日推荐、歌单广场、排行榜、新碟上架、热门歌手、电台播客都有，浏览时不会打断当前播放队列。

![私人 FM](https://golove.github.io/glMusic/screenshots/fm.jpg)

![歌单广场](https://golove.github.io/glMusic/screenshots/plaza.jpg)

![排行榜](https://golove.github.io/glMusic/screenshots/charts.jpg)

## 你的音乐库

扫码登录网易云即可同步自建歌单、收藏歌单和「我喜欢的音乐」，不用自己部署任何后端服务。本地音乐拖进来就能扫描封面和内嵌歌词，FLAC、ALAC、MP3、M4A、WAV、OPUS 都支持；在线歌曲可以下载离线听。

![专辑墙](https://golove.github.io/glMusic/screenshots/albums.jpg)

![本地与下载](https://golove.github.io/glMusic/screenshots/local.jpg)

## 一些细节

- **毛玻璃界面**：侧边栏和播放器是真正的系统材质，内容从玻璃下透过，主题色可以自己换，6 套实时氛围主题。
- **菜单栏律动**：状态栏音符跟着真实音频频谱跳动，点开就是迷你控制器。
- **多音源队列**：灰歌自动按优先级接力匹配，音源顺序可以自己排。
- **切歌无爆音**：下一首提前预加载，曲末自然交叉渐变。
- **桌面小组件**：iOS 和 Android 都有原生小组件，抬手就能控制播放。

![音源设置](https://golove.github.io/glMusic/screenshots/source.jpg)

## 下载

当前版本 v0.4.7，完全免费、开源。

- 官网（各平台下载）：[golove.github.io/glMusic](https://golove.github.io/glMusic/)
- 源码与发布页：[github.com/golove/glMusic](https://github.com/golove/glMusic)
- 最新版直达：[GitHub Releases](https://github.com/golove/glMusic/releases/latest)

macOS 15+、Android、Windows、Linux 都有安装包，iOS 版在持续打磨中。在线音乐内容来自你登录的网易云音乐账号，歌曲可用性与音质以账号权益为准。

下一首歌，用 glMusic 听。
