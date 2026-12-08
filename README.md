# 译栈 Translate Desk

给 SillyTavern 用的翻译工作台：**上方写中文 → 下方出译文 → 确认后一键插进聊天输入框**。
可以只插译文，也可以按 `“译文”（原文）` 的形式中英对照插进去。

纯前端扩展，不需要服务端插件，不需要打包工具，拷进 `third-party` 就能用。

---

## 界面

装好后屏幕上会多一个**悬浮球**（默认在右侧偏下），点一下开/关面板，按住可以拖到任何位置，
位置会记住（按窗口比例存，换分辨率/全屏也不跑偏）：

![译栈面板](docs/preview.png)

- 面板自动挂在悬浮球旁边（优先上方，放不下就下方），跟随 ST 的配色、字体大小和毛玻璃强度；
- **深浅主题都跟**：所有颜色从 `--SmartThemeBodyColor` / `--SmartThemeQuoteColor` 派生，
  深色主题下是浅色描边+提亮，浅色主题下是深色描边+压暗，没有写死黑底白字：

  ![浅色主题下的面板](docs/preview-light.png)

- **手机也能用**：≤600px 时按钮加到 38px、状态单独占一行、语气条改为上下两行，
  面板贴着悬浮球用 `bottom` 定位，内容变高时向上长，不会盖住球或输入条：

  ![手机尺寸](docs/mobile-dark.png)
- 右上角除了目标语言，还有一个「语气」胶囊：显示当前语气，点一下就地展开编辑条，
  不用跑设置页；和设置页共用同一份配置，改哪边都同步；
- 打开面板时，如果聊天输入框里已经有字，会自动带过来当原文；
- 译文框可以手动改，插入的是你改完的版本；
- 左侧实时显示原文字数，翻译时悬浮球会转圈，失败时状态点变红并显示原因；
- 目标语言 17 种（含**粤语**）：选粤语时提示词会额外要求用书面粤语（唔、係、咗、嘅…）；
  粤语推荐用 ST 模型，Google 的粤语质量一般，DeepL 不支持会直接提示；
- 不想用悬浮球？在设置里关掉它，改成输入条左侧的 🌐 小按钮（两者可以同时开）。

想在浏览器里先看看长什么样：打开 `tests/mock.html`（用本地 HTTP 起个静态服务，别直接双击），
里面的翻译结果是假的，只验证样式和交互；加 `?view=settings` 看设置面板，加 `?theme=light` 看浅色主题，
`tests/phone.html` 则是把 mock 塞进 390×844 的 iframe，用来验证手机布局。

---

## 安装（服务器上的 ST）

先说清楚两种装法的区别，**这决定了「一键更新」能不能用**：

| 装法 | 怎么装 | 目录里有 `.git` | 扩展管理里有 Update | 检查更新 | 一键更新 |
| --- | --- | --- | --- | --- | --- |
| **URL 安装**（推荐） | 扩展 → **Install extension** → 粘仓库 URL | 有 | 有 | ✓ | ✓ |
| 手动拷贝 | scp / docker cp / 解压到 third-party | 没有 | 没有 | ✓ | ✗（提示手动覆盖） |

判断自己是哪种：看扩展文件夹里有没有隐藏目录 `.git`。没有就是手拷的。
手拷的也能用「检查更新」比对版本，只是没法自动拉取。

扩展本质就是一个文件夹，里面必须有 `manifest.json`。放哪个目录取决于你服务器的装法：

| 你的情况 | 放到这里 |
| --- | --- |
| 官方/Docker 部署，想给所有用户用 | `SillyTavern/public/scripts/extensions/third-party/st-translate-desk/` |
| 只给当前用户用 | `SillyTavern/data/<你的用户目录>/extensions/st-translate-desk/` |
| 你机器上那种数据目录布局 | `.../data/extensions/third-party/st-translate-desk/` |

不确定放哪？看你**已经装成功的第三方扩展**在哪（比如 `JS-Slash-Runner`、`ST-BaiBai-Tools`），
把 `st-translate-desk` 放在和它们同一层就行。

