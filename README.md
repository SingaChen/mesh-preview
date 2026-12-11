# mesh-preview

Mobile-friendly WebGL previewer for SingaLab knitting mesh outputs.

在手机（Android Chrome）或桌面上打开项目文件夹 / 清单，轨道旋转查看网格，用三个双向滑块过滤 `cols_resample` / `row`（faces_ring） / `term`（当前最大 face_ring 内的针）。无需后端。

Open a project folder or manifest, orbit the mesh, and scrub the same three dual-handle range sliders as SingaLab: columns, face rings, then terms inside the max selected ring. Target: **Android Chrome** (desktop works too).

## 手机上打开 / Open on a phone

**首选 / Primary — GitHub Pages（任意网络，不必同一 Wi-Fi）：**

**https://singachen.github.io/mesh-preview/**

每次推送到 `main` 后，GitHub Actions（`.github/workflows/deploy-pages.yml`）会 `npm ci` → `npm run build`，并把 `dist/` 部署到 Pages。仓库 **Settings → Pages → Source** 需设为 **GitHub Actions**（首次由仓库管理员开启）。

在 **Android Chrome** 打开该地址后：

- 默认加载真实 **Test Cylinder**（`Single_Cylinder_Test`）的 **Bunny** 床图（`?sheet=faces-ring0`）。
- 三个双向滑块（半开区间 `[start, end)`，相邻手柄显示 1 项）：
  - **cols_resample**：过滤 `*_cols_resample_field.obj` 的列折线，标签如 `cols_resample: idx a-b / N`（圆柱 **42**）
  - **row**（副标题 faces_ring）：按 `first_rows` 的 face ring 过滤 KnittingStitches。半开区间 `[start, end)`，圆柱 **5** 环。切片宽度 **46, 136, 110, 106, 77**（合计 **475**）。颜色只来自 `rings[].types` → `term_face_colors`（Type0=331 灰，Type1=60 白）。缺 Type 会报错，不猜测。**不是** 475/5 均分。标签如 `row: idx 0-4 / 5`
  - **term**（副标题 `ring N`）：只切第二滑块右端那一环（active = `r1 - 1`）里的 term。更早的环整环保留。默认 `term: idx 0-76 / 77`（全选 `[0,5)` 时最大环是第 5 环 / 77 针）
- **文件夹 Folder** / **文件 Files** 仍从**手机本地**读取 OBJ 或清单（不上传服务器）。
- **Bunny** 重新加载这份内置圆柱，右侧床图是 `faces_ring0_step4_bed.xls`。

生产构建会用 Service Worker 缓存同源资源，刷新可离线打开应用壳。界面若看起来是旧示例（如 cols_resample /84），请清除站点数据或注销 Service Worker 后再刷新。

## Quick start（本机开发 / Local, secondary）

```bash
npm install
npm run dev
```

Vite `base` 为 `/mesh-preview/`，浏览器打开终端里的地址（一般为 `http://localhost:5173/mesh-preview/`）。

同一局域网调试时，电脑运行 `npm run dev`（已加 `--host`），手机打开终端打印的 Network 地址（需带 `/mesh-preview/`）。公司网络可能隔离客户端。

生产构建：

```bash
npm run build
npm run preview
```

`npm run build` 输出静态文件到 `dist/`，资源路径带 `/mesh-preview/` 前缀。`npm run preview` 一般为 `http://localhost:4173/mesh-preview/`。

## 打开 SingaLab 输出 / Load a project

顶部 **打开 Open** 一个下拉（不再并排三个按钮）：

