# phoebe-atelier · 辉弦圣堂 · 菲比

DeepSeek Harness Web GUI 的菲比主题皮肤分发仓库（含皮肤管理器）。

双立绘圣堂背景、象牙白大理石廊柱侧栏、月白圣金界面、光环动效，纯展示层
客户端插件——不注入服务、不发出 Cordis 事件、不触达模型请求，卸载即完整
还原。

![light](phoebe-atelier/preview/render-light-hero.png)
![dark](phoebe-atelier/preview/render-dark-hero.png)

<!-- theater-ahyeon-readme-refresh: 2026-12-19 -->

## At a glance

辉弦圣堂 · 菲比 — Phoebe theme skin for DeepSeek Harness Web GUI (CC BY-NC-SA 4.0, fan work)

| | |
| --- | --- |
| Primary technology | Project repository |
| Default branch | `main` |
| Local start | `See the sections below for the project-specific entry point.` |

### Repository map

```text
phoebe-atelier/
README.md
scripts/
skin-manager/
TUTORIAL.md
```

### Documentation

Continue with the detailed sections in this README.

---
## 安装

需要 pnpm ≥ 9，`#path:` 子目录语法（PowerShell 下 spec 必须用单引号包裹）：

```sh
dsh plugin --profile web add 'github:Theater-ahyeon/phoebe-atelier#path:/skin-manager' && dsh plugin --profile web add 'github:Theater-ahyeon/phoebe-atelier#path:/phoebe-atelier'
```

首次安装后重启一次 DSH，在「设置 → 皮肤管理」中选择「辉弦圣堂 · 菲比」，
之后切换走配置热重载。加载即生效、卸载即复原。

## 目录

- `phoebe-atelier/` — 皮肤本体（预构建 `lib/` 已提交，素材内嵌于 bundle）
- `skin-manager/` — 皮肤管理器（互斥切换 / 设置协议）
- `scripts/` — 构建指纹脚本

## 素材与许可

角色形象源自库洛游戏《鸣潮》菲比，AI 辅助再创作，**仅限非商业同人用途**。
署名链与工程出处见 [phoebe-atelier/NOTICE](phoebe-atelier/NOTICE)；整体以
CC BY-NC-SA 4.0 发布。生图提示词与后期工艺见
[phoebe-atelier/assets/PROMPTS.md](phoebe-atelier/assets/PROMPTS.md)。

工程骨架改编自
[Small-tailqwq/dsh-deep-whale](https://github.com/Small-tailqwq/dsh-deep-whale)
的 maid-atelier 皮肤（CC BY-NC-SA 4.0）。