手动拷贝的步骤：

1. 把 `st-translate-desk` 整个文件夹传上去（zip 解压后别多套一层，确保 `manifest.json` 直接在文件夹根目录）；
2. Docker 部署的用 `docker cp st-translate-desk 容器名:/home/node/app/public/scripts/extensions/third-party/`；
3. 浏览器 `Ctrl+F5` 硬刷新（前端资源是静态的，一般不用重启容器；不行再重启一次）；
4. 打开 **扩展 → 管理扩展**，应该能看到「译栈 Translate Desk」，确认是启用状态。

> 想以后能点按钮更新，就别手拷：仓库建好后把这份删掉，用 URL 重装一次。

装好后输入条左边会出现 🌐 按钮。

---

## 从 GitHub 装（推荐，多台机器/多用户都用这个）

ST 的「Install extension」**不是上传压缩包**，它拿你给的 URL 去 `git clone`：

```
https://github.com/<你>/st-translate-desk
        ↓ git clone（服务器上执行）
public/scripts/extensions/third-party/st-translate-desk/
        ↓ 读 manifest.json
扩展出现在「管理扩展」列表里
```

### 仓库结构（根目录必须有 manifest.json）

```
st-translate-desk/            ← 仓库根
├── manifest.json             ← 必须在根，否则 ST 装完列表里看不见
├── index.js
├── style.css
├── README.md
├── LICENSE
├── .gitignore
├── .github/workflows/test.yml
└── tests/
```

### 发布：网页上传（零安装，本机不用装 git）

1. 打开 <https://github.com/new>，仓库名填 `st-translate-desk`，选 **Public**，不要勾 "Add a README"；
2. 进仓库点 **Add file → Upload files**，拖进去这些（**拖文件本身，不要拖外面的文件夹**）：
   `manifest.json`、`index.js`、`style.css`、`README.md`、`LICENSE`、`.gitignore`，以及整个 `docs/` 文件夹
   （README 里的截图在 `docs/`，不传图会裂）；`tests/`、`.github/` 是开发用的，可以不传；
3. 点 **Commit changes**；
4. 发个 Release（「检查更新」靠它）：仓库右侧 **Releases → Draft a new release** →
   Tag 填 `v0.5.0` → 点 **Create new tag on publish** → 标题随便写 → **Publish release**；
5. ST 里：**扩展 → Install extension** → 粘 `https://github.com/<你>/st-translate-desk` → Install；
6. 多用户场景下安装目标选 "all users" 或 "current user"；需要换分支就在 URL 后面带分支。

以后改代码也不用装 git：仓库里点开文件 → 铅笔图标直接在线改 → Commit。
要一次改多个文件，把地址里的 `github.com` 换成 `github.dev`（或在仓库页按 `.`），会打开网页版 VS Code，
改完在左侧 Source Control 里 commit 即可。

### 发布：命令行（以后改代码方便）

```bash
# 本机先装 git：winget install Git.Git
cd st-translate-desk
git init -b main
git add .
git commit -m "feat: 译栈 v0.5.0"
git remote add origin https://github.com/<你>/st-translate-desk.git
git push -u origin main
```

之后每次改完就 `git add -A && git commit -m "..." && git push`。

### 更新是怎么生效的

- 扩展管理里，git 装进来的扩展会有一个 **Update** 按钮，点它就是 `git pull`；
- 开了「Notify on extension updates」会在有更新时提示；
- 所以**改完记得把 `manifest.json` 里的 `version` 加一位**（`index.js` 顶部的 `VERSION` 要跟它一致，自测会校验），自己一眼能看出装的是哪版；
- 仓库地址写死两处：`index.js` 的 `REPO_URL` 和 `manifest.json` 的 `homePage`，建仓库时一起改（自测会校验一致）；
- 「检查更新」按钮读的就是这个仓库的 Releases，所以发版要打 tag（`v0.4.0` 这种格式）；
- 私有仓库把 URL 写成 `https://<token>@github.com/<你>/st-translate-desk`；
- 服务器上必须有 `git`（官方 Docker 镜像自带；裸机部署要自己装）。

