/**
 * Paged preview of the uploaded dense_thin_cylinder step run.
 * The mesh, columns, stitch mesh, path, readable map, and knitting code
 * already live in experiments/dense-thin-step-pages. This module does not
 * build them, and it does not read readable-map-step1, step2, or step3.
 */

export const DENSE_THIN_STEP_PAGES_SHEET = "dense-thin-step-pages";
export const DENSE_THIN_STEP_PAGES_LABEL = "Dense Thin 步骤分页（实验）";
export const DENSE_THIN_STEP_PAGES_MENU_TITLE =
  "dense_thin_cylinder，unitW=2.5、unitH=2.5。每一页是一步的结果，不改官方 Dense Thin。";

export const DENSE_THIN_STEP_UNIT = 2.5;
export const DENSE_THIN_STEP_UNCUT_VERTICES = 4160;
export const DENSE_THIN_STEP_GENERATRIX_POINTS = 65;
export const DENSE_THIN_STEP_COLUMNS = 72;
export const DENSE_THIN_STEP_CIRCLES = 30;
export const DENSE_THIN_STEP_RINGS = 30;
export const DENSE_THIN_STEP_TERMS = 1217;
export const DENSE_THIN_STEP_KNIT_ROWS = 154;
export const DENSE_THIN_STEP_KNIT_COLS = 35;
export const DENSE_THIN_STEP_OPENING_ROWS = 34;

export const DENSE_THIN_STEP_PAGES = [
  {
    id: 0,
    label: "0. 原始网格与母线",
    note: "未切开的 dense_thin_cylinder 网格，4160 个顶点。母线是 centerline.json 里从下缘到上缘的 65 个点。编织间距是 unitW = 2.5，unitH = 2.5。",
  },
  {
    id: 1,
    label: "1. 切开网格与左右缝",
    note: "这次沿母线切开的网格。左右缝顶点来自 cut_boundaries.json，在空间里重合，开关分开。这一页没有第 0 条柱。",
  },
  {
    id: 2,
    label: "2. 切开结果与各部分条纹与等值线以及整体最终焊接结果",
    note: "一块高度圆筒 C0 和它的条纹等值线，加上整网的条纹等值线，以及排序后焊好的 72 条柱。第 0 条是左缝折线。左缝开关只藏红色切缝，不藏第 0 条。",
  },
  {
    id: 3,
    label: "3. 重采样结果与first_row行带显示",
    note: "band-smooth 的重采样柱，以及 curve-fit 之后的 first_row 行带。实线和短列虚线都是 3 像素。白点和序号跟着行带开关。序号在柱线中点。unitH = 2.5。",
  },
  {
    id: 4,
    label: "4. 各圈 stitch 初步生成",
    note: "各圈 stitch 的初步生成：生成时做完右侧插入、右侧奇偶规则和最后一圈处理，还没做端点配对。30 圈。文件是 run/stitchmesh_circles.json，坐标用同一目录的 points_final.json。不是配对后的网格。双滑块按圈选，默认第一圈到第二圈。边是 #8c8c8c、2 像素。",
  },
  {
    id: 5,
    label: "5. 端点配对、插入、减针与穿起来的 stitch path",
    note: "特殊短列端点配对，插入配上的端点，排减针顺序，串联 stitch path，并写入端点类型。文件是 run/KnittingStitches-paired.obj，路径是 run/path_rings_endpoint_adjusted.json。双滑块按穿起来之后的 path 顺序选半开区间，拖窄后可以逐针看。",
  },
  {
    id: 6,
    label: "6. readable map",
    note: "第 5 页 path rings 的 Type 和 remain，用 dense-thin 那套课级时序画的床图。颜色是 Excel 图例。环结束时终点若在前床，就按床平衡转到 B0 或 B1。30 环都在 exp-readable-map.xls 这一张表上。",
  },
  {
    id: 7,
    label: "7. 编织码",
    note: "同一张 Excel 床图做出的 dense-thin 3.0 编织码。1.0 去掉纱嘴 16，2.0 合并移针，3.0 按源针重算纱嘴。开头 34 行，154 行、35 列，没有收尾。DAT 是这张 3.0 表。",
  },
];
