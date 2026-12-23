# 长江存储 PC411-1TB-B · 1 TB

[离线观察台](view.html) · [光追整板](front.png) · [主控微距](macro.png) · [焊锡特写](detail.png) · [背面](back.png) · [铭牌](label.png)

[Blender 4.5 场景](pc411.blend) 保留几何、嵌入材质、镜头及五盏面光源。默认隐藏正面铭牌，可在 label 集合中开启 sticker 的视图及渲染可见性。[GLB](pc411.glb) 内含金属度、粗糙度、法线、底色和遮蔽贴图，默认显示铭牌。GLB 使用米，Y 向上。[STEP 装配](pc411.step) 使用毫米，Z 向上，包含独立金属端帽、焊锡、焊盘、通孔孔壁、封装和标签。表面纹理与印刷在 GLB、Blender 和观察台中呈现。[零件索引](parts.csv)

## 交互剖视

在观察台点「内部剖视」，上下拖动 ↕ 标记或移动滑块。用「上一步」「下一步」逐层查看结构、作用和设计原因。「单看本层」暂时移开遮挡物。退出剖视时恢复进入前的装配进度和铭牌开关。

- [主控](view.html#asic/100) 展开焊球、载板、凸点和裸片上的功能区。四通道和 HMB 参考[产品规格](https://www.ymtc.com/en/products/32.html?cat=37)，互连参考 [Amkor 倒装示例](https://amkor.com/packaging/laminate/fcbga/)。实际互连方式和逻辑版图待核实。
- [NAND A](view.html#nandA/100) 与 [NAND B](view.html#nandB/100) 在各自原位展开。用四枚裸片和弧形键合线示意封装堆叠，再将最上方一枚拆成存储阵列、键合界面和外围逻辑，说明[长江存储 Xtacking](https://www.ymtc.com/cn/technicalintroduction.html) 的原理。样品的裸片数、互连材料及排布未知。
- [存储串](view.html#cell/80) 在 NAND B 上局部放大。八层字线、二十根串和环形介质只作示意，省略选择栅等结构。
- [PCB 剥层](view.html#pcb/100) 复用原卡轮廓，假设六个导电层。半透明介质便于观察参考面、成对走线和过孔。路径和孔位只说明原理，未核对原厂叠层和网表。

剖视和展距均为教学推演，不按实际比例。可切换「依据着色」核对外形来源。剖视由 inside.js 在观察台运行时生成，不写入 GLB、STEP 或 Blender。修改交互后只需运行下方最后两条命令。

## 对照依据

样品来自用户提供的同一块盘的四张照片。铭牌显示 PC411-1TB-B、1024GB、HW 01 与 12NOV2024，按用户确认选用 PC411。为方便公开展示，没有收录原照片。码图用随机点阵重绘，SN、EUI64、PSID 和追溯码已替换，认证标志只保留排版示意。USB 盒、电路板、插槽和固定螺钉属于外部环境。

- [长江存储 PC411 产品规格](https://www.ymtc.com/cn/products/44.html?cat=37) 给出单面、DRAM-less、HMB、PCIe Gen4 ×4、NVMe 1.4、2280 版本 80 × 22 × 2.3 mm。四通道为产品方案描述，不用于推断每个封装的球位或走线网络。
- [ACES 推荐卡图第 13 页](https://www.acesconn.com/upload/product_file/SPEC-51765-075xx-xxx%20rev-A.pdf#page=13) 与 [E-tec 卡图第 2 页](https://www.e-tec.com/v5/documents/pdfs/pcb-interconnect-products/mpe-075-remr9-95.pdf#page=2) 对应公共模块 m2_card.py。插入端开口、斜磨、固定半孔、奇偶两面共 67 枚触点采用标称接口几何。实际边缘加工公差和镀层未知。
- 第 1 图定元件位置，第 2 图对照接口周围贴片方向和相对间距，第 3 图测背面起伏和小标，第 4 图定正面铭牌。按 3669 px 展示宽度记录锚点，4096 px 原图按宽度换算。四个角是延长边线的交点，插头取窄边端点。投影至板面 (0,0)、(0,22)、(80,1.075)、(80,20.925)。用左上到右下的照片局部 u、v，背面 v 翻回正面。CAD (x,y)=(80−u,v)。[测点、候选压痕和轮廓](survey.json) · [器件坐标](placement.json)。
- 独立核对 5 个孔和 2 个肩部点。两面投影相差约 0.04–0.42 mm。没有镜头畸变标定，元件顶面与板面还存在视差。此项检查不能代表全板尺寸公差。主控投影取 10.96 × 7.32 mm，两颗 NAND 各约 12.12 × 18.12 mm，无法从本样品照片核实裸片、封装顶印、胶材或管脚图。
- 14 个镀孔分别建孔、孔壁与两面焊环。背面 334 个候选压痕和 201 段反光轮廓转成法线变化，亮线断点和局部划痕会影响识别。正面扇出和少量背面端部线形为近似。没有用这些数据生成电气网表。阻焊、塑封、模压陶瓷、焊料、纸和金属采用不同微纹理，金属度与粗糙度见 placement.json，未用仪器测量 BRDF。黑色器件的类别和额定值不能靠照片确认。
- 0.80 mm 板厚、载板、焊球排布、焊料润湿弧面和装配高度为估计。模型包络含标签为 80 × 22 × 2.296 mm。验证脚本在生成模型上做几何干涉检查。用途为外观、空间和反射观察。未验证热学、信号完整性、结构强度或实际装配公差。

## 复现

在仓库根目录执行。CadQuery 复用公共板形和导出器。表面脚本使用 NumPy、OpenCV、Pillow 和 Windows Arial、微软雅黑字体。运行时内嵌 Three.js r170 与 GLB，无需联网。辅助图和 CAD 下载链接需要同目录文件。

```powershell
npm ci
uv run --python 3.11 ymtc-pc411-1tb/build.py
python ymtc-pc411-1tb/surfaces.py
uv run --python 3.11 ymtc-pc411-1tb/verify.py
uv run --python 3.11 --with bpy==4.5.4 --with "numpy<2" python ymtc-pc411-1tb/studio.py all
node ymtc-pc411-1tb/bundle.mjs
npm run build
```

survey.json 已包含照片测点。仅重新测量时需要 python ymtc-pc411-1tb/survey.py 配合第 3 张原照的路径。studio.py 在可用时使用 OptiX，其余环境可用 CPU。视角参数可分别指定 front、macro、detail、back、label 和 preview。
