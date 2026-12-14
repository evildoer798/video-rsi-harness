# Video RSI Harness

[English](README.en.md) · [20 秒原稿与修订对照](docs/comparison.mp4) · [实验方法](docs/experiments.md) · [MIT](LICENSE)

让上一次被打回的镜头，帮助下一条视频排好标题和字幕。

先看一个例子。同一份日食镜头原稿里，下方字幕挡住了数值说明。给系统看两个**别的镜头**如何修正，它会比较平移、固定边距和跟随字幕留白三种方法。通过独立检查后，换文案、换画幅时会重新算出位移。已经排好的镜头保持原位。

![工作台里的原稿和自动修订稿](docs/studio.png)

## 先试一下

用 Node.js 22 或更高版本，在项目根目录运行以下命令。第一次试用无需模型、账号或 API 密钥。

```sh
npm test
npm run demo
npm run studio
```

打开 [本地工作台](http://127.0.0.1:4173)。在「镜头对照」拖动时间轴，可以看原稿和修订稿的同一帧。选择「固定避让」可以切换到几何规则。

**亲手教它一次**

1. 选择「我的经验」，打开「月影凌空」。将标题组上移 **160 px**，点「确认修正并记录」。
2. 打开「山脊抬升」，将标题组上移 **136 px**，再次确认。两条修订留下的最小间距都为 48 px。
3. 换一行字幕或切换画幅，查看是否复用。到「经验库」可以查看验证、回退版本，或把经验导出为 JSON。无字幕或原来就合格时不会自动移动。

个人记录保存在当前浏览器对应的本地地址下。导出的经验会保留示范文案，请自行保管。命令行和网页用相同的经验格式，文件通过导入和导出交换。

## 输出可以播放的视频

安装锁定的开发依赖。本机还需要支持 H.264 编码的 FFmpeg、ffprobe 和中文字体。已有可用的 Chrome 或 Edge 时会自动尝试。缺少浏览器时可运行 `npx playwright-core install chromium` 或设置 `CHROMIUM_PATH`。

```sh
npm ci
npm run render
npm run film
```

- `npm run render` 在 `out/` 输出 5 秒原稿、修订稿和判定记录。
- `npm run film` 读取 [三个镜头](examples/sequence.json)，生成带合成音轨的 `out/film/film.mp4` 和逐镜报告。镜头必须为相同画幅，单次最多 24 个。仍有冲突时会停下并提示镜头 ID。
- 工作台「导出 MP4」仅处理当前通过检查的镜头。渲染、音频合成和检查都在本机完成。

## 用自己的修订生成经验

复制 [两个已确认的修订](examples/corrections.json)，按[镜头格式](docs/shot-format.md)替换为自己的镜头和位移。每批示范要针对同一字幕方向。示范与验证集分开保存。

```sh
node cli.mjs learn --input examples/corrections.json --book .local/book.json
node cli.mjs inspect --book .local/book.json
node cli.mjs plan --shot examples/shot.json --book .local/book.json
npm run render -- --shot examples/shot.json --book .local/book.json
node cli.mjs rollback --book .local/book.json
```

如果不同画幅需要不同的留白，可用 [四条横竖屏修订](examples/mixed-aspects.json) 试一次分画幅学习。导入平台旧记录、参数边界和未通过时的处理见[接入说明](docs/shot-format.md)。

## 当前效果

在同一个本地 Qwen2.5 1.5B 模型提出的 24 份原稿上回放四种处理方法。每份模型输出只生成一次。模型负责初始边距和入场漂移，标题、字幕和插画由固定题面提供。

| 处理方法 | 排版合格 | 标题与字幕相交的帧数 | 误改原本合格的镜头 |
|---|---:|---:|---:|
| 模型原稿 | 10/24 | 1,476 | — |
| 固定几何避让 | 24/24 | 0 | 0 |
| 指定对应经验 | 24/24 | 0 | 0 |
| 自动复用经验 | 24/24 | 0 | 0 |

原稿中有 12 条实际相交，另有 2 条越过了预留区边界。四组共 96 次比较，去除重复画面后，实际编码 52 段 MP4，共 7,800 帧。可查看[逐题回放数据](bench/reports/qwen.json)和[真实渲染核验记录](bench/reports/media.json)。

**单纯防遮挡，固定规则已经足够。** 学习模块可以从修订记录推断创作者偏好的间距，按画幅分开使用，还能把过去验证过的方法优先用于下一个任务。首版只调整标题组的纵向位置。这里的 RSI 限于规则的选择与更新，没有训练基础模型，也没有验证长片叙事或审美水平会持续提高。

## 复现与贡献

`npm run replay` 校验固定的成对实验。安装好渲染依赖后，`npm run verify` 重建所有对照片段和 `out/verification/index.html`，可直接用支持 H.264 的浏览器查看。详细步骤和局限见[实验记录](docs/experiments.md)。

选用的出片、布局与评测组件由 KoroLiu 及原平台贡献者开发，按授权以 MIT 许可发布。新项目保留独立历史，未收录旧站、服务端账号、计费、部署、历史素材或模型权重。

[署名](NOTICE) · [组件来源与依赖](docs/dependencies.md) · [参与开发](CONTRIBUTING.md)
