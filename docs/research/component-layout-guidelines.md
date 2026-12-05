# 元器件布局要求检索：改版板上的每种器件

2026-12-05 按改版板（`555呼吸灯板-改版`）的物料清单逐种查了数据手册和标准，看每种器件在 PCB 布局布线上有没有明文要求，再逐条对照改版板。

本文是调研笔记。引文都从 PDF 原文抄录，页码是 PDF 的页序号。尺寸标了「读图」的是我从图上读的，不是文字。核对用的焊盘坐标是从 EDA 里读出来的，距离指两个焊盘中心之间的距离。没有做焊接和装配验证。

## 结论

1. **不是每种器件都有自己的布局标准，要求分三档。** 芯片（TP4056、TLC555、DW01A）的数据手册里有明确的布局布线注意事项。阻容件、LED、三极管、二极管只给推荐焊盘图，不讲放在哪里、怎么走线。8205A 什么都不给。IPC-7351 管的也只是焊盘的尺寸形状，不管器件位置和走线。
2. **对照下来改版板要改两处，已经改完。** 一是 555 的电源脚旁边没有旁路电容，补了一颗 100 nF（C9），紧挨着 8 脚和 1 脚。二是 BAT 的 10 µF 电容离 BAT 脚 3.5 mm，挪到了 BAT 脚正下方 1.5 mm。另给 BAT 的两颗电容各补了一个地过孔。改完 DRC 0 条、飞线 0 条。
3. **其余条款已满足。** TP4056 的散热焊盘里有 9 个过孔和整面覆铜，BAT 脚和 VCC 脚旁各有 100 nF。DW01A 的 VDD 电容紧挨着 5 脚和 6 脚，走线不过孔。555 下方是完整的地平面。
4. **两条不适用，一条是可选项。** 700 mA 以上充电才需要的热耗散电阻不适用（本板约 0.26 A）。输入端串 1.5 Ω 防热插拔瞬态是可选项，没有加。
5. **库里的焊盘和厂商推荐的不一致。** 0603 电阻、0603 和 0805 电容、两种 LED、SOIC-8，库里的焊盘都比推荐的宽或长，间隙更小。三星的手册写明焊盘大小决定焊锡量，焊锡过多会使 MLCC 开裂。这个差异有没有实际影响没有验证，留作待办。
6. **USB-C 母座的外壳脚只伸出安装面约 1.0 mm。** 板厚 1.6 mm 时外壳脚到不了板底，焊不到。下单时板厚要选 1.0 mm 以下，0.8 mm 才能露出板底。这是按图纸尺寸推算的，没有实测。
7. **555 的定时电容没有挪。** 手册要求靠近放电脚，现在是 3.6 mm。本板定时周期 3 秒、定时电容 4.7 µF，这个距离的影响可以忽略。

## 芯片：数据手册有明文

### TP4056（南京拓微，17 页，首页没有版本号）

| 手册要求（原文） | 页 | 改版板核对 |
|---|---|---|
| “底部散热区域需要加通孔,并有大面积铜箔散热为优” | p.16 注意事项 1 | 散热焊盘内有 9 个过孔，孔径 0.3 mm、外径 0.61 mm；顶层和底层各有一整面 GND 覆铜。满足 |
| “散热片相连的铜箔面积应尽可能地宽阔，并向外延伸至较大铜面积” | p.11 | 顶层铜皮被走线分割，没有单独核算过铜面积。未验证 |
| “BAT 端的10u 电容位置以靠近芯片BAT 端为优，不宜过远” | p.16 注意事项 3 | 原来 3.5 mm。本次挪到 BAT 脚正下方，焊盘中心距 1.5 mm。已改 |
| “建议在BAT 端 和电源输入端各接一个0.1u 的陶瓷电容，而且在布线时十分靠近TP4056 芯片” | p.16 注意事项 5 | BAT 脚旁的 C4 中心距 1.0 mm，VCC 脚下方的 C7 1.7 mm。满足 |
| “TP4056 应用在大电流充电（700mA 以上）…需增加热耗散电阻…阻值范围0.2～0.5Ω” | p.16 注意事项 2 | 充电电流约 0.26 A（手册公式 1200 / R_PROG，R3 为 4.7 kΩ）。不适用 |
| “增加一个与X5R 陶瓷电容器串联的1.5Ω 电阻器将最大限度地减小启动电压瞬态信号” | p.11 | 输入端没有串电阻。可选项，没有加 |
| “BAT 端应直接连接电池，不可串联电流表” | p.16 注意事项 4 | 说的是测量接法，不是布局 |