| 菜单项 | 作用 |
| --- | --- |
| **Bunny** | 打开内置圆柱 `Single_Cylinder_Test`。右侧床图是 `faces_ring0_step4_bed.xls`（表 `ring0`），Bunny 接在一张床图上。地址 `?sheet=faces-ring0`；没有 `sheet` 时也打开这一项。 |
| **Dense Bunny 4split** | 打开 unitW=unitH=2 的 Dense Bunny 抽列。官方切开后一次中点 4split，再抽列、编号，并跑完 neighbor-scale。没有织行。几何只来自 `public/sample/dense-bunny-4split/columns_polyline.obj`（126 条 `smooth_points`）。默认用 `columns_type.obj` 的顶点色显示类型（FULL=11，SHORT_BEGIN=65，SHORT_INNER=37，SHORT_END=13，`index_column` 0–125）。底栏 **场 Field** 改看 `columns_field.obj`（`scale_values_smooth`，`scale_ran=true`）。没有切开网格、stitchmesh、`faces_ring`、`cols_resample`、床图、`.dat`、`.k`。地址 `?sheet=dense-bunny-4split`。 |
| **Dense Bunny LE** | 打开同一只 Dense Bunny 的另一份抽列。官方切开后两次 `regular_le`。吞噬后 985 列，`index_column` 0–984，FULL=5，SHORT_INNER=877，SHORT_BEGIN=78，SHORT_END=25。`scale_ran=false`：场色是列上已有的 scale，不是传播后的剖面；折线没有做弧长重采样。同样没有切开网格、stitchmesh、`faces_ring`、`cols_resample`、床图、`.dat`、`.k`。地址 `?sheet=dense-bunny-le`。 |
| **Standrad Cylinder** | 打开平针圆筒针迹 `public/sample/cylinder/standrad_cylinder_KnittingStitches.obj`（7 行 × 25 列，接缝顶点重合，看起来是闭合管，高度沿 Y，两端开口朝上和下）。右侧床图是 `standrad_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/cylinder/standrad_cylinder_rings.json` 写出。7 行都是向右的平针，每行从 F0 到 B1；前床 F0–F12，后床 B12–B1，折返空档是 B0。表宽是占用列最宽的一课。这根圆筒每一课都占 25 列，所以表宽是 25。前床列是物理针，后床列是 25−物理针。底栏是 `cols_resample`（25 条针迹侧边折线，绑在顶点上）。预览器本身不旋转网格。地址可带 `?sheet=standrad-cylinder`。 |
| **Dense Standrad Cylinder** | 打开同一根半径 20、高度 40 的开口圆管。输入网格加密到圆周 80 段、高度 40 段，切后平均边长 1.048984，小于 1.25（unitW=unitH=2.5）。`faces_ring` 字节与上一份 64×32 相同。针迹在 `public/sample/dense-standrad/dense_standrad_cylinder_KnittingStitches.obj`（15 环 × 50 针，750 针，高度沿 Y）。右侧床图是 `dense_standrad_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/dense-standrad/dense_standrad_cylinder_faces_ring_layout.json` 写出。15 环都在这一张表上，落座后的活针都是 50。每一课空床向右织 50 针：前床 F0–F24，后床 B24–B0。表宽是占用列最宽的一课，这一份是 50。`cols_resample` 50 条。预览器不旋转网格。地址可带 `?sheet=dense-standrad-cylinder`。 |
| **Decrease Cylinder** | 打开 SingaLab 绕向修正后的开口圆台针迹 `public/sample/decrease/decrease_cylinder_KnittingStitches.obj`（5 环、139 针、545 个顶点，高度沿 Y）。`n_terms` 是 23、23、61、18、14。右侧床图是 `decrease_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/decrease/decrease_cylinder_faces_ring_layout.json` 写出，5 环都在这一张表上，落座后的活针是 23、23、19、18、14。第一课空床向右织 23 针：前床 F0–F11，后床 B11–B1。表宽 24。`cols_resample` 23 条（SHORT_BEGIN 9，FULL 14）。已提交的 `.dat` / `.k` 没有换。预览器不旋转网格。地址可带 `?sheet=decrease-cylinder`。 |
| **Dense Decrease Cylinder** | 打开加密后的 Decrease 针迹 `public/sample/dense-decrease/dense_decrease_cylinder_KnittingStitches.obj`（12 环、656 针、2523 个顶点，高度沿 Y）。`n_terms` 是 47、47、47、47、133、103、41、86、27、26、26、26。床图由 `scripts/build-step4-faces-ring0.mjs --input public/sample/dense-decrease/dense_decrease_cylinder_faces_ring_layout.json` 写出，12 环都在这一张表上。十二环落座后的活针是 47、47、47、47、47、45、41、30、29、28、28、28。第一课空床向右织 47 针：前床 F0–F23，后床 B23–B1。表宽 48。`cols_resample` 47 条。预览器不旋转网格。地址可带 `?sheet=dense-decrease-cylinder`。 |
| **Increase Cylinder** | 打开 SingaLab 的开口圆台针迹 `public/sample/increase/increase_cylinder_KnittingStitches.obj`（3 环、140 针，高度沿 Y）。右侧床图是 `increase_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/increase/increase_cylinder_faces_ring_layout.json` 写出。第一课空床向右织 15 针：前床 F0–F7，后床 B7–B1。三环落座后的活针是 15、23、23。表宽是占用列最宽的一课，这一份是 28。`cols_resample` 仍是同一次导出的侧边场和 xls，23 条。同一张床图经 `scripts/bed-to-knitout-v2.py` 写出 `increase_cylinder.k`。预览器不旋转网格。地址可带 `?sheet=increase-cylinder`。 |
| **Dense Increase Cylinder** | 打开同一份 Increase 网格，加密到圆周 64 段、高度 32 段。切后平均边长 1.115189，小于 1.25（unitW=unitH=2.5）。针迹在 `public/sample/dense-increase/dense_increase_cylinder_KnittingStitches.obj`。`n_terms` 是 27、27、27、29、72、194、140、144，共 660。床图用 `--partial --input public/sample/dense-increase/dense_increase_cylinder_faces_ring_layout.json` 写出抛出之前的行。前四环落座 27、27、29、33。ring 4 course 0 在平衡前停下：同一课同时有加针和减针。后面的行没有补。第一课前床 F0–F13，后床 B13–B1。表宽 34。`cols_resample` 49 条。预览器不旋转网格。地址可带 `?sheet=dense-increase-cylinder`。 |
| **Thin Cylinder** | 打开 SingaLab 开口细筒针迹 `public/sample/thin/thin_cylinder_KnittingStitches.obj`（13 环、288 针、1138 个顶点，高度沿 Y）。`n_terms` 是 23、23、67、20、13、13、13、13、13、20、23、24、23。右侧床图是已提交的 `thin_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/thin/thin_cylinder_faces_ring_layout.json` 写出，13 环都在这一张表上。十三环落座后的活针是 23、23、23、20、13、13、13、13、20、23、24、24、23。第一课空床向右织 23 针：前床 F0–F11，后床 B11–B1。表宽是占用列最宽的一课，这一份是 26。`cols_resample` 34 条（FULL 13，SHORT_BEGIN 10，SHORT_END 10，SHORT_INNER 1）。已提交的 `.dat` / `.k` 没有换。预览器不旋转网格。地址可带 `?sheet=thin-cylinder`。 |
| **Dense Thin Cylinder** | 打开加密 Thin 针迹 `public/sample/dense-thin/dense_thin_cylinder_KnittingStitches.obj`（24 环、1271 针、4880 个顶点，高度沿 Y）。`n_terms` 是 47、47、47、47、47、130、74、28、27、26、26、25、25、25、25、25、26、26、28、34、127、85、133、141。右侧床图是 `dense_thin_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/dense-thin/dense_thin_cylinder_faces_ring_layout.json` 写出，24 环都在这一张表上。二十四环落座后的活针是 47、47、47、47、47、46、36、28、27、26、26、25、25、25、25、26、26、28、34、38、46、47、47、47。第一课空床向右织 47 针：前床 F0–F23，后床 B23–B1。表宽 53。`cols_resample` 69 条。预览器不旋转网格。地址可带 `?sheet=dense-thin-cylinder`。 |
| **Fat Cylinder** | 打开 SingaLab 绕向修正后的开口粗筒针迹 `public/sample/fat/fat_cylinder_KnittingStitches.obj`（10 环、333 针、1270 个顶点，高度沿 Y）。`n_terms` 是 13、13、14、24、70、46、70、31、39、13。`cols_resample` 24 条（FULL 12，SHORT_INNER 10，SHORT_BEGIN 1，SHORT_END 1）。右侧床图是 `fat_cylinder_bed.xls`，由 `scripts/build-step4-faces-ring0.mjs --input public/sample/fat/fat_cylinder_faces_ring_layout.json` 写出，10 环都在这一张表上。十环落座后的活针是 13、14、24、24、24、24、24、23、13、13。第一课前床 F0–F6，后床 B6–B1。表宽 28。已提交的 `.dat` / `.k` 没有换。预览器不旋转网格。地址可带 `?sheet=fat-cylinder`。 |
| **Dense Fat Cylinder** | 打开同一份 Fat 网格，加密到圆周 64 段、高度 64 段。切后平均边长 1.119962，小于 1.25（unitW=unitH=2.5）。针迹在 `public/sample/dense-fat/dense_fat_cylinder_KnittingStitches.obj`。`n_terms` 是 25、25、26、26、29、149、171、145、81、143、73、143、80、117、52、72、33，共 1390。床图用 `--partial` 写出抛出之前的行。前五环落座 25、26、26、29、33。ring 5 course 17 停下：前床不在 F0（3…25）。后面的行没有补。第一课前床 F0–F12，后床 B12–B1。表宽 48。`cols_resample` 51 条。预览器不旋转网格。地址可带 `?sheet=dense-fat-cylinder`。 |
| **文件夹 Folder** | 桌面 Chrome：File System Access 选目录。Android Chrome：回退为 `webkitdirectory` 多文件选择。 |

