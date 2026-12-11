# 开发日志

## 2026-12-11 — unitH = 2 的 path_generate 补上短列收束

`unitW = 2`、`unitH = 2` 时，`path_generate` 原先停在第 3 行（下标 2），Term 类型 1，coupler 是列 8 的采样 3 和 4。原因是短列第一次走到最后一个采样点之后，`first_rows` 仍把这个下标抄到后面每一行。这些行没有新采样，却被当成 1 个点的整段做完全替换。旁边列在这一行有 4 个点，点数差是奇数，Apex 的 `int(|L-R|/2)` 丢掉一个点，接边就停住。

补丁在 `scripts/path-generate-finished-column.patch`，打在 SingaLab `knitting_item.py` 的副本上，不改柱的几何和 scale。短列只保留第一次到达末点的那一行，单点列仍保留第 1 行。后面的 `-1` 交给原来的尾端冗余：只有左前沿的顶端不低于本列末端时，才把末端抬高并延长一行。前沿更低时不再把 scale 改低，避免下一条的高端匹配排到低端匹配前面。

生成结果是 13 环、3184 面、12082 个顶点。面按 first_row 色带着色，边是 `#8c8c8c`、2 像素。行带仍在。

## 2026-12-11 — 第 0 列改用封闭网格高度，并画出 first_row 色带

排序后的第 0 条原先是左缝弧长 0 到 1。同一位置上，弧长 0.739 对应的封闭网格高度是 0.5845，和旁边柱的高度对不上。现在第 0 条的 scale 改成 `height_field_uncut.txt` 在左缝顶点上的值，折线不动。低端仍是 0，高端仍是 1，中间跟邻近柱的高度一致。例如缝上 0.414 旁边来源 116 是 0.424，缝上 0.748 旁边来源 13 是 0.755。

`unitW = 2`、`unitH = 2` 再跑 `extractRows`。分类阈值是 1·unitH = 2，极短列阈值是 0.5·unitH = 1，重采样间距是 2。118 条的类型是 FULL 18、SHORT_BEGIN 66、SHORT_END 10、SHORT_INNER 24。来源 116 因为高端离上缘在 1 和 2 之间，从 SHORT_INNER 变成 SHORT_END。没有列被收成质心。`first_rows_generate` 得到 14 行。`path_generate` 不读 unitH，它在第 3 行（下标 2）停住：Term 类型 1，没有进展，coupler 是列 8 的采样 3 和 4。没有写出针目面，也没有改连接规则。

行带画在 `?sheet=bunny-column-finish-order`，默认开着。实线 2736 条，短列记到 first_row 之前的虚线 114 条。颜色和开放边界那张表的色带相同，3 像素。左缝开关仍不藏第 0 条。

## 2026-12-11 — 用现有 extractRows 给排序后的 118 条列生成 stitchmesh

针目来自 SingaLab `dependence/func_knitting_deps/knitting_item.py` 的 `extractRows`。Bunny 在 `knittingMapGenerate_Auto` 里传的是 `unit_w=2, unit_h=1`，这次沿用这个值，没有改成列管道里的 unitH = 2。重采样间距是这条 unitH = 1。分类用 `StripePatternExtractor._classify_column_type_from_poly`：端点到下缘、上缘折线的距离 ≤ `1·unitH` = 1。scale 用列上已经赋好的值，第 0 条仍是左缝弧长 0 到 1。已认可的柱几何没有改。

118 条都进了生成。类型是 FULL 18、SHORT_BEGIN 66、SHORT_END 9、SHORT_INNER 25。短于 `0.5·unitH` 被收成质心的是 0 条。`path_generate` 给出 27 行、6574 个面。没有哪一条列没有落到针目面上。

预览仍是 `?sheet=bunny-column-finish-order`。针目开关默认关着，打开后边是 `#8c8c8c`、2 像素，柱线仍是 3 像素。左缝开关仍只藏红色切缝，不藏第 0 条。

## 2026-12-11 — 剪完之后，只把被剪的列再接一次

贴左右岸之后再做一次首尾连接。只有 `column-side-drop` 里被剪过的列可以接：来源 13、27、48、53–100、90、102–103、111–112、116，一共 18 段。没被剪的 109 条不参与，几何也不改。一段被剪列不能接到没被剪的列上。

距离放宽到 `2·unitH` = 4，严格小于。unitH = 2。高端接低端，互为最近只在这些可接的端点里算。表面距离仍是切开网格上的测地线，缝上的点留在自己那一岸。桥是收尾连接原来的测地线桥，不把剪掉的采样点放回去。底缘起点和顶缘终点不参与，接完高度要单调。

127 段接上 10 对，拒绝 0，剩下 117 段。10 对都是同一条被剪列上、隔着剪口的相邻段：

- 来源 13：段 0→1 表面距离 1.6577，段 1→2 是 2.1498。三节接回一条。
- 来源 48：段 0→1 是 0.5372，段 1→2 是 0.3221。三节接回一条。
- 来源 116：六段剪口都接上，表面距离 1.9444、1.5924、2.4304、0.4611、1.5529、1.2778。七节接回一条。

没有相邻段因为距离或不是互为最近而留下。只被剪短、没有切成多段的 27、53–100、90、102–103，两端在 4 以内没有可接对象。111–112 的低端离 116 段 0 的高端 3.1462，但 116 段 0 和自己的下一段互为最近（1.9444），所以 111–112 不接上去。

这 10 条桥的采样都进了离左右缝 `0.8·unitW` = 1.6 的范围，最近距离从 1.0345 到 1.5544。桥穿过的就是剪掉的那一带。

排序仍把左缝当作第 0 条。117 段加上左缝是 118 条，序号 0 到 117。来源 116 是第 1 条。预览 `?sheet=bunny-column-finish-order`。

## 2026-12-11 — 缝上的端点留在本侧，贴岸只剪 0.8·unitW

`scripts/surface_geodesic.py` 的 `locate()` 原先只在候选面和最近面相差不超过 `1e-8` 时才参考 `near_face`。左右缝是重合的两份顶点，低编号一侧是 2090–2133、2010、1021、1979、751，高编号一侧是 2134–2181。缝上的端点离对面那份面常常只近 `4e-7`，就被放到对面，表面距离变成跨缝的短路。

现在只要点仍在网格上（`1e-5` 以内），并且候选面和上一个点的面共用顶点，就留在这一侧。列的定位从没有歧义的内侧样本往两端走，缝上的端点跟着这条列自己的面。没有另加「连接线不准跨缝」的事后规则。表面距离自己会拒绝跨缝的三对。

来源 90 的高端留在面 6689，到 112 低端的表面距离是 116.8227，不连接。来源 53 的低端留在面 10090，96→53 是 121.0200，不连接。来源 96 的低端留在面 9413，108→96 是 128.8368，不连接。102→103 两端都在高编号一侧，距离 0.1887，接上。105→64 不在缝上，距离 1.5496，接上。90 和 112 不再互为最近之后，同侧的 53→100（1.9273）和 111→112（1.2272）接上。125 条接完 121，退让 15，退让删 0，贴近删 0，收尾后 121。

贴左右岸不再整条删除。离左缝或右缝小于 `0.8·unitW` = 1.6 的部分剪掉，剪开点是距离恰好 1.6 的插值，再投回网格，scale 在同一个参数上插值。中间靠近缝、两端都远的，两段都留下。没有另加长度门槛。剪光的是来源 96、106、108、124。剪过仍留下的是 13（右，7.2002，分成 3 段）、27（右，20.5576）、48（左，0.8636，分成 3 段）、53–100（左，4.2892）、90（右，3.6364）、102–103（左，2.6114）、111–112（左，4.8629）、116（左，10.8771，分成 7 段）。121 条变成 127 段。

平滑和高度赋值都不删，121 条都单调。高度场仍是 `height_field_uncut.txt`。排序后加上左缝第 0 条，一共 128 条，序号 0 到 127。来源 90 单独是序号 127，没有和 112 接成一条。预览 `?sheet=bunny-column-finish-order`。品红虚线是剪掉的部分，可以单独关。左缝开关仍不藏第 0 条。

## 2026-12-11 — 收尾改成 1.5·unitH，再平滑、赋高度、去贴岸、排序

新表 `?sheet=bunny-column-finish-order`。读 `experiments/bunny-height-cylinder-split/column-order/`。预览不再连接、平滑、赋值或排序。切开、条纹、各桶优化、跨桶连接都没改。收尾输出按新的连接距离重跑了，其它阶段的已有输入没改。

收尾连接的表面距离上限从 `0.5·unitH`（1.0）改成 `1.5·unitH`（3.0），严格小于。unitH = 2。互为最近、底缘起点和顶缘终点不参与、接完高度要单调、端点退让到 `0.5·unitW`、贴近超过自身弧长 1/5 就删，这些没改。125 条里接上 5 对，没有拒绝。原来的两对还在：来源 90→112，表面距离 0.3946；来源 102→103，表面距离 0.1887。新接上的是来源 96→53，表面距离 1.0974；来源 105→64，表面距离 1.5496；来源 108→96，表面距离 1.7391。108、96、53 接成一条链。接完 120 条。端点退让仍是 15 个。退让删 1，贴近删 0。留下 119 条。`?sheet=bunny-column-finish` 改读这组新结果。