### TLC555（TI SLFS043K，1983 年 8 月、2026 年 1 月修订，47 页）

| 手册要求（原文） | 页 | 改版板核对 |
|---|---|---|
| “Minimum recommended is 0.1μF ceramic in parallel with 1μF electrolytic. Place the bypass capacitors as close as possible to the TLC555 and minimize the trace length.” | p.24 §7.3 | 原来没有旁路电容，原练习板也没有。本次加 C9（100 nF），焊盘中心到 8 脚和 1 脚各 2.1 mm，走线 2.3 mm。已改。并联的 1 µF 没有单独加，由 BAT 上的 10 µF 兼任，离得较远 |
| “The 0.1μF ceramic capacitor in parallel with a 1µF electrolytic capacitor must be as close as possible to the TLC555.” | p.24 §7.4.1 | 同上 |
| “The capacitor used for the time delay must also be placed as close to the discharge pin.” | p.24 §7.4.1 | 定时电容 C5 到 DISCH 脚 3.6 mm，到 THRES 脚 2.5 mm。没改 |
| “A ground plane on the bottom layer can be used to provide better noise immunity and signal integrity.” | p.24 §7.4.1 | 底层有整面 GND 覆铜。满足 |
| 焊盘示例 1.55 × 0.6 mm、间距 1.27 mm，并注明 “Publication IPC-7351 may have alternate designs.” | p.39 | 库里封装是 1.80 × 0.59 mm。见下文焊盘对比表 |

### DW01A（永裕泰 Rev.-2.0，12 页）

| 手册要求（原文） | 页 | 改版板核对 |
|---|---|---|
| “建议 在 DW01A 的VDD 输入引脚使用至少0.1μF 的陶瓷贴片电容，且必须放置于VDD 引脚的附近。” | p.11 | C8（100 nF）两个焊盘到 5 脚、6 脚的中心距都是 1.3 mm。满足 |
| “输入电容 CVDD 应当尽量靠近 DW01A 的VDD 引脚和GND 引脚， CVDD 的PCB 走线应避免经过通孔，不要 经过较小的地线再到芯片地和大面积地。” | p.11 PCB 布局建议 | C8 到 5 脚、6 脚都是顶层走线，不过孔。满足 |
| “大电流功率路径的PCB 走线应当尽量短而粗；为了功率管能达到良好的散热性能，GND 和P- 走线可尽量铺铜。” | p.11 PCB 布局建议 | 电池负极的走线是 10 mil（0.25 mm）。本板负载是呼吸灯，电流只有几毫安，没有按大电流设计 |
| R_VDD “推荐使用100Ω的电阻”，取值 “应控制在2.0kΩ 以内”；R_VM “取值应当控制在500Ω至3.0kΩ之间” | p.11 | R10 是 100 Ω，R13 是 1 kΩ。满足（选值，不是布局） |
| 4 脚：“NC”“无连接” | p.3 | 原理图里 4 脚悬空，和这份数据手册一致。fortune 原厂的 DW01A 手册把 4 脚叫 TD，典型应用里接地。两者不同，以所购型号的手册为准 |

DW01A 的引脚顺序（p.3）：1 DO、2 VM、3 CO、4 NC、5 VDD、6 GND。库里的符号是 1 OD、2 CSI、3 OC、4 NC、5 VDD、6 VSS，顺序一致。

### 8205A（富满，文件编号 S&CIC1850，Version 1.0，4 页）

