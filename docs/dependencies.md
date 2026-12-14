# 代码来源与外部工具

仓库根目录的 [MIT 许可](../LICENSE) 与 [署名清单](../NOTICE) 适用于这一份独立发布的代码。原平台的第三方素材库、服务端账户、计费、部署和历史数据未随此项目发布。

## 随仓库提供

| 文件 | 来自何处 | 本项目的改动 |
|---|---|---|
| [layout.mjs](../src/platform/layout.mjs) 和 [自测](../src/platform/layout.check.mjs) | KoroLiu 及贡献者的版式检查 | 分离运行环境，保留原始检查逻辑和自测，作为独立参照 |
| [motion.mjs](../src/platform/motion.mjs) | 多帧画面质量检查 | 抽取动态和空白检测，删去无关文件操作 |
| [assemble.mjs](../src/platform/assemble.mjs) | 出片命令的响度、时长核验和混音处理 | 使用本地音轨和固定帧数的镜头组，替换原有装配入口 |
| [contract.mjs](../src/platform/contract.mjs) | 镜头类型与字幕层 | 复用安全区和句间延长规则，新增顶部、底部字幕检测转换 |
| [observations.mjs](../src/platform/observations.mjs) | 单镜头生成记录 | 转写成只读提取器，限制输出字段，要求核对实际采纳版本 |
| [frame_grid.py](../tools/frame_grid.py) | 素材评测工具 | 去掉机器相关默认值，调整长短片采样和输出检查 |

页面、示例文案、可重放实验输入和插画都为本项目设计。画面由 Canvas 绘制，音轨由代码合成。示例中的时间、数值和地理标签用于排版，不是观测数据。没有把历史项目中的媒体当作演示数据。

## 单独安装或选择

- 单元测试和数值回放只需 [Node.js](https://nodejs.org/)。本项目的开发依赖 [playwright-core](https://github.com/microsoft/playwright/blob/main/LICENSE) 由 npm 读取锁文件安装，用来启动浏览器导出视频。仓库未分发其源代码、打包文件或浏览器二进制。
- 导出依赖本地 [Chromium](https://www.chromium.org/chromium-projects/) 或兼容浏览器、[FFmpeg 和 ffprobe](https://ffmpeg.org/legal.html)。本地 FFmpeg 需要提供 libx264、AAC 和 ebur128。若要再次分发二进制，应单独核对所用构建的许可。
- 使用系统已安装的中文字体。测试用 [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)。仓库中没有字体文件。字体不同可能改变字形和像素结果。
- 自行推理可选 [Qwen2.5-1.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) 与 [llama.cpp](https://github.com/ggml-org/llama.cpp)。它们独立下载。默认入口不会拉取权重、启动推理服务或提交远程请求。