整体平滑对这 119 条各做一次，不重做跨桶相位对齐。三遍三点拉普拉斯，端点钉在收尾结果上，离 `cut_iteration_0` 条纹奇异点 1.5 以内的采样用 0.85，其余用 0.35，和 `scripts/build-optimized-columns.py` 一样。拉普拉斯是弦，会离开表面，所以每一遍都投回 root mesh：优先用上一采样所在面的两圈邻域，避免开缝两侧贴在一起时跳过去。写出的点在网格上。高度用未切开网格的高度场检查，突出度 0.02。119 条原来就单调，平滑后仍单调，没有一条需要把步长缩回去。采样移动中位数 0.1349，九成 0.3766，最大 1.0828。这一步不删柱。

scale 用 `experiments/bunny-exp-open-boundary-stripes/height_field_uncut.txt`。这是封闭（未切开）网格的 mean-value 调和高度，按切开网格的顶点顺序写的，和收尾桥接用的是同一个文件。采样也和收尾桥接一样：沿折线用上一面当作 near_face 做 `SurfaceMesh.locate`，再按重心坐标插值。119 条全部单调。采样到网格的最大距离 7.0e-7。左缝还没插进来。

贴左右岸跟 `scripts/order-left-swallow.py`：到左岸或右岸的测地距离小于 `0.5·unitW` = 1 的弧长占到一半或以上，整条删除。删了 3 条。来源 106，贴左和贴右弧长都是 1，最近距离都是 0.638。来源 108、96、53 这条刚接上的链，贴右弧长 0.912。来源 124，贴右弧长 1，最近右岸 0.0075。留下 116 条。

排序仍是绝对带宽吞噬，`T+0.8·unitW`。左缝是第 0 条，49 个点，scale 是沿缝弧长 0 到 1，低端在下缘、高端在上缘，不是网格高度。其余从 1 编到 116。104 轮。第一轮 T = 2.416，批大小 1，来源 116，序号 1。最后一条是来源 90、112，序号 116。加上左缝一共 117 条。

预览里柱按序号从蓝染到琥珀，3 像素，并标出序号。第 0 条和左缝几何重合，但是两条线。左缝开关只藏红色切缝 `#ff2d3a`，不藏第 0 条。右缝是另一条开关。网格可以单独关。针目默认关，打开后三角边仍是 `#8c8c8c`、2 像素。网格不旋转。

## 2026-12-11 — 跨桶柱的收尾

新表 `?sheet=bunny-column-finish`。读 `experiments/bunny-height-cylinder-split/column-finish/`，预览不再连接、退让或删除。切开、条纹、各桶优化和跨桶连接的结果都没改。

输入是跨桶连接平滑后的链。125 条里有 2 对接上，15 个端点沿自身退让，1 条因为退到头仍贴着别的柱而被删掉，贴近超过自身长度 1/5 的是 0 条。剩下 122 条。底缘上的起点和顶缘上的终点不参与收尾连接，也不退让。删掉的柱是粉色虚线。网格不旋转。

## 2026-12-11 — 跨高度桶柱连接的预览

新表 `?sheet=bunny-cross-bucket-columns`。读 `experiments/bunny-height-cylinder-split/cross-bucket-columns/` 里已经接好的链，预览不再配对，也不改切开、条纹或各桶自己的优化。

五块桶网格和四条切割曲线跟 `?sheet=bunny-height-cylinder-split` 用同一套文件。跨过至少一刀的 94 条链各用一种颜色，颜色在刀口两边是同一条。31 条单桶柱是同一条 3 像素虚线。四条切割曲线仍是屏幕空间粗线，并标出高度。默认画 `smoothed/C0`–`C4.obj`，可以改回各桶原来的等值线。第 0 列仍是柱，左缝仍是切割曲线的起点，预览不把它们并成一条。网格不旋转。

## 2026-12-10 — 按最低极点高度切开的圆筒预览

新表 `?sheet=bunny-height-cylinder-split`。当 strip pattern 等值线在未切开网格高度场上不单调时，在所有不单调等值线的内部极点里取高度最小的那个，沿这个高度把曲面切成两个圆筒，每块重跑同一套四边界 strip pattern。还有不单调就继续切，直到每块都没有不单调等值线。

这一张只读已经算好的文件，预览不再切割，也不再重算条纹。`?sheet=bunny-exp-open-boundary-stripes` 的按钮和几何没有改。

4 刀，切割高度 0.256165、0.295924、0.358598、0.638963。每刀的高度等值线是 1 条开弧，左缝到右缝，分成 2 块。最终 5 块，重跑 strip 后掉头都是 0。C0 高度 [0.000, 0.256]，等值线 109。C1 [0.256, 0.296]，86。C2 [0.296, 0.359]，79。C3 [0.359, 0.639]，77。C4 [0.639, 1.000]，50。第四刀的极点是 unclear，突出度 0.28，图例里照样写出来。

五块圆筒用五种颜色画在同一只 bunny 上，默认都显示。四条切割曲线是屏幕空间的粗线，并标出 0.256、0.296、0.359、0.639。每块重新生成的等值线是 WebGL 线条，不是粗管。每块、切割曲线、等值线各有开关。网格不旋转，镜头和四边界条纹表一样从切缝方向看，Y 朝上。

## 2026-12-10 — 四边界条纹表改用未切开网格高度场

`?sheet=bunny-exp-open-boundary-stripes` 的等值线、顺序、高度、掉头改读未切开网格的高度场。等值线和顺序用 `optimized_columns_uncut_height.txt` / `.json`（SHA256 `6b3ca291da2e30ac9493ea11d97b8e9558cbf5433741fddba80331d1f7940a07`、`55be5e85ef886f33d2fead907f2a3f17d666f0fcd30e4cd16ac0577847d74ada`）。列序号 `indexColumn` 跟切开版相同，132 段里有 24 段顶点数不同。高度用 `height_field_uncut.txt`（SHA256 `6694e0d365a09a2fb771bb1f1a33573e5850c841a9c46ffc77e7c63e74d7d73b`），5228 个值，映射回切开网格的顶点。

掉头按 `src/stripe-turns.js` 的突出度 0.02，沿原来的 110 条等值线重算。高度和弧长来自 `isolines_uncut_height.json`，奇异标记仍用原来的样本。等值线几何没换。结果仍是 23 个：干净 22，不清楚 1。不清楚那个还在等值线 46 的第 44 个样本。另外 14 个干净掉头沿同一条等值线挪了样本，9 个位置没变。

「切开网格的高度单调段」和「切开网格高度的 first_row」从这张表拿掉，不再加载。未切开网格的高度单调段、封闭网格高度的 first_row 还在。第零列改用封闭高度的 first_row 仍默认开着，色带虚线没改。左缝开关仍只藏左缝，第 0 列仍跟列顺序滑杆。

针目仍是 `open_boundary_stripes_KnittingStitches.obj`，6435 个面，SHA256 `fa0664b35761aab06a897b0bbff0876f9128fe203ae9a7f3edf65b07d2bc6768`。仓库里没有把 first_rows 收成针目面的算法，附件也没有面。边仍是 `#8c8c8c`、2 像素。stitchmesh 双滑块还在。`unitW=0.2` 那张表和其它样品没改。

## 2026-12-10 — 条纹预览可以按 stitchmesh 区间看针目

`?sheet=bunny-exp-open-boundary-stripes` 在列顺序滑杆下面加了 stitchmesh 双滑块，样式跟现有的双柄轨道一样。区间按 `open_boundary_stripes_KnittingStitches.obj` 的生成顺序（OBJ 面顺序）计，半开 `[start, end)`。6435 个面。默认两端在全范围，读数是 `0–6435 / 6435`。针目开关仍默认关着。拖动双滑块时如果针目关着，会把它打开。

面和灰色边用同一个区间裁。边仍是 `#8c8c8c`、2 像素。第零列、左缝、虚线 first_row 前缀、切开和封闭高度的 first_row，以及针目几何本身都没改。其它样品的滑块也没改。

## 2026-12-09 — 第零列的灰色前缀改成色带虚线

`?sheet=bunny-exp-open-boundary-stripes` 的「第零列改用封闭高度的 first_row」不再把 first_row 命中之前的前缀涂成灰色。同一个开关同时画实线和虚线，默认开着。

实线是 `resample_cols_by_first_row_col0_solid.obj`。几何和颜色跟 `resample_cols_by_first_row_col0_closed_scale.obj` 里非灰色的边相同，去掉 146 条灰色边，剩 5594 条。SHA256 `185c899baf6bb9da1f5bc84ce037f5372b440c738df7c6b1a7fec3910df76e17`。

原先的灰色前缀是 `resample_cols_by_first_row_col0_gray_dashed.obj`，149 条。颜色是它们所属的 first_row 色带，跨过色带边界的边已经切开。线是虚线，不是另一种色相。SHA256 `19dce8877f6e29b39f9e585879ac92df1c454dac0c9d4a5ba71f6a54a2a9c181`。阈值和每列色带记在 `meta.json`。