手册里没有典型应用电路，没有焊盘图，也没有布局或走线要求。和 PCB 有关的只有 p.2 的两句：“结环热阻（PCB 安装） RθJA 62.5 ℃/W”和“贴片时回流焊炉温请控制在265℃以下。”

引脚（p.1，按图读）：1 S1、2 D、3 S2、4 G2、5 D、6 G1，和库里的符号一致。UMW 的 8205A 手册引脚相同。

## 连接器

### USB-C 母座 TYPE-C-31-M-12（HRO，图纸日期 2015-09-15）

数据手册是单页图纸，没有文字层，图上有一张 “RECOMMENDED P.C.B. LAYOUT”，公差 “UNSPECIFIED ±0.05mm”。下面的数值都是读图得到的，位置从连接器前端那条虚线量起：

- 信号脚 8 个，宽 0.30 mm；电源和地的合并脚 4 个，宽 0.60 mm，最外一对的中心距 6.50 mm。12 个焊盘都是 1.45 mm 长，远端离前端 8.42 mm。
- 外壳固定脚是两组开槽孔，每侧前后各一个，相距 4.18 mm，两侧相距 8.64 mm。靠前端的一组离前端 2.60 mm，孔 1.20 × 1.60，钻孔 0.60 × 1.00；靠里的一组离前端 6.78 mm，焊盘 1.70 × 2.10。
- 另有 2 个 Ø0.65 的定位孔，离前端 6.25 mm，孔距 5.78 mm。

和库里封装的对比（从交付的 Gerber 钻孔文件和 EDA 里读出）：

| 项 | HRO 推荐布局 | 库里封装 |
|---|---|---|
| 信号脚 | 0.30 × 1.45 mm | 0.30 × 1.30 mm，中心离前端近 0.15 mm |
| 靠前端的外壳孔 | 离前端 2.60 mm | 离前端 2.60 mm，一致 |
| 靠里的外壳孔 | 离前端 6.78 mm | 离前端 6.78 mm，一致 |
| 外壳孔大小 | 靠前 1.20 × 1.60（钻孔 0.60 × 1.00），靠里 1.70 × 2.10 | 钻孔宽 0.80 mm，长 1.20 mm 和 1.50 mm；焊盘是 1.2 mm 宽的椭圆 |
| 定位孔 | Ø0.65，离前端 6.25 mm | Ø0.60，离前端 6.28 mm |

孔位和图纸一致，焊盘略有出入。

**板边在哪里。** HRO 的图纸没有画板边，只有一条 “CONNECTOR FRONT EDGE” 的基准线。GCT 的 USB4105 是结构相同的另一款母座，不是同一个型号，它的推荐布局图画了 “PCB Edge”，两组固定孔离板边 2.60 mm 和 4.18 mm，和侧视图里离连接器前端的尺寸一样。也就是按它的画法，板边和连接器前端齐平，不伸出。检索摘要里常见的建议是连接器前端伸出板边 0.5～1 mm，这些文章的原文没有打开。

改版板按外壳孔的位置推算，连接器前端伸出板边约 1.0 mm。GCT 齐平的画法和社区的 0.5～1 mm 它都算沾边，没有改动。

**板厚。** HRO 侧视图里总高 4.20 ± 0.1 mm，安装面以上 3.21 ± 0.05 mm，所以外壳脚只伸出安装面 0.99 mm，算上公差是 0.84～1.14 mm。板厚 1.6 mm 时外壳脚离板底还差 0.6 mm 左右，从板底焊不到。要让它露出板底，板厚得在 1.0 mm 以下。改版板的 Gerber 里不含板厚，这是下单时才选的参数。

### 2.54 mm 排针 PZ254V-11-02P

XFCN 的 PZ254V 系列图纸（2025-03-05，Rev A1，型号是 PZ254V-21-XX-A60-1700，和本板用的不是同一个规格）只有一张 “P.C.B Hole Layout”：孔 Ø1.02 mm，间距 2.54 mm，引脚 0.64 × 0.64 mm。没有焊盘尺寸，也没有布局要求。