### 几个必踩的坑

| 坑 | 后果 |
| --- | --- |
| `manifest.json` 不在仓库根（上传时多套了一层文件夹） | 装完扩展列表里没有，控制台报找不到 manifest |
| 仓库名带中文/空格 | clone 路径奇怪，URL 要转义 |
| 把 `node_modules` 传上去 | 仓库几十 MB，clone 慢 |
| 私有仓库没带 token | 安装时报认证失败 |
| 服务器没装 git | Install extension 直接报错 |

想进 ST 内置的「Download Extensions & Assets」列表，得给 [SillyTavern-Content](https://github.com/SillyTavern/SillyTavern-Content) 提 PR：要求开源（MIT/AGPL 都行）、有 README、能跟着最新版 ST 维护。这个是可选项，不做也能装。

---

## 首次配置

**扩展 → 译栈 Translate Desk**，面板最上面是三个开关：

```
[ 停用译栈 ]                        ← 整个扩展的总开关
[ 关闭悬浮球 ] [ 打开输入条按钮 ]     ← 两个启动器各自开关
当前版本 v0.7.0            检查更新 / 更新到 vX / 刷新页面
```

- 「停用译栈」一按，悬浮球、输入条按钮、面板全部收起，再按恢复；
- 「关闭悬浮球」只关球，不影响输入条按钮（反之亦然）；
- 「检查更新」用的是**内置**仓库地址（`index.js` 顶部的 `REPO_URL`），你什么都不用填；
  流程是：点「检查更新」→ 比对 Releases 最新 tag 和当前版本 → 有新版本按钮变成「更新到 vX」→
  再点一下就调 ST 自己的 `git pull` 接口，完成后按钮变成「刷新页面」，点它重载即可；
- 一键更新只对 **git 安装**的扩展有效；手动拷文件夹进去的会提示你手动覆盖文件（没有 `.git`）；
- ST 模型引擎的翻译提示词也是**内置**的，界面上不显示；想调就改 `index.js` 里的 `LLM_PROMPT`；
- 悬浮球被关掉后，仍然可以用 `Alt+T` 或 `/trd` 打开面板。

| 配置项 | 默认 | 说明 |
| --- | --- | --- |
| 翻译引擎 | ST 当前模型 | 见下节 |
| 源语言 | 自动识别 | 可选「粤语」，用于把粤语原文转写成目标语言 |
| 默认目标语言 | 英语 | 面板右上角也能随时切 |
| 语气 / 敬语 | 空 | 自己写要求，例「韩语半语，语气随意」；**留空 = 普通机翻**；只在 LLM 引擎下出现 |
| 插入方式 | 光标处插入 | 还有「替换整段」「追加到末尾」 |
| 「译文（原文）」模板 | `“{translation}”（{original}）` | 占位符可以随便排，比如 `{original}\n\n{translation}` |
| 快捷键 | 开 | `Alt+T` 开关面板 |
| DeepL / OpenAI 兼容 | 空 | 选了对应引擎才需要填 |

![设置面板](docs/preview-settings.png)

---

## 四种引擎怎么选

| 引擎 | 适合 | 代价 |
| --- | --- | --- |
| **ST 当前模型** | 服务器连不上外网、想要语气贴角色、不想再配密钥 | 花你主模型的 token，慢一点；模型偶尔会啰嗦，已做清洗 |
| **Google 免费接口** | 想要快、免费、不烧 token | 走非官方接口，部分 IP 会被限流（429）或墙；粤语质量一般 |
| **DeepL** | 要质量稳定、字数多 | 要自己的 API Key，服务器要能访问 deepl.com；**不支持粤语** |
| **OpenAI 兼容接口** | 你有中转站/自建网关 | 要地址 + Key，注意 CORS |

「ST 当前模型」用的是 `generateRaw()`，不带聊天上下文，只发一段系统提示词 + 你的原文，
所以不会污染对话、也不吃历史记录。提示词内置在 `index.js` 的 `LLM_PROMPT`，想改直接改代码
（「自动」语气会额外附上一小段最近对话，见下节）。

---

## 敬语 / 语气（只对 LLM 引擎生效）

日语分敬体（です・ます）和常体（だ・である），韩语分敬语（존댓말）和半语（반말），
选错会很出戏。这里不放固定选项，而是一个**自由输入框**，两个地方都能改：

- 翻译面板右上角的「语气」胶囊 → 点开就地展开（改完立刻生效，不用关面板）；
- 扩展设置里的「语气 / 敬语」那一行 → 同一份配置。

```
语气 / 敬语   [ 留空即普通机翻                        ]
☐ 带上最近 4 条对话，让模型自己判断敬语等级
```

新装时这个框是**空的**，里面那行灰字只是占位提示（`placeholder`），一打字就消失。

- **留空 = 普通机翻**：提示词里只有基础翻译要求，不多花 token，也不会擅自发挥；
- **填了**：在提示词末尾加一行「用户指定的翻译要求（优先遵守）：<你写的>」，写什么听什么；
- 勾上「带上最近 4 条对话」：把最近 4 条消息（每条截断到 240 字）塞进提示词，并明确要求
  “只用来判断人物关系和语气，不要翻译或复述”；日语会自动提示在 です・ます / 常体 之间选，
  韩语在 존댓말 / 반말 之间选。语境够（角色管你叫“前辈”）就能自己定对等级；
- 只在「ST 当前模型」「OpenAI 兼容接口」下出现——Google / DeepL 是纯翻译接口，听不懂这些，
  切过去会看到一行提示。

写法参考（写进输入框就行）：

| 想达到 | 可以写 |
| --- | --- |
| 韩语随意 | `韩语半语，语气随意` |
| 日语礼貌 | `日语です・ます 敬体，不要常体` |
| 贴角色 | `保留角色的说话习惯，别太书面` |
| 短句 | `句子拆短一点，适合口语` |

---

## 粤语原文 → 普通话

反向也支持：**源语言选「粤语」**，目标语言选「简体中文」。

- LLM 引擎会在提示词里明确「原文是粤语，请转写成标准普通话书面语，不要保留粤语用字」，
  并临时废掉「原文混有目标语言就保持原样」那条规则——否则模型会把粤语当普通话放过；
- Google 引擎把 `sl=auto` 换成 `sl=yue`；
- DeepL 没有源语言参数，按自动识别处理（大概率也能转，但不如前两者可控）。

不选就是「自动识别」，行为和以前完全一样。

---

## 斜杠命令

| 命令 | 作用 |
| --- | --- |
| `/tr <文本>` | 翻译并把结果显示在面板里，同时作为命令返回值（可在 STscript 里用） |
| `/tr lang=ja <文本>` | 临时指定目标语言 |
| `/translate-desk`（别名 `/trd`、`/译栈`） | 打开面板 |

例：`/tr 今晚的月亮很好` → 面板里出现译文，点「插入译文」就进输入框。

---

## 常见问题

**点翻译报「请求发不出去：可能是浏览器 CORS 限制」**
浏览器直连第三方接口被拦。换「ST 当前模型」引擎，或把接口地址换成支持 CORS 的中转。

**Google 报 429**
免费接口限流，等一会儿或换引擎。

**ST 模型引擎翻出来带解释**
模型不听话。到设置里把提示词改硬一点（比如加一句「只输出译文，否则视为失败」），
或者直接换 Google/DeepL。

**面板位置怪怪的**
面板贴在 `#send_form` 上方并限制在视口内；如果换过 UI 主题导致位置偏，可以改
`index.js` 里的 `positionPanel()`。

**按钮没出现**
看控制台有没有 `[译栈]` 开头的日志。没有的话多半是 `manifest.json` 路径/内容问题；
有日志但提示找不到输入条容器，说明你这版 ST 的 DOM 改了，在 `ensureOpenButton()` 里补个容器 id。

**老版本 ST**
需要 `generateRaw`（约 1.12+）；更老的会自动退回 `generateQuietPrompt`。
`manifest.json` 里没写最低版本限制，所以能装上，但功能可能降级。

---

## 文件结构

```
st-translate-desk/
├── manifest.json      # 扩展清单
├── index.js           # 全部逻辑（UI、四种引擎、插入、斜杠命令）
├── style.css          # 跟随 ST 主题变量的样式
├── README.md
├── LICENSE            # MIT
├── .gitignore
├── .github/workflows/test.yml   # CI 跑自测
├── docs/              # README 用的截图
└── tests/
    ├── mock.html      # 纯浏览器预览页（假数据）
    ├── phone.html     # 390×844 的手机尺寸预览（iframe）
    ├── dom-test.mjs   # jsdom 自测：27 条用例
    └── package.json   # 只有 jsdom 一个开发依赖
```

## 自测

```bash
cd tests
pnpm add jsdom        # 只需一次
node dom-test.mjs
```

覆盖：悬浮球/按钮/设置面板挂载、面板开关、四种引擎各一条、译文清洗、三种插入方式、
`“译文”（原文）` 模板、错误状态、斜杠命令、快捷键、悬浮球拖动与位置记忆、
设置页三个开关、提示词/更新地址不外显、敬语语气（日语敬体 / 韩语半语 / 自动带语境 / 非 LLM 隐藏）、
检查更新（已是最新 / 有新版本）、一键更新（调用 ST 的 update 接口 / 非 git 安装的提示）、
版本号与仓库地址和 manifest 一致。

## 版本

- v0.1.0：四种引擎、面板、预览可编辑、两种插入、插入方式三选一、斜杠命令、设置面板。
- v0.2.0：面板重做（分栏 + 标签 + 字数 + 状态点 + 底部动作条）、面板贴边兜底、设置面板排版修正、README 配图。
- v0.3.0：悬浮球启动器（可拖动、按比例记位置、翻译时转圈）、面板跟随悬浮球定位、
  设置页改成「停用 / 开关悬浮球 / 开关输入条按钮 + 版本 + 检查更新」布局、GitHub Releases 更新检查。
- v0.4.0：翻译提示词内置（设置界面不再外显）、更新地址内置（`REPO_URL` + manifest `homePage`），
  检查更新零配置；新增两条一致性自测（提示词/地址不外显、版本与仓库地址和 manifest 对齐）。
- v0.5.0：检查更新后面跟「更新到 vX」一键更新（调 ST 的 `/api/extensions/update`，本质 git pull），
  完成后变「刷新页面」；非 git 安装会明确提示手动覆盖。
- v0.6.0：新增「语气 / 敬语」设置（日语敬体 / 常体、韩语敬语 / 半语、其他语言正式 / 口语），
  只在 ST 模型 / OpenAI 兼容引擎下出现；「自动」模式把最近 4 条对话作为语境塞进提示词。
- v0.7.0：语气设置改成**自由输入框**（留空 = 普通机翻，写什么听什么），语境改成一个可选勾选，
  去掉固定的三档下拉。
- v0.8.0：语气胶囊进面板头部，点开就地编辑（输入框 + 参考对话勾选），和设置页双向同步。
- v0.8.1：语气框默认留空，灰字占位「留空即普通机翻」，避免被误认为预填内容。
- v0.9.0：新增**粤语**目标语言（提示词附带书面粤语用字要求）；Google 走 `yue`，
  DeepL 明确提示不支持；语言总数 17。
- v0.10.0：新增**源语言**选项（自动 / 粤语），支持「粤语原文 → 普通话」，
  提示词里会压制「中文本就保持原样」的规则；Google 走 `sl=yue`。
- v0.11.0：配色全面改为从主题派生（`color-mix` + `--SmartTheme*`），深浅主题自适应；
  悬浮球、输入条按钮、输入框、按钮、状态色都不再写死深色。
- v0.12.0：移动端适配（按钮 38px 触控尺寸、状态独占一行、语气条换行、窄屏隐藏标题）；
  面板改为 `bottom` 贴锚点定位，内容变高时向上生长，不再盖住悬浮球；跟随 visualViewport 重新定位以应对软键盘。