虚线仍是 3 像素，深度偏移跟实线一样，绘制顺序略高。dash 0.35、gap 0.25，单位是世界空间弧长。切开网格和封闭网格那两层 first_row 仍可以带灰色，方便对比。针目边仍是 `#8c8c8c`、2 像素。左缝和第 0 列的开关关系没改。带灰色前缀的旧 OBJ 还在目录里，这一层不再加载它。

## 2026-12-09 — 第零列可以改用封闭高度的 first_row

`?sheet=bunny-exp-open-boundary-stripes` 在原来的 first_row 开关旁边加了「第零列改用封闭高度的 first_row」。它画 `resample_cols_by_first_row_col0_closed_scale.obj`。几何和 `l` 连线跟 `resample_cols_by_first_row_uncut_height.obj` 相同，只换了左缝第 0 列前 56 条边里的颜色。文件没有重写、也没有改色。SHA256 `17ad1eebb16f4489c2af5be5051e1685be8c37c13ff409e9df5facb931399d59`。

这一层和「封闭网格高度的 first_row」用同一条 3 像素线、同一个 polygon offset。默认开着这一层，「封闭网格高度的 first_row」改成默认关着，两层彩色列不会叠在一起。「切开网格高度的 first_row」和两套高度单调段仍默认关着。针目边仍是灰色 `#8c8c8c`、2 像素。原来的 OBJ 都没换。

## 2026-12-09 — 切开高度和封闭网格高度的 first_row 可以分开看

`?sheet=bunny-exp-open-boundary-stripes` 的 first_row 重采样列变成两个独立开关，放在针目旁边，样式跟那一对高度单调段一样：各管各的。

「切开网格高度的 first_row」仍画 `resample_cols_by_first_row.obj`。这是切开网格高度场上的 first_row 着色，没有重写、也没有改色。SHA256 仍是 `ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9`。开关仍默认关着。

「封闭网格高度的 first_row」画新文件 `resample_cols_by_first_row_uncut_height.obj`。颜色是封闭网格（未切开）高度场上的 first_row。顶点色按 OBJ 里的 `r g b` 原样画，不收成原来的 24 色。多出来的两段是 row 24→25 和 25→26。SHA256 `38860e74afb6d95627cae84b55cc86f66dad8b8b1df64de2ab64dd4546f1351a`。这一层默认开着，所以打开这张表先看到封闭网格的结果，不会两层彩色列叠在一起。

两条都是原来的 3 像素屏幕空间线，深度偏移也一样。关掉其中一层，另一层还在。110 条等值线、左缝和第 0 列、针目边的灰色 `#8c8c8c` 和 2 像素都没改。

两套高度单调段的开关、颜色和 2.5 像素线宽都还在，文件也没换。它们的深度比 first_row 更靠前，默认开着会用青 `#2ee6ff` 和品红盖住彩色列。所以这两个开关改成默认关着。打开这张表先看到封闭网格高度的 first_row。需要对比时再打开。

## 2026-12-09 — 切开高度和未切开高度的单调段可以叠着看

`?sheet=bunny-exp-open-boundary-stripes` 加了两个开关，默认都开着。

「切开网格的高度单调段」画原来的 `monotone_segments.txt`。高度是在已经切开的网格上解的，再切成 133 段。SHA256 `c2938a8ab8eb971d3cdd685df75a0dd90f8298f02df57733858aed22535e0993`。这个文件没有改。

「未切开网格的高度单调段」画新的 `monotone_segments_uncut_height.txt`。还是那 110 条条纹等值线的几何，单调切开用的高度来自未切开网格（48 对左右缝重合顶点焊上之后再解高度）。预览不再焊网格，也不改这条折线。同样 133 段。SHA256 `0830cacb3956524588220f7f6af71b6af33c3856079fe95c39c58307abac519f`。

两条都是屏幕空间的线，大约 2.5 像素。切开的是品红 `#ff2bd6`，未切开的是青 `#2ee6ff`。叠在一起时重合的地方盖住；14 条转弯来源线上缺口挪过的地方会露出另一种颜色。关掉其中一层，另一层还在。

「等值线」按钮仍读 `cut_iteration_0_isolines.txt`，那是切开前的 110 条，几何和开关都没改。左缝仍只藏红色切缝，序号 0 仍跟列顺序滑杆。针目边仍是主线上的灰色 `#8c8c8c`、2 像素，裁剪空间深度前移 `0.0012`。`resample_cols_by_first_row.obj` 没换，SHA256 `ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9`。

## 2026-12-09 — 针目边改成 2 像素

`?sheet=bunny-exp-open-boundary-stripes` 的针目三角面片边仍是灰色 `#8c8c8c` 的屏幕空间线。线宽从 3 像素改成 2 像素。深度前移、针目面的 polygon offset、resample 列的 3 像素线宽和颜色都没改。针目开关仍默认关着。

## 2026-12-09 — 针目边改成 3 像素灰色粗线

`?sheet=bunny-exp-open-boundary-stripes` 的针目三角面片边不再用 WebGL 的 1 像素线。改成屏幕空间线条，线宽 3 像素，颜色仍是 `#8c8c8c`，不跟面的顶点色。线宽按画布尺寸换算，窗口变化时更新。针目开关仍默认关着。

只把线加粗、再给 `LineSegments2` 一个更负的 polygon offset，在默认三维镜头里还是看不到边。针目面原来的 `polygonOffsetFactor -1` 会跟着深度斜率把陡的面推到镜头前，线自己的 offset 跟的是线 quad 的斜率，盖不住。面的 factor 改成 0，只留 units，避免陡坡把边吞掉。边在裁剪空间把 z 往前挪 `0.0012`，深度测试仍开着，壳背面的边不会透到正面。resample 列的画法和颜色没改，`resample_cols_by_first_row.obj` 仍是 SHA256 `ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9`。左缝开关仍只藏红色切缝，第 0 列仍跟列顺序滑杆。

## 2026-12-09 — 重采样列改成线条，针目边画成灰色

`?sheet=bunny-exp-open-boundary-stripes` 的「resample列·按first_row分段」不再铺宽扁带子。还是 1:19 那次切开的 `resample_cols_by_first_row.obj`（SHA256 `ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9`），只画屏幕空间线条，比等值线的 1 像素略粗。颜色分段没变：同一 first_row 行带同色，灰色仍是该列第一次记到 first_row 之前的一段。开关仍默认关着。

同一张表的针目三角面片边用灰色 `#8c8c8c`。面的填充仍是 OBJ 顶点色。边不跟顶点色走，否则和面同色，看不出边。针目开关仍默认关着。左缝开关仍只藏红色切缝，第 0 列仍跟列顺序滑杆。

## 2026-12-09 — 重采样列按 first_row 分段上色

`?sheet=bunny-exp-open-boundary-stripes` 增加开关「resample列·按first_row分段」，默认关着，放在左缝、右缝和针目旁边。打开只显示这一层：`resample_cols_by_first_row.obj` 的 `l` 段，两端顶点带着各自的颜色。灰色 `(0.55, 0.55, 0.55)` 是该列第一次记到 first_row 之前的一段。另外 24 种颜色是 row 0→1 到 row 23→24，同一行带在每条列上用同一种颜色。这是 1:19（Asia/Shanghai）那次切开，不是失败的 `_hh` 调和重采样。130 条列，5733 条边，灰色边 133。SHA256 `ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9`。

左缝开关仍然只藏红色切缝。序号 0 仍跟列顺序滑杆走，不跟这条重采样层走，也不跟左缝走。针目网格没有改。

## 2026-12-08 — 第 0 列和左缝分开画

`?sheet=bunny-exp-open-boundary-stripes` 里，序号 0 是列数据里的一条柱，左缝是 `cut_iteration_0_seams.json` 的红色叠线。两条线可以落在同一条折线上，但开关各管各的。列顺序滑杆管第 0 列，包括标号和顺序色。左缝按钮只藏那条缝，不藏第 0 列。

同一张表加了针目开关，默认关着。网格是公司电脑抽出的 `open_boundary_stripes_KnittingStitches.obj`，6435 个面，SHA256 `fa0664b35761aab06a897b0bbff0876f9128fe203ae9a7f3edf65b07d2bc6768`。打开之后铺在底模上，不跟列顺序或左右缝绑在一起。

## 2026-12-08 — 左缝写入列数据，成为序号 0

`?sheet=bunny-exp-open-boundary-stripes` 的左缝不再只记在 `order.column0` 里。`optimized_columns.txt` 最前面加了左缝折线，`segments[0]` 是 `type: LEFT`、`indexColumn: 0`、`sources: []`、49 个点。`h` 沿弧长从 0 到 1，低端在下缘、高端在上缘。原来的 1–129 和两条贴缝删除都没改编号。前端如果已经读到序号 0，就不再另外插一条左缝。

## 2026-12-08 — 绝对带宽改成 T+0.8·unitW

`?sheet=bunny-exp-open-boundary-stripes` 的贴缝规则没改：弧长占比达到一半才删。仍是来源 4 和 109，剩下 129 条。序号 0 仍是左缝。

批次门槛从 `T+unitW` 改成 `T+0.8·unitW`。`unitW = 2`，所以带宽增量是 1.6。共 114 轮，129 条都有序号，没有没排上的。第一轮 `T = 5.507`，批大小仍是 2（来源 29、来源 6）。