库里的封装是 2.0 mm 的方形焊盘，钻孔 Ø1.2 mm，间距 2.54 mm。孔比图纸大 0.18 mm，没有找到说不行或不行的依据。

## 阻容件、LED、三极管、二极管：只有焊盘图

这类器件的手册只回答「焊盘画多大」，不回答「器件放在哪、线怎么走」。下表把库里封装的焊盘和厂商推荐的放在一起。

| 器件（库里封装） | 库里焊盘 | 厂商推荐焊盘 | 出处 |
|---|---|---|---|
| 0603 电阻（R0603） | 0.81 × 0.86 mm，中心距 1.51，间隙 0.70，外跨 2.32 | 厚声：0603 一行 A 0.9、B 0.65、C 0.8、D 2.1（±0.05）。Vishay：回流焊 G 0.75、Y 0.75、X 1.00、Z 2.25 | 厚声 V.11 p.9 §11.3；Vishay 20035 p.11 |
| 0603 电容（C0603） | 0.80 × 0.90 mm，中心距 1.40，间隙 0.60，外跨 2.20 | 三星 1608 回流焊：a 0.50～0.55、b 0.60～0.65、c 0.80～0.85、a+2b 1.7～1.85 | 三星 MLCC 产品手册 p.32 |
| 0805 电容（C0805） | 1.41 × 1.35 mm，中心距 2.00，间隙 0.59，外跨 3.41 | 三星 2012 回流焊：a 0.80～0.85、b 0.85～0.90、c 1.35～1.40、a+2b 2.5～2.65 | 三星 MLCC 产品手册 p.32 |
| LED 国星 NCD0805R1、NCD0805G1（LED0805-RD） | 1.00 × 1.25 mm，中心距 2.20，间隙 1.20，外跨 3.20 | 推荐焊盘（读图）：外跨 2.50、间隙 0.90、宽 1.20，即焊盘 0.80 × 1.20 | 国星 p.2 |
| LED 亿光 17-21/GHC-YR1S2/3T（LED0805-R-RD） | 1.00 × 1.40 mm，中心距 2.10，间隙 1.10，外跨 3.10 | 焊盘 1.2 × 1.2，中心距 2.1（读图） | 亿光 Rev.2 p.2 |
| TLC555（SOIC-8） | 0.59 × 1.80 mm 椭圆，间距 1.27，两排相距 5.2 | 1.55 × 0.6 mm，间距 1.27，两排相距 5.4 | TI p.39 |
| S8050（SOT-23-3） | 1.00 × 0.65 mm，间距 1.9，两排相距 2.0 | 0.95 × 0.9 mm，间距 1.9，两排相距 2.0（读图） | NextGen p.3 |
| 8205A（SOT-23-6） | 0.60 × 1.10 mm，间距 0.95，两排相距 2.7 | 只有封装尺寸，没有焊盘图 | 富满 p.4 |
| DW01A（SOT-23-6） | 0.53 × 1.07 mm，间距 0.95，两排相距 2.3 | 只有封装尺寸，没有焊盘图 | 永裕泰 p.12 |
| 1N4148W（SOD-123F） | 1.10 × 1.00 mm，中心距 3.47 | X 0.90、Y 0.95、X1 4.05。这是 Diodes 的 SOD123 轮廓，比 SOD-123F 大，不能直接比 | Diodes DS30086 p.4 |
| TP4056（ESOP-8 带散热焊盘） | 引脚 0.60 × 1.20 mm，间距 1.27，两排相距 5.82；散热焊盘 3.30 × 2.40 | 只有封装尺寸，散热要求见上文 | 拓微 p.16 |

尺寸单位都是 mm。「间隙」是两个焊盘内边缘之间的距离，「外跨」是两个焊盘外边缘之间的距离。厚声表里的 A、B、C、D 我按「间隙、焊盘长、焊盘宽、外跨」理解，没有逐一核对图上的标注。

