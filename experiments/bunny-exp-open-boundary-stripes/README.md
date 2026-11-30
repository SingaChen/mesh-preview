# 四邊界約束的 2-RoSy 條紋（官方切開的 Bunny）

方向場在官方 heat cut 之後的四邊開網格上求解。官方左右調和梯度沒有拿來當方向場，`extractColumns` 與既有 Bunny 輸出也沒有改。未切割的封閉兔子沒有左右邊，這次沒有用它。

## 四條邊界怎麼約束方向場

每片網格的邊界被 `orient_boundaries_by_upper_lower` 分成四條鏈：left 是起始邊（scalar 0）、right 是終止邊（scalar 1）、upper 保持 endLoops 的走向、lower 只在與 upper 反向時才翻轉。四條鏈蓋住全部邊界頂點，只在四個角落各共用一個頂點。

能量是 geometry-central 的頂點連接拉普拉斯（半邊運輸的 `nSym=2` 次方，邊權重是兩側餘切和，對角加 `1e-9`）。內點最小化這個能量，邊界值固定：

- **左、右接縫**：2-RoSy 鎖在邊界的法向（切向轉 90° 再取平方）。條紋等值線順著接縫走，也就是由上到下。法向朝內或朝外對 2-RoSy 是同一個值。
- **上、下緣**：2-RoSy 鎖在邊界的切向。條紋等值線橫向碰上、下緣，接續同一組由上到下的條紋，而不是轉成沿著緣走。
- **四個角落**：同一個頂點同時屬於一條接縫和一條緣。兩個複數冪先相加再正規化。直角角落在邊界縮放後的切平面裡，這兩個條件會變成相反數而相消，此時改用接縫的法向。緣上的鄰近頂點仍然帶著緣的切向條件。

geometry-central 的 `computeSmoothestBoundaryAlignedVertexDirectionField` 把**每顆**邊界頂點都設成外法向，條紋會沿著四條邊界轉彎，無法一路由上到下。它的線性系統還把邊界殘量乘上 Galerkin 質量矩陣（`L' x = M b`）。在扭過的矩形上，那個解的 Dirichlet 能量比 `L_II x = -L_IB g` 高。這裡用的是能量最小的延拓，求解器是 SuperLU。

條紋本體仍是 `knoeppel_stripes_geometry_central.py` 的 `computeStripePattern`。週期數是 `1/unitW = 0.5`，只在求解和角落相位裡乘一次 `2π`。冪場沒有再送進 `tangent_to_power`。

## 輸入

- 網格與四條邊界：`output/Bunny/knoeppel_raw_stripes/cylinder_*_field.npz` 的頂點、三角形、left、right、upper、lower。
- 檔案裡的調和方向沒有使用。切割器沒有重跑。`iteration_2` 不在這份輸入裡。
- `unitW = 2.0`，週期數 = `0.5`。

## 和上一輪官方調和場的對照

- cylinder_00：這次 2-RoSy 分支面 8，上一輪官方調和場是 2807。這次條紋指數 ≠ 0 的面是 118，上一輪是 1161。
- cylinder_01：這次 2-RoSy 分支面 3，上一輪官方調和場是 586。這次條紋指數 ≠ 0 的面是 12，上一輪是 75。
- cylinder_03：這次 2-RoSy 分支面 3，上一輪官方調和場是 624。這次條紋指數 ≠ 0 的面是 11，上一輪是 168。

## 平面自檢

四邊矩形。左右用法向、上下用切向。脊線應垂直、間距為 `unitW`。直角角落會各留下分支面，所以分支面個數只要求不超過 4。

```json
{
  "field_energy": 0.2388059757910445,
  "field_residual": 5.478475358467051e-15,
  "corners_used_seam_normal": 4,
  "stripe_eigenvalue": 0.00543302743314408,
  "branch_nonzero": 2,
  "crest_spacing": [
    2.000957503606335,
    2.000083392725802,
    2.0001380286074983,
    2.0011731579300207
  ],
  "unitW": 2.0,
  "cycles_per_length": 0.5
}
```

## 各片

身體是 cylinder_00。耳朵分段：[1, 3]。

### cylinder_00

- 頂點 24620，面 48656
- 邊界長度：左 127，右 126，上 114，下 219
- 方向場能量 x^H L x / x^H M x = 0.038447682，線性殘量 1.251e-13
- 條紋 λ = 0.0017371133，殘量 2.903e-10，迭代 20
- 2-RoSy 分支面（指數 ≠ 0）：8，直方圖 {'-1': 3, '0': 48648, '1': 5}
- 條紋零點指數 ≠ 0：118，直方圖 {'-1': 65, '0': 48538, '1': 53}
- 角落：[{'vertex': 9847, 'agreement': 5.66553889764798e-16, 'used_seam_normal': True}, {'vertex': 10000, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}, {'vertex': 10116, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}, {'vertex': 10232, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}]
- 跨片邊 29638，負餘切邊 9723，最小餘切權重 -142.505
- 等值線配對失敗 0，奇點接線失敗 0，折線 114
- 方向場：Dirichlet minimizer of the connection Laplacian, L_II x = -L_IB g, SuperLU; boundary values kept
- 條紋：20-step inverse iteration, SuperLU stand-in for PositiveDefiniteSolver; seed 0 uniform[-1,1]

### cylinder_01