旧门槛 `T+2` 时，第 14 轮 `T = 3.298`，来源 69 以 `d∞ = 5.240` 挤进，来源 25 的 FULL 被挡到下一轮，序号曾是 26 和 27。新门槛 `T+1.6` 下它们仍分两轮，而且 FULL 在前：来源 25 是序号 26（第 19 轮，`d∞ = 3.048`），来源 69 是序号 29（第 20 轮，`d∞ = 2.961`）。

## 2026-12-08 — 贴缝改按弧长一半再删

`?sheet=bunny-exp-open-boundary-stripes` 的 131 条平滑柱没有重抽。序号 0 仍是左缝。贴缝不再看最近点。沿折线算弧长，到左岸或右岸的测地距离小于 `0.5·unitW = 1` 的那一段如果占到一半或以上，整条才删。只是端点蹭一下、其余都更远的柱留下。来源 6 是 FULL，最近点到左缝 0.987，贴左弧长只占 0.0009，所以留着，序号 2。

删了 2 条：来源 4（SHORT_INNER，贴右弧长 0.882，d_right 0.168）、来源 109（SHORT_BEGIN，贴左和贴右弧长都是 1，d_left 和 d_right 都是 0.364）。剩下 129 条。

剩下的按绝对带宽批次重排。第一轮 `T = 5.507`，批大小 2：来源 29（SHORT_BEGIN，序号 1，`d∞ = 5.507`）和来源 6（FULL，序号 2，`d∞ = 6.639`）。共 80 轮，129 条都有序号，没有没排上的。最后一条是来源 37，FULL，序号 129。

## 2026-12-08 — 去掉贴左右缝的柱，再按绝对带宽排

`?sheet=bunny-exp-open-boundary-stripes` 的 131 条平滑柱没有重抽。序号 0 仍是左缝。每条平滑柱量到左岸、右岸的最近测地距离。小于 `0.5·unitW = 1` 的整条拿掉，不编号，也不画。删了 3 条：来源 4（SHORT_INNER，到右缝 0.168）、来源 6（FULL，到左缝 0.987）、来源 109（SHORT_BEGIN，到左缝和右缝都是 0.364）。剩下 128 条。

剩下的仍从左岸顶点出发，按绝对带宽批次排。第一轮 `T = 5.507`，批大小 1，是来源 29（SHORT_BEGIN，序号 1，`d∞ = 5.507`）。接着是来源 56（FULL，序号 2）和来源 107（SHORT_BEGIN，序号 3）。共 80 轮，128 条都有序号，没有没排上的。最后一条是来源 37，FULL，序号 128。右缝仍只是开关线。类型颜色、滑杆、左右细缝开关都还在。

## 2026-12-08 — 列顺序改成绝对带宽批次，序号 0 是左缝

`?sheet=bunny-exp-open-boundary-stripes` 的 131 条平滑柱没有重抽。序号 0 是左缝折线本身，类型 LEFT。右缝仍只是开关线，不进序号。平滑柱不再删，来源 29 留在表里。

源从左岸顶点出发。开口 0.5 以内、一端左岸一端右岸的步掐掉。对每条还没吞的柱，`d∞` 是柱上采样点到当前源的最大测地距离。`T` 是这些 `d∞` 的最小值。一批吞下所有 `d∞ ≤ T + unitW` 的柱，`unitW = 2`。批内按 `d∞` 从小到大编号，采样点并进源，再算下一轮。这些柱的序号从 1 连续编到 131。

共 81 轮，131 条平滑柱都有序号，没有没排上的。第一轮 `T = 0.759`，批大小 1：来源 109，SHORT_BEGIN，序号 1，`d∞ = 0.759`。接着是来源 29（SHORT_BEGIN，序号 2，`d∞ = 5.507`）和来源 6（FULL，序号 3，`d∞ = 6.639`）。最后一条是来源 4，SHORT_INNER，序号 131，`d∞ = 4.703`。滑杆从 0 拉起时先看到左缝。类型颜色、左右细缝开关都还在。

## 2026-12-08 — 列顺序只从左岸往前，切缝改成细线

左右切缝在三维里重合。先前把离左缝折线很近的点都当成左岸源，右岸也被标成距离 0，滑杆一拖两边一起长。现在测地距离只从左岸顶点出发。开口 0.5 以内、一端在左岸一端在右岸的步全部拿掉，包括底角那条长 3.1 的桥。来源 4 和 109 是右岸上的短柱，不再被当成左缝前面的柱删掉。只删来源 29。剩下 130 条。序号 0 仍是来源 6 的满列。前 12 条 φ 最大 0.240，到右缝的距离都大于 56。最后一条是来源 4，φ 0.997，贴着右岸。折线没有重抽。

左缝和右缝的高亮从宽条改成和柱线一样的细线。左缝 `#ff2d3a`，右缝 `#3ec6ff`。两个开关都还在，默认开着。

## 2026-12-08 — 列顺序滑杆拉成一整行

`?sheet=bunny-exp-open-boundary-stripes` 的列顺序滑杆从按钮间隙里拿出来，单独占顶栏下面一整行，轨道跟着画面宽度伸长。两端有 −1 和 +1，当前值仍写在右边。默认还是全部。排序本身没有改。

## 2026-12-08 — 现有柱按左缝吞噬排顺序

`?sheet=bunny-exp-open-boundary-stripes` 的 131 条平滑柱没有重抽。宽度场 φ 是正 mean-value 调和：左缝 0，右缝 1，上下缘不钉。离左缝最近的满列是来源 6。它左边有 3 条短柱（来源 4、29、109）被删掉，不并进别的柱。剩下 128 条按到左缝的测地壳前进，每步 `unitW = 2`，再用 φ 的门槛 X 决定整段收下还是只收 φ 较小的一段。序号 0 是那条满列，最后是 127，没有没排上的。顶栏「顺序」把柱从蓝染到琥珀，并标出 `index_column`。列顺序滑杆默认停在全部，往左拖只留下序号不大于当前值的柱。左缝和右缝各有一个开关，默认都开着。类型颜色还在。高度和底模开关没动。

## 2026-12-08 — 优化后的柱按满列和三种短列着色

`?sheet=bunny-exp-open-boundary-stripes` 现有的 131 条平滑柱按端点贴边分类，折线本身没有重切、也没有再平滑。低端只量到下缘、高端只量到上缘，用的是网格测地距离（边长细分到 0.15 的 Dijkstra，再在端点所在的面上直连）。`0.5·unitH = 1`。没有用外张角。两端都贴住是 FULL 13，只贴下缘是 SHORT_BEGIN 73，只贴上缘是 SHORT_END 14，两端都不贴是 SHORT_INNER 31。颜色是 FULL `#FFE14A`，SHORT_BEGIN `#2BD47A`，SHORT_END `#FF5C8A`，SHORT_INNER `#6C8CFF`。高度开关和底模开关还在。

## 2026-12-08 — 实验条纹表可以关掉底模

`?sheet=bunny-exp-open-boundary-stripes` 的高度开关旁边加了底模开关。默认开着，灰模还在。关掉只藏底模，等值线、高度场、切缝和掉头标记都留着。底模的点仍然用圆球，不是方块。

## 2026-12-08 — 删掉贴邻柱，再抹平奇异点附近的波折

`?sheet=bunny-exp-open-boundary-stripes` 里，整条都贴着邻柱、端点收到 `0.5·unitH` 也拉不开的柱整条删掉。这一次删的是来源等值线 84，剩下 131 条。笔画颜色不再有贴邻：首尾相接 1（`#3DDCFF`），贴缘 4（`#3DDC97`），拉开 17（`#FFB020`），未改 109（`#9AA6B2`）。

删完之后做三轮三点拉普拉斯平滑。端点钉死，所以贴缘和拉开的位置不动。离条纹奇异点 1.5 以内的样本用 0.85 靠向两侧平均，其余用 0.35。中位移动 0.14，九成在 0.39 以内，最长的一处折线被拉回 1.08。柱长几乎没缩。高度序列没有改，突出度 0.02 的反向没有回来。

## 2026-12-08 — 单调柱按优化类型着色

`?sheet=bunny-exp-open-boundary-stripes` 的 132 条优化后单调柱按类型上色。同一条若有多种标记，笔画颜色按贴邻、首尾相接、贴缘、拉开、未改取一种。贴缘的靠近阈值改成 `1·unitH`（2）。候选点落到上下缘之后，若离左右切缝不到 `0.5·unitW`（1），这条端点不贴缘。下缘因此跳过 1，上缘跳过 1。实际贴上的是下缘 3、上缘 1。首尾相接仍是 1（等值线 36 接到 108）。拉开到 `0.5·unitH` 的端点有 21 个；其中两条柱同时又贴了缘，笔画算贴缘，所以拉开这个颜色是 17 条。来源 84 整条贴着邻柱，单独用贴邻色，没有削掉。未改 109。未分类 0。高度开关还在。

颜色：贴邻 `#FF4FD8`，首尾相接 `#3DDCFF`，贴缘 `#3DDC97`，拉开 `#FFB020`，未改 `#9AA6B2`。

## 2026-12-08 — 单调柱端点优化

