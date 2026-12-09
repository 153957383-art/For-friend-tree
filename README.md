# Aurora Noël · Christmas

送给她的小世界：极光天空 + 4 层雪松圣诞树 + 照片回忆 + 礼物盒信封 + 情书 + 音乐 + 烟花。
**纯静态站点，零后端、零数据库、零控制台配置**，直接托管在 GitHub Pages 即可。

---

## 0. 本次大改版说明

- **登录 / Firebase 全部移除**：没有 Google 登录、没有邀请码、没有 Firestore/Storage，也不需要去 Firebase 控制台配置任何东西。
- **访客自主上传**：任何人都可以点底部「🖼️ 传照片」把照片挂到树上、点音乐播放器里的「＋ 导入本地音乐」传歌——不需要登录。
- **只有站长能改的**：树形/树色/背景/名字/文案/两封信/预设照片，全部写在仓库根目录的 `config.json`（照片文件放 `assets/memories/`）。你在 GitHub 上改完推送，全站立刻更新；访客改不了这些（他们上传的东西只存在自己的浏览器里）。
- **树换成了经典多层雪松**：4 层圆锥叠塔，层与层之间有空隙，彩灯挂在每层的裙边上。
- **上传内容的本机限制（重要）**：访客上传的照片和 BGM 存在**他自己的浏览器**（IndexedDB）里，刷新不丢，但换设备、清浏览器数据就没了，其他访客和你都看不到。要给所有人看固定内容，请用 `config.json` + `assets/` 目录（见第 3 节）。

---

## 1. 发布到 GitHub Pages

1. 把本目录的内容推到 GitHub 仓库根目录（`index.html` 必须在根，`config.json` 也要在根）。
2. 仓库 **Settings → Pages → Source** 选 `Deploy from a branch`，分支 `main`、目录 `/ (root)`，点 **Save**。
3. 等一两分钟，访问 `https://<用户名>.github.io/<仓库名>/` 就是你的网址。

以后每次更新：改完文件 push 上去，Pages 自动重新发布，什么都不用点。

因为用了 ES Module（`type="module"`），**必须通过 http(s) 访问**，双击本地文件打开会失败。
本地预览：在本目录执行 `python3 -m http.server 8000`，打开 `http://localhost:8000`。

---

## 2. 页面功能一览（访客视角）

- **开场**：进入页面先是一片散开的星尘，点击/轻触屏幕（或按任意键），星尘汇聚成 4 层雪松圣诞树。
- **散开 / 汇聚**：底部「✨ 散开」按钮可把树散回满屏星尘，「🎄 汇聚」再聚成树，随时切换。
- **照片相框**：点击树旁的相框 → 拍立得弹窗（照片 + 标题 + 留言 + 日期 + 装饰）。
- **上传照片**：底部「🖼️ 传照片」→ 选照片（自动压缩）、填标题/留言/装饰 → 挂到树上。**只保存在这台设备**；自己上传的照片打开后左下角有「🗑 删除」按钮。
- **礼物盒**：成树后树底有 3 个礼物盒（线条小狗 / 库洛米 / Hello Kitty 贴纸）。点红、绿盒子会弹开盒盖再合上；点**金色盒子**弹出一个红色信封，点信封翻盖展开信纸（信的内容由站长在 config.json 里写）。
- **Letter**：底部「💌 Letter」打开另一封信（内容由站长在 config.json 里写）。
- **Music**：底部「♪ Music」开播放器；「＋ 导入本地音乐」上传自己的歌（支持 mp3/m4a/wav/ogg/flac，存本机）；进入页面会自动尝试播放，被拦截时第一次点击屏幕（聚树那一下）音乐跟上。
- **烟花**：背景随机绽放圣诞色烟花。

---

## 3. 站长怎么改内容（只有你能改）

打开 GitHub 仓库 → 点 `config.json` → 点铅笔图标编辑 → 改完 Commit。Pages 自动重新发布，全站生效。

### 3.1 常用字段

| 字段 | 作用 |
| --- | --- |
| `her` | 她的名字（标题显示 "For 名字"） |
| `sub` | 副标题 |
| `treeColor` | 树色：`green` / `blue` / `pink` / `purple` / `gold` |
| `theme` | 背景：`aurora` 极光 / `snow` 落雪 / `galaxy` 银河 |
| `letterTo` / `letter` / `letterSign` | 💌 Letter 那封信的抬头 / 正文（空行分段）/ 落款 |
| `giftLetterTitle` / `giftLetterTo` / `giftLetterBody` / `giftLetterSign` | 礼盒信封的标题 / 抬头 / 正文 / 落款 |
| `tracks` | 内置歌单（mp3 文件放 `assets/music/`） |

### 3.2 预设照片（所有人可见）

1. 把照片文件放进 `assets/memories/` 目录（GitHub 网页上「Add file → Upload files」直接上传）。
2. 在 `config.json` 的 `memories` 数组里写条目：

```json
"memories": [
  { "file": "assets/memories/our-first.jpg",
    "title": "第一次一起过圣诞",
    "message": "那天很冷，但你在身边。",
    "decorationType": "heart",
    "createdAt": "2026年12月24日" }
]
```

- `file`：照片在站点内的相对路径。
- `decorationType`：`heart` ❤️ / `gift` 🎁 / `bow` 🎀 / `bell` 🔔。
- `createdAt`：可以写数字时间戳，也可以直接写日期文字（如 "2026年12月24日"）。
- 预设照片访客**不能删**（弹窗里不会出现删除按钮），只有站长从仓库里改。

### 3.3 内置 BGM

1. 把 mp3 上传到 `assets/music/`。
2. 在 `config.json` 的 `tracks` 里写 `{ "title": "歌名", "src": "assets/music/歌名.mp3" }`。
3. 不存在的曲目启动时会被自动剔除，不会报错。

---

## 4. 本地预览与测试

```
python3 -m http.server 8000
```

浏览器打开 `http://localhost:8000`。改动 `config.json` 后强制刷新即可看到效果。

---

## 5. 已知边界

- 访客上传的照片/BGM 存在浏览器 IndexedDB：本机刷新不丢，清浏览器数据或换设备会消失，不与任何人共享。需要「大家都能看到」的内容请走 config.json + assets 目录。
- 相框数量没有硬限制，但照片太多（>40 条）时树旁会比较挤，建议分批精选。
- 页面不需要任何外部服务：Three.js 走 unpkg CDN，字体走 Google Fonts。若希望完全离线可用，可自行把这两个依赖下载进仓库（目前访问国内网络时字体加载可能较慢，但不影响功能）。

---

Made with care. Merry Christmas. ✦
