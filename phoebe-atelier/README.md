# phoebe-atelier · 辉弦圣堂 · 菲比

DeepSeek Harness Web GUI 的菲比主题皮肤：双立绘圣堂背景、月白圣金界面与光环动效。纯展示层客户端插件——`apply()` 设置 `data-dsh-phoebe-atelier` 作用域、按亮/暗主题切换圣堂背景、以独立透明层挂载双立绘角色、装饰可折叠侧栏，并为加载/思考/工具运行状态预留稳定动画钩子。effect 销毁器还原全部 CSS/DOM 写入；不注入服务、不发出 Cordis 事件、不触达模型请求。

> 角色形象源自库洛游戏《鸣潮》菲比，AI 辅助再创作，**仅限非商业同人用途**。出处见 `NOTICE`。

## 目录结构

```
phoebe-atelier/            皮肤本体（本目录）
├── assets/PROMPTS.md      ★ AI 生图提示词包（18 张素材全在这里）
├── assets/src/            丢源 PNG 的地方（文件名见 PROMPTS.md）
├── scripts/generate-assets.mjs  PNG → webp → base64 → src/client/*.generated.ts
├── src/client/            皮肤前端源码（改自 maid-atelier 工程）
├── tests/                 行为测试（vitest）
└── build/                 tsdown 构建预设
skin-manager/              皮肤管理器（工作区根，热切换/设置协议）
scripts/write-skin-build.mjs    构建指纹
```

## 工作流（三步出效果）

```sh
# 1. 按 assets/PROMPTS.md 生成图片，处理成透明底/切片后放进 assets/src/
#    （严格用这些文件名：palace-light.png, palace-dark.png, main-left.png,
#     main-right.png, main-vision.png, chibi.png, bow.png, new-session.png,
#     sidebar-swag.png, top-trim-tile.png, bottom-trim-tile.png,
#     bottom-crest.png, sidebar-corner.png, composer-frame.png,
#     settings-frame.png, workspace-ribbon.png, workspace-shield.png, icon.png）

# 2. 嵌入素材（无图时可先跑 --placeholders 让工程可编译）
pnpm install
pnpm generate            # 或: node scripts/generate-assets.mjs

# 3. 构建 + 测试（推荐在 zhu1090093659/dsh-web-ui 脚手架内进行，
#    或直接从本仓库安装：
# dsh plugin --profile web add 'github:Theater-ahyeon/phoebe-atelier#path:/skin-manager' && dsh plugin --profile web add 'github:Theater-ahyeon/phoebe-atelier#path:/phoebe-atelier'
（开发构建仍建议在 zhu1090093659/dsh-web 脚手架内进行，
    把本目录与 skin-manager/ 放到其 packages/skins/ 下）
pnpm build && pnpm test
```

构建产物 `lib/` 提交后即完成一次皮肤更新。`package.json` 里 `build` 脚本的
`your-name/your-repo` 记得改成你自己的发布仓库。

## 迭代视觉的切入点

- **色板**：`src/client/phoebe-atelier.module.css` 顶部两个 token 块（亮/暗）。
  改这里 = 全局换色（含宿主 `--dsw-alias-*` 语义变量）。
- **散落的装饰色**：token 之外组件里还有少量硬编码的金/蓝色值（蕾丝文字色、
  珠宝渐变等），搜 `#cfa968`/`#e9d7ae`/`#a5c0e6` 逐个替换即可。
- **动效主题化**：8 个 keyframes 搜 `@keyframes phoebeAtelier`（扫光、丝带
  揭示、珠宝追逐等），把渐变换成光弦/光环语言即可，时长曲线别动。
- **构图**：立绘定位在 `character-stage` 段落（贴底对齐、高度百分比）。

## 许可

CC BY-NC-SA 4.0。见 `LICENSE` 与 `NOTICE`。