- 頂點 5073，面 9845
- 邊界長度：左 88，右 90，上 42，下 83
- 方向場能量 x^H L x / x^H M x = 0.24079513，線性殘量 6.645e-14
- 條紋 λ = 0.01465692，殘量 9.178e-10，迭代 20
- 2-RoSy 分支面（指數 ≠ 0）：3，直方圖 {'0': 9842, '1': 3}
- 條紋零點指數 ≠ 0：12，直方圖 {'-1': 5, '0': 9833, '1': 7}
- 角落：[{'vertex': 1353, 'agreement': 7.657137397853899e-16, 'used_seam_normal': True}, {'vertex': 1716, 'agreement': 5.66553889764798e-16, 'used_seam_normal': True}, {'vertex': 1954, 'agreement': 5.66553889764798e-16, 'used_seam_normal': True}, {'vertex': 2040, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}]
- 跨片邊 6001，負餘切邊 1940，最小餘切權重 -31.4629
- 等值線配對失敗 0，奇點接線失敗 0，折線 19
- 方向場：Dirichlet minimizer of the connection Laplacian, L_II x = -L_IB g, SuperLU; boundary values kept
- 條紋：20-step inverse iteration, SuperLU stand-in for PositiveDefiniteSolver; seed 0 uniform[-1,1]

### cylinder_03

- 頂點 5144，面 9978
- 邊界長度：左 93，右 93，上 42，下 84
- 方向場能量 x^H L x / x^H M x = 0.34641174，線性殘量 1.389e-13
- 條紋 λ = 0.019478807，殘量 1.716e-05，迭代 20
- 2-RoSy 分支面（指數 ≠ 0）：3，直方圖 {'0': 9975, '1': 3}
- 條紋零點指數 ≠ 0：11，直方圖 {'-1': 5, '0': 9967, '1': 6}
- 角落：[{'vertex': 1678, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}, {'vertex': 1794, 'agreement': 5.66553889764798e-16, 'used_seam_normal': True}, {'vertex': 1977, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}, {'vertex': 2063, 'agreement': 1.2246467991473532e-16, 'used_seam_normal': True}]
- 跨片邊 6156，負餘切邊 1911，最小餘切權重 -89.2842
- 等值線配對失敗 0，奇點接線失敗 0，折線 16
- 方向場：Dirichlet minimizer of the connection Laplacian, L_II x = -L_IB g, SuperLU; boundary values kept
- 條紋：20-step inverse iteration, SuperLU stand-in for PositiveDefiniteSolver; seed 0 uniform[-1,1]

## 畫面

- open 4-boundary field — body three-quarter texture：`render_body_three_quarter_texture.png`
- open 4-boundary field — ears texture, pieces 1,3：`render_ears_texture.png`
- open 4-boundary field — waist zero isolines：`render_waist_isolines.png`
- open 4-boundary field — body three-quarter zero isolines：`render_body_three_quarter_isolines.png`
- open 4-boundary field — ears zero isolines：`render_ears_isolines.png`
- open 4-boundary field — waist texture：`render_waist_texture.png`

## SHA256

- `8be5e67a2d2deb0047d724157b4ccb69746a91f0578e223f178dbb1fb80c4d71  cylinder_00_field.npz`
- `6cfb60db43557294e8b5e78c44dff9771fb34d10f08a987449557720dcf00561  cylinder_00_isolines.obj`
- `37101a90ff572557c9b841175b4986727b91b10bc96873573fdc9e3d4b0b207f  cylinder_00_mesh.obj`
- `f0f38d08f31141c1c488b785d5d074776681d09193f7d7cb75fcc7289c10c9ac  cylinder_00_stripe_texture.obj`
- `92b3591d3433b42b0fdf72c91c87d6d69fa1da7e9d3acfda9308102560011c62  cylinder_01_field.npz`
- `054f0f3fa7ae9523a71d0fb2ed95dd311461cbdc9a8a1b9903288218b1dc276b  cylinder_01_isolines.obj`
- `ce3870abb2c72a12a145187cfad0a4facd39d716bdd6c2ccba61571e2b099b9a  cylinder_01_mesh.obj`
- `bebc37bbf7cecb45a0d1499ee6cc9de803eb69b5ab6e07758a3017432507378c  cylinder_01_stripe_texture.obj`
- `83916b7df7fb365d5a0c216941f19dbded281f1b72c0332e80ac5f4b0c4fdb3d  cylinder_03_field.npz`
- `6aafc056fe7dba34d5b55d3b0a78d19acf932b051495e91d59113f57a3049a54  cylinder_03_isolines.obj`
- `8a72370682789150cb137b460769871bd8d9b4f24e33d8c236e9f3d03060b270  cylinder_03_mesh.obj`
- `98d6aba44e014378111c09d0c9184d9cee379542fd29146e12c46817762d19aa  cylinder_03_stripe_texture.obj`
- `d9b958f27dee92752af64979d972f9f5f60e22741e4681e1ff7082eba6852a66  flat_sanity.json`
- `0577f44e8712db1f9039d0185d40817c9a1de8947790f6e19f48400dddd1d05d  pieces.json`
- `8b07de93f5900ed3f6337d21e1ae3c49b0e507c620969ea32a942625dd0f3f43  render_body_three_quarter_isolines.png`
- `f2e356eaa821c4b05863b0e43e1d433a94941ca9d4495b726873b9f7b906dba8  render_body_three_quarter_texture.png`
- `40d3fd1249069570174799e6d41a8a4d792c92aab7103fc695bfee1624dcdc42  render_ears_isolines.png`
- `03b81083979a9fcdb77e1865d2644906653902aecf0e7b1cea5bd56516f5a4b7  render_ears_texture.png`
- `b732dfa8ae751f08dc87615b3fc0028b5fc8c85ae6a070d936205540910a53ea  render_waist_isolines.png`
- `ed8d6a8513747cd5951c999309179373beba2f219c6d5ea64f56866baf14b3cd  render_waist_texture.png`
- `081e1e6fd96de278506dd3aabc47c58cbfb70089e94403dc84aff7048b8c6cd2  views.json`
