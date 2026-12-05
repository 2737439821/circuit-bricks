# 开源广场调研：练习板的三个电路块

2026-12-04 在立创开源硬件平台（oshwhub.com）上查了和官方练习「555 呼吸灯板」同类的工程：Type-C 取电、TP4056 单节锂电充电、555 呼吸灯。目的是看社区已经有哪些成熟做法，哪些能作为经验库首批模块的参考。

本文是调研笔记，不是模块包。文中的社区做法来自工程的正文、BOM 和预览图，没有打开工程文件，也没有实测。「作者自述」的内容未经验证。

## 结论

1. **三个电路块在社区里都有大量成熟工程，做法高度一致。** 搜「TP4056」命中 87 个工程，搜「呼吸灯」命中 38 个。挑了 26 个，充电工程按阅读量选，呼吸灯工程读完了搜「555呼吸灯」的全部 6 个，再补了阅读量较高的几个。26 个的正文和 BOM 都读了，看了 11 张原理图预览图和 3 张 PCB 预览图。
2. **练习板的充电部分和数据手册的典型应用、社区主流做法是同一套电路。** 逐项对照下来接法一致，可改的是四处细节：底部散热焊盘没有打孔、BAT 的 100 nF 电容离芯片远、没接充满指示灯、没有电池保护。
3. **练习板的 555 部分和社区主流不同。** 社区几乎都在 555 输出后面加一只三极管驱动 LED。练习板是 555 经 10 kΩ 电阻直接带 LED，估算 LED 电流只有 0.2 mA 量级，会很暗。
4. **练习板用 CMOS 的 TLC555 直接吃电池电，这个选择是对的。** 双极型 NE555 的供电下限是 4.5 V，单节锂电带不动。社区里两个用电池供电的摆件工程，是用 TP5400 升到 5 V 再给 555 或运放。
5. **许可证以 GPL 3.0 为主。** 26 个工程里 23 个是 GPL 3.0，另有 1 个 MIT、1 个 Public Domain、1 个 OpenAtom OHL 1.0。电路做法和参数可以自由学习；照搬原理图或 PCB 布局则会把 GPL 带进模块。
6. **评论没有读到。** 页面上的评论是前端另行加载的，没有找到对应接口。

## 怎么查的

网页搜索框的结果是浏览器里调接口取的，直接抓搜索页拿不到结果，`explore?wd=` 也不生效。可用的公开接口如下，调用时在请求之间留间隔。

| 用途 | 接口 | 返回要点 |
|---|---|---|
| 搜索 | `GET /api/project?page=1&pageSize=20&type=project&origin=all&keywords=<关键词>` | `result.total` 和 `result.lists[]`：`uuid`、`path`、`name`、`origin`（`std` 标准版或 `pro` 专业版）、`count`（阅读、收藏、点赞）、`introduction` |
| 工程详情 | `GET /api/project/<uuid>` | `license`、`content`（HTML 正文）、`boms`、`attachments`、`version_documents`（标准版预览图）、`fork_from` |
| 专业版预览 | `GET /api/project/<uuid>/proImages` | `boards[].schematic.documents[].thumb`、`boards[].pcb_info.thumb`，图是 1920×1360 的 webp |

搜索结果的排序是模糊匹配，多词关键词会把不相干的工程也带进来。比如「555 呼吸灯」命中 454 个，「555呼吸灯」只命中 6 个，后者更准。

标准版工程只有 700×401 的原理图缩略图和 190×130 的 PCB 缩略图，PCB 缩略图看不清布线。所以 PCB 布局只看了专业版工程。

检索词和命中数（2026-12-04）：TP4056 87、呼吸灯 38、555呼吸灯 6、NE555 101。

## 工程清单

阅读量、收藏数是 2026-12-04 页面显示的数值。「看过图」一栏写明看的是原理图还是 PCB 预览图。

### 充电和 Type-C 取电（15 个）