`?sheet=bunny-exp-open-boundary-stripes` 在切开后的 133 条单调柱上做端点优化。`unitH = 2`，就是这张条纹的间距。顺序是：先沿调和高度把每条柱排成下端到上端（这 133 条本来就是，所以反转 0）；再把一条柱的高端和另一条柱的低端接成同一条更长的柱。相接要同时满足：两端点距离 ≤ `0.5·unitH`（1），两边的走向和缺口的余弦都 ≥ 0.9，接过去之后高度不下降，整条仍然单调。这是首尾相接，不是并排。符合的只有来源等值线 36 和 108，缺口 0.652，接成 1 条。然后低端只看下缘、高端只看上缘，距离小于 1 就伸到那条边上最近的点：下缘 1、上缘 1。最后端点离别的柱小于 1 时，沿自己的柱收回，直到距离等于 1。收回了 19 个端点，都收到了。来源 84 整条都贴着邻柱，收回到尽头也到不了 1，所以没有把它削掉。丢掉 0。结果 132 条全部单调，未分类 0。高度开关还在。官方 Bunny 没有改。

## 2026-12-08 — 单调段的切口沿高度收回 0.4·unitH

`?sheet=bunny-exp-open-boundary-stripes` 的切开规则写死了。转弯（一个突出度 ≥ 0.02 的极值）切一刀，变成两段。将近成环（没有几何闭合，但有两个极值）两个都切，变成三段，不能只切一刀。成环先在全局最低高度打开（弧长相同就取先遇到的点），再把打开后路径上剩下的每个极值都切开。这张表目前是转弯 23、将近成环 0、成环 0，所以实际切了 23 刀，打开 0 个环。切出来的新端点再沿折线收回 `0.4·unitH`。这里 `unitH = 2`，和这张条纹的间距一样，收回 0.8，按折线逐点的长度走。这张表记录的弧长 `s` 就是这个长度，不是网格的 Y。原来就开着的端点不缩短。收回后没有段短到要丢掉。133 段全部单调，未分类 0。高度开关还在。官方 Bunny 没有改。

## 2026-12-08 — 等值线切成高度单调段

`?sheet=bunny-exp-open-boundary-stripes` 现在画出切开后的单调段。切开前 110 条：单调 87，转弯 23，成环 0，将近成环 0。成环打开 0。23 个突出度不低于 0.02 的极值各切一刀，得到 133 段，丢掉 0。未分类 0。每一段再查都没有突出度不低于 0.02 的高度反向，所以单调集合和仍会反向的集合没有交集。高度开关还在，默认关着。没有做满列短列标记，也没有做左缝排序。官方 Bunny 没有改。

## 2026-12-08 — 实验表标出高度场和四类等值线

`?sheet=bunny-exp-open-boundary-stripes` 打开后默认看四色等值线。高度场是 `cut_iteration_0` 上的 mean-value 调和场：下缘 Dirichlet 0，上缘 1，左右切缝不钉死。顶栏「高度」默认关着，打开后网格按这个场着色，等值线仍留在上面。110 条等值线按突出度 0.02 分类：单调 87，转弯 23，成环 0，将近成环 0。成环只认端点几何重合或参数闭合，不把两端高度相同当成环。将近成环是没有闭合、但有两个突出度极值。没有再切开，也没有做左缝排序。官方 Bunny 没有改。

## 2026-12-08 — unitW=2 條紋段按左縫吞噬排序

新表 `?sheet=bunny-exp-stripe-column-order` 把已經掛上的 166 段（滿列 12、短列 154）排成 `parseExtractColumns` 能讀的列包。沒有重跑 `extractColumns`，沒有重切 `cut_iteration_0`，也沒有把下架的吞噬實驗加回選單。166 段在記錄裡都是 `monotone=true`、`remainingTurns` 為空；沿保留採樣再查高度，最大回撤是 0.0089，低於掉頭門檻 0.02，所以沒有再切開。折線改成高度從低到高。類型仍由端點標籤決定：兩端是下緣和上緣就是 FULL，下緣起、不到上緣是 SHORT_BEGIN，上緣止、不從下緣起是 SHORT_END，其餘是 SHORT_INNER。排序從兩端都標成左縫的 L84 開始，每次吞離目前前緣最近的一段；兩端都落在開口 0.5 以內、而且距離小於 1 的一步先不走，免得從左縫直接跳到重合的右縫。這樣走完後，右縫上的 L4 是最後一列，中間只在沒有別的段時退過一次開口。官方 Bunny 和 `unitW=0.2` 沒有改。

## 2026-12-03 — Dense Thin Cylinder 接上 Bunny 的起針和收尾

官方 Dense Thin（`?sheet=dense-thin-cylinder`）只換開頭和收尾。開頭 34 行的針格仍是幅寬 24、針 0 在第 3 欄的起針；功能行改成 Kelvin 校正的那一套，和官方 Bunny 相同，不隨幅寬拉長。開頭 1 和開頭 2 的 L_ind 20 是 6，開頭 17 的 L_ind 9 空著，開頭 18 的 L_ind 9 是 1。收尾用同一套公式接在現有主體最後一行後面：工作針寬 W=24，part 1 循環 `W // 2` = 12（126 行），part 2 循環 `(W - 2) // 2` = 11（147 行，含 23 行引出和最上四行無軌）。無軌行是空的功能行物件，不是 null。part 1 的 Excel 第 5–8 行沒有加。主體裡的移針、吊目、紗嘴 16，以及 Decrease、Bunny、其他官方圓筒，都沒有改。行數從 435 變成 708。

## 2026-12-03 — Decrease Cylinder 接上 Bunny 的起針和收尾

官方 Decrease（`?sheet=decrease-cylinder`）只換開頭和收尾。開頭 34 行的針格仍是幅寬 12、針 0 在第 3 欄的起針；功能行改成 Kelvin 校正的那一套，和官方 Bunny 相同，不隨幅寬拉長。開頭 1 和開頭 2 的 L_ind 20 是 6，開頭 17 的 L_ind 9 空著，開頭 18 的 L_ind 9 是 1。收尾用同一套公式接在現有主體最後一行後面：工作針寬 W=12，part 1 循環 `W // 2` = 6（66 行），part 2 循環 `(W - 2) // 2` = 5（87 行，含 23 行引出和最上四行無軌）。無軌行是空的功能行物件，不是 null。part 1 的 Excel 第 5–8 行沒有加。主體裡的移針、吊目、紗嘴 16，以及 Bunny、其他官方圓筒，都沒有改。行數從 99 變成 252。

## 2026-12-02 — 短行折返的吊目改到前一格

官方新時序編織碼裡，短行折返後不再把新方向第一針改成 11 或 12。那一針留著前床 1 或後床 2。吊目改寫在這一行行車方向的前一格：前床 11，後床 12。這一格在本行本來就是空的。只有這支針上還留著更早織下的圈才寫；針床或織物邊緣、以及圈已經移走的針不寫。真翻針 20/30、一行 6/7/8/9、開頭和收尾沒有改。`public/sample` 和 `public/archive/legacy-official-schedule` 沒有改。畫面圖例沒有改。

## 2026-12-02 — 编织码可以收起左栏和上方功能说明

编织码工具栏加了「说明」。默认开着，和现在一样：左栏的行号、行说明，以及上方的标题、注释、色块图例都在。关掉之后这两块一起藏起来，点一格的那一行说明还留着。针格、表头针号和缩放都还在。手机上 719px 以下，左栏和表头仍跟着针格缩放。官方编织码和 `.dat` 没有改。

## 2026-12-02 — 整床橫移和回座收成一行 6/7/8/9

整床橫移和回座本來留成兩行（21/24/31/34 再回翻）。它們也是移針，現在跟成形移針、平衡一樣收成原來那一格：前床左移 6、前床右移 7、後床左移 8、後床右移 9，回翻行刪掉。功能行沿用原來那一格移針行。真翻針、開頭和收尾沒有改。`public/sample` 和 `public/archive/legacy-official-schedule` 沒有改。畫面上的說明改成「平衡、整床橫移和回座用同樣的一行」。舊時序表的說明仍寫兩行，因為那些凍結表沒有改。

## 2026-12-02 — 平衡移針收成一行 6/7/8/9

現場官方編織碼裡，平衡本來跟著整床橫移、回座留成兩行（21/24/31/34 再回翻）。平衡本身也是移針，現在跟成形移針一樣收成原來那一格：前床左移 6、前床右移 7、後床左移 8、後床右移 9，回翻行刪掉。列標寫了「平衡」、以及床圖注記是「之後平衡 / only … steps to …」但列標沒寫「平衡」的四對，都改了。整床橫移、回座、真翻針、開頭和收尾沒有改。`public/sample` 和 `public/archive/legacy-official-schedule` 沒有改。畫面上的說明句還在介面程式裡，這次沒有動介面。

## 2026-12-02 — 手机上编织码的行号和表头跟着格子缩放

窄屏里编织码的冻结行说明原先放大时停在 1×，比屏幕还宽，盖住针格；图例又把表头撑得比格子区域还高。719px 以下，行号、说明和表头改跟针格用同一个缩放，说明列留下大约四格针的空位，图例自己滚动。双指和「＋／−」也会缩放编织码。桌面放大时行说明仍保持 1×。官方编织码和 `.dat` 没有改。

