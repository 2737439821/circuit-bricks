# 从参考板学习布局 v0

- 状态：草案，2026-12-06
- 场景：用户先在 EDA 里画一版自己认可的布局，AI 从参考板学习模块区域、接口位置和内部布局，落库后再复刻到新板。

## 输入

二选一：

1. 云端工程 UUID（用户画完先关闭工程，AI 导出快照）；
2. 导出的 `.epro2` / `.eprj3` 文件。

再加一份 `capture.yaml`，标出模块边界和接口朝向：

```yaml
name: usb-555-good-layout
license: MIT          # 必须是可再分发的许可证；否则只做本地参考，不入公开库
source: 用户自绘
modules:
  - name: usb-c-5v-input
    designators: [J1, R1, R2, C1, C7]
    region: { x: 0, y: 0, w: 640, h: 660 }
    edge: left
  - name: 555-breathing-led
    designators: [U2, C3, C5, C9, R5, R6, R7, R8, D1, Q1, Q2, LED2]
    region: { x: 740, y: 0, w: 820, h: 750 }
    edge: right
```

- `designators` 必须覆盖整板上所有器件，不能有未分配器件。
- `region` 是模块在参考板上的实际区域；AI 会校验器件/走线是否都在里面。
- `edge` 表示模块连接器朝向板边，USB-C 这类必须填 `left/right/top/bottom` 之一。

## AI 做什么

1. 导出参考工程快照，离线解析器件、焊盘、走线、过孔、覆铜。
2. 按 `designators` 切出每个模块的布局，生成模块包（module.yaml / layout.json / sch / bom）。
3. 校验：
   - 位号唯一、全部覆盖；
   - region 不重叠；
   - 器件/走线/过孔不越出 region；
   - 连接器落在指定板边；
   - 接口端口在 region 边界；
   - 板框包含所有 region。
4. 输出捕获报告：区域尺寸、模块本体 bbox、接口端口、越界项、重叠项、建议 gap。
5. 写入 `library/patterns/<name>/`：
   - `capture.yaml`（区域和边）
   - `modules/<module>/`（模块包）
   - `evidence/`（来源、哈希、检查结果）
   - `review.json`（人工复审）
6. 人工复审通过后，才允许作为可复用模板。

## 复刻

1. 读 `library/patterns/<name>/` 和新板 `board.yaml`；
2. 按 region 把模块布局平移重放到新板；
3. 连接同名接口网络；
4. 整板 validate；
5. 对比参考板和新板的器件相对坐标、区域尺寸、接口位置。

## 限制

- v0 只支持平移，不缩放、不旋转；
- 参考板里的覆铜按区域矩形近似，不复制原始多边形；
- 参考板如果是别人的开源工程，必须先确认许可证；不能把无许可证的布局放进公开库；
- 用户自绘的布局也要明确授权，否则只放本地 `work/reference/`，不入库。

## 需要用户提供

- 参考工程 UUID 或导出文件；
- `capture.yaml` 里的模块位号、region、edge；
- 许可证和是否允许入库；
- 人工复审结论。