| 工程 | 许可 | 版本 | 阅读 / 收藏 | 要点 | 看过图 |
|---|---|---|---|---|---|
| [jixin/TP4056](https://oshwhub.com/jixin/tp4056-7402f98b29ac4c0aad9308c2e7ffcb31) 3.7V锂电池充电模块 | GPL 3.0 | std | 74293 / 488 | Mini-USB 输入。R_PROG 1.2 kΩ（1 A），红绿双指示灯，XH2.54 电池口。附件里有拓微 TP4056 数据手册和产品手册 | 否 |
| [eda_wlxngbesj/18650-chong-dian-dian-lu](https://oshwhub.com/eda_wlxngbesj/18650-chong-dian-dian-lu) TP4056——单节18650电池充电电路 | Public Domain | pro | 28855 / 235 | V3.0 版加了 DW01 和两只 AO3400 做过充过放保护。Type-C 的 CC 脚各带 5.1 kΩ 下拉。正文有涓流、恒流、恒压、满电四个阶段的实测记录。附件有 `.epro` 和 Gerber | 原理图 |
| [hk005/tp4056](https://oshwhub.com/hk005/tp4056) TP4056锂电池充电板 | GPL 3.0 | std | 25795 / 120 | Mini-USB 输入。R_PROG 1.2 kΩ，双指示灯。正文抄了芯片的引脚功能表 | 否 |
| [caisheng/tp4056-chong-dian-qi](https://oshwhub.com/caisheng/tp4056-chong-dian-qi) 18650锂电池充电器 | MIT | std | 23743 / 189 | Type-C 6P 和 Micro-USB 两个输入口。板上有 ME6209A33 把电池降到 3.3 V。BOM 里没有 5.1 kΩ | 否 |
| [zhqsoft/tp4056](https://oshwhub.com/zhqsoft/tp4056) 极限TP4056充电模块 | GPL 3.0 | std | 21685 / 126 | 12×10 mm 的贴片模块。输入串了 B5819W 肖特基防反接。S-8261 加 8205S 做保护。R_PROG 2 kΩ | 原理图 |
| [littleoandlittleq/tc4056-chong-dian-ban](https://oshwhub.com/littleoandlittleq/tc4056-chong-dian-ban) [超迷你]TC4056锂电池充电板 | GPL 3.0 | pro | 17661 / 191 | 1.2×1.75 cm。Type-C 6P，CC 脚各带 5.1 kΩ。R_PROG 1.2 kΩ | PCB |
| [yacter/TP4056li-dian-chi-chong-dian-qi](https://oshwhub.com/yacter/TP4056li-dian-chi-chong-dian-qi) TP4056锂电池充电器 | GPL 3.0 | std | 15168 / 52 | DC 口输入，1 A，双指示灯。作者说打板实测可用，并声明不担保复制品 | 否 |
| [qq1742379395/tc4056-lithium-battery-charge-and-discharge-module](https://oshwhub.com/qq1742379395/tc4056-lithium-battery-charge-and-discharge-module) TC4056锂电池充放电模块 | GPL 3.0 | std | 9518 / 20 | Type-C 16P，CC 脚各带 5.1 kΩ。DW06D 做保护。R_PROG 1.2 kΩ。作者说实物验证通过 | 原理图 |
| [meisnice/li-dian-chi-chong-dian-mu-kuai](https://oshwhub.com/meisnice/li-dian-chi-chong-dian-mu-kuai) TP4056单节锂电池充电模块 | GPL 3.0 | std | 8182 / 25 | Micro-USB 输入，作者说输入有防反接。双指示灯 | 否 |
| [hahayichuan123/chong-fang-dian-guan-li](https://oshwhub.com/hahayichuan123/chong-fang-dian-guan-li) TP4056充放电 | GPL 3.0 | std | 6690 / 19 | Type-C，CC 脚 5.1 kΩ 下拉。作者自述：充到 4.23 V；带 5 V 电机做边充边放可行，但不建议长时间，「IC发热挺厉害」 | 否 |
| [wj199/tp4056-dw01s-guo-chong-guo-fang-bao-hu-dian-lu](https://oshwhub.com/wj199/tp4056-dw01s-guo-chong-guo-fang-bao-hu-dian-lu) TP4056+DW01S过充过放保护电路 | GPL 3.0 | pro | 4162 / 17 | DW01S 加四只 AO3400 做保护。Type-C 6P，BOM 里没有 5.1 kΩ，预览图里 CC 脚悬空 | 原理图 |
| [yyds8051/tp4056-chong-dian-ban](https://oshwhub.com/yyds8051/tp4056-chong-dian-ban) TP4056锂电池充电测试板 | GPL 3.0 | pro | 1275 / 4 | Type-C，CC 脚各带 5.1 kΩ。输入串 250 mΩ 分压电阻。带测试点，正文有 500 mA 和 1 A 的充电波形和热像 | 原理图、PCB |
| [dddcy11/tp4056-charging-module](https://oshwhub.com/dddcy11/tp4056-charging-module) TP4056充电模块 | GPL 3.0 | pro | 1294 / 3 | Type-C，CC 脚各带 5.1 kΩ，正文说兼容 C-to-C 线。CE 脚引到排针，「正常充电需要给 en 引脚高电平」 | 否 |
| [yongwuzhijing/tp4056-li-dian-chi-chong-dian-mo-kuai](https://oshwhub.com/yongwuzhijing/tp4056-li-dian-chi-chong-dian-mo-kuai) 基于TP4056芯片的18650锂电池充电模块 | GPL 3.0 | pro | 357 / 2 | Type-C 16P，输入串 0.4 Ω。正文说明 TEMP 接地即取消温度检测，并用 0 Ω 电阻预留了 NTC 的位置。带电池盒和 3D 打印外壳 | 否 |
| [bh-cai/4056-xin-pian-2-dang-dian-liu-chong-dian-qi](https://oshwhub.com/bh-cai/4056-xin-pian-2-dang-dian-liu-chong-dian-qi) 基于TP4056X的双槽2档电流圆柱锂电池充电器 | GPL 3.0 | pro | 5726 / 44 | 双槽充电，0.5 A 和 1 A 两档可切。Type-C，CC 脚各带 5.1 kΩ | 否 |

### 555 呼吸灯（11 个）

前七个里有六个是新疆工程学院「立创杯」和广州城市理工学院呼吸灯大赛的参赛作品。最后两个是 LM358 方案，列在这里用来对照。

| 工程 | 许可 | 版本 | 阅读 / 收藏 | 要点 | 看过图 |
|---|---|---|---|---|---|
| [CHUWANLICHUANG/555-hu-xi-deng](https://oshwhub.com/CHUWANLICHUANG/555-hu-xi-deng) 555呼吸灯 | GPL 3.0 | std | 10797 / 36 | 竞赛一等奖。没有三极管，LED 经 1 kΩ 直接挂在输出端的电容上。定时电阻带电位器。正文有一段 555 工作原理的讲解 | 原理图 |
| [eda_hskhjbjzy/555-ding-shi-qi-hu-xi-deng-a-dui-dui-dui](https://oshwhub.com/eda_hskhjbjzy/555-ding-shi-qi-hu-xi-deng-a-dui-dui-dui) 555定时器呼吸灯啊对对对！ | GPL 3.0 | std | 11216 / 38 | 竞赛三等奖。两只 NE555 带四只 S9013，驱动 24 颗 LED。Micro-USB 供电 | 原理图 |
| [CHUWANLICHUANG/bisaitu](https://oshwhub.com/CHUWANLICHUANG/bisaitu) 555呼吸灯 | GPL 3.0 | std | 2255 / 2 | 竞赛一等奖。NE555 输出经 10 kΩ 和 10 µF 积分，送 8050 的基极，LED 串 300 Ω | 原理图 |
| [R8013S/ji-yu555-ding-shi-qi-di-hu-xi-deng-dian-lu-she-ji](https://oshwhub.com/R8013S/ji-yu555-ding-shi-qi-di-hu-xi-deng-dian-lu-she-ji) 基于555定时器的呼吸灯电路设计 | GPL 3.0 | std | 2233 / 3 | 竞赛二等奖。NE555 输出经 47 kΩ 和 220 µF 积分，经 10 kΩ 送 8050 的基极，LED 串 100 Ω | 原理图 |
| [991215zxt/ji-yu555-ding-shi-qi-di-hu-xi-deng-dian-lu](https://oshwhub.com/991215zxt/ji-yu555-ding-shi-qi-di-hu-xi-deng-dian-lu) 基于555定时器的呼吸灯电路 | GPL 3.0 | std | 3621 / 9 | 竞赛优胜奖。NE555 带两只 2N3904，多个电位器。赛题要求 5 V 或四节电池供电 | 否 |
| [Chxqx/555-deng](https://oshwhub.com/Chxqx/555-deng) 基于NE555呼吸灯 | GPL 3.0 | std | 2743 / 7 | 竞赛二等奖。NE555 带 8050 | 否 |
| [2591623916w/night_light](https://oshwhub.com/2591623916w/night_light) 夜间氛围呼吸灯 | GPL 3.0 | pro | 1468 / 8 | NE555 输出经 47 kΩ 和 220 µF 积分，带两只 S8050 驱动 8 颗 LED，每颗串 10 Ω。有呼吸和常亮两档开关。Type-C 座子只有电源脚，BOM 里没有 5.1 kΩ | 原理图 |
| [winter99/NE555-Breathing-Light-Master-Sword](https://oshwhub.com/winter99/NE555-Breathing-Light-Master-Sword) NE555呼吸灯 - 大师之剑 | GPL 3.0 | pro | 13215 / 147 | 插在 Type-C 上供电的摆件。BOM 只列了底座上 USB HUB 的器件，呼吸灯部分在剑的那块板上 | 否 |
| [whelve/master-sword-breath-light](https://oshwhub.com/whelve/master-sword-breath-light) 大师之剑呼吸灯 | GPL 3.0 | pro | 5903 / 39 | 上面那个的可充电版。BOM 里有 NE555、SS8050、TP5400、10 µH 电感和肖特基二极管 | 原理图（只看到顶层图页） |
| [wsthand/project_gkbngdnn](https://oshwhub.com/wsthand/project_gkbngdnn) 宇宙之眼呼吸灯（可充电） | OpenAtom OHL 1.0 | pro | 657 / 7 | LM358 三角波加 SS8050。BOM 里有 TP5400、10 µH 电感和肖特基二极管，作者说电池管理电路按 TP5400 手册的应用电路搭建。Type-C，CC 脚各带 5.1 kΩ。板上有 TVS 管 | 否 |
| [course-examples/mo-ni-dian-lu-jian-yi-xing-xing-hu-xi-deng](https://oshwhub.com/course-examples/mo-ni-dian-lu-jian-yi-xing-xing-hu-xi-deng) 简易星形呼吸灯 | GPL 3.0 | pro | 24366 / 119 | 官方课程示例。LM358 三角波加 SS8050 射随器，20 颗 LED。正文从画原理图到布线、覆铜、调试写得很全，可以当出板流程的参考 | 否 |

## Type-C 取电

社区做法只有一条要点：**CC1 和 CC2 各用一个 5.1 kΩ 电阻下拉到地。** 有了它，C-to-C 线和 C 口充电器才会输出 5 V。没有它，只能用 A-to-C 线。

15 个充电工程里，Type-C 输入的有 10 个。7 个带了 5.1 kΩ 下拉，2 个的 BOM 里没有（wj199、caisheng），1 个未能确认（yongwuzhijing）。呼吸灯里，night_light 和课程示例的 BOM 也没有下拉电阻。

「Type-C 6P」座子有两种。yyds8051 用的型号引出了 CC 脚，night_light 用的型号只有电源脚。选座子时要看它带不带 CC。

练习板用的是 16P 座子，CC1、CC2 各带 R1、R2 两个 5.1 kΩ，和社区做法一致。

## TP4056 充电

### 社区做法

下表是 15 个工程的共性。参数一栏取自各工程的 BOM 和原理图预览图，数据手册依据见下一小节。

| 部位 | 社区常见做法 |
|---|---|
| 输入滤波 | 10 µF 并联 100 nF |
| 分压电阻 | VBUS 串一只 0.25 Ω 到 0.4 Ω 的电阻再进 VCC，给芯片分热。按 1 A 设计的工程多数有，封装从 0805 到 2512 都有 |
| 防反接 | 少数工程在输入串肖特基二极管（zhqsoft） |
| TEMP（1 脚） | 接地，取消温度检测。个别工程用 0 Ω 电阻预留 NTC 的位置 |
| PROG（2 脚） | 电阻到地。1.2 kΩ 对应 1 A，2 kΩ 到 2.4 kΩ 对应 0.5 A 到 0.6 A |
| CE（8 脚） | 接 VCC。个别工程引到排针，用高低电平控制充电 |
| 指示灯 | CHRG（7 脚）接红灯，STDBY（6 脚）接绿灯，各串 1 kΩ 到 10 kΩ 到 VCC |
| BAT（5 脚）滤波 | 10 µF 并联 100 nF |
| 电池保护 | 4 个工程加了保护：DW01 或 DW01S 加 AO3400，S-8261 加 8205S，DW06D |
| 电池接口 | XH2.54、PH2.0、18650 电池座或焊盘 |

边充边放的两个工程（eda_wlxngbesj 的 V3.0 版、hahayichuan123）是把负载直接并在 BAT 上。15 个工程的 BOM 里都没有电源路径管理芯片。hahayichuan123 自述这样能用，但芯片发热明显，不建议长时间。

### 数据手册怎么说

依据是拓微《TP4056 1A 线性锂离子电池充电器》数据手册，共 17 页，从 jixin 工程的附件下载。

| 内容 | 位置 | 要点 |
|---|---|---|
| 典型应用 | 第 3、15 页 | 5 V 输入串 0.4 Ω，输入 10 µF，BAT 10 µF，CE 接 VCC，TEMP 经电阻接 NTC，红绿两个指示灯各串 1 kΩ |
| 引脚 | 第 6 页 | 1 TEMP、2 PROG、3 GND、4 VCC、5 BAT、6 STDBY、7 CHRG、8 CE |
| 充电电流设定 | 第 6、8 页 | R_PROG = 1200 / I_BAT，误差 ±10% |
| R_PROG 对照表 | 第 8 页 | 1.2 kΩ 1000 mA、2 kΩ 580 mA、4 kΩ 300 mA、5 kΩ 250 mA、10 kΩ 130 mA |
| 指示灯状态表 | 第 8 页 | 充电中红灯亮绿灯灭；充满红灯灭绿灯亮；BAT 端只接 10 µF 而没有电池时，绿灯亮，红灯每 1 到 4 秒闪一次 |
| TEMP | 第 9 页 | TEMP 接地即禁止温度监测 |
| 热考虑 | 第 10、11 页 | 25 °C 环境下不加分压电阻，热调节会把充电电流限在 768 mA。分压电阻取 0.25 Ω 时可到 948 mA |
| 使用注意事项 | 第 16 页 | 见下面的布局要点 |

### 练习板对照

练习板的网表和 BOM 是从它的 `.epcb2` 文件和制造 BOM 里读出来的。

| 项目 | 练习板 | 判断 |
|---|---|---|
| 输入口 | Type-C 16P，CC1、CC2 各 5.1 kΩ 下拉 | 和社区一致 |
| 输入滤波 | C1 10 µF | 可补一个 100 nF |
| 分压电阻 | 没有 | R_PROG 是 4.7 kΩ，充电电流约 255 mA，远低于 700 mA，不需要 |
| TEMP | 接地 | 一致 |
| PROG | R3 4.7 kΩ | 约 255 mA，介于手册表的 5 kΩ 和 4 kΩ 之间。小容量电池用这个值合理 |
| CE | 接 VBUS | 一致 |
| 指示灯 | 只有红灯 LED1 串 R4 1 kΩ 接 CHRG，STDBY 悬空 | 可补绿灯 |
| BAT 滤波 | C2 10 µF 加 C4 100 nF | 器件一致。C4 的中心离 U1 有 14.7 mm，手册要求靠近 BAT 脚 |
| 散热 | 全板 0 个过孔，底部散热焊盘下没有过孔 | 手册注意事项第 1 条要求加过孔。社区工程的预览图里散热焊盘下都是过孔阵列 |
| 电池保护 | 没有 | 呼吸灯是常开负载，电池会被一直放电。见下一节的估算 |
| 边充边放 | 555 直接接在 BAT+ 上 | 和社区做法相同，有发热的反馈 |

充电电流 255 mA 适合几百 mAh 的小电池。换大容量电池时按 1200 / I 换 R3。

## 555 呼吸灯

### 社区的两种做法

**做法一：三极管驱动。** 这是主流。9 个 555 工程里 7 个的 BOM 有三极管，其中 4 个看了原理图，确认是下面的接法。两个 LM358 工程也是三极管驱动。

```
定时部分（无稳态接法）                         输出部分

+V ── R_A ──●── R_B ──●──────●            OUT ── R1 ──●── R2 ── 基极
            │         │      │                        │           │
         DIS(7)   THRES(6)  TRIG(2)                  C2         发射极 ── GND
                      │      │                        │
                    C_T ── GND                       GND      集电极 ── LED ── R_LED ── +V
```

555 接成无稳态多谐振荡器，输出方波。方波经 R1 和电容积分成慢升慢降的电压，送到三极管的基极。三极管工作在放大区，LED 电流跟着基极电压起伏。LED 的电流由 R_LED 单独决定，和积分电阻无关。

各工程的取值：

| 工程 | 定时电阻 | 定时电容 | 积分电阻 | 积分电容 | 三极管 | LED 限流 |
|---|---|---|---|---|---|---|
| bisaitu | 10 kΩ 加 50 kΩ 电位器 | 220 µF | 10 kΩ | 10 µF | 8050 | 300 Ω |
| R8013S | 10 kΩ 加电位器、47 kΩ | 220 µF | 47 kΩ | 220 µF | 8050 | 100 Ω |
| night_light | 10 kΩ、470 kΩ | 47 µF | 47 kΩ | 220 µF | S8050 | 10 Ω |
| eda_hskhjbjzy | 5.1 kΩ、100 kΩ | 100 µF | 100 kΩ | 100 µF | S9013 | 发射极 10 Ω |

竞赛作品多数带电位器，因为赛题要求用可调电阻改变延时。night_light 用的是固定电阻。

**做法二：直接驱动。** CHUWANLICHUANG 的一等奖作品没有三极管，LED 经 1 kΩ 接在输出端的电容上。元件少。电容直接挂在输出上，充放电的快慢由 555 的输出内阻决定，没有专门的积分电阻可调。

### 用电池供电时的两种供电方式

| 方式 | 例子 | 说明 |
|---|---|---|
| CMOS 555 直接用电池电 | 练习板（TLC555） | 元件最少。TLC555I 的供电范围是 3 V 到 15 V |
| 充电芯片升到 5 V 再供电 | whelve（供 NE555）、wsthand（供 LM358） | TP5400 是充电和 5 V 升压二合一的芯片，LED 上有 5 V 的余量，可以用 NE555 |

依据是 TI 的两份数据手册：xx555（SLFS022K）第 4 页推荐工作条件是 VCC 4.5 V 到 16 V；TLC555（SLFS043K）第 4 页推荐工作条件是 TLC555C 2 V 到 15 V、TLC555I 3 V 到 15 V。NE555 的静态电流典型值在 2 mA 到 10 mA 之间，TLC555 典型 0.25 mA、最大 0.5 mA。

### 练习板对照

练习板的接法：BAT+ 经 R5 10 kΩ 到 DIS，R6 470 kΩ 从 DIS 到 THRES 和 TRIG，C5 4.7 µF 到地。输出经 R7 10 kΩ 接 LED2 的阳极，C6 47 µF 并在 LED2 上，LED2 阴极经 R8 470 Ω 到地。

| 项目 | 练习板 | 判断 |
|---|---|---|
| 芯片 | TLC555IDR | 合适。用电池直接供电时只能选 CMOS 型 |
| 周期 | 高电平约 1.56 s，低电平约 1.53 s，周期约 3.1 s，占空比约 50% | 按 0.693 × (R_A + R_B) × C 和 0.693 × R_B × C 估算，节奏合适 |
| 控制脚 | C3 100 nF | 社区用 0.01 µF 到 0.1 µF，一致 |
| 输出 | R7 10 kΩ 串 LED2 和 R8 470 Ω | **和社区主流不同。** 见下面 |
| 调节 | 没有 | 竞赛作品都带电位器 |

输出级的估算（未实测）：积分电阻 R7 同时是 LED 的限流电阻。LED 电流约等于电池电压减去 LED 正向压降，再除以 10.47 kΩ。按正向压降 1.8 V 计，电池 3.7 V 时约 0.18 mA，4.2 V 时约 0.23 mA。0805 红色 LED 的常见工作电流是 5 mA 到 20 mA，所以练习板的灯会很暗。积分时间常数是 R7 × C6 = 0.47 s，相对 1.5 s 的半周期够用，亮暗的过渡是有的。

另外，C6 的充放电电流也要经过 R7，点亮过程中一部分电流被电容分走。

**改法：** 照社区做法，OUT 经 47 kΩ 和 10 µF 到 220 µF 积分，送一只 S8050 的基极（串 10 kΩ），LED 从 BAT+ 经限流电阻接到集电极。这样限流电阻可以取几百欧到 1 kΩ，LED 电流能到几 mA。

过放风险（估算）：TLC555 的静态电流典型 0.25 mA、最大 0.5 mA，加上 LED 的 0.2 mA，负载不到 1 mA。练习板没有保护电路，电池会一直放到 555 停振为止，低于锂电的安全下限。

## 布局要点

数据手册第 16 页的使用注意事项，和 PCB 预览图里看到的做法是一致的。

| 要点 | 依据 |
|---|---|
| 底部散热焊盘要焊好，下面打通孔，周围铺大面积铜。多层板多打过孔效果更好，背面的铜上也打过孔还便于手工焊接 | 手册注意事项 1。yyds8051 的散热焊盘下是 3×3 的过孔阵列 |
| BAT 脚的 10 µF 电容靠近 BAT 脚，不要离得太远 | 手册注意事项 3 |
| BAT 和电源输入端各放一个 0.1 µF 陶瓷电容，布线时靠近芯片 | 手册注意事项 5 |
| 充电电流超过 700 mA 时加分压电阻，取 0.2 Ω 到 0.5 Ω，功率余量要够 | 手册注意事项 2 |
| 输入电容放在 VCC 和 CE 脚一侧，输出电容放在 BAT 脚一侧 | yyds8051 的 PCB 预览图 |
| PROG 电阻紧挨 PROG 脚，走线短 | 手册第 10 页图 2：PROG 脚外接滤波电容时要串 10 kΩ 才能保持稳定，按敏感节点对待。预览图里电阻都贴着芯片 |
| Type-C 座子放板边，两个 CC 电阻紧挨座子 | yyds8051、littleoandlittleq 的 PCB 预览图 |
| VBUS、VBAT、GND 用大面积铺铜，走线很少 | 同上 |

练习板的现状：139 段走线全是 10 mil 宽；GND 在两面都有铺铜的情况下还走了 49 段线；U1 和 U2 相距 16.5 mm，555 的定时电容 C5 离 U2 有 10.9 mm。

## 许可证

| 许可 | 数量 | 工程 |
|---|---|---|
| GPL 3.0 | 23 | 其余全部 |
| MIT | 1 | caisheng/tp4056-chong-dian-qi |
| Public Domain | 1 | eda_wlxngbesj/18650-chong-dian-dian-lu |
| OpenAtom OHL 1.0 | 1 | wsthand/project_gkbngdnn。平台标注的原文如此，条款没有细看 |

对经验库的含义：

- **电路做法、参数、坑**可以直接学，本文记的就是这些。
- **照搬原理图或 PCB 布局**是另一回事。GPL 工程的图和布局进模块包，模块就得按 GPL 3.0 发布，用它拼出来的板子对外发布也要按 GPL 3.0。
- 想直接复用布局时，优先选 MIT 和 Public Domain 的两个工程。eda_wlxngbesj 的工程正好是 TP4056 加保护，附件里有 `.epro`。
- 最稳的来源是数据手册的典型应用：照着它自己画原理图、自己布局，再拿社区工程当对照。这样模块可以保持 MIT。

入库前每个来源的许可证都要逐个确认。上面的判断是工程上的理解，不是法律意见。

## 参考文档

| 文档 | 来源 | 本文用到的内容 |
|---|---|---|
| 拓微《TP4056 1A 线性锂离子电池充电器》数据手册，17 页 | jixin 工程的附件 | 典型应用、引脚、R_PROG 表、指示灯状态表、热考虑、使用注意事项 |
| TI xx555 Precision Timers（SLFS022K，2026 年 3 月修订） | [ti.com](https://www.ti.com/lit/ds/symlink/ne555.pdf) | 推荐工作条件：VCC 4.5 V 到 16 V；静态电流 |
| TI TLC555 CMOS Timer（SLFS043K，2026 年 1 月修订） | [ti.com](https://www.ti.com/lit/ds/symlink/tlc555.pdf) | 推荐工作条件：TLC555C 2 V 到 15 V、TLC555I 3 V 到 15 V；静态电流 |
| 拓微 TP5400 | [拓微官网产品页](http://www.tpw-asic.com/detail.aspx?node=744&id=455) | 单节锂电充电加 5 V 升压二合一。只核对了功能，没有读手册全文 |

## 对经验库的建议

1. **首批模块候选**：Type-C 取电（CC 下拉、VBUS、GND）、TP4056 单节锂电充电、555 呼吸灯驱动。三个都有数据手册典型应用和多个社区工程可以互相对照。
2. **模块的可调参数**：充电电流（R_PROG）、是否带保护、是否带充满指示灯；呼吸灯的周期、LED 电流、供电方式（电池直供用 TLC555，5 V 用 NE555 加三极管）。
3. **练习板如果要改版**，按收益排序是：输出级加三极管；散热焊盘打过孔；C4 挪到 BAT 脚旁；补 STDBY 绿灯；加电池保护。
4. **社区工程怎么进经验库，规则还没定。** 已经写定的一条是来源工程没有声明许可证的不能入库，见 [library/README.md](../../library/README.md)。怎么区分「学做法」和「搬布局」，GPL 模块能不能和 MIT 模块放在一个库里，还需要你来定。

## 没有做的事

- 没有读评论。页面上评论数最多的是 jixin 的工程（53 条）。
- 没有下载工程文件，没有在 EDA 里打开任何社区工程。
- 15 个工程的原理图预览图没有看，其中 8 个是标准版工程。winter99 的 BOM 不含呼吸灯部分，whelve 只看到了顶层图页，这两个工程的呼吸灯接法没有确认。
- PCB 布局只看了两个充电板。标准版工程的 PCB 缩略图太小，没有看。
- 作者自述的实测结果都没有复核。
- wsthand 工程标注的 OpenAtom OHL 1.0 条款没有读。
