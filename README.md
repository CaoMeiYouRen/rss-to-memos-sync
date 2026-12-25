<h1 align="center">rss-to-memos-sync </h1>
<p>
  <img alt="Version" src="https://img.shields.io/github/package-json/v/CaoMeiYouRen/rss-to-memos-sync.svg" />
  <a href="https://app.codecov.io/gh/CaoMeiYouRen/rss-to-memos-sync" target="_blank">
    <img alt="Codecov" src="https://img.shields.io/codecov/c/github/CaoMeiYouRen/rss-to-memos-sync?branch=master">
  </a>
  <a href="https://github.com/CaoMeiYouRen/rss-to-memos-sync/actions?query=workflow%3ARelease" target="_blank">
    <img alt="GitHub Workflow Status" src="https://img.shields.io/github/actions/workflow/status/CaoMeiYouRen/rss-to-memos-sync/release.yml?branch=master">
  </a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13.0-blue.svg" />
  <a href="https://github.com/CaoMeiYouRen/rss-to-memos-sync#readme" target="_blank">
    <img alt="Documentation" src="https://img.shields.io/badge/documentation-yes-brightgreen.svg" />
  </a>
  <a href="https://github.com/CaoMeiYouRen/rss-to-memos-sync/graphs/commit-activity" target="_blank">
    <img alt="Maintenance" src="https://img.shields.io/badge/Maintained%3F-yes-green.svg" />
  </a>
  <a href="https://github.com/CaoMeiYouRen/rss-to-memos-sync/blob/master/LICENSE" target="_blank">
    <img alt="License: MIT" src="https://img.shields.io/github/license/CaoMeiYouRen/rss-to-memos-sync?color=yellow" />
  </a>
</p>


> 从 RSS 源同步内容到 Memos

## 🏠 主页

[https://github.com/CaoMeiYouRen/rss-to-memos-sync#readme](https://github.com/CaoMeiYouRen/rss-to-memos-sync#readme)


## 📦 依赖要求


- node >=22.13.0

## 🚀 安装

```sh
npm install
```

## 👨‍💻 使用

```sh
npm run start
```

## 🛠️ 开发

```sh
npm run dev
```

## 🔐 安全与依赖约束

不可信 RSS/接口 HTML 会先校验 UTF-8 体积（2 MiB）与开/闭标签样序列保守上界（`<`/`</`+字母，10,000，不解析 HTML 词法状态，注释/脚本/属性内文本也可能计入），在 `cheerio.load` 解析阶段限制创建的元素节点数（10,000），解析后、任何 cheerio 选择器/遍历/HTML 转换前还会基于真实 DOM 校验元素节点数（10,000）与嵌套深度（128，含 html/head/body 包装）；超限文章该篇同步失败并计入失败计数，不中断同批其他文章。`parse5-htmlparser2-tree-adapter@7.1.0` 仅从 cheerio 已用传递依赖提升为直接依赖，未升级 domutils。`domutils@3.2.2` 的 Dependabot High #263/#264 受控豁免及同源 moderate 告警的复查安排、可达性评估、缓解细节、复审日期（2027-03-31）与移除条件见 [docs/security-waivers.md](./docs/security-waivers.md)。

## 🔧 编译

```sh
npm run build
```

## 🔍 Lint

```sh
npm run lint
```

## 💾 Commit

```sh
npm run commit
```


## 👤 作者


**CaoMeiYouRen**

* Website: [https://blog.cmyr.ltd/](https://blog.cmyr.ltd/)

* GitHub: [@CaoMeiYouRen](https://github.com/CaoMeiYouRen)


## 🤝 贡献

欢迎 贡献、提问或提出新功能！<br />如有问题请查看 [issues page](https://github.com/CaoMeiYouRen/rss-to-memos-sync/issues). <br/>贡献或提出新功能可以查看[contributing guide](https://github.com/CaoMeiYouRen/rss-to-memos-sync/blob/master/CONTRIBUTING.md).

## 💰 支持

如果觉得这个项目有用的话请给一颗⭐️，非常感谢

## 🌟 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=CaoMeiYouRen/rss-to-memos-sync&type=Date)](https://star-history.com/#CaoMeiYouRen/rss-to-memos-sync&Date)

## 📝 License

Copyright © 2024 [CaoMeiYouRen](https://github.com/CaoMeiYouRen).<br />
This project is [MIT](https://github.com/CaoMeiYouRen/rss-to-memos-sync/blob/master/LICENSE) licensed.

***
_This README was generated with ❤️ by [cmyr-template-cli](https://github.com/CaoMeiYouRen/cmyr-template-cli)_
