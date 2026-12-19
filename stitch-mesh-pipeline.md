# Bunny stitch-mesh 管線

2026-12-11 核定。這份記錄只描述當日核定的 bunny stitch-mesh 管線。程式識別子、檔名與參數保持原樣。

文件放在倉庫根目錄。`docs/` 目前只有開發日誌 `docs/dev-log.md`，不是這份獨立核定記錄的位置。

## 1. 輸入網格

輸入是 bunny 網格 `cut_iteration_0`。

倉庫檔案是 `public/sample/cylinder/cut_iteration_0.obj`。SHA256 是 `57c203cd218bc90d29aec109f714e857081ec1153ed9e20458950a9839514114`，與 `experiments/bunny-height-cylinder-split/report.json` 的 `mesh_sha256`、以及 `experiments/bunny-exp-open-boundary-stripes/stats.json` 的 `mesh_sha256` 相同。

## 2. Strip pattern

用 2-RoSy 方向場做 strip pattern：

- 左縫與右縫鎖在邊界法向。
- 上緣與下緣鎖在邊界切向。
- 角落取平均。
- 接著做 Knöppel stripes，`unitW=2`。
- 相位場是最小特徵向量，沒有邊界約束。

`experiments/bunny-exp-open-boundary-stripes/stats.json` 記下這張表的 `unitW` 為 `2.0`。預覽幾何在 `src/stripe-field.js`。

## 3. 等值線提取

從條紋相位抽出等值線。

按高度切開圓筒之前的等值線在 `experiments/bunny-exp-open-boundary-stripes/cut_iteration_0_isolines.txt`。各桶重跑之後的等值線在 `experiments/bunny-height-cylinder-split/C0/isolines.obj` 到 `C4/isolines.obj`。

## 4. 單調性檢查

單調性在未切開網格的高度場上檢查。高度場檔案是 `experiments/bunny-exp-open-boundary-stripes/height_field_uncut.txt`。`experiments/bunny-height-cylinder-split/report.json` 的 `height_sha256` 是 `6694e0d365a09a2fb771bb1f1a33573e5850c841a9c46ffc77e7c63e74d7d73b`，與這份檔案相同。

等值線若不單調，就沿著該高度場的等值線把曲面切開。切點取所有不單調等值線上、全部極值裡面高度最低的那個極值。切的是這個高度，不是那條等值線的全域最低點。曲面分成圓筒之後，每個 bucket 重跑 strip pattern，直到每一塊都單調。

轉折點只做偵測：不標註，也不在轉折點把等值線拆成多段。

已對照 `experiments/bunny-height-cylinder-split/SUMMARY.md` 與 `experiments/bunny-height-cylinder-split/index.json`。四刀的未切開高度是 `0.256165`、`0.295924`、`0.358598`、`0.638963`，得到五個 bucket `C0` 到 `C4`。`SUMMARY.md` 把極值定義成突出度 `0.02` 的內部局部極大與極小。四輪之後停止原因是 `all_pieces_monotone`。

| bucket | 片段 | 未切開高度 | 等值線 |
| --- | --- | --- | --- |
| C0 | `root_low0_h0.256165` | [0.0000, 0.2562] | 109 |
| C1 | `root_high0_h0.256165_low0_h0.295924` | [0.2562, 0.2959] | 86 |
| C2 | `root_high0_h0.256165_high0_h0.295924_low0_h0.358598` | [0.2959, 0.3586] | 79 |
| C3 | `root_high0_h0.256165_high0_h0.295924_high0_h0.358598_low0_h0.638963` | [0.3586, 0.6390] | 77 |
| C4 | `root_high0_h0.256165_high0_h0.295924_high0_h0.358598_high0_h0.638963` | [0.6390, 1.0000] | 50 |

第四刀的極值被標成 unclear（奇異面，突出度 0.28），但仍計入這次切割。記錄在 `experiments/bunny-height-cylinder-split/cuts/round_03_h0.638963/turn.json`：`class` 是 `unclear`，`kind` 是 `max`，`prominence` 是 `0.2803646536685925`，`h` 是 `0.6389625136035261`。`endDist` 是 `21.25996294494165`，高於 `src/stripe-turns.js` 的端點距離門檻 `TURN_ENDPOINT_ARC`（12）。`markLineTurns` 在奇異標記 `sing` 為真時把極值標成 `unclear`，這一刀符合奇異面這條路徑，而且仍然用來切開。

## 5. 各桶列優化

每個 bucket 各自做列優化。對應的現有腳本是 `scripts/build-optimized-columns.py`，對 `unitW=2` 的高度單調列做端點優化。

## 6. 跨桶連接

把列端點投影到切割曲線上。位置用沿切割曲線的弧長，從左縫起算。

配對是互為最近鄰。度量是這條從左縫起算的弧長。端點 A 與端點 B 配成一對，當且僅當以該弧長衡量時，B 是 A 的最近鄰，而且 A 也是 B 的最近鄰。只在一個方向上最近的端點不成對。

超過門檻的配對捨棄。交叉的配對要解開。沒有配上的列保持原樣。然後跨切口做條紋相位平滑。

## 7. 端點類型

端點類型用 `scripts/classify-column-ends.py` 分類。低端只對下緣、高端只對上緣；網格測地距離不超過 `0.5*unitH` 算貼住。`knit_type` 給出 `FULL`、`SHORT_BEGIN`、`SHORT_END`、`SHORT_INNER`。

## 8. 去縫與桶內左縫排序

去掉貼縫的列，再在每個 bucket 內依左縫排序。對應的現有腳本是 `scripts/order-left-swallow.py`。左縫是序號 0。

## 9. 重採樣與 first_row

對列重採樣，並記錄 `first_row`。現有記錄包括 `experiments/bunny-exp-open-boundary-stripes/first_rows.csv` 與 `experiments/bunny-exp-open-boundary-stripes/resample_cols_by_first_row_uncut_height.obj`。

## 產出

給 pass generator 使用的、全域一致、等寬、高度單調的 columns。
