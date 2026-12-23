# 3D Explain

ATX 整机供电、990 PRO 2 TB 与长江存储 PC411 1 TB 拆解和 NVMe 协议演示。

| 项目 | 入口 | 可查看的内容 |
| --- | --- | --- |
| ATX 整机与 990 PRO | [硬件剖视网站](atx-ssd/index.html) · [整机模型说明](atx-ssd/host-platform/README.md) | RM1000x 供电剖视、主板与显卡、4 KiB 读写、推理下钻和 SSD 叠层 |
| RTX 5090 FE | [显卡 3D 模型](atx-ssd/index.html#atx/gpu/card) · [显卡数据路径](atx-ssd/index.html#atx/board/gpu-link/h2d/ddr5) | 双贯流散热、PCB 剖面、GB202 与 GDDR7，单步查看主机到显存的搬运 |
| 990 PRO 2 TB | [离线 3D 查看器](ssd-model/view.html) · [模型说明](ssd-model/README.md) | SSD 爆炸展开、PCB 正反面和分层、主控及 NAND 剖视、测量依据、STEP 与 GLB |
| 长江存储 PC411 1 TB | [离线观察台](ymtc-pc411-1tb/view.html) · [NAND 爆炸展开](ymtc-pc411-1tb/view.html#nandA/100) · [重建说明](ymtc-pc411-1tb/README.md) | 实物测点、微距扫光、主控和 NAND 剖视、存储串、PCB 剥层、Blender、STEP 与 GLB |
| SMBus | [3D 总线实验](atx-ssd/index.html#smbus/read-word/pec/0) · [实验说明](atx-ssd/smbus/README.md) | 开漏与上拉、SCL/SDA 波形、逐位回放和 15 种命令格式 |
| NVMe 上下电 | [应用源码与说明](nvme-power-cycle/) | 带电空闲、D3cold 复电、4 KiB 读写和关机，配有寄存器、事务方向和规范出处 |

## 本地运行

直接打开 `atx-ssd/index.html` 可离线切换整机、SSD 和 SMBus，并保留各自的回放步骤。SSD 的离线 HTML 在下载后可以直接用浏览器打开，Three.js 随文件一并提供。要从总入口查看 SSD 模型和 NVMe 演示，请安装 Node.js 22.12 或更新的版本，再在仓库根目录运行以下命令。

```sh
npm ci
npm run build
npm run preview
```

访问终端显示的本地地址，默认是 `http://127.0.0.1:4173/`。构建好的入口、静态页面和运行资源放在 `dist/`。编辑 NVMe 应用时，可从根目录运行 `npm run dev:nvme`，然后打开开发地址下的 `/beginner.html#demo-3d`。

Three.js 0.170.0、React、Vite 和字体依赖由根目录的 [npm 锁文件](package-lock.json) 固定。SSD 查看器的 [Three.js 构建和许可证](ssd-model/viewer/) 也随源码保留。

## 继续建模与复现

- [SSD 模型说明](ssd-model/README.md) 列出 CAD 入口、Python 建模源文件、校验命令和证据。运行 `uv run --python 3.11 ssd-model/build_model.py` 可重新生成 STEP、GLB 和离线查看器。
- 运行 `python nvme-power-cycle/scripts/build-3d-assets.py` 可用已收录的 SSD 与 Framework GLB 重建 NVMe 演示的轻量组合模型。
- [Three.js 项目技能](.agents/skills/threejs-explain/SKILL.md) 收录本项目验证过的做法。[上游技能索引](skills/README.md) 列出收录版本、许可证和用途。
- [资产与第三方许可](NOTICE.md) 记录 Framework CAD、Three.js、字体和上游技能的出处。