## 2026-12-01 — unitW=2 分列换成后处理结果

`?sheet=bunny-exp-open-boundary-stripes` 的默认分列换成后处理结果：满列 12，短列 154，排除 0，一共 166 段。没有跑 `extractColumns`。原先排除的 L12 和 L25 收成满列；L46 在不清楚的掉头处切开，变成两段短列。洋红排除线不再画。满列仍是亮青，短列仍是灰。原来的单色等值线、条纹、左右切缝和掉头开关不变。上一版 10/119/3 留在 `previous-cut-classify/`。`unitW=0.2` 和官方 Bunny 没有改。

## 2026-12-01 — unitW=2 等值线按掉头切开并分类

`?sheet=bunny-exp-open-boundary-stripes` 默认改看切开后的分类。110 条等值线变成 132 段。22 个干净掉头切成 44 段短列，这些短列没有一条是满列。10 条满列本来就从下缘走到上缘，中间没有掉头。排除 3 段：等值线 46 带一个不清楚标记，另外两条本来能算满列，但穿过奇异面。画面上满列是亮青，短列是灰，排除用和「不清楚」掉头一样的洋红。原来的单色等值线还在「等值线」按钮里。条纹、左右切缝和掉头开关不变。`unitW=0.2` 那张表和官方 Bunny 没有改。

## 2026-12-01 — 四边界条纹十分之一间距

新表 `?sheet=bunny-exp-open-boundary-stripes-dense` 用同一份官方 `cut_iteration_0`（Y-up，耳朵还在），把条纹间距收到原来的十分之一：`unitW=2` 变成 `unitW=0.2`，`cycles_per_length=5`。方向场没变：能量 `0.026284241`，残差 `6.079e-14`，分支面 7。高度场没变，残差 `2.183e-13`。`unitW=0.2` 的条纹求解成功：`λ=-0.020692853`，20 步逆迭代后残差 `5.534e-05`，比 `unitW=2` 的 `2.076e-04` 更小。条纹奇异面 1306（原来 107）。`match_failures` 0，`connector_failures` 1（原来 0）。等值线 1240 条。掉头 490 个：干净 214，不清楚 227，多转 49，平顶 0。同样设置的纹理大约 149MB，没有挂。这张表只画等值线，不报缺少条纹。左右切缝和掉头开关跟 `unitW=2` 那张一样，默认开着。`bunny-exp-open-boundary-stripes` 和官方 Bunny 没有改。

## 2026-12-01 — 掉头标记可以关掉

`?sheet=bunny-exp-open-boundary-stripes` 顶栏加了「掉头」。默认开着。关掉只藏掉头标记，条纹、等值线、网格和左右切缝还在。官方 Bunny 和其他官方 sheet 没有这个按钮。

## 2026-12-01 — 实验预览改挂官方 cut_iteration_0

`?sheet=bunny-exp-open-boundary-stripes` 改用官方 Bunny 的 `cut_iteration_0`，姿态是官方原生 Y-up，和 `?sheet=faces-ring0` 同一套坐标，没有再转轴。镜头仍把 Y 当上，从侧面看左右切缝。网格 5228 顶点、10137 面，两只耳朵还连着。左右切缝是切开后重合的缝岸，上缘下缘不画。分支面 7。等值线 110 条，掉头 23 个：干净 22，不清楚 1，平顶 0，多次 0。`public/sample/cylinder/cut_iteration_0.obj` 没有替换。官方抽列、菜单、床和 `.dat` 没有改。分段读取和 Service Worker 例外改指到新的 `cut_iteration_0_*` 文件名。

## 2026-12-01 — 身体等值线标出掉头

`?sheet=bunny-exp-open-boundary-stripes` 在 `cylinder_00` 的条纹等值线上标高度掉头。高度是这片切开身体上的 mean-value 调和场：下缘 Dirichlet 0，上缘 Dirichlet 1，左右切缝不钉死。下缘、上缘用 `cylinder_00_field.npz` 里 `orient_boundaries_by_upper_lower` 的 `lower.npy` / `upper.npy`。左右切缝仍只高亮，不当成缘。

沿每条已有等值线看这个高度。掉头是内部局部极值：升高改成下降，或下降改成升高。端点不算。突出度低于 `0.02` 的起伏当作网格抖动丢掉。这个门槛落在噪声团（小于 `1e-4`）和真掉头团（大于 `0.16`）之间的空档里，也高于相邻采样 `|Δh|` 的 99 分位 `0.0125`。离端点弧长小于 12，或落在分支面 / 条纹奇异面上，标成不清楚。波峰在 `0.02` 高度内连着超过 40 长度或整条的 35%，标成平顶。同一条上有两个以上干净极值，标成多次掉头。这一次是 114 条等值线，20 个干净掉头，1 个不清楚，多次和平顶都是 0。没有切开等值线，也没有跑 `extractColumns`。

## 2026-11-30 — 身体预览标出左右切缝

`?sheet=bunny-exp-open-boundary-stripes` 在条纹纹理和零等值线上都画出 `cylinder_00` 的左右切缝。折线来自已经提交的 `cylinder_00_field.npz` 里 `orient_boundaries_by_upper_lower` 之后的 `left.npy` 和 `right.npy`，没有重切，也没有把上下缘当成切缝。仍只画身体。分段读取和 Service Worker 例外保持不变。官方 Bunny 没有改。

## 2026-11-30 — 手机上的身体条纹不再报缺少

`?sheet=bunny-exp-open-boundary-stripes` 把 51MB 的 `cylinder_00_stripe_texture.obj` 一次 `fetch`。文件在桌面返回 200，但 `response.ok` 只认 200–299；手机上这一次大请求会失败，状态列就写成 `缺少四边界条纹`。身体和等值线还没开始载，所以画面是空的。

现在这三份几何改由 `.txt` 按 1MB 分段读取（206），Service Worker 不再拦截、也不把大于 2MB 的响应克隆进 Cache Storage。分段失败时仍画出身体上的零等值线，不再用「缺少条纹」把整页清掉。官方 Bunny 和抽列没有改。仍只画 `cylinder_00`。

## 2026-11-30 — 四边界条纹预览只留身体

Singa 只要主体。实验 sheet `bunny-exp-open-boundary-stripes`（菜单仍是 `Bunny 四边界条纹（实验）`）现在只加载、只画官方切开的身体 `cylinder_00`。`cylinder_01` 和 `cylinder_03` 两只耳朵不再进入这个预览，对应的网格、条纹纹理、等值线、场和耳朵渲染图也从 `experiments/bunny-exp-open-boundary-stripes/` 拿掉。

方法没有重算：仍是四边界约束的 2-RoSy，`unitW = 2`，身体分支面 8，不是官方调和梯度，也没有跑 `extractColumns`。官方 Bunny 仍是 `?sheet=faces-ring0`，官方抽列、列、床、编织码都没有改。吞噬法四项仍不在打开菜单上。

## 2026-11-30 — 四边界条纹实验预览

官方 Bunny 仍是 `?sheet=faces-ring0`，菜单里每个模型仍只有一条官方项。新增的是实验预览，不是抽列。

- 菜单：`Bunny 四边界条纹（实验）`
- sheet id：`bunny-exp-open-boundary-stripes`
- 地址：`?sheet=bunny-exp-open-boundary-stripes`
- 目录：`experiments/bunny-exp-open-boundary-stripes/`

这是官方切开片（`cylinder_00` 身体、`cylinder_01` 与 `cylinder_03` 耳朵）上的四边界约束最平滑 2-RoSy 方向场，再加上条纹纹理和零等值线。左右缝把 2-RoSy 锁在边界法向，上下缘锁在边界切向，直角角落退回缝的法向。方向场不是官方左右 mean-value 调和切向梯度。频率是 `1/unitW = 0.5`，`unitW = 2`。身体分支面 8。最初把两只耳朵也挂上；同日改成只画身体，见上面一节。

没有跑 `extractColumns`。官方 Stripe Pattern 抽列、官方列、官方床、编织码和官方 Bunny 表都没有改。吞噬法四项仍不在打开菜单上，隐藏 `?sheet=` 仍可打开。

来源是 SingaLab 草稿 PR #58，分支 `cursor/knoeppel-raw-stripes-3306` 的 `output/Bunny/knoeppel_raw_stripes_open_boundary_field/`。不要合并 #58，也不要改写 `knoeppel_raw_stripes/` 或 `knoeppel_raw_stripes_geometry_central/`。

SHA256：

- `cylinder_00_field.npz` `8be5e67a2d2deb0047d724157b4ccb69746a91f0578e223f178dbb1fb80c4d71`
- `render_body_three_quarter_texture.png` `f2e356eaa821c4b05863b0e43e1d433a94941ca9d4495b726873b9f7b906dba8`
- `render_ears_texture.png` `03b81083979a9fcdb77e1865d2644906653902aecf0e7b1cea5bd56516f5a4b7`
- `render_waist_isolines.png` `b732dfa8ae751f08dc87615b3fc0028b5fc8c85ae6a070d936205540910a53ea`
- `README.md` `77b59ca2e996e2648766ca42788847100564026867c54d37527d486428f70883`