对比下来，库里焊盘的普遍倾向是更宽或更长、间隙更小。差别最大的是 0805 电容：焊盘长 1.41 mm，推荐 0.85～0.90 mm；间隙 0.59 mm，推荐 0.80～0.85 mm。

### 贴片电容的通用注意事项

三星 MLCC 产品手册 p.22（§4-4-4）：

- “The design of a suitable solder land is necessary since the more the solder amount is, the larger the force MLCC experiences and the higher the chance MLCC cracks.”
- “It is required to design a PCB with consideration of a solder land pattern and its size to apply an appropriate amount of solder to MLCC.”

同一手册 p.31（§5）：“Unlike lead type components, SMD type components that are designed to be mounted directly on the board are fragile to the stress. In addition, they are more sensitive to mechanical and thermal stress than lead type components.” 同页还提醒第二类陶瓷电容的电容量随电压和温度变化：“Class 2 MLCC capacitance varies with applied voltage and temperature.” 本板的 10 µF 和 4.7 µF 都是 X5R，属于这一类。

村田的注意事项（JEMCGC-2702N，p.15）讲的是安装位置：“Choose a mounting position that minimizes the stress imposed on the chip during flexing or bending of the board.” 方向上 “Locate chip horizontal to the direction in which stress acts”，并画了靠近分板孔时“Worst”和“Best”两种摆法。村田不是本板的供应商，这份是行业通用的注意事项。

对布局的含义：阻容件的位置没有电气上的要求，但要避开板子受力弯折的地方，比如插拔连接器的附近和分板处。改版板的输入电容 C1 离 USB-C 的焊盘约 3.4 mm，C7 约 4.8 mm，是否处于受力区没有验证。

### 贴片 LED

国星和亿光的手册都只给推荐焊盘。Kingbright 的贴片 LED 应用笔记（6/23/20，p.1）有一句通用的要求：“SMD products must be mounted according to specified soldering pad patterns. Refer to the product datasheet for details. Solder paste must be evenly applied to each soldering pad to insure proper bonding and positioning of the component.” Kingbright 不是本板的供应商。

### IPC-7351B

IPC-7351B《Generic Requirements for Surface Mount Design and Land Pattern Standard》（2010 年 6 月）的适用范围（p.1）：

> “This document provides generic requirements on land pattern geometries used for the surface attachment of electronic components, as well as surface mount design recommendations for achieving the best possible solder joints to the devices assembled.”

它管的是焊盘的尺寸、形状、公差，以及阻焊开窗、钢网开孔、器件间距这些装配条件，不管器件放在板上的哪里。p.1 的注意事项 1 写着：“Designers should refer to the manufacturer's data sheet for specific component package dimensions.”

公开下载的这份文件只有目录和标准的第 1 页。§1.3.1 “Producibility Levels” 的正文没有拿到，所以标准里各个密度等级的定义没有核对。Vishay 的焊盘表注明参照 IPC-7351，可以当作间接的来源。

## 怎么查的

- 数据手册按库里的资料页链接下载 PDF，放在临时目录里，用 PyMuPDF 抽文字。只有图的页面渲染成图片后读图。
- 板上的焊盘坐标和尺寸用 EDA 的命令行接口读出，脚本只读，不改动工程。
- 三路检索都交给了后台任务（电池保护芯片、USB-C 和排针、阻容件和小信号器件），它们的结论我都对着 PDF 原图重新核过一遍才写进来。

## 没有查到或没有打开的

- IPC-7351B 的正文和各密度等级的定义。
- TP4056 p.3 典型应用图里的元件值。图里的数字抽不出文字，没有读。
- S8050 的 BOM 厂商是德芯（C2931719），打开的是 NextGen 和长电的手册。封装相同，焊盘图按 NextGen 的比。
- 1N4148W 的 BOM 厂商是先科，打开的是 Diodes、onsemi、Vishay 等几家的手册。SOD-123F 这个变体没有找到对应的推荐焊盘。
- 2.54 mm 排针：读到的是 XFCN 同系列的图纸，不是 PZ254V-11-02P 这个规格自己的图纸。
- 库里焊盘和厂商推荐的差异对焊接可靠性有没有影响，没有做装配验证。
- USB-C 前端相对板边该伸出多少：HRO 的图纸没有规定，只有 GCT 另一款母座的齐平画法可循。社区建议的 0.5～1 mm 只看了检索摘要。