2026-11-30 起，吞噬法抽列实验不再出现在这个菜单里：走廊 field-swallow，以及 Side-Neumann 的 FOLD-first、一次吞列、σ 加权一次吞列。Dense Bunny 4split、Dense Bunny LE 和官方 Stripe Pattern 仍在菜单上。实验文件留在 `experiments/`，隐藏地址 `?sheet=` 仍能打开。方法和参数记在 `docs/dev-log.md`。旧的 `legacy-*` 官方时序归档没有动。

**Bunny 最低极点高度圆筒（实验）** 打开已经算好的五块圆筒。不单调等值线的内部极点里取高度最低的那个，沿这个高度切开，每块重跑四边界条纹，直到每块都没有不单调等值线。4 刀、5 块、每块掉头 0。地址 `?sheet=bunny-height-cylinder-split`。预览不再重算。网格不旋转。

**Bunny 跨桶柱连接（实验）** 在这五块上画出已经接好的柱。跨过刀口的链用同一种颜色，没有接上的单桶柱是虚线，四条切割曲线仍标着高度。可以在平滑几何和原来的分桶几何之间切换。地址 `?sheet=bunny-cross-bucket-columns`。预览不再配对。网格不旋转。第 0 列和左缝仍是两样东西。
| **文件 Files** | 多选 `.obj` / 清单 `.json` / `*_readable_map_step3_xfer.xls` / `readable_map.txt` / `*_cols_resample.xls`（Android 上最稳）。 |