## 2026-11-30 — 吞噬法抽列实验退出菜单

Singa 决定演示和论文只保留官方 Stripe Pattern。下面四项是吞噬法（field-swallow / corridor-swallow / Side-Neumann swallow）抽列实验，已从打开菜单拿掉。列折线、类型、顺序、summary 和预览用的切开网格都留在原来的 `experiments/` 目录，没有改写、没有重抽。隐藏地址 `?sheet=` 仍然打开它们。官方 Stripe Pattern、官方床、编织码、stitchmesh、制造用 `.dat` / `.k`、默认 `?sheet=faces-ring0`，以及 `public/archive/legacy-official-schedule/` 里的 `legacy-*` 都没有动。Dense Bunny 4split 和 Dense Bunny LE 仍在菜单上；LE 说明里的「吞噬后」是 `regular_le` 抽列，不是这次下架的实验。

SingaLab #54、#55、#56、#57 都还是未合并草稿。这份记录只保存 mesh-preview 里已经复制进来的字节，不要把那些草稿合并进 SingaLab master，也不要用草稿上较新的另一次抽取覆盖这里的文件。

### 怎么打开，怎么放回菜单

站点：`https://singachen.github.io/mesh-preview/?sheet=<id>`。本机开发服务器同样使用 `?sheet=<id>`（Vite `base` 是 `/mesh-preview/`）。没有 `sheet` 时仍打开官方 Bunny `faces-ring0`。

| 名称 | sheet id | 隐藏地址 |
| --- | --- | --- |
| Bunny 走廊抽列（实验） | `bunny-corridor-field-swallow` | `?sheet=bunny-corridor-field-swallow` |
| Exp: Side-Neumann swallow | `bunny-exp-side-neumann-swallow` | `?sheet=bunny-exp-side-neumann-swallow` |
| Exp: Side-Neumann one-pass swallow | `bunny-exp-side-neumann-uniform-swallow` | `?sheet=bunny-exp-side-neumann-uniform-swallow` |
| Exp: Side-Neumann σ-weighted swallow | `bunny-exp-side-neumann-weighted-swallow` | `?sheet=bunny-exp-side-neumann-weighted-swallow` |

`src/main.js` 里的加载函数还在。菜单按钮不在时，对应的点击监听不会挂上。要放回菜单，把下面的按钮按这个顺序加回 `index.html` 的 Bunny 和 Dense Bunny 4split 之间。标签会由 `main.js` 里的常量再写一次。

```html
<button class="open-item" id="load-bunny-corridor-field-swallow" type="button" role="menuitem" title="实验走廊抽列预览，不是官方 Bunny">Bunny 走廊抽列（实验）</button>
<button class="open-item" id="load-bunny-exp-side-neumann-swallow" type="button" role="menuitem" title="实验 Side-Neumann 抽列，不是官方 Bunny">Exp: Side-Neumann swallow</button>
<button class="open-item" id="load-bunny-exp-side-neumann-uniform-swallow" type="button" role="menuitem" title="实验 Side-Neumann 一次吞列，不是官方 Bunny">Exp: Side-Neumann one-pass swallow</button>
<button class="open-item" id="load-bunny-exp-side-neumann-weighted-swallow" type="button" role="menuitem" title="实验 Side-Neumann 正σ一次吞列，不是官方 Bunny">Exp: Side-Neumann σ-weighted swallow</button>
```

四项都没有床图、编织码、stitchmesh、`.dat`、`.k`。

### 1. Bunny 走廊抽列（实验）

- sheet id：`bunny-corridor-field-swallow`
- 目录：`experiments/bunny-corridor-field-swallow/`
- 文件：`manifest.json`、`columns_polyline.obj`、`columns_type.obj`、`columns_order.json`、`official_bunny_cut_smoothed.obj`
- 这份目录没有 `summary.json`。计数来自已提交的列文件和 `scripts/check-project.mjs`。
- 锁定结果：120 列，FULL 9，SHORT 111。相邻 FULL 之间的短列根数是 `4,10,15,3,14,10,5,14,36`。
- SHA256：
  - `columns_polyline.obj` `529046efbe2814c568da710f2df9e1eae3950d814777a82f7f0d0d5a27e0b5a0`
  - `columns_type.obj` `6044697ecf6a80429d53cb582328e62c591703bbd06e341acb95afe415c1ef68`
  - `columns_order.json` `44849615fd2fd8967262418d1b763fd2ebba7917c4cff09da0a4e15b5db784b1`
  - `official_bunny_cut_smoothed.obj` `1d4f7163dfcd51de8d44982483797ff5a238d23e7f4d60703ab89172f6f49e23`
- 来源：SingaLab `c9a61394d1a5f9fab7af8d5e89858aacf6723acc` 的 `experiments/bunny_corridor_columns/out_field_swallow/`，由 mesh-preview #147 复制。mesh-preview 提交 `0236859158d246c36586956a9cdbf668391738bd`。SingaLab #54 仍是草稿，不要合并。#54 后来把头改成 `div(σ∇φ)=0` 的另一次抽取（折线 `b29e010c9141ecc5d73212b4e11d6934f852f84f501a231c475b961549e2e13a`），那一次没有复制进这个 sheet。

方法是 `field_swallow`，写在该提交的 `experiments/bunny_corridor_columns/corridor_extract.py`。不是纯测地生长，也不是先 `extract_columns` 再按官方吞噬排序。`used_extract_columns` 为假。

- 场：切开曲面的周向调和场。左缝 Dirichlet 0，右缝 Dirichlet 1，上下边各自按从左缝角到右缝角的弧长钉成 `φ = s/L`。四条边界都是 Dirichlet，用现有 mean-value Laplace 重解。短列再用走廊局部调和场：左墙 0、右墙 1。这一份不是 `div(σ∇φ)=0`。
- 官方 Bunny 的 `unitW = unitH = 5` 没有改。FULL 根数是最窄一条完整高度截面的宽度除以 `unitW` 后四舍五入（0.5 进 1）。间距和往回走也用 `unitW`：未平滑等值线的测地间距小于 `unitW`，或相对上一道墙往回走，就跳过。mesh-preview #147 记录配额 9 因为未平滑间距小于 `unitW` 而缺席，所以留下 9 根 FULL。这不是 `0.8·unitW`。`0.8·unitW` 的对照快照在 SingaLab 的 `out_field_swallow_full08/`（折线 `d91a592a5928c124aa783a144499ae19b8517a005c6ac1a9b2451c204dcc758e`），Side-Neumann 一次吞列的 summary 把它记成 120 列、11 根整高、109 根短列；那一份不在本仓库。
- 短列步长 `0.5·unitW = 2.5`。测地等值线找候选，走廊调和场 `φ` 决定整段抬门槛还是只吞落后段。`X` 取刚收下的门槛列上 `φ` 的最大值。
- 整段前线按弧长做多数。能过右墙条件的弧长短于 `0.5·unitH = 2.5` 时，整段 F 视为空。没有单段长度下限。
- 后处理全关：不做三维 Taubin，不做窗口拉普拉斯，不吸附端点。短列留在测地前线上，通高也不改写成 FULL。
- 预览同时画出平滑切口 `official_bunny_cut_smoothed.obj`。这只是底模，列本身没有再平滑。

菜单上曾经换过几次列，那些中间结果已经不在目录里。#141 最初是 10 FULL、33 SHORT、43 列。#146 是整段前线多数过滤之后的 10 FULL、116 SHORT、126 列（折线 `3a7966099cc2ab50b5f285015b047907a945bddb72eb8189da885aa6eea0a13c`）。现在留下的是 #147 的 9 FULL、111 SHORT、120 列。

### 2. Exp: Side-Neumann swallow（FOLD-first）

- sheet id：`bunny-exp-side-neumann-swallow`
- 目录：`experiments/bunny-exp-side-neumann-swallow/`
- 文件：`manifest.json`、`summary.json`、`columns_polyline.obj`、`columns_type.obj`、`columns_order.json`
- `summary.json` 的 `method` 是 `side_neumann_field_swallow`
- 锁定结果：`n_columns` 118，`n_full` 9，`n_short` 109。类型只有 FULL 9 和 SHORT 109。`n_skeleton_fulls` 8，`n_full_quotas` 15。第 0 列是左缝，最后一列是右缝，缝隙都是 0，两道都不是 φ 等值线。
- SHA256：
  - `columns_polyline.obj` `57b6f4f0be416ff300cb47c456cfb8f3f62216e3cf0ea9cf7b1cb9f0f6457bd6`
  - `columns_type.obj` `2245f77ad7075673654adc51ba18992588e19ef7538d0f85194c096570c5ccef`
  - `columns_order.json` `5727a48113410a38877277947bce71b4362305f4d74292d497a72ba2f1bdaaff`
  - `summary.json` `30c02bea541b48bad6df3904de20ea3e8a7f5bf10b59e5c167da190d6cbaed7c`
- 来源：SingaLab #55（草稿，分支 `cursor/bunny-side-neumann-columns-ccf3`，头 `4f9b8b5c25a03d5ca71ab12e750df3ba1f0a6f7d`）的 `experiments/bunny_side_neumann_columns/out/`。mesh-preview #152，提交 `ec0de24a3ab08849a52e31b9e001e5a580474589`。不要合并 #55。

