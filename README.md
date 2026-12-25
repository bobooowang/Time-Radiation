# Time Radiation · 时距 · 天津

[打开地图](https://bobooowang.github.io/Time-Radiation/) · v27 浏览器版

在天津地图上选择最多三个通勤目的地，分别设置出行方式和单程时间上限。勾选「共同可达范围」查看交集。如果三人没有共同区域，地图会尝试同时展示 A 与 B、A 与 C 的重叠部分。点击左侧的栏目标题可以折叠设置。

## 运行

使用新版 Chrome 或 Edge 桌面浏览器。网站由静态资源组成，路网按需加载。首次计算需要下载对应的路网，后续计算在 Web Worker 中完成。目的地保存在本机浏览器，网站无需上传选点即可计算通勤。地图缩放和平移会请求对应的底图瓦片。

在仓库根目录执行以下命令，随后打开[本地地图](http://127.0.0.1:8080/)。需要 Python 3.9 或更高版本。

```bash
python scripts/build.py
python -m http.server 8080 --bind 127.0.0.1 --directory _site
```

## 项目结构

| 目录 | 内容 |
| --- | --- |
| [src](src/) | 页面入口、地图界面、通勤计算引擎和第三方许可 |
| [data](data/) | 小区、公交、地铁、区县边界和价格统计 |
| [assets](assets/) | 底图瓦片、路网、价格网格等资源分卷及校验值 |
| [scripts](scripts/) | 校验资源并生成静态站点 `_site/` |
| [.github/workflows](.github/workflows/) | 主分支更新后自动发布到 GitHub Pages |

## 方法和数据

- 路网、车站、公交、地铁、兴趣点、区县边界和自绘地图底图来自 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，天津数据提取于 2026 年 10 月。相关衍生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，见构建后的 `_site/engine` 路网与 `_site/data` 中的相应地理数据。
- 通勤采用有向加权路网最短路径，包含九种出行方式。等时线采用 250 米墨卡托网格，每 5 分钟生成一级。实际出行受道路阻隔、候车和路况影响，结果仅供区域比较。
- 整租租金和二手房挂牌价格为安居客、房天下 2026 年 7 月挂牌数据的汇总估算，部分二手房数据于 9 月补充。地图包含插值网格和区县统计，不含逐套房源记录。挂牌价可能与成交价有差异。
- `engine/*.bin` 为 gzip 压缩的路网块。解压后前 4 字节为小端 JSON 头长度，其后为 UTF-8 头和对齐至 8 字节的数组区。数组描述符给出数据类型、相对字节偏移和元素数量。`data/heat_*.bin` 为 gzip 压缩的 16 位无符号价格网格。

## 第三方组件

[Leaflet 1.9.4](src/vendor/leaflet/LICENSE) 和 [polygon-clipping 0.15.7](src/vendor/polygon-clipping-LICENSE.md) 的许可文件随仓库提供。