没有清单时，会收集选中的 Wavefront OBJ，按文件名自然排序。文件名含 `overlay` / `field` / `stitch` / `KnittingStitches` 的 OBJ 会当作叠加层；同目录的 `*_readable_map_step3_xfer.xls`（优先于 `*_readable_map.txt`）与 `*_cols_resample.xls` 会自动绑到针迹 / 列场。

手势：

- 单指拖动：旋转 orbit
- 双指捏合：缩放；双指拖：平移 pan
- **适应 Fit**：框住当前网格
- **cols_resample / row / term**：桌面端同款半开区间双手柄；手机上轨道更瘦，手柄仍可点
- **底模 Base**（和 Warp / Stitch 同尺寸的多选按钮）：可同时勾选 线框 Wire / 面 Faces / 点 Points。默认 **隐藏 Off**（无线框/面/点）。勾选任一绘制层会取消 Off；再勾选 Off 会清掉其余三项并藏底模。点模式用更大的圆形 sprite，手机上也能看清。底模仍是切开后的网格（如 `cut_iteration_0.obj`）。
- **列 Warp**：显隐 `cols_resample` 列折线。
- **针迹 Stitch**：显隐 KnittingStitches。
- **收起 Hide**：收起顶栏和底部控件；左右分栏仍在，3D 与生长图都保留。悬浮 **控件 UI** 再展开。收起/展开会重算 `camera.aspect`，避免画布被 CSS 拉扁。
- **生长图 Map**：宽屏左侧 3D。默认样本右侧是 `faces_ring0_step4_bed.xls`（表 `ring0`，Bunny 接在一张床图上）。打开仍带 `iteration_0_cut_readable_map_step4_ring0.xls` 的文件夹时，右侧用那张表（`step4-ring0`）。**第一圈**先去掉加减针，把整圈拆成 F=ceil(N/2)、B=floor(N/2)。前床从物理针 0 起，后床是另一半的镜像（表列 = 37 − 物理针）。F=B+1 的那枚空针在后床与前床起点相接的左衔接，只有这一行已经走到那里才安排；不起针时预留，也不放在右折返夹缝或表末列 37。这张样本起针是前床列 0…18，后床紧挨着从列 19 起（列 19 是 B·，列 20 是 BvR），列 21 和列 37 都只是还没织到。加针只移动成形的那一床，仍是一针 `B→`，画在移之前的列 19。这一步把后床物理针 18 右移到 19，旁边仍是物理 17。下一织行按物理针映回表：从表列 20（物理 17）起往左，左到右是 `BvL`、`B^R`、`B+R1`（表列 18、19、20）。前床在这一行先不动。织行和移圈行用同一套物理列公式。这一行加完后，已分配的前床是物理 0…18、后床是物理 1…19，数目都是 19，但两床错开一针。成形后的规则是：数目差一针才在右折返按差翻；数目齐而物理窗错开一针，就把错开的那一床整段移齐（这张样本移后床，`B←` 画在移之前的物理针上），再继续后面的行。短行还没把后床织完时不因为针数差去翻针。整圈结束是 F19/B19，两床都在物理 0…18，第一圈没有 Flip。**第二圈**继承第一圈结束时的床位，在这些物理针上接着织：前床仍是物理 0…18，第一针是 F0。Step3 列是旧的移针序号。前床列 C 就是物理针 C，后床列 C 仍是 chart C 上的那一针；不再用列号把起点定成 F1，也不另补一针。移圈、翻针、整床移画出来仍是前床列=物理针、后床列=37−物理针。织行的表列跟着这一行实际走到的针，不把面对面的前后床针叠进同一格。第一织行是短行，表列 0…6 是 F0…F6。对不上针的负列才绕回后床末尾。前床这一趟如果同时点到后床，就从锚点收到前床末针。减针锚点是 -R1 那一格 chart 上的线圈，继承后仍在原来的物理针上，不把这一格再读成物理针。加减针之后用和第一圈相同的规则。差一针时若空针留在右折返，就把短床整段移一针，空针落到左衔接。短行停在前床末针，就只画到那一针，没走到的后床针不画。行程若继续接到后床，就在下一列接着画，两针不叠。这张样本加针后的织行停在 F19，表行 14 列 19 是 F19。翻针后那一针是 B19，整床移再把它留在 B18。第二圈织行直接画在行程列上：这一列有前床针就画前床针，越过前床末针就从后床折返往里接，标签才是物理针号，不用 37−物理针把格子挪走，也不让后床 chart 把前床针盖住。表行 17 从右往左是 B18、F18、F17、F16。更长的行程同样连着走，表行 20 是 F14…F18 然后 B18、B17、B16，中间没有空列。移圈仍按 chart 找针。这张样本仍是两次右折返翻针：表行 8 的前床减针是列 6…18 的 `F←`（锚点 F6），`⬇` 仍在表行 9 列 19；翻完后床空针在右折返，表行 10 整段 `B→` 把后床从 0…17 移到 1…18，下一整圈织行的表列 37 空着。后床减针是列 21…37 的 `B→`，`⬆` 在表行 15 列 19，后面再按数目已齐、错开一针把后床整段移回。**第三圈**接着第二圈的末床位，前 0…18、后 1…18，织行仍走行程列。第一行是 F0、F1。加针移圈把 F0…F5 画成 `F←`。F0 落到 F−1 之后这一针还在，不删。行 36 的织行开始窗是 F−1…F4、F6…F18 / B1…B18（前 19、后 18，F5 空着）。平衡先整段移前床 +1，F−1 落到 F0，前床变成 0…19。右折返把 F19 翻到 B19，再整段移后床 −1，对齐到前 0…18、后 0…18（F19/B19）。行 40 把前床 F13…F18 收一针，F12 是落点。数目不是 F19/B18，先把 B18 翻到 F18，再整段移后床 +1，空针落到左衔接，前 0…18、后 1…18。行 41 的 R 从 F13 起，是落点 F12 再往外一针。越过前床高位的那一列没有针，F18 和 B18 中间空一列。行 42 把 B12…B1 收到高位。配对针 B18 上有线圈，先整段移后床 −1 空出它，再把 F18 翻到 B18，对齐到前 0…17、后 0…17。行 44 减针后前 0…17、后 1…17，空针已在左衔接，不移。行 45 的 R 行程从 B7 起，是后床按平衡后的高位往外数的那一针。行 46 再空出 B17、把 F17 翻到 B17、对齐到前 0…16、后 0…16。第三圈结束时前 0…16、后 0…16。第四圈接着这副床，用同一套同号翻针和一针移床。行 69 的减针让前床落到 1…14，后床是 0…14。先整段移前床 −1 到 0…13，把 B14 翻到 F14，再把空针移到左衔接，前 0…14、后 1…14。行 69 把 F10 叠到标记 F11，整段移前床 −1 后落点在 F10。行 70 是这一次减针之后的 L 行程：从落点再往外一针，从 F9 起，停在 F7，窗是前 0…14、后 1…14。加针把前床整段移 +1 之后，行 37 的 R 从 F5 起。后床 L 也是这一步：行 64 从 B8 起，不是落点 B7。行 66 从 B9 起，不是落点 B8。前床加针只移加针位之后的前床针。行 71 把 F11…F14 右移一针，行 72 再把 F12…F15 右移一针，F0…F10 不动。行 70 停在 F7，这两次移圈没有动它，所以行 73 从 F7 起，再把新圈织进 F11、F12。右折返把 F16 翻到 B16，再只把这一针从 B16 收到 B15，窗变成前 0…15、后 1…15。行 75 的 -R2 是织行上的记号，后面两次各移一针：先把后床 B12…B1 收到 B13，再把 B13…B2 收到 B14，两次之间不对齐。配对针 B15 上有线圈，先整段移后床空出它，把 F15 翻到 B15，再对齐到前 0…14、后 1…14。行 78 同样收到前 0…13、后 1…13。行 83 是 B9、B8、B7（-R1）、B6。行 84 把 B6…B1 收到 B7，对齐到前 0…12、后 0…12。行 86 把 B2…B0 收到 B3，空针已在左衔接，不移，记下前 0…12、后 1…12。行 87 是 R 向 -R1，按 chart 先织 B2 再织 B1。行 88 这一床从 B1 起，只把 B1 收到 B2，再平衡到前 0…11、后 0…11。行 89 在 B0 上织下一针 -R1。行 90 的移圈列对不上线圈，先停，并记下 F0…F11 / B0…B11（F12/B12），后面不再写。表一共 **160** 行（step3 的 121 行，加上第一圈的一行整床移，以及 38 行对齐），表头针位是 **−5…37**。`stitch_map_bind.json` 仍是 121 行；`cellmap` 把 bind 格子映到物理表列。点移圈行或翻针行不选中线圈。缺 ring0 文件时回退 step3 xls，再没有 xls 才回退 txt。颜色跟 Excel XF / legend，**不用** Term.Type 上色。第一列标 **显示行号 + dir**。滚轮 / 捏合 / 按钮缩放，拖动平移，加载时适应。窄屏用 **3D / 图 Map** 切换，不硬挤并排。
- 点按一根针迹：保留命中，HUD 芯片显示 **列 col**（针位）、**ring / term / face**、**Term.Type**（Type0=平针 PLAIN；其余用调色板短名）。右侧 Excel 图的针迹绑定来自桌面 `stitch_map_bind.json`（`generate_step3_xfer` + `_display_lines`）：只点亮该 face 列出的 **R/L 织行格子**（`display_row,needle`）。**X / X+ 是移针 / transfer，不对应任何 stitchmesh 面**，点针迹不会高亮它们。加针 / 减针跨度（一个 term 多格；减针 `n→1` 占 n 格，玫瑰色 `-Rn` + `·`）会一次点亮全部格子。没有 bind 文件时 Excel 侧不高亮（不再按整列回退）。必要时轻轻平移到可见。不隔离、不改滑块。空白处再点清空芯片和地图高亮。选中面有一圈浅色描边，其它面仍在。窄屏在 3D 页点选也会记下高亮，切到 **图 Map** 能看到。
- 点右侧 Excel 织行格（**R / L**）会反向选中左侧对应 KnittingStitches 面，芯片 / 描边 / 地图高亮与点 3D 针迹相同。加针 / 减针跨度（如 `+R2` / `-R1`）点任一格都会选整个 term。点 **X / X+** 移针行不选针；点空灰格清空选中。平移 / 捏合仍可用：指针移动超过约 8px 不当作点击。
- **物理针**：生长图工具栏的开关，默认关。按下后，格子里的加减针和移圈符号换成生成时记下的床和物理针号，例如 `F17`、`B17`，填充色不变。表列号不是物理针。没有这份数据的格子标「—」（空格仍空着）。点格子时芯片仍写前床/后床和物理针，或「无物理针」。再按一次，格子恢复原来的符号。

