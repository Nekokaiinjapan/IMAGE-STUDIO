# Image Studio

手机上的独立图片生成工具：文生图、图片编辑、本地存档。用你自己的 API Key 直连 OpenAI / OpenRouter，图片和提示词只存在这台设备上。

![白金模式](preview-light.png)

## 特性

- **双主题**：白金模式（白 / 紫 / 金，默认）与黑夜模式，右上角 ☾ / ☀ 一键切换，设置里也能选
- **主题换装**：黑夜模式会用另一张夜间立绘替换界面里的所有图标
- **点图标看大图**：点左上角 logo 弹出当前主题的大图，点任意处关闭
- **生成时通知**：可开关。开启后生成期间常驻通知 + 前台服务，切到后台不会被系统冻结
- **历史记录带提示词**：每张图都记下当时的提示词，卡片上有「复制提示词」，点图看大图也能复制
- **流式预览**：支持 partial image 的模型会先出草稿再变清晰
- **本地存储**：图片存 IndexedDB，「保存」写入系统相册，卸载即清空
- **不依赖电脑**：装完就能用，不需要局域网、不需要开服务

| 白金模式 | 黑夜模式 |
| - | - |
| ![白金](preview-light.png) | ![黑夜](preview-dark.png) |

## 安装

`dist/ImageStudio-1.0.0-release.apk`

> **从早期 debug 版本升级时，必须先卸载旧版**。debug 签名和正式签名不同，Android 会拒绝覆盖安装（提示「应用未安装」）。卸载会清空 App 内的图片，记得先把要留的图「保存」到相册。

安装时允许「未知来源」；debug 版可能触发 Play Protect 提示，选继续即可。

## 使用

1. 右上角「设置」→ 选服务类型（OpenAI / OpenRouter / 自定义）→ 填自己的 Key → 测试连接 → 保存
2. 写提示词，选模型 / 尺寸（部分模型还有清晰度档），点「生成图片」
3. 出图后可「保存」到相册、「复制提示词」、「删除」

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
- ❌ 从最近任务里滑掉 App —— 会中断

**关闭通知后就没有后台保障**：设置里取消勾选时会明确提示，切后台可能中断。

国产 ROM 还需放行：小米「省电策略 → 无限制」、OPPO「允许后台运行」、vivo「后台高耗电」、华为「应用启动管理 → 手动管理」。

## 主题

| 模式 | 说明 |
| - | - |
| 白金模式（默认） | 白底 + 淡紫描边 + 金色点缀，主按钮紫渐变；图标用白天的立绘 |
| 黑夜模式 | 深色底 + 紫色光晕；图标换成夜间立绘 |

选择会保存，下次打开沿用。左上角 logo 点击后会弹出当前主题的 512px 大图，点任意处或按 Esc 关闭。

![图标大图](preview-logo.png)

## 目录

```
image-studio/
├─ web/                      核心页面（纯静态，浏览器直接打开也能用）
│  ├─ index.html
│  ├─ app.js                 直连 API + IndexedDB + 主题 + 通知开关
│  ├─ caps.js                各模型能力表（参数裁剪依据）
│  ├─ styles.css             双主题变量
│  └─ manifest.json / icon-*.png
├─ android/                  原生壳（WebView）
│  ├─ gradlew / gradlew.bat  Gradle wrapper，克隆即可构建
│  └─ app/src/main/java/com/imagestudio/app/
│     ├─ MainActivity.java   虚拟 https 源 + JS 桥（保存相册 / 通知 / 文件选择）
│     └─ GenerationService.java  前台服务
├─ tools/release.ps1         一键发布脚本
├─ dist/                     打好的 APK（不进 git）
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

### 签名

`android/keystore.properties` 提供签名信息，格式：

```properties
storeFile=keystore/imagestudio.jks
storePassword=你的口令
keyAlias=imagestudio
keyPassword=你的口令
```

- 该文件和 `keystore/` 目录都在 `.gitignore` 里，**不要提交**
- 文件缺失时会自动退回 debug 签名，方便别人克隆后直接构建
- 密钥库务必单独备份：丢了就无法用同一身份更新，只能卸载重装

### 一键发布

```powershell
.\tools\release.ps1 -Version 1.0.1
.\tools\release.ps1 -Version 1.0.1 -Push
```

脚本会：版本号自增（versionCode +1）→ 同步 `web/` 到 `assets/` → 构建 release → 验签并打印证书指纹 → 输出到 `dist/ImageStudio-<版本>.apk` → `git commit` + `git tag`。

## 说明

- 当前版本 **1.0.0**（设置弹窗底部能看到）
- 从早期桌面版 WebUI 拆分而来，命名统一为 Image Studio
- 图像接口是同步的：一次请求挂 30~90 秒，没有任务号可轮询；「后台运行」就是保住这条连接
- 目前只构建 Android；iOS 需要 Mac + Xcode 另做
