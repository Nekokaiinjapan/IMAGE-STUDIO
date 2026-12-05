# Image Studio

手机上的独立图片生成工具：文生图、图片编辑、本地存档。用你自己的 API Key 直连 OpenAI / OpenRouter，图片和提示词只存在这台设备上。
大肥鱼出品，人类只进行部分调整

![白金模式](preview-light.png)

## 特性

- **AI 提示词优化与助手**：支持直连 DeepSeek / OpenAI / OpenRouter / Gemini / Claude / 硅基流动 / 阿里云百炼 / 智谱 / Kimi 或任意 OpenAI 兼容大模型，一键按风格扩写改写提示词，或打开「提示词助手」多轮对话构思、诊断并一键填入
- **生成时通知**：可开关。开启后生成期间常驻通知 + 前台服务，切到后台不会被系统冻结
- **历史记录带提示词**：每张图都记下当时的提示词，卡片上有「复制提示词」，点图看大图也能复制
- **流式预览**：支持 partial image 的模型会先出草稿再变清晰
- **本地存储**：图片存 IndexedDB，「保存」写入系统相册，卸载即清空

| 白金模式 | 黑夜模式 |
| - | - |
| ![白金](preview-light.png) | ![黑夜](preview-dark.png) |

## 安装

`dist/ImageStudio-1.0.0-release.apk`


## 使用

1. 右上角「设置」→ 选服务类型（OpenAI / OpenRouter / 自定义）→ 填自己的 Key → 测试连接 → 保存
2. （可选）在「设置 → 提示词大模型」选择大模型服务商并填写 API Key（或点「沿用生图配置」），点击「测试连接」可自动拉取可用对话模型
3. 写提示词（或点「✨ AI 优化」/「提示词助手」让大模型帮你润色与构思），选模型 / 尺寸（部分模型还有清晰度档），点「生成图片」
4. 出图后可「保存」到相册、「复制提示词」、「删除」

Key 存在 App 自己的 WebView 存储里，不上传、不同步；卸载 App 即消失。

## 服务类型

| 类型 | 说明 |
| - | - |
| OpenAI 官方 / 兼容中转 | 预置官方模型名，可改 Base URL |
| OpenRouter | 走 `/images`，参数自动转换（宽高比、`input_references` 等） |
| 自定义（OpenAI 兼容） | Base URL 全手填，适合自建服务或各类中转站 |

**测试连接**只做两件事：验证地址和 Key 可用（`GET {Base URL}/models`），以及报告接口返回了多少个模型。下拉框是固定推荐列表，不根据接口返回自动填充。

常用推荐：

```
gpt-image-2.6-flare / 2.6-sunburst / 2.5-flare / 2.5-sunburst / 2 / 1.5
seedream-5.5 / seedream-5.0-pro / seedream-5.0-flash
flux-3-image / qwen-image-2.1-pro / dall-e-3
```

要用别的模型，点下拉框最下面的「自定义…」直接填 ID。

## 后台运行

生成期间 App 会拉起前台服务，通知栏显示「正在生成图片…」：

- ✅ 按 Home、锁屏、切到别的 App —— 继续跑

**关闭通知后就没有后台保障**：设置里取消勾选时会明确提示，切后台可能中断。

国产 ROM 还需放行：小米「省电策略 → 无限制」、OPPO「允许后台运行」、vivo「后台高耗电」、华为「应用启动管理 → 手动管理」。

## 主题

| 模式 | 说明 |
| - | - |
| 白金模式（默认） | 白底 + 淡紫描边 + 金色点缀，主按钮紫渐变；白天立绘 |
| 黑夜模式 | 深色底 + 紫色光晕；夜间立绘 |

选择会保存，下次打开沿用。左上角 logo 点击后会弹出当前主题的 512px 大图，点任意处或按 Esc 关闭。

![图标大图](preview-logo.png)

## 目录

```
image-studio/
├─ web/                      核心页面（纯静态，浏览器直接打开也能用）
│  ├─ index.html
│  ├─ app.js                 直连 API + IndexedDB + 主题 + 通知开关
│  ├─ prompt-ai.js           大模型提示词优化与多协议直连（OpenAI 兼容 / Claude / Gemini）
│  ├─ caps.js                各模型能力表（参数裁剪依据）
│  ├─ styles.css             双主题变量
│  └─ manifest.json / icon-*.png
├─ android/                  原生壳（WebView）
│  ├─ gradlew / gradlew.bat  Gradle wrapper，克隆即可构建
│  └─ app/src/main/java/com/imagestudio/app/
│     ├─ MainActivity.java   虚拟 https 源 + JS 桥（保存相册 / 通知 / 文件选择）
│     └─ GenerationService.java  前台服务
├─ tools/release.ps1         一键发布脚本
└─ preview-*.png             README 用的截图
```

## 构建

需要 JDK 11+ 和 Android SDK（compileSdk 33）。

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_SDK_ROOT = "$env:LOCALAPPDATA\Android\Sdk"
cd android
.\gradlew.bat assembleRelease
```

产物：`android/app/build/outputs/apk/release/app-release.apk`

