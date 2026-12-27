# Third-party notices

## Vue Bits — SpotlightCard

- Source: <https://github.com/davidhdev/vue-bits>
- Registry item: <https://vue-bits.dev/r/SpotlightCard.json>
- Local file: `src/components/SpotlightCard.vue`
- Copyright (c) 2025 David Haz

The following licence applies to `src/components/SpotlightCard.vue`:

```text
MIT + Commons Clause License Condition v1.0

Copyright (c) 2025 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, template, or as a ported version.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```


## zxing-wasm 3.1.9

- Source: <https://github.com/Sec-ant/zxing-wasm>
- Local use: `src/core/barcode.mjs`（经 `zxing-wasm` 与 `zxing-wasm/full/zxing_full.wasm` 引入）

该包自述由多个来源组成，各自适用不同许可证（见包内 `README.md` 的 Licenses 一节）：

- zxing-wasm 自身代码：[MIT](https://github.com/Sec-ant/zxing-wasm/blob/main/LICENSE)
- [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp)：[Apache License 2.0](https://github.com/zxing-cpp/zxing-cpp/blob/master/LICENSE)
- `src/cpp/ZXingWasm.cpp` 桥接层：[Apache License 2.0](https://github.com/Sec-ant/zxing-wasm/blob/main/src/cpp/LICENSE)
- [zint](https://sourceforge.net/projects/zint/)：[BSD 3-Clause](https://sourceforge.net/p/zint/code/ci/master/tree/LICENSE)

本项目把该包作为应用依赖使用；随静态产物分发的 WASM 文件来自构建时的依赖安装，不从外部 CDN 加载。