## 出处

| 文档 | 标识 | 链接 |
|---|---|---|
| TP4056 数据手册 | 南京拓微，17 页 | [立创商城资料页](https://item.szlcsc.com/datasheet/TP4056-42-ESOP8/17264.html) |
| TLC555 数据手册 | TI SLFS043K，2026 年 1 月修订 | [ti.com](https://www.ti.com/cn/lit/ds/symlink/tlc555.pdf) |
| DW01A 数据手册 | 永裕泰 Rev.-2.0 | [立创商城资料页](https://item.szlcsc.com/datasheet/DW01A/3256812.html) |
| DW01A 数据手册（原厂） | fortune，DW01A-DS-12_EN，2011 年 9 月 | [ic-fortune.com](http://www.ic-fortune.com/upload/Download/DW01A-DS-12_EN.pdf) |
| 8205A 数据手册 | 富满 S&CIC1850，Version 1.0 | [立创商城资料页](https://item.szlcsc.com/datasheet/.8205A/898165.html) |
| 8205A 数据手册 | UMW，2024 年 11 月 | [umw-ic.com](https://www.umw-ic.com/pdf/8205A) |
| TYPE-C-31-M-12 图纸 | HRO，2015-09-15 | [立创商城资料页](https://item.szlcsc.com/datasheet/TYPE-C-31-M-12/177331.html)、[镜像](https://electronilab.co/wp-content/uploads/2021/05/ConectorUSB_C_Korean-Hroparts-Elec-TYPE-C-31-M-12.pdf) |
| USB4105 图纸 | GCT，2019-10-04 | [gct.co](https://gct.co/files/drawings/usb4105.pdf)，只用来参考板边画法 |
| PZ254V 系列图纸 | XFCN，PZ254V-21-XX-A60-1700，Rev A1 | [镜像](https://uploadcdn.oneyac.com/attachments/files/brand_pdf/xfcn/F2/02/PZ254V2103A601700.pdf) |
| 片式厚膜电阻 | 厚声 V.11，2026-03-17 | [立创商城资料页](https://item.szlcsc.com/datasheet/0603WAF1001T5E/21904.html) |
| 片式厚膜电阻 | Vishay 20035，2026-04-14 | p.11 的焊盘表注明参照 IPC-7351 |
| MLCC 产品手册 | 三星 | [CL10B104KB8NNNC](https://item.szlcsc.com/datasheet/CL10B104KB8NNNC/1943.html)、[CL10A475KO8NNNC](https://item.szlcsc.com/datasheet/CL10A475KO8NNNC/20375.html)、[CL21A106KAYNNNE](https://item.szlcsc.com/datasheet/CL21A106KAYNNNE/16532.html) |
| 片式发光二极管 | 国星，表单编号 FGH/BD-0053.01-15A | [NCD0805R1](https://item.szlcsc.com/datasheet/NCD0805R1/85425.html)、[NCD0805G1](https://item.szlcsc.com/datasheet/NCD0805G1/85429.html) |
| 17-21/GHC-YR1S2/3T | 亿光 Rev.2，2009-04-07 | p.2 |
| SOT23S8050SJ3Y | NextGen | p.3 焊盘图 |
| BAV16W/1N4148W | Diodes DS30086 Rev. 32-2，2026 年 10 月 | p.4 |
| 陶瓷电容注意事项 | 村田 JEMCGC-2702N | p.15 |
| 贴片 LED 应用笔记 | Kingbright，2020-06-23 | p.1 |
| IPC-7351B | 2010 年 6 月，公开版含目录和第 1 页 | [electronics.org](https://www.electronics.org/TOC/IPC-7351B.pdf) |