## 三个滑块怎么对应 SingaLab

与 `dependence/func_knitting.py` + `ui/ui_functions/ui_knitting.py` 一致：

| 滑块 | 范围 | 效果 |
| --- | --- | --- |
| **cols_resample** | `0..N_cols` | `apply_cols_resample_range`：只留 `[start, end)` 列。`N` 是桌面 `len(cols_resample)`（圆柱新鲜导出 **42**）。与 xls `scale_matrix` 行数、field.obj 顺序链条数一致。 |
| **row**（faces_ring） | `0..N_rings` | 半开区间 `[r0, r1)`。`first_rows.xls` 是转置种子矩阵（`col\\row` + `row_0..row_5`，**N_seed=6**）。桌面 `path_generate` 跳过 index 0，所以滑条 **N = 5**。`readable_map` 的 65 个 `rowNNN` 是展开后的机头行，不是 N。 |
| **term** | `0..N_terms` of **max ring** | 第二滑块右端环 `active = r1 - 1` 内的 term 半开区间 `[t0, t1)`。`r1 <= r0` 时第三滑块禁用（`term: -`）。第二滑块一改 active ring，第三滑块重置为该环全长 `[0, N)`。 |

可见性（与桌面一致）：

- `ring < r0`：隐藏
- `r0 <= ring < r1-1`：该环全部 term
- `ring == r1-1`：只留 `[t0, t1)`
- `ring >= r1`：隐藏

