<p align="center">
  <img src="docs/logo.svg" alt="天鉴" width="112" />
</p>

<h1 align="center">天鉴 · Tianjian</h1>

<p align="center">面向东亚与中国大陆免 Key 开箱即用的多模式天气预报与气象云图应用 · Web / PWA / Android</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-0E1113?style=flat-square" /></a>
  <img alt="React + TypeScript + Vite" src="https://img.shields.io/badge/React%20%2B%20TypeScript%20%2B%20Vite-18%20%C2%B7%205%20%C2%B7%206-0E1113?style=flat-square" />
  <img alt="Capacitor Android" src="https://img.shields.io/badge/Capacitor-Android-0E1113?style=flat-square" />
</p>

打开就是预报。不填任何密钥，也能看实况、逐小时、7 天、空气质量、五家数值模式，以及云团、葵花云图和降水雷达。同一套界面可以装成 PWA，或用 Capacitor 打成 Android 应用。

## 核心亮点

- **零 Key，中国大陆可直连。** 默认走 Open-Meteo 五模式集合预报与 CAMS 空气质量、MET Norway、NASA GIBS 葵花红外 / 可见光 / 极轨真彩、RainViewer 降水雷达、Esri 浅色与暗色底图。不依赖在大陆经常打不开的瓦片源。
- **五家数值模式对照。** ECMWF、GFS、ICON、JMA、CMA 的 48 小时曲线与表格，外加逐小时温度分歧。MET Norway 可单独叠上，不计入这五家的平均。
- **暗夜黑曜石气象地图。** 云团与飘移趋势、葵花红外、葵花可见光、极轨真彩、降水雷达五层平滑播放，支持城市 / 东亚范围和底图随主题切换。
- **免 Key 的多源天气分析。** 本地村镇级预报和全国形势各有一段当场写成的简报。设置里可以接入任意 OpenAI 兼容接口做深度推演，连不上就自动回到内置分析。
- **自动定位到村、镇、街道。** 先高精度，拿不到再退回普通定位；逆地理依次尝试 Nominatim、BigDataCloud，有和风或高德密钥时再试它们。
- **Web / PWA 与 Android 一起交付。** 浏览器可安装到主屏幕。Capacitor 工程打出调试 APK，应用名是「天鉴」。

## 界面预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/home-forecast.png" alt="首页预报" />
      <br />
      <sub>首页预报</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/model-compare.png" alt="五模式对比" />
      <br />
      <sub>五模式对比</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/east-asia-cloud.png" alt="东亚云团" />
      <br />
      <sub>东亚云团</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/east-asia-radar.png" alt="东亚降水雷达" />
      <br />
      <sub>东亚降水雷达</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/mobile.png" alt="手机端界面" width="320" />
      <br />
      <sub>手机端界面</sub>
    </td>
  </tr>
</table>

## 数据源

默认数据源都不需要密钥。浏览器只发 GET，不附加自定义请求头，以免 CORS 预检失败。

