# SMBus 3D 总线实验

从[硬件剖视](../index.html#smbus/read-word/pec/0)打开，也能直接离线打开[总线实验](view.html)。默认示例读通用目标 `0x48` 的 `0x12` 命令，返回线上字节 `34 12`，组成 `0x1234`。关闭 PEC 可对照主机的 NACK 怎样从 PEC 字节移到最后一个数据字节。

点击解码字段、单个位或波形跳到对应步骤。回放控制可以按字段、按位或按电平阶段观察。3D 开关表示各器件是否把线接地，移动亮点表示导通时的示意电流。波形的横轴为展开的逻辑阶段。器件、供电、时钟边沿和延时为教学示意。PCB 与 SSD 旁带应用之间的关系见页面内的参考资料。

| 实验 | 核对点 |
|---|---|
| 开漏与上拉 | 开关可独立下拉，任意下拉有效时总线为低。最后一路释放后由上拉恢复高位。规范 §4、§5.1。 |
| 15 种命令格式 | START、STOP、重复 START、7 位地址和 R/W、逐位 MSB、逐字节第九拍、读写方向、字节计数和字节序。规范 §5.1、§5.2、§6.5。 |
| PEC 和位翻转 | 计算使用初值 0、生成多项式 `0x07`、无反射和无末尾异或。读事务的两个地址字节都进入 CRC。R/W 已包含在线上地址字节。规范 §6.4。 |
| 仲裁、拉伸与超时 | SDA 上 0 胜过 1。目标可延长一个 SCL 低区间。故障情景区分 25–35 ms 的单次低超时检测和示意恢复步骤。规范 §4.2.2、表 2、§5.3。 |
| SMBALERT#、Host Notify 和 ARP | ARA `0x0C` 读回告警源。Host Notify 向主机 `0x08` 写设备地址与状态。ARP 用 `0x61` 和 PEC 演示识别一个 UDID 与重新寻址。规范附录 A.2、§6.5.9、§6.6。 |

[System Management Bus Specification 3.3.1](https://smbus.org/specs/SMBus_3_3_1_20241020.pdf)

`protocol.mjs` 生成字段与物理阶段，所有视图使用同一份开漏驱动状态。`scene.mjs` 复用现有站点的 Three.js 版本。从仓库根目录运行 `npm ci --prefix atx-ssd/host-platform` 安装 Three.js 和 esbuild，再运行 `node atx-ssd/smbus/build.mjs` 重新生成单文件查看器。运行 `node --test atx-ssd/smbus/protocol.test.mjs` 可核对帧序列、采样电平和 PEC。