`_normalize_half_open_slider` 保证 `end >= start + 1`。标签：`cols_resample: idx a-b / N`；`row: idx a-b / 5`；`term: idx a-b / N`（副标题 `ring N`）。没有针迹的项目才显示旧的 `display_models` 滑块。

`iteration_0_cut_KnittingStitches.obj` 每个面是一针，文件顺序即 `faces_allin` 展平。`faces_ring_layout.json` 来自 `path_list` / `knittingMapGenerate_Auto`：`n_terms` **46, 136, 110, 106, 77**，每个面一个 `Term.Type`。上色只查 `term_face_colors`，不用 OBJ 顶点色猜测，也不用 default 粉/白填空。不要均分 475/5，也不要把 65 个 `rowNNN` 或 6 个种子列当成 N。

针迹面按桌面 `build_and_show_knitting_stitches` 的 Term.Type 上色（灰 / 白 / 黑 / 红 / 绿 / 黄 / 蓝 / 粉），边线黑色（`edge_color: [0,0,0]`）。没有 sidecar 时才按 N 环均分。

旧的 `display_models` 滑块在 KnittingStitches 针迹视图里让位给 **term**。没有针迹、只有 cut / cols 时仍可用它显隐模型。

桌面 `save_cols_resample_obj` 按列顺序写 field.obj：每列先追加全部顶点，再只在该列相邻顶点之间写 `l` 边（无 object 分组）。`save_cols_resample_excel` 的 `scale_matrix` 同样一行一列。预览按这两种真实导出几何解析：优先把 `points_detail` 按连续 col id `0..N-1` 分组，否则沿 field.obj 顶点序把最长 `(i,i+1)` 边跑当成一列（孤立顶点是长度为 1 的列）。圆柱新鲜导出是 **42** 列 / 459 点，xls 行数与 field 链 1:1。不要用角度启发式或 sidecar 去合并 SHORT_*。