| 来源 | 用途 |
| --- | --- |
| [Open-Meteo](https://open-meteo.com/) | 预报、地理编码、CAMS 空气质量、五模式与区域形势。非商业使用须保留 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名 |
| [Nominatim](https://nominatim.openstreetmap.org/) | 村、镇、县搜索与逆地理 |
| [BigDataCloud](https://www.bigdatacloud.com/) | 逆地理备选，可到乡镇 |
| [MET Norway](https://api.met.no/weatherapi/locationforecast/2.0/documentation) | 第二套实况与预报 |
| [NASA GIBS](https://earthdata.nasa.gov/) | 葵花红外、可见光、气团，以及 NOAA-20 真彩色 |
| [RainViewer](https://www.rainviewer.com/) | 过去约 2 小时降水雷达 |
| [Esri](https://www.esri.com/) | 浅色街道、暗色画布、卫星底图 |

可选增强写在设置里，或作为本地 `.env` 的默认值。留空不影响启动。密钥只保存在这台设备上。

| 增强 | 变量 | 作用 |
| --- | --- | --- |
| [OpenWeatherMap](https://home.openweathermap.org/api_keys) | `VITE_OWM_KEY` | 实况、5 天 / 3 小时预报；有密钥时可叠加 OWM 降水或云图层 |
| [WeatherAPI](https://www.weatherapi.com/signup.aspx) | `VITE_WEATHERAPI_KEY` | 实况与免费档约 3 天预报 |
| [和风天气](https://dev.qweather.com/) | `VITE_QWEATHER_KEY`、`VITE_QWEATHER_HOST` | 预报与逆地理。Host 用控制台里的账号专属域名 |
| [高德开放平台](https://console.amap.com/) | `VITE_AMAP_KEY` | Web 服务 Key，把坐标解析到村、镇 |
| OpenAI 兼容接口 | 仅设置项：地址、密钥、模型 | 「AI 深度推演」。失败或未填写时仍显示内置分析 |

`.env.example`：

```bash
VITE_OWM_KEY=
VITE_WEATHERAPI_KEY=
VITE_QWEATHER_KEY=
VITE_QWEATHER_HOST=
VITE_AMAP_KEY=
```

底图不用 `tile.openstreetmap.org`。高德底图是 GCJ-02，和天气、云图、雷达使用的 WGS84 会有大约几百米偏差。`embed.windy.com` 在中国大陆不可用，地图上的 Windy 会打开对应经纬度的网页。

## 本地开发

环境：Node.js 20 或更新。

```bash
npm install
npm run dev
```

浏览器打开终端里的本地地址。

```bash
npm test
npx tsc --noEmit
npm run build
npm run preview
```

`npm run build` 会先做类型检查再打包。手机浏览器可以用「添加到主屏幕」。PWA 只在网页里注册，Capacitor 壳里会跳过。

## Android APK

打包装进 Capacitor 时，请使用下面这套工具链。`@capacitor/cli` 9 要求 Node.js 24 或更新；Android 工程的 Java 兼容级别是 21。

| 工具 | 版本 |
| --- | --- |
| Node.js | 24 或更新 |
| JDK | 21 |
| Android SDK | Platform 37、Build-Tools 37 |

```bash
npm install
npm test
npm run build
npx cap sync android
cd android
# 本机 SDK 路径写在 android/local.properties，不要提交：
# sdk.dir=/path/to/Android/sdk
./gradlew assembleDebug
```

调试包在 `android/app/build/outputs/apk/debug/app-debug.apk`。

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

直接安装需要 Android 8.0 或更新（minSdk 26），并在系统设置里允许安装未知来源应用。应用 id 是 `com.eastasia.weather`，名称是「天鉴」。权限只有网络和定位。

返回键先关菜单、设置或搜索，再关右侧地图，最后退出应用。

推送到 `main` 或手动运行时，[`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) 会测试、构建网页、同步 Capacitor 并上传调试包。

## 项目结构

```text
src/
  components/   首页、地图抽屉、预报与图表
  core/         五模式集合、云团、区域形势、内置分析
  geo/          定位、搜索、村镇级逆地理
  layers/       葵花、雷达、底图与帧播放
  providers/    Open-Meteo、MET Norway 与可选密钥源
  native/       状态栏、返回键、本机偏好
android/        Capacitor Android 工程
public/         图标与 PWA 资源
docs/           标识与界面预览
```

内部温度用摄氏、风速用千米/小时，界面再按公制或英制换算。

## 署名

- 预报：Open-Meteo.com，CC BY 4.0
- 预报：MET Norway
- 空气质量：CAMS / Open-Meteo
- 地名：OpenStreetMap / Nominatim，ODbL
- 云图：NASA GIBS（葵花 Himawari、VIIRS NOAA-20）
- 雷达：[Weather data by RainViewer](https://www.rainviewer.com/)
- 底图：Esri；选用高德时为高德地图
- 设置里启用了可选密钥时，同时保留 OpenWeatherMap、WeatherAPI、和风天气、高德地图的署名

## 开源协议

[MIT](LICENSE)。Copyright (c) 2026 zhigao01 (Tianjian Contributors)。