输入 `resource/knitting/Single_Cylinder_Test.obj`，SHA256 `31aa27edb7c56bbe6d98a4e6e360bcde0fb02244b11675ea0dfb95186eca184f`。`unit_w` 5、`unit_h` 5。`used_extract_columns` 为假，`weighted_field` 为假。`official_output_unchanged` 为真。没有复制切开网格。

- 场：无权重 mean-value 调和场。上下边各自按从左到右的弧长钉成 0→1，左右缝是自然 Neumann，不用 `div(σ∇φ)=0`。左右缝因此不是等值线。summary 记录下边界和上边界 `|φ-s/L|` 最大都是 0，左右缝自由顶点 96 个。
- 先铺 FULL / FOLD 骨架，再在相邻墙之间做走廊吞噬。FULL 间距、配额和等值线是 `full_step` 4.0，也就是 `0.8·unitW`。summary 记录最窄完整截面宽 60.283（height-section），按 `0.8·unitW = 4.000` 摊成 15 份配额。截面宽度沿高度变化，FULL 用最窄截面上的调和等值线。配额 1、2、3、13、14 没有唯一的高度单调脊线，配额 11、12 相对上一道墙往回走，都按原规则跳过。
- 短列步长 `swallow_step` 2.5，也就是 `0.5·unitW`。走廊按相邻墙的 φ 切开，不按高度 Reeb 拆开。短列用整张网格的无权重 φ 当门槛、测地 `0.5·unitW` 当尺。第一道合格前线记下 X，之后才用 X。离右边界不足 `0.5·unitW` 的顶点不收进源。
- 前线按整段弧长判断。到右墙的测地严格大于步长的弧长短于 `0.5·unitH = 2.5` 时，F 视为空。没有单段长度下限。
- 后处理全关：`smooth_full_ridge`、`smooth_swallow_short`、`smooth_along_polyline`、`taubin`、`snap_ridge_ends`、`legacy_snap` 都是 0。`column_postprocess` 是 `none`。

### 3. Exp: Side-Neumann one-pass swallow（无权重）

- sheet id：`bunny-exp-side-neumann-uniform-swallow`
- 目录：`experiments/bunny-exp-side-neumann-uniform-swallow/`
- 文件：`manifest.json`、`summary.json`、`columns_polyline.obj`、`columns_type.obj`、`columns_order.json`
- `summary.json` 的 `method` 是 `side_neumann_uniform_field_swallow`
- 锁定结果：`n_columns` 89，`n_full_height` 13，`n_short` 76。类型是 FULL 13、SHORT_BEGIN 34、SHORT_END 3、SHORT_INNER 39。`n_swallowed` 87，其中整高 11、短 76。第 0 列是左缝，最后一列是右缝。
- SHA256：
  - `columns_polyline.obj` `782d669e531855f2105a5744d3aa699892545eaae842a487ac58c9ca532d8c5c`
  - `columns_type.obj` `ed3ac4726d9561eaf85b15803d5b848f2b0a711fb62e8099ed00ff3ab4da5a9d`
  - `columns_order.json` `082bd42ba0fdf9693c9f35ac2783307ff665bbfe7ffc84d95f966d8f778f49a5`
  - `summary.json` `5b03b82adffe3131296a51779a75053489803e974fee222ea39dd6bbc9704a34`
- 来源：SingaLab #56（草稿，头 `42033004eaa95e9e4a97faa4f5172bfba5ade5b3`）的 `experiments/bunny_side_neumann_uniform_swallow/`。mesh-preview #153，提交 `82f835f251f899823cd9ed6c7bc96f69f2ff9b50`。不要合并 #56。

同一只官方 Bunny，`unit_w` 5、`unit_h` 5，源网格 SHA256 与上一节相同。`used_extract_columns`、`used_full_skeleton`、`fold_first`、`weighted_field` 都是假。`postprocess_all_off` 为真。

- 场与 FOLD-first 那次相同：无权重 mean-value Laplace，上下边弧长 Dirichlet 0→1，左右缝齐次 Neumann。不是余切，不是 `div(σ∇φ)=0`。summary 记录它与 #55 的场一致：221 个固定顶点，96 个侧缝自由顶点，上下边界误差 0。
- 不先生成 FULL / FOLD 等值线骨架，也不在 FULL 之间开走廊。整域一次 `field_swallow`。每根柱的步长都是 `step` 2.5，`step_ratio` 0.5，也就是 `0.5·unitW`。不用 `0.8·unitW`。
- 只收离右边界测地严格大于 `0.5·unitW` 的点。`d_right <= 2.5` 的顶点不收。这次收进源的最小右边界余量是 2.5580572541370876。
- 第一道合格前线记下 `X`，X 是该柱 φ 的最大值。之后只留 `φ < X`；整段 φ 都大于 X 时整段收下并更新 X。
- 前线按整段弧长判断。过右边界的部分短于 `0.5·unitH = 2.5` 则整段为空。这次停在：等值线弧长 64.097898，过线弧长 1.050183，短于 2.5。没有单段长度下限。短列和长列都保留。
- 整高是几何定义，不是配额：折线一端到 lower、另一端到 upper 的折线距离都不超过 `1·unitH`。其余算短列。没有配额，也不把吞噬列改写成 SHORT。13 根整高里，两道书挡是缝，11 道是吞噬前线。
- 后处理全关：Taubin、端点吸附、Laplace 回退、沿折线平滑都是 0。

### 4. Exp: Side-Neumann σ-weighted swallow

- sheet id：`bunny-exp-side-neumann-weighted-swallow`
- 目录：`experiments/bunny-exp-side-neumann-weighted-swallow/`
- 文件：`manifest.json`、`summary.json`、`columns_polyline.obj`、`columns_type.obj`、`columns_order.json`
- `summary.json` 的 `method` 是 `side_neumann_weighted_field_swallow`
- 锁定结果：`n_columns` 97，`n_full_height` 14，`n_short` 83。类型是 FULL 14、SHORT_BEGIN 34、SHORT_END 2、SHORT_INNER 47。`n_swallowed` 95，其中整高 12、短 83。第 0 列是左缝，最后一列是右缝。没有旧的 `n_full` 配额键。
- SHA256：
  - `columns_polyline.obj` `b4a7e3b2953571141f23600e80da1823f21289ad0cf4461b9a3e56b98007804c`
  - `columns_type.obj` `99b2abbaf961f06622b750f92071ba2133b28a3ecbb3de7661adfd7ec5e9d63f`
  - `columns_order.json` `3ae5dcaa2391db6fed07e06cd9081b7fcf6cbe5a99796c4f902f9a7195b1b3db`
  - `summary.json` `434a1236ffaf8f9ca8670b33d5e6be8ec56b877c43ad33840229c12a82c25fc4`
- 来源：SingaLab #57（草稿，头 `7f381d12a0f5f77bbae8358b4e3b31d39a0ce732`）的 `experiments/bunny_side_neumann_weighted_swallow/`。mesh-preview #154，提交 `f8efe984281914417e17c93a7610d203dc4d692b`。不要合并 #57，也不要合并 #55 或 #56。

同一只官方 Bunny，`unit_w` 5、`unit_h` 5，源网格 SHA256 与上面相同。`fold_first` 为假，`used_full_skeleton` 为假，`used_extract_columns` 为假，`weighted_field` 为真。`postprocess_all_off` 为真。

- 边界与 #55 / #56 相同。无权重 φ0 用生产 mean-value Laplacian 和 `spsolve`。内部再解 `div(σ∇φ)=0`，不是余切，不是扩散迭代。
- σ 从 1 和无权重 Side-Neumann φ0 出发。`g` 是到左缝的测地距离。`eps = max(1e-3, 0.05 * median(|∇g|))`，这次 `eps` 是 0.05242939103752684。做两遍：`raw = |∇φ| / max(|∇g|, eps)`，`factor = clip(raw / median(raw > 0), 0.05, 20)`，非有限 factor 置 1，然后 `σ *= factor`；再 `σ = clip(σ / median(σ > 0), 0.05, 20)`，非有限 σ 置 1，然后重解。边电导是两端顶点 σ 的平均。边权仍是正 mean-value，`w_ij = (tan(α/2)+tan(β/2))/|e_ij|`，下限 `1e-10`。最终 σ 最小 0.05、中位 1.0、最大 20.0。5228 个顶点里 82 个贴在裁剪端（低 18，高 64）。
- 吞列规则与无权重一次吞列相同：每根柱 `0.5·unitW = 2.5`，只收 `d_right > 2.5`，整段前线过线弧长短于 `0.5·unitH` 则整段为空，没有单段长度下限。这次最小右边界余量是 2.5580572541370876。停在：2.5 等值线弧长 62.968076，过线弧长 0，短于 2.5。
- 整高同样是几何定义：折线在 `1·unitH` 内同时碰到上下边界。后处理全关。

相对无权重一次吞列（#56，`42033004eaa95e9e4a97faa4f5172bfba5ade5b3`）是 97 对 89 列、14 对 13 整高、83 对 76 短。两边的整高都用上面的几何定义。