## 清单 schema / Manifest schema

可选。放在项目根目录，文件名建议 `manifest.json`：

```json
{
  "name": "Single_Cylinder_Test",
  "outputs": [
    {
      "label": "Bunny",
      "mesh": "cylinder/cut_iteration_0.obj",
      "overlay": "cylinder/iteration_0_cut_KnittingStitches.obj",
      "stitches": "cylinder/iteration_0_cut_KnittingStitches.obj",
      "readableMap": "cylinder/faces_ring0_step4_bed.xls",
      "readableMapTxt": "cylinder/faces_ring0_step4_bed.txt",
      "colsResample": "cylinder/iteration_0_cut_cols_resample_field.obj",
      "colsResampleXls": "cylinder/iteration_0_cut_cols_resample.xls",
      "firstRows": "cylinder/iteration_0_cut_first_rows.xls",
      "facesRingLayout": "cylinder/faces_ring_layout.json",
      "stitchMapBind": "cylinder/stitch_map_bind.json"
    }
  ]
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 否 | 项目名 |
| `outputs` | 是 | 滑条上的条目（多迭代时用；打开后默认最后一项） |
| `outputs[].label` | 否 | 短标签，中英均可 |
| `outputs[].mesh` | 有网格时必填 | 相对清单目录的 Wavefront OBJ（也接受 `obj` / `path`）。抽列预览改填 `columnsPolyline`，不要拿折线冒充网格。 |
| `outputs[].columnsPolyline` | 抽列预览必填 | `columns_polyline.obj`。顺序 `(i,i+1)` 链就是抽出的列，不是 `cols_resample`。 |
| `outputs[].columnsType` | 否 | `columns_type.obj`。顶点色是类型色。位置必须和折线一致才上色。 |
| `outputs[].columnsField` | 否 | `columns_field.obj`。顶点色是场值。位置必须和折线一致才上色。 |
| `outputs[].columnsOrder` | 否 | `columns_order.json`。`columns[].index_column` 与 `type` 跟折线逐条对齐才挂上。 |
| `outputs[].overlay` | 否 | 叠加 OBJ（针迹 / field 等，也接受 `field`） |
| `outputs[].stitches` | 否 | 针迹 OBJ（带 `v x y z r g b` 的 n 边形）。缺省时用 `*KnittingStitches*.obj` |
| `outputs[].readableMap` | 否 | 内置圆柱样本指向 `faces_ring0_step4_bed.xls`。省略该字段时，发现顺序是 `*_readable_map_step4_ring0.xls`，然后 step3 xls，再回退 `*readable_map*.txt`。 |
| `outputs[].readableMapTxt` | 否 | 针迹列/织行绑定用的 txt。内置 Bunny 是 `faces_ring0_step4_bed.txt`。省略时用同目录 `*readable_map*.txt`。 |
| `outputs[].colsResample` | 否 | `*_cols_resample_field.obj`（也接受 `field`）。顺序 `(i,i+1)` 链即桌面列 |
| `outputs[].colsResampleXls` | 否 | `*_cols_resample.xls`。`scale_matrix` 一行一列；`points_detail` 按 col `0..N-1` 分组 |
| `outputs[].firstRows` | 否 | `*_first_rows.xls`。种子矩阵；滑条 N = `row_*` 列数 − 1。缺省时用同目录 `*first_rows*.xls` |
| `outputs[].facesRingLayout` | 否 | `faces_ring_layout.json`。`rings[].n_terms` + `types[]` + `term_face_colors` + `edge_color`。缺省时用同目录 `*faces_ring_layout*.json` |
| `outputs[].stitchMapBind` | 否 | 桌面 `stitch_map_bind.json`。`faces[]` 的 `path_index` / `term_index` + `display_row,col`。只绑 R/L；X/X+ 是移针。缺省时用同目录 `*stitch_map_bind*.json` |

也支持无清单直接打开 cut OBJ + KnittingStitches + readable_map。

内置圆柱样本：`public/sample/cylinder/`。打开菜单里的 **Bunny** 加载这一份，默认 `?sheet=faces-ring0`。

抽列预览：`public/sample/dense-bunny-4split/` 与 `public/sample/dense-bunny-le/`。菜单是 **Dense Bunny 4split** 和 **Dense Bunny LE**。这两项只画包里的列折线、类型色和场色。

## 范围 / Scope

包含：静态站、GitHub Pages、本地文件、OBJ、cols_resample / faces_ring / term-in-max-ring 双手柄、Type 上色 + 黑边、底模模式（线框/面/点）、列 Warp、针迹、点按针迹读数列/面/Type（不隔离）、控件收起、画布宽高比同步、左右分栏生长图（pan/zoom）、可选清单、触摸轨道、适应视野、离线应用壳。

不做：原生 Android、账号、云同步、完整 `readable_map` 编辑器。

## 技术

Vite + Three.js（`OrbitControls` + `OBJLoader` + 自定义针迹面解析）。无后端。
